/**
 * Payment proof from a member (phase 6 of docs/rencana-panel-member.md;
 * phase 2 of docs/rencana-pembayaran-site.md). Pure: no database, no clock —
 * scripts/test-payment-claims.js checks every rule.
 *
 * A claim says "I paid this, through that channel, on that day" for one of
 * the member's own bills at one site. It is a request: nothing is recorded
 * until staff accept it, and accepting goes through the same action and the
 * same ledger function as a payment the staff type in themselves.
 */

/** What a claim may pay for — one of the member's own bills at the site. */
export type ClaimTargetKind = "folio" | "reservation" | "membership";

export interface ClaimTarget {
  /** Opaque to the browser; resolved again on the server (claimTargetFor). */
  token: string;
  kind: ClaimTargetKind;
  /** "Folio", "Kamar 3 · Termin 2/4", "Coworking Bulanan". */
  label: string;
  /** What is owed on it now. */
  owed: number;
  /** The amount must be exactly `owed` (an instalment, a whole membership). */
  exact: boolean;
  /** Ids the server records; never sent to the browser. */
  ids: { reservationId?: string; instalmentId?: string; membershipId?: string };
}

/** How far back a payment date may be. */
export const CLAIM_MAX_AGE_DAYS = 60;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Rupiah as typed: "1.500.000", "1500000", "Rp 1.500.000". */
export function parseRupiah(v: unknown): number | null {
  const raw = String(v ?? "").replace(/[^\d]/g, "");
  if (!raw || raw.length > 12) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export interface ClaimInput {
  amount: number;
  paidOn: string;
  note: string | null;
}

/** The member's typed fields, checked against the bill they chose. */
export function readClaim(
  raw: { amount: unknown; paidOn: unknown; note: unknown },
  target: Pick<ClaimTarget, "owed" | "exact">,
  today: string,
): ClaimInput | { error: string } {
  const amount = parseRupiah(raw.amount);
  if (amount === null) return { error: "Isi jumlah yang Anda bayar." };
  if (target.owed <= 0) return { error: "Tagihan ini sudah tidak ada sisanya." };
  if (target.exact && amount !== target.owed) {
    return { error: `Tagihan ini dibayar sebesar nilainya: Rp${target.owed.toLocaleString("id-ID")}.` };
  }
  if (amount > target.owed) return { error: `Melebihi sisa tagihan (Rp${target.owed.toLocaleString("id-ID")}).` };
  const paidOn = String(raw.paidOn ?? "").trim();
  if (!DATE.test(paidOn)) return { error: "Isi tanggal bayar." };
  if (paidOn > today) return { error: "Tanggal bayar tidak boleh di masa depan." };
  if (daysBetween(paidOn, today) > CLAIM_MAX_AGE_DAYS) {
    return { error: `Tanggal bayar paling lama ${CLAIM_MAX_AGE_DAYS} hari yang lalu. Untuk yang lebih lama, hubungi site.` };
  }
  const note = String(raw.note ?? "").replace(/\s+/g, " ").trim();
  if (note.length > 500) return { error: "Catatan maksimal 500 karakter." };
  return { amount, paidOn, note: note || null };
}

/**
 * Whether the site can take this claim at all. A site run for someone else
 * records no folio or contract payment until the revenue share is decided
 * (§20.7) — a claim it could never accept is refused up front.
 */
export function claimableAtSite(kind: ClaimTargetKind, siteHasOwner: boolean): string | null {
  if (siteHasOwner && kind !== "membership") {
    return "Pembayaran ini belum bisa dikonfirmasi lewat aplikasi di site ini. Tunjukkan bukti bayarnya langsung ke site.";
  }
  return null;
}

/** The target the browser named, among the member's own — or null. */
export function claimTargetFor(token: unknown, targets: ClaimTarget[]): ClaimTarget | null {
  const t = String(token ?? "");
  return targets.find((x) => x.token === t) ?? null;
}

/** A rejection needs a reason the member can act on. */
export function readRejectReason(v: unknown): string | { error: string } {
  const r = String(v ?? "").replace(/\s+/g, " ").trim();
  if (r.length < 3) return { error: "Tulis alasan penolakan untuk member." };
  if (r.length > 500) return { error: "Alasan maksimal 500 karakter." };
  return r;
}
