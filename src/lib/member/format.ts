import type { Lang } from "@/lib/i18n/strings";

/** Dates and times on member pages: always Jakarta wall-clock, in the reader's language. */

const locale = (lang: Lang) => (lang === "en" ? "en-GB" : "id-ID");

/** "7 Desember 2026" from a YYYY-MM-DD date. */
export const fmtDay = (ymd: string, lang: Lang) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString(locale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "Sen, 8 Des · 18.00–21.00" for an event; the end date is added when it differs. */
export function fmtEventWhen(startsAt: string, endsAt: string, lang: Lang): string {
  const opt = { timeZone: "Asia/Jakarta" } as const;
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const day = (d: Date) => d.toLocaleDateString(locale(lang), { ...opt, weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const time = (d: Date) => d.toLocaleTimeString(locale(lang), { ...opt, hour: "2-digit", minute: "2-digit" });
  return day(s) === day(e)
    ? `${day(s)} · ${time(s)}–${time(e)}`
    : `${day(s)} ${time(s)} – ${day(e)} ${time(e)}`;
}

/** Day of month and short month, for the date tile beside an event. */
export function eventTile(startsAt: string, lang: Lang) {
  const d = new Date(startsAt);
  const opt = { timeZone: "Asia/Jakarta" } as const;
  return {
    day: d.toLocaleDateString(locale(lang), { ...opt, day: "numeric" }),
    month: d.toLocaleDateString(locale(lang), { ...opt, month: "short" }),
  };
}
