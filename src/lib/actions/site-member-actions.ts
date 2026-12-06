"use server";

import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { claimUsername, findOrCreateMemberUser } from "@/lib/coworking/member-user";
import { parseUsername } from "@/lib/auth/username";
import { parseBirthYear, parseTelegram } from "@/lib/coworking/member-forms";
import { discardPhoto, readPhoto, storePhoto } from "@/lib/coworking/member-photos";

/**
 * Site members: a Cosystem user who is a member of one site
 * (site_members, 20261201210000).
 *
 * The person — name, email, phone — is the public.users row, one per person
 * across every site. What this site knows about them (company billed, notes,
 * active or not) is the site_members row. Memberships, the plans they buy,
 * point at the site member.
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

const gender = (fd: FormData) => {
  const g = txt(fd, "gender");
  return g === "male" || g === "female" ? g : null;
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
    .select("id, user_id, status, company_name, notes, gender, profession, nickname, birth_year, social_media, telegram, telegram_id, photo_key, joined_on, group_id, users!site_members_user_id_fkey(name, email, phone_whatsapp, username)")
    .eq("site_id", siteId);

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
      { name: string | null; email: string | null; phone_whatsapp: string | null; username: string | null } | null;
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
      gender: (sm.gender as "male" | "female" | null) ?? null,
      profession: sm.profession ?? null,
      nickname: sm.nickname ?? null,
      birth_year: sm.birth_year ?? null,
      social_media: sm.social_media ?? null,
      telegram: sm.telegram ?? null,
      telegram_verified: !!sm.telegram_id,
      has_photo: !!sm.photo_key,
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

/**
 * Whether the person behind a user id is ONLY a member — no staff role, no
 * site staff seat, no owner account. Site staff may correct a member's name
 * and phone; they may not rename a colleague or an owner by making them a
 * member first.
 */
async function isPlainMember(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const [staff, siteStaff, owner] = await Promise.all([
    admin.from("staff_roles").select("user_id").eq("user_id", userId).limit(1),
    admin.from("site_staff").select("user_id").eq("user_id", userId).limit(1),
    admin.from("owners").select("id").eq("user_id", userId).limit(1),
  ]);
  return !(staff.data?.length || siteStaff.data?.length || owner.data?.length);
}

/**
 * Add a member: find the Cosystem user by email, or create one, then assign
 * them to this site.
 *
 * A new account is created without a password and with the email
 * unconfirmed; nothing is sent. The person claims it later through the normal
 * sign-in (password reset or magic link) on that address.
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
    const photo = await readPhoto(fd.get("photo"));
    if (photo && "error" in photo) return { error: photo.error };

    const who = await findOrCreateMemberUser(admin, { name, email, phone, password: password || null });
    if ("error" in who) return { error: who.error };
    const { userId, created } = who;
    const notes: string[] = [];
    if (username) {
      const u = await claimUsername(admin, userId, username);
      if (!u.ok) notes.push(`Username tidak dipasang: ${u.error}`);
    }
    if (password && !created) notes.push("Email ini sudah punya akun: password-nya tidak diubah.");
    let photoKey: string | null = null;
    if (photo) {
      try { photoKey = await storePhoto(siteId, photo); }
      catch { notes.push("Foto gagal diunggah; tambahkan lagi dari profil."); }
    }

    const { data: sm, error } = await admin
      .from("site_members")
      .insert({
        site_id: siteId,
        user_id: userId,
        company_name: txt(fd, "company_name"),
        notes: txt(fd, "notes"),
        gender: gender(fd),
        profession: txt(fd, "profession"),
        photo_key: photoKey,
        joined_on,
        added_by: access.actor.userId,
      })
      .select("id")
      .single();

    if (error) {
      if (photoKey) await discardPhoto(photoKey);
      if (error.code === "23505") return { error: "Orang ini sudah menjadi member di site ini." };
      return { error: error.message };
    }

    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, id: sm.id as string, created, note: notes.join(" ") || null };
  });
}

export async function updateSiteMember(siteId: string, memberId: string, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.members");
    if (!looksLikeUuid(memberId)) return { error: "Not found." };
    const admin = createAdminClient();

    const { data: sm } = await admin
      .from("site_members").select("id, user_id, photo_key, telegram").eq("id", memberId).eq("site_id", siteId).maybeSingle();
    if (!sm) return { error: "Not found." };

    // Nickname, birth year, social media (20261208090000): only when sent.
    const extra: Record<string, string | number | null> = {};
    if (fd.has("nickname")) extra.nickname = txt(fd, "nickname")?.slice(0, 100) ?? null;
    if (fd.has("social_media")) extra.social_media = txt(fd, "social_media")?.slice(0, 200) ?? null;
    if (fd.has("telegram")) {
      const tg = parseTelegram(txt(fd, "telegram"));
      if (tg && typeof tg === "object") return { error: tg.error };
      extra.telegram = tg;
      // Staff typing a different username breaks the verified link to the old account.
      if (tg !== sm.telegram) extra.telegram_id = null;
    }
    if (fd.has("birth_year")) {
      const by = parseBirthYear(txt(fd, "birth_year"), Number(jakartaToday().slice(0, 4)));
      if (by && typeof by === "object") return { error: by.error };
      extra.birth_year = by;
    }
    // A new photo replaces the old one; "remove_photo" clears it.
    const photo = await readPhoto(fd.get("photo"));
    if (photo && "error" in photo) return { error: photo.error };
    let newPhotoKey: string | null = null;
    if (photo) {
      try { newPhotoKey = await storePhoto(siteId, photo); }
      catch { return { error: "Foto gagal diunggah. Coba lagi." }; }
      extra.photo_key = newPhotoKey;
    } else if (txt(fd, "remove_photo") === "1") {
      extra.photo_key = null;
    }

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
        const { data: cur } = await admin.from("site_members").select("group_id").eq("id", memberId).maybeSingle();
        if (g.status !== "active" && cur?.group_id !== gid) return { error: "Team itu diarsipkan." };
      }
      groupPatch = { group_id: gid };
    }

    const { error } = await admin
      .from("site_members")
      .update({
        status,
        company_name: txt(fd, "company_name"),
        notes: txt(fd, "notes"),
        gender: gender(fd),
        profession: txt(fd, "profession"),
        ...(joined_on ? { joined_on } : {}),
        ...groupPatch,
        ...extra,
      })
      .eq("id", memberId)
      .eq("site_id", siteId);
    if (error) {
      if (newPhotoKey) await discardPhoto(newPhotoKey);
      return { error: error.message };
    }
    // The replaced photo is no longer this member's. An application that
    // brought it keeps its own pointer, so only a key no row uses is removed.
    if ("photo_key" in extra && sm.photo_key && sm.photo_key !== extra.photo_key) {
      const { count } = await admin.from("site_member_applications")
        .select("id", { count: "exact", head: true }).eq("photo_key", sm.photo_key);
      if (!count) await discardPhoto(sm.photo_key as string);
    }

    // Name and phone belong to the person. Only a plain member's may be
    // corrected from here; email is their sign-in and is never changed here.
    let note: string | null = null;
    const name = txt(fd, "name");
    const phone = txt(fd, "phone");
    if (name !== null || fd.has("phone")) {
      if (await isPlainMember(sm.user_id as string)) {
        const patch: Record<string, string | null> = { phone_whatsapp: phone };
        if (name) patch.name = name;
        await admin.from("users").update(patch).eq("id", sm.user_id);
      } else {
        note = "Nama dan telepon tidak diubah: akun ini juga staf atau pemilik, profilnya diatur di tempat lain.";
      }
    }
    // Username (owner, 6 Dec 2026): like name and phone, only a plain
    // member's, and only to one nobody else has.
    if (fd.has("username")) {
      const un = parseUsername(txt(fd, "username"));
      if (un && typeof un === "object") return { error: un.error };
      const { data: cur } = await admin.from("users").select("username").eq("id", sm.user_id).maybeSingle();
      if ((cur?.username ?? null) !== un) {
        if (!(await isPlainMember(sm.user_id as string))) {
          note = [note, "Username tidak diubah: akun ini juga staf atau pemilik."].filter(Boolean).join(" ");
        } else if (un) {
          const u = await claimUsername(admin, sm.user_id as string, un, true);
          if (!u.ok) return { error: u.error };
        } else {
          await admin.from("users").update({ username: null }).eq("id", sm.user_id);
        }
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
    if (!["monthly", "yearly"].includes(period)) return { error: "Periode tidak dikenal." };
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
