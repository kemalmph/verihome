import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverEmail } from "@/lib/email/deliver";
import { sendTelegramMessage, tgEsc } from "@/lib/telegram/bot";
import { publicOrigin } from "@/lib/server/public-origin";

type Admin = ReturnType<typeof createAdminClient>;
export type GuestNotice = "guest_received" | "guest_approved" | "guest_rejected" | "guest_expired";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const idr = (n: number) => `Rp${new Intl.NumberFormat("id-ID").format(Math.round(n))}`;
const when = (startsAt: string, endsAt: string, mode: string) => {
  const d = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", ...o });
  if (mode === "daily") {
    const last = new Date(Date.parse(endsAt) - 1).toISOString();
    const a = d(startsAt, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const b = d(last, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    return a === b ? a : `${a} – ${b}`;
  }
  return `${d(startsAt, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, ${d(startsAt, { hour: "2-digit", minute: "2-digit" })}–${d(endsAt, { hour: "2-digit", minute: "2-digit" })}`;
};

/**
 * Claim the right to send one message about a booking: true once, false on
 * every later call (reservation_notices, primary key reservation + kind).
 */
async function claim(admin: Admin, reservationId: string, kind: string): Promise<boolean> {
  const { data, error } = await admin.from("reservation_notices")
    .upsert({ reservation_id: reservationId, kind }, { onConflict: "reservation_id,kind", ignoreDuplicates: true })
    .select("reservation_id");
  return !error && (data?.length ?? 0) > 0;
}

async function bookingFacts(admin: Admin, reservationId: string) {
  const { data: r } = await admin.from("unit_reservations")
    .select("id, reservation_code, starts_at, ends_at, letting_mode, total_price, tenant_name, tenant_contact, expires_at, reject_reason, user_id, lettable_units!inner(name, site_id, sites!inner(name, slug, email, owner_id, owners(user_id)))")
    .eq("id", reservationId).maybeSingle();
  if (!r) return null;
  const unit = (Array.isArray(r.lettable_units) ? r.lettable_units[0] : r.lettable_units) as
    { name: string; site_id: string; sites: unknown };
  const site = (Array.isArray(unit.sites) ? unit.sites[0] : unit.sites) as
    { name: string; slug: string; email: string | null; owners: unknown };
  const owner = (Array.isArray(site.owners) ? site.owners[0] : site.owners) as { user_id: string | null } | null;
  const { data: user } = r.user_id
    ? await admin.from("users").select("email, name").eq("id", r.user_id).maybeSingle()
    : { data: null };
  return {
    id: r.id as string, code: r.reservation_code as string, unitName: unit.name, siteId: unit.site_id,
    siteName: site.name, siteSlug: site.slug, siteEmail: site.email, ownerUserId: owner?.user_id ?? null,
    when: when(r.starts_at as string, r.ends_at as string, r.letting_mode as string),
    total: Number(r.total_price), guestName: (r.tenant_name as string | null) ?? (user?.name as string | null) ?? "—",
    guestContact: (r.tenant_contact as string | null) ?? null,
    guestEmail: (user?.email as string | null) ?? null,
    expiresAt: (r.expires_at as string | null) ?? null, rejectReason: (r.reject_reason as string | null) ?? null,
  };
}

/**
 * Tell the site's desk a marketplace booking waits for them (K4): an email to
 * sites.email, and a bot message to the owner, superstaff and front office
 * who connected Telegram — the people holding site.reservations there. Once
 * per booking. A failed channel does not undo the booking.
 */
export async function notifyStaffAwaiting(admin: Admin, reservationId: string): Promise<{ sent: string[]; failed: string[] }> {
  const sent: string[] = [];
  const failed: string[] = [];
  const f = await bookingFacts(admin, reservationId);
  if (!f || !(await claim(admin, reservationId, "staff_awaiting"))) return { sent, failed };

  const origin = await publicOrigin();
  const link = `${origin}/site/booking/${encodeURIComponent(f.code)}`;
  const deadline = f.expiresAt
    ? new Date(f.expiresAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "—";
  const lines = [
    `Booking marketplace menunggu persetujuan di ${f.siteName}`,
    `${f.unitName} · ${f.when} · ${idr(f.total)}`,
    `${f.guestName}${f.guestEmail ? ` · ${f.guestEmail}` : ""}${f.guestContact && f.guestContact !== f.guestEmail ? ` · ${f.guestContact}` : ""}`,
    `Setujui atau tolak sebelum ${deadline} WIB; setelah itu batal sendiri.`,
  ];

  if (f.siteEmail) {
    const r = await deliverEmail(f.siteEmail, {
      subject: `Booking menunggu persetujuan: ${f.unitName} — ${f.siteName}`,
      text: `${lines.join("\n")}\n\n${link}`,
      html: `${lines.map((l, i) => (i === 0 ? `<p><strong>${esc(l)}</strong></p>` : `<p>${esc(l)}</p>`)).join("")}<p><a href="${esc(link)}">Buka booking ${esc(f.code)}</a></p>`,
    });
    (r.ok ? sent : failed).push(r.ok ? "email" : `email: ${r.error}`);
  }

  const { data: staff } = await admin.from("site_staff").select("user_id").eq("site_id", f.siteId).in("role", ["superstaff", "front_office"]);
  const userIds = [...new Set([...(staff ?? []).map((s) => s.user_id as string), f.ownerUserId].filter(Boolean) as string[])];
  if (userIds.length) {
    const { data: users } = await admin.from("users").select("id, telegram_id").in("id", userIds).not("telegram_id", "is", null);
    const html = `<b>${tgEsc(lines[0])}</b>\n${lines.slice(1).map(tgEsc).join("\n")}\n\n${tgEsc(link)}`;
    for (const u of users ?? []) {
      const r = await sendTelegramMessage(u.telegram_id as number, html);
      (r.ok ? sent : failed).push(r.ok ? "telegram" : `telegram: ${r.error}`);
    }
  }
  return { sent, failed };
}

const GUEST_SUBJECT: Record<GuestNotice, string> = {
  guest_received: "Booking diterima, menunggu persetujuan",
  guest_approved: "Booking disetujui",
  guest_rejected: "Booking tidak bisa diterima",
  guest_expired: "Booking batal: belum disetujui",
};

/** The guest's email for one step of their booking (Tahap 3), once each. */
export async function notifyGuest(admin: Admin, reservationId: string, kind: GuestNotice): Promise<{ sent: boolean; error?: string }> {
  const f = await bookingFacts(admin, reservationId);
  if (!f?.guestEmail) return { sent: false };
  if (!(await claim(admin, reservationId, kind))) return { sent: false };

  const origin = await publicOrigin();
  const mine = `${origin}/account/bookings`;
  const head = `${f.unitName} di ${f.siteName} · ${f.when} · ${idr(f.total)} · kode ${f.code}`;
  const body: Record<GuestNotice, string[]> = {
    guest_received: [
      "Terima kasih. Booking Anda sudah kami terima dan sedang menunggu persetujuan site.",
      "Ruangnya kami tahan untuk Anda sampai site menjawab. Kami kabari lewat email.",
    ],
    guest_approved: [
      "Site menyetujui booking Anda.",
      "Bayar di tempat saat datang, atau transfer ke rekening site lalu kirim bukti bayarnya dari halaman booking Anda.",
    ],
    guest_rejected: [
      "Maaf, site tidak bisa menerima booking ini.",
      f.rejectReason ? `Alasan: ${f.rejectReason}` : "",
      "Anda tidak dikenai biaya apa pun.",
    ],
    guest_expired: [
      "Site belum sempat menyetujui booking ini sebelum batas waktunya, jadi booking dibatalkan dan ruangnya dilepas.",
      "Anda tidak dikenai biaya apa pun. Silakan booking waktu lain atau hubungi site.",
    ],
  };
  const lines = [head, ...body[kind].filter(Boolean)];
  const r = await deliverEmail(f.guestEmail, {
    subject: `${GUEST_SUBJECT[kind]} — ${f.siteName}`,
    text: `${lines.join("\n\n")}\n\nBooking saya: ${mine}`,
    html: `${lines.map((l, i) => (i === 0 ? `<p><strong>${esc(l)}</strong></p>` : `<p>${esc(l)}</p>`)).join("")}<p><a href="${esc(mine)}">Lihat booking saya</a></p>`,
  });
  return r.ok ? { sent: true } : { sent: false, error: r.error };
}

/**
 * Lapse every marketplace booking past its deadline (Vercel runs the cron
 * once a day, so this also runs before availability is read and before a
 * booking is made), and tell each guest. Returns the ids lapsed.
 */
export async function sweepMarketplaceHolds(admin: Admin): Promise<string[]> {
  const { data, error } = await admin.rpc("expire_due_marketplace_bookings");
  if (error) return [];
  const ids = ((data ?? []) as unknown[]).map((x) => (typeof x === "string" ? x : (x as { expire_due_marketplace_bookings: string }).expire_due_marketplace_bookings));
  for (const id of ids) await notifyGuest(admin, id, "guest_expired");
  return ids;
}
