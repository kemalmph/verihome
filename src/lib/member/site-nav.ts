import type { StringKey } from "@/lib/i18n/strings";
import { MEMBER_FEATURES, type MemberFeature } from "@/lib/member/features";

/**
 * The menu inside one site's member pages (/account/site/[id]/…): in the
 * sidebar under the site's name on a desktop, as a bar at the bottom on a
 * phone. An inactive member keeps Tagihan and Membership (owner's decision
 * #2: to settle what is left), plus the dashboard, which for them is only
 * the notice and the site's contact details. Booking (phase 5) is for active
 * members only, and only while MEMBER_FEATURES.booking is on.
 */
export interface MemberSiteNavItem {
  /** Path below /account/site/[id]; "" is the dashboard. */
  seg: string;
  icon: string;
  labelKey: StringKey;
  /** Also open to an inactive member. */
  inactive?: boolean;
  /** Shown only while this member feature is switched on (features.ts). */
  feature?: MemberFeature;
}

export const MEMBER_SITE_NAV: readonly MemberSiteNavItem[] = [
  { seg: "", icon: "space_dashboard", labelKey: "member.nav.dashboard", inactive: true },
  { seg: "booking", icon: "event_available", labelKey: "member.nav.booking", feature: "booking" },
  { seg: "tagihan", icon: "receipt_long", labelKey: "member.nav.bills", inactive: true },
  { seg: "membership", icon: "card_membership", labelKey: "member.nav.membership", inactive: true },
  { seg: "event", icon: "event", labelKey: "member.nav.events" },
  { seg: "peraturan", icon: "gavel", labelKey: "member.nav.rules" },
];

export const memberSiteNavFor = (status: "active" | "inactive") =>
  MEMBER_SITE_NAV.filter((i) => (status === "active" || i.inactive) && (!i.feature || MEMBER_FEATURES[i.feature]));

export const memberSiteHref = (siteId: string, seg: string) => `/account/site/${siteId}${seg ? `/${seg}` : ""}`;
