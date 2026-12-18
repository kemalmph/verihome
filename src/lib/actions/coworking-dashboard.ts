"use server";

import { requireSiteAccess } from "@/lib/auth/site-access";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The operator dashboard's reads.
 *
 * One rule runs through all of it: occupancy is a question about *now*, and
 * `now` is a moment, not a status column. A unit is occupied when a holding
 * reservation covers this instant — the same test the exclusion constraint
 * makes, so the dashboard and the database cannot disagree about whether a
 * room is free.
 *
 * `lettable_units.status` is lettability, not occupancy (§ the coworking
 * migration). A unit that is let is still `available`; it is simply held.
 * Reading that column as "is it free" is the single most tempting mistake
 * here, and it would report every let unit as empty.
 */

/** The statuses that hold a unit. Must match unit_reservations_no_overlap. */
const HOLDING = ["pending", "confirmed"] as const;

export interface DashboardUnit {
  id: string;
  name: string;
  unit_type: string;
  letting_mode: string;
  status: string;
  capacity: number;
  size_sqm: number | null;
  price: number | null;
  exclusive_use: boolean;
  /** The reservation covering now, if any. */
  occupied_by: {
    reservation_id: string;
    tenant: string;
    contract_ref: string | null;
    ends_at: string;
    payment_status: string;
  } | null;
  /** The next reservation that starts after now, if any. */
  next_up: { tenant: string; starts_at: string } | null;
}

export interface DashboardInstalment {
  id: string;
  reservation_id: string;
  seq: number;
  due_date: string;
  amount: number;
  status: string;
  paid_at: string | null;
  tenant: string;
  unit_name: string;
  contract_ref: string | null;
  /** Negative = overdue by that many days. */
  days_until_due: number;
}

export interface DashboardEnding {
  reservation_id: string;
  tenant: string;
  unit_name: string;
  ends_at: string;
  days_left: number;
  contract_ref: string | null;
}

export interface SiteDashboard {
  site: { id: string; name: string; slug: string; site_type: string; status: string; address: string | null };
  units: DashboardUnit[];
  totals: {
    units: number;
    lettable: number;
    occupied: number;
    vacant: number;
    unpriced: number;
    /** Area, not seats: these are offices let by the square metre. */
    sqm_total: number;
    sqm_occupied: number;
    /**
     * Rent per month already committed, from the CONTRACTS — not from the
     * units' asking prices. A let room earns what its tenant agreed to, which
     * may be below list; summing the price list would report revenue nobody
     * promised.
     *
     * Null without site.revenue (global finance only) — site revenue waits on
     * the revenue-share decision (§20.7).
     */
    committed_monthly: number | null;
  };
  /** The billing summary. Null without site.billing. */
  instalments: {
    overdue: DashboardInstalment[];
    upcoming: DashboardInstalment[];
    paid_total: number;
    outstanding_total: number;
  } | null;
  /** The viewer's permissions on this site, for the page to choose what to show. */
  perms: SitePermission[];
  ending_soon: DashboardEnding[];
  /** Site members by status (site_members). */
  members: { active: number; inactive: number };
  /** Bookings touching this week (Mon–Sun, Jakarta), cancelled left out. */
  week_bookings: DashboardWeekBooking[];
  /** Monday and Sunday of this week, YYYY-MM-DD. */
  week: { from: string; to: string };
}

export interface DashboardWeekBooking {
  id: string;
  code: string;
  unit_name: string;
  tenant: string;
  starts_at: string;
  ends_at: string;
  status: string;
  payment_status: string;
}

const DAY = 1000 * 60 * 60 * 24;

/**
 * Whole days between today and a date, counted as calendar days in Jakarta.
 *
 * Not instant arithmetic. An instalment due five days ago is "lewat 5 hari"
 * all day, every hour of today — subtracting timestamps makes it 5.6 days and
 * rounds to 6 by mid-afternoon, so the same invoice ages a day while nobody
 * is looking. It did exactly that.
 *
 * Both sides are reduced to a Jakarta calendar date first, then subtracted, so
 * the answer only changes at Jakarta midnight.
 */
const jakartaDate = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(d); // en-CA gives YYYY-MM-DD

const daysFromNow = (when: string | Date) => {
  const target = typeof when === "string" && /^\d{4}-\d{2}-\d{2}$/.test(when)
    ? when                                   // already a plain date
    : jakartaDate(new Date(when));
  const today = jakartaDate(new Date());
  return Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
};

export async function getSiteDashboard(siteId: string): Promise<SiteDashboard | null> {
  const access = await requireSiteAccess(siteId, "site.view");
  const seeRevenue = hasSitePermission(access.perms, "site.revenue");
  const seeBilling = hasSitePermission(access.perms, "site.billing");
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  // ── this week's bookings (Mon–Sun, Jakarta), read below ──────────────────────────
  const todayYmd = jakartaDate(new Date());
  const t0 = new Date(`${todayYmd}T00:00:00Z`);
  const monday = new Date(t0.getTime() - ((t0.getUTCDay() + 6) % 7) * DAY);
  const sunday = new Date(monday.getTime() + 6 * DAY);
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const weekFrom = `${ymd(monday)}T00:00:00+07:00`;
  const weekTo = `${ymd(new Date(sunday.getTime() + DAY))}T00:00:00+07:00`;

  // Everything that depends only on the site, read side by side. Reservations
  // are filtered through their unit's site (an inner join), which is the same
  // set as "the units of this site" without waiting for the unit list first.
  const [
    { data: site }, { data: unitRows }, { data: smRows }, { data: resRows }, { data: weekRows },
  ] = await Promise.all([
    admin
      .from("sites")
      .select("id, name, slug, site_type, status, address")
      .eq("id", siteId)
      .maybeSingle(),
    admin
      .from("lettable_units")
      .select("id, name, unit_type, letting_mode, status, capacity, size_sqm, price, exclusive_use")
      .eq("site_id", siteId),
    admin.from("site_members").select("status").eq("site_id", siteId),
    // Every holding reservation for this site's units, in one read. Filtering
    // by time in SQL would need two queries (covering now / starting later);
    // one read and a partition here keeps the two consistent with each other,
    // which matters when a reservation ends between them.
    admin
      .from("unit_reservations")
      .select("id, unit_id, tenant_name, user_id, contract_ref, starts_at, ends_at, status, payment_status, total_price, unit_price, lettable_units!inner(site_id)")
      .eq("lettable_units.site_id", siteId)
      .in("status", HOLDING as unknown as string[])
      .order("starts_at"),
    admin
      .from("unit_reservations")
      .select("id, reservation_code, unit_id, tenant_name, user_id, starts_at, ends_at, status, payment_status, lettable_units!inner(site_id)")
      .eq("lettable_units.site_id", siteId)
      .neq("status", "cancelled")
      .lt("starts_at", new Date(weekTo).toISOString())
      .gte("starts_at", new Date(weekFrom).toISOString())
      .order("starts_at")
      .limit(200),
  ]);
  if (!site) return null;

  /**
   * Natural order, not string order.
   *
   * Postgres sorts RO10, RO11, RO12, RO13, RO1A, RO1B, RO2 … because "1" sorts
   * before "2" character by character. An operator reading a floor plan
   * expects RO1A, RO1B, RO2 … RO13, and a list they cannot scan is a list they
   * will not trust.
   */
  const naturally = (a: string, b: string) =>
    a.localeCompare(b, "id", { numeric: true, sensitivity: "base" });

  const units = (unitRows ?? []).slice().sort((a, b) => naturally(a.name, b.name));

  const reservations = resRows ?? [];
  const nameOf = (r: { tenant_name: string | null; user_id: string | null }) =>
    r.tenant_name ?? (r.user_id ? "Akun terdaftar" : "—");

  const unitNameById = new Map(units.map((u) => [u.id, u.name]));

  const dashUnits: DashboardUnit[] = units.map((u) => {
    const mine = reservations.filter((r) => r.unit_id === u.id);
    const current = mine.find((r) => r.starts_at <= nowIso && r.ends_at > nowIso) ?? null;
    const next = mine.find((r) => r.starts_at > nowIso) ?? null;
    return {
      id: u.id,
      name: u.name,
      unit_type: u.unit_type,
      letting_mode: u.letting_mode,
      status: u.status,
      capacity: Number(u.capacity ?? 0),
      size_sqm: u.size_sqm === null ? null : Number(u.size_sqm),
      price: u.price === null ? null : Number(u.price),
      exclusive_use: Boolean(u.exclusive_use),
      occupied_by: current
        ? {
            reservation_id: current.id,
            tenant: nameOf(current),
            contract_ref: current.contract_ref,
            ends_at: current.ends_at,
            payment_status: current.payment_status,
          }
        : null,
      next_up: next ? { tenant: nameOf(next), starts_at: next.starts_at } : null,
    };
  });

  const lettable = dashUnits.filter((u) => u.status === "available");
  const occupied = dashUnits.filter((u) => u.occupied_by !== null);

  // ── instalments ───────────────────────────────────────────────────────────
  const resIds = reservations.map((r) => r.id);
  // Only read for someone who will see them (site.billing); the result is
  // null for everyone else either way.
  const { data: instRows } = seeBilling && resIds.length
    ? await admin
        .from("reservation_instalments")
        .select("id, reservation_id, seq, due_date, amount, status, paid_at")
        .in("reservation_id", resIds)
        .order("due_date")
    : { data: [] };

  const resById = new Map(reservations.map((r) => [r.id, r]));
  const instalments: DashboardInstalment[] = (instRows ?? []).map((i) => {
    const r = resById.get(i.reservation_id);
    return {
      id: i.id,
      reservation_id: i.reservation_id,
      seq: i.seq,
      due_date: i.due_date,
      amount: Number(i.amount),
      status: i.status,
      paid_at: i.paid_at,
      tenant: r ? nameOf(r) : "—",
      unit_name: r ? (unitNameById.get(r.unit_id) ?? "—") : "—",
      contract_ref: r?.contract_ref ?? null,
      days_until_due: daysFromNow(i.due_date),
    };
  });

  const due = instalments.filter((i) => i.status === "due");

  // ── members ───────────────────────────────────────────────────────────────
  const members = {
    active: (smRows ?? []).filter((m) => m.status === "active").length,
    inactive: (smRows ?? []).filter((m) => m.status === "inactive").length,
  };

  // ── this week's bookings (Mon–Sun, Jakarta): read above ───────────────────
  const week_bookings: DashboardWeekBooking[] = (weekRows ?? []).map((r) => ({
    id: r.id,
    code: r.reservation_code,
    unit_name: unitNameById.get(r.unit_id) ?? "—",
    tenant: nameOf(r),
    starts_at: r.starts_at,
    ends_at: r.ends_at,
    status: r.status,
    payment_status: r.payment_status,
  }));

  return {
    site,
    members,
    week_bookings,
    week: { from: ymd(monday), to: ymd(sunday) },
    units: dashUnits,
    totals: {
      units: dashUnits.length,
      lettable: lettable.length,
      occupied: occupied.length,
      vacant: lettable.length - occupied.length,
      unpriced: dashUnits.filter((u) => u.price === null).length,
      sqm_total: dashUnits.reduce((n, u) => n + (u.size_sqm ?? 0), 0),
      sqm_occupied: occupied.reduce((n, u) => n + (u.size_sqm ?? 0), 0),
      committed_monthly: seeRevenue
        ? reservations
          .filter((r) => r.ends_at > nowIso)
          .reduce((n, r) => n + Number(r.unit_price ?? 0), 0)
        : null,
    },
    instalments: seeBilling
      ? {
        overdue: due.filter((i) => i.days_until_due < 0),
        upcoming: due.filter((i) => i.days_until_due >= 0),
        paid_total: instalments.filter((i) => i.status === "paid").reduce((n, i) => n + i.amount, 0),
        outstanding_total: due.reduce((n, i) => n + i.amount, 0),
      }
      : null,
    perms: access.perms,
    ending_soon: reservations
      .filter((r) => r.ends_at > nowIso && daysFromNow(r.ends_at) <= 90)
      .map((r) => ({
        reservation_id: r.id,
        tenant: nameOf(r),
        unit_name: unitNameById.get(r.unit_id) ?? "—",
        ends_at: r.ends_at,
        days_left: daysFromNow(r.ends_at),
        contract_ref: r.contract_ref,
      }))
      .sort((a, b) => a.days_left - b.days_left),
  };
}

/**
 * Who holds each unit right now, for the unit list on Units & Facilities
 * (owner, 14 Dec 2026): one list shows a unit, whether it is free and who is
 * in it, rather than a second table that repeats every unit name.
 *
 * Same rule as the dashboard: occupancy is a holding reservation covering
 * now, never `lettable_units.status` (that is lettability). Tenant names need
 * only site.view — the owner chose that every staff member on the site may
 * see who is in which room.
 *
 * A shared unit (exclusive_use false — hot desks) holds several parties at
 * once, up to its capacity, so `current` is a list and the page counts it.
 */
export interface UnitOccupancy {
  exclusive: boolean;
  capacity: number;
  current: { tenant: string; ends_at: string; payment_status: string }[];
  next_up: { tenant: string; starts_at: string } | null;
}

export async function getUnitOccupancy(siteId: string): Promise<Record<string, UnitOccupancy>> {
  await requireSiteAccess(siteId, "site.view");
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: unitRows } = await admin
    .from("lettable_units")
    .select("id, capacity, exclusive_use")
    .eq("site_id", siteId);
  const units = unitRows ?? [];
  if (!units.length) return {};

  // Holding reservations that have not ended yet: those covering now and the
  // ones still to come, in one read so the two cannot disagree.
  const { data: resRows } = await admin
    .from("unit_reservations")
    .select("unit_id, tenant_name, user_id, starts_at, ends_at, payment_status")
    .in("unit_id", units.map((u) => u.id))
    .in("status", HOLDING as unknown as string[])
    .gt("ends_at", nowIso)
    .order("starts_at");
  const reservations = resRows ?? [];
  const nameOf = (r: { tenant_name: string | null; user_id: string | null }) =>
    r.tenant_name ?? (r.user_id ? "Akun terdaftar" : "—");

  const out: Record<string, UnitOccupancy> = {};
  for (const u of units) {
    const mine = reservations.filter((r) => r.unit_id === u.id);
    const next = mine.find((r) => r.starts_at > nowIso);
    out[u.id] = {
      exclusive: u.exclusive_use !== false,
      capacity: Number(u.capacity ?? 0),
      current: mine
        .filter((r) => r.starts_at <= nowIso)
        .map((r) => ({ tenant: nameOf(r), ends_at: r.ends_at, payment_status: r.payment_status })),
      next_up: next ? { tenant: nameOf(next), starts_at: next.starts_at } : null,
    };
  }
  return out;
}
