"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { markReservationPaid } from "@/lib/actions/site-booking-actions";
import { PaymentMethodSelect } from "@/components/forms/PaymentMethodSelect";
import { paymentMethodLabel } from "@/lib/coworking/payment-methods";

/**
 * Records full payment for a front-office booking. Posts to the ledger, so it
 * asks first and names the amount; the server re-checks every rule.
 */
export function MarkPaid({ reservationId, label, amount, methods }: {
  reservationId: string; label: string; amount: string; methods: string[];
}) {
  const router = useRouter();
  const [method, setMethod] = useState(methods[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onPay() {
    if (!confirm(
      `Tandai ${label} lunas: terima sisa tagihan ${amount} (${paymentMethodLabel(method)}), dibayar hari ini?\n\n` +
      `Ini dicatat di buku besar sebagai uang masuk.`,
    )) return;
    setBusy(true); setError("");
    const res = await markReservationPaid(reservationId, method);
    setBusy(false);
    if (!("success" in res) || !res.success) {
      setError(("error" in res && res.error) || "Gagal mencatat pembayaran.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-start gap-2">
      <PaymentMethodSelect methods={methods} value={method} onChange={setMethod} label={null} className="w-40" />
      <button
        type="button"
        onClick={onPay}
        disabled={busy}
        className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60 whitespace-nowrap"
      >
        {busy ? "Menyimpan…" : "Tandai lunas"}
      </button>
      {error && (
        <p className="mt-2 max-w-xs text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>
      )}
    </div>
  );
}
