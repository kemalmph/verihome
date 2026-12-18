import Link from "next/link";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { createAdminClient } from "@/lib/supabase/admin";
import { listFolios } from "@/lib/actions/folio-actions";
import { getFolioStatementAuto } from "@/lib/actions/statement-actions";
import { AutoStatementToggle } from "./AutoStatementToggle";
import { SiteBanner } from "@/components/site/SiteBanner";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

/** Every folio at the site with a balance (20261202090000). */
export default async function FoliosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, ["site.billing", "site.members"]);
  const canBilling = hasSitePermission(access.perms, "site.billing");
  const [folios, { data: site }, auto, brand] = await Promise.all([
    listFolios(access.siteId),
    createAdminClient().from("sites").select("name, slug").eq("id", access.siteId).single(),
    canBilling ? getFolioStatementAuto(access.siteId) : Promise.resolve(null),
    getSiteBrand(access.siteId),
  ]);
  const base = `/site/${site!.slug}`;
  const owed = folios.reduce((n, f) => n + f.owed, 0);
  const pending = folios.reduce((n, f) => n + f.pending, 0);

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={hasSitePermission(access.perms, "site.billing") ? `${base}/billing` : `${base}/members`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={base} className="hover:underline">{site!.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Folio</span>
        </nav>
        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site!.name} brand={brand} />

        <header className="mb-6">
          <h1 className="text-3xl font-bold text-ink">Folio member</h1>
          <p className="text-ink-2 mt-1">
            Tagihan bayar-belakangan per member dan per perusahaan. Terutang {rupiah(owed)} · tertunda {rupiah(pending)}.
          </p>
        </header>
        {auto !== null && <AutoStatementToggle siteId={access.siteId} initial={auto} />}
        <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden">
          {folios.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-3">Tidak ada folio dengan saldo.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead className="text-left">
                  <tr className="border-b border-line">
                    {["Folio", "Jenis", "Terutang", "Tertunda", "Batas kredit"].map((h, i) => (
                      <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${i >= 2 ? "text-right" : ""}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {folios.map((f) => (
                    <tr key={`${f.holder.kind}-${f.holder.id}`} className="border-b border-line last:border-0" data-folio={f.name}>
                      <td className="px-4 py-3">
                        <Link href={`${base}/folio/${f.holder.kind === "member" ? "m" : "g"}-${f.holder.id}`} className="font-semibold text-brand-ink hover:underline">{f.name}</Link>
                      </td>
                      <td className="px-4 py-3 text-ink-2">{f.holder.kind === "member" ? "Member" : "Perusahaan"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink font-medium">{rupiah(f.owed)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-2">{rupiah(f.pending)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-2">{f.credit_limit === null ? "—" : rupiah(f.credit_limit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
