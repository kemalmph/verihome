import type { FolioHolder, FolioStatement } from "@/lib/coworking/folio-read";
import type { InvoiceChannel } from "@/lib/coworking/payment-channels-read";
import { paymentMethodLabel } from "@/lib/coworking/payment-methods";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (ymd: string) =>
  new Date(`${ymd}T00:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const KIND: Record<string, string> = { charge: "Tagihan", payment: "Pembayaran", correction: "Koreksi", refund: "Refund" };

/**
 * The folio statement as a printable sheet: the staff page
 * (/site/[id]/folio/[holder]/tagihan) and the public page a sent link opens
 * (/tagihan/[token]) render the same document. `channels` are the site's
 * payment channels marked to show on a statement (20261215090000): how to pay.
 */
export function StatementSheet({ site, st, holder, from, to, today, channels = [] }: {
  site: { name: string; address: string | null };
  st: FolioStatement;
  holder: FolioHolder;
  from: string;
  to: string;
  today: string;
  channels?: InvoiceChannel[];
}) {
  return (
      <article className="print-sheet max-w-3xl mx-auto bg-white border border-line rounded-2xl p-8 text-ink" data-statement>
        <header className="flex flex-wrap justify-between gap-6 border-b border-line pb-5 mb-6">
          <div>
            <p className="text-xl font-extrabold tracking-[-0.03em]">{site.name}</p>
            {site.address && <p className="text-sm text-ink-3 max-w-xs">{site.address}</p>}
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

        {channels.length > 0 && (
          <section className="mb-6" data-statement-channels>
            <p className="text-sm font-semibold mb-2">Cara membayar</p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {channels.map((c) => (
                <li key={c.id} className="border border-line rounded-xl p-3 text-sm" data-statement-channel={c.label}>
                  <p className="font-semibold">{c.label} <span className="text-xs font-normal text-ink-3">· {paymentMethodLabel(c.method)}</span></p>
                  {c.bank_name && <p className="text-ink-2">{c.bank_name}</p>}
                  {c.account_number && <p className="font-mono tabular-nums text-base tracking-wide">{c.account_number}</p>}
                  {c.account_holder && <p className="text-ink-2">a.n. {c.account_holder}</p>}
                  {c.instructions && <p className="text-xs text-ink-3 mt-1 whitespace-pre-line">{c.instructions}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="border-t border-line pt-4 text-xs text-ink-3">
          Mohon lakukan pembayaran sebesar saldo akhir dan sertakan nama {holder.kind === "group" ? "perusahaan" : "member"} pada keterangan transfer.
        </footer>
      </article>
  );
}
