"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { bookMyUnit, cancelMyBooking, quoteMyBooking } from "@/lib/actions/member-booking-actions";
import type { BookableUnit } from "@/lib/member/booking-read";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { useT } from "@/lib/i18n/LocaleProvider";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

type Quote = Extract<Awaited<ReturnType<typeof quoteMyBooking>>, { success: true }>;

/** Half-hour steps between two HH:MM, both included. */
function steps(open: string | null, close: string | null): string[] {
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const a = open && close ? Math.ceil(toMin(open) / 30) * 30 : 0;
  const b = open && close ? Math.floor(toMin(close) / 30) * 30 : 24 * 60;
  const out: string[] = [];
  for (let m = a; m <= b; m += 30) out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  return out;
}

/**
 * The member's booking form (phase 5). Everything is checked and priced on
 * the server (quoteMyBooking, bookMyUnit); the form only collects the unit
 * and the time. Changing anything drops the price shown, so what is booked is
 * always what was last priced.
 */
export function MemberBookingForm({ siteId, units, ownerSite, today, lastDay, open, close }: {
  siteId: string;
  units: BookableUnit[];
  ownerSite: boolean;
  today: string;
  lastDay: string;
  open: string | null;
  close: string | null;
}) {
  const t = useT();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [unitId, setUnitId] = useState(units[0]?.id ?? "");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [done, setDone] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "quote" | "book">("");
  const unit = units.find((u) => u.id === unitId) ?? null;
  const times = useMemo(() => steps(open, close), [open, close]);

  const reset = () => { setQuote(null); setError(""); setDone(null); };

  async function run(kind: "quote" | "book") {
    if (!formRef.current) return;
    setError(""); setBusy(kind);
    const fd = new FormData(formRef.current);
    const res = kind === "quote" ? await quoteMyBooking(siteId, fd) : await bookMyUnit(siteId, fd);
    setBusy("");
    if ("error" in res) { setError(res.error); setQuote(null); return; }
    if (kind === "quote") { setQuote(res); return; }
    setQuote(null); setDone(res);
    formRef.current.reset();
    setUnitId(units[0]?.id ?? "");
    startTransition(() => router.refresh());
  }

  if (!units.length) return <p className="text-sm text-ink-3" data-member-book-none>{t("member.book.none")}</p>;

  const unitsWord = (q: Quote) => q.passLabel === "days" ? t("member.book.unitsDays") : t("member.book.unitsHours");

  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); run(quote ? "book" : "quote"); }} onChange={reset}
      className="space-y-4" data-member-book-form>
      {ownerSite && <p className="text-sm text-ink-3 rounded-2xl bg-canvas px-4 py-3" data-member-book-owner-note>{t("member.book.ownerSite")}</p>}

      <label className="block">
        <span className={flow.label}>{t("member.book.unit")}</span>
        <select name="unit_id" value={unitId} onChange={(e) => setUnitId(e.target.value)} className={flow.field} data-member-book-unit>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} · {rupiah(u.price)}{u.mode === "daily" ? t("member.book.perDay") : t("member.book.perHour")}
              {u.membersOnly ? ` · ${t("member.book.membersOnly")}` : ""}
            </option>
          ))}
        </select>
        {unit?.pass && (
          <span className="block text-xs text-ink-3 mt-1">
            {unit.pass === "days" ? t("member.book.passDays") : t("member.book.passHours")}
          </span>
        )}
      </label>

      {unit?.mode === "hourly" ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" key={`h-${unit.id}`}>
          <label className="block">
            <span className={flow.label}>{t("member.book.date")}</span>
            <input type="date" name="date" min={today} max={lastDay} defaultValue={today} required className={flow.field} />
          </label>
          <label className="block">
            <span className={flow.label}>{t("member.book.from")}</span>
            <select name="start_time" defaultValue={times[0]} className={flow.field}>
              {times.slice(0, -1).map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={flow.label}>{t("member.book.to")}</span>
            <select name="end_time" defaultValue={times[2] ?? times[times.length - 1]} className={flow.field}>
              {times.slice(1).map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
        </div>
      ) : unit ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" key={`d-${unit.id}`}>
          <label className="block">
            <span className={flow.label}>{t("member.book.startDate")}</span>
            <input type="date" name="start_date" min={today} max={lastDay} defaultValue={today} required className={flow.field} />
          </label>
          <label className="block">
            <span className={flow.label}>{t("member.book.endDate")}</span>
            <input type="date" name="end_date" min={today} defaultValue={today} className={flow.field} />
          </label>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block">
          <span className={flow.label}>{t("member.book.voucher")}</span>
          <input name="voucher_code" autoComplete="off" className={`${flow.field} uppercase`} />
        </label>
        <label className="block">
          <span className={flow.label}>{t("member.book.notes")}</span>
          <input name="notes" maxLength={500} className={flow.field} />
        </label>
      </div>

      {quote && (
        <dl className="rounded-2xl border border-line bg-canvas px-4 py-3 text-sm space-y-1" data-member-book-quote>
          <div className="flex justify-between"><dt className="text-ink-3">{t("member.book.gross")}</dt><dd className="text-ink">{rupiah(quote.gross)}</dd></div>
          {quote.passUnits > 0 && (
            <div className="flex justify-between"><dt className="text-ink-3">{t("member.book.pass")} ({quote.passUnits.toLocaleString("id-ID")} {unitsWord(quote)})</dt>
              <dd className="text-ink">−{rupiah(quote.gross - (quote.net + quote.discount))}</dd></div>
          )}
          {quote.discount > 0 && (
            <div className="flex justify-between"><dt className="text-ink-3">{quote.discountNote ?? t("member.book.discount")}</dt><dd className="text-ink">−{rupiah(quote.discount)}</dd></div>
          )}
          <div className="flex justify-between font-semibold border-t border-line pt-1"><dt className="text-ink">{t("member.book.net")}</dt><dd className="text-ink">{rupiah(quote.net)}</dd></div>
          <p className="text-xs text-ink-3 pt-1">{quote.net > 0 ? t("member.book.onFolio") : t("member.book.free")}</p>
        </dl>
      )}

      {error && <p role="alert" className={flow.error} data-member-book-error>{error}</p>}
      {done && (
        <p role="status" className="rounded-2xl bg-success-soft text-success-ink px-4 py-3 text-sm font-semibold" data-member-book-done>
          {t("member.book.done")}: {done.code} · {done.net > 0 ? `${rupiah(done.net)} — ${t("member.book.onFolio")}` : t("member.book.free")}
        </p>
      )}

      <button type="submit" disabled={!!busy} className={pill.primary} data-member-book-submit={quote ? "book" : "quote"}>
        {busy === "quote" ? t("member.book.checking") : busy === "book" ? t("member.book.booking") : quote ? t("member.book.confirm") : t("member.book.check")}
      </button>
    </form>
  );
}

/** Cancel one of the member's own bookings, after a confirm. */
export function CancelMyBookingButton({ siteId, code }: { siteId: string; code: string }) {
  const t = useT();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" disabled={busy} data-member-book-cancel={code}
        className="text-sm font-semibold text-ink-2 underline hover:text-ink disabled:opacity-50"
        onClick={async () => {
          if (!window.confirm(t("member.book.cancelAsk"))) return;
          setBusy(true); setError("");
          const res = await cancelMyBooking(siteId, code);
          setBusy(false);
          if ("error" in res) { setError(res.error); return; }
          startTransition(() => router.refresh());
        }}>
        {t("member.book.cancel")}
      </button>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
