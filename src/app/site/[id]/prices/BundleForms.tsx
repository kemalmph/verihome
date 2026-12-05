"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createBundle, setBundleStatus } from "@/lib/actions/bundle-actions";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";

export interface BundleItemOption { id: string; name: string; unit: string; sell_price: number; cost_price?: number }
export interface BundleUnitOption { id: string; name: string; letting_mode: string; price: number | null; cost_price?: number }

interface Row { key: number; itemId: string; qty: string }

/**
 * A new bundle: a name and a price, catalog items with quantities, and
 * optionally one unit for a fixed length. The sum of the parts at today's
 * prices is shown beside the bundle price, so the discount is visible.
 */
export function NewBundleForm({ siteId, items, units }: {
  siteId: string; items: BundleItemOption[]; units: BundleUnitOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  const [unitId, setUnitId] = useState("");
  const [unitQty, setUnitQty] = useState("2");
  const [price, setPrice] = useState("");
  const [extraCost, setExtraCost] = useState("");
  const [rows, setRows] = useState<Row[]>([{ key: 1, itemId: items[0]?.id ?? "", qty: "1" }]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const unit = units.find((u) => u.id === unitId) ?? null;

  const normal = useMemo(() => {
    let n = 0;
    for (const r of rows) {
      const i = byId.get(r.itemId);
      const q = Number(r.qty.replace(",", "."));
      if (i && q > 0) n += i.sell_price * q;
    }
    if (unit) {
      const q = Number(unitQty.replace(",", "."));
      if (unit.price === null || !(q > 0)) return null;
      n += unit.price * q;
    }
    return n;
  }, [rows, byId, unit, unitQty]);

  // HPP at today's costs: items, the unit for its length, and the extra.
  const cost = useMemo(() => {
    let n = Number(extraCost.replace(/[^\d]/g, "")) || 0;
    for (const r of rows) {
      const i = byId.get(r.itemId);
      const q = Number(r.qty.replace(",", "."));
      if (i && q > 0) n += (i.cost_price ?? 0) * q;
    }
    if (unit) {
      const q = Number(unitQty.replace(",", "."));
      if (q > 0) n += (unit.cost_price ?? 0) * q;
    }
    return n;
  }, [rows, byId, unit, unitQty, extraCost]);
  const priceN = Number(price.replace(/[^\d]/g, "")) || 0;

  const setRow = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const fd = new FormData(e.currentTarget);
    fd.set("components", JSON.stringify(rows.filter((r) => r.itemId)
      .map((r) => ({ item_id: r.itemId, qty: Number(r.qty.replace(",", ".")) }))));
    if (!unitId) { fd.delete("unit_id"); fd.delete("unit_qty"); }
    const res = await createBundle(siteId, fd);
    setBusy(false);
    if (!("success" in res)) { setError(res.error ?? "Paket gagal disimpan."); return; }
    setOpen(false);
    setRows([{ key: Date.now(), itemId: items[0]?.id ?? "", qty: "1" }]);
    setUnitId(""); setPrice("");
    startTransition(() => router.refresh());
  }

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className={pill.primarySm}>Tambah paket bundling</button>;
  }

  return (
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card">
      <h3 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">Paket bundling baru</h3>
      <p className="text-sm text-ink-3 mb-5">
        Satu harga untuk beberapa barang/jasa, bisa sekaligus dengan sewa satu unit. Paket dengan unit
        dijual sebagai booking; tanpa unit, lewat penjualan barang &amp; jasa.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block">
          <span className={flow.label}>Nama paket</span>
          <input name="name" required className={flow.field} placeholder="Paket Meeting Setengah Hari" />
        </label>
        <label className="block">
          <span className={flow.label}>Harga paket</span>
          <input name="price" required inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} className={flow.field} placeholder="750000" />
        </label>
        <label className="block">
          <span className={flow.label}>Unit (opsional)</span>
          <select name="unit_id" value={unitId} onChange={(e) => setUnitId(e.target.value)} className={flow.field}>
            <option value="">— tanpa unit —</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} · {u.letting_mode === "hourly" ? "per jam" : "per hari"}{u.price === null ? " · belum ada harga" : ` · ${rupiah(u.price)}`}
              </option>
            ))}
          </select>
        </label>
        {unit && (
          <label className="block">
            <span className={flow.label}>Lama sewa ({unit.letting_mode === "hourly" ? "jam" : "hari"})</span>
            <input name="unit_qty" required inputMode="decimal" value={unitQty} onChange={(e) => setUnitQty(e.target.value)} className={flow.field} />
          </label>
        )}
      </div>

      <p className={`${flow.label} mt-5`}>Isi paket</p>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.key} className="flex flex-wrap sm:flex-nowrap items-center gap-2" data-bundle-line>
            <select value={r.itemId} onChange={(e) => setRow(r.key, { itemId: e.target.value })} className={`${flow.field} flex-1 min-w-48`} aria-label="Item">
              {items.map((i) => <option key={i.id} value={i.id}>{i.name} · {rupiah(i.sell_price)}/{i.unit}</option>)}
            </select>
            <input value={r.qty} onChange={(e) => setRow(r.key, { qty: e.target.value })} inputMode="decimal" aria-label="Jumlah"
              className={`${flow.field} w-24 text-right`} />
            <button type="button" aria-label="Hapus baris" disabled={rows.length === 1}
              onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              className="text-ink-3 hover:text-red-700 disabled:opacity-30">
              <span aria-hidden className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        ))}
      </div>
      <button type="button" className={`${smallBtn} mt-3`}
        onClick={() => setRows((rs) => [...rs, { key: Date.now(), itemId: items[0]?.id ?? "", qty: "1" }])}>
        + Tambah baris
      </button>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
        <label className="block">
          <span className={flow.label}>HPP tambahan per paket</span>
          <input name="extra_cost" inputMode="numeric" value={extraCost} onChange={(e) => setExtraCost(e.target.value)}
            className={flow.field} placeholder="mis. kebersihan, 0 bila tidak ada" />
        </label>
        <label className="block">
          <span className={flow.label}>Catatan</span>
          <input name="notes" className={flow.field} placeholder="Opsional" />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-ink-3">
        <span>
          Harga satuan dijumlah: <span className="tabular-nums text-ink-2" data-bundle-normal>{normal === null ? "—" : rupiah(normal)}</span>
          {normal !== null && Number(price) > 0 && Number(price) < normal && (
            <span className="ml-2 text-success-ink">hemat {rupiah(normal - Number(price))}</span>
          )}
          <span className="block mt-1">
            HPP <span className="tabular-nums text-ink-2" data-bundle-cost>{rupiah(cost)}</span>
            {priceN > 0 && (
              <> · margin <span className={`tabular-nums ${priceN - cost < 0 ? "text-red-700" : "text-success-ink"}`}>
                {rupiah(priceN - cost)} ({Math.round(((priceN - cost) / priceN) * 100)}%)
              </span></>
            )}
          </span>
        </span>
        <div className="flex gap-3">
          <button type="button" onClick={() => { setOpen(false); setError(""); }} className={smallBtn}>Batal</button>
          <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : "Simpan paket"}</button>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
    </form>
  );
}

export function BundleStatusButton({ bundleId, status }: { bundleId: string; status: "active" | "retired" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  const next = status === "active" ? "retired" : "active";
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" disabled={busy} className={smallBtn}
        onClick={async () => {
          setBusy(true); setError("");
          const res = await setBundleStatus(bundleId, next);
          setBusy(false);
          if ("error" in res && res.error) { setError(res.error); return; }
          startTransition(() => router.refresh());
        }}>
        {status === "active" ? "Pensiunkan" : "Jual lagi"}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
