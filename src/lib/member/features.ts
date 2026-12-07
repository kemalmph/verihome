/**
 * Member features that are planned but switched off (docs/rencana-panel-member.md
 * "D. Fitur yang dimatikan", owner's decision #5: hidden entirely).
 *
 * A code constant, not a setting: turning one on is a deliberate deploy with
 * its tests. While a flag is false its buttons, cards and routes are not
 * rendered and no server action exists for it. When one is built, every
 * action it adds must check its flag on the server, not only the page.
 */
export const MEMBER_FEATURES = {
  /** Booking a member unit from the site's member pages (phase 5). */
  booking: false,
  /** Paying a bill online: payment proof, then Cosystem Pay (phase 6). */
  onlinePayment: false,
} as const;

export type MemberFeature = keyof typeof MEMBER_FEATURES;
