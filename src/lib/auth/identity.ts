import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The rows that say who someone is, read once per server request.
 *
 * getViewer (staff), getSiteActor (site areas), requireOwner (owner portal)
 * and the sidebar all start from the same few rows: the users profile, the
 * staff roles, the owners row, the site_staff rows. One page view used to
 * read each of them several times — once per guard, and the layout, the page,
 * every data function and the sidebar each run a guard. Here each is read
 * once and shared.
 *
 * React cache() is scoped to one server request. Nothing here outlives it:
 * the next request reads everything again, so a revoked role, a revoked
 * owner portal or a removed site_staff row stops working on the very next
 * request, as before. Never swap this for a cache that spans requests
 * (unstable_cache, "use cache", a module-level Map).
 *
 * SERVER ONLY (service key).
 */

export interface SiteRef {
  id: string;
  slug: string;
  name: string;
}

/** users profile and staff_roles rows (roles unfiltered: callers validate them). */
export const staffRowsOf = cache(async (userId: string) => {
  const admin = createAdminClient();
  const [{ data: profile }, { data: rows }] = await Promise.all([
    admin.from("users").select("id, email, name").eq("id", userId).maybeSingle(),
    admin.from("staff_roles").select("role").eq("user_id", userId),
  ]);
  return {
    profile: profile as { id: string; email: string | null; name: string | null } | null,
    roles: (rows ?? []).map((r) => r.role as unknown),
  };
});

/**
 * The owners row this user controls (owners.user_id is unique), whatever its
 * portal_access — callers decide what each value means — with the sites it
 * owns.
 */
export const ownerRowOf = cache(async (userId: string) => {
  const { data } = await createAdminClient()
    .from("owners")
    .select("id, name, email, portal_access, sites(id, slug, name)")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id as string,
    name: (data.name as string | null) ?? null,
    email: (data.email as string | null) ?? null,
    portal_access: data.portal_access as string,
    sites: ((data.sites ?? []) as SiteRef[]),
  };
});

/** Every site_staff row of this user, with the site it is on. */
export const siteStaffRowsOf = cache(async (userId: string) => {
  const { data } = await createAdminClient()
    .from("site_staff")
    .select("site_id, role, sites(id, slug, name)")
    .eq("user_id", userId);
  return (data ?? []).map((r) => ({
    site_id: r.site_id as string,
    role: r.role as unknown,
    site: (Array.isArray(r.sites) ? r.sites[0] : r.sites) as SiteRef | null,
  }));
});
