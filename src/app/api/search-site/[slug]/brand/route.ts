import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * The logo or header photo of a site on the public directory /search-site
 * (20261214090000): ?which=logo|header. Only for a site that is listed
 * publicly and active — the same two images its signup form already shows;
 * no unit photo, no floor plan. Any other site reads as not-found.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const which = req.nextUrl.searchParams.get("which");
  if (!/^[a-z0-9-]{1,100}$/.test(slug) || (which !== "logo" && which !== "header")) return notFound();
  const { data: site } = await createAdminClient().from("sites")
    .select("logo_key, header_key").eq("slug", slug).eq("listed_publicly", true).eq("status", "active").maybeSingle();
  const key = site?.[`${which}_key` as const] as string | null | undefined;
  return key ? photoResponse(key) : notFound();
}
