"use server";

import { revalidatePath } from "next/cache";
import { requirePermission, requireAnyPermission, requireAdmin, NotFoundError } from "@/lib/auth/guards";
import {
  accessibleSiteIds, getSiteActor, requireRecordAccess, requireSiteAccess,
} from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPaymentMethod } from "@/lib/coworking/payment-methods";
import {
  isLettingMode, isSiteStatus, isSiteType, isUnitStatus, isUnitType,
} from "@/lib/coworking/taxonomy";

/**
 * Coworking: sites and the lettable units inside them.
 *
 * Every function here checks access itself. Not because the /admin layout is
 * missing, but because a layout gates *rendering a page* and these are
 * separately addressable POST endpoints that any signed-in client can invoke
 * from anywhere (§19.6, and the Next.js docs say the same thing in their own
 * words). A disabled button is not a rule.
 *
 * Phase 3: access is per site (requireSiteAccess, site-access.ts). A unit's
 * site is read from the unit, never taken from the form; a form site id that
 * disagrees with the record is not-found. Only a superadmin sets owner_id.
 */

export interface SiteRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  site_type: string;
  area: string | null;
  address: string | null;
  owner_id: string | null;
  owner_name: string | null;
  opening_time: string | null;
  closing_time: string | null;
  notes: string | null;
  unit_count: number;
  capacity: number;
}

export interface UnitRow {
  id: string;
  site_id: string;
  name: string;
  unit_type: string;
  letting_mode: string;
  capacity: number;
  floor: string | null;
  size_sqm: number | null;
  price: number | null;
  status: string;
  notes: string | null;
  /** The checkbox (site.member_rules). */
  members_only: boolean;
  /** members_only, or a type that is always for members (private_room, hot_desk). Generated. */
  requires_membership: boolean;
}

/** name → url-safe slug, with a base-36 suffix so two "Lantai 2" never collide. */
function slugify(name: string): string {
  const base = name.toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "site"}-${Date.now().toString(36)}`;
}

function text(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

/** Empty string means "not set", which is a different thing from zero. */
function optionalText(fd: FormData, key: string): string | null {
  const v = text(fd, key);
  return v === "" ? null : v;
}

function optionalNumber(fd: FormData, key: string): number | null | "invalid" {
  const v = text(fd, key).replace(",", ".");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : "invalid";
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export async function listSites(): Promise<SiteRow[]> {
  const actor = await getSiteActor();
  if (!actor) throw new NotFoundError();
  const reach = await accessibleSiteIds(actor);
  if (!reach.all && reach.ids.length === 0) throw new NotFoundError();
  const admin = createAdminClient();

  let query = admin
    .from("sites")
    .select("id, name, slug, status, site_type, area, address, owner_id, opening_time, closing_time, notes")
    .order("name");
  if (!reach.all) query = query.in("id", reach.ids);
  const { data: sites } = await query;

  if (!sites?.length) return [];

  // Unit counts come from one query rather than one per site. Capacity counts
  // only lettable stock: a retired desk is not somewhere anyone can sit.
  const { data: units } = await admin
    .from("lettable_units")
    .select("site_id, capacity, status")
    .in("site_id", sites.map((s) => s.id));

  const { data: owners } = await admin
    .from("owners")
    .select("id, name")
    .in("id", sites.map((s) => s.owner_id).filter(Boolean) as string[]);

  const ownerName = new Map((owners ?? []).map((o) => [o.id, o.name as string]));

  return sites.map((s) => {
    const mine = (units ?? []).filter((u) => u.site_id === s.id);
    return {
      ...s,
      owner_name: s.owner_id ? ownerName.get(s.owner_id) ?? null : null,
      unit_count: mine.length,
      capacity: mine
        .filter((u) => u.status === "available")
        .reduce((sum, u) => sum + Number(u.capacity ?? 0), 0),
    } as SiteRow;
  });
}

export async function getSite(siteId: string) {
  await requireSiteAccess(siteId, "site.view");
  const admin = createAdminClient();

  const { data: site } = await admin
    .from("sites")
    .select("id, name, slug, status, site_type, area, address, google_maps_url, owner_id, opening_time, closing_time, notes, payment_methods, email, social_media, contact, listed_publicly")
    .eq("id", siteId)
    .maybeSingle();

  if (!site) return null;

  const { data: units } = await admin
    .from("lettable_units")
    .select("id, site_id, name, unit_type, letting_mode, capacity, floor, size_sqm, price, status, notes, members_only, requires_membership")
    .eq("site_id", siteId)
    .order("unit_type")
    .order("name");

  return { site, units: (units ?? []) as UnitRow[] };
}

/** Every owner's name. Only a superadmin assigns a site's owner, so only they need it. */
export async function listOwnerOptions() {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin.from("owners").select("id, name").order("name");
  return (data ?? []) as { id: string; name: string }[];
}

// ─── Sites ──────────────────────────────────────────────────────────────────

export async function createSite(
  fd: FormData,
): Promise<{ error?: string; id?: string; slug?: string }> {
  // Creating a site: superadmin and admin_general (both hold operate_all).
  // Site owners and site staff cannot create sites.
  const caller = await requirePermission("sites.operate_all");
  const isSuperadmin = caller.roles.includes("superadmin");

  const name = text(fd, "name");
  if (!name) return { error: "Nama site wajib diisi." };

  const ownerId = optionalText(fd, "owner_id");
  if (ownerId && !isSuperadmin) {
    return { error: "Hanya superadmin yang boleh menetapkan pemilik site." };
  }

  const status = text(fd, "status") || "draft";
  if (!isSiteStatus(status)) return { error: "Status site tidak dikenal." };

  const siteType = text(fd, "site_type") || "coworking";
  if (!isSiteType(siteType)) return { error: "Tipe site tidak dikenal." };

  const opening = optionalText(fd, "opening_time");
  const closing = optionalText(fd, "closing_time");
  // The database enforces this too; saying it here means the person gets a
  // sentence instead of a constraint violation.
  if ((opening === null) !== (closing === null)) {
    return { error: "Isi jam buka dan jam tutup bersama-sama, atau kosongkan keduanya." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sites")
    .insert({
      name,
      slug: slugify(name),
      status,
      site_type: siteType,
      area: optionalText(fd, "area"),
      address: optionalText(fd, "address"),
      google_maps_url: optionalText(fd, "google_maps_url"),
      owner_id: isSuperadmin ? ownerId : null,
      opening_time: opening,
      closing_time: closing,
      notes: optionalText(fd, "notes"),
    })
    .select("id, slug")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/site");
  // The slug goes back too, so a site created in the browser lands on
  // /site/cosystem-kemang rather than on its uuid. Both resolve, but the
  // first URL someone sees is the one they copy.
  return { id: data.id as string, slug: data.slug as string };
}

export async function updateSite(fd: FormData): Promise<{ error?: string }> {
  const id = text(fd, "id");
  let access;
  try { access = await requireSiteAccess(id, "site.settings"); } catch { return { error: "Not found." }; }

  // owner_id is a superadmin decision. Anyone else's form has no owner field;
  // a request that carries one anyway, with a different value, is refused
  // rather than silently half-applied.
  const isSuperadmin = access.actor.isSuperadmin;
  const admin = createAdminClient();
  if (!isSuperadmin && fd.has("owner_id")) {
    const { data: cur } = await admin.from("sites").select("owner_id").eq("id", id).maybeSingle();
    if ((optionalText(fd, "owner_id") ?? null) !== ((cur?.owner_id as string) ?? null)) {
      return { error: "Hanya superadmin yang boleh mengubah pemilik site." };
    }
  }

  const name = text(fd, "name");
  if (!name) return { error: "Nama site wajib diisi." };

  const status = text(fd, "status");
  if (!isSiteStatus(status)) return { error: "Status site tidak dikenal." };

  const siteType = text(fd, "site_type");
  if (!isSiteType(siteType)) return { error: "Tipe site tidak dikenal." };

  const opening = optionalText(fd, "opening_time");
  const closing = optionalText(fd, "closing_time");
  if ((opening === null) !== (closing === null)) {
    return { error: "Isi jam buka dan jam tutup bersama-sama, atau kosongkan keduanya." };
  }

  // Email, social media and contacts (20261210090000, owner 6 Dec 2026).
  const email = optionalText(fd, "email")?.toLowerCase() ?? null;
  if (email && (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) {
    return { error: "Format email site tidak valid." };
  }
  const socialMedia = optionalText(fd, "social_media");
  const contact = optionalText(fd, "contact");
  if ((socialMedia?.length ?? 0) > 2000 || (contact?.length ?? 0) > 2000) {
    return { error: "Media sosial dan kontak masing-masing maksimal 2000 karakter." };
  }

  // Payment methods (20261205090000), only when the form carries the
  // checkboxes — another form posting here must not empty them.
  let paymentMethods: string[] | undefined;
  if (fd.has("payment_methods_present")) {
    paymentMethods = [...new Set(fd.getAll("payment_methods").map(String))].filter(isPaymentMethod);
    if (paymentMethods.length === 0) return { error: "Pilih minimal satu metode bayar." };
  }

  // Public directory (20261214090000), only when the form carries the box —
  // another form posting here must not take a site off it.
  const listed = fd.has("listed_publicly_present") ? fd.get("listed_publicly") === "1" : undefined;

  const { error } = await admin
    .from("sites")
    .update({
      ...(paymentMethods ? { payment_methods: paymentMethods } : {}),
      ...(listed !== undefined ? { listed_publicly: listed } : {}),
      name,
      status,
      site_type: siteType,
      area: optionalText(fd, "area"),
      address: optionalText(fd, "address"),
      google_maps_url: optionalText(fd, "google_maps_url"),
      ...(isSuperadmin ? { owner_id: optionalText(fd, "owner_id") } : {}),
      opening_time: opening,
      closing_time: closing,
      notes: optionalText(fd, "notes"),
      email,
      social_media: socialMedia,
      contact,
    })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/site");
  revalidatePath(`/site/${id}`);
  return {};
}

// ─── Units ──────────────────────────────────────────────────────────────────

export async function createUnit(fd: FormData): Promise<{ error?: string; id?: string }> {
  const siteId = text(fd, "site_id");
  try { await requireSiteAccess(siteId, "site.units"); } catch { return { error: "Not found." }; }

  const name   = text(fd, "name");
  if (!name)   return { error: "Nama unit wajib diisi." };

  const unitType    = text(fd, "unit_type");
  const lettingMode = text(fd, "letting_mode");
  if (!isUnitType(unitType))       return { error: "Tipe unit tidak dikenal." };
  if (!isLettingMode(lettingMode)) return { error: "Cara sewa tidak dikenal." };

  const capacity = Number(text(fd, "capacity") || "1");
  if (!Number.isInteger(capacity) || capacity < 1) {
    return { error: "Kapasitas harus bilangan bulat minimal 1." };
  }

  const price = optionalNumber(fd, "price");
  if (price === "invalid") return { error: "Harga harus angka dan tidak negatif." };
  const costPrice = optionalNumber(fd, "cost_price");
  if (costPrice === "invalid") return { error: "HPP harus angka dan tidak negatif." };
  const sizeSqm = optionalNumber(fd, "size_sqm");
  if (sizeSqm === "invalid") return { error: "Luas harus angka dan tidak negatif." };

  const admin = createAdminClient();
  // The new id goes back to the form, which then sends the photos picked
  // while creating (they need a unit to belong to).
  const { data: created, error } = await admin.from("lettable_units").insert({
    site_id: siteId,
    name,
    unit_type: unitType,
    letting_mode: lettingMode,
    capacity,
    floor: optionalText(fd, "floor"),
    size_sqm: sizeSqm,
    price,
    cost_price: Math.round(costPrice ?? 0),
    notes: optionalText(fd, "notes"),
  }).select("id").single();

  if (error) {
    // The (site_id, name) unique constraint is the likely one, and "duplicate
    // key value violates..." is not a sentence anyone should have to read.
    if (error.code === "23505") {
      return { error: `Sudah ada unit bernama "${name}" di site ini.` };
    }
    return { error: error.message };
  }

  revalidatePath(`/site/${siteId}`);
  revalidatePath("/site");
  return { id: created.id as string };
}

export async function updateUnit(fd: FormData): Promise<{ error?: string }> {
  const id     = text(fd, "id");
  // The unit's own site, from the database; a form site_id that disagrees is not-found.
  let siteId: string;
  try { siteId = (await requireRecordAccess("unit", id, "site.units", text(fd, "site_id") || null)).siteId; }
  catch { return { error: "Not found." }; }

  const name = text(fd, "name");
  if (!name) return { error: "Nama unit wajib diisi." };

  const unitType    = text(fd, "unit_type");
  const lettingMode = text(fd, "letting_mode");
  const status      = text(fd, "status");
  if (!isUnitType(unitType))       return { error: "Tipe unit tidak dikenal." };
  if (!isLettingMode(lettingMode)) return { error: "Cara sewa tidak dikenal." };
  if (!isUnitStatus(status))       return { error: "Status unit tidak dikenal." };

  const capacity = Number(text(fd, "capacity") || "1");
  if (!Number.isInteger(capacity) || capacity < 1) {
    return { error: "Kapasitas harus bilangan bulat minimal 1." };
  }

  const price = optionalNumber(fd, "price");
  if (price === "invalid") return { error: "Harga harus angka dan tidak negatif." };
  const costPrice = optionalNumber(fd, "cost_price");
  if (costPrice === "invalid") return { error: "HPP harus angka dan tidak negatif." };
  const sizeSqm = optionalNumber(fd, "size_sqm");
  if (sizeSqm === "invalid") return { error: "Luas harus angka dan tidak negatif." };

  const admin = createAdminClient();
  const { error } = await admin
    .from("lettable_units")
    .update({
      name,
      unit_type: unitType,
      letting_mode: lettingMode,
      status,
      capacity,
      floor: optionalText(fd, "floor"),
      size_sqm: sizeSqm,
      price,
      // Only when the form carries it: a form without the field keeps the cost.
      ...(fd.has("cost_price") ? { cost_price: Math.round(costPrice ?? 0) } : {}),
      notes: optionalText(fd, "notes"),
    })
    .eq("id", id)
    .eq("site_id", siteId); // both, in one query — never load then compare

  if (error) {
    if (error.code === "23505") {
      return { error: `Sudah ada unit bernama "${name}" di site ini.` };
    }
    return { error: error.message };
  }

  revalidatePath(`/site/${siteId}`);
  revalidatePath("/site");
  return {};
}

/**
 * Retire rather than delete.
 *
 * A unit will carry bookings and ledger history as soon as the booking slice
 * lands, and deleting a row that money points at is how history develops
 * holes. `retired` takes it out of capacity and out of the dashboard while
 * leaving everything that refers to it intact.
 */
export async function retireUnit(fd: FormData): Promise<{ error?: string }> {
  const id     = text(fd, "id");
  let siteId: string;
  try { siteId = (await requireRecordAccess("unit", id, "site.units", text(fd, "site_id") || null)).siteId; }
  catch { return { error: "Not found." }; }

  const admin = createAdminClient();
  const { error } = await admin
    .from("lettable_units")
    .update({ status: "retired" })
    .eq("id", id)
    .eq("site_id", siteId);

  if (error) return { error: error.message };

  revalidatePath(`/site/${siteId}`);
  revalidatePath("/site");
  return {};
}

/** Sites a property can be linked to. Used by the listing edit form. */
export async function listSiteOptions() {
  await requireAnyPermission(["sites.operate_all","sites.finance_all"]);
  const admin = createAdminClient();
  const { data } = await admin.from("sites").select("id, name, site_type").order("name");
  return (data ?? []) as { id: string; name: string; site_type: string }[];
}

/**
 * Unit cost prices (HPP, 20261205090000), for whoever keeps units or the
 * catalog. Kept out of getSite so they never ride along to pages and client
 * components that only need the unit list.
 */
export async function getUnitCosts(siteId: string): Promise<Record<string, number>> {
  try { await requireSiteAccess(siteId, ["site.units", "site.catalog"]); } catch { return {}; }
  const { data } = await createAdminClient()
    .from("lettable_units").select("id, cost_price").eq("site_id", siteId);
  return Object.fromEntries((data ?? []).map((u) => [u.id as string, Number(u.cost_price ?? 0)]));
}
