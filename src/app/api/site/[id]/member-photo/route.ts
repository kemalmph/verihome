import { NextRequest } from "next/server";
import { requireSiteAccess } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid, resolveSiteId } from "@/lib/coworking/resolve";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * A member's or an applicant's profile photo (20261208090000):
 * ?member=<site_members.id> or ?application=<site_member_applications.id>.
 * site.members.view on the site in the path; the row is looked up together
 * with that site, so another site's id is not-found like a missing one.
 *
 * A member's photo is their account's (users.photo_key, 20261216090000):
 * served here only because they are a member of this site — the
 * site_members row of this site is what leads to the account.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const siteId = await resolveSiteId((await params).id);
  if (!siteId) return notFound();
  try { await requireSiteAccess(siteId, "site.members.view"); } catch { return notFound(); }

  const member = req.nextUrl.searchParams.get("member");
  const application = req.nextUrl.searchParams.get("application");
  const id = member ?? application ?? "";
  if (!looksLikeUuid(id)) return notFound();

  const admin = createAdminClient();
  let key: string | null = null;
  if (member) {
    const { data: sm } = await admin.from("site_members")
      .select("user_id").eq("id", id).eq("site_id", siteId).maybeSingle();
    if (!sm) return notFound();
    const { data: u } = await admin.from("users").select("photo_key").eq("id", sm.user_id).maybeSingle();
    key = (u?.photo_key as string | null) ?? null;
  } else {
    const { data } = await admin.from("site_member_applications")
      .select("photo_key").eq("id", id).eq("site_id", siteId).maybeSingle();
    key = (data?.photo_key as string | null) ?? null;
  }
  if (!key) return notFound();
  return photoResponse(key);
}
