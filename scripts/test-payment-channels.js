#!/usr/bin/env node
/**
 * Payment channels (20261215090000) in the database: where a site's money
 * comes in, chosen by staff for every manual payment.
 *
 *   1. A new site gets one active channel per accepted method.
 *   2. Every payment path (*_via) — booking, folio, walk-in sale, membership —
 *      records the channel and copies its method; the ledger posts as before.
 *   3. Refused, with nothing written: another site's channel, a switched-off
 *      channel, an unknown id, a Cosystem Pay (kind 'cosystem') channel.
 *   4. A channel's site, kind and method never change; two active channels
 *      of a site cannot share a name; one Cosystem Pay channel per site; a
 *      manual channel needs a method.
 *   5. site_sales / folio_payments cannot point at another site's channel
 *      even written directly (composite foreign key).
 *   6. site_payments_by_channel totals by channel.
 *   7. The table and functions are closed to anon and authenticated.
 *
 * Runs inside one transaction and rolls it back: leaves nothing behind, so it
 * can run any number of times. Needs only Postgres with the migrations
 * applied — the local stack (default) or any database named by PG* env vars.
 *
 *   node scripts/test-payment-channels.js
 */
const { Client } = require("pg");

let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗", msg); } };

(async () => {
  const db = new Client({
    host: process.env.PGHOST ?? "127.0.0.1",
    port: Number(process.env.PGPORT ?? 54322),
    user: process.env.PGUSER ?? "postgres",
    password: process.env.PGPASSWORD ?? "postgres",
    database: process.env.PGDATABASE ?? "postgres",
  });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  // Each refusal in its own savepoint, so the transaction carries on.
  const fails = async (sql, args, re) => {
    await db.query("savepoint s");
    try { await db.query(sql, args); await db.query("release savepoint s"); return "no error"; }
    catch (e) { await db.query("rollback to savepoint s"); return re.test(e.message) ? true : e.message; }
  };
  const RUN = Math.random().toString(36).slice(2, 8);

  await db.query("begin");
  try {
    // ── 1. new sites ─────────────────────────────────────────────────────
    const A = await one("insert into sites(slug, name) values ($1, $2) returning id", [`pc-a-${RUN}`, `PC A ${RUN}`]);
    const B = await one("insert into sites(slug, name, payment_methods) values ($1, $2, array['cash','qris']) returning id", [`pc-b-${RUN}`, `PC B ${RUN}`]);
    const chA = await q("select * from site_payment_channels where site_id=$1 order by sort_order", [A.id]);
    check(chA.length === 5 && chA.every((c) => c.is_active && c.kind === "manual"), `new site: five active channels (${chA.map((c) => c.label).join(", ")})`);
    const chB = await q("select * from site_payment_channels where site_id=$1 order by sort_order", [B.id]);
    check(chB.map((c) => c.method).join() === "cash,qris", `new site with two methods: two channels (${chB.map((c) => c.method)})`);
    const by = (m) => chA.find((c) => c.method === m).id;
    const bca = await one(
      `insert into site_payment_channels(site_id, method, label, bank_name, account_number, account_holder, show_on_invoice)
       values ($1,'transfer','BCA Lokalima','BCA','1234567890','PT Lokalima', true) returning id`, [A.id]);

    // ── 2. every path records its channel ────────────────────────────────
    const unit = await one(`insert into lettable_units(site_id, letting_mode, unit_type, name, price) values ($1,'daily','hot_desk','Desk',100000) returning id`, [A.id]);
    const res = await one(
      `insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status)
       values ($1,$2,'Budi', now() + interval '1 day', now() + interval '2 day', 'daily', 100000, 100000, false, 'confirmed') returning id`,
      [`PC-R-${RUN}`.toUpperCase(), unit.id]);

    const refusals = [
      ["another site's channel", chB[0].id],
      ["an unknown channel", "00000000-0000-0000-0000-000000000000"],
    ];
    for (const [what, id] of refusals) {
      const e = await fails("select record_reservation_payment_via($1, $2, 10000)", [id, res.id], /payment_channel_not_accepted/);
      check(e === true, `booking: ${what} refused (${e})`);
    }
    await db.query("update site_payment_channels set is_active=false where id=$1", [by("ewallet")]);
    const off = await fails("select record_reservation_payment_via($1, $2, 10000)", [by("ewallet"), res.id], /payment_channel_not_accepted/);
    check(off === true, `booking: a switched-off channel refused (${off})`);
    const cp = await one("insert into site_payment_channels(site_id, kind, label) values ($1,'cosystem','Cosystem Pay') returning id", [A.id]);
    const gw = await fails("select record_reservation_payment_via($1, $2, 10000)", [cp.id, res.id], /payment_channel_not_accepted/);
    check(gw === true, `booking: a Cosystem Pay channel cannot be recorded by hand (${gw})`);
    check((await q("select 1 from reservation_payments where reservation_id=$1", [res.id])).length === 0, "…and nothing was recorded by any refusal");

    const p1 = await one("select * from record_reservation_payment_via($1, $2, 40000)", [bca.id, res.id]);
    check(p1.payment_channel_id === bca.id && p1.payment_method === "transfer", `booking: channel and its method recorded (${p1.payment_method})`);
    const legs = await q("select account, direction, amount from ledger_entries where reservation_payment_id=$1", [p1.id]);
    check(legs.some((l) => l.account === "cash" && l.direction === "debit" && Number(l.amount) === 40000), "booking: ledger debits cash as before");

    const sale = await one("insert into site_sales(site_id, sale_code) values ($1,$2) returning id", [A.id, `PC-S-${RUN}`]);
    await db.query("insert into site_sale_items(sale_id, qty, name, sell_price) values ($1, 2, 'Kopi', 15000)", [sale.id]);
    const e1 = await fails("select settle_site_sale_payment_via($1, $2)", [chB[0].id, sale.id], /payment_channel_not_accepted/);
    check(e1 === true, `sale: another site's channel refused (${e1})`);
    const s1 = await one("select * from settle_site_sale_payment_via($1, $2)", [by("qris"), sale.id]);
    check(s1.status === "paid" && s1.payment_channel_id === by("qris") && s1.payment_method === "qris", "sale: paid through the QRIS channel");
    const fk = await fails("update site_sales set payment_channel_id=$1 where id=$2", [chB[0].id, sale.id], /site_sales_channel_fkey/);
    check(fk === true, `sale: another site's channel refused even written directly (${fk})`);

    const m = await one(
      `insert into memberships(site_id, membership_code, member_name, starts_on, ends_on, price, period, status)
       values ($1,$2,'Sari', current_date, current_date + 59, 300000, 'monthly', 'pending') returning id`, [A.id, `PC-M-${RUN}`]);
    const e2 = await fails("select settle_membership_payment_via($1, $2)", [chB[0].id, m.id], /payment_channel_not_accepted/);
    check(e2 === true, `membership: another site's channel refused (${e2})`);
    const n = Number((await one("select settle_membership_payment_via($1, $2) n", [by("card"), m.id])).n);
    const per = await q("select payment_channel_id, payment_method from membership_periods where membership_id=$1 and paid_at is not null", [m.id]);
    check(n > 0 && per.length === n && per.every((x) => x.payment_channel_id === by("card") && x.payment_method === "card"),
      `membership: every settled month carries the channel (${n})`);

    const au = await one("insert into auth.users(id, email) values (gen_random_uuid(), $1) returning id", [`pc-${RUN}@test.invalid`]);
    await db.query("insert into users(id) values ($1) on conflict (id) do nothing", [au.id]);
    const sm = await one("insert into site_members(site_id, user_id) values ($1,$2) returning id", [A.id, au.id]);
    const fs = await one("insert into site_sales(site_id, sale_code, site_member_id) values ($1,$2,$3) returning id", [A.id, `PC-F-${RUN}`, sm.id]);
    await db.query("insert into site_sale_items(sale_id, qty, name, sell_price) values ($1, 1, 'Teh', 20000)", [fs.id]);
    await db.query("select charge_sale_to_folio($1, $2, null, null)", [fs.id, sm.id]);
    const e3 = await fails("select record_folio_payment_via($1, $2, $3, null, 20000)", [chB[0].id, A.id, sm.id], /payment_channel_not_accepted/);
    check(e3 === true, `folio: another site's channel refused (${e3})`);
    const fp = await one("select * from record_folio_payment_via($1, $2, $3, null, 20000)", [by("cash"), A.id, sm.id]);
    check(fp.payment_channel_id === by("cash") && fp.payment_method === "cash", "folio: paid through the cash channel");
    const fk2 = await fails("update folio_payments set payment_channel_id=$1 where id=$2", [chB[0].id, fp.id], /folio_payments_channel_fkey/);
    check(fk2 === true, `folio: another site's channel refused even written directly (${fk2})`);

    // ── 4. rules on the channel itself ───────────────────────────────────
    const fixed = await fails("update site_payment_channels set method='cash' where id=$1", [bca.id], /payment_channel_fixed/);
    check(fixed === true, `a channel's method cannot change (${fixed})`);
    const moved = await fails("update site_payment_channels set site_id=$1 where id=$2", [B.id, bca.id], /payment_channel_fixed/);
    check(moved === true, `a channel cannot move to another site (${moved})`);
    const dup = await fails("insert into site_payment_channels(site_id, method, label) values ($1,'qris',' bca lokalima ')", [A.id], /label_key/);
    check(dup === true, `two active channels cannot share a name, any case (${dup})`);
    const cp2 = await fails("insert into site_payment_channels(site_id, kind, label) values ($1,'cosystem','Cosystem Pay 2')", [A.id], /one_cosystem/);
    check(cp2 === true, `one Cosystem Pay channel per site (${cp2})`);
    const nom = await fails("insert into site_payment_channels(site_id, label) values ($1,'Tanpa metode')", [A.id], /method_check/);
    check(nom === true, `a manual channel needs a method (${nom})`);
    await db.query("update site_payment_channels set label='BCA PT Lokalima', instructions='Cantumkan nama member' where id=$1", [bca.id]);
    check((await one("select label from site_payment_channels where id=$1", [bca.id])).label === "BCA PT Lokalima", "name and instructions can change");

    // ── 6. totals by channel ─────────────────────────────────────────────
    const tot = await q("select * from site_payments_by_channel($1, current_date - 1, current_date + 1)", [A.id]);
    const of = (id) => tot.find((t) => t.channel_id === id);
    check(of(bca.id) && Number(of(bca.id).amount) === 40000 && of(bca.id).label === "BCA PT Lokalima", "totals: the BCA channel, by its current name");
    check(of(by("qris")) && Number(of(by("qris")).amount) === 30000, "totals: the QRIS channel");
    check(of(by("cash")) && Number(of(by("cash")).amount) === 20000, "totals: the cash channel (folio)");
    check(tot.every((t) => t.channel_id !== chB[0].id), "totals: nothing from another site");

    // ── 7. closed to the browser's roles ─────────────────────────────────
    const priv = await one(`select has_table_privilege('anon','site_payment_channels','select') a,
      has_table_privilege('authenticated','site_payment_channels','select') b,
      has_function_privilege('anon','record_reservation_payment_via(uuid,uuid,numeric,date,uuid,uuid,text)','execute') c,
      has_function_privilege('authenticated','site_payments_by_channel(uuid,date,date)','execute') d,
      (select relrowsecurity from pg_class where oid='public.site_payment_channels'::regclass) rls`);
    check(!priv.a && !priv.b && !priv.c && !priv.d && priv.rls, "anon/authenticated: no table or function access; RLS on");
  } finally {
    await db.query("rollback");
    await db.end();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
