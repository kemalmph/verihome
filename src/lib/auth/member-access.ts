import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";

/**
 * Who may open /account and its site pages (docs/rencana-panel-member.md
 * "Akses & keamanan").
 *
 *   requireAccountUser()       any signed-in person; /account/** is theirs.
 *   requireSiteMember(id)      the session's own site_members row at that
 *                              site, and the site is active. Anything else —
 *                              not a member, a site that does not exist, a
 *                              draft or closed site, a slug instead of an id —
 *                              is notFound(): the same answer whatever the
 *                              reason, so nobody learns which sites exist or
 *                              who belongs to them.
 *
 * The site id from the URL is only ever used together with the session's user
 * id, in one query. Nothing a member page reads is fetched by a record id
 * alone.
 */

export interface AccountUser {
  id: string;
  email: string | null;
}

/** The session's user id (auth only, no profile read), or null. Deduplicated per request. */
export const sessionAccount = cache(async (): Promise<AccountUser | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ? { id: user.id, email: user.email ?? null } : null;
});

/** Pages: the signed-in person, or a redirect to sign in and come back. */
export async function requireAccountUser(next = "/account"): Promise<AccountUser> {
  const user = await sessionAccount();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  return user;
}

export interface SiteMemberAccess {
  userId: string;
  siteId: string;
  /** site_members.id — the session's own row; never taken from a request. */
  memberId: string;
  /** The operator's status (owner's decision #2: inactive sees only bills and memberships). */
  status: "active" | "inactive";
  joinedOn: string;
  groupId: string | null;
  site: { id: string; name: string; slug: string; siteType: string };
}

/**
 * The session's membership at a site, or null. For route handlers, which
 * answer 404 themselves; pages use requireSiteMember.
 */
export const siteMembership = cache(async (siteId: string): Promise<SiteMemberAccess | null> => {
  if (!looksLikeUuid(siteId)) return null;
  const user = await sessionAccount();
  if (!user) return null;
  const { data } = await createAdminClient()
    .from("site_members")
    .select("id, status, joined_on, group_id, sites!inner(id, name, slug, site_type, status)")
    .eq("site_id", siteId)
    .eq("user_id", user.id)
    .eq("sites.status", "active")
    .maybeSingle();
  if (!data) return null;
  const site = (Array.isArray(data.sites) ? data.sites[0] : data.sites) as
    { id: string; name: string; slug: string; site_type: string } | null;
  if (!site) return null;
  return {
    userId: user.id,
    siteId: site.id,
    memberId: data.id as string,
    status: data.status === "inactive" ? "inactive" : "active",
    joinedOn: data.joined_on as string,
    groupId: (data.group_id as string | null) ?? null,
    site: { id: site.id, name: site.name, slug: site.slug, siteType: site.site_type },
  };
});

/**
 * Pages under /account/site/[id]. Signed out → sign in and come back; not a
 * member → 404. `activeOnly` (dashboard, events, house rules): an inactive
 * member gets 404 too — owner's decision #2 leaves them bills and memberships
 * only (phase 4).
 */
export async function requireSiteMember(
  siteId: string,
  opts: { activeOnly?: boolean; next?: string } = {},
): Promise<SiteMemberAccess> {
  await requireAccountUser(opts.next ?? `/account/site/${siteId}`);
  const access = await siteMembership(siteId);
  if (!access) notFound();
  if (opts.activeOnly && access.status !== "active") notFound();
  return access;
}
