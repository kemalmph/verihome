"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createItem } from "@/lib/actions/reservation-detail-actions";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";

/** A new item in the site's catalog: goods or a service sold at the desk. */
export function NewItemForm({ siteId }: { siteId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const res = await createItem(siteId, new FormData(e.currentTarget));
    setBusy(false);
    if (res?.error) { setError(res.error); return; }
    setOpen(false);
    startTransition(() => router.refresh());
  }

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className={pill.primarySm}>Tambah item</button>;
  }

  return (
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card">
      <h3 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">Item baru</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <label className="block lg:col-span-2">
          <span className="text-xs font-semibold text-ink-2">Nama</span>
          <input name="name" required placeholder="Air mineral 600ml" className={`${flow.field} mt-1`} />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-2">Jenis</span>
          <select name="kind" defaultValue="consumable" className={`${flow.field} mt-1`}>
            <option value="consumable">Konsumsi</option>
            <option value="service">Jasa</option>
            <option value="merchandise">Barang</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-2">Satuan</span>
          <input name="unit" defaultValue="pcs" className={`${flow.field} mt-1`} />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-2">Harga jual</span>
          <input name="sell_price" type="number" min="0" defaultValue={0} className={`${flow.field} mt-1`} />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-2">HPP</span>
          <input name="cost_price" type="number" min="0" defaultValue={0} className={`${flow.field} mt-1`} />
        </label>
      </div>
      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
      <div className="flex gap-3 mt-6">
        <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : "Simpan item"}</button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }}
          className="rounded-full border border-line-strong bg-white px-3.5 py-1.5 text-xs font-semibold text-ink-2 hover:bg-canvas">
          Batal
        </button>
      </div>
    </form>
  );
}
