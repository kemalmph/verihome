import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { proofChannels, type ProofChannel } from "@/lib/member/claims-read";
import { sweepMarketplaceHolds } from "./booking-notify";

/**
 * A guest's own marketplace bookings (Tahap 3), for /account/bookings. The
 * caller passes the signed-in user's id; nothing here trusts the browser.
 */
export interface MyMarketplaceBooking {
  id: string;
  code: string;
  siteName: string;
  siteSlug: string;
  unitName: string;
  startsAt: string;
  endsAt: string;
  lettingMode: string;
  total: number;
  outstanding: number;
  status: string;
  paymentStatus: string;
  approval: "awaiting" | "approved" | "rejected" | null;
  expiresAt: string | null;
  rejectReason: string | null;
  /** Unpaid, not started, still active: the guest may cancel it. */
  cancellable: boolean;
  /** Approved and owing: proof of a transfer may be sent, to one of these channels. */
  proofChannels: ProofChannel[];
  /** A proof already waiting for the site. */
  proofWaiting: boolean;
  lastProofRejected: string | null;
}

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

/** Approved, active, owing: the bookings a guest may send transfer proof for. */
export const canSendProof = (r: { approval: string | null; status: string; payment_status: string }) =>
  r.approval === "approved" && (r.status === "pending" || r.status === "confirmed")
  && (r.payment_status === "unpaid" || r.payment_status === "partial");

export async function myMarketplaceBookings(userId: string): Promise<MyMarketplaceBooking[]> {
  const admin = createAdminClient();
  await sweepMarketplaceHolds(admin);
  const { data } = await admin.from("unit_reservations")
    .select("id, reservation_code, starts_at, ends_at, letting_mode, total_price, status, payment_status, approval, expires_at, reject_reason, event_id, lettable_units!inner(name, site_id, sites!inner(name, slug))")
    .eq("user_id", userId).eq("source", "marketplace")
    .order("starts_at", { ascending: false }).limit(50);
  const rows = data ?? [];
  const ids = rows.map((r) => r.id as string);
  const { data: claims } = ids.length
    ? await admin.from("site_payment_claims").select("reservation_id, status, reject_reason, created_at")
        .in("reservation_id", ids).eq("submitted_by", userId).order("created_at", { ascending: false })
    : { data: [] as { reservation_id: string; status: string; reject_reason: string | null; created_at: string }[] };
  const channelsBySite = new Map<string, ProofChannel[]>();
  const now = Date.now();

  const out: MyMarketplaceBooking[] = [];
  for (const r of rows) {
    const unit = one(r.lettable_units as unknown as { name: string; site_id: string; sites: unknown } | null)!;
    const site = one(unit.sites as { name: string; slug: string } | null)!;
    const mine = (claims ?? []).filter((c) => c.reservation_id === r.id);
    const proofable = canSendProof({ approval: r.approval as string | null, status: r.status as string, payment_status: r.payment_status as string });
    let paid = 0;
    if (proofable || r.payment_status === "partial") {
      const { data: p } = await admin.rpc("reservation_paid_total", { p_reservation_id: r.id });
      paid = Number(p ?? 0);
    }
    let channels: ProofChannel[] = [];
    if (proofable) {
      if (!channelsBySite.has(unit.site_id)) channelsBySite.set(unit.site_id, await proofChannels(unit.site_id));
      channels = channelsBySite.get(unit.site_id)!;
    }
    const total = Number(r.total_price ?? 0);
    out.push({
      id: r.id as string, code: r.reservation_code as string, siteName: site.name, siteSlug: site.slug, unitName: unit.name,
      startsAt: r.starts_at as string, endsAt: r.ends_at as string, lettingMode: r.letting_mode as string,
      total, outstanding: Math.max(0, total - paid),
      status: r.status as string, paymentStatus: r.payment_status as string,
      approval: (r.approval as MyMarketplaceBooking["approval"]) ?? null,
      expiresAt: (r.expires_at as string | null) ?? null, rejectReason: (r.reject_reason as string | null) ?? null,
      cancellable: (r.status === "pending" || r.status === "confirmed") && r.payment_status === "unpaid"
        && !r.event_id && Date.parse(r.starts_at as string) > now,
      proofChannels: channels,
      proofWaiting: mine.some((c) => c.status === "submitted"),
      lastProofRejected: mine[0]?.status === "rejected" ? (mine[0].reject_reason as string | null) ?? "" : null,
    });
  }
  return out;
}
