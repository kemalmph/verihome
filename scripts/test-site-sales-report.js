#!/usr/bin/env node
/**
 * Site Sales Report (/site/[id]/sales-report) — the pure half,
 * src/lib/reports/site-sales-calc.ts: the period picker, the trend buckets,
 * the totals by kind and payment, and the top products and customers.
 * The database half (site-sales.ts) uses the Finance margin card's basis and
 * is exercised by opening the page.
 *
 *   node scripts/test-site-sales-report.js
 */
require("./lib/ts-alias");

let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) pass++; else { fail++; console.log("  FAIL", msg); } };
const eq = (a, b, msg) => check(JSON.stringify(a) === JSON.stringify(b), `${msg}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

(async () => {
  const c = await import("../src/lib/reports/site-sales-calc.ts");

  // ── period ──────────────────────────────────────────────────────────────
  // 13 Dec 2026, 20:00 UTC = 14 Dec 03:00 WIB: "today" is Jakarta's.
  const now = new Date("2026-12-13T20:00:00Z");
  eq(c.jakartaToday(now), "2026-12-14", "today is the Jakarta date");
  let r = c.resolveRange("today", undefined, undefined, now);
  eq([r.key, r.from, r.to], ["today", "2026-12-14", "2026-12-14"], "today");
  r = c.resolveRange(undefined, undefined, undefined, now);
  eq([r.key, r.from, r.to], ["this_month", "2026-12-01", "2026-12-14"], "default = this month to date");
  r = c.resolveRange("last_month", undefined, undefined, now);
  eq([r.from, r.to], ["2026-11-01", "2026-11-30"], "last month");
  r = c.resolveRange("last_month", undefined, undefined, new Date("2027-01-10T05:00:00Z"));
  eq([r.from, r.to], ["2026-12-01", "2026-12-31"], "last month across a year");
  r = c.resolveRange("last_month", undefined, undefined, new Date("2028-03-05T05:00:00Z"));
  eq([r.from, r.to], ["2028-02-01", "2028-02-29"], "last month = leap February");
  r = c.resolveRange("this_year", undefined, undefined, now);
  eq([r.from, r.to], ["2026-01-01", "2026-12-14"], "this year to date");
  r = c.resolveRange("custom", "2026-11-05", "2026-11-20", now);
  eq([r.key, r.from, r.to], ["custom", "2026-11-05", "2026-11-20"], "custom");
  for (const [f, t, why] of [["2026-11-20", "2026-11-05", "reversed"], ["2026-02-30", "2026-03-01", "no such date"], ["x", "2026-03-01", "garbage"], [undefined, "2026-03-01", "half"]]) {
    eq(c.resolveRange("custom", f, t, now).key, "this_month", `custom ${why} → this month`);
  }
  eq(c.resolveRange("custom", "2026-11-05", "2026-11-05", now).label, "5 November 2026", "one-day custom label");
  eq(c.rangeBounds({ from: "2026-12-01", to: "2026-12-31" }),
    { fromTs: "2026-12-01T00:00:00+07:00", toTs: "2027-01-01T00:00:00+07:00" }, "bounds: end exclusive, WIB");
  eq(c.jakartaDate("2026-12-13T18:30:00Z"), "2026-12-14", "a timestamp's Jakarta date");
  eq(c.jakartaDate("2026-12-13"), "2026-12-13", "a date stays");

  // ── trend buckets ───────────────────────────────────────────────────────
  let tb = c.trendBuckets({ from: "2026-12-01", to: "2026-12-31" });
  eq([tb.unit, tb.buckets.length, tb.buckets[0].key, tb.buckets[30].key], ["day", 31, "2026-12-01", "2026-12-31"], "a month → days");
  tb = c.trendBuckets({ from: "2026-01-01", to: "2026-12-14" });
  eq([tb.unit, tb.buckets.length, tb.buckets[0].key, tb.buckets[11].key], ["month", 12, "2026-01", "2026-12"], "a year → months");
  tb = c.trendBuckets({ from: "2026-11-20", to: "2027-02-03" });
  eq(tb.buckets.map((b) => b.key), ["2026-11", "2026-12", "2027-01", "2027-02"], "months across a year, partial ends");

  // ── payment mapping ─────────────────────────────────────────────────────
  eq(c.bookingPayment("paid", true), "paid", "paid wins over folio");
  eq(c.bookingPayment("unpaid", true), "folio", "unpaid on folio");
  eq(c.bookingPayment("partial", false), "partial", "partial");
  eq(c.bookingPayment("pending_verification", false), "verifying", "verifying");
  eq(c.bookingPayment("refunded", false), "refunded", "refunded");
  eq(c.bookingPayment("unpaid", false), "unpaid", "unpaid");

  // ── summary ─────────────────────────────────────────────────────────────
  const row = (o) => ({ id: Math.random().toString(36).slice(2), code: "X", customer: "—", description: "", product: null,
    discount: 0, cost: 0, payment: "paid", href: null, lines: [], ...o, gross: (o.net ?? 0) + (o.discount ?? 0) });
  const rows = [
    row({ kind: "booking", date: "2026-12-02", net: 150000, discount: 50000, cost: 10000, customer: "Ana", product: "Ruang Rapat A", payment: "unpaid" }),
    row({ kind: "booking", date: "2026-12-02", net: 100000, customer: "Budi", product: "Ruang Rapat A" }),
    row({ kind: "contract", date: "2026-12-05", net: 3000000, customer: "PT Maju", product: "Private Office 1", payment: "partial" }),
    row({ kind: "walk_in", date: "2026-12-05", net: 45000, discount: 5000, cost: 20000, customer: "Ana", payment: "folio",
      lines: [{ name: "Kopi", qty: 2, unit: "gelas", price: 15000, included: false }, { name: "Roti", qty: 1, unit: "pcs", price: 20000, included: false }] }),
    row({ kind: "walk_in", date: "2026-12-07", net: 30000, lines: [{ name: "Kopi", qty: 2, unit: "gelas", price: 15000, included: false }] }),
    row({ kind: "membership", date: "2026-12-01", net: 400000, product: "Mingguan", customer: "Citra" }),
    row({ kind: "membership", date: "2026-12-08", net: 0, product: "Day Pass", customer: "Dodi" }),
    row({ kind: "booking", date: "2026-12-09", net: 80000, payment: "refunded", product: "Studio" }),
    // outside the range: counted in totals (the reader passes only rows in range), but no bucket
    row({ kind: "booking", date: "2026-11-30", net: 1, product: "Studio" }),
  ];
  const s = c.summarize(rows, { from: "2026-12-01", to: "2026-12-31" });
  eq(s.totals.count, 9, "count");
  eq(s.totals.net, 150000 + 100000 + 3000000 + 45000 + 30000 + 400000 + 0 + 80000 + 1, "net");
  eq(s.totals.discount, 55000, "discount");
  eq(s.totals.gross, s.totals.net + 55000, "gross = net + discount");
  eq(s.totals.cost, 30000, "cost");
  eq(s.totals.paid, 100000 + 30000 + 400000 + 0 + 1, "paid = settled in full");
  eq(s.totals.owed, 150000 + 3000000 + 45000, "owed = unpaid + partial + folio, not refunded");
  eq(s.byKind.map((k) => k.kind), ["booking", "contract", "walk_in", "membership"], "kinds in fixed order");
  eq(s.byKind.map((k) => k.count), [4, 1, 2, 2], "count by kind");
  eq(s.byKind.find((k) => k.kind === "walk_in").net, 75000, "walk-in net");
  eq(s.byKind.reduce((n, k) => n + k.net, 0), s.totals.net, "kinds add up to the total");
  const dec2 = s.trend.buckets.find((b) => b.key === "2026-12-02");
  eq([dec2.net, dec2.count], [250000, 2], "trend: day bucket");
  eq(s.trend.buckets.reduce((n, b) => n + b.net, 0), s.totals.net - 1, "trend: out-of-range row has no bucket");
  eq(s.byPayment.map((p) => p.payment), ["paid", "partial", "folio", "unpaid", "refunded"], "payment states present, fixed order");
  eq(s.byPayment.reduce((n, p) => n + p.count, 0), 9, "payment counts add up");
  const kopi = s.topProducts.find((p) => p.name === "Kopi");
  eq([kopi.count, kopi.amount, kopi.type], [4, 60000, "Barang / layanan"], "walk-in lines merge by name");
  const rr = s.topProducts.find((p) => p.name === "Ruang Rapat A");
  eq([rr.count, rr.amount], [2, 300000], "unit ranks by gross");
  eq(s.topProducts[0].name, "Private Office 1", "top product first");
  check(!s.topProducts.some((p) => p.name === "Day Pass"), "a Rp0 product is not ranked");
  eq(s.topCustomers[0].name, "PT Maju", "top customer");
  const ana = s.topCustomers.find((x) => x.name === "Ana");
  eq([ana.count, ana.amount], [2, 195000], "customer merges across kinds");
  check(!s.topCustomers.some((x) => x.name === "—"), "no-name customers are not ranked");
  eq(c.summarize(rows, { from: "2026-12-01", to: "2026-12-31" }, 3).topProducts.length, 3, "top N");

  const empty = c.summarize([], { from: "2026-12-14", to: "2026-12-14" });
  eq([empty.totals.count, empty.totals.net, empty.byPayment.length, empty.trend.buckets.length], [0, 0, 0, 1], "empty range");

  // ── sort ────────────────────────────────────────────────────────────────
  const sorted = c.sortRows([
    row({ kind: "membership", date: "2026-12-02", code: "M1" }),
    row({ kind: "walk_in", date: "2026-12-02", code: "PJ2" }),
    row({ kind: "walk_in", date: "2026-12-02", code: "PJ1" }),
    row({ kind: "booking", date: "2026-12-03", code: "B1" }),
    row({ kind: "booking", date: "2026-12-01", code: "B0" }),
  ]);
  eq(sorted.map((x) => x.code), ["B0", "PJ1", "PJ2", "M1", "B1"], "sorted by date, kind, code");

  // ── Excel export (src/lib/xlsx/write.ts, site-sales-xlsx.ts) ────────────
  const x = await import("../src/lib/xlsx/write.ts");
  const wb = await import("../src/lib/reports/site-sales-xlsx.ts");
  const zlib = require("node:zlib");
  eq([x.colName(0), x.colName(25), x.colName(26), x.colName(701), x.colName(702)], ["A", "Z", "AA", "ZZ", "AAA"], "column names");
  eq([x.excelDate("1900-03-01"), x.excelDate("2026-12-13")], [61, 46369], "Excel day numbers");
  eq(x.crc32(Buffer.from("123456789")).toString(16), "cbf43926", "CRC-32 check value");
  eq(x.safeSheetNames(["a/b", "A B", "x".repeat(40), ""]), ["a b", "A B (2)", "x".repeat(31), "Sheet4"], "sheet names");

  /** The zip's entries, read back through the central directory. */
  const unzip = (buf) => {
    const out = {};
    const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    let p = buf.readUInt32LE(eocd + 16);
    for (let n = buf.readUInt16LE(eocd + 10); n > 0; n--) {
      const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16);
      const packed = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24);
      const nameLen = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32);
      const local = buf.readUInt32LE(p + 42);
      const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const body = buf.subarray(start, start + packed);
      const data = method === 8 ? zlib.inflateRawSync(body) : body;
      out[name] = { data: data.toString("utf8"), ok: data.length === size && x.crc32(data) === crc };
      p += 46 + nameLen + extra + comment;
    }
    return out;
  };

  const range = c.resolveRange("this_month", undefined, undefined, now);
  const book = (withCost) => wb.salesWorkbook({
    siteName: "Site <A&B>", range, rows: c.sortRows(rows), withCost,
    channels: [{ label: "QRIS", payments: 2, amount: 50000 }], printedAt: "13 Desember 2026 20.00",
  });
  const sheets = book(true);
  eq(sheets.map((s) => s.name), ["Ringkasan", "Transaksi", "Item"], "three sheets");
  const tx = sheets[1];
  const header = tx.rows[tx.headerRow - 1].map((cell) => cell.v);
  check(header.includes("HPP"), "HPP column with site.revenue");
  check(!book(false)[1].rows[tx.headerRow - 1].map((cell) => cell.v).includes("HPP"), "no HPP column without it");
  check(!JSON.stringify(book(false)).includes("HPP"), "no HPP anywhere without site.revenue");
  eq(tx.filterLastRow - tx.headerRow, rows.length, "the filter covers every transaction");
  check(tx.rows.length > tx.filterLastRow, "and stops above the total");
  const netCol = header.indexOf("Neto");
  const totalRow = tx.rows[tx.rows.length - 1];
  eq(totalRow[netCol].v, c.summarize(rows, range).totals.net, "total row = summary net");
  const itemLines = rows.reduce((n, r) => n + r.lines.length, 0);
  eq(sheets[2].rows.length - sheets[2].headerRow, itemLines, "one Item row per line");

  const file = x.buildXlsx(sheets);
  const z = unzip(file);
  eq(Object.keys(z).sort(), ["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml",
    "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml", "xl/worksheets/sheet3.xml"], "zip entries");
  check(Object.values(z).every((e) => e.ok), "every entry inflates to its size and CRC");
  check(z["xl/worksheets/sheet1.xml"].data.includes("Site &lt;A&amp;B&gt;"), "text is escaped");
  check(z["xl/worksheets/sheet2.xml"].data.includes(`<autoFilter ref="A${tx.headerRow}:`)
    && z["xl/worksheets/sheet2.xml"].data.includes(`${tx.filterLastRow}"/>`), "autofilter ref");
  check(z["xl/workbook.xml"].data.includes(`'Transaksi'!$A$${tx.headerRow}:`), "autofilter defined name");
  check(z["xl/worksheets/sheet2.xml"].data.includes(`s="6"><v>${x.excelDate(rows[0].date)}</v>`), "dates as day numbers");

  // If openpyxl is about, it reads the file back the way a spreadsheet would.
  const { spawnSync } = require("node:child_process");
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "xlsx-")), "t.xlsx");
  fs.writeFileSync(tmp, file);
  const py = spawnSync("python3", ["-I", "-c", `
import sys, openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
ws = wb["Transaksi"]
print(wb.sheetnames, ws.auto_filter.ref, ws.freeze_panes, type(ws.cell(${tx.headerRow + 1}, 1).value).__name__, ws.cell(${tx.rows.length}, ${netCol + 1}).value)
`, tmp], { encoding: "utf8" });
  if (py.status === 0) {
    const out = py.stdout.trim();
    check(out.startsWith("['Ringkasan', 'Transaksi', 'Item']"), `openpyxl reads it: ${out}`);
    check(out.includes(`A${tx.headerRow}:J${tx.filterLastRow}`), `openpyxl filter: ${out}`);
    check(out.includes(`A${tx.headerRow + 1}`), `frozen header: ${out}`);
    check(out.includes("datetime"), `dates are dates: ${out}`);
    check(out.endsWith(String(c.summarize(rows, range).totals.net)), `total: ${out}`);
  } else console.log("  (openpyxl not available, skipped reading back)", py.stderr.trim().split("\n").pop());

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
