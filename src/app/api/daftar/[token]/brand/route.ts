import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * The site's logo or header photo on its public signup form (20261209090000):
 * ?which=logo|header. The form's token is the only key: it opens these two
 * images of that one site and nothing else — no unit photo, no floor plan.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const which = req.nextUrl.searchParams.get("which");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token) || (which !== "logo" && which !== "header")) return notFound();
  const { data: f } = await createAdminClient().from("site_member_forms")
    .select("sites(logo_key, header_key)").eq("public_token", token).maybeSingle();
  const site = f && (Array.isArray(f.sites) ? f.sites[0] : f.sites) as { logo_key: string | null; header_key: string | null } | null;
  const key = which === "logo" ? site?.logo_key : site?.header_key;
  return key ? photoResponse(key) : notFound();
}
