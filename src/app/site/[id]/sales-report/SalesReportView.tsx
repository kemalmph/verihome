import Link from "next/link";
import { paymentMethodLabel } from "@/lib/coworking/payment-methods";
import { paymentChannelText } from "@/lib/coworking/payment-channels";
import type { ChannelTotal } from "@/lib/actions/site-finance-actions";
import {
  RANGE_OPTIONS, SALE_KINDS, SALE_PAYMENT_LABEL, SALE_SOURCE_LABEL, saleKindLabel, summarize,
  type DateRange, type SaleKind, type SalePayment, type SaleRow,
} from "@/lib/reports/site-sales-calc";
import { PrintButton } from "@/components/print/PrintButton";
import { PRINT_CSS } from "@/components/print/print.css";
import { MarketplaceBadge } from "@/components/site/MarketplaceBadge";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (d: string) =>
  new Date(`${d}T00:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "—");

// On paper: everything a size smaller (rem), bars keep their colour, wide
// tables fit the page instead of scrolling; the detail table prints landscape.
const REPORT_CSS = `
@media print {
  html { font-size: 12px; }
  .report-bar { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .report-card { break-inside: avoid; page-break-inside: avoid; }
  .report-table-card { break-inside: auto; page-break-inside: auto; }
}`;
const LANDSCAPE_CSS = `@media print { @page { size: A4 landscape; margin: 10mm; } }`;

export type SalesView = "ringkas" | "detail";

/**
 * Everything the Sales Report shows, from rows already read and checked by
 * page.tsx (which holds the guard). Split out so the page stays the one
 * place that reads and authorises, and this one only draws.
 */
export function SalesReportView({ site, range, view, kindFilter, payFilter, rows, withCost, byChannel, base, printedAt }: {
  site: { name: string; slug: string; address: string | null };
  range: DateRange;
  view: SalesView;
  kindFilter: SaleKind | null;
  payFilter: SalePayment | null;
  rows: SaleRow[];
  withCost: boolean;
  byChannel: ChannelTotal[];
  base: string;
  printedAt: string;
}) {
  const summary = summarize(rows, range);
  const t = summary.totals;
  const listed = rows.filter((r) => (!kindFilter || r.kind === kindFilter) && (!payFilter || r.payment === payFilter));
  const href = (over: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const cur: Record<string, string | null> = {
      range: range.key, from: range.key === "custom" ? range.from : null, to: range.key === "custom" ? range.to : null,
      view, kind: kindFilter, pay: payFilter, ...over,
    };
    for (const [k, v] of Object.entries(cur)) if (v) q.set(k, v);
    return `${base}?${q.toString()}`;
  };
  // The whole period, whatever view or chip filter is on.
  const exportQ = new URLSearchParams({ range: range.key });
  if (range.key === "custom") { exportQ.set("from", range.from); exportQ.set("to", range.to); }
  const exportHref = `/api/site/${encodeURIComponent(site.slug)}/sales-report?${exportQ.toString()}`;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS + REPORT_CSS + (view === "detail" ? LANDSCAPE_CSS : "") }} />
      <nav className="no-print text-sm text-ink-3 mb-4">
        <Link href="/site" className="hover:underline">Site</Link>
        <span className="mx-2">/</span>
        <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
        <span className="mx-2">/</span>
        <span className="text-ink-2">Sales Report</span>
      </nav>

      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-brand-ink">{site.name}</p>
          <h1 className="text-3xl font-bold text-ink">
            Sales Report <span className="text-ink-3 font-semibold text-xl">· {view === "detail" ? "Detail" : "Ringkas"}</span>
          </h1>
          <p className="text-ink-2 mt-1">Periode: <strong>{range.label}</strong> ({tgl(range.from)} – {tgl(range.to)})</p>
          {site.address && <p className="hidden print:block text-xs text-ink-3">{site.address}</p>}
          <p className="hidden print:block text-xs text-ink-3 mt-1">Dicetak {printedAt} WIB</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {/* A plain link: the route answers with an attachment, so the page stays. */}
          <a
            href={exportHref}
            download
            className="px-5 py-2.5 bg-white text-ink border border-line-strong rounded-lg font-semibold text-sm hover:border-ink-3 inline-flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-base">table_view</span>
            Export Excel
          </a>
          <PrintButton label="Cetak / simpan PDF" />
        </div>
      </header>

      {/* ── controls ─────────────────────────────────────────────────── */}
      <section className="no-print bg-white border border-line rounded-2xl shadow-card p-4 mb-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-full bg-canvas p-1" role="tablist" aria-label="Tampilan">
            {(["ringkas", "detail"] as SalesView[]).map((v) => (
              <Link key={v} href={href({ view: v })} role="tab" aria-selected={view === v}
                className={`px-4 py-1.5 rounded-full text-sm font-semibold ${view === v ? "bg-white text-ink shadow-card" : "text-ink-3 hover:text-ink"}`}>
                {v === "ringkas" ? "Ringkas" : "Detail"}
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {RANGE_OPTIONS.filter((o) => o.key !== "custom").map((o) => (
              <Link key={o.key} href={href({ range: o.key, from: null, to: null })}
                className={`px-3 py-1.5 rounded-full text-sm border ${range.key === o.key ? "bg-ink text-white border-ink font-semibold" : "bg-white text-ink-2 border-line-strong hover:border-ink-3"}`}>
                {o.label}
              </Link>
            ))}
          </div>
        </div>
        <form method="get" action={base} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="range" value="custom" />
          <input type="hidden" name="view" value={view} />
          {kindFilter && <input type="hidden" name="kind" value={kindFilter} />}
          {payFilter && <input type="hidden" name="pay" value={payFilter} />}
          <label className="text-xs font-semibold text-ink-2 flex flex-col gap-1">
            Dari
            <input type="date" name="from" defaultValue={range.from} required
              className="h-10 rounded-xl border border-line-strong px-3 text-sm text-ink" />
          </label>
          <label className="text-xs font-semibold text-ink-2 flex flex-col gap-1">
            Sampai
            <input type="date" name="to" defaultValue={range.to} required
              className="h-10 rounded-xl border border-line-strong px-3 text-sm text-ink" />
          </label>
          <button type="submit" className="h-10 px-4 rounded-full bg-ink text-white text-sm font-semibold hover:opacity-90">
            Tampilkan
          </button>
        </form>
      </section>

      {/* ── headline figures (both views) ────────────────────────────── */}
      <div className={`grid grid-cols-2 lg:grid-cols-3 ${withCost ? "xl:grid-cols-6 print:grid-cols-6" : "xl:grid-cols-5 print:grid-cols-5"} gap-4 mb-8 print:gap-2 print:mb-4`}>
        <Stat label="Penjualan neto" value={rupiah(t.net)} hint={`${t.count} transaksi`} strong />
        <Stat label="Penjualan bruto" value={rupiah(t.gross)} hint="Sebelum diskon" />
        <Stat label="Diskon & voucher" value={rupiah(t.discount)} hint={`${pct(t.discount, t.gross)} dari bruto`} />
        <Stat label="Sudah lunas" value={rupiah(t.paid)} hint={pct(t.paid, t.net)} />
        <Stat label="Belum lunas" value={rupiah(t.owed)} hint="Termasuk di folio & sebagian" tone={t.owed > 0 ? "warn" : undefined} />
        {withCost && <Stat label="Margin kotor" value={rupiah(t.net - t.cost)} hint={`HPP ${rupiah(t.cost)} · ${pct(t.net - t.cost, t.net)}`} />}
      </div>

      {view === "ringkas"
        ? <Summary summary={summary} withCost={withCost} byChannel={byChannel} detailHref={(k) => href({ view: "detail", kind: k })} />
        : <Detail rows={listed} all={rows.length} withCost={withCost} kindFilter={kindFilter} payFilter={payFilter} href={href} />}

      <p className="text-xs text-ink-3 mt-2">
        Dasar penghitungan: booking dan kontrak dihitung pada tanggal mulainya
        (yang dibatalkan/kedaluwarsa tidak dihitung), penjualan lepas pada tanggal transaksi (lunas atau di folio),
        membership per periode pada tanggal mulai periode. Neto = yang dibayar pelanggan; bruto = neto + diskon.
        {withCost ? " HPP dan margin hanya terlihat oleh finance global." : ""}
      </p>
    </>
  );
}

// ─── summary view ────────────────────────────────────────────────────────────

function Summary({ summary, withCost, byChannel, detailHref }: {
  summary: ReturnType<typeof summarize>;
  withCost: boolean;
  byChannel: ChannelTotal[];
  detailHref: (k: SaleKind) => string;
}) {
  const { totals: t, byKind, trend, byPayment, topProducts, topCustomers } = summary;
  const peak = Math.max(1, ...trend.buckets.map((b) => b.net));
  const received = byChannel.reduce((n, r) => n + r.amount, 0);

  return (
    <>
      <Card title="Penjualan per kategori" id="kategori">
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-sm min-w-max print:min-w-0">
            <thead className="text-left">
              <tr className="border-b border-line">
                <Th>Kategori</Th><Th className="text-right">Transaksi</Th><Th className="text-right">Bruto</Th>
                <Th className="text-right">Diskon</Th><Th className="text-right">Neto</Th><Th className="text-right">Porsi</Th>
                {withCost && <><Th className="text-right">HPP</Th><Th className="text-right">Margin</Th></>}
                <Th className="text-right">Belum lunas</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {byKind.map((k) => (
                <tr key={k.kind}>
                  <td className="px-4 py-3 font-medium text-ink">
                    <Link href={detailHref(k.kind)} className="hover:underline">{k.label}</Link>
                  </td>
                  <Num>{k.count}</Num><Num>{rupiah(k.gross)}</Num><Num>{rupiah(k.discount)}</Num>
                  <Num strong>{rupiah(k.net)}</Num><Num>{pct(k.net, t.net)}</Num>
                  {withCost && <><Num>{rupiah(k.cost)}</Num><Num>{rupiah(k.net - k.cost)}</Num></>}
                  <Num tone={k.owed > 0 ? "warn" : undefined}>{rupiah(k.owed)}</Num>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line-strong bg-cream-2 font-semibold">
                <td className="px-4 py-3 text-ink">Total</td>
                <Num>{t.count}</Num><Num>{rupiah(t.gross)}</Num><Num>{rupiah(t.discount)}</Num>
                <Num strong>{rupiah(t.net)}</Num><Num>{t.net > 0 ? "100%" : "—"}</Num>
                {withCost && <><Num>{rupiah(t.cost)}</Num><Num>{rupiah(t.net - t.cost)}</Num></>}
                <Num>{rupiah(t.owed)}</Num>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <Card title={`Tren penjualan neto per ${trend.unit === "day" ? "hari" : "bulan"}`}>
        {t.net === 0 ? <Empty>Belum ada penjualan di periode ini.</Empty> : (
          <div className="px-5 pt-5 pb-3 overflow-x-auto">
            <div className="flex items-stretch gap-1 h-44" style={{ minWidth: `${trend.buckets.length * 14}px` }} aria-label="Grafik penjualan neto">
              {trend.buckets.map((b, i) => (
                <div key={b.key} className="flex-1 min-w-0 flex flex-col" title={`${b.label}: ${rupiah(b.net)} · ${b.count} transaksi`}>
                  <div className="flex-1 flex items-end">
                    <div className="report-bar w-full rounded-t-md bg-brand" style={{ height: `${(b.net / peak) * 100}%`, minHeight: b.net > 0 ? 2 : 0 }} />
                  </div>
                  <div className="h-5 pt-1 text-[10px] text-ink-3 text-center tabular-nums whitespace-nowrap overflow-visible">
                    {trend.unit === "month" || trend.buckets.length <= 16 || i % 3 === 0 ? b.label : ""}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-ink-3 mt-2">
              Tertinggi {rupiah(peak)} · rata-rata {rupiah(t.net / Math.max(1, trend.buckets.length))} per {trend.unit === "day" ? "hari" : "bulan"}
            </p>
          </div>
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-x-6 print:grid-cols-2 print:gap-x-4">
        <Card title="Status pembayaran">
          {byPayment.length === 0 ? <Empty>Tidak ada transaksi.</Empty> : (
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {byPayment.map((p) => (
                  <tr key={p.payment}>
                    <td className="px-4 py-3 text-ink">{p.label}</td>
                    <Num>{p.count} transaksi</Num>
                    <Num strong>{rupiah(p.net)}</Num>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Uang diterima per metode bayar" id="kanal-pembayaran">
          {byChannel.length === 0 ? <Empty>Belum ada pembayaran tercatat di periode ini.</Empty> : (
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {byChannel.map((r, i) => (
                  <tr key={`${r.channelId ?? r.method}-${i}`} data-channel={r.label ?? ""} data-method={r.method}>
                    <td className="px-4 py-3 text-ink">
                      {paymentChannelText(r.label, r.method)}
                      {r.label && <span className="text-xs text-ink-3"> · {paymentMethodLabel(r.method)}</span>}
                      {!r.channelId && r.method !== "unrecorded" && <span className="text-xs text-ink-3"> · sebelum kanal</span>}
                    </td>
                    <Num>{r.payments} transaksi</Num>
                    <Num strong>{rupiah(r.amount)}</Num>
                  </tr>
                ))}
                <tr className="bg-cream-2 font-semibold">
                  <td className="px-4 py-3 text-ink">Total diterima</td><Num>{""}</Num><Num strong>{rupiah(received)}</Num>
                </tr>
              </tbody>
            </table>
          )}
          <Foot>
            Pembayaran booking, folio, penjualan lepas dan membership menurut tanggal bayar — termasuk pelunasan penjualan
            dari periode sebelumnya. Semua kanal tetap masuk akun kas di buku besar; pembagian ini untuk mencocokkan tiap
            laci kasir, rekening, dan settlement QRIS/kartu. Kanal diatur di Back office → Payment Methods.
          </Foot>
        </Card>

        <Card title="Produk & layanan terlaris">
          {topProducts.length === 0 ? <Empty>Belum ada.</Empty> : (
            <table className="w-full text-sm">
              <thead className="text-left">
                <tr className="border-b border-line"><Th>#</Th><Th>Nama</Th><Th className="text-right">Jumlah</Th><Th className="text-right">Penjualan</Th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {topProducts.map((p, i) => (
                  <tr key={`${p.type}-${p.name}`}>
                    <td className="px-4 py-2.5 text-ink-3 tabular-nums">{i + 1}</td>
                    <td className="px-4 py-2.5 text-ink">{p.name}<span className="block text-xs text-ink-3">{p.type}</span></td>
                    <Num>{p.count.toLocaleString("id-ID")}</Num>
                    <Num strong>{rupiah(p.amount)}</Num>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Foot>Diurutkan menurut penjualan sebelum diskon.</Foot>
        </Card>

        <Card title="Pelanggan teratas">
          {topCustomers.length === 0 ? <Empty>Belum ada.</Empty> : (
            <table className="w-full text-sm">
              <thead className="text-left">
                <tr className="border-b border-line"><Th>#</Th><Th>Nama</Th><Th className="text-right">Transaksi</Th><Th className="text-right">Neto</Th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {topCustomers.map((c, i) => (
                  <tr key={c.name}>
                    <td className="px-4 py-2.5 text-ink-3 tabular-nums">{i + 1}</td>
                    <td className="px-4 py-2.5 text-ink">{c.name}</td>
                    <Num>{c.count}</Num>
                    <Num strong>{rupiah(c.amount)}</Num>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}

// ─── detail view ─────────────────────────────────────────────────────────────

function Detail({ rows, all, withCost, kindFilter, payFilter, href }: {
  rows: SaleRow[]; all: number; withCost: boolean;
  kindFilter: SaleKind | null; payFilter: SalePayment | null;
  href: (over: Record<string, string | null>) => string;
}) {
  const sum = rows.reduce((a, r) => ({
    gross: a.gross + r.gross, discount: a.discount + r.discount, net: a.net + r.net, cost: a.cost + r.cost,
  }), { gross: 0, discount: 0, net: 0, cost: 0 });
  const chip = (active: boolean) =>
    `px-3 py-1 rounded-full text-xs border ${active ? "bg-ink text-white border-ink font-semibold" : "bg-white text-ink-2 border-line-strong hover:border-ink-3"}`;
  const filterText = [kindFilter && saleKindLabel(kindFilter), payFilter && SALE_PAYMENT_LABEL[payFilter]].filter(Boolean).join(" · ");

  return (
    <section className="report-table-card bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-8 print:border-0 print:shadow-none print:rounded-none">
      <div className="px-5 py-3 bg-cream-2 border-b border-line flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">
          Semua transaksi ({rows.length}{rows.length !== all ? ` dari ${all}` : ""}){filterText && <span className="font-normal text-ink-3"> · {filterText}</span>}
        </h2>
      </div>
      <div className="no-print px-5 py-3 border-b border-line flex flex-col gap-2">
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs font-semibold text-ink-3 w-20">Kategori</span>
          <Link href={href({ kind: null })} className={chip(!kindFilter)}>Semua</Link>
          {SALE_KINDS.map((k) => <Link key={k.kind} href={href({ kind: k.kind })} className={chip(kindFilter === k.kind)}>{k.label}</Link>)}
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs font-semibold text-ink-3 w-20">Pembayaran</span>
          <Link href={href({ pay: null })} className={chip(!payFilter)}>Semua</Link>
          {(Object.keys(SALE_PAYMENT_LABEL) as SalePayment[]).map((p) =>
            <Link key={p} href={href({ pay: p })} className={chip(payFilter === p)}>{SALE_PAYMENT_LABEL[p]}</Link>)}
        </div>
      </div>
      {rows.length === 0 ? <Empty>Tidak ada transaksi untuk pilihan ini.</Empty> : (
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-sm min-w-max print:min-w-0 print:text-[10px]">
            <thead className="text-left">
              <tr className="border-b border-line">
                <Th>Tanggal</Th><Th>Kode</Th><Th>Kategori</Th><Th>Sumber</Th><Th>Pelanggan</Th><Th>Keterangan</Th>
                <Th className="text-right">Bruto</Th><Th className="text-right">Diskon</Th><Th className="text-right">Neto</Th>
                {withCost && <Th className="text-right">HPP</Th>}
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <DetailRow key={`${r.kind}-${r.id}`} r={r} withCost={withCost} />
              ))}
              {/* In the body, not a <tfoot>: a printed tfoot repeats on every page. */}
              <tr className="border-t-2 border-line-strong bg-cream-2 font-semibold">
                <td className="px-3 py-3 text-ink" colSpan={6}>Total ({rows.length} transaksi)</td>
                <Num>{rupiah(sum.gross)}</Num><Num>{rupiah(sum.discount)}</Num><Num strong>{rupiah(sum.net)}</Num>
                {withCost && <Num>{rupiah(sum.cost)}</Num>}
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function DetailRow({ r, withCost }: { r: SaleRow; withCost: boolean }) {
  const tone = r.payment === "paid" ? "text-success-ink" : r.payment === "refunded" ? "text-ink-3" : "text-amber-600";
  return (
    <>
      <tr className="border-t border-line align-top">
        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-ink-2">{tgl(r.date)}</td>
        <td className="px-3 py-2.5 whitespace-nowrap font-mono text-xs">
          {r.href ? <Link href={r.href} className="text-brand-ink hover:underline">{r.code}</Link> : <span className="text-ink">{r.code}</span>}
        </td>
        <td className="px-3 py-2.5 whitespace-nowrap text-ink-2">{saleKindLabel(r.kind)}</td>
        <td className="px-3 py-2.5 whitespace-nowrap text-ink-2" data-sale-source={r.source}>
          {r.source === "marketplace" ? <MarketplaceBadge small /> : SALE_SOURCE_LABEL[r.source]}
        </td>
        <td className="px-3 py-2.5 text-ink">{r.customer}</td>
        <td className="px-3 py-2.5 text-ink-2 max-w-[28rem] whitespace-normal">{r.kind === "walk_in" ? `${r.lines.length} item` : r.description}</td>
        <Num>{rupiah(r.gross)}</Num>
        <Num>{r.discount ? rupiah(r.discount) : "—"}</Num>
        <Num strong>{rupiah(r.net)}</Num>
        {withCost && <Num>{rupiah(r.cost)}</Num>}
        <td className={`px-3 py-2.5 whitespace-nowrap text-xs font-semibold ${tone}`}>{SALE_PAYMENT_LABEL[r.payment]}</td>
      </tr>
      {r.lines.map((l, i) => (
        <tr key={i} className="text-xs text-ink-3">
          <td colSpan={5} />
          <td className="px-3 pb-1.5">
            ↳ {l.name} × {l.qty.toLocaleString("id-ID")} {l.unit !== "pcs" ? l.unit : ""}
            {l.included ? " · termasuk paket" : ` @ ${rupiah(l.price)}`}
          </td>
          <td className="px-3 pb-1.5 text-right tabular-nums whitespace-nowrap">{l.included ? "" : rupiah(l.qty * l.price)}</td>
          <td colSpan={withCost ? 4 : 3} />
        </tr>
      ))}
    </>
  );
}

// ─── bits ────────────────────────────────────────────────────────────────────

function Card({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="report-card bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-8 print:mb-4 print:shadow-none">
      <h2 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="p-8 text-center text-ink-3 text-sm">{children}</p>;
}

function Foot({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-3 text-xs text-ink-3 border-t border-line">{children}</p>;
}

function Th({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <th className={`px-3 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${className}`}>{children}</th>;
}

function Num({ children, strong, tone }: { children: React.ReactNode; strong?: boolean; tone?: "warn" }) {
  return (
    <td className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${strong ? "font-semibold text-ink" : tone === "warn" ? "text-amber-600" : "text-ink-2"}`}>
      {children}
    </td>
  );
}

function Stat({ label, value, hint, tone, strong }: { label: string; value: string; hint?: string; tone?: "warn"; strong?: boolean }) {
  const color = tone === "warn" ? "text-amber-600" : strong ? "text-brand-ink" : "text-ink";
  return (
    <div className="report-card min-w-0 bg-white border border-line rounded-2xl shadow-card px-4 py-3 print:shadow-none print:px-3 print:py-2">
      <div className="text-xs font-semibold text-ink-3">{label}</div>
      <div className={`text-lg sm:text-xl lg:text-2xl print:text-lg font-extrabold tracking-[-0.03em] tabular-nums break-words ${color}`}>{value}</div>
      {hint && <div className="text-xs text-ink-3">{hint}</div>}
    </div>
  );
}

