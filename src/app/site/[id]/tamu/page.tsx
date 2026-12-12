import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { listSiteGuests } from "@/lib/actions/guest-actions";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { SiteBanner } from "@/components/site/SiteBanner";
import { AddGuestForm, GuestTable } from "./GuestTable";

export const dynamic = "force-dynamic";

/**
 * Guests (owner, 11 Dec 2026): people who book without being members — a
 * meeting room, a studio. Added here by hand ("Tambah tamu", ?tambah=1 opens
 * it), by the guest through the QR form (managed on Registration form), or by a booking at the front
 * office; listed with their visits, edited, and made members when they
 * register. Back office and finance read only.
 */
export default async function GuestsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tambah?: string }>;
}) {
  const { id: param } = await params;
  const { tambah } = await searchParams;
  const access = await requireSitePage(param, ["site.members.view", "site.reservations"]);
  const { data: site } = await createAdminClient().from("sites")
    .select("id, name, slug, guest_form_token, guest_form_open").eq("id", access.siteId).maybeSingle();
  if (!site) notFound();
  const canEdit = hasSitePermission(access.perms, ["site.reservations", "site.members"]);
  const guests = await listSiteGuests(site.id);
  const members = guests.filter((g) => g.site_member_id).length;
  const regular = guests.filter((g) => g.visits >= 3 && !g.site_member_id).length;


  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/tamu`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-[1200px]">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Guests</span>
        </nav>

        <SiteBanner siteId={access.siteId} name={site.name} brand={await getSiteBrand(access.siteId)} />

        <header className="mb-6">
          <h1 className="text-3xl font-bold text-ink">Daftar tamu</h1>
          <p className="text-ink-2 mt-1">
            Orang yang datang atau booking tanpa menjadi member, misalnya ruang rapat. Ditambahkan di sini, diisi sendiri
            lewat kode QR, atau tercatat otomatis saat booking di Front office; yang sering datang bisa diajak jadi member.
          </p>
        </header>

        <div className="grid grid-cols-3 gap-3 mb-6 max-w-2xl">
          <Stat label="Tamu" value={guests.length} />
          <Stat label="Datang ≥ 3 kali" value={regular} sub="belum member" />
          <Stat label="Sudah jadi member" value={members} />
        </div>

        {canEdit && <div className="mb-6"><AddGuestForm siteId={site.id} defaultOpen={tambah === "1"} /></div>}

        {/* The QR form is managed on Registration form (12 Dec 2026). */}
        <div className="mb-6 bg-white border border-line rounded-2xl shadow-card px-5 py-4 flex flex-wrap items-center justify-between gap-3" data-guest-form-moved>
          <p className="text-sm text-ink-2">
            Formulir tamu lewat QR{" "}
            <span className={`ml-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${site.guest_form_open ? "bg-brand-soft text-brand-ink" : "bg-canvas text-ink-3"}`}>
              {!site.guest_form_token ? "Belum dibuat" : site.guest_form_open ? "Dibuka" : "Ditutup"}
            </span>
          </p>
          <Link href={`/site/${site.slug}/formulir`} className="text-sm font-semibold text-brand-ink hover:underline">
            Kelola di Registration form
          </Link>
        </div>

        <GuestTable siteId={site.id} siteSlug={site.slug} guests={guests} canEdit={canEdit}
          canConvert={hasSitePermission(access.perms, "site.members")} />
      </main>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="bg-white border border-line rounded-2xl shadow-card px-4 py-3 min-w-0">
      <div className="text-xs font-semibold text-ink-3">{label}</div>
      <div className="text-2xl font-extrabold tracking-[-0.03em] tabular-nums text-ink">{value}</div>
      {sub && <div className="text-xs text-ink-3">{sub}</div>}
    </div>
  );
}
