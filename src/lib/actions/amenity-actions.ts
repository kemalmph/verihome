"use server";

import { revalidatePath } from "next/cache";
import { requireRecordAccess, requireSiteAccess } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { AMENITY_CATEGORIES, siteGroupOf, type AmenityCategory, type SiteGroup } from "@/lib/coworking/taxonomy";

/**
 * What a building and its rooms have.
 *
 * Amenities are a vocabulary in a reference table, so the set written here is
 * always a set of ids that exist. Standard types (site_id NULL) are shared by
 * every site and change only by migration. Since 6 Dec 2026 a site may also
 * add, rename and delete its own types (site_id = the site; owner's request) —
 * still one row per facility, so "AC" and "A/C" stay one: a site's label may
 * not repeat a standard one or another of its own.
 *
 * Standard types carry an audience — workspace, residence or all — and a site
 * is offered those of its batch (sites.site_type → SITE_TYPES[].group), its
 * own, and anything already ticked, so changing a site's type hides nothing
 * it has (owner, 6 Dec 2026).
 */

export interface Amenity {
  id: string;
  code: string;
  label: string;
  category: string;
  icon: string | null;
  /** The site's own type (editable there); false for a standard one. */
  own: boolean;
}

const LABEL_MAX = 60;

export interface AmenityAssignments {
  /** The types offered to this site (its batch, its own, anything ticked). */
  all: Amenity[];
  /** The site's batch, from its type. */
  group: SiteGroup;
  /** Standard types left out because they belong to the other batch. */
  otherBatch: number;
  site: string[];
  /** Site amenities ticked members-only (site.member_rules). */
  siteMembersOnly: string[];
  /** Each shared facility's optional description and capacity (20261220090000). */
  siteDetails: Record<string, SiteAmenityDetail>;
  byUnit: Record<string, string[]>;
}

export interface SiteAmenityDetail {
  description: string | null;
  capacity: number | null;
}

const DESCRIPTION_MAX = 500;
const CAPACITY_MAX = 100000;

export async function getAmenityAssignments(siteId: string): Promise<AmenityAssignments> {
  await requireSiteAccess(siteId, "site.view");
  const admin = createAdminClient();

  const [{ data: site }, { data: all }, { data: siteRows }, { data: unitRows }] = await Promise.all([
    admin.from("sites").select("site_type").eq("id", siteId).maybeSingle(),
    admin.from("amenities").select("id, code, label, category, icon, site_id, audience")
      .or(`site_id.is.null,site_id.eq.${siteId}`)
      .order("category").order("label"),
    admin.from("site_amenities").select("amenity_id, members_only, description, capacity").eq("site_id", siteId),
    admin
      .from("unit_amenities")
      .select("amenity_id, unit_id, lettable_units!inner(site_id)")
      .eq("lettable_units.site_id", siteId),
  ]);

  const byUnit: Record<string, string[]> = {};
  for (const r of unitRows ?? []) {
    (byUnit[r.unit_id] ??= []).push(r.amenity_id);
  }

  const group = siteGroupOf(site?.site_type ?? "");
  const ticked = new Set([
    ...(siteRows ?? []).map((r) => r.amenity_id as string),
    ...(unitRows ?? []).map((r) => r.amenity_id as string),
  ]);
  const offered = (all ?? []).filter((a) =>
    a.site_id === siteId || a.audience === "all" || a.audience === group || ticked.has(a.id));

  return {
    all: offered.map((a) => ({
      id: a.id, code: a.code, label: a.label, category: a.category, icon: a.icon, own: a.site_id === siteId,
    })),
    group,
    otherBatch: (all ?? []).length - offered.length,
    site: (siteRows ?? []).map((r) => r.amenity_id),
    siteMembersOnly: (siteRows ?? []).filter((r) => r.members_only).map((r) => r.amenity_id),
    siteDetails: Object.fromEntries((siteRows ?? []).map((r) => [
      r.amenity_id as string,
      { description: (r.description as string | null) ?? null, capacity: (r.capacity as number | null) ?? null },
    ])),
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

/**
 * The description and capacity of the building's shared facilities (owner,
 * 9 Dec 2026), saved with the facility form. Only rows already on the site
 * are touched: the update is keyed on (site_id, amenity_id), so an id that is
 * not this site's shared facility changes nothing. Empty means "not set".
 */
export async function setSiteAmenityDetails(
  siteId: string, details: { amenity_id: string; description?: string | null; capacity?: number | string | null }[],
) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const admin = createAdminClient();
  for (const d of details) {
    const description = String(d.description ?? "").trim() || null;
    if (description && description.length > DESCRIPTION_MAX) {
      return { error: `Deskripsi paling panjang ${DESCRIPTION_MAX} karakter.` };
    }
    const raw = String(d.capacity ?? "").trim();
    const capacity = raw === "" ? null : Number(raw);
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > CAPACITY_MAX)) {
      return { error: "Kapasitas harus bilangan bulat 1 atau lebih, atau dikosongkan." };
    }
    const { error } = await admin.from("site_amenities")
      .update({ description, capacity })
      .eq("site_id", siteId).eq("amenity_id", d.amenity_id);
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

// ─── the site's own facility types ──────────────────────────────────────────

/** Trimmed label and a known category, or the message to show. */
function readType(input: { label?: unknown; category?: unknown }):
  { label: string; category: AmenityCategory } | { error: string } {
  const label = typeof input.label === "string" ? input.label.replace(/\s+/g, " ").trim() : "";
  if (!label) return { error: "Nama jenis fasilitas wajib diisi." };
  if (label.length > LABEL_MAX) return { error: `Nama jenis fasilitas maksimal ${LABEL_MAX} karakter.` };
  const category = AMENITY_CATEGORIES.find((c) => c === input.category);
  if (!category) return { error: "Kategori tidak dikenal." };
  return { label, category };
}

/** The type with this label (any case) that the site can already see, other than `except`. */
async function sameLabel(siteId: string, label: string, except?: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("amenities").select("id, label, site_id")
    .or(`site_id.is.null,site_id.eq.${siteId}`);
  const want = label.toLocaleLowerCase("id");
  return (data ?? []).find((a) => a.id !== except && a.label.trim().toLocaleLowerCase("id") === want) ?? null;
}

function duplicateMessage(hit: { label: string; site_id: string | null }) {
  return hit.site_id
    ? `Jenis "${hit.label}" sudah ada di site ini.`
    : `"${hit.label}" sudah ada sebagai jenis standar — centang yang itu.`;
}

/**
 * null when id is the site's own type; otherwise the refusal. Another site's
 * type reads as not-found, like every cross-site record (§19.6).
 */
async function notOwnType(siteId: string, id: string, verb: string) {
  const { data } = await createAdminClient().from("amenities").select("site_id").eq("id", id).maybeSingle();
  if (data && data.site_id === siteId) return null;
  if (data && data.site_id === null) return { error: `Jenis standar tidak bisa ${verb} dari site.` };
  return { error: "Not found." };
}

export async function createAmenityType(siteId: string, input: { label: string; category: string }) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const t = readType(input);
  if ("error" in t) return t;
  const hit = await sameLabel(siteId, t.label);
  if (hit) return { error: duplicateMessage(hit) };

  // code is UNIQUE across every site and never shown; a site's own type gets
  // one that cannot meet a standard code (those have no "site_" prefix).
  const code = `site_${crypto.randomUUID().replace(/-/g, "")}`;
  const { data, error } = await createAdminClient().from("amenities")
    .insert({ site_id: siteId, code, label: t.label, category: t.category })
    .select("id").single();
  if (error) return { error: error.code === "23505" ? `Jenis "${t.label}" sudah ada di site ini.` : error.message };
  revalidatePath(`/site/${siteId}`);
  return { success: true, id: data.id as string };
}

export async function updateAmenityType(siteId: string, id: string, input: { label: string; category: string }) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const refusal = await notOwnType(siteId, id, "diubah");
  if (refusal) return refusal;
  const t = readType(input);
  if ("error" in t) return t;
  const hit = await sameLabel(siteId, t.label, id);
  if (hit) return { error: duplicateMessage(hit) };

  const { error } = await createAdminClient().from("amenities")
    .update({ label: t.label, category: t.category }).eq("id", id).eq("site_id", siteId);
  if (error) return { error: error.code === "23505" ? `Jenis "${t.label}" sudah ada di site ini.` : error.message };
  revalidatePath(`/site/${siteId}`);
  return { success: true };
}

/**
 * Only a type nothing uses. Deleting one still ticked would silently take it
 * off the building, its units and their photos; the operator unticks first,
 * where the form already says what goes with it.
 */
export async function deleteAmenityType(siteId: string, id: string) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const refusal = await notOwnType(siteId, id, "dihapus");
  if (refusal) return refusal;
  const admin = createAdminClient();
  const count = async (table: string) =>
    (await admin.from(table).select("amenity_id", { count: "exact", head: true }).eq("amenity_id", id)).count ?? 0;
  const [onSite, onUnits, inBundles] = await Promise.all([
    count("site_amenities"), count("unit_amenities"), count("site_bundle_amenities"),
  ]);
  const used = [
    onSite && "gedung",
    onUnits && `${onUnits} unit`,
    inBundles && `${inBundles} paket`,
  ].filter(Boolean);
  if (used.length) return { error: `Masih dipakai di ${used.join(", ")}. Lepas centangnya dulu, lalu hapus.` };

  const { error } = await admin.from("amenities").delete().eq("id", id).eq("site_id", siteId);
  if (error) return { error: error.message };
  revalidatePath(`/site/${siteId}`);
  return { success: true };
}
