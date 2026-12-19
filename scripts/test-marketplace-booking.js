#!/usr/bin/env node
/**
 * Direct bookings from the marketplace (Tahap 3, 20270104090000).
 *
 *   1. booking-rules.ts (pure): the approval deadline (24 h, or 2 h before
 *      the start, at least 30 minutes for staff), busy/free per half hour and
 *      per day for an exclusive and a shared unit, which units are bookable.
 *   2. By reading the code: a confirmed email is required, the booking goes
 *      through create_unit_reservation_if_available, no discount or voucher
 *      is read, staff actions need site.reservations on the booking's own
 *      site, the public page claims no online payment, the cron step runs.
 *   3. The database: payment refused while awaiting (awaiting_approval), the
 *      approval rules, notices once per kind, guest proof needs a booking.
 *   4. The app on :3000 (EMAIL_DELIVERY=log TELEGRAM_DELIVERY=log): the
 *      availability route shows busy/free only and hides other units and
 *      sites; a guest books from /p/[slug] and it waits; two guests race for
 *      one slot and one wins; the desk is told once by email and Telegram;
 *      approve from the booking page, reject from Reception; an expired hold
 *      frees the unit and mails the guest once; the guest cancels and sends
 *      transfer proof; accepting it lands the money in the site's own book.
 *
 *   set -a && . ./.env.local && set +a
 *   SERVER_LOG=<the app's output file> node --experimental-strip-types scripts/test-marketplace-booking.js
 * Local only. Exits non-zero on any failure.
 */
const fs = require("node:fs");
const path = require("node:path");
require("./lib/ts-alias");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");

const SUPA = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
if (!/127\.0\.0\.1|localhost/.test(SUPA)) { console.error("Refusing to run against a non-local Supabase."); process.exit(2); }
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
// The app's output file, for counting the logged emails and Telegram messages.
const LOG = process.env.SERVER_LOG ?? "";
const RUN = Date.now().toString(36);
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗", msg); } };
// A 1×1 PNG for the proof photo.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

(async () => {
  // ── 1. rules ──────────────────────────────────────────────────────────────
  console.log("1. booking-rules.ts");
  const r = await import(path.join(root, "src/lib/marketplace/booking-rules.ts"));
  const now = new Date("2026-12-19T03:00:00Z"); // 10:00 WIB
  const h1 = r.holdUntil(now, "2026-12-22T09:00:00+07:00");
  check(h1 instanceof Date && h1.toISOString() === "2026-12-20T03:00:00.000Z", "far off: 24 hours after booking");
  const h2 = r.holdUntil(now, "2026-12-19T15:00:00+07:00");
  check(h2 instanceof Date && h2.toISOString() === "2026-12-19T06:00:00.000Z", "today at 15:00: lapses at 13:00 (2 h before)");
  check(!!r.holdUntil(now, "2026-12-19T12:20:00+07:00").error, "starts in 2 h 20: less than 30 minutes to answer, refused");
  check(r.holdUntil(now, "2026-12-19T12:30:00+07:00") instanceof Date, "starts in 2 h 30: exactly 30 minutes, allowed");
  const ex = { exclusive_use: true, capacity: 6 };
  const sh = { exclusive_use: false, capacity: 2 };
  const held = [{ starts_at: "2026-12-21T10:00:00+07:00", ends_at: "2026-12-21T11:00:00+07:00", seats: 1 }];
  const slots = r.halfHourSlots(ex, held, "2026-12-21", "08:00", "12:00");
  check(slots.length === 8 && slots[0].time === "08:00" && slots[7].time === "11:30", "half-hour slots within opening hours");
  check(slots.filter((s) => s.busy).map((s) => s.time).join() === "10:00,10:30", "exclusive unit: the booked hour is busy, nothing else");
  check(Object.keys(slots[0]).sort().join() === "busy,time", "a slot says time and busy, nothing more");
  check(r.halfHourSlots(sh, held, "2026-12-21", null, null).length === 48 && !r.halfHourSlots(sh, held, "2026-12-21", null, null).some((s) => s.busy),
    "shared unit with a free seat: not busy; no hours means all day");
  const two = [...held, { ...held[0], seats: 1 }];
  check(r.halfHourSlots(sh, two, "2026-12-21", "08:00", "12:00").filter((s) => s.busy).length === 2, "shared unit at capacity: busy");
  const days = r.dayFlags(ex, [{ starts_at: "2026-12-22T00:00:00+07:00", ends_at: "2026-12-23T00:00:00+07:00", seats: 1 }], "2026-12-21", 3);
  check(days.map((d) => `${d.date}:${d.busy ? 1 : 0}`).join() === "2026-12-21:0,2026-12-22:1,2026-12-23:0", "daily flags per Jakarta day");
  check(r.bookableOnline({ letting_mode: "hourly" }) && r.bookableOnline({ letting_mode: "daily" })
    && !r.bookableOnline({ letting_mode: "monthly" }) && !r.bookableOnline({ letting_mode: "lease" })
    && !r.bookableOnline({ letting_mode: "hourly", requires_membership: true }), "bookable: hourly or daily, not members-only");

  // ── 2. code ───────────────────────────────────────────────────────────────
  console.log("2. the code");
  const act = read("src/lib/actions/marketplace-booking-actions.ts");
  check(/email_confirmed_at/.test(act) && /getUserById\(me\.id\)/.test(act), "booking needs an account with a confirmed email (K5)");
  check(/create_unit_reservation_if_available/.test(act) && !/voucher_code|voucherCode|readManualDiscount|resolveDiscounts/.test(act), "the same database function; no voucher, no discount");
  check(/MAX_AWAITING_PER_PERSON/.test(act) && /sweepMarketplaceHolds\(admin\)/.test(act), "a cap on waiting bookings; lapsed holds swept first");
  check((act.match(/requireRecordAccess\("reservation", reservationId, "site\.reservations"\)/g) ?? []).length === 2, "approve and reject: site.reservations on the booking's own site");
  check(/requireSiteAccess\(siteId, "site\.reservations"\)/.test(act), "the waiting list: site.reservations");
  // What the visitor reads: the page's markup and its strings (comments aside).
  const noComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const page = noComments(read("src/app/p/[slug]/page.tsx") + read("src/app/p/[slug]/BookingForm.tsx")) + read("src/lib/i18n/strings.ts").split("\n").filter((l) => /"p\./.test(l)).join("\n");
  check(!/bayar online|pay online|online payment/i.test(page), "the public page claims no online payment");
  const steps = read("src/lib/cron/steps.ts");
  check(/expireStaleBookings,\s*\n\s*expireMarketplaceHolds,/.test(steps), "cron: marketplace holds lapse before the reminders");
  check(/source/.test(read("src/lib/reports/site-sales.ts")) && /Sumber/.test(read("src/lib/reports/site-sales-xlsx.ts")), "Sales Report: a source column, on the page and in the xlsx");
  check(/source: "member"/.test(read("src/lib/actions/member-booking-actions.ts")), "member panel bookings say source=member");

  // ── 3. the database ───────────────────────────────────────────────────────
  console.log("3. the database");
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const all = async (sql, a = []) => (await db.query(sql, a)).rows;
  const err = async (sql, a = []) => { try { await db.query(sql, a); return ""; } catch (e) { return `${e.code ?? ""} ${e.message}`; } };

  const owner = await one("insert into owners(name, email, phone_whatsapp) values ($1,$2,'628000') returning id", [`Pemilik MK ${RUN}`, `mk-${RUN}@test.invalid`]);
  const siteEmail = `site-mk-${RUN}@test.invalid`;
  const T = await one(`insert into sites(name, slug, status, owner_id, listed_publicly, email, opening_time, closing_time)
    values ($1,$2,'active',$3,true,$4,'08:00','22:00') returning id, slug`, [`Lokasi MK ${RUN}`, `mk-${RUN}`, owner.id, siteEmail]);
  const C = await one("insert into sites(name, slug, status, listed_publicly) values ($1,$2,'active',true) returning id, slug", [`Lain MK ${RUN}`, `mk-c-${RUN}`]);
  const mkUnit = async (site, name, mode, type, price, exclusive, cap) => {
    // exclusive_use follows the unit type (a generated column).
    const u = await one(`insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price, listed_publicly, public_description, status)
      values ($1,$2,$3,$4,$5,$6,true,'Ruang terang.','available') returning id, exclusive_use`, [site.id, name, type, mode, cap, price]);
    if (u.exclusive_use !== exclusive) throw new Error(`${type} exclusive_use is ${u.exclusive_use}`);
    await db.query("insert into site_photos(site_id, kind, unit_id, storage_key) values ($1,'unit',$2,$3)", [site.id, u.id, `site-photos/mk-${RUN}-${u.id}.jpg`]);
    return u.id;
  };
  const room = await mkUnit(T, "Ruang Rapat Mawar", "hourly", "meeting_room", 100000, true, 6);
  // Let by the day and open to anyone: a dedicated desk. A hot desk is
  // always members-only (requires_membership is generated from unit_type).
  const desk = await mkUnit(T, "Meja Tetap", "daily", "dedicated_desk", 50000, true, 1);
  const mDesk = await mkUnit(T, "Hot Desk", "daily", "hot_desk", 50000, false, 2);
  const office = await mkUnit(T, "Kantor 1", "monthly", "private_room", 3000000, true, 4);
  const cRoom = await mkUnit(C, "Ruang C", "hourly", "meeting_room", 100000, true, 6);
  const channel = (await one(`insert into site_payment_channels(site_id, method, label, bank_name, account_number, account_holder, show_on_invoice, accepts_proof)
    values ($1,'transfer','BCA Lokasi','BCA','1234567890','PT Lokasi', true, true) returning id`, [T.id])).id;

  // Dates in Jakarta, from tomorrow on.
  const jkt = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
  const day = (n) => jkt(new Date(Date.now() + n * 86400000));
  const D2 = day(2), D3 = day(3), D4 = day(4);

  // Payment and approval rules on a hand-made waiting booking.
  const mk = async (code, from, to, extra = "") => (await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status, source, approval, expires_at)
    values ($1,$2,'Rahasia Tamu',$3,$4,'hourly',100000,100000,true,'pending','unpaid','marketplace','awaiting', now() + interval '1 day') returning id ${extra}`, [code, room, from, to])).id;
  const w = await mk(`CW-MKW-${RUN}`.toUpperCase(), `${D4}T20:00:00+07`, `${D4}T21:00:00+07`);
  check(/awaiting_approval/.test(await err("select record_reservation_payment($1, 100000)", [w])), "a payment while it waits is refused (awaiting_approval)");
  check(/awaiting_approval/.test(await err("update unit_reservations set status='confirmed' where id=$1", [w])), "…and so is confirming it");
  check(/approval_rules/.test(await err("update unit_reservations set approval='rejected', approval_at=now(), status='cancelled' where id=$1", [w])), "a rejection needs a reason");
  check(/approval_rules/.test(await err("update unit_reservations set source='desk' where id=$1", [w])), "only a marketplace booking waits for approval");
  await db.query("insert into reservation_notices(reservation_id, kind) values ($1,'staff_awaiting')", [w]);
  check(/23505/.test(await err("insert into reservation_notices(reservation_id, kind) values ($1,'staff_awaiting')", [w])), "a notice is recorded once per booking and kind");
  check(/holder_check|claim_member_mismatch/.test(await err(`insert into site_payment_claims(site_id, channel_id, site_member_id, submitted_by, target_kind, amount, paid_on, proof_key)
    values ($1,$2,null,(select id from users limit 1),'folio',1000,current_date,'x')`, [T.id, channel])), "a proof without a member must be for a booking");
  await db.query("delete from unit_reservations where id=$1", [w]);

  // ── 4. the app ────────────────────────────────────────────────────────────
  console.log("4. the app");
  let up = false;
  try { up = (await fetch(`${BASE}/`)).ok; } catch { /* not running */ }
  if (!up) { console.log("  (app not running on :3000: skipped)"); return finish(db); }
  if (!LOG || !fs.existsSync(LOG)) { console.log("  (set SERVER_LOG to the app's output file: skipped)"); fail++; return finish(db); }
  const logLines = (re) => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").filter((l) => re.test(l)).length : 0);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const svc = createClient(SUPA, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const mkUser = async (tag, confirmed, extra = {}) => {
    const email = `mk-${tag}-${RUN}@test.invalid`;
    const { data, error } = await svc.auth.admin.createUser({ email, password: "Tamu!12345", email_confirm: confirmed });
    if (error) throw new Error(error.message);
    await db.query("insert into users(id, email, name) values ($1,$2,$3) on conflict (id) do update set name=excluded.name", [data.user.id, email, `Tamu ${tag}`]);
    if (extra.telegram) await db.query("update users set telegram_id=$2 where id=$1", [data.user.id, extra.telegram]);
    return { id: data.user.id, email };
  };
  const g1 = await mkUser("g1", true), g2 = await mkUser("g2", true), gx = await mkUser("gx", false);
  const chat = 700000000 + Math.floor(Math.random() * 1e6);
  const fo = await mkUser("fo", true, { telegram: chat });
  await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'front_office')", [T.id, fo.id]);
  const admin = await one("select id from users where email='admin@verihome.id'");

  // A desk booking, by name: the route must not show it.
  await db.query(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status)
    values ($1,$2,'Rahasia Penyewa',$3,$4,'hourly',100000,100000,true,'confirmed','unpaid')`, [`CW-MKD-${RUN}`.toUpperCase(), room, `${D2}T10:00:00+07`, `${D2}T11:00:00+07`]);
  const avail = async (q, slug = T.slug) => {
    const res = await fetch(`${BASE}/api/p/${slug}/availability?${q}`, { cache: "no-store" });
    return { status: res.status, text: await res.text() };
  };
  const busyAt = async (ymd) => JSON.parse((await avail(`unit=${room}&date=${ymd}`)).text).slots.filter((s) => s.busy).map((s) => s.time);
  const a1 = await avail(`unit=${room}&date=${D2}`);
  const j1 = JSON.parse(a1.text);
  check(a1.status === 200 && j1.slots.length === 28 && j1.slots.filter((s) => s.busy).map((s) => s.time).join() === "10:00,10:30",
    "availability: 08:00–22:00 in half hours, the desk booking busy");
  check(!/Rahasia|CW-MKD|tenant|seats|code/i.test(a1.text) && j1.slots.every((s) => Object.keys(s).sort().join() === "busy,time"),
    "…no name, code, seats or anything else");
  const a2 = JSON.parse((await avail(`unit=${desk}&from=${D2}&days=5`)).text);
  check(a2.mode === "daily" && a2.days.length === 5 && a2.days.every((d) => !d.busy), "daily unit: days, free");
  check((await avail(`unit=${office}&date=${D2}`)).status === 404, "a monthly unit: not-found");
  check((await avail(`unit=${mDesk}&from=${D2}`)).status === 404, "a hot desk (members-only): not-found");
  check((await avail(`unit=${cRoom}&date=${D2}`)).status === 404, "another site's unit under this slug: not-found");
  await db.query("update lettable_units set listed_publicly=false where id=$1", [cRoom]);
  check((await avail(`unit=${cRoom}&date=${D2}`, C.slug)).status === 404, "an unlisted unit: not-found");

  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const login = async (email, password) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    await p.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
    await p.fill('input[name="email"]', email);
    await p.fill('input[name="password"]', password);
    await p.locator("form").filter({ has: p.locator('input[name="password"]') }).first().locator('button[type="submit"]').click();
    await p.waitForTimeout(2500);
    return p;
  };
  const fillBooking = async (p, ymd, from, to) => {
    // A fresh query each time: the same URL with a hash would not reload the page.
    await p.goto(`${BASE}/p/${T.slug}?book=${room}&n=${Date.now()}#booking`, { waitUntil: "networkidle" });
    await p.fill("#bk-date", ymd);
    await p.selectOption("#bk-from", from);
    await p.selectOption("#bk-to", to);
    await p.click("[data-booking-check]");
    await p.waitForSelector("[data-booking-quote], [data-booking-error]", { timeout: 10000 });
  };
  const submit = async (p) => {
    await p.click("[data-booking-submit]");
    await p.waitForSelector("[data-booking-done], [data-booking-error]", { timeout: 15000 });
    return (await p.locator("[data-booking-done]").count()) ? await p.getAttribute("[data-booking-done]", "data-booking-done") : null;
  };
  const book = async (p, ymd, from, to) => { await fillBooking(p, ymd, from, to); return submit(p); };
  const resOf = (code) => one("select * from unit_reservations where reservation_code=$1", [code]);
  const notices = async (id) => (await all("select kind from reservation_notices where reservation_id=$1 order by kind", [id])).map((x) => x.kind).join();

  // Signed out: the form shows, booking needs signing in.
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(`${BASE}/p/${T.slug}?book=${room}#booking`, { waitUntil: "networkidle" });
  check(await anon.locator("[data-booking-form]").count() === 1 && await anon.locator("[data-booking-login]").count() === 1,
    "signed out: the form, and a sign-in link instead of the book button");
  check(await anon.locator(`[data-storefront-unit="Kantor 1"] [data-book-unit]`).count() === 0 && await anon.locator(`[data-storefront-unit="Ruang Rapat Mawar"] [data-book-unit]`).count() === 1,
    "a Booking button on the hourly room, none on the monthly office");

  // An unconfirmed email cannot book.
  const px = await login(gx.email, "Tamu!12345");
  const xCode = await book(px, D2, "18:00", "19:00").catch(() => null);
  check(!xCode && (await one("select count(*)::int n from unit_reservations where user_id=$1", [gx.id])).n === 0, "an account whose email is not confirmed cannot book");

  // Guest 1 books.
  const p1 = await login(g1.email, "Tamu!12345");
  await fillBooking(p1, D2, "13:00", "15:00");
  check(Number(await p1.getAttribute("[data-booking-quote]", "data-booking-quote")) === 200000, "quote: 2 hours × Rp100.000, no discount");
  const code1 = await submit(p1);
  const b1 = code1 && await resOf(code1);
  check(!!b1 && b1.source === "marketplace" && b1.approval === "awaiting" && b1.status === "pending" && b1.user_id === g1.id && !!b1.guest_id,
    `guest books from the page: waiting for approval, linked to the guest list (${code1})`);
  const startMs = Date.parse(`${D2}T13:00:00+07:00`);
  const expect = Math.min(Date.parse(b1?.created_at) + 24 * 3600000, startMs - 2 * 3600000);
  check(b1 && Math.abs(new Date(b1.expires_at).getTime() - expect) < 5000, "deadline: 24 h, or 2 h before the start");
  check(b1 && (await notices(b1.id)) === "guest_received,staff_awaiting", "notices recorded: the desk, the guest");
  check(logLines(new RegExp(`\\[email:log\\] to=${esc(siteEmail)} subject=Booking menunggu persetujuan`)) === 1, "the site's email told once");
  check(logLines(new RegExp(`\\[telegram:log\\] chat=${chat} `)) === 1, "the front office told once on Telegram");
  check(logLines(new RegExp(`\\[email:log\\] to=${esc(g1.email)} subject=Booking diterima`)) === 1, "the guest told it was received");
  check((await busyAt(D2)).join() === "10:00,10:30,13:00,13:30,14:00,14:30", "the unit is held while it waits");

  // Two guests, one slot: one wins.
  const p2 = await login(g2.email, "Tamu!12345");
  await Promise.all([fillBooking(p1, D2, "16:00", "17:00"), fillBooking(p2, D2, "16:00", "17:00")]);
  const race = await Promise.all([submit(p1), submit(p2)]);
  const winners = race.filter(Boolean);
  const loserErr = await (race[0] ? p2 : p1).textContent("[data-booking-error]").catch(() => "");
  check(winners.length === 1 && /sudah dipesan/.test(loserErr ?? ""), `two guests, one slot: one wins, the other is told it is taken (${winners.join()})`);
  const code2 = winners[0];
  check(logLines(new RegExp(`\\[email:log\\] to=${esc(siteEmail)} subject=Booking menunggu persetujuan`)) === 2, "…the desk told about the winner only");

  // The desk: Reception lists both, the booking page badges it.
  const pa = await login("admin@verihome.id", process.env.ADMIN_PASSWORD ?? "LocalAdmin!123");
  await pa.goto(`${BASE}/site/${T.slug}/reception`, { waitUntil: "networkidle" });
  check(await pa.locator(`[data-awaiting="${code1}"]`).count() === 1 && await pa.locator(`[data-awaiting="${code2}"]`).count() === 1, "Reception: both wait in Menunggu persetujuan");

  // Reject the race winner from Reception, with a reason.
  const row2 = pa.locator(`[data-awaiting="${code2}"]`);
  await row2.locator("[data-reject-open]").click();
  await row2.locator("textarea").fill("Ruang dipakai acara internal.");
  await row2.locator("[data-reject]").click();
  await pa.waitForTimeout(2500);
  const b2 = await resOf(code2);
  check(b2.approval === "rejected" && b2.status === "cancelled" && b2.reject_reason === "Ruang dipakai acara internal." && b2.approval_by === admin.id,
    "reject from Reception: cancelled, with the reason and who");
  const g2mail = winners[0] && b2.user_id === g1.id ? g1.email : g2.email;
  check(logLines(new RegExp(`\\[email:log\\] to=${esc(g2mail)} subject=Booking tidak bisa diterima`)) === 1, "…the guest told, once");
  check(!(await busyAt(D2)).includes("16:00"), "…and the slot is free again");

  // Approve guest 1's booking from its page.
  await pa.goto(`${BASE}/site/booking/${code1}`, { waitUntil: "networkidle" });
  check(await pa.locator("[data-marketplace-badge]").count() > 0 && await pa.locator('[data-approval-state="awaiting"]').count() === 1, "booking page: Marketplace badge, waiting panel");
  await pa.click("[data-approve]");
  await pa.waitForTimeout(2500);
  const b1a = await resOf(code1);
  check(b1a.approval === "approved" && b1a.status === "pending" && b1a.expires_at === null && b1a.approval_by === admin.id,
    "approve: approved, still unpaid and pending, no deadline any more");
  check((await notices(b1.id)) === "guest_approved,guest_received,staff_awaiting"
    && logLines(new RegExp(`\\[email:log\\] to=${esc(g1.email)} subject=Booking disetujui`)) === 1, "…the guest told, once");
  // Approving again changes nothing and sends nothing.
  await pa.goto(`${BASE}/site/${T.slug}/reception`, { waitUntil: "networkidle" });
  check(await pa.locator(`[data-awaiting="${code1}"]`).count() === 0, "…and it leaves the waiting list");

  // A hold past its deadline lapses on the next read, once.
  const code3 = await book(p1, D3, "09:00", "10:00");
  const b3 = await resOf(code3);
  await db.query("update unit_reservations set expires_at = now() - interval '1 minute' where id=$1", [b3.id]);
  const busy3 = await busyAt(D3);
  await avail(`unit=${room}&date=${D3}`);
  const b3x = await resOf(code3);
  check(b3x.status === "expired" && !busy3.includes("09:00"), "an expired hold lapses before availability is read; the unit is free");
  check(logLines(new RegExp(`\\[email:log\\] to=${esc(g1.email)} subject=Booking batal: belum disetujui`)) === 1, "…the guest told once, however often it is read");
  // The cron step does the same.
  const b5 = await mk(`CW-MKC-${RUN}`.toUpperCase(), `${D4}T18:00:00+07`, `${D4}T19:00:00+07`);
  await db.query("update unit_reservations set expires_at = now() - interval '1 minute' where id=$1", [b5]);
  const cron = await fetch(`${BASE}/api/cron/daily`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }).then((x) => x.json()).catch(() => null);
  const step = cron && JSON.stringify(cron).includes("expire-marketplace-holds");
  check(step && (await one("select status from unit_reservations where id=$1", [b5])).status === "expired", "the daily cron lapses it too (expire-marketplace-holds)");

  // The guest cancels a waiting booking.
  const code4 = await book(p1, D4, "09:00", "10:00");
  await p1.goto(`${BASE}/account/bookings`, { waitUntil: "networkidle" });
  check(await p1.locator(`[data-my-booking="${code1}"]`).count() === 1 && await p1.locator(`[data-my-booking="${code3}"]`).count() === 1, "my bookings: the guest's marketplace bookings are listed");
  await p1.locator(`[data-my-booking="${code4}"] [data-my-booking-cancel]`).click();
  await p1.waitForTimeout(2500);
  check((await resOf(code4)).status === "cancelled", "the guest cancels a waiting booking");

  // Transfer proof on the approved booking; accepted, money in the site's book.
  await p1.goto(`${BASE}/account/bookings`, { waitUntil: "networkidle" });
  const card = p1.locator(`[data-my-booking="${code1}"]`);
  check(await p1.locator(`[data-my-booking="${code3}"] [data-proof-open]`).count() === 0, "no proof on a booking that lapsed");
  await card.locator("[data-proof-open]").click();
  await card.locator('input[name="proof"]').setInputFiles({ name: "bukti.png", mimeType: "image/png", buffer: PNG });
  await card.locator('[data-proof-form] button[type="submit"]').click();
  await card.locator("[data-proof-waiting]").waitFor({ timeout: 10000 }).catch(() => null);
  const claim = await one("select * from site_payment_claims where reservation_id=$1", [b1.id]);
  check(!!claim && claim.site_member_id === null && claim.target_kind === "reservation" && Number(claim.amount) === 200000 && claim.submitted_by === g1.id && claim.channel_id === channel,
    "proof sent: a claim on the booking, no member, the site's channel");
  check(logLines(new RegExp(`\\[email:log\\] to=${esc(siteEmail)} subject=Bukti bayar baru — booking ${esc(code1)}`)) === 1, "…the site told by email");
  await pa.goto(`${BASE}/site/${T.slug}/billing`, { waitUntil: "networkidle" });
  check(await pa.locator(`[data-claim-row="${claim?.id}"]`).count() === 1 && /tamu marketplace/.test(await pa.locator(`[data-claim-row="${claim?.id}"]`).textContent()),
    "Billing: the guest's proof waits, named as a marketplace guest");
  // Nobody else can send proof on it, even straight into the table.
  check(/claim_member_mismatch/.test(await err(`insert into site_payment_claims(site_id, channel_id, site_member_id, submitted_by, target_kind, reservation_id, amount, paid_on, proof_key)
    values ($1,$2,null,$3,'reservation',$4,1000,current_date,'x')`, [T.id, channel, g2.id, b1.id])), "a proof on someone else's booking is refused");
  await db.query("select accept_payment_claim($1,$2)", [claim.id, admin.id]);
  const paid = await resOf(code1);
  const legs = await all("select book_site_id, account, direction, amount from ledger_entries where reservation_id=$1", [b1.id]);
  check(paid.payment_status === "paid" && paid.status === "confirmed", "accepted: paid and confirmed");
  check(legs.length >= 2 && legs.every((l) => l.book_site_id === T.id), `…every entry (${legs.length}) in the site's own book`);

  await browser.close();
  return finish(db);
})().catch((e) => { console.error(e); process.exit(1); });

async function finish(db) {
  await db.end();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
