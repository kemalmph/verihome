import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { readSiteBook, accountLabel } from "@/lib/reports/site-book";
import { kicker } from "@/components/brand/styles";

export const dynamic = "force-dynamic";

const card = "bg-white rounded-2xl border border-line shadow-card";
const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const monthName = (ym: string) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });

/** The figures at the top, in this order; anything else the book holds follows. */
const POSITION = ["cash", "unearned_revenue", "accounts_receivable"] as const;
const POSITION_NOTE: Record<string, string> = {
  cash: "Uang yang dicatat masuk lewat site ini (semua kanal), dikurangi refund.",
  unearned_revenue: "Sudah dibayar, belum dipakai: diakui sebagai pendapatan saat periodenya berjalan.",
  accounts_receivable: "Sudah dipakai lewat folio, belum dibayar.",
};

/**
 * Book of a site run for someone else (Tahap 0, docs/rencana-buku-per-site.md;
 * K2, K9 — owner, 19 Dec 2026): where the site's money stands, and income per
 * stream per month, from the site's own book. site.revenue (the site owner
 * and global finance). A site Cosystem runs has no book of its own:
 * not-found. Reads only; posts nothing.
 */
export default async function SiteBookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, "site.revenue");
  const book = await readSiteBook(access.siteId);
  if (!book) notFound();

  const balance = new Map(book.balances.map((b) => [b.account, b.balance]));
  const others = book.balances.filter((b) => !(POSITION as readonly string[]).includes(b.account) && b.kind !== "income" && b.balance !== 0);
  const base = `/site/${book.site.slug}/buku`;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={base} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12" data-site-book={book.site.id}>
        <p className={kicker}>{book.site.name}</p>
        <h1 className="text-[36px] md:text-[48px] leading-[1.02] font-extrabold tracking-[-0.045em] text-ink">Buku site</h1>
        <p className="text-base leading-[1.65] text-ink-3 mt-2 max-w-2xl">
          Buku besar site ini, terpisah dari buku Cosystem. Setiap pembayaran, tagihan folio, dan pengakuan pendapatan
          di site ini tercatat di sini.
        </p>

        <section className="grid gap-4 md:grid-cols-3 mt-8">
          {POSITION.map((a) => (
            <div key={a} className={`${card} p-5`} data-book-position={a}>
              <p className="text-xs font-semibold text-ink-3">{accountLabel(a)}</p>
              <p className="text-2xl font-extrabold tracking-[-0.03em] tabular-nums whitespace-nowrap text-ink mt-1">{rupiah(balance.get(a) ?? 0)}</p>
              <p className="text-sm text-ink-3 mt-2">{POSITION_NOTE[a]}</p>
            </div>
          ))}
        </section>
        {others.length > 0 && (
          <p className="text-sm text-ink-3 mt-3">
            {others.map((b) => `${accountLabel(b.account)} ${rupiah(b.balance)}`).join(" · ")}
          </p>
        )}

        <section className={`${card} p-5 mt-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink">Pendapatan per bulan</h2>
            <a href={`/api/site/${book.site.slug}/buku`} className="text-sm font-semibold text-brand-ink hover:underline" data-book-export>
              Unduh buku (CSV)
            </a>
          </div>
          {book.months.length === 0 ? (
            <p className="text-sm text-ink-3 mt-4">Belum ada pendapatan yang diakui dalam 12 bulan terakhir.</p>
          ) : (
            <div className="overflow-x-auto mt-4">
              <table className="w-full text-sm text-ink-2" data-book-months>
                <thead>
                  <tr className="text-left text-xs font-semibold text-ink-3 border-b border-line">
                    <th className="py-2 pr-4">Bulan</th>
                    {book.incomeAccounts.map((a) => <th key={a} className="py-2 pr-4 text-right">{accountLabel(a)}</th>)}
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {book.months.map((m) => (
                    <tr key={m.month} className="border-b border-line last:border-0" data-book-month={m.month}>
                      <td className="py-2 pr-4 whitespace-nowrap">{monthName(m.month)}</td>
                      {book.incomeAccounts.map((a) => (
                        <td key={a} className="py-2 pr-4 text-right tabular-nums whitespace-nowrap">{rupiah(m.byAccount[a] ?? 0)}</td>
                      ))}
                      <td className="py-2 text-right tabular-nums whitespace-nowrap font-bold text-ink">{rupiah(m.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-ink-3 mt-4">
            Pendapatan diakui saat dipakai (sewa per periode, membership per bulan, barang saat terjual), bukan saat dibayar.
          </p>
        </section>
      </main>
    </div>
  );
}
