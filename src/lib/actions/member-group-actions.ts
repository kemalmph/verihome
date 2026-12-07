"use server";

import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import {
  loadHolders, membershipRow, nextTerm, planSnapshot, validPeriod, type MemberHolder,
} from "@/lib/coworking/membership-rows";
import { explainPaymentChannelError } from "@/lib/coworking/payment-channels";

/**
 * Member groups (site_member_groups, 20261201220000): a company or other
 * group of site members at ONE site, whose memberships are managed in bulk.
 *
 * Bulk means many ordinary memberships at once, each the person's own with
 * its own entitlement and quota — never one shared contract. So bookings and
 * the ledger are exactly as for a single membership.
 *
 *   site.members   create/edit groups, move members in and out, create and
 *                  renew memberships for the group, change their status.
 *   site.billing   mark the group's memberships paid (settle_membership_payment
 *                  per membership, the same path as one at a time).
 *
 * Every id from the client is looked up together with the site, so another
 * site's group, member or membership is not-found.
 */

const txt = (fd: FormData, k: string) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  return v === "" ? null : v;
};
const ids = (fd: FormData, k: string) =>
  [...new Set(fd.getAll(k).map((v) => String(v)).filter(looksLikeUuid))];

const MAX_BATCH = 200;

export interface MemberGroupRow {
  id: string;
  name: string;
  billing_name: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  notes: string | null;
  status: "active" | "archived";
  members: number;
  active_memberships: number;
  /** Only filled for callers holding site.billing; null otherwise. */
  unpaid_memberships: number | null;
}

export async function listMemberGroups(siteId: string): Promise<MemberGroupRow[]> {
  const access = await requireSiteAccess(siteId, "site.members.view");
  const billing = hasSitePermission(access.perms, "site.billing");
  const admin = createAdminClient();

  const [{ data: groups }, { data: members }, { data: ms }] = await Promise.all([
    admin.from("site_member_groups").select("*").eq("site_id", siteId).order("name"),
    admin.from("site_members").select("group_id").eq("site_id", siteId).not("group_id", "is", null),
    admin.from("memberships").select("group_id, status, payment_status")
      .eq("site_id", siteId).not("group_id", "is", null),
  ]);

  const count = (rows: { group_id: string | null }[] | null, id: string, f: (r: never) => boolean = () => true) =>
    (rows ?? []).filter((r) => r.group_id === id && f(r as never)).length;

  return (groups ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    billing_name: g.billing_name,
    contact_name: g.contact_name,
    contact_phone: g.contact_phone,
    contact_email: g.contact_email,
    notes: g.notes,
    status: g.status,
    members: count(members, g.id),
    active_memberships: count(ms, g.id, (r: { status: string }) => r.status === "active"),
    unpaid_memberships: billing
      ? count(ms, g.id, (r: { status: string; payment_status: string }) =>
          r.status !== "cancelled" && r.status !== "expired" && r.payment_status !== "paid")
      : null,
  })).sort((a, b) => (a.status === b.status ? 0 : a.status === "active" ? -1 : 1) || a.name.localeCompare(b.name, "id"));
}

export async function getMemberGroup(siteId: string, groupId: string): Promise<MemberGroupRow | null> {
  if (!looksLikeUuid(groupId)) {
    await requireSiteAccess(siteId, "site.members.view");
    return null;
  }
  const all = await listMemberGroups(siteId);
  return all.find((g) => g.id === groupId) ?? null;
}

function groupFields(fd: FormData) {
  const name = txt(fd, "name");
  const email = txt(fd, "contact_email");
  if (!name) return { error: "Nama team harus diisi." } as const;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Email kontak tidak valid." } as const;
  return {
    fields: {
      name,
      billing_name: txt(fd, "billing_name"),
      contact_name: txt(fd, "contact_name"),
      contact_phone: txt(fd, "contact_phone"),
      contact_email: email?.toLowerCase() ?? null,
      notes: txt(fd, "notes"),
    },
  } as const;
}

export async function createMemberGroup(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.members");
    const f = groupFields(fd);
    if ("error" in f) return { error: f.error };
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("site_member_groups")
      .insert({ site_id: siteId, created_by: access.actor.userId, ...f.fields })
      .select("id").single();
    if (error) {
      if (error.code === "23505") return { error: "Sudah ada team dengan nama itu di site ini." };
      return { error: error.message };
    }
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, id: data.id as string };
  });
}

export async function updateMemberGroup(siteId: string, groupId: string, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.members");
    if (!looksLikeUuid(groupId)) return { error: "Not found." };
    const f = groupFields(fd);
    if ("error" in f) return { error: f.error };
    const status = txt(fd, "status") ?? "active";
    if (status !== "active" && status !== "archived") return { error: "Status tidak dikenal." };
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("site_member_groups")
      .update({ ...f.fields, status })
      .eq("id", groupId).eq("site_id", siteId)
      .select("id");
    if (error) {
      if (error.code === "23505") return { error: "Sudah ada team dengan nama itu di site ini." };
      return { error: error.message };
    }
    if (!data?.length) return { error: "Not found." };
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const };
  });
}

async function siteGroup(siteId: string, groupId: string) {
  if (!looksLikeUuid(groupId)) return null;
  const { data } = await createAdminClient()
    .from("site_member_groups").select("id, name, billing_name, status")
    .eq("id", groupId).eq("site_id", siteId).maybeSingle();
  return data;
}

/**
 * Put members in a group (or take them out, groupId null). A member is in at
 * most one group; moving them here takes them out of any other. Memberships
 * already sold keep the group they were billed to.
 */
export async function setMembersGroup(siteId: string, groupId: string | null, memberIds: string[]) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.members");
    const list = [...new Set((memberIds ?? []).map(String).filter(looksLikeUuid))];
    if (list.length === 0) return { error: "Pilih member lebih dulu." };
    if (list.length > MAX_BATCH) return { error: `Paling banyak ${MAX_BATCH} member sekali proses.` };
    if (groupId !== null) {
      const g = await siteGroup(siteId, groupId);
      if (!g) return { error: "Not found." };
      if (g.status !== "active") return { error: "Team ini diarsipkan. Aktifkan lagi sebelum menambah member." };
    }
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("site_members").update({ group_id: groupId })
      .eq("site_id", siteId).in("id", list)
      .select("id");
    if (error) return { error: error.message };
    // Ids of another site's members simply match nothing.
    if ((data?.length ?? 0) !== list.length) return { error: "Not found." };
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, moved: data!.length };
  });
}

/** Members of this group, active, from the chosen ids — or an error naming who cannot be included. */
async function chosenMembers(siteId: string, groupId: string, memberIds: string[]) {
  const admin = createAdminClient();
  const holders = await loadHolders(admin, siteId, memberIds);
  if (holders.length !== memberIds.length) return { error: "Not found." } as const;
  const outside = holders.filter((h) => h.group_id !== groupId);
  if (outside.length) return { error: `Bukan anggota team ini: ${outside.map(label).join(", ")}.` } as const;
  const inactive = holders.filter((h) => h.status !== "active");
  if (inactive.length) return { error: `Member nonaktif tidak bisa dibuatkan membership: ${inactive.map(label).join(", ")}.` } as const;
  return { holders } as const;
}
const label = (h: MemberHolder) => h.name ?? h.email ?? h.id;

/**
 * One plan and one term for every chosen member of the group, billed to the
 * group, in a single INSERT — all of them or none.
 */
export async function createGroupMemberships(siteId: string, groupId: string, fd: FormData) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.members");
    const g = await siteGroup(siteId, groupId);
    if (!g) return { error: "Not found." };
    if (g.status !== "active") return { error: "Team ini diarsipkan." };

    const memberIds = ids(fd, "member_id");
    if (memberIds.length === 0) return { error: "Pilih member yang dibuatkan membership." };
    if (memberIds.length > MAX_BATCH) return { error: `Paling banyak ${MAX_BATCH} member sekali proses.` };

    const starts_on = txt(fd, "starts_on");
    const ends_on = txt(fd, "ends_on");
    const bad = validPeriod(starts_on, ends_on);
    if (bad) return { error: bad };
    const status = txt(fd, "status") ?? "pending";
    if (status !== "pending" && status !== "active") return { error: "Status tidak dikenal." };

    const chosen = await chosenMembers(siteId, groupId, memberIds);
    if ("error" in chosen) return { error: chosen.error };

    const admin = createAdminClient();
    const priceRaw = Number(String(fd.get("price") ?? "").replace(/[^\d.]/g, ""));
    const snap = await planSnapshot(admin, siteId, txt(fd, "plan_id"),
      Number.isFinite(priceRaw) && priceRaw > 0 ? priceRaw : null);
    if ("error" in snap) return { error: snap.error };

    const rows = chosen.holders.map((h) => membershipRow(siteId, h, snap.snapshot, {
      starts_on: starts_on!, ends_on: ends_on!, status,
      company_name: g.billing_name || g.name,
      group_id: g.id,
      contract_ref: null,
      notes: txt(fd, "notes"),
    }));
    // Pay later on the company folio (owner, 5 Dec 2026): checked before
    // anything is written.
    const toFolio = txt(fd, "folio") === "group";
    if (toFolio) {
      const blocked = await folioBlocked(siteId);
      if (blocked) return { error: blocked };
    }

    const { data: created, error } = await admin.from("memberships").insert(rows).select("id");
    if (error) return { error: error.message };

    if (toFolio) {
      const made = (created ?? []).map((r) => r.id as string);
      const { error: fe } = await admin.rpc("charge_group_memberships_to_folio", {
        p_group_id: g.id, p_membership_ids: made, p_actor: null,
      });
      if (fe) {
        // Nothing was charged (one transaction); the new rows go with it, so
        // the batch is all or nothing.
        await admin.from("memberships").delete().in("id", made);
        return { error: await explainGroupFolioError(fe) };
      }
    }

    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, created: rows.length, on_folio: toFolio };
  });
}

/** Folio charging is refused on a third-party site until revenue share is decided (§20.7). */
async function folioBlocked(siteId: string) {
  const { data: own } = await createAdminClient().from("sites").select("owner_id").eq("id", siteId).maybeSingle();
  return own?.owner_id
    ? "Site ini milik pihak lain. Tagihan folio belum bisa dicatat sampai aturan bagi hasilnya diputuskan."
    : null;
}

async function explainGroupFolioError(e: { message: string; details?: string | null }) {
  if (/membership_not_found/.test(e.message)) return "Not found.";
  if (/nothing_selected/.test(e.message)) return "Pilih membership yang ditagihkan ke folio.";
  if (/not_chargeable/.test(e.message)) {
    return `Membership ${e.details ?? ""} tidak bisa ditagihkan ke folio: sudah lunas, dibatalkan, atau berakhir.`.replace("  ", " ");
  }
  if (/nothing_to_pay/.test(e.message)) return `Membership ${e.details ?? ""} berharga Rp0; tidak ada yang ditagihkan.`.replace("  ", " ");
  const { explainFolioError } = await import("@/lib/actions/folio-actions");
  const text = await explainFolioError(e.message);
  return e.details && !/batas kredit|tidak aktif|Not found/.test(text) ? `${e.details}: ${text}` : text;
}

/**
 * Put many of the group's unpaid memberships on the GROUP's folio at once —
 * all of them or none (charge_group_memberships_to_folio). Each month becomes
 * a pending charge, counted against the group's credit limit, posted as it
 * is served; the memberships become active. Until now this was one membership
 * at a time from each member's profile. site.members, like charging one.
 */
export async function chargeGroupMembershipsToFolio(siteId: string, groupId: string, membershipIds: string[]) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.members");
    const g = await siteGroup(siteId, groupId);
    if (!g) return { error: "Not found." };
    const list = [...new Set((membershipIds ?? []).map(String).filter(looksLikeUuid))];
    if (list.length === 0) return { error: "Pilih membership yang ditagihkan ke folio." };
    if (list.length > MAX_BATCH) return { error: `Paling banyak ${MAX_BATCH} membership sekali proses.` };
    // Another site's or another group's membership is not-found, before any
    // other answer (the database checks again).
    const admin = createAdminClient();
    const { data: own } = await admin.from("memberships").select("id")
      .eq("site_id", siteId).eq("group_id", g.id).in("id", list);
    if ((own?.length ?? 0) !== list.length) return { error: "Not found." };
    if (g.status !== "active") return { error: "Team ini diarsipkan. Folionya tidak menerima tagihan baru." };
    const blocked = await folioBlocked(siteId);
    if (blocked) return { error: blocked };
    const { data: n, error } = await admin.rpc("charge_group_memberships_to_folio", {
      p_group_id: g.id, p_membership_ids: list, p_actor: access.actor.userId,
    });
    if (error) return { error: await explainGroupFolioError(error) };
    revalidatePath(`/site/${siteId}/members`);
    revalidatePath(`/site/${siteId}/folio`);
    return { success: true as const, charged: Number(n) };
  });
}

/**
 * Renew: for each chosen member, the next term after their latest membership
 * billed to this group, on the same plan at the plan's CURRENT price and
 * entitlements (a renewal is a new sale). Members whose next term already
 * exists are skipped and named; a retired plan stops the whole batch.
 */
export async function renewGroupMemberships(siteId: string, groupId: string, memberIds: string[]) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.members");
    const g = await siteGroup(siteId, groupId);
    if (!g) return { error: "Not found." };
    if (g.status !== "active") return { error: "Team ini diarsipkan." };
    const list = [...new Set((memberIds ?? []).map(String).filter(looksLikeUuid))];
    if (list.length === 0) return { error: "Pilih member yang diperpanjang." };
    if (list.length > MAX_BATCH) return { error: `Paling banyak ${MAX_BATCH} member sekali proses.` };

    const chosen = await chosenMembers(siteId, groupId, list);
    if ("error" in chosen) return { error: chosen.error };

    const admin = createAdminClient();
    const { data: ms } = await admin
      .from("memberships")
      .select("site_member_id, plan_id, price, period, starts_on, ends_on, status")
      .eq("site_id", siteId).eq("group_id", groupId).in("site_member_id", list)
      .neq("status", "cancelled")
      .order("ends_on", { ascending: false });

    const latest = new Map<string, NonNullable<typeof ms>[number]>();
    for (const m of ms ?? []) if (!latest.has(m.site_member_id as string)) latest.set(m.site_member_id as string, m);

    const without = chosen.holders.filter((h) => !latest.has(h.id));
    if (without.length) {
      return { error: `Belum punya membership team untuk diperpanjang: ${without.map(label).join(", ")}. Buat membership baru untuk mereka.` };
    }

    const snaps = new Map<string, Awaited<ReturnType<typeof planSnapshot>>>();
    const rows = [];
    for (const h of chosen.holders) {
      const prev = latest.get(h.id)!;
      const key = (prev.plan_id as string) ?? `none:${prev.period}:${prev.price}`;
      if (!snaps.has(key)) {
        // No plan: carry the previous price and period over.
        snaps.set(key, await planSnapshot(admin, siteId, (prev.plan_id as string) ?? null,
          prev.plan_id ? null : Number(prev.price), prev.period as string));
      }
      const snap = snaps.get(key)!;
      if ("error" in snap) return { error: snap.error };
      const term = nextTerm(prev.ends_on as string, snap.snapshot.period);
      rows.push(membershipRow(siteId, h, snap.snapshot, {
        ...term, status: "pending",
        company_name: g.billing_name || g.name,
        group_id: g.id,
      }));
    }

    // Skip a term that already exists (the renewal was made before).
    const { data: existing } = await admin
      .from("memberships").select("site_member_id, starts_on")
      .eq("site_id", siteId).in("site_member_id", list).neq("status", "cancelled");
    const have = new Set((existing ?? []).map((e) => `${e.site_member_id}|${e.starts_on}`));
    const fresh = rows.filter((r) => !have.has(`${r.site_member_id}|${r.starts_on}`));
    const skipped = rows.length - fresh.length;

    if (fresh.length) {
      const { error } = await admin.from("memberships").insert(fresh);
      if (error) return { error: error.message };
    }
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, created: fresh.length, skipped };
  });
}

/** Status of many of this group's memberships at once (pending → active, or cancel). */
export async function setGroupMembershipsStatus(siteId: string, groupId: string, membershipIds: string[], status: string) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.members");
    if (!["pending", "active", "expired", "cancelled"].includes(status)) return { error: "Status tidak dikenal." };
    const g = await siteGroup(siteId, groupId);
    if (!g) return { error: "Not found." };
    const list = [...new Set((membershipIds ?? []).map(String).filter(looksLikeUuid))];
    if (list.length === 0) return { error: "Pilih membership lebih dulu." };
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("memberships").update({ status })
      .eq("site_id", siteId).eq("group_id", groupId).in("id", list)
      .select("id");
    if (error) return { error: error.message };
    if ((data?.length ?? 0) !== list.length) return { error: "Not found." };
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, changed: data!.length };
  });
}

/**
 * Mark many of the group's memberships paid — one transfer from the company
 * often covers them all. Each goes through settle_membership_payment, the
 * same function as a single one, which is idempotent per period; a failure
 * stops nothing already settled and is reported by membership code.
 */
export async function settleGroupMemberships(siteId: string, groupId: string, membershipIds: string[], channelId: string) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.billing");
    const g = await siteGroup(siteId, groupId);
    if (!g) return { error: "Not found." };
    const list = [...new Set((membershipIds ?? []).map(String).filter(looksLikeUuid))];
    if (list.length === 0) return { error: "Pilih membership yang dilunasi." };
    if (list.length > MAX_BATCH) return { error: `Paling banyak ${MAX_BATCH} membership sekali proses.` };
    const admin = createAdminClient();
    const { data: ms } = await admin
      .from("memberships").select("id, membership_code, payment_status, status")
      .eq("site_id", siteId).eq("group_id", groupId).in("id", list);
    if ((ms?.length ?? 0) !== list.length) return { error: "Not found." };
    if (!looksLikeUuid(String(channelId ?? ""))) return { error: "Pilih kanal pembayaran." };

    let settled = 0;
    const already: string[] = [];
    const failed: string[] = [];
    for (const m of ms!) {
      if (m.status === "cancelled") { failed.push(`${m.membership_code} (dibatalkan)`); continue; }
      if (m.payment_status === "paid") { already.push(m.membership_code as string); continue; }
      const { error } = await admin.rpc("settle_membership_payment_via", { p_channel_id: channelId, p_membership_id: m.id });
      if (error) failed.push(`${m.membership_code} (${/on_folio/.test(error.message) ? "ditagihkan ke folio" : explainPaymentChannelError(error.message) ?? error.message})`);
      else settled++;
    }
    revalidatePath(`/site/${siteId}/members`);
    return { success: true as const, settled, already, failed };
  });
}
