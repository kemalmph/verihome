import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { SiteBanner } from "@/components/site/SiteBanner";
import { listInquiries, membershipOptionsForInquiry } from "@/lib/actions/inquiry-actions";
import { InquiryList } from "./InquiryList";

export const dynamic = "force-dynamic";

const TABS = [
  { v: "terbuka", label: "Terbuka" },
  { v: "selesai", label: "Selesai" },
  { v: "semua", label: "Semua" },
] as const;

/**
 * Inquiries (Tahap 2, owner 19 Dec 2026): questions sent from the site's
 * public page (/p/[slug]) — a visit, a price for a yearly lease, anything
 * else. The person is on the guest list already (K5: no account needed).
 * The desk contacts them, then turns the inquiry into a booking or a
 * contract (the form opens prefilled and links back), links a membership
 * sold at the desk, or closes it with a reason.
 *
 * site.reservations or site.members, like Reception.
 */
export default async function InquiriesPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ f?: string }>;
}) {
  const { id: param } = await params;
  const { f } = await searchParams;
  const access = await requireSitePage(param, ["site.reservations", "site.members"]);
  const canBook = hasSitePermission(access.perms, "site.reservations");
  const canMembers = hasSitePermission(access.perms, "site.members");
  const [{ data: site }, brand, rows, memberships] = await Promise.all([
    createAdminClient().from("sites").select("id, name, slug, listed_publicly").eq("id", access.siteId).maybeSingle(),
    getSiteBrand(access.siteId),
    listInquiries(access.siteId),
    canMembers ? membershipOptionsForInquiry(access.siteId) : Promise.resolve([]),
  ]);
  if (!site) notFound();

  const tab = TABS.some((t) => t.v === f) ? f! : "terbuka";
  const open = (s: string) => s === "new" || s === "contacted";
  const shown = rows.filter((r) => tab === "semua" ? true : tab === "selesai" ? !open(r.status) : open(r.status));
  const fresh = rows.filter((r) => r.status === "new").length;
  const contacted = rows.filter((r) => r.status === "contacted").length;
  const converted = rows.filter((r) => r.status === "converted").length;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/permintaan`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-[1200px]">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Inquiries</span>
        </nav>

        <SiteBanner siteId={access.siteId} name={site.name} brand={brand} />

        <header className="mb-6">
          <h1 className="text-3xl font-bold text-ink">Permintaan masuk</h1>
          <p className="text-ink-2 mt-1">
            Pertanyaan dari halaman publik site: minta kunjungan, minta penawaran harga, atau lainnya. Pengirimnya
            sudah tercatat di daftar tamu. Hubungi mereka, lalu jadikan booking, kontrak, atau membership.
          </p>
          {!site.listed_publicly && (
            <p className="mt-3 text-sm text-ink-3" data-inquiries-unlisted>
              Site ini belum tampil di marketplace, jadi belum ada yang bisa mengirim permintaan.
            </p>
          )}
        </header>

        <div className="grid grid-cols-3 gap-3 mb-6 max-w-2xl">
          <Stat label="Baru" value={fresh} />
          <Stat label="Sudah dihubungi" value={contacted} />
          <Stat label="Jadi transaksi" value={converted} />
        </div>

        <div className="flex flex-wrap gap-2 mb-4" role="tablist">
          {TABS.map((t) => (
            <Link key={t.v} href={`/site/${site.slug}/permintaan?f=${t.v}`} role="tab" aria-selected={tab === t.v}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold border ${tab === t.v ? "bg-ink text-white border-ink" : "bg-white text-ink-2 border-line-strong hover:bg-canvas"}`}>
              {t.label}
            </Link>
          ))}
        </div>

        <InquiryList siteSlug={site.slug} rows={shown} canBook={canBook} canMembers={canMembers} memberships={memberships} />
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-white border border-line rounded-2xl shadow-card px-4 py-3">
      <div className="text-xs text-ink-3">{label}</div>
      <div className="text-2xl font-bold text-ink">{value.toLocaleString("id-ID")}</div>
    </div>
  );
}
