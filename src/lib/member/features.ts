/**
 * Member features that are planned but switched off (docs/rencana-panel-member.md
 * "D. Fitur yang dimatikan", owner's decision #5: hidden entirely).
 *
 * Turned on: booking (phase 5). Built but off: paymentProof (phase 6).
 * Not built: onlinePayment (Cosystem Pay).
 *
 * A code constant, not a setting: turning one on is a deliberate deploy with
 * its tests. While a flag is false its buttons, cards and routes are not
 * rendered and no server action exists for it. When one is built, every
 * action it adds must check its flag on the server, not only the page.
 */
export const MEMBER_FEATURES = {
  /**
   * Booking a unit from the site's member pages (phase 5). On since
   * 13 Dec 2026 (owner: "Fase 5 saja dulu", paid by the manual channels).
   */
  booking: true,
  /**
   * Payment proof (phase 6, rencana-pembayaran-site phase 2): a member sends
   * a photo of a manual payment from the Tagihan page; staff accept it in
   * Billing › Konfirmasi pembayaran. Built 13 Dec 2026, off until the owner
   * turns it on (owner: "Fase 5 saja dulu"). Also hides the "Terima bukti
   * bayar" box on a payment channel, which has no effect while this is off.
   */
  paymentProof: false,
  /**
   * Paying a bill online through Cosystem Pay (rencana-pembayaran-site
   * phase 3). Not built: waits for the owner's decisions #1, #4 and #5.
   */
  onlinePayment: false,
} as const;

export type MemberFeature = keyof typeof MEMBER_FEATURES;
