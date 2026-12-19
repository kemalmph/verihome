"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, requireSiteAccess, siteIdOf } from "@/lib/auth/site-access";
import { canSeeDocumentKind, hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";

/**
 * One booking, and what it actually cost.
 *
 * The margin on a meeting-room booking is the rate less what was handed out
 * with it. Without the consumables, every booking looks equally profitable,
 * which is the same as having no margin at all.
 *
 * Phase 3: every action takes the site from the reservation (or item row,
 * or document) in the database and checks access there. A site id from the
 * client only ever narrows: when it disagrees with the record, not-found.
 */


/** An embedded PostgREST row, whether it arrived as an object or a 1-element array. */
function first<T>(v: unknown): T | null {
  if (v == null) return null;
  return (Array.isArray(v) ? (v[0] ?? null) : v) as T | null;
}

export interface ResItem {
  id: string;
  name: string;
  qty: number;
  cost_price: number;
  sell_price: number;
  included: boolean;
  notes: string | null;
}

export interface ResDocument {
  id: string;
  kind: string;
  title: string | null;
  file_name: string;
  size_bytes: number;
  created_at: string;
}

export interface ReservationDetail {
  id: string;
  reservation_code: string;
  site_id: string;
  site_slug: string;
  site_name: string;
  unit_name: string;
  unit_type: string;
  who: string;
  /** The Cosystem account holding it, when there is one (a register contract may name its tenant only). */
  account: { name: string | null; email: string | null } | null;
  contract_ref: string | null;
  /** How the unit was let when this was booked (snapshot on the row). */
  letting_mode: string;
  seats: number;
  tenant_contact: string | null;
  notes: string | null;
  event_id: string | null;
  /** Where it was booked (desk, member panel, marketplace), and a marketplace booking's approval (Tahap 3). */
  source: "desk" | "member" | "marketplace";
  approval: "awaiting" | "approved" | "rejected" | null;
  approval_at: string | null;
  expires_at: string | null;
  reject_reason: string | null;
  /** From the ledger, when a paid booking was cancelled: what went back, what was kept. */
  refunded: number | null;
  fee_kept: number | null;
  /** Money received so far (from the ledger), and what is still owed. */
  paid_total: number;
  outstanding: number;
  payments: { id: string; amount: number; paid_on: string; notes: string | null; instalment_seq: number | null; payment_method: string | null; channel_label: string | null }[];
  /** The site's active payment channels (20261215090000). */
  payment_channels: PaymentChannelOption[];
  /** Discounts taken off total_price, and what the membership quota covered. */
  discount_amount: number;
  discount_note: string | null;
  pass_units: number;
  instalments: { id: string; seq: number; due_date: string; amount: number; status: string; paid_at: string | null }[];
  /** A contract's months: how many, how many recognised as revenue, and how much. Null for a short booking. */
  months: { total: number; recognised: number; recognised_amount: number } | null;
  starts_at: string;
  ends_at: string;
  status: string;
  payment_status: string;
  /** NILAI KONTRAK — the whole term. */
  total_price: number;
  /** The agreed rate, per the unit's own period (per month for a lease). */
  monthly_rate: number;
  /** The unit's asking rate, for comparison. */
  list_price: number | null;
  utilities_included: boolean;
  event_title: string | null;
  membership_holder: string | null;
  /** The bundle it was sold from, and the other bookings of the same sale (20261206090000). */
  bundle: { name: string; siblings: { id: string; code: string; unit_name: string; starts_at: string; ends_at: string; status: string }[] } | null;
  items: ResItem[];
  documents: ResDocument[];
  /**
   * What the consumables cost, what they brought in, and the margin. Null
   * unless the viewer holds site.revenue (the site owner, global finance).
   */
  cogs: number | null;
  /** The unit's own cost for this booking (HPP, 20261205090000); part of cogs. */
  unit_cost_total: number | null;
  item_sales: number | null;
  /** Room rate plus items sold, less what the items cost. */
  margin: number | null;
  /** The viewer's permissions on this reservation's site, for the page to choose what to show. */
  perms: SitePermission[];
}

export async function getReservationDetail(reservationId: string): Promise<ReservationDetail | null> {
  // Site from the reservation itself. Throws NotFoundError for no access.
  const access = await requireRecordAccess("reservation", reservationId, "site.reservations.view");
  const seeMoney = hasSitePermission(access.perms, "site.revenue");
  const admin = createAdminClient();

  const { data: r } = await admin
    .from("unit_reservations")
    .select(`
      id, reservation_code, unit_id, tenant_name, tenant_contact, notes, user_id, contract_ref,
      letting_mode, seats, starts_at, ends_at, status, payment_status, total_price, unit_price, utilities_included,
      event_id, membership_id, discount_amount, discount_note, pass_units, cost_total, bundle_group_id,
      source, approval, approval_at, expires_at, reject_reason,
      site_bundles(name),
      lettable_units!inner(name, unit_type, site_id, price, sites!inner(id, name, slug)),
      events(title),
      memberships(member_name),
      users(name, email)
    `)
    .eq("id", reservationId)
    .maybeSingle();
  if (!r) return null;

  const unit = first<{
    name: string; unit_type: string; site_id: string; price: number | null;
    sites: { id: string; name: string; slug: string } | { id: string; name: string; slug: string }[];
  }>(r.lettable_units)!;
  const site = first<{ id: string; name: string; slug: string }>(unit.sites)!;

  const { data: itemRows } = await admin
    .from("reservation_items")
    .select("id, name, qty, cost_price, sell_price, included, notes")
    .eq("reservation_id", reservationId)
    .order("created_at");

  const items: ResItem[] = (itemRows ?? []).map((i) => ({
    id: i.id,
    name: i.name,
    qty: Number(i.qty),
    cost_price: Number(i.cost_price),
    sell_price: Number(i.sell_price),
    included: i.included,
    notes: i.notes,
  }));

  const { data: docRows } = await admin
    .from("coworking_documents")
    .select("id, kind, title, file_name, size_bytes, created_at")
    .eq("reservation_id", reservationId)
    .order("created_at", { ascending: false });

  // Documents by kind: finance sees invoices and receipts; contracts and IDs
  // need site.documents.
  const docs = (docRows ?? []).filter((d) => canSeeDocumentKind(access.perms, d.kind));

  // A paid booking that was cancelled: the refund and any fee kept live in
  // the ledger, not on the row, so they are read from there.
  const { data: refundLegs } = await admin
    .from("ledger_entries")
    .select("account, direction, amount")
    .eq("reservation_id", reservationId)
    .eq("event_type", "reservation_refund_issued");
  const legs = refundLegs ?? [];
  const sumOf = (account: string) =>
    legs.filter((l) => l.account === account && l.direction === "credit").reduce((n, l) => n + Number(l.amount), 0);
  const refunded = legs.length ? sumOf("cash") : null;
  const fee_kept = legs.length ? sumOf("revenue_coworking") : null;

  const [{ data: paidRows }, { data: payRows }, { data: instRows }, { data: periodRows }, { data: channelRows }] = await Promise.all([
    // Net of credits: a book correction (20270103090000) reverses a payment
    // with a cash credit and posts it again, so debits alone would count it twice.
    admin.from("ledger_entries").select("amount, direction")
      .eq("reservation_id", reservationId).eq("event_type", "reservation_payment_received")
      .eq("account", "cash"),
    admin.from("reservation_payments").select("id, amount, paid_on, notes, instalment_id, payment_method, site_payment_channels(label)")
      .eq("reservation_id", reservationId).order("paid_on").order("created_at"),
    admin.from("reservation_instalments").select("id, seq, due_date, amount, status, paid_at")
      .eq("reservation_id", reservationId).order("seq"),
    admin.from("reservation_periods").select("amount, recognised_at").eq("reservation_id", reservationId),
    admin.from("site_payment_channels").select("id, label, method")
      .eq("site_id", site.id).eq("is_active", true).eq("kind", "manual").order("sort_order").order("created_at"),
  ]);
  const paid_total = (paidRows ?? []).reduce((n, x) => n + (x.direction === "debit" ? 1 : -1) * Number(x.amount), 0);
  const instalments = (instRows ?? []).map((i) => ({
    id: i.id as string, seq: Number(i.seq), due_date: i.due_date as string, amount: Number(i.amount),
    status: i.status as string, paid_at: (i.paid_at as string | null) ?? null,
  }));
  const seqOf = new Map(instalments.map((i) => [i.id, i.seq]));
  const payments = (payRows ?? []).map((x) => ({
    id: x.id as string, amount: Number(x.amount), paid_on: x.paid_on as string, notes: (x.notes as string | null) ?? null,
    instalment_seq: x.instalment_id ? seqOf.get(x.instalment_id as string) ?? null : null,
    payment_method: (x.payment_method as string | null) ?? null,
    channel_label: first<{ label: string }>(x.site_payment_channels)?.label ?? null,
  }));
  const months = (periodRows ?? []).length
    ? {
        total: periodRows!.length,
        recognised: periodRows!.filter((x) => x.recognised_at).length,
        recognised_amount: periodRows!.filter((x) => x.recognised_at).reduce((n, x) => n + Number(x.amount), 0),
      }
    : null;

  let bundle: ReservationDetail["bundle"] = null;
  const bundleName = first<{ name: string }>(r.site_bundles)?.name ?? null;
  if (bundleName) {
    const { data: sib } = r.bundle_group_id
      ? await admin.from("unit_reservations")
          .select("id, reservation_code, starts_at, ends_at, status, lettable_units(name)")
          .eq("bundle_group_id", r.bundle_group_id).neq("id", r.id).order("starts_at")
      : { data: [] };
    bundle = {
      name: bundleName,
      siblings: (sib ?? []).map((x) => ({
        id: x.id, code: x.reservation_code, starts_at: x.starts_at, ends_at: x.ends_at, status: x.status,
        unit_name: first<{ name: string }>(x.lettable_units)?.name ?? "—",
      })),
    };
  }

  const unitCost = Number(r.cost_total ?? 0);
  const cogs = items.reduce((n, i) => n + i.qty * i.cost_price, 0) + unitCost;
  const item_sales = items.reduce((n, i) => n + i.qty * i.sell_price, 0);
  const total = Number(r.total_price);

  return {
    id: r.id,
    reservation_code: r.reservation_code,
    site_id: site.id,
    site_slug: site.slug,
    site_name: site.name,
    unit_name: unit.name,
    unit_type: unit.unit_type,
    who: r.tenant_name ?? first<{ name: string | null }>(r.users)?.name ?? (r.user_id ? "Akun terdaftar" : "—"),
    account: r.user_id
      ? { name: first<{ name: string | null }>(r.users)?.name ?? null, email: first<{ email: string | null }>(r.users)?.email ?? null }
      : null,
    contract_ref: r.contract_ref,
    letting_mode: r.letting_mode,
    seats: Number(r.seats ?? 1),
    tenant_contact: r.tenant_contact ?? null,
    notes: r.notes ?? null,
    event_id: r.event_id ?? null,
    source: (r.source ?? "desk") as "desk" | "member" | "marketplace",
    approval: (r.approval ?? null) as "awaiting" | "approved" | "rejected" | null,
    approval_at: r.approval_at ?? null,
    expires_at: r.expires_at ?? null,
    reject_reason: r.reject_reason ?? null,
    refunded,
    fee_kept,
    paid_total,
    outstanding: Math.max(0, Number(r.total_price) - paid_total),
    payments,
    instalments,
    months,
    starts_at: r.starts_at,
    ends_at: r.ends_at,
    status: r.status,
    payment_status: r.payment_status,
    total_price: total,
    monthly_rate: Number(r.unit_price ?? 0),
    list_price: unit.price === null || unit.price === undefined ? null : Number(unit.price),
    utilities_included: r.utilities_included,
    // PostgREST returns an embedded row as an object or a one-element array
    // depending on how it infers the relationship, and the generated types
    // say array. Taking the first of either is the shape-agnostic read; a
    // cast would compile and then be undefined at runtime.
    event_title: first<{ title: string }>(r.events)?.title ?? null,
    membership_holder: first<{ member_name: string | null }>(r.memberships)?.member_name ?? null,
    bundle,
    // Item lines carry cost prices; without site.revenue they go out
    // without them.
    items: seeMoney ? items : items.map((i) => ({ ...i, cost_price: 0 })),
    documents: docs.map((d) => ({ ...d, size_bytes: Number(d.size_bytes) })),
    cogs: seeMoney ? cogs : null,
    unit_cost_total: seeMoney ? unitCost : null,
    payment_channels: (channelRows ?? []) as PaymentChannelOption[],
    discount_amount: Number(r.discount_amount ?? 0),
    discount_note: (r.discount_note as string | null) ?? null,
    pass_units: Number(r.pass_units ?? 0),
    item_sales: seeMoney ? item_sales : null,
    margin: seeMoney ? total + item_sales - cogs : null,
    perms: access.perms,
  };
}

/** The catalog a booking at this site can draw from: the site's items plus the all-sites ones. */
export async function listItems(siteId: string) {
  const access = await requireSiteAccess(siteId, ["site.reservations", "site.catalog"]);
  // Cost prices go to whoever keeps the catalog (site.catalog) or reads
  // revenue (site.revenue); front office picks items by name and sell price.
  const seeCost = hasSitePermission(access.perms, ["site.catalog", "site.revenue"]);
  const admin = createAdminClient();
  const { data } = await admin
    .from("items")
    .select("id, name, unit, cost_price, sell_price, kind, notes")
    .or(`site_id.eq.${siteId},site_id.is.null`)
    .eq("status", "active")
    .order("name");
  return (data ?? []).map((i) => ({
    ...i, cost_price: seeCost ? Number(i.cost_price) : 0, sell_price: Number(i.sell_price),
  }));
}

export async function createItem(siteId: string, fd: FormData) {
  try { await requireSiteAccess(siteId, "site.catalog"); } catch { return { error: "Not found." }; }
  const admin = createAdminClient();

  const name = ((fd.get("name") as string) ?? "").trim();
  if (!name) return { error: "Nama item harus diisi." };

  const n = (k: string) => {
    const v = ((fd.get(k) as string) ?? "").trim();
    const x = Number(v.replace(/[^\d.-]/g, ""));
    return Number.isFinite(x) && x >= 0 ? x : 0;
  };

  const { error } = await admin.from("items").insert({
    site_id: siteId,
    name,
    kind: (fd.get("kind") as string) || "consumable",
    unit: ((fd.get("unit") as string) ?? "pcs").trim() || "pcs",
    cost_price: n("cost_price"),
    sell_price: n("sell_price"),
  });
  if (error) return { error: error.message };
  return { success: true };
}

export async function addReservationItem(reservationId: string, fd: FormData) {
  let siteId: string;
  try { siteId = (await requireRecordAccess("reservation", reservationId, "site.reservations")).siteId; }
  catch { return { error: "Not found." }; }
  const admin = createAdminClient();

  const qty = Number(((fd.get("qty") as string) ?? "1").replace(/[^\d.]/g, "")) || 0;
  if (qty <= 0) return { error: "Jumlah harus lebih dari nol." };

  const included = fd.get("included") === "on" || fd.get("included") === "true";
  const itemId = ((fd.get("item_id") as string) ?? "").trim();

  let name = ((fd.get("name") as string) ?? "").trim();
  let cost_price = Number(((fd.get("cost_price") as string) ?? "0").replace(/[^\d.]/g, "")) || 0;
  let sell_price = Number(((fd.get("sell_price") as string) ?? "0").replace(/[^\d.]/g, "")) || 0;

  if (itemId) {
    const { data: item } = await admin
      .from("items").select("name, cost_price, sell_price, site_id").eq("id", itemId).maybeSingle();
    // The item must be this reservation's site's, or one sold at every site
    // (site_id null). Another site's catalog is not-found, not "wrong site".
    if (!item || (item.site_id !== null && item.site_id !== siteId)) return { error: "Not found." };
    // Snapshot: a supplier raising the price of water in April must not change
    // what a booking in March cost.
    name = item.name;
    cost_price = Number(item.cost_price);
    sell_price = Number(item.sell_price);
  }
  if (!name) return { error: "Pilih item atau isi namanya." };

  // Bundled means not charged. The CHECK enforces it too, but a sentence is
  // better than a constraint violation shown to an operator.
  if (included) sell_price = 0;

  const { error } = await admin.from("reservation_items").insert({
    reservation_id: reservationId,
    item_id: itemId || null,
    name, qty, cost_price, sell_price, included,
    notes: ((fd.get("notes") as string) ?? "").trim() || null,
  });
  if (error) return { error: error.message };

  revalidatePath(`/site/booking/${reservationId}`);
  return { success: true };
}

export async function removeReservationItem(reservationId: string, itemRowId: string) {
  // The row's own reservation's site; a reservationId that disagrees is not-found.
  try {
    const rowSite = await siteIdOf("reservation_item", itemRowId);
    const resSite = await siteIdOf("reservation", reservationId);
    if (!rowSite || rowSite !== resSite) return { error: "Not found." };
    await requireSiteAccess(rowSite, "site.reservations");
  } catch { return { error: "Not found." }; }
  const admin = createAdminClient();
  const { error } = await admin
    .from("reservation_items").delete().eq("id", itemRowId).eq("reservation_id", reservationId);
  if (error) return { error: error.message };
  revalidatePath(`/site/booking/${reservationId}`);
  return { success: true };
}

export async function setReservationUtilities(reservationId: string, included: boolean) {
  try { await requireRecordAccess("reservation", reservationId, "site.reservations"); } catch { return { error: "Not found." }; }
  const admin = createAdminClient();
  const { error } = await admin
    .from("unit_reservations").update({ utilities_included: included }).eq("id", reservationId);
  if (error) return { error: error.message };
  revalidatePath(`/site/booking/${reservationId}`);
  return { success: true };
}

/**
 * Remove a document.
 *
 * The row goes; the object in the bucket stays. That is deliberate for now —
 * a signed contract someone deleted by mistake is not recoverable from a
 * bucket we have already emptied, and orphaned private objects cost pennies.
 * When a real retention policy exists, it sweeps by key.
 */
export async function removeDocument(reservationId: string, documentId: string) {
  try {
    const docSite = await siteIdOf("document", documentId);
    const resSite = await siteIdOf("reservation", reservationId);
    if (!docSite || docSite !== resSite) return { error: "Not found." };
    await requireSiteAccess(docSite, "site.documents");
  } catch { return { error: "Not found." }; }
  const admin = createAdminClient();
  const { error } = await admin
    .from("coworking_documents").delete().eq("id", documentId).eq("reservation_id", reservationId);
  if (error) return { error: error.message };
  revalidatePath(`/site/booking/${reservationId}`);
  return { success: true };
}
