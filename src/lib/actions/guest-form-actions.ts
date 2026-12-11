"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { readGuestFields, upsertGuestFromForm } from "@/lib/coworking/guests";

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

export interface PublicGuestForm {
  open: boolean;
  site: { name: string; hasLogo: boolean; hasHeader: boolean; hasHero: boolean };
}

/** What the public page shows, by token. Null for an unknown token or a closed site. */
export async function publicGuestForm(token: string): Promise<PublicGuestForm | null> {
  if (!TOKEN.test(String(token))) return null;
  const { data } = await createAdminClient().from("sites")
    .select("name, status, guest_form_open, logo_key, header_key, hero_key")
    .eq("guest_form_token", token).maybeSingle();
  if (!data || data.status === "closed") return null;
  return {
    open: !!data.guest_form_open,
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
    .select("id, status, guest_form_open").eq("guest_form_token", token).maybeSingle();
  if (!site || site.status === "closed") return { error: "Formulir tidak ditemukan." };
  if (!site.guest_form_open) return { error: "Formulir ini sedang ditutup. Silakan hubungi petugas." };

  if (String(fd.get("website") ?? "").trim()) return { success: true as const };

  const f = readGuestFields(fd);
  if ("error" in f) return { error: f.error.replace(" tamu", "") };

  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from("site_guests").select("id", { count: "exact", head: true })
    .eq("site_id", site.id).eq("source", "form").gte("created_at", since);
  if ((count ?? 0) >= PER_HOUR) return { error: "Terlalu banyak kiriman saat ini. Coba lagi nanti, atau minta bantuan petugas." };

  const r = await upsertGuestFromForm(admin, site.id as string, f);
  if ("error" in r) return { error: r.error };
  revalidatePath(`/site/${site.id}/tamu`);
  return { success: true as const };
}
