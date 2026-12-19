import { NextRequest } from "next/server";
import { resolveSiteId } from "@/lib/coworking/resolve";
import { siteBookEntries, accountLabel } from "@/lib/reports/site-book";
import { csv } from "@/lib/reports/csv";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The site's own book as CSV (Tahap 0, 19 Dec 2026): every entry, oldest
 * first, optionally ?from=YYYY-MM-DD&to=YYYY-MM-DD (to exclusive).
 * site.revenue — siteBookEntries checks it; a refusal, and a site Cosystem
 * runs (no book of its own), are not-found.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const siteId = await resolveSiteId((await params).id);
  if (!siteId) return notFound();
  const sp = req.nextUrl.searchParams;
  const from = DATE.test(sp.get("from") ?? "") ? `${sp.get("from")}T00:00:00+07:00` : null;
  const to = DATE.test(sp.get("to") ?? "") ? `${sp.get("to")}T00:00:00+07:00` : null;

  let book;
  try {
    book = await siteBookEntries(siteId, from, to);
  } catch {
    return notFound();
  }
  if (!book) return notFound();

  const jakarta = (d: string) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }).slice(0, 19);
  const body = csv([
    ["Tanggal", "Peristiwa", "Akun", "Nama akun", "Arah", "Jumlah", "Keterangan", "Membalik entri",
     "ID Reservasi", "ID Membership", "ID Penjualan", "ID Tagihan folio", "ID Pembayaran folio", "ID Koreksi folio", "ID Entri"],
    ...book.rows.map((e) => [
      jakarta(e.entry_date as string), e.event_type, e.account, accountLabel(e.account as string), e.direction,
      Math.round(Number(e.amount)), e.description, e.reversed_by,
      e.reservation_id, e.membership_id, e.site_sale_id, e.folio_charge_id, e.folio_payment_id, e.folio_adjustment_id, e.id,
    ]),
  ]);
  const name = `buku-${book.slug}${from ? `-${sp.get("from")}` : ""}${to ? `_${sp.get("to")}` : ""}.csv`.replace(/[^A-Za-z0-9._-]/g, "-");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
