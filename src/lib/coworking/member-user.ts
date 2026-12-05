import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * The Cosystem account behind a member, found by email or created
 * (shared by addSiteMember and accepting a signup-form application).
 *
 * An existing person's profile is theirs: only blanks are filled, never a
 * name they chose overwritten with what someone typed. A new account is
 * created without a password and unconfirmed; nothing is sent — the person
 * claims it later through the normal sign-in on that address.
 *
 * public.users carries the email (handle_new_user copies it); service_role
 * cannot read auth.users (§19.21).
 */
export async function findOrCreateMemberUser(
  admin: Admin,
  p: { name: string; email: string; phone: string | null },
): Promise<{ userId: string; created: boolean } | { error: string }> {
  const email = p.email.toLowerCase();
  const { data: existing } = await admin
    .from("users").select("id, name, phone_whatsapp")
    // Case-insensitive equality: ilike with the pattern characters escaped,
    // so "a_b@x.id" cannot match "axb@x.id".
    .ilike("email", email.replace(/[\\%_]/g, (c) => `\\${c}`))
    .limit(2);
  if ((existing ?? []).length > 1) {
    return { error: "Ada lebih dari satu akun dengan email ini. Hubungi admin Cosystem." };
  }
  if (existing && existing.length === 1) {
    const userId = existing[0].id as string;
    const patch: Record<string, string> = {};
    if (!existing[0].name) patch.name = p.name;
    if (!existing[0].phone_whatsapp && p.phone) patch.phone_whatsapp = p.phone;
    if (Object.keys(patch).length) await admin.from("users").update(patch).eq("id", userId);
    return { userId, created: false };
  }
  const { data: au, error: authErr } = await admin.auth.admin.createUser({
    email,
    email_confirm: false,
    user_metadata: { full_name: p.name },
  });
  if (authErr || !au?.user) return { error: authErr?.message ?? "Akun tidak bisa dibuat." };
  // handle_new_user made the row; upsert in case the trigger is late or gone.
  await admin.from("users").upsert(
    { id: au.user.id, name: p.name, email, phone_whatsapp: p.phone },
    { onConflict: "id" },
  );
  return { userId: au.user.id, created: true };
}
