"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptPaymentClaim, rejectPaymentClaim } from "@/lib/actions/payment-claim-actions";
import type { QueueRow } from "@/lib/member/claims-read";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tanggal = (ymd: string) =>
  new Date(`${ymd.slice(0, 10)}T00:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

/**
 * Payment proof waiting at this site (Billing › Konfirmasi pembayaran).
 * "Terima" records the payment the way "Catat pembayaran" does, through the
 * channel the member named; "Tolak" needs a reason the member will read.
 * Both are checked again on the server (site.billing, this site's claim,
 * still waiting).
 */
export function ClaimQueue({ siteId, slug, rows }: { siteId: string; slug: string; rows: QueueRow[] }) {
  if (!rows.length) return <p className="p-8 text-center text-ink-3 text-sm">Tidak ada bukti bayar yang menunggu.</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => <ClaimItem key={r.id} siteId={siteId} slug={slug} r={r} />)}
    </ul>
  );
}

function ClaimItem({ siteId, slug, r }: { siteId: string; slug: string; r: QueueRow }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const done = () => startTransition(() => router.refresh());

  async function accept() {
    if (!window.confirm(`Terima bukti bayar ${rupiah(r.amount)} dari ${r.member}? Pembayaran dicatat lewat ${r.channel}.`)) return;
    setBusy(true); setError("");
    const res = await acceptPaymentClaim(siteId, r.id);
    setBusy(false);
    if ("error" in res) { setError(res.error ?? ""); return; }
    done();
  }

  async function reject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await rejectPaymentClaim(siteId, r.id, new FormData(e.currentTarget));
    setBusy(false);
    if ("error" in res) { setError(res.error ?? ""); return; }
    done();
  }

  return (
    <li className="px-5 py-4 flex flex-wrap gap-4 items-start justify-between" data-claim-row={r.id}>
      <div className="min-w-0 space-y-0.5">
        <div className="font-semibold text-ink">
          <a href={r.memberId ? `/site/${slug}/members/${r.memberId}` : `/site/booking/${r.reservationCode ?? ""}`} className="hover:underline">{r.member}</a>
          <span className="ml-2 tabular-nums">{rupiah(r.amount)}</span>
        </div>
        <div className="text-sm text-ink-2">{r.target} · lewat {r.channel} · dibayar {tanggal(r.paidOn)}</div>
        {r.note && <div className="text-sm text-ink-3">&ldquo;{r.note}&rdquo;</div>}
        <div className="text-xs text-ink-3">Dikirim {tanggal(r.createdAt)}</div>
        <a href={`/api/site/${siteId}/payment-proof?claim=${r.id}`} target="_blank" rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline" data-claim-proof>
          <span aria-hidden className="material-symbols-outlined text-base">image</span> Lihat bukti bayar
        </a>
      </div>
      <div className="flex flex-col items-end gap-2 min-w-[220px]">
        {!rejecting ? (
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={accept} data-claim-accept
              className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60">
              Terima
            </button>
            <button type="button" disabled={busy} onClick={() => setRejecting(true)} data-claim-reject
              className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas disabled:opacity-60">
              Tolak
            </button>
          </div>
        ) : (
          <form onSubmit={reject} className="flex flex-col items-end gap-2 w-full" data-claim-reject-form>
            <textarea name="reason" required minLength={3} maxLength={500} rows={2} placeholder="Alasan untuk member, mis. dana belum masuk"
              className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm" />
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-ink text-white text-sm font-medium disabled:opacity-60">Tolak bukti</button>
              <button type="button" onClick={() => setRejecting(false)} className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2">Batal</button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="text-xs text-red-700 text-right">{error}</p>}
      </div>
    </li>
  );
}
