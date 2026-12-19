import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getSite, getUnitCosts } from "@/lib/actions/coworking-actions";
import { getUnitOccupancy } from "@/lib/actions/coworking-dashboard";
import { occupancyState } from "./occupancy";
import { Thumbs } from "@/components/site-photos/PhotoParts";
import { UnitManager } from "./UnitManager";
import { AmenityManager } from "./AmenityManager";
import { AmenityTypeManager } from "./AmenityTypeManager";
import { getAmenityAssignments } from "@/lib/actions/amenity-actions";
import { listSitePhotos } from "@/lib/actions/site-photo-actions";
import { SiteBanner } from "@/components/site/SiteBanner";

export const dynamic = "force-dynamic";

/**
 * Facilities: the building's floor plans, its units and its amenities.
 * Each unit row shows its details, a photo that opens in a modal, the
 * amenities that come with it, and whether it is free or taken right now and
 * by whom, with a filter (owner, 14 Dec 2026); all three are edited in the unit's own form
 * (site.units). Below: Shared Facilities (Fasilitas Umum), the building's own,
 * then Facility Types (Jenis Fasilitas), the types both pick from (owner, 9 Dec 2026).
 * Site details moved to the dashboard (owner, 6 Dec 2026); floor plans are
 * shown here and added on Foto & Denah.
 * Unit photos live in the unit form, facility photos in the building's
 * facility form; logo, header, hero and floor plans have their own
 * back-office page, /site/[id]/photos (owner, 7 Dec 2026).
 * Was the site's own page until the sidebar was reordered (1 Dec 2026); the
 * site's address now opens the dashboard. Reading needs site.view; each
 * editor below checks its own permission, and so does every action.
 */

interface Props {
  params: Promise<{ id: string }>;
}

export default async function FacilitiesPage({ params }: Props) {
  const { id: param } = await params;
  // Not-found for "no such site" and "not yours" alike.
  const access = await requireSitePage(param, "site.view");
  const id = access.siteId;
  const can = (p: Parameters<typeof hasSitePermission>[1]) => hasSitePermission(access.perms, p);

  const [result, amenities, photos, occupancy] = await Promise.all([
    getSite(id),
    getAmenityAssignments(id),
    listSitePhotos(id),
    getUnitOccupancy(id),
  ]);
  if (!result) notFound();

  const { site, units } = result;

  const floorPlans = photos.photos.filter((p) => p.kind === "floor_plan");
  const lettable = units.filter((u) => u.status === "available");
  const seats = lettable.reduce((n, u) => n + Number(u.capacity ?? 0), 0);
  // Free or taken right now, from reservations — not the status column (owner, 14 Dec 2026).
  const states = units.map((u) => occupancyState(u.status, occupancy[u.id]));
  const vacant = states.filter((s) => s === "vacant").length;
  const occupied = states.filter((s) => s === "occupied").length;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/facilities`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Units & Facilities</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site.name} brand={photos} />

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-ink">Units & Facilities</h1>
          <p className="text-ink-2 mt-1">
            Denah, {units.length} unit · {vacant} kosong · {occupied} terisi · kapasitas {seats}, dan amenity.
          </p>
        </header>

        {/* Floor plans (owner, 6 Dec 2026): shown here, added and captioned on Back office › Photos & Floorplans. */}
        <section className="bg-white border border-line rounded-2xl shadow-card p-6 mb-10" data-panel="facility-floor-plans">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-ink">Denah</h2>
              <p className="text-sm text-ink-3 mt-0.5">Denah per lantai atau area. Klik untuk melihat ukuran penuh.</p>
            </div>
            {can("site.settings") && (
              <Link href={`/site/${site.slug}/photos`}
                className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap inline-flex items-center gap-1">
                <span aria-hidden className="material-symbols-outlined text-base">{floorPlans.length ? "edit" : "add_photo_alternate"}</span>
                {floorPlans.length ? "Kelola denah" : "Tambah denah"}
              </Link>
            )}
          </div>
          {floorPlans.length
            ? <Thumbs siteId={site.id} list={floorPlans} canEdit={false} big />
            : (
              <div className="rounded-xl border border-dashed border-line-strong bg-canvas px-4 py-10 text-center">
                <span aria-hidden className="material-symbols-outlined text-4xl text-ink-3">map</span>
                <p className="text-sm text-ink-3 mt-1">Belum ada denah.</p>
              </div>
            )}
        </section>

        <UnitManager
          siteId={site.id} units={units} group={amenities.group} occupancy={occupancy}
          amenities={amenities.all} unitAmenities={amenities.byUnit}
          photos={photos.photos.filter((p) => p.kind === "unit")}
          canEdit={can("site.units")} canMemberRules={can("site.member_rules")} canListing={can("site.settings")}
          costs={can("site.units") ? await getUnitCosts(site.id) : {}}
        />

        {/* Logo, header, hero and floor plans: Back office → Photos & Floorplans. Unit and
            facility photos: inside their own forms below (owner, 7 Dec 2026). */}
        {can("site.settings") && (
          <p className="mt-6 text-sm text-ink-3">
            Logo, foto header, foto utama, dan denah diatur di{" "}
            <Link href={`/site/${site.slug}/photos`} className="text-brand-ink hover:underline">Photos & Floorplans</Link>.
          </p>
        )}

        {(can("site.settings") || can("site.units")) && (
          <AmenityManager
            siteId={site.id} assignments={amenities}
            photos={photos.photos.filter((p) => p.kind === "amenity")}
            canEditSite={can("site.settings")}
            canMemberRules={can("site.member_rules")}
          />
        )}

        {/* Facility Types (Jenis Fasilitas): the types units and Shared Facilities pick from (owner, 9 Dec 2026). */}
        {(can("site.settings") || can("site.units")) && (
          <AmenityTypeManager siteId={site.id} all={amenities.all} group={amenities.group}
            otherBatch={amenities.otherBatch} canEdit={can("site.settings")} />
        )}
      </main>
    </div>
  );
}
