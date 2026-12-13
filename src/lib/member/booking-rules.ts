/**
 * Booking a unit from a site's member pages (docs/rencana-panel-member.md,
 * phase 5). Pure: no database, no clock — the caller passes today's Jakarta
 * date and time — so scripts/test-member-booking.js can check every rule.
 *
 * What a member may book: a unit let by the hour or by the day, available and
 * priced, at a site where they are an active member — the same units the
 * front office books (createSiteReservation). Monthly and lease units are
 * contracts and stay with the staff.
 *
 * Price, the same order as the front office: rate × length; the part the
 * month's quota covers (a hot-desk day on a desk let by the day, meeting-room
 * hours on a meeting room let by the hour) is free; the member discount comes
 * off the rest; then a voucher. No manual discount: that is staff work.
 *
 * How the rest is paid (owner, 13 Dec 2026: "pembayaran manual"):
 *   - a site Cosystem runs: the booking is charged to the member's own folio
 *     and paid through the site's payment channels (Tagihan › Cara membayar);
 *     staff record the money as for any folio.
 *   - a site run for someone else (owner_id): nothing can be charged or
 *     recorded there until the revenue share is decided (§20.7), so the panel
 *     books only what comes to Rp0 — a day or hours the membership covers.
 *     Anything to pay is booked at the front desk.
 */

/** What a membership's quota covers on a unit (the Flex rule, 5 Dec 2026). */
export type PassKind = "days" | "hours" | null;

export function passKind(unitType: string, lettingMode: string): PassKind {
  if (lettingMode === "daily" && (unitType === "hot_desk" || unitType === "dedicated_desk")) return "days";
  if (lettingMode === "hourly" && unitType === "meeting_room") return "hours";
  return null;
}

/** How far ahead a member may book, in days from today. */
export const BOOKING_HORIZON_DAYS = 60;
/** The longest hourly booking, in hours. */
export const MAX_BOOKING_HOURS = 12;
/** The longest daily booking, in days. */
export const MAX_BOOKING_DAYS = 14;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):(00|30)$|^24:00$/;

/** YYYY-MM-DD plus n days, calendar arithmetic. */
export function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** A Jakarta wall-clock time as an instant. */
export const jakarta = (ymd: string, hhmm: string) =>
  hhmm === "24:00" ? `${addDays(ymd, 1)}T00:00:00+07:00` : `${ymd}T${hhmm}:00+07:00`;

export interface BookingInput {
  date?: string | null;
  from?: string | null;
  to?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface BookingClock {
  /** Today in Jakarta, YYYY-MM-DD. */
  today: string;
  /** Now in Jakarta, HH:MM. */
  now: string;
  /** The site's opening hours, HH:MM, or null when not set. */
  open: string | null;
  close: string | null;
}

export interface BookingWindow {
  startsAt: string;
  endsAt: string;
  /** Hours (hourly) or days (daily). */
  length: number;
  /** First and last Jakarta day it touches. */
  firstDay: string;
  lastDay: string;
}

/** The booking's start and end, or why not. Messages are the member's to read. */
export function bookingWindow(mode: string, input: BookingInput, clock: BookingClock): BookingWindow | { error: string } {
  const last = addDays(clock.today, BOOKING_HORIZON_DAYS);
  if (mode === "hourly") {
    const { date, from, to } = input;
    if (!date || !DATE.test(date) || !from || !TIME.test(from) || !to || !TIME.test(to)) {
      return { error: "Isi tanggal, jam mulai, dan jam selesai (per 30 menit)." };
    }
    if (from === "24:00") return { error: "Jam mulai tidak valid." };
    if (minutes(to === "24:00" ? "24:00" : to) <= minutes(from)) return { error: "Jam selesai harus setelah jam mulai." };
    if (date < clock.today || (date === clock.today && minutes(from) < minutes(clock.now))) {
      return { error: "Waktu itu sudah lewat." };
    }
    if (date > last) return { error: `Booking paling jauh ${BOOKING_HORIZON_DAYS} hari dari hari ini.` };
    const hours = (minutes(to) - minutes(from)) / 60;
    if (hours > MAX_BOOKING_HOURS) return { error: `Booking per jam paling lama ${MAX_BOOKING_HOURS} jam.` };
    // Both set means opening hours; one alone is treated as open all day,
    // as the front office does.
    if (clock.open && clock.close && (minutes(from) < minutes(clock.open) || minutes(to) > minutes(clock.close))) {
      return { error: `Di luar jam operasional site (${clock.open}–${clock.close}).` };
    }
    return { startsAt: jakarta(date, from), endsAt: jakarta(date, to), length: hours, firstDay: date, lastDay: date };
  }
  if (mode === "daily") {
    const first = input.startDate ?? null;
    const lastDay = input.endDate || first;
    if (!first || !DATE.test(first) || !lastDay || !DATE.test(lastDay)) return { error: "Isi tanggal mulai dan tanggal terakhir." };
    if (lastDay < first) return { error: "Tanggal terakhir tidak boleh sebelum tanggal mulai." };
    if (first < clock.today) return { error: "Tanggal itu sudah lewat." };
    if (first > last) return { error: `Booking paling jauh ${BOOKING_HORIZON_DAYS} hari dari hari ini.` };
    const days = daysBetween(first, lastDay) + 1;
    if (days > MAX_BOOKING_DAYS) return { error: `Booking harian paling lama ${MAX_BOOKING_DAYS} hari.` };
    return { startsAt: jakarta(first, "00:00"), endsAt: jakarta(addDays(lastDay, 1), "00:00"), length: days, firstDay: first, lastDay };
  }
  return { error: "Unit ini tidak bisa dibooking dari sini." };
}

/** A membership that could carry the booking: active, at this site, covering its days. */
export interface MembershipOption {
  id: string;
  discountPct: number;
  /** The quota of the pass kind this unit takes (days or hours); 0 if none. */
  quota: number;
  /** Already used in the membership month holding the booking's first day. */
  used: number;
}

/** The quota units a membership covers for this booking (whole days for a desk). */
export function passUnitsFor(kind: PassKind, length: number, opt: Pick<MembershipOption, "quota" | "used"> | null): number {
  if (!kind || !opt || opt.quota <= 0) return 0;
  const left = Math.max(0, Math.min(length, opt.quota - opt.used));
  return kind === "days" ? Math.floor(left) : left;
}

/**
 * Which membership carries the booking when the member holds more than one:
 * the one whose quota covers the most, then the larger discount, then the
 * first listed. Null when none covers the booking's days.
 */
export function pickMembership(kind: PassKind, length: number, opts: MembershipOption[]): MembershipOption | null {
  let best: MembershipOption | null = null;
  let bestPass = -1;
  for (const o of opts) {
    const p = passUnitsFor(kind, length, o);
    if (p > bestPass || (p === bestPass && best && o.discountPct > best.discountPct)) {
      best = o;
      bestPass = p;
    }
  }
  return best;
}

export interface BookingPrice {
  gross: number;
  passUnits: number;
  /** What is left after the quota, before the member discount and a voucher. */
  chargeable: number;
}

/** Rate × length, less what the quota covers. Discounts follow (resolveDiscounts). */
export function priceBooking(rate: number, length: number, passUnits: number): BookingPrice {
  const gross = Math.round(rate * length);
  const chargeable = Math.max(0, gross - Math.round(rate * passUnits));
  return { gross, passUnits, chargeable };
}

/** Whether the rest can be booked from the panel; null when it can. */
export function payableHere(net: number, siteHasOwner: boolean): string | null {
  if (net > 0 && siteHasOwner) {
    return "Booking berbayar di site ini dilakukan di meja front office. Dari sini hanya bisa booking yang ditanggung membership Anda.";
  }
  return null;
}

/** A booking the member may cancel themselves. */
export interface CancellableRow {
  status: string;
  payment_status: string;
  letting_mode: string;
  event_id: string | null;
  starts_at: string;
}

/**
 * Until it starts, unpaid, not an event's, not a contract. A booking on the
 * folio is cancelled the same way: its pending charge is voided by the
 * database (folio_reservation_status_guard).
 */
export function canCancel(r: CancellableRow, now: Date): boolean {
  return (r.status === "pending" || r.status === "confirmed")
    && r.payment_status === "unpaid"
    && (r.letting_mode === "hourly" || r.letting_mode === "daily")
    && !r.event_id
    && Date.parse(r.starts_at) > now.getTime();
}
