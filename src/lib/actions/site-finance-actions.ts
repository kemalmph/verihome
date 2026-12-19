"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { requireSiteAccess } from "@/lib/auth/site-access";

/**
 * Bookings at one site that still have money owed: hourly and daily lets
 * taken at the front office (contracts are billed by instalment, which the
 * Billing page reads from getSiteDashboard). Event holds carry no price.
 *
 * Permission: site.billing — the same people who take the payment on the
 * booking's own page. Paid so far is read from the ledger exactly as the
 * booking page reads it (cash debits of reservation_payment_received).
 */
export interface UnpaidBooking {
  id: string;
  code: string;
  who: string;
  unit_name: string;
  starts_at: string;
  ends_at: string;
  status: string;
  payment_status: string;
  total: number;
  paid: number;
  outstanding: number;
}

export async function listUnpaidBookings(siteId: string): Promise<UnpaidBooking[]> {
  await requireSiteAccess(siteId, "site.billing");
  const admin = createAdminClient();

  const { data: units } = await admin.from("lettable_units").select("id, name").eq("site_id", siteId);
  const unitName = new Map((units ?? []).map((u) => [u.id as string, u.name as string]));
  if (unitName.size === 0) return [];

  const { data: rows } = await admin
    .from("unit_reservations")
    .select("id, reservation_code, unit_id, tenant_name, starts_at, ends_at, status, payment_status, total_price, letting_mode")
    .in("unit_id", [...unitName.keys()])
    .in("letting_mode", ["hourly", "daily"])
    .in("status", ["pending", "confirmed", "completed"])
    .in("payment_status", ["unpaid", "partial", "pending_verification"])
    .is("event_id", null)
    .gt("total_price", 0)
    .order("starts_at");
  // Bookings on a member folio are owed on the folio, not here (20261202090000).
  const { data: onFolio } = (rows ?? []).length
    ? await admin.from("folio_charges").select("reservation_id")
        .in("reservation_id", (rows ?? []).map((r) => r.id)).neq("status", "void")
    : { data: [] };
  const folioIds = new Set((onFolio ?? []).map((c) => c.reservation_id as string));
  const list = (rows ?? []).filter((r) => !folioIds.has(r.id));
  if (list.length === 0) return [];

  const { data: pays } = await admin
    .from("ledger_entries").select("reservation_id, amount, direction")
    .in("reservation_id", list.map((r) => r.id))
    .eq("event_type", "reservation_payment_received").eq("account", "cash");
  // Net of credits, as reservation_paid_total: a book correction reverses a
  // payment and posts it again (20270103090000).
  const paidBy = new Map<string, number>();
  for (const p of pays ?? []) {
    const v = (p.direction === "debit" ? 1 : -1) * Number(p.amount);
    paidBy.set(p.reservation_id as string, (paidBy.get(p.reservation_id as string) ?? 0) + v);
  }

  return list.map((r) => {
    const total = Number(r.total_price);
    const paid = paidBy.get(r.id) ?? 0;
    return {
      id: r.id, code: r.reservation_code, who: r.tenant_name ?? "—",
      unit_name: unitName.get(r.unit_id) ?? "—",
      starts_at: r.starts_at, ends_at: r.ends_at, status: r.status, payment_status: r.payment_status,
      total, paid, outstanding: Math.max(0, total - paid),
    };
  });
}

/**
 * Money received at the site between two Jakarta dates, by payment channel
 * (20261215090000) — for reconciling each cash drawer, bank account and
 * QRIS / card settlement. site.billing. A payment without a channel (taken
 * before methods were recorded) has a null channel and method "unrecorded".
 */
export interface ChannelTotal {
  channelId: string | null;
  label: string | null;
  method: string;
  payments: number;
  amount: number;
}

export async function paymentsByChannel(siteId: string, from: string, to: string): Promise<ChannelTotal[]> {
  await requireSiteAccess(siteId, "site.billing");
  const { data } = await createAdminClient().rpc("site_payments_by_channel", {
    p_site_id: siteId, p_from: from, p_to: to,
  });
  return ((data ?? []) as { channel_id: string | null; label: string | null; payment_method: string; payments: number; amount: number }[])
    .map((r) => ({
      channelId: r.channel_id, label: r.label, method: r.payment_method,
      payments: Number(r.payments), amount: Number(r.amount),
    }));
}
