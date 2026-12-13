"use client";

import { SearchSelect } from "@/components/forms/SearchSelect";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createSiteSale, settleSiteSale, voidSiteSale } from "@/lib/actions/site-sale-actions";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { DiscountFields } from "@/components/forms/DiscountFields";
import { PaymentChannelSelect } from "@/components/forms/PaymentChannelSelect";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";

/** A catalog item, or a bundle without a unit (id prefixed "b:"). */
export interface CatalogOption { id: string; name: string; unit: string; sell_price: number; kind: string }
export interface MemberOption {
  id: string; label: string;
  /** The member's group, for "folio perusahaan" (20261202090000). */
  group_name?: string | null;
}

interface Line { key: number; itemId: string; qty: string }

/**
 * A walk-in sale at the counter: a buyer (a name, or a member), lines from
 * the catalog, the total. Prices shown here are the catalog's; the server
 * reads them again from the database and stores its own.
 */
export function NewSaleForm({ siteId, catalog, members, canManualDiscount = false }: {
  siteId: string; catalog: CatalogOption[]; members: MemberOption[];
  /** site.billing: may give a manual discount (vouchers are for everyone). */
  canManualDiscount?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [, startTransition] = useTransition();
  const [buyerKind, setBuyerKind] = useState<"walkin" | "member">("walkin");
  const [memberId, setMemberId] = useState("");
  const [folio, setFolio] = useState<"" | "member" | "group">("");
  const member = members.find((m) => m.id === memberId) ?? null;
  const [lines, setLines] = useState<Line[]>([{ key: 1, itemId: catalog[0]?.id ?? "", qty: "1" }]);
  const byId = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);

  const total = lines.reduce((n, l) => {
    const c = byId.get(l.itemId);
    const q = Number(l.qty.replace(",", "."));
    return c && Number.isFinite(q) && q > 0 ? n + c.sell_price * q : n;
  }, 0);

  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const fd = new FormData(e.currentTarget);
    fd.set("lines", JSON.stringify(lines
      .filter((l) => l.itemId)
      .map((l) => {
        const qty = Number(l.qty.replace(",", "."));
        return l.itemId.startsWith("b:") ? { bundle_id: l.itemId.slice(2), qty } : { item_id: l.itemId, qty };
      })));
    if (buyerKind === "walkin") { fd.delete("site_member_id"); fd.delete("folio"); }
    else if (!folio) fd.delete("folio");
    const res = await createSiteSale(siteId, fd);
    setBusy(false);
    if (!("success" in res)) { setError(res.error ?? "Penjualan gagal disimpan."); return; }
    setDone(`${res.code} tersimpan · ${rupiah(res.total ?? 0)}` +
      (res.discount ? ` (diskon ${rupiah(res.discount)})` : "") +
      ` · ${res.folio ? "ditagihkan ke folio" : "belum lunas"}`);
    setFolio("");
    setOpen(false);
    setLines([{ key: Date.now(), itemId: catalog[0]?.id ?? "", qty: "1" }]);
    startTransition(() => router.refresh());
  }

  if (catalog.length === 0) {
    return (
      <p className="text-sm text-ink-3">
        Katalog barang &amp; jasa site ini masih kosong. Tambahkan item di Back office › Prices.
      </p>
    );
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setOpen(true); setDone(""); }} className={pill.primarySm}>
          Penjualan baru
        </button>
        {done && <span className="text-sm text-success-ink">{done}</span>}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="border border-line rounded-2xl p-5 bg-cream-2">
      <div className="flex flex-wrap gap-2 mb-4" role="radiogroup" aria-label="Pembeli">
        {([["walkin", "Pembeli umum"], ["member", "Member"]] as const).map(([v, label]) => (
          <button key={v} type="button" role="radio" aria-checked={buyerKind === v}
            onClick={() => setBuyerKind(v)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${buyerKind === v ? "bg-ink text-white" : "bg-white border border-line text-ink-3"}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        {buyerKind === "walkin" ? (
          <label className="block">
            <span className={flow.label}>Nama pembeli</span>
            <input name="buyer_name" className={flow.field} placeholder="Opsional" />
          </label>
        ) : (
          <label className="block">
            <span className={flow.label}>Member</span>
            <SearchSelect name="site_member_id" required value={memberId}
              onChange={(v) => { setMemberId(v); setFolio(""); }} className={flow.field}
              placeholder="Ketik nama member…"
              options={members.map((m) => ({ value: m.id, label: m.label }))} />
          </label>
        )}
        {buyerKind === "member" && member && (
          <label className="block sm:col-span-2">
            <span className={flow.label}>Pembayaran</span>
            <select name="folio" value={folio} onChange={(e) => setFolio(e.target.value as typeof folio)} className={flow.field}>
              <option value="">Belum lunas — dibayar terpisah</option>
              <option value="member">Tagihkan ke folio member (bayar belakangan)</option>
              {member.group_name && <option value="group">Tagihkan ke folio perusahaan: {member.group_name}</option>}
            </select>
          </label>
        )}
        <label className="block">
          <span className={flow.label}>Catatan</span>
          <input name="notes" className={flow.field} placeholder="Opsional" />
        </label>
      </div>

      <div className="space-y-2">
        {lines.map((l) => {
          const c = byId.get(l.itemId);
          const q = Number(l.qty.replace(",", "."));
          return (
            <div key={l.key} className="flex flex-wrap sm:flex-nowrap items-end gap-2" data-sale-line>
              <label className="block flex-1 min-w-48">
                <span className="sr-only">Item</span>
                <select value={l.itemId} onChange={(e) => setLine(l.key, { itemId: e.target.value })} className={flow.field} aria-label="Item">
                  {catalog.map((o) => <option key={o.id} value={o.id}>{o.name} · {rupiah(o.sell_price)}/{o.unit}</option>)}
                </select>
              </label>
              <label className="block w-24">
                <span className="sr-only">Jumlah</span>
                <input value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value })} inputMode="decimal"
                  aria-label="Jumlah" className={`${flow.field} text-right`} />
              </label>
              <span className="w-28 text-right tabular-nums text-sm text-ink-2 whitespace-nowrap pb-3.5">
                {c && Number.isFinite(q) && q > 0 ? rupiah(c.sell_price * q) : "—"}
              </span>
              <button type="button" aria-label="Hapus baris" disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                className="pb-3 text-ink-3 hover:text-red-700 disabled:opacity-30">
                <span aria-hidden className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>
          );
        })}
      </div>
      <button type="button" className={`${smallBtn} mt-3`}
        onClick={() => setLines((ls) => [...ls, { key: Date.now(), itemId: catalog[0].id, qty: "1" }])}>
        + Tambah baris
      </button>

      <DiscountFields canManual={canManualDiscount} labelClass={flow.label} fieldClass={flow.field} className="mt-5" />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div className="text-sm text-ink-3">
          Total sebelum diskon <span className="ml-2 text-xl font-extrabold tracking-[-0.03em] tabular-nums text-ink" data-sale-total>{rupiah(total)}</span>
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={() => { setOpen(false); setError(""); }} className={smallBtn}>Batal</button>
          <button type="submit" disabled={busy || total <= 0} className={pill.primarySm}>
            {busy ? "Menyimpan…" : folio ? "Tagihkan ke folio" : "Simpan penjualan"}
          </button>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
    </form>
  );
}

/** Void (unpaid only) and, for finance, mark paid. */
export function SaleControls({ saleId, canSettle, canVoid, channels = [] }: {
  saleId: string; canSettle: boolean; canVoid: boolean;
  /** The site's active payment channels, for marking it paid. */
  channels?: PaymentChannelOption[];
}) {
  const router = useRouter();
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();

  async function run(fn: () => Promise<{ error?: string } | { success: true }>) {
    setError(""); setBusy(true);
    const res = await fn();
    setBusy(false);
    if ("error" in res && res.error) { setError(res.error); return; }
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {canSettle && (
        <>
          <PaymentChannelSelect channels={channels} value={channelId} onChange={setChannelId} label={null} className="w-40" />
          <button type="button" disabled={busy} className={pill.primarySm}
            onClick={() => run(() => settleSiteSale(saleId, channelId))}>
            Tandai lunas
          </button>
        </>
      )}
      {canVoid && (
        <button type="button" disabled={busy} className={smallBtn}
          onClick={() => {
            if (!confirm("Batalkan penjualan ini?")) return;
            const fd = new FormData();
            run(() => voidSiteSale(saleId, fd));
          }}>
          Batalkan
        </button>
      )}
      {error && <span className="basis-full text-right text-xs text-red-700">{error}</span>}
    </div>
  );
}
