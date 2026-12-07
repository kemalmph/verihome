"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { NotFoundError } from "@/lib/auth/guards";
import { explainPaymentChannelError } from "@/lib/coworking/payment-channels";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import {
  buildStatement, holderInfo, loadFolio,
  type Folio, type FolioHolder, type FolioStatement, type FolioSummary,
} from "@/lib/coworking/folio-read";

/**
 * Member folios — the guest ledger (20261202090000).
 *
 * A folio belongs to a site member or to a member group (the company).
 * Charging happens where the thing is sold (createSiteSale,
 * createSiteReservation, with a `folio` field); here are reading a folio,
 * listing them, taking a payment and setting a credit limit.
 *
 *   getFolio, listFolios     site.billing or site.members (the desk sees a
 *                            member's tab; it does not take the money).
 *   recordFolioPayment       site.billing.
 *   setCreditLimit           site.billing.
 *
 * Holder ids from the client are always checked against the site in the
 * database (the functions refuse another site's holder as folio_not_found).
 */

export type {
  FolioHolder, FolioAdjustment, FolioCharge, FolioPayment, Folio, FolioSummary, StatementLine, FolioStatement,
} from "@/lib/coworking/folio-read";


/** Throws not-found for a holder of another site, as for no access at all. */
export async function getFolio(siteId: string, holder: FolioHolder): Promise<Folio> {
  await requireSiteAccess(siteId, ["site.billing", "site.members"]);
  const folio = await loadFolio(siteId, holder);
  if (!folio) throw new NotFoundError();
  return folio;
}

/** Every folio at the site with something owed or pending, largest first. */
export async function listFolios(siteId: string): Promise<FolioSummary[]> {
  await requireSiteAccess(siteId, ["site.billing", "site.members"]);
  const admin = createAdminClient();
  const { data } = await admin.from("folio_charges")
    .select("site_member_id, group_id, amount, paid_amount, adjusted_amount, status")
    .eq("site_id", siteId).in("status", ["pending", "open"]);
  const acc = new Map<string, { holder: FolioHolder; owed: number; pending: number }>();
  for (const c of data ?? []) {
    const holder: FolioHolder = c.site_member_id ? { kind: "member", id: c.site_member_id } : { kind: "group", id: c.group_id! };
    const key = `${holder.kind}:${holder.id}`;
    const a = acc.get(key) ?? { holder, owed: 0, pending: 0 };
    if (c.status === "open") a.owed += Number(c.amount) - Number(c.paid_amount) - Number(c.adjusted_amount);
    else a.pending += Number(c.amount);
    acc.set(key, a);
  }
  const out: FolioSummary[] = [];
  for (const a of acc.values()) {
    const info = await holderInfo(siteId, a.holder);
    if (info) out.push({ ...a, name: info.name, credit_limit: info.credit_limit });
  }
  return out.sort((x, y) => (y.owed + y.pending) - (x.owed + x.pending));
}

const explainFolio = (m: string) => {
  const lim = m.match(/credit_limit: ([\d.]+) of ([\d.]+)/);
  if (lim) {
    const rp = (x: string) => `Rp${Math.round(Number(x)).toLocaleString("id-ID")}`;
    return `Melebihi batas kredit folio (${rp(lim[2])}; sudah terpakai ${rp(lim[1])}).`;
  }
  if (/folio_inactive/.test(m)) return "Folio ini tidak aktif (member nonaktif atau team diarsipkan).";
  if (/folio_not_found/.test(m)) return "Not found.";
  if (/nothing_owed/.test(m)) return "Tidak ada tagihan yang sudah jatuh di folio ini.";
  const owed = m.match(/overpayment: ([\d.]+)/);
  if (owed) return `Melebihi tagihan folio. Sisa: Rp${Math.round(Number(owed[1])).toLocaleString("id-ID")}.`;
  if (/invalid_amount/.test(m)) return "Jumlah harus rupiah bulat lebih dari Rp0.";
  if (/paid_in_future/.test(m)) return "Tanggal bayar tidak boleh di masa depan.";
  if (/already_partly_paid/.test(m)) return "Sudah ada pembayaran tercatat; tidak bisa dipindah ke folio.";
  if (/already_on_folio/.test(m)) return "Sudah ditagihkan ke folio.";
  if (/charge_not_posted/.test(m)) return "Tagihan ini belum jatuh (tertunda). Batalkan booking atau membership-nya bila tidak jadi.";
  if (/reason_required/.test(m)) return "Isi alasan koreksi atau refund.";
  const ce = m.match(/correction_exceeds_owed: ([\d.]+)/);
  if (ce) return `Koreksi melebihi sisa tagihan (Rp${Math.round(Number(ce[1])).toLocaleString("id-ID")}).`;
  const re = m.match(/refund_exceeds_paid: ([\d.]+)/);
  if (re) return `Refund melebihi yang sudah dibayar (Rp${Math.round(Number(re[1])).toLocaleString("id-ID")}).`;
  return m;
};

export async function explainFolioError(message: string) { return explainFolio(message); }

function parseHolder(fd: FormData): FolioHolder | null {
  const kind = String(fd.get("holder_kind") ?? "");
  const id = String(fd.get("holder_id") ?? "");
  if ((kind !== "member" && kind !== "group") || !id) return null;
  return { kind, id };
}

/** A payment on a folio: allocated to its oldest posted charges. site.billing. */
export async function recordFolioPayment(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.billing");
    const holder = parseHolder(fd);
    if (!holder || !(await holderInfo(siteId, holder))) return { error: "Not found." };
    const admin = createAdminClient();
    const { data: site } = await admin.from("sites").select("owner_id, slug").eq("id", siteId).maybeSingle();
    if (site?.owner_id) {
      return { error: "Site ini milik pihak lain. Pembayaran belum bisa dicatat sampai aturan bagi hasilnya diputuskan." };
    }
    const raw = String(fd.get("amount") ?? "").replace(/[^\d]/g, "");
    if (!raw) return { error: "Isi jumlah yang dibayar." };
    const paidOn = String(fd.get("paid_on") ?? "").trim() || null;
    if (paidOn && !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return { error: "Tanggal bayar tidak valid." };
    const channelId = String(fd.get("payment_channel_id") ?? "");
    if (!looksLikeUuid(channelId)) return { error: "Pilih kanal pembayaran." };
    const { error } = await admin.rpc("record_folio_payment_via", {
      p_channel_id: channelId,
      p_site_id: siteId,
      p_site_member_id: holder.kind === "member" ? holder.id : null,
      p_group_id: holder.kind === "group" ? holder.id : null,
      p_amount: Number(raw), p_paid_on: paidOn,
      p_notes: String(fd.get("notes") ?? "").trim() || null,
      p_actor: access.actor.userId,
    });
    if (error) return { error: explainPaymentChannelError(error.message) ?? explainFolio(error.message) };
    revalidatePath(`/site/${site?.slug ?? siteId}/folio`);
    return { success: true as const };
  });
}

/** Set or clear (empty) a holder's credit limit. site.billing. */
export async function setCreditLimit(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.billing");
    const holder = parseHolder(fd);
    if (!holder) return { error: "Not found." };
    const raw = String(fd.get("credit_limit") ?? "").replace(/[^\d]/g, "");
    const limit = raw === "" ? null : Number(raw);
    const admin = createAdminClient();
    const table = holder.kind === "member" ? "site_members" : "site_member_groups";
    const { data, error } = await admin.from(table).update({ credit_limit: limit })
      .eq("id", holder.id).eq("site_id", siteId).select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "Not found." };
    return { success: true as const };
  });
}

/**
 * Correct a posted charge (take off part or all of what is still owed) or
 * refund money received on it. A reversing entry each time (20261202120000);
 * the reason is required and kept. site.billing.
 */
export async function adjustFolioCharge(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.billing");
    const chargeId = String(fd.get("charge_id") ?? "");
    const admin = createAdminClient();
    const { data: c } = /^[0-9a-f-]{36}$/.test(chargeId)
      ? await admin.from("folio_charges").select("id, site_id").eq("id", chargeId).maybeSingle()
      : { data: null };
    if (!c || c.site_id !== siteId) return { error: "Not found." };
    const { data: site } = await admin.from("sites").select("owner_id, slug").eq("id", siteId).maybeSingle();
    if (site?.owner_id) {
      return { error: "Site ini milik pihak lain. Koreksi belum bisa dicatat sampai aturan bagi hasilnya diputuskan." };
    }
    const kind = String(fd.get("kind") ?? "");
    if (kind !== "correction" && kind !== "refund") return { error: "Jenis tidak dikenal." };
    const raw = String(fd.get("amount") ?? "").replace(/[^\d]/g, "");
    if (!raw) return { error: "Isi jumlahnya." };
    const { error } = await admin.rpc("adjust_folio_charge", {
      p_charge_id: chargeId, p_kind: kind, p_amount: Number(raw),
      p_reason: String(fd.get("reason") ?? "").trim(), p_actor: access.actor.userId,
    });
    if (error) return { error: explainFolio(error.message) };
    revalidatePath(`/site/${site?.slug ?? siteId}/folio`);
    return { success: true as const };
  });
}

/**
 * A statement for printing (20261202120000): opening balance, every movement
 * between from and to (Jakarta dates, inclusive), closing balance.
 */
export async function getFolioStatement(siteId: string, holder: FolioHolder, from: string, to: string): Promise<FolioStatement> {
  return buildStatement(await getFolio(siteId, holder), from, to);
}
