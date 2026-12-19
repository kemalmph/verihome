"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { bookFromMarketplace, quoteMarketplaceBooking, type MarketplaceQuote } from "@/lib/actions/marketplace-booking-actions";
import { t, type Lang } from "@/lib/i18n/strings";

const inputCls =
  "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";
const labelCls = "block text-sm font-medium text-ink mb-1";
const idr = (n: number) => `Rp${new Intl.NumberFormat("id-ID").format(n)}`;

type Unit = { id: string; name: string; letting_mode: string; price: number };
type Slot = { time: string; busy: boolean };
type Day = { date: string; busy: boolean };

/** Half-hour steps in opening hours (all day when not set). */
function steps(open: string | null, close: string | null): string[] {
  const m = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
  const a = open && close ? m(open) : 0;
  const b = open && close ? m(close) : 24 * 60;
  const out: string[] = [];
  for (let x = a - (a % 30); x <= b; x += 30) out.push(`${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`);
  return out;
}

/**
 * Direct booking on the storefront (Tahap 3, owner 19 Dec 2026): a unit let
 * by the hour or the day. Shows when it is free — busy or free, nothing
 * else — quotes the price, and books it for a signed-in person with a
 * confirmed email (K5). The booking waits for the site's approval (K4). No
 * online payment here.
 */
export function BookingForm({
  slug, lang, units, initialUnit, signedIn, loginHref, today, open, close,
}: {
  slug: string;
  lang: Lang;
  units: Unit[];
  initialUnit: string;
  signedIn: boolean;
  loginHref: string;
  today: string;
  open: string | null;
  close: string | null;
}) {
  const [unitId, setUnitId] = useState(units.some((u) => u.id === initialUnit) ? initialUnit : units[0]?.id ?? "");
  const unit = units.find((u) => u.id === unitId);
  const hourly = unit?.letting_mode === "hourly";
  const [date, setDate] = useState(today);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [days, setDays] = useState<Day[] | null>(null);
  const [quote, setQuote] = useState<MarketplaceQuote | null>(null);
  const [done, setDone] = useState<MarketplaceQuote | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const day = hourly ? date : startDate;
  useEffect(() => {
    if (!unitId || !day) return;
    let live = true;
    const qs = hourly ? `unit=${unitId}&date=${day}` : `unit=${unitId}&from=${day}&days=14`;
    fetch(`/api/p/${slug}/availability?${qs}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!live) return;
        if (hourly) { setSlots(j?.slots ?? []); setDays(null); } else { setDays(j?.days ?? []); setSlots(null); }
      })
      .catch(() => { if (live) { setSlots(null); setDays(null); } });
    return () => { live = false; };
  }, [slug, unitId, hourly, day]);

  function form(): FormData {
    const fd = new FormData();
    fd.set("unit_id", unitId);
    if (hourly) { fd.set("date", date); fd.set("start_time", from); fd.set("end_time", to); }
    else { fd.set("start_date", startDate); fd.set("end_date", endDate); }
    if (notes.trim()) fd.set("notes", notes);
    return fd;
  }
  const reset = () => { setQuote(null); setError(""); };

  async function onQuote() {
    setError(""); setBusy(true);
    const res = await quoteMarketplaceBooking(slug, form());
    setBusy(false);
    if ("error" in res) { setQuote(null); setError(res.error); return; }
    setQuote(res);
  }
  async function onBook() {
    setError(""); setBusy(true);
    const res = await bookFromMarketplace(slug, form());
    setBusy(false);
    if ("error" in res) { setError(res.error); return; }
    setDone(res);
  }

  if (done) {
    const until = done.expiresAt
      ? new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }).format(new Date(done.expiresAt))
      : "";
    return (
      <div className="rounded-2xl border border-brand-light bg-brand-soft px-5 py-4 text-sm text-ink" role="status" data-booking-done={done.code ?? ""}>
        <p>{t("p.book.done", lang).replace("{code}", done.code ?? "").replace("{until}", until)}</p>
        <Link href="/account/bookings" className="mt-3 inline-flex px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong">
          {t("p.book.myBookings", lang)}
        </Link>
      </div>
    );
  }

  const times = steps(open, close);
  return (
    <div className="bg-white rounded-[19px] border border-line shadow-card p-6" data-booking-form>
      <p className="text-sm text-ink-3 mb-5">{t("p.book.intro", lang)}</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="bk-unit">{t("p.book.unit", lang)}</label>
          <select id="bk-unit" className={inputCls} value={unitId} onChange={(e) => { setUnitId(e.target.value); reset(); }} data-booking-unit>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} · {idr(u.price)} / {t(u.letting_mode === "hourly" ? "p.perHour" : "p.perDay", lang)}
              </option>
            ))}
          </select>
        </div>

        {hourly ? (
          <>
            <div className="md:col-span-2">
              <label className={labelCls} htmlFor="bk-date">{t("p.book.date", lang)}</label>
              <input id="bk-date" type="date" className={inputCls} min={today} value={date} onChange={(e) => { setDate(e.target.value); reset(); }} />
            </div>
            <div>
              <label className={labelCls} htmlFor="bk-from">{t("p.book.from", lang)}</label>
              <select id="bk-from" className={inputCls} value={from} onChange={(e) => { setFrom(e.target.value); reset(); }}>
                <option value="">—</option>
                {times.slice(0, -1).map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="bk-to">{t("p.book.to", lang)}</label>
              <select id="bk-to" className={inputCls} value={to} onChange={(e) => { setTo(e.target.value); reset(); }}>
                <option value="">—</option>
                {times.slice(1).filter((v) => !from || v > from).map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
          </>
        ) : (
          <>
            <div>
              <label className={labelCls} htmlFor="bk-start">{t("p.book.startDate", lang)}</label>
              <input id="bk-start" type="date" className={inputCls} min={today} value={startDate}
                onChange={(e) => { setStartDate(e.target.value); if (endDate < e.target.value) setEndDate(e.target.value); reset(); }} />
            </div>
            <div>
              <label className={labelCls} htmlFor="bk-end">{t("p.book.endDate", lang)}</label>
              <input id="bk-end" type="date" className={inputCls} min={startDate} value={endDate} onChange={(e) => { setEndDate(e.target.value); reset(); }} />
            </div>
          </>
        )}
      </div>

      <div className="mt-5" data-booking-availability>
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-3 mb-2">{t("p.book.availability", lang)}</p>
        {hourly && slots && (
          <ul className="flex flex-wrap gap-1.5">
            {slots.map((s) => (
              <li key={s.time} data-slot={s.time} data-busy={s.busy ? "1" : "0"}
                className={`text-xs tabular-nums px-2 py-1 rounded-full border ${s.busy ? "bg-canvas border-line text-ink-3 line-through" : "bg-brand-soft border-brand-light text-brand-ink"}`}>
                {s.time}
              </li>
            ))}
          </ul>
        )}
        {!hourly && days && (
          <ul className="flex flex-wrap gap-1.5">
            {days.map((d) => (
              <li key={d.date} data-day={d.date} data-busy={d.busy ? "1" : "0"}
                className={`text-xs tabular-nums px-2 py-1 rounded-full border ${d.busy ? "bg-canvas border-line text-ink-3 line-through" : "bg-brand-soft border-brand-light text-brand-ink"}`}>
                {d.date.slice(8, 10)}/{d.date.slice(5, 7)}
              </li>
            ))}
          </ul>
        )}
        {((hourly && !slots) || (!hourly && !days)) && <p className="text-xs text-ink-3">{t("p.book.loading", lang)}</p>}
        <p className="mt-2 text-xs text-ink-3">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-brand-soft border border-brand-light align-middle" /> {t("p.book.free", lang)}
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-canvas border border-line align-middle ml-3" /> {t("p.book.busy", lang)}
        </p>
      </div>

      <div className="mt-5">
        <label className={labelCls} htmlFor="bk-notes">{t("p.book.notes", lang)}</label>
        <textarea id="bk-notes" rows={2} maxLength={500} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      {error && <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert" data-booking-error>{error}</p>}

      {quote && (
        <p className="mt-4 text-sm text-ink" data-booking-quote={quote.total}>
          {t("p.book.total", lang)}: <strong className="tabular-nums">{idr(quote.total)}</strong>
          <span className="text-ink-3"> ({quote.length} × {idr(quote.rate)})</span>
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-2 items-center">
        <button type="button" onClick={onQuote} disabled={busy || !unitId}
          className="px-5 py-2.5 rounded-full border border-line-strong bg-white text-sm font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50" data-booking-check>
          {t("p.book.check", lang)}
        </button>
        {signedIn ? (
          <button type="button" onClick={onBook} disabled={busy || !quote}
            className="px-5 py-2.5 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong disabled:opacity-50" data-booking-submit>
            {busy ? t("p.book.sending", lang) : t("p.book.submit", lang)}
          </button>
        ) : (
          <Link href={loginHref} className="px-5 py-2.5 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong" data-booking-login>
            {t("p.book.loginCta", lang)}
          </Link>
        )}
      </div>
      {!signedIn && <p className="mt-3 text-xs text-ink-3">{t("p.book.login", lang)}</p>}
    </div>
  );
}
