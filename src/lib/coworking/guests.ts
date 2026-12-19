import type { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { GUEST_LIMITS } from "@/lib/coworking/guest-limits";
import type { Answer } from "@/lib/coworking/member-forms";

export { GUEST_LIMITS };

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Guests (site_guests, 20261225090000): people who book without being
 * members. Full name and email required; one per email per site. Server-only
 * helpers — the server actions check the site permission first.
 */

export const GUEST_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface GuestFields {
  full_name: string;
  email: string;
  nickname: string | null;
  company: string | null;
  profession: string | null;
  phone: string | null;
  social_media: string | null;
}

export interface GuestRow extends GuestFields {
  id: string;
  site_member_id: string | null;
}

const clean = (v: unknown, max: number) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s === "" ? null : s;
};

/**
 * The guest fields from a form, each name with `prefix` before it ("guest_"
 * in the booking form, none on the guest page). Full name and a valid email
 * or an error in words for the desk.
 */
export function readGuestFields(fd: FormData, prefix = ""): GuestFields | { error: string } {
  const get = (k: string) => fd.get(`${prefix}${k}`);
  const full_name = clean(get("full_name"), GUEST_LIMITS.full_name);
  const email = (clean(get("email"), 320) ?? "").toLowerCase();
  if (!full_name) return { error: "Nama lengkap tamu harus diisi." };
  if (!GUEST_EMAIL.test(email)) return { error: "Email tamu harus diisi dengan alamat yang valid." };
  return {
    full_name,
    email,
    nickname: clean(get("nickname"), GUEST_LIMITS.nickname),
    company: clean(get("company"), GUEST_LIMITS.company),
    profession: clean(get("profession"), GUEST_LIMITS.profession),
    phone: clean(get("phone"), GUEST_LIMITS.phone),
    social_media: clean(get("social_media"), GUEST_LIMITS.social_media),
  };
}

const GUEST_COLUMNS = "id, full_name, email, nickname, company, profession, phone, social_media, site_member_id";

/**
 * The guest a front-office booking is for: one picked from the list
 * (guest_id, checked against the site), or the one typed — found by email at
 * this site, its blank fields filled from what was typed (never overwriting
 * what is there), or created.
 */
export async function resolveBookingGuest(
  admin: Admin, siteId: string, fd: FormData, actorId: string | null,
  /** Where a NEW guest came from (an existing one keeps its own): the desk, or an inquiry from the marketplace (Tahap 2). */
  source: "desk" | "marketplace" = "desk",
): Promise<{ guest: GuestRow } | { error: string }> {
  const picked = String(fd.get("guest_id") ?? "").trim();
  if (picked) {
    if (!looksLikeUuid(picked)) return { error: "Tamu tidak ditemukan." };
    const { data } = await admin.from("site_guests").select(GUEST_COLUMNS)
      .eq("id", picked).eq("site_id", siteId).maybeSingle();
    if (!data) return { error: "Tamu tidak ditemukan di site ini." };
    return { guest: data as GuestRow };
  }

  const f = readGuestFields(fd, "guest_");
  if ("error" in f) return f;

  const { data: existing } = await admin.from("site_guests").select(GUEST_COLUMNS)
    .eq("site_id", siteId).eq("email", f.email).maybeSingle();
  if (existing) {
    const g = existing as GuestRow;
    const fill: Partial<GuestFields> = {};
    for (const k of ["nickname", "company", "profession", "phone", "social_media"] as const) {
      if (!g[k] && f[k]) fill[k] = f[k];
    }
    if (Object.keys(fill).length) {
      await admin.from("site_guests").update(fill).eq("id", g.id);
      Object.assign(g, fill);
    }
    return { guest: g };
  }

  const { data: made, error } = await admin.from("site_guests")
    .insert({ site_id: siteId, ...f, created_by: actorId, source })
    .select(GUEST_COLUMNS).single();
  if (error) {
    // Two desks typing the same new guest at once: the other one won.
    if (error.code === "23505") {
      const { data: again } = await admin.from("site_guests").select(GUEST_COLUMNS)
        .eq("site_id", siteId).eq("email", f.email).maybeSingle();
      if (again) return { guest: again as GuestRow };
    }
    return { error: error.message };
  }
  return { guest: made as GuestRow };
}

/** What a booking keeps as typed text, for the pages that read tenant_name/tenant_contact. */
export const guestTenant = (g: GuestRow) => ({
  tenant_name: g.company ? `${g.full_name} · ${g.company}` : g.full_name,
  tenant_contact: g.phone ? `${g.phone} · ${g.email}` : g.email,
});

/**
 * A guest the public form sent (20261227090000): a new email is added with
 * source 'form'; an email already on the site's list only fills that guest's
 * blank fields. The answer is the same either way, so the form does not tell
 * a stranger who is on the list.
 *
 * Answers to the form's extra questions (20261228090000) follow the same
 * rule: a question the guest has no answer to yet gets this one; an answer
 * already kept stays.
 */
export async function upsertGuestFromForm(
  admin: Admin, siteId: string, f: GuestFields, answers: Answer[] = [],
): Promise<{ ok: true } | { error: string }> {
  const { data: existing } = await admin.from("site_guests").select(`${GUEST_COLUMNS}, form_answers`)
    .eq("site_id", siteId).eq("email", f.email).maybeSingle();
  if (existing) {
    const g = existing as unknown as GuestRow & { form_answers: Answer[] | null };
    const fill: Partial<GuestFields> & { form_answers?: Answer[] } = {};
    for (const k of ["nickname", "company", "profession", "phone", "social_media"] as const) {
      if (!g[k] && f[k]) fill[k] = f[k];
    }
    const kept = Array.isArray(g.form_answers) ? g.form_answers : [];
    const added = answers.filter((a) => !kept.some((k) => k.id === a.id));
    if (added.length) fill.form_answers = [...kept, ...added];
    if (Object.keys(fill).length) await admin.from("site_guests").update(fill).eq("id", g.id);
    return { ok: true };
  }
  const { error } = await admin.from("site_guests").insert({ site_id: siteId, ...f, source: "form", form_answers: answers });
  if (error && error.code !== "23505") return { error: "Data tidak tersimpan. Coba lagi." };
  return { ok: true };
}
