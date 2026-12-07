#!/usr/bin/env node
/**
 * House rules ("Peraturan" / "House Rules") outside the dashboard — end-to-end:
 *
 *   1. the public signup form /daftar/[token] shows them, in the reader's
 *      language (the rule wording stays the site's);
 *   2. the A4 sheet /site/[id]/peraturan, and as a contract annex with
 *      ?reservasi= (tenant, unit, signature lines) — another site's
 *      reservation is not-found, and a stranger is refused;
 *   3. the public directory on /listings (20261214090000): opt-in per site, active
 *      only, filtered by type, occupants, married couples and pets; the
 *      directory's image route opens listed sites only;
 *   4. the opt-in is set from Detail site.
 *
 *   npx supabase start && npx supabase db reset
 *   node scripts/seed-test-admin.js
 *   npm run build && npm run start
 *   NODE_PATH=/opt/node-tools/node_modules node scripts/test-house-rules-public.js
 *
 * Exits non-zero on any failure.
 */
const crypto = require("crypto");
const { chromium } = require("playwright");
const { Client } = require("pg");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const EMAIL = process.env.ADMIN_EMAIL ?? "admin@verihome.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "LocalAdmin!123";
const OUT = process.env.ARTIFACT_DIR ?? require("os").tmpdir();
const RUN = Date.now().toString(36);

const pass = [];
const fail = [];
const check = (ok, what) => (ok ? pass : fail).push(what);

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args) => (await q(sql, args))[0];
  const rule = async (code) => (await one("select id from house_rules where code=$1 and site_id is null", [code])).id;

  const mk = (name, type, listed, status = "active") =>
    one("insert into sites(name, slug, status, site_type, listed_publicly, address, opening_time, closing_time) values ($1,$2,$3,$4,$5,'Jl. Uji 1','08:00','22:00') returning id, slug, name",
      [name, name.toLowerCase(), status, type, listed]);
  const K = await mk(`KOSPUTRI-${RUN}`, "kos", true);
  const W = await mk(`COWORK-${RUN}`, "coworking", true);
  const H = await mk(`HIDDEN-${RUN}`, "kos", false);
  const C = await mk(`CLOSED-${RUN}`, "kos", true, "closed");
  const ids = [K.id, W.id, H.id, C.id];

  await q("update sites set occupant_gender='female', couples_allowed=false, pets_policy='on_request' where id=$1", [K.id]);
  await q("update sites set occupant_gender='female', pets_policy='on_request' where id = any($1::uuid[])", [[H.id, C.id]]);
  await q("update sites set pets_policy='not_allowed' where id=$1", [W.id]);
  await q("insert into site_house_rules(site_id, rule_id, notes) values ($1,$2,'22.00'), ($1,$3,null)", [K.id, await rule("curfew"), await rule("no_smoking")]);
  await q("insert into site_house_rules(site_id, rule_id) values ($1,$2)", [W.id, await rule("quiet_zone")]);

  const token = crypto.randomBytes(18).toString("base64url");
  await q("insert into site_member_forms(site_id, title, public_token, status) values ($1,'Daftar penghuni',$2,'open')", [K.id, token]);

  const unitOf = async (s, name) => (await one("insert into lettable_units(site_id, name, unit_type, letting_mode) values ($1,$2,'room','monthly') returning id", [s.id, name])).id;
  const resOf = async (unit, tenant) => (await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status, contract_ref)
      values ($1,$2,$3, now() + interval '400 days', now() + interval '430 days', 'monthly', 1000000, 1000000, true, 'confirmed', 'unpaid', $4) returning id`,
    [`CW-HR-${crypto.randomUUID().slice(0, 8)}`.toUpperCase(), unit, tenant, `KTR/${tenant.split(" ")[0]}/${RUN}`])).id;
  const resK = await resOf(await unitOf(K, "Kamar 7"), "Sari Penyewa");
  const resW = await resOf(await unitOf(W, "Kamar W"), "Orang Lain");

  const host = new URL(BASE).hostname;
  const get = async (path, lang = "id", cookie = "") => {
    const r = await fetch(BASE + path, { redirect: "manual", headers: { Cookie: `cosystem_locale=${lang}${cookie ? "; " + cookie : ""}` } });
    return { status: r.status, text: r.status === 200 ? await r.text() : "" };
  };

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
  await context.addCookies([{ name: "cosystem_locale", value: "id", domain: host, path: "/" }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });

  try {
    // ── 1. public signup form ──
    let r = await get(`/daftar/${token}`, "id");
    check(r.status === 200 && r.text.includes("data-signup-rules"), "signup form shows the house rules block");
    check(r.text.includes(">Peraturan<") && r.text.includes("Jam malam (pintu / gerbang dikunci)") && r.text.includes("22.00"),
      "...titled Peraturan, with the rule and its note");
    check(r.text.includes("Putri") && r.text.includes("Pasutri tidak boleh") && r.text.includes("Boleh dengan izin pengelola"), "...and the fixed choices (id)");
    check(r.text.includes("Dengan mendaftar, Anda setuju mengikuti peraturan ini."), "...and the agreement line");
    r = await get(`/daftar/${token}`, "en");
    check(r.text.includes(">House Rules<") && r.text.includes("Women only") && r.text.includes("No married couples")
      && r.text.includes("Pets with the manager&#x27;s permission"), "in English: House Rules and English choices");
    check(r.text.includes("Jam malam (pintu / gerbang dikunci)"), "...the rule wording stays the site's");

    // ── 2. printed sheet and contract annex ──
    check((await get(`/site/${K.slug}/peraturan`)).status !== 200, "printed sheet refused to a stranger");

    await page.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
    await page.fill('input[name="email"]', EMAIL);
    await page.fill('input[name="password"]', PASSWORD);
    await page.locator("form").filter({ has: page.locator('input[name="password"]') }).first()
      .locator('button[type="submit"]').click();
    await page.waitForTimeout(2500);

    await page.goto(`${BASE}/site/${K.slug}`, { waitUntil: "networkidle" });
    check(await page.locator("[data-rules-print-link]").isVisible(), "dashboard panel links to the printed sheet");
    await page.locator("[data-rules-print-link]").click();
    await page.waitForURL(/\/peraturan$/);
    const sheet = page.locator("[data-rules-sheet]");
    check(await sheet.locator("[data-rules-title]").textContent() === "Peraturan", "sheet titled Peraturan");
    check(await sheet.getByText("Dilarang merokok di dalam gedung").isVisible() && await sheet.getByText("— 22.00").isVisible(), "sheet lists the rules with notes");
    check(!(await sheet.locator("[data-rules-annex]").count()) && !(await sheet.locator("[data-rules-signatures]").count()), "plain sheet has no annex or signatures");
    await page.screenshot({ path: `${OUT}/house-rules-sheet.png`, fullPage: true });

    await page.goto(`${BASE}/site/booking/${resK}`, { waitUntil: "networkidle" });
    check(await page.locator("[data-rules-annex-link]").isVisible(), "booking page links to the rules annex");
    await page.locator("[data-rules-annex-link]").click();
    await page.waitForURL(/reservasi=/);
    const annex = page.locator("[data-rules-annex]");
    check(await annex.getByText("Sari Penyewa").isVisible() && await annex.getByText("Kamar 7").isVisible() && await annex.getByText(`KTR/Sari/${RUN}`).isVisible(),
      "annex names the tenant, unit and contract");
    check(await page.locator("[data-rules-signatures]").isVisible(), "annex has signature lines");
    await page.screenshot({ path: `${OUT}/house-rules-annex.png`, fullPage: true });

    let resp = await page.goto(`${BASE}/site/${K.slug}/peraturan?reservasi=${resW}`);
    check(resp.status() === 404, `another site's reservation as annex is not-found (${resp.status()})`);
    resp = await page.goto(`${BASE}/site/${K.slug}/peraturan?reservasi=nope`);
    check(resp.status() === 404, "a malformed reservation id is not-found");

    // ── 3. public directory ──
    const names = (text) => [K, W, H, C].filter((s) => text.includes(`data-directory-site="${s.name}"`)).map((s) => s.name);
    {
      // The directory was /tempat for its first day; old links redirect, filters intact.
      const old = await fetch(`${BASE}/tempat?hewan=allowed`, { redirect: "manual" });
      check(old.status === 308 && old.headers.get("location")?.endsWith("/listings?hewan=allowed"),
        `/tempat redirects to /listings with its query (${old.status} ${old.headers.get("location")})`);
    }
    {
      // /search-site was merged into /listings (7 Dec 2026).
      const old = await fetch(`${BASE}/search-site?jenis=kos`, { redirect: "manual" });
      check(old.status === 308 && old.headers.get("location")?.endsWith("/listings?jenis=kos"),
        `/search-site redirects to /listings with its query (${old.status} ${old.headers.get("location")})`);
    }
    r = await get("/listings");
    check(r.status === 200, "directory opens without login");
    let n = names(r.text);
    check(n.includes(K.name) && n.includes(W.name), "listed active sites are shown");
    check(!n.includes(H.name) && !n.includes(C.name), "unlisted and closed sites are not");
    check(r.text.includes(`/daftar/${token}`), "a site's open signup form is linked");
    const filters = [
      ["?penghuni=female", [K.name]],
      ["?penghuni=male", []],
      ["?pasutri=tidak", [K.name]],
      ["?pasutri=ya", []],
      ["?hewan=on_request", [K.name]],
      ["?hewan=not_allowed", [W.name]],
      ["?jenis=workspace", [W.name]],
      ["?jenis=kos", [K.name]],
      ["?jenis=residence&penghuni=female&pasutri=tidak&hewan=on_request", [K.name]],
      ["?jenis=workspace&penghuni=female", []],
      ["?penghuni=bogus", [K.name, W.name]],
    ];
    for (const [qs, want] of filters) {
      n = names((await get(`/listings${qs}`)).text);
      check(JSON.stringify(n.sort()) === JSON.stringify([...want].sort()), `filter ${qs} → ${want.join(", ") || "nothing"} (${n.join(", ")})`);
    }
    r = await get("/listings?penghuni=female", "en");
    check(r.text.includes("Find a space") && r.text.includes("Women only"), "directory in English");

    // A logo key on the unlisted and the closed site: the route still refuses
    // them (no file needed — refused before the key is read). Cleared after,
    // because the dashboard would try to load it.
    await q("update sites set logo_key='site-brand/nothing-here.png' where id = any($1::uuid[])", [[H.id, C.id]]);
    for (const [s, which] of [[H, "logo"], [C, "logo"], [K, "hero"]]) {
      const st = (await fetch(`${BASE}/api/search-site/${s.slug}/brand?which=${which}`)).status;
      check(st === 404, `image route refuses ${s.name.split("-")[0]} ${which} (${st})`);
    }

    await q("update sites set logo_key=null where id = any($1::uuid[])", [[H.id, C.id]]);
    await page.goto(`${BASE}/listings?jenis=kos`, { waitUntil: "networkidle" });
    await page.screenshot({ path: `${OUT}/directory.png`, fullPage: true });

    // ── 4. opt-in from Detail site ──
    await page.goto(`${BASE}/site/${H.slug}`, { waitUntil: "networkidle" });
    check(await page.locator("[data-site-listed]").textContent() === "Tidak tampil", "Detail site says not listed");
    const detail = page.locator("section").filter({ has: page.getByRole("heading", { name: "Detail site" }) });
    await detail.getByRole("button", { name: "Ubah" }).click();
    await page.locator('input[name="listed_publicly"]').check();
    await page.getByRole("button", { name: "Simpan perubahan" }).click();
    await page.waitForTimeout(1500);
    check((await one("select listed_publicly from sites where id=$1", [H.id])).listed_publicly === true, "ticking it lists the site");
    check(names((await get("/listings")).text).includes(H.name), "...and it appears on /listings");
    await page.locator("section").filter({ has: page.getByRole("heading", { name: "Detail site" }) }).getByRole("button", { name: "Ubah" }).click();
    await page.locator('input[name="listed_publicly"]').uncheck();
    await page.getByRole("button", { name: "Simpan perubahan" }).click();
    await page.waitForTimeout(1500);
    check((await one("select listed_publicly from sites where id=$1", [H.id])).listed_publicly === false, "unticking takes it off");

    check(errors.length === 0, `no page errors or 5xx (${errors.join(" | ")})`);
  } finally {
    await browser.close();
    await q("delete from site_member_forms where site_id = any($1::uuid[])", [ids]);
    await q("delete from unit_reservations where id = any($1::uuid[])", [[resK, resW]]);
    await q("delete from sites where id = any($1::uuid[])", [ids]);
    await db.end();
  }

  for (const p of pass) console.log("  ✓", p);
  for (const f of fail) console.log("  ✗", f);
  console.log(`\n${pass.length} passed, ${fail.length} failed`);
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
