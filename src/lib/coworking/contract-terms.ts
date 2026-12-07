/**
 * A contract's months and instalments, worked out from its dates.
 *
 * Dates are Jakarta calendar days ("YYYY-MM-DD"), the last day included —
 * the way a contract is written ("16-11-2026 sampai dengan 15-01-2027" is
 * two months). Months are anchored to the first day, like
 * generate_reservation_periods: a contract starting on the 31st steps to the
 * last day of a shorter month, always computed from the anchor. A final part
 * month counts by its days.
 *
 * Pure functions; the server action and the form both use them, so the
 * suggested total the form shows is the one the action would compute.
 */

const DAY = 86_400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(`${s}T00:00:00Z`);

/** The anchor plus k months, the day clamped to the month's length. */
export function addMonths(start: string, k: number): string {
  const d = parse(start);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + k, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return ymd(new Date(Date.UTC(y, m, Math.min(day, last))));
}

export const nextDay = (s: string) => ymd(new Date(parse(s).getTime() + DAY));

/** Whole contract months, then the remainder as a fraction of the next month. */
export function contractMonths(start: string, endInclusive: string): { whole: number; fraction: number; months: number } {
  const end = nextDay(endInclusive);
  let whole = 0;
  while (addMonths(start, whole + 1) <= end) whole++;
  const from = addMonths(start, whole);
  const restDays = (parse(end).getTime() - parse(from).getTime()) / DAY;
  const monthDays = (parse(addMonths(start, whole + 1)).getTime() - parse(from).getTime()) / DAY;
  const fraction = restDays > 0 ? restDays / monthDays : 0;
  return { whole, fraction, months: whole + fraction };
}

/** Rate × months, whole rupiah. */
export function contractValue(rate: number, start: string, endInclusive: string): number {
  return Math.round(rate * contractMonths(start, endInclusive).months);
}

export type InstalmentScheme = "upfront" | "monthly" | "none";

/**
 * The instalments (termin) for a scheme:
 *   upfront  one, the whole value, due on the first day;
 *   monthly  one per contract month, due on the first day of each, the
 *            rate each and the last one whatever is left (so they always
 *            sum to the value, a part month included);
 *   none     none — payments are recorded as they come.
 */
export function buildInstalments(
  scheme: InstalmentScheme, start: string, endInclusive: string, rate: number, total: number,
): { due_date: string; amount: number }[] {
  if (total <= 0 || scheme === "none") return [];
  if (scheme === "upfront") return [{ due_date: start, amount: total }];
  const { whole, fraction } = contractMonths(start, endInclusive);
  const n = Math.max(1, whole + (fraction > 0 ? 1 : 0));
  const out: { due_date: string; amount: number }[] = [];
  let left = total;
  for (let k = 0; k < n; k++) {
    const amount = k === n - 1 ? left : Math.min(left, Math.round(rate));
    if (amount <= 0) break;
    out.push({ due_date: addMonths(start, k), amount });
    left -= amount;
  }
  if (left > 0 && out.length) out[out.length - 1].amount += left;
  return out;
}
