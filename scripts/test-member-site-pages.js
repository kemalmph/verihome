#!/usr/bin/env node
/**
 * Member site pages, phase 3 of docs/rencana-panel-member.md — the parts that
 * need no running app or database:
 *
 *   1. event-rules.ts: which events a member sees — never 'internal' or
 *      'draft'; confirmed and not yet ended = upcoming; cancelled within 7
 *      days = upcoming labelled; cancelled later or already started = hidden;
 *      confirmed/done ended within 90 days = past; older = hidden. Sort order.
 *   2. eventIcs: CRLF lines, folded at 75 octets, escaped text, UTC stamps,
 *      STATUS:CANCELLED for a cancelled event, nothing beyond what the page
 *      shows (no attendees).
 *   3. MEMBER_FEATURES: onlinePayment is false (booking on since phase 5), and no route or
 *      server action for them exists under /account.
 *   4. Isolation by reading the code: every /account/site/[id] page and the
 *      member API routes go through requireSiteMember / siteMembership;
 *      account-read.ts never selects staff-only columns (notes, credit_limit,
 *      added_by, expected_attendees, host_user_id) and is not "use server".
 *   5. /account no longer shows placeholder data; /account/appointments only
 *      redirects.
 *
 * The HTTP-level checks (a stranger gets 404 for any site id, the RSC payload
 * carries no staff notes) belong in scripts/test-account-portal.js with the
 * local stack — see PROGRESS.md.
 *
 *   node --experimental-strip-types scripts/test-member-site-pages.js
 */
const fs = require("node:fs");
require("./lib/ts-alias");
const path = require("node:path");

let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗", msg); } };
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

(async () => {
  const rules = await import(path.join(root, "src/lib/member/event-rules.ts"));
  const features = await import(path.join(root, "src/lib/member/features.ts"));

  // ── 1. event rules ────────────────────────────────────────────────────────
  console.log("1. which events a member sees");
  const now = new Date("2026-12-07T05:00:00Z");
  const H = 3_600_000, D = 24 * H;
  const at = (ms) => new Date(now.getTime() + ms).toISOString();
  const ev = (id, status, visibility, startOff, len = 2 * H) =>
    ({ id, site_id: "s", title: id, description: null, host_name: null, status, visibility, starts_at: at(startOff), ends_at: at(startOff + len) });
  const cls = (e) => rules.classifyMemberEvent(e, now);

  check(cls(ev("a", "confirmed", "members", 2 * D)) === "upcoming", "confirmed members-only event in 2 days → upcoming");
  check(cls(ev("b", "confirmed", "public", 5 * D)) === "upcoming", "confirmed public event → upcoming");
  check(cls(ev("c", "confirmed", "internal", 2 * D)) === null, "internal event → never");
  check(cls(ev("d", "draft", "members", 2 * D)) === null, "draft event → never");
  check(cls(ev("d2", "draft", "public", -2 * D)) === null, "past draft → never");
  check(cls(ev("e", "confirmed", "members", -H, 3 * H)) === "upcoming", "running now (started, not ended) → upcoming");
  check(cls(ev("f", "cancelled", "members", 3 * D)) === "cancelled", "cancelled, in 3 days → shown as cancelled");
  check(cls(ev("g", "cancelled", "members", 8 * D)) === null, "cancelled, in 8 days → hidden");
  check(cls(ev("h", "cancelled", "members", -D)) === null, "cancelled, already past → hidden");
  check(cls(ev("h2", "cancelled", "internal", D)) === null, "cancelled internal → never");
  check(cls(ev("i", "done", "members", -10 * D)) === "past", "done 10 days ago → past");
  check(cls(ev("j", "confirmed", "public", -89 * D)) === "past", "confirmed, ended 89 days ago → past");
  check(cls(ev("k", "done", "members", -92 * D)) === null, "ended 92 days ago → hidden");
  check(cls(ev("l", "done", "internal", -2 * D)) === null, "past internal → never");
  check(cls(ev("m", "done", "members", D)) === null, "'done' but in the future (data slip) → hidden");

  const split = rules.splitMemberEvents([
    ev("late", "confirmed", "members", 6 * D), ev("soon", "confirmed", "members", D),
    ev("x", "cancelled", "members", 2 * D), ev("old", "done", "members", -40 * D),
    ev("recent", "done", "members", -3 * D), ev("hidden", "draft", "members", D),
  ], now);
  check(split.upcoming.map((e) => e.id).join(",") === "soon,x,late", "upcoming sorted by start, cancelled kept in place");
  check(split.upcoming.find((e) => e.id === "x").cancelled === true && split.upcoming.find((e) => e.id === "soon").cancelled === false, "cancelled flag set only on the cancelled one");
  check(split.past.map((e) => e.id).join(",") === "recent,old", "past newest first");

  // ── 2. .ics ───────────────────────────────────────────────────────────────
  console.log("2. calendar file");
  const long = "Diskusi buku; kopi, teh & kue — " + "panjang ".repeat(20);
  const ics = rules.eventIcs(
    { id: "11111111-2222-3333-4444-555555555555", title: long, description: "Baris satu\nBaris, dua; tiga",
      starts_at: "2026-12-10T11:00:00.000Z", ends_at: "2026-12-10T14:00:00Z", status: "confirmed" },
    { name: "Co&co Lokalima", address: "Jl. Mawar 5, Jakarta" }, now);
  const lines = ics.split("\r\n");
  check(ics.endsWith("\r\n") && !/[^\r]\n/.test(ics), "CRLF line endings only");
  check(lines.every((l) => Buffer.byteLength(l, "utf8") <= 75), "every physical line ≤ 75 octets");
  const unfolded = ics.replace(/\r\n /g, "");
  check(unfolded.includes("DTSTART:20261210T110000Z") && unfolded.includes("DTEND:20261210T140000Z"), "UTC start and end");
  check(unfolded.includes("UID:11111111-2222-3333-4444-555555555555@cosystem.co"), "stable UID from the event id");
  check(unfolded.includes("SUMMARY:Diskusi buku\\; kopi\\, teh & kue"), "summary escapes ; and ,");
  check(unfolded.includes("DESCRIPTION:Baris satu\\nBaris\\, dua\\; tiga"), "description escapes newline");
  check(unfolded.includes("LOCATION:Co&co Lokalima\\, Jl. Mawar 5\\, Jakarta"), "location = site name and address");
  check(unfolded.includes("STATUS:CONFIRMED") && !/ATTENDEE|ORGANIZER/.test(unfolded), "confirmed, no attendees or organizer");
  const cancelledIcs = rules.eventIcs({ id: "x", title: "t", description: null, starts_at: at(D), ends_at: at(D + H), status: "cancelled" }, { name: "S", address: null }, now);
  check(cancelledIcs.includes("STATUS:CANCELLED") && !cancelledIcs.includes("DESCRIPTION"), "cancelled → STATUS:CANCELLED; no empty description");

  // ── 3. switched-off features ─────────────────────────────────────────────
  console.log("3. online payment is off; booking is on (phase 5, tested by test-member-booking)");
  check(features.MEMBER_FEATURES.booking === true, "MEMBER_FEATURES.booking === true (13 Dec 2026)");
  check(features.MEMBER_FEATURES.onlinePayment === false, "MEMBER_FEATURES.onlinePayment === false");
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]);
  const memberFiles = [...walk(path.join(root, "src/app/account/site")), ...walk(path.join(root, "src/app/api/account"))];
  check(!memberFiles.some((f) => /bayar|pay/i.test(path.relative(root, f).replace("api/account", ""))),
    "no payment route under /account/site or /api/account");
  check(memberFiles.filter((f) => /book/i.test(path.relative(root, f))).map((f) => path.relative(root, f)).join() === "src/app/account/site/[id]/booking/page.tsx",
    "the one booking route is /account/site/[id]/booking");
  check(!memberFiles.some((f) => /^\s*["']use server["']/m.test(fs.readFileSync(f, "utf8"))), "no server action in the member site pages");

  // ── 4. isolation, by reading the code ────────────────────────────────────
  console.log("4. every member page and route checks membership");
  const pages = walk(path.join(root, "src/app/account/site")).filter((f) => /(page|layout)\.tsx$/.test(f));
  check(pages.length >= 5, `found ${pages.length} pages/layouts under /account/site`);
  for (const f of pages) {
    check(/requireSiteMember\(/.test(fs.readFileSync(f, "utf8")), `${path.relative(root, f)} calls requireSiteMember`);
  }
  for (const f of ["event/page.tsx", "event/[eventId]/page.tsx", "peraturan/page.tsx"]) {
    check(/activeOnly:\s*true/.test(read(`src/app/account/site/[id]/${f}`)), `${f}: inactive members get 404 (decision #2)`);
  }
  for (const f of walk(path.join(root, "src/app/api/account/site"))) {
    check(/siteMembership\(/.test(fs.readFileSync(f, "utf8")), `${path.relative(root, f)} checks siteMembership`);
  }
  const icsRoute = read("src/app/api/account/site/[id]/event/[eventId]/ics/route.ts");
  check(/status !== "active"/.test(icsRoute), "ics route refuses inactive members");
  const access = read("src/lib/auth/member-access.ts");
  check(/\.eq\("user_id", user\.id\)/.test(access) && /\.eq\("site_id", siteId\)/.test(access) && /\.eq\("sites\.status", "active"\)/.test(access),
    "siteMembership: site id + session user id + active site, in one query");
  check(/looksLikeUuid\(siteId\)/.test(access), "siteMembership: only a uuid (no slug lookup to probe)");

  const reader = read("src/lib/member/account-read.ts");
  check(!/^\s*["']use server["']/m.test(reader), "account-read.ts is not a server action module");
  const selects = [...reader.matchAll(/\.select\(\s*"([^"]+)"/g)].map((m) => m[1]).join(" | ")
    + " | " + (/EVENT_COLUMNS = "([^"]+)"/.exec(reader)?.[1] ?? "");
  for (const col of ["notes", "credit_limit", "added_by", "expected_attendees", "host_user_id", "host_membership_id", "price", "total_price", "unit_price", "cost_price"]) {
    check(!new RegExp(`\\b${col}\\b`).test(selects), `account-read never selects ${col}`);
  }
  check(!/select\(\s*"\*"/.test(reader) && !/select\(\)/.test(reader), "account-read never selects *");
  const sidebar = read("src/components/layout/AccountSidebar.tsx");
  check(/sites\.map\(\(s\) => \(\{ id: s\.id, name: s\.name, memberStatus: s\.memberStatus \}\)\)/.test(sidebar),
    "sidebar hands the client only id, name and member status");

  // ── 5. placeholders gone ─────────────────────────────────────────────────
  console.log("5. no placeholder data on /account");
  const home = read("src/app/account/page.tsx");
  check(!/PLACEHOLDER|Budi Santoso|Google Meet|savedCount = 2/.test(home), "home page has no placeholder figures");
  check(/requireAccountUser/.test(home), "home page requires a signed-in account");
  check(/redirect\("\/account"\)/.test(read("src/app/account/appointments/page.tsx")), "/account/appointments redirects to /account");
  check(!/appointments/.test(read("src/components/layout/AccountSidebarNav.tsx")) && !/appointments/.test(read("src/components/layout/UserMenu.tsx")),
    "no menu links to /account/appointments");

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
