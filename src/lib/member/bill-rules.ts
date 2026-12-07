/**
 * What a member owes at one site, from rows already read (phase 4 of
 * docs/rencana-panel-member.md). Pure: no database, no clock — the caller
 * passes today's Jakarta date — so scripts/test-member-bills.js can check it.
 *
 * A member pays a site through three books, and the page must not show "Rp0"
 * while rent is due:
 *
 *   folio        the personal folio (holder 'member'; owner's decision #4:
 *                never the team's). Open charges are owed now; pending ones
 *                (a booking not yet used, a membership month not yet served)
 *                are upcoming.
 *   contract     a monthly/lease contract outside the folio. With a schedule,
 *                each instalment still 'due' is owed on its date. Without
 *                one, whatever is left of the total is owed from the first
 *                day.
 *   membership   a membership paid outside the folio, month by month
 *                (membership_periods): an unpaid month is owed from its
 *                first day.
 *
 * Something already on the folio is never counted again from its own table
 * (the readers drop those rows). Nothing here is summed across sites: every
 * site is a different payee.
 */

export type DueSource = "contract" | "membership";

/** One amount owed outside the folio. */
export interface DueItem {
  source: DueSource;
  /** Contract or membership code. */
  code: string;
  /** Unit name or plan name. */
  label: string;
  /** "Termin 2/4", "Bulan 3", or null for a contract without a schedule. */
  part: { kind: "instalment" | "month"; no: number; of: number | null } | null;
  /** The day it is owed (Jakarta). */
  dueOn: string;
  amount: number;
}

export interface InstalmentRow { reservation_id: string; seq: number; due_date: string; amount: number; status: string }
export interface ContractBillRow {
  id: string;
  code: string;
  unit: string;
  status: string;
  payment_status: string;
  starts_on: string;
  total: number;
  /** Money received on it (reservation_payments). */
  paid: number;
}
export interface PeriodRow { membership_id: string; period_no: number; starts_on: string; amount: number; paid_at: string | null }
export interface MembershipBillRow {
  id: string;
  code: string;
  plan: string | null;
  status: string;
  payment_status: string;
  starts_on: string;
  price: number;
}

const DEAD = new Set(["cancelled", "expired"]);

/** Contract amounts still owed, from its schedule or (without one) its remaining total. */
export function contractDues(contracts: ContractBillRow[], instalments: InstalmentRow[]): DueItem[] {
  const out: DueItem[] = [];
  for (const c of contracts) {
    // A cancelled or expired draft owes nothing; a completed contract can
    // still have a termin left unpaid.
    if (DEAD.has(c.status) || c.payment_status === "refunded") continue;
    const mine = instalments.filter((i) => i.reservation_id === c.id);
    if (mine.length) {
      const of = mine.length;
      for (const i of mine) {
        if (i.status !== "due") continue;
        out.push({ source: "contract", code: c.code, label: c.unit, part: { kind: "instalment", no: i.seq, of }, dueOn: i.due_date, amount: Number(i.amount) });
      }
      continue;
    }
    if (c.payment_status === "paid") continue;
    const left = Number(c.total) - Number(c.paid);
    if (left > 0) out.push({ source: "contract", code: c.code, label: c.unit, part: null, dueOn: c.starts_on, amount: left });
  }
  return out;
}

/** Unpaid membership months outside the folio. */
export function membershipDues(memberships: MembershipBillRow[], periods: PeriodRow[]): DueItem[] {
  const out: DueItem[] = [];
  for (const m of memberships) {
    if (m.status === "cancelled" || m.payment_status === "paid" || m.payment_status === "refunded") continue;
    const mine = periods.filter((p) => p.membership_id === m.id);
    if (!mine.length) {
      // An old membership without month rows: its price, owed from the start.
      if (Number(m.price) > 0) out.push({ source: "membership", code: m.code, label: m.plan ?? m.code, part: null, dueOn: m.starts_on, amount: Number(m.price) });
      continue;
    }
    for (const p of mine) {
      if (p.paid_at || Number(p.amount) <= 0) continue;
      out.push({ source: "membership", code: m.code, label: m.plan ?? m.code, part: { kind: "month", no: p.period_no, of: mine.length }, dueOn: p.starts_on, amount: Number(p.amount) });
    }
  }
  return out;
}

export interface SiteBill {
  /** Owed now: open folio charges plus everything outside the folio due by today. */
  owedNow: number;
  /** Of which past its date (outside the folio; the folio has no due date). */
  overdue: number;
  /** Not yet owed: pending folio charges and later instalments/months. */
  upcoming: number;
  /** Outside the folio, due by today, oldest first. */
  dueItems: DueItem[];
  /** Outside the folio, later, soonest first. */
  laterItems: DueItem[];
}

export function summarizeSiteBill(input: { folioOwed: number; folioPending: number; dues: DueItem[] }, today: string): SiteBill {
  const byDate = (a: DueItem, b: DueItem) => a.dueOn.localeCompare(b.dueOn) || a.code.localeCompare(b.code);
  const dueItems = input.dues.filter((d) => d.dueOn <= today).sort(byDate);
  const laterItems = input.dues.filter((d) => d.dueOn > today).sort(byDate);
  const sum = (xs: DueItem[]) => xs.reduce((n, d) => n + d.amount, 0);
  return {
    // A folio in credit (overpaid) does not cancel rent that is due.
    owedNow: Math.max(0, input.folioOwed) + sum(dueItems),
    overdue: sum(dueItems.filter((d) => d.dueOn < today)),
    upcoming: Math.max(0, input.folioPending) + sum(laterItems),
    dueItems,
    laterItems,
  };
}

/** Statement period: a whole month "YYYY-MM" up to today; anything else is the current month. */
export function statementPeriod(month: string | undefined, today: string): { month: string; from: string; to: string } {
  const current = today.slice(0, 7);
  const m = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= current ? month : current;
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const end = `${m}-${String(last).padStart(2, "0")}`;
  return { month: m, from: `${m}-01`, to: end < today ? end : today };
}

/** The months a member can pick: from the month they joined (at most 24 back) to this one, newest first. */
export function statementMonths(joinedOn: string, today: string): string[] {
  const out: string[] = [];
  let [y, m] = today.slice(0, 7).split("-").map(Number);
  const first = joinedOn.slice(0, 7);
  while (out.length < 24) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    out.push(ym);
    if (ym <= first) break;
    m -= 1;
    if (m === 0) { m = 12; y -= 1; }
  }
  return out;
}
