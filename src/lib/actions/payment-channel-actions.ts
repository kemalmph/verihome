"use server";

import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { isPaymentMethod } from "@/lib/coworking/payment-methods";
import type { PaymentChannel, PaymentChannelOption } from "@/lib/coworking/payment-channels";

/**
 * A site's payment channels (20261215090000, owner 7 Dec 2026): where its
 * money comes in — "BCA a.n. PT Lokalima", "QRIS kasir", "Tunai". Manual
 * channels only: staff record what came in through them. Cosystem Pay (kind
 * 'cosystem', money through the platform's gateway) comes later and is never
 * made here.
 *
 * Every export of a "use server" file is a public endpoint, so each checks
 * access itself: site.view to read, site.settings to change.
 */

const COLUMNS =
  "id, kind, method, label, bank_name, account_number, account_holder, instructions, show_on_invoice, accepts_proof, is_active, sort_order";

/** Every channel of the site, active first, in the operator's order. site.view. */
export async function listPaymentChannels(siteId: string): Promise<PaymentChannel[]> {
  await requireSiteAccess(siteId, "site.view");
  const { data } = await createAdminClient()
    .from("site_payment_channels").select(COLUMNS)
    .eq("site_id", siteId)
    .order("is_active", { ascending: false }).order("sort_order").order("created_at");
  return (data ?? []) as PaymentChannel[];
}

/** The channels a payment form offers: active, manual, in order. site.view. */
export async function getSitePaymentChannels(siteId: string): Promise<PaymentChannelOption[]> {
  await requireSiteAccess(siteId, "site.view");
  const { data } = await createAdminClient()
    .from("site_payment_channels").select("id, label, method")
    .eq("site_id", siteId).eq("is_active", true).eq("kind", "manual")
    .order("sort_order").order("created_at");
  return (data ?? []) as PaymentChannelOption[];
}

// ─── changes: site.settings ─────────────────────────────────────────────────

export interface PaymentChannelInput {
  label?: unknown;
  method?: unknown;
  bank_name?: unknown;
  account_number?: unknown;
  account_holder?: unknown;
  instructions?: unknown;
  show_on_invoice?: unknown;
  accepts_proof?: unknown;
}

const oneLine = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

type Fields = {
  label: string;
  bank_name: string | null;
  account_number: string | null;
  account_holder: string | null;
  instructions: string | null;
  show_on_invoice: boolean;
  accepts_proof: boolean;
};

function readFields(input: PaymentChannelInput): Fields | { error: string } {
  const label = oneLine(input?.label);
  if (!label) return { error: "Nama kanal wajib diisi." };
  if (label.length > 60) return { error: "Nama kanal maksimal 60 karakter." };
  const bank = oneLine(input?.bank_name);
  if (bank.length > 60) return { error: "Nama bank maksimal 60 karakter." };
  const acct = oneLine(input?.account_number);
  if (acct.length > 40) return { error: "Nomor rekening maksimal 40 karakter." };
  const holder = oneLine(input?.account_holder);
  if (holder.length > 80) return { error: "Nama pemilik rekening maksimal 80 karakter." };
  const instructions = typeof input?.instructions === "string"
    ? input.instructions.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : "";
  if (instructions.length > 1000) return { error: "Instruksi maksimal 1.000 karakter." };
  return {
    label,
    bank_name: bank || null,
    account_number: acct || null,
    account_holder: holder || null,
    instructions: instructions || null,
    show_on_invoice: input?.show_on_invoice === true,
    // Proof is sent from the invoice, so only a channel shown there takes it
    // (site_payment_channels_accepts_proof_check).
    accepts_proof: input?.show_on_invoice === true && input?.accepts_proof === true,
  };
}

function explainWrite(error: { code?: string; message: string }, label: string) {
  if (error.code === "23505") return `Kanal "${label}" sudah ada di site ini.`;
  if (/payment_channel_fixed/.test(error.message)) return "Metode bayar sebuah kanal tidak bisa diubah. Buat kanal baru.";
  return error.message;
}

/** A channel of this site, or null (another site's is not-found, §19.6). */
async function ownChannel(siteId: string, id: string) {
  if (!looksLikeUuid(String(id ?? ""))) return null;
  const { data } = await createAdminClient()
    .from("site_payment_channels").select("id, kind, is_active, label, sort_order")
    .eq("id", id).eq("site_id", siteId).maybeSingle();
  return data;
}

export async function createPaymentChannel(siteId: string, input: PaymentChannelInput) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.settings");
    const method = input?.method;
    if (!isPaymentMethod(method)) return { error: "Pilih metode bayar kanal ini." };
    const f = readFields(input);
    if ("error" in f) return f;
    const admin = createAdminClient();
    const { data: last } = await admin.from("site_payment_channels").select("sort_order")
      .eq("site_id", access.siteId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await admin.from("site_payment_channels")
      .insert({
        site_id: access.siteId, kind: "manual", method, ...f,
        sort_order: Number(last?.sort_order ?? 0) + 1,
        created_by: access.actor.userId,
      })
      .select("id").single();
    if (error) return { error: explainWrite(error, f.label) };
    revalidatePath(`/site/${access.siteId}/payment-channels`);
    return { success: true as const, id: data.id as string };
  });
}

/** Name, account details, instructions and visibility. The method stays. */
export async function updatePaymentChannel(siteId: string, id: string, input: PaymentChannelInput) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.settings");
    const c = await ownChannel(access.siteId, id);
    if (!c) return { error: "Not found." };
    if (c.kind !== "manual") return { error: "Kanal ini diatur oleh sistem." };
    const f = readFields(input);
    if ("error" in f) return f;
    const { error } = await createAdminClient().from("site_payment_channels")
      .update(f).eq("id", c.id).eq("site_id", access.siteId);
    if (error) return { error: explainWrite(error, f.label) };
    revalidatePath(`/site/${access.siteId}/payment-channels`);
    return { success: true as const };
  });
}

/**
 * Switch a channel off or back on. A channel is never deleted: payments
 * already recorded against it point at it. The last active channel stays on,
 * or nobody at the site could record a payment.
 */
export async function setPaymentChannelActive(siteId: string, id: string, active: boolean) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.settings");
    const c = await ownChannel(access.siteId, id);
    if (!c) return { error: "Not found." };
    if (c.kind !== "manual") return { error: "Kanal ini diatur oleh sistem." };
    const admin = createAdminClient();
    if (!active && c.is_active) {
      const { count } = await admin.from("site_payment_channels")
        .select("id", { count: "exact", head: true })
        .eq("site_id", access.siteId).eq("is_active", true).eq("kind", "manual");
      if ((count ?? 0) <= 1) {
        return { error: "Ini kanal aktif terakhir. Tambahkan atau aktifkan kanal lain lebih dulu." };
      }
    }
    const { error } = await admin.from("site_payment_channels")
      .update({ is_active: active === true }).eq("id", c.id).eq("site_id", access.siteId);
    if (error) return { error: explainWrite(error, c.label as string) };
    revalidatePath(`/site/${access.siteId}/payment-channels`);
    return { success: true as const };
  });
}

/** Move a channel one place up or down in the order forms show them. */
export async function movePaymentChannel(siteId: string, id: string, direction: "up" | "down") {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.settings");
    const c = await ownChannel(access.siteId, id);
    if (!c) return { error: "Not found." };
    const admin = createAdminClient();
    const { data: all } = await admin.from("site_payment_channels").select("id, sort_order")
      .eq("site_id", access.siteId).eq("is_active", c.is_active)
      .order("sort_order").order("created_at");
    const list = (all ?? []).map((r) => r.id as string);
    const i = list.indexOf(c.id as string);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= list.length) return { success: true as const };
    [list[i], list[j]] = [list[j], list[i]];
    // Renumber the whole list: older rows may share a sort_order.
    for (let k = 0; k < list.length; k++) {
      const { error } = await admin.from("site_payment_channels")
        .update({ sort_order: k + 1 }).eq("id", list[k]).eq("site_id", access.siteId);
      if (error) return { error: error.message };
    }
    revalidatePath(`/site/${access.siteId}/payment-channels`);
    return { success: true as const };
  });
}
