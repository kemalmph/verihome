"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/auth/session";
import { requireRecordAccess, requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { resolveBookingGuest } from "@/lib/coworking/guests";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { bookingWindow, canCancel, priceBooking } from "@/lib/member/booking-rules";
import { unitListingProblems } from "@/lib/marketplace/listing-gate";
import { bookableOnline, holdUntil, MAX_AWAITING_PER_PERSON } from "@/lib/marketplace/booking-rules";
import { notifyGuest, notifyStaffAwaiting, sweepMarketplaceHolds } from "@/lib/marketplace/booking-notify";
import { canSendProof } from "@/lib/marketplace/my-bookings";
import { proofChannels } from "@/lib/member/claims-read";
import { readClaim } from "@/lib/member/claim-rules";
import { readPhoto, storeImage, discardPhoto } from "@/lib/coworking/member-photos";
import { deliverEmail } from "@/lib/email/deliver";

/**
 * Direct bookings from the marketplace (Tahap 3, owner 19 Dec 2026).
 *
 * The guest's half: a unit let by the hour or the day, shown on /p/[slug] and
 * open to anyone (not members-only), booked by a person signed in with a
 * confirmed email (K5). The same window rules as the member panel, the full
 * price (no member discount, no voucher, nothing manual), and the same
 * database function as the desk, so the unit lock and capacity hold. It goes
 * in waiting for staff (K4) with a deadline (holdUntil); the desk is told by
 * email and Telegram, the guest by email. Paid at the site or by transfer to
 * the site's own channel — entries land in the site's book (Tahap 0). Nothing
 * here computes commission (K6: online payments only, Tahap 4).
 *
 * The staff half: approve or reject with a reason, site.reservations.
 */

const txt = (fd: FormData, k: string, max = 500) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v === "" ? null : v;
};
const jakartaClock = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return { today: `${p("year")}-${p("month")}-${p("day")}`, now: `${p("hour")}:${p("minute")}` };
};

function explain(message: string, unitName: string): string {
  if (/unit_already_taken|no_overlap/.test(message)) return `${unitName} sudah dipesan pada waktu itu. Pilih waktu lain.`;
  if (/unit_at_capacity/.test(message)) return `${unitName} sudah penuh pada waktu itu. Pilih waktu lain.`;
  if (/unit_not_lettable/.test(message)) return `${unitName} sedang tidak bisa dibooking.`;
  if (/members_only/.test(message)) return `${unitName} khusus member site ini.`;
  return "Booking tidak bisa dibuat. Coba lagi, atau kirim permintaan ke site.";
}

export type MarketplaceQuote = {
  success: true;
  code: string | null;
  unitName: string;
  length: number;
  mode: "hourly" | "daily";
  rate: number;
  total: number;
  expiresAt: string | null;
};
type Result = { error: string; needsLogin?: boolean; needsConfirm?: boolean } | MarketplaceQuote;

/** The site, the unit and the window, or why not. Nothing written. */
async function prepare(slug: string, fd: FormData) {
  if (!/^[a-z0-9-]{1,100}$/.test(String(slug))) return { error: "Halaman tidak ditemukan." } as const;
  const admin = createAdminClient();
  const { data: site } = await admin.from("sites")
    .select("id, slug, name, opening_time, closing_time")
    .eq("slug", slug).eq("listed_publicly", true).eq("status", "active").maybeSingle();
  if (!site) return { error: "Halaman tidak ditemukan." } as const;

  const unitId = txt(fd, "unit_id", 40);
  if (!unitId || !looksLikeUuid(unitId)) return { error: "Pilih ruang yang ingin dibooking." } as const;
  const [{ data: unit }, { count: photos }] = await Promise.all([
    admin.from("lettable_units")
      .select("id, name, letting_mode, status, price, notes, public_description, requires_membership")
      .eq("id", unitId).eq("site_id", site.id).eq("listed_publicly", true).maybeSingle(),
    admin.from("site_photos").select("id", { count: "exact", head: true })
      .eq("site_id", site.id).eq("kind", "unit").eq("unit_id", unitId),
  ]);
  // A unit the page does not show is as unknown as a missing one.
  if (!unit || unitListingProblems({
    price: unit.price as number | null, notes: unit.notes as string | null,
    public_description: unit.public_description as string | null, status: unit.status as string, photo_count: photos ?? 0,
  }).length > 0) return { error: "Pilih ruang yang ingin dibooking." } as const;
  if (!bookableOnline({ letting_mode: unit.letting_mode as string, requires_membership: unit.requires_membership as boolean | null })) {
    return { error: `${unit.name} tidak bisa dibooking langsung. Kirim permintaan ke site.` } as const;
  }

  const win = bookingWindow(unit.letting_mode as string, {
    date: txt(fd, "date", 10), from: txt(fd, "start_time", 5), to: txt(fd, "end_time", 5),
    startDate: txt(fd, "start_date", 10), endDate: txt(fd, "end_date", 10),
  }, {
    ...jakartaClock(),
    open: (site.opening_time as string | null)?.slice(0, 5) ?? null,
    close: (site.closing_time as string | null)?.slice(0, 5) ?? null,
  });
  if ("error" in win) return { error: win.error } as const;
  const hold = holdUntil(new Date(), win.startsAt);
  if ("error" in hold) return { error: hold.error } as const;

  const price = priceBooking(Number(unit.price), win.length, 0);
  return { admin, site, unit, win, hold, price } as const;
}

const quoted = (p: Exclude<Awaited<ReturnType<typeof prepare>>, { error: string }>, code: string | null, expiresAt: string | null): MarketplaceQuote => ({
  success: true, code, unitName: p.unit.name as string, length: p.win.length,
  mode: p.unit.letting_mode as "hourly" | "daily", rate: Number(p.unit.price), total: p.price.gross, expiresAt,
});

/** The price before booking: the same checks, nothing written, no account needed. */
export async function quoteMarketplaceBooking(slug: string, fd: FormData): Promise<Result> {
  const p = await prepare(slug, fd);
  if ("error" in p) return { error: p.error ?? "Halaman tidak ditemukan." };
  return quoted(p, null, null);
}

/** Book it: waits for the site's approval (K4). */
export async function bookFromMarketplace(slug: string, fd: FormData): Promise<Result> {
  const me = await getSessionUser();
  if (!me) return { error: "Masuk dulu untuk booking.", needsLogin: true };
  const p = await prepare(slug, fd);
  if ("error" in p) return { error: p.error ?? "Halaman tidak ditemukan." };
  const { admin, site, unit, win, hold, price } = p;

  // K5: an account with a confirmed email.
  const { data: authUser } = await admin.auth.admin.getUserById(me.id);
  if (!authUser?.user?.email || !authUser.user.email_confirmed_at) {
    return { error: "Konfirmasi email akun Anda dulu, lalu booking lagi.", needsConfirm: true };
  }
  const { data: profile } = await admin.from("users").select("name, email, phone_whatsapp").eq("id", me.id).maybeSingle();
  const email = authUser.user.email.toLowerCase();
  const name = ((profile?.name as string | null) ?? "").trim() || email.split("@")[0];

  // Lapse what is past its deadline first, so a lapsed hold frees its slot.
  await sweepMarketplaceHolds(admin);

  const { count: waiting } = await admin.from("unit_reservations")
    .select("id, lettable_units!inner(site_id)", { count: "exact", head: true })
    .eq("user_id", me.id).eq("approval", "awaiting").eq("status", "pending").eq("lettable_units.site_id", site.id);
  if ((waiting ?? 0) >= MAX_AWAITING_PER_PERSON) {
    return { error: `Anda masih punya ${waiting} booking yang menunggu persetujuan site ini. Tunggu jawabannya dulu.` };
  }

  // On the site's guest list, by email (blanks filled only).
  const g = new FormData();
  g.set("guest_full_name", name);
  g.set("guest_email", email);
  if (profile?.phone_whatsapp) g.set("guest_phone", profile.phone_whatsapp as string);
  const guest = await resolveBookingGuest(admin, site.id as string, g, null, "marketplace");
  if ("error" in guest) return { error: "Booking tidak bisa dibuat. Coba lagi." };

  const note = txt(fd, "notes", 500);
  const { data, error } = await admin.rpc("create_unit_reservation_if_available", {
    p_unit_id: unit.id,
    p_user_id: me.id,
    p_starts_at: win.startsAt,
    p_ends_at: win.endsAt,
    p_seats: 1,
    p_total_price: price.gross,
    p_expires_hours: 24,
    p_tenant_name: name,
    p_tenant_contact: (profile?.phone_whatsapp as string | null) ?? email,
    p_notes: ["Booking dari marketplace", note].filter(Boolean).join(" · "),
    p_membership_id: null,
  });
  if (error) return { error: explain(error.message, unit.name as string) };
  const row = (Array.isArray(data) ? data[0] : data) as { id: string; reservation_code: string } | null;
  if (!row) return { error: "Booking tidak bisa dibuat. Coba lagi." };

  const { error: ue } = await admin.from("unit_reservations").update({
    source: "marketplace", approval: "awaiting", expires_at: hold.toISOString(), guest_id: guest.guest.id,
  }).eq("id", row.id);
  if (ue) {
    // New, unpaid, posted nothing: taking it back out leaves no trace.
    await admin.from("unit_reservations").delete().eq("id", row.id);
    return { error: "Booking tidak bisa dibuat. Coba lagi." };
  }

  try {
    const r = await notifyStaffAwaiting(admin, row.id);
    if (r.failed.length) console.error(`[marketplace booking ${row.reservation_code}] staff notify failed: ${r.failed.join("; ")}`);
    const gr = await notifyGuest(admin, row.id, "guest_received");
    if (gr.error) console.error(`[marketplace booking ${row.reservation_code}] guest email failed: ${gr.error}`);
  } catch (e) {
    console.error(`[marketplace booking ${row.reservation_code}] notify threw: ${(e as Error).message}`);
  }

  revalidatePath(`/site/${site.slug}/calendar`);
  revalidatePath(`/site/${site.slug}/reception`);
  revalidatePath("/account/bookings");
  return quoted(p, row.reservation_code, hold.toISOString());
}

/** The guest cancels their own marketplace booking before it starts, while unpaid. */
export async function cancelMyMarketplaceBooking(code: string): Promise<{ error: string } | { success: true }> {
  const me = await getSessionUser();
  if (!me) return { error: "Not found." };
  if (!/^[A-Za-z0-9-]{4,40}$/.test(String(code))) return { error: "Not found." };
  const admin = createAdminClient();
  const { data: r } = await admin.from("unit_reservations")
    .select("id, status, payment_status, letting_mode, event_id, starts_at, lettable_units!inner(sites!inner(slug))")
    .eq("reservation_code", code).eq("user_id", me.id).eq("source", "marketplace").maybeSingle();
  if (!r) return { error: "Not found." };
  if (!canCancel({
    status: r.status as string, payment_status: r.payment_status as string, letting_mode: r.letting_mode as string,
    event_id: (r.event_id as string | null) ?? null, starts_at: r.starts_at as string,
  }, new Date())) return { error: "Booking ini tidak bisa dibatalkan lagi dari sini. Hubungi site." };

  const { data: done, error } = await admin.from("unit_reservations")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", r.id).in("status", ["pending", "confirmed"]).eq("payment_status", "unpaid")
    .select("id");
  if (error) return { error: "Booking tidak bisa dibatalkan. Hubungi site." };
  if (!done?.length) return { error: "Booking ini sudah tidak aktif." };
  const unit = (Array.isArray(r.lettable_units) ? r.lettable_units[0] : r.lettable_units) as { sites: unknown };
  const site = (Array.isArray(unit.sites) ? unit.sites[0] : unit.sites) as { slug: string };
  revalidatePath(`/site/${site.slug}/calendar`);
  revalidatePath(`/site/${site.slug}/reception`);
  revalidatePath("/account/bookings");
  return { success: true };
}

// ─── Staff ─────────────────────────────────────────────────────────────────

export interface AwaitingBooking {
  id: string;
  code: string;
  unit: string;
  starts_at: string;
  ends_at: string;
  letting_mode: string;
  total: number;
  guest: string;
  contact: string | null;
  expires_at: string;
  created_at: string;
}

/** Marketplace bookings waiting for this site's desk, soonest deadline first. */
export async function listAwaitingApprovals(siteId: string): Promise<AwaitingBooking[]> {
  const access = await requireSiteAccess(siteId, "site.reservations");
  const admin = createAdminClient();
  await sweepMarketplaceHolds(admin);
  const { data } = await admin.from("unit_reservations")
    .select("id, reservation_code, starts_at, ends_at, letting_mode, total_price, tenant_name, tenant_contact, expires_at, created_at, lettable_units!inner(name, site_id)")
    .eq("approval", "awaiting").eq("status", "pending").eq("lettable_units.site_id", access.siteId)
    .order("expires_at", { ascending: true }).limit(100);
  return (data ?? []).map((r) => {
    const u = (Array.isArray(r.lettable_units) ? r.lettable_units[0] : r.lettable_units) as { name: string };
    return {
      id: r.id as string, code: r.reservation_code as string, unit: u.name,
      starts_at: r.starts_at as string, ends_at: r.ends_at as string, letting_mode: r.letting_mode as string,
      total: Number(r.total_price), guest: (r.tenant_name as string | null) ?? "—",
      contact: (r.tenant_contact as string | null) ?? null,
      expires_at: r.expires_at as string, created_at: r.created_at as string,
    };
  });
}

async function siteSlugOf(admin: ReturnType<typeof createAdminClient>, siteId: string) {
  const { data } = await admin.from("sites").select("slug").eq("id", siteId).maybeSingle();
  return (data?.slug as string | undefined) ?? siteId;
}

/** Approve: the booking stands, unpaid, like one made at the desk. */
export async function approveMarketplaceBooking(reservationId: string) {
  return siteGuard(async () => {
    if (!looksLikeUuid(String(reservationId ?? ""))) return { error: "Not found." };
    const access = await requireRecordAccess("reservation", reservationId, "site.reservations");
    const admin = createAdminClient();
    await sweepMarketplaceHolds(admin);
    const { data: done, error } = await admin.from("unit_reservations")
      .update({ approval: "approved", approval_at: new Date().toISOString(), approval_by: access.actor.userId, expires_at: null })
      .eq("id", reservationId).eq("approval", "awaiting").eq("status", "pending").gt("expires_at", new Date().toISOString())
      .select("reservation_code");
    if (error) return { error: error.message };
    if (!done?.length) return { error: await whyNot(admin, reservationId) };
    const g = await notifyGuest(admin, reservationId, "guest_approved");
    if (g.error) console.error(`[marketplace booking ${done[0].reservation_code}] guest email failed: ${g.error}`);
    const slug = await siteSlugOf(admin, access.siteId);
    revalidatePath(`/site/${slug}/reception`);
    revalidatePath(`/site/${slug}/calendar`);
    revalidatePath(`/site/booking/${done[0].reservation_code}`);
    return { success: true as const };
  });
}

/** Reject with a reason the guest reads; the unit is freed. */
export async function rejectMarketplaceBooking(reservationId: string, reason: string) {
  return siteGuard(async () => {
    if (!looksLikeUuid(String(reservationId ?? ""))) return { error: "Not found." };
    const access = await requireRecordAccess("reservation", reservationId, "site.reservations");
    const why = String(reason ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
    if (!why) return { error: "Tulis alasan penolakan; tamu akan membacanya." };
    const admin = createAdminClient();
    const now = new Date().toISOString();
    const { data: done, error } = await admin.from("unit_reservations")
      .update({ approval: "rejected", approval_at: now, approval_by: access.actor.userId, reject_reason: why, status: "cancelled", cancelled_at: now })
      .eq("id", reservationId).eq("approval", "awaiting").eq("status", "pending")
      .select("reservation_code");
    if (error) return { error: error.message };
    if (!done?.length) return { error: await whyNot(admin, reservationId) };
    const g = await notifyGuest(admin, reservationId, "guest_rejected");
    if (g.error) console.error(`[marketplace booking ${done[0].reservation_code}] guest email failed: ${g.error}`);
    const slug = await siteSlugOf(admin, access.siteId);
    revalidatePath(`/site/${slug}/reception`);
    revalidatePath(`/site/${slug}/calendar`);
    revalidatePath(`/site/booking/${done[0].reservation_code}`);
    return { success: true as const };
  });
}

async function whyNot(admin: ReturnType<typeof createAdminClient>, id: string): Promise<string> {
  const { data } = await admin.from("unit_reservations").select("approval, status").eq("id", id).maybeSingle();
  if (!data || data.approval === null) return "Booking ini tidak menunggu persetujuan.";
  if (data.status === "expired") return "Batas waktunya sudah lewat; booking ini sudah batal sendiri.";
  if (data.status === "cancelled" && data.approval === "awaiting") return "Tamu sudah membatalkan booking ini.";
  if (data.approval === "approved") return "Booking ini sudah disetujui.";
  if (data.approval === "rejected") return "Booking ini sudah ditolak.";
  return "Booking ini tidak bisa diubah lagi.";
}

// ─── Guest: proof of a transfer ────────────────────────────────────────────

/**
 * The guest sends proof of a transfer for an approved marketplace booking,
 * to one of the site's manual proof channels. Staff accept it in Billing ›
 * Konfirmasi pembayaran (accept_payment_claim), which records the payment
 * through the usual path into the site's book. The claim has no site member:
 * a marketplace guest is not one (site_payment_claims_holder_check).
 */
export async function submitMarketplaceProof(code: string, fd: FormData): Promise<{ error: string } | { success: true }> {
  const me = await getSessionUser();
  if (!me) return { error: "Not found." };
  if (!/^[A-Za-z0-9-]{4,40}$/.test(String(code))) return { error: "Not found." };
  const admin = createAdminClient();
  const { data: r } = await admin.from("unit_reservations")
    .select("id, reservation_code, total_price, status, payment_status, approval, lettable_units!inner(name, site_id, sites!inner(name, slug, email))")
    .eq("reservation_code", code).eq("user_id", me.id).eq("source", "marketplace").maybeSingle();
  if (!r) return { error: "Not found." };
  if (!canSendProof({ approval: r.approval as string | null, status: r.status as string, payment_status: r.payment_status as string })) {
    return { error: r.approval === "awaiting" ? "Tunggu site menyetujui booking ini dulu." : "Booking ini tidak perlu dibayar lagi." };
  }
  const unit = (Array.isArray(r.lettable_units) ? r.lettable_units[0] : r.lettable_units) as { name: string; site_id: string; sites: unknown };
  const site = (Array.isArray(unit.sites) ? unit.sites[0] : unit.sites) as { name: string; slug: string; email: string | null };

  const { count: open } = await admin.from("site_payment_claims")
    .select("id", { count: "exact", head: true }).eq("reservation_id", r.id).eq("status", "submitted");
  if ((open ?? 0) > 0) return { error: "Bukti bayar untuk booking ini masih menunggu dicek site." };

  const channelId = String(fd.get("channel_id") ?? "");
  const channel = looksLikeUuid(channelId) ? (await proofChannels(unit.site_id)).find((c) => c.id === channelId) : null;
  if (!channel) return { error: "Pilih rekening tempat Anda membayar." };

  const { data: paidRaw } = await admin.rpc("reservation_paid_total", { p_reservation_id: r.id });
  const owed = Math.max(0, Number(r.total_price ?? 0) - Number(paidRaw ?? 0));
  const input = readClaim({ amount: fd.get("amount"), paidOn: fd.get("paid_on"), note: fd.get("note") }, { owed, exact: false }, jakartaClock().today);
  if ("error" in input) return { error: input.error };

  const photo = await readPhoto(fd.get("proof"));
  if (!photo) return { error: "Lampirkan foto bukti bayar." };
  if ("error" in photo) return { error: photo.error.replace("Foto", "Foto bukti bayar") };
  const proofKey = await storeImage("payment-proofs", unit.site_id, photo);

  const { error } = await admin.from("site_payment_claims").insert({
    site_id: unit.site_id,
    channel_id: channel.id,
    site_member_id: null,
    submitted_by: me.id,
    target_kind: "reservation",
    reservation_id: r.id,
    amount: input.amount,
    paid_on: input.paidOn,
    proof_key: proofKey,
    note: input.note,
  });
  if (error) {
    await discardPhoto(proofKey);
    return { error: "Bukti bayar tidak bisa dikirim. Coba lagi." };
  }

  const to = site.email?.trim();
  if (to) {
    const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
    const text = `Tamu marketplace mengirim bukti bayar ${rp(input.amount)} untuk booking ${r.reservation_code} (${unit.name}) lewat ${channel.label} (dibayar ${input.paidOn}).\n\nCek dan konfirmasi di Billing › Konfirmasi pembayaran.`;
    await deliverEmail(to, {
      subject: `Bukti bayar baru — booking ${r.reservation_code}, ${rp(input.amount)}`,
      text,
      html: `<p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n\n/g, "</p><p>")}</p>`,
    }).catch(() => null);
  }
  revalidatePath("/account/bookings");
  revalidatePath(`/site/${site.slug}/billing`);
  return { success: true };
}
