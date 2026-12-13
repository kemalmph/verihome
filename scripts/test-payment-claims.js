#!/usr/bin/env node
/**
 * Payment proof from members (20261230090000) — phase 6 of
 * docs/rencana-panel-member.md, phase 2 of docs/rencana-pembayaran-site.md.
 *
 *   1. claim-rules.ts (pure): amount as typed, exact vs up-to, date (not
 *      future, at most 60 days back), note, the site rule (a site run for
 *      someone else takes membership proof only), the token lookup, the
 *      rejection reason.
 *   2. By reading the code: the member action checks
 *      MEMBER_FEATURES.paymentProof and the session's own membership on the
 *      server, takes the bill from memberClaimTargets and the channel from
 *      proofChannels; record ids never reach the browser; staff actions need
 *      site.billing and match the claim to the site; the member section and
 *      the channel checkbox are behind the switch; the switch is off.
 *   3. In the database (skipped without one): the guard (member, site and
 *      target must match; a reviewed claim is fixed), accepts_proof only on
 *      an invoice channel, accept_payment_claim recording a folio payment, a
 *      contract payment and a whole membership through the claim's channel,
 *      a second accept refused, an overpayment refused with the claim left
 *      waiting, a rejected claim not acceptable, and grants. Rolled back.
 *
 *   node --experimental-strip-types scripts/test-payment-claims.js
 */
const fs = require("node:fs");
require("./lib/ts-alias");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗", msg); } };
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

(async () => {
  const r = await import(path.join(root, "src/lib/member/claim-rules.ts"));
  const today = "2026-12-13";

  // ── 1. rules ──────────────────────────────────────────────────────────────
  console.log("1. claim rules");
  check(r.parseRupiah("Rp 1.500.000") === 1500000 && r.parseRupiah("1500000") === 1500000, "rupiah as typed");
  check(r.parseRupiah("0") === null && r.parseRupiah("") === null && r.parseRupiah("abc") === null, "zero, empty, words → none");
  const free = { owed: 300000, exact: false }, exact = { owed: 750000, exact: true };
  const c = (amount, paidOn = today, note = "", target = free) => r.readClaim({ amount, paidOn, note }, target, today);
  check(c("200.000").amount === 200000 && c("200.000").paidOn === today, "part of what is left is fine");
  check(/Melebihi/.test(c("300.001").error), "more than what is left is refused");
  check(/sebesar nilainya/.test(c("700000", today, "", exact).error), "an exact bill must be paid exactly");
  check(c("750000", today, "", exact).amount === 750000, "an exact bill, exact amount");
  check(/sudah tidak ada/.test(c("1", today, "", { owed: 0, exact: false }).error), "nothing left → refused");
  check(/masa depan/.test(c("1000", "2026-12-14").error), "a future date is refused");
  check(!c("1000", "2026-10-14").error && /60 hari/.test(c("1000", "2026-10-13").error), "at most 60 days back");
  check(/tanggal/.test(c("1000", "13/12/2026").error), "a malformed date is refused");
  check(c("1000", today, "  transfer   pagi ").note === "transfer pagi" && c("1000").note === null, "note tidied; empty → null");
  check(/500/.test(c("1000", today, "x".repeat(501)).error), "note at most 500");
  check(r.claimableAtSite("membership", true) === null, "site run for someone else: membership proof is fine");
  check(r.claimableAtSite("folio", true) !== null && r.claimableAtSite("reservation", true) !== null, "…folio and contract proof are refused up front");
  check(r.claimableAtSite("folio", false) === null, "a site Cosystem runs takes all three");
  const ts = [{ token: "folio" }, { token: "ms:1" }];
  check(r.claimTargetFor("ms:1", ts) === ts[1] && r.claimTargetFor("ms:2", ts) === null && r.claimTargetFor(null, ts) === null, "token → one of the member's own bills, or nothing");
  check(typeof r.readRejectReason("dana belum masuk") === "string" && r.readRejectReason(" x ").error, "rejection needs a reason");

  // ── 2. code ───────────────────────────────────────────────────────────────
  console.log("2. the actions and pages, by reading the code");
  const features = await import(path.join(root, "src/lib/member/features.ts"));
  check(features.MEMBER_FEATURES.paymentProof === false, "MEMBER_FEATURES.paymentProof is off (owner: phase 5 only, for now)");
  check(features.MEMBER_FEATURES.onlinePayment === false, "MEMBER_FEATURES.onlinePayment (Cosystem Pay) is off");
  const act = read("src/lib/actions/payment-claim-actions.ts");
  const fn = (name) => act.slice(act.indexOf(`export async function ${name}`), act.indexOf("\n}\n", act.indexOf(`export async function ${name}`)));
  const submit = fn("submitPaymentClaim");
  check(/if \(!MEMBER_FEATURES\.paymentProof\) return \{ error: "Not found\." \}/.test(submit), "submit: switch checked on the server first");
  check(/siteMembership\(siteId\)/.test(submit) && /memberId: access\.memberId/.test(submit), "submit: the session's own member row");
  check(/claimTargetFor\(fd\.get\("target"\), await memberClaimTargets\(key\)\)/.test(submit), "submit: the bill is one of the member's own, resolved on the server");
  check(/proofChannels\(access\.siteId\)/.test(submit), "submit: the channel is one of this site's proof channels");
  check(/claimableAtSite\(/.test(submit) && /readClaim\(/.test(submit) && /readPhoto\(/.test(submit), "submit: site rule, typed fields and photo bytes checked");
  check(/MAX_OPEN_CLAIMS/.test(submit), "submit: a cap on claims waiting");
  check(!/fd\.get\("(site_member_id|reservation_id|membership_id|instalment_id|site_id|user_id)"\)/.test(act), "no record id is read from the form");
  for (const name of ["acceptPaymentClaim", "rejectPaymentClaim"]) {
    const f = fn(name);
    check(/requireSiteAccess\(siteId, "site\.billing"\)/.test(f) && /\.eq\("site_id", access\.siteId\)/.test(f), `${name}: site.billing, and the claim must be this site's`);
  }
  check(/owner_id && claim\.target_kind !== "membership"/.test(fn("acceptPaymentClaim")), "accept: a site run for someone else records membership proof only");
  check(/\.eq\("status", "submitted"\)/.test(fn("rejectPaymentClaim")), "reject: only a waiting claim");
  const page = read("src/app/account/site/[id]/tagihan/page.tsx");
  check(/const proof = MEMBER_FEATURES\.paymentProof/.test(page) && /\{proof && \(/.test(page), "Tagihan: the proof section is behind the switch");
  check(/targets\.map\(\(\{ token, label, owed, exact \}\) => \(\{ token, label, owed, exact \}\)\)/.test(page), "Tagihan: record ids stay on the server");
  check(/import "server-only"/.test(read("src/lib/member/claims-read.ts")), "claims-read.ts is server-only");
  const route = read("src/app/api/site/[id]/payment-proof/route.ts");
  check(/requireSiteAccess\(siteId, "site\.billing"\)/.test(route) && /\.eq\("site_id", siteId\)/.test(route), "proof photo route: site.billing, this site's claim");
  const panel = read("src/app/site/[id]/payment-channels/PaymentChannelsPanel.tsx");
  check(/\{MEMBER_FEATURES\.paymentProof && <label/.test(panel), "channel form: the proof box is behind the switch");
  check(/accepts_proof: input\?\.show_on_invoice === true && input\?\.accepts_proof === true/.test(read("src/lib/actions/payment-channel-actions.ts")),
    "channel action: proof only on a channel shown on the invoice");
  check(!/discardPhotoIfUnused[\s\S]*"site_members"\]/.test(read("src/lib/coworking/member-photos.ts")), "photo clean-up no longer reads site_members (dropped in phase 7)");

  // ── 3. database ───────────────────────────────────────────────────────────
  console.log("3. the database");
  let Client;
  try { ({ Client } = require("pg")); } catch { console.log("  (skipped: no pg)"); return done(); }
  const db = new Client({
    host: process.env.PGHOST ?? "127.0.0.1", port: Number(process.env.PGPORT ?? 54322),
    user: process.env.PGUSER ?? "postgres", password: process.env.PGPASSWORD ?? "postgres", database: process.env.PGDATABASE ?? "postgres",
  });
  try { await db.connect(); } catch { console.log("  (skipped: no database)"); return done(); }
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const fails = async (sql, args, re) => {
    await db.query("savepoint s");
    try { await db.query(sql, args); await db.query("release savepoint s"); return "no error"; }
    catch (e) { await db.query("rollback to savepoint s"); return re.test(e.message) ? true : e.message; }
  };
  const RUN = Math.random().toString(36).slice(2, 8);
  await db.query("begin");
  try {
    const mkSite = async (n) => (await one("insert into sites(slug, name) values ($1, $2) returning id", [`pc-${n}-${RUN}`, `PC ${n}`])).id;
    const S = await mkSite("a"), T = await mkSite("b");
    const person = async (n) => {
      const id = randomUUID();
      await db.query("insert into auth.users(id, email) values ($1, $2)", [id, `pc-${n}-${RUN}@example.test`]);
      await db.query("insert into users(id, email, name) values ($1, $2, $3) on conflict (id) do nothing", [id, `pc-${n}-${RUN}@example.test`, `PC ${n}`]);
      return id;
    };
    const U = await person("u"), V = await person("v"), staff = await person("staff");
    const sm = (site, user) => one("insert into site_members(site_id, user_id) values ($1, $2) on conflict (site_id, user_id) do update set status = 'active' returning id", [site, user]).then((x) => x.id);
    const smU = await sm(S, U), smV = await sm(S, V), smUT = await sm(T, U);
    const ch = (site, label, extra = "") => one(
      `insert into site_payment_channels(site_id, kind, method, label, show_on_invoice, accepts_proof${extra ? ", " + extra.split("=")[0] : ""})
       values ($1, 'manual', 'transfer', $2, true, true${extra ? ", " + extra.split("=")[1] : ""}) returning id`, [site, `${label} ${RUN}`]).then((x) => x.id);
    const chS = await ch(S, "BCA"), chT = await ch(T, "BCA");
    check(await fails("insert into site_payment_channels(site_id, kind, method, label, show_on_invoice, accepts_proof) values ($1,'manual','cash',$2,false,true)",
      [S, `Tunai ${RUN}`], /accepts_proof_check/) === true, "accepts_proof needs show_on_invoice");

    const claim = (cols) => {
      const base = { site_id: S, channel_id: chS, site_member_id: smU, submitted_by: U, target_kind: "folio", amount: 50000, paid_on: "2026-12-10", proof_key: `payment-proofs/${S}/x.jpg`, ...cols };
      const keys = Object.keys(base);
      return one(`insert into site_payment_claims(${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning *`, Object.values(base));
    };
    const insFails = async (cols, re) => {
      await db.query("savepoint s");
      try { await claim(cols); await db.query("release savepoint s"); return "no error"; }
      catch (e) { await db.query("rollback to savepoint s"); return re.test(e.message) ? true : e.message; }
    };
    check(await insFails({ submitted_by: V }, /claim_member_mismatch/) === true, "someone else's member row is refused");
    check(await insFails({ site_member_id: smUT }, /claim_member_mismatch/) === true, "the member row of another site is refused");
    check(await insFails({ channel_id: chT }, /site_payment_claims_channel_fkey/) === true, "a channel of another site is refused");
    check(await insFails({ target_kind: "membership" }, /target_check/) === true, "membership claim without a membership is refused");

    // A membership at the other site, named in a claim at this one.
    const msT = (await one(`insert into memberships(membership_code, site_id, site_member_id, user_id, member_name, starts_on, ends_on, price, period, status)
      values ($1,$2,$3,$4,'PC u',current_date,current_date + 29,500000,'monthly','active') returning id`, [`PC-T-${RUN}`, T, smUT, U])).id;
    check(await insFails({ target_kind: "membership", membership_id: msT }, /claim_target_mismatch/) === true, "a membership of another site is refused");

    // ── membership: accepted → settled through the claim's channel ──────
    const ms = (await one(`insert into memberships(membership_code, site_id, site_member_id, user_id, member_name, starts_on, ends_on, price, period, status)
      values ($1,$2,$3,$4,'PC u',current_date,current_date + 29,500000,'monthly','pending') returning id`, [`PC-S-${RUN}`, S, smU, U])).id;
    const c1 = await claim({ target_kind: "membership", membership_id: ms, amount: 500000 });
    check(c1.status === "submitted", "a membership claim waits");
    const a1 = await one("select * from accept_payment_claim($1, $2)", [c1.id, staff]);
    check(a1.status === "accepted" && a1.reviewed_by === staff && a1.reviewed_at, "accepted, with who and when");
    const msRow = await one("select payment_status, status from memberships where id = $1", [ms]);
    check(msRow.payment_status === "paid" && msRow.status === "active", "the membership is paid (and active)");
    const per = await one("select count(*) filter (where paid_at is not null) as paid, count(*) filter (where payment_channel_id = $2) as via from membership_periods where membership_id = $1", [ms, chS]);
    check(Number(per.paid) >= 1 && Number(per.via) === Number(per.paid), `its months carry the claim's channel (${per.via}/${per.paid})`);
    check(await fails("select accept_payment_claim($1, $2)", [c1.id, staff], /claim_already_reviewed/) === true, "a second accept is refused");
    check(await fails("update site_payment_claims set amount = 1 where id = $1", [c1.id], /claim_already_reviewed/) === true, "a reviewed claim is fixed");
    const c1b = await claim({ target_kind: "membership", membership_id: ms, amount: 500000 });
    check(await fails("select accept_payment_claim($1, $2)", [c1b.id, staff], /already_paid/) === true, "a claim for a membership already paid is refused…");
    check((await one("select status from site_payment_claims where id = $1", [c1b.id])).status === "submitted", "…and stays waiting, to be rejected with a reason");

    // ── contract: part of what is left ───────────────────────────────────
    const unit = (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Kamar 1','room','monthly',1,2000000) returning id", [S])).id;
    const res = await one("select * from create_unit_reservation_if_available($1,$2,now() + interval '1 day',now() + interval '31 days',1,2000000,null,'PC u',null,null,null)", [unit, U]);
    const c2 = await claim({ target_kind: "reservation", reservation_id: res.id, amount: 1500000 });
    await one("select * from accept_payment_claim($1, $2)", [c2.id, staff]);
    const pay = await one("select sum(amount) as paid, max(payment_channel_id::text) as ch from reservation_payments where reservation_id = $1", [res.id]);
    check(Number(pay.paid) === 1500000 && pay.ch === chS, "contract: the amount recorded through the claim's channel");
    const c3 = await claim({ target_kind: "reservation", reservation_id: res.id, amount: 600000 });
    check(await fails("select accept_payment_claim($1, $2)", [c3.id, staff], /overpayment/) === true, "contract: more than what is left is refused");
    check((await one("select status from site_payment_claims where id = $1", [c3.id])).status === "submitted", "…and the claim stays waiting");
    await db.query("update site_payment_claims set status = 'rejected', reject_reason = 'lebih dari sisa', reviewed_by = $2, reviewed_at = now() where id = $1", [c3.id, staff]);
    check(await fails("select accept_payment_claim($1, $2)", [c3.id, staff], /claim_already_reviewed/) === true, "a rejected claim cannot be accepted");
    check(await fails("update site_payment_claims set status = 'rejected', reviewed_at = now() where id = $1", [c2.id], /claim_already_reviewed/) === true,
      "an accepted claim cannot be rejected");
    check(await fails("insert into site_payment_claims(site_id, channel_id, site_member_id, submitted_by, target_kind, amount, paid_on, proof_key, status, reviewed_at) values ($1,$2,$3,$4,'folio',1,current_date,'k','rejected',now())",
      [S, chS, smU, U], /review_check/) === true, "rejected needs a reason");

    // ── folio: a payment on the member's own folio ───────────────────────
    const c4 = await claim({ target_kind: "folio", amount: 50000 });
    check(await fails("select accept_payment_claim($1, $2)", [c4.id, staff], /nothing_owed/) === true, "folio: nothing owed → refused, claim waits");
    // Something posted on the folio (a used booking, a sale): an open charge.
    const room = (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Ruang rapat','meeting_room','hourly',4,80000) returning id", [S])).id;
    const bk = await one("select * from create_unit_reservation_if_available($1,$2,now() + interval '2 hours',now() + interval '3 hours',1,80000,null,'PC u',null,null,null)", [room, U]);
    await db.query("insert into folio_charges(site_id, site_member_id, reservation_id, amount, description, status, posted_at) values ($1, $2, $3, 80000, 'Booking test', 'open', now())", [S, smU, bk.id]);
    await one("select * from accept_payment_claim($1, $2)", [c4.id, staff]);
    const fp = await one("select count(*) as n, sum(amount) as paid, max(payment_channel_id::text) as ch from folio_payments where site_member_id = $1", [smU]);
    check(Number(fp.n) === 1 && Number(fp.paid) === 50000 && fp.ch === chS, "folio: a payment on the member's own folio, through the claim's channel");

    // ── grants ───────────────────────────────────────────────────────────
    const g = await one(`select has_table_privilege('anon', 'public.site_payment_claims', 'select') as a,
      has_table_privilege('authenticated', 'public.site_payment_claims', 'select') as b,
      has_function_privilege('authenticated', 'public.accept_payment_claim(uuid, uuid)', 'execute') as c,
      has_function_privilege('service_role', 'public.accept_payment_claim(uuid, uuid)', 'execute') as d,
      (select relrowsecurity from pg_class where oid = 'public.site_payment_claims'::regclass) as rls`);
    check(!g.a && !g.b && !g.c && g.d && g.rls, "claims: RLS on, closed to anon/authenticated; accept for service_role only");
  } finally {
    await db.query("rollback");
    await db.end();
  }
  done();
})().catch((e) => { console.error(e); process.exit(1); });

function done() {
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
