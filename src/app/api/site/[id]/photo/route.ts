import { NextRequest } from "next/server";
import { requireSiteAccess } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid, resolveSiteId } from "@/lib/coworking/resolve";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * A site image (20261209090000): ?brand=logo|header, or ?photo=<site_photos.id>
 * (unit, facility, floor plan). site.view on the site in the path; a photo
 * is looked up together with that site, so another site's id is not-found.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const siteId = await resolveSiteId((await params).id);
  if (!siteId) return notFound();
  try { await requireSiteAccess(siteId, "site.view"); } catch { return notFound(); }

  const admin = createAdminClient();
  const brand = req.nextUrl.searchParams.get("brand");
  if (brand === "logo" || brand === "header") {
    const { data } = await admin.from("sites").select("logo_key, header_key").eq("id", siteId).maybeSingle();
    const key = brand === "logo" ? data?.logo_key : data?.header_key;
    return key ? photoResponse(key as string) : notFound();
  }
  const id = req.nextUrl.searchParams.get("photo") ?? "";
  if (!looksLikeUuid(id)) return notFound();
  const { data } = await admin.from("site_photos").select("storage_key").eq("id", id).eq("site_id", siteId).maybeSingle();
  return data?.storage_key ? photoResponse(data.storage_key as string) : notFound();
}
