"use server";

import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import type { SitePermission } from "@/lib/auth/site-permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { discardPhoto, readPhoto, storeImage } from "@/lib/coworking/member-photos";

/**
 * Site images (20261209090000, owner 6 Dec 2026): the site's logo, header
 * photo and hero picture (e.g. the exterior), and
 * photo, photos of each unit and each site facility, and floor plans.
 *
 *   listSitePhotos       site.view
 *   setSiteBrandImage    site.settings — logo / header / hero, replace or remove
 *   addSitePhoto         unit: site.units; facility and floor plan: site.settings
 *   deleteSitePhoto      the same permission as adding that kind
 *   updateSitePhoto      caption, the same permission
 *
 * Every image sits in the private R2 bucket; pages read them through
 * /api/site/[id]/photo after a site.view check. A unit or facility id from
 * the client is looked up with the site: another site's is not-found (the
 * composite foreign keys say the same in the database).
 */

export type PhotoKind = "unit" | "amenity" | "floor_plan";
const MAX_PHOTOS_PER_TARGET = 12;

export interface SitePhotoRow {
  id: string;
  kind: PhotoKind;
  unit_id: string | null;
  amenity_id: string | null;
  caption: string | null;
  created_at: string;
}

export interface SitePhotos {
  /** A short tag that changes with the image (for the browser cache), or null when there is none. */
  logo: string | null;
  header: string | null;
  hero: string | null;
  photos: SitePhotoRow[];
}

const KIND_PERMISSION: Record<PhotoKind, SitePermission> = {
  unit: "site.units",
  amenity: "site.settings",
  floor_plan: "site.settings",
};

const txt = (fd: FormData, k: string, max = 200) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v === "" ? null : v;
};

export async function listSitePhotos(siteId: string): Promise<SitePhotos> {
  await requireSiteAccess(siteId, "site.view");
  const admin = createAdminClient();
  const [{ data: site }, { data: photos }] = await Promise.all([
    admin.from("sites").select("logo_key, header_key, hero_key").eq("id", siteId).maybeSingle(),
    admin.from("site_photos").select("id, kind, unit_id, amenity_id, caption, created_at")
      .eq("site_id", siteId).order("sort_order").order("created_at"),
  ]);
  const tag = (k: string | null | undefined) => (k ? k.slice(-12, -4) : null);
  return { logo: tag(site?.logo_key), header: tag(site?.header_key), hero: tag(site?.hero_key), photos: (photos ?? []) as SitePhotoRow[] };
}

export type SiteBrand = Pick<SitePhotos, "logo" | "header" | "hero">;

/** Just the logo, header and hero tags, for the banner at the top of every site page. */
export async function getSiteBrand(siteId: string): Promise<SiteBrand> {
  await requireSiteAccess(siteId, "site.view");
  const { data: site } = await createAdminClient().from("sites")
    .select("logo_key, header_key, hero_key").eq("id", siteId).maybeSingle();
  const tag = (k: string | null | undefined) => (k ? k.slice(-12, -4) : null);
  return { logo: tag(site?.logo_key), header: tag(site?.header_key), hero: tag(site?.hero_key) };
}

function refresh(siteId: string) {
  revalidatePath(`/site/${siteId}`, "layout");
}

export type BrandImage = "logo" | "header" | "hero";
const BRAND_COLUMN: Record<BrandImage, "logo_key" | "header_key" | "hero_key"> = {
  logo: "logo_key", header: "header_key", hero: "hero_key",
};

/** Replace (field "photo") or remove (remove=1) the site's logo, header photo or hero picture. */
export async function setSiteBrandImage(siteId: string, which: BrandImage, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.settings");
    if (!Object.hasOwn(BRAND_COLUMN, which)) return { error: "Not found." };
    const col = BRAND_COLUMN[which];
    const admin = createAdminClient();
    const { data: site } = await admin.from("sites").select(col).eq("id", siteId).maybeSingle();
    if (!site) return { error: "Not found." };
    const old = (site as Record<string, string | null>)[col];

    let key: string | null = null;
    if (fd.get("remove") !== "1") {
      const photo = await readPhoto(fd.get("photo"));
      if (!photo) return { error: "Pilih gambar." };
      if ("error" in photo) return { error: photo.error };
      try { key = await storeImage("site-photos", siteId, photo); }
      catch { return { error: "Gambar gagal diunggah. Coba lagi." }; }
    }
    const { error } = await admin.from("sites").update({ [col]: key }).eq("id", siteId);
    if (error) {
      if (key) await discardPhoto(key);
      return { error: error.message };
    }
    if (old && old !== key) await discardPhoto(old);
    refresh(siteId);
    return { success: true as const };
  });
}

/** One photo of a unit, a site facility, or a floor plan. */
export async function addSitePhoto(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const kind = String(fd.get("kind") ?? "") as PhotoKind;
    if (!(kind in KIND_PERMISSION)) return { error: "Jenis foto tidak dikenal." };
    const access = await requireSiteAccess(siteId, KIND_PERMISSION[kind]);
    const admin = createAdminClient();

    let unitId: string | null = null;
    let amenityId: string | null = null;
    if (kind === "unit") {
      unitId = txt(fd, "unit_id", 40);
      if (!unitId || !looksLikeUuid(unitId)) return { error: "Not found." };
      const { data } = await admin.from("lettable_units").select("id").eq("id", unitId).eq("site_id", siteId).maybeSingle();
      if (!data) return { error: "Not found." };
    } else if (kind === "amenity") {
      amenityId = txt(fd, "amenity_id", 40);
      if (!amenityId || !looksLikeUuid(amenityId)) return { error: "Not found." };
      const { data } = await admin.from("site_amenities").select("amenity_id")
        .eq("site_id", siteId).eq("amenity_id", amenityId).maybeSingle();
      if (!data) return { error: "Not found." };
    }

    let q = admin.from("site_photos").select("id", { count: "exact", head: true }).eq("site_id", siteId).eq("kind", kind);
    if (unitId) q = q.eq("unit_id", unitId);
    if (amenityId) q = q.eq("amenity_id", amenityId);
    const { count } = await q;
    if ((count ?? 0) >= MAX_PHOTOS_PER_TARGET) return { error: `Maksimal ${MAX_PHOTOS_PER_TARGET} foto. Hapus yang lama dulu.` };

    const photo = await readPhoto(fd.get("photo"));
    if (!photo) return { error: "Pilih gambar." };
    if ("error" in photo) return { error: photo.error };
    let key: string;
    try { key = await storeImage("site-photos", siteId, photo); }
    catch { return { error: "Gambar gagal diunggah. Coba lagi." }; }

    const { data: row, error } = await admin.from("site_photos").insert({
      site_id: siteId, kind, unit_id: unitId, amenity_id: amenityId,
      storage_key: key, caption: txt(fd, "caption"), sort_order: count ?? 0,
      created_by: access.actor.userId,
    }).select("id").single();
    if (error) {
      await discardPhoto(key);
      return { error: error.message };
    }
    refresh(siteId);
    return { success: true as const, id: row.id as string };
  });
}

async function ownPhoto(siteId: string, photoId: string) {
  if (!looksLikeUuid(photoId)) return null;
  const { data } = await createAdminClient().from("site_photos")
    .select("id, kind, storage_key").eq("id", photoId).eq("site_id", siteId).maybeSingle();
  return data as { id: string; kind: PhotoKind; storage_key: string } | null;
}

export async function deleteSitePhoto(siteId: string, photoId: string) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.view");
    const p = await ownPhoto(siteId, photoId);
    if (!p) return { error: "Not found." };
    await requireSiteAccess(siteId, KIND_PERMISSION[p.kind]);
    const { error } = await createAdminClient().from("site_photos").delete().eq("id", p.id).eq("site_id", siteId);
    if (error) return { error: error.message };
    await discardPhoto(p.storage_key);
    refresh(siteId);
    return { success: true as const };
  });
}

export async function updateSitePhoto(siteId: string, photoId: string, caption: string | null) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.view");
    const p = await ownPhoto(siteId, photoId);
    if (!p) return { error: "Not found." };
    await requireSiteAccess(siteId, KIND_PERMISSION[p.kind]);
    const c = String(caption ?? "").trim().slice(0, 200) || null;
    const { error } = await createAdminClient().from("site_photos").update({ caption: c }).eq("id", p.id).eq("site_id", siteId);
    if (error) return { error: error.message };
    refresh(siteId);
    return { success: true as const };
  });
}
