import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FormField } from "@/lib/coworking/member-forms";

/**
 * One signup page with two tabs, Member and Tamu (owner, 12 Dec 2026): each
 * public form finds the site's other one, so the person scanning picks the
 * tab. The link they came by decides the tab that opens first.
 *
 * Server-only on purpose, not a server action: these take a public token
 * and give back the site's other public token, only while that form is open.
 * Both are links printed on the site's own QR posters.
 */

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

/**
 * The site's guest form — its token and its settings (20261228090000) — from
 * a member form's token, when the guest form is open.
 */
export async function guestFormForMemberToken(memberToken: string): Promise<{
  token: string; title: string | null; intro: string | null; fields: FormField[];
} | null> {
  if (!TOKEN.test(memberToken)) return null;
  const admin = createAdminClient();
  const { data: f } = await admin.from("site_member_forms").select("site_id").eq("public_token", memberToken).maybeSingle();
  if (!f) return null;
  const { data: s } = await admin.from("sites")
    .select("status, guest_form_token, guest_form_open, guest_form_title, guest_form_intro, guest_form_fields")
    .eq("id", f.site_id).maybeSingle();
  if (!s || s.status === "closed" || !s.guest_form_open || !s.guest_form_token) return null;
  return {
    token: s.guest_form_token as string,
    title: (s.guest_form_title as string | null) ?? null,
    intro: (s.guest_form_intro as string | null) ?? null,
    fields: (Array.isArray(s.guest_form_fields) ? s.guest_form_fields : []) as FormField[],
  };
}

/**
 * The site's member form token, from its guest form token: the newest open
 * form when there are several. Null when none is open.
 */
export async function memberTokenForGuestToken(guestToken: string): Promise<string | null> {
  if (!TOKEN.test(guestToken)) return null;
  const admin = createAdminClient();
  const { data: s } = await admin.from("sites").select("id, status").eq("guest_form_token", guestToken).maybeSingle();
  if (!s || s.status === "closed") return null;
  const { data: f } = await admin.from("site_member_forms").select("public_token")
    .eq("site_id", s.id).eq("status", "open").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (f?.public_token as string | undefined) ?? null;
}
