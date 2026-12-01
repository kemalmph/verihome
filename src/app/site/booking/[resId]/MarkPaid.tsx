"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { markReservationPaid } from "@/lib/actions/site-booking-actions";

/**
 * Records full payment for a front-office booking. Posts to the ledger, so it
 * asks first and names the amount; the server re-checks every rule.
 */
export function MarkPaid({ reservationId, label, amount }: { reservationId: string; label: string; amount: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onPay() {
    if (!confirm(
      `Tandai ${label} lunas sebesar ${amount}?\n\n` +
      `Ini dicatat di buku besar sebagai uang masuk. Setelah lunas, booking tidak ` +
      `bisa dibatalkan dari sini.`,
    )) return;
    setBusy(true); setError("");
    const res = await markReservationPaid(reservationId);
    setBusy(false);
    if (!("success" in res) || !res.success) {
      setError(("error" in res && res.error) || "Gagal mencatat pembayaran.");
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        onClick={onPay}
        disabled={busy}
        className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60 whitespace-nowrap"
      >
        {busy ? "Menyimpan…" : "Tandai lunas"}
      </button>
      {error && (
        <p className="mt-2 max-w-xs text-sm text-[#8c3a2c] bg-[#fbeeec] border border-[#e2b3ab] rounded px-3 py-2">{error}</p>
      )}
    </div>
  );
}
