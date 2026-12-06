"use client";

import { useState } from "react";
import { setFolioStatementAuto } from "@/lib/actions/statement-actions";

/** The monthly statement email for this site, on or off (20261207100000). site.billing. */
export function AutoStatementToggle({ siteId, initial }: { siteId: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle(next: boolean) {
    // Shown at once; put back if the save fails.
    setOn(next); setBusy(true); setError("");
    const res = await setFolioStatementAuto(siteId, next);
    setBusy(false);
    if ("error" in res) { setOn(!next); setError(res.error ?? "Gagal menyimpan."); }
  }

  return (
    <div className="bg-white border border-line rounded-2xl shadow-card px-5 py-4 mb-6" data-panel="auto-statement">
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => toggle(e.target.checked)}
          className="accent-brand mt-1" name="folio_statement_auto" />
        <span>
          <span className="block text-sm font-semibold text-ink">Kirim tagihan dan pengingat otomatis (email & Telegram)</span>
          <span className="block text-xs text-ink-3">
            Tiap awal bulan (tgl 1–7), setiap folio yang masih terutang dikirimi tagihannya (bulan lalu sampai hari ini) ke email
            member, atau email PIC untuk team; tgl 15–21 yang masih terutang dikirimi pengingat. Member yang menghubungkan
            Telegram juga menerimanya dari bot. Sekali per folio per bulan per kanal. Kirim manual ada di halaman
            tagihan tiap folio.
          </span>
        </span>
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
