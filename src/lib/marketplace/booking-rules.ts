/**
 * Booking from the marketplace (Tahap 3, owner 19 Dec 2026). Pure: no
 * database, no clock — scripts/test-marketplace-booking.js checks every rule.
 *
 * The window itself (dates, 30-minute steps, 60 days ahead, opening hours) is
 * the member panel's rule, bookingWindow in src/lib/member/booking-rules.ts.
 * What is added here is what a stranger's booking needs: how long staff have
 * to approve it (K4), and what the public may see of a unit's diary — busy or
 * free, nothing else.
 */

/** Staff have this long after the booking to approve it… */
export const HOLD_HOURS = 24;
/** …and it lapses this long before it starts, whichever comes first. */
export const LAPSE_BEFORE_START_HOURS = 2;
/** Staff need at least this long to answer; a nearer booking goes to the site directly. */
export const MIN_ANSWER_MINUTES = 30;

const HOUR = 3_600_000;

/**
 * When an unapproved booking lapses: 24 hours after it is made, or 2 hours
 * before it starts if that is sooner. Refused when that leaves staff less
 * than 30 minutes.
 */
export function holdUntil(now: Date, startsAt: string): Date | { error: string } {
  const start = Date.parse(startsAt);
  const until = Math.min(now.getTime() + HOLD_HOURS * HOUR, start - LAPSE_BEFORE_START_HOURS * HOUR);
  if (until - now.getTime() < MIN_ANSWER_MINUTES * 60_000) {
    return { error: "Waktu itu terlalu dekat untuk disetujui site lebih dulu. Hubungi site langsung." };
  }
  return new Date(until);
}

export interface HeldSpan {
  starts_at: string;
  ends_at: string;
  seats: number;
}

export interface UnitShape {
  exclusive_use: boolean;
  capacity: number;
}

/** Whether [from, to) is full: taken (exclusive) or at capacity (shared). */
export function isFull(unit: UnitShape, held: HeldSpan[], from: number, to: number): boolean {
  let seats = 0;
  for (const h of held) {
    if (Date.parse(h.starts_at) < to && Date.parse(h.ends_at) > from) {
      if (unit.exclusive_use) return true;
      seats += h.seats;
    }
  }
  return !unit.exclusive_use && seats >= unit.capacity;
}

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * The half-hour slots of one Jakarta day within opening hours (all day when
 * not set), each busy or free. Only the start time and a flag: never whose,
 * what, or how many seats are taken.
 */
export function halfHourSlots(
  unit: UnitShape, held: HeldSpan[], ymd: string, open: string | null, close: string | null,
): { time: string; busy: boolean }[] {
  const first = open && close ? toMin(open) : 0;
  const last = open && close ? toMin(close) : 24 * 60;
  const out: { time: string; busy: boolean }[] = [];
  for (let m = first - (first % 30); m + 30 <= last; m += 30) {
    const from = Date.parse(`${ymd}T${pad(Math.floor(m / 60))}:${pad(m % 60)}:00+07:00`);
    out.push({ time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, busy: isFull(unit, held, from, from + 30 * 60_000) });
  }
  return out;
}

/** Whole Jakarta days from `first`, `count` of them, each busy or free. */
export function dayFlags(unit: UnitShape, held: HeldSpan[], first: string, count: number): { date: string; busy: boolean }[] {
  const out: { date: string; busy: boolean }[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(`${first}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const ymd = d.toISOString().slice(0, 10);
    const from = Date.parse(`${ymd}T00:00:00+07:00`);
    out.push({ date: ymd, busy: isFull(unit, held, from, from + 24 * HOUR) });
  }
  return out;
}

/** Units the public may book: let by the hour or by the day, open to anyone. */
export const bookableOnline = (u: { letting_mode: string; requires_membership?: boolean | null }) =>
  (u.letting_mode === "hourly" || u.letting_mode === "daily") && !u.requires_membership;

/** At most this many bookings awaiting approval per person per site. */
export const MAX_AWAITING_PER_PERSON = 3;
