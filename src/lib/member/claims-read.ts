import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MemberKey } from "@/lib/member/bills-read";

/**
 * Payment proof (site_payment_claims, 20261230090000) as the member and as
 * the staff read it. Not a server action: each caller has already decided
 * who may read — requireSiteMember for the member's own list, site.billing
 * for the staff queue.
 */

/** The channels a member may send proof for: active, manual, on the invoice, ticked. */
export interface ProofChannel { id: string; label: string; method: string }

export async function proofChannels(siteId: string): Promise<ProofChannel[]> {
  const { data } = await createAdminClient().from("site_payment_channels")
    .select("id, label, method")
    .eq("site_id", siteId).eq("is_active", true).eq("kind", "manual")
    .eq("show_on_invoice", true).eq("accepts_proof", true)
    .order("sort_order").order("created_at");
  return (data ?? []) as ProofChannel[];
}

export interface ClaimRow {
  id: string;
  kind: "folio" | "reservation" | "membership";
  /** What it paid for, in words. */
  target: string;
  amount: number;
  paidOn: string;
  channel: string;
  note: string | null;
  status: "submitted" | "accepted" | "rejected";
  rejectReason: string | null;
  createdAt: string;
}

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

const CLAIM_COLUMNS =
  "id, target_kind, amount, paid_on, note, status, reject_reason, created_at, " +
  "site_payment_channels!site_payment_claims_channel_fkey(label), " +
  "unit_reservations(reservation_code, lettable_units(name)), reservation_instalments(seq), " +
  "memberships(membership_code, membership_plans(name))";

type RawClaim = Record<string, unknown>;

function toRow(c: RawClaim): ClaimRow {
  const res = one(c.unit_reservations as { reservation_code: string; lettable_units: { name: string } | { name: string }[] | null } | null);
  const inst = one(c.reservation_instalments as { seq: number } | null);
  const ms = one(c.memberships as { membership_code: string; membership_plans: { name: string } | { name: string }[] | null } | null);
  const kind = c.target_kind as ClaimRow["kind"];
  const target = kind === "folio" ? "Folio"
    : kind === "reservation"
      ? `${one(res?.lettable_units)?.name ?? "Kontrak"}${inst ? ` · Termin ${inst.seq}` : ""} (${res?.reservation_code ?? "—"})`
      : `${one(ms?.membership_plans)?.name ?? "Membership"} (${ms?.membership_code ?? "—"})`;
  return {
    id: c.id as string,
    kind,
    target,
    amount: Number(c.amount),
    paidOn: c.paid_on as string,
    channel: one(c.site_payment_channels as { label: string } | null)?.label ?? "—",
    note: (c.note as string | null) ?? null,
    status: c.status as ClaimRow["status"],
    rejectReason: (c.reject_reason as string | null) ?? null,
    createdAt: c.created_at as string,
  };
}

/** The member's own claims at this site, newest first. */
export async function myClaims(k: MemberKey, limit = 20): Promise<ClaimRow[]> {
  const { data } = await createAdminClient().from("site_payment_claims")
    .select(CLAIM_COLUMNS)
    .eq("site_id", k.siteId)
    .eq("site_member_id", k.memberId)
    .eq("submitted_by", k.userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as unknown as RawClaim[]).map(toRow);
}

/** How many of the member's claims at this site still wait for staff. */
export async function myOpenClaimCount(k: MemberKey): Promise<number> {
  const { count } = await createAdminClient().from("site_payment_claims")
    .select("id", { count: "exact", head: true })
    .eq("site_id", k.siteId).eq("site_member_id", k.memberId).eq("status", "submitted");
  return count ?? 0;
}

export interface QueueRow extends ClaimRow {
  member: string;
  /** Null for a marketplace guest's proof on their booking (Tahap 3): not a member. */
  memberId: string | null;
  /** The booking, for a marketplace guest's proof. */
  reservationCode: string | null;
}

/** Claims waiting at a site, oldest first. The caller has checked site.billing. */
export async function siteClaimQueue(siteId: string): Promise<QueueRow[]> {
  const { data } = await createAdminClient().from("site_payment_claims")
    .select(`${CLAIM_COLUMNS}, site_member_id, site_members(users!site_members_user_id_fkey(name, email)), guest:unit_reservations(tenant_name, reservation_code)`)
    .eq("site_id", siteId)
    .eq("status", "submitted")
    .order("created_at", { ascending: true })
    .limit(100);
  return ((data ?? []) as unknown as RawClaim[]).map((c) => {
    const sm = one(c.site_members as { users: { name: string | null; email: string | null } | { name: string | null; email: string | null }[] | null } | null);
    const u = one(sm?.users);
    const g = one(c.guest as { tenant_name: string | null; reservation_code: string } | null);
    const memberId = (c.site_member_id as string | null) ?? null;
    return {
      ...toRow(c),
      member: memberId ? (u?.name || u?.email || "—") : `${g?.tenant_name || "Tamu"} (tamu marketplace)`,
      memberId,
      reservationCode: memberId ? null : g?.reservation_code ?? null,
    };
  });
}
