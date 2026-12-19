import Link from "next/link";

/**
 * "Permintaan masuk" — on Reception (Tahap 2, owner 19 Dec 2026). Questions
 * from the site's public page (/p/[slug]) wait on /permintaan until the desk
 * answers them. Always drawn for the desk, so the page is one tap away even
 * when nothing is new; highlighted when something is.
 */
export function NewInquiriesNotice({ siteSlug, count }: { siteSlug: string; count: number }) {
  const fresh = count > 0;
  return (
    <Link
      href={`/site/${siteSlug}/permintaan`}
      className={`mb-6 flex items-center gap-3 rounded-2xl border px-5 py-4 text-sm text-ink transition-colors ${
        fresh ? "border-brand-light bg-brand-soft hover:border-brand" : "border-line bg-white hover:border-line-strong"
      }`}
      data-new-inquiries={count}
    >
      <span aria-hidden className={`material-symbols-outlined text-2xl shrink-0 ${fresh ? "text-brand-ink" : "text-ink-3"}`}>forum</span>
      <span className="min-w-0 flex-1">
        <span className="font-semibold">Permintaan masuk{fresh ? `: ${count} baru` : ""}.</span>{" "}
        <span className="text-ink-2">
          {fresh
            ? "Calon penyewa bertanya lewat halaman publik site. Hubungi mereka, lalu jadikan booking atau kontrak."
            : "Belum ada permintaan baru dari halaman publik site."}
        </span>
      </span>
      <span className="shrink-0 font-semibold text-brand-ink whitespace-nowrap">Buka →</span>
    </Link>
  );
}
