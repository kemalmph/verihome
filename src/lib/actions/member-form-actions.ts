"use server";

import { readSiteHouseRules } from "@/lib/coworking/house-rules-read";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { claimUsername, findOrCreateMemberUser } from "@/lib/coworking/member-user";
import bcrypt from "bcryptjs";
import { parseFields, readAnswers, type Answer, type FormField } from "@/lib/coworking/member-forms";
import {
  PROFILE_COLUMNS, parseBirthYear, parseGender, parseTelegram, parseUsername, readPhoto, type AccountProfile,
} from "@/lib/coworking/member-fields";
import { discardPhoto, storePhoto } from "@/lib/coworking/member-photos";
import { verifyTelegramLogin } from "@/lib/telegram/login";

/**
 * Member signup forms (20261207090000, owner 5 Dec 2026).
 *
 * A site publishes a form (/daftar/<token>); a person fills in their own data;
 * it lands in this site's database as an application; staff accept it — the
 * account is found or created by email and becomes a site member — or reject
 * it.
 *
 *   listMemberForms, listApplications, memberApplications   site.members.view
 *   createMemberForm, updateMemberForm, approveApplication,
 *   rejectApplication                                       site.members
 *   submitMemberApplication                                 public, by token
 *
 * Ids from the client are looked up with the site: another site's form or
 * application is not-found.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const txt = (fd: FormData, k: string, max = 500) => {
  const v = ((fd.get(k) as string) ?? "").trim().slice(0, max);
  return v === "" ? null : v;
};
const jakartaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export interface MemberFormRow {
  id: string;
  title: string;
  intro: string | null;
  public_token: string;
  status: "open" | "closed";
  fields: FormField[];
  pending: number;
  total: number;
  created_at: string;
}

export interface ApplicationRow {
  id: string;
  form_id: string;
  form_title: string;
  name: string;
  email: string;
  phone: string | null;
  company_name: string | null;
  gender: "male" | "female" | null;
  profession: string | null;
  nickname: string | null;
  birth_year: number | null;
  group_id: string | null;
  group_name: string | null;
  social_media: string | null;
  telegram: string | null;
  /** The sign-in username they chose (the password is never shown, only its hash is kept). */
  username: string | null;
  /** Connected through the Telegram button: the id was checked with the bot token. */
  telegram_verified: boolean;
  /** A photo was sent; it is read through the member-photo route. */
  has_photo: boolean;
  answers: Answer[];
  status: "pending" | "approved" | "rejected";
  site_member_id: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export async function listMemberForms(siteId: string): Promise<MemberFormRow[]> {
  await requireSiteAccess(siteId, "site.members.view");
  const admin = createAdminClient();
  const [{ data: forms }, { data: apps }] = await Promise.all([
    admin.from("site_member_forms").select("id, title, intro, public_token, status, fields, created_at")
      .eq("site_id", siteId).order("created_at"),
    admin.from("site_member_applications").select("form_id, status").eq("site_id", siteId),
  ]);
  return (forms ?? []).map((f) => ({
    ...(f as Omit<MemberFormRow, "pending" | "total">),
    fields: (f.fields ?? []) as FormField[],
    pending: (apps ?? []).filter((a) => a.form_id === f.id && a.status === "pending").length,
    total: (apps ?? []).filter((a) => a.form_id === f.id).length,
  }));
}

const APP_COLS = "id, form_id, name, email, phone, company_name, gender, profession, nickname, birth_year, group_id, social_media, telegram, telegram_id, photo_key, username, answers, status, site_member_id, review_note, reviewed_at, created_at, site_member_forms(title), site_member_groups(name)";
function appRow(a: Record<string, unknown>): ApplicationRow {
  const one = <T,>(v: unknown) => (Array.isArray(v) ? v[0] : v) as T | null;
  const f = one<{ title: string }>(a.site_member_forms);
  const g = one<{ name: string }>(a.site_member_groups);
  const { photo_key, telegram_id, site_member_forms: _f, site_member_groups: _g, ...rest } = a;
  void _f; void _g;
  return {
    ...(rest as unknown as ApplicationRow), answers: (a.answers ?? []) as Answer[], form_title: f?.title ?? "Formulir",
    group_name: g?.name ?? null, has_photo: !!photo_key, telegram_verified: !!telegram_id,
  };
}

/**
 * How many applications wait for a decision, for the notice on the site
 * dashboard and Front office (owner, 9 Dec 2026). Zero, not an error, for a
 * viewer without site.members.view: the notice is simply not drawn for them.
 */
export async function countPendingApplications(siteId: string): Promise<number> {
  try {
    await requireSiteAccess(siteId, "site.members.view");
  } catch {
    return 0;
  }
  const { count } = await createAdminClient().from("site_member_applications")
    .select("id", { count: "exact", head: true })
    .eq("site_id", siteId).eq("status", "pending");
  return count ?? 0;
}

/** Waiting first, then the latest decided ones. */
export async function listApplications(siteId: string): Promise<ApplicationRow[]> {
  await requireSiteAccess(siteId, "site.members.view");
  const admin = createAdminClient();
  const [{ data: pending }, { data: decided }] = await Promise.all([
    admin.from("site_member_applications").select(APP_COLS)
      .eq("site_id", siteId).eq("status", "pending").order("created_at"),
    admin.from("site_member_applications").select(APP_COLS)
      .eq("site_id", siteId).neq("status", "pending").order("reviewed_at", { ascending: false }).limit(50),
  ]);
  return [...(pending ?? []), ...(decided ?? [])].map(appRow);
}

/**
 * The applications waiting for a decision, oldest first — what the front
 * office's QR desk polls while a walk-in fills the form on their phone.
 * Only what the desk shows; the full row stays on Member → Formulir.
 */
export async function listPendingApplications(siteId: string): Promise<PendingApplication[]> {
  await requireSiteAccess(siteId, "site.members.view");
  const { data } = await createAdminClient().from("site_member_applications")
    .select("id, name, email, phone, created_at, group_id, site_member_forms(title), site_member_groups(name)")
    .eq("site_id", siteId).eq("status", "pending").order("created_at").limit(50);
  const one = <T,>(v: unknown) => (Array.isArray(v) ? v[0] : v) as T | null;
  return (data ?? []).map((a) => ({
    id: a.id as string, name: a.name as string, email: a.email as string, phone: (a.phone as string | null) ?? null,
    created_at: a.created_at as string,
    form_title: one<{ title: string }>(a.site_member_forms)?.title ?? "Formulir",
    group_name: one<{ name: string }>(a.site_member_groups)?.name ?? null,
  }));
}

export interface PendingApplication {
  id: string; name: string; email: string; phone: string | null; created_at: string;
  form_title: string; group_name: string | null;
}

/** What a member sent through the site's forms (their accepted applications). */
export async function memberApplications(siteId: string, memberId: string): Promise<ApplicationRow[]> {
  await requireSiteAccess(siteId, "site.members.view");
  if (!looksLikeUuid(memberId)) return [];
  const { data } = await createAdminClient().from("site_member_applications").select(APP_COLS)
    .eq("site_id", siteId).eq("site_member_id", memberId).eq("status", "approved")
    .order("created_at", { ascending: false });
  return (data ?? []).map(appRow);
}

function formFields(fd: FormData) {
  const title = txt(fd, "title", 200);
  if (!title) return { error: "Judul formulir harus diisi." } as const;
  const parsed = parseFields(fd.get("fields") ?? "[]");
  if ("error" in parsed) return { error: parsed.error } as const;
  return { values: { title, intro: txt(fd, "intro", 2000), fields: parsed.fields } } as const;
}

export async function createMemberForm(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.members");
    const f = formFields(fd);
    if ("error" in f) return { error: f.error };
    const { data, error } = await createAdminClient().from("site_member_forms").insert({
      site_id: siteId, created_by: access.actor.userId, ...f.values,
      public_token: randomBytes(18).toString("base64url"),
    }).select("id, public_token").single();
    if (error) return { error: error.message };
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, id: data.id as string, token: data.public_token as string };
  });
}

export async function updateMemberForm(siteId: string, formId: string, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.members");
    if (!looksLikeUuid(formId)) return { error: "Not found." };
    const f = formFields(fd);
    if ("error" in f) return { error: f.error };
    const status = txt(fd, "status") ?? "open";
    if (status !== "open" && status !== "closed") return { error: "Status tidak dikenal." };
    const { data, error } = await createAdminClient().from("site_member_forms")
      .update({ ...f.values, status }).eq("id", formId).eq("site_id", siteId).select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "Not found." };
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const };
  });
}

/**
 * Accept: the account (found or created by email) becomes a member of this
 * site, or — when they already are — the application is linked to that
 * member. Either way, what the form carries fills only what is blank, on the
 * site_members row (company, group) and on the account (the profile).
 * Nothing a person already has is overwritten by what someone typed into a
 * public form.
 */
export async function approveApplication(siteId: string, applicationId: string) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.members");
    if (!looksLikeUuid(applicationId)) return { error: "Not found." };
    const admin = createAdminClient();
    const { data: app } = await admin.from("site_member_applications").select("*")
      .eq("id", applicationId).eq("site_id", siteId).maybeSingle();
    if (!app) return { error: "Not found." };
    if (app.status !== "pending") return { error: "Pendaftaran ini sudah diproses." };

    const who = await findOrCreateMemberUser(admin, {
      name: app.name, email: app.email, phone: app.phone, passwordHash: app.password_hash,
    });
    if ("error" in who) return { error: who.error };
    // The username they chose, if their account has none and it is still free.
    let usernameNote: string | null = null;
    if (app.username) {
      const u = await claimUsername(admin, who.userId, app.username as string);
      if (!u.ok) usernameNote = `Username tidak dipasang: ${u.error}`;
    }
    const passwordNote = app.password_hash && !who.created
      ? "Email ini sudah punya akun Cosystem: password lamanya tetap berlaku." : null;

    // The group they chose, if it still takes members (FK keeps it on this site).
    let groupId: string | null = null;
    if (app.group_id) {
      const { data: g } = await admin.from("site_member_groups").select("id, status")
        .eq("id", app.group_id).eq("site_id", siteId).maybeSingle();
      if (g?.status === "active") groupId = g.id as string;
    }
    const { data: existing } = await admin.from("site_members")
      .select("id, company_name, group_id")
      .eq("site_id", siteId).eq("user_id", who.userId).maybeSingle();
    let memberId: string;
    let already = false;
    if (existing) {
      memberId = existing.id as string;
      already = true;
      const patch: Record<string, string> = {};
      if (!existing.company_name && app.company_name) patch.company_name = app.company_name;
      if (!existing.group_id && groupId) patch.group_id = groupId;
      if (Object.keys(patch).length) await admin.from("site_members").update(patch).eq("id", memberId);
    } else {
      const { data: sm, error } = await admin.from("site_members").insert({
        site_id: siteId, user_id: who.userId,
        company_name: app.company_name, group_id: groupId,
        joined_on: jakartaToday(), added_by: access.actor.userId,
        notes: "Mendaftar lewat formulir.",
      }).select("id").single();
      if (error) {
        if (error.code !== "23505") return { error: error.message };
        // Accepted at the same moment by someone else: use that row.
        const { data: again } = await admin.from("site_members").select("id")
          .eq("site_id", siteId).eq("user_id", who.userId).single();
        memberId = again!.id as string;
        already = true;
      } else {
        memberId = sm.id as string;
      }
    }

    // The profile is the account's (20261216090000). A public form can be
    // sent with anybody's email, so what it carries only ever fills what the
    // account has blank — at every site, whoever approves, whether or not
    // the person has signed in. Telegram travels as a pair, and only into an
    // account with no Telegram at all: a verified id from a form must never
    // redirect someone's statements to another chat.
    {
      const { data: cur } = await admin.from("users").select(PROFILE_COLUMNS).eq("id", who.userId).maybeSingle();
      const acct = (cur ?? {}) as Partial<AccountProfile>;
      const fill: Record<string, string | number> = {};
      for (const k of ["gender", "profession", "nickname", "birth_year", "social_media", "photo_key"] as const) {
        if (acct[k] == null && app[k] != null) fill[k] = app[k];
      }
      if (!acct.telegram && !acct.telegram_id && (app.telegram || app.telegram_id)) {
        if (app.telegram) fill.telegram = app.telegram;
        if (app.telegram_id) fill.telegram_id = app.telegram_id;
      }
      if (Object.keys(fill).length) {
        const { error: pe } = await admin.from("users").update(fill).eq("id", who.userId);
        if (pe) return { error: pe.message };
      }
    }

    const { data: done, error: ue } = await admin.from("site_member_applications").update({
      status: "approved", site_member_id: memberId, password_hash: null,
      reviewed_by: access.actor.userId, reviewed_at: new Date().toISOString(),
    }).eq("id", applicationId).eq("status", "pending").select("id");
    if (ue) return { error: ue.message };
    if (!done?.length) return { error: "Pendaftaran ini sudah diproses." };
    revalidatePath(`/site/${siteId}/members`);
    return {
      success: true as const, member_id: memberId, already, created_account: who.created,
      note: [usernameNote, passwordNote].filter(Boolean).join(" ") || null,
    };
  });
}

export async function rejectApplication(siteId: string, applicationId: string, note: string | null) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.members");
    if (!looksLikeUuid(applicationId)) return { error: "Not found." };
    const admin = createAdminClient();
    const { data: app } = await admin.from("site_member_applications").select("id, status")
      .eq("id", applicationId).eq("site_id", siteId).maybeSingle();
    if (!app) return { error: "Not found." };
    if (app.status !== "pending") return { error: "Pendaftaran ini sudah diproses." };
    const { error } = await admin.from("site_member_applications").update({
      status: "rejected", password_hash: null, review_note: (note ?? "").trim().slice(0, 500) || null,
      reviewed_by: access.actor.userId, reviewed_at: new Date().toISOString(),
    }).eq("id", applicationId).eq("status", "pending");
    if (error) return { error: error.message };
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const };
  });
}

// ─── Public ─────────────────────────────────────────────────────────────────

/** An open form by its public token, with its site's name; null otherwise. */
export async function publicMemberForm(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const admin = createAdminClient();
  const { data: f } = await admin.from("site_member_forms")
    .select("id, site_id, title, intro, status, fields, sites(name, address, status, logo_key, header_key, hero_key)")
    .eq("public_token", token).maybeSingle();
  if (!f) return null;
  const site = (Array.isArray(f.sites) ? f.sites[0] : f.sites) as
    { name: string; address: string | null; status: string; logo_key: string | null; header_key: string | null; hero_key: string | null } | null;
  if (!site) return null;
  return {
    title: f.title as string, intro: f.intro as string | null,
    open: f.status === "open" && site.status !== "closed",
    fields: (f.fields ?? []) as FormField[],
    site: { name: site.name, address: site.address, hasLogo: !!site.logo_key, hasHeader: !!site.header_key, hasHero: !!site.hero_key },
    groups: await signupGroups(f.site_id as string),
    // The site's house rules ("Peraturan"), shown above the form (owner, 6 Dec 2026).
    rules: await readSiteHouseRules(f.site_id as string),
  };
}

/**
 * The site's active groups, for the form's group dropdown (owner, 6 Dec
 * 2026). Name only: who the group's contact is, or what it is billed as,
 * stays with staff.
 */
async function signupGroups(siteId: string): Promise<{ id: string; name: string }[]> {
  const { data } = await createAdminClient().from("site_member_groups")
    .select("id, name").eq("site_id", siteId).eq("status", "active").order("name");
  return (data ?? []).map((g) => ({ id: g.id as string, name: g.name as string }));
}

const PER_HOUR = 60;

/**
 * Anyone with the link may send the form. Nothing they send becomes a member
 * until staff accept it; a hidden field catches simple bots, and one form
 * takes at most PER_HOUR submissions an hour.
 */
export async function submitMemberApplication(token: string, fd: FormData) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(token))) return { error: "Formulir tidak ditemukan." };
  const admin = createAdminClient();
  const { data: form } = await admin.from("site_member_forms")
    .select("id, site_id, status, fields, sites(status)").eq("public_token", token).maybeSingle();
  const siteStatus = form && (Array.isArray(form.sites) ? form.sites[0] : form.sites) as { status: string } | null;
  if (!form) return { error: "Formulir tidak ditemukan." };
  if (form.status !== "open" || siteStatus?.status === "closed") return { error: "Formulir ini sudah ditutup." };

  // Honeypot: people do not see it, scripts fill it. Answer as if accepted.
  if (txt(fd, "website")) return { success: true as const };

  const name = txt(fd, "name", 200);
  const email = (txt(fd, "email", 320) ?? "").toLowerCase();
  if (!name) return { error: "Nama harus diisi." };
  if (!EMAIL.test(email)) return { error: "Email tidak valid." };
  const phone = txt(fd, "phone", 40);
  if (phone && !/^[+\d][\d\s-]{6,}$/.test(phone)) return { error: "Nomor WhatsApp tidak valid." };
  const gender = parseGender(txt(fd, "gender"));
  const nickname = txt(fd, "nickname", 100);
  if (!nickname) return { error: "Nama panggilan harus diisi." };
  const by = parseBirthYear(txt(fd, "birth_year", 4), Number(jakartaToday().slice(0, 4)));
  if (by === null) return { error: "Tahun lahir harus diisi." };
  if (typeof by === "object") return { error: by.error };
  const groupId = txt(fd, "group_id", 40);
  if (groupId) {
    const groups = await signupGroups(form.site_id as string);
    if (!groups.some((x) => x.id === groupId)) return { error: "Team tidak dikenal. Pilih dari daftar." };
  }
  // Telegram: a connection from the button (checked here with the bot
  // token) wins over a typed username.
  let telegram: string | null = null;
  let telegramId: number | null = null;
  const tgAuth = txt(fd, "telegram_auth", 4000);
  if (tgAuth) {
    const v = verifyTelegramLogin(tgAuth);
    if ("error" in v) return { error: v.error };
    telegram = v.username; telegramId = v.id;
  } else {
    const typed = parseTelegram(txt(fd, "telegram", 100));
    if (typed && typeof typed === "object") return { error: typed.error };
    telegram = typed;
  }
  // Username and password for signing in (owner, 6 Dec 2026). The password
  // is hashed here and only the hash is kept, until approval hands it to
  // the auth service.
  const username = parseUsername(txt(fd, "username", 40));
  if (!username) return { error: "Username harus diisi." };
  if (typeof username === "object") return { error: username.error };
  const password = String(fd.get("password") ?? "");
  if (password.length < 8) return { error: "Password minimal 8 karakter." };
  if (password.length > 72) return { error: "Password maksimal 72 karakter." };
  if (fd.has("password_confirm") && String(fd.get("password_confirm")) !== password) {
    return { error: "Konfirmasi password tidak sama." };
  }
  {
    const { data: owner } = await admin.from("users").select("email").eq("username", username).maybeSingle();
    if (owner && String(owner.email ?? "").toLowerCase() !== email) {
      return { error: `Username @${username} sudah dipakai. Pilih yang lain.` };
    }
  }
  const photo = await readPhoto(fd.get("photo"));
  if (photo && "error" in photo) return { error: photo.error };
  const read = readAnswers((form.fields ?? []) as FormField[], (k) => (fd.get(k) as string | null) ?? null);
  if ("error" in read) return { error: read.error };

  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from("site_member_applications").select("id", { count: "exact", head: true })
    .eq("form_id", form.id).gte("created_at", since);
  if ((count ?? 0) >= PER_HOUR) return { error: "Terlalu banyak pendaftaran saat ini. Coba lagi nanti." };

  // Stored before the row that points at it; thrown away if the row fails.
  let photoKey: string | null = null;
  if (photo) {
    try { photoKey = await storePhoto(form.site_id as string, photo); }
    catch { return { error: "Foto gagal diunggah. Coba lagi, atau kirim tanpa foto." }; }
  }

  const { error } = await admin.from("site_member_applications").insert({
    site_id: form.site_id, form_id: form.id,
    name, email, phone,
    company_name: txt(fd, "company_name", 200), gender, profession: txt(fd, "profession", 200),
    nickname, birth_year: by, group_id: groupId, social_media: txt(fd, "social_media", 200), telegram, telegram_id: telegramId, photo_key: photoKey,
    username, password_hash: await bcrypt.hash(password, 10),
    answers: read.answers,
  });
  if (error) {
    if (photoKey) await discardPhoto(photoKey);
    if (error.code === "23505") return { error: "Pendaftaran dengan email ini sudah kami terima dan sedang ditinjau." };
    return { error: "Pendaftaran gagal dikirim. Coba lagi." };
  }
  return { success: true as const };
}
