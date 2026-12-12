"use client";

import { useState } from "react";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { GuestFields } from "@/components/forms/GuestFields";
import { initials } from "@/lib/coworking/initials";
import { submitGuestForm } from "@/lib/actions/guest-form-actions";
import type { FormField } from "@/lib/coworking/member-forms";
import { ExtraFields } from "./ExtraFields";

/**
 * The guest form a visitor fills on their phone after scanning the desk's QR
 * code (owner, 11 Dec 2026): the site's logo and name, then the guest
 * fields — full name and email required. Sent, it thanks them and tells them
 * to go back to the desk.
 */
export function GuestSignupCard({ token, siteName, open, logoUrl, headerUrl, title = null, intro = null, fields = [], preview = false }: {
  token: string; siteName: string; open: boolean; logoUrl: string | null; headerUrl: string | null;
  /** The form's own settings (20261228090000); a null title shows "Data tamu". */
  title?: string | null; intro?: string | null; fields?: FormField[];
  /** The builder's preview: can be tried, sends nothing. */
  preview?: boolean;
}) {
  return (
    <section className="bg-white rounded-3xl border border-line shadow-card overflow-hidden">
      {headerUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
        <img src={headerUrl} alt={`Foto ${siteName}`} className="w-full h-40 md:h-52 object-cover" data-site-header />
      )}
      <div className="p-6 md:p-8">
        <div className="text-center">
          <div className={`mx-auto mb-3 w-20 h-20 rounded-full bg-white border-4 border-white shadow-card overflow-hidden flex items-center justify-center ${headerUrl ? "-mt-16 relative" : ""}`}>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
              <img src={logoUrl} alt={`Logo ${siteName}`} className="w-full h-full object-contain" data-site-logo />
            ) : (
              <span aria-hidden className="w-full h-full rounded-full bg-brand text-white text-2xl font-extrabold tracking-[-0.04em] flex items-center justify-center">
                {initials(siteName)}
              </span>
            )}
          </div>
          <p className="text-[26px] md:text-[30px] leading-[1.1] font-extrabold tracking-[-0.035em] text-ink">{siteName}</p>
          <h1 className="text-lg font-bold tracking-[-0.02em] text-ink-2 mt-1">{title || "Data tamu"}</h1>
        </div>
        <GuestSignupBody token={token} open={open} intro={intro} fields={fields} preview={preview} />
      </div>
    </section>
  );
}

/**
 * The guest form itself, without the site's head: on its own card above, or
 * as the Tamu tab of the member signup card (SignupCard, owner 12 Dec 2026).
 */
export function GuestSignupBody({ token, open, intro = null, fields = [], preview = false }: {
  token: string; open: boolean;
  /** Text above the fields, and the form's extra questions (20261228090000). */
  intro?: string | null; fields?: FormField[];
  preview?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (preview) { setError("Ini pratinjau — tidak ada yang terkirim."); return; }
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    const res = await submitGuestForm(token, fd);
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal mengirim."); return; }
    setSent(String(fd.get("nickname") || fd.get("full_name") || ""));
  }

  return (
    <>
    {!open ? (
      <p className="mt-6 rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink-2" data-guest-form-closed>
        Formulir ini sedang ditutup. Silakan sampaikan data Anda kepada petugas.
      </p>
    ) : sent !== null ? (
      <div className="mt-6 rounded-2xl border border-line bg-canvas px-5 py-5 text-center" data-guest-form-sent>
        <p className="text-lg font-bold text-ink">Terima kasih{sent ? `, ${sent}` : ""}!</p>
        <p className="text-sm text-ink-2 mt-1">Data Anda sudah kami terima. Silakan kembali ke petugas untuk melanjutkan.</p>
      </div>
    ) : (
      <form onSubmit={onSubmit} className="mt-6 grid grid-cols-1 gap-4" data-guest-form>
        <p className="text-sm text-ink-2 text-center -mt-2 whitespace-pre-line">
          {intro || "Isi data Anda agar petugas bisa mencatat kunjungan dan booking Anda."} Nama lengkap dan email wajib.
        </p>
        <GuestFields inputCls={flow.field} labelCls={flow.label} />
        <ExtraFields fields={fields} />
        {/* Honeypot: hidden from people, filled by simple bots. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        {error && <p className={flow.error}>{error}</p>}
        <button type="submit" disabled={busy} className={`${pill.primary} w-full justify-center disabled:opacity-60`}>
          {busy ? "Mengirim…" : "Kirim"}
        </button>
      </form>
    )}
    </>
  );
}
