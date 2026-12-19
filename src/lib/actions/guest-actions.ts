"use server";

import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { findOrCreateMemberUser } from "@/lib/coworking/member-user";
import { LOCK_NOTE, profileLock } from "@/lib/coworking/account-profile";
import { GUEST_LIMITS, readGuestFields } from "@/lib/coworking/guests";

/**
 * Guest list (site_guests, 20261225090000; owner, 11 Dec 2026): people who
 * book without being members. Added at the desk when a booking is made for
 * them (resolveBookingGuest); listed, edited and turned into members here.
 *
 * Seeing the list: site.members.view or site.reservations (the desk that
 * books them). Adding, editing and the QR form: site.reservations or
 * site.members — the front desk, not back office or finance, who only read.
 * Making a guest a member: site.members.
 */

const SEE = ["site.members.view", "site.reservations"] as const;
const EDIT = ["site.reservations", "site.members"] as const;

export interface SiteGuest {
  id: string;
  full_name: string;
  nickname: string | null;
  company: string | null;
  /** Jabatan / Skill. */
  profession: string | null;
  phone: string | null;
  email: string;
  social_media: string | null;
  notes: string | null;
  site_member_id: string | null;
  /** Answers to the guest form's extra questions (20261228090000). */
  form_answers: { id: string; label: string; value: string }[];
  /** desk: staff or a booking; form: the guest filled the QR form. */
  source: "desk" | "form" | "marketplace";
  created_at: string;
  /** Bookings not cancelled or expired. */
  visits: number;
  /** Sum of their total price. */
  spent: number;
  /** Start of the latest of them, ISO. */
  last_visit: string | null;
}

const COUNTED = new Set(["pending", "confirmed", "completed"]);

export async function listSiteGuests(siteId: string): Promise<SiteGuest[]> {
  await requireSiteAccess(siteId, SEE);
  const { data } = await createAdminClient().from("site_guests")
    .select("id, full_name, nickname, company, profession, phone, email, social_media, notes, form_answers, site_member_id, source, created_at, unit_reservations(starts_at, total_price, status)")
    .eq("site_id", siteId)
    .order("created_at", { ascending: false });
  type R = Omit<SiteGuest, "visits" | "spent" | "last_visit"> & {
    unit_reservations: { starts_at: string; total_price: number | null; status: string }[] | null;
  };
  return ((data ?? []) as unknown as R[]).map(({ unit_reservations, ...g }) => {
    const live = (unit_reservations ?? []).filter((r) => COUNTED.has(r.status));
    return {
      ...g,
      form_answers: Array.isArray(g.form_answers) ? g.form_answers : [],
      visits: live.length,
      spent: live.reduce((s, r) => s + Number(r.total_price ?? 0), 0),
      last_visit: live.reduce<string | null>((m, r) => (!m || r.starts_at > m ? r.starts_at : m), null),
    };
  });
}

/** For the booking form's guest picker: the site's guests, by name. */
export async function guestOptions(siteId: string): Promise<{ id: string; label: string }[]> {
  await requireSiteAccess(siteId, ["site.reservations"]);
  const { data } = await createAdminClient().from("site_guests")
    .select("id, full_name, nickname, company, email").eq("site_id", siteId).order("full_name");
  return (data ?? []).map((g) => ({
    id: g.id as string,
    label: [
      g.nickname ? `${g.full_name} (${g.nickname})` : g.full_name,
      g.company, g.email,
    ].filter(Boolean).join(" · "),
  }));
}

/** Add a guest by hand at the desk (owner, 11 Dec 2026). */
export async function createGuest(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, EDIT);
    const f = readGuestFields(fd);
    if ("error" in f) return { error: f.error };
    const notes = String(fd.get("notes") ?? "").trim().slice(0, GUEST_LIMITS.notes) || null;
    const { data, error } = await createAdminClient().from("site_guests")
      .insert({ site_id: siteId, ...f, notes, created_by: access.actor.userId, source: "desk" })
      .select("id").single();
    if (error) {
      if (error.code === "23505") return { error: `Email ${f.email} sudah ada di daftar tamu. Cari lalu ubah datanya.` };
      return { error: error.message };
    }
    revalidatePath(`/site/${siteId}/tamu`);
    return { success: true as const, id: data.id as string };
  });
}

export async function updateGuest(siteId: string, guestId: string, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, EDIT);
    if (!looksLikeUuid(guestId)) return { error: "Tamu tidak ditemukan." };
    const f = readGuestFields(fd);
    if ("error" in f) return { error: f.error };
    const notes = String(fd.get("notes") ?? "").trim().slice(0, GUEST_LIMITS.notes) || null;
    const { data, error } = await createAdminClient().from("site_guests")
      .update({ ...f, notes }).eq("id", guestId).eq("site_id", siteId).select("id");
    if (error) {
      if (error.code === "23505") return { error: "Email ini sudah dipakai tamu lain di site ini." };
      return { error: error.message };
    }
    if (!data?.length) return { error: "Tamu tidak ditemukan." };
    revalidatePath(`/site/${siteId}/tamu`);
    return { success: true as const };
  });
}

/**
 * A guest registers: the account behind their email is found or created
 * (as when adding a member), they become an active member of this site, and
 * their bookings without an account get it — so their history is theirs.
 * Nickname, social media and job title / skill fill the account's blanks while staff may still
 * edit it. An existing member of the site is simply linked.
 */
export async function convertGuestToMember(siteId: string, guestId: string) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.members");
    if (!looksLikeUuid(guestId)) return { error: "Tamu tidak ditemukan." };
    const admin = createAdminClient();
    const { data: g } = await admin.from("site_guests")
      .select("id, full_name, email, phone, nickname, company, profession, social_media, site_member_id")
      .eq("id", guestId).eq("site_id", siteId).maybeSingle();
    if (!g) return { error: "Tamu tidak ditemukan." };
    if (g.site_member_id) return { error: "Tamu ini sudah menjadi member." };

    const who = await findOrCreateMemberUser(admin, {
      name: g.full_name as string, email: g.email as string, phone: (g.phone as string | null) ?? null,
    });
    if ("error" in who) return { error: who.error };

    let memberId: string;
    let already = false;
    const { data: sm, error } = await admin.from("site_members")
      .insert({
        site_id: siteId, user_id: who.userId, company_name: g.company ?? null,
        added_by: access.actor.userId, notes: "Dari daftar tamu",
      })
      .select("id").single();
    if (error) {
      if (error.code !== "23505") return { error: error.message };
      const { data: cur } = await admin.from("site_members").select("id, status")
        .eq("site_id", siteId).eq("user_id", who.userId).single();
      memberId = cur!.id as string;
      already = true;
      if (cur!.status !== "active") await admin.from("site_members").update({ status: "active" }).eq("id", memberId);
    } else {
      memberId = sm.id as string;
    }

    await admin.from("site_guests").update({ site_member_id: memberId }).eq("id", guestId);
    await admin.from("unit_reservations").update({ user_id: who.userId })
      .eq("guest_id", guestId).is("user_id", null);

    const notes: string[] = [];
    if (already) notes.push("Email ini sudah member site ini; tamu ditautkan ke member itu.");
    const fill: Record<string, string> = {};
    if (g.nickname) fill.nickname = g.nickname as string;
    if (g.social_media) fill.social_media = g.social_media as string;
    if (g.profession) fill.profession = g.profession as string;
    if (Object.keys(fill).length) {
      const lock = await profileLock(admin, who.userId);
      if (lock) notes.push(LOCK_NOTE[lock]);
      else {
        const { data: u } = await admin.from("users").select("nickname, social_media, profession").eq("id", who.userId).maybeSingle();
        for (const k of Object.keys(fill)) if ((u as Record<string, unknown> | null)?.[k]) delete fill[k];
        if (Object.keys(fill).length) await admin.from("users").update(fill).eq("id", who.userId);
      }
    }

    revalidatePath(`/site/${siteId}/tamu`);
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, memberId, created: who.created, note: notes.join(" ") || null };
  });
}
