import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteGroupOf, type SiteGroup } from "@/lib/coworking/taxonomy";
import type { SiteMemberAccess } from "@/lib/auth/member-access";
import { splitMemberEvents, PAST_EVENT_DAYS, MEMBER_EVENT_VISIBILITY, classifyMemberEvent, type MemberEventRow } from "./event-rules";

/**
 * What /account and /account/site/[id] read (docs/rencana-panel-member.md,
 * phase 3). Every function takes the user id the session resolved — from
 * requireAccountUser / requireSiteMember — and filters by it; a site id is only
 * used together with it. Never a server action: a "use server" export is an
 * endpoint anyone can POST to with any id.
 *
 * Every return type names its columns. Staff notes (site_members.notes,
 * memberships.notes, events.notes), credit_limit, added_by, expected
 * attendees and money of the site never leave this file.
 */

const jakartaYmd = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const daysBetween = (fromYmd: string, toYmd: string) =>
  Math.round((Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${fromYmd}T00:00:00Z`)) / 86_400_000);
const brandTag = (k: string | null | undefined) => (k ? k.slice(-12, -4) : null);
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

// ── The person's sites ─────────────────────────────────────────────────────

/** A site in the sidebar and on the home page. */
export interface MySite {
  id: string;
  name: string;
  siteType: string;
  group: SiteGroup;
  /** The person's membership status there (the operator's decision, not a date). */
  memberStatus: "active" | "inactive";
  joinedOn: string;
  /** The person's own site_members.id there; server-side only (the sidebar does not get it). */
  memberId: string;
  /** Cache tag of the site's logo, for /api/account/site/[id]/photo; null without one. */
  logo: string | null;
}

/** Every active site the person is a member of: active memberships first, then by name. */
export const myMemberSites = cache(async (userId: string): Promise<MySite[]> => {
  const { data } = await createAdminClient()
    .from("site_members")
    .select("id, status, joined_on, sites!inner(id, name, site_type, status, logo_key)")
    .eq("user_id", userId)
    .eq("sites.status", "active");
  const out: MySite[] = [];
  for (const r of data ?? []) {
    const s = one(r.sites as unknown as { id: string; name: string; site_type: string; logo_key: string | null });
    if (!s) continue;
    out.push({
      id: s.id, name: s.name, siteType: s.site_type, group: siteGroupOf(s.site_type),
      memberStatus: r.status === "inactive" ? "inactive" : "active",
      joinedOn: r.joined_on as string,
      memberId: r.id as string,
      logo: brandTag(s.logo_key),
    });
  }
  return out.sort((a, b) =>
    (a.memberStatus === "active" ? 0 : 1) - (b.memberStatus === "active" ? 0 : 1) || a.name.localeCompare(b.name, "id"));
});

/** Which marketplace pages have anything in them, for the sidebar (items without content are hidden). */
export const myMarketplaceItems = cache(async (userId: string) => {
  const admin = createAdminClient();
  const count = async (q: PromiseLike<{ count: number | null }>) => ((await q).count ?? 0) > 0;
  const [bookings, liveBookings, placements, viewings, saved] = await Promise.all([
    count(admin.from("bookings").select("id", { count: "exact", head: true }).eq("user_id", userId)),
    count(admin.from("bookings").select("id", { count: "exact", head: true }).eq("user_id", userId)
      .not("status", "in", '("cancelled","expired")')),
    count(admin.from("placements").select("id", { count: "exact", head: true }).eq("user_id", userId)
      .in("status", ["reported", "invoiced", "paid"])),
    count(admin.from("viewings").select("id", { count: "exact", head: true }).eq("user_id", userId)),
    count(admin.from("saved_listings").select("id", { count: "exact", head: true }).eq("user_id", userId)),
  ]);
  return { unit: liveBookings || placements, bookings, viewings, saved };
});

export type MarketplaceItems = Awaited<ReturnType<typeof myMarketplaceItems>>;

// ── One site ───────────────────────────────────────────────────────────────

export interface MemberSiteInfo {
  id: string;
  name: string;
  siteType: string;
  group: SiteGroup;
  area: string | null;
  address: string | null;
  mapsUrl: string | null;
  /** "08:00"; both null = open around the clock. */
  opens: string | null;
  closes: string | null;
  email: string | null;
  contact: string | null;
  socialMedia: string | null;
  brand: { logo: string | null; header: string | null };
  /** The person's team at this site, by name only. */
  team: string | null;
}

/** What a member may read about the site: public-facing details, no notes, no money. */
export async function memberSiteInfo(access: SiteMemberAccess): Promise<MemberSiteInfo> {
  const admin = createAdminClient();
  const [{ data: s }, { data: g }] = await Promise.all([
    admin.from("sites")
      .select("id, name, site_type, area, address, google_maps_url, opening_time, closing_time, email, contact, social_media, logo_key, header_key")
      .eq("id", access.siteId).maybeSingle(),
    access.groupId
      ? admin.from("site_member_groups").select("name").eq("id", access.groupId).eq("site_id", access.siteId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const hhmm = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 5) : null);
  return {
    id: access.siteId,
    name: (s?.name as string) ?? access.site.name,
    siteType: (s?.site_type as string) ?? access.site.siteType,
    group: siteGroupOf((s?.site_type as string) ?? access.site.siteType),
    area: (s?.area as string | null) ?? null,
    address: (s?.address as string | null) ?? null,
    mapsUrl: (s?.google_maps_url as string | null) ?? null,
    opens: hhmm(s?.opening_time),
    closes: hhmm(s?.closing_time),
    email: (s?.email as string | null) ?? null,
    contact: (s?.contact as string | null) ?? null,
    socialMedia: (s?.social_media as string | null) ?? null,
    brand: { logo: brandTag(s?.logo_key as string | null), header: brandTag(s?.header_key as string | null) },
    team: (g?.name as string | undefined) ?? null,
  };
}

// ── Memberships (workspace) ────────────────────────────────────────────────

export interface MemberMembership {
  code: string;
  siteId: string;
  plan: string | null;
  startsOn: string;
  endsOn: string;
  period: string;
  status: "pending" | "active";
  daysLeft: number;
  /** Ends within 14 days (the plan's warning, wider than staff's renewal flag). */
  endsSoon: boolean;
  dayPasses: number;
  meetingHours: number;
  usedPasses: number;
  usedHours: number;
  hotDesk: boolean;
}

/** Memberships that are running or about to: status active/pending and not yet over. */
export async function memberMemberships(userId: string, sites: { siteId: string; memberId: string }[]): Promise<MemberMembership[]> {
  if (!sites.length) return [];
  const admin = createAdminClient();
  const today = jakartaYmd(new Date());
  const siteIds = sites.map((s) => s.siteId);
  const memberIds = sites.map((s) => s.memberId);
  // Held by the account, or by the person's member row at that site.
  const { data } = await admin.from("memberships")
    .select("id, membership_code, site_id, user_id, site_member_id, starts_on, ends_on, period, status, day_passes_per_month, meeting_room_hours_per_month, hot_desk_included, membership_plans(name)")
    .in("site_id", siteIds)
    .or(`user_id.eq.${userId},site_member_id.in.(${memberIds.join(",")})`)
    .in("status", ["active", "pending"])
    .gte("ends_on", today)
    .order("ends_on", { ascending: true });
  const rows = (data ?? []).filter((m) =>
    // The .or above spans sites; a site_member_id must belong to THIS site's row.
    m.user_id === userId || sites.some((s) => s.siteId === m.site_id && s.memberId === m.site_member_id));
  return Promise.all(rows.map(async (m) => {
    const { data: usage } = await admin.rpc("membership_usage", { p_membership_id: m.id, p_month: today });
    const u = one(usage as { meeting_room_hours: number; day_passes: number }[] | null);
    const daysLeft = daysBetween(today, m.ends_on as string);
    return {
      code: m.membership_code as string,
      siteId: m.site_id as string,
      plan: one(m.membership_plans as unknown as { name: string } | { name: string }[] | null)?.name ?? null,
      startsOn: m.starts_on as string,
      endsOn: m.ends_on as string,
      period: m.period as string,
      status: m.status === "pending" ? "pending" : "active",
      daysLeft,
      endsSoon: daysLeft >= 0 && daysLeft <= 14,
      dayPasses: Number(m.day_passes_per_month ?? 0),
      meetingHours: Number(m.meeting_room_hours_per_month ?? 0),
      usedPasses: Number(u?.day_passes ?? 0),
      usedHours: Number(u?.meeting_room_hours ?? 0),
      hotDesk: !!m.hot_desk_included,
    } satisfies MemberMembership;
  }));
}

// ── Contracts (rooms, offices) ─────────────────────────────────────────────

export interface MemberContract {
  code: string;
  siteId: string;
  unit: string;
  startsOn: string;
  /** Last day, inclusive (contracts end 23:59:59 Jakarta on their last day). */
  endsOn: string;
  status: "pending" | "confirmed";
  daysLeft: number;
}

/** The person's monthly/lease contracts at these sites that have not ended. */
export async function memberContracts(userId: string, siteIds: string[]): Promise<MemberContract[]> {
  if (!siteIds.length) return [];
  const now = new Date();
  const today = jakartaYmd(now);
  const { data } = await createAdminClient().from("unit_reservations")
    .select("reservation_code, starts_at, ends_at, status, lettable_units!inner(name, site_id)")
    .eq("user_id", userId)
    .in("lettable_units.site_id", siteIds)
    .in("letting_mode", ["monthly", "lease"])
    .in("status", ["pending", "confirmed"])
    .gt("ends_at", now.toISOString())
    .order("ends_at", { ascending: true });
  return (data ?? []).map((r) => {
    const unit = one(r.lettable_units as unknown as { name: string; site_id: string });
    // ends_at is 23:59:59 of the last day; the Jakarta date of it is that day.
    const endsOn = jakartaYmd(new Date(r.ends_at as string));
    return {
      code: r.reservation_code as string,
      siteId: unit?.site_id ?? "",
      unit: unit?.name ?? "—",
      startsOn: jakartaYmd(new Date(r.starts_at as string)),
      endsOn,
      status: r.status === "pending" ? "pending" : "confirmed",
      daysLeft: daysBetween(today, endsOn),
    } satisfies MemberContract;
  });
}

// ── Events ─────────────────────────────────────────────────────────────────

/** An event as a member sees it. No expected attendees, no staff notes, no host account. */
export type MemberEvent = MemberEventRow;
const EVENT_COLUMNS = "id, site_id, title, description, starts_at, ends_at, host_name, status, visibility";

/**
 * Events at these sites a member may see (event-rules.ts): upcoming (with
 * cancelled ones in the next 7 days, labelled) and the last 90 days.
 */
export async function memberEvents(siteIds: string[], now: Date = new Date()) {
  if (!siteIds.length) return { upcoming: [], past: [] };
  const since = new Date(now.getTime() - PAST_EVENT_DAYS * 86_400_000).toISOString();
  const { data } = await createAdminClient().from("events")
    .select(EVENT_COLUMNS)
    .in("site_id", siteIds)
    .in("visibility", [...MEMBER_EVENT_VISIBILITY])
    .in("status", ["confirmed", "cancelled", "done"])
    .gte("ends_at", since)
    .order("starts_at", { ascending: true })
    .limit(300);
  return splitMemberEvents((data ?? []) as MemberEvent[], now);
}

/** One event at this site, if a member may see it; null otherwise (draft, internal, too old, another site). */
export async function memberEvent(siteId: string, eventId: string, now: Date = new Date()): Promise<(MemberEvent & { cancelled: boolean; ended: boolean }) | null> {
  const { data } = await createAdminClient().from("events")
    .select(EVENT_COLUMNS).eq("id", eventId).eq("site_id", siteId).maybeSingle();
  if (!data) return null;
  const kind = classifyMemberEvent(data as MemberEvent, now);
  return kind ? { ...(data as MemberEvent), cancelled: kind === "cancelled", ended: kind === "past" } : null;
}
