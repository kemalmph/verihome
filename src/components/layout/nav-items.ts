import type { StringKey } from "@/lib/i18n/strings";

/**
 * The public header's menu, shared by the desktop dropdowns and the phone
 * panel so the two cannot drift apart.
 *
 * Product / Solutions / Pricing / Resources come from the V7 copy. Where the
 * copy names something that does not exist yet, the link goes to the
 * nearest real thing rather than to a 404:
 *   - Pricing: there is no pricing page; plans are quoted → /contact. Since
 *     10 Dec 2026 (owner) it sits inside Product, not on the bar.
 *   - Resources: removed 1 Dec 2026. It held only the marketplace and
 *     list-your-property (both moved to the footer, marked "alpha") and
 *     Contact, which Pricing and the footer already reach.
 * The Product and Solutions anchors live on /for-operators (the old
 * homepage). Every in-page anchor here must exist there —
 * scripts/test-homepage-links.js checks it.
 */
export type NavLink = { href: string; label: StringKey; blurb?: StringKey; alpha?: boolean };
export type NavEntry =
  | { kind: "link"; href: string; label: StringKey }
  | { kind: "menu"; label: StringKey; items: NavLink[] };

export const PUBLIC_NAV: NavEntry[] = [
  {
    kind: "menu",
    label: "nav.product",
    items: [
      { href: "/for-operators", label: "nav.forOperators", blurb: "nav.forOperatorsBlurb" },
      { href: "/for-operators#features", label: "nav.p.features", blurb: "nav.p.featuresBlurb" },
      { href: "/for-operators#platform", label: "nav.p.platform", blurb: "nav.p.platformBlurb" },
      { href: "/contact", label: "nav.pricing", blurb: "nav.p.pricingBlurb" },
      // The bar's own "Listings" link went on 10 Dec 2026 (owner); the
      // marketplace is reached from here instead, still marked alpha.
      { href: "/listings", label: "nav.r.marketplace", blurb: "nav.p.marketplaceBlurb", alpha: true },
    ],
  },
  {
    kind: "menu",
    label: "nav.solutions",
    items: [
      { href: "/for-operators#solutions", label: "eco.cat.cowork.t", blurb: "home.models.cowork.d" },
      { href: "/for-operators#solutions", label: "eco.cat.hub.t", blurb: "home.models.hub.d" },
      { href: "/for-operators#solutions", label: "eco.cat.live.t", blurb: "home.models.live.d" },
      { href: "/for-operators#solutions", label: "eco.cat.res.t", blurb: "home.models.res.d" },
    ],
  },
];
