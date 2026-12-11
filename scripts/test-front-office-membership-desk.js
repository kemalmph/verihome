#!/usr/bin/env node
/**
 * The front office's membership desk (11 Dec 2026), end to end in a browser.
 *
 * A walk-in without a membership: the desk sells to an existing member, to a
 * new member the staff register at the desk, and to one who scans the site's
 * signup QR and fills it on their phone — then the desk accepts them and
 * sells the plan. Dates are filled from today and follow the plan. A
 * superstaff (site.billing) marks it paid on a channel; front_office cannot
 * and is told finance will. With no open form the QR tab says where to make
 * one. Phone viewport: no horizontal overflow. Day Pass: a daily plan ends
 * the day it starts, reaches the ledger at its full price per day, and its
 * hot desk is booked from the desk at no charge — for one day and for three.
 * Weekly: ends six days on, one period at the weekly price, seven hot-desk
 * days, the desk books today. Day Pass 10: ten days per MEMBERSHIP month — a
 * pass bought on the 20th cannot take ten more on the 1st. Hot desk included
 * on a monthly plan: every day free; with a day-pass number, capped by it.
 *
 * Needs the local stack and a built app started with the local Supabase env:
 *   npx supabase start && npm run build && npm run start
 *   ANON=… SERVICE=… NODE_PATH=<dir with pg, @supabase/*> node scripts/test-front-office-membership-desk.js
 * ANON / SERVICE are the local keys from `npx supabase status` (never written
 * to a file). OUT=<dir> also saves screenshots there.
 */
const { chromium, devices } = require("playwright");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");
if (!/127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL ?? "http://127.0.0.1:54321")) { console.error("Refusing to run against a non-local Supabase."); process.exit(2); }
const OUT = process.env.OUT, SUPA = "http://127.0.0.1:54321", BASE = "http://127.0.0.1:3000";
const RUN = Date.now().toString(36);
const res = [];
const check = (ok, what) => { res.push([ok, what]); console.log(ok ? "  ok  " : "  FAIL", what); };

const jktToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
// Same rule as src/lib/coworking/membership-term.ts.
function termEnd(s, period) {
  const start = new Date(`${s}T00:00:00Z`), months = period === "yearly" ? 12 : 1, day = start.getUTCDate();
  const end = new Date(start); end.setUTCDate(1); end.setUTCMonth(end.getUTCMonth() + months);
  end.setUTCDate(Math.min(day, new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate()));
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const svc = createClient(SUPA, process.env.SERVICE, { auth: { persistSession: false } });

  async function staff(role) {
    const email = `desk-${role}-${RUN}@test.invalid`, pw = "MembershipDesk!2468";
    const { data: u } = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true });
    await svc.from("users").upsert({ id: u.user.id, name: `Desk ${role}`, email }, { onConflict: "id" });
    const jar = new Map();
    const sb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) } });
    await sb.auth.signInWithPassword({ email, password: pw });
    return { id: u.user.id, jar };
  }

  const slug = `desk-${RUN}`;
  const site = await one("insert into sites(name, slug, status, opening_time, closing_time) values ($1,$2,'active','08:00','21:00') returning id", [`Desk ${RUN}`, slug]);
  const ss = await staff("superstaff"), fo = await staff("front_office");
  await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'superstaff'), ($1,$3,'front_office')", [site.id, ss.id, fo.id]);
  await db.query("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Coworking Desk','hot_desk','daily',20,75000)", [site.id]);
  const monthly = await one("insert into membership_plans(site_id, name, price, period) values ($1,'Bulanan Desk',500000,'monthly') returning id", [site.id]);
  await db.query("insert into membership_plans(site_id, name, price, period) values ($1,'Tahunan Desk',5000000,'yearly')", [site.id]);
  // Day Pass (20261221090000): per day, hot desk included.
  const dayPass = await one("insert into membership_plans(site_id, name, price, period, hot_desk_included) values ($1,'Day Pass',50000,'daily',true) returning id", [site.id]);
  // Weekly (20261222090000): per week, hot desk every day.
  // Hot desk every day (20261223090000): a monthly plan with the hot desk and no day-pass number.
  const cowork = await one("insert into membership_plans(site_id, name, price, period, hot_desk_included) values ($1,'Coworking Bulanan',1000000,'monthly',true) returning id", [site.id]);
  const weekly = await one("insert into membership_plans(site_id, name, price, period, hot_desk_included) values ($1,'Mingguan',400000,'weekly',true) returning id", [site.id]);
  const token = `desk${RUN}${"x".repeat(24)}`.slice(0, 32);
  const form = await one("insert into site_member_forms(site_id, title, public_token, status) values ($1,'Daftar member',$2,'open') returning id", [site.id, token]);
  // An existing member.
  const { data: ex } = await svc.auth.admin.createUser({ email: `lama-${RUN}@test.invalid`, email_confirm: true });
  await svc.from("users").upsert({ id: ex.user.id, name: `Member Lama ${RUN}`, email: `lama-${RUN}@test.invalid` }, { onConflict: "id" });
  const exMember = await one("insert into site_members(site_id, user_id) values ($1,$2) returning id", [site.id, ex.user.id]);
  const channels = (await db.query("select id, label from site_payment_channels where site_id=$1 and is_active order by sort_order", [site.id])).rows;
  check(channels.length > 0, `site has payment channels (${channels.map((c) => c.label).join(", ")})`);

  const today = jktToday();
  const browser = await chromium.launch();
  const ctxFor = async (who, opts) => {
    const ctx = await browser.newContext(opts);
    await ctx.addCookies([...who.jar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    return p;
  };
  const desk = (p) => p.locator("[data-membership-desk]");
  const pick = async (p, name, text) => {
    await p.locator(`input[type="hidden"][name="${name}"] + input[role="combobox"]`).fill(text);
    await p.getByRole("option", { name: new RegExp(text) }).first().click();
  };

  try {
    // ── 1. superstaff, existing member, paid on the spot ─────────────────
    const p = await ctxFor(ss, { viewport: { width: 1280, height: 900 } });
    await p.goto(`${BASE}/site/${slug}/front-office`);
    check(await p.locator("[data-membership-desk]").count() === 0, "desk is closed until 'Jual paket membership' is pressed");
    await p.locator("[data-open-membership-desk]").click();
    check(await desk(p).getAttribute("data-membership-desk") === "who", "desk opens on step 1 (member)");
    check(await p.locator('[data-desk-mode="existing"][aria-selected="true"]').count() === 1, "with members, 'Member terdaftar' is the first tab");
    await pick(p, "site_member_id", `Member Lama ${RUN}`);
    await desk(p).locator('select[name="plan_id"]').selectOption(monthly.id);
    check(await desk(p).locator('input[name="starts_on"]').inputValue() === today, `start date filled with today (${today})`);
    check(await desk(p).locator('input[name="ends_on"]').inputValue() === termEnd(today, "monthly"), `end date one month on (${termEnd(today, "monthly")})`);
    await desk(p).locator('select[name="plan_id"]').selectOption({ label: /Tahunan Desk/ }).catch(async () => {
      const v = await desk(p).locator('select[name="plan_id"] option', { hasText: "Tahunan Desk" }).getAttribute("value");
      await desk(p).locator('select[name="plan_id"]').selectOption(v);
    });
    check(await desk(p).locator('input[name="ends_on"]').inputValue() === termEnd(today, "yearly"), "end date follows a yearly plan");
    const v = await desk(p).locator('select[name="plan_id"] option', { hasText: "Bulanan Desk" }).getAttribute("value");
    await desk(p).locator('select[name="plan_id"]').selectOption(v);
    check(await desk(p).locator('select[name="status"]').inputValue() === "active", "status starts on Aktif at the desk");
    await desk(p).getByRole("button", { name: "Simpan membership" }).click();
    await p.locator("[data-desk-pay]").waitFor({ timeout: 15000 });
    check(await p.locator("[data-desk-mark-paid]").count() === 1, "superstaff is offered 'Tandai lunas'");
    await p.locator("[data-desk-mark-paid]").click();
    await p.locator('[data-desk-done="paid"]').waitFor({ timeout: 15000 });
    const m1 = await one("select status, payment_status, starts_on::text, ends_on::text from memberships where site_member_id=$1", [exMember.id]);
    check(m1 && m1.status === "active" && m1.payment_status === "paid", `existing member: membership active and paid (${m1?.status}/${m1?.payment_status})`);
    check(m1 && m1.starts_on === today && m1.ends_on === termEnd(today, "monthly"), "existing member: stored dates are today → one month");
    check(await p.locator('a[href="#booking"]').count() === 1, "done: next step points at the booking counter");
    if (OUT) await p.screenshot({ path: `${OUT}/desk-done.png`, fullPage: false });

    // ── 2. registered at the desk, pay later ─────────────────────────────
    await p.getByRole("button", { name: "Jual paket membership lain" }).click();
    await p.locator('[data-desk-mode="new"]').click();
    const f = p.locator("[data-add-member-form]");
    await f.locator('input[name="name"]').fill(`Walk In ${RUN}`);
    await f.locator('input[name="email"]').fill(`walkin-${RUN}@test.invalid`);
    await f.locator('input[name="phone"]').fill("0812-3333-4444");
    if (OUT) await p.screenshot({ path: `${OUT}/desk-new-member.png`, fullPage: false });
    await f.getByRole("button", { name: "Simpan member" }).click();
    await p.locator('[data-membership-desk="plan"]').waitFor({ timeout: 15000 });
    check((await desk(p).locator("h3").first().textContent()).includes(`Walk In ${RUN}`), "plan step names the new member");
    check(/Akun Cosystem baru dibuat/.test(await p.locator("[data-desk-member-note]").textContent()), "plan step says a new account was made");
    await desk(p).locator('select[name="plan_id"]').selectOption(monthly.id);
    const wm = await one("select sm.id from site_members sm join users u on u.id=sm.user_id where sm.site_id=$1 and u.email=$2", [site.id, `walkin-${RUN}@test.invalid`]);
    check(!!wm, "the walk-in is now a site member");
    await desk(p).getByRole("button", { name: "Simpan membership" }).click();
    await p.locator("[data-desk-pay]").waitFor({ timeout: 15000 });
    await p.getByRole("button", { name: "Bayar nanti" }).click();
    await p.locator('[data-desk-done="unpaid"]').waitFor({ timeout: 15000 });
    const m2 = await one("select status, payment_status, plan_id from memberships where site_member_id=$1", [wm.id]);
    check(m2 && m2.status === "active" && m2.payment_status === "unpaid" && m2.plan_id === monthly.id, `desk signup: membership active, unpaid, monthly plan (${m2?.status}/${m2?.payment_status})`);

    // ── 3. scan QR, fill on a phone, accept at the desk ──────────────────
    await p.getByRole("button", { name: "Jual paket membership lain" }).click();
    await p.locator('[data-desk-mode="qr"]').click();
    check(await p.locator("[data-desk-qr] svg").count() === 1, "QR tab draws the code");
    check((await p.locator("[data-desk-qr]").textContent()).includes(`/daftar/${token}`), "QR tab shows the form's public link");
    const phone = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
    await phone.goto(`${BASE}/daftar/${token}`);
    await phone.fill('input[name="name"]', `Scan QR ${RUN}`);
    await phone.fill('input[name="nickname"]', "Scan");
    await phone.fill('input[name="email"]', `scan-${RUN}@test.invalid`);
    await phone.fill('input[name="username"]', `scan${RUN}`.slice(0, 30));
    await phone.fill('input[name="password"]', "ScanQr!2468");
    await phone.fill('input[name="password_confirm"]', "ScanQr!2468");
    await phone.fill('input[name="birth_year"]', "1995");
    await phone.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await phone.locator("[data-signup-done]").waitFor({ timeout: 15000 });
    check(true, "walk-in sends the public form from a phone");
    const row = p.locator(`[data-desk-application="scan-${RUN}@test.invalid"]`);
    await row.waitFor({ timeout: 15000 });
    check(true, "the application appears on the desk without reloading (polling)");
    if (OUT) await p.screenshot({ path: `${OUT}/desk-qr.png`, fullPage: false });
    await row.getByRole("button", { name: "Terima & lanjut" }).click();
    await p.locator('[data-membership-desk="plan"]').waitFor({ timeout: 15000 });
    check((await desk(p).locator("h3").first().textContent()).includes(`Scan QR ${RUN}`), "accepted applicant goes straight to the plan step");
    const app = await one("select status, site_member_id from site_member_applications where form_id=$1 and email=$2", [form.id, `scan-${RUN}@test.invalid`]);
    check(app?.status === "approved" && !!app.site_member_id, "application approved and linked to a site member");
    await desk(p).getByRole("button", { name: "Simpan membership" }).click();
    await p.locator("[data-desk-pay]").waitFor({ timeout: 15000 });
    await p.locator("[data-desk-mark-paid]").click();
    await p.locator('[data-desk-done="paid"]').waitFor({ timeout: 15000 });
    const m3 = await one("select status, payment_status from memberships where site_member_id=$1", [app.site_member_id]);
    check(m3?.status === "active" && m3?.payment_status === "paid", "QR signup: membership active and paid");

    // ── 4. front_office on a phone: no 'Tandai lunas'; no overflow ───────
    const q = await ctxFor(fo, { ...devices["iPhone 13"] });
    await q.goto(`${BASE}/site/${slug}/front-office#membership`);
    await q.locator("[data-open-membership-desk]").click();
    await pick(q, "site_member_id", `Walk In ${RUN}`);
    const overflow = await q.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `phone: desk does not overflow the width (${overflow}px)`);
    if (OUT) await q.screenshot({ path: `${OUT}/desk-phone.png`, fullPage: false });
    await desk(q).getByRole("button", { name: "Simpan membership" }).click();
    await q.locator("[data-desk-pay]").waitFor({ timeout: 15000 });
    check(await q.locator("[data-desk-mark-paid]").count() === 0, "front_office is not offered 'Tandai lunas'");
    check(/bagian keuangan/.test(await q.locator("[data-desk-pay]").textContent()), "front_office is told finance records the payment");

    // ── 6. Day Pass, one day: full price, hot desk free ──────────────────
    {
      await p.goto(`${BASE}/site/${slug}/front-office`);
      await p.locator("[data-open-membership-desk]").click();
      await pick(p, "site_member_id", `Member Lama ${RUN}`);
      const opt = desk(p).locator('select[name="plan_id"] option', { hasText: "Day Pass" });
      check(/Rp50\.000\/hari/.test(await opt.textContent()), `Day Pass is offered per day (${(await opt.textContent()).trim()})`);
      await desk(p).locator('select[name="plan_id"]').selectOption(dayPass.id);
      check(await desk(p).locator('input[name="ends_on"]').inputValue() === today, "Day Pass ends the day it starts");
      await desk(p).getByRole("button", { name: "Simpan membership" }).click();
      await p.locator("[data-desk-pay]").waitFor({ timeout: 15000 });
      await p.locator("[data-desk-mark-paid]").click();
      await p.locator('[data-desk-done="paid"]').waitFor({ timeout: 15000 });
      const ms = await one("select id, price, period, day_passes_per_month, payment_status from memberships where site_member_id=$1 and plan_id=$2 order by created_at desc limit 1", [exMember.id, dayPass.id]);
      check(ms?.period === "daily" && Number(ms.day_passes_per_month) === 1 && ms.payment_status === "paid", `Day Pass stored daily, 1 hot-desk day, paid (${ms?.period}, ${ms?.day_passes_per_month}, ${ms?.payment_status})`);
      const per = (await db.query("select amount from membership_periods where membership_id=$1", [ms.id])).rows;
      check(per.length === 1 && Number(per[0].amount) === 50000, `one period at the full Rp50.000 (${per.map((x) => x.amount)})`);
      const led = await one("select coalesce(sum(amount),0) s from ledger_entries where membership_id=$1 and account='unearned_revenue' and direction='credit'", [ms.id]);
      check(Number(led.s) === 50000, `ledger holds Rp50.000 as unearned revenue, not a thirtieth (${led.s})`);
      check(await p.locator("[data-day-pass-desk]").count() === 1, "done: the desk offers the Day Pass hot desk");
      if (OUT) await p.screenshot({ path: `${OUT}/desk-day-pass.png`, fullPage: false });
      await p.locator("[data-day-pass-book]").click();
      await p.locator("[data-day-pass-booked]").waitFor({ timeout: 15000 });
      check(await p.locator("[data-day-pass-booked]").getAttribute("data-day-pass-booked") === "0", "hot desk booked at no charge");
      const r = await one("select pass_units, total_price, membership_id from unit_reservations where membership_id=$1", [ms.id]);
      check(r && Number(r.pass_units) === 1 && Number(r.total_price) === 0, `booking uses the pass's day (${r?.pass_units}, Rp${r?.total_price})`);
      if (OUT) await p.screenshot({ path: `${OUT}/desk-day-pass-booked.png`, fullPage: false });
    }

    // ── 7. Day Pass, three days ──────────────────────────────────────────
    {
      await p.goto(`${BASE}/site/${slug}/front-office`);
      await p.locator("[data-open-membership-desk]").click();
      await pick(p, "site_member_id", `Walk In ${RUN}`);
      await desk(p).locator('select[name="plan_id"]').selectOption(dayPass.id);
      const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 2);
      const last = d.toISOString().slice(0, 10);
      await desk(p).locator('input[name="ends_on"]').fill(last);
      await desk(p).getByRole("button", { name: "Simpan membership" }).click();
      await p.locator("[data-desk-pay]").waitFor({ timeout: 15000 });
      await p.locator("[data-desk-mark-paid]").click();
      await p.locator('[data-desk-done="paid"]').waitFor({ timeout: 15000 });
      const ms = await one("select id, day_passes_per_month from memberships where site_member_id=$1 and plan_id=$2 order by created_at desc limit 1", [wm.id, dayPass.id]);
      const per = (await db.query("select amount from membership_periods where membership_id=$1 order by period_no", [ms.id])).rows;
      check(per.length === 3 && per.every((x) => Number(x.amount) === 50000), `three days: three periods of Rp50.000 (${per.map((x) => x.amount)})`);
      check(Number(ms.day_passes_per_month) === 3, `three days: three hot-desk days (${ms.day_passes_per_month})`);
      await p.locator("[data-day-pass-book]").click();
      await p.locator("[data-day-pass-booked]").waitFor({ timeout: 15000 });
      const r = await one("select pass_units, total_price from unit_reservations where membership_id=$1", [ms.id]);
      check(r && Number(r.pass_units) === 3 && Number(r.total_price) === 0, `three-day desk booking is free (${r?.pass_units}, Rp${r?.total_price})`);
      // A second desk the same days is beyond the pass: charged, not free.
      const e = await db.query("update unit_reservations set pass_units = pass_units + 1 where membership_id=$1", [ms.id]).then(() => null, (x) => x.message);
      check(/pass_exceeds_booking|pass_quota_exceeded/.test(e ?? ""), `the pass cannot cover more than its days (${e})`);
    }

    // ── 8. weekly ────────────────────────────────────────────────────────
    {
      await p.goto(`${BASE}/site/${slug}/front-office`);
      await p.locator("[data-open-membership-desk]").click();
      await pick(p, "site_member_id", `Member Lama ${RUN}`);
      const opt = desk(p).locator('select[name="plan_id"] option', { hasText: "Mingguan" });
      check(/Rp400\.000\/minggu/.test(await opt.textContent()), `weekly is offered per week (${(await opt.textContent()).trim()})`);
      await desk(p).locator('select[name="plan_id"]').selectOption(weekly.id);
      const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 6);
      const last = d.toISOString().slice(0, 10);
      check(await desk(p).locator('input[name="ends_on"]').inputValue() === last, `weekly ends six days on (${last})`);
      await desk(p).getByRole("button", { name: "Simpan membership" }).click();
      await p.locator("[data-desk-pay]").waitFor({ timeout: 15000 });
      await p.locator("[data-desk-mark-paid]").click();
      await p.locator('[data-desk-done="paid"]').waitFor({ timeout: 15000 });
      const ms = await one("select id, day_passes_per_month from memberships where site_member_id=$1 and plan_id=$2 order by created_at desc limit 1", [exMember.id, weekly.id]);
      const per = (await db.query("select amount from membership_periods where membership_id=$1", [ms.id])).rows;
      check(per.length === 1 && Number(per[0].amount) === 400000, `weekly: one period of Rp400.000 (${per.map((x) => x.amount)})`);
      check(Number(ms.day_passes_per_month) === 7, `weekly: seven hot-desk days (${ms.day_passes_per_month})`);
      check(/hari ini/.test(await p.locator("[data-day-pass-desk]").textContent()), "weekly: the desk books today's hot desk");
      await p.locator("[data-day-pass-book]").click();
      await p.locator("[data-day-pass-booked]").waitFor({ timeout: 15000 });
      const r = await one("select pass_units, total_price from unit_reservations where membership_id=$1", [ms.id]);
      check(r && Number(r.pass_units) === 1 && Number(r.total_price) === 0, `weekly: today's desk is free, one day used (${r?.pass_units}, Rp${r?.total_price})`);
    }

    // ── 9. Day Pass 10: ten days per membership month ────────────────────
    {
      const unit = await one("select id from lettable_units where site_id=$1 and unit_type='hot_desk'", [site.id]);
      const m10 = await one(`insert into memberships(membership_code, site_id, site_member_id, user_id, member_name, starts_on, ends_on, status, payment_status, period, price, day_passes_per_month)
        values ($1,$2,$3,$4,'x','2031-03-20','2031-04-19','active','unpaid','monthly',700000,10) returning id`,
        [`MB-D10-${RUN}`, site.id, exMember.id, ex.user.id]);
      const res = (from, to, n) => db.query(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, membership_id, pass_units)
        values ($1,$2,'x',$3,$4,'daily',75000,0,false,'confirmed',$5,$6)`, [`R-${RUN}-${from}`, unit.id, `${from} 00:00+07`, `${to} 00:00+07`, m10.id, n]).then(() => null, (e) => e.message);
      check(await res("2031-03-24", "2031-03-30", 6) === null, "Day Pass 10: six days in March");
      check(await res("2031-04-02", "2031-04-06", 4) === null, "…and four in April, the same membership month");
      const e = await res("2031-04-08", "2031-04-09", 1);
      check(/pass_quota_exceeded/.test(e ?? ""), `…an eleventh day is refused, though it is a new calendar month (${e})`);
      const u = await one("select day_passes from membership_usage($1, '2031-04-10')", [m10.id]);
      check(Number(u.day_passes) === 10, `usage counts the membership month (${u.day_passes} of 10)`);
    }

    // ── 10. monthly with the hot desk: every day ─────────────────────────
    {
      await p.goto(`${BASE}/site/${slug}/front-office`);
      await p.locator("[data-open-membership-desk]").click();
      await pick(p, "site_member_id", `Scan QR ${RUN}`);
      await desk(p).locator('select[name="plan_id"]').selectOption(cowork.id);
      await desk(p).getByRole("button", { name: "Simpan membership" }).click();
      await p.locator("[data-desk-pay]").waitFor({ timeout: 15000 });
      await p.getByRole("button", { name: "Bayar nanti" }).click();
      await p.locator('[data-desk-done="unpaid"]').waitFor({ timeout: 15000 });
      const ms = await one("select id, day_passes_per_month from memberships where plan_id=$1 order by created_at desc limit 1", [cowork.id]);
      check(Number(ms.day_passes_per_month) === 31, `monthly hot-desk plan: every day of the membership month (${ms.day_passes_per_month})`);
      check(/hari ini/.test(await p.locator("[data-day-pass-desk]").textContent()), "monthly hot-desk plan: the desk books today's hot desk");
      await p.locator("[data-day-pass-book]").click();
      await p.locator("[data-day-pass-booked]").waitFor({ timeout: 15000 });
      const r = await one("select pass_units, total_price from unit_reservations where membership_id=$1", [ms.id]);
      check(r && Number(r.pass_units) === 1 && Number(r.total_price) === 0, `monthly hot-desk plan: today's desk free (${r?.pass_units}, Rp${r?.total_price})`);
      // A plan with the hot desk AND a day-pass number keeps the number (Virtual Office).
      const vo = await one(`insert into memberships(membership_code, site_id, site_member_id, user_id, member_name, starts_on, ends_on, status, payment_status, period, price, hot_desk_included, day_passes_per_month)
        values ($1,$2,$3,$4,'x','2031-05-01','2032-04-30','active','unpaid','yearly',4800000,true,1) returning day_passes_per_month`,
        [`MB-VO-${RUN}`, site.id, exMember.id, ex.user.id]);
      check(Number(vo.day_passes_per_month) === 1, `hot desk with a day-pass number keeps the cap (${vo.day_passes_per_month})`);
    }

    // ── 5. no open form ──────────────────────────────────────────────────
    await db.query("update site_member_forms set status='closed' where id=$1", [form.id]);
    await p.goto(`${BASE}/site/${slug}/front-office`);
    await p.locator("[data-open-membership-desk]").click();
    await p.locator('[data-desk-mode="qr"]').click();
    check(await p.locator("[data-desk-no-form]").count() === 1, "with no open form, the QR tab says where to make one");
  } catch (e) {
    check(false, `unexpected: ${e.message.split("\n")[0]}`);
  } finally {
    await browser.close();
    await db.end();
  }
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
