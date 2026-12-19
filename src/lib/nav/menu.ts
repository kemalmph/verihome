// The one shared sidebar's menu: what exists, and who sees it.
//
// Pure data and functions, no server imports, so a test (and a client
// component, if ever needed) can import it. Like permissions.ts, this decides
// what to SHOW. It grants nothing: every page still enforces its own
// permission (requirePermissionOrRedirect / requireOwner), and
// scripts/test-admin-nav.js checks that each item a viewer is shown opens for
// them and each one hidden from them is refused when typed into the URL bar.
//
// Rule for `requires`: an item's list is the SAME list its page passes to
// requirePermissionOrRedirect. If the page accepts the viewer, the link is
// shown; if it would bounce them, the link is not. Change both together.

import { hasAnyPermission, type Permission } from "@/lib/auth/permissions";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import type { StringKey } from "@/lib/i18n/strings";

export type SectionId = "admin" | "site" | "marketplace";

export interface NavItem {
  /** Where it goes. May carry a query (?tab=admins) to tell two entries on one page apart. */
  href: string;
  icon: string;
  /** English label for staff items. */
  label: string;
  /** i18n key for owner-portal items; wins over `label` when set. */
  labelKey?: StringKey;
  /** Shown when the viewer holds ANY of these. Absent on owner items (see `owner`). */
  requires?: readonly Permission[];
  /** Owner-portal item: shown only to an active property owner. */
  owner?: boolean;
  /**
   * Item inside one coworking site: shown when the viewer holds ANY of these
   * on THAT site (`sitePerms`). Same rule as `requires`: the list is the one
   * the page passes to requireSitePage.
   */
  siteRequires?: readonly SitePermission[];
  /** The viewer's permissions on the item's site. */
  sitePerms?: readonly SitePermission[];
  /**
   * A site name in the site switcher. It opens that site's dashboard but is
   * never the "current page": the switcher marks the active SITE (`selected`),
   * the page items below mark the current page.
   */
  switcher?: boolean;
  /** Switcher entry for the site whose menu is open. */
  selected?: boolean;
}

export interface NavGroup {
  /** Small heading inside a section; only rendered when the section has more than one group. */
  label?: string;
  labelKey?: StringKey;
  items: NavItem[];
}

export interface NavSection {
  id: SectionId;
  heading: string;
  groups: NavGroup[];
}

/**
 * Who has any widget on /admin. src/app/admin/page.tsx gates each widget by
 * these; a viewer with none is sent to defaultLanding() (a survey-only
 * account lands on /survey), so the Dashboard is offered to exactly these.
 */
export const DASHBOARD_PERMISSIONS: readonly Permission[] = [
  "listings.manage", "bookings.operate", "finance.view", "finance.operate", "owners.payout_verify",
];

const MONEY_PAGES = ["bookings.operate", "payments.settle", "finance.view"] as const;

/**
 * Admin Management and Marketplace, in full. Site Management is built from
 * the sites the viewer can reach (see buildMenu), so it is not listed here.
 */
export const ADMIN_SECTION: NavSection = {
  id: "admin",
  heading: "Admin Management",
  groups: [
    {
      label: "Overview",
      items: [
        { href: "/admin", icon: "dashboard", label: "Dashboard", requires: DASHBOARD_PERMISSIONS },
      ],
    },
    {
      label: "People",
      items: [
        { href: "/admin/users", icon: "group", label: "Users", requires: ["users.manage", "staff.manage"] },
        { href: "/admin/users?tab=admins", icon: "badge", label: "Staff roles", requires: ["staff.manage"] },
      ],
    },
    {
      label: "Finance",
      items: [
        { href: "/admin/reports/position", icon: "account_balance", label: "Financial Position", requires: ["finance.view"] },
        { href: "/admin/reports/sales", icon: "trending_up", label: "Sales Report", requires: ["finance.view"] },
        { href: "/admin/expenses", icon: "payments", label: "Expenses", requires: ["finance.view", "finance.operate"] },
        { href: "/admin/placements", icon: "handshake", label: "Placements", requires: ["finance.view", "finance.operate"] },
      ],
    },
    {
      label: "System",
      items: [
        { href: "/admin/cron", icon: "schedule", label: "Daily Jobs", requires: ["platform.settings"] },
        { href: "/admin/settings", icon: "settings", label: "Settings", requires: ["platform.settings"] },
      ],
    },
  ],
};

const OWNER_ITEMS: NavItem[] = [
  { href: "/owner",            icon: "dashboard",   label: "Overview",   labelKey: "owner.nav.overview",   owner: true },
  { href: "/owner/properties", icon: "apartment",   label: "Properties", labelKey: "owner.nav.properties", owner: true },
  { href: "/owner/bookings",   icon: "hotel",       label: "Bookings",   labelKey: "owner.nav.bookings",   owner: true },
  { href: "/owner/viewings",   icon: "location_on", label: "Viewings",   labelKey: "owner.nav.viewings",   owner: true },
  { href: "/owner/earnings",   icon: "payments",    label: "Earnings",   labelKey: "owner.nav.earnings",   owner: true },
  { href: "/owner/placements", icon: "handshake",   label: "Placements", labelKey: "owner.nav.placements", owner: true },
  { href: "/owner/profile",    icon: "person",      label: "Profile",    labelKey: "owner.nav.profile",    owner: true },
];

export const MARKETPLACE_SECTION: NavSection = {
  id: "marketplace",
  heading: "Marketplace",
  groups: [
    {
      label: "Operations",
      items: [
        { href: "/admin/listings", icon: "apartment", label: "Listings", requires: ["listings.manage"] },
        { href: "/admin/inventory", icon: "inventory_2", label: "Inventory", requires: ["listings.manage"] },
        { href: "/admin/bookings", icon: "hotel", label: "Bookings", requires: MONEY_PAGES },
        { href: "/admin/viewings", icon: "location_on", label: "Viewings", requires: MONEY_PAGES },
        { href: "/admin/consultations", icon: "calendar_today", label: "Consultations", requires: ["bookings.operate"] },
        { href: "/admin/owners", icon: "real_estate_agent", label: "Owners", requires: ["listings.manage", "owners.payout_verify"] },
        { href: "/admin/owner-requests", icon: "rule", label: "Owner Requests", requires: ["listings.manage", "owners.payout_verify"] },
      ],
    },
    {
      label: "Surveys",
      items: [
        { href: "/survey", icon: "fact_check", label: "Surveys", requires: ["surveys.input"] },
        { href: "/admin/surveys/pending", icon: "assignment", label: "Survey Imports", requires: ["surveys.review"] },
      ],
    },
    {
      label: "My properties",
      labelKey: "owner.portal",
      items: OWNER_ITEMS,
    },
  ],
};

/** A coworking site as the sidebar needs it. */
export interface NavSite {
  id: string;
  /** Pages link sites by slug (/site/[slug]); the id resolves too. */
  slug: string;
  name: string;
  /** What the viewer may do on this site (global ∪ owner ∪ site_staff). */
  perms: readonly SitePermission[];
  /** Run for someone else (sites.owner_id): the site keeps its own book. */
  thirdParty?: boolean;
}

/** Global staff who see "All sites" regardless of how many sites exist. */
export const SITE_REQUIRES: readonly Permission[] = ["sites.operate_all", "sites.finance_all"];

/**
 * The pages inside one site, in the order the owner set (1 Dec 2026), in
 * three groups (13 Dec 2026): Dashboard alone under the site's name; then
 * Front Office — Reception (the page named Front office until 13 Dec 2026,
 * /reception), Member, Guests (11 Dec 2026), Registration form
 * (12 Dec 2026), Units & Facilities, Bookings/Calendar, Billing (named
 * Finance until 13 Dec 2026); then Back office — Contracts and Sales Report
 * (moved here 13 Dec 2026), Staff, Prices, Photos & Floorplans, Payment
 * Methods (7 Dec 2026; English names 9 Dec 2026). Each with the site
 * permission its page requires (src/app/site/[id]/**: the list passed to
 * requireSitePage). Change both together. Book (19 Dec 2026, Tahap 0) only
 * on a site run for someone else: a site Cosystem runs has no book of its own.
 */
export const SITE_PAGES: readonly {
  path: string; icon: string; label: string; requires: readonly SitePermission[]; group: "site" | "front" | "back";
  thirdPartyOnly?: true;
}[] = [
  { path: "",              icon: "space_dashboard", label: "Dashboard",          requires: ["site.view"], group: "site" },
  { path: "/reception",    icon: "point_of_sale",   label: "Reception",          requires: ["site.reservations", "site.members"], group: "front" },
  { path: "/permintaan",   icon: "forum",           label: "Inquiries",          requires: ["site.reservations", "site.members"], group: "front" },
  { path: "/members",      icon: "card_membership", label: "Member",             requires: ["site.members.view"], group: "front" },
  { path: "/tamu",         icon: "person_pin",      label: "Guests",             requires: ["site.members.view", "site.reservations"], group: "front" },
  { path: "/formulir",     icon: "app_registration", label: "Registration form", requires: ["site.members.view", "site.reservations"], group: "front" },
  { path: "/facilities",   icon: "meeting_room",    label: "Units & Facilities", requires: ["site.view"], group: "front" },
  { path: "/calendar",     icon: "calendar_month",  label: "Bookings & Calendar", requires: ["site.reservations.view"], group: "front" },
  { path: "/billing",      icon: "account_balance_wallet", label: "Billing",     requires: ["site.billing"], group: "front" },
  { path: "/kontrak",      icon: "contract",        label: "Contracts",          requires: ["site.reservations.view"], group: "back" },
  { path: "/sales-report", icon: "bar_chart",       label: "Sales Report",       requires: ["site.billing"], group: "back" },
  { path: "/buku",         icon: "menu_book",       label: "Book",               requires: ["site.revenue"], group: "back", thirdPartyOnly: true },
  { path: "/staff",        icon: "badge",           label: "Staff",              requires: ["site.staff"], group: "back" },
  { path: "/prices",       icon: "sell",            label: "Prices",             requires: ["site.units", "site.catalog"], group: "back" },
  { path: "/photos",       icon: "photo_library",   label: "Photos & Floorplans",requires: ["site.settings"], group: "back" },
  { path: "/payment-channels", icon: "payments",     label: "Payment Methods",    requires: ["site.settings"], group: "back" },
];

/**
 * The site a path is inside: "/site/co-co/members" → "co-co". Null for the
 * site list and for /site/booking/…, whose page names its site itself.
 */
export function siteSlugFromPath(path: string): string | null {
  const m = path.match(/^\/site\/([^/?#]+)/);
  return m && m[1] !== "booking" ? decodeURIComponent(m[1]) : null;
}

export interface MenuInput {
  /** Union of the viewer's staff permissions; empty for a non-staff user. */
  permissions: readonly Permission[];
  /**
   * Show the property-owner portal: an owners row with portal_access =
   * 'active' AND at least one property. A site-only owner is false here.
   */
  isOwner: boolean;
  /** From accessibleSites(); already filtered to what the viewer may open. */
  sites: readonly NavSite[];
  /**
   * The site whose menu is open (slug or id). Exactly one site is active
   * whenever the viewer has any: an unknown or absent value falls back to
   * the first site.
   */
  activeSite?: string | null;
}

function visible(item: NavItem, input: MenuInput): boolean {
  if (item.owner) return input.isOwner;
  if (item.siteRequires) return hasSitePermission(item.sitePerms ?? [], item.siteRequires);
  return !!item.requires && hasAnyPermission(input.permissions, item.requires);
}

/**
 * The sections this viewer sees. Items they cannot use are dropped, then
 * groups with no items, then sections with no groups: an empty heading is
 * noise, and for a surveyor it would be three of them.
 */
export function buildMenu(input: MenuInput): NavSection[] {
  // "All sites" is the /site list: global site staff always, and anyone who
  // reaches more than one site. Someone with exactly one site is sent from
  // /site straight to it, so a list of one is not offered.
  const allSites = hasAnyPermission(input.permissions, SITE_REQUIRES) || input.sites.length > 1;
  const active = activeSiteOf(input);

  // Owner's order (1 Dec 2026): every site the viewer manages on top, one of
  // them active; below it, the active site's pages only.
  const switcher: NavItem[] = input.sites.map((s) => ({
    href: `/site/${s.slug}`,
    icon: s === active ? "radio_button_checked" : "radio_button_unchecked",
    label: s.name,
    siteRequires: ["site.view"],
    sitePerms: s.perms,
    switcher: true,
    selected: s === active,
  }));
  const pageItem = (s: NavSite, p: (typeof SITE_PAGES)[number]): NavItem => ({
    href: `/site/${s.slug}${p.path}`,
    icon: p.icon,
    label: p.label,
    siteRequires: p.requires,
    sitePerms: s.perms,
  });

  const pagesOf = (s: NavSite, group: "site" | "front" | "back") =>
    SITE_PAGES.filter((p) => p.group === group && (!p.thirdPartyOnly || s.thirdParty)).map((p) => pageItem(s, p));

  const siteSection: NavSection = {
    id: "site",
    heading: "Site Management",
    groups: [
      {
        label: "Sites",
        items: [
          ...switcher,
          ...(allSites
            ? [{ href: "/site", icon: "desk", label: "All sites", siteRequires: ["site.view"], sitePerms: ["site.view"] } as NavItem]
            : []),
        ],
      },
      ...(active
        ? [
            { label: active.name, items: pagesOf(active, "site") },
            { label: "Front Office", items: pagesOf(active, "front") },
            { label: "Back office", items: pagesOf(active, "back") },
          ]
        : []),
    ],
  };

  return [ADMIN_SECTION, siteSection, MARKETPLACE_SECTION]
    .map((section) => ({
      ...section,
      groups: section.groups
        .map((g) => ({ ...g, items: g.items.filter((i) => visible(i, input)) }))
        .filter((g) => g.items.length > 0),
    }))
    .filter((section) => section.groups.length > 0);
}

/** The site whose menu is open: the one named, else the first. */
export function activeSiteOf(input: MenuInput): NavSite | null {
  const want = input.activeSite;
  return (want && input.sites.find((s) => s.slug === want || s.id === want)) || input.sites[0] || null;
}

export function flattenMenu(sections: readonly NavSection[]): NavItem[] {
  return sections.flatMap((s) => s.groups.flatMap((g) => g.items));
}

/** One work area in the header's account menu. */
export interface AccountArea {
  href: string;
  icon: string;
  labelKey: StringKey;
}

/**
 * The work areas offered in the public header's account menu, above
 * "My Account". Same rule as the sidebar: an area is listed only when its
 * entry page would accept the viewer, using the same lists the sidebar uses.
 * Showing it grants nothing; each page still enforces its own gate.
 *
 *  - Admin    → /admin   : any Dashboard widget (DASHBOARD_PERMISSIONS)
 *  - Site     → /site    : global site staff, or at least one reachable site
 *  - Property → /owner   : an active owner with a property (isOwner)
 *  - Survey   → /survey  : surveys.input
 */
export function accountAreas(input: MenuInput): AccountArea[] {
  const areas: AccountArea[] = [];
  if (hasAnyPermission(input.permissions, DASHBOARD_PERMISSIONS)) {
    areas.push({ href: "/admin", icon: "admin_panel_settings", labelKey: "nav.area.admin" });
  }
  if (hasAnyPermission(input.permissions, SITE_REQUIRES) || input.sites.length > 0) {
    areas.push({ href: "/site", icon: "desk", labelKey: "nav.area.site" });
  }
  if (input.isOwner) {
    areas.push({ href: "/owner", icon: "apartment", labelKey: "nav.area.property" });
  }
  if (input.permissions.includes("surveys.input")) {
    areas.push({ href: "/survey", icon: "fact_check", labelKey: "nav.area.survey" });
  }
  return areas;
}

/**
 * Where someone lands after signing in with no destination of their own.
 * Staff: the first item they have (a surveyor therefore lands on /survey,
 * everyone else on the dashboard). An active owner who is not staff: /owner.
 * Anyone else is an ordinary guest: /account (the customer area, formerly /dashboard).
 *
 * Staff wins over owner when someone is both, matching the order of the menu.
 */
export function landingPath(input: MenuInput): string {
  const first = flattenMenu(buildMenu(input))[0];
  if (first) return first.href;
  return "/account";
}

/**
 * Which item is current. Several can match by prefix (/admin matches
 * everything under it, /admin/users matches /admin/users?tab=admins), so
 * the most specific one wins and exactly one is ever marked.
 *
 * `activeHref` is what the page passes: a path, optionally with the query
 * that distinguishes two entries on one page.
 */
export function activeItemHref(items: readonly NavItem[], activeHref: string): string | null {
  const [activePath] = activeHref.split("?");
  let best: string | null = null;
  let bestScore = -1;
  for (const item of items) {
    // Site names mark the active site, not the current page.
    if (item.switcher) continue;
    const [path, query] = item.href.split("?");
    let score = -1;
    if (activeHref === item.href) score = 1000 + item.href.length;
    else if (query === undefined && path === activePath) score = 500 + path.length;
    else if (query === undefined && path !== "/admin" && path !== "/owner" && activePath.startsWith(path + "/")) {
      score = path.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item.href;
    }
  }
  return best;
}
