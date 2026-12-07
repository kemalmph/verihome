"use server";

import { revalidatePath } from "next/cache";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { claimUsername } from "@/lib/coworking/member-user";
import {
  PROFILE_COLUMNS, changedKeys, parseUsername, readPhoto, readProfileFields, type AccountProfile,
} from "@/lib/coworking/member-fields";
import { discardPhoto, discardPhotoIfUnused, storeAccountPhoto } from "@/lib/coworking/member-photos";
import { verifyTelegramLogin } from "@/lib/telegram/login";

/**
 * The signed-in person's own account (/account/profil, 20261216090000 —
 * docs/rencana-panel-member.md phase 1).
 *
 * Everything is keyed by the session's user id; nothing in the form names
 * an account. The form is read through a whitelist — name, WhatsApp,
 * username, password, the profile fields, photo, Telegram — so a field
 * slipped in (status, group_id, notes, user_id, email, telegram_id…) is
 * simply never looked at. Email is the sign-in address and is not changed
 * here.
 */

const txt = (fd: FormData, k: string, max = 500) => {
  const v = String(fd.get(k) ?? "").trim().slice(0, max);
  return v === "" ? null : v;
};

async function sessionUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export interface MyProfile extends Omit<AccountProfile, "telegram_id" | "photo_key"> {
  name: string | null;
  email: string | null;
  phone: string | null;
  username: string | null;
  /** Telegram connected through the button (a verified id), not just typed. */
  telegram_verified: boolean;
  has_photo: boolean;
  profile_updated_at: string | null;
}

/** The session's own profile, or null when signed out. */
export async function getMyProfile(): Promise<MyProfile | null> {
  const user = await sessionUser();
  if (!user) return null;
  const { data } = await createAdminClient().from("users")
    .select(`name, email, phone_whatsapp, username, profile_updated_at, ${PROFILE_COLUMNS}`)
    .eq("id", user.id).maybeSingle();
  if (!data) return null;
  const u = data as unknown as AccountProfile & {
    name: string | null; email: string | null; phone_whatsapp: string | null; username: string | null; profile_updated_at: string | null;
  };
  return {
    name: u.name, email: u.email ?? user.email ?? null, phone: u.phone_whatsapp, username: u.username,
    nickname: u.nickname, gender: u.gender, profession: u.profession, birth_year: u.birth_year,
    social_media: u.social_media, telegram: u.telegram,
    telegram_verified: !!u.telegram_id, has_photo: !!u.photo_key,
    profile_updated_at: u.profile_updated_at,
  };
}

/**
 * Save the profile. Fields the form does not send are left as they are;
 * fields it sends that are not on the whitelist are ignored.
 *
 *   name, phone, username, nickname, gender, profession, birth_year,
 *   social_media, telegram            text, validated as staff's are
 *   telegram_auth                     Telegram Login Widget payload, checked
 *                                     with the bot token → verified id
 *   telegram_disconnect = "1"         drop the verified id
 *   photo / remove_photo = "1"        profile photo
 *   current_password + new_password   change the password (Supabase Auth)
 */
export async function updateMyProfile(fd: FormData) {
  const user = await sessionUser();
  if (!user) return { error: "Sesi berakhir. Silakan masuk lagi." };
  const admin = createAdminClient();

  const { data: row } = await admin.from("users")
    .select(`name, phone_whatsapp, username, ${PROFILE_COLUMNS}`).eq("id", user.id).maybeSingle();
  if (!row) return { error: "Akun tidak ditemukan." };
  const acct = row as unknown as { name: string | null; phone_whatsapp: string | null; username: string | null } & AccountProfile;

  // ── validate everything before writing anything ────────────────────────
  const prof = readProfileFields(fd, { telegram: acct.telegram });
  if ("error" in prof) return { error: prof.error };
  const patch: Record<string, unknown> = { ...prof.patch };

  if (fd.has("name")) {
    const name = txt(fd, "name", 200);
    if (!name) return { error: "Nama harus diisi." };
    patch.name = name;
  }
  if (fd.has("phone")) {
    const phone = txt(fd, "phone", 40);
    if (phone && !/^[+\d][\d\s-]{6,}$/.test(phone)) return { error: "Nomor WhatsApp tidak valid." };
    patch.phone_whatsapp = phone;
  }

  // Telegram through the button: verified with the bot token, and it wins
  // over whatever was typed in the same form.
  const tgAuth = txt(fd, "telegram_auth", 4000);
  if (tgAuth) {
    const v = verifyTelegramLogin(tgAuth);
    if ("error" in v) return { error: v.error };
    patch.telegram_id = v.id;
    patch.telegram = v.username;
  } else if (txt(fd, "telegram_disconnect") === "1") {
    patch.telegram_id = null;
  }

  let username: string | null | undefined;
  if (fd.has("username")) {
    const un = parseUsername(txt(fd, "username", 40));
    if (un && typeof un === "object") return { error: un.error };
    if (un !== acct.username) username = un;
    if (username) {
      const { data: holder } = await admin.from("users").select("id").eq("username", username).neq("id", user.id).limit(1);
      if (holder?.length) return { error: `Username @${username} sudah dipakai. Pilih yang lain.` };
    }
  }

  const photo = await readPhoto(fd.get("photo"));
  if (photo && "error" in photo) return { error: photo.error };
  const removePhoto = txt(fd, "remove_photo") === "1" && !!acct.photo_key;

  const newPassword = String(fd.get("new_password") ?? "");
  if (newPassword) {
    if (newPassword.length < 8) return { error: "Password baru minimal 8 karakter." };
    if (newPassword.length > 72) return { error: "Password baru maksimal 72 karakter." };
    if (fd.has("new_password_confirm") && String(fd.get("new_password_confirm")) !== newPassword) {
      return { error: "Konfirmasi password baru tidak sama." };
    }
    const current = String(fd.get("current_password") ?? "");
    if (!current) return { error: "Masukkan password lama untuk menggantinya." };
    if (!user.email) return { error: "Akun ini tidak punya email untuk masuk dengan password." };
    // Checked on a client that keeps no session, so the visitor's own
    // session cookie is not touched by the check.
    const check = createAnonClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: pwErr } = await check.auth.signInWithPassword({ email: user.email, password: current });
    if (pwErr) return { error: "Password lama salah." };
    await check.auth.signOut().catch(() => {});
  }

  // ── write ───────────────────────────────────────────────────────────────
  if (newPassword) {
    const { error } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
    if (error) return { error: `Password tidak bisa diganti: ${error.message}` };
  }
  if (username !== undefined) {
    if (username) {
      const u = await claimUsername(admin, user.id, username, true);
      if (!u.ok) return { error: u.error };
    } else {
      await admin.from("users").update({ username: null }).eq("id", user.id);
    }
  }

  const update: Record<string, unknown> = Object.fromEntries(
    changedKeys(patch, acct as unknown as Record<string, unknown>).map((k) => [k, patch[k]]));
  let newPhotoKey: string | null = null;
  if (photo) {
    try { newPhotoKey = await storeAccountPhoto(user.id, photo); }
    catch { return { error: "Foto gagal diunggah. Coba lagi." }; }
    update.photo_key = newPhotoKey;
  } else if (removePhoto) {
    update.photo_key = null;
  }
  update.profile_updated_at = new Date().toISOString();
  const { error } = await admin.from("users").update(update).eq("id", user.id);
  if (error) {
    if (newPhotoKey) await discardPhoto(newPhotoKey);
    return { error: error.message };
  }
  if ("photo_key" in update && acct.photo_key) await discardPhotoIfUnused(admin, acct.photo_key);

  revalidatePath("/account/profil");
  return { success: true as const, passwordChanged: !!newPassword };
}
