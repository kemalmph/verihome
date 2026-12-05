import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Building a membership row — shared by createMembership (one person) and
 * the group actions (many at once), so the rules live in one place:
 *
 *  - entitlements are COPIED from the plan at sale, never read through it;
 *  - the plan must be this site's or sold at every site, and still sold;
 *  - the holder is an active site member, and their name and contact are
 *    copied onto the row for create_unit_reservation_if_available;
 *  - payment_status is always 'unpaid': only settle_membership_payment may
 *    make it paid, because that is what posts the fee to the ledger.
 *
 * Server only: callers have already checked site access.
 */

export interface PlanSnapshot {
  plan_id: string | null;
  price: number;
  period: string;
  day_passes_per_month: number;
  meeting_room_hours_per_month: number;
  hot_desk_included: boolean;
  discount_pct: number;
  mail_handling: boolean;
  address_use: boolean;
  /** HPP per period, copied for margin (20261205090000). */
  cost_price: number;
}

export async function planSnapshot(
  admin: SupabaseClient,
  siteId: string,
  planId: string | null,
  priceOverride: number | null,
  periodWithoutPlan = "monthly",
): Promise<{ snapshot: PlanSnapshot } | { error: string }> {
  if (!planId) {
    return {
      snapshot: {
        plan_id: null,
        price: priceOverride ?? 0,
        period: periodWithoutPlan === "yearly" ? "yearly" : "monthly",
        day_passes_per_month: 0,
        meeting_room_hours_per_month: 0,
        hot_desk_included: false,
        discount_pct: 0,
        mail_handling: false,
        address_use: false,
        cost_price: 0,
      },
    };
  }
  const { data: plan } = await admin.from("membership_plans").select("*").eq("id", planId).maybeSingle();
  // This site's plan, or one sold at every site. Another site's plan is
  // not-found — the same as a plan that does not exist.
  if (!plan || (plan.site_id !== null && plan.site_id !== siteId)) return { error: "Not found." };
  if (plan.status !== "active") return { error: `Paket "${plan.name}" sudah tidak dijual.` };
  return {
    snapshot: {
      plan_id: plan.id,
      price: priceOverride ?? Number(plan.price),
      period: plan.period,
      day_passes_per_month: Number(plan.day_passes_per_month),
      meeting_room_hours_per_month: Number(plan.meeting_room_hours_per_month),
      hot_desk_included: plan.hot_desk_included,
      discount_pct: Number(plan.discount_pct),
      mail_handling: plan.mail_handling,
      address_use: plan.address_use,
      cost_price: Number(plan.cost_price ?? 0),
    },
  };
}

export interface MemberHolder {
  id: string;
  user_id: string;
  status: string;
  company_name: string | null;
  group_id: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
}

/** Site members of THIS site, by id. Ids from another site simply do not come back. */
export async function loadHolders(
  admin: SupabaseClient,
  siteId: string,
  memberIds: string[],
): Promise<MemberHolder[]> {
  if (memberIds.length === 0) return [];
  const { data } = await admin
    .from("site_members")
    .select("id, user_id, status, company_name, group_id, users!site_members_user_id_fkey(name, email, phone_whatsapp)")
    .eq("site_id", siteId)
    .in("id", memberIds);
  return (data ?? []).map((sm) => {
    const u = (Array.isArray(sm.users) ? sm.users[0] : sm.users) as
      { name: string | null; email: string | null; phone_whatsapp: string | null } | null;
    return {
      id: sm.id as string,
      user_id: sm.user_id as string,
      status: sm.status as string,
      company_name: (sm.company_name as string) ?? null,
      group_id: (sm.group_id as string) ?? null,
      name: u?.name ?? null,
      email: u?.email ?? null,
      phone: u?.phone_whatsapp ?? null,
    };
  });
}

const used = new Set<string>();

/** MB-YYYYMMDD-XXXX, not repeated within this server process. The UNIQUE key is the real guard. */
export function newMembershipCode(): string {
  for (;;) {
    const code = `MB-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
      .toString(36).slice(2, 6).toUpperCase().padEnd(4, "0")}`;
    if (!used.has(code)) { used.add(code); return code; }
  }
}

export interface MembershipInput {
  starts_on: string;
  ends_on: string;
  status: "pending" | "active";
  company_name: string | null;
  contract_ref?: string | null;
  notes?: string | null;
  group_id?: string | null;
}

/** One insertable row. Always unpaid — see the header. */
export function membershipRow(siteId: string, holder: MemberHolder, snap: PlanSnapshot, input: MembershipInput) {
  return {
    membership_code: newMembershipCode(),
    site_id: siteId,
    site_member_id: holder.id,
    user_id: holder.user_id,
    // Kept on the membership for the booking function, which names the holder
    // of a members-only booking from these (20261201200000).
    member_name: holder.name ?? holder.email,
    member_contact: holder.phone ?? holder.email,
    company_name: input.company_name,
    group_id: input.group_id ?? null,
    starts_on: input.starts_on,
    ends_on: input.ends_on,
    status: input.status,
    payment_status: "unpaid",
    contract_ref: input.contract_ref ?? null,
    notes: input.notes ?? null,
    ...snap,
  };
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export function validPeriod(starts_on: string | null, ends_on: string | null): string | null {
  if (!starts_on || !ends_on) return "Tanggal mulai dan selesai harus diisi.";
  if (!YMD.test(starts_on) || !YMD.test(ends_on)) return "Tanggal tidak valid.";
  if (ends_on < starts_on) return "Tanggal selesai tidak boleh sebelum tanggal mulai.";
  return null;
}

/** The day after `ymd`, and the last day of a term of one period starting then. */
export function nextTerm(prevEnd: string, period: string): { starts_on: string; ends_on: string } {
  const start = new Date(`${prevEnd}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + 1);
  // Anchor to the start, like membership_periods: 31 Jan + 1 month → 28 Feb,
  // so the term ends the day before the same date a period later.
  const end = new Date(start);
  const months = period === "yearly" ? 12 : 1;
  const day = start.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  const lastOfMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastOfMonth));
  end.setUTCDate(end.getUTCDate() - 1);
  const f = (d: Date) => d.toISOString().slice(0, 10);
  return { starts_on: f(start), ends_on: f(end) };
}
