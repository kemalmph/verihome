#!/usr/bin/env node
/**
 * Per-site books (20270103090000, Tahap 0; docs/rencana-buku-per-site.md).
 *
 *   1. On a site run for someone else (owner_id), every money path lands in
 *      that site's own book: a booking payment, its recognition, a walk-in
 *      sale, a folio charge and its payment. Cosystem's book does not move.
 *   2. On a site Cosystem runs, the same paths stay in Cosystem's book (NULL).
 *   3. Every book balances; the site's integrity checks match; the readers
 *      (ledger_balances_for_site, ledger_revenue_by_month_for_site) say the
 *      same as the rows; a refund lands in the same book.
 *   4. A set naming two books is refused (mixed_books); a book sent by the
 *      caller is ignored; a site with entries cannot move between Cosystem's
 *      book and its own (site_book_locked), but may change owner.
 *   5. Once-only still holds inside a book (23505 on a repeated key).
 *   6. The Book page and CSV: superadmin opens them for the third-party site;
 *      a site Cosystem runs has no Book page.
 *
 * Needs the app on :3000 for part 6. Local only.
 */
const { chromium } = require("playwright");
const { Client } = require("pg");

if (!/127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL ?? "http://127.0.0.1:54321")) { console.error("Refusing to run against a non-local Supabase."); process.exit(2); }
const BASE = "http://127.0.0.1:3000";
const RUN = Date.now().toString(36);
const res = [];
const check = (ok, what) => { res.push([ok, what]); console.log(ok ? "  ok  " : "  FAIL", what); };

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const all = async (sql, a = []) => (await db.query(sql, a)).rows;
  const err = async (sql, a = []) => { try { await db.query(sql, a); return ""; } catch (e) { return `${e.code ?? ""} ${e.message}`; } };
  const n = (v) => Math.round(Number(v ?? 0));

  const cosystemBook = async () => all("select account, n from (select account, sum(case when direction='debit' then amount else -amount end) n from ledger_entries where book_site_id is null group by account) x order by account");

  // ── fixtures ─────────────────────────────────────────────────────────────
  const owner = await one("insert into owners(name, email, phone_whatsapp) values ($1,$2,'628000') returning id", [`Pemilik ${RUN}`, `bk-${RUN}@test.invalid`]);
  const owner2 = await one("insert into owners(name, email, phone_whatsapp) values ($1,$2,'628001') returning id", [`Pemilik2 ${RUN}`, `bk2-${RUN}@test.invalid`]);
  const T = await one("insert into sites(name, slug, status, owner_id) values ($1,$2,'active',$3) returning id, slug", [`Buku T ${RUN}`, `buku-t-${RUN}`, owner.id]);
  const C = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id, slug", [`Buku C ${RUN}`, `buku-c-${RUN}`]);
  const unit = async (site) => (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Ruang Rapat','meeting_room','hourly',6,150000) returning id", [site.id])).id;
  const tRoom = await unit(T), cRoom = await unit(C);
  let k = 0;
  const booking = async (room, price = 150000) => {
    const t = Date.UTC(2031, 0, 1) + (++k) * 86400000;
    return (await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status)
      values ($1,$2,'Ana',$3,$4,'hourly',$5,$5,true,'confirmed','unpaid') returning id`,
      [`CW-BK-${RUN}-${k}`.toUpperCase(), room, new Date(t).toISOString(), new Date(t + 3600000).toISOString(), price])).id;
  };
  const sale = async (site, price) => {
    const s = await one("insert into site_sales(site_id, sale_code) values ($1,$2) returning id", [site.id, `PJ-BK-${RUN}-${++k}`]);
    await db.query("insert into site_sale_items(sale_id, name, qty, sell_price) values ($1,'Kopi',1,$2)", [s.id, price]);
    return s.id;
  };
  const someUser = (await one("select id from users order by created_at limit 1")).id;
  const tMember = await one("insert into site_members(site_id, user_id) values ($1,$2) returning id", [T.id, someUser]);

  const cosyBefore = await cosystemBook();

  // ── 1. third-party site: everything into its own book ────────────────────
  const tRes = await booking(tRoom);
  await db.query("select record_reservation_payment($1, 150000)", [tRes]);
  await db.query("update unit_reservations set starts_at = now() - interval '3 hours', ends_at = now() - interval '2 hours' where id=$1", [tRes]);
  await db.query("select settle_unit_reservation_completion($1, null)", [tRes]);
  const tSale = await sale(T, 25000);
  await db.query("select settle_site_sale_payment($1, null)", [tSale]);
  const tFolioSale = await sale(T, 40000);
  await db.query("select charge_sale_to_folio($1,$2,null,null)", [tFolioSale, tMember.id]);
  await db.query("select record_folio_payment($1,$2,null,30000,null,null,null)", [T.id, tMember.id]);

  const tLegs = await all(`select l.book_site_id, l.account, l.direction, l.amount from ledger_entries l
    where l.reservation_id=$1 or l.site_sale_id = any($2::uuid[]) or l.folio_charge_id in (select id from folio_charges where site_member_id=$3)
       or l.folio_payment_id in (select id from folio_payments where site_member_id=$3)`, [tRes, [tSale, tFolioSale], tMember.id]);
  check(tLegs.length >= 8 && tLegs.every((l) => l.book_site_id === T.id), `third-party site: all ${tLegs.length} entries in its own book`);
  check(JSON.stringify(await cosystemBook()) === JSON.stringify(cosyBefore), "…Cosystem's book did not move");

  // ── 2. a site Cosystem runs: Cosystem's book ─────────────────────────────
  const cRes = await booking(cRoom);
  await db.query("select record_reservation_payment($1, 150000)", [cRes]);
  const cSale = await sale(C, 25000);
  await db.query("select settle_site_sale_payment($1, null)", [cSale]);
  const cLegs = await all("select book_site_id from ledger_entries where reservation_id=$1 or site_sale_id=$2", [cRes, cSale]);
  check(cLegs.length >= 4 && cLegs.every((l) => l.book_site_id === null), `Cosystem's own site: ${cLegs.length} entries in Cosystem's book`);

  // ── 3. balanced, checks, readers ─────────────────────────────────────────
  const unbalanced = await all(`select coalesce(book_site_id::text,'cosystem') b, sum(case when direction='debit' then amount else -amount end) d
    from ledger_entries group by book_site_id having sum(case when direction='debit' then amount else -amount end) <> 0`);
  check(unbalanced.length === 0, `every book balances (${unbalanced.map((u) => `${u.b}:${u.d}`).join(", ") || "all zero"})`);
  const checks = await all("select * from ledger_site_book_checks($1)", [T.id]);
  check(checks.length === 3 && checks.every((c) => n(c.ledger) === n(c.expected)), `site integrity checks match (${checks.map((c) => `${c.check_id} ${n(c.ledger)}/${n(c.expected)}`).join(", ")})`);
  const bal = Object.fromEntries((await all("select account, balance from ledger_balances_for_site($1, null, null)", [T.id])).map((b) => [b.account, n(b.balance)]));
  check(bal.cash === 150000 + 25000 + 30000, `ledger_balances_for_site: operator cash 205.000 (${bal.cash})`);
  check(bal.accounts_receivable === 10000, `…folio receivable 10.000 (${bal.accounts_receivable})`);
  check((bal.unearned_revenue ?? 0) === 0, `…nothing unearned once the booking is used (${bal.unearned_revenue})`);
  const rev = await all("select account, sum(amount) a from ledger_revenue_by_month_for_site($1, 12) group by account", [T.id]);
  const revBy = Object.fromEntries(rev.map((r) => [r.account, n(r.a)]));
  check(revBy.revenue_coworking === 150000 && revBy.revenue_sales === 65000, `revenue by month: coworking 150.000, sales 65.000 (${JSON.stringify(revBy)})`);
  check(n((await one("select reservation_paid_total($1) v", [tRes])).v) === 150000, "reservation_paid_total on the site's booking: 150.000");
  const cosyBal = await all("select account from ledger_balances() where account in ('revenue_sales')");
  check(Array.isArray(cosyBal), "ledger_balances() still reads (Cosystem's book)");

  // A refund is its own event, in the same book; what was received stays.
  const tRes2 = await booking(tRoom, 100000);
  await db.query("select record_reservation_payment($1, 100000)", [tRes2]);
  await db.query("select settle_unit_reservation_cancellation($1, 40000, null, 'test')", [tRes2]);
  const refund = await all("select book_site_id from ledger_entries where reservation_id=$1 and event_type='reservation_refund_issued'", [tRes2]);
  check(refund.length > 0 && refund.every((r) => r.book_site_id === T.id), "a refund on the site lands in its book");
  check(n((await one("select reservation_paid_total($1) v", [tRes2])).v) === 100000, "reservation_paid_total counts what was received (100.000)");

  // ── 4. mixed books, a caller's book, the lock ────────────────────────────
  const mixed = await err("select post_ledger_entries($1::jsonb)", [JSON.stringify([
    { event_type: "site_sale_payment_received", account: "cash", direction: "debit", amount: 1, site_sale_id: tSale },
    { event_type: "site_sale_payment_received", account: "revenue_sales", direction: "credit", amount: 1, site_sale_id: cSale },
  ])]);
  check(/mixed_books/.test(mixed), `a set naming two books is refused (${mixed.trim().slice(0, 60)})`);
  // A caller's book_site_id is overwritten by the trigger: a Cosystem record stays in Cosystem's book.
  const before = n((await one("select count(*) c from ledger_entries")).c);
  const forged = await err("select post_ledger_entries($1::jsonb)", [JSON.stringify([
    { event_type: "site_sale_payment_received", account: "cash", direction: "debit", amount: 1, site_sale_id: cSale, book_site_id: T.id, description: `forged ${RUN}` },
    { event_type: "site_sale_payment_received", account: "cash", direction: "credit", amount: 1, site_sale_id: cSale, book_site_id: T.id, description: `forged ${RUN}` },
  ])]);
  const forgedRows = await all("select book_site_id from ledger_entries where description=$1", [`forged ${RUN}`]);
  check(forgedRows.every((r) => r.book_site_id === null), `a book sent by the caller is ignored (${forged ? "refused: " + forged.trim().slice(0, 40) : `${forgedRows.length} rows, Cosystem's book`})`);
  check(n((await one("select count(*) c from ledger_entries")).c) - before === forgedRows.length, "…and nothing else was written");

  const lock1 = await err("update sites set owner_id=null where id=$1", [T.id]);
  check(/site_book_locked/.test(lock1), "a third-party site with entries cannot fall back into Cosystem's book");
  const lock2 = await err("update sites set owner_id=$1 where id=$2", [owner.id, C.id]);
  check(/site_book_locked/.test(lock2), "a Cosystem site with entries cannot become third-party");
  check((await err("update sites set owner_id=$1 where id=$2", [owner2.id, T.id])) === "", "changing the owner of a third-party site is allowed (same book)");

  // ── 5. once-only inside a book ───────────────────────────────────────────
  const dup = await err("select post_ledger_entries($1::jsonb)", [JSON.stringify([
    { event_type: "site_sale_payment_received", account: "cash", direction: "debit", amount: 25000, site_sale_id: tSale },
    { event_type: "site_sale_payment_received", account: "revenue_sales", direction: "credit", amount: 25000, site_sale_id: tSale },
  ])]);
  check(/23505/.test(dup), `once-only: the sale cannot be paid twice in its book (${dup.trim().slice(0, 50)})`);
  check(/already_completed/.test(await err("select settle_unit_reservation_completion($1, null)", [tRes])), "completing twice posts nothing");

  // ── 6. the Book page and CSV ─────────────────────────────────────────────
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
  await p.fill('input[name="email"]', "admin@verihome.id");
  await p.fill('input[name="password"]', process.env.ADMIN_PASSWORD ?? "LocalAdmin!123");
  await p.locator("form").filter({ has: p.locator('input[name="password"]') }).first().locator('button[type="submit"]').click();
  await p.waitForTimeout(2500);
  const r1 = await p.goto(`${BASE}/site/${T.slug}/buku`);
  const cashTile = await p.textContent('[data-book-position="cash"]').catch(() => "");
  check(r1.status() === 200 && /265\.000/.test(cashTile), `Book page opens for the third-party site, cash Rp265.000 (205.000 + 100.000 − 40.000 refund) (HTTP ${r1.status()})`);
  check(await p.locator(`aside a[href="/site/${T.slug}/buku"]`).count() > 0, "…and is in its menu");
  const csv = await p.request.get(`${BASE}/api/site/${T.slug}/buku`);
  const body = await csv.text();
  check(csv.status() === 200 && /^\uFEFF?Tanggal,/.test(body) && body.split("\r\n").length - 1 === (await one("select count(*) c from ledger_entries where book_site_id=$1", [T.id])).c * 1,
    `CSV: a header and one row per entry of the book (HTTP ${csv.status()})`);
  const r2 = await p.goto(`${BASE}/site/${C.slug}/buku`);
  check(r2.status() === 404, `a site Cosystem runs has no Book page (HTTP ${r2.status()})`);
  check(await p.locator(`aside a[href="/site/${C.slug}/buku"]`).count() === 0, "…nor a menu entry");
  check((await p.request.get(`${BASE}/api/site/${C.slug}/buku`)).status() === 404, "…nor a CSV");
  await browser.close();

  // Not readable from the browser's keys.
  const grants = await all(`select p.proname, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') u
    from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public'
     and p.proname in ('ledger_balances_for_site','ledger_revenue_by_month_for_site','ledger_site_book_checks','ledger_record_site','ledger_entry_book','site_is_third_party','site_has_ledger_entries')`);
  check(grants.length === 7 && grants.every((g) => !g.a && !g.u), "book readers: no execute for anon or authenticated");

  await db.end();
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
