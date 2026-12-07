import type { StringKey } from "@/lib/i18n/strings";

/**
 * The menu inside one site's member pages (/account/site/[id]/…): in the
 * sidebar under the site's name on a desktop, as a bar at the bottom on a
 * phone. Phase 3 has Dashboard, Event and Peraturan; phase 4 adds Tagihan and
 * Membership — the only two an inactive member keeps (owner's decision #2),
 * so for now an inactive member gets no sub-menu at all.
 */
export interface MemberSiteNavItem {
  /** Path below /account/site/[id]; "" is the dashboard. */
  seg: string;
  icon: string;
  labelKey: StringKey;
  /** Also open to an inactive member. */
  inactive?: boolean;
}

export const MEMBER_SITE_NAV: readonly MemberSiteNavItem[] = [
  { seg: "", icon: "space_dashboard", labelKey: "member.nav.dashboard" },
  { seg: "event", icon: "event", labelKey: "member.nav.events" },
  { seg: "peraturan", icon: "gavel", labelKey: "member.nav.rules" },
];

export const memberSiteNavFor = (status: "active" | "inactive") =>
  MEMBER_SITE_NAV.filter((i) => status === "active" || i.inactive);

export const memberSiteHref = (siteId: string, seg: string) => `/account/site/${siteId}${seg ? `/${seg}` : ""}`;
