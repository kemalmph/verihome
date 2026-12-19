/**
 * Site Sales Report — the pure half (no database): the period picker and
 * everything computed from the rows. src/lib/reports/site-sales.ts reads the
 * rows; scripts/test-site-sales-report.js tests this file.
 *
 * What counts as a sale, and on which day — the basis the Finance page's
 * margin card used (marginSummary) until both moved here on 13 Dec 2026:
 *   bookings     starting in the range, not cancelled or expired
 *                (hourly/daily = "Booking"; monthly/lease = "Kontrak sewa")
 *   walk-in      sales made in the range, paid or on a folio (not unpaid, not void)
 *   memberships  membership periods starting in the range
 * Amounts are what the customer pays (net); gross = net + discount.
 */

export type SaleKind = "booking" | "contract" | "walk_in" | "membership";

export const SALE_KINDS: { kind: SaleKind; label: string }[] = [
  { kind: "booking",    label: "Booking per jam/harian" },
  { kind: "contract",   label: "Kontrak sewa" },
  { kind: "walk_in",    label: "Penjualan lepas" },
  { kind: "membership", label: "Membership" },
];
export const saleKindLabel = (k: SaleKind) => SALE_KINDS.find((x) => x.kind === k)?.label ?? k;

export type SalePayment = "paid" | "partial" | "verifying" | "folio" | "unpaid" | "refunded";
export const SALE_PAYMENT_LABEL: Record<SalePayment, string> = {
  paid: "Lunas", partial: "Sebagian", verifying: "Menunggu verifikasi",
  folio: "Di folio", unpaid: "Belum bayar", refunded: "Dikembalikan",
};

/** Where a sale was made (Tahap 3): the desk, the member panel, or the site's public page. For reports only. */
export type SaleSource = "desk" | "member" | "marketplace";
export const SALE_SOURCE_LABEL: Record<SaleSource, string> = { desk: "Meja", member: "Panel member", marketplace: "Marketplace" };

export interface SaleLine { name: string; qty: number; unit: string; price: number; included: boolean }

export interface SaleRow {
  kind: SaleKind;
  source: SaleSource;
  id: string;
  code: string;
  /** Jakarta date the sale counts on (YYYY-MM-DD). */
  date: string;
  customer: string;
  /** What was sold, in one line: unit, plan, or the items. */
  description: string;
  /** What the top-products table groups by (unit, plan, or null for walk-in). */
  product: string | null;
  gross: number;
  discount: number;
  net: number;
  cost: number;
  payment: SalePayment;
  href: string | null;
  lines: SaleLine[];
}

// ─── period ──────────────────────────────────────────────────────────────────

export type RangeKey = "today" | "this_month" | "last_month" | "this_year" | "custom";
export const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: "today",      label: "Hari ini" },
  { key: "this_month", label: "Bulan ini" },
  { key: "last_month", label: "Bulan lalu" },
  { key: "this_year",  label: "Tahun ini" },
  { key: "custom",     label: "Rentang khusus" },
];

export interface DateRange { key: RangeKey; from: string; to: string; label: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-based

export const jakartaToday = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);

/** Both ends inclusive, Jakarta dates. A bad custom range falls back to this month. */
export function resolveRange(key?: string, from?: string, to?: string, now = new Date()): DateRange {
  const today = jakartaToday(now);
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  switch (key) {
    case "today":
      return { key: "today", from: today, to: today, label: `Hari ini, ${tanggalPanjang(today)}` };
    case "last_month": {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      return { key: "last_month", from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(lastDay(py, pm))}`, label: bulanTahun(py, pm) };
    }
    case "this_year":
      return { key: "this_year", from: `${y}-01-01`, to: today, label: `Tahun ${y} s.d. hari ini` };
    case "custom":
      if (from && to && DATE.test(from) && DATE.test(to) && validDate(from) && validDate(to) && from <= to) {
        return { key: "custom", from, to, label: from === to ? tanggalPanjang(from) : `${tanggalPanjang(from)} – ${tanggalPanjang(to)}` };
      }
    // fall through: an incomplete custom range shows this month rather than nothing
    default:
      return { key: "this_month", from: `${y}-${pad(m)}-01`, to: today, label: `${bulanTahun(y, m)} s.d. hari ini` };
  }
}

function validDate(s: string) {
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(+d) && d.toISOString().slice(0, 10) === s;
}

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const bulanTahun = (y: number, m: number) => `${BULAN[m - 1]} ${y}`;
export const tanggalPanjang = (d: string) => `${Number(d.slice(8, 10))} ${BULAN[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

/** The Jakarta date of a timestamp. */
export const jakartaDate = (ts: string) =>
  ts.length === 10 ? ts : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(ts));

/** The range as timestamps for a query: [from 00:00 WIB, day after `to` 00:00 WIB). */
export function rangeBounds(r: { from: string; to: string }) {
  const next = new Date(`${r.to}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return { fromTs: `${r.from}T00:00:00+07:00`, toTs: `${next.toISOString().slice(0, 10)}T00:00:00+07:00` };
}

// ─── summary ─────────────────────────────────────────────────────────────────

export interface Totals { count: number; gross: number; discount: number; net: number; cost: number; paid: number; owed: number }
export interface KindTotals extends Totals { kind: SaleKind; label: string }
export interface Bucket { key: string; label: string; net: number; count: number }
export interface Ranked { name: string; type: string; count: number; amount: number }

export interface SalesSummary {
  totals: Totals;
  byKind: KindTotals[];
  trend: { unit: "day" | "month"; buckets: Bucket[] };
  byPayment: { payment: SalePayment; label: string; count: number; net: number }[];
  topProducts: Ranked[];
  topCustomers: Ranked[];
}

const zero = (): Totals => ({ count: 0, gross: 0, discount: 0, net: 0, cost: 0, paid: 0, owed: 0 });

function add(t: Totals, r: SaleRow) {
  t.count += 1;
  t.gross += r.gross;
  t.discount += r.discount;
  t.net += r.net;
  t.cost += r.cost;
  // Paid = settled in full. "Sebagian" counts as owed here: the report
  // shows what was sold; how much of a part-paid booking came in is on the
  // booking's page and in the payments-by-method table.
  if (r.payment === "paid") t.paid += r.net; else if (r.payment !== "refunded") t.owed += r.net;
}

/** Days when the range is two months or less; months beyond that. */
export function trendBuckets(range: { from: string; to: string }): { unit: "day" | "month"; buckets: Bucket[] } {
  const start = new Date(`${range.from}T00:00:00Z`);
  const end = new Date(`${range.to}T00:00:00Z`);
  const days = Math.round((+end - +start) / 86_400_000) + 1;
  const buckets: Bucket[] = [];
  if (days <= 62) {
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const key = d.toISOString().slice(0, 10);
      buckets.push({ key, label: `${d.getUTCDate()}/${d.getUTCMonth() + 1}`, net: 0, count: 0 });
    }
    return { unit: "day", buckets };
  }
  for (let d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)); d <= end; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const key = d.toISOString().slice(0, 7);
    buckets.push({ key, label: `${BULAN[d.getUTCMonth()].slice(0, 3)} ${String(d.getUTCFullYear()).slice(2)}`, net: 0, count: 0 });
  }
  return { unit: "month", buckets };
}

export function summarize(rows: SaleRow[], range: { from: string; to: string }, top = 10): SalesSummary {
  const totals = zero();
  const kinds = new Map<SaleKind, Totals>(SALE_KINDS.map((k) => [k.kind, zero()]));
  const trend = trendBuckets(range);
  const bucketOf = new Map(trend.buckets.map((b) => [b.key, b]));
  const pay = new Map<SalePayment, { count: number; net: number }>();
  const products = new Map<string, Ranked>();
  const customers = new Map<string, Ranked>();

  const bump = (m: Map<string, Ranked>, name: string, type: string, count: number, amount: number) => {
    const key = `${type}\u0000${name}`;
    const cur = m.get(key) ?? { name, type, count: 0, amount: 0 };
    cur.count += count;
    cur.amount += amount;
    m.set(key, cur);
  };

  for (const r of rows) {
    add(totals, r);
    add(kinds.get(r.kind)!, r);
    const b = bucketOf.get(trend.unit === "day" ? r.date : r.date.slice(0, 7));
    if (b) { b.net += r.net; b.count += 1; }
    const p = pay.get(r.payment) ?? { count: 0, net: 0 };
    p.count += 1; p.net += r.net;
    pay.set(r.payment, p);

    // Products by gross (before the sale's discount), so a line's own price is what ranks it.
    if (r.kind === "walk_in") {
      for (const l of r.lines) bump(products, l.name, "Barang / layanan", l.qty, l.qty * l.price);
    } else if (r.product) {
      bump(products, r.product, r.kind === "membership" ? "Paket membership" : "Unit", 1, r.gross);
    }
    if (r.customer && r.customer !== "—") bump(customers, r.customer, "", 1, r.net);
  }

  const rank = (m: Map<string, Ranked>) =>
    [...m.values()].filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)).slice(0, top);

  return {
    totals,
    byKind: SALE_KINDS.map(({ kind, label }) => ({ kind, label, ...kinds.get(kind)! })),
    trend,
    byPayment: (Object.keys(SALE_PAYMENT_LABEL) as SalePayment[])
      .filter((k) => pay.has(k))
      .map((k) => ({ payment: k, label: SALE_PAYMENT_LABEL[k], ...pay.get(k)! })),
    topProducts: rank(products),
    topCustomers: rank(customers),
  };
}

/** Oldest first, then by kind and code, so a printed list reads like a day book. */
export function sortRows(rows: SaleRow[]): SaleRow[] {
  const order = new Map(SALE_KINDS.map((k, i) => [k.kind, i]));
  return [...rows].sort((a, b) =>
    a.date.localeCompare(b.date) || order.get(a.kind)! - order.get(b.kind)! || a.code.localeCompare(b.code));
}

/** Booking payment_status → the report's payment state. */
export function bookingPayment(paymentStatus: string, onFolio: boolean): SalePayment {
  if (paymentStatus === "paid") return "paid";
  if (paymentStatus === "refunded") return "refunded";
  if (onFolio) return "folio";
  if (paymentStatus === "partial") return "partial";
  if (paymentStatus === "pending_verification") return "verifying";
  return "unpaid";
}
