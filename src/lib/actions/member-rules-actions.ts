"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, requireSiteAccess, siteGuard } from "@/lib/auth/site-access";

/**
 * Which units and site amenities are members-only.
 *
 * Owner's rule (1 Dec 2026): private offices and hot desks are always for
 * members — that is lettable_units.requires_membership, generated from the
 * type, and nothing here can switch it off. Every other unit and every site
 * amenity has a checkbox, and only "superstaff and above" may change it:
 * site.member_rules (owner, superstaff; globally sites.operate_all and
 * superadmin). back_office edits units but not this.
 *
 * Enforcement of a unit's rule is in create_unit_reservation_if_available
 * (20261201200000); a site amenity's flag is shown, not enforced — nothing
 * books an amenity.
 */

export async function setUnitMembersOnly(unitId: string, membersOnly: boolean) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("unit", unitId, "site.member_rules");
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("lettable_units")
      .update({ members_only: membersOnly === true })
      .eq("id", unitId)
      .select("unit_type, requires_membership")
      .maybeSingle();
    if (error) return { error: error.message };
    if (!data) return { error: "Not found." };
    revalidatePath(`/site/${access.siteId}`);
    return { success: true as const, requires_membership: Boolean(data.requires_membership) };
  });
}

export async function setSiteAmenityMembersOnly(siteId: string, amenityId: string, membersOnly: boolean) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.member_rules");
    const admin = createAdminClient();
    // Only an amenity the site has: a flag on an amenity it does not have
    // would be a row nobody can see.
    const { data, error } = await admin
      .from("site_amenities")
      .update({ members_only: membersOnly === true })
      .eq("site_id", siteId)
      .eq("amenity_id", amenityId)
      .select("amenity_id");
    if (error) return { error: error.message };
    if (!data || data.length === 0) return { error: "Fasilitas ini belum dipasang di gedung." };
    revalidatePath(`/site/${siteId}`);
    return { success: true as const };
  });
}
