import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadFolio, type Folio } from "@/lib/coworking/folio-read";
import {
  contractDues, membershipDues, summarizeSiteBill,
  type ContractBillRow, type InstalmentRow, type MembershipBillRow, type PeriodRow, type SiteBill,
} from "./bill-rules";
import type { ClaimTarget } from "./claim-rules";

/**
 * Bills and the membership history a member reads about themselves at one
 * site (docs/rencana-panel-member.md phase 4). Same rules as account-read.ts:
 * every function takes the user id and site_members.id the session resolved
 * (requireSiteMember / myMemberSites) and filters by them; nothing is fetched
 * by a record id from a request. Not a server action.
 *
 * The folio is the member's own (holder 'member', owner's decision #4); the
 * team's folio stays with staff. credit_limit never leaves this file.
 */

export interface MemberKey { userId: string; siteId: string; memberId: string }

const jakartaYmd = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
/** The last day a contract covers (it ends 23:59:59 of that day, or at midnight after it). */
const lastDay = (endsAt: string) => jakartaYmd(new Date(new Date(endsAt).getTime() - 1000));

/** The member's personal folio at this site, without its credit limit. */
export async function memberFolio(k: MemberKey): Promise<Folio | null> {
  const folio = await loadFolio(k.siteId, { kind: "member", id: k.memberId });
  return folio ? { ...folio, credit_limit: null } : null;
}

/** The person's memberships at this site: held by the account, or by their own member row here. */
async function membershipRows(k: MemberKey) {
  const { data } = await createAdminClient().from("memberships")
    .select("id, membership_code, status, payment_status, price, starts_on, ends_on, period, user_id, site_member_id, membership_plans(name)")
    .eq("site_id", k.siteId)
    .or(`user_id.eq.${k.userId},site_member_id.eq.${k.memberId}`)
    .order("starts_on", { ascending: false })
    .limit(200);
  return (data ?? []).filter((m) => m.user_id === k.userId || m.site_member_id === k.memberId);
}

/** The person's monthly/lease contracts at this site, every status. */
async function contractRows(k: MemberKey) {
  const { data } = await createAdminClient().from("unit_reservations")
    .select("id, reservation_code, status, payment_status, starts_at, ends_at, total_price, lettable_units!inner(name, site_id)")
    .eq("user_id", k.userId)
    .eq("lettable_units.site_id", k.siteId)
    .in("letting_mode", ["monthly", "lease"])
    .order("starts_at", { ascending: false })
    .limit(200);
  return data ?? [];
}

/**
 * The three books, read once: the member's own folio, their contracts and
 * memberships outside it (what is already on the folio is dropped here, so
 * nothing is counted twice), with instalments and membership months.
 */
async function billBooks(k: MemberKey) {
  const admin = createAdminClient();
  const [folio, memberships, contracts] = await Promise.all([memberFolio(k), membershipRows(k), contractRows(k)]);

  const contractIds = contracts.map((c) => c.id as string);
  const membershipIds = memberships.map((m) => m.id as string);
  const [{ data: inst }, { data: pays }, { data: onFolioRes }, { data: periods }] = await Promise.all([
    contractIds.length
      ? admin.from("reservation_instalments").select("id, reservation_id, seq, due_date, amount, status").in("reservation_id", contractIds)
      : Promise.resolve({ data: [] }),
    contractIds.length
      ? admin.from("reservation_payments").select("reservation_id, amount").in("reservation_id", contractIds)
      : Promise.resolve({ data: [] }),
    // A contract billed through a folio is counted there, not here.
    contractIds.length
      ? admin.from("folio_charges").select("reservation_id").in("reservation_id", contractIds)
      : Promise.resolve({ data: [] }),
    membershipIds.length
      ? admin.from("membership_periods").select("id, membership_id, period_no, starts_on, amount, paid_at").in("membership_id", membershipIds)
      : Promise.resolve({ data: [] }),
  ]);
  const periodIds = (periods ?? []).map((p) => p.id as string);
  const { data: onFolioPeriods } = periodIds.length
    ? await admin.from("folio_charges").select("membership_period_id").in("membership_period_id", periodIds)
    : { data: [] };

  // A membership with any month on a folio is a folio membership: all its months are there.
  const folioPeriod = new Set((onFolioPeriods ?? []).map((r) => r.membership_period_id as string));
  const folioMembership = new Set((periods ?? []).filter((p) => folioPeriod.has(p.id as string)).map((p) => p.membership_id as string));
  const folioContract = new Set((onFolioRes ?? []).map((r) => r.reservation_id as string));

  const paidBy = new Map<string, number>();
  for (const p of pays ?? []) paidBy.set(p.reservation_id as string, (paidBy.get(p.reservation_id as string) ?? 0) + Number(p.amount));

  const contractBills: ContractBillRow[] = contracts.filter((c) => !folioContract.has(c.id as string)).map((c) => ({
    id: c.id as string,
    code: c.reservation_code as string,
    unit: one(c.lettable_units as unknown as { name: string })?.name ?? "—",
    status: c.status as string,
    payment_status: c.payment_status as string,
    starts_on: jakartaYmd(new Date(c.starts_at as string)),
    total: Number(c.total_price ?? 0),
    paid: paidBy.get(c.id as string) ?? 0,
  }));
  const membershipBills: MembershipBillRow[] = memberships.filter((m) => !folioMembership.has(m.id as string)).map((m) => ({
    id: m.id as string,
    code: m.membership_code as string,
    plan: one(m.membership_plans as unknown as { name: string })?.name ?? null,
    status: m.status as string,
    payment_status: m.payment_status as string,
    starts_on: m.starts_on as string,
    price: Number(m.price ?? 0),
  }));

  const monthRows: (PeriodRow & { id: string })[] = (periods ?? []).map((p) => ({
    id: p.id as string,
    membership_id: p.membership_id as string, period_no: Number(p.period_no), starts_on: p.starts_on as string,
    amount: Number(p.amount), paid_at: (p.paid_at as string | null) ?? null,
  }));
  return { folio, contractBills, instalments: (inst ?? []) as (InstalmentRow & { id: string })[], membershipBills, monthRows };
}

/** What is owed at this site outside the folio, plus the folio itself. */
export async function memberSiteBill(k: MemberKey, today = jakartaYmd(new Date())): Promise<{ folio: Folio | null; bill: SiteBill }> {
  const { folio, contractBills, instalments, membershipBills, monthRows } = await billBooks(k);
  const dues = [
    ...contractDues(contractBills, instalments),
    ...membershipDues(membershipBills, monthRows),
  ];
  return { folio, bill: summarizeSiteBill({ folioOwed: folio?.owed ?? 0, folioPending: folio?.pending ?? 0, dues }, today) };
}

/**
 * What the member may send payment proof for at this site (phase 6): their
 * folio while it owes, each instalment still due (exact), a contract without
 * a schedule (up to what is left), a membership paid outside the folio (all
 * of what is left, exact: the app settles memberships whole). Built from the
 * same books as the bill, so the two cannot disagree.
 */
export async function memberClaimTargets(k: MemberKey): Promise<ClaimTarget[]> {
  const { folio, contractBills, instalments, membershipBills, monthRows } = await billBooks(k);
  const out: ClaimTarget[] = [];
  if (folio && folio.owed > 0) {
    out.push({ token: "folio", kind: "folio", label: "Folio", owed: Math.round(folio.owed), exact: false, ids: {} });
  }
  for (const c of contractBills) {
    if (c.status === "cancelled" || c.status === "expired" || c.payment_status === "refunded") continue;
    const mine = instalments.filter((i) => i.reservation_id === c.id).sort((a, b) => a.seq - b.seq);
    if (mine.length) {
      for (const i of mine) {
        if (i.status !== "due") continue;
        out.push({
          token: `inst:${i.id}`, kind: "reservation", label: `${c.unit} · Termin ${i.seq}/${mine.length} (${c.code})`,
          owed: Math.round(Number(i.amount)), exact: true, ids: { reservationId: c.id, instalmentId: i.id },
        });
      }
    } else if (c.total - c.paid > 0) {
      out.push({
        token: `res:${c.id}`, kind: "reservation", label: `${c.unit} (${c.code})`,
        owed: Math.round(c.total - c.paid), exact: false, ids: { reservationId: c.id },
      });
    }
  }
  for (const m of membershipBills) {
    if (m.status === "cancelled" || m.payment_status === "paid" || m.payment_status === "refunded") continue;
    const months = monthRows.filter((p) => p.membership_id === m.id);
    const owed = months.length
      ? months.filter((p) => !p.paid_at).reduce((n, p) => n + Number(p.amount), 0)
      : Number(m.price);
    if (owed > 0) {
      out.push({
        token: `ms:${m.id}`, kind: "membership", label: `${m.plan ?? "Membership"} (${m.code})`,
        owed: Math.round(owed), exact: true, ids: { membershipId: m.id },
      });
    }
  }
  return out;
}

/** One bill per site for the home page — never added together. */
export const mySiteBills = cache(async (userId: string, sites: { siteId: string; memberId: string }[]) => {
  const today = jakartaYmd(new Date());
  const out = await Promise.all(sites.map(async (s) => [s.siteId, (await memberSiteBill({ userId, ...s }, today)).bill] as const));
  return new Map(out);
});

// ── Membership page: history, contracts, bookings ──────────────────────────

export interface MembershipHistoryRow {
  code: string;
  plan: string | null;
  startsOn: string;
  endsOn: string;
  period: string;
  status: "pending" | "active" | "expired" | "cancelled";
  paid: boolean;
}

export async function memberMembershipHistory(k: MemberKey): Promise<MembershipHistoryRow[]> {
  return (await membershipRows(k)).map((m) => ({
    code: m.membership_code as string,
    plan: one(m.membership_plans as unknown as { name: string })?.name ?? null,
    startsOn: m.starts_on as string,
    endsOn: m.ends_on as string,
    period: m.period as string,
    status: m.status as MembershipHistoryRow["status"],
    paid: m.payment_status === "paid",
  }));
}

export type ContractState = "draft" | "upcoming" | "running" | "ended" | "cancelled";
export interface ContractHistoryRow { code: string; unit: string; startsOn: string; endsOn: string; state: ContractState }

export async function memberContractHistory(k: MemberKey, today = jakartaYmd(new Date())): Promise<ContractHistoryRow[]> {
  return (await contractRows(k)).map((c) => {
    const startsOn = jakartaYmd(new Date(c.starts_at as string));
    const endsOn = lastDay(c.ends_at as string);
    const status = c.status as string;
    const state: ContractState =
      status === "cancelled" || status === "expired" ? "cancelled"
      : status === "completed" || endsOn < today ? "ended"
      : status === "pending" ? "draft"
      : startsOn > today ? "upcoming" : "running";
    return { code: c.reservation_code as string, unit: one(c.lettable_units as unknown as { name: string })?.name ?? "—", startsOn, endsOn, state };
  });
}

export interface MemberBookingRow { code: string; unit: string; startsAt: string; endsAt: string; status: string; mode: "hourly" | "daily" }

/** Hourly and daily bookings the person holds at this site: upcoming, and the last 90 days. */
export async function memberBookings(k: MemberKey, now = new Date()): Promise<MemberBookingRow[]> {
  const since = new Date(now.getTime() - 90 * 86_400_000).toISOString();
  const { data } = await createAdminClient().from("unit_reservations")
    .select("reservation_code, starts_at, ends_at, status, letting_mode, lettable_units!inner(name, site_id)")
    .eq("user_id", k.userId)
    .eq("lettable_units.site_id", k.siteId)
    .in("letting_mode", ["hourly", "daily"])
    .in("status", ["pending", "confirmed", "completed", "cancelled"])
    .gte("ends_at", since)
    .order("starts_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((r) => ({
    code: r.reservation_code as string,
    unit: one(r.lettable_units as unknown as { name: string })?.name ?? "—",
    startsAt: r.starts_at as string,
    endsAt: r.ends_at as string,
    status: r.status as string,
    mode: r.letting_mode === "daily" ? "daily" : "hourly",
  }));
}
