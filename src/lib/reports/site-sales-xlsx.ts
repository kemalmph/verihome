import type { Cell, Sheet } from "@/lib/xlsx/write";
import { SALE_PAYMENT_LABEL, SALE_SOURCE_LABEL, saleKindLabel, summarize, type DateRange, type SaleRow } from "@/lib/reports/site-sales-calc";

/**
 * The Sales Report as an Excel workbook (owner, 13 Dec 2026): the same rows
 * and figures as the page, in three sheets —
 *   Ringkasan   totals, by kind, payment state, money in by channel,
 *               top products and customers (the page's Ringkas)
 *   Transaksi   one row per sale (the page's Detail, unfiltered), autofilter
 *   Item        one row per line: walk-in items and items on bookings
 * Amounts are numbers with a #,##0 format, dates are real dates, so the
 * sheet sums and sorts. HPP and margin only when withCost (site.revenue,
 * owner and finance), as on the page. Pure: the route reads, this lays out.
 */
export interface ChannelLine { label: string; payments: number; amount: number }

const m = (n: number): Cell => ({ v: Math.round(n), s: "money" });
const mb = (n: number): Cell => ({ v: Math.round(n), s: "moneyBold" });
const b = (v: string): Cell => ({ v, s: "bold" });
const h = (v: string): Cell => ({ v, s: "header" });
const d = (v: string): Cell => ({ v, s: "date" });
const pc = (part: number, whole: number): Cell => (whole > 0 ? { v: part / whole, s: "percent" } : "—");

export function salesWorkbook(input: {
  siteName: string; range: DateRange; rows: SaleRow[]; withCost: boolean;
  channels: ChannelLine[]; printedAt: string;
}): Sheet[] {
  const { siteName, range, rows, withCost, channels, printedAt } = input;
  const s = summarize(rows, range);
  const t = s.totals;
  const head: Cell[][] = [
    [{ v: `Sales Report — ${siteName}`, s: "title" }],
    [`Periode: ${range.label} (${range.from} s.d. ${range.to})`],
    [{ v: `Dibuat ${printedAt} WIB`, s: "muted" }],
    [],
  ];

  // ── Ringkasan ────────────────────────────────────────────────────────────
  const sum: Cell[][] = [...head];
  sum.push([b("Angka utama")]);
  sum.push(["Penjualan neto", mb(t.net)]);
  sum.push(["Penjualan bruto (sebelum diskon)", m(t.gross)]);
  sum.push(["Diskon & voucher", m(t.discount)]);
  sum.push(["Sudah lunas", m(t.paid)]);
  sum.push(["Belum lunas (termasuk folio & sebagian)", m(t.owed)]);
  sum.push(["Jumlah transaksi", t.count]);
  if (withCost) { sum.push(["HPP", m(t.cost)]); sum.push(["Margin kotor", mb(t.net - t.cost)]); }
  sum.push([]);

  sum.push([b("Penjualan per kategori")]);
  sum.push([h("Kategori"), h("Transaksi"), h("Bruto"), h("Diskon"), h("Neto"), h("Porsi"),
    ...(withCost ? [h("HPP"), h("Margin")] : []), h("Belum lunas")]);
  for (const k of s.byKind) {
    sum.push([k.label, k.count, m(k.gross), m(k.discount), mb(k.net), pc(k.net, t.net),
      ...(withCost ? [m(k.cost), m(k.net - k.cost)] : []), m(k.owed)]);
  }
  sum.push([b("Total"), { v: t.count, s: "bold" }, mb(t.gross), mb(t.discount), mb(t.net), pc(t.net, t.net),
    ...(withCost ? [mb(t.cost), mb(t.net - t.cost)] : []), mb(t.owed)]);
  sum.push([]);

  sum.push([b("Status pembayaran")]);
  sum.push([h("Status"), h("Transaksi"), h("Neto")]);
  for (const p of s.byPayment) sum.push([p.label, p.count, m(p.net)]);
  sum.push([]);

  sum.push([b("Uang diterima per metode bayar (menurut tanggal bayar)")]);
  sum.push([h("Metode / kanal"), h("Transaksi"), h("Jumlah")]);
  for (const c of channels) sum.push([c.label, c.payments, m(c.amount)]);
  sum.push([b("Total diterima"), { v: channels.reduce((n, c) => n + c.payments, 0), s: "bold" }, mb(channels.reduce((n, c) => n + c.amount, 0))]);
  sum.push([]);

  sum.push([b("Produk & layanan terlaris (sebelum diskon)")]);
  sum.push([h("Nama"), h("Jenis"), h("Jumlah"), h("Penjualan")]);
  s.topProducts.forEach((p, i) => sum.push([`${i + 1}. ${p.name}`, p.type, p.count, m(p.amount)]));
  sum.push([]);

  sum.push([b("Pelanggan teratas")]);
  sum.push([h("Nama"), h("Transaksi"), h("Neto")]);
  s.topCustomers.forEach((c, i) => sum.push([`${i + 1}. ${c.name}`, c.count, m(c.amount)]));
  sum.push([]);
  sum.push([{ v: "Dasar penghitungan: booking dan kontrak pada tanggal mulainya (yang dibatalkan/kedaluwarsa tidak dihitung), penjualan lepas pada tanggal transaksi (lunas atau di folio), membership per periode pada tanggal mulai periode. Neto = yang dibayar pelanggan; bruto = neto + diskon.", s: "muted" }]);

  // ── Transaksi ────────────────────────────────────────────────────────────
  const tx: Cell[][] = [...head];
  const txHeader = ["Tanggal", "Kode", "Kategori", "Sumber", "Pelanggan", "Keterangan", "Bruto", "Diskon", "Neto", ...(withCost ? ["HPP"] : []), "Status"];
  tx.push(txHeader.map(h));
  const txHeaderRow = tx.length;
  for (const r of rows) {
    tx.push([d(r.date), r.code, saleKindLabel(r.kind), SALE_SOURCE_LABEL[r.source], r.customer, r.description,
      m(r.gross), m(r.discount), m(r.net), ...(withCost ? [m(r.cost)] : []), SALE_PAYMENT_LABEL[r.payment]]);
  }
  const txLast = tx.length;
  tx.push([]);
  tx.push([b(`Total (${rows.length} transaksi)`), "", "", "", "", "", mb(t.gross), mb(t.discount), mb(t.net), ...(withCost ? [mb(t.cost)] : []), ""]);

  // ── Item ─────────────────────────────────────────────────────────────────
  const it: Cell[][] = [...head];
  it.push(["Tanggal", "Kode", "Kategori", "Pelanggan", "Item", "Qty", "Satuan", "Harga", "Jumlah", "Termasuk paket"].map(h));
  const itHeaderRow = it.length;
  for (const r of rows) {
    for (const l of r.lines) {
      it.push([d(r.date), r.code, saleKindLabel(r.kind), r.customer, l.name, l.qty, l.unit,
        m(l.included ? 0 : l.price), m(l.included ? 0 : l.qty * l.price), l.included ? "Ya" : ""]);
    }
  }
  const itLast = it.length;

  return [
    { name: "Ringkasan", rows: sum, widths: [44, 14, 16, 14, 16, 10, ...(withCost ? [14, 14] : []), 16] },
    {
      // The filter covers the transactions only, not the total under them.
      name: "Transaksi", rows: tx, headerRow: txHeaderRow, filterColumns: txHeader.length, filterLastRow: txLast,
      widths: [13, 22, 22, 14, 26, 48, 14, 12, 14, ...(withCost ? [14] : []), 18],
    },
    {
      name: "Item", rows: it, headerRow: itHeaderRow, filterColumns: 10, filterLastRow: itLast,
      widths: [13, 22, 22, 26, 32, 8, 10, 14, 14, 14],
    },
  ];
}
