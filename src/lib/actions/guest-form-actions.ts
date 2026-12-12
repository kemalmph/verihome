"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { readGuestFields, upsertGuestFromForm } from "@/lib/coworking/guests";
import { parseFields, readAnswers, type FormField } from "@/lib/coworking/member-forms";

/**
 * The public guest form (20261227090000; owner, 11 Dec 2026): a guest scans
 * the site's QR code and fills in their own details, which go straight onto
 * the guest list. One form per site, at /daftar-tamu/[token].
 *
 * Every export of this file is a public endpoint. The staff ones check the
 * site permission first; the two public ones take only the token and say
 * nothing about who is on the list.
 */

const EDIT = ["site.reservations", "site.members"] as const;
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
/** New guests one site's form may add in an hour. */
const PER_HOUR = 60;

const newToken = () => randomBytes(24).toString("base64url");

/**
 * Make the form (open), open or close it, or give it a new link — which
 * stops the old link and every QR printed with it.
 */
export async function setGuestForm(siteId: string, action: "open" | "close" | "rotate") {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, EDIT);
    const admin = createAdminClient();
    const { data: site } = await admin.from("sites").select("guest_form_token").eq("id", siteId).single();
    const patch: { guest_form_token?: string; guest_form_open?: boolean } = {};
    if (action === "rotate" || !site?.guest_form_token) patch.guest_form_token = newToken();
    if (action === "open") patch.guest_form_open = true;
    if (action === "close") patch.guest_form_open = false;
    const { error } = await admin.from("sites").update(patch).eq("id", siteId);
    if (error) return { error: error.message };
    revalidatePath(`/site/${siteId}/tamu`);
    return { success: true as const };
  });
}

/**
 * Edit the guest form (20261228090000; owner, 12 Dec 2026): title, intro,
 * extra questions and open/closed, from the same builder as a member form.
 * Makes the link when there is none yet. An empty title means the default.
 */
export async function updateGuestForm(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, EDIT);
    const title = String(fd.get("title") ?? "").trim().slice(0, 200) || null;
    const intro = String(fd.get("intro") ?? "").trim().slice(0, 2000) || null;
    const parsed = parseFields(fd.get("fields") ?? "[]");
    if ("error" in parsed) return { error: parsed.error };
    const status = String(fd.get("status") ?? "open");
    if (status !== "open" && status !== "closed") return { error: "Status tidak dikenal." };
    const admin = createAdminClient();
    const { data: site } = await admin.from("sites").select("guest_form_token").eq("id", siteId).single();
    const { error } = await admin.from("sites").update({
      guest_form_title: title, guest_form_intro: intro, guest_form_fields: parsed.fields,
      guest_form_open: status === "open",
      ...(site?.guest_form_token ? {} : { guest_form_token: newToken() }),
    }).eq("id", siteId);
    if (error) return { error: error.message };
    return { success: true as const };
  });
}

export interface PublicGuestForm {
  open: boolean;
  /** The form's own title, intro and extra questions (20261228090000). */
  title: string | null;
  intro: string | null;
  fields: FormField[];
  site: { name: string; hasLogo: boolean; hasHeader: boolean; hasHero: boolean };
}

/** What the public page shows, by token. Null for an unknown token or a closed site. */
export async function publicGuestForm(token: string): Promise<PublicGuestForm | null> {
  if (!TOKEN.test(String(token))) return null;
  const { data } = await createAdminClient().from("sites")
    .select("name, status, guest_form_open, guest_form_title, guest_form_intro, guest_form_fields, logo_key, header_key, hero_key")
    .eq("guest_form_token", token).maybeSingle();
  if (!data || data.status === "closed") return null;
  return {
    open: !!data.guest_form_open,
    title: (data.guest_form_title as string | null) ?? null,
    intro: (data.guest_form_intro as string | null) ?? null,
    fields: (Array.isArray(data.guest_form_fields) ? data.guest_form_fields : []) as FormField[],
    site: { name: data.name as string, hasLogo: !!data.logo_key, hasHeader: !!data.header_key, hasHero: !!data.hero_key },
  };
}

/**
 * A guest sends the form. Full name and email required. A hidden field
 * catches simple bots; one site's form adds at most PER_HOUR new guests an
 * hour. A known email fills blanks only, and the answer is the same.
 */
export async function submitGuestForm(token: string, fd: FormData) {
  if (!TOKEN.test(String(token))) return { error: "Formulir tidak ditemukan." };
  const admin = createAdminClient();
  const { data: site } = await admin.from("sites")
    .select("id, status, guest_form_open, guest_form_fields").eq("guest_form_token", token).maybeSingle();
  if (!site || site.status === "closed") return { error: "Formulir tidak ditemukan." };
  if (!site.guest_form_open) return { error: "Formulir ini sedang ditutup. Silakan hubungi petugas." };

  if (String(fd.get("website") ?? "").trim()) return { success: true as const };

  const f = readGuestFields(fd);
  if ("error" in f) return { error: f.error.replace(" tamu", "") };
  const fields = (Array.isArray(site.guest_form_fields) ? site.guest_form_fields : []) as FormField[];
  const a = readAnswers(fields, (k) => { const v = fd.get(k); return v === null ? null : String(v); });
  if ("error" in a) return { error: a.error };

  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from("site_guests").select("id", { count: "exact", head: true })
    .eq("site_id", site.id).eq("source", "form").gte("created_at", since);
  if ((count ?? 0) >= PER_HOUR) return { error: "Terlalu banyak kiriman saat ini. Coba lagi nanti, atau minta bantuan petugas." };

  const r = await upsertGuestFromForm(admin, site.id as string, f, a.answers);
  if ("error" in r) return { error: r.error };
  revalidatePath(`/site/${site.id}/tamu`);
  return { success: true as const };
}
