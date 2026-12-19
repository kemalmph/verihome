import { createAdminClient } from "@/lib/supabase/admin";
import { requireSiteAccess } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { lettingModeLabel } from "@/lib/coworking/taxonomy";
import {
  bookingPayment, jakartaDate, rangeBounds, sortRows,
  type SaleLine, type SalePayment, type SaleRow,
} from "./site-sales-calc";

/**
 * Every sale at one site in a Jakarta date range, one row per transaction,
 * for the Sales Report (/site/[id]/sales-report). The basis — which rows
 * count and on which day — is in site-sales-calc.ts.
 *
 * site.billing, like the Billing page. Cost (HPP) is filled only for a
 * reader holding site.revenue (owner, finance); for anyone else it is 0 and the page
 * hides the column.
 */
export async function getSiteSalesRows(
  siteId: string, slug: string, range: { from: string; to: string },
): Promise<{ rows: SaleRow[]; withCost: boolean }> {
  const access = await requireSiteAccess(siteId, "site.billing");
  const withCost = hasSitePermission(access.perms, "site.revenue");
  const admin = createAdminClient();
  const { fromTs, toTs } = rangeBounds(range);

  const { data: units } = await admin.from("lettable_units").select("id, name").eq("site_id", siteId);
  const unitName = new Map((units ?? []).map((u) => [u.id as string, u.name as string]));

  const [{ data: res }, { data: sales }, { data: periods }] = await Promise.all([
    unitName.size
      ? admin.from("unit_reservations")
          .select("id, reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, status, payment_status, source, total_price, discount_amount, cost_total, reservation_items(name, qty, sell_price, cost_price, included)")
          .in("unit_id", [...unitName.keys()]).not("status", "in", "(cancelled,expired)")
          .is("event_id", null)
          .gte("starts_at", fromTs).lt("starts_at", toTs)
      : Promise.resolve({ data: [] as never[] }),
    admin.from("site_sales")
      .select("id, sale_code, buyer_name, total, discount_amount, status, created_at, site_sale_items(name, unit, qty, sell_price, cost_price)")
      .eq("site_id", siteId).in("status", ["paid", "charged"])
      .gte("created_at", fromTs).lt("created_at", toTs),
    admin.from("membership_periods")
      .select("id, period_no, amount, starts_on, ends_on, paid_at, memberships!inner(id, site_id, membership_code, member_name, company_name, site_member_id, price, period, discount_amount, cost_price, status, membership_plans(name))")
      .eq("memberships.site_id", siteId).neq("memberships.status", "cancelled")
      .gte("starts_on", range.from).lte("starts_on", range.to),
  ]);

  // Anything on a member folio: paid there, or still owed there.
  const resIds = (res ?? []).map((r) => r.id as string);
  const saleIds = (sales ?? []).map((s) => s.id as string);
  const periodIds = (periods ?? []).map((p) => p.id as string);
  const folio = new Map<string, string>(); // source id → folio charge status
  const readFolio = async (col: "reservation_id" | "sale_id" | "membership_period_id", ids: string[]) => {
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await admin.from("folio_charges").select(`${col}, status`)
        .in(col, ids.slice(i, i + 200)).neq("status", "void");
      for (const c of (data ?? []) as Record<string, string>[]) folio.set(c[col], c.status);
    }
  };
  await Promise.all([
    resIds.length ? readFolio("reservation_id", resIds) : null,
    saleIds.length ? readFolio("sale_id", saleIds) : null,
    periodIds.length ? readFolio("membership_period_id", periodIds) : null,
  ]);

  const cost = (n: number) => (withCost ? n : 0);
  const rows: SaleRow[] = [];

  for (const r of res ?? []) {
    const items = ((r.reservation_items ?? []) as { name: string; qty: number; sell_price: number; cost_price: number; included: boolean }[]);
    const lines: SaleLine[] = items.map((l) => ({
      name: l.name, qty: Number(l.qty), unit: "pcs", price: Number(l.sell_price), included: !!l.included,
    }));
    const net = Number(r.total_price ?? 0);
    const discount = Number(r.discount_amount ?? 0);
    const unit = unitName.get(r.unit_id as string) ?? "—";
    const contract = r.letting_mode === "monthly" || r.letting_mode === "lease";
    const start = jakartaDate(r.starts_at as string);
    const end = jakartaDate(r.ends_at as string);
    const fstatus = folio.get(r.id as string);
    rows.push({
      kind: contract ? "contract" : "booking",
      source: ((r.source as string | null) ?? "desk") as SaleRow["source"],
      id: r.id as string,
      code: r.reservation_code as string,
      date: start,
      customer: (r.tenant_name as string | null) || "—",
      description: `${unit} · ${lettingModeLabel(r.letting_mode as string)}${end !== start ? ` · s.d. ${end}` : ""}`,
      product: unit,
      gross: net + discount, discount, net,
      cost: cost(Number(r.cost_total ?? 0) + items.reduce((n, l) => n + Number(l.qty) * Number(l.cost_price), 0)),
      payment: fstatus === "paid" ? "paid" : bookingPayment(r.payment_status as string, !!fstatus),
      href: `/site/booking/${r.id}`,
      lines,
    });
  }

  for (const s of sales ?? []) {
    const items = (s.site_sale_items ?? []) as { name: string; unit: string; qty: number; sell_price: number; cost_price: number }[];
    const net = Number(s.total);
    const discount = Number(s.discount_amount ?? 0);
    const fstatus = folio.get(s.id as string);
    const payment: SalePayment = s.status === "paid" || fstatus === "paid" ? "paid" : "folio";
    rows.push({
      kind: "walk_in",
      source: "desk",
      id: s.id as string,
      code: s.sale_code as string,
      date: jakartaDate(s.created_at as string),
      customer: (s.buyer_name as string | null) || "—",
      description: items.map((l) => `${l.name} × ${Number(l.qty)}`).join(", ") || "—",
      product: null,
      gross: net + discount, discount, net,
      cost: cost(items.reduce((n, l) => n + Number(l.qty) * Number(l.cost_price), 0)),
      payment,
      href: null,
      lines: items.map((l) => ({ name: l.name, qty: Number(l.qty), unit: l.unit, price: Number(l.sell_price), included: false })),
    });
  }

  for (const p of periods ?? []) {
    const ms = (Array.isArray(p.memberships) ? p.memberships[0] : p.memberships) as {
      id: string; membership_code: string; member_name: string | null; company_name: string | null;
      site_member_id: string | null; price: number; period: string; discount_amount: number; cost_price: number;
      membership_plans: { name: string } | { name: string }[] | null;
    };
    const plan = Array.isArray(ms.membership_plans) ? ms.membership_plans[0]?.name : ms.membership_plans?.name;
    const amount = Number(p.amount);
    const price = Number(ms.price);
    // This period's share of the fee's discount and cost — by its share of the fee, or by calendar when the fee
    // was discounted to nothing.
    const share = price > 0 ? amount / price : ms.period === "yearly" ? 1 / 12 : 1;
    const discount = Math.round(Number(ms.discount_amount ?? 0) * share);
    const fstatus = folio.get(p.id as string);
    const payment: SalePayment = p.paid_at || fstatus === "paid" ? "paid" : fstatus ? "folio" : amount === 0 ? "paid" : "unpaid";
    rows.push({
      kind: "membership",
      source: "desk",
      id: p.id as string,
      code: Number(p.period_no) > 1 ? `${ms.membership_code} #${p.period_no}` : ms.membership_code,
      date: p.starts_on as string,
      customer: ms.member_name || ms.company_name || "—",
      description: `${plan ?? "Membership"} · ${p.starts_on} s.d. ${p.ends_on}`,
      product: plan ?? "Membership",
      gross: amount + discount, discount, net: amount,
      cost: cost(Math.round(Number(ms.cost_price ?? 0) * share)),
      payment,
      href: ms.site_member_id ? `/site/${slug}/members/${ms.site_member_id}` : null,
      lines: [],
    });
  }

  return { rows: sortRows(rows), withCost };
}
