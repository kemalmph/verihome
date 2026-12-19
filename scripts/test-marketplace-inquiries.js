#!/usr/bin/env node
/**
 * Marketplace inquiries, Tahap 2 (20270102090000) — end-to-end:
 *
 *   1. the public form on /p/[slug], without an account: a quote button
 *      opens it with the unit picked; the inquiry is saved with the person
 *      on the site's guest list (source marketplace); the staff are told
 *      once, by email to the site's address and by Telegram to desk staff
 *      who connected it (EMAIL_DELIVERY=log, TELEGRAM_DELIVERY=log);
 *   2. what the form refuses or drops: a bot filling the hidden field (no
 *      row), a unit that is not listed (kept, without the unit), a date in
 *      the past (an error);
 *   3. the desk: Reception counts the new ones; /permintaan lists them; mark
 *      contacted; "Buat kontrak" opens the contract form prefilled and the
 *      saved contract converts the inquiry; "Buat booking" the same with a
 *      booking; "Tidak jadi" needs a reason; a membership is linked by hand;
 *   4. another site's inquiry id in ?permintaan= prefills nothing.
 *
 *   npx supabase start && npx supabase db reset
 *   node scripts/seed-test-admin.js
 *   PRIVATE_STORAGE=local npm run build
 *   EMAIL_DELIVERY=log TELEGRAM_DELIVERY=log npm run start > server.log
 *   SERVER_LOG=server.log SUPABASE_SERVICE_ROLE_KEY=… node scripts/test-marketplace-inquiries.js
 *
 * Exits non-zero on any failure.
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const SUPA = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SERVER_LOG = process.env.SERVER_LOG;
const EMAIL = process.env.ADMIN_EMAIL ?? "admin@verihome.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "LocalAdmin!123";
const RUN = Date.now().toString(36);

if (!/127\.0\.0\.1|localhost/.test(SUPA)) { console.error("Refusing: SUPABASE_URL is not local."); process.exit(1); }
if (!SERVICE) { console.error("Set SUPABASE_SERVICE_ROLE_KEY (`npx supabase status`)."); process.exit(1); }
if (!SERVER_LOG) { console.error("Set SERVER_LOG to the server's output file (started with EMAIL_DELIVERY=log TELEGRAM_DELIVERY=log)."); process.exit(1); }

const pass = [];
const fail = [];
const check = (ok, what) => (ok ? pass : fail).push(what);

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const putPhoto = (siteId) => {
  const key = `site-photos/${siteId}/${crypto.randomUUID()}.png`;
  const p = path.join(process.cwd(), ".local-private", key);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, PNG);
  return key;
};
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
const inDays = (n) => ymd(new Date(Date.now() + n * 86_400_000));
const logSize = () => fs.statSync(SERVER_LOG).size;
const logSince = (offset) => fs.readFileSync(SERVER_LOG).subarray(offset).toString("utf8").split("\n");

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args) => (await q(sql, args))[0];
  const svc = createClient(SUPA, SERVICE, { auth: { persistSession: false } });

  // A front-office staffer with Telegram connected: the bot writes to them.
  const staffEmail = `inq-fo-${RUN}@example.test`;
  const { data: made, error: mkErr } = await svc.auth.admin.createUser({ email: staffEmail, password: `Fo!${RUN}xx`, email_confirm: true });
  if (mkErr) throw new Error(`createUser: ${mkErr.message}`);
  const staffId = made.user.id;
  const tgId = 700000000 + Math.floor(Math.random() * 99999999);
  await q("update public.users set telegram_id = $2 where id = $1", [staffId, tgId]);

  const siteEmail = `desk-${RUN}@example.test`;
  const mkSite = (tag) =>
    one("insert into sites(name, slug, status, site_type, listed_publicly, address, email) values ($1,$2,'active','coworking',true,'Jl. Permintaan 1',$3) returning id, slug, name",
      [`PERMINTAAN-${tag}-${RUN}`, `permintaan-${tag}-${RUN}`.toLowerCase(), siteEmail]);
  const S = await mkSite("S");
  const O = await mkSite("O");
  await q("insert into site_staff(site_id, user_id, role) values ($1,$2,'front_office')", [S.id, staffId]);

  const unit = async (s, name, f = {}) => {
    const id = (await one(
      `insert into lettable_units(site_id, name, unit_type, letting_mode, price, public_description, listed_publicly, status)
       values ($1,$2,$3,$4,$5,$6,$7,'available') returning id`,
      [s.id, name, f.type ?? "meeting_room", f.mode ?? "hourly", f.price ?? 150000, "Ruang yang terang.", f.listed ?? true])).id;
    await q("insert into site_photos(site_id, kind, unit_id, storage_key) values ($1,'unit',$2,$3)", [s.id, id, putPhoto(s.id)]);
    return id;
  };
  const room = await unit(S, "Ruang Rapat Tanya");
  // A room let by the year (a kos room): not members-only, so a contract can be made for a newcomer.
  const office = await unit(S, "Kantor Tanya", { type: "room", mode: "lease", price: 4000000 });
  const hidden = await unit(S, "Ruang Tidak Tayang", { listed: false });
  await unit(O, "Ruang Situs Lain");
  const plan = (await one(
    "insert into membership_plans(site_id, name, price, period, notes, listed_publicly, status) values ($1,$2,4800000,'yearly','Alamat kantor.',true,'active') returning id",
    [S.id, `VO Tahunan ${RUN}`])).id;

  const browser = await chromium.launch();
  const errors = [];
  const watch = (page) => {
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
  };

  // ── 1. the public form, no account ──────────────────────────────────────
  const anon = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
  await anon.addCookies([{ name: "cosystem_locale", value: "id", url: BASE }]);
  const pub = await anon.newPage();
  watch(pub);
  const fill = async (p, f) => {
    await p.fill('[data-inquiry-form] input[name="full_name"]', f.name);
    await p.fill('[data-inquiry-form] input[name="email"]', f.email);
    await p.fill('[data-inquiry-form] input[name="whatsapp"]', f.wa ?? "0812 3456 7890");
    if (f.date) await p.fill('[data-inquiry-form] input[name="preferred_date"]', f.date);
    if (f.message) await p.fill('[data-inquiry-form] textarea[name="message"]', f.message);
  };
  const submit = async (p) => {
    await p.click("[data-inquiry-submit]");
    await p.waitForSelector('[data-inquiry-done], [data-inquiry-form] [role="alert"]', { timeout: 15000 });
    return p.locator("[data-inquiry-done]").count().then((n) => n > 0);
  };

  await pub.goto(`${BASE}/p/${S.slug}`);
  await pub.click(`[data-storefront-unit="Kantor Tanya"] [data-request-quote]`);
  await pub.waitForURL(/unit=/);
  await pub.waitForSelector("[data-inquiry-form]");
  check(await pub.locator('[data-inquiry-form] select[name="about"]').inputValue() === `u:${office}`, "a quote button opens the form with its unit picked");
  check(await pub.locator('[data-inquiry-kind="quote"]').getAttribute("aria-checked") === "true", "…and 'Minta penawaran' chosen");

  const before = logSize();
  const ana = { name: `Ana Tanya ${RUN}`, email: `ana-${RUN}@example.test`, date: inDays(10), message: "Untuk tim lima orang, mulai bulan depan." };
  await fill(pub, ana);
  check(await submit(pub), "the inquiry is sent without an account and thanks the sender");

  const i1 = await one(
    `select i.*, g.email g_email, g.phone g_phone, g.source g_source, g.site_id g_site from site_inquiries i
     join site_guests g on g.id = i.guest_id where i.site_id = $1 and g.email = $2`, [S.id, ana.email]);
  check(!!i1, "the inquiry is saved");
  check(i1 && i1.unit_id === office && i1.kind === "quote" && i1.source === "marketplace" && i1.status === "new",
    "…with the unit, kind quote, source marketplace, status new");
  check(i1 && ymd(i1.preferred_date) === ana.date && i1.message === ana.message, "…with the date and the message");
  check(i1 && i1.g_source === "marketplace" && i1.g_site === S.id && i1.g_phone === "0812 3456 7890",
    "the sender is on this site's guest list, source marketplace, with their WhatsApp");
  check(i1 && i1.notified_at !== null, "notified_at is set");

  await new Promise((r) => setTimeout(r, 1000));
  const newLines = logSince(before);
  const mails = newLines.filter((l) => l.includes("[email:log]") && l.includes(`to=${siteEmail}`) && l.includes("Permintaan baru"));
  const tgs = newLines.filter((l) => l.includes("[telegram:log]") && l.includes(`chat=${tgId}`));
  check(mails.length === 1, `the site's address is emailed once (${mails.length})`);
  check(tgs.length === 1, `the front-office staffer gets one Telegram message (${tgs.length})`);

  // ── 2. what the form refuses or drops ───────────────────────────────────
  const countFor = async (email) => (await one(
    "select count(*)::int n from site_inquiries i join site_guests g on g.id=i.guest_id where i.site_id=$1 and g.email=$2", [S.id, email])).n;

  await pub.goto(`${BASE}/p/${S.slug}`);
  const bot = `bot-${RUN}@example.test`;
  await fill(pub, { name: "Bot", email: bot });
  await pub.evaluate(() => { document.querySelector('[data-inquiry-form] input[name="website"]').value = "http://spam.example"; });
  check(await submit(pub), "a bot filling the hidden field is thanked the same");
  check(await countFor(bot) === 0, "…and nothing is saved");

  await pub.goto(`${BASE}/p/${S.slug}`);
  const sneaky = `sneaky-${RUN}@example.test`;
  await fill(pub, { name: "Sneaky", email: sneaky });
  // A unit that is not listed, slipped into the select.
  await pub.evaluate((id) => {
    const s = document.querySelector('[data-inquiry-form] select[name="about"]');
    const o = document.createElement("option"); o.value = `u:${id}`; o.textContent = "x"; s.appendChild(o);
    s.value = `u:${id}`; s.dispatchEvent(new Event("change", { bubbles: true }));
  }, hidden);
  check(await submit(pub), "an inquiry naming an unlisted unit is accepted");
  check((await one("select i.unit_id from site_inquiries i join site_guests g on g.id=i.guest_id where i.site_id=$1 and g.email=$2", [S.id, sneaky]))?.unit_id === null,
    "…without the unit");

  await pub.goto(`${BASE}/p/${S.slug}`);
  const past = `past-${RUN}@example.test`;
  await fill(pub, { name: "Past", email: past });
  await pub.evaluate(() => { document.querySelector('[data-inquiry-form] input[name="preferred_date"]').removeAttribute("min"); });
  await pub.fill('[data-inquiry-form] input[name="preferred_date"]', "2020-01-01");
  check(!(await submit(pub)) && await countFor(past) === 0, "a date in the past is refused with a message");

  // More inquiries, for the desk.
  const ben = { name: `Ben Tanya ${RUN}`, email: `ben-${RUN}@example.test`, date: inDays(5) };
  await pub.goto(`${BASE}/p/${S.slug}`);
  await pub.click('[data-inquiry-kind="visit"]');
  await pub.selectOption('[data-inquiry-form] select[name="about"]', `u:${room}`);
  await fill(pub, ben);
  check(await submit(pub), "a visit request about the meeting room is sent");
  for (const who of ["cici", "dodi"]) {
    await pub.goto(`${BASE}/p/${S.slug}?plan=${plan}`);
    await pub.waitForSelector("[data-inquiry-form]");
    await fill(pub, { name: `${who} ${RUN}`, email: `${who}-${RUN}@example.test` });
    await submit(pub);
  }
  // Another site's inquiry, for section 4.
  await pub.goto(`${BASE}/p/${O.slug}`);
  await fill(pub, { name: `Other ${RUN}`, email: `other-${RUN}@example.test` });
  await submit(pub);
  const otherInq = (await one("select id from site_inquiries where site_id=$1", [O.id])).id;
  await anon.close();

  // ── 3. the desk ─────────────────────────────────────────────────────────
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.locator("form").filter({ has: page.locator('input[name="password"]') }).first()
    .locator('button[type="submit"]').click();
  await page.waitForTimeout(2500);

  await page.goto(`${BASE}/site/${S.slug}/reception`);
  check(await page.locator("[data-new-inquiries]").getAttribute("data-new-inquiries") === "5", "Reception: 'Permintaan masuk' counts the five new ones");
  check(await page.locator(`aside a[href="/site/${S.slug}/permintaan"]`).count() > 0, "Inquiries is in the site menu");

  await page.goto(`${BASE}/site/${S.slug}/permintaan`);
  check(await page.locator("[data-inquiry]").count() === 5, "/permintaan lists the five open inquiries");
  const card = page.locator(`[data-inquiry="${i1.id}"]`);
  check((await card.innerText()).includes(ana.message), "a card shows the message");
  check(await card.locator("[data-inquiry-wa]").getAttribute("href") === "https://wa.me/6281234567890", "…and a WhatsApp link with the country code");
  check(await card.locator("[data-inquiry-book]").count() === 0 && await card.locator("[data-inquiry-contract]").count() === 1,
    "a lease unit offers a contract, not a booking");

  await card.locator("[data-inquiry-contacted]").click();
  await page.waitForSelector(`[data-inquiry="${i1.id}"][data-inquiry-status="contacted"]`, { timeout: 10000 });
  check((await one("select status, handled_by from site_inquiries where id=$1", [i1.id])).status === "contacted", "'Sudah dihubungi' marks it contacted");

  // Contract from the inquiry.
  await card.locator("[data-inquiry-contract]").click();
  await page.waitForSelector("[data-contract-form]");
  const cf = page.locator("[data-contract-form]");
  check(await cf.locator('input[name="inquiry_id"]').inputValue() === i1.id, "contract form: the inquiry goes along");
  check(await cf.locator('input[name="account_email"]').inputValue() === ana.email
    && await cf.locator('input[name="account_name"]').inputValue() === ana.name, "contract form: the person is typed in");
  check(await cf.locator('select[name="unit_id"]').inputValue() === office, "contract form: the unit is picked");
  check(await cf.locator('input[name="starts_on"]').inputValue() === ana.date, "contract form: it starts on the date asked");
  await cf.locator('input[name="ends_on"]').fill(inDays(10 + 180));
  await cf.locator('button[type="submit"]').click();
  await page.waitForFunction(() => !document.querySelector("[data-contract-form]") || document.querySelector('[data-contract-form] [role="alert"]'), null, { timeout: 20000 });
  if (await cf.locator('[role="alert"]').count()) fail.push(`contract form error: ${await cf.locator('[role="alert"]').innerText()}`);
  const c1 = await one("select status, converted_kind, converted_id from site_inquiries where id=$1", [i1.id]);
  const contract = c1.converted_id ? await one("select u.site_id, r.unit_id from unit_reservations r join lettable_units u on u.id=r.unit_id where r.id=$1", [c1.converted_id]) : null;
  check(c1.status === "converted" && c1.converted_kind === "contract" && contract?.unit_id === office && contract?.site_id === S.id,
    "saving the contract converts the inquiry and links it");

  // Booking from the inquiry.
  const i2 = await one("select i.id, i.guest_id from site_inquiries i join site_guests g on g.id=i.guest_id where i.site_id=$1 and g.email=$2", [S.id, ben.email]);
  await page.goto(`${BASE}/site/${S.slug}/permintaan`);
  await page.locator(`[data-inquiry="${i2.id}"] [data-inquiry-book]`).click();
  await page.waitForSelector("[data-booking-form]");
  const bf = page.locator("[data-booking-form]");
  check(await bf.locator('input[name="inquiry_id"]').inputValue() === i2.id, "booking form: opens by itself, the inquiry goes along");
  check(await bf.locator('[name="guest_id"]').inputValue() === i2.guest_id, "booking form: the guest is picked");
  check(await bf.locator('select[name="unit_id"]').inputValue() === room, "booking form: the unit is picked");
  check(await bf.locator('input[name="date"]').inputValue() === ben.date, "booking form: the day asked");
  await bf.locator('button[type="submit"]').click();
  await page.waitForURL(/\/site\/booking\//, { timeout: 20000 });
  const c2 = await one("select status, converted_kind, converted_id from site_inquiries where id=$1", [i2.id]);
  const booking = c2.converted_id ? await one("select r.unit_id, r.guest_id from unit_reservations r where r.id=$1", [c2.converted_id]) : null;
  check(c2.status === "converted" && c2.converted_kind === "booking" && booking?.unit_id === room && booking?.guest_id === i2.guest_id,
    "saving the booking converts the inquiry, for the same guest");

  // Lost, with a reason.
  const [i3, i4] = await q("select i.id from site_inquiries i join site_guests g on g.id=i.guest_id where i.site_id=$1 and g.email = any($2) order by g.email",
    [S.id, [`cici-${RUN}@example.test`, `dodi-${RUN}@example.test`]]);
  await page.goto(`${BASE}/site/${S.slug}/permintaan`);
  const c3 = page.locator(`[data-inquiry="${i3.id}"]`);
  await c3.locator("[data-inquiry-lost]").click();
  await c3.locator('[data-inquiry-lost-form] input[name="reason"]').fill("Harga tidak cocok");
  await c3.locator('[data-inquiry-lost-form] button[type="submit"]').click();
  await page.waitForSelector(`[data-inquiry="${i3.id}"]`, { state: "detached", timeout: 10000 });
  const l3 = await one("select status, lost_reason from site_inquiries where id=$1", [i3.id]);
  check(l3.status === "lost" && l3.lost_reason === "Harga tidak cocok", "'Tidak jadi' closes it with the reason");

  // A membership sold at the desk, linked by hand.
  const mem = await one(
    "insert into memberships(site_id, membership_code, starts_on, ends_on, price, period, member_name, plan_id) values ($1,$2,current_date,current_date+364,4800000,'yearly','Dodi',$3) returning id",
    [S.id, `MB-INQ-${RUN}`, plan]);
  await page.goto(`${BASE}/site/${S.slug}/permintaan`);
  await page.reload();
  const c4 = page.locator(`[data-inquiry="${i4.id}"]`);
  await c4.locator("[data-inquiry-membership]").click();
  const mf = c4.locator("[data-inquiry-membership-form]");
  await mf.locator('input:not([type="hidden"])').first().fill(`MB-INQ-${RUN}`);
  await mf.locator('[role="option"]', { hasText: `MB-INQ-${RUN}` }).first().click();
  await mf.locator('button[type="submit"]').click();
  await page.waitForSelector(`[data-inquiry="${i4.id}"]`, { state: "detached", timeout: 10000 });
  const m4 = await one("select status, converted_kind, converted_id from site_inquiries where id=$1", [i4.id]);
  check(m4.status === "converted" && m4.converted_kind === "membership" && m4.converted_id === mem.id, "a membership is linked by hand");

  await page.goto(`${BASE}/site/${S.slug}/permintaan?f=selesai`);
  check(await page.locator('[data-inquiry-converted="contract"]').count() === 1 && await page.locator('[data-inquiry-converted="booking"]').count() === 1,
    "'Selesai' shows what each became");

  // ── 4. another site's id prefills nothing ───────────────────────────────
  await page.goto(`${BASE}/site/${S.slug}/calendar?permintaan=${otherInq}`);
  check(await page.locator("[data-booking-form]").count() === 0, "calendar: another site's inquiry id does not open the form");
  await page.goto(`${BASE}/site/${S.slug}/kontrak?permintaan=${otherInq}`);
  check(await page.locator('input[name="inquiry_id"]').count() === 0, "contracts: another site's inquiry id is not carried");
  await page.goto(`${BASE}/site/${S.slug}/calendar?permintaan=${i1.id}`);
  check(await page.locator("[data-booking-form]").count() === 0, "calendar: a converted inquiry does not open the form again");

  check(errors.length === 0, `no page errors or 5xx (${errors.join("; ")})`);
  await browser.close();
  await q("delete from site_photos where site_id = any($1::uuid[])", [[S.id, O.id]]);
  await q("delete from site_staff where user_id=$1", [staffId]);
  await db.end();

  for (const p of pass) console.log(`  ok   ${p}`);
  for (const f of fail) console.log(`  FAIL ${f}`);
  console.log(`\n${pass.length} passed, ${fail.length} failed`);
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
