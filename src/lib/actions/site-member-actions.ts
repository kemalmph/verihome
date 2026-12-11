"use server";

import { isMembershipPeriod } from "@/lib/coworking/taxonomy";
import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { claimUsername, findOrCreateMemberUser } from "@/lib/coworking/member-user";
import {
  PROFILE_COLUMNS, changedKeys, parseUsername, readPhoto, readProfileFields,
  type AccountProfile,
} from "@/lib/coworking/member-fields";
import { discardPhoto, discardPhotoIfUnused, storeAccountPhoto } from "@/lib/coworking/member-photos";
import { LOCK_NOTE, profileLock, profileLocks, type ProfileLock } from "@/lib/coworking/account-profile";

/**
 * Site members: a Cosystem user who is a member of one site
 * (site_members, 20261201210000).
 *
 * The person — name, email, phone, and since 20261216090000 their whole
 * profile (nickname, gender, profession, birth year, social media, Telegram,
 * photo) — is the public.users row, one per person across every site. What
 * this site knows about them (company billed, notes, group, active or not)
 * is the site_members row. Memberships, the plans they buy, point at the
 * site member.
 *
 * Staff may change the profile only while nobody has signed in to the
 * account (account-profile.ts): after that it is the person's, shown
 * read-only here ("diatur oleh member").
 *
 * Every function checks site access itself (§19.6). A member id from the
 * client is looked up together with the site, so another site's member is
 * not-found — the same answer as a member that does not exist.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const txt = (fd: FormData, k: string) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  return v === "" ? null : v;
};

const jakartaToday = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());

export interface SiteMemberRow {
  id: string;
  user_id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  /** Sign-in username of the account, if it has one. */
  username: string | null;
  company_name: string | null;
  notes: string | null;
  gender: "male" | "female" | null;
  profession: string | null;
  nickname: string | null;
  birth_year: number | null;
  social_media: string | null;
  telegram: string | null;
  /** Connected through the Telegram button (verified id), not just typed. */
  telegram_verified: boolean;
  /** A profile photo is stored; read it through the member-photo route. */
  has_photo: boolean;
  /**
   * Whether staff may change the account's profile (name, phone, username
   * and the fields above): null yes; "member" the person has signed in and
   * keeps it themselves; "staff" the account is also staff or an owner.
   */
  profile_locked: ProfileLock;
  status: "active" | "inactive";
  joined_on: string;
  /** Long-let units held now or next, plus short-let units (hot desk, rooms) booked for today. */
  units: string[];
  /** The member's group (company) at this site, if any. */
  group: { id: string; name: string } | null;
  /** The membership that matters today: active first, then pending, then the latest. */
  current: {
    id: string;
    code: string;
    plan_name: string | null;
    status: string;
    payment_status: string;
    period: string;
    starts_on: string;
    ends_on: string;
    days_left: number;
  } | null;
  memberships_count: number;
}

const STATUS_RANK: Record<string, number> = { active: 0, pending: 1, expired: 2, cancelled: 3 };

export async function listSiteMembers(siteId: string): Promise<SiteMemberRow[]> {
  await requireSiteAccess(siteId, "site.members.view");
  const admin = createAdminClient();

  const { data: members } = await admin
    .from("site_members")
    .select(`id, user_id, status, company_name, notes, joined_on, group_id, users!site_members_user_id_fkey(name, email, phone_whatsapp, username, ${PROFILE_COLUMNS})`)
    .eq("site_id", siteId);
  const locks = await profileLocks(admin, (members ?? []).map((m) => m.user_id as string));

  const { data: groups } = await admin
    .from("site_member_groups").select("id, name").eq("site_id", siteId);
  const groupName = new Map((groups ?? []).map((g) => [g.id as string, g.name as string]));

  const { data: ms } = await admin
    .from("memberships")
    .select("id, site_member_id, membership_code, status, payment_status, period, starts_on, ends_on, membership_plans(name)")
    .eq("site_id", siteId)
    .not("site_member_id", "is", null);

  // Units held (owner, 3 Dec 2026): long-let units (monthly and up) running
  // or upcoming; short-let units (hourly/daily — hot desk, meeting room) only
  // when booked for today, so the desk knows where to seat the member.
  // Matched by the member's account or by one of their memberships.
  const todayYmd = jakartaToday();
  const dayStart = new Date(`${todayYmd}T00:00:00+07:00`).toISOString();
  const dayEnd = new Date(new Date(`${todayYmd}T00:00:00+07:00`).getTime() + 86400000).toISOString();
  const { data: unitRows } = await admin
    .from("lettable_units").select("id, name, letting_mode").eq("site_id", siteId);
  const unitInfo = new Map((unitRows ?? []).map((u) => [u.id as string, {
    name: u.name as string, short: u.letting_mode === "hourly" || u.letting_mode === "daily",
  }]));
  const { data: held } = unitInfo.size
    ? await admin
        .from("unit_reservations")
        .select("unit_id, user_id, membership_id, starts_at, ends_at")
        .in("unit_id", [...unitInfo.keys()])
        .in("status", ["pending", "confirmed"])
        .gt("ends_at", new Date().toISOString())
        .order("starts_at")
    : { data: [] };
  const memberOfMembership = new Map((ms ?? []).map((m) => [m.id as string, m.site_member_id as string]));
  const memberOfUser = new Map((members ?? []).map((m) => [m.user_id as string, m.id as string]));
  const unitsByMember = new Map<string, Set<string>>();
  for (const r of held ?? []) {
    const u = unitInfo.get(r.unit_id);
    if (!u) continue;
    if (u.short && !(r.starts_at < dayEnd && r.ends_at > dayStart)) continue;
    const who = (r.membership_id && memberOfMembership.get(r.membership_id)) || (r.user_id && memberOfUser.get(r.user_id));
    if (!who) continue;
    if (!unitsByMember.has(who)) unitsByMember.set(who, new Set());
    unitsByMember.get(who)!.add(u.short ? `${u.name} (hari ini)` : u.name);
  }

  const today = jakartaToday();
  const byMember = new Map<string, NonNullable<typeof ms>>();
  for (const m of ms ?? []) {
    const k = m.site_member_id as string;
    if (!byMember.has(k)) byMember.set(k, []);
    byMember.get(k)!.push(m);
  }

  const rows: SiteMemberRow[] = (members ?? []).map((sm) => {
    const u = (Array.isArray(sm.users) ? sm.users[0] : sm.users) as
      ({ name: string | null; email: string | null; phone_whatsapp: string | null; username: string | null } & AccountProfile) | null;
    const list = [...(byMember.get(sm.id) ?? [])].sort((a, b) =>
      (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9) ||
      String(b.ends_on).localeCompare(String(a.ends_on)));
    const c = list[0];
    return {
      id: sm.id,
      user_id: sm.user_id,
      name: u?.name ?? null,
      email: u?.email ?? null,
      phone: u?.phone_whatsapp ?? null,
      username: u?.username ?? null,
      company_name: sm.company_name,
      notes: sm.notes,
      gender: u?.gender ?? null,
      profession: u?.profession ?? null,
      nickname: u?.nickname ?? null,
      birth_year: u?.birth_year ?? null,
      social_media: u?.social_media ?? null,
      telegram: u?.telegram ?? null,
      telegram_verified: !!u?.telegram_id,
      has_photo: !!u?.photo_key,
      profile_locked: locks.get(sm.user_id as string) ?? null,
      units: [...(unitsByMember.get(sm.id) ?? [])].sort((a, b) => a.localeCompare(b, "id", { numeric: true })),
      status: sm.status as "active" | "inactive",
      joined_on: sm.joined_on,
      group: sm.group_id && groupName.has(sm.group_id)
        ? { id: sm.group_id as string, name: groupName.get(sm.group_id)! }
        : null,
      memberships_count: list.length,
      current: c ? {
        id: c.id,
        code: c.membership_code,
        plan_name: (Array.isArray(c.membership_plans) ? c.membership_plans[0] : c.membership_plans as { name: string } | null)?.name ?? null,
        status: c.status,
        payment_status: c.payment_status,
        period: c.period,
        starts_on: c.starts_on,
        ends_on: c.ends_on,
        days_left: Math.round(
          (Date.parse(`${c.ends_on}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000,
        ),
      } : null,
    };
  });

  return rows.sort((a, b) =>
    (a.status === b.status ? 0 : a.status === "active" ? -1 : 1) ||
    (a.name ?? a.email ?? "").localeCompare(b.name ?? b.email ?? "", "id"));
}

/** One member of this site, or null — another site's member is null too. */
export async function getSiteMember(siteId: string, memberId: string): Promise<SiteMemberRow | null> {
  await requireSiteAccess(siteId, "site.members.view");
  if (!looksLikeUuid(memberId)) return null;
  const all = await listSiteMembers(siteId);
  return all.find((m) => m.id === memberId) ?? null;
}

type Admin = ReturnType<typeof createAdminClient>;
type Photo = Exclude<Awaited<ReturnType<typeof readPhoto>>, null | { error: string }>;

/**
 * Fill in an account's profile from what staff typed when adding a member:
 * only fields still blank, and only while staff may edit the account at all
 * (never signed in, not staff or owner). A new account is all blanks.
 * Answers a note for staff when something was left out.
 */
async function fillBlankProfile(admin: Admin, userId: string, patch: Partial<AccountProfile>, photo: Photo | null): Promise<string | null> {
  const wanted = Object.values(patch).some((v) => v !== null && v !== undefined) || !!photo;
  if (!wanted) return null;
  const lock = await profileLock(admin, userId);
  if (lock) return LOCK_NOTE[lock];
  const { data: cur } = await admin.from("users").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
  const acct = (cur ?? {}) as Partial<AccountProfile>;
  const fill: Partial<AccountProfile> = {};
  for (const k of ["nickname", "gender", "profession", "birth_year", "social_media"] as const) {
    if ((acct[k] ?? null) === null && patch[k] != null) (fill as Record<string, unknown>)[k] = patch[k];
  }
  if (!acct.telegram && !acct.telegram_id && patch.telegram) fill.telegram = patch.telegram;
  let newKey: string | null = null;
  if (photo && !acct.photo_key) {
    try { newKey = await storeAccountPhoto(userId, photo); fill.photo_key = newKey; }
    catch { return "Foto gagal diunggah; tambahkan lagi dari profil."; }
  }
  if (!Object.keys(fill).length) return null;
  const { error } = await admin.from("users").update(fill).eq("id", userId);
  if (error) {
    if (newKey) await discardPhoto(newKey);
    return `Data profil tidak tersimpan: ${error.message}`;
  }
  return null;
}

/**
 * Add a member: find the Cosystem user by email, or create one, then assign
 * them to this site.
 *
 * A new account is created without a password and with the email
 * unconfirmed; nothing is sent. The person claims it later through the normal
 * sign-in (password reset or magic link) on that address. Profile fields
 * typed here go onto the account (fillBlankProfile).
 */
export async function addSiteMember(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.members");
    const admin = createAdminClient();

    const name = txt(fd, "name");
    const email = (txt(fd, "email") ?? "").toLowerCase();
    const phone = txt(fd, "phone");
    if (!name) return { error: "Nama member harus diisi." };
    if (!EMAIL.test(email)) return { error: "Email tidak valid — setiap member adalah akun Cosystem dengan email." };

    const joined_on = txt(fd, "joined_on") ?? jakartaToday();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(joined_on)) return { error: "Tanggal bergabung tidak valid." };

    // Username and password (owner, 6 Dec 2026): optional; the password only
    // ever sets a NEW account's — an existing person's sign-in is theirs.
    const username = parseUsername(txt(fd, "username"));
    if (username && typeof username === "object") return { error: username.error };
    const password = String(fd.get("password") ?? "");
    if (password && password.length < 8) return { error: "Password minimal 8 karakter." };
    if (password.length > 72) return { error: "Password maksimal 72 karakter." };
    if (username) {
      const { data: holder } = await admin.from("users").select("email").eq("username", username).maybeSingle();
      if (holder && String(holder.email ?? "").toLowerCase() !== email) return { error: `Username @${username} sudah dipakai akun lain.` };
    }
    const prof = readProfileFields(fd, { telegram: null });
    if ("error" in prof) return { error: prof.error };
    const photo = await readPhoto(fd.get("photo"));
    if (photo && "error" in photo) return { error: photo.error };

    const who = await findOrCreateMemberUser(admin, { name, email, phone, password: password || null });
    if ("error" in who) return { error: who.error };
    const { userId, created } = who;

    const { data: sm, error } = await admin
      .from("site_members")
      .insert({
        site_id: siteId,
        user_id: userId,
        company_name: txt(fd, "company_name"),
        notes: txt(fd, "notes"),
        joined_on,
        added_by: access.actor.userId,
      })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") return { error: "Orang ini sudah menjadi member di site ini." };
      return { error: error.message };
    }

    const notes: string[] = [];
    if (username) {
      const u = await claimUsername(admin, userId, username);
      if (!u.ok) notes.push(`Username tidak dipasang: ${u.error}`);
    }
    if (password && !created) notes.push("Email ini sudah punya akun: password-nya tidak diubah.");
    const profileNote = await fillBlankProfile(admin, userId, prof.patch, photo);
    if (profileNote) notes.push(profileNote);

    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, id: sm.id as string, created, note: notes.join(" ") || null };
  });
}

/**
 * Edit a member. The site's own fields (status, company billed, joined on,
 * group, notes) always; the account's profile (name, phone, username and
 * the profile fields, photo) only while staff may edit the account
 * (account-profile.ts) — otherwise it is left as it is and staff get a note
 * that says only that the profile is not theirs to change.
 */
export async function updateSiteMember(siteId: string, memberId: string, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.members");
    if (!looksLikeUuid(memberId)) return { error: "Not found." };
    const admin = createAdminClient();

    const { data: sm } = await admin
      .from("site_members").select("id, user_id, group_id").eq("id", memberId).eq("site_id", siteId).maybeSingle();
    if (!sm) return { error: "Not found." };
    const userId = sm.user_id as string;

    // ── the site's own fields ─────────────────────────────────────────────
    const status = txt(fd, "status") ?? "active";
    if (!["active", "inactive"].includes(status)) return { error: "Status tidak dikenal." };
    const joined_on = txt(fd, "joined_on");
    if (joined_on && !/^\d{4}-\d{2}-\d{2}$/.test(joined_on)) return { error: "Tanggal bergabung tidak valid." };

    // Group (member-group-actions, 20261201220000): only when the form sends
    // the field. Empty takes the member out; otherwise an active group of
    // THIS site — another site's group is not-found.
    let groupPatch: { group_id: string | null } | Record<string, never> = {};
    if (fd.has("group_id")) {
      const gid = txt(fd, "group_id");
      if (gid) {
        if (!looksLikeUuid(gid)) return { error: "Not found." };
        const { data: g } = await admin
          .from("site_member_groups").select("id, status").eq("id", gid).eq("site_id", siteId).maybeSingle();
        if (!g) return { error: "Not found." };
        if (g.status !== "active" && sm.group_id !== gid) return { error: "Team itu diarsipkan." };
      }
      groupPatch = { group_id: gid };
    }

    // ── the account's profile: read and validate everything first ────────
    const { data: acctRow } = await admin.from("users")
      .select(`name, phone_whatsapp, username, ${PROFILE_COLUMNS}`).eq("id", userId).maybeSingle();
    const acct = (acctRow ?? {}) as { name: string | null; phone_whatsapp: string | null; username: string | null } & AccountProfile;
    const prof = readProfileFields(fd, { telegram: acct.telegram ?? null });
    if ("error" in prof) return { error: prof.error };
    const patch: Record<string, unknown> = { ...prof.patch };
    const name = txt(fd, "name");
    if (name) patch.name = name;
    if (fd.has("phone")) patch.phone_whatsapp = txt(fd, "phone");
    const changed = changedKeys(patch, acct as unknown as Record<string, unknown>);
    let username: string | null | undefined;
    if (fd.has("username")) {
      const un = parseUsername(txt(fd, "username"));
      if (un && typeof un === "object") return { error: un.error };
      if (un !== (acct.username ?? null)) username = un;
    }
    const photo = await readPhoto(fd.get("photo"));
    if (photo && "error" in photo) return { error: photo.error };
    const removePhoto = txt(fd, "remove_photo") === "1" && !!acct.photo_key;
    const wantsProfile = changed.length > 0 || username !== undefined || !!photo || removePhoto;

    let note: string | null = null;
    const lock = wantsProfile ? await profileLock(admin, userId) : null;
    if (lock) note = LOCK_NOTE[lock];
    if (wantsProfile && !lock && username) {
      const { data: holder } = await admin.from("users").select("id").eq("username", username).neq("id", userId).limit(1);
      if (holder?.length) return { error: `Username @${username} sudah dipakai akun lain.` };
    }

    // ── write ─────────────────────────────────────────────────────────────
    const { error } = await admin
      .from("site_members")
      .update({
        status,
        company_name: txt(fd, "company_name"),
        notes: txt(fd, "notes"),
        ...(joined_on ? { joined_on } : {}),
        ...groupPatch,
      })
      .eq("id", memberId)
      .eq("site_id", siteId);
    if (error) return { error: error.message };

    if (wantsProfile && !lock) {
      if (username !== undefined) {
        if (username) {
          const u = await claimUsername(admin, userId, username, true);
          if (!u.ok) return { error: u.error };
        } else {
          await admin.from("users").update({ username: null }).eq("id", userId);
        }
      }
      const update: Record<string, unknown> = Object.fromEntries(changed.map((k) => [k, patch[k]]));
      let newPhotoKey: string | null = null;
      if (photo) {
        try { newPhotoKey = await storeAccountPhoto(userId, photo); }
        catch { return { error: "Foto gagal diunggah. Coba lagi." }; }
        update.photo_key = newPhotoKey;
      } else if (removePhoto) {
        update.photo_key = null;
      }
      if (Object.keys(update).length) {
        const { error: ue } = await admin.from("users").update(update).eq("id", userId);
        if (ue) {
          if (newPhotoKey) await discardPhoto(newPhotoKey);
          return { error: ue.message };
        }
        // The replaced photo, unless an application or an old row still points at it.
        if ("photo_key" in update && acct.photo_key) await discardPhotoIfUnused(admin, acct.photo_key);
      }
    }

    revalidatePath(`/site/${siteId}/members`);
    revalidatePath(`/site/${siteId}/members/${memberId}`);
    return { success: true as const, note };
  });
}

// ─── Plans ──────────────────────────────────────────────────────────────────

const num = (fd: FormData, k: string, dflt = 0) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  if (v === "") return dflt;
  const n = Number(v.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : dflt;
};
const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";

/**
 * A plan this caller may change: this site's own, or — for someone whose
 * catalog permission is global — a plan sold at every site.
 */
async function editablePlan(siteId: string, planId: string) {
  const access = await requireSiteAccess(siteId, "site.catalog");
  if (!looksLikeUuid(planId)) return null;
  const admin = createAdminClient();
  const { data: plan } = await admin.from("membership_plans").select("id, site_id").eq("id", planId).maybeSingle();
  if (!plan) return null;
  if (plan.site_id === siteId) return plan;
  if (plan.site_id === null && access.actor.global.includes("site.catalog")) return plan;
  return null;
}

/**
 * Edit a plan. Memberships already sold keep the entitlements they were sold
 * with (copied at purchase), so this changes what is sold from now on only.
 */
export async function updatePlan(siteId: string, planId: string, fd: FormData) {
  return siteGuard(async () => {
    const plan = await editablePlan(siteId, planId);
    if (!plan) return { error: "Not found." };

    const name = txt(fd, "name");
    if (!name) return { error: "Nama paket harus diisi." };
    const period = (fd.get("period") as string) ?? "monthly";
    if (!isMembershipPeriod(period)) return { error: "Periode tidak dikenal." };
    const price = num(fd, "price", -1);
    if (price < 0) return { error: "Harga harus diisi dan tidak boleh negatif." };
    const discount = num(fd, "discount_pct");
    if (discount < 0 || discount > 100) return { error: "Diskon harus antara 0 dan 100." };
    const passes = Math.trunc(num(fd, "day_passes_per_month"));
    const hours = num(fd, "meeting_room_hours_per_month");
    if (passes < 0 || hours < 0) return { error: "Kuota tidak boleh negatif." };

    const admin = createAdminClient();
    const { error } = await admin.from("membership_plans").update({
      name,
      price,
      period,
      day_passes_per_month: passes,
      meeting_room_hours_per_month: hours,
      hot_desk_included: bool(fd, "hot_desk_included"),
      discount_pct: discount,
      mail_handling: bool(fd, "mail_handling"),
      address_use: bool(fd, "address_use"),
      cost_price: Math.max(0, Math.round(num(fd, "cost_price"))),
      notes: txt(fd, "notes"),
    }).eq("id", plan.id);
    if (error) return { error: error.message };

    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const };
  });
}

/**
 * Retire a plan (no longer sold) or bring it back. Never deleted: memberships
 * point at it, and a deleted plan would leave them unnamed.
 */
export async function setPlanStatus(siteId: string, planId: string, status: string) {
  return siteGuard(async () => {
    // Access first: a caller without it gets not-found, never a validation hint.
    const plan = await editablePlan(siteId, planId);
    if (!plan) return { error: "Not found." };
    if (!["active", "retired"].includes(status)) return { error: "Status tidak dikenal." };
    const admin = createAdminClient();
    const { error } = await admin.from("membership_plans").update({ status }).eq("id", plan.id);
    if (error) return { error: error.message };
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const };
  });
}
