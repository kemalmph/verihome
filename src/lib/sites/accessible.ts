import { createAdminClient } from "@/lib/supabase/admin";
import { cache } from "react";
import { relatedSitesOf, type SiteActor } from "@/lib/auth/site-access";
import type { SiteRef } from "@/lib/auth/identity";
import { sitePermissionsFor } from "@/lib/auth/site-permissions";
import type { NavSite } from "@/lib/nav/menu";

/**
 * The coworking sites this person may open, each with the site permissions
 * they hold there.
 *
 * The union of two branches, without duplicates:
 *  - global: sites.operate_all / sites.finance_all (or superadmin) reaches
 *    every site, with the permissions globalSitePermissions() gives;
 *  - per site: sites they own (owners.portal_access = 'active') or are
 *    site_staff of, with what those relations grant.
 * Someone who is both gets, per site, the union of the two.
 *
 * Used to decide what the sidebar lists. Opening a site, and every action in
 * it, is still checked by requireSiteAccess.
 *
 * Shared within one request (React cache, keyed by the actor getSiteActor
 * returns for that request); read again on the next.
 */
const byName = new Intl.Collator("en-US");

export const accessibleSites = cache(async (actor: SiteActor | null): Promise<NavSite[]> => {
  if (!actor) return [];
  const global = actor.global.length > 0;
  const [related, all] = await Promise.all([
    relatedSitesOf(actor.userId),
    global
      ? createAdminClient().from("sites").select("id, slug, name, owner_id").order("name", { ascending: true })
      : Promise.resolve(null),
  ]);

  // Global staff see every site, in the database's order. Everyone else sees
  // the sites their relations name, put in the same order the query above
  // would (the database collates names with ICU en-US, as Intl.Collator does).
  const rows: SiteRef[] = all
    ? ((all.data ?? []) as SiteRef[])
    : [...related.values()].map((e) => e.site).sort((a, b) => byName.compare(a.name, b.name));

  // Which of them are run for someone else (the Book page is theirs only).
  const thirdParty = new Set<string>();
  if (all) {
    for (const s of (all.data ?? []) as { id: string; owner_id: string | null }[]) if (s.owner_id) thirdParty.add(s.id);
  } else if (rows.length > 0) {
    const { data } = await createAdminClient().from("sites").select("id").in("id", rows.map((s) => s.id)).not("owner_id", "is", null);
    for (const s of data ?? []) thirdParty.add(s.id as string);
  }

  return rows.map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    thirdParty: thirdParty.has(s.id),
    perms: [...new Set([...actor.global, ...sitePermissionsFor(related.get(s.id)?.relations ?? [])])],
  }));
});
