import { NextRequest } from "next/server";
import { siteMembership } from "@/lib/auth/member-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * A site's logo or header photo for its member pages: ?brand=logo|header.
 * The session must be a member of the site (active or not) — the same check
 * as the pages. Nothing else of the site: no unit photo, no floor plan, no
 * hero. Any other caller reads as not-found.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const brand = req.nextUrl.searchParams.get("brand");
  if (brand !== "logo" && brand !== "header") return notFound();
  const access = await siteMembership((await params).id);
  if (!access) return notFound();
  const { data } = await createAdminClient().from("sites").select("logo_key, header_key").eq("id", access.siteId).maybeSingle();
  const key = data?.[`${brand}_key` as const] as string | null | undefined;
  return key ? photoResponse(key) : notFound();
}
