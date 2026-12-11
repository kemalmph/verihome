import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * The site's logo, header photo or hero picture on its public guest form
 * (20261227090000): ?which=logo|header|hero. The guest-form token opens these
 * three images of that one site and nothing else, as /api/daftar/[token]/brand.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const which = req.nextUrl.searchParams.get("which");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token) || (which !== "logo" && which !== "header" && which !== "hero")) return notFound();
  const { data: site } = await createAdminClient().from("sites")
    .select("status, logo_key, header_key, hero_key").eq("guest_form_token", token).maybeSingle();
  if (!site || site.status === "closed") return notFound();
  const key = (site as Record<string, string | null>)[`${which}_key`];
  return key ? photoResponse(key) : notFound();
}
