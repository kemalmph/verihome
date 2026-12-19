#!/usr/bin/env node
/**
 * Site isolation (Phase 3) — site owners and site staff reach THEIR site only.
 *
 * Everything goes over HTTP against the built app with real sessions: server
 * actions are POSTed with the `Next-Action` header (ids from the build's
 * server-reference-manifest, args encoded with the browser's own
 * encodeReply), route handlers and pages are fetched with each person's real
 * cookie. Nothing here re-implements the guard.
 *
 * Fixtures: two sites A and B, an owner for each (owners.portal_access =
 * 'active'), one site_staff member per role in A, one staff member in B, and
 * global staff (superadmin, admin_general, admin_finance, admin_listings) plus
 * a signed-in nobody. Each site has a unit, a retired unit, a reservation
 * with an item line and an instalment, a membership, a plan, an event, a
 * catalog item, two documents (contract + invoice) and an open invite.
 *
 *   1. spec: src/lib/auth/site-permissions.ts equals the owner's matrix,
 *      written out by hand below (not derived from that file).
 *   2. cross-site: every A-side person × every action/route/page aimed at B
 *      — with B's site id, and with site id A plus B's record ids — is refused,
 *      and a snapshot of B's rows is byte-identical afterwards.
 *   3. matrix: every person × every action/route/page on A — allowed ones
 *      succeed (reach validation after the guard), every other is refused.
 *   4. money visibility: no site role sees committed rent, item sales, COGS
 *      or margin; finance sees the billing summary; finance opens invoices,
 *      not contracts.
 *   5. escalation: superstaff cannot appoint or remove superstaff; a site
 *      owner cannot change owner_id; admin_general cannot set it on create; a
 *      revoked site role and a revoked owner portal are refused on the very
 *      next request.
 *   6. invites: wrong token, expired, revoked, used twice, other email — all
 *      refused; a good one creates the site_staff row, single use.
 *   7. B4: createMembership ignores payment_status=paid — row is unpaid and
 *      nothing is posted to the ledger.
 *   8. sidebar: each person sees exactly the site pages their permissions open.
 *
 * Needs the local stack and a built app started with the local Supabase env:
 *   npx supabase start && npx supabase db reset
 *   npm run build && npm run start
 *   NODE_PATH=/opt/node-tools/node_modules node scripts/test-site-isolation.js
 * Env: SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (from `npx supabase status`;
 * never written to a file), optional SUPABASE_URL and BASE_URL.
 * Exits non-zero on any failure.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");
const { encodeReply } = require("next/dist/compiled/react-server-dom-turbopack/client.edge");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const SUPA = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!ANON || !SERVICE) {
  console.error("Set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY — `npx supabase status` prints the local ones.");
  process.exit(2);
}
if (!/127\.0\.0\.1|localhost/.test(SUPA)) {
  console.error("Refusing to run against a non-local Supabase.");
  process.exit(2);
}

const RUN = Date.now().toString(36);
const PASSWORD = "SiteIso!2468";

const pass = [];
const fail = [];
const check = (ok, what) => { (ok ? pass : fail).push(what); if (!ok) console.log("  FAIL:", what); };

// ── 1. The owner's matrix, by hand ───────────────────────────────────────────
const ALL = [
  "site.view", "site.reservations.view", "site.reservations", "site.members.view", "site.members",
  "site.events", "site.units", "site.catalog", "site.documents.view", "site.documents",
  "site.settings", "site.billing", "site.staff", "site.revenue", "site.member_rules",
];
const NO_REVENUE = ALL.filter((p) => p !== "site.revenue");
const SPEC = {
  // K9 (owner, 19 Dec 2026): the site owner sees their own book and margins.
  owner: ALL,
  superstaff: NO_REVENUE,
  front_office: ["site.view", "site.reservations.view", "site.reservations", "site.members.view", "site.members", "site.events"],
  back_office: ["site.view", "site.reservations.view", "site.members.view", "site.units", "site.catalog", "site.documents", "site.settings"],
  finance: ["site.view", "site.reservations.view", "site.members.view", "site.billing", "site.documents.view"],
  // global staff, on every site
  superadmin: ALL,
  admin_general: ALL.filter((p) => !["site.billing", "site.staff", "site.revenue"].includes(p)),
  admin_finance: ["site.view", "site.reservations.view", "site.members.view", "site.documents.view", "site.billing", "site.revenue"],
  admin_listings: [],
  surveyor: [],
  nobody: [],
};
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** People, and what they hold on site A. ownerB holds nothing on A. */
const A_SIDE = ["ownerA", "superstaff", "front_office", "back_office", "finance"];
const PEOPLE = [...A_SIDE, "superadmin", "admin_general", "admin_finance", "admin_listings", "surveyor", "nobody", "ownerB"];
const permsOnA = (who) =>
  who === "ownerA" ? SPEC.owner : who === "ownerB" ? [] : SPEC[who];
const canOnA = (who, anyOf) => anyOf.some((p) => permsOnA(who).includes(p));

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const svc = createClient(SUPA, SERVICE, { auth: { persistSession: false } });

  // ── spec ────────────────────────────────────────────────────────────────
  const sp = await import(path.join(process.cwd(), "src/lib/auth/site-permissions.ts"));
  check(sameSet([...sp.SITE_PERMISSIONS], ALL), "site-permissions.ts lists exactly the 15 site permissions");
  for (const rel of ["owner", "superstaff", "front_office", "back_office", "finance"]) {
    check(sameSet([...sp.SITE_ROLE_PERMISSIONS[rel]], SPEC[rel]), `site-permissions.ts matches the spec for ${rel}`);
  }
  const permsMod = await import(path.join(process.cwd(), "src/lib/auth/permissions.ts"));
  for (const r of ["superadmin", "admin_general", "admin_finance", "admin_listings", "surveyor"]) {
    const g = sp.globalSitePermissions([r], permsMod.permissionsForRoles([r]));
    check(sameSet(g, SPEC[r]), `global site permissions match the spec for ${r}`);
  }
  check(sameSet(sp.manageableSiteRoles({ isSuperadmin: false, relations: ["superstaff"] }), ["front_office", "back_office", "finance"]),
    "superstaff manages front_office, back_office, finance only");
  check(sameSet(sp.manageableSiteRoles({ isSuperadmin: false, relations: ["owner"] }), ["superstaff", "front_office", "back_office", "finance"]),
    "owner manages every site role");

  // ── fixtures ────────────────────────────────────────────────────────────
  const users = {};
  async function mkUser(key) {
    const email = `siteiso-${key.replace(/_/g, "-")}-${RUN}@test.invalid`;
    const { data, error } = await svc.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: key } });
    if (error) throw new Error(`createUser ${key}: ${error.message}`);
    await svc.from("users").upsert({ id: data.user.id, name: key, email }, { onConflict: "id" });
    users[key] = { id: data.user.id, email };
    return users[key];
  }
  for (const k of [...PEOPLE, "superstaff2", "fo2", "staffB", "inviteeX", "inviteeY", "inviteeZ", "inviteeU"]) await mkUser(k);
  for (const r of ["superadmin", "admin_general", "admin_finance", "admin_listings", "surveyor"]) {
    await q("insert into staff_roles(user_id, role) values ($1,$2)", [users[r].id, r]);
  }

  const mkOwner = async (key) => (await one(
    "insert into owners(name, email, user_id, portal_access) values ($1,$2,$3,'active') returning id",
    [`SITEISO-${key}-${RUN}`, users[key].email, users[key].id])).id;
  const ownerA = await mkOwner("ownerA");
  const ownerB = await mkOwner("ownerB");

  const amen = (await q("select id from amenities order by code limit 2")).map((r) => r.id);

  async function mkSite(tag, ownerId) {
    const S = {};
    S.name = `SITEISO-${tag}-${RUN}`;
    S.slug = `siteiso-${tag.toLowerCase()}-${RUN}`;
    S.id = (await one("insert into sites(name, slug, owner_id, status) values ($1,$2,$3,'active') returning id", [S.name, S.slug, ownerId])).id;
    S.unit = (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, price, size_sqm) values ($1,'Ruang 1','private_room','monthly',1000000,10) returning id", [S.id])).id;
    S.retired = (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, status) values ($1,'Gudang','private_room','monthly','retired') returning id", [S.id])).id;
    S.code = `CW-ISO${tag}-${RUN}`.toUpperCase();
    S.res = (await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status, utilities_included)
      values ($1,$2,'Penyewa ${tag}', now() - interval '10 days', now() + interval '60 days', 'monthly', 1000000, 2000000, true, 'confirmed', 'unpaid', false) returning id`, [S.code, S.unit])).id;
    // A meeting room by the hour, and a pending front-office booking on it:
    // what createSiteReservation / cancelSiteReservation work on.
    S.room = (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Ruang Rapat','meeting_room','hourly',6,150000) returning id", [S.id])).id;
    S.shortRes = (await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status)
      values ($1,$2,'Tamu ${tag}', '2031-01-01T09:00:00+07', '2031-01-01T10:00:00+07', 'hourly', 150000, 150000, true, 'pending', 'unpaid') returning id`, [`CW-ISOH${tag}-${RUN}`.toUpperCase(), S.room])).id;
    S.item = (await one("insert into items(site_id, name, cost_price, sell_price) values ($1,$2,1000,5000) returning id", [S.id, `Air ${tag}`])).id;
    // A walk-in sale (20261201230000), unpaid, with one line.
    S.sale = (await one("insert into site_sales(site_id, sale_code, buyer_name, total) values ($1,$2,$3,10000) returning id", [S.id, `PJ-ISO${tag}-${RUN}`, `Pembeli ${tag}`])).id;
    // A new site gets a channel per accepted method (20261215090000).
    S.channel = (await one("select id from site_payment_channels where site_id=$1 and method='cash' and is_active", [S.id])).id;
    await q("insert into site_sale_items(sale_id, item_id, name, qty, sell_price, cost_price) values ($1,$2,'Air',2,5000,1000)", [S.sale, S.item]);
    // A bundle with the meeting room (20261201235000), and one of goods only.
    S.bundle = (await one("insert into site_bundles(site_id, name, price) values ($1,$2,200000) returning id", [S.id, `Paket ${tag}`])).id;
    await q("insert into site_bundle_units(bundle_id, site_id, unit_id, qty) values ($1,$2,$3,1)", [S.bundle, S.id, S.room]);
    await q("insert into site_bundle_items(bundle_id, item_id, qty) values ($1,$2,2)", [S.bundle, S.item]);
    S.goodsBundle = (await one("insert into site_bundles(site_id, name, price) values ($1,$2,9000) returning id", [S.id, `Paket barang ${tag}`])).id;
    await q("insert into site_bundle_items(bundle_id, item_id, qty) values ($1,$2,2)", [S.goodsBundle, S.item]);
    S.resItem = (await one("insert into reservation_items(reservation_id, item_id, name, qty, cost_price, sell_price) values ($1,$2,'Air',3,1000,5000) returning id", [S.res, S.item])).id;
    await q("insert into reservation_instalments(reservation_id, seq, due_date, amount, status) values ($1,1,current_date - 3, 777000,'due')", [S.res]);
    S.plan = (await one("insert into membership_plans(site_id, name, price) values ($1,$2,300000) returning id", [S.id, `Paket ${tag}`])).id;
    // A site member (site_members, 20261201210000): the same plain account in
    // both sites, so only the site decides which row an action may touch.
    // A member group (20261201220000) holding that member, and one
    // membership billed to it — what the group actions work on.
    S.group = (await one("insert into site_member_groups(site_id, name) values ($1,$2) returning id", [S.id, `Grup ${tag}`])).id;
    S.sm = (await one("insert into site_members(site_id, user_id, company_name, group_id) values ($1,$2,$3,$4) returning id", [S.id, users.nobody.id, `Perusahaan ${tag}`, S.group])).id;
    // A walk-in sale charged to the member's folio (20261202090000): a posted
    // charge for adjustFolioCharge to aim at.
    {
      const sale = (await one("insert into site_sales(site_id, sale_code) values ($1,$2) returning id", [S.id, `PJ-FOL${tag}-${RUN}`])).id;
      await q("insert into site_sale_items(sale_id, name, qty, sell_price) values ($1,'Kopi',1,30000)", [sale]);
      S.charge = (await one("select (charge_sale_to_folio($1,$2,null,null)).id", [sale, S.sm])).id;
    }
    S.gmem = (await one(`insert into memberships(membership_code, site_id, site_member_id, group_id, member_name, starts_on, ends_on, price, period, status, payment_status)
      values ($1,$2,$3,$4,'Member grup ${tag}', current_date, current_date + 30, 300000, 'monthly', 'pending', 'unpaid') returning id`, [`MB-ISOG${tag}-${RUN}`, S.id, S.sm, S.group])).id;
    S.mem = (await one(`insert into memberships(membership_code, site_id, plan_id, member_name, starts_on, ends_on, price, period, status, payment_status)
      values ($1,$2,$3,'Member ${tag}', current_date, current_date + 30, 300000, 'monthly', 'pending', 'unpaid') returning id`, [`MB-ISO${tag}-${RUN}`, S.id, S.plan])).id;
    // Marketplace inquiries (Tahap 2, 20270102090000): a guest who asked,
    // and two open inquiries — one to mark, one to link to a membership.
    S.guest = (await one("insert into site_guests(site_id, full_name, email, source) values ($1,$2,$3,'marketplace') returning id", [S.id, `Penanya ${tag}`, `penanya-${tag.toLowerCase()}-${RUN}@example.test`])).id;
    S.inq = (await one("insert into site_inquiries(site_id, guest_id, kind, source) values ($1,$2,'visit','marketplace') returning id", [S.id, S.guest])).id;
    S.inq2 = (await one("insert into site_inquiries(site_id, guest_id, kind, source) values ($1,$2,'quote','marketplace') returning id", [S.id, S.guest])).id;
    // A marketplace booking waiting for the desk (Tahap 3, 20270104090000).
    S.mkt = (await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status, source, approval, expires_at)
      values ($1,$2,'Tamu marketplace', '2031-06-01T09:00:00+07','2031-06-01T10:00:00+07','hourly',150000,150000,true,'pending','unpaid','marketplace','awaiting', now() + interval '1 day') returning id`,
      [`CW-MKT${tag}-${RUN}`, S.room])).id;
    S.event = (await one("insert into events(site_id, title, starts_at, ends_at) values ($1,$2, now() + interval '5 days', now() + interval '5 days 2 hours') returning id", [S.id, `Acara ${tag}`])).id;
    S.docContract = (await one("insert into coworking_documents(reservation_id, kind, title, file_key, file_name, content_type, size_bytes) values ($1,'contract',$2,$3,'k.pdf','application/pdf',10) returning id", [S.res, `KONTRAK-${tag}-${RUN}`, `iso/${tag}/c-${RUN}`])).id;
    S.docInvoice = (await one("insert into coworking_documents(reservation_id, kind, title, file_key, file_name, content_type, size_bytes) values ($1,'invoice',$2,$3,'i.pdf','application/pdf',10) returning id", [S.res, `INVOICE-${tag}-${RUN}`, `iso/${tag}/i-${RUN}`])).id;
    await q("insert into site_amenities(site_id, amenity_id) values ($1,$2)", [S.id, amen[0]]);
    // The site's own facility type (20261211090000), ticked on the building.
    S.amenType = (await one("insert into amenities(site_id, code, label) values ($1,$2,$3) returning id", [S.id, `site_iso_${tag}_${RUN}`, `Rooftop ${tag}`])).id;
    await q("insert into site_amenities(site_id, amenity_id) values ($1,$2)", [S.id, S.amenType]);
    // The site's own house rule (20261213090000), ticked with a note.
    S.houseRule = (await one("insert into house_rules(site_id, code, label) values ($1,$2,$3) returning id", [S.id, `site_iso_rule_${tag}_${RUN}`, `Sepatu dilepas ${tag}`])).id;
    await q("insert into site_house_rules(site_id, rule_id, notes) values ($1,$2,'22.00')", [S.id, S.houseRule]);
    S.photo = (await one("insert into site_photos(site_id, kind, storage_key, caption) values ($1,'floor_plan',$2,'Lantai') returning id", [S.id, `site-photos/iso-${tag}-${RUN}.jpg`])).id;
    await q("insert into unit_amenities(unit_id, amenity_id) values ($1,$2)", [S.unit, amen[1]]);
    S.invite = (await one("insert into site_staff_invites(site_id, role, email, token_hash, expires_at) values ($1,'finance',$2,$3, now() + interval '1 day') returning id",
      [S.id, `open-${tag.toLowerCase()}-${RUN}@test.invalid`, crypto.randomBytes(16).toString("hex")])).id;
    // Signup form and a waiting application (20261207090000).
    S.form = (await one("insert into site_member_forms(site_id, title, public_token) values ($1,$2,$3) returning id",
      [S.id, `Form ${tag}`, crypto.randomBytes(18).toString("base64url")])).id;
    S.app = (await one("insert into site_member_applications(site_id, form_id, name, email) values ($1,$2,'Calon',$3) returning id",
      [S.id, S.form, `calon-${tag.toLowerCase()}-${RUN}@test.invalid`])).id;
    return S;
  }
  const A = await mkSite("A", ownerA);
  const B = await mkSite("B", ownerB);

  for (const r of ["superstaff", "front_office", "back_office", "finance"]) {
    await q("insert into site_staff(site_id, user_id, role) values ($1,$2,$3)", [A.id, users[r].id, r]);
  }
  await q("insert into site_staff(site_id, user_id, role) values ($1,$2,'superstaff')", [A.id, users.superstaff2.id]);
  await q("insert into site_staff(site_id, user_id, role) values ($1,$2,'front_office')", [B.id, users.staffB.id]);

  // sessions
  async function cookieFor(u) {
    const jar = new Map();
    const sb = createServerClient(SUPA, ANON, {
      cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) },
    });
    const { error } = await sb.auth.signInWithPassword({ email: u.email, password: PASSWORD });
    if (error) throw new Error(`sign-in ${u.email}: ${error.message}`);
    return [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  }
  const cookies = {};
  for (const k of Object.keys(users)) cookies[k] = await cookieFor(users[k]);

  // actions
  const manifest = JSON.parse(fs.readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
  const actionIndex = {};
  for (const [id, m] of Object.entries(manifest)) {
    for (const [worker, info] of Object.entries(m.workers)) {
      const route = "/" + worker.replace(/^app\//, "").replace(/\/page$/, "")
        .replace(/\[id\]/g, A.slug).replace(/\[resId\]/g, A.code).replace(/\[token\]/g, "x").replace(/\[[^\]]+\]/g, "x");
      (actionIndex[info.exportedName] ??= []).push({ id, route });
    }
  }
  const prefer = (list) => list.find((a) => /^\/site/.test(a.route)) ?? list[0];
  const F = (o = {}) => ({ F: o });
  async function call(name, args, who) {
    const ent = actionIndex[name];
    if (!ent) throw new Error(`action ${name} not in manifest`);
    const a = prefer(ent);
    const real = args.map((x) => {
      if (x && x.F) { const fd = new FormData(); for (const [k, v] of Object.entries(x.F)) fd.append(k, v); return fd; }
      return x;
    });
    const enc = await encodeReply(real);
    const headers = { Cookie: cookies[who], "Next-Action": a.id, Accept: "text/x-component" };
    if (typeof enc === "string") headers["Content-Type"] = "text/plain;charset=UTF-8";
    const res = await fetch(BASE + a.route, { method: "POST", headers, body: enc, redirect: "manual" });
    return { status: res.status, text: await res.text(), redirect: res.headers.get("x-action-redirect") };
  }
  // A refusal is the not-found answer: an action that returns {error:"Not found."}
  // or a read that throws NotFoundError (a 500 with only a digest in production).
  const refused = (r) => r.status >= 500 || /Not found\./.test(r.text);
  const page = async (p, who) => {
    const res = await fetch(BASE + p, { redirect: "manual", headers: { Cookie: cookies[who] } });
    return { status: res.status, text: res.status === 200 ? await res.text() : "" };
  };
  const route = async (method, p, who, body) => {
    const res = await fetch(BASE + p, { method, redirect: "manual", headers: { Cookie: cookies[who] }, body });
    await res.text();
    return res.status;
  };
  const fdBody = (o) => { const fd = new FormData(); for (const [k, v] of Object.entries(o)) fd.append(k, v); return fd; };

  const T1 = "2030-01-01T09:00:00+07:00", T2 = "2030-01-01T10:00:00+07:00";
  const unitForm = (S, extra = {}) => ({ id: S.unit, site_id: S.id, name: "HACK", unit_type: "private_room", letting_mode: "monthly", status: "available", capacity: "1", ...extra });

  // ── 2. cross-site: A-side people against B ──────────────────────────────
  async function snapshotB() {
    const parts = await Promise.all([
      q("select * from sites where id=$1", [B.id]),
      q("select * from lettable_units where site_id=$1 order by id", [B.id]),
      q("select r.* from unit_reservations r join lettable_units u on u.id=r.unit_id where u.site_id=$1 or r.event_id=$2 order by r.id", [B.id, B.event]),
      q("select * from reservation_items where reservation_id=$1 or item_id=$2 order by id", [B.res, B.item]),
      q("select * from memberships where site_id=$1 or plan_id=$2 order by id", [B.id, B.plan]),
      q("select * from membership_plans where site_id=$1 order by id", [B.id]),
      q("select * from site_members where site_id=$1 order by id", [B.id]),
      q("select * from site_member_groups where site_id=$1 order by id", [B.id]),
      q("select * from events where site_id=$1 order by id", [B.id]),
      q("select * from items where site_id=$1 order by id", [B.id]),
      q("select * from coworking_documents where reservation_id=$1 or site_id=$2 order by id", [B.res, B.id]),
      q("select * from site_amenities where site_id=$1 order by amenity_id", [B.id]),
      q("select * from site_photos where site_id=$1 order by id", [B.id]),
      q("select ua.* from unit_amenities ua join lettable_units u on u.id=ua.unit_id where u.site_id=$1 order by ua.unit_id, ua.amenity_id", [B.id]),
      q("select * from site_staff where site_id=$1 order by user_id, role", [B.id]),
      q("select * from site_staff_invites where site_id=$1 order by id", [B.id]),
      q("select * from reservation_instalments where reservation_id=$1 order by id", [B.res]),
      q("select p.* from reservation_payments p join unit_reservations r on r.id=p.reservation_id join lettable_units u on u.id=r.unit_id where u.site_id=$1 order by p.id", [B.id]),
      q("select * from site_sales where site_id=$1 order by id", [B.id]),
      q("select i.* from site_sale_items i join site_sales s on s.id=i.sale_id where s.site_id=$1 order by i.id", [B.id]),
      q("select * from ledger_entries where site_sale_id=$1 order by id", [B.sale]),
      q("select * from site_bundles where site_id=$1 order by id", [B.id]),
      q("select * from folio_charges where site_id=$1 order by id", [B.id]),
      q("select * from folio_payments where site_id=$1 order by id", [B.id]),
      q("select id, credit_limit from site_members where site_id=$1 order by id", [B.id]),
      q("select bi.* from site_bundle_items bi join site_bundles b on b.id=bi.bundle_id where b.site_id=$1 order by bi.id", [B.id]),
      q("select * from site_bundle_units where site_id=$1 order by id", [B.id]),
      q("select * from site_member_forms where site_id=$1 order by id", [B.id]),
      q("select * from site_member_applications where site_id=$1 order by id", [B.id]),
      q("select * from folio_statement_sends where site_id=$1 order by id", [B.id]),
      q("select folio_statement_auto from sites where id=$1", [B.id]),
      q("select id, label, category from amenities where site_id=$1 order by id", [B.id]),
      q("select id, label, category from house_rules where site_id=$1 order by id", [B.id]),
      q("select * from site_house_rules where site_id=$1 order by rule_id", [B.id]),
      q("select * from site_payment_channels where site_id=$1 order by id", [B.id]),
      q("select * from site_inquiries where site_id=$1 order by id", [B.id]),
      q("select * from site_guests where site_id=$1 order by id", [B.id]),
      // The member's account profile (20261216090000): shared by A and B, so
      // shown at B — nothing aimed at B may change it.
      q("select id, name, phone_whatsapp, username, nickname, gender, profession, birth_year, social_media, telegram, telegram_id, photo_key, profile_updated_at from users where id=$1", [users.nobody.id]),
    ]);
    return JSON.stringify(parts);
  }
  const before = await snapshotB();

  // [label, action, args]. Each is aimed at B: B's site id, or A's site id with B's record.
  const CROSS = [
    ["getSite(B)", "getSite", [B.id]],
    ["getAmenityAssignments(B)", "getAmenityAssignments", [B.id]],
    ["getSiteDashboard(B)", "getSiteDashboard", [B.id]],
    ["getSiteCalendar(B)", "getSiteCalendar", [B.id]],
    ["getReservationDetail(rB)", "getReservationDetail", [B.res]],
    ["listPlans(B)", "listPlans", [B.id]],
    ["listMemberships(B)", "listMemberships", [B.id]],
    ["listItems(B)", "listItems", [B.id]],
    ["listSiteStaff(B)", "listSiteStaff", [B.id]],
    ["updateSite(B)", "updateSite", [F({ id: B.id, name: "HACK", status: "active", site_type: "coworking" })]],
    ["setSiteAmenities(B)", "setSiteAmenities", [B.id, []]],
    ["setUnitAmenities(B, uB)", "setUnitAmenities", [B.id, B.unit, []]],
    ["setUnitAmenities(A, uB)", "setUnitAmenities", [A.id, B.unit, []]],
    ["createAmenityType(B)", "createAmenityType", [B.id, { label: "HACK", category: "other" }]],
    ["updateAmenityType(B, typeB)", "updateAmenityType", [B.id, B.amenType, { label: "HACK", category: "other" }]],
    ["updateAmenityType(A, typeB)", "updateAmenityType", [A.id, B.amenType, { label: "HACK", category: "other" }]],
    ["deleteAmenityType(B, typeB)", "deleteAmenityType", [B.id, B.amenType]],
    ["deleteAmenityType(A, typeB)", "deleteAmenityType", [A.id, B.amenType]],
    // House rules (20261213090000).
    ["getHouseRules(B)", "getHouseRules", [B.id]],
    ["saveSiteHouseRules(B)", "saveSiteHouseRules", [B.id, { rules: [], occupantGender: "male", petsPolicy: "allowed", couplesAllowed: true }]],
    ["saveSiteHouseRules(A, ruleB)", "saveSiteHouseRules", [A.id, { rules: [{ id: B.houseRule, notes: "HACK" }], petsPolicy: null }]],
    ["createHouseRuleType(B)", "createHouseRuleType", [B.id, { label: "HACK", category: "other" }]],
    ["updateHouseRuleType(B, ruleB)", "updateHouseRuleType", [B.id, B.houseRule, { label: "HACK", category: "other" }]],
    ["updateHouseRuleType(A, ruleB)", "updateHouseRuleType", [A.id, B.houseRule, { label: "HACK", category: "other" }]],
    ["deleteHouseRuleType(B, ruleB)", "deleteHouseRuleType", [B.id, B.houseRule]],
    ["deleteHouseRuleType(A, ruleB)", "deleteHouseRuleType", [A.id, B.houseRule]],
    ["createUnit(B)", "createUnit", [F({ site_id: B.id, name: "HACK", unit_type: "private_room", letting_mode: "monthly" })]],
    ["updateUnit(uB, site B)", "updateUnit", [F(unitForm(B))]],
    ["updateUnit(uB, site A)", "updateUnit", [F(unitForm(B, { site_id: A.id }))]],
    ["updateUnit(uB, no site)", "updateUnit", [F(unitForm(B, { site_id: "" }))]],
    ["createItem(B)", "createItem", [B.id, F({ name: "HACK" })]],
    ["createPlan(B)", "createPlan", [B.id, F({ name: "HACK" })]],
    ["addReservationItem(rB)", "addReservationItem", [B.res, F({ name: "HACK", qty: "1" })]],
    ["addReservationItem(rA, item B)", "addReservationItem", [A.res, F({ item_id: B.item, qty: "1" })]],
    ["removeReservationItem(rB, riB)", "removeReservationItem", [B.res, B.resItem]],
    ["removeReservationItem(rA, riB)", "removeReservationItem", [A.res, B.resItem]],
    ["setReservationUtilities(rB)", "setReservationUtilities", [B.res, true]],
    ["removeDocument(rB, docB)", "removeDocument", [B.res, B.docContract]],
    ["removeDocument(rA, docB)", "removeDocument", [A.res, B.docContract]],
    ["createMembership(B)", "createMembership", [B.id, F({ site_member_id: B.sm, starts_on: "2030-01-01", ends_on: "2030-02-01" })]],
    ["createMembership(A, member B)", "createMembership", [A.id, F({ site_member_id: B.sm, starts_on: "2030-01-01", ends_on: "2030-02-01" })]],
    ["createMembership(A, plan B)", "createMembership", [A.id, F({ site_member_id: A.sm, starts_on: "2030-01-01", ends_on: "2030-02-01", plan_id: B.plan })]],
    ["listSiteMembers(B)", "listSiteMembers", [B.id]],
    ["getSiteMember(B, smB)", "getSiteMember", [B.id, B.sm]],
    ["addSiteMember(B)", "addSiteMember", [B.id, F({ name: "HACK", email: `hack-${RUN}@test.invalid` })]],
    ["updateSiteMember(B, smB)", "updateSiteMember", [B.id, B.sm, F({ status: "inactive", company_name: "HACK" })]],
    ["updateSiteMember(A, smB)", "updateSiteMember", [A.id, B.sm, F({ status: "inactive", company_name: "HACK" })]],
    ["updateSiteMember(A, smB) profile", "updateSiteMember", [A.id, B.sm, F({ status: "active", nickname: "HACK", profession: "HACK", telegram: "hack_hack" })]],
    ["updatePlan(B, planB)", "updatePlan", [B.id, B.plan, F({ name: "HACK", price: "1", period: "monthly" })]],
    ["updatePlan(A, planB)", "updatePlan", [A.id, B.plan, F({ name: "HACK", price: "1", period: "monthly" })]],
    ["setPlanStatus(B, planB)", "setPlanStatus", [B.id, B.plan, "retired"]],
    ["setPlanStatus(A, planB)", "setPlanStatus", [A.id, B.plan, "retired"]],
    ["updateSiteMember(A, smA → group B)", "updateSiteMember", [A.id, A.sm, F({ status: "active", group_id: B.group })]],
    ["listMemberGroups(B)", "listMemberGroups", [B.id]],
    ["getMemberGroup(B, gB)", "getMemberGroup", [B.id, B.group]],
    ["createMemberGroup(B)", "createMemberGroup", [B.id, F({ name: `HACK ${RUN}` })]],
    ["updateMemberGroup(B, gB)", "updateMemberGroup", [B.id, B.group, F({ name: "HACK", status: "archived" })]],
    ["updateMemberGroup(A, gB)", "updateMemberGroup", [A.id, B.group, F({ name: "HACK", status: "archived" })]],
    ["setMembersGroup(B, gB)", "setMembersGroup", [B.id, B.group, [B.sm]]],
    ["setMembersGroup(A, gB, smA)", "setMembersGroup", [A.id, B.group, [A.sm]]],
    ["setMembersGroup(A, gA, smB)", "setMembersGroup", [A.id, A.group, [B.sm]]],
    ["setMembersGroup(A, none, smB)", "setMembersGroup", [A.id, null, [B.sm]]],
    ["createGroupMemberships(B, gB)", "createGroupMemberships", [B.id, B.group, F({ member_id: B.sm, starts_on: "2030-01-01", ends_on: "2030-01-31" })]],
    ["createGroupMemberships(A, gB)", "createGroupMemberships", [A.id, B.group, F({ member_id: A.sm, starts_on: "2030-01-01", ends_on: "2030-01-31" })]],
    ["createGroupMemberships(A, gA, smB)", "createGroupMemberships", [A.id, A.group, F({ member_id: B.sm, starts_on: "2030-01-01", ends_on: "2030-01-31" })]],
    ["createGroupMemberships(A, gA, plan B)", "createGroupMemberships", [A.id, A.group, F({ member_id: A.sm, plan_id: B.plan, starts_on: "2030-01-01", ends_on: "2030-01-31" })]],
    ["renewGroupMemberships(B, gB)", "renewGroupMemberships", [B.id, B.group, [B.sm]]],
    ["renewGroupMemberships(A, gA, smB)", "renewGroupMemberships", [A.id, A.group, [B.sm]]],
    ["setGroupMembershipsStatus(B, gB)", "setGroupMembershipsStatus", [B.id, B.group, [B.gmem], "cancelled"]],
    ["setGroupMembershipsStatus(A, gA, mB)", "setGroupMembershipsStatus", [A.id, A.group, [B.gmem], "cancelled"]],
    ["settleGroupMemberships(B, gB)", "settleGroupMemberships", [B.id, B.group, [B.gmem]]],
    ["settleGroupMemberships(A, gA, mB)", "settleGroupMemberships", [A.id, A.group, [B.gmem]]],
    ["setMembershipStatus(A, mB)", "setMembershipStatus", [A.id, B.mem, "cancelled"]],
    ["setMembershipStatus(B, mB)", "setMembershipStatus", [B.id, B.mem, "cancelled"]],
    ["setMembershipPayment(A, mB)", "setMembershipPayment", [A.id, B.mem, "pending_verification"]],
    ["setMembershipPayment(B, mB)", "setMembershipPayment", [B.id, B.mem, "pending_verification"]],
    ["createEvent(B)", "createEvent", [B.id, F({ title: "HACK", starts_at: "2030-01-01T09:00", ends_at: "2030-01-01T10:00" })]],
    ["bookRoomForEvent(A, eB, uA)", "bookRoomForEvent", [A.id, B.event, A.unit, T1, T2, 0]],
    ["bookRoomForEvent(B, eB, uB)", "bookRoomForEvent", [B.id, B.event, B.unit, T1, T2, 0]],
    ["createSiteReservation(B, roomB)", "createSiteReservation", [B.id, F({ unit_id: B.room, tenant_name: "HACK", date: "2031-02-01", start_time: "10:00", end_time: "11:00" })]],
    ["createSiteReservation(A, roomB)", "createSiteReservation", [A.id, F({ unit_id: B.room, tenant_name: "HACK", date: "2031-02-01", start_time: "10:00", end_time: "11:00" })]],
    ["cancelSiteReservation(shortB)", "cancelSiteReservation", [B.shortRes]],
    ["markReservationPaid(shortB)", "markReservationPaid", [B.shortRes]],
    ["cancelPaidReservation(shortB)", "cancelPaidReservation", [B.shortRes, F({ refund_amount: "0" })]],
    ["setUnitMembersOnly(roomB)", "setUnitMembersOnly", [B.room, true]],
    ["setSiteAmenityMembersOnly(B)", "setSiteAmenityMembersOnly", [B.id, amen[0], true]],
    // Tahap 1 storefront: listing a unit or a plan of another site.
    ["setUnitListing(roomB)", "setUnitListing", [B.room, { listed: false, description: "HACK" }]],
    ["setPlanListed(planB)", "setPlanListed", [B.plan, false]],
    // Tahap 2 inquiries: another site's inquiry, list, or membership.
    ["listInquiries(B)", "listInquiries", [B.id]],
    // Tahap 3 marketplace bookings: another site's queue, approval, rejection.
    ["listAwaitingApprovals(B)", "listAwaitingApprovals", [B.id]],
    ["approveMarketplaceBooking(mktB)", "approveMarketplaceBooking", [B.mkt]],
    ["rejectMarketplaceBooking(mktB)", "rejectMarketplaceBooking", [B.mkt, "HACK"]],
    ["membershipOptionsForInquiry(B)", "membershipOptionsForInquiry", [B.id]],
    ["markInquiryContacted(inqB)", "markInquiryContacted", [B.inq]],
    ["markInquiryLost(inqB)", "markInquiryLost", [B.inq, "HACK"]],
    ["linkInquiryMembership(inqB, memB)", "linkInquiryMembership", [B.inq2, B.mem]],
    ["linkInquiryMembership(inqA, memB)", "linkInquiryMembership", [A.inq2, B.mem]],
    ["recordReservationPayment(shortB)", "recordReservationPayment", [B.shortRes, F({ amount: "1000" })]],
    ["recordReservationPayment(contractB)", "recordReservationPayment", [B.res, F({ amount: "1000" })]],
    ["setEventStatus(A, eB)", "setEventStatus", [A.id, B.event, "cancelled"]],
    ["setEventStatus(B, eB)", "setEventStatus", [B.id, B.event, "cancelled"]],
    ["listSiteSales(B)", "listSiteSales", [B.id]],
    ["createSiteSale(B)", "createSiteSale", [B.id, F({ lines: JSON.stringify([{ item_id: B.item, qty: 1 }]) })]],
    ["createSiteSale(A, item B)", "createSiteSale", [A.id, F({ lines: JSON.stringify([{ item_id: B.item, qty: 1 }]) })]],
    ["createSiteSale(A, member B)", "createSiteSale", [A.id, F({ site_member_id: B.sm, lines: JSON.stringify([{ item_id: A.item, qty: 1 }]) })]],
    ["settleSiteSale(saleB)", "settleSiteSale", [B.sale]],
    ["listBundles(B)", "listBundles", [B.id]],
    ["getFolio(B, smB)", "getFolio", [B.id, { kind: "member", id: B.sm }]],
    ["getFolio(A, smB)", "getFolio", [A.id, { kind: "member", id: B.sm }]],
    ["listFolios(B)", "listFolios", [B.id]],
    ["recordFolioPayment(B, smB)", "recordFolioPayment", [B.id, F({ holder_kind: "member", holder_id: B.sm, amount: "1000" })]],
    ["recordFolioPayment(A, smB)", "recordFolioPayment", [A.id, F({ holder_kind: "member", holder_id: B.sm, amount: "1000" })]],
    ["setCreditLimit(B, smB)", "setCreditLimit", [B.id, F({ holder_kind: "member", holder_id: B.sm, credit_limit: "1" })]],
    ["setCreditLimit(A, smB)", "setCreditLimit", [A.id, F({ holder_kind: "member", holder_id: B.sm, credit_limit: "1" })]],
    ["adjustFolioCharge(B, chargeB)", "adjustFolioCharge", [B.id, F({ charge_id: B.charge, kind: "correction", amount: "1000", reason: "HACK" })]],
    ["adjustFolioCharge(A, chargeB)", "adjustFolioCharge", [A.id, F({ charge_id: B.charge, kind: "correction", amount: "1000", reason: "HACK" })]],
    ["getFolioStatement(A, smB)", "getFolioStatement", [A.id, { kind: "member", id: B.sm }, "2020-01-01", "2040-01-01"]],
    ["createMembership(A, folio, member B)", "createMembership", [A.id, F({ site_member_id: B.sm, folio: "member", starts_on: "2030-01-01", ends_on: "2030-02-01" })]],
    ["createSiteSale(A, folio smB)", "createSiteSale", [A.id, F({ site_member_id: B.sm, folio: "member", lines: JSON.stringify([{ item_id: A.item, qty: 1 }]) })]],
    ["createBundle(B)", "createBundle", [B.id, F({ name: "HACK", price: "1", components: JSON.stringify([{ item_id: B.item, qty: 1 }]) })]],
    ["createBundle(A, item B)", "createBundle", [A.id, F({ name: "HACK", price: "1", components: JSON.stringify([{ item_id: B.item, qty: 1 }]) })]],
    ["createBundle(A, unit B)", "createBundle", [A.id, F({ name: "HACK", price: "1", units: JSON.stringify([{ unit_id: B.room, qty: 1 }]), components: JSON.stringify([{ item_id: A.item, qty: 1 }]), amenities: "[]", extra_costs: "[]" })]],
    ["setBundleStatus(bundleB)", "setBundleStatus", [B.bundle, "retired"]],
    ["createSiteSale(A, bundle B)", "createSiteSale", [A.id, F({ lines: JSON.stringify([{ bundle_id: B.goodsBundle, qty: 1 }]) })]],
    ["createSiteReservation(A, bundle B)", "createSiteReservation", [A.id, F({ bundle_id: B.bundle, tenant_name: "HACK", [`slot_date_${B.room}`]: "2031-02-02", [`slot_time_${B.room}`]: "10:00" })]],
    ["voidSiteSale(saleB)", "voidSiteSale", [B.sale, F({ reason: "HACK" })]],
    // Payment channels (20261215090000).
    ["createPaymentChannel(B)", "createPaymentChannel", [B.id, { label: `HACK ${RUN}`, method: "cash" }]],
    ["updatePaymentChannel(B, chB)", "updatePaymentChannel", [B.id, B.channel, { label: "HACK" }]],
    ["updatePaymentChannel(A, chB)", "updatePaymentChannel", [A.id, B.channel, { label: "HACK" }]],
    ["setPaymentChannelActive(B, chB)", "setPaymentChannelActive", [B.id, B.channel, false]],
    ["setPaymentChannelActive(A, chB)", "setPaymentChannelActive", [A.id, B.channel, false]],
    ["movePaymentChannel(A, chB)", "movePaymentChannel", [A.id, B.channel, "down"]],
    // Signup forms, group folio in bulk, statements (owner, 5 Dec 2026).
    ["listMemberForms(B)", "listMemberForms", [B.id]],
    ["listApplications(B)", "listApplications", [B.id]],
    ["memberApplications(B, smB)", "memberApplications", [B.id, B.sm]],
    ["createMemberForm(B)", "createMemberForm", [B.id, F({ title: "HACK", fields: "[]" })]],
    ["updateMemberForm(B, formB)", "updateMemberForm", [B.id, B.form, F({ title: "HACK", fields: "[]" })]],
    ["updateMemberForm(A, formB)", "updateMemberForm", [A.id, B.form, F({ title: "HACK", fields: "[]" })]],
    ["approveApplication(B, appB)", "approveApplication", [B.id, B.app]],
    ["approveApplication(A, appB)", "approveApplication", [A.id, B.app]],
    ["rejectApplication(A, appB)", "rejectApplication", [A.id, B.app, "HACK"]],
    ["createGroupMemberships(A, gB, folio)", "createGroupMemberships", [A.id, B.group, F({ member_id: B.sm, folio: "group", starts_on: "2031-01-01", ends_on: "2031-02-01" })]],
    ["chargeGroupMembershipsToFolio(B, gB)", "chargeGroupMembershipsToFolio", [B.id, B.group, [B.gmem]]],
    ["chargeGroupMembershipsToFolio(A, gB)", "chargeGroupMembershipsToFolio", [A.id, B.group, [B.gmem]]],
    ["chargeGroupMembershipsToFolio(A, gA, memB)", "chargeGroupMembershipsToFolio", [A.id, A.group, [B.gmem]]],
    ["sendFolioStatementEmail(B, smB)", "sendFolioStatementEmail", [B.id, F({ holder_kind: "member", holder_id: B.sm })]],
    ["sendFolioStatementEmail(A, smB)", "sendFolioStatementEmail", [A.id, F({ holder_kind: "member", holder_id: B.sm })]],
    ["prepareFolioStatementTelegramShare(A, gB)", "prepareFolioStatementTelegramShare", [A.id, F({ holder_kind: "group", holder_id: B.group })]],
    ["sendFolioStatementTelegram(A, smB)", "sendFolioStatementTelegram", [A.id, F({ holder_kind: "member", holder_id: B.sm })]],
    ["sendFolioStatementTelegram(B, smB)", "sendFolioStatementTelegram", [B.id, F({ holder_kind: "member", holder_id: B.sm })]],
    // Site images (20261209090000).
    ["listSitePhotos(B)", "listSitePhotos", [B.id]],
    ["setSiteBrandImage(B, logo)", "setSiteBrandImage", [B.id, "logo", F({ remove: "1" })]],
    ["addSitePhoto(B, floor plan)", "addSitePhoto", [B.id, F({ kind: "floor_plan" })]],
    ["addSitePhoto(A, unit B)", "addSitePhoto", [A.id, F({ kind: "unit", unit_id: B.unit })]],
    ["deleteSitePhoto(A, photoB)", "deleteSitePhoto", [A.id, B.photo]],
    ["deleteSitePhoto(B, photoB)", "deleteSitePhoto", [B.id, B.photo]],
    ["updateSitePhoto(A, photoB)", "updateSitePhoto", [A.id, B.photo, "HACK"]],
    ["listStatementSends(B, smB)", "listStatementSends", [B.id, { kind: "member", id: B.sm }]],
    ["setFolioStatementAuto(B)", "setFolioStatementAuto", [B.id, false]],
    ["inviteSiteStaffForm(B)", "inviteSiteStaffForm", [null, F({ site_id: B.id, role: "finance", email: `hack-${RUN}@test.invalid` })]],
    ["revokeSiteStaffRoleForm(B)", "revokeSiteStaffRoleForm", [null, F({ site_id: B.id, user_id: users.staffB.id, role: "front_office" })]],
    ["revokeSiteStaffInviteForm(B)", "revokeSiteStaffInviteForm", [null, F({ invite_id: B.invite })]],
  ];
  console.log(`Cross-site: ${CROSS.length} actions × ${A_SIDE.length} people`);
  for (const [label, name, args] of CROSS) {
    for (const who of A_SIDE) {
      const r = await call(name, args, who);
      check(refused(r) && !r.text.includes(B.name), `cross-site ${label}: ${who} refused (HTTP ${r.status})`);
    }
  }
  const CROSS_ROUTES = [
    ["GET", `/api/admin/coworking/documents?id=${B.docContract}`, null, "GET contract B"],
    ["GET", `/api/admin/coworking/documents?id=${B.docInvoice}`, null, "GET invoice B"],
    ["POST", "/api/admin/coworking/documents", { reservation_id: B.res }, "POST reservation B"],
    ["POST", "/api/admin/coworking/documents", { reservation_id: B.res, site_id: A.id }, "POST reservation B claiming site A"],
    ["POST", "/api/admin/coworking/documents", { unit_id: B.unit }, "POST unit B"],
    ["POST", "/api/admin/coworking/documents", { unit_id: B.unit, site_id: A.id }, "POST unit B claiming site A"],
    ["POST", "/api/admin/coworking/documents", { site_id: B.id }, "POST site B"],
  ];
  for (const [method, p, body, label] of CROSS_ROUTES) {
    for (const who of [...A_SIDE, "superadmin"]) {
      // superadmin reaches B; only the mismatched claims must be refused for them
      const mismatch = body && body.site_id === A.id;
      if (who === "superadmin" && !mismatch) continue;
      const status = await route(method, p, who, body ? fdBody(body) : undefined);
      check(status === 404, `cross-site route ${label}: ${who} → 404 (got ${status})`);
    }
  }
  // A's reservation claiming site B — the record wins, so an A person with documents still gets 404.
  check(await route("POST", "/api/admin/coworking/documents", "back_office", fdBody({ reservation_id: A.res, site_id: B.id })) === 404,
    "route POST reservation A claiming site B: back_office → 404");
  const CROSS_PAGES = [`/site/${B.slug}`, `/site/${B.slug}/dashboard`, `/site/${B.slug}/members`, `/site/${B.slug}/members/${B.sm}`, `/site/${A.slug}/members/${B.sm}`, `/site/${B.slug}/members/grup/${B.group}`, `/site/${A.slug}/members/grup/${B.group}`, `/site/${B.slug}/calendar`, `/site/${B.slug}/staff`, `/site/booking/${B.code}`, `/site/${B.id}`,
    `/site/${B.slug}/reception`, `/site/${B.slug}/permintaan`, `/site/${B.slug}/facilities`, `/site/${B.slug}/billing`, `/site/${B.slug}/sales-report`, `/site/${B.slug}/buku`, `/site/${B.slug}/prices`, `/site/${B.slug}/photos`, `/site/${B.slug}/payment-channels`,
    `/site/${B.slug}/folio`, `/site/${B.slug}/folio/m-${B.sm}`, `/site/${A.slug}/folio/m-${B.sm}`, `/site/${A.slug}/folio/g-${B.group}`,
    `/site/${B.slug}/folio/m-${B.sm}/tagihan`, `/site/${A.slug}/folio/m-${B.sm}/tagihan`,
    `/site/${B.slug}/members/formulir/${B.form}/qr`, `/site/${A.slug}/members/formulir/${B.form}/qr`,
    // House rules sheet and contract annex (owner, 6 Dec 2026).
    `/site/${B.slug}/peraturan`, `/site/${B.slug}/peraturan?reservasi=${B.res}`, `/site/${A.slug}/peraturan?reservasi=${B.res}`,
    `/api/site/${B.slug}/member-photo?member=${B.sm}`, `/api/site/${A.slug}/member-photo?member=${B.sm}`,
    `/api/site/${B.slug}/photo?photo=${B.photo}`, `/api/site/${A.slug}/photo?photo=${B.photo}`, `/api/site/${B.slug}/photo?brand=logo`, `/api/site/${B.slug}/photo?brand=hero`, `/api/site/${B.slug}/buku`];
  for (const p of CROSS_PAGES) {
    for (const who of A_SIDE) {
      const r = await page(p, who);
      check(r.status !== 200 && !r.text.includes(B.name), `cross-site page ${p.replace(RUN, "…")}: ${who} refused (HTTP ${r.status})`);
    }
  }
  const after = await snapshotB();
  check(before === after, "site B's rows are unchanged after every cross-site attempt");

  // ── 2b. the shared account's profile (20261216090000) ───────────────────
  // nobody is a member of A and of B and has signed in: their profile is
  // theirs. A's staff saving A's own member row change A's fields, never the
  // profile B sees — and the answer says only that the member keeps it.
  {
    const prof = () => one("select nickname, profession, telegram from users where id=$1", [users.nobody.id]);
    const was = await prof();
    const r = await call("updateSiteMember", [A.id, A.sm, F({ status: "active", company_name: `Perusahaan A`, nickname: "Dari A", profession: "Diubah A", telegram: "dari_site_a" })], "front_office");
    const now = await prof();
    check(JSON.stringify(was) === JSON.stringify(now), "staff of A cannot change the profile of a member who has signed in");
    check(/diatur oleh member sendiri/.test(r.text) && !r.text.includes(B.name) && !r.text.includes(B.slug) && !/site lain/i.test(r.text),
      "…and are told only that the member keeps it — nothing about site B");
    check((await one("select company_name from site_members where id=$1", [A.sm])).company_name === "Perusahaan A", "…while A's own fields are saved");
    const pageA = await page(`/site/${A.slug}/members/${A.sm}`, "front_office");
    check(pageA.status === 200 && /data-profile-locked="member"/.test(pageA.text) && !pageA.text.includes(B.name),
      "A's member page shows the profile read-only, \"diatur oleh member\", without naming B");
  }

  // ── 3. matrix on A ──────────────────────────────────────────────────────
  const freshResItem = async () => (await one("insert into reservation_items(reservation_id, name, qty) values ($1,'Tmp',1) returning id", [A.res])).id;
  const freshDoc = async () => (await one("insert into coworking_documents(reservation_id, kind, file_key, file_name, content_type, size_bytes) values ($1,'other',$2,'t.pdf','application/pdf',1) returning id", [A.res, `iso/A/tmp-${crypto.randomUUID()}`])).id;
  // An unpaid short booking on A at a fresh hour, for actions that record money.
  const freshShortRes = async () => {
    const t = Date.UTC(2033, 0, 1) + Math.floor(Math.random() * 1e6) * 3600000;
    return (await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status)
      values ($1,$2,'Tmp', $3, $4, 'hourly', 150000, 150000, true, 'confirmed', 'unpaid') returning id`,
      [`CW-PAY-${crypto.randomUUID().slice(0, 8)}`.toUpperCase(), A.room, new Date(t).toISOString(), new Date(t + 3600000).toISOString()])).id;
  };
  const freshInvite = async () => (await one("insert into site_staff_invites(site_id, role, email, token_hash, expires_at) values ($1,'finance',$2,$3, now()+interval '1 day') returning id", [A.id, `tmp-${crypto.randomUUID()}@test.invalid`, crypto.randomUUID()])).id;
  const freshFo2 = async () => { await q("insert into site_staff(site_id, user_id, role) values ($1,$2,'front_office') on conflict do nothing", [A.id, users.fo2.id]); return users.fo2.id; };

  // [action, args (or async () => args), anyOf]
  const MATRIX = [
    ["getSite", [A.id], ["site.view"]],
    ["getAmenityAssignments", [A.id], ["site.view"]],
    ["getSiteDashboard", [A.id], ["site.view"]],
    ["getSiteCalendar", [A.id], ["site.reservations.view"]],
    ["getReservationDetail", [A.res], ["site.reservations.view"]],
    ["listPlans", [A.id], ["site.members.view", "site.catalog"]],
    ["listMemberships", [A.id], ["site.members.view"]],
    ["listItems", [A.id], ["site.reservations", "site.catalog"]],
    ["listSiteStaff", [A.id], ["site.staff"]],
    ["updateSite", [F({ id: A.id })], ["site.settings"]],
    ["setSiteAmenities", [A.id, [amen[0], A.amenType]], ["site.settings"]],
    // Empty label: validation after the guard. The type is ticked on the
    // building, so delete is refused after the guard; nothing written.
    ["createAmenityType", [A.id, { label: "", category: "other" }], ["site.settings"]],
    ["updateAmenityType", [A.id, A.amenType, { label: "", category: "other" }], ["site.settings"]],
    ["deleteAmenityType", [A.id, A.amenType], ["site.settings"]],
    // House rules: saving the set A already has is idempotent; an empty label
    // is validation after the guard; delete is refused (still ticked) after it.
    ["getHouseRules", [A.id], ["site.view"]],
    ["saveSiteHouseRules", [A.id, { rules: [{ id: A.houseRule, notes: "22.00" }], petsPolicy: null }], ["site.settings"]],
    ["createHouseRuleType", [A.id, { label: "", category: "other" }], ["site.settings"]],
    ["updateHouseRuleType", [A.id, A.houseRule, { label: "", category: "other" }], ["site.settings"]],
    ["deleteHouseRuleType", [A.id, A.houseRule], ["site.settings"]],
    ["createUnit", [F({ site_id: A.id })], ["site.units"]],
    ["updateUnit", [F({ id: A.unit, site_id: A.id })], ["site.units"]],
    ["setUnitAmenities", [A.id, A.unit, [amen[1]]], ["site.units"]],
    ["createItem", [A.id, F()], ["site.catalog"]],
    ["createPlan", [A.id, F()], ["site.catalog"]],
    ["addReservationItem", [A.res, F({ qty: "0" })], ["site.reservations"]],
    ["removeReservationItem", async () => [A.res, await freshResItem()], ["site.reservations"]],
    ["setReservationUtilities", [A.res, true], ["site.reservations"]],
    ["createMembership", [A.id, F()], ["site.members"]],
    ["listSiteMembers", [A.id], ["site.members.view"]],
    ["getSiteMember", [A.id, A.sm], ["site.members.view"]],
    // Validation after the guard: no name, so nothing is created.
    ["addSiteMember", [A.id, F({ email: "nobody@test.invalid" })], ["site.members"]],
    ["updateSiteMember", [A.id, A.sm, F({ status: "bogus" })], ["site.members"]],
    ["updatePlan", [A.id, A.plan, F({ name: "" })], ["site.catalog"]],
    ["setPlanStatus", [A.id, A.plan, "bogus"], ["site.catalog"]],
    // Groups: each reaches validation after the guard and writes nothing.
    ["listMemberGroups", [A.id], ["site.members.view"]],
    ["getMemberGroup", [A.id, A.group], ["site.members.view"]],
    ["createMemberGroup", [A.id, F({ name: "" })], ["site.members"]],
    ["updateMemberGroup", [A.id, A.group, F({ name: "" })], ["site.members"]],
    ["setMembersGroup", [A.id, A.group, []], ["site.members"]],
    ["createGroupMemberships", [A.id, A.group, F()], ["site.members"]],
    ["renewGroupMemberships", [A.id, A.group, []], ["site.members"]],
    ["setGroupMembershipsStatus", [A.id, A.group, [A.gmem], "bogus"], ["site.members"]],
    ["settleGroupMemberships", [A.id, A.group, []], ["site.billing"]],
    ["setMembershipStatus", [A.id, A.mem, "bogus"], ["site.members"]],
    ["setMembershipPayment", [A.id, A.mem, "bogus"], ["site.billing"]],
    // Payment channels: an empty name reaches validation after the guard.
    ["createPaymentChannel", [A.id, { label: "", method: "cash" }], ["site.settings"]],
    ["updatePaymentChannel", [A.id, A.channel, { label: "" }], ["site.settings"]],
    ["createEvent", [A.id, F()], ["site.events"]],
    ["bookRoomForEvent", [A.id, A.event, A.retired, T1, T2, 0], ["site.events"]],
    ["setEventStatus", [A.id, A.event, "bogus"], ["site.events"]],
    // Site A is run for someone else: since Tahap 0 its money goes to its own
    // book. A fresh unpaid booking each time, so every allowed caller really
    // records one (checked below: all of it in A's book).
    ["markReservationPaid", async () => [await freshShortRes(), A.channel], ["site.billing"]],
    // A's short booking is unpaid: an allowed caller gets "belum lunas" after
    // the guard, and nothing is posted.
    ["cancelPaidReservation", [A.shortRes, F({ refund_amount: "0" })], ["site.billing"]],
    // Superstaff and above only: not back_office, which edits units.
    ["setUnitMembersOnly", [A.room, false], ["site.member_rules"]],
    ["setSiteAmenityMembersOnly", [A.id, amen[0], false], ["site.member_rules"]],
    // Tahap 1 storefront: what a building shows the public is site.settings.
    // Unlisting always passes the gate, so allowed callers succeed.
    ["setUnitListing", [A.room, { listed: false, description: "" }], ["site.settings"]],
    ["setPlanListed", [A.plan, false], ["site.settings"]],
    // Tahap 2 inquiries: the desk, site.reservations or site.members. An
    // allowed caller after the first finds the inquiry handled — an error
    // after the guard, not a refusal; an empty reason is refused after it.
    ["listInquiries", [A.id], ["site.reservations", "site.members"]],
    // Tahap 3: the desk (site.reservations) answers marketplace bookings. A
    // fresh waiting booking for each approval; an empty reason is refused
    // after the guard.
    ["listAwaitingApprovals", [A.id], ["site.reservations"]],
    ["approveMarketplaceBooking", async () => [(await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status, source, approval, expires_at)
      values ($1,$2,'Tamu', $3, $4, 'hourly', 150000, 150000, true, 'pending', 'unpaid', 'marketplace', 'awaiting', now() + interval '1 day') returning id`,
      [`CW-MKA-${crypto.randomUUID().slice(0, 8)}`.toUpperCase(), A.room, ...(() => { const h = Math.floor(Math.random() * 1e6); const t = Date.UTC(2034, 0, 1) + h * 3600000; return [new Date(t).toISOString(), new Date(t + 3600000).toISOString()]; })()])).id], ["site.reservations"]],
    ["rejectMarketplaceBooking", [A.mkt, ""], ["site.reservations"]],
    ["membershipOptionsForInquiry", [A.id], ["site.reservations", "site.members"]],
    ["markInquiryContacted", [A.inq], ["site.reservations", "site.members"]],
    ["markInquiryLost", [A.inq, ""], ["site.reservations", "site.members"]],
    ["linkInquiryMembership", [A.inq2, A.mem], ["site.reservations", "site.members"]],
    // Likewise a fresh booking each time; the payment lands in A's book.
    ["recordReservationPayment", async () => [await freshShortRes(), F({ amount: "1000", payment_channel_id: A.channel })], ["site.billing"]],
    // Missing name: reaches validation after the guard and writes nothing.
    ["createSiteReservation", [A.id, F({ unit_id: A.room, date: "2031-03-01", start_time: "10:00", end_time: "11:00" })], ["site.reservations"]],
    ["cancelSiteReservation", async () => [(await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status)
      values ($1,$2,'Tmp', $3, $4, 'hourly', 150000, 150000, true, 'pending', 'unpaid') returning id`,
      [`CW-TMP-${crypto.randomUUID().slice(0, 8)}`.toUpperCase(), A.room, ...(() => { const h = Math.floor(Math.random() * 1e6); const t = Date.UTC(2032, 0, 1) + h * 3600000; return [new Date(t).toISOString(), new Date(t + 3600000).toISOString()]; })()])).id], ["site.reservations"]],
    ["removeDocument", async () => [A.res, await freshDoc()], ["site.documents"]],
    // Walk-in sales. Empty lines: validation after the guard, nothing written.
    ["listSiteSales", [A.id], ["site.reservations", "site.billing"]],
    // Bundles. No name: validation after the guard, nothing written.
    ["listBundles", [A.id], ["site.reservations", "site.catalog"]],
    // Folios. Nothing owed on A's member: an allowed payment is refused after
    // the guard and writes nothing; the limit is cleared (null), as it was.
    ["getFolio", [A.id, { kind: "member", id: A.sm }], ["site.billing", "site.members"]],
    ["listFolios", [A.id], ["site.billing", "site.members"]],
    ["recordFolioPayment", [A.id, F({ holder_kind: "member", holder_id: A.sm, amount: "1000" })], ["site.billing"]],
    ["setCreditLimit", [A.id, F({ holder_kind: "member", holder_id: A.sm, credit_limit: "" })], ["site.billing"]],
    // No reason: refused after the guard; nothing written.
    ["adjustFolioCharge", [A.id, F({ charge_id: A.charge, kind: "correction", amount: "1000", reason: "" })], ["site.billing"]],
    // Signup forms: no title → validation after the guard; nothing written.
    ["listMemberForms", [A.id], ["site.members.view"]],
    ["listApplications", [A.id], ["site.members.view"]],
    ["createMemberForm", [A.id, F({ title: "" })], ["site.members"]],
    ["updateMemberForm", [A.id, A.form, F({ title: "" })], ["site.members"]],
    // Already decided after the first allowed caller; each later one is told so.
    ["rejectApplication", [A.id, A.app, null], ["site.members"]],
    // Empty selection: validation after the guard.
    ["chargeGroupMembershipsToFolio", [A.id, A.group, []], ["site.members"]],
    // Site A has no email for its member: refused after the guard, nothing sent.
    ["listStatementSends", [A.id, { kind: "member", id: A.sm }], ["site.billing", "site.members"]],
    ["prepareFolioStatementTelegramShare", [A.id, F({ holder_kind: "member", holder_id: A.sm })], ["site.billing"]],
    // Site A's member has no connected Telegram: refused after the guard, nothing sent.
    ["sendFolioStatementTelegram", [A.id, F({ holder_kind: "member", holder_id: A.sm })], ["site.billing"]],
    ["listSitePhotos", [A.id], ["site.view"]],
    // No file: refused after the guard ("Pilih gambar.").
    ["setSiteBrandImage", [A.id, "header", F()], ["site.settings"]],
    ["setSiteBrandImage", [A.id, "hero", F()], ["site.settings"]],
    ["addSitePhoto", [A.id, F({ kind: "floor_plan" })], ["site.settings"]],
    ["addSitePhoto", [A.id, F({ kind: "unit", unit_id: A.unit })], ["site.units"]],
    ["updateSitePhoto", [A.id, A.photo, "Denah"], ["site.settings"]],
    ["createBundle", [A.id, F({ price: "1" })], ["site.catalog"]],
    ["setBundleStatus", [A.goodsBundle, "bogus"], ["site.catalog"]],
    ["createSiteSale", [A.id, F({ lines: "[]" })], ["site.reservations"]],
    // The first allowed caller settles it (into A's book); later ones are told
    // it is already paid — after the guard.
    ["settleSiteSale", [A.sale], ["site.billing"]],
    // A fresh unpaid sale each time, so each allowed caller really voids one.
    ["voidSiteSale", async () => [(await one("insert into site_sales(site_id, sale_code) values ($1,$2) returning id", [A.id, `PJ-TMP-${crypto.randomUUID().slice(0, 8)}`])).id, F()], ["site.reservations", "site.billing"]],
    ["inviteSiteStaffForm", [null, F({ site_id: A.id, role: "finance", email: "not-an-email" })], ["site.staff"]],
    ["revokeSiteStaffInviteForm", async () => [null, F({ invite_id: await freshInvite() })], ["site.staff"]],
    ["revokeSiteStaffRoleForm", async () => [null, F({ site_id: A.id, user_id: await freshFo2(), role: "front_office" })], ["site.staff"]],
  ];
  console.log(`Matrix: ${MATRIX.length} actions × ${PEOPLE.length} people`);
  const bBookBefore = (await q("select count(*)::int as n from ledger_entries where book_site_id = $1", [B.id]))[0].n;
  for (const [name, argsOrFn, need] of MATRIX) {
    for (const who of PEOPLE) {
      const args = typeof argsOrFn === "function" ? await argsOrFn() : argsOrFn;
      const allowed = canOnA(who, need);
      const r = await call(name, args, who);
      if (process.env.DEBUG_ACTIONS && allowed === refused(r)) console.log("   ·", name, who, r.status, JSON.stringify(r.text.slice(0, 300)));
      check(allowed ? !refused(r) : refused(r), `matrix ${name}: ${who} ${allowed ? "allowed" : "refused"} (HTTP ${r.status})`);
    }
  }
  // B's records never reached the ledger (every call on them was cross-site);
  // what was recorded on A sits in A's own book, none of it in Cosystem's.
  const resLedger = await q("select count(*)::int as n from ledger_entries where reservation_id = any($1::uuid[])", [[A.shortRes, B.shortRes, A.res, B.res]]);
  check(resLedger[0].n === 0, `nothing posted for A's and B's fixed bookings (${resLedger[0].n} entries)`);
  const aBook = await q(`select count(*) filter (where l.book_site_id = $1)::int as mine, count(*) filter (where l.book_site_id is distinct from $1)::int as other
    from ledger_entries l join unit_reservations r on r.id = l.reservation_id join lettable_units u on u.id = r.unit_id where u.site_id = $1`, [A.id]);
  check(aBook[0].mine > 0 && aBook[0].other === 0, `payments recorded on A sit in A's book only (${aBook[0].mine} in A's, ${aBook[0].other} elsewhere)`);
  const bBook = await q("select count(*)::int as n from ledger_entries where book_site_id = $1", [B.id]);
  check(bBook[0].n === bBookBefore, `site B's book is untouched (${bBookBefore} → ${bBook[0].n} entries)`);
  const ROUTES = [
    ["GET", `/api/admin/coworking/documents?id=${A.docContract}`, null, ["site.documents"], "GET contract A"],
    ["GET", `/api/admin/coworking/documents?id=${A.docInvoice}`, null, ["site.documents", "site.documents.view"], "GET invoice A"],
    ["POST", "/api/admin/coworking/documents", { reservation_id: A.res }, ["site.documents"], "POST reservation A (no file)"],
    ["POST", "/api/admin/coworking/documents", { unit_id: A.unit, site_id: A.id }, ["site.documents"], "POST unit A (no file)"],
    ["GET", `/api/site/${A.slug}/buku`, null, ["site.revenue"], "GET book CSV A"],
  ];
  for (const [method, p, body, need, label] of ROUTES) {
    for (const who of PEOPLE) {
      const allowed = canOnA(who, need);
      const status = await route(method, p, who, body ? fdBody(body) : undefined);
      check(allowed ? status !== 404 : status === 404, `matrix route ${label}: ${who} ${allowed ? "allowed" : "refused"} (HTTP ${status})`);
    }
  }
  const PAGES = [
    [`/site/${A.slug}`, ["site.view"]],
    [`/site/${A.slug}/reception`, ["site.reservations", "site.members"]],
    [`/site/${A.slug}/permintaan`, ["site.reservations", "site.members"]],
    [`/site/${A.slug}/members`, ["site.members.view"]],
    [`/site/${A.slug}/facilities`, ["site.view"]],
    [`/site/${A.slug}/calendar`, ["site.reservations.view"]],
    [`/site/${A.slug}/billing`, ["site.billing"]],
    [`/site/${A.slug}/sales-report`, ["site.billing"]],
    [`/site/${A.slug}/buku`, ["site.revenue"]],
    [`/site/${A.slug}/staff`, ["site.staff"]],
    [`/site/${A.slug}/prices`, ["site.units", "site.catalog"]],
    [`/site/${A.slug}/photos`, ["site.settings"]],
    [`/site/${A.slug}/payment-channels`, ["site.settings"]],
    [`/site/${A.slug}/folio`, ["site.billing", "site.members"]],
    [`/site/${A.slug}/folio/m-${A.sm}`, ["site.billing", "site.members"]],
    [`/site/${A.slug}/folio/m-${A.sm}/tagihan`, ["site.billing", "site.members"]],
    [`/site/booking/${A.code}`, ["site.reservations.view"]],
  ];
  for (const [p, need] of PAGES) {
    for (const who of PEOPLE) {
      const allowed = canOnA(who, need);
      const r = await page(p, who);
      check(allowed ? r.status === 200 : r.status !== 200, `matrix page ${p.replace(RUN, "…")}: ${who} ${allowed ? "opens" : "refused"} (HTTP ${r.status})`);
    }
  }

  // ── 4. money visibility ────────────────────────────────────────────────
  for (const who of [...A_SIDE, "superadmin", "admin_general", "admin_finance"]) {
    const perms = permsOnA(who);
    const dash = await page(`/site/${A.slug}`, who);
    check(dash.text.includes("Sewa terikat") === perms.includes("site.revenue"), `dashboard "Sewa terikat": ${who} ${perms.includes("site.revenue") ? "sees" : "does not see"} it`);
    check(dash.text.includes("Tagihan belum dibayar") === perms.includes("site.billing"), `dashboard billing tiles: ${who} ${perms.includes("site.billing") ? "sees" : "does not see"} them`);
    // The schedule moved to Finance (1 Dec 2026); that page is site.billing.
    const fin = await page(`/site/${A.slug}/billing`, who);
    check(fin.text.includes("777.000") === perms.includes("site.billing"), `finance instalment amount: ${who} ${perms.includes("site.billing") ? "sees" : "does not see"} it`);
    check(!fin.text.includes("Sewa terikat"), `finance page shows no committed rent to ${who}`);
    const bk = await page(`/site/booking/${A.code}`, who);
    for (const label of ["HPP", "Margin", "Barang terjual"]) {
      check(bk.text.includes(label) === perms.includes("site.revenue"), `booking "${label}": ${who} ${perms.includes("site.revenue") ? "sees" : "does not see"} it`);
    }
    check(bk.text.includes("Nilai kontrak"), `booking "Nilai kontrak": ${who} sees it`);
    const seesContract = perms.includes("site.documents");
    const seesInvoice = seesContract || perms.includes("site.documents.view");
    check(bk.text.includes(`KONTRAK-A-${RUN}`) === seesContract, `booking contract document: ${who} ${seesContract ? "sees" : "does not see"} it`);
    check(bk.text.includes(`INVOICE-A-${RUN}`) === seesInvoice, `booking invoice document: ${who} ${seesInvoice ? "sees" : "does not see"} it`);
    const detail = await call("getReservationDetail", [A.res], who);
    check(/"margin":null/.test(detail.text) === !perms.includes("site.revenue"), `getReservationDetail margin field: ${who} ${perms.includes("site.revenue") ? "gets a number" : "gets null"}`);
    const mem = await page(`/site/${A.slug}/members`, who);
    if (mem.status === 200) {
      check(mem.text.includes("belum lunas") === perms.includes("site.billing"), `members unpaid notice: ${who} ${perms.includes("site.billing") ? "sees" : "does not see"} it`);
    }
  }

  // ── 5. escalation ──────────────────────────────────────────────────────
  {
    const n0 = (await one("select count(*)::int n from site_staff_invites where site_id=$1 and role='superstaff'", [A.id])).n;
    const r = await call("inviteSiteStaffForm", [null, F({ site_id: A.id, role: "superstaff", email: `ss-${RUN}@test.invalid` })], "superstaff");
    const n1 = (await one("select count(*)::int n from site_staff_invites where site_id=$1 and role='superstaff'", [A.id])).n;
    check(/Hanya pemilik/.test(r.text) && n1 === n0, "superstaff cannot invite a superstaff");
    const ok = await call("inviteSiteStaffForm", [null, F({ site_id: A.id, role: "front_office", email: `fo-${RUN}@test.invalid` })], "superstaff");
    check(/\/invite\/site\//.test(ok.text), "superstaff can invite a front_office");
    const r2 = await call("revokeSiteStaffRoleForm", [null, F({ site_id: A.id, user_id: users.superstaff2.id, role: "superstaff" })], "superstaff");
    const still = await one("select count(*)::int n from site_staff where site_id=$1 and user_id=$2 and role='superstaff'", [A.id, users.superstaff2.id]);
    check(/Hanya pemilik/.test(r2.text) && still.n === 1, "superstaff cannot revoke another superstaff");
    const r3 = await call("revokeSiteStaffRoleForm", [null, F({ site_id: A.id, user_id: users.ownerA.id, role: "superstaff" })], "superstaff");
    check(/Hanya pemilik|Not found/.test(r3.text), "superstaff cannot revoke the owner");
    const r4 = await call("inviteSiteStaffForm", [null, F({ site_id: A.id, role: "superstaff", email: `ss2-${RUN}@test.invalid` })], "ownerA");
    check(/\/invite\/site\//.test(r4.text), "site owner can invite a superstaff");
  }
  {
    const valid = { id: A.id, name: A.name, status: "active", site_type: "coworking" };
    const r = await call("updateSite", [F({ ...valid, owner_id: ownerB })], "ownerA");
    const cur = await one("select owner_id from sites where id=$1", [A.id]);
    check(/Hanya superadmin/.test(r.text) && cur.owner_id === ownerA, "site owner cannot change owner_id");
    const r5 = await call("updateSite", [F({ ...valid, owner_id: ownerB })], "superstaff");
    check(/Hanya superadmin/.test(r5.text) && (await one("select owner_id from sites where id=$1", [A.id])).owner_id === ownerA, "superstaff cannot change owner_id");
    const r6 = await call("updateSite", [F({ ...valid, owner_id: ownerB })], "admin_general");
    check(/Hanya superadmin/.test(r6.text) && (await one("select owner_id from sites where id=$1", [A.id])).owner_id === ownerA, "admin_general cannot change owner_id");
    const r7 = await call("updateSite", [F({ ...valid, notes: `edited-${RUN}` })], "back_office");
    check(!refused(r7) && (await one("select notes, owner_id from sites where id=$1", [A.id])).notes === `edited-${RUN}`
      && (await one("select owner_id from sites where id=$1", [A.id])).owner_id === ownerA, "back_office edits site details without touching owner_id");
    const r8 = await call("updateSite", [F({ ...valid, owner_id: ownerB })], "superadmin");
    check(!refused(r8) && (await one("select owner_id from sites where id=$1", [A.id])).owner_id === ownerB, "superadmin can change owner_id");
    await q("update sites set owner_id=$1 where id=$2", [ownerA, A.id]);
    const c1 = await call("createSite", [F({ name: `SITEISO-C-${RUN}`, owner_id: ownerA })], "admin_general");
    check(/Hanya superadmin/.test(c1.text) && !(await one("select 1 x from sites where name=$1", [`SITEISO-C-${RUN}`])), "admin_general cannot set owner_id when creating a site");
    for (const who of ["ownerA", "superstaff", "back_office"]) {
      const c = await call("createSite", [F({ name: `SITEISO-D-${who}-${RUN}` })], who);
      check(!(await one("select 1 x from sites where name=$1", [`SITEISO-D-${who}-${RUN}`])) && (c.status >= 500 || /permission|signed in as staff/.test(c.text)), `${who} cannot create a site (HTTP ${c.status})`);
    }
    for (const who of ["ownerA", "superstaff", "admin_general"]) {
      const lo = await call("listOwnerOptions", [], who);
      check(lo.status >= 500 || /Admin access required/.test(lo.text), `listOwnerOptions refused for ${who}`);
    }
  }
  {
    // revocation takes effect on the next request
    await freshFo2();
    const cookieFo2 = cookies.fo2;
    const okBefore = await call("createMembership", [A.id, F()], "fo2");
    check(!refused(okBefore), "fo2 (front_office) can create memberships before revocation");
    const rv = await call("revokeSiteStaffRoleForm", [null, F({ site_id: A.id, user_id: users.fo2.id, role: "front_office" })], "ownerA");
    check(/"success":true/.test(rv.text), "owner revokes fo2's front_office role");
    const okAfter = await call("createMembership", [A.id, F()], "fo2");
    check(refused(okAfter), "fo2 is refused on the very next request (same session cookie)");
    check(cookies.fo2 === cookieFo2, "…with the same session, not a new sign-in");
    const pg = await page(`/site/${A.slug}`, "fo2");
    check(pg.status !== 200, "fo2's site page is refused after revocation");

    await q("update owners set portal_access='revoked' where id=$1", [ownerA]);
    const g = await call("getSite", [A.id], "ownerA");
    check(refused(g), "a site owner whose portal access is revoked is refused on the next request");
    await q("update owners set portal_access='active' where id=$1", [ownerA]);
    const g2 = await call("getSite", [A.id], "ownerA");
    check(!refused(g2), "…and allowed again once restored");
  }

  // ── 6. invites ──────────────────────────────────────────────────────────
  {
    const mk = async (email, role = "back_office") => {
      const r = await call("inviteSiteStaffForm", [null, F({ site_id: A.id, role, email })], "ownerA");
      const m = r.text.match(/\/invite\/site\/([A-Za-z0-9_-]{20,})/);
      return m ? m[1] : null;
    };
    const accept = (token, who) => call("acceptSiteStaffInvite", [null, F({ token })], who);
    const isStaff = async (who, role) => !!(await one("select 1 x from site_staff where site_id=$1 and user_id=$2 and role=$3", [A.id, users[who].id, role]));

    const tok = await mk(users.inviteeX.email.toUpperCase()); // stored lower-cased
    check(!!tok, "owner gets an invite link");
    const row = await one("select * from site_staff_invites where token_hash=$1", [crypto.createHash("sha256").update(tok ?? "").digest("hex")]);
    check(!!row && row.email === users.inviteeX.email.toLowerCase() && !JSON.stringify(row).includes(tok), "only the token's hash is stored, email lower-cased");

    const wrong = await accept(crypto.randomBytes(32).toString("base64url"), "inviteeX");
    check(/tidak valid/.test(wrong.text) && !(await isStaff("inviteeX", "back_office")), "wrong token is refused");
    const other = await accept(tok, "inviteeY");
    if (process.env.DEBUG_ACTIONS) console.log("   · accept other", other.status, other.text.slice(0, 1500));
    check(/email lain/.test(other.text) && !(await isStaff("inviteeY", "back_office")), "another account's email is refused");
    const good = await accept(tok, "inviteeX");
    check(!!good.redirect && await isStaff("inviteeX", "back_office"), `the invited account redeems it (redirect ${good.redirect})`);
    const twice = await accept(tok, "inviteeX");
    check(/sudah dipakai/.test(twice.text), "the same invite cannot be used twice");
    const g = await call("getSite", [A.id], "inviteeX");
    const gB = await call("getSite", [B.id], "inviteeX");
    check(!refused(g) && refused(gB), "the new back_office reaches site A and not site B");

    const tokE = await mk(users.inviteeZ.email);
    await q("update site_staff_invites set expires_at = now() - interval '1 minute' where token_hash=$1", [crypto.createHash("sha256").update(tokE).digest("hex")]);
    const exp = await accept(tokE, "inviteeZ");
    check(/kedaluwarsa/.test(exp.text) && !(await isStaff("inviteeZ", "back_office")), "an expired invite is refused");

    const tokR = await mk(users.inviteeZ.email, "finance");
    const idR = (await one("select id from site_staff_invites where token_hash=$1", [crypto.createHash("sha256").update(tokR).digest("hex")])).id;
    const rv = await call("revokeSiteStaffInviteForm", [null, F({ invite_id: idR })], "ownerA");
    check(/"success":true/.test(rv.text), "owner revokes an open invite");
    const revd = await accept(tokR, "inviteeZ");
    check(/dicabut/.test(revd.text) && !(await isStaff("inviteeZ", "finance")), "a revoked invite is refused");

    // An account under the invited address whose email is not confirmed:
    // registering someone else's address does not make you them.
    const tokU = await mk(users.inviteeU.email, "front_office");
    await q("update auth.users set email_confirmed_at = null where id=$1", [users.inviteeU.id]);
    const unconf = await accept(tokU, "inviteeU");
    check(/belum dikonfirmasi/.test(unconf.text) && !(await isStaff("inviteeU", "front_office")), "an unconfirmed email cannot redeem an invite");
    const stillOpen = await one("select redeemed_at from site_staff_invites where token_hash=$1", [crypto.createHash("sha256").update(tokU).digest("hex")]);
    check(stillOpen.redeemed_at === null, "…and the invite is not consumed by the attempt");
    await q("update auth.users set email_confirmed_at = now() where id=$1", [users.inviteeU.id]);
    const conf = await accept(tokU, "inviteeU");
    check(!!conf.redirect && await isStaff("inviteeU", "front_office"), "once confirmed, the same invite redeems");

    const page1 = await fetch(`${BASE}/invite/site/${tok}`, { redirect: "manual" });
    check(page1.status >= 300 && page1.status < 400 && /auth\/login/.test(page1.headers.get("location") ?? ""), "signed-out visitor to an invite is sent to sign in, then back");
  }

  // ── 6b. the invite table and function are service-role only ────────────
  {
    const anon = createClient(SUPA, ANON, { auth: { persistSession: false } });
    const sel = await anon.from("site_staff_invites").select("id").limit(1);
    check(!!sel.error, `anon cannot read site_staff_invites (${sel.error?.code ?? "no error"})`);
    const rpc = await anon.rpc("redeem_site_staff_invite", { p_token_hash: "x", p_user_id: users.nobody.id });
    check(!!rpc.error && !/invite_/.test(rpc.error.message), `anon cannot execute redeem_site_staff_invite (${rpc.error?.code ?? "no error"})`);
    const g = await one(`select has_function_privilege('authenticated','public.redeem_site_staff_invite(text,uuid)','execute') a,
      has_table_privilege('authenticated','public.site_staff_invites','select') b,
      has_table_privilege('authenticated','public.site_staff','select') c,
      (select relrowsecurity from pg_class where oid='public.site_staff_invites'::regclass) rls`);
    check(!g.a && !g.b && !g.c && g.rls, "authenticated holds no grant on site_staff / site_staff_invites / redeem; RLS on");
  }

  // ── 7. B4: createMembership ignores payment_status ─────────────────────
  {
    const n0 = (await one("select count(*)::int n from ledger_entries")).n;
    const name = `B4-${RUN}`;
    const r = await call("createMembership", [A.id, F({ site_member_id: A.sm, notes: name, starts_on: "2030-01-01", ends_on: "2030-12-31", price: "100000", status: "active", payment_status: "paid" })], "front_office");
    const m = await one("select payment_status from memberships where notes=$1", [name]);
    const n1 = (await one("select count(*)::int n from ledger_entries")).n;
    check(!refused(r) && m?.payment_status === "unpaid", "createMembership with payment_status=paid stores it unpaid");
    check(n1 === n0, "…and posts nothing to the ledger");
  }

  // ── 7b. a paid membership cannot leave 'paid' (no refund policy yet) ───
  {
    const name = `PAID-${RUN}`;
    const [{ id: mid }] = await q(`insert into memberships(membership_code, site_id, member_name, starts_on, ends_on, price, period, status, payment_status)
      values ($1,$2,$3, current_date, current_date + 30, 250000, 'monthly', 'pending', 'unpaid') returning id`, [`MB-PAID-${RUN}`, A.id, name]);
    const refundedFromUnpaid = await call("setMembershipPayment", [A.id, mid, "refunded"], "superadmin");
    check(/Refund membership belum/.test(refundedFromUnpaid.text)
      && (await one("select payment_status from memberships where id=$1", [mid])).payment_status === "unpaid",
      "'refunded' is refused even from unpaid (superadmin)");
    const settle = await call("setMembershipPayment", [A.id, mid, "paid", A.channel], "finance");
    check(!refused(settle) && (await one("select payment_status from memberships where id=$1", [mid])).payment_status === "paid",
      "finance settles a membership to paid through settle_membership_payment");
    const ledger0 = JSON.stringify(await q("select id from ledger_entries order by id"));
    for (const who of ["finance", "ownerA", "superstaff", "admin_finance", "superadmin"]) {
      for (const to of ["refunded", "unpaid", "pending_verification"]) {
        const r = await call("setMembershipPayment", [A.id, mid, to], who);
        const st = (await one("select payment_status from memberships where id=$1", [mid])).payment_status;
        check(/Refund membership belum/.test(r.text) && st === "paid", `paid → ${to} refused for ${who} (still ${st})`);
      }
    }
    const ledger1 = JSON.stringify(await q("select id from ledger_entries order by id"));
    check(ledger0 === ledger1, "the ledger is untouched by every refused transition");
    const again = await call("setMembershipPayment", [A.id, mid, "paid", A.channel], "finance");
    check(/Sudah lunas sebelumnya/.test(again.text) && JSON.stringify(await q("select id from ledger_entries order by id")) === ledger1,
      "paid → paid again posts nothing");
    const pg = await page(`/site/${A.slug}/members`, "finance");
    check(pg.text.includes(name) && !/<option value="refunded"/.test(pg.text), "members page offers no 'refunded' option");
  }

  // ── 8. sidebar ──────────────────────────────────────────────────────────
  const sidebarHrefs = (html) => {
    const i = html.indexOf("data-app-sidebar");
    if (i < 0) return [];
    const chunk = html.slice(i, html.indexOf("</aside>", i));
    return [...chunk.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => h.startsWith("/site"));
  };
  // Owner's order (1 Dec 2026): site names on top (switcher), then the
  // active site's pages. The switcher entry for A is /site/A, the same href
  // as A's dashboard.
  const SITE_PAGES = [
    ["", ["site.view"]], ["/reception", ["site.reservations", "site.members"]], ["/permintaan", ["site.reservations", "site.members"]],
    ["/members", ["site.members.view"]], ["/tamu", ["site.members.view", "site.reservations"]], ["/formulir", ["site.members.view", "site.reservations"]],
    ["/facilities", ["site.view"]], ["/calendar", ["site.reservations.view"]], ["/billing", ["site.billing"]],
    ["/kontrak", ["site.reservations.view"]], ["/sales-report", ["site.billing"]], ["/buku", ["site.revenue"]],
    ["/staff", ["site.staff"]], ["/prices", ["site.units", "site.catalog"]],
    ["/photos", ["site.settings"]], ["/payment-channels", ["site.settings"]],
  ];
  for (const who of A_SIDE) {
    const r = await page(`/site/${A.slug}`, who);
    const hrefs = sidebarHrefs(r.text);
    const expected = SITE_PAGES.filter(([, need]) => canOnA(who, need)).map(([p]) => `/site/${A.slug}${p}`);
    check(sameSet([...new Set(hrefs)], expected), `sidebar for ${who}: exactly ${expected.map((h) => h.replace(`/site/${A.slug}`, "") || "/").join(" ")} (got ${[...new Set(hrefs)].map((h) => h.replace(`/site/${A.slug}`, "") || "/").join(" ")})`);
    check(!hrefs.some((h) => h.includes(B.slug)), `sidebar for ${who}: no link into site B`);
    check(/data-selected/.test(r.text.slice(r.text.indexOf("data-app-sidebar"))), `sidebar for ${who}: the site is marked active`);
    for (const h of expected) check((await page(h, who)).status === 200, `sidebar link ${h.replace(RUN, "…")} opens for ${who}`);
    // And the other way: a page left out of the menu is refused by the page.
    for (const [p, need] of SITE_PAGES) {
      if (canOnA(who, need)) continue;
      const st = (await page(`/site/${A.slug}${p}`, who)).status;
      check(st === 404, `${p} hidden from ${who} is refused when typed (HTTP ${st})`);
    }
  }
  {
    const old = await page(`/site/${A.slug}/dashboard`, "ownerA");
    check(old.status === 307 || old.status === 308, `old /dashboard address redirects to the site page (HTTP ${old.status})`);
    const onB = await page(`/site/${B.slug}`, "superadmin");
    const hb = sidebarHrefs(onB.text);
    check(hb.includes(`/site/${B.slug}/staff`) && !hb.includes(`/site/${A.slug}/staff`) && hb.includes(`/site/${A.slug}`),
      "superadmin on site B: B's pages in the menu, A only as a name in the switcher");
  }
  {
    const r = await page(`/site/${A.slug}`, "superadmin");
    const hrefs = sidebarHrefs(r.text);
    check(hrefs.includes("/site") && hrefs.includes(`/site/${A.slug}/staff`) && hrefs.includes(`/site/${B.slug}`), "superadmin sidebar: All sites, both sites, staff pages");
    const g = await page(`/site/${A.slug}`, "admin_general");
    check(!sidebarHrefs(g.text).includes(`/site/${A.slug}/staff`), "admin_general sidebar: no staff page");
    const l = await page("/site", "ownerA");
    check(l.status === 307 || l.status === 308, `/site for a one-site owner redirects to that site (HTTP ${l.status})`);
  }

  await db.end();
  console.log(`\n${pass.length} passed, ${fail.length} failed`);
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
