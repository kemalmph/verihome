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
  p: {
    name: string; email: string; phone: string | null;
    /**
     * Sign-in for a NEW account (owner, 6 Dec 2026): a password typed by
     * staff, or the bcrypt hash of one the person chose on the signup form.
     * An existing account's password is never touched from here.
     */
    password?: string | null;
    passwordHash?: string | null;
  },
): Promise<{ userId: string; created: boolean; passwordSet?: boolean } | { error: string }> {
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
  const withPassword = !!(p.password || p.passwordHash);
  const { data: au, error: authErr } = await admin.auth.admin.createUser({
    email,
    // With a password the account is usable at once: staff checked the
    // person (or accepted their application), and they sign in with it.
    email_confirm: withPassword,
    ...(p.password ? { password: p.password } : p.passwordHash ? { password_hash: p.passwordHash } : {}),
    user_metadata: { full_name: p.name },
  });
  if (authErr || !au?.user) return { error: authErr?.message ?? "Akun tidak bisa dibuat." };
  // handle_new_user made the row; upsert in case the trigger is late or gone.
  await admin.from("users").upsert(
    { id: au.user.id, name: p.name, email, phone_whatsapp: p.phone },
    { onConflict: "id" },
  );
  return { userId: au.user.id, created: true, passwordSet: withPassword };
}

/**
 * Give an account a username, if it has none (or `replace`) and nobody else
 * has it. Answers what happened, in words staff can read.
 */
export async function claimUsername(
  admin: Admin, userId: string, username: string, replace = false,
): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const { data: u } = await admin.from("users").select("username").eq("id", userId).maybeSingle();
  if (u?.username === username) return { ok: true, username };
  if (u?.username && !replace) return { ok: false, error: `Akun ini sudah punya username @${u.username}.` };
  const { error } = await admin.from("users").update({ username }).eq("id", userId);
  if (error) {
    if (error.code === "23505") return { ok: false, error: `Username @${username} sudah dipakai akun lain.` };
    return { ok: false, error: error.message };
  }
  return { ok: true, username };
}

/** Whether a username is free (for checking a form before anything is stored). */
export async function usernameTaken(admin: Admin, username: string): Promise<boolean> {
  const { data } = await admin.from("users").select("id").eq("username", username).limit(1);
  return !!data?.length;
}
