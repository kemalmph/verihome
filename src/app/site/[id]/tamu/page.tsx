import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { listSiteGuests } from "@/lib/actions/guest-actions";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { publicOrigin } from "@/lib/server/public-origin";
import { SiteBanner } from "@/components/site/SiteBanner";
import { AddGuestForm, GuestFormPanel, GuestTable } from "./GuestTable";

export const dynamic = "force-dynamic";

/**
 * Guests (owner, 11 Dec 2026): people who book without being members — a
 * meeting room, a studio. Added here by hand ("Tambah tamu", ?tambah=1 opens
 * it), by the guest through the QR form (#qr), or by a booking at the front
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

  const url = site.guest_form_token ? `${await publicOrigin()}/daftar-tamu/${site.guest_form_token}` : null;
  const svg = url ? await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0 }) : null;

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

        <div className="mb-6">
          <GuestFormPanel siteId={site.id} siteSlug={site.slug} url={url} svg={svg}
            open={!!site.guest_form_open} canEdit={canEdit} />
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
