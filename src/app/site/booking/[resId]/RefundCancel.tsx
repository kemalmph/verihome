"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelPaidReservation } from "@/lib/actions/site-booking-actions";

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const digits = (s: string) => Number(s.replace(/[^\d]/g, "") || "0");

/**
 * Cancels a paid booking and records the refund. Full refund by default;
 * anything less is kept as a cancellation fee and shown as such before saving.
 */
export function RefundCancel({ reservationId, label, total }: { reservationId: string; label: string; total: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(Math.round(total).toLocaleString("id-ID"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refund = digits(amount);
  const valid = refund >= 0 && refund <= total;
  const kept = valid ? total - refund : 0;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) { setError(`Jumlah dikembalikan maksimal ${rp(total)}.`); return; }
    if (!confirm(
      `Batalkan ${label} dan catat pengembalian ${rp(refund)}` +
      (kept > 0 ? `, biaya batal ${rp(kept)} ditahan` : "") +
      `?\n\nCatat setelah uangnya benar-benar dikembalikan. Ini tidak bisa diubah dari aplikasi.`,
    )) return;
    setBusy(true); setError("");
    const res = await cancelPaidReservation(reservationId, new FormData(e.currentTarget));
    setBusy(false);
    if (!("success" in res) || !res.success) {
      setError(("error" in res && res.error) || "Gagal membatalkan.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="px-4 py-2 rounded-lg border border-red-200 text-sm text-red-700 bg-white hover:bg-red-50 whitespace-nowrap"
      >
        Batalkan &amp; kembalikan dana
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="w-full max-w-md bg-white border border-red-200 rounded-2xl p-5 shadow-card">
      <h2 className="text-base font-semibold text-ink mb-1">Batalkan booking lunas</h2>
      <p className="text-sm text-ink-3 mb-4">
        Sudah dibayar {rp(total)}. Isi jumlah yang dikembalikan ke pemesan; sisanya
        dicatat sebagai biaya pembatalan.
      </p>

      <label className="block mb-3">
        <span className="block text-sm font-medium text-ink mb-1">Dikembalikan (IDR)</span>
        <input
          name="refund_amount"
          inputMode="numeric"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
        />
      </label>
      <label className="block mb-3">
        <span className="block text-sm font-medium text-ink mb-1">Alasan</span>
        <input
          name="reason"
          placeholder="mis. dibatalkan pemesan H-1"
          className="w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
        />
      </label>

      <p className={`text-sm ${valid ? "text-ink-2" : "text-red-700"}`}>
        {valid
          ? <>Dikembalikan <span className="font-semibold tabular-nums whitespace-nowrap">{rp(refund)}</span>
              {kept > 0 && <> · biaya batal ditahan <span className="font-semibold tabular-nums whitespace-nowrap">{rp(kept)}</span></>}</>
          : `Maksimal ${rp(total)}.`}
      </p>

      {error && (
        <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>
      )}

      <div className="flex flex-wrap gap-2 mt-4">
        <button
          type="submit"
          disabled={busy || !valid}
          className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-medium hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
        >
          {busy ? "Menyimpan…" : "Batalkan & catat pengembalian"}
        </button>
        <button
          type="button"
          onClick={() => { setOpen(false); setError(""); }}
          className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas"
        >
          Tutup
        </button>
      </div>
    </form>
  );
}
