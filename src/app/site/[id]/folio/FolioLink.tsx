import Link from "next/link";
import { getFolio, type FolioHolder } from "@/lib/actions/folio-actions";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

/** A one-line folio summary with a link, for the member and group pages. */
export async function FolioLink({ siteId, siteSlug, holder }: { siteId: string; siteSlug: string; holder: FolioHolder }) {
  const f = await getFolio(siteId, holder).catch(() => null);
  if (!f) return null;
  return (
    <Link
      href={`/site/${siteSlug}/folio/${holder.kind === "member" ? "m" : "g"}-${holder.id}`}
      className="mb-6 flex flex-wrap items-center justify-between gap-3 bg-white border border-line rounded-2xl shadow-card px-5 py-3 hover:shadow-lift transition"
      data-folio-link
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
        <span aria-hidden className="material-symbols-outlined text-brand text-xl">receipt_long</span>
        {holder.kind === "member" ? "Folio member" : "Folio perusahaan"}
      </span>
      <span className="text-sm text-ink-2 tabular-nums">
        Terutang <b className="text-ink">{rupiah(f.owed)}</b> · tertunda {rupiah(f.pending)}
        {f.credit_limit !== null && <> · batas {rupiah(f.credit_limit)}</>}
      </span>
    </Link>
  );
}
