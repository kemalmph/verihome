import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { requireSitePage } from "@/lib/auth/site-access";
import { listSitePhotos } from "@/lib/actions/site-photo-actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { SitePhotosManager } from "./SitePhotosManager";
import { SiteBanner } from "@/components/site/SiteBanner";

export const dynamic = "force-dynamic";

/**
 * Back office → Foto & Denah (owner, 7 Dec 2026): the site's logo, header
 * photo, hero picture and floor plans. Everything here is site.settings, so
 * the page requires it (SITE_PAGES says the same). Unit and facility photos
 * are added in their own forms in Facilities.
 */
export default async function SitePhotosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, "site.settings");
  const [{ data: site }, photos] = await Promise.all([
    createAdminClient().from("sites").select("id, name, slug").eq("id", access.siteId).maybeSingle(),
    listSitePhotos(access.siteId),
  ]);
  if (!site) notFound();

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/photos`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-[1100px]">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Photos & Floorplans</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site.name} brand={photos} />

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-ink">Photos & Floorplans</h1>
          <p className="text-ink-2 mt-1">
            Logo, foto header, foto utama, dan denah {site.name}. Foto tiap unit dan fasilitas ditambahkan di form unit
            dan form fasilitas di{" "}
            <Link href={`/site/${site.slug}/facilities`} className="text-brand-ink hover:underline">Units & Facilities</Link>.
          </p>
        </header>

        <SitePhotosManager siteId={site.id} photos={photos} />
      </main>
    </div>
  );
}
