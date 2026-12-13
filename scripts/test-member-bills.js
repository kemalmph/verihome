#!/usr/bin/env node
/**
 * Member bills and memberships, phase 4 of docs/rencana-panel-member.md — the
 * parts that need no running app or database:
 *
 *   1. bill-rules.ts: contract instalments (due/paid/waived, by date), a
 *      contract without a schedule (total − paid), cancelled/refunded owe
 *      nothing, a completed contract with a termin left still owes it;
 *      membership months (paid/unpaid, cancelled, paid in full, no month
 *      rows); due now vs later vs overdue; a folio in credit does not cancel
 *      rent; period and month list.
 *   2. Isolation by reading the code: the new pages call requireSiteMember
 *      WITHOUT activeOnly (decision #2: inactive members keep bills and
 *      memberships); bills-read.ts filters by the session's user and member
 *      row, never selects notes/credit_limit/added_by, hides credit_limit,
 *      reads the member's own folio only, and is not "use server".
 *   3. Navigation: Tagihan and Membership are in the site menu and open to an
 *      inactive member; Event and Peraturan are not.
 *   4. Online payment stays off: no pay button, route or action.
 *
 *   node --experimental-strip-types scripts/test-member-bills.js
 */
const fs = require("node:fs");
require("./lib/ts-alias");
const path = require("node:path");

let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗", msg); } };
const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

(async () => {
  const r = await import(path.join(root, "src/lib/member/bill-rules.ts"));
  const nav = await import(path.join(root, "src/lib/member/site-nav.ts"));
  const today = "2026-12-08";

  // ── 1a. contracts ─────────────────────────────────────────────────────────
  console.log("1a. contract dues");
  const c = (id, extra = {}) => ({ id, code: id.toUpperCase(), unit: `Kamar ${id}`, status: "confirmed", payment_status: "partial", starts_on: "2026-10-01", total: 12_000_000, paid: 0, ...extra });
  const inst = (rid, seq, due, amount, status = "due") => ({ reservation_id: rid, seq, due_date: due, amount, status });
  const scheduled = r.contractDues([c("a")], [
    inst("a", 1, "2026-10-01", 3_000_000, "paid"),
    inst("a", 2, "2026-11-01", 3_000_000),
    inst("a", 3, "2026-12-01", 3_000_000, "waived"),
    inst("a", 4, "2027-01-01", 3_000_000),
  ]);
  check(scheduled.length === 2, "only instalments still 'due' count (paid and waived do not)");
  check(scheduled[0].part.kind === "instalment" && scheduled[0].part.no === 2 && scheduled[0].part.of === 4, "labelled termin 2/4");
  check(scheduled.every((d) => d.source === "contract" && d.code === "A" && d.label === "Kamar a"), "carries code and unit");
  const noSchedule = r.contractDues([c("b", { paid: 4_000_000 })], []);
  check(noSchedule.length === 1 && noSchedule[0].amount === 8_000_000 && noSchedule[0].part === null && noSchedule[0].dueOn === "2026-10-01",
    "no schedule → total − paid, owed from the first day");
  check(r.contractDues([c("c", { paid: 12_000_000 })], []).length === 0, "no schedule, fully paid → nothing");
  check(r.contractDues([c("d", { payment_status: "paid" })], []).length === 0, "no schedule, payment_status paid → nothing");
  check(r.contractDues([c("e", { status: "cancelled" })], [inst("e", 1, "2026-10-01", 1)]).length === 0, "cancelled contract → nothing");
  check(r.contractDues([c("f", { status: "expired" })], []).length === 0, "expired draft → nothing");
  check(r.contractDues([c("g", { payment_status: "refunded" })], [inst("g", 1, "2026-10-01", 5)]).length === 0, "refunded → nothing");
  check(r.contractDues([c("h", { status: "completed" })], [inst("h", 1, "2026-09-01", 2_000_000)]).length === 1, "completed contract with a termin left still owes it");
  check(r.contractDues([c("i")], [inst("x", 1, "2026-10-01", 9)]).length === 1 && r.contractDues([c("i")], [inst("x", 1, "2026-10-01", 9)])[0].amount === 12_000_000,
    "another contract's instalments are not this one's schedule");

  // ── 1b. memberships ───────────────────────────────────────────────────────
  console.log("1b. membership dues");
  const m = (id, extra = {}) => ({ id, code: `M-${id}`, plan: "Flex", status: "active", payment_status: "unpaid", starts_on: "2026-11-01", price: 1_500_000, ...extra });
  const p = (mid, no, start, amount, paid_at = null) => ({ membership_id: mid, period_no: no, starts_on: start, amount, paid_at });
  const months = r.membershipDues([m("a")], [p("a", 1, "2026-11-01", 500_000, "2026-11-02T03:00:00Z"), p("a", 2, "2026-12-01", 500_000), p("a", 3, "2027-01-01", 500_000)]);
  check(months.length === 2 && months[0].part.kind === "month" && months[0].part.no === 2, "unpaid months only, labelled by number");
  check(r.membershipDues([m("b", { payment_status: "paid" })], [p("b", 1, "2026-11-01", 500_000)]).length === 0, "paid in full → nothing");
  check(r.membershipDues([m("c", { status: "cancelled" })], [p("c", 1, "2026-11-01", 500_000)]).length === 0, "cancelled → nothing");
  check(r.membershipDues([m("d", { status: "expired" })], [p("d", 1, "2026-09-01", 500_000)]).length === 1, "expired but a month unpaid → still owed");
  const noRows = r.membershipDues([m("e")], []);
  check(noRows.length === 1 && noRows[0].amount === 1_500_000 && noRows[0].part === null, "no month rows → its price, from the start");
  check(r.membershipDues([m("f", { price: 0 })], []).length === 0, "free membership without rows → nothing");
  check(r.membershipDues([m("g")], [p("g", 1, "2026-11-01", 0)]).length === 0, "a zero month is not a bill");

  // ── 1c. summary ───────────────────────────────────────────────────────────
  console.log("1c. what is owed now, overdue and later");
  const dues = [...scheduled, ...months];
  const s = r.summarizeSiteBill({ folioOwed: 250_000, folioPending: 100_000, dues }, today);
  check(s.owedNow === 250_000 + 3_000_000 + 500_000, `owed now = folio open + termin 2 + month 2 (${s.owedNow})`);
  check(s.overdue === 3_000_000 + 500_000, "overdue = items dated before today (folio has no due date)");
  check(s.upcoming === 100_000 + 3_000_000 + 500_000, "upcoming = folio pending + termin 4 + month 3");
  check(s.dueItems.map((d) => d.dueOn).join() === "2026-11-01,2026-12-01", "due items oldest first");
  check(s.laterItems.map((d) => d.dueOn).join() === "2027-01-01,2027-01-01", "later items soonest first");
  const todayItem = r.summarizeSiteBill({ folioOwed: 0, folioPending: 0, dues: [{ ...scheduled[0], dueOn: today }] }, today);
  check(todayItem.owedNow === 3_000_000 && todayItem.overdue === 0, "due today: owed, not overdue");
  const credit = r.summarizeSiteBill({ folioOwed: -400_000, folioPending: 0, dues: [scheduled[0]] }, today);
  check(credit.owedNow === 3_000_000, "folio in credit does not cancel rent that is due");
  const none = r.summarizeSiteBill({ folioOwed: 0, folioPending: 0, dues: [] }, today);
  check(none.owedNow === 0 && none.upcoming === 0 && none.overdue === 0, "nothing → all zero");

  // ── 1d. periods ───────────────────────────────────────────────────────────
  console.log("1d. statement period and months");
  const cur = r.statementPeriod(undefined, today);
  check(cur.month === "2026-12" && cur.from === "2026-12-01" && cur.to === today, "default: this month up to today");
  const nov = r.statementPeriod("2026-11", today);
  check(nov.from === "2026-11-01" && nov.to === "2026-11-30", "a past month: the whole month");
  check(r.statementPeriod("2024-02", today).to === "2024-02-29", "leap February");
  check(r.statementPeriod("2027-01", today).month === "2026-12", "a future month → this month");
  check(r.statementPeriod("2026-13", today).month === "2026-12" && r.statementPeriod("x' or 1=1", today).month === "2026-12", "garbage → this month");
  const ms = r.statementMonths("2026-10-15", today);
  check(ms.join() === "2026-12,2026-11,2026-10", "months from joining to now, newest first");
  check(r.statementMonths("2020-01-01", today).length === 24, "at most 24 months back");
  check(r.statementMonths("2027-03-01", today).join() === "2026-12", "joined 'in the future' (data slip) → this month only");

  // ── 2. isolation by reading the code ──────────────────────────────────────
  console.log("2. access and what is read");
  for (const f of ["tagihan/page.tsx", "membership/page.tsx"]) {
    const src = read(`src/app/account/site/[id]/${f}`);
    check(/requireSiteMember\(/.test(src), `${f} calls requireSiteMember`);
    check(!/activeOnly:\s*true/.test(src), `${f}: open to inactive members (decision #2)`);
    check(!/^\s*["']use server["']/m.test(src) && !/<form[^>]*action=/.test(src), `${f}: no server action, no posting form`);
  }
  const reader = read("src/lib/member/bills-read.ts");
  check(/^import "server-only";/m.test(reader) && !/^\s*["']use server["']/m.test(reader), "bills-read.ts is server-only and not a server action module");
  const selects = (reader.match(/select\("[^"]*"/g) ?? []).join(" ");
  for (const col of ["notes", "credit_limit", "added_by", "created_by", "contract_ref", "member_contact"]) {
    check(!new RegExp(`\\b${col}\\b`).test(selects), `bills-read never selects ${col}`);
  }
  check(/credit_limit: null/.test(reader), "memberFolio blanks the credit limit");
  check(/kind: "member", id: k\.memberId/.test(reader) && !/kind: "group"/.test(reader), "only the member's own folio, never the team's (decision #4)");
  check(/\.eq\("user_id", k\.userId\)/.test(reader) && /\.eq\("lettable_units\.site_id", k\.siteId\)/.test(reader), "contracts and bookings filtered by session user and site");
  check(/\.eq\("site_id", k\.siteId\)/.test(reader) && /user_id\.eq\.\$\{k\.userId\},site_member_id\.eq\.\$\{k\.memberId\}/.test(reader),
    "memberships: this site, held by the account or this member row");
  check(/m\.user_id === k\.userId \|\| m\.site_member_id === k\.memberId/.test(reader), "memberships re-checked after the query");
  check(/folioContract/.test(reader) && /folioMembership/.test(reader), "what is on a folio is not counted twice");
  const tagihan = read("src/app/account/site/[id]/tagihan/page.tsx");
  check(/memberId: access\.memberId/.test(tagihan) && /holder=\{\{ kind: "member", id: access\.memberId \}\}/.test(tagihan) && !/sp\.(member|holder|id)\b/.test(tagihan),
    "tagihan: holder is the session's member row, nothing from the URL");
  check(/statementPeriod\(sp\.bulan/.test(tagihan), "tagihan: month from the URL goes through statementPeriod");
  const home = read("src/app/account/page.tsx");
  check(/mySiteBills\(/.test(home) && /data-account-bill=/.test(home), "home page lists bills per site");
  check(!/reduce\([^)]*owedNow/.test(home), "home page never adds bills across sites");

  // ── 3. navigation ─────────────────────────────────────────────────────────
  console.log("3. site menu");
  const segs = (st) => nav.memberSiteNavFor(st).map((i) => i.seg).join(",");
  check(segs("active") === ",booking,tagihan,membership,event,peraturan", `active member: ${segs("active")}`);
  check(segs("inactive") === ",tagihan,membership", `inactive member: ${segs("inactive")}`);
  for (const k of ["member.nav.bills", "member.nav.membership"]) check(read("src/lib/i18n/strings.ts").includes(`"${k}"`), `string ${k} exists`);

  // ── 4. online payment stays off ───────────────────────────────────────────
  console.log("4. online payment switched off");
  const features = await import(path.join(root, "src/lib/member/features.ts"));
  check(features.MEMBER_FEATURES.onlinePayment === false, "online payment switch still false (booking is on since phase 5)");
  const memberSrc = [tagihan, read("src/app/account/site/[id]/membership/page.tsx"), read("src/components/member/MemberCards.tsx")].join("\n");
  check(!/Bayar sekarang|Pay now|onlinePayment|\/bayar|\/pay\b/.test(memberSrc), "no pay-now button or route on member pages");

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
