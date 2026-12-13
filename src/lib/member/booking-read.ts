import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MemberKey } from "@/lib/member/bills-read";
import { canCancel, passKind, type PassKind } from "@/lib/member/booking-rules";

/**
 * What the booking page shows (docs/rencana-panel-member.md, phase 5). Read
 * with the admin client, always narrowed by the session's site and user —
 * never by an id from the request alone.
 */

export interface BookableUnit {
  id: string;
  name: string;
  unitType: string;
  mode: "hourly" | "daily";
  price: number;
  capacity: number;
  exclusive: boolean;
  membersOnly: boolean;
  /** What a membership's quota covers on it. */
  pass: PassKind;
}

/** Units at the site a member may book: by the hour or the day, available, priced. */
export async function bookableUnits(siteId: string): Promise<BookableUnit[]> {
  const { data } = await createAdminClient().from("lettable_units")
    .select("id, name, unit_type, letting_mode, price, capacity, exclusive_use, requires_membership")
    .eq("site_id", siteId)
    .eq("status", "available")
    .in("letting_mode", ["hourly", "daily"])
    .not("price", "is", null)
    .order("name");
  return (data ?? []).map((u) => ({
    id: u.id as string,
    name: u.name as string,
    unitType: u.unit_type as string,
    mode: u.letting_mode === "daily" ? "daily" : "hourly",
    price: Number(u.price),
    capacity: Number(u.capacity),
    exclusive: !!u.exclusive_use,
    membersOnly: !!u.requires_membership,
    pass: passKind(u.unit_type as string, u.letting_mode as string),
  }));
}

export interface MyBooking {
  code: string;
  unit: string;
  mode: "hourly" | "daily";
  startsAt: string;
  endsAt: string;
  status: string;
  total: number;
  passUnits: number;
  onFolio: boolean;
  cancellable: boolean;
}

/** The person's own hourly/daily bookings at this site that have not ended. */
export async function myUpcomingBookings(k: MemberKey, now = new Date()): Promise<MyBooking[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("unit_reservations")
    .select("id, reservation_code, starts_at, ends_at, status, payment_status, letting_mode, event_id, total_price, pass_units, lettable_units!inner(name, site_id)")
    .eq("user_id", k.userId)
    .eq("lettable_units.site_id", k.siteId)
    .in("letting_mode", ["hourly", "daily"])
    .in("status", ["pending", "confirmed"])
    .gt("ends_at", now.toISOString())
    .order("starts_at");
  const rows = data ?? [];
  const ids = rows.map((r) => r.id as string);
  const { data: charges } = ids.length
    ? await admin.from("folio_charges").select("reservation_id").in("reservation_id", ids).neq("status", "void")
    : { data: [] as { reservation_id: string }[] };
  const onFolio = new Set((charges ?? []).map((c) => c.reservation_id as string));
  return rows.map((r) => {
    const u = (Array.isArray(r.lettable_units) ? r.lettable_units[0] : r.lettable_units) as { name: string };
    return {
      code: r.reservation_code as string,
      unit: u?.name ?? "",
      mode: r.letting_mode === "daily" ? "daily" : "hourly",
      startsAt: r.starts_at as string,
      endsAt: r.ends_at as string,
      status: r.status as string,
      total: Number(r.total_price ?? 0),
      passUnits: Number(r.pass_units ?? 0),
      onFolio: onFolio.has(r.id as string),
      cancellable: canCancel({
        status: r.status as string,
        payment_status: r.payment_status as string,
        letting_mode: r.letting_mode as string,
        event_id: (r.event_id as string | null) ?? null,
        starts_at: r.starts_at as string,
      }, now),
    } satisfies MyBooking;
  });
}

/** Whether the site is run for someone else (no folio, no payments recorded there yet: §20.7). */
export async function siteHasOwner(siteId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("sites").select("owner_id").eq("id", siteId).maybeSingle();
  return !!data?.owner_id;
}
