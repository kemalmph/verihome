import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { HOUSE_RULE_CATEGORIES, siteGroupOf, type SiteGroup } from "@/lib/coworking/taxonomy";

/**
 * A site's house rules ("Peraturan") as a reader sees them: the fixed choices
 * and the ticked rules with their notes, nothing else (20261213090000).
 *
 * Deliberately not a server action. A "use server" export is an endpoint
 * anyone can POST to with any site id; this is called only by pages that have
 * already decided the reader may see this site — the public signup form (by
 * its token), the printed sheet (site.view), the public directory (sites
 * listed publicly). getHouseRules in house-rule-actions.ts is the staff
 * version, with everything on offer.
 */

export interface HouseRulesView {
  group: SiteGroup;
  occupantGender: string | null;
  couplesAllowed: boolean | null;
  petsPolicy: string | null;
  rules: { label: string; category: string; notes: string | null }[];
}

const order = (c: string) => {
  const i = (HOUSE_RULE_CATEGORIES as readonly string[]).indexOf(c);
  return i < 0 ? HOUSE_RULE_CATEGORIES.length : i;
};

export async function readHouseRules(siteIds: string[]): Promise<Map<string, HouseRulesView>> {
  const out = new Map<string, HouseRulesView>();
  if (!siteIds.length) return out;
  const admin = createAdminClient();
  const [{ data: sites }, { data: rows }] = await Promise.all([
    admin.from("sites").select("id, site_type, occupant_gender, couples_allowed, pets_policy").in("id", siteIds),
    admin.from("site_house_rules").select("site_id, notes, house_rules(label, category)").in("site_id", siteIds),
  ]);
  for (const s of sites ?? []) {
    out.set(s.id as string, {
      group: siteGroupOf((s.site_type as string) ?? ""),
      occupantGender: (s.occupant_gender as string | null) ?? null,
      couplesAllowed: (s.couples_allowed as boolean | null) ?? null,
      petsPolicy: (s.pets_policy as string | null) ?? null,
      rules: [],
    });
  }
  for (const r of rows ?? []) {
    const rule = (Array.isArray(r.house_rules) ? r.house_rules[0] : r.house_rules) as { label: string; category: string } | null;
    const v = out.get(r.site_id as string);
    if (rule && v) v.rules.push({ label: rule.label, category: rule.category, notes: (r.notes as string | null) ?? null });
  }
  for (const v of out.values()) {
    v.rules.sort((a, b) => order(a.category) - order(b.category) || a.label.localeCompare(b.label, "id"));
  }
  return out;
}

export async function readSiteHouseRules(siteId: string): Promise<HouseRulesView | null> {
  return (await readHouseRules([siteId])).get(siteId) ?? null;
}

/** Whether there is anything to show. */
export const hasHouseRules = (v: HouseRulesView | null | undefined) =>
  !!v && (v.rules.length > 0 || v.petsPolicy !== null
    || (v.group === "residence" && (v.occupantGender !== null || v.couplesAllowed !== null)));
