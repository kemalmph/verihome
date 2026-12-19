import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveSiteId } from "@/lib/coworking/resolve";
import { paymentsByChannel } from "@/lib/actions/site-finance-actions";
import { paymentChannelText } from "@/lib/coworking/payment-channels";
import { getSiteSalesRows } from "@/lib/reports/site-sales";
import { resolveRange } from "@/lib/reports/site-sales-calc";
import { salesWorkbook } from "@/lib/reports/site-sales-xlsx";
import { buildXlsx } from "@/lib/xlsx/write";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * The Sales Report as an .xlsx download (owner, 13 Dec 2026): the whole
 * period of ?range=&from=&to=, the same rows as the page, unfiltered.
 * site.billing like the page — getSiteSalesRows and paymentsByChannel each
 * check it — and HPP/margin only for site.revenue (owner, finance). A refusal is
 * not-found, never forbidden.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const siteId = await resolveSiteId((await params).id);
  if (!siteId) return notFound();
  const sp = req.nextUrl.searchParams;
  const range = resolveRange(sp.get("range") ?? undefined, sp.get("from") ?? undefined, sp.get("to") ?? undefined);

  const { data: site } = await createAdminClient().from("sites").select("name, slug").eq("id", siteId).maybeSingle();
  if (!site) return notFound();

  let data;
  try {
    data = await Promise.all([
      getSiteSalesRows(siteId, site.slug, range),
      paymentsByChannel(siteId, range.from, range.to),
    ]);
  } catch {
    return notFound();
  }
  const [{ rows, withCost }, byChannel] = data;

  const file = buildXlsx(salesWorkbook({
    siteName: site.name, range, rows, withCost,
    channels: byChannel.map((c) => ({ label: paymentChannelText(c.label, c.method), payments: c.payments, amount: c.amount })),
    printedAt: new Date().toLocaleString("id-ID", {
      day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
    }),
  }));
  const name = `sales-report-${site.slug}-${range.from}_${range.to}.xlsx`.replace(/[^A-Za-z0-9._-]/g, "-");
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
