/**
 * The vocabulary of the coworking module, in one place.
 *
 * These lists mirror the CHECK constraints on `lettable_units` exactly. They
 * live here, once, because the alternative is the form offering an option the
 * database rejects — or worse, the database accepting one the form never shows.
 * §10 is the same lesson from the viewing policy: copy that exists once cannot
 * disagree with itself.
 *
 * Changing either list means a migration that widens the CHECK, and the two
 * have to land together.
 */

/**
 * `group` is the batch the type is offered to (see SITE_TYPES); "all" for
 * both. The form keeps a unit's current type even when it is outside the
 * site's batch, so changing a site's type never rewrites a unit.
 */
export const UNIT_TYPES = [
  { value: "hot_desk",       label: "Hot desk",        hint: "Meja bebas, siapa pun yang datang",                            group: "workspace" },
  { value: "dedicated_desk", label: "Dedicated desk",  hint: "Meja tetap atas nama satu orang",                              group: "workspace" },
  { value: "private_room",   label: "Private office",  hint: "Kantor tertutup untuk satu penyewa, biasanya kontrak bulanan", group: "workspace" },
  { value: "meeting_room",   label: "Ruang rapat",     hint: "Dipesan per sesi",                                             group: "workspace" },
  { value: "event_space",    label: "Ruang acara",     hint: "Aula atau area serbaguna",                                     group: "all" },
  { value: "studio",         label: "Studio",          hint: "Studio rekaman / podcast, dipesan per jam",                    group: "workspace" },
  { value: "room",           label: "Kamar",           hint: "Kamar kos atau coliving untuk satu penyewa",                   group: "residence" },
  { value: "shared_room_bed",label: "Bed (kamar bersama)", hint: "Satu tempat tidur di kamar yang dipakai bersama",          group: "residence" },
  { value: "apartment_unit", label: "Unit apartemen",  hint: "Studio, 1BR, 2BR, dan seterusnya",                             group: "residence" },
  { value: "retail_lot",     label: "Lot ritel",       hint: "Disewakan ke penyewa ritel",                                   group: "all" },
  { value: "cafe",           label: "Kafe",            hint: "Area kafe di dalam gedung",                                    group: "all" },
  { value: "storage",        label: "Gudang / loker",  hint: "Penyimpanan",                                                  group: "all" },
] as const;

/** Unit types offered to a site of this batch. */
export const unitTypesFor = (group: SiteGroup) =>
  UNIT_TYPES.filter((t) => t.group === group || t.group === "all");

export const LETTING_MODES = [
  { value: "hourly",  label: "Per jam",   hint: "Dipesan per slot waktu" },
  { value: "daily",   label: "Harian",    hint: "Dipesan per hari" },
  { value: "monthly", label: "Bulanan",   hint: "Langganan berjalan" },
  { value: "lease",   label: "Sewa",      hint: "Kontrak jangka panjang" },
] as const;

export const UNIT_STATUSES = [
  { value: "available",   label: "Tersedia",    hint: "Boleh disewakan" },
  { value: "maintenance", label: "Perbaikan",   hint: "Sementara tidak disewakan" },
  { value: "retired",     label: "Tidak aktif", hint: "Tidak lagi dipakai" },
] as const;

/**
 * What kind of building a site is, and which batch it belongs to (owner,
 * 6 Dec 2026): workspace or residence. The batch decides which standard
 * facility types and unit types the site is offered — two batches rather than
 * one vocabulary per type, to keep it simple.
 *
 * Adding one means widening sites_site_type_check in the same change — a DROP
 * then ADD, never an ALTER, and the new value proven by writing a row with it
 * (§19.9).
 */
export const SITE_TYPES = [
  { value: "coworking",    label: "Coworking space", group: "workspace" },
  { value: "creative_hub", label: "Creative hub",    group: "workspace" },
  { value: "kos",          label: "Kos",             group: "residence" },
  { value: "coliving",     label: "Coliving",        group: "residence" },
  { value: "apartment",    label: "Apartemen sewa",  group: "residence" },
] as const;

export type SiteGroup = "workspace" | "residence";
export const SITE_GROUP_LABEL: Record<SiteGroup, string> = { workspace: "Workspace", residence: "Hunian" };

/** The batch of a site type; an unknown type reads as workspace, as every site was before. */
export const siteGroupOf = (siteType: string): SiteGroup =>
  SITE_TYPES.find((t) => t.value === siteType)?.group ?? "workspace";

/**
 * Reservation state. Mirrors unit_reservations_status_check.
 *
 * `completed` is what releases unearned_revenue into revenue_coworking, so it
 * is an accounting event, not a label — settle_unit_reservation_completion is
 * the only thing that should set it.
 */
export const RESERVATION_STATUSES = [
  { value: "pending",   label: "Menunggu",   hint: "Belum dibayar, masih menahan unit" },
  { value: "confirmed", label: "Terkonfirmasi", hint: "Sudah dibayar" },
  { value: "completed", label: "Selesai",    hint: "Sudah dipakai, pendapatan diakui" },
  { value: "cancelled", label: "Dibatalkan", hint: "Unit dilepas kembali" },
  { value: "expired",   label: "Kedaluwarsa", hint: "Tidak dibayar sampai batas waktu" },
] as const;

/** Mirrors unit_reservations_payment_status_check ('partial' since 20261201180000: a down payment or part of the balance). */
export const PAYMENT_STATUSES = [
  { value: "unpaid",               label: "Belum bayar" },
  { value: "partial",              label: "Dibayar sebagian" },
  { value: "pending_verification", label: "Menunggu verifikasi" },
  { value: "paid",                 label: "Lunas" },
  { value: "refunded",             label: "Dikembalikan" },
] as const;

/**
 * Which statuses hold a unit.
 *
 * The same two the exclusion constraint and the capacity check use. Defined
 * once because a dashboard that counted a cancelled reservation as occupancy
 * would disagree with the database about whether a room is free.
 */
export const HOLDING_STATUSES = ["pending", "confirmed"] as const;

export const SITE_STATUSES = [
  { value: "draft",  label: "Draf" },
  { value: "active", label: "Aktif" },
  { value: "closed", label: "Tutup" },
] as const;

export type UnitType    = (typeof UNIT_TYPES)[number]["value"];
export type LettingMode = (typeof LETTING_MODES)[number]["value"];
export type UnitStatus  = (typeof UNIT_STATUSES)[number]["value"];
export type SiteStatus  = (typeof SITE_STATUSES)[number]["value"];
export type SiteType    = (typeof SITE_TYPES)[number]["value"];
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number]["value"];
export type PaymentStatus     = (typeof PAYMENT_STATUSES)[number]["value"];

const setOf = (xs: readonly { value: string }[]) => new Set(xs.map((x) => x.value));

export const isUnitType    = (v: unknown): v is UnitType    => typeof v === "string" && setOf(UNIT_TYPES).has(v);
export const isLettingMode = (v: unknown): v is LettingMode => typeof v === "string" && setOf(LETTING_MODES).has(v);
export const isUnitStatus  = (v: unknown): v is UnitStatus  => typeof v === "string" && setOf(UNIT_STATUSES).has(v);
export const isSiteStatus  = (v: unknown): v is SiteStatus  => typeof v === "string" && setOf(SITE_STATUSES).has(v);
export const isSiteType    = (v: unknown): v is SiteType    => typeof v === "string" && setOf(SITE_TYPES).has(v);

export const unitTypeLabel = (v: string) =>
  UNIT_TYPES.find((t) => t.value === v)?.label ?? v;
export const lettingModeLabel = (v: string) =>
  LETTING_MODES.find((m) => m.value === v)?.label ?? v;
export const unitStatusLabel = (v: string) =>
  UNIT_STATUSES.find((s) => s.value === v)?.label ?? v;
export const siteStatusLabel = (v: string) =>
  SITE_STATUSES.find((s) => s.value === v)?.label ?? v;
export const siteTypeLabel = (v: string) =>
  SITE_TYPES.find((t) => t.value === v)?.label ?? v;
export const reservationStatusLabel = (v: string) =>
  RESERVATION_STATUSES.find((s) => s.value === v)?.label ?? v;
export const paymentStatusLabel = (v: string) =>
  PAYMENT_STATUSES.find((s) => s.value === v)?.label ?? v;

export const isReservationStatus = (v: unknown): v is ReservationStatus =>
  typeof v === "string" && setOf(RESERVATION_STATUSES).has(v);
export const isPaymentStatus = (v: unknown): v is PaymentStatus =>
  typeof v === "string" && setOf(PAYMENT_STATUSES).has(v);

/** What a price means, given how the unit is let. Shown next to every amount. */
export const pricePeriodLabel = (mode: string) =>
  ({ hourly: "/jam", daily: "/hari", monthly: "/bulan", lease: "/bulan" } as Record<string, string>)[mode] ?? "";

/** Membership status labels (memberships_status_check). */
export const MEMBERSHIP_STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu", active: "Aktif", expired: "Berakhir", cancelled: "Dibatalkan",
};

/**
 * "Ending soon": a renewal worth chasing. A monthly membership is always
 * within 30 days of its end, so 30 days would flag every one of them; it gets
 * a week. A yearly one gets a month.
 */
export function membershipEndsSoon(period: string, daysLeft: number): boolean {
  // A Day Pass ends the day it is bought: nothing to chase.
  if (period === "daily") return false;
  return daysLeft >= 0 && daysLeft <= (period === "yearly" ? 30 : period === "weekly" ? 2 : 7);
}

/** Membership plan periods (membership_plans_period_check, 20261221090000, 20261222090000). */
export const MEMBERSHIP_PERIODS = [
  { value: "daily",   label: "Harian (Day Pass)", per: "hari" },
  { value: "weekly",  label: "Mingguan",          per: "minggu" },
  { value: "monthly", label: "Bulanan",           per: "bulan" },
  { value: "yearly",  label: "Tahunan",           per: "tahun" },
] as const;
export const isMembershipPeriod = (v: string) => MEMBERSHIP_PERIODS.some((p) => p.value === v);
/** "hari" / "bulan" / "tahun": what a plan's price is per. */
export const membershipPer = (period: string) =>
  MEMBERSHIP_PERIODS.find((p) => p.value === period)?.per ?? "bulan";

/** Facility (amenity) categories; mirrors amenities_category_check. */
export const AMENITY_CATEGORIES = ["comfort", "tech", "service", "safety", "other"] as const;
export type AmenityCategory = (typeof AMENITY_CATEGORIES)[number];
export const AMENITY_CATEGORY_LABEL: Record<AmenityCategory, string> = {
  comfort: "Kenyamanan",
  tech: "Teknis",
  service: "Layanan",
  safety: "Keamanan",
  other: "Lainnya",
};

/** SITE_TYPES grouped by batch, for a select with an optgroup per batch. */
export const SITE_TYPE_GROUPS = (["workspace", "residence"] as const).map((g) => ({
  group: g, label: SITE_GROUP_LABEL[g], types: SITE_TYPES.filter((t) => t.group === g),
}));

// ─── house rules (20261213090000, owner 6 Dec 2026) ─────────────────────────

/** House rule categories; mirrors house_rules_category_check. */
export const HOUSE_RULE_CATEGORIES = ["guests", "conduct", "space", "safety", "other"] as const;
export type HouseRuleCategory = (typeof HOUSE_RULE_CATEGORIES)[number];
export const HOUSE_RULE_CATEGORY_LABEL: Record<HouseRuleCategory, string> = {
  guests: "Tamu & jam",
  conduct: "Ketertiban",
  space: "Penggunaan ruang",
  safety: "Keamanan",
  other: "Lainnya",
};

/**
 * Fixed choices rather than ticks, because a public listing filters on them
 * (owner, 6 Dec 2026). Mirror sites_occupant_gender_check and
 * sites_pets_policy_check; NULL in the database is "not stated".
 * Occupant gender is shown for residence sites only.
 */
export const OCCUPANT_GENDERS = [
  { value: "male",   label: "Putra" },
  { value: "female", label: "Putri" },
  { value: "mixed",  label: "Campur" },
] as const;
export const PET_POLICIES = [
  { value: "allowed",     label: "Boleh bawa hewan" },
  { value: "not_allowed", label: "Tidak boleh bawa hewan" },
  { value: "on_request",  label: "Boleh dengan izin pengelola" },
] as const;
/** sites.couples_allowed (kos pasutri), residence only; null = not stated. */
export const couplesAllowedLabel = (v: boolean | null | undefined) =>
  v === true ? "Pasutri boleh" : v === false ? "Pasutri tidak boleh" : null;
export type OccupantGender = (typeof OCCUPANT_GENDERS)[number]["value"];
export type PetPolicy      = (typeof PET_POLICIES)[number]["value"];
export const isOccupantGender = (v: unknown): v is OccupantGender =>
  typeof v === "string" && OCCUPANT_GENDERS.some((g) => g.value === v);
export const isPetPolicy = (v: unknown): v is PetPolicy =>
  typeof v === "string" && PET_POLICIES.some((p) => p.value === v);
export const occupantGenderLabel = (v: string | null | undefined) =>
  OCCUPANT_GENDERS.find((g) => g.value === v)?.label ?? null;
export const petPolicyLabel = (v: string | null | undefined) =>
  PET_POLICIES.find((p) => p.value === v)?.label ?? null;
