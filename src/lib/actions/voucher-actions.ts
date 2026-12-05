"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { normaliseVoucherCode } from "@/lib/coworking/discounts";

/**
 * Vouchers (site_vouchers, 20261205090000): codes the desk types at a
 * booking, a walk-in sale or a membership sale.
 *
 *   listVouchers      site.catalog, or whoever sells (site.reservations,
 *                     site.members) — they need the list to know a code.
 *   createVoucher     site.catalog (the people who set prices).
 *   setVoucherStatus  site.catalog. A voucher is retired, never deleted:
 *                     transactions point at it.
 *
 * Uses are counted from the transactions naming the voucher (voucher_uses);
 * the database re-checks scope, dates and the use limit under a lock when a
 * voucher is attached (voucher_use_guard).
 */

export interface VoucherRow {
  id: string;
  code: string;
  name: string | null;
  kind: "percent" | "amount";
  value: number;
  max_discount: number | null;
  min_spend: number;
  applies_bookings: boolean;
  applies_sales: boolean;
  applies_memberships: boolean;
  valid_from: string | null;
  valid_until: string | null;
  max_uses: number | null;
  uses: number;
  status: "active" | "retired";
  notes: string | null;
}

const txt = (fd: FormData, k: string) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  return v === "" ? null : v;
};
const rupiahInt = (v: string | null) => (v === null ? null : Number(v.replace(/[^\d]/g, "")));
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function listVouchers(siteId: string): Promise<VoucherRow[]> {
  await requireSiteAccess(siteId, ["site.catalog", "site.reservations", "site.members"]);
  const admin = createAdminClient();
  const { data } = await admin
    .from("site_vouchers")
    .select("id, code, name, kind, value, max_discount, min_spend, applies_bookings, applies_sales, applies_memberships, valid_from, valid_until, max_uses, status, notes")
    .eq("site_id", siteId)
    .order("status")
    .order("code");
  const rows = data ?? [];
  const uses = await Promise.all(rows.map((v) => admin.rpc("voucher_uses", { p_voucher_id: v.id })));
  return rows.map((v, i) => ({
    ...v,
    value: Number(v.value),
    max_discount: v.max_discount === null ? null : Number(v.max_discount),
    min_spend: Number(v.min_spend),
    max_uses: v.max_uses === null ? null : Number(v.max_uses),
    uses: Number(uses[i].data ?? 0),
  })) as VoucherRow[];
}

export async function createVoucher(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.catalog");

    const code = normaliseVoucherCode(txt(fd, "code"));
    if (!code || !/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(code)) {
      return { error: "Kode voucher 3–32 huruf/angka (boleh tanda hubung), tanpa spasi." };
    }
    const kind = txt(fd, "kind") === "amount" ? "amount" : "percent";
    const rawValue = txt(fd, "value");
    const value = kind === "percent" ? Number((rawValue ?? "").replace(",", ".")) : rupiahInt(rawValue);
    if (value === null || !Number.isFinite(value) || value <= 0) return { error: "Isi besar potongan." };
    if (kind === "percent" && value > 100) return { error: "Potongan persen paling besar 100%." };
    const maxDiscount = kind === "percent" ? rupiahInt(txt(fd, "max_discount")) : null;
    const minSpend = rupiahInt(txt(fd, "min_spend")) ?? 0;

    const scope = {
      applies_bookings: fd.get("applies_bookings") === "on",
      applies_sales: fd.get("applies_sales") === "on",
      applies_memberships: fd.get("applies_memberships") === "on",
    };
    if (!scope.applies_bookings && !scope.applies_sales && !scope.applies_memberships) {
      return { error: "Pilih minimal satu: booking, penjualan lepas, atau membership." };
    }
    const from = txt(fd, "valid_from");
    const until = txt(fd, "valid_until");
    if ((from && !DATE.test(from)) || (until && !DATE.test(until))) return { error: "Tanggal tidak valid." };
    if (from && until && until < from) return { error: "Tanggal akhir tidak boleh sebelum tanggal mulai." };
    const maxUsesRaw = txt(fd, "max_uses");
    const maxUses = maxUsesRaw === null ? null : Number(maxUsesRaw);
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return { error: "Batas pemakaian harus bilangan bulat minimal 1." };

    const { error } = await createAdminClient().from("site_vouchers").insert({
      site_id: siteId, code, name: txt(fd, "name"), kind, value,
      max_discount: maxDiscount && maxDiscount > 0 ? maxDiscount : null,
      min_spend: minSpend, ...scope,
      valid_from: from, valid_until: until, max_uses: maxUses,
      notes: txt(fd, "notes"), created_by: access.actor.userId,
    });
    if (error) {
      if (error.code === "23505") return { error: `Kode ${code} sudah dipakai di site ini.` };
      return { error: error.message };
    }
    revalidatePath(`/site/${siteId}/prices`);
    return { success: true as const, code };
  });
}

export async function setVoucherStatus(voucherId: string, status: string) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("voucher", voucherId, "site.catalog");
    if (status !== "active" && status !== "retired") return { error: "Status tidak dikenal." };
    const { error } = await createAdminClient().from("site_vouchers").update({ status }).eq("id", voucherId);
    if (error) return { error: error.message };
    revalidatePath(`/site/${access.siteId}/prices`);
    return { success: true as const };
  });
}
