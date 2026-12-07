"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordFolioPayment, setCreditLimit, adjustFolioCharge } from "@/lib/actions/folio-actions";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { PaymentChannelSelect } from "@/components/forms/PaymentChannelSelect";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";

/** Money received on a folio. The server allocates it to the oldest charges. */
export function FolioPaymentForm({ siteId, kind, id, owed, channels = [] }: {
  siteId: string; kind: "member" | "group"; id: string; owed: number;
  /** The site's active payment channels. */
  channels?: PaymentChannelOption[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [, startTransition] = useTransition();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setDone(""); setBusy(true);
    const form = e.currentTarget;
    const res = await recordFolioPayment(siteId, new FormData(form));
    setBusy(false);
    if (!("success" in res)) { setError(res.error ?? "Pembayaran gagal dicatat."); return; }
    setDone("Pembayaran tercatat.");
    form.reset();
    startTransition(() => router.refresh());
  }

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
      <input type="hidden" name="holder_kind" value={kind} />
      <input type="hidden" name="holder_id" value={id} />
      <label className="block">
        <span className={flow.label}>Jumlah</span>
        <input name="amount" required inputMode="numeric" defaultValue={owed > 0 ? String(owed) : ""} className={flow.field} />
      </label>
      <label className="block">
        <span className={flow.label}>Tanggal bayar</span>
        <input name="paid_on" type="date" className={flow.field} />
      </label>
      <label className="block">
        <span className={flow.label}>Kanal pembayaran</span>
        <PaymentChannelSelect channels={channels} label={null} />
      </label>
      <label className="block">
        <span className={flow.label}>Catatan</span>
        <input name="notes" className={flow.field} placeholder="mis. no. referensi" />
      </label>
      <button type="submit" disabled={busy || owed <= 0} className={`${pill.primarySm} h-12`}>
        {busy ? "Menyimpan…" : "Catat pembayaran"}
      </button>
      {error && <p className="sm:col-span-5 text-sm text-red-700">{error}</p>}
      {done && <p className="sm:col-span-5 text-sm text-success-ink">{done}</p>}
    </form>
  );
}

export function CreditLimitForm({ siteId, kind, id, limit }: { siteId: string; kind: "member" | "group"; id: string; limit: number | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError("");
        const res = await setCreditLimit(siteId, new FormData(e.currentTarget));
        setBusy(false);
        if (!("success" in res)) { setError(res.error ?? "Gagal menyimpan."); return; }
        startTransition(() => router.refresh());
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <input type="hidden" name="holder_kind" value={kind} />
      <input type="hidden" name="holder_id" value={id} />
      <label className="block">
        <span className={flow.label}>Batas kredit</span>
        <input name="credit_limit" inputMode="numeric" defaultValue={limit === null ? "" : String(limit)} placeholder="Kosong = tanpa batas" className={`${flow.field} w-56`} />
      </label>
      <button type="submit" disabled={busy} className="h-12 rounded-full border border-line-strong bg-white px-4 text-sm font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50">
        {busy ? "Menyimpan…" : "Simpan batas"}
      </button>
      {error && <span className="text-sm text-red-700">{error}</span>}
    </form>
  );
}

/**
 * Correct (take off what is still owed) or refund (pay back what was paid)
 * one posted charge. A reversing entry on the server; the reason is kept.
 */
export function AdjustChargeForm({ siteId, chargeId, owed, refundable }: {
  siteId: string; chargeId: string; owed: number; refundable: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<"correction" | "refund">(owed > 0 ? "correction" : "refund");
  const [, startTransition] = useTransition();
  if (owed <= 0 && refundable <= 0) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="text-xs font-semibold text-brand-ink hover:underline whitespace-nowrap">
        Koreksi / refund
      </button>
    );
  }
  const max = kind === "correction" ? owed : refundable;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError("");
        const res = await adjustFolioCharge(siteId, new FormData(e.currentTarget));
        setBusy(false);
        if (!("success" in res)) { setError(res.error ?? "Gagal menyimpan."); return; }
        setOpen(false);
        startTransition(() => router.refresh());
      }}
      className="mt-2 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end bg-cream-2 border border-line rounded-xl p-3 min-w-[320px]"
      data-adjust-form
    >
      <input type="hidden" name="charge_id" value={chargeId} />
      <label className="block">
        <span className={flow.label}>Jenis</span>
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={flow.field}>
          {owed > 0 && <option value="correction">Koreksi (kurangi tagihan)</option>}
          {refundable > 0 && <option value="refund">Refund (kembalikan uang)</option>}
        </select>
      </label>
      <label className="block">
        <span className={flow.label}>Jumlah (maks {max.toLocaleString("id-ID")})</span>
        <input name="amount" required inputMode="numeric" defaultValue={String(max)} className={flow.field} />
      </label>
      <label className="block sm:col-span-2">
        <span className={flow.label}>Alasan</span>
        <input name="reason" required className={flow.field} placeholder="Salah input, komplain, batal, dll." />
      </label>
      <div className="sm:col-span-4 flex gap-2">
        <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : "Simpan"}</button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }}
          className="rounded-full border border-line-strong bg-white px-3.5 py-1.5 text-xs font-semibold text-ink-2 hover:bg-canvas">Batal</button>
      </div>
      {error && <p className="sm:col-span-4 text-sm text-red-700">{error}</p>}
    </form>
  );
}
