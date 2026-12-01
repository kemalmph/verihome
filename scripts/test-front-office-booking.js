#!/usr/bin/env node
/**
 * Front-office booking (1 Dec 2026), end to end in a real browser.
 *
 * A front_office staff member on a fresh site books a studio by the hour and a
 * hot desk by the day from the calendar page, on a desktop and on an iPhone 13
 * viewport, and checks: only hourly/daily units are offered (not a lease), the
 * price estimate, the stored total, a double booking and a booking outside
 * opening hours are refused with readable messages, cancelling frees the slot,
 * and the booking page does not overflow the phone width.
 *
 * Needs the local stack and a built app started with the local Supabase env:
 *   npx supabase start && npm run build && npm run start
 *   ANON=… SERVICE=… NODE_PATH=/opt/node-tools/node_modules node scripts/test-front-office-booking.js
 * ANON / SERVICE are the local keys from `npx supabase status` (never written
 * to a file). OUT=<dir> also saves phone screenshots there.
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
(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const svc = createClient(SUPA, process.env.SERVICE, { auth: { persistSession: false } });
  const email = `fo-${RUN}@test.invalid`, pw = "FrontOffice!2468";
  const { data: u } = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true });
  await svc.from("users").upsert({ id: u.user.id, name: "FO", email }, { onConflict: "id" });
  const slug = `demo-${RUN}`;
  const site = await one("insert into sites(name, slug, status, opening_time, closing_time) values ($1,$2,'active','08:00','21:00') returning id", [`Demo ${RUN}`, slug]);
  await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'front_office')", [site.id, u.user.id]);
  await db.query(`insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values
    ($1,'RO12','meeting_room','hourly',6,150000), ($1,'Studio','studio','hourly',4,300000),
    ($1,'Coworking Desk','hot_desk','daily',25,75000), ($1,'RO5','private_room','lease',1,5750000)`, [site.id]);

  const jar = new Map();
  const sb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) } });
  await sb.auth.signInWithPassword({ email, password: pw });

  const browser = await chromium.launch();
  for (const [label, ctxOpts] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["phone", { ...devices["iPhone 13"] }]]) {
    const ctx = await browser.newContext(ctxOpts);
    await ctx.addCookies([...jar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    await p.goto(`${BASE}/site/${slug}/calendar`);
    await p.getByRole("button", { name: "Booking baru" }).click();
    const opts = await p.locator('select[name="unit_id"] option').allTextContents();
    check(opts.length === 3 && !opts.some((o) => o.includes("RO5")), `${label}: form offers hourly/daily units only (${opts.length})`);
    if (label === "phone" && OUT) await p.screenshot({ path: `${OUT}/booking-form-phone.png`, fullPage: true });

    // Studio 10:00–11:30
    await p.selectOption('select[name="unit_id"]', await p.locator('select[name="unit_id"] option', { hasText: "Studio" }).getAttribute("value"));
    await p.fill('input[name="tenant_name"]', `Podcast ${label}`);
    await p.fill('input[name="tenant_contact"]', "0812-1111-2222");
    const day = label === "desktop" ? "2031-05-05" : "2031-05-06";
    await p.fill('input[name="date"]', day);
    await p.fill('input[name="start_time"]', "10:00");
    await p.fill('input[name="end_time"]', "11:30");
    { const t = await p.locator("form p", { hasText: "Perkiraan" }).textContent().catch(() => "(none)"); console.log("   est:", JSON.stringify(t)); check(/450\.000/.test(t), `${label}: estimate shows IDR 450.000 for 1,5 jam`); }
    await p.getByRole("button", { name: "Simpan booking" }).click();
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 });
    const body = await p.textContent("main");
    check(body.includes("Rp450.000") && body.includes(`Podcast ${label}`), `${label}: booking page shows the total and the name`);
    check(body.includes("0812-1111-2222"), `${label}: contact shown`);
    if (label === "phone" && OUT) await p.screenshot({ path: `${OUT}/booking-detail-phone.png`, fullPage: true });
    const bookingUrl = p.url();

    // double booking refused
    await p.goto(`${BASE}/site/${slug}/calendar`);
    await p.getByRole("button", { name: "Booking baru" }).click();
    await p.selectOption('select[name="unit_id"]', await p.locator('select[name="unit_id"] option', { hasText: "Studio" }).getAttribute("value"));
    await p.fill('input[name="tenant_name"]', "Band Lain");
    await p.fill('input[name="date"]', day);
    await p.fill('input[name="start_time"]', "11:00");
    await p.fill('input[name="end_time"]', "12:00");
    await p.getByRole("button", { name: "Simpan booking" }).click();
    await p.getByText("sudah dipesan pada jam itu").waitFor({ timeout: 10000 });
    check(true, `${label}: overlapping studio booking refused with a readable message`);

    // outside opening hours
    await p.fill('input[name="start_time"]', "07:00");
    await p.fill('input[name="end_time"]', "08:00");
    await p.getByRole("button", { name: "Simpan booking" }).click();
    await p.getByText("Di luar jam operasional site (08:00–21:00)").waitFor({ timeout: 10000 });
    check(true, `${label}: booking outside opening hours refused`);

    // hot desk, 2 seats, 2 days
    await p.selectOption('select[name="unit_id"]', await p.locator('select[name="unit_id"] option', { hasText: "Coworking Desk" }).getAttribute("value"));
    await p.fill('input[name="tenant_name"]', `Tim ${label}`);
    await p.locator('input[type="date"]').first().fill(day);
    await p.fill('input[name="end_date"]', label === "desktop" ? "2031-05-06" : "2031-05-07");
    await p.fill('input[name="seats"]', "2");
    check(/IDR 300\.000/.test(await p.locator("form p", { hasText: "Perkiraan" }).textContent()), `${label}: hot desk estimate 2 hari × 2 kursi = IDR 300.000`);
    await p.getByRole("button", { name: "Simpan booking" }).click();
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 });
    check((await p.textContent("main")).includes("Rp300.000"), `${label}: hot desk booking stored at Rp300.000`);

    // cancel the studio booking
    await p.goto(bookingUrl);
    await p.getByRole("button", { name: "Batalkan booking" }).click();
    await p.waitForFunction(() => document.querySelector("main").textContent.includes("Dibatalkan"), null, { timeout: 15000 });
    check(true, `${label}: cancel marks the booking Dibatalkan`);
    check(await p.getByRole("button", { name: "Batalkan booking" }).count() === 0, `${label}: cancel button gone after cancelling`);
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    check(w <= (label === "phone" ? 390 : 1280), `${label}: booking page has no horizontal overflow (${w})`);
    await ctx.close();
  }
  // the freed slot can be booked again — straight through the DB function
  const studio = await one("select id from lettable_units where site_id=$1 and name='Studio'", [site.id]);
  const again = await one("select * from create_unit_reservation_if_available($1, null, '2031-05-05T10:00:00+07', '2031-05-05T11:00:00+07', 1, null, null, 'Lagi')", [studio.id]);
  check(!!again.id, "cancelled slot is free again");
  await browser.close(); await db.end();
  const bad = res.filter(([ok]) => !ok).length;
  console.log(`${res.length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
