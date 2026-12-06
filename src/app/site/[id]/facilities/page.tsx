import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getSite, getUnitCosts, listOwnerOptions } from "@/lib/actions/coworking-actions";
import { SiteDetailForm } from "./SiteDetailForm";
import { UnitManager } from "./UnitManager";
import { AmenityManager } from "./AmenityManager";
import { getAmenityAssignments } from "@/lib/actions/amenity-actions";
import { listSitePhotos } from "@/lib/actions/site-photo-actions";

export const dynamic = "force-dynamic";

/**
 * Facilities: the building (site details), its units and its amenities.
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

  const [result, owners, amenities, photos] = await Promise.all([
    getSite(id),
    access.actor.isSuperadmin ? listOwnerOptions() : Promise.resolve(null),
    getAmenityAssignments(id),
    listSitePhotos(id),
  ]);
  if (!result) notFound();

  const { site, units } = result;

  const lettable = units.filter((u) => u.status === "available");
  const seats = lettable.reduce((n, u) => n + Number(u.capacity ?? 0), 0);

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/facilities`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Facilities</span>
        </nav>

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-ink flex items-center gap-3">
            {photos.logo && (
              // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
              <img src={`/api/site/${site.id}/photo?brand=logo&v=${photos.logo}`} alt={`Logo ${site.name}`}
                className="h-10 w-10 rounded-xl object-contain bg-white border border-line" data-site-logo />
            )}
            Facilities
          </h1>
          <p className="text-ink-2 mt-1">
            Data gedung, {units.length} unit · {lettable.length} tersedia · kapasitas {seats}, dan amenity.
          </p>
        </header>

        {photos.header && (
          // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
          <img src={`/api/site/${site.id}/photo?brand=header&v=${photos.header}`} alt={`Foto ${site.name}`}
            className="w-full h-40 md:h-56 object-cover rounded-2xl border border-line mb-8" data-site-header />
        )}

        <SiteDetailForm site={site} owners={owners} canEdit={can("site.settings")} />

        <UnitManager
          siteId={site.id} units={units}
          photos={photos.photos.filter((p) => p.kind === "unit")}
          canEdit={can("site.units")} canMemberRules={can("site.member_rules")}
          costs={can("site.units") ? await getUnitCosts(site.id) : {}}
        />

        {/* Logo, header, hero and floor plans: Back office → Foto & Denah. Unit and
            facility photos: inside their own forms below (owner, 7 Dec 2026). */}
        {can("site.settings") && (
          <p className="mt-6 text-sm text-ink-3">
            Logo, foto header, foto utama, dan denah diatur di{" "}
            <Link href={`/site/${site.slug}/photos`} className="text-brand-ink hover:underline">Foto & Denah</Link>.
          </p>
        )}

        {(can("site.settings") || can("site.units")) && (
          <AmenityManager
            siteId={site.id} units={units} assignments={amenities}
            photos={photos.photos.filter((p) => p.kind === "amenity")}
            canEditSite={can("site.settings")} canEditUnits={can("site.units")}
            canMemberRules={can("site.member_rules")}
          />
        )}
      </main>
    </div>
  );
}
