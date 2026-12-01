"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelSiteReservation } from "@/lib/actions/site-booking-actions";

/** Cancels a front-office booking. The server re-checks every rule. */
export function CancelBooking({ reservationId, label }: { reservationId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onCancel() {
    if (!confirm(`Batalkan booking ${label}?\n\nUnitnya langsung bisa dipesan orang lain.`)) return;
    setBusy(true); setError("");
    const res = await cancelSiteReservation(reservationId);
    setBusy(false);
    if (!("success" in res) || !res.success) {
      setError(("error" in res && res.error) || "Gagal membatalkan.");
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        onClick={onCancel}
        disabled={busy}
        className="px-4 py-2 rounded-lg border border-[#e2b3ab] text-sm text-[#8c3a2c] bg-white hover:bg-[#fbeeec] disabled:opacity-60 whitespace-nowrap"
      >
        {busy ? "Membatalkan…" : "Batalkan booking"}
      </button>
      {error && (
        <p className="mt-2 text-sm text-[#8c3a2c] bg-[#fbeeec] border border-[#e2b3ab] rounded px-3 py-2">{error}</p>
      )}
    </div>
  );
}
