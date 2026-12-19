import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A unit photo on the public page /p/[slug] (Tahap 1): ?id=<site_photos id>.
 * Only a unit photo, of a unit that is listed publicly and available, at a
 * site that is listed publicly and active. Anything else — a floor plan, a
 * facility photo, an unlisted unit, another site's photo — reads as not-found,
 * the same answer as a photo that does not exist.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[a-z0-9-]{1,100}$/.test(slug) || !UUID.test(id)) return notFound();
  const { data } = await createAdminClient().from("site_photos")
    .select("storage_key, kind, sites!inner(slug, listed_publicly, status), lettable_units!site_photos_unit_fkey!inner(listed_publicly, status)")
    .eq("id", id).eq("kind", "unit")
    .eq("sites.slug", slug).eq("sites.listed_publicly", true).eq("sites.status", "active")
    .eq("lettable_units.listed_publicly", true).eq("lettable_units.status", "available")
    .maybeSingle();
  return data?.storage_key ? photoResponse(data.storage_key as string) : notFound();
}
