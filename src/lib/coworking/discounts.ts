import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Discounts on a sale, booking or membership (20261205090000).
 *
 * Owner's rule: revenue is posted NET. The transaction carries the price
 * after every discount; discount_amount and discount_note say what was taken
 * off and why, so it can be reported.
 *
 * Order, each on what is left after the one before:
 *   1. the member discount (membership discount_pct) — bookings only;
 *   2. a voucher code (site_vouchers) — its minimum spend is read here;
 *   3. a manual discount — site.billing only, with a reason.
 *
 * The database re-checks the voucher where it is attached (voucher_use_guard,
 * under a lock: site, status, scope, dates, use limit). This module does the
 * arithmetic and gives the readable message first.
 */

export type DiscountScope = "bookings" | "sales" | "memberships";

export interface DiscountInput {
  siteId: string;
  scope: DiscountScope;
  /** What the bill comes to before any discount, in whole rupiah. */
  base: number;
  memberPct?: number;
  voucherCode?: string | null;
  manual?: ManualDiscount | null;
  /** Whether the actor may give a manual discount (site.billing). */
  canManual: boolean;
}

export interface ManualDiscount {
  kind: "amount" | "percent";
  value: number;
  reason: string | null;
}

export interface DiscountResult {
  /** Total taken off, whole rupiah, never more than base. */
  discount: number;
  net: number;
  voucherId: string | null;
  note: string | null;
}

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

/** Normalises a code as the desk types it: "hemat 20" → "HEMAT20". */
export function normaliseVoucherCode(raw: string | null | undefined): string | null {
  const v = (raw ?? "").toUpperCase().replace(/\s+/g, "");
  return v === "" ? null : v;
}

/**
 * Manual discount fields from a form: discount_value ("50.000" or "10"),
 * discount_kind (amount | percent), discount_reason. Null when empty.
 */
export function readManualDiscount(fd: FormData): ManualDiscount | { error: string } | null {
  const raw = String(fd.get("discount_value") ?? "").trim();
  if (raw === "" || /^0+$/.test(raw.replace(/[^\d]/g, ""))) return null;
  const kind = String(fd.get("discount_kind") ?? "amount") === "percent" ? "percent" : "amount";
  const value = kind === "percent"
    ? Number(raw.replace(",", "."))
    : Number(raw.replace(/[^\d]/g, ""));
  if (!Number.isFinite(value) || value <= 0) return { error: "Diskon manual tidak valid." };
  if (kind === "percent" && value > 100) return { error: "Diskon persen paling besar 100%." };
  const reason = String(fd.get("discount_reason") ?? "").trim() || null;
  return { kind, value, reason };
}

export async function resolveDiscounts(
  admin: SupabaseClient,
  input: DiscountInput,
): Promise<DiscountResult | { error: string }> {
  let left = Math.max(0, Math.round(input.base));
  const notes: string[] = [];
  let voucherId: string | null = null;

  // 1. Member discount.
  const pct = Number(input.memberPct ?? 0);
  if (pct > 0 && left > 0) {
    const off = Math.min(left, Math.round((left * pct) / 100));
    if (off > 0) {
      left -= off;
      notes.push(`Diskon member ${pct}% (${rp(off)})`);
    }
  }

  // 2. Voucher.
  const code = normaliseVoucherCode(input.voucherCode);
  if (code) {
    const { data: v } = await admin
      .from("site_vouchers")
      .select("id, code, kind, value, max_discount, min_spend, applies_bookings, applies_sales, applies_memberships, valid_from, valid_until, max_uses, status")
      .eq("site_id", input.siteId)
      .eq("code", code)
      .maybeSingle();
    if (!v) return { error: `Voucher ${code} tidak ditemukan di site ini.` };
    if (v.status !== "active") return { error: `Voucher ${code} sudah tidak berlaku.` };
    const scopeOk = input.scope === "bookings" ? v.applies_bookings
      : input.scope === "sales" ? v.applies_sales : v.applies_memberships;
    if (!scopeOk) {
      const what = input.scope === "bookings" ? "booking" : input.scope === "sales" ? "penjualan lepas" : "membership";
      return { error: `Voucher ${code} tidak berlaku untuk ${what}.` };
    }
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
    if ((v.valid_from && today < v.valid_from) || (v.valid_until && today > v.valid_until)) {
      return { error: `Voucher ${code} tidak berlaku hari ini.` };
    }
    if (left < Number(v.min_spend)) {
      return { error: `Voucher ${code} berlaku untuk tagihan minimal ${rp(Number(v.min_spend))}.` };
    }
    if (v.max_uses !== null) {
      const { data: uses } = await admin.rpc("voucher_uses", { p_voucher_id: v.id });
      if (Number(uses) >= Number(v.max_uses)) return { error: `Kuota pemakaian voucher ${code} sudah habis.` };
    }
    let off = v.kind === "percent"
      ? Math.round((left * Number(v.value)) / 100)
      : Math.round(Number(v.value));
    if (v.kind === "percent" && v.max_discount !== null) off = Math.min(off, Number(v.max_discount));
    off = Math.min(off, left);
    left -= off;
    voucherId = v.id as string;
    notes.push(`Voucher ${code} (${rp(off)})`);
  }

  // 3. Manual discount.
  if (input.manual) {
    if (!input.canManual) return { error: "Diskon manual hanya bisa diberikan staf finance / superstaff." };
    if (!input.manual.reason) return { error: "Tulis alasan diskon manual." };
    const m = input.manual;
    const off = Math.min(left, m.kind === "percent" ? Math.round((left * m.value) / 100) : Math.round(m.value));
    if (off > 0) {
      left -= off;
      notes.push(`Diskon manual ${m.kind === "percent" ? `${m.value}% ` : ""}(${rp(off)}): ${m.reason}`);
    }
  }

  const base = Math.max(0, Math.round(input.base));
  return {
    discount: base - left,
    net: left,
    voucherId,
    note: notes.length ? notes.join(" · ") : null,
  };
}

/** Readable messages for the database's refusals (voucher and quota guards). */
export function explainDiscountError(message: string): string | null {
  if (/voucher_used_up/.test(message)) return "Kuota pemakaian voucher sudah habis.";
  if (/voucher_out_of_window/.test(message)) return "Voucher tidak berlaku hari ini.";
  if (/voucher_retired/.test(message)) return "Voucher sudah tidak berlaku.";
  if (/voucher_wrong_scope/.test(message)) return "Voucher tidak berlaku untuk transaksi ini.";
  if (/voucher_not_found/.test(message)) return "Voucher tidak ditemukan di site ini.";
  if (/pass_quota_exceeded/.test(message)) return "Jatah bulanan membership ini sudah terpakai. Coba lagi.";
  if (/discount_exceeds_total/.test(message)) return "Diskon melebihi total penjualan.";
  return null;
}
