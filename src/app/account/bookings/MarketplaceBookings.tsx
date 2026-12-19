"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cancelMyMarketplaceBooking, submitMarketplaceProof } from "@/lib/actions/marketplace-booking-actions";
import type { MyMarketplaceBooking } from "@/lib/marketplace/my-bookings";

const idr = (n: number) => `Rp${new Intl.NumberFormat("id-ID").format(Math.round(n))}`;
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ...o }).format(new Date(iso));
const when = (b: MyMarketplaceBooking) => {
  const day = { weekday: "short", day: "numeric", month: "short", year: "numeric" } as const;
  if (b.lettingMode === "daily") {
    const a = fmt(b.startsAt, day);
    const z = fmt(new Date(Date.parse(b.endsAt) - 1).toISOString(), day);
    return a === z ? a : `${a} – ${z}`;
  }
  const hm = { hour: "2-digit", minute: "2-digit" } as const;
  return `${fmt(b.startsAt, day)}, ${fmt(b.startsAt, hm)}–${fmt(b.endsAt, hm)}`;
};
const inputCls = "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";

function state(b: MyMarketplaceBooking): { label: string; tone: string } {
  if (b.status === "expired") return { label: "Batal: tidak disetujui tepat waktu", tone: "bg-canvas text-ink-3 border-line" };
  if (b.approval === "rejected") return { label: "Ditolak site", tone: "bg-red-50 text-red-700 border-red-200" };
  if (b.status === "cancelled") return { label: "Dibatalkan", tone: "bg-canvas text-ink-3 border-line" };
  if (b.approval === "awaiting") return { label: "Menunggu persetujuan", tone: "bg-brand-soft text-brand-ink border-brand-light" };
  if (b.status === "completed") return { label: "Selesai", tone: "bg-success-soft text-success-ink border-success-line" };
  if (b.paymentStatus === "paid") return { label: "Disetujui · lunas", tone: "bg-success-soft text-success-ink border-success-line" };
  return { label: "Disetujui · belum dibayar", tone: "bg-success-soft text-success-ink border-success-line" };
}

/**
 * Rooms and desks booked on a site's public page (Tahap 3): where each
 * stands, a cancel button while it may still be cancelled, and — once the
 * site approved it — proof of a transfer to the site's own account.
 */
export function MarketplaceBookings({ rows, today }: { rows: MyMarketplaceBooking[]; today: string }) {
  return (
    <section className="mb-12" data-my-marketplace-bookings={rows.length}>
      <h3 className="text-xl font-bold text-ink mb-1">Booking ruang</h3>
      <p className="text-sm text-ink-2 mb-4">Ruang meeting dan meja yang Anda booking dari halaman site di Cosystem.</p>
      <div className="space-y-4">
        {rows.map((b) => <Card key={b.id} b={b} today={today} />)}
      </div>
    </section>
  );
}

function Card({ b, today }: { b: MyMarketplaceBooking; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showProof, setShowProof] = useState(false);
  const [sent, setSent] = useState(false);
  const s = state(b);

  async function onCancel() {
    if (!confirm(`Batalkan booking ${b.code}?`)) return;
    setBusy(true); setError("");
    const res = await cancelMyMarketplaceBooking(b.code);
    setBusy(false);
    if ("error" in res) { setError(res.error); return; }
    router.refresh();
  }
  async function onProof(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await submitMarketplaceProof(b.code, new FormData(e.currentTarget));
    setBusy(false);
    if ("error" in res) { setError(res.error); return; }
    setSent(true); setShowProof(false);
    router.refresh();
  }

  const canProof = b.proofChannels.length > 0 && b.outstanding > 0 && !b.proofWaiting && !sent;
  return (
    <div className="bg-white rounded-2xl border border-line shadow-card p-6" data-my-booking={b.code}>
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-ink text-lg">{b.unitName}</span>
            <Link href={`/p/${b.siteSlug}`} className="text-xs text-ink-3 hover:underline">{b.siteName}</Link>
            <span className={`px-2 py-0.5 rounded-full border text-xs font-semibold ${s.tone}`} data-my-booking-state>{s.label}</span>
          </div>
          <div className="text-sm text-ink-2">{when(b)}</div>
          <div className="text-xs text-ink-3">Kode booking: <strong>{b.code}</strong></div>
          {b.approval === "awaiting" && b.status === "pending" && b.expiresAt && (
            <p className="text-xs text-ink-3">Site menjawab paling lambat {fmt(b.expiresAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} WIB.</p>
          )}
          {b.approval === "rejected" && b.rejectReason && <p className="text-sm text-ink-2">Alasan: {b.rejectReason}</p>}
        </div>
        <div className="text-right space-y-1 shrink-0">
          <div className="text-xl font-bold text-brand-ink tabular-nums">{idr(b.total)}</div>
          {b.approval === "approved" && b.outstanding > 0 && b.outstanding < b.total && (
            <div className="text-xs text-ink-3">sisa {idr(b.outstanding)}</div>
          )}
        </div>
      </div>

      {b.approval === "approved" && b.outstanding > 0 && (b.status === "pending" || b.status === "confirmed") && (
        <div className="mt-4 rounded-lg border border-line bg-cream px-4 py-3 text-sm text-ink-2">
          Bayar di site saat datang, atau transfer ke rekening site{b.proofChannels.length ? " lalu kirim bukti bayarnya di sini" : ""}.
          {(b.proofWaiting || sent) && <span className="block mt-1 font-semibold text-ink" data-proof-waiting>Bukti bayar terkirim, menunggu dicek site.</span>}
          {b.lastProofRejected !== null && !b.proofWaiting && !sent && (
            <span className="block mt-1 text-red-700">Bukti bayar sebelumnya ditolak{b.lastProofRejected ? `: ${b.lastProofRejected}` : ""}.</span>
          )}
        </div>
      )}

      {showProof && canProof && (
        <form onSubmit={onProof} className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3" data-proof-form>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-ink mb-1" htmlFor={`ch-${b.id}`}>Rekening tujuan</label>
            <select id={`ch-${b.id}`} name="channel_id" className={inputCls} required>
              {b.proofChannels.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-ink mb-1" htmlFor={`am-${b.id}`}>Jumlah (Rp)</label>
            <input id={`am-${b.id}`} name="amount" inputMode="numeric" defaultValue={String(Math.round(b.outstanding))} className={inputCls} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink mb-1" htmlFor={`pd-${b.id}`}>Tanggal bayar</label>
            <input id={`pd-${b.id}`} name="paid_on" type="date" max={today} defaultValue={today} className={inputCls} required />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-ink mb-1" htmlFor={`pf-${b.id}`}>Foto bukti bayar</label>
            <input id={`pf-${b.id}`} name="proof" type="file" accept="image/jpeg,image/png,image/webp" className="text-sm" required />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-ink mb-1" htmlFor={`nt-${b.id}`}>Catatan (opsional)</label>
            <input id={`nt-${b.id}`} name="note" maxLength={500} className={inputCls} />
          </div>
          <div className="md:col-span-2 flex gap-2">
            <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong disabled:opacity-50">
              {busy ? "Mengirim…" : "Kirim bukti bayar"}
            </button>
            <button type="button" onClick={() => setShowProof(false)} className="px-5 py-2.5 rounded-full border border-line-strong text-sm font-semibold text-ink-2 bg-white hover:bg-canvas">Batal</button>
          </div>
        </form>
      )}

      {error && <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">{error}</p>}

      {(b.cancellable || (canProof && !showProof)) && (
        <div className="mt-4 flex gap-3 flex-wrap">
          {canProof && !showProof && (
            <button type="button" onClick={() => setShowProof(true)} data-proof-open
              className="px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong">
              Kirim bukti transfer
            </button>
          )}
          {b.cancellable && (
            <button type="button" onClick={onCancel} disabled={busy} data-my-booking-cancel
              className="px-4 py-2 rounded-full border border-red-200 text-sm font-semibold text-red-700 bg-white hover:bg-red-50 disabled:opacity-60">
              Batalkan booking
            </button>
          )}
        </div>
      )}
    </div>
  );
}
