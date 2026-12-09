import Link from "next/link";

/**
 * "N members waiting for confirmation" — on the site dashboard and on Front
 * office (owner, 9 Dec 2026). Applications from the public signup form wait
 * on Member → Formulir until someone accepts them, and nothing else told the
 * desk they were there. Draws nothing when none wait.
 */
export function PendingApplicationsNotice({ siteSlug, count }: { siteSlug: string; count: number }) {
  if (count <= 0) return null;
  return (
    <Link
      href={`/site/${siteSlug}/members?tab=formulir`}
      className="mb-6 flex items-center gap-3 rounded-2xl border border-brand-light bg-brand-soft px-5 py-4 text-sm text-ink hover:border-brand transition-colors"
      data-pending-applications={count}
    >
      <span aria-hidden className="material-symbols-outlined text-brand-ink text-2xl shrink-0">how_to_reg</span>
      <span className="min-w-0 flex-1">
        <span className="font-semibold">{count} member menunggu konfirmasi.</span>{" "}
        <span className="text-ink-2">Pendaftaran lewat formulir perlu diterima atau ditolak sebelum mereka bisa masuk ke akunnya.</span>
      </span>
      <span className="shrink-0 font-semibold text-brand-ink whitespace-nowrap">Tinjau →</span>
    </Link>
  );
}
