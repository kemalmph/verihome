"use server";

import { revalidatePath } from "next/cache";
import { requireRecordAccess, requireSiteAccess } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { loadHolders, membershipRow, planSnapshot, validPeriod } from "@/lib/coworking/membership-rows";
import { isMembershipPeriod } from "@/lib/coworking/taxonomy";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { explainDiscountError, readManualDiscount, resolveDiscounts } from "@/lib/coworking/discounts";
import { explainPaymentChannelError } from "@/lib/coworking/payment-channels";

/**
 * Memberships and the plans they are sold from.
 *
 * Every function checks site access itself — these are separately
 * addressable POST endpoints, not pages behind a layout (§19.6). A
 * membership's or plan's site comes from the record in the database; a
 * siteId from the client that disagrees with it is not-found.
 */


export interface PlanRow {
  id: string;
  site_id: string | null;
  name: string;
  price: number;
  period: string;
  status: string;
  day_passes_per_month: number;
  meeting_room_hours_per_month: number;
  hot_desk_included: boolean;
  discount_pct: number;
  mail_handling: boolean;
  address_use: boolean;
  notes: string | null;
  /** HPP per period (20261205090000); 0 unless the viewer keeps the catalog. */
  cost_price: number;
  /** Shown on the site's public page /p/[slug] (Tahap 1, 20270101090000). */
  listed_publicly: boolean;
}

export interface MembershipRow {
  id: string;
  site_member_id: string | null;
  /** The group it was sold to / billed to, if any (20261201220000). */
  group_id: string | null;
  membership_code: string;
  plan_name: string | null;
  holder: string;
  company_name: string | null;
  member_contact: string | null;
  starts_on: string;
  ends_on: string;
  price: number;
  period: string;
  status: string;
  payment_status: string;
  contract_ref: string | null;
  day_passes_per_month: number;
  meeting_room_hours_per_month: number;
  hot_desk_included: boolean;
  discount_pct: number;
  /** Consumed this Jakarta month, read from reservations. */
  used_hours: number;
  used_passes: number;
  days_left: number;
  /** Charged to a member folio month by month (20261202120000): paid through the folio. */
  on_folio: boolean;
}

const txt = (fd: FormData, k: string) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  return v === "" ? null : v;
};
const num = (fd: FormData, k: string, dflt = 0) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  if (v === "") return dflt;
  const n = Number(v.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : dflt;
};
const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";

export async function listPlans(siteId: string): Promise<PlanRow[]> {
  const access = await requireSiteAccess(siteId, ["site.members.view", "site.catalog"]);
  const seeCost = hasSitePermission(access.perms, ["site.catalog", "site.revenue"]);
  const admin = createAdminClient();
  // Plans for this site, plus the ones sold everywhere.
  const { data } = await admin
    .from("membership_plans")
    .select("*")
    .or(`site_id.eq.${siteId},site_id.is.null`)
    .order("price");
  return (data ?? []).map((p) => ({
    ...p,
    price: Number(p.price),
    discount_pct: Number(p.discount_pct),
    meeting_room_hours_per_month: Number(p.meeting_room_hours_per_month),
    day_passes_per_month: Number(p.day_passes_per_month),
    cost_price: seeCost ? Number(p.cost_price ?? 0) : 0,
  })) as PlanRow[];
}

export async function listMemberships(siteId: string, siteMemberId?: string): Promise<MembershipRow[]> {
  await requireSiteAccess(siteId, "site.members.view");
  const admin = createAdminClient();

  let query = admin
    .from("memberships")
    .select("*, membership_plans(name)")
    .eq("site_id", siteId);
  if (siteMemberId) query = query.eq("site_member_id", siteMemberId);
  const { data } = await query.order("ends_on", { ascending: false });

  const rows = data ?? [];
  // Memberships on a folio (20261202120000): any month charged there.
  const { data: folioRows } = rows.length
    ? await admin.from("folio_charges").select("membership_periods!inner(membership_id)")
        .eq("site_id", siteId).neq("status", "void").not("membership_period_id", "is", null)
    : { data: [] };
  const onFolio = new Set((folioRows ?? []).map((r) => {
    const mp = (Array.isArray(r.membership_periods) ? r.membership_periods[0] : r.membership_periods) as { membership_id: string };
    return mp.membership_id;
  }));
  const today = new Date();
  const jkt = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(d);
  const todayYmd = jkt(today);

  const out: MembershipRow[] = [];
  for (const m of rows) {
    // Usage comes from the database function, not a stored balance, so it
    // cannot disagree with the bookings it summarises.
    const { data: usage } = await admin.rpc("membership_usage", {
      p_membership_id: m.id,
      p_month: todayYmd,
    });
    const u = Array.isArray(usage) ? usage[0] : usage;

    out.push({
      id: m.id,
      site_member_id: m.site_member_id ?? null,
      group_id: m.group_id ?? null,
      membership_code: m.membership_code,
      plan_name: (m.membership_plans as { name: string } | null)?.name ?? null,
      holder: m.member_name ?? (m.user_id ? "Akun terdaftar" : "—"),
      company_name: m.company_name,
      member_contact: m.member_contact,
      starts_on: m.starts_on,
      ends_on: m.ends_on,
      price: Number(m.price),
      period: m.period,
      status: m.status,
      payment_status: m.payment_status,
      contract_ref: m.contract_ref,
      day_passes_per_month: Number(m.day_passes_per_month),
      meeting_room_hours_per_month: Number(m.meeting_room_hours_per_month),
      hot_desk_included: m.hot_desk_included,
      discount_pct: Number(m.discount_pct),
      used_hours: Number(u?.meeting_room_hours ?? 0),
      used_passes: Number(u?.day_passes ?? 0),
      days_left: Math.round(
        (Date.parse(`${m.ends_on}T00:00:00Z`) - Date.parse(`${todayYmd}T00:00:00Z`)) / 86400000,
      ),
      on_folio: onFolio.has(m.id),
    });
  }
  return out;
}

export async function createPlan(siteId: string, fd: FormData) {
  let access;
  try { access = await requireSiteAccess(siteId, "site.catalog"); } catch { return { error: "Not found." }; }
  const admin = createAdminClient();

  // A plan sold at every site is not one site's decision: only someone whose
  // catalog permission is global may create it.
  const allSites = bool(fd, "all_sites");
  if (allSites && !access.actor.global.includes("site.catalog")) {
    return { error: "Paket untuk semua site hanya bisa dibuat staf Cosystem." };
  }

  const name = txt(fd, "name");
  if (!name) return { error: "Nama paket harus diisi." };

  const period = (fd.get("period") as string) ?? "monthly";
  if (!isMembershipPeriod(period)) return { error: "Periode tidak dikenal." };

  const discount = num(fd, "discount_pct");
  if (discount < 0 || discount > 100) return { error: "Diskon harus antara 0 dan 100." };

  const { error } = await admin.from("membership_plans").insert({
    site_id: allSites ? null : siteId,
    name,
    price: num(fd, "price"),
    period,
    day_passes_per_month: Math.trunc(num(fd, "day_passes_per_month")),
    meeting_room_hours_per_month: num(fd, "meeting_room_hours_per_month"),
    hot_desk_included: bool(fd, "hot_desk_included"),
    discount_pct: discount,
    mail_handling: bool(fd, "mail_handling"),
    address_use: bool(fd, "address_use"),
    cost_price: Math.max(0, Math.round(num(fd, "cost_price"))),
    notes: txt(fd, "notes"),
  });
  if (error) return { error: error.message };

  revalidatePath(`/site/${siteId}/members`);
  return { success: true };
}

export async function createMembership(siteId: string, fd: FormData) {
  let access;
  try { access = await requireSiteAccess(siteId, "site.members"); } catch { return { error: "Not found." }; }
  const admin = createAdminClient();

  // The holder is a site member — a Cosystem user assigned to this site
  // (site_members, 20261201210000). Looked up with the site, so another
  // site's member is not-found.
  const siteMemberId = txt(fd, "site_member_id");
  if (!siteMemberId) return { error: "Pilih member. Tambahkan orangnya sebagai member site lebih dulu." };
  const [sm] = looksLikeUuid(siteMemberId) ? await loadHolders(admin, siteId, [siteMemberId]) : [];
  if (!sm) return { error: "Not found." };
  if (sm.status !== "active") return { error: "Member ini nonaktif. Aktifkan lagi sebelum membuat membership." };

  const starts_on = txt(fd, "starts_on");
  const ends_on = txt(fd, "ends_on");
  const bad = validPeriod(starts_on, ends_on);
  if (bad) return { error: bad };
  const status = (fd.get("status") as string) || "pending";
  if (status !== "pending" && status !== "active") return { error: "Status tidak dikenal." };

  // Entitlements are copied from the plan, not referenced through it: a later
  // edit to the plan must not change what this person bought.
  const price = num(fd, "price");
  const snap = await planSnapshot(admin, siteId, txt(fd, "plan_id"), price > 0 ? price : null,
    (fd.get("period") as string) || "monthly");
  if ("error" in snap) return { error: snap.error };

  // A member in a group is billed to the group unless the form names someone
  // else; the membership records the group it was sold to.
  let groupName: string | null = null;
  if (sm.group_id) {
    const { data: g } = await admin
      .from("site_member_groups").select("name, billing_name").eq("id", sm.group_id).maybeSingle();
    groupName = (g?.billing_name as string) || (g?.name as string) || null;
  }

  // Overlap is allowed — an upgrade can legitimately overlap by a day — but
  // the operator should know it is happening rather than find out later.
  const { data: clashes } = await admin
    .from("memberships")
    .select("membership_code, starts_on, ends_on")
    .eq("site_id", siteId)
    .eq("site_member_id", sm.id)
    .in("status", ["pending", "active"])
    .lte("starts_on", ends_on!)
    .gte("ends_on", starts_on!);

  // Voucher and manual discount on the fee (20261205090000): price is per
  // period and net, discount_amount per period beside it.
  const manual = readManualDiscount(fd);
  if (manual && "error" in manual) return { error: manual.error };
  const disc = await resolveDiscounts(admin, {
    siteId, scope: "memberships", base: snap.snapshot.price,
    voucherCode: txt(fd, "voucher_code"), manual,
    canManual: hasSitePermission(access.perms, "site.billing"),
  });
  if ("error" in disc) return { error: disc.error };

  const row = membershipRow(siteId, sm, { ...snap.snapshot, price: disc.net }, {
    starts_on: starts_on!,
    ends_on: ends_on!,
    status,
    company_name: txt(fd, "company_name") ?? groupName ?? sm.company_name,
    group_id: sm.group_id,
    contract_ref: txt(fd, "contract_ref"),
    notes: txt(fd, "notes"),
  });
  // Whatever the form sends for payment_status is ignored on purpose: the row
  // is always unpaid (membershipRow), and settling posts to the ledger.
  // Pay later on a folio (20261202120000): the member's own, or their
  // group's. Checked before the row is written.
  const folio = txt(fd, "folio");
  if (folio && folio !== "member" && folio !== "group") return { error: "Folio tidak dikenal." };
  if (folio === "group" && !sm.group_id) return { error: "Member ini tidak tergabung dalam team." };
  if (folio) {
    const { data: own } = await admin.from("sites").select("owner_id").eq("id", siteId).maybeSingle();
    if (own?.owner_id) return { error: "Site ini milik pihak lain. Tagihan folio belum bisa dicatat sampai aturan bagi hasilnya diputuskan." };
  }

  const { data: created, error } = await admin.from("memberships").insert({
    ...row, discount_amount: disc.discount, discount_note: disc.note, voucher_id: disc.voucherId,
  }).select("id").single();
  if (error) return { error: explainDiscountError(error.message) ?? error.message };

  if (folio) {
    const { error: fe } = await admin.rpc("charge_membership_to_folio", {
      p_membership_id: created.id,
      p_site_member_id: folio === "member" ? sm.id : null,
      p_group_id: folio === "group" ? sm.group_id : null,
      p_actor: null,
    });
    if (fe) {
      // Nothing posted (the function is one transaction); its months go with it.
      await admin.from("memberships").delete().eq("id", created.id);
      const { explainFolioError } = await import("@/lib/actions/folio-actions");
      return { error: await explainFolioError(fe.message) };
    }
  }

  revalidatePath(`/site/${siteId}/members`);
  return {
    success: true,
    id: created.id,
    warning: (clashes ?? []).length
      ? `${row.member_name} sudah punya membership aktif yang beririsan (${clashes!
          .map((c) => c.membership_code).join(", ")}). Dibiarkan — perpanjangan memang bisa beririsan.`
      : null,
  };
}

export async function setMembershipStatus(siteId: string, membershipId: string, status: string) {
  try { await requireRecordAccess("membership", membershipId, "site.members", siteId); } catch { return { error: "Not found." }; }
  if (!["pending", "active", "expired", "cancelled"].includes(status)) {
    return { error: "Status tidak dikenal." };
  }
  const admin = createAdminClient();
  const { error } = await admin.from("memberships").update({ status }).eq("id", membershipId);
  if (error) return { error: error.message };
  revalidatePath(`/site/${siteId}/members`);
  return { success: true };
}

export async function setMembershipPayment(siteId: string, membershipId: string, payment_status: string, channelId?: string) {
  try { await requireRecordAccess("membership", membershipId, "site.billing", siteId); } catch { return { error: "Not found." }; }
  if (!["unpaid", "pending_verification", "paid", "refunded"].includes(payment_status)) {
    return { error: "Status pembayaran tidak dikenal." };
  }
  const admin = createAdminClient();

  // Marking it paid posts to the ledger; the other statuses only move the
  // column. The owner decided revenue is recognised per MONTH OF MEMBERSHIP,
  // not per calendar month, so settle_membership_payment builds the schedule
  // anchored to the start date and books the whole fee as a liability —
  // unearned_revenue — releasing one month at a time as each is served.
  //
  // The function also sets payment_status and status, so there is no second
  // update to drift out of step with it. It is idempotent per period: a
  // second press settles nothing and posts nothing.
  if (payment_status === "paid") {
    if (!looksLikeUuid(String(channelId ?? ""))) return { error: "Pilih kanal pembayaran." };
    const { data, error } = await admin.rpc("settle_membership_payment_via", {
      p_channel_id: channelId,
      p_membership_id: membershipId,
    });
    if (error) {
      if (/on_folio/.test(error.message)) return { error: "Membership ini ditagihkan ke folio. Catat pembayarannya di folio." };
      return { error: explainPaymentChannelError(error.message) ?? error.message };
    }
    revalidatePath(`/site/${siteId}/members`);
    return {
      success: true,
      note: Number(data) > 0
        ? `${data} bulan keanggotaan dicatat sebagai pendapatan diterima di muka.`
        : "Sudah lunas sebelumnya — tidak ada yang diposting ulang.",
    };
  }

  // Leaving 'paid' is a refund, and a refund has neither a policy nor a
  // reversing journal yet (PROGRESS "Berikutnya" #1). Flipping the column
  // would leave unearned_revenue and the settled periods saying "paid" while
  // the membership says otherwise — so nobody does it, global staff included.
  // 'refunded' is refused from any state for the same reason.
  //
  // The guard is in the UPDATE itself (neq paid), not only in a read before
  // it, so a settle that lands between the two cannot be undone by this call.
  const { data: cur } = await admin
    .from("memberships").select("payment_status").eq("id", membershipId).maybeSingle();
  if (!cur) return { error: "Not found." };
  if (cur.payment_status === "paid" || payment_status === "refunded") {
    return { error: REFUND_NOT_SUPPORTED };
  }

  const { data: moved, error } = await admin
    .from("memberships").update({ payment_status })
    .eq("id", membershipId).neq("payment_status", "paid")
    .select("id");
  if (error) return { error: error.message };
  if (!moved?.length) return { error: REFUND_NOT_SUPPORTED };
  revalidatePath(`/site/${siteId}/members`);
  return { success: true };
}

const REFUND_NOT_SUPPORTED =
  "Membership yang sudah lunas tidak bisa diubah statusnya. Refund membership belum punya " +
  "kebijakan dan jurnal balik di buku besar, jadi belum bisa dicatat dari sini.";
