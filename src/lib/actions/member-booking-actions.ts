"use server";

import { sweepMarketplaceHolds } from "@/lib/marketplace/booking-notify";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteMembership } from "@/lib/auth/member-access";
import { MEMBER_FEATURES } from "@/lib/member/features";
import { explainFolioError } from "@/lib/actions/folio-actions";
import { explainDiscountError, resolveDiscounts } from "@/lib/coworking/discounts";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import {
  bookingWindow, canCancel, passKind, passUnitsFor, pickMembership, priceBooking,
  type MembershipOption,
} from "@/lib/member/booking-rules";

/**
 * A member books a unit from their site pages (docs/rencana-panel-member.md,
 * phase 5). The front office's rules (createSiteReservation) for the person
 * themselves: one seat, their own name, their own membership, their own
 * folio. The rules that need no database are in src/lib/member/booking-rules.ts.
 *
 * Every action:
 *   1. checks MEMBER_FEATURES.booking on the server — off means not found;
 *   2. takes the person from the session and the site from their own
 *      site_members row there (siteMembership): an active member of an active
 *      site, nothing else;
 *   3. takes the unit, the membership and the booking from the database,
 *      matched to that site and that person. No id from the form is trusted
 *      on its own; nothing from the form sets a price.
 */

type Result =
  | { error: string }
  | {
    success: true;
    code: string | null;
    gross: number;
    passUnits: number;
    passLabel: "days" | "hours" | null;
    discount: number;
    discountNote: string | null;
    net: number;
    onFolio: boolean;
  };

const jakartaNow = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return { today: `${p("year")}-${p("month")}-${p("day")}`, now: `${p("hour")}:${p("minute")}` };
};

const txt = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : v;
};

/** The database's named refusals, for the member. */
function explain(message: string, unitName: string): string {
  if (/unit_already_taken|no_overlap/.test(message)) return `${unitName} sudah dipesan pada waktu itu. Pilih waktu lain.`;
  if (/unit_at_capacity/.test(message)) return `${unitName} sudah penuh pada waktu itu. Pilih waktu lain.`;
  if (/unit_not_lettable/.test(message)) return `${unitName} sedang tidak bisa dibooking.`;
  if (/members_only|membership_not_valid/.test(message)) {
    return `${unitName} khusus member dengan membership aktif yang mencakup tanggal itu.`;
  }
  if (/membership_pass|pass_exceeds|quota/.test(message)) return "Jatah membership Anda untuk waktu itu sudah terpakai. Coba lagi.";
  return "Booking tidak bisa dibuat. Coba lagi, atau hubungi site.";
}

async function prepare(siteId: string, fd: FormData) {
  if (!MEMBER_FEATURES.booking) return { error: "Not found." } as const;
  const access = await siteMembership(siteId);
  if (!access || access.status !== "active") return { error: "Not found." } as const;

  const unitId = txt(fd, "unit_id");
  if (!unitId || !looksLikeUuid(unitId)) return { error: "Pilih ruang yang ingin dibooking." } as const;

  const admin = createAdminClient();
  const [{ data: unit }, { data: site }] = await Promise.all([
    admin.from("lettable_units")
      .select("id, site_id, name, unit_type, letting_mode, status, price, requires_membership")
      .eq("id", unitId).eq("site_id", access.siteId).maybeSingle(),
    admin.from("sites").select("id, slug, opening_time, closing_time").eq("id", access.siteId).maybeSingle(),
  ]);
  // Another site's unit is as unknown as a missing one.
  if (!unit || !site) return { error: "Pilih ruang yang ingin dibooking." } as const;
  if (unit.letting_mode !== "hourly" && unit.letting_mode !== "daily") return { error: `${unit.name} tidak bisa dibooking dari sini.` } as const;
  if (unit.status !== "available" || unit.price === null) return { error: `${unit.name} sedang tidak bisa dibooking.` } as const;

  const clock = jakartaNow();
  const win = bookingWindow(unit.letting_mode as string, {
    date: txt(fd, "date"), from: txt(fd, "start_time"), to: txt(fd, "end_time"),
    startDate: txt(fd, "start_date"), endDate: txt(fd, "end_date"),
  }, {
    ...clock,
    open: (site.opening_time as string | null)?.slice(0, 5) ?? null,
    close: (site.closing_time as string | null)?.slice(0, 5) ?? null,
  });
  if ("error" in win) return { error: win.error } as const;

  // The person's memberships at this site that cover every day of it: held
  // by the account, or by their own member row here.
  const kind = passKind(unit.unit_type as string, unit.letting_mode as string);
  const { data: ms } = await admin.from("memberships")
    .select("id, user_id, site_member_id, discount_pct, day_passes_per_month, meeting_room_hours_per_month")
    .eq("site_id", access.siteId)
    .eq("status", "active")
    .lte("starts_on", win.firstDay)
    .gte("ends_on", win.lastDay)
    .or(`user_id.eq.${access.userId},site_member_id.eq.${access.memberId}`);
  const own = (ms ?? []).filter((m) => m.user_id === access.userId || m.site_member_id === access.memberId);
  const options: MembershipOption[] = await Promise.all(own.map(async (m) => {
    const quota = kind === "days" ? Number(m.day_passes_per_month ?? 0) : kind === "hours" ? Number(m.meeting_room_hours_per_month ?? 0) : 0;
    let used = 0;
    if (quota > 0) {
      const { data: usage } = await admin.rpc("membership_usage", { p_membership_id: m.id, p_month: win.firstDay });
      const u = (Array.isArray(usage) ? usage[0] : usage) as { meeting_room_hours: number; day_passes: number } | null;
      used = kind === "days" ? Number(u?.day_passes ?? 0) : Number(u?.meeting_room_hours ?? 0);
    }
    return { id: m.id as string, discountPct: Number(m.discount_pct ?? 0), quota, used };
  }));
  const membership = pickMembership(kind, win.length, options);
  if (unit.requires_membership && !membership) {
    return { error: `${unit.name} khusus member dengan membership aktif yang mencakup tanggal itu.` } as const;
  }

  const passUnits = passUnitsFor(kind, win.length, membership);
  const price = priceBooking(Number(unit.price), win.length, passUnits);
  const disc = await resolveDiscounts(admin, {
    siteId: access.siteId,
    scope: "bookings",
    base: price.chargeable,
    memberPct: membership?.discountPct ?? 0,
    voucherCode: txt(fd, "voucher_code"),
    manual: null,
    canManual: false,
  });
  if ("error" in disc) return { error: disc.error } as const;

  return { access, admin, unit, site, win, kind, membership, price, disc } as const;
}

function priced(p: Exclude<Awaited<ReturnType<typeof prepare>>, { error: string }>, code: string | null, onFolio: boolean): Result {
  return {
    success: true,
    code,
    gross: p.price.gross,
    passUnits: p.price.passUnits,
    passLabel: p.kind,
    discount: p.disc.discount,
    discountNote: p.disc.note,
    net: p.disc.net,
    onFolio,
  };
}

/** The price of a booking before it is made: the same checks, nothing written. */
export async function quoteMyBooking(siteId: string, fd: FormData): Promise<Result> {
  const p = await prepare(siteId, fd);
  if ("error" in p) return { error: p.error ?? "Not found." };
  return priced(p, null, p.disc.net > 0);
}

/** Book it. Anything left to pay goes on the member's own folio. */
export async function bookMyUnit(siteId: string, fd: FormData): Promise<Result> {
  const p = await prepare(siteId, fd);
  if ("error" in p) return { error: p.error ?? "Not found." };
  const { access, admin, unit, site, win, membership, price, disc } = p;

  const { data: me } = await admin.from("users").select("name, email, phone_whatsapp").eq("id", access.userId).maybeSingle();
  const note = txt(fd, "notes");

  // A marketplace hold past its deadline still counts in the overlap check
  // until it is lapsed (Tahap 3).
  await sweepMarketplaceHolds(admin);
  const { data, error } = await admin.rpc("create_unit_reservation_if_available", {
    p_unit_id: unit.id,
    p_user_id: access.userId,
    p_starts_at: win.startsAt,
    p_ends_at: win.endsAt,
    p_seats: 1,
    p_total_price: disc.net,
    // Held like a front-desk booking: until it is used or cancelled.
    p_expires_hours: null,
    p_tenant_name: (me?.name as string | null) ?? null,
    p_tenant_contact: (me?.phone_whatsapp as string | null) ?? (me?.email as string | null) ?? null,
    p_notes: ["Dibooking member dari panel", note ? note.slice(0, 500) : null].filter(Boolean).join(" · "),
    p_membership_id: membership?.id ?? null,
  });
  if (error) return { error: explain(error.message, unit.name as string) };
  const row = (Array.isArray(data) ? data[0] : data) as { id: string; reservation_code: string } | null;
  if (!row) return { error: "Booking tidak bisa dibuat. Coba lagi, atau hubungi site." };

  // What the price was made of. The quota and the voucher are checked again
  // under locks (membership_pass_guard, voucher_use_guard); a refusal takes
  // the booking back out — unpaid and new, it posted nothing.
  // Always: the row says it came from the member panel (source, for reports).
  {
    const { error: pe } = await admin.from("unit_reservations").update({
      source: "member",
      pass_units: price.passUnits,
      discount_amount: disc.discount,
      discount_note: disc.note,
      voucher_id: disc.voucherId,
    }).eq("id", row.id);
    if (pe) {
      await admin.from("unit_reservations").delete().eq("id", row.id);
      return { error: explainDiscountError(pe.message) ?? explain(pe.message, unit.name as string) };
    }
  }

  // The rest goes on the member's own folio (never the team's: decision #4).
  // prepare() already refused anything to pay at a site run for someone else.
  let onFolio = false;
  if (disc.net > 0) {
    const { error: fe } = await admin.rpc("charge_reservation_to_folio", {
      p_reservation_id: row.id,
      p_site_member_id: access.memberId,
      p_group_id: null,
      p_actor: access.userId,
    });
    if (fe) {
      await admin.from("unit_reservations").delete().eq("id", row.id);
      return { error: await explainFolioError(fe.message) };
    }
    onFolio = true;
  }

  revalidatePath(`/site/${site.slug}/calendar`);
  revalidatePath(`/site/${site.slug}/dashboard`);
  revalidatePath(`/account/site/${access.siteId}`, "layout");
  return priced(p, row.reservation_code, onFolio);
}

/** Cancel one's own booking before it starts, while unpaid. */
export async function cancelMyBooking(siteId: string, code: string): Promise<{ error: string } | { success: true }> {
  if (!MEMBER_FEATURES.booking) return { error: "Not found." };
  const access = await siteMembership(siteId);
  if (!access || access.status !== "active") return { error: "Not found." };
  if (!/^[A-Za-z0-9-]{4,40}$/.test(code)) return { error: "Not found." };

  const admin = createAdminClient();
  // The person's own booking, at a unit of this site.
  const { data: r } = await admin.from("unit_reservations")
    .select("id, status, payment_status, letting_mode, event_id, starts_at, lettable_units!inner(site_id)")
    .eq("reservation_code", code)
    .eq("user_id", access.userId)
    .eq("lettable_units.site_id", access.siteId)
    .maybeSingle();
  if (!r) return { error: "Not found." };
  if (!canCancel({
    status: r.status as string, payment_status: r.payment_status as string, letting_mode: r.letting_mode as string,
    event_id: (r.event_id as string | null) ?? null, starts_at: r.starts_at as string,
  }, new Date())) {
    return { error: "Booking ini tidak bisa dibatalkan lagi dari sini. Hubungi site." };
  }

  // Conditional on the state read above, so two clicks cannot both cancel.
  const { data: done, error } = await admin.from("unit_reservations")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", r.id)
    .in("status", ["pending", "confirmed"])
    .eq("payment_status", "unpaid")
    .select("id");
  if (error) return { error: "Booking tidak bisa dibatalkan. Hubungi site." };
  if (!done?.length) return { error: "Booking ini sudah tidak aktif." };

  revalidatePath(`/site/${access.site.slug}/calendar`);
  revalidatePath(`/account/site/${access.siteId}`, "layout");
  return { success: true };
}
