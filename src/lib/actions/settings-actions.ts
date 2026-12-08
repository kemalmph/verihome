"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { serviceFeeRateError, type ServiceFeeRate } from "@/lib/payment/service-fee";

export interface PlatformSettings {
  default_commission_pct: number | null;
  /** Cosystem Pay service fee (20261219090000). */
  service_fee: ServiceFeeRate;
  updated_at: string | null;
  updated_by_name: string | null;
}

/**
 * Reads the single settings row. Returns nulls rather than throwing when the
 * row is somehow missing, so the page renders and says so.
 */
export async function getPlatformSettings(): Promise<PlatformSettings> {
  await requirePermission("platform.settings");
  const admin = createAdminClient();
  const { data } = await admin
    .from("platform_settings")
    .select("default_commission_pct, service_fee_pct, service_fee_min, service_fee_max, updated_at, updated_by")
    .eq("id", 1)
    .maybeSingle();

  let updatedByName: string | null = null;
  if (data?.updated_by) {
    const { data: u } = await admin
      .from("users").select("name, email").eq("id", data.updated_by).maybeSingle();
    updatedByName = u?.name ?? u?.email ?? null;
  }

  return {
    default_commission_pct:
      data?.default_commission_pct == null ? null : Number(data.default_commission_pct),
    service_fee: {
      pct: Number(data?.service_fee_pct ?? 2),
      min: Number(data?.service_fee_min ?? 2000),
      max: Number(data?.service_fee_max ?? 25000),
    },
    updated_at: data?.updated_at ?? null,
    updated_by_name: updatedByName,
  };
}

/**
 * How many bookings a change to the default would NOT affect.
 *
 * The rate is frozen onto each booking when it is taken (migration 028), so a
 * new default applies only to bookings made from now on. The settings page
 * states this with a real number rather than a promise, because "does this
 * change what I already sold?" is the first thing anyone asks.
 */
export async function countBookingsUnaffected(): Promise<number> {
  await requirePermission("platform.settings");
  const admin = createAdminClient();
  const { count } = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .not("commission_pct", "is", null)
    .not("status", "in", '("completed","cancelled","expired")');
  return count ?? 0;
}

export async function saveDefaultCommission(formData: FormData) {
  let caller;
  try { caller = await requirePermission("platform.settings"); } catch (e) { return { error: (e as Error).message }; }

  const raw = String(formData.get("default_commission_pct") ?? "").trim();

  // An empty field means "no default", which is a real choice: bookings on
  // unconfigured properties then post entirely to the owner and get flagged,
  // exactly as they did before this setting existed.
  let pct: number | null = null;
  if (raw !== "") {
    pct = Number(raw.replace(",", "."));
    if (!Number.isFinite(pct)) return { error: "Komisi harus berupa angka." };
    if (pct < 0 || pct > 100) return { error: "Komisi harus antara 0 dan 100 persen." };
    pct = Math.round(pct * 100) / 100;   // numeric(5,2)
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("platform_settings")
    .update({
      default_commission_pct: pct,
      updated_at: new Date().toISOString(),
      updated_by: caller.id,
    })
    .eq("id", 1);

  if (error) return { error: error.message };

  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  return { success: true, saved: pct };
}

/**
 * The Cosystem Pay service fee: percent of the bill, floor and ceiling, in
 * rupiah. Applies to payments made through Cosystem Pay from now on; once
 * Cosystem Pay exists each payment intent copies the fee it was issued with.
 */
export async function saveServiceFee(formData: FormData) {
  let caller;
  try { caller = await requirePermission("platform.settings"); } catch (e) { return { error: (e as Error).message }; }

  const num = (k: string) => {
    const raw = String(formData.get(k) ?? "").trim().replace(/\./g, "").replace(",", ".");
    return raw === "" ? NaN : Number(raw);
  };
  const pctRaw = String(formData.get("service_fee_pct") ?? "").trim().replace(",", ".");
  const rate: ServiceFeeRate = {
    pct: pctRaw === "" ? NaN : Math.round(Number(pctRaw) * 100) / 100,   // numeric(5,2)
    min: num("service_fee_min"),
    max: num("service_fee_max"),
  };
  const invalid = serviceFeeRateError(rate);
  if (invalid) return { error: invalid };

  const { error } = await createAdminClient()
    .from("platform_settings")
    .update({
      service_fee_pct: rate.pct,
      service_fee_min: rate.min,
      service_fee_max: rate.max,
      updated_at: new Date().toISOString(),
      updated_by: caller.id,
    })
    .eq("id", 1);
  if (error) return { error: error.message };

  revalidatePath("/admin/settings");
  return { success: true as const, saved: rate };
}
