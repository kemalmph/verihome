"use server";

import { revalidatePath } from "next/cache";
import { requireRecordAccess, requireSiteAccess } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * What a building and its rooms have.
 *
 * Amenities are a fixed vocabulary in a reference table, so the set written
 * here is always a set of ids that exist. The forms never invent one — adding
 * a new amenity is a migration, deliberately, because "AC" and "A/C" as two
 * facilities is the thing the table exists to prevent.
 */

export interface Amenity {
  id: string;
  code: string;
  label: string;
  category: string;
  icon: string | null;
}

export interface AmenityAssignments {
  all: Amenity[];
  site: string[];
  /** Site amenities ticked members-only (site.member_rules). */
  siteMembersOnly: string[];
  byUnit: Record<string, string[]>;
}

export async function getAmenityAssignments(siteId: string): Promise<AmenityAssignments> {
  await requireSiteAccess(siteId, "site.view");
  const admin = createAdminClient();

  const [{ data: all }, { data: siteRows }, { data: unitRows }] = await Promise.all([
    admin.from("amenities").select("id, code, label, category, icon").order("category").order("label"),
    admin.from("site_amenities").select("amenity_id, members_only").eq("site_id", siteId),
    admin
      .from("unit_amenities")
      .select("amenity_id, unit_id, lettable_units!inner(site_id)")
      .eq("lettable_units.site_id", siteId),
  ]);

  const byUnit: Record<string, string[]> = {};
  for (const r of unitRows ?? []) {
    (byUnit[r.unit_id] ??= []).push(r.amenity_id);
  }

  return {
    all: (all ?? []) as Amenity[],
    site: (siteRows ?? []).map((r) => r.amenity_id),
    siteMembersOnly: (siteRows ?? []).filter((r) => r.members_only).map((r) => r.amenity_id),
    byUnit,
  };
}

/**
 * Replace the whole set, rather than toggling one at a time.
 *
 * A toggle endpoint has to be told the current state by the caller, and a
 * caller working from a stale page would flip the wrong way. Sending the set
 * the operator can see is idempotent: submitting twice leaves the same rows.
 */
export async function setSiteAmenities(siteId: string, amenityIds: string[]) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const admin = createAdminClient();

  // Remove what was unticked and add what was ticked, leaving the rest alone:
  // deleting every row and inserting the set again would also wipe each
  // amenity's members_only flag, which back_office may not set (it is
  // site.member_rules) and so could not put back.
  const { data: current, error: readErr } = await admin
    .from("site_amenities").select("amenity_id").eq("site_id", siteId);
  if (readErr) return { error: readErr.message };
  const have = new Set((current ?? []).map((r) => r.amenity_id as string));
  const want = new Set(amenityIds);
  const drop = [...have].filter((id) => !want.has(id));
  const add = [...want].filter((id) => !have.has(id));

  if (drop.length) {
    const { error } = await admin.from("site_amenities").delete().eq("site_id", siteId).in("amenity_id", drop);
    if (error) return { error: error.message };
  }
  if (add.length) {
    const { error } = await admin
      .from("site_amenities")
      .insert(add.map((amenity_id) => ({ site_id: siteId, amenity_id })));
    if (error) return { error: error.message };
  }
  revalidatePath(`/site/${siteId}`);
  return { success: true };
}

export async function setUnitAmenities(siteId: string, unitId: string, amenityIds: string[]) {
  // The unit's site comes from the unit. Without this the action is a
  // separately addressable endpoint that edits any unit anywhere given its id
  // (§19.6) — the site in the URL would be decoration. A siteId that is not
  // the unit's site is not-found.
  try { await requireRecordAccess("unit", unitId, "site.units", siteId); } catch { return { error: "Not found." }; }
  const admin = createAdminClient();

  const { error: delErr } = await admin.from("unit_amenities").delete().eq("unit_id", unitId);
  if (delErr) return { error: delErr.message };

  if (amenityIds.length) {
    const { error } = await admin
      .from("unit_amenities")
      .insert(amenityIds.map((amenity_id) => ({ unit_id: unitId, amenity_id })));
    if (error) return { error: error.message };
  }
  revalidatePath(`/site/${siteId}`);
  return { success: true };
}
