"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordFolioPayment, setCreditLimit } from "@/lib/actions/folio-actions";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";

/** Money received on a folio. The server allocates it to the oldest charges. */
export function FolioPaymentForm({ siteId, kind, id, owed }: { siteId: string; kind: "member" | "group"; id: string; owed: number }) {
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
    <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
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
        <span className={flow.label}>Catatan</span>
        <input name="notes" className={flow.field} placeholder="Transfer BCA, dll." />
      </label>
      <button type="submit" disabled={busy || owed <= 0} className={`${pill.primarySm} h-12`}>
        {busy ? "Menyimpan…" : "Catat pembayaran"}
      </button>
      {error && <p className="sm:col-span-4 text-sm text-red-700">{error}</p>}
      {done && <p className="sm:col-span-4 text-sm text-success-ink">{done}</p>}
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
