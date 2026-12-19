"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { resolveBookingGuest } from "@/lib/coworking/guests";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { notifyNewInquiry } from "@/lib/marketplace/inquiry-notify";
import { markInquiryConverted, type ConvertedKind } from "@/lib/marketplace/inquiries";

/**
 * Inquiries (site_inquiries, Tahap 2, owner 19 Dec 2026).
 *
 * The public half: submitInquiry, from /p/[slug]. No account (K5): name,
 * email and WhatsApp; the person goes on the site's guest list, filling only
 * blanks if they are already on it. A hidden field catches simple bots, a
 * site takes at most PER_HOUR inquiries an hour, and the answer is the same
 * whatever happened, so the form never tells a stranger who is on the list.
 *
 * The staff half, site.reservations or site.members — the desk: list, mark
 * contacted, mark lost with a reason, and link what it became. A booking or
 * contract made from an inquiry links itself (createSiteReservation,
 * createSiteContract read inquiry_id); a membership is linked here.
 *
 * Nothing here computes commission: owner, 19 Dec 2026 (K6) — 5% only on
 * online payments, built in Tahap 4. source is for reports.
 */

const PER_HOUR = 60;
const DESK = ["site.reservations", "site.members"] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ["visit", "quote", "other"] as const;
type Kind = (typeof KINDS)[number];

const txt = (fd: FormData, k: string, max: number) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v === "" ? null : v;
};
const jakartaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export async function submitInquiry(slug: string, fd: FormData): Promise<{ success: true } | { error: string }> {
  if (!/^[a-z0-9-]{1,100}$/.test(String(slug))) return { error: "Halaman tidak ditemukan." };
  const admin = createAdminClient();
  const { data: site } = await admin.from("sites")
    .select("id, slug").eq("slug", slug).eq("listed_publicly", true).eq("status", "active").maybeSingle();
  if (!site) return { error: "Halaman tidak ditemukan." };
  const siteId = site.id as string;

  // A bot fills every field; a person never sees this one.
  if (String(fd.get("website") ?? "").trim()) return { success: true };

  const name = txt(fd, "full_name", 200);
  const email = (txt(fd, "email", 320) ?? "").toLowerCase();
  const phone = txt(fd, "whatsapp", 50);
  if (!name) return { error: "Nama lengkap harus diisi." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Email harus diisi dengan alamat yang valid." };
  if (!phone || !/^[+\d][\d\s-]{5,}$/.test(phone)) return { error: "Nomor WhatsApp harus diisi." };

  const kindRaw = String(fd.get("kind") ?? "quote");
  const kind: Kind = (KINDS as readonly string[]).includes(kindRaw) ? (kindRaw as Kind) : "quote";
  const date = txt(fd, "preferred_date", 10);
  if (date && (!DATE.test(date) || date < jakartaToday())) return { error: "Tanggal harus hari ini atau setelahnya." };
  const message = txt(fd, "message", 2000);

  // Only something this site shows publicly; anything else is dropped, not refused.
  const unitRaw = String(fd.get("unit_id") ?? "");
  const planRaw = String(fd.get("plan_id") ?? "");
  const [{ data: unit }, { data: plan }] = await Promise.all([
    looksLikeUuid(unitRaw)
      ? admin.from("lettable_units").select("id").eq("id", unitRaw).eq("site_id", siteId).eq("listed_publicly", true).maybeSingle()
      : Promise.resolve({ data: null }),
    looksLikeUuid(planRaw)
      ? admin.from("membership_plans").select("id").eq("id", planRaw).eq("site_id", siteId).eq("listed_publicly", true).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from("site_inquiries").select("id", { count: "exact", head: true })
    .eq("site_id", siteId).eq("source", "marketplace").gte("created_at", since);
  if ((count ?? 0) >= PER_HOUR) return { error: "Terlalu banyak permintaan saat ini. Coba lagi nanti." };

  const g = new FormData();
  g.set("guest_full_name", name);
  g.set("guest_email", email);
  g.set("guest_phone", phone);
  const guest = await resolveBookingGuest(admin, siteId, g, null, "marketplace");
  if ("error" in guest) return { error: "Permintaan tidak tersimpan. Coba lagi." };

  const { data: made, error } = await admin.from("site_inquiries").insert({
    site_id: siteId, guest_id: guest.guest.id, kind,
    unit_id: unit?.id ?? null, plan_id: unit ? null : plan?.id ?? null,
    preferred_date: date, message, source: "marketplace",
  }).select("id").single();
  if (error || !made) return { error: "Permintaan tidak tersimpan. Coba lagi." };

  try {
    const r = await notifyNewInquiry(admin, made.id as string);
    if (r.failed.length) console.error(`[inquiry ${made.id}] notify failed: ${r.failed.join("; ")}`);
  } catch (e) {
    console.error(`[inquiry ${made.id}] notify threw: ${(e as Error).message}`);
  }
  revalidatePath(`/site/${siteId}/permintaan`);
  revalidatePath(`/site/${siteId}/reception`);
  return { success: true };
}

// ─── Staff ─────────────────────────────────────────────────────────────────

export interface InquiryRow {
  id: string;
  kind: Kind;
  status: "new" | "contacted" | "converted" | "lost";
  source: string;
  preferred_date: string | null;
  message: string | null;
  created_at: string;
  converted_kind: ConvertedKind | null;
  converted_id: string | null;
  converted_label: string | null;
  lost_reason: string | null;
  guest: { id: string; full_name: string; email: string; phone: string | null };
  unit: { id: string; name: string; letting_mode: string; requires_membership: boolean | null } | null;
  plan: { id: string; name: string } | null;
}

export async function listInquiries(siteId: string): Promise<InquiryRow[]> {
  await requireSiteAccess(siteId, DESK);
  const admin = createAdminClient();
  const { data } = await admin.from("site_inquiries")
    .select("id, kind, status, source, preferred_date, message, created_at, converted_kind, converted_id, lost_reason, site_guests!site_inquiries_guest_fkey(id, full_name, email, phone), lettable_units!site_inquiries_unit_fkey(id, name, letting_mode, requires_membership), membership_plans!site_inquiries_plan_fkey(id, name)")
    .eq("site_id", siteId).order("created_at", { ascending: false }).limit(300);
  const one = <T,>(v: unknown) => (Array.isArray(v) ? v[0] ?? null : v ?? null) as T | null;
  const rows = (data ?? []).map((r) => ({
    id: r.id as string, kind: r.kind as Kind, status: r.status as InquiryRow["status"], source: r.source as string,
    preferred_date: (r.preferred_date as string | null) ?? null, message: (r.message as string | null) ?? null,
    created_at: r.created_at as string, converted_kind: (r.converted_kind as ConvertedKind | null) ?? null,
    converted_id: (r.converted_id as string | null) ?? null, converted_label: null as string | null,
    lost_reason: (r.lost_reason as string | null) ?? null,
    guest: one<InquiryRow["guest"]>(r.site_guests)!,
    unit: one<InquiryRow["unit"]>(r.lettable_units),
    plan: one<InquiryRow["plan"]>(r.membership_plans),
  }));
  // What each became, by its code, for the list.
  const resIds = rows.filter((r) => r.converted_kind === "booking" || r.converted_kind === "contract").map((r) => r.converted_id!);
  const memIds = rows.filter((r) => r.converted_kind === "membership").map((r) => r.converted_id!);
  const [{ data: res }, { data: mems }] = await Promise.all([
    resIds.length ? admin.from("unit_reservations").select("id, reservation_code").in("id", resIds) : Promise.resolve({ data: [] }),
    memIds.length ? admin.from("memberships").select("id, membership_code").in("id", memIds) : Promise.resolve({ data: [] }),
  ]);
  const code = new Map<string, string>([
    ...((res ?? []) as { id: string; reservation_code: string }[]).map((x) => [x.id, x.reservation_code] as [string, string]),
    ...((mems ?? []) as { id: string; membership_code: string }[]).map((x) => [x.id, x.membership_code] as [string, string]),
  ]);
  for (const r of rows) if (r.converted_id) r.converted_label = code.get(r.converted_id) ?? null;
  return rows;
}

/** New inquiries, for the Reception box. 0 for anyone without the desk's permissions. */
export async function countNewInquiries(siteId: string): Promise<number> {
  try { await requireSiteAccess(siteId, DESK); } catch { return 0; }
  const { count } = await createAdminClient().from("site_inquiries")
    .select("id", { count: "exact", head: true }).eq("site_id", siteId).eq("status", "new");
  return count ?? 0;
}

export async function markInquiryContacted(inquiryId: string) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("inquiry", inquiryId, DESK);
    const { data, error } = await createAdminClient().from("site_inquiries")
      .update({ status: "contacted", handled_by: access.actor.userId })
      .eq("id", inquiryId).eq("site_id", access.siteId).eq("status", "new").select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "Permintaan ini sudah ditindaklanjuti." };
    revalidatePath(`/site/${access.siteId}/permintaan`);
    return { success: true as const };
  });
}

export async function markInquiryLost(inquiryId: string, reason: string) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("inquiry", inquiryId, DESK);
    const why = String(reason ?? "").trim().slice(0, 500);
    if (!why) return { error: "Tulis alasannya." };
    const { data, error } = await createAdminClient().from("site_inquiries")
      .update({ status: "lost", lost_reason: why, handled_by: access.actor.userId })
      .eq("id", inquiryId).eq("site_id", access.siteId).in("status", ["new", "contacted"]).select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "Permintaan ini sudah selesai." };
    revalidatePath(`/site/${access.siteId}/permintaan`);
    return { success: true as const };
  });
}

/**
 * Link an inquiry to the membership it became (a membership is sold at the
 * desk first; then linked here). A booking or a contract links itself when
 * it is made from the inquiry.
 */
export async function linkInquiryMembership(inquiryId: string, membershipId: string) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("inquiry", inquiryId, DESK);
    const r = await markInquiryConverted(createAdminClient(), access.siteId, inquiryId, "membership", membershipId, access.actor.userId);
    if ("error" in r) return r;
    revalidatePath(`/site/${access.siteId}/permintaan`);
    return { success: true as const };
  });
}

/** Recent memberships at the site, for linking an inquiry to one. */
export async function membershipOptionsForInquiry(siteId: string) {
  await requireSiteAccess(siteId, DESK);
  const { data } = await createAdminClient().from("memberships")
    .select("id, membership_code, member_name, company_name, created_at")
    .eq("site_id", siteId).neq("status", "cancelled").order("created_at", { ascending: false }).limit(100);
  return (data ?? []).map((m) => ({
    id: m.id as string,
    label: [m.membership_code, m.member_name, m.company_name].filter(Boolean).join(" · "),
  }));
}

export interface InquiryPrefill {
  id: string;
  guest: { id: string; name: string; email: string; phone: string | null };
  unit_id: string | null;
  preferred_date: string | null;
}

/**
 * An open inquiry of this site, for prefilling the booking or contract form
 * (?permintaan=<id>). null for anything else — another site's id, a closed
 * one, or a viewer who cannot book.
 */
export async function inquiryPrefill(siteId: string, inquiryId: string | undefined): Promise<InquiryPrefill | null> {
  if (!inquiryId || !looksLikeUuid(inquiryId)) return null;
  try { await requireSiteAccess(siteId, ["site.reservations"]); } catch { return null; }
  const { data } = await createAdminClient().from("site_inquiries")
    .select("id, unit_id, preferred_date, site_guests!site_inquiries_guest_fkey(id, full_name, email, phone)")
    .eq("id", inquiryId).eq("site_id", siteId).in("status", ["new", "contacted"]).maybeSingle();
  if (!data) return null;
  const g = (Array.isArray(data.site_guests) ? data.site_guests[0] : data.site_guests) as
    { id: string; full_name: string; email: string; phone: string | null } | null;
  if (!g) return null;
  return {
    id: data.id as string,
    guest: { id: g.id, name: g.full_name, email: g.email, phone: g.phone },
    unit_id: (data.unit_id as string | null) ?? null,
    preferred_date: (data.preferred_date as string | null) ?? null,
  };
}
