import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The daily jobs, each reporting what it actually did.
 *
 * The old endpoints returned `{ expired: 0 }` whether nothing was due or every
 * row had failed — a total failure and a quiet night produced identical output,
 * which is how booking expiry stayed broken for months (§18.9). Every step here
 * returns candidates / succeeded / failed separately, so those two cases can
 * never look the same again.
 */
export interface StepResult {
  step: string;
  /** Rows that were eligible for this step before any work was attempted. */
  candidates: number;
  succeeded: number;
  failed: number;
  errors: { id: string; error: string }[];
  /** Anything worth surfacing that is not an error. */
  notes?: Record<string, unknown>;
}

const empty = (step: string): StepResult =>
  ({ step, candidates: 0, succeeded: 0, failed: 0, errors: [] });

// ── 1. Release dates held by unpaid bookings past their deadline ─────────────
export async function expireStaleBookings(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("expire-bookings");

  const { data, error } = await admin
    .from("bookings")
    .select("id")
    .eq("payment_status", "unpaid")
    .not("status", "in", '("confirmed","cancelled","expired","completed")')
    .not("expires_at", "is", null)
    .lt("expires_at", new Date().toISOString());

  if (error) {
    r.failed = 1;
    r.errors.push({ id: "-", error: `fetch failed: ${error.message}` });
    return r;
  }

  r.candidates = data?.length ?? 0;

  for (const { id } of data ?? []) {
    const { data: ok, error: e } = await admin.rpc("expire_single_booking", { p_booking_id: id });
    if (e) { r.failed++; r.errors.push({ id, error: e.message }); }
    else if (ok === true) r.succeeded++;
    // ok === false means someone paid or cancelled it first: not a failure.
  }

  return r;
}

// ── 2. Recognise revenue for stays that have finished ───────────────────────
export async function completeDueBookings(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("complete-bookings");
  const today = new Date().toISOString().slice(0, 10);

  const { data, error } = await admin
    .from("bookings")
    .select("id, booking_code")
    .eq("status", "confirmed")
    .lte("check_out_date", today);

  if (error) {
    r.failed = 1;
    r.errors.push({ id: "-", error: `fetch failed: ${error.message}` });
    return r;
  }

  r.candidates = data?.length ?? 0;
  const unsplit: string[] = [];

  // One booking at a time: a failure on one must not stop the rest, and must
  // not leave that booking completed with no revenue recognised. The RPC keeps
  // each row and its entries in the same transaction.
  for (const b of data ?? []) {
    const { data: outcome, error: e } = await admin.rpc("settle_booking_completion", {
      p_booking_id: b.id, p_actor: null,
    });
    if (e) { r.failed++; r.errors.push({ id: b.booking_code ?? b.id, error: e.message }); continue; }

    const o = outcome as { completed?: boolean; split?: boolean } | null;
    if (o?.completed) r.succeeded++;
    if (o?.completed && o.split === false) unsplit.push(b.booking_code ?? b.id);
  }

  // Revenue booked entirely to the owner because no commission rate applied.
  if (unsplit.length) r.notes = { unsplit };
  return r;
}

// ── 2b. Recognise revenue for unit bookings that have been used ─────────────
//
// A paid meeting-room, studio or hot-desk booking sits in unearned_revenue
// until it has happened; settle_unit_reservation_completion moves it into
// revenue_coworking and marks the row completed, in one transaction.
//
// Only hourly and daily bookings, and only those whose payment was posted by
// settle_unit_reservation_payment (a reservation_payment_received entry
// exists). Imported leases can carry payment_status 'paid' with no ledger
// entry behind it; completing one would release a liability that was never
// booked and leave unearned_revenue negative.
export async function completeDueUnitReservations(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("complete-unit-reservations");

  const { data, error } = await admin
    .from("unit_reservations")
    .select("id, reservation_code")
    .eq("status", "confirmed")
    // 'partial' too: a booking used with only its down payment earns the
    // down payment (owner's decision, 1 Dec 2026); the rest stays owed.
    .in("payment_status", ["paid", "partial"])
    .in("letting_mode", ["hourly", "daily"])
    .lte("ends_at", new Date().toISOString());

  if (error) {
    r.failed = 1;
    r.errors.push({ id: "-", error: `fetch failed: ${error.message}` });
    return r;
  }

  const ids = (data ?? []).map((x) => x.id);
  const { data: posted, error: le } = ids.length
    ? await admin
        .from("ledger_entries")
        .select("reservation_id")
        .eq("event_type", "reservation_payment_received")
        .in("reservation_id", ids)
    : { data: [], error: null };
  if (le) {
    r.failed = 1;
    r.errors.push({ id: "-", error: `ledger fetch failed: ${le.message}` });
    return r;
  }
  const paidInLedger = new Set((posted ?? []).map((p) => p.reservation_id as string));
  const paidDue = (data ?? []).filter((x) => paidInLedger.has(x.id));
  const skipped = (data ?? []).filter((x) => !paidInLedger.has(x.id)).map((x) => x.reservation_code ?? x.id);

  // Bookings on a member folio (20261202090000), whatever their payment
  // status: completing one posts its charge (receivable / revenue).
  const { data: pending, error: fe } = await admin
    .from("folio_charges")
    .select("reservation_id, unit_reservations!inner(id, reservation_code, status, ends_at)")
    .eq("status", "pending")
    .not("reservation_id", "is", null)
    .eq("unit_reservations.status", "confirmed")
    .lte("unit_reservations.ends_at", new Date().toISOString());
  if (fe) {
    r.failed = 1;
    r.errors.push({ id: "-", error: `folio fetch failed: ${fe.message}` });
    return r;
  }
  const folioDue = (pending ?? []).map((c) => {
    const res = (Array.isArray(c.unit_reservations) ? c.unit_reservations[0] : c.unit_reservations) as { id: string; reservation_code: string };
    return { id: res.id, reservation_code: res.reservation_code };
  });
  const seen = new Set(paidDue.map((x) => x.id));
  const due = [...paidDue, ...folioDue.filter((x) => !seen.has(x.id))];

  r.candidates = due.length;
  for (const x of due) {
    const { error: e } = await admin.rpc("settle_unit_reservation_completion", {
      p_reservation_id: x.id, p_actor: null,
    });
    if (e) { r.failed++; r.errors.push({ id: x.reservation_code ?? x.id, error: e.message }); }
    else r.succeeded++;
  }

  // Paid on the row but not in the ledger: left alone, and named, so someone
  // looks at it rather than it vanishing from every report.
  if (skipped.length) r.notes = { paid_without_ledger_entry: skipped };
  return r;
}

// ── 2c. Contract months that have been served ───────────────────────────────
//
// Monthly and lease contracts earn their value per contract month (owner's
// decision, 1 Dec 2026). recognise_due_reservation_periods builds any missing
// schedule, then releases each ended month from unearned_revenue — never more
// than has been paid — and completes a contract once its last month is in.
export async function recogniseReservationPeriods(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("recognise-contract-months");
  const { data, error } = await admin.rpc("recognise_due_reservation_periods", { p_actor: null });
  if (error) {
    r.failed = 1;
    r.errors.push({ id: "-", error: error.message });
    return r;
  }
  r.candidates = r.succeeded = Number(data ?? 0);
  return r;
}

// ── 2d. Membership months that have been served ─────────────────────────────
//
// recognise_due_membership_periods has existed since 20261123120000 but
// nothing called it, so paid membership months stayed in unearned_revenue
// for good. Wired here on 1 Dec 2026.
export async function recogniseMembershipPeriods(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("recognise-membership-months");
  const { data, error } = await admin.rpc("recognise_due_membership_periods", { p_actor: null });
  if (error) {
    r.failed = 1;
    r.errors.push({ id: "-", error: error.message });
    return r;
  }
  r.candidates = r.succeeded = Number(data ?? 0);
  return r;
}

// ── 2e. Folio membership months that have been served ───────────────────────
//
// A membership on a member folio (20261202120000) is charged per month:
// each month posts to the folio (receivable / revenue_membership) the night
// after it ends, as a hotel posts a night once it is spent.
export async function postFolioMembershipMonths(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("post-folio-membership-months");
  const { data, error } = await admin.rpc("post_due_folio_membership_periods", { p_actor: null });
  if (error) {
    r.failed = 1;
    r.errors.push({ id: "-", error: error.message });
    return r;
  }
  r.candidates = r.succeeded = Number(data ?? 0);
  return r;
}

// ── 2f. Monthly folio statements by email ───────────────────────────────────
//
// Owner, 5 Dec 2026: each folio with a balance owed gets its statement by
// email once a month (20261207100000). Runs on the first seven days of the
// month (Jakarta) so a failed send — provider down, no key — is retried the
// next morning; folio_statement_sends_auto_once lets only one through per
// folio per month. After postFolioMembershipMonths, so last month's served
// membership months are already on the statement.
export const STATEMENT_DAYS = 7;

export async function sendMonthlyFolioStatements(): Promise<StepResult> {
  return sendFolioMessages("send-folio-statements", "statement", 1, STATEMENT_DAYS);
}

// ── 2g. Payment reminders (email and Telegram) ──────────────────────────────
//
// Owner, 6 Dec 2026 (20261209090000): a folio still owing in the middle of
// the month gets a reminder — by email, and by the Telegram bot when the
// member connected Telegram. Days 15-21 (Jakarta), retried daily like the
// statement; once per folio, month and channel.
export const REMINDER_DAYS = [15, 21] as const;

export async function sendFolioReminders(): Promise<StepResult> {
  return sendFolioMessages("send-folio-reminders", "reminder", REMINDER_DAYS[0], REMINDER_DAYS[1]);
}

/**
 * Every folio with a balance owed, on sites with automatic statements on,
 * gets the message by email and — for a member with a connected Telegram —
 * by the bot. A folio counts as done when at least one channel went out.
 */
async function sendFolioMessages(
  step: string, purpose: "statement" | "reminder", firstDay: number, lastDay: number,
): Promise<StepResult> {
  const r = empty(step);
  const { emailStatement, telegramStatement, jakartaToday, monthlyWindow } = await import("@/lib/coworking/folio-statements");
  const today = jakartaToday();
  const day = Number(today.slice(8, 10));
  if (day < firstDay || day > lastDay) {
    r.notes = { skipped: `only on days ${firstDay}-${lastDay} of the month` };
    return r;
  }
  const admin = createAdminClient();
  const { data: sites, error: se } = await admin.from("sites").select("id").eq("folio_statement_auto", true);
  if (se) { r.failed = 1; r.errors.push({ id: "-", error: se.message }); return r; }
  const ids = (sites ?? []).map((s) => s.id as string);
  if (!ids.length) return r;

  const { data: charges, error } = await admin.from("folio_charges")
    .select("site_id, site_member_id, group_id, amount, paid_amount, adjusted_amount")
    .in("site_id", ids).eq("status", "open");
  if (error) { r.failed = 1; r.errors.push({ id: "-", error: error.message }); return r; }

  const owed = new Map<string, { siteId: string; kind: "member" | "group"; id: string; owed: number }>();
  for (const c of charges ?? []) {
    const kind = c.site_member_id ? "member" : "group";
    const id = (c.site_member_id ?? c.group_id) as string;
    const k = `${c.site_id}|${kind}|${id}`;
    const a = owed.get(k) ?? { siteId: c.site_id as string, kind, id, owed: 0 };
    a.owed += Number(c.amount) - Number(c.paid_amount) - Number(c.adjusted_amount);
    owed.set(k, a);
  }

  const w = monthlyWindow(today);
  const skipped: Record<string, number> = {};
  let telegram = 0;
  for (const f of owed.values()) {
    if (f.owed <= 0) continue;
    r.candidates++;
    const input = {
      siteId: f.siteId, holder: { kind: f.kind, id: f.id },
      from: w.from, to: w.to, trigger: "auto" as const, periodMonth: w.periodMonth, purpose,
    };
    const results = [await emailStatement(input)];
    if (f.kind === "member") results.push(await telegramStatement(input));
    if (results[1]?.ok) telegram++;
    const failures = results.filter((x) => !x.ok && !("skipped" in x && x.skipped));
    if (results.some((x) => x.ok)) r.succeeded++;
    else if (failures.length) r.failed++;
    for (const x of results) {
      if (x.ok) continue;
      if ("skipped" in x && x.skipped) skipped[x.error] = (skipped[x.error] ?? 0) + 1;
      else r.errors.push({ id: `${f.kind}:${f.id}`, error: x.error });
    }
  }
  r.notes = { ...(Object.keys(skipped).length ? { skipped } : {}), telegram };
  return r;
}

// ── 3. Reminders ────────────────────────────────────────────────────────────
export async function sendDueReminders(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("send-reminders");
  const now = Date.now();

  const tomorrow = new Date(now + 86_400_000).toISOString().slice(0, 10);

  const [{ data: checkins }, { data: expiring }] = await Promise.all([
    admin
      .from("bookings")
      .select("id, booking_code, user_id, check_in_date, checkin_reminder_sent_at")
      .eq("status", "confirmed")
      .eq("check_in_date", tomorrow)
      .is("checkin_reminder_sent_at", null),
    admin
      .from("bookings")
      .select("id, booking_code, user_id, expires_at, expiry_reminder_sent_at")
      .eq("payment_status", "unpaid")
      .not("status", "in", '("confirmed","cancelled","expired","completed")')
      .is("expiry_reminder_sent_at", null)
      .not("expires_at", "is", null)
      .gt("expires_at", new Date(now + 12 * 3_600_000).toISOString())
      .lt("expires_at", new Date(now + 36 * 3_600_000).toISOString()),
  ]);

  r.candidates = (checkins?.length ?? 0) + (expiring?.length ?? 0);

  // No delivery provider is connected yet. The stamps are deliberately NOT
  // written here: marking a reminder sent when nothing was sent would make the
  // gap permanent and invisible, which is worse than not sending.
  r.notes = {
    delivery: "not_connected",
    checkin_due: checkins?.length ?? 0,
    payment_due: expiring?.length ?? 0,
  };

  return r;
}

// ── 4. Expire credit nobody spent ───────────────────────────────────────────
export async function expireLapsedCredits(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("expire-credits");

  const { data, error } = await admin
    .from("user_credits")
    .select("id, user_id, amount, viewing_id")
    .eq("status", "active")
    .is("redeemed_at", null)
    .not("expires_at", "is", null)
    .lt("expires_at", new Date().toISOString());

  if (error) {
    r.failed = 1;
    r.errors.push({ id: "-", error: `fetch failed: ${error.message}` });
    return r;
  }

  r.candidates = data?.length ?? 0;

  for (const c of data ?? []) {
    const { error: e } = await admin.rpc("expire_single_credit", { p_credit_id: c.id });
    if (e) { r.failed++; r.errors.push({ id: c.id, error: e.message }); }
    else r.succeeded++;
  }

  return r;
}

// ── Marketplace bookings nobody approved in time (Tahap 3) ─────────────────
// The same sweep also runs before availability is read and before any booking
// is made, because this cron runs once a day. One UPDATE lapses every due row
// at once (status pending → expired, so the unit is free); each guest is then
// emailed once (reservation_notices).
export async function expireMarketplaceHolds(): Promise<StepResult> {
  const admin = createAdminClient();
  const r = empty("expire-marketplace-holds");
  const { data, error } = await admin.rpc("expire_due_marketplace_bookings");
  if (error) {
    r.failed = 1;
    r.errors.push({ id: "-", error: error.message });
    return r;
  }
  const ids = ((data ?? []) as unknown[]).map((x) => (typeof x === "string" ? x : (x as { expire_due_marketplace_bookings: string }).expire_due_marketplace_bookings));
  r.candidates = ids.length;
  r.succeeded = ids.length;
  const { notifyGuest } = await import("@/lib/marketplace/booking-notify");
  let mailed = 0;
  for (const id of ids) {
    const n = await notifyGuest(admin, id, "guest_expired");
    if (n.sent) mailed++;
    else if (n.error) r.errors.push({ id, error: `guest email: ${n.error}` });
  }
  r.notes = { mailed };
  return r;
}

export const DAILY_STEPS = [
  // Order matters: expire before reminding, so nobody is reminded about a
  // booking that is already dead.
  expireStaleBookings,
  expireMarketplaceHolds,
  completeDueBookings,
  completeDueUnitReservations,
  recogniseReservationPeriods,
  recogniseMembershipPeriods,
  postFolioMembershipMonths,
  sendMonthlyFolioStatements,
  sendFolioReminders,
  sendDueReminders,
  expireLapsedCredits,
] as const;
