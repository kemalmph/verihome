"use server";

import { markInquiryConverted } from "@/lib/marketplace/inquiries";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { findOrCreateMemberUser } from "@/lib/coworking/member-user";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { buildInstalments, contractValue, type InstalmentScheme } from "@/lib/coworking/contract-terms";

/**
 * Contracts — monthly and lease unit reservations — on the site panel's
 * Kontrak page (owner, 7 Dec 2026).
 *
 * A contract is a unit_reservations row with letting_mode monthly or lease;
 * paying it, its instalments, items, utilities and documents stay on the
 * reservation page (/site/booking/[code]). This file lists them, makes new
 * ones (create_unit_contract, 20261218090000), and attaches an account to a
 * contract that only names its tenant (the register's contracts).
 *
 * The tenant is one of three:
 *   member   an existing member of this site (their account);
 *   account  name + email: the account is found or created, as when adding a
 *            member (needs site.members too). The resident trigger
 *            (20261217090000, every site since 20261224090000) then makes
 *            them a member;
 *   name     a typed name and contact, no account — linked later.
 *
 * Every function checks site access itself (§19.6); ids from the client are
 * matched against the site in the database.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const txt = (fd: FormData, k: string) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  return v === "" ? null : v;
};
const money = (fd: FormData, k: string): number | null => {
  const raw = txt(fd, k);
  if (raw === null) return null;
  const n = Number(raw.replace(/[.\s]/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n) : NaN;
};

const jakartaToday = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());

/** An embedded PostgREST row, whether it arrived as an object or a 1-element array. */
function first<T>(v: unknown): T | null {
  if (v == null) return null;
  return (Array.isArray(v) ? (v[0] ?? null) : v) as T | null;
}

export type ContractState = "draft" | "running" | "upcoming" | "ended" | "cancelled";

export interface ContractRow {
  id: string;
  code: string;
  contract_ref: string | null;
  unit_name: string;
  tenant: string;
  /** The account behind it, when there is one. */
  account: { name: string | null; email: string | null } | null;
  user_id: string | null;
  /** First and last day, Jakarta dates, the last included. */
  starts_on: string;
  ends_on: string;
  days_left: number;
  state: ContractState;
  status: string;
  payment_status: string;
  monthly_rate: number;
  total_price: number;
  /** Instalments still due, and how many of them are past their date. */
  due_total: number;
  due_count: number;
  overdue_count: number;
}

const jakartaDate = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(iso));

/** The last day a contract covers: the day of its end, or the day before when it ends at midnight. */
const lastDay = (endsAt: string) => {
  const d = new Date(new Date(endsAt).getTime() - 1000);
  return jakartaDate(d.toISOString());
};

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Every contract at the site, running ones first. */
export async function listSiteContracts(siteId: string): Promise<ContractRow[]> {
  await requireSiteAccess(siteId, "site.reservations.view");
  const admin = createAdminClient();
  const { data } = await admin
    .from("unit_reservations")
    .select(`id, reservation_code, contract_ref, tenant_name, user_id, starts_at, ends_at, status, payment_status,
             unit_price, total_price, lettable_units!inner(name, site_id), users(name, email)`)
    .eq("lettable_units.site_id", siteId)
    .in("letting_mode", ["monthly", "lease"])
    .order("starts_at", { ascending: false });
  const rows = data ?? [];

  const ids = rows.map((r) => r.id as string);
  const { data: inst } = ids.length
    ? await admin.from("reservation_instalments").select("reservation_id, due_date, amount, status")
        .in("reservation_id", ids).eq("status", "due")
    : { data: [] };
  const today = jakartaToday();

  const out = rows.map((r): ContractRow => {
    const starts_on = jakartaDate(r.starts_at as string);
    const ends_on = lastDay(r.ends_at as string);
    const status = r.status as string;
    const state: ContractState =
      status === "cancelled" || status === "expired" ? "cancelled"
      : status === "completed" || ends_on < today ? "ended"
      : status === "pending" ? "draft"
      : starts_on > today ? "upcoming" : "running";
    const mine = (inst ?? []).filter((i) => i.reservation_id === r.id);
    const acct = first<{ name: string | null; email: string | null }>(r.users);
    return {
      id: r.id as string,
      code: r.reservation_code as string,
      contract_ref: (r.contract_ref as string | null) ?? null,
      unit_name: first<{ name: string }>(r.lettable_units)?.name ?? "—",
      tenant: (r.tenant_name as string | null) ?? acct?.name ?? acct?.email ?? "—",
      account: r.user_id ? { name: acct?.name ?? null, email: acct?.email ?? null } : null,
      user_id: (r.user_id as string | null) ?? null,
      starts_on, ends_on,
      days_left: daysBetween(today, ends_on),
      state, status,
      payment_status: r.payment_status as string,
      monthly_rate: Number(r.unit_price ?? 0),
      total_price: Number(r.total_price ?? 0),
      due_total: mine.reduce((n, i) => n + Number(i.amount), 0),
      due_count: mine.length,
      overdue_count: mine.filter((i) => (i.due_date as string) < today).length,
    };
  });

  const order: Record<ContractState, number> = { running: 0, draft: 1, upcoming: 2, ended: 3, cancelled: 4 };
  return out.sort((a, b) => order[a.state] - order[b.state] || a.ends_on.localeCompare(b.ends_on));
}

export interface ContractFormOptions {
  units: { id: string; name: string; unit_type: string; letting_mode: string; price: number | null; requires_membership: boolean }[];
  members: { id: string; label: string }[];
  /** site.members: may create an account from a name and email. */
  canCreateAccount: boolean;
}

/** What the new-contract form offers: the site's contract units and its active members. */
export async function contractFormOptions(siteId: string): Promise<ContractFormOptions> {
  const access = await requireSiteAccess(siteId, "site.reservations");
  const admin = createAdminClient();
  const [{ data: units }, { data: members }] = await Promise.all([
    admin.from("lettable_units").select("id, name, unit_type, letting_mode, price, requires_membership")
      .eq("site_id", siteId).in("letting_mode", ["monthly", "lease"]).eq("status", "available").order("name"),
    admin.from("site_members").select("id, company_name, users!site_members_user_id_fkey(name, email)")
      .eq("site_id", siteId).eq("status", "active"),
  ]);
  return {
    units: (units ?? []).map((u) => ({
      id: u.id as string, name: u.name as string, unit_type: u.unit_type as string,
      letting_mode: u.letting_mode as string,
      price: u.price === null || u.price === undefined ? null : Number(u.price),
      requires_membership: !!u.requires_membership,
    })),
    members: (members ?? [])
      .map((m) => {
        const u = first<{ name: string | null; email: string | null }>(m.users);
        return { id: m.id as string, label: [u?.name ?? u?.email ?? "—", m.company_name].filter(Boolean).join(" · ") };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "id")),
    canCreateAccount: hasSitePermission(access.perms, "site.members"),
  };
}

type Admin = ReturnType<typeof createAdminClient>;
type Tenant = { userId: string | null; name: string | null; contact: string | null } | { error: string };

/**
 * The tenant from the form's tenant_mode: an active member of this site, an
 * account found or created by email (site.members), or a typed name.
 */
async function readTenant(admin: Admin, siteId: string, fd: FormData, perms: Parameters<typeof hasSitePermission>[0], allowName: boolean): Promise<Tenant> {
  const mode = txt(fd, "tenant_mode");
  if (mode === "member") {
    const memberId = txt(fd, "site_member_id");
    if (!memberId || !looksLikeUuid(memberId)) return { error: "Pilih member penyewa." };
    const { data: sm } = await admin.from("site_members")
      .select("user_id, users!site_members_user_id_fkey(name, email, phone_whatsapp)")
      .eq("id", memberId).eq("site_id", siteId).maybeSingle();
    if (!sm) return { error: "Member tidak ditemukan di site ini." };
    const u = first<{ name: string | null; email: string | null; phone_whatsapp: string | null }>(sm.users);
    return { userId: sm.user_id as string, name: u?.name ?? u?.email ?? null, contact: txt(fd, "tenant_contact") ?? u?.phone_whatsapp ?? null };
  }
  if (mode === "account") {
    if (!hasSitePermission(perms, "site.members")) return { error: "Membuat akun penyewa butuh izin mengelola member." };
    const name = txt(fd, "account_name");
    const email = (txt(fd, "account_email") ?? "").toLowerCase();
    const phone = txt(fd, "account_phone");
    if (!name) return { error: "Nama penyewa harus diisi." };
    if (!EMAIL.test(email)) return { error: "Email penyewa tidak valid." };
    const who = await findOrCreateMemberUser(admin, { name, email, phone });
    if ("error" in who) return { error: who.error };
    return { userId: who.userId, name, contact: phone };
  }
  if (mode === "name" && allowName) {
    const name = txt(fd, "tenant_name");
    if (!name) return { error: "Nama penyewa harus diisi." };
    return { userId: null, name, contact: txt(fd, "tenant_contact") };
  }
  return { error: "Pilih penyewa." };
}

function explain(message: string, unit: string): string {
  if (message.includes("unit_already_taken")) return `${unit} sudah terisi kontrak/booking lain di tanggal itu.`;
  if (message.includes("unit_at_capacity")) return `${unit} sudah penuh di tanggal itu.`;
  if (message.includes("members_only")) return `${unit} khusus member: penyewanya harus member aktif site ini. Pilih "Member site", atau daftarkan dulu di halaman Member.`;
  if (message.includes("unit_not_lettable")) return `${unit} sedang tidak bisa disewakan.`;
  if (message.includes("not_a_contract_unit")) return `${unit} disewakan per jam/hari — pakai Reception.`;
  if (message.includes("contract_ref_taken")) return "No. kontrak itu sudah dipakai kontrak lain.";
  if (message.includes("instalments_total_mismatch")) return "Jumlah termin tidak sama dengan nilai kontrak.";
  if (message.includes("invalid_period")) return "Tanggal selesai tidak boleh sebelum tanggal mulai.";
  if (message.includes("holder_required")) return "Pilih penyewa.";
  return message;
}

/** Make a contract (create_unit_contract). */
export async function createSiteContract(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.reservations");
    const admin = createAdminClient();

    const unitId = txt(fd, "unit_id");
    if (!unitId || !looksLikeUuid(unitId)) return { error: "Pilih unit." };
    const { data: unit } = await admin.from("lettable_units")
      .select("id, name, letting_mode").eq("id", unitId).eq("site_id", access.siteId).maybeSingle();
    if (!unit) return { error: "Unit tidak ditemukan di site ini." };

    const starts = txt(fd, "starts_on");
    const ends = txt(fd, "ends_on");
    if (!starts || !DATE.test(starts) || !ends || !DATE.test(ends)) return { error: "Isi tanggal mulai dan tanggal terakhir." };
    if (ends < starts) return { error: "Tanggal terakhir tidak boleh sebelum tanggal mulai." };

    const rate = money(fd, "monthly_rate");
    if (rate === null || Number.isNaN(rate) || rate < 0) return { error: "Isi harga sewa per bulan." };
    const typedTotal = money(fd, "total_price");
    if (Number.isNaN(typedTotal) || (typedTotal !== null && typedTotal < 0)) return { error: "Nilai kontrak tidak valid." };
    const total = typedTotal ?? contractValue(rate, starts, ends);

    const scheme = (txt(fd, "scheme") ?? "upfront") as InstalmentScheme;
    if (!["upfront", "monthly", "none"].includes(scheme)) return { error: "Skema bayar tidak dikenal." };
    const status = txt(fd, "status") === "pending" ? "pending" : "confirmed";

    const tenant = await readTenant(admin, access.siteId, fd, access.perms, true);
    if ("error" in tenant) return { error: tenant.error };

    const { data, error } = await admin.rpc("create_unit_contract", {
      p_unit_id: unit.id,
      p_user_id: tenant.userId,
      p_tenant_name: tenant.name,
      p_tenant_contact: tenant.contact,
      p_starts_on: starts,
      p_ends_on: ends,
      p_monthly_rate: rate,
      p_total_price: total,
      p_contract_ref: txt(fd, "contract_ref"),
      p_status: status,
      p_notes: txt(fd, "notes"),
      p_instalments: buildInstalments(scheme, starts, ends, rate, total),
    });
    if (error) return { error: explain(error.message, unit.name as string) };
    const row = (Array.isArray(data) ? data[0] : data) as { reservation_code: string } | null;

    // Made from an inquiry (Tahap 2): link it. The contract stands either way.
    const inquiryId = txt(fd, "inquiry_id");
    if (inquiryId && row?.reservation_code) {
      const { data: made } = await admin.from("unit_reservations").select("id").eq("reservation_code", row.reservation_code).maybeSingle();
      if (made) await markInquiryConverted(admin, access.siteId, inquiryId, "contract", made.id as string, access.actor.userId);
      revalidatePath(`/site/${access.siteId}/permintaan`);
    }

    revalidatePath(`/site/${access.siteId}/kontrak`);
    return { success: true as const, code: row?.reservation_code ?? null };
  });
}

/**
 * Attach an account to a contract that names its tenant only (the
 * register's). Only while it has none: changing who holds a contract is not
 * this. The resident trigger then enrolls them as a site member.
 */
export async function linkContractAccount(reservationId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("reservation", reservationId, "site.reservations");
    const admin = createAdminClient();
    const { data: r } = await admin.from("unit_reservations")
      .select("id, user_id, letting_mode, tenant_name").eq("id", reservationId).maybeSingle();
    if (!r) return { error: "Not found." };
    if (r.letting_mode !== "monthly" && r.letting_mode !== "lease") return { error: "Hanya kontrak yang bisa ditautkan ke akun." };
    if (r.user_id) return { error: "Kontrak ini sudah tertaut ke akun." };

    const tenant = await readTenant(admin, access.siteId, fd, access.perms, false);
    if ("error" in tenant) return { error: tenant.error };

    const { data: done, error } = await admin.from("unit_reservations")
      .update({ user_id: tenant.userId, tenant_name: r.tenant_name ?? tenant.name })
      .eq("id", reservationId).is("user_id", null).select("id");
    if (error) return { error: error.message };
    if (!done?.length) return { error: "Kontrak ini sudah tertaut ke akun." };

    revalidatePath(`/site/${access.siteId}/kontrak`);
    revalidatePath(`/site/${access.siteId}/members`);
    return { success: true as const };
  });
}
