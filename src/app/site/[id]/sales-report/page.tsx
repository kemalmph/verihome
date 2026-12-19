import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { createAdminClient } from "@/lib/supabase/admin";
import { paymentsByChannel } from "@/lib/actions/site-finance-actions";
import { getSiteSalesRows } from "@/lib/reports/site-sales";
import { SALE_KINDS, SALE_PAYMENT_LABEL, resolveRange, type SaleKind, type SalePayment } from "@/lib/reports/site-sales-calc";
import { SalesReportView } from "./SalesReportView";

export const dynamic = "force-dynamic";

/**
 * Sales Report for one site (owner, 13 Dec 2026): what was sold in a date
 * range, as a summary (ringkas: totals, by kind, trend, payment state,
 * money in by method, top products and customers) or in detail (every
 * transaction, with its lines), and printable — the browser's print dialog,
 * which also saves PDF.
 *
 * site.billing, like Billing (owner's choice); cost (HPP) and margin only
 * for site.revenue (owner, finance). Reads only; posts nothing.
 */
export default async function SalesReportPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ range?: string; from?: string; to?: string; view?: string; kind?: string; pay?: string }>;
}) {
  const [{ id: param }, sp] = await Promise.all([params, searchParams]);
  const access = await requireSitePage(param, "site.billing");
  const siteId = access.siteId;

  const { data: site } = await createAdminClient().from("sites").select("id, name, slug, address").eq("id", siteId).maybeSingle();
  if (!site) notFound();

  const range = resolveRange(sp.range, sp.from, sp.to);
  const kindFilter = SALE_KINDS.some((k) => k.kind === sp.kind) ? (sp.kind as SaleKind) : null;
  const payFilter = sp.pay && Object.hasOwn(SALE_PAYMENT_LABEL, sp.pay) ? (sp.pay as SalePayment) : null;

  const [{ rows, withCost }, byChannel] = await Promise.all([
    getSiteSalesRows(siteId, site.slug, range),
    paymentsByChannel(siteId, range.from, range.to),
  ]);
  const base = `/site/${site.slug}/sales-report`;

  return (
    <div className="flex min-h-screen bg-canvas print:bg-white">
      <AppSidebar activeHref={base} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 print:p-0">
        <SalesReportView
          site={{ name: site.name, slug: site.slug, address: site.address ?? null }}
          range={range}
          view={sp.view === "detail" ? "detail" : "ringkas"}
          kindFilter={kindFilter}
          payFilter={payFilter}
          rows={rows}
          withCost={withCost}
          byChannel={byChannel}
          base={base}
          printedAt={new Date().toLocaleString("id-ID", {
            day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
          })}
        />
      </main>
    </div>
  );
}
