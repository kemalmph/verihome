/**
 * The dates of a membership term, for the server (renewals) and the browser
 * (the sale form fills in its end date). No server-only imports.
 *
 * Anchored to the start, like generate_membership_periods: a term starting
 * 31 January runs to 27 February (one month later, clamped to 28 February,
 * less a day), so it ends the day before the same date a period later.
 */

const f = (d: Date) => d.toISOString().slice(0, 10);

/** The last day of one period (`daily`, `weekly`, `monthly` or `yearly`) starting on `starts_on`. */
export function termEnd(starts_on: string, period: string): string {
  // A Day Pass covers the day it starts.
  if (period === "daily") return starts_on;
  const start = new Date(`${starts_on}T00:00:00Z`);
  if (period === "weekly") {
    start.setUTCDate(start.getUTCDate() + 6);
    return f(start);
  }
  const months = period === "yearly" ? 12 : 1;
  const day = start.getUTCDate();
  const end = new Date(start);
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  const lastOfMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastOfMonth));
  end.setUTCDate(end.getUTCDate() - 1);
  return f(end);
}

/** The day after `prevEnd`, and the last day of a term of one period starting then. */
export function nextTerm(prevEnd: string, period: string): { starts_on: string; ends_on: string } {
  const start = new Date(`${prevEnd}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + 1);
  const starts_on = f(start);
  return { starts_on, ends_on: termEnd(starts_on, period) };
}
