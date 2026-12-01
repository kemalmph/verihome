#!/usr/bin/env node
/**
 * Member folios — the guest ledger (20261202090000), end to end.
 *
 *   1. Front office charges a walk-in sale to a member's folio and one to
 *      their company's: posted at once (receivable / revenue_sales), the sale
 *      'charged'. Over the credit limit, refused and nothing kept.
 *   2. Front office books a room on the member's folio: the charge is
 *      'pending', nothing posted, the booking confirmed; its own payment
 *      paths refuse it (on_folio). Used → posted (receivable / revenue_coworking).
 *   3. Finance pays the folio from its page, in two parts: oldest first, the
 *      sale becomes paid, then the booking. Overpayment refused.
 *   4. Cancelling a pending folio booking voids its charge; a posted one
 *      cannot be cancelled. A charged sale cannot be settled on its own.
 *   5. The receivable equals what folios say is owed; nothing readable by
 *      anon / authenticated; the desk sees the folio but takes no payment.
 *
 * Env: SERVICE, ANON (from `npx supabase status`; never written to a file).
 */
const { chromium } = require("playwright");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");

if (!/127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL ?? "http://127.0.0.1:54321")) { console.error("Refusing to run against a non-local Supabase."); process.exit(2); }
const SUPA = "http://127.0.0.1:54321", BASE = "http://127.0.0.1:3000";
const RUN = Date.now().toString(36);
const res = [];
const check = (ok, what) => { res.push([ok, what]); console.log(ok ? "  ok  " : "  FAIL", what); };

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const all = async (sql, a = []) => (await db.query(sql, a)).rows;
  const err = async (sql, a = []) => { try { await db.query(sql, a); return ""; } catch (e) { return e.message; } };
  const svc = createClient(SUPA, process.env.SERVICE, { auth: { persistSession: false } });
  const pw = "Folio!2468";

  async function person(tag, siteId, role) {
    const email = `${tag}-${RUN}@test.invalid`;
    const { data: u } = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true });
    await svc.from("users").upsert({ id: u.user.id, name: `${tag} ${RUN}`, email }, { onConflict: "id" });
    if (role) await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,$3)", [siteId, u.user.id, role]);
    const jar = new Map();
    const sb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) } });
    await sb.auth.signInWithPassword({ email, password: pw });
    return { id: u.user.id, cookies: [...jar].map(([name, value]) => ({ name, value, url: BASE })), sb };
  }

  const slug = `folio-${RUN}`;
  const site = await one("insert into sites(name, slug, status, opening_time, closing_time) values ($1,$2,'active','07:00','22:00') returning id", [`Folio ${RUN}`, slug]);
  const room = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Ruang Rapat','meeting_room','hourly',6,150000) returning id", [site.id]);
  const kopi = await one("insert into items(site_id, name, unit, kind, cost_price, sell_price) values ($1,'Kopi','gelas','consumable',9000,30000) returning id", [site.id]);
  const fo = await person("fo", site.id, "front_office");
  const fin = await person("fin", site.id, "finance");
  const ana = await person("ana", site.id, null);
  const group = await one("insert into site_member_groups(site_id, name) values ($1,$2) returning id", [site.id, `PT Ana ${RUN}`]);
  const sm = await one("insert into site_members(site_id, user_id, group_id) values ($1,$2,$3) returning id", [site.id, ana.id, group.id]);
  const ms = await one(`insert into memberships(membership_code, site_id, site_member_id, member_name, starts_on, ends_on, price, period, status, payment_status)
    values ($1,$2,$3,$4, current_date - 1, current_date + 60, 500000, 'monthly', 'active', 'unpaid') returning id`, [`MB-F-${RUN}`, site.id, sm.id, `ana ${RUN}`]);

  const browser = await chromium.launch();
  const errors = [];
  const open = async (who, path) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    await ctx.addCookies(who.cookies);
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    p.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
    const r = await p.goto(`${BASE}${path}`);
    return { ctx, p, status: r.status() };
  };
  const sellToFolio = async (p, qty, folio) => {
    await p.getByRole("button", { name: "Penjualan baru" }).click();
    await p.getByRole("radio", { name: "Member" }).click();
    await p.selectOption('select[name="site_member_id"]', sm.id);
    await p.selectOption('select[name="folio"]', folio);
    const line = p.locator("[data-sale-line]").first();
    await line.getByLabel("Item").selectOption(kopi.id);
    await line.getByLabel("Jumlah").fill(String(qty));
    await p.getByRole("button", { name: "Tagihkan ke folio" }).click();
    await p.waitForTimeout(2000);
  };

  // ── 1. sales on folios ───────────────────────────────────────────────────
  {
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    await sellToFolio(p, 2, "member");
    const c = await one("select * from folio_charges where site_member_id=$1", [sm.id]);
    const sale = c && await one("select status, total from site_sales where id=$1", [c.sale_id]);
    check(!!c && c.status === "open" && Number(c.amount) === 60000 && sale.status === "charged",
      `sale charged to the member's folio, open, Rp60.000 (${c?.status}, ${sale?.status})`);
    const legs = c ? await all("select account, direction, amount from ledger_entries where folio_charge_id=$1", [c.id]) : [];
    check(legs.length === 2 && legs.some((l) => l.account === "accounts_receivable" && l.direction === "debit" && Number(l.amount) === 60000)
      && legs.some((l) => l.account === "revenue_sales" && l.direction === "credit"), "posted at once: receivable / revenue_sales");

    await sellToFolio(p, 1, "group");
    const g = await one("select * from folio_charges where group_id=$1", [group.id]);
    check(!!g && Number(g.amount) === 30000 && g.status === "open", "a sale charged to the company's folio");

    // Credit limit: 100.000 for the member; 60.000 used, 2 more coffees fit (60.000 → 120.000? no).
    await db.query("update site_members set credit_limit=100000 where id=$1", [sm.id]);
    const before = Number((await one("select count(*) n from site_sales where site_id=$1", [site.id])).n);
    await sellToFolio(p, 2, "member");
    const text = await p.textContent("main");
    check(/batas kredit/i.test(text ?? ""), `over the credit limit: refused with the limit named`);
    const after = Number((await one("select count(*) n from site_sales where site_id=$1", [site.id])).n);
    check(after === before, "…and no sale kept");
    await db.query("update site_members set credit_limit=null where id=$1", [sm.id]);
    await ctx.close();
  }

  // ── 2. a booking on the folio ────────────────────────────────────────────
  let code, resId;
  {
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    await p.getByRole("button", { name: "Booking baru" }).click();
    await p.selectOption('select[name="membership_id"]', ms.id);
    await p.selectOption('select[name="folio"]', "member");
    // Inside the membership's period: tomorrow, Jakarta.
    const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(Date.now() + 86400000));
    await p.fill('input[name="date"]', tomorrow);
    await p.fill('input[name="start_time"]', "10:00");
    await p.fill('input[name="end_time"]', "12:00");
    await p.getByRole("button", { name: "Simpan booking" }).click();
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 }).catch(async () => {
      console.log("   booking form said:", (await p.locator("form p.text-red-700").allTextContents()).join(" | "));
      throw new Error("booking not saved");
    });
    code = decodeURIComponent(p.url().split("/").pop());
    const r = await one("select id, status, payment_status, total_price from unit_reservations where reservation_code=$1", [code]);
    resId = r.id;
    const c = await one("select * from folio_charges where reservation_id=$1", [r.id]);
    check(r.status === "confirmed" && c?.status === "pending" && Number(c.amount) === 300000 && c.posted_at === null,
      `booking confirmed, charge pending Rp300.000 (${r.status}, ${c?.status})`);
    check((await all("select 1 from ledger_entries where reservation_id=$1", [r.id])).length === 0, "nothing posted before use");
    check(await p.locator("[data-on-folio]").count() === 1, "booking page says it is on the folio");
    await ctx.close();

    const f = await open(fin, `/site/booking/${code}`);
    check(await f.p.getByRole("button", { name: "Tandai lunas" }).count() === 0, "finance gets no Tandai lunas on a folio booking");
    await f.ctx.close();
    check(/on_folio/.test(await err("select record_reservation_payment($1, 1000)", [r.id])), "record_reservation_payment refuses it (on_folio)");

    // Used: move it into the past and complete it, as the cron would.
    await db.query("update unit_reservations set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id=$1", [r.id]);
    await db.query("select settle_unit_reservation_completion($1, null)", [r.id]);
    const after = await one("select status from unit_reservations where id=$1", [r.id]);
    const c2 = await one("select status, posted_at from folio_charges where reservation_id=$1", [r.id]);
    const legs = await all("select account, direction, amount from ledger_entries where reservation_id=$1", [r.id]);
    check(after.status === "completed" && c2.status === "open" && c2.posted_at,
      "used: booking completed, charge posted");
    check(legs.length === 2 && legs.some((l) => l.account === "accounts_receivable" && l.direction === "debit" && Number(l.amount) === 300000)
      && legs.some((l) => l.account === "revenue_coworking" && l.direction === "credit"), "receivable / revenue_coworking 300.000");
    check(/already_completed/.test(await err("select settle_unit_reservation_completion($1, null)", [r.id])), "completing twice posts nothing");
  }

  // ── 3. finance pays the folio ────────────────────────────────────────────
  {
    const desk = await open(fo, `/site/${slug}/folio/m-${sm.id}`);
    check(desk.status === 200 && await desk.p.getByRole("button", { name: "Catat pembayaran" }).count() === 0,
      "the desk sees the folio, without the payment form");
    await desk.ctx.close();

    const { ctx, p } = await open(fin, `/site/${slug}/folio/m-${sm.id}`);
    check(/360\.000/.test(await p.textContent("main")), "folio owes Rp360.000 (60.000 sale + 300.000 booking)");
    const pay = async (amount) => {
      await p.fill('input[name="amount"]', String(amount));
      await p.getByRole("button", { name: "Catat pembayaran" }).click();
      await p.waitForTimeout(1800);
    };
    await pay(500000);
    check(/Melebihi tagihan folio/.test(await p.textContent("main")), "overpayment refused");
    await pay(100000);
    const sale = await one("select s.status from site_sales s join folio_charges c on c.sale_id=s.id where c.site_member_id=$1", [sm.id]);
    const bk = await one("select c.paid_amount, r.payment_status from folio_charges c join unit_reservations r on r.id=c.reservation_id where c.reservation_id=$1", [resId]);
    check(sale.status === "paid" && Number(bk.paid_amount) === 40000 && bk.payment_status === "partial",
      `100.000: the older sale paid, 40.000 on the booking (${sale.status}, ${bk.paid_amount}, ${bk.payment_status})`);
    await pay(260000);
    const bk2 = await one("select c.status, r.payment_status from folio_charges c join unit_reservations r on r.id=c.reservation_id where c.reservation_id=$1", [resId]);
    check(bk2.status === "paid" && bk2.payment_status === "paid", "the rest: the booking paid");
    const cash = await one("select sum(amount) s from ledger_entries where event_type='folio_payment_received' and account='cash' and folio_payment_id in (select id from folio_payments where site_member_id=$1)", [sm.id]);
    check(Number(cash.s) === 360000, "cash in: 360.000 in two payments");
    await ctx.close();
  }

  // ── 4. cancelling, and the other paths ───────────────────────────────────
  {
    const r2 = await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status)
      values ($1,$2,'Ana','2031-09-01T10:00:00+07','2031-09-01T11:00:00+07','hourly',150000,150000,true,'pending','unpaid') returning id`, [`CW-F2-${RUN}`.toUpperCase(), room.id]);
    await db.query("select charge_reservation_to_folio($1,$2,null,null)", [r2.id, sm.id]);
    await db.query("update unit_reservations set status='cancelled' where id=$1", [r2.id]);
    check((await one("select status from folio_charges where reservation_id=$1", [r2.id])).status === "void", "cancelling a pending folio booking voids its charge");
    check(/on_folio_posted/.test(await err("update unit_reservations set status='cancelled' where id=$1", [resId])), "a posted folio booking cannot be cancelled");
    const s3 = await one("insert into site_sales(site_id, sale_code) values ($1,$2) returning id", [site.id, `PJ-F3-${RUN}`]);
    await db.query("insert into site_sale_items(sale_id, name, qty, sell_price) values ($1,'Kopi',1,30000)", [s3.id]);
    await db.query("select charge_sale_to_folio($1,$2,null,null)", [s3.id, sm.id]);
    check(/on_folio/.test(await err("select settle_site_sale_payment($1, null)", [s3.id])), "a charged sale cannot be settled on its own");
    const otherSite = await one("insert into sites(name, slug) values ($1,$2) returning id", [`Lain F ${RUN}`, `lain-f-${RUN}`]);
    const otherGroup = await one("insert into site_member_groups(site_id, name) values ($1,'Lain') returning id", [otherSite.id]);
    const s4 = await one("insert into site_sales(site_id, sale_code) values ($1,$2) returning id", [site.id, `PJ-F4-${RUN}`]);
    await db.query("insert into site_sale_items(sale_id, name, qty, sell_price) values ($1,'Kopi',1,30000)", [s4.id]);
    check(/folio_not_found/.test(await err("select charge_sale_to_folio($1,null,$2,null)", [s4.id, otherGroup.id])),
      "another site's group cannot hold this site's charge");
  }

  // ── 5. the books agree with the folios ───────────────────────────────────
  {
    const ar = await one("select coalesce(sum(case when direction='debit' then amount else -amount end),0) s from ledger_entries where account='accounts_receivable' and (folio_charge_id in (select id from folio_charges where site_id=$1) or folio_payment_id in (select id from folio_payments where site_id=$1))", [site.id]);
    const owed = await one("select coalesce(sum(amount-paid_amount),0) s from folio_charges where site_id=$1 and status='open'", [site.id]);
    check(Number(ar.s) === Number(owed.s), `receivable ${ar.s} equals what the folios say is owed ${owed.s}`);
    const anon = createClient(SUPA, process.env.ANON, { auth: { persistSession: false } });
    for (const t of ["folio_charges", "folio_payments", "folio_allocations"]) {
      const a = await anon.from(t).select("*").limit(1);
      const u = await fo.sb.from(t).select("*").limit(1);
      check((!!a.error || !(a.data ?? []).length) && (!!u.error || !(u.data ?? []).length), `${t}: not readable by anon or a signed-in user`);
    }
    const fpage = await open(fin, `/site/${slug}/finance`);
    check(await fpage.p.locator("section#folio [data-folio]").count() >= 1, "Finance lists folios with a balance");
    await fpage.ctx.close();
  }

  check(errors.length === 0, `no 5xx (${errors.slice(0, 3).join(" | ") || "none"})`);
  await browser.close();
  await db.end();
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
