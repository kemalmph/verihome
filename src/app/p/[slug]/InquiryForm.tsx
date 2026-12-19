"use client";

import { useState } from "react";
import { submitInquiry } from "@/lib/actions/inquiry-actions";
import { t, type Lang } from "@/lib/i18n/strings";

const inputCls =
  "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";
const labelCls = "block text-sm font-medium text-ink mb-1";

type Kind = "visit" | "quote" | "other";

/**
 * The storefront's request form (Tahap 2, owner 19 Dec 2026). No account
 * (K5): name, email, WhatsApp. "About" is one of the units or plans the page
 * shows, or nothing; a quote button on a card opens the page with it picked.
 * Says the same thing whatever the server found, so nobody learns from it
 * who is on the guest list.
 */
export function InquiryForm({
  slug, lang, options, initialAbout = "", initialKind = "visit", today,
}: {
  slug: string;
  lang: Lang;
  /** value "u:<id>" or "p:<id>". */
  options: { value: string; label: string }[];
  initialAbout?: string;
  initialKind?: Kind;
  today: string;
}) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [about, setAbout] = useState(options.some((o) => o.value === initialAbout) ? initialAbout : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const fd = new FormData(e.currentTarget);
    fd.delete("about");
    if (about.startsWith("u:")) fd.set("unit_id", about.slice(2));
    if (about.startsWith("p:")) fd.set("plan_id", about.slice(2));
    const res = await submitInquiry(slug, fd);
    setBusy(false);
    if ("error" in res) { setError(res.error); return; }
    setDone(true);
  }

  if (done) {
    return (
      <p className="rounded-2xl border border-brand-light bg-brand-soft px-5 py-4 text-sm text-ink" role="status" data-inquiry-done>
        {t("p.inq.done", lang)}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="bg-white rounded-[19px] border border-line shadow-card p-6" data-inquiry-form>
      <p className="text-sm text-ink-3 mb-5">{t("p.inq.intro", lang)}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <fieldset className="sm:col-span-2">
          <legend className={labelCls}>{t("p.inq.kind", lang)}</legend>
          <input type="hidden" name="kind" value={kind} />
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {(["visit", "quote", "other"] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} data-inquiry-kind={k}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold border ${kind === k ? "bg-brand-soft text-brand-ink border-brand-light" : "bg-white text-ink-2 border-line-strong"}`}>
                {t(`p.inq.${k}`, lang)}
              </button>
            ))}
          </div>
        </fieldset>
        {options.length > 0 && (
          <label className="block sm:col-span-2">
            <span className={labelCls}>{t("p.inq.about", lang)}</span>
            <select name="about" value={about} onChange={(e) => setAbout(e.target.value)} className={inputCls}>
              <option value="">{t("p.inq.aboutNone", lang)}</option>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        )}
        <label className="block sm:col-span-2">
          <span className={labelCls}>{t("p.inq.name", lang)}</span>
          <input name="full_name" required maxLength={200} autoComplete="name" className={inputCls} />
        </label>
        <label className="block">
          <span className={labelCls}>{t("p.inq.email", lang)}</span>
          <input name="email" type="email" required maxLength={320} autoComplete="email" className={inputCls} />
        </label>
        <label className="block">
          <span className={labelCls}>{t("p.inq.whatsapp", lang)}</span>
          <input name="whatsapp" type="tel" required maxLength={50} autoComplete="tel" placeholder="08…" className={inputCls} />
        </label>
        <label className="block sm:col-span-2">
          <span className={labelCls}>{t("p.inq.date", lang)}</span>
          <input name="preferred_date" type="date" min={today} className={`${inputCls} sm:max-w-60`} />
        </label>
        <label className="block sm:col-span-2">
          <span className={labelCls}>{t("p.inq.message", lang)}</span>
          <textarea name="message" rows={4} maxLength={2000} className={inputCls} />
        </label>
        {/* For bots only: a person never sees or fills this. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
        </div>
      </div>
      {error && <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">{error}</p>}
      <button type="submit" disabled={busy} data-inquiry-submit
        className="mt-5 px-5 py-2.5 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong disabled:opacity-60">
        {busy ? t("p.inq.sending", lang) : t("p.inq.send", lang)}
      </button>
    </form>
  );
}
