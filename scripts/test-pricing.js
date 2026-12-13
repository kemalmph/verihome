#!/usr/bin/env node
/**
 * Pricing (20261205090000): Flex quota, discounts & vouchers, payment
 * methods, cost of goods — in the database and in a real browser.
 *
 *   1. Cost: a booking copies its unit's cost (cost × length × seats); a
 *      membership copies its plan's; a bundle's extra cost is added.
 *   2. Flex: a member with 2 day passes books 3 days of hot desk — 2 free,
 *      1 charged less the 10% member discount. The next booking that month
 *      uses no pass and pays the member price. The database refuses a pass
 *      over the quota, under a lock.
 *   3. Vouchers: created on Prices; a sale with the code is stored net; the
 *      use limit, scope, dates and site are enforced by the database. The
 *      front office gets no manual-discount field; finance does.
 *   4. Net posting: settling a discounted sale posts the net; a sale
 *      discounted to nothing is settled without posting.
 *   5. Payment methods: every payment path records its method; a method the
 *      site does not accept is refused; the Finance page totals by method.
 *   6. Margin on Prices (HPP and margin columns); Finance margin only with
 *      site.revenue.
 *   7. site_vouchers is not readable with the browser's keys.
 *
 * Needs the local stack and a built app started with the local Supabase env.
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
const ymd = (d) => d.toISOString().slice(0, 10);

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const all = async (sql, a = []) => (await db.query(sql, a)).rows;
  const fails = async (sql, a, re) => {
    try { await db.query(sql, a); return `no error`; } catch (e) { return re.test(e.message) ? true : e.message; }
  };
  const svc = createClient(SUPA, process.env.SERVICE, { auth: { persistSession: false } });
  const pw = "Pricing!2468";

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

  // Bookings in the next calendar month (Jakarta), so the month's quota is
  // untouched by anything else and every date is in the future.
  const now = new Date();
  const m0 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 3));
  const day = (n) => { const d = new Date(m0); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };

  const slug = `harga-${RUN}`;
  const site = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id", [`Harga ${RUN}`, slug]);
  const desk = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price, cost_price) values ($1,'Hot desk A','hot_desk','daily',10,100000,30000) returning id", [site.id]);
  const room = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price, cost_price) values ($1,'Ruang rapat 1','meeting_room','hourly',1,200000,50000) returning id", [site.id]);
  const kopi = await one("insert into items(site_id, name, unit, kind, cost_price, sell_price) values ($1,'Kopi','gelas','consumable',8000,25000) returning id", [site.id]);
  const plan = await one(`insert into membership_plans(site_id, name, price, period, day_passes_per_month, meeting_room_hours_per_month, discount_pct, cost_price)
    values ($1,'Flex 2',750000,'monthly',2,3,10,200000) returning id`, [site.id]);

  const fo = await person("fo", site.id, "front_office");
  const fin = await person("fin", site.id, "finance");
  const bo = await person("bo", site.id, "back_office");
  const sup = await person("sup", site.id, "superstaff");
  const mUser = await person("mbr", site.id, null);
  const sm = await one("insert into site_members(site_id, user_id) values ($1,$2) returning id", [site.id, mUser.id]);
  const ms = await one(`insert into memberships(membership_code, site_id, plan_id, site_member_id, user_id, member_name, starts_on, ends_on, price, period,
      day_passes_per_month, meeting_room_hours_per_month, discount_pct, cost_price, status)
    values ($1,$2,$3,$4,$5,$6,$7,$8,750000,'monthly',2,3,10,200000,'active') returning id`,
    [`MB-T-${RUN}`, site.id, plan.id, sm.id, mUser.id, `mbr ${RUN}`, ymd(now), day(60)]);

  const browser = await chromium.launch();
  const errors = [];
  const open = async (who, path) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies(who.cookies);
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    p.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
    const r = await p.goto(`${BASE}${path}`);
    return { ctx, p, status: r.status() };
  };
  const pickMember = async (scope, p, text) => {
    await scope.locator('input[role="combobox"]').first().fill(text);
    await p.getByRole("option", { name: new RegExp(text) }).first().click();
  };

  // ── 1+2. Flex: 3 days of hot desk on 2 passes, from the front office ─────
  let flexRes;
  {
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    const form = p.locator("#booking");
    await form.getByRole("button", { name: "Booking baru" }).click();
    await form.locator('select[name="unit_id"]').selectOption(desk.id);
    await pickMember(form, p, `mbr ${RUN}`);
    await form.locator('input[type="date"]').first().fill(day(0));
    await form.locator('input[name="end_date"]').fill(day(2));
    // Discount and voucher are always on the form (owner, 12 Dec 2026); the
    // manual discount is disabled without site.billing.
    check(await form.locator('input[name="voucher_code"]').count() === 1, "front office: voucher field shown without a click");
    check(await form.locator('input[name="discount_value"]').isDisabled(), "front office: discount field shown but disabled (no site.billing)");
    await form.getByRole("button", { name: "Simpan booking" }).click();
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 }).catch(() => {});
    flexRes = await one("select * from unit_reservations where unit_id=$1 and membership_id=$2 order by created_at limit 1", [desk.id, ms.id]);
    check(!!flexRes && Number(flexRes.pass_units) === 2, `2 day passes used (${flexRes?.pass_units})`);
    // 3 × 100.000 − 2 free = 100.000, less 10% = 90.000.
    check(Number(flexRes?.total_price) === 90000 && Number(flexRes?.discount_amount) === 10000,
      `charged 1 day less 10%: Rp90.000, discount Rp10.000 (${flexRes?.total_price}, ${flexRes?.discount_amount})`);
    check(Number(flexRes?.cost_total) === 90000 && Number(flexRes?.unit_cost) === 30000, `cost copied: 3 × 30.000 (${flexRes?.cost_total})`);
    check(/Diskon member 10%/.test(flexRes?.discount_note ?? ""), `discount note names it (${flexRes?.discount_note})`);
    const page = await p.textContent("[data-pricing]").catch(() => "");
    check(/2 hari gratis/.test(page) && /Rp10\.000/.test(page), `booking page shows quota and discount (${page})`);
    const u = await one("select * from membership_usage($1, $2::date)", [ms.id, day(0)]);
    check(Number(u.day_passes) === 2, `membership_usage counts the passes (${u.day_passes})`);
    await ctx.close();
  }
  {
    // Same month, quota spent: a day at the member price.
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    const form = p.locator("#booking");
    await form.getByRole("button", { name: "Booking baru" }).click();
    await form.locator('select[name="unit_id"]').selectOption(desk.id);
    await pickMember(form, p, `mbr ${RUN}`);
    await form.locator('input[type="date"]').first().fill(day(5));
    await form.locator('input[name="end_date"]').fill(day(5));
    await form.getByRole("button", { name: "Simpan booking" }).click();
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 }).catch(() => {});
    const r2 = await one("select * from unit_reservations where unit_id=$1 and membership_id=$2 and starts_at::date >= $3::date + 4 order by created_at desc limit 1", [desk.id, ms.id, day(0)]);
    check(!!r2 && Number(r2.pass_units) === 0 && Number(r2.total_price) === 90000, `quota spent: 0 passes, Rp90.000 (${r2?.pass_units}, ${r2?.total_price})`);
    await ctx.close();
  }
  {
    // The database: a third pass in the month is refused, whoever writes it.
    const r3 = await one("select id from unit_reservations where unit_id=$1 and membership_id=$2 and pass_units=0 limit 1", [desk.id, ms.id]);
    const e = await fails("update unit_reservations set pass_units=1 where id=$1", [r3.id], /pass_quota_exceeded/);
    check(e === true, `pass over quota refused by the database (${e})`);
    const g = await one("insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use) values ($1,$2,'x',$3,$4,'daily',100000,100000,false) returning id",
      [`RS-G-${RUN}`, desk.id, `${day(10)}T00:00:00+07`, `${day(11)}T00:00:00+07`]);
    const e2 = await fails("update unit_reservations set pass_units=1 where id=$1", [g.id], /pass_needs_membership/);
    check(e2 === true, `a pass needs a membership (${e2})`);
    await db.query("delete from unit_reservations where id=$1", [g.id]);
    // Meeting-room hours: 3 a month.
    const h = await one(`insert into unit_reservations(reservation_code, unit_id, membership_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, pass_units, exclusive_use)
      values ($1,$2,$3,'x',$4,$5,'hourly',200000,200000,2,true) returning id`, [`RS-H-${RUN}`, room.id, ms.id, `${day(1)}T09:00:00+07`, `${day(1)}T11:00:00+07`]);
    const e3 = await fails(`insert into unit_reservations(reservation_code, unit_id, membership_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, pass_units, exclusive_use)
      values ($1,$2,$3,'x',$4,$5,'hourly',200000,200000,2,true)`, [`RS-H2-${RUN}`, room.id, ms.id, `${day(2)}T09:00:00+07`, `${day(2)}T11:00:00+07`], /pass_quota_exceeded/);
    check(e3 === true, `meeting-room hours: 2 + 2 > 3 refused (${e3})`);
    const hc = await one("select cost_total from unit_reservations where id=$1", [h.id]);
    check(Number(hc.cost_total) === 100000, `hourly cost: 2 h × 50.000 (${hc.cost_total})`);
    await db.query("delete from unit_reservations where id=$1", [h.id]);
  }

  // ── 3. vouchers: created on Prices by back office ────────────────────────
  {
    const { ctx, p } = await open(bo, `/site/${slug}/prices`);
    const unitRow = p.locator("section#unit tr", { hasText: "Hot desk A" });
    const rowText = await unitRow.textContent();
    check(/Rp30\.000/.test(rowText) && /Rp70\.000/.test(rowText) && /70%/.test(rowText), `Prices: unit HPP and margin (${rowText.replace(/\s+/g, " ")})`);
    const planText = await p.locator(`[data-plan="Flex 2"] [data-plan-margin]`).textContent();
    check(/Rp200\.000/.test(planText) && /Rp550\.000/.test(planText), `Prices: plan HPP and margin (${planText})`);
    await p.getByRole("button", { name: "Tambah voucher" }).click();
    const f = p.locator("section#voucher form");
    await f.locator('input[name="code"]').fill(`hemat ${RUN}`);
    await f.locator('input[name="value"]').fill("10");
    await f.locator('input[name="max_uses"]').fill("1");
    await f.locator('input[name="applies_bookings"]').uncheck();
    await f.locator('input[name="applies_memberships"]').uncheck();
    await f.getByRole("button", { name: "Simpan voucher" }).click();
    await p.waitForTimeout(2000);
    const v = await one("select * from site_vouchers where site_id=$1", [site.id]);
    check(!!v && v.code === `HEMAT${RUN}`.toUpperCase() && v.kind === "percent" && Number(v.value) === 10 && v.max_uses === 1
      && v.applies_sales && !v.applies_bookings, `voucher stored normalised: ${v?.code}, 10%, sales only, 1 use`);
    check(await p.locator(`[data-voucher="${v?.code}"]`).count() === 1, "voucher listed on Prices");
    await ctx.close();
  }
  const voucher = await one("select * from site_vouchers where site_id=$1", [site.id]);

  // ── 3+4. a sale with the voucher, then settled by finance (QRIS) ────────
  let vSale;
  {
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    await p.getByRole("button", { name: "Penjualan baru" }).click();
    await p.fill('input[name="buyer_name"]', `Tamu ${RUN}`);
    await p.locator("[data-sale-line]").first().getByLabel("Item").selectOption(kopi.id);
    await p.locator("[data-sale-line]").first().getByLabel("Jumlah").fill("4");
    await p.fill('input[name="voucher_code"]', voucher.code.toLowerCase());
    await p.getByRole("button", { name: "Simpan penjualan" }).click();
    await p.waitForTimeout(2000);
    vSale = await one("select * from site_sales where site_id=$1 and buyer_name=$2", [site.id, `Tamu ${RUN}`]);
    check(!!vSale && Number(vSale.total) === 90000 && Number(vSale.discount_amount) === 10000 && vSale.voucher_id === voucher.id,
      `sale net of voucher: 100.000 − 10% = Rp90.000 (${vSale?.total}, ${vSale?.discount_amount})`);

    // Used up: a second sale with the code is refused, nothing kept.
    await p.getByRole("button", { name: "Penjualan baru" }).click();
    await p.fill('input[name="buyer_name"]', `Tamu2 ${RUN}`);
    await p.locator("[data-sale-line]").first().getByLabel("Item").selectOption(kopi.id);
    await p.fill('input[name="voucher_code"]', voucher.code);
    await p.getByRole("button", { name: "Simpan penjualan" }).click();
    await p.waitForTimeout(2000);
    check(/Kuota pemakaian voucher/.test(await p.locator("form", { hasText: "Simpan penjualan" }).textContent()), "voucher used up: refused with a reason");
    check(!(await one("select 1 x from site_sales where buyer_name=$1", [`Tamu2 ${RUN}`])), "…and no sale stored");
    await ctx.close();
  }
  {
    // Scope and the database guard: a booking cannot carry a sales-only voucher.
    const r = await one("select id from unit_reservations where unit_id=$1 limit 1", [desk.id]);
    const e = await fails("update unit_reservations set voucher_id=$1 where id=$2", [voucher.id, r.id], /voucher_wrong_scope/);
    check(e === true, `voucher scope enforced by the database (${e})`);
    const other = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id", [`Lain ${RUN}`, `lain-${RUN}`]);
    const e2 = await fails("insert into site_sales(site_id, sale_code, voucher_id) values ($1,$2,$3)", [other.id, `PJ-L-${RUN}`, voucher.id], /voucher_not_found/);
    check(e2 === true, `another site's voucher is not found (${e2})`);
    const vw = await one(`insert into site_vouchers(site_id, code, kind, value, valid_until) values ($1,$2,'amount',5000,$3) returning id`, [site.id, `LAMA${RUN}`.slice(0, 20).toUpperCase(), ymd(new Date(Date.now() - 3 * 86400000))]);
    const e3 = await fails("insert into site_sales(site_id, sale_code, voucher_id) values ($1,$2,$3)", [site.id, `PJ-W-${RUN}`, vw.id], /voucher_out_of_window/);
    check(e3 === true, `an expired voucher is refused (${e3})`);
  }
  {
    // Finance sees the manual discount field on the counter.
    const { ctx, p } = await open(sup, `/site/${slug}/front-office`);
    await p.getByRole("button", { name: "Penjualan baru" }).click();
    check(await p.locator('input[name="discount_value"]').isEnabled(), "superstaff (site.billing): manual discount field enabled");
    // A manual discount needs a reason.
    await p.locator("[data-sale-line]").first().getByLabel("Item").selectOption(kopi.id);
    await p.fill('input[name="buyer_name"]', `Manual ${RUN}`);
    await p.fill('input[name="discount_value"]', "25000");
    // The reason appears once a discount is typed, and is required.
    check(await p.locator('input[name="discount_reason"][required]').count() === 1, "a typed discount asks for a required reason");
    await p.fill('input[name="discount_reason"]', "Kompensasi keluhan");
    await p.getByRole("button", { name: "Simpan penjualan" }).click();
    await p.waitForTimeout(2000);
    const s = await one("select * from site_sales where buyer_name=$1", [`Manual ${RUN}`]);
    check(!!s && Number(s.total) === 0 && Number(s.discount_amount) === 25000 && /Kompensasi/.test(s.discount_note ?? ""),
      `manual discount to zero recorded with its reason (${s?.total}, ${s?.discount_note})`);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(fin, `/site/${slug}/billing`);
    const row = p.locator(`section#penjualan [data-sale="${vSale.sale_code}"]`);
    check(/Diskon Rp10\.000/.test(await row.textContent()), "Finance shows the sale's discount");
    await row.getByRole("combobox", { name: "Kanal pembayaran" }).selectOption({ label: "QRIS" });
    await row.getByRole("button", { name: "Tandai lunas" }).click();
    await p.waitForTimeout(2000);
    const s = await one("select s.status, s.payment_method, c.label from site_sales s left join site_payment_channels c on c.id = s.payment_channel_id where s.id=$1", [vSale.id]);
    check(s.status === "paid" && s.payment_method === "qris" && s.label === "QRIS", `sale paid through the QRIS channel (${s.status}, ${s.payment_method}, ${s.label})`);
    const legs = await all("select account, direction, amount from ledger_entries where site_sale_id=$1", [vSale.id]);
    check(legs.length === 2 && legs.every((l) => Number(l.amount) === 90000), `ledger posts the net Rp90.000 (${legs.map((l) => l.amount).join(",")})`);
    // The zero sale: paid with nothing posted.
    const z = await one("select id, sale_code from site_sales where buyer_name=$1", [`Manual ${RUN}`]);
    await p.reload();
    await p.locator(`[data-sale="${z.sale_code}"]`).getByRole("button", { name: "Tandai lunas" }).click();
    await p.waitForTimeout(2000);
    const zs = await one("select status, payment_method from site_sales where id=$1", [z.id]);
    check(zs.status === "paid", `a sale discounted to nothing is settled (${zs.status})`);
    check((await all("select 1 from ledger_entries where site_sale_id=$1", [z.id])).length === 0, "…with nothing posted");
    // Money in by channel and the margin moved to the Sales Report (13 Dec 2026).
    check(await p.locator("section#kanal-pembayaran").count() === 0, "Billing no longer shows money in by channel");
    await p.goto(`${BASE}/site/${slug}/sales-report`);
    const qris = await p.locator('section#kanal-pembayaran [data-channel="QRIS"]').textContent().catch(() => "");
    check(/QRIS/.test(qris) && /Rp90\.000/.test(qris), `Sales Report: money in by channel (${qris.replace(/\s+/g, " ")})`);
    const kinds = await p.locator("section#kategori").textContent().catch(() => "");
    check(/Penjualan lepas/.test(kinds) && !/HPP/.test(kinds), "site finance (no site.revenue) sees sales but no HPP column");
    await ctx.close();
  }

  // ── 5. booking payment by transfer, from the booking page ────────────────
  {
    const { ctx, p } = await open(fin, `/site/booking/${flexRes.reservation_code}`);
    await p.locator("form", { hasText: "Catat pembayaran" }).getByRole("combobox", { name: "Kanal pembayaran" }).selectOption({ label: "Transfer bank" });
    await p.getByRole("button", { name: "Simpan pembayaran" }).click();
    await p.waitForTimeout(2500);
    const pay = await one("select amount, payment_method from reservation_payments where reservation_id=$1", [flexRes.id]);
    check(!!pay && Number(pay.amount) === 90000 && pay.payment_method === "transfer", `booking paid by transfer (${pay?.amount}, ${pay?.payment_method})`);
    check(/Transfer bank/.test(await p.textContent("body")), "payment list names the channel");
    await ctx.close();
  }

  // ── a channel the site switched off is refused (20261215090000) ─────────
  {
    // Payment channels: Back office → Kanal Pembayaran (7 Dec 2026).
    const { ctx, p } = await open(sup, `/site/${slug}/payment-channels`);
    p.once("dialog", (d) => d.accept());
    await p.locator('[data-panel="payment-channels"] [data-channel="E-wallet"]').getByRole("button", { name: "Nonaktifkan" }).click();
    await p.waitForTimeout(2000);
    const ew = await one("select id, is_active from site_payment_channels where site_id=$1 and method='ewallet'", [site.id]);
    check(ew && ew.is_active === false, `Kanal Pembayaran: e-wallet channel switched off (${ew?.is_active})`);
    await ctx.close();
    const r2 = await one("select id from unit_reservations where unit_id=$1 and membership_id=$2 and pass_units=0 limit 1", [desk.id, ms.id]);
    const e = await fails("select record_reservation_payment_via($2, $1, null, null, null, null, null)", [r2.id, ew.id], /payment_channel_not_accepted/);
    check(e === true, `payment through a switched-off channel is refused (${e})`);
    check((await all("select 1 from reservation_payments where reservation_id=$1", [r2.id])).length === 0, "…and nothing is recorded");
  }

  // ── membership: sold with a voucher, paid with a method ──────────────────
  {
    const mv = await one(`insert into site_vouchers(site_id, code, kind, value, applies_bookings, applies_sales) values ($1,$2,'amount',50000,false,false) returning id, code`,
      [site.id, `MEMBER${RUN}`.slice(0, 20).toUpperCase()]);
    const { ctx, p } = await open(sup, `/site/${slug}/members/${sm.id}`);
    await p.getByRole("button", { name: "Buat membership" }).click();
    const f = p.locator("form", { hasText: "Membership baru" });
    await f.locator('select[name="plan_id"]').selectOption(plan.id);
    await f.locator('input[name="starts_on"]').fill(day(0));
    await f.locator('input[name="ends_on"]').fill(day(30));
    await f.locator('input[name="voucher_code"]').fill(mv.code);
    await f.getByRole("button", { name: "Simpan membership" }).click();
    await p.waitForTimeout(2500);
    const m = await one("select * from memberships where voucher_id=$1", [mv.id]);
    check(!!m && Number(m.price) === 700000 && Number(m.discount_amount) === 50000 && Number(m.cost_price) === 200000,
      `membership: 750.000 − 50.000 = Rp700.000, HPP copied (${m?.price}, ${m?.cost_price})`);
    await p.reload();
    const row = p.locator(`[data-membership="${m.membership_code}"]`);
    await row.getByRole("combobox", { name: "Status pembayaran" }).selectOption("paid");
    await row.locator("[data-membership-pay]").getByRole("combobox").selectOption({ label: "Kartu debit/kredit" });
    await row.getByRole("button", { name: "Simpan lunas" }).click();
    await p.waitForTimeout(2500);
    const per = await all("select payment_method, paid_at from membership_periods where membership_id=$1", [m.id]);
    check(per.length > 0 && per.every((x) => x.paid_at && x.payment_method === "card"), `membership periods paid by card (${per.map((x) => x.payment_method)})`);
    await ctx.close();
  }

  // ── folio payment carries its method ─────────────────────────────────────
  {
    const s = await one("insert into site_sales(site_id, sale_code, site_member_id, discount_amount) values ($1,$2,$3,5000) returning id", [site.id, `PJ-F-${RUN}`, sm.id]);
    await db.query("insert into site_sale_items(sale_id, name, qty, sell_price) values ($1,'Kopi',2,25000)", [s.id]);
    const c = await one("select * from charge_sale_to_folio($1, $2, null, null)", [s.id, sm.id]);
    check(Number(c.amount) === 45000, `folio charge is net of the discount (${c.amount})`);
    const { ctx, p } = await open(fin, `/site/${slug}/folio/m-${sm.id}`);
    const f = p.locator("form", { hasText: "Catat pembayaran" });
    await f.getByRole("combobox", { name: "Kanal pembayaran" }).selectOption({ label: "Tunai" });
    await f.getByRole("button", { name: "Catat pembayaran" }).click();
    await p.waitForTimeout(2500);
    const fp = await one("select amount, payment_method from folio_payments where site_member_id=$1", [sm.id]);
    check(!!fp && fp.payment_method === "cash" && Number(fp.amount) === 45000, `folio payment by cash (${fp?.amount}, ${fp?.payment_method})`);
    await ctx.close();
  }

  // ── bundle extra cost, on Prices and on a booking ────────────────────────
  {
    const b = await one(`insert into site_bundles(site_id, name, price, extra_cost) values ($1,$2,500000,40000) returning id`, [site.id, `Rapat ${RUN}`]);
    await db.query("insert into site_bundle_items(bundle_id, item_id, qty) values ($1,$2,4)", [b.id, kopi.id]);
    await db.query("insert into site_bundle_units(bundle_id, site_id, unit_id, qty) values ($1,$2,$3,2)", [b.id, site.id, room.id]);
    const { ctx, p } = await open(bo, `/site/${slug}/prices`);
    const t = await p.locator(`[data-bundle="Rapat ${RUN}"] [data-bundle-margin]`).textContent();
    // 2 h × 50.000 + 4 × 8.000 + 40.000 = 172.000; margin 328.000.
    check(/Rp172\.000/.test(t) && /Rp328\.000/.test(t), `bundle HPP = unit + items + extra (${t})`);
    await ctx.close();
  }

  // ── margin for site.revenue (global finance) ─────────────────────────────
  {
    const gf = await person("gfin", site.id, null);
    await db.query("insert into staff_roles(user_id, role) values ($1,'admin_finance')", [gf.id]);
    const { ctx, p, status } = await open(gf, `/site/${slug}/sales-report`);
    const margin = await p.locator("section#kategori").textContent().catch(() => "");
    check(status === 200 && /Penjualan lepas/.test(margin) && /HPP/.test(margin), `global finance sees HPP and margin on the Sales Report (${status})`);
    await ctx.close();
  }

  // ── 7. not readable from the browser's keys ──────────────────────────────
  {
    const anon = createClient(SUPA, process.env.ANON, { auth: { persistSession: false } });
    const a = await anon.from("site_vouchers").select("id").limit(1);
    check(!!a.error || (a.data ?? []).length === 0, "site_vouchers: anon reads nothing");
    const u = await fo.sb.from("site_vouchers").select("id").limit(1);
    check(!!u.error || (u.data ?? []).length === 0, "site_vouchers: a signed-in user reads nothing");
  }

  check(errors.length === 0, `no 5xx (${errors.slice(0, 3).join(" | ") || "none"})`);
  await browser.close();
  await db.end();
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
