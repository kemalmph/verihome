import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Reading a member folio (20261202090000) without an access check, shared by
 * the staff actions (folio-actions.ts, which check site access first), the
 * public statement page reached by a sent link (/tagihan/<token>), and the
 * monthly statement email (cron). Nothing here writes.
 */

export type FolioHolder = { kind: "member" | "group"; id: string };

export interface FolioAdjustment {
  id: string;
  kind: "correction" | "refund";
  amount: number;
  reason: string;
  created_at: string;
}

export interface FolioCharge {
  id: string;
  description: string;
  amount: number;
  paid_amount: number;
  /** Taken off by corrections (20261202120000). */
  adjusted_amount: number;
  /** Paid back by refunds. */
  refunded_amount: number;
  adjustments: FolioAdjustment[];
  status: "pending" | "open" | "paid" | "void";
  created_at: string;
  posted_at: string | null;
  /** Where it came from: a booking code (links to its page) or a sale code. */
  booking_code: string | null;
  sale_code: string | null;
  /** For a sale: its lines, "2× Kopi, 10× Print". */
  detail: string | null;
}

export interface FolioPayment { id: string; amount: number; paid_on: string; notes: string | null }

export interface Folio {
  holder: FolioHolder;
  name: string;
  /** Member: their group's name, if any. Group: its invoice name. */
  sub: string | null;
  credit_limit: number | null;
  /** Posted and unpaid. */
  owed: number;
  /** Bookings not yet used (nothing posted). */
  pending: number;
  charges: FolioCharge[];
  payments: FolioPayment[];
}

export interface FolioSummary { holder: FolioHolder; name: string; owed: number; pending: number; credit_limit: number | null }

const one = <T,>(v: unknown) => (Array.isArray(v) ? (v[0] ?? null) : v) as T | null;
const holderCol = (h: FolioHolder) => (h.kind === "member" ? "site_member_id" : "group_id");

export async function holderInfo(siteId: string, h: FolioHolder) {
  const admin = createAdminClient();
  if (h.kind === "member") {
    const { data: m } = await admin.from("site_members")
      .select("id, site_id, user_id, credit_limit, group_id, site_member_groups(name)")
      .eq("id", h.id).eq("site_id", siteId).maybeSingle();
    if (!m) return null;
    const { data: u } = await admin.from("users").select("name, email").eq("id", m.user_id).maybeSingle();
    return {
      name: (u?.name as string | null) ?? (u?.email as string | null) ?? "Member",
      sub: one<{ name: string }>(m.site_member_groups)?.name ?? null,
      credit_limit: m.credit_limit === null ? null : Number(m.credit_limit),
    };
  }
  const { data: g } = await admin.from("site_member_groups")
    .select("id, name, billing_name, credit_limit").eq("id", h.id).eq("site_id", siteId).maybeSingle();
  if (!g) return null;
  return { name: g.name as string, sub: (g.billing_name as string | null) ?? null, credit_limit: g.credit_limit === null ? null : Number(g.credit_limit) };
}

/**
 * A folio, with NO access check: callers check it (getFolio) or hold a
 * statement token (the public page) or are the cron. Null for a holder that
 * is not of this site.
 */
export async function loadFolio(siteId: string, holder: FolioHolder): Promise<Folio | null> {
  const info = await holderInfo(siteId, holder);
  if (!info) return null;
  const admin = createAdminClient();
  const [{ data: charges }, { data: payments }] = await Promise.all([
    admin.from("folio_charges")
      .select("id, description, amount, paid_amount, adjusted_amount, refunded_amount, status, created_at, posted_at, unit_reservations(reservation_code), site_sales(sale_code, site_sale_items(name, qty)), folio_adjustments(id, kind, amount, reason, created_at)")
      .eq("site_id", siteId).eq(holderCol(holder), holder.id)
      .order("created_at", { ascending: false }),
    admin.from("folio_payments").select("id, amount, paid_on, notes")
      .eq("site_id", siteId).eq(holderCol(holder), holder.id)
      .order("paid_on", { ascending: false }).order("created_at", { ascending: false }),
  ]);
  const list: FolioCharge[] = (charges ?? []).map((c) => {
    const r = one<{ reservation_code: string }>(c.unit_reservations);
    const s = one<{ sale_code: string; site_sale_items: { name: string; qty: number }[] }>(c.site_sales);
    return {
      id: c.id, description: c.description, amount: Number(c.amount), paid_amount: Number(c.paid_amount),
      adjusted_amount: Number(c.adjusted_amount), refunded_amount: Number(c.refunded_amount),
      adjustments: ((c.folio_adjustments ?? []) as { id: string; kind: "correction" | "refund"; amount: number; reason: string; created_at: string }[])
        .map((a) => ({ ...a, amount: Number(a.amount) }))
        .sort((a, z) => a.created_at.localeCompare(z.created_at)),
      status: c.status as FolioCharge["status"], created_at: c.created_at, posted_at: c.posted_at,
      booking_code: r?.reservation_code ?? null, sale_code: s?.sale_code ?? null,
      detail: s ? s.site_sale_items.map((l) => `${Number(l.qty).toLocaleString("id-ID")}× ${l.name}`).join(", ") : null,
    };
  });
  return {
    holder, ...info,
    owed: list.filter((c) => c.status === "open").reduce((n, c) => n + c.amount - c.paid_amount - c.adjusted_amount, 0),
    pending: list.filter((c) => c.status === "pending").reduce((n, c) => n + c.amount, 0),
    charges: list,
    payments: (payments ?? []).map((p) => ({ id: p.id, amount: Number(p.amount), paid_on: p.paid_on, notes: p.notes })),
  };
}

export interface StatementLine {
  date: string;
  kind: "charge" | "payment" | "correction" | "refund";
  description: string;
  /** Effect on what the holder owes: + charge, − payment / correction, 0 refund. */
  amount: number;
  effect: number;
}

export interface FolioStatement {
  folio: Folio;
  from: string;
  to: string;
  opening: number;
  lines: StatementLine[];
  closing: number;
  /** Charges not yet due (bookings not used, membership months not served). */
  upcoming: { description: string; amount: number }[];
}

/**
 * A statement for printing (20261202120000): opening balance, every movement
 * between from and to (Jakarta dates, inclusive), closing balance. Built from
 * the folio's own rows, which mirror its ledger entries one for one.
 */
export function buildStatement(folio: Folio, from: string, to: string): FolioStatement {
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(iso));
  const all: StatementLine[] = [];
  for (const c of folio.charges) {
    if (c.posted_at) {
      all.push({ date: day(c.posted_at), kind: "charge", description: c.detail ? `${c.description} — ${c.detail}` : c.description, amount: c.amount, effect: c.amount });
    }
    for (const a of c.adjustments) {
      all.push({
        date: day(a.created_at), kind: a.kind,
        description: `${a.kind === "correction" ? "Koreksi" : "Refund"} ${c.description}: ${a.reason}`,
        amount: a.amount, effect: a.kind === "correction" ? -a.amount : 0,
      });
    }
  }
  for (const p of folio.payments) {
    all.push({ date: p.paid_on, kind: "payment", description: p.notes ? `Pembayaran — ${p.notes}` : "Pembayaran", amount: p.amount, effect: -p.amount });
  }
  all.sort((a, z) => a.date.localeCompare(z.date) || (a.kind === "payment" ? 1 : 0) - (z.kind === "payment" ? 1 : 0));
  const opening = all.filter((l) => l.date < from).reduce((n, l) => n + l.effect, 0);
  const lines = all.filter((l) => l.date >= from && l.date <= to);
  const closing = opening + lines.reduce((n, l) => n + l.effect, 0);
  return {
    folio, from, to, opening, lines, closing,
    upcoming: folio.charges.filter((c) => c.status === "pending").map((c) => ({ description: c.description, amount: c.amount })),
  };
}
