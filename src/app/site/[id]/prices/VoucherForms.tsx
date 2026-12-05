"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createVoucher, setVoucherStatus } from "@/lib/actions/voucher-actions";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";

const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";

/**
 * A new voucher (20261205090000): a code, a percentage (optionally capped)
 * or a fixed amount, what it applies to, when, the least the bill must come
 * to, and how many times it can be used in all.
 */
export function NewVoucherForm({ siteId }: { siteId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [, startTransition] = useTransition();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const res = await createVoucher(siteId, new FormData(e.currentTarget));
    setBusy(false);
    if (!("success" in res)) { setError(res.error ?? "Voucher gagal disimpan."); return; }
    setOpen(false);
    startTransition(() => router.refresh());
  }

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={pill.primarySm}>Tambah voucher</button>;

  return (
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card">
      <h3 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">Voucher baru</h3>
      <p className="text-sm text-ink-3 mb-5">
        Kode diketik petugas saat booking, penjualan lepas, atau jual membership. Pendapatan dicatat setelah potongan.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <label className="block">
          <span className={flow.label}>Kode</span>
          <input name="code" required className={`${flow.field} uppercase`} placeholder="HEMAT20" autoComplete="off" />
        </label>
        <label className="block sm:col-span-2">
          <span className={flow.label}>Nama / keterangan</span>
          <input name="name" className={flow.field} placeholder="Promo pembukaan" />
        </label>
        <label className="block">
          <span className={flow.label}>Jenis potongan</span>
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={flow.field}>
            <option value="percent">Persen (%)</option>
            <option value="amount">Nominal (Rp)</option>
          </select>
        </label>
        <label className="block">
          <span className={flow.label}>{kind === "percent" ? "Potongan (%)" : "Potongan (Rp)"}</span>
          <input name="value" required inputMode="decimal" className={flow.field} placeholder={kind === "percent" ? "20" : "50000"} />
        </label>
        {kind === "percent" ? (
          <label className="block">
            <span className={flow.label}>Potongan maksimal (Rp)</span>
            <input name="max_discount" inputMode="numeric" className={flow.field} placeholder="Opsional" />
          </label>
        ) : <div />}
        <label className="block">
          <span className={flow.label}>Minimal belanja (Rp)</span>
          <input name="min_spend" inputMode="numeric" className={flow.field} placeholder="0" />
        </label>
        <label className="block">
          <span className={flow.label}>Berlaku dari</span>
          <input name="valid_from" type="date" className={flow.field} />
        </label>
        <label className="block">
          <span className={flow.label}>Berlaku sampai</span>
          <input name="valid_until" type="date" className={flow.field} />
        </label>
        <label className="block">
          <span className={flow.label}>Batas pemakaian</span>
          <input name="max_uses" type="number" min="1" className={flow.field} placeholder="Tanpa batas" />
        </label>
        <div className="sm:col-span-2">
          <span className={flow.label}>Berlaku untuk</span>
          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-sm text-ink-2">
            <label className="inline-flex items-center gap-2"><input type="checkbox" name="applies_bookings" defaultChecked /> Booking</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" name="applies_sales" defaultChecked /> Penjualan lepas</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" name="applies_memberships" defaultChecked /> Membership</label>
          </div>
        </div>
        <label className="block sm:col-span-3">
          <span className={flow.label}>Catatan</span>
          <input name="notes" className={flow.field} placeholder="Opsional" />
        </label>
      </div>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="flex gap-3 mt-6">
        <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : "Simpan voucher"}</button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }} className={smallBtn}>Batal</button>
      </div>
    </form>
  );
}

export function VoucherStatusButton({ voucherId, status }: { voucherId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const next = status === "active" ? "retired" : "active";
  return (
    <button type="button" disabled={busy} className={smallBtn}
      onClick={async () => {
        setBusy(true);
        const res = await setVoucherStatus(voucherId, next);
        setBusy(false);
        if ("error" in res && res.error) { alert(res.error); return; }
        startTransition(() => router.refresh());
      }}>
      {status === "active" ? "Nonaktifkan" : "Aktifkan lagi"}
    </button>
  );
}
