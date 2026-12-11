#!/usr/bin/env node
/**
 * Front-office booking (1 Dec 2026), end to end in a real browser.
 *
 * A front_office staff member on a fresh site books a studio by the hour and a
 * hot desk by the day from the calendar page, on a desktop and on an iPhone 13
 * viewport, and checks: only hourly/daily units are offered (not a lease), the
 * price estimate, the stored total, a double booking and a booking outside
 * opening hours are refused with readable messages, cancelling frees the slot,
 * and the booking page does not overflow the phone width. Then payment: only
 * finance (site.billing) sees "Tandai lunas", it posts cash / unearned
 * revenue, and — with CRON_SECRET set to the server's — the daily cron moves a
 * paid, finished booking into revenue_coworking and leaves a "paid" row with
 * no ledger entry alone.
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

  // SearchSelect (PR #37): type into the combobox beside the hidden field, pick the option.
  const pick = async (p, name, text) => {
    await p.locator(`input[type="hidden"][name="${name}"] + input[role="combobox"]`).fill(text);
    await p.getByRole("option", { name: new RegExp(text) }).first().click();
  };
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
    await p.fill('input[name="guest_full_name"]', `Podcast ${label}`);
    await p.fill('input[name="guest_email"]', `${String(`Podcast ${label}`).toLowerCase().replace(/[^a-z0-9]+/g, "-")}@tamu.test`);
    await p.fill('input[name="guest_phone"]', "0812-1111-2222");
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
    await p.fill('input[name="guest_full_name"]', "Band Lain");
    await p.fill('input[name="guest_email"]', `${String("Band Lain").toLowerCase().replace(/[^a-z0-9]+/g, "-")}@tamu.test`);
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

    // hot desk, 2 seats, 2 days — members only (20261201200000)
    await p.selectOption('select[name="unit_id"]', await p.locator('select[name="unit_id"] option', { hasText: "Coworking Desk" }).getAttribute("value"));
    if (label === "desktop") {
      check(await p.locator('input[name="guest_full_name"]').count() === 0, "desktop: a hot desk asks for a member, not a guest");
      check(/belum ada member aktif/.test(await p.locator("form", { hasText: "Booking baru" }).textContent()), "desktop: with no active member, the form says to register one first");
      await p.locator('input[type="date"]').first().fill(day);
      await p.fill('input[name="end_date"]', "2031-05-06");
      await p.getByRole("button", { name: "Simpan booking" }).click();
      await p.getByText(/khusus member\. Pilih member/).waitFor({ timeout: 10000 });
      check(!p.url().includes("/site/booking/"), "desktop: a hot desk cannot be booked without a member");
      // Register the member (as the Members page would), then come back.
      await db.query(`insert into memberships (membership_code, site_id, member_name, member_contact, starts_on, ends_on, price, period, status, payment_status)
        values ($1, $2, 'Anggota Demo', '0812-3333', '2026-01-01', '2032-12-31', 1000000, 'monthly', 'active', 'paid')`, [`MB-DEMO-${RUN}`, site.id]);
      await p.goto(`${BASE}/site/${slug}/calendar`);
      await p.getByRole("button", { name: "Booking baru" }).click();
      await p.selectOption('select[name="unit_id"]', await p.locator('select[name="unit_id"] option', { hasText: "Coworking Desk" }).getAttribute("value"));
    }
    await pick(p, "membership_id", "Anggota Demo");
    await p.locator('input[type="date"]').first().fill(day);
    await p.fill('input[name="end_date"]', label === "desktop" ? "2031-05-06" : "2031-05-07");
    await p.fill('input[name="seats"]', "2");
    check(/IDR 300\.000/.test(await p.locator("form p", { hasText: "Perkiraan" }).textContent()), `${label}: hot desk estimate 2 hari × 2 kursi = IDR 300.000`);
    await p.getByRole("button", { name: "Simpan booking" }).click();
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 });
    check((await p.textContent("main")).includes("Rp300.000"), `${label}: hot desk booking stored at Rp300.000`);
    check((await p.textContent("main")).includes("Anggota Demo"), `${label}: the hot desk booking is held in the member's name`);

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
  // ── members-only checkboxes: superstaff yes, front office no ─────────────
  {
    const ssEmail = `ss-${RUN}@test.invalid`;
    const { data: ss } = await svc.auth.admin.createUser({ email: ssEmail, password: pw, email_confirm: true });
    await svc.from("users").upsert({ id: ss.user.id, name: "SS", email: ssEmail }, { onConflict: "id" });
    await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'superstaff')", [site.id, ss.user.id]);
    const sjar = new Map();
    const ssb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...sjar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => sjar.set(name, value)) } });
    await ssb.auth.signInWithPassword({ email: ssEmail, password: pw });

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([...sjar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/site/${slug}/facilities`);
    const row = (name) => p.locator("div.px-6.py-3.border-t", { has: p.locator("div.font-medium", { hasText: new RegExp(`^${name}`) }) }).first();
    const ro5Box = row("RO5").getByRole("checkbox");
    check(await ro5Box.isChecked() && await ro5Box.isDisabled(), "superstaff: a private office is members-only, locked");
    const studioBox = row("Studio").getByRole("checkbox");
    check(!(await studioBox.isChecked()) && !(await studioBox.isDisabled()), "superstaff: the studio checkbox is open and unticked");
    await studioBox.check();
    await p.waitForTimeout(1500);
    const st = await one("select members_only, requires_membership from lettable_units where site_id=$1 and name='Studio'", [site.id]);
    check(st.members_only === true && st.requires_membership === true, "superstaff ticks the studio members-only");
    await studioBox.uncheck();
    await p.waitForTimeout(1500);
    check((await one("select members_only from lettable_units where site_id=$1 and name='Studio'", [site.id])).members_only === false, "…and unticks it");

    // A building amenity: the lounge, ticked members-only.
    await db.query("insert into site_amenities(site_id, amenity_id) select $1, id from amenities where code='lounge'", [site.id]);
    await p.reload();
    await p.locator("label", { hasText: "Lounge bersama" }).getByRole("checkbox").check();
    await p.waitForTimeout(1500);
    const lg = await one("select sa.members_only from site_amenities sa join amenities a on a.id=sa.amenity_id where sa.site_id=$1 and a.code='lounge'", [site.id]);
    check(lg.members_only === true, "superstaff ticks the lounge members-only");
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([...jar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/site/${slug}/facilities`);
    check(await p.getByRole("checkbox", { name: /Khusus member/ }).count() === 0, "front office sees no members-only checkbox");
    check(/Khusus member/.test(await p.textContent("main")), "front office sees which units are members-only");
    // The desk's own page (1 Dec 2026): today, then the transactions.
    const fo = await p.goto(`${BASE}/site/${slug}/front-office`);
    check(fo.status() === 200, `front office opens the Front office page (${fo.status()})`);
    check(await p.getByRole("heading", { name: "Meja hari ini" }).count() === 1, "…today's desk is on top");
    check(await p.getByRole("button", { name: "Booking baru" }).count() === 1, "…rooms are rented from it");
    check(await p.getByRole("heading", { name: "Membership", exact: true }).count() === 1, "…memberships are sold from it");
    check(await p.getByRole("link", { name: /Tambah member/ }).count() >= 1, "…with a link to add a member");
    const fin = await p.goto(`${BASE}/site/${slug}/finance`);
    check(fin.status() === 404, `front office cannot open Finance (${fin.status()})`);
    await ctx.close();
  }

  {
    // back_office edits units and amenities, but not who may use them.
    const boEmail = `bo-${RUN}@test.invalid`;
    const { data: bo } = await svc.auth.admin.createUser({ email: boEmail, password: pw, email_confirm: true });
    await svc.from("users").upsert({ id: bo.user.id, name: "BO", email: boEmail }, { onConflict: "id" });
    await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'back_office')", [site.id, bo.user.id]);
    const bjar = new Map();
    const bsb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...bjar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => bjar.set(name, value)) } });
    await bsb.auth.signInWithPassword({ email: boEmail, password: pw });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([...bjar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/site/${slug}/facilities`);
    const t = await p.textContent("main");
    check(await p.getByRole("checkbox", { name: /khusus member/i }).count() === 0, "back office gets no members-only checkbox (units or amenities)");
    check(/Lounge bersama\s*·?\s*khusus member/i.test(t), "back office sees the lounge marked members-only");
    check(await p.getByRole("button", { name: "Tambah unit" }).count() === 1, "…while still editing units");
    await ctx.close();
  }

  // the freed slot can be booked again — straight through the DB function
  const studio = await one("select id from lettable_units where site_id=$1 and name='Studio'", [site.id]);
  const again = await one("select * from create_unit_reservation_if_available($1, null, '2031-05-05T10:00:00+07', '2031-05-05T11:00:00+07', 1, null, null, 'Lagi')", [studio.id]);
  check(!!again.id, "cancelled slot is free again");

  // ── payment: finance marks it paid; front office cannot ───────────────────
  const fEmail = `fin-${RUN}@test.invalid`;
  const { data: f } = await svc.auth.admin.createUser({ email: fEmail, password: pw, email_confirm: true });
  await svc.from("users").upsert({ id: f.user.id, name: "FIN", email: fEmail }, { onConflict: "id" });
  await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'finance')", [site.id, f.user.id]);
  const fjar = new Map();
  const fsb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...fjar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => fjar.set(name, value)) } });
  await fsb.auth.signInWithPassword({ email: fEmail, password: pw });

  // A booking that has already happened (yesterday, Jakarta), so the cron can
  // recognise it once paid.
  const past = await one(`select * from create_unit_reservation_if_available($1, null,
      date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta' - interval '14 hours',
      date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta' - interval '12 hours',
      1, null, null, 'Rapat Kemarin')`, [studio.id]);
  check(Number(past.total_price) === 600000, `2 hours of studio = Rp600.000 (${past.total_price})`);

  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([...jar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/site/booking/${past.reservation_code}`);
    check(await p.getByRole("button", { name: "Tandai lunas" }).count() === 0, "front office does not see Tandai lunas");
    check(await p.getByRole("button", { name: "Batalkan booking" }).count() === 1, "front office sees Batalkan booking");
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ ...devices["iPhone 13"] });
    await ctx.addCookies([...fjar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    await p.goto(`${BASE}/site/booking/${past.reservation_code}`);
    check(await p.getByRole("button", { name: "Batalkan booking" }).count() === 0, "finance does not see Batalkan booking");
    await p.getByRole("button", { name: "Tandai lunas" }).click();
    await p.waitForFunction(() => document.querySelector("main").textContent.includes("Lunas"), null, { timeout: 15000 });
    check(true, "finance marks the booking Lunas");
    check(await p.getByRole("button", { name: "Tandai lunas" }).count() === 0, "Tandai lunas gone once paid");
    if (OUT) await p.screenshot({ path: `${OUT}/booking-paid-phone.png`, fullPage: false });
    await ctx.close();
  }
  const paidRow = await one("select status, payment_status from unit_reservations where id=$1", [past.id]);
  check(paidRow.status === "confirmed" && paidRow.payment_status === "paid", `row is confirmed + paid (${paidRow.status}/${paidRow.payment_status})`);
  const legs = (await db.query("select account, direction, amount::numeric as amount from ledger_entries where reservation_id=$1 order by account", [past.id])).rows;
  check(legs.length === 2 &&
    legs.some((l) => l.account === "cash" && l.direction === "debit" && Number(l.amount) === 600000) &&
    legs.some((l) => l.account === "unearned_revenue" && l.direction === "credit" && Number(l.amount) === 600000),
    `payment posts cash debit + unearned credit of Rp600.000 (${JSON.stringify(legs)})`);

  // ── cancelling a paid booking: finance refunds part, keeps a fee ──────────
  const ahead = await one(`select * from create_unit_reservation_if_available($1, null,
      '2031-06-01T10:00:00+07', '2031-06-01T12:00:00+07', 1, null, null, 'Batal Nanti')`, [studio.id]);
  await db.query("select settle_unit_reservation_payment($1)", [ahead.id]);
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([...jar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/site/booking/${ahead.reservation_code}`);
    check(await p.getByRole("button", { name: /kembalikan dana/ }).count() === 0, "front office does not see the refund button");
    check(await p.getByRole("button", { name: "Batalkan booking" }).count() === 0, "front office cannot cancel a paid booking");
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ ...devices["iPhone 13"] });
    await ctx.addCookies([...fjar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    await p.goto(`${BASE}/site/booking/${ahead.reservation_code}`);
    await p.getByRole("button", { name: /kembalikan dana/ }).click();
    check(await p.inputValue('input[name="refund_amount"]') === "600.000", "refund defaults to the full amount paid");
    await p.fill('input[name="refund_amount"]', "700.000");
    check(await p.getByRole("button", { name: /catat pengembalian/ }).isDisabled(), "more than was paid cannot be submitted");
    await p.fill('input[name="refund_amount"]', "450.000");
    await p.fill('input[name="reason"]', "batal H-1, potong 25%");
    check(/biaya batal ditahan Rp150\.000/.test(await p.locator("form", { hasText: "Batalkan booking lunas" }).textContent()), "the form shows the fee kept before saving");
    if (OUT) await p.screenshot({ path: `${OUT}/refund-form-phone.png`, fullPage: false });
    await p.getByRole("button", { name: /catat pengembalian/ }).click();
    await p.waitForFunction(() => document.querySelector("main").textContent.includes("dikembalikan Rp450.000"), null, { timeout: 15000 });
    check(true, "booking page shows the refund and the fee kept");
    check(await p.getByRole("button", { name: /kembalikan dana/ }).count() === 0, "refund button gone once cancelled");
    await ctx.close();
  }
  const refundedRow = await one("select status, payment_status from unit_reservations where id=$1", [ahead.id]);
  check(refundedRow.status === "cancelled" && refundedRow.payment_status === "refunded", `row is cancelled + refunded (${refundedRow.status}/${refundedRow.payment_status})`);
  const rl = (await db.query("select account, direction, amount::numeric as amount from ledger_entries where reservation_id=$1 and event_type='reservation_refund_issued'", [ahead.id])).rows;
  check(rl.length === 3 &&
    rl.some((l) => l.account === "unearned_revenue" && l.direction === "debit" && Number(l.amount) === 600000) &&
    rl.some((l) => l.account === "cash" && l.direction === "credit" && Number(l.amount) === 450000) &&
    rl.some((l) => l.account === "revenue_coworking" && l.direction === "credit" && Number(l.amount) === 150000),
    `refund posts unearned −600.000, cash −450.000, fee 150.000 (${JSON.stringify(rl)})`);

  // ── down payment, then the rest (20261201180000) ──────────────────────────
  const dpRes = await one(`select * from create_unit_reservation_if_available($1, null,
      '2031-07-01T10:00:00+07', '2031-07-01T12:00:00+07', 1, null, null, 'Pakai DP')`, [studio.id]);
  {
    const ctx = await browser.newContext({ ...devices["iPhone 13"] });
    await ctx.addCookies([...fjar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    await p.goto(`${BASE}/site/booking/${dpRes.reservation_code}`);
    check(await p.inputValue('input[name="amount"]') === "600.000", "the payment form defaults to what is owed");
    await p.fill('input[name="amount"]', "200.000");
    await p.fill('input[name="notes"]', "DP transfer");
    check(/Sisa setelah ini Rp400\.000/.test(await p.textContent("main")), "the form shows what will still be owed");
    await p.getByRole("button", { name: "Simpan pembayaran" }).click();
    await p.waitForFunction(() => document.querySelector("main").textContent.includes("Dibayar sebagian"), null, { timeout: 15000 });
    const t = await p.textContent("main");
    check(/sisa Rp400\.000/.test(t) && /DP transfer/.test(t), "after a DP the page shows partial, the balance, and the payment");
    if (OUT) await p.screenshot({ path: `${OUT}/payment-dp-phone.png`, fullPage: true });
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([...jar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/site/booking/${dpRes.reservation_code}`);
    check(await p.getByRole("button", { name: "Batalkan booking" }).count() === 0, "front office cannot plain-cancel a booking with a DP");
    check(await p.getByRole("button", { name: "Simpan pembayaran" }).count() === 0, "front office cannot record payments");
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([...fjar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    await p.goto(`${BASE}/site/booking/${dpRes.reservation_code}`);
    await p.getByRole("button", { name: "Tandai lunas" }).click();
    await p.waitForFunction(() => /Terkonfirmasi · Lunas/.test(document.querySelector("main").textContent), null, { timeout: 15000 });
    check(true, "Tandai lunas takes the remaining Rp400.000");
    await ctx.close();
  }
  const dpLegs = (await db.query("select amount::numeric a from ledger_entries where reservation_id=$1 and account='cash' and direction='debit' order by a", [dpRes.id])).rows.map((x) => Number(x.a));
  check(JSON.stringify(dpLegs) === JSON.stringify([200000, 400000]), `two cash entries, 200.000 and 400.000 (${JSON.stringify(dpLegs)})`);

  // ── a contract instalment ─────────────────────────────────────────────────
  const ro5 = await one("select id from lettable_units where site_id=$1 and name='RO5'", [site.id]);
  const contract = await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status, contract_ref)
    values ($1, $2, 'PT Sewa Tahunan',
            (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '200 days') at time zone 'Asia/Jakarta',
            (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '200 days' + interval '1 year' - interval '1 second') at time zone 'Asia/Jakarta',
            'lease', 5000000, 60000000, true, 'confirmed', 'unpaid', $3) returning id, reservation_code`,
    [`CW-KONTRAK-${RUN}`.toUpperCase(), ro5.id, `KTR-${RUN}`]);
  await db.query(`insert into reservation_instalments(reservation_id, seq, due_date, amount) values ($1,1,current_date - 200,30000000), ($1,2,current_date - 20,30000000)`, [contract.id]);
  {
    const ctx = await browser.newContext({ ...devices["iPhone 13"] });
    await ctx.addCookies([...fjar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    await p.goto(`${BASE}/site/booking/${contract.reservation_code}`);
    await p.locator("tr", { hasText: "Rp30.000.000" }).first().getByRole("button", { name: "Tandai lunas" }).click();
    await p.waitForFunction(() => /sisa Rp30\.000\.000/.test(document.querySelector("main").textContent), null, { timeout: 15000 });
    check(true, "termin 1 marked paid from the instalment table; Rp30.000.000 left");
    check(/Pendapatan kontrak diakui per bulan sewa: 0 dari 12 bulan/.test(await p.textContent("main")), "the contract's 12 months are scheduled, none recognised yet");
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    check(w <= 390, `contract page has no horizontal overflow on a phone (${w})`);
    if (OUT) await p.screenshot({ path: `${OUT}/payment-contract-phone.png`, fullPage: true });
    await ctx.close();
  }
  const inst1 = await one("select status from reservation_instalments where reservation_id=$1 and seq=1", [contract.id]);
  check(inst1.status === "paid", "the instalment is paid");

  // A row marked paid without any ledger entry (as an import could leave it):
  // the cron must leave it alone.
  const orphan = await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status)
    values ($1, $2, 'Tanpa Jurnal', now() - interval '3 days', now() - interval '3 days' + interval '1 hour', 'hourly', 300000, 300000, true, 'confirmed', 'paid') returning id`,
    [`CW-ORPHAN-${RUN}`.toUpperCase(), studio.id]);

  // ── the cron releases it into revenue once it has happened ─────────────────
  if (process.env.CRON_SECRET) {
    const cr = await fetch(`${BASE}/api/cron/daily`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
    const body = await cr.json();
    const step = body.steps?.find((x) => x.step === "complete-unit-reservations");
    check(!!step && step.failed === 0 && step.succeeded >= 1, `cron step complete-unit-reservations ran (${JSON.stringify(step)})`);
    check((step?.notes?.paid_without_ledger_entry ?? []).includes(`CW-ORPHAN-${RUN}`.toUpperCase()), "cron names the paid-without-ledger row instead of completing it");
    const done = await one("select status from unit_reservations where id=$1", [past.id]);
    check(done.status === "completed", `paid past booking is completed by the cron (${done.status})`);
    const rev = (await db.query("select account, direction, amount::numeric as amount from ledger_entries where reservation_id=$1 and event_type='reservation_revenue_earned'", [past.id])).rows;
    check(rev.some((l) => l.account === "revenue_coworking" && l.direction === "credit" && Number(l.amount) === 600000),
      `revenue_coworking credited Rp600.000 (${JSON.stringify(rev)})`);
    const net = await one("select coalesce(sum(case when direction='debit' then amount else -amount end),0)::numeric as n from ledger_entries where reservation_id=$1", [past.id]);
    check(Number(net.n) === 0, `the booking's entries balance (net ${net.n})`);
    const o = await one("select status from unit_reservations where id=$1", [orphan.id]);
    check(o.status === "confirmed", "the paid-without-ledger row is left as it was");
    const cm = step && body.steps.find((x) => x.step === "recognise-contract-months");
    check(!!cm && cm.failed === 0, `cron step recognise-contract-months ran (${JSON.stringify(cm)})`);
    check(!!body.steps.find((x) => x.step === "recognise-membership-months" && x.failed === 0), "cron step recognise-membership-months ran");
    const recog = await one("select count(*)::int c, coalesce(sum(amount),0)::numeric a from reservation_periods where reservation_id=$1 and recognised_at is not null", [contract.id]);
    const rev2 = await one("select coalesce(sum(amount),0)::numeric a from ledger_entries where reservation_id=$1 and account='revenue_coworking' and direction='credit'", [contract.id]);
    check(recog.c > 0 && Number(recog.a) <= 30000000 && Number(rev2.a) === Number(recog.a),
      `contract months recognised, never beyond the Rp30.000.000 paid (${recog.c} months, ${recog.a}; ledger ${rev2.a})`);
  } else {
    console.log("  (skip) cron checks: set CRON_SECRET to the value the server was started with");
  }

  await browser.close(); await db.end();
  const bad = res.filter(([ok]) => !ok).length;
  console.log(`${res.length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
