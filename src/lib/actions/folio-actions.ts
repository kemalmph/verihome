"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { NotFoundError } from "@/lib/auth/guards";
import { explainPaymentMethodError, isPaymentMethod } from "@/lib/coworking/payment-methods";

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

export type FolioHolder = { kind: "member" | "group"; id: string };

export interface FolioAdjustment {
  id: string;
  kind: "correction" | "refund";
  amount: number;
  reason: string;
  created_at: string;
}

export interface FolioCharge {
  id: string;
  description: string;
  amount: number;
  paid_amount: number;
  /** Taken off by corrections (20261202120000). */
  adjusted_amount: number;
  /** Paid back by refunds. */
  refunded_amount: number;
  adjustments: FolioAdjustment[];
  status: "pending" | "open" | "paid" | "void";
  created_at: string;
  posted_at: string | null;
  /** Where it came from: a booking code (links to its page) or a sale code. */
  booking_code: string | null;
  sale_code: string | null;
  /** For a sale: its lines, "2× Kopi, 10× Print". */
  detail: string | null;
}

export interface FolioPayment { id: string; amount: number; paid_on: string; notes: string | null }

export interface Folio {
  holder: FolioHolder;
  name: string;
  /** Member: their group's name, if any. Group: its invoice name. */
  sub: string | null;
  credit_limit: number | null;
  /** Posted and unpaid. */
  owed: number;
  /** Bookings not yet used (nothing posted). */
  pending: number;
  charges: FolioCharge[];
  payments: FolioPayment[];
}

export interface FolioSummary { holder: FolioHolder; name: string; owed: number; pending: number; credit_limit: number | null }

const one = <T,>(v: unknown) => (Array.isArray(v) ? (v[0] ?? null) : v) as T | null;
const holderCol = (h: FolioHolder) => (h.kind === "member" ? "site_member_id" : "group_id");

async function holderInfo(siteId: string, h: FolioHolder) {
  const admin = createAdminClient();
  if (h.kind === "member") {
    const { data: m } = await admin.from("site_members")
      .select("id, site_id, user_id, credit_limit, group_id, site_member_groups(name)")
      .eq("id", h.id).eq("site_id", siteId).maybeSingle();
    if (!m) return null;
    const { data: u } = await admin.from("users").select("name, email").eq("id", m.user_id).maybeSingle();
    return {
      name: (u?.name as string | null) ?? (u?.email as string | null) ?? "Member",
      sub: one<{ name: string }>(m.site_member_groups)?.name ?? null,
      credit_limit: m.credit_limit === null ? null : Number(m.credit_limit),
    };
  }
  const { data: g } = await admin.from("site_member_groups")
    .select("id, name, billing_name, credit_limit").eq("id", h.id).eq("site_id", siteId).maybeSingle();
  if (!g) return null;
  return { name: g.name as string, sub: (g.billing_name as string | null) ?? null, credit_limit: g.credit_limit === null ? null : Number(g.credit_limit) };
}

/** Throws not-found for a holder of another site, as for no access at all. */
export async function getFolio(siteId: string, holder: FolioHolder): Promise<Folio> {
  await requireSiteAccess(siteId, ["site.billing", "site.members"]);
  const info = await holderInfo(siteId, holder);
  if (!info) throw new NotFoundError();
  const admin = createAdminClient();
  const [{ data: charges }, { data: payments }] = await Promise.all([
    admin.from("folio_charges")
      .select("id, description, amount, paid_amount, adjusted_amount, refunded_amount, status, created_at, posted_at, unit_reservations(reservation_code), site_sales(sale_code, site_sale_items(name, qty)), folio_adjustments(id, kind, amount, reason, created_at)")
      .eq("site_id", siteId).eq(holderCol(holder), holder.id)
      .order("created_at", { ascending: false }),
    admin.from("folio_payments").select("id, amount, paid_on, notes")
      .eq("site_id", siteId).eq(holderCol(holder), holder.id)
      .order("paid_on", { ascending: false }).order("created_at", { ascending: false }),
  ]);
  const list: FolioCharge[] = (charges ?? []).map((c) => {
    const r = one<{ reservation_code: string }>(c.unit_reservations);
    const s = one<{ sale_code: string; site_sale_items: { name: string; qty: number }[] }>(c.site_sales);
    return {
      id: c.id, description: c.description, amount: Number(c.amount), paid_amount: Number(c.paid_amount),
      adjusted_amount: Number(c.adjusted_amount), refunded_amount: Number(c.refunded_amount),
      adjustments: ((c.folio_adjustments ?? []) as { id: string; kind: "correction" | "refund"; amount: number; reason: string; created_at: string }[])
        .map((a) => ({ ...a, amount: Number(a.amount) }))
        .sort((a, z) => a.created_at.localeCompare(z.created_at)),
      status: c.status as FolioCharge["status"], created_at: c.created_at, posted_at: c.posted_at,
      booking_code: r?.reservation_code ?? null, sale_code: s?.sale_code ?? null,
      detail: s ? s.site_sale_items.map((l) => `${Number(l.qty).toLocaleString("id-ID")}× ${l.name}`).join(", ") : null,
    };
  });
  return {
    holder, ...info,
    owed: list.filter((c) => c.status === "open").reduce((n, c) => n + c.amount - c.paid_amount - c.adjusted_amount, 0),
    pending: list.filter((c) => c.status === "pending").reduce((n, c) => n + c.amount, 0),
    charges: list,
    payments: (payments ?? []).map((p) => ({ id: p.id, amount: Number(p.amount), paid_on: p.paid_on, notes: p.notes })),
  };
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
  if (/folio_inactive/.test(m)) return "Folio ini tidak aktif (member nonaktif atau grup diarsipkan).";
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
    const method = String(fd.get("payment_method") ?? "");
    if (!isPaymentMethod(method)) return { error: "Pilih metode bayar." };
    const { error } = await admin.rpc("record_folio_payment_by", {
      p_method: method,
      p_site_id: siteId,
      p_site_member_id: holder.kind === "member" ? holder.id : null,
      p_group_id: holder.kind === "group" ? holder.id : null,
      p_amount: Number(raw), p_paid_on: paidOn,
      p_notes: String(fd.get("notes") ?? "").trim() || null,
      p_actor: access.actor.userId,
    });
    if (error) return { error: explainPaymentMethodError(error.message) ?? explainFolio(error.message) };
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

export interface StatementLine {
  date: string;
  kind: "charge" | "payment" | "correction" | "refund";
  description: string;
  /** Effect on what the holder owes: + charge, − payment / correction, 0 refund. */
  amount: number;
  effect: number;
}

export interface FolioStatement {
  folio: Folio;
  from: string;
  to: string;
  opening: number;
  lines: StatementLine[];
  closing: number;
  /** Charges not yet due (bookings not used, membership months not served). */
  upcoming: { description: string; amount: number }[];
}

/**
 * A statement for printing (20261202120000): opening balance, every movement
 * between from and to (Jakarta dates, inclusive), closing balance. Built from
 * the folio's own rows, which mirror its ledger entries one for one.
 */
export async function getFolioStatement(siteId: string, holder: FolioHolder, from: string, to: string): Promise<FolioStatement> {
  const folio = await getFolio(siteId, holder);
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(iso));
  const all: StatementLine[] = [];
  for (const c of folio.charges) {
    if (c.posted_at) {
      all.push({ date: day(c.posted_at), kind: "charge", description: c.detail ? `${c.description} — ${c.detail}` : c.description, amount: c.amount, effect: c.amount });
    }
    for (const a of c.adjustments) {
      all.push({
        date: day(a.created_at), kind: a.kind,
        description: `${a.kind === "correction" ? "Koreksi" : "Refund"} ${c.description}: ${a.reason}`,
        amount: a.amount, effect: a.kind === "correction" ? -a.amount : 0,
      });
    }
  }
  for (const p of folio.payments) {
    all.push({ date: p.paid_on, kind: "payment", description: p.notes ? `Pembayaran — ${p.notes}` : "Pembayaran", amount: p.amount, effect: -p.amount });
  }
  all.sort((a, z) => a.date.localeCompare(z.date) || (a.kind === "payment" ? 1 : 0) - (z.kind === "payment" ? 1 : 0));
  const opening = all.filter((l) => l.date < from).reduce((n, l) => n + l.effect, 0);
  const lines = all.filter((l) => l.date >= from && l.date <= to);
  const closing = opening + lines.reduce((n, l) => n + l.effect, 0);
  return {
    folio, from, to, opening, lines, closing,
    upcoming: folio.charges.filter((c) => c.status === "pending").map((c) => ({ description: c.description, amount: c.amount })),
  };
}
