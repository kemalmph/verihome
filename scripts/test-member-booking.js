#!/usr/bin/env node
/**
 * Booking from a site's member pages — phase 5 of docs/rencana-panel-member.md.
 *
 *   1. booking-rules.ts (pure): the window (past, horizon, half hours,
 *      opening hours, longest booking), quota units, which membership carries
 *      the booking, the price, "Rp0 only" at a site run for someone else,
 *      who may cancel.
 *   2. By reading the code: every action checks MEMBER_FEATURES.booking and
 *      the session's own active membership on the server; the unit is matched
 *      to the member's site, the booking to the member; nothing from the form
 *      sets a price or a folio; the folio charged is the member's own; the
 *      page is not found when the switch is off and for inactive members; the
 *      front desk uses the same quota rule (passKind).
 *   3. In the database (skipped without one): the calls bookMyUnit makes, in
 *      its order — a booking in the member's name with their membership, the
 *      quota recorded and over-quota refused, a members-only unit refused
 *      without a membership, the rest on the member's folio (booking
 *      confirmed), and a cancel that voids the folio charge and frees the
 *      unit. Rolled back.
 *
 *   node --experimental-strip-types scripts/test-member-booking.js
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
  const r = await import(path.join(root, "src/lib/member/booking-rules.ts"));

  // ── 1. rules ──────────────────────────────────────────────────────────────
  console.log("1a. the booking window");
  const clock = { today: "2026-12-13", now: "10:10", open: "08:00", close: "22:00" };
  const err = (x) => (x && x.error) || null;
  const h = (date, from, to, c = clock) => r.bookingWindow("hourly", { date, from, to }, c);
  const ok = h("2026-12-14", "09:00", "11:30");
  check(!err(ok) && ok.length === 2.5 && ok.startsAt === "2026-12-14T09:00:00+07:00" && ok.endsAt === "2026-12-14T11:30:00+07:00",
    `hourly: 09:00–11:30 → 2.5 h, Jakarta times (${ok.startsAt})`);
  check(/lewat/.test(err(h("2026-12-13", "10:00", "11:00"))), "hourly: a start earlier today is refused");
  check(!err(h("2026-12-13", "10:30", "11:00")), "hourly: later today is fine");
  check(/lewat/.test(err(h("2026-12-12", "10:00", "11:00"))), "hourly: yesterday is refused");
  check(/30 menit/.test(err(h("2026-12-14", "09:15", "10:00"))), "hourly: only half-hour steps");
  check(/setelah/.test(err(h("2026-12-14", "11:00", "11:00"))), "hourly: end after start");
  check(/operasional/.test(err(h("2026-12-14", "07:30", "09:00"))), "hourly: before opening refused");
  check(/operasional/.test(err(h("2026-12-14", "21:00", "22:30"))), "hourly: after closing refused");
  check(!err(h("2026-12-14", "06:00", "07:00", { ...clock, open: "08:00", close: null })), "hourly: one opening time alone means open all day");
  check(/12 jam/.test(err(h("2026-12-14", "06:00", "19:00", { ...clock, open: null, close: null }))), "hourly: at most 12 hours");
  check(/60 hari/.test(err(h(r.addDays("2026-12-13", 61), "09:00", "10:00"))), "hourly: at most 60 days ahead");
  check(!err(h(r.addDays("2026-12-13", 60), "09:00", "10:00")), "hourly: day 60 is fine");
  const late = r.bookingWindow("hourly", { date: "2026-12-14", from: "23:00", to: "24:00" }, { ...clock, open: null, close: null });
  check(!err(late) && late.endsAt === "2026-12-15T00:00:00+07:00", "hourly: until 24:00 ends at midnight");

  const d = (startDate, endDate) => r.bookingWindow("daily", { startDate, endDate }, clock);
  const dd = d("2026-12-13", "2026-12-15");
  check(!err(dd) && dd.length === 3 && dd.startsAt === "2026-12-13T00:00:00+07:00" && dd.endsAt === "2026-12-16T00:00:00+07:00",
    "daily: three whole Jakarta days, last day included");
  check(!err(d("2026-12-14", null)) && d("2026-12-14", null).length === 1, "daily: no last day → one day");
  check(/lewat/.test(err(d("2026-12-12", "2026-12-13"))), "daily: a past first day is refused");
  check(/sebelum/.test(err(d("2026-12-15", "2026-12-14"))), "daily: last before first refused");
  check(/14 hari/.test(err(d("2026-12-14", "2026-12-28"))), "daily: at most 14 days");
  check(/tidak bisa/.test(err(r.bookingWindow("monthly", {}, clock))), "a monthly unit is not booked here");

  console.log("1b. quota, membership and price");
  check(r.passKind("hot_desk", "daily") === "days" && r.passKind("dedicated_desk", "daily") === "days", "desk by the day → days");
  check(r.passKind("meeting_room", "hourly") === "hours", "meeting room by the hour → hours");
  check(r.passKind("studio", "hourly") === null && r.passKind("meeting_room", "daily") === null, "a studio, or a meeting room by the day → nothing");
  check(r.passUnitsFor("days", 3, { quota: 31, used: 0 }) === 3, "every-day hot desk covers 3 days");
  check(r.passUnitsFor("days", 3, { quota: 2, used: 1 }) === 1, "Flex 2 with 1 used covers 1 of 3");
  check(r.passUnitsFor("hours", 2.5, { quota: 3, used: 1 }) === 2, "3 h quota with 1 used covers 2 of 2.5 h");
  check(r.passUnitsFor("days", 2, { quota: 1.5, used: 0 }) === 1, "days are whole");
  check(r.passUnitsFor(null, 2, { quota: 5, used: 0 }) === 0 && r.passUnitsFor("days", 2, null) === 0, "no kind or no membership → 0");
  const A = { id: "a", discountPct: 20, quota: 0, used: 0 }, B = { id: "b", discountPct: 5, quota: 10, used: 0 }, C = { id: "c", discountPct: 30, quota: 0, used: 0 };
  check(r.pickMembership("days", 1, [A, B]).id === "b", "the membership whose quota covers it wins over a bigger discount");
  check(r.pickMembership(null, 1, [A, C]).id === "c", "no quota involved → the bigger discount");
  check(r.pickMembership("days", 1, []) === null, "none → null");
  const p = r.priceBooking(150000, 2.5, 2);
  check(p.gross === 375000 && p.chargeable === 75000, `price: 2.5 h × 150.000 = 375.000, 2 h covered → 75.000 (${p.chargeable})`);
  check(r.priceBooking(75000, 1, 1).chargeable === 0, "a covered day → 0");
  check(r.payableHere(0, true) === null, "site run for someone else: Rp0 is fine");
  check(/front office/.test(r.payableHere(1, true)), "site run for someone else: anything to pay goes to the front desk");
  check(r.payableHere(50000, false) === null, "a site Cosystem runs: paid bookings are fine (folio)");

  console.log("1c. cancel");
  const now = new Date("2026-12-13T03:00:00Z");
  const row = (x = {}) => ({ status: "confirmed", payment_status: "unpaid", letting_mode: "hourly", event_id: null, starts_at: "2026-12-14T02:00:00Z", ...x });
  check(r.canCancel(row(), now), "future, unpaid → can cancel");
  check(!r.canCancel(row({ starts_at: "2026-12-13T02:00:00Z" }), now), "already started → not");
  check(!r.canCancel(row({ payment_status: "partial" }), now), "money received → not (refund is staff work)");
  check(!r.canCancel(row({ event_id: "e" }), now), "an event's booking → not");
  check(!r.canCancel(row({ letting_mode: "monthly" }), now), "a contract → not");
  check(!r.canCancel(row({ status: "cancelled" }), now), "already cancelled → not");

  // ── 2. code ───────────────────────────────────────────────────────────────
  console.log("2. the actions and the page, by reading the code");
  const act = read("src/lib/actions/member-booking-actions.ts");
  const fns = act.split(/\nexport async function /).slice(1);
  check(fns.length === 3, `three exported actions (${fns.map((f) => f.split("(")[0]).join(", ")})`);
  const prep = act.slice(act.indexOf("async function prepare"), act.indexOf("function priced"));
  check(/if \(!MEMBER_FEATURES\.booking\)/.test(prep) && /siteMembership\(siteId\)/.test(prep) && /status !== "active"/.test(prep),
    "prepare: switch, the session's own membership, active only");
  for (const f of fns) {
    const name = f.split("(")[0];
    check(/prepare\(siteId, fd\)/.test(f) || (/MEMBER_FEATURES\.booking/.test(f) && /siteMembership\(siteId\)/.test(f)),
      `${name}: checks the switch and the membership on the server`);
  }
  check(/\.eq\("id", unitId\)\.eq\("site_id", access\.siteId\)/.test(prep), "the unit must belong to the member's site");
  check(/user_id\.eq\.\$\{access\.userId\},site_member_id\.eq\.\$\{access\.memberId\}/.test(prep) && /\.eq\("site_id", access\.siteId\)/.test(prep),
    "memberships: the person's own, at this site");
  check(!/fd\.get\("(price|total|amount|membership_id|folio|site_member_id|seats|user_id)"\)|txt\(fd, "(price|total|amount|membership_id|folio|site_member_id|seats|user_id)"\)/.test(act),
    "nothing from the form sets a price, a membership, a folio, seats or a person");
  check(/canManual: false/.test(prep) && /manual: null/.test(prep), "no manual discount for members");
  check(/p_site_member_id: access\.memberId/.test(act) && /p_group_id: null/.test(act), "the folio charged is the member's own, never the team's");
  check(/p_user_id: access\.userId/.test(act) && /p_seats: 1/.test(act), "booked in the member's name, one seat");
  const cancel = fns.find((f) => f.startsWith("cancelMyBooking"));
  check(/\.eq\("user_id", access\.userId\)/.test(cancel) && /\.eq\("lettable_units\.site_id", access\.siteId\)/.test(cancel),
    "cancel: the member's own booking at this site");
  check(/\.in\("status", \["pending", "confirmed"\]\)/.test(cancel) && /\.eq\("payment_status", "unpaid"\)/.test(cancel),
    "cancel: conditional update (two clicks cannot both cancel)");
  const page = read("src/app/account/site/[id]/booking/page.tsx");
  check(/if \(!MEMBER_FEATURES\.booking\) notFound\(\)/.test(page), "page: not found while the switch is off");
  check(/requireSiteMember\(id, \{ activeOnly: true/.test(page), "page: active members only");
  check(!/^\s*["']use server["']/m.test(read("src/lib/member/booking-read.ts")) && /import "server-only"/.test(read("src/lib/member/booking-read.ts")),
    "booking-read.ts is server-only and not a server action");
  check(/import \{ passKind \} from "@\/lib\/member\/booking-rules"/.test(read("src/lib/actions/site-booking-actions.ts")) &&
    !/function passKind/.test(read("src/lib/actions/site-booking-actions.ts")), "the front desk uses the same quota rule");
  const nav = await import(path.join(root, "src/lib/member/site-nav.ts"));
  const segs = (st) => nav.memberSiteNavFor(st).map((i) => i.seg);
  check(segs("active").includes("booking") && !segs("inactive").includes("booking"), "menu: Booking for active members, not for inactive ones");

  // ── 3. database ───────────────────────────────────────────────────────────
  console.log("3. the database calls bookMyUnit makes");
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
    const site = (await one("insert into sites(slug, name) values ($1, $2) returning id", [`mb-${RUN}`, `MB ${RUN}`])).id;
    const desk = (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Hot desk','hot_desk','daily',2,75000) returning id", [site])).id;
    const room = (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Meeting Room','meeting_room','hourly',6,150000) returning id", [site])).id;
    const uid = randomUUID();
    await db.query("insert into auth.users(id, email) values ($1, $2)", [uid, `mb-${RUN}@example.test`]);
    await db.query("insert into users(id, email, name) values ($1, $2, 'Budi') on conflict (id) do nothing", [uid, `mb-${RUN}@example.test`]);
    const sm = (await one("insert into site_members(site_id, user_id) values ($1, $2) on conflict (site_id, user_id) do update set status = 'active' returning id", [site, uid])).id;
    const plan = (await one(`insert into membership_plans(site_id, name, price, period, day_passes_per_month, meeting_room_hours_per_month, discount_pct)
      values ($1,'Flex',500000,'monthly',2,3,10) returning id`, [site])).id;
    const ms = (await one(`insert into memberships(membership_code, site_id, plan_id, site_member_id, user_id, member_name, starts_on, ends_on, price, period,
        day_passes_per_month, meeting_room_hours_per_month, discount_pct, status)
      values ($1,$2,$3,$4,$5,'Budi',current_date,current_date + 40,500000,'monthly',2,3,10,'active') returning id`, [`MB-${RUN}`, site, plan, sm, uid])).id;
    const day = (n) => (async () => (await one("select (current_date + $1::int)::text as d", [n])).d)();
    const d1 = await day(2), d3 = await day(5);
    const at = (ymd, hhmm) => `${ymd}T${hhmm}:00+07:00`;
    const create = (unit, s, e, total, membership) => one(
      "select * from create_unit_reservation_if_available($1,$2,$3,$4,1,$5,null,'Budi',null,'Dibooking member dari panel',$6)",
      [unit, uid, s, e, total, membership]);

    // A desk day on the quota: Rp0, the membership's pass recorded.
    const b1 = await create(desk, at(d1, "00:00"), at(await day(3), "00:00"), 0, ms);
    check(b1.user_id === uid && b1.membership_id === ms && Number(b1.total_price) === 0, "desk day: in the member's name, their membership, Rp0");
    await db.query("update unit_reservations set pass_units = 1 where id = $1", [b1.id]);
    const usage = await one("select * from membership_usage($1, $2::date)", [ms, d1]);
    check(Number(usage.day_passes) === 1, `membership_usage counts it (${usage.day_passes})`);
    const b2 = await create(desk, at(d3, "00:00"), at(await day(7), "00:00"), 0, ms);
    check(await fails("update unit_reservations set pass_units = 2 where id = $1", [b2.id], /pass_quota_exceeded/) === true,
      "over the month's quota is refused by the database (bookMyUnit then deletes the booking)");
    check(await fails("select * from create_unit_reservation_if_available($1,$2,$3,$4,1,0,null,'Budi',null,null,null)",
      [desk, uid, at(await day(9), "00:00"), at(await day(10), "00:00")], /members_only/) === true, "members-only desk without a membership is refused");

    // The meeting room, partly paid: the rest on the member's own folio.
    const b3 = await create(room, at(d1, "09:00"), at(d1, "11:00"), 90000, ms);
    await db.query("update unit_reservations set pass_units = 2 where id = $1", [b3.id]);
    await one("select * from charge_reservation_to_folio($1, $2, null, $3)", [b3.id, sm, uid]);
    const ch = await one("select status, amount, site_member_id, group_id from folio_charges where reservation_id = $1", [b3.id]);
    check(ch && ch.status === "pending" && Number(ch.amount) === 90000 && ch.site_member_id === sm && ch.group_id === null,
      "the rest is a pending charge on the member's own folio");
    check((await one("select status from unit_reservations where id = $1", [b3.id])).status === "confirmed", "a booking on the folio is confirmed");
    check(await fails("select * from create_unit_reservation_if_available($1,$2,$3,$4,1,null,null,'Budi',null,null,null)",
      [room, uid, at(d1, "10:00"), at(d1, "12:00")], /unit_already_taken/) === true, "the same room at the same time is refused");

    // Cancel, the way cancelMyBooking does it.
    const upd = await q("update unit_reservations set status = 'cancelled', cancelled_at = now() where id = $1 and status in ('pending','confirmed') and payment_status = 'unpaid' returning id", [b3.id]);
    check(upd.length === 1, "cancel: the conditional update takes it");
    check((await one("select status from folio_charges where reservation_id = $1", [b3.id])).status === "void", "cancel voids the pending folio charge");
    const again = await q("update unit_reservations set status = 'cancelled' where id = $1 and status in ('pending','confirmed') and payment_status = 'unpaid' returning id", [b3.id]);
    check(again.length === 0, "a second cancel changes nothing");
    const b4 = await create(room, at(d1, "10:00"), at(d1, "12:00"), 300000, null);
    check(!!b4.id, "the room is free again after the cancel");
    const smCount = Number((await one("select count(*) from site_members where user_id = $1", [uid])).count);
    check(smCount === 1, "an hourly or daily booking makes no new member row");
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
