import { NextRequest } from "next/server";
import { requireSiteAccess } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid, resolveSiteId } from "@/lib/coworking/resolve";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * The receipt photo of a member's payment proof (site_payment_claims,
 * 20261230090000), for staff who confirm payments: site.billing at the
 * claim's own site. A claim of another site is not-found like a missing one.
 * The photo is in the private bucket; this hands out a short-lived link.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const siteId = await resolveSiteId((await params).id);
  if (!siteId) return notFound();
  try { await requireSiteAccess(siteId, "site.billing"); } catch { return notFound(); }
  const claim = req.nextUrl.searchParams.get("claim") ?? "";
  if (!looksLikeUuid(claim)) return notFound();
  const { data } = await createAdminClient().from("site_payment_claims")
    .select("proof_key").eq("id", claim).eq("site_id", siteId).maybeSingle();
  const key = (data?.proof_key as string | null) ?? null;
  if (!key) return notFound();
  return photoResponse(key);
}
