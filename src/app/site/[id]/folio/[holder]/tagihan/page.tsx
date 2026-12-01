import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFolioStatement, type FolioHolder } from "@/lib/actions/folio-actions";
import { PrintButton } from "@/components/print/PrintButton";
import { PRINT_CSS } from "@/components/print/print.css";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (ymd: string) =>
  new Date(`${ymd}T00:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KIND: Record<string, string> = { charge: "Tagihan", payment: "Pembayaran", correction: "Koreksi", refund: "Refund" };

/**
 * A folio statement to print or save as PDF and send to the member or the
 * company (20261202120000): opening balance, every movement in the period,
 * closing balance, and what is still to come. Print-to-PDF like the owner
 * statement (§15): the page is the document.
 */
export default async function FolioStatementPage({ params, searchParams }: {
  params: Promise<{ id: string; holder: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { id: param, holder: raw } = await params;
  const sp = await searchParams;
  const access = await requireSitePage(param, ["site.billing", "site.members"]);
  const m = raw.match(/^([mg])-([0-9a-f-]{36})$/);
  if (!m) notFound();
  const holder: FolioHolder = { kind: m[1] === "m" ? "member" : "group", id: m[2] };

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const from = sp.from && DATE.test(sp.from) ? sp.from : `${today.slice(0, 8)}01`;
  const to = sp.to && DATE.test(sp.to) && sp.to >= from ? sp.to : today;

  const st = await getFolioStatement(access.siteId, holder, from, to).catch(() => null);
  if (!st) notFound();
  const { data: site } = await createAdminClient().from("sites").select("name, slug, address").eq("id", access.siteId).single();
  const back = `/site/${site!.slug}/folio/${raw}`;

  return (
    <main className="min-h-screen bg-canvas print:bg-white py-8 px-4">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="no-print max-w-3xl mx-auto mb-4 flex flex-wrap items-end justify-between gap-3">
        <Link href={back} className="text-sm text-brand-ink hover:underline">← Kembali ke folio</Link>
        <form className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold text-ink-2">Dari
            <input type="date" name="from" defaultValue={from} className="block h-10 px-3 rounded-lg border border-line-strong bg-white text-sm" />
          </label>
          <label className="text-xs font-semibold text-ink-2">Sampai
            <input type="date" name="to" defaultValue={to} max={today} className="block h-10 px-3 rounded-lg border border-line-strong bg-white text-sm" />
          </label>
          <button type="submit" className="h-10 px-4 rounded-lg border border-line-strong bg-white text-sm font-medium text-ink-2">Tampilkan</button>
          <PrintButton label="Cetak / simpan PDF" />
        </form>
      </div>

      <article className="print-sheet max-w-3xl mx-auto bg-white border border-line rounded-2xl p-8 text-ink" data-statement>
        <header className="flex flex-wrap justify-between gap-6 border-b border-line pb-5 mb-6">
          <div>
            <p className="text-xl font-extrabold tracking-[-0.03em]">{site!.name}</p>
            {site!.address && <p className="text-sm text-ink-3 max-w-xs">{site!.address}</p>}
          </div>
          <div className="text-right">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-brand-ink">Tagihan folio</p>
            <p className="text-sm text-ink-2">{tgl(from)} – {tgl(to)}</p>
            <p className="text-xs text-ink-3">Dicetak {tgl(today)}</p>
          </div>
        </header>

        <section className="mb-6">
          <p className="text-xs text-ink-3">Kepada</p>
          <p className="text-lg font-bold">{st.folio.sub && holder.kind === "group" ? st.folio.sub : st.folio.name}</p>
          {holder.kind === "group" && st.folio.sub && <p className="text-sm text-ink-3">{st.folio.name}</p>}
          {holder.kind === "member" && st.folio.sub && <p className="text-sm text-ink-3">{st.folio.sub}</p>}
        </section>

        <table className="w-full text-sm mb-6">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-3">
              <th className="py-2 pr-3 font-semibold">Tanggal</th>
              <th className="py-2 pr-3 font-semibold">Keterangan</th>
              <th className="py-2 pl-3 font-semibold text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line">
              <td className="py-2 pr-3 text-ink-2 whitespace-nowrap">{tgl(from)}</td>
              <td className="py-2 pr-3 font-medium">Saldo awal</td>
              <td className="py-2 pl-3 text-right tabular-nums font-medium whitespace-nowrap">{rupiah(st.opening)}</td>
            </tr>
            {st.lines.length === 0 && (
              <tr><td colSpan={3} className="py-4 text-center text-ink-3">Tidak ada transaksi pada periode ini.</td></tr>
            )}
            {st.lines.map((l, i) => (
              <tr key={i} className="border-b border-line" data-statement-line={l.kind}>
                <td className="py-2 pr-3 text-ink-2 whitespace-nowrap align-top">{tgl(l.date)}</td>
                <td className="py-2 pr-3 align-top">
                  <span className="text-xs text-ink-3">{KIND[l.kind]}</span> {l.description}
                  {l.kind === "refund" && <span className="block text-xs text-ink-3">Uang dikembalikan; tidak mengubah saldo.</span>}
                </td>
                <td className="py-2 pl-3 text-right tabular-nums whitespace-nowrap align-top">
                  {l.effect < 0 ? `−${rupiah(-l.effect)}` : l.effect > 0 ? rupiah(l.effect) : `(${rupiah(l.amount)})`}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2} className="pt-3 pr-3 font-bold">Saldo akhir — harus dibayar</td>
              <td className="pt-3 pl-3 text-right tabular-nums text-lg font-extrabold whitespace-nowrap" data-statement-closing>{rupiah(st.closing)}</td>
            </tr>
          </tfoot>
        </table>

        {st.upcoming.length > 0 && (
          <section className="mb-6">
            <p className="text-sm font-semibold mb-1">Akan ditagihkan</p>
            <p className="text-xs text-ink-3 mb-2">Booking yang belum dipakai dan bulan membership yang belum dijalani. Belum termasuk saldo di atas.</p>
            <ul className="text-sm divide-y divide-line">
              {st.upcoming.map((u, i) => (
                <li key={i} className="py-1.5 flex justify-between gap-3">
                  <span className="text-ink-2">{u.description}</span>
                  <span className="tabular-nums whitespace-nowrap">{rupiah(u.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="border-t border-line pt-4 text-xs text-ink-3">
          Mohon lakukan pembayaran sebesar saldo akhir dan sertakan nama {holder.kind === "group" ? "perusahaan" : "member"} pada keterangan transfer.
        </footer>
      </article>
    </main>
  );
}
