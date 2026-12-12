"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setGuestForm } from "@/lib/actions/guest-form-actions";

const whiteBtn =
  "inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-4 py-2.5 text-sm font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";

/**
 * "Buka formulir tamu lewat QR" (owner, 12 Dec 2026): the guest QR form,
 * opened at the desk. Pressing it makes the form and opens it when it is not
 * yet (setGuestForm "open", the same as the Guests page), then shows the QR
 * on screen for the guest to scan — or the link, to fill on the desk's own
 * screen. What they send lands on the guest list and in the booking form's
 * guest picker ("Muat ulang daftar tamu").
 *
 * Renders inside the counter's flex-wrap row: the button in line, the panel
 * on a line of its own below.
 */
export function GuestQrDesk({ siteId, siteSlug, url, svg, formOpen }: {
  siteId: string;
  siteSlug: string;
  url: string | null;
  svg: string | null;
  /** sites.guest_form_open. */
  formOpen: boolean;
}) {
  const router = useRouter();
  const [shown, setShown] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function open() {
    setError("");
    if (url && formOpen) { setShown(true); return; }
    start(async () => {
      const res = await setGuestForm(siteId, "open");
      if (!("success" in res)) { setError(res.error); return; }
      setShown(true);
      router.refresh();
    });
  }

  return (
    <>
      {!shown && (
        <button type="button" className={whiteBtn} onClick={open} disabled={pending} data-front-office-guest-qr>
          <span aria-hidden className="material-symbols-outlined text-base">qr_code_2</span>
          {pending ? "Membuka…" : "Buka formulir tamu lewat QR"}
        </button>
      )}
      {error && <p role="alert" className="basis-full text-sm text-red-700">{error}</p>}

      {shown && (
        <div className="basis-full mt-2 border border-line rounded-2xl p-5 bg-cream-2" data-front-office-guest-qr-panel>
          {!url || !svg || !formOpen ? (
            <p className="text-sm text-ink-3">Menyiapkan formulir…</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)] gap-6">
              <div className="text-center">
                <div className="mx-auto w-52 h-52 p-3 bg-white border border-line rounded-2xl [&>svg]:w-full [&>svg]:h-full"
                  role="img" aria-label={`Kode QR ke ${url}`} data-guest-qr
                  dangerouslySetInnerHTML={{ __html: svg }} />
                <p className="mt-2 text-xs text-ink-3 break-all" data-guest-form-url>{url}</p>
              </div>
              <div className="min-w-0">
                <h4 className="text-base font-bold text-ink mb-2">Formulir pendaftaran tamu</h4>
                <ol className="text-sm text-ink-2 list-decimal pl-5 space-y-1 mb-4">
                  <li>Minta tamu memindai kode QR dengan ponselnya — atau buka formulirnya di layar ini.</li>
                  <li>Ia mengisi nama lengkap dan email (wajib), lalu data lain bila mau, dan mengirim.</li>
                  <li>Datanya langsung masuk ke daftar tamu. Di form booking, tekan &ldquo;Muat ulang daftar tamu&rdquo; untuk memilihnya.</li>
                </ol>
                <div className="flex flex-wrap gap-2">
                  <a href={url} target="_blank" rel="noopener noreferrer" className={whiteBtn} data-guest-form-open-tab>
                    <span aria-hidden className="material-symbols-outlined text-base">open_in_new</span>
                    Buka formulir di tab baru
                  </a>
                  <Link href={`/site/${siteSlug}/tamu/qr`} className={whiteBtn}>Cetak poster QR</Link>
                  <button type="button" className={whiteBtn} onClick={() => setShown(false)}>Sembunyikan QR</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
