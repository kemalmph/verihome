import { createAdminClient } from "@/lib/supabase/admin";
import { readSiteHouseRules } from "@/lib/coworking/house-rules-read";
import { planListingProblems, unitListingProblems } from "./listing-gate";
import { bookableOnline } from "./booking-rules";

/**
 * Everything the public page /p/[slug] shows (Tahap 1, owner 19 Dec 2026).
 * Read on the server with the service role, selecting only shown columns —
 * never notes, cost, occupancy or who rents what. Null for a site that is not
 * listed publicly or not active, so the page answers 404.
 *
 * The listing gate is applied again here: a unit or plan still ticked but no
 * longer passing (a price marked ESTIMASI later, its last photo removed, a
 * plan retired) is left off rather than shown wrong.
 */
export async function getStorefront(slug: string) {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  const admin = createAdminClient();
  const { data: site } = await admin.from("sites")
    .select("id, name, slug, site_type, area, address, google_maps_url, opening_time, closing_time, logo_key, header_key")
    .eq("slug", slug).eq("listed_publicly", true).eq("status", "active").maybeSingle();
  if (!site) return null;
  const siteId = site.id as string;

  const [{ data: units }, { data: plans }, { data: siteAmen }, { data: forms }, rules] = await Promise.all([
    admin.from("lettable_units")
      .select("id, name, unit_type, letting_mode, capacity, size_sqm, price, status, notes, public_description, requires_membership")
      .eq("site_id", siteId).eq("listed_publicly", true).order("unit_type").order("name"),
    admin.from("membership_plans")
      .select("id, name, price, period, status, notes, day_passes_per_month, meeting_room_hours_per_month, hot_desk_included, mail_handling, address_use")
      .eq("site_id", siteId).eq("listed_publicly", true).order("price"),
    admin.from("site_amenities").select("amenity_id, amenities(label, icon)").eq("site_id", siteId),
    admin.from("site_member_forms").select("public_token").eq("site_id", siteId).eq("status", "open")
      .order("created_at").limit(1),
    readSiteHouseRules(siteId),
  ]);

  const unitIds = (units ?? []).map((u) => u.id as string);
  const { data: photos } = unitIds.length
    ? await admin.from("site_photos").select("id, unit_id, caption")
        .eq("site_id", siteId).eq("kind", "unit").in("unit_id", unitIds).order("sort_order").order("created_at")
    : { data: [] as { id: string; unit_id: string; caption: string | null }[] };
  const photosOf = new Map<string, { id: string; caption: string | null }[]>();
  for (const p of photos ?? []) {
    const list = photosOf.get(p.unit_id as string) ?? [];
    list.push({ id: p.id as string, caption: (p.caption as string | null) ?? null });
    photosOf.set(p.unit_id as string, list);
  }

  const shownUnits = (units ?? [])
    .filter((u) => unitListingProblems({
      price: u.price as number | null, notes: u.notes as string | null,
      public_description: u.public_description as string | null, status: u.status as string,
      photo_count: photosOf.get(u.id as string)?.length ?? 0,
    }).length === 0)
    .map((u) => ({
      id: u.id as string, name: u.name as string, unit_type: u.unit_type as string,
      letting_mode: u.letting_mode as string, capacity: Number(u.capacity),
      size_sqm: u.size_sqm === null ? null : Number(u.size_sqm), price: Number(u.price),
      description: (u.public_description as string).trim(),
      photos: photosOf.get(u.id as string) ?? [],
      /** Booked straight from the page (Tahap 3): hourly or daily, open to anyone. */
      bookable: bookableOnline({ letting_mode: u.letting_mode as string, requires_membership: u.requires_membership as boolean | null }),
    }));

  const shownPlans = (plans ?? [])
    .filter((p) => planListingProblems({ price: p.price as number, notes: p.notes as string | null, status: p.status as string }).length === 0)
    .map((p) => ({
      id: p.id as string, name: p.name as string, price: Number(p.price), period: p.period as string,
      description: (p.notes as string).trim(),
      day_passes: Number(p.day_passes_per_month), meeting_hours: Number(p.meeting_room_hours_per_month),
      hot_desk: Boolean(p.hot_desk_included), mail: Boolean(p.mail_handling), address: Boolean(p.address_use),
    }));

  const amenities = (siteAmen ?? [])
    .map((a) => {
      const am = Array.isArray(a.amenities) ? a.amenities[0] : a.amenities;
      return am ? { label: (am as { label: string }).label, icon: (am as { icon: string | null }).icon ?? null } : null;
    })
    .filter((a): a is { label: string; icon: string | null } => !!a)
    .sort((a, b) => a.label.localeCompare(b.label, "id"));

  return {
    site: {
      name: site.name as string, slug: site.slug as string, site_type: site.site_type as string,
      area: (site.area as string | null) ?? null, address: (site.address as string | null) ?? null,
      google_maps_url: (site.google_maps_url as string | null) ?? null,
      opening_time: (site.opening_time as string | null) ?? null, closing_time: (site.closing_time as string | null) ?? null,
      has_logo: !!site.logo_key, has_header: !!site.header_key,
    },
    units: shownUnits,
    plans: shownPlans,
    amenities,
    rules,
    signupToken: (forms?.[0]?.public_token as string | undefined) ?? null,
  };
}

export type Storefront = NonNullable<Awaited<ReturnType<typeof getStorefront>>>;

/** Lease units and yearly plans show "from" and a quote button (K3, 19 Dec 2026). */
export const unitIsQuoted = (lettingMode: string) => lettingMode === "lease";
export const planIsQuoted = (period: string) => period === "yearly";
