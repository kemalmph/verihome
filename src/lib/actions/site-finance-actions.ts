"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { requireSiteAccess } from "@/lib/auth/site-access";

/**
 * Bookings at one site that still have money owed: hourly and daily lets
 * taken at the front office (contracts are billed by instalment, which the
 * Finance page reads from getSiteDashboard). Event holds carry no price.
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
    .from("ledger_entries").select("reservation_id, amount")
    .in("reservation_id", list.map((r) => r.id))
    .eq("event_type", "reservation_payment_received").eq("account", "cash").eq("direction", "debit");
  const paidBy = new Map<string, number>();
  for (const p of pays ?? []) paidBy.set(p.reservation_id as string, (paidBy.get(p.reservation_id as string) ?? 0) + Number(p.amount));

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
 * Money received at the site between two Jakarta dates, by payment method
 * (20261205090000) — for reconciling the cash drawer, the bank account and
 * the QRIS / card settlements. site.billing. "unrecorded" is money taken
 * before methods were recorded.
 */
export interface MethodTotal { method: string; payments: number; amount: number }

export async function paymentsByMethod(siteId: string, from: string, to: string): Promise<MethodTotal[]> {
  await requireSiteAccess(siteId, "site.billing");
  const { data } = await createAdminClient().rpc("site_payments_by_method", {
    p_site_id: siteId, p_from: from, p_to: to,
  });
  return ((data ?? []) as { payment_method: string; payments: number; amount: number }[]).map((r) => ({
    method: r.payment_method, payments: Number(r.payments), amount: Number(r.amount),
  }));
}

/**
 * Gross margin for a Jakarta date range (20261205090000): what was sold,
 * net of discounts, against the cost (HPP) copied onto each sale.
 *
 *   bookings     starting in the range, not cancelled or expired:
 *                total_price vs cost_total + the cost of items on it.
 *   sales        walk-in sales made in the range, paid or on a folio.
 *   memberships  membership months starting in the range: the month's fee
 *                vs its share of the plan's cost.
 *
 * Margin only — cost is never posted (owner's rule). site.revenue, like every
 * cost figure (§20.7).
 */
export interface MarginLine { kind: "bookings" | "sales" | "memberships"; count: number; revenue: number; discount: number; cost: number }

export async function marginSummary(siteId: string, from: string, to: string): Promise<MarginLine[]> {
  await requireSiteAccess(siteId, "site.revenue");
  const admin = createAdminClient();
  const fromTs = `${from}T00:00:00+07:00`;
  const toNext = new Date(`${to}T00:00:00Z`);
  toNext.setUTCDate(toNext.getUTCDate() + 1);
  const toTs = `${toNext.toISOString().slice(0, 10)}T00:00:00+07:00`;

  const { data: units } = await admin.from("lettable_units").select("id").eq("site_id", siteId);
  const unitIds = (units ?? []).map((u) => u.id as string);

  const [{ data: res }, { data: sales }, { data: periods }] = await Promise.all([
    unitIds.length
      ? admin.from("unit_reservations")
          .select("id, total_price, discount_amount, cost_total, reservation_items(qty, cost_price)")
          .in("unit_id", unitIds).not("status", "in", "(cancelled,expired)")
          .gte("starts_at", fromTs).lt("starts_at", toTs)
      : Promise.resolve({ data: [] as never[] }),
    admin.from("site_sales")
      .select("id, total, discount_amount, site_sale_items(qty, cost_price)")
      .eq("site_id", siteId).in("status", ["paid", "charged"])
      .gte("created_at", fromTs).lt("created_at", toTs),
    admin.from("membership_periods")
      .select("amount, starts_on, memberships!inner(site_id, price, period, discount_amount, cost_price, status)")
      .eq("memberships.site_id", siteId).neq("memberships.status", "cancelled")
      .gte("starts_on", from).lte("starts_on", to),
  ]);

  const lineCost = (rows: unknown) =>
    ((rows ?? []) as { qty: number; cost_price: number }[]).reduce((n, l) => n + Number(l.qty) * Number(l.cost_price), 0);

  const b = (res ?? []).reduce((a, r) => ({
    count: a.count + 1,
    revenue: a.revenue + Number(r.total_price),
    discount: a.discount + Number(r.discount_amount ?? 0),
    cost: a.cost + Number(r.cost_total ?? 0) + lineCost(r.reservation_items),
  }), { count: 0, revenue: 0, discount: 0, cost: 0 });
  const s = (sales ?? []).reduce((a, r) => ({
    count: a.count + 1,
    revenue: a.revenue + Number(r.total),
    discount: a.discount + Number(r.discount_amount ?? 0),
    cost: a.cost + lineCost(r.site_sale_items),
  }), { count: 0, revenue: 0, discount: 0, cost: 0 });
  const m = (periods ?? []).reduce((a, p) => {
    const ms = (Array.isArray(p.memberships) ? p.memberships[0] : p.memberships) as
      { price: number; period: string; discount_amount: number; cost_price: number };
    const amount = Number(p.amount);
    const net = Number(ms.price);
    // The month's share of the period cost, in proportion to its share of
    // the fee (a part month, or a month of a yearly plan); a fee discounted
    // to nothing shares by calendar instead.
    const share = net > 0 ? amount / net : ms.period === "yearly" ? 1 / 12 : 1;
    return {
      count: a.count + 1,
      revenue: a.revenue + amount,
      discount: a.discount + Math.round(Number(ms.discount_amount ?? 0) * (net > 0 ? share : ms.period === "yearly" ? 1 / 12 : 1)),
      cost: a.cost + Math.round(Number(ms.cost_price ?? 0) * share),
    };
  }, { count: 0, revenue: 0, discount: 0, cost: 0 });

  return [
    { kind: "bookings", ...b },
    { kind: "sales", ...s },
    { kind: "memberships", ...m },
  ];
}

/** The payment methods a site accepts (20261205090000). site.view. */
export async function getSitePaymentMethods(siteId: string): Promise<string[]> {
  await requireSiteAccess(siteId, "site.view");
  const { data } = await createAdminClient().from("sites").select("payment_methods").eq("id", siteId).maybeSingle();
  return ((data?.payment_methods ?? []) as string[]);
}
