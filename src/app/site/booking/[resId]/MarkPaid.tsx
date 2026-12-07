"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { markReservationPaid } from "@/lib/actions/site-booking-actions";
import { PaymentChannelSelect } from "@/components/forms/PaymentChannelSelect";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";

/**
 * Records full payment for a front-office booking. Posts to the ledger, so it
 * asks first and names the amount; the server re-checks every rule.
 */
export function MarkPaid({ reservationId, label, amount, channels }: {
  reservationId: string; label: string; amount: string; channels: PaymentChannelOption[];
}) {
  const router = useRouter();
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const channelLabel = channels.find((c) => c.id === channelId)?.label ?? "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onPay() {
    if (!confirm(
      `Tandai ${label} lunas: terima sisa tagihan ${amount} (${channelLabel}), dibayar hari ini?\n\n` +
      `Ini dicatat di buku besar sebagai uang masuk.`,
    )) return;
    setBusy(true); setError("");
    const res = await markReservationPaid(reservationId, channelId);
    setBusy(false);
    if (!("success" in res) || !res.success) {
      setError(("error" in res && res.error) || "Gagal mencatat pembayaran.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-start gap-2">
      <PaymentChannelSelect channels={channels} value={channelId} onChange={setChannelId} label={null} className="w-44" />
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
