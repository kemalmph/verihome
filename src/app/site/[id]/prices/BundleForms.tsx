"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createBundle, setBundleStatus } from "@/lib/actions/bundle-actions";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { bundleCostLines, KIND_LABEL, type CostLine } from "@/lib/coworking/bundle-cost";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";

export interface BundleItemOption { id: string; name: string; unit: string; sell_price: number; cost_price?: number }
export interface BundleUnitOption { id: string; name: string; letting_mode: string; price: number | null; cost_price?: number }
export interface BundleAmenityOption { id: string; label: string }

interface ItemRow { key: number; itemId: string; qty: string }
interface UnitRow { key: number; unitId: string; qty: string }
interface AmenityRow { key: number; amenityId: string; cost: string }
interface ExtraRow { key: number; description: string; amount: string }

const dec = (v: string) => Number(v.replace(",", "."));
const int = (v: string) => Number(v.replace(/[^\d]/g, "")) || 0;
let seq = 0;
const nextKey = () => ++seq;

/**
 * The HPP of a bundle worked out line by line (5 Dec 2026): component,
 * quantity, cost of one, subtotal; then the total, the price and the margin.
 * Used on the create form (live) and under each bundle in the list.
 */
export function CostBreakdown({ lines, price }: { lines: CostLine[]; price: number }) {
  const total = lines.reduce((n, l) => n + l.subtotal, 0);
  const margin = price - total;
  return (
    <div className="overflow-x-auto rounded-xl border border-line" data-bundle-breakdown>
      <table className="w-full min-w-max text-sm">
        <thead className="text-left text-xs text-ink-3 bg-cream-2">
          <tr>
            <th className="px-3 py-2 font-semibold">Komponen</th>
            <th className="px-3 py-2 font-semibold">Jumlah</th>
            <th className="px-3 py-2 font-semibold text-right">HPP satuan</th>
            <th className="px-3 py-2 font-semibold text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {lines.length === 0 && (
            <tr><td colSpan={4} className="px-3 py-3 text-center text-ink-3">Belum ada komponen.</td></tr>
          )}
          {lines.map((l, i) => (
            <tr key={i} className="border-t border-line" data-cost-line={l.kind}>
              <td className="px-3 py-2 text-ink">
                <span className="text-xs text-ink-3 mr-1.5">{KIND_LABEL[l.kind]}</span>{l.label}
              </td>
              <td className="px-3 py-2 text-ink-2 tabular-nums">{l.qty}</td>
              <td className="px-3 py-2 text-right text-ink-2 tabular-nums">{l.each === null ? "—" : rupiah(l.each)}</td>
              <td className="px-3 py-2 text-right text-ink tabular-nums">{rupiah(l.subtotal)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line-strong font-semibold">
            <td colSpan={3} className="px-3 py-2 text-ink">Total HPP</td>
            <td className="px-3 py-2 text-right text-ink tabular-nums" data-bundle-cost>{rupiah(total)}</td>
          </tr>
          <tr className="border-t border-line">
            <td colSpan={3} className="px-3 py-2 text-ink-2">Harga paket</td>
            <td className="px-3 py-2 text-right text-ink-2 tabular-nums">{rupiah(price)}</td>
          </tr>
          <tr className="border-t border-line">
            <td colSpan={3} className="px-3 py-2 text-ink-2">Margin</td>
            <td className={`px-3 py-2 text-right tabular-nums font-semibold ${margin < 0 ? "text-red-700" : "text-success-ink"}`} data-bundle-form-margin>
              {rupiah(margin)}{price > 0 ? ` (${Math.round((margin / price) * 100)}%)` : ""}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="h-12 px-1 text-ink-3 hover:text-red-700">
      <span aria-hidden className="material-symbols-outlined text-lg">close</span>
    </button>
  );
}

function SectionHead({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="mt-6 mb-2">
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="text-xs text-ink-3">{hint}</p>
    </div>
  );
}

/**
 * A new bundle (20261206090000): a name and a price; any number of units,
 * each for its own length; goods and services with quantities; site
 * amenities, each with an optional cost; and extra cost lines, each a
 * description and an amount. The HPP is worked out below as it is filled.
 */
export function NewBundleForm({ siteId, items, units, amenities }: {
  siteId: string; items: BundleItemOption[]; units: BundleUnitOption[]; amenities: BundleAmenityOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  const [price, setPrice] = useState("");
  const [unitRows, setUnitRows] = useState<UnitRow[]>([]);
  const [itemRows, setItemRows] = useState<ItemRow[]>([]);
  const [amenRows, setAmenRows] = useState<AmenityRow[]>([]);
  const [extraRows, setExtraRows] = useState<ExtraRow[]>([]);
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const amenById = useMemo(() => new Map(amenities.map((a) => [a.id, a])), [amenities]);

  const normal = useMemo(() => {
    let n = 0;
    for (const r of itemRows) {
      const i = itemById.get(r.itemId);
      const q = dec(r.qty);
      if (i && q > 0) n += i.sell_price * q;
    }
    for (const r of unitRows) {
      const u = unitById.get(r.unitId);
      const q = dec(r.qty);
      if (!u) continue;
      if (u.price === null || !(q > 0)) return null;
      n += u.price * q;
    }
    return n;
  }, [itemRows, unitRows, itemById, unitById]);

  const lines = useMemo(() => bundleCostLines({
    units: unitRows.flatMap((r) => {
      const u = unitById.get(r.unitId); const q = dec(r.qty);
      return u && q > 0 ? [{ name: u.name, letting_mode: u.letting_mode, qty: q, cost_price: u.cost_price ?? 0 }] : [];
    }),
    items: itemRows.flatMap((r) => {
      const i = itemById.get(r.itemId); const q = dec(r.qty);
      return i && q > 0 ? [{ name: i.name, unit: i.unit, qty: q, cost_price: i.cost_price ?? 0 }] : [];
    }),
    amenities: amenRows.flatMap((r) => {
      const a = amenById.get(r.amenityId);
      return a ? [{ label: a.label, cost: int(r.cost) }] : [];
    }),
    extras: extraRows.flatMap((r) => (r.description.trim() || int(r.amount) > 0
      ? [{ description: r.description.trim() || "(tanpa keterangan)", amount: int(r.amount) }] : [])),
  }), [unitRows, itemRows, amenRows, extraRows, unitById, itemById, amenById]);
  const priceN = int(price);

  function reset() {
    setUnitRows([]); setItemRows([]); setAmenRows([]); setExtraRows([]); setPrice(""); setError("");
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const fd = new FormData(e.currentTarget);
    fd.set("components", JSON.stringify(itemRows.filter((r) => r.itemId).map((r) => ({ item_id: r.itemId, qty: dec(r.qty) }))));
    fd.set("units", JSON.stringify(unitRows.filter((r) => r.unitId).map((r) => ({ unit_id: r.unitId, qty: dec(r.qty) }))));
    fd.set("amenities", JSON.stringify(amenRows.filter((r) => r.amenityId).map((r) => ({ amenity_id: r.amenityId, cost: int(r.cost) }))));
    fd.set("extra_costs", JSON.stringify(extraRows.map((r) => ({ description: r.description, amount: r.amount }))));
    const res = await createBundle(siteId, fd);
    setBusy(false);
    if (!("success" in res)) { setError(res.error ?? "Paket gagal disimpan."); return; }
    setOpen(false);
    reset();
    startTransition(() => router.refresh());
  }

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className={pill.primarySm}>Tambah paket bundling</button>;
  }

  const usedUnits = new Set(unitRows.map((r) => r.unitId));
  const usedAmen = new Set(amenRows.map((r) => r.amenityId));
  const freeUnit = units.find((u) => !usedUnits.has(u.id));
  const freeAmen = amenities.find((a) => !usedAmen.has(a.id));

  return (
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card">
      <h3 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">Paket bundling baru</h3>
      <p className="text-sm text-ink-3 mb-5">
        Satu harga untuk beberapa unit, barang/jasa, dan fasilitas. Paket dengan unit dijual sebagai
        booking (satu booking per unit, jadwalnya diatur per unit); tanpa unit, lewat penjualan barang &amp; jasa.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block">
          <span className={flow.label}>Nama paket</span>
          <input name="name" required className={flow.field} placeholder="Paket Meeting Setengah Hari" />
        </label>
        <label className="block">
          <span className={flow.label}>Harga paket (Rp)</span>
          <input name="price" required inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} className={flow.field} placeholder="750000" />
        </label>
      </div>

      {/* ── units ── */}
      <SectionHead title="Unit" hint="Opsional. Tiap unit dengan lama sewanya sendiri; jadwalnya diisi saat booking." />
      <div className="space-y-2">
        {unitRows.map((r) => {
          const u = unitById.get(r.unitId);
          return (
            <div key={r.key} className="flex flex-wrap sm:flex-nowrap items-end gap-2" data-bundle-unit-row>
              <label className="block flex-1 min-w-48">
                <span className={flow.label}>Unit</span>
                <select value={r.unitId} aria-label="Unit" onChange={(e) => setUnitRows((rs) => rs.map((x) => x.key === r.key ? { ...x, unitId: e.target.value } : x))} className={flow.field}>
                  {units.map((o) => (
                    <option key={o.id} value={o.id} disabled={o.id !== r.unitId && usedUnits.has(o.id)}>
                      {o.name} · {o.letting_mode === "hourly" ? "per jam" : "per hari"}{o.price === null ? " · belum ada harga" : ` · ${rupiah(o.price)}`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block w-32">
                <span className={flow.label}>Lama ({u?.letting_mode === "daily" ? "hari" : "jam"})</span>
                <input value={r.qty} inputMode="decimal" onChange={(e) => setUnitRows((rs) => rs.map((x) => x.key === r.key ? { ...x, qty: e.target.value } : x))}
                  className={`${flow.field} text-right`} />
              </label>
              <RemoveButton label="Hapus unit" onClick={() => setUnitRows((rs) => rs.filter((x) => x.key !== r.key))} />
            </div>
          );
        })}
      </div>
      <button type="button" className={`${smallBtn} mt-2`} disabled={!freeUnit}
        onClick={() => freeUnit && setUnitRows((rs) => [...rs, { key: nextKey(), unitId: freeUnit.id, qty: freeUnit.letting_mode === "daily" ? "1" : "2" }])}>
        + Tambah unit
      </button>

      {/* ── goods and services ── */}
      <SectionHead title="Barang & jasa" hint="Dari katalog site ini." />
      <div className="space-y-2">
        {itemRows.map((r) => (
          <div key={r.key} className="flex flex-wrap sm:flex-nowrap items-end gap-2" data-bundle-line>
            <label className="block flex-1 min-w-48">
              <span className={flow.label}>Barang / jasa</span>
              <select value={r.itemId} onChange={(e) => setItemRows((rs) => rs.map((x) => x.key === r.key ? { ...x, itemId: e.target.value } : x))} className={flow.field} aria-label="Item">
                {items.map((i) => <option key={i.id} value={i.id}>{i.name} · {rupiah(i.sell_price)}/{i.unit}</option>)}
              </select>
            </label>
            <label className="block w-32">
              <span className={flow.label}>Jumlah</span>
              <input value={r.qty} inputMode="decimal" aria-label="Jumlah" onChange={(e) => setItemRows((rs) => rs.map((x) => x.key === r.key ? { ...x, qty: e.target.value } : x))}
                className={`${flow.field} text-right`} />
            </label>
            <RemoveButton label="Hapus baris" onClick={() => setItemRows((rs) => rs.filter((x) => x.key !== r.key))} />
          </div>
        ))}
      </div>
      <button type="button" className={`${smallBtn} mt-2`} disabled={items.length === 0}
        onClick={() => setItemRows((rs) => [...rs, { key: nextKey(), itemId: items[0]?.id ?? "", qty: "1" }])}>
        + Tambah barang/jasa
      </button>

      {/* ── amenities ── */}
      <SectionHead title="Fasilitas" hint="Fasilitas site yang termasuk dalam paket (tidak dibooking). HPP-nya opsional, per paket." />
      {amenities.length === 0 ? (
        <p className="text-xs text-ink-3">Site ini belum punya fasilitas. Atur di halaman Facilities.</p>
      ) : (
        <>
          <div className="space-y-2">
            {amenRows.map((r) => (
              <div key={r.key} className="flex flex-wrap sm:flex-nowrap items-end gap-2" data-bundle-amenity-row>
                <label className="block flex-1 min-w-48">
                  <span className={flow.label}>Fasilitas</span>
                  <select value={r.amenityId} aria-label="Fasilitas" onChange={(e) => setAmenRows((rs) => rs.map((x) => x.key === r.key ? { ...x, amenityId: e.target.value } : x))} className={flow.field}>
                    {amenities.map((a) => (
                      <option key={a.id} value={a.id} disabled={a.id !== r.amenityId && usedAmen.has(a.id)}>{a.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block w-40">
                  <span className={flow.label}>HPP per paket (Rp)</span>
                  <input value={r.cost} inputMode="numeric" placeholder="0" onChange={(e) => setAmenRows((rs) => rs.map((x) => x.key === r.key ? { ...x, cost: e.target.value } : x))}
                    className={`${flow.field} text-right`} />
                </label>
                <RemoveButton label="Hapus fasilitas" onClick={() => setAmenRows((rs) => rs.filter((x) => x.key !== r.key))} />
              </div>
            ))}
          </div>
          <button type="button" className={`${smallBtn} mt-2`} disabled={!freeAmen}
            onClick={() => freeAmen && setAmenRows((rs) => [...rs, { key: nextKey(), amenityId: freeAmen.id, cost: "" }])}>
            + Tambah fasilitas
          </button>
        </>
      )}

      {/* ── extra cost lines ── */}
      <SectionHead title="HPP tambahan" hint="Biaya lain per paket, mis. kebersihan atau dekorasi. Isi keterangan dan jumlahnya di kolom masing-masing." />
      <div className="space-y-2">
        {extraRows.map((r) => (
          <div key={r.key} className="flex flex-wrap sm:flex-nowrap items-end gap-2" data-bundle-extra-row>
            <label className="block flex-1 min-w-48">
              <span className={flow.label}>Keterangan</span>
              <input value={r.description} placeholder="mis. Kebersihan ruangan" onChange={(e) => setExtraRows((rs) => rs.map((x) => x.key === r.key ? { ...x, description: e.target.value } : x))}
                className={flow.field} />
            </label>
            <label className="block w-40">
              <span className={flow.label}>Jumlah (Rp)</span>
              <input value={r.amount} inputMode="numeric" placeholder="50000" onChange={(e) => setExtraRows((rs) => rs.map((x) => x.key === r.key ? { ...x, amount: e.target.value } : x))}
                className={`${flow.field} text-right`} />
            </label>
            <RemoveButton label="Hapus HPP tambahan" onClick={() => setExtraRows((rs) => rs.filter((x) => x.key !== r.key))} />
          </div>
        ))}
      </div>
      <button type="button" className={`${smallBtn} mt-2`}
        onClick={() => setExtraRows((rs) => [...rs, { key: nextKey(), description: "", amount: "" }])}>
        + Tambah HPP tambahan
      </button>

      <label className="block mt-6">
        <span className={flow.label}>Catatan</span>
        <input name="notes" className={flow.field} placeholder="Opsional" />
      </label>

      {/* ── HPP worked out ── */}
      <SectionHead title="Rincian perhitungan HPP" hint="Dari HPP unit (per jam/hari) dan barang di katalog hari ini, ditambah fasilitas dan HPP tambahan." />
      <CostBreakdown lines={lines} price={priceN} />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-ink-3">
        <span>
          Harga satuan dijumlah: <span className="tabular-nums text-ink-2" data-bundle-normal>{normal === null ? "—" : rupiah(normal)}</span>
          {normal !== null && priceN > 0 && priceN < normal && (
            <span className="ml-2 text-success-ink">hemat {rupiah(normal - priceN)}</span>
          )}
        </span>
        <div className="flex gap-3">
          <button type="button" onClick={() => { setOpen(false); reset(); }} className={smallBtn}>Batal</button>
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
