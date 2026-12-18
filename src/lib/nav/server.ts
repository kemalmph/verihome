import { getViewer, requireOwner, type Viewer, type OwnerViewer } from "@/lib/auth/guards";
import { accessibleSites } from "@/lib/sites/accessible";
import { getSiteActor } from "@/lib/auth/site-access";
import { landingPath, type MenuInput } from "@/lib/nav/menu";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/auth/session";
import { cache } from "react";

export interface NavContext extends MenuInput {
  viewer: Viewer | null;
  owner: OwnerViewer | null;
}

/**
 * Everything the sidebar and the post-login redirect need to know about the
 * signed-in person: their staff roles, whether they are an active property
 * owner, and the sites they can reach. One person can be several of these at
 * once; the menu is the union, with no role picker.
 *
 * Every lookup re-reads the database on every request (getViewer,
 * requireOwner), so a revoked role or owner access disappears from the menu on
 * the next request. Failing to resolve either one is "not that", never an
 * error. Shared within one request (React cache): the sidebar, the user menu
 * and the navbar ask once between them.
 */
export const getNavContext = cache(async (): Promise<NavContext> => {
  const user = await getSessionUser();
  // The property-owner portal (Marketplace → "Portal Pemilik") is offered only
  // to an owner who has at least one property. An owners row is also what
  // makes someone a SITE owner, and a person who only owns a coworking site
  // has nothing in that portal: they see Site Management alone. This only
  // decides what the menu shows — the /owner gate (requireOwner) is unchanged.
  // Counted through the owners row of this user, so it can run alongside the
  // lookups below instead of after them.
  const properties = user
    ? createAdminClient()
        .from("properties").select("id, owners!inner(user_id)", { count: "exact", head: true })
        .eq("owners.user_id", user.id)
    : null;

  const [viewer, owner, actor, propertyCount] = await Promise.all([
    getViewer(),
    requireOwner().catch(() => null),
    getSiteActor(),
    properties ? properties.then(({ count }) => count ?? 0) : Promise.resolve(0),
  ]);
  // Sites come from the signed-in person, staff or not: a site owner or site
  // staff member holds no staff role (viewer is null) and still has sites.
  const sites = await accessibleSites(actor);

  return {
    viewer,
    owner,
    permissions: viewer?.permissions ?? [],
    isOwner: !!owner && propertyCount > 0,
    sites,
  };
});

/**
 * Start reading the nav context now, without waiting for it (Next's preload
 * pattern). The /site and /admin layouts call this once their gate has let
 * the visitor in, so the sidebar's reads run alongside the page's own instead
 * of after them; the sidebar then gets the same promise from cache().
 */
export function preloadNavContext(): void {
  getNavContext().catch(() => {
    // The sidebar awaits the same promise and reports the failure there.
  });
}

/** Where to send someone who has just signed in without asking for a particular page. */
export async function defaultLanding(): Promise<string> {
  return landingPath(await getNavContext());
}
