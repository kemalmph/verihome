import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Who may change an account's profile from a site's Members page
 * (20261216090000, docs/rencana-panel-member.md "Siapa boleh mengubah data
 * akun"). The profile is shown at every site the person is a member of, so
 * one site's staff must not change what another site sees:
 *
 *   "staff"   the account is also staff or an owner: its profile is kept
 *             elsewhere (the rule that predates this, isPlainMember);
 *   "member"  the person has signed in at least once: the profile is theirs,
 *             changed at /account/profil; staff see it read-only;
 *   null      a plain account nobody has signed in to yet (made by staff or
 *             from a signup form): staff may fill it in.
 *
 * The answer names nothing about other sites: a person who is a member
 * elsewhere looks exactly like one who is not.
 */
export type ProfileLock = "staff" | "member" | null;

export async function profileLocks(admin: Admin, userIds: string[]): Promise<Map<string, ProfileLock>> {
  const ids = [...new Set(userIds)];
  const out = new Map<string, ProfileLock>(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const [staff, siteStaff, owners, signedIn] = await Promise.all([
    admin.from("staff_roles").select("user_id").in("user_id", ids),
    admin.from("site_staff").select("user_id").in("user_id", ids),
    admin.from("owners").select("user_id").in("user_id", ids),
    admin.rpc("users_ever_signed_in", { p_user_ids: ids }),
  ]);
  // Fail closed: if the sign-in check cannot be answered, treat every
  // account as its owner's.
  if (signedIn.error) for (const id of ids) out.set(id, "member");
  for (const r of (signedIn.data ?? []) as { user_id: string }[]) out.set(r.user_id, "member");
  for (const r of [...(staff.data ?? []), ...(siteStaff.data ?? []), ...(owners.data ?? [])]) {
    out.set(r.user_id as string, "staff");
  }
  return out;
}

export async function profileLock(admin: Admin, userId: string): Promise<ProfileLock> {
  return (await profileLocks(admin, [userId])).get(userId) ?? null;
}

/** What staff read when a change was not made, without saying why beyond "not theirs". */
export const LOCK_NOTE: Record<Exclude<ProfileLock, null>, string> = {
  member: "Data profil tidak diubah: profil akun ini diatur oleh member sendiri.",
  staff: "Data profil tidak diubah: akun ini juga staf atau pemilik, profilnya diatur di tempat lain.",
};
