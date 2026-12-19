"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { approveMarketplaceBooking, rejectMarketplaceBooking } from "@/lib/actions/marketplace-booking-actions";
import { pill } from "@/components/brand/styles";

/**
 * Approve or reject a marketplace booking (Tahap 3, K4). Reject needs a
 * reason: the guest reads it in their email. The server re-checks the
 * permission (site.reservations) and that the booking is still waiting.
 */
export function MarketplaceApproval({ reservationId, code }: { reservationId: string; code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  async function run(fn: () => Promise<{ success?: true; error?: string } | { error: string }>) {
    setBusy(true); setError("");
    const res = await fn();
    setBusy(false);
    if (!("success" in res) || !res.success) { setError(("error" in res && res.error) || "Gagal."); return; }
    setRejecting(false);
    router.refresh();
  }

  return (
    <div data-approval={code}>
      {!rejecting ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className={pill.primarySm} data-approve
            onClick={() => run(() => approveMarketplaceBooking(reservationId))}>
            {busy ? "Menyimpan…" : "Setujui"}
          </button>
          <button type="button" disabled={busy} data-reject-open
            className="px-4 py-2 rounded-full border border-red-200 text-sm font-semibold text-red-700 bg-white hover:bg-red-50 disabled:opacity-60"
            onClick={() => setRejecting(true)}>
            Tolak
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-ink" htmlFor={`rj-${code}`}>Alasan penolakan (dibaca tamu)</label>
          <textarea id={`rj-${code}`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
            className="w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand" />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !reason.trim()} data-reject
              className="px-4 py-2 rounded-full bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-60"
              onClick={() => run(() => rejectMarketplaceBooking(reservationId, reason))}>
              {busy ? "Menyimpan…" : "Tolak booking"}
            </button>
            <button type="button" disabled={busy} onClick={() => setRejecting(false)}
              className="px-4 py-2 rounded-full border border-line-strong text-sm font-semibold text-ink-2 bg-white hover:bg-canvas">
              Batal
            </button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2" role="alert">{error}</p>}
    </div>
  );
}
