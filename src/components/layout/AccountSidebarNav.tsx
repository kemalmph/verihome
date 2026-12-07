"use client";

import Link from "next/link";
import { useRef } from "react";
import { usePathname } from "next/navigation";
import { signOut } from "@/lib/supabase/auth-actions";
import { SidebarCollapseToggle } from "./SidebarCollapseToggle";
import { Logo } from "@/components/brand/Logo";
import { useT } from "@/lib/i18n/LocaleProvider";
import type { StringKey } from "@/lib/i18n/strings";
import { memberSiteHref, memberSiteNavFor } from "@/lib/member/site-nav";

interface SidebarLink {
  href: string;
  labelKey: StringKey;
  icon: string;
}

/** A site in "Tempat saya": only what the menu draws. */
export interface SidebarSite {
  id: string;
  name: string;
  memberStatus: "active" | "inactive";
}

export interface SidebarMarket {
  unit: boolean;
  bookings: boolean;
  viewings: boolean;
  saved: boolean;
}

const MARKET_LINKS: (SidebarLink & { key: keyof SidebarMarket })[] = [
  { key: "unit", href: "/account/unit", labelKey: "account.nav.unit", icon: "apartment" },
  { key: "bookings", href: "/account/bookings", labelKey: "account.nav.bookings", icon: "hotel" },
  { key: "viewings", href: "/account/viewings", labelKey: "account.nav.viewings", icon: "location_on" },
  { key: "saved", href: "/account/saved", labelKey: "account.nav.saved", icon: "favorite" },
];

interface AccountSidebarNavProps {
  userName: string;
  isActiveClient?: boolean;
  sites: SidebarSite[];
  /** Null: not known (signed out) — show every marketplace item. */
  market: SidebarMarket | null;
}

/**
 * The customer area's sidebar (/account — formerly /dashboard, renamed 28 Nov
 * 2026; /dashboard/* 308-redirects here, see next.config.ts), built the same
 * way as AdminSidebar. AccountSidebar (server) reads the person's sites and
 * which marketplace pages have content, then renders this.
 *
 * Menu (docs/rencana-panel-member.md "Sidebar"): Beranda, Profil; "Tempat
 * saya" with one entry per site — the open site shows its own sub-menu
 * (MEMBER_SITE_NAV) beneath it; "Marketplace" with only the pages that hold
 * something (or the one being viewed); Laporan akun. Each group is drawn only
 * when it has entries.
 *
 * Phones: a <details> drawer under a top bar (opens without JavaScript); the
 * open site's sub-menu is also a bar at the bottom (MemberSiteBar). Desktop: a
 * static aside that folds to a 72px icon rail through the shared cookie (see
 * src/lib/sidebar/config.ts). Its width is --dash-sidebar-w.
 */
export function AccountSidebarNav({ userName, isActiveClient = false, sites, market }: AccountSidebarNavProps) {
  const t = useT();
  const pathname = usePathname() ?? "/account";
  const drawer = useRef<HTMLDetailsElement>(null);
  const closeDrawer = () => {
    if (drawer.current) drawer.current.open = false;
  };
  const openSite = /^\/account\/site\/([^/]+)/.exec(pathname)?.[1] ?? null;
  const marketLinks = MARKET_LINKS.filter((l) => !market || market[l.key] || pathname.startsWith(l.href));

  // `rail` marks the desktop copy; collapsed: classes must not reach the
  // phone drawer (see AdminSidebar).
  const renderBody = (rail: boolean) => {
    const r = (cls: string) => (rail ? cls : "");
    const linkClass = (active: boolean) =>
      `flex items-center justify-between gap-4 px-4 py-3 rounded-xl transition-colors ${r("collapsed:justify-center collapsed:px-0")} ${
        active
          ? "bg-brand text-white font-semibold shadow-brand"
          : "text-white/75 hover:text-white hover:bg-white/[.06]"
      }`;

    const item = (link: SidebarLink, active: boolean) => {
      const label = t(link.labelKey);
      return (
        <Link
          key={link.href}
          href={link.href}
          onClick={closeDrawer}
          title={rail ? label : undefined}
          aria-current={active ? "page" : undefined}
          className={linkClass(active)}
        >
          <div className="flex items-center gap-4">
            <span aria-hidden className="material-symbols-outlined text-[20px]">{link.icon}</span>
            <span className={`text-sm font-medium whitespace-nowrap ${r("collapsed:sr-only")}`}>{label}</span>
          </div>
        </Link>
      );
    };
    const heading = (text: string) => (
      <div className={`pt-6 pb-2 px-4 ${r("collapsed:px-2")}`}>
        <p className={`text-white/30 text-[10px] font-bold uppercase tracking-widest ${r("collapsed:sr-only")}`}>{text}</p>
        {rail && <div aria-hidden className="hidden collapsed:block border-t border-white/10" />}
      </div>
    );

    return (
      <>
        <div className={`px-8 mb-8 ${r("collapsed:px-3")}`}>
          <div
            title={rail ? userName : undefined}
            className={`flex items-center gap-4 p-3 rounded-2xl bg-white/[.05] border border-white/10 ${r("collapsed:p-1.5 collapsed:justify-center")}`}
          >
            <div className="w-10 h-10 rounded-full bg-brand flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
              {userName.charAt(0).toUpperCase()}
            </div>
            <div className={`min-w-0 ${r("collapsed:hidden")}`}>
              <p className="text-sm font-bold text-white truncate">{userName}</p>
              {isActiveClient && (
                <span className="inline-block px-2 py-0.5 mt-1 rounded-full text-[10px] font-bold bg-brand text-white uppercase tracking-wider">
                  Active Client
                </span>
              )}
            </div>
          </div>
        </div>

        <nav className={`flex-1 px-4 space-y-1 overflow-y-auto overflow-x-hidden ${r("collapsed:px-2")}`}>
          {item({ href: "/account", labelKey: "account.nav.home", icon: "home" }, pathname === "/account")}
          {item({ href: "/account/profil", labelKey: "account.nav.profile", icon: "person" }, pathname === "/account/profil")}

          {sites.length > 0 && heading(t("account.nav.mySites"))}
          {sites.map((site) => {
            const open = site.id === openSite;
            const sub = open ? memberSiteNavFor(site.memberStatus) : [];
            return (
              <div key={site.id} data-account-site={site.id}>
                <Link
                  href={memberSiteHref(site.id, "")}
                  onClick={closeDrawer}
                  title={rail ? site.name : undefined}
                  aria-current={open && pathname === memberSiteHref(site.id, "") ? "page" : undefined}
                  className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-colors ${r("collapsed:justify-center collapsed:px-0")} ${
                    open ? "bg-white/[.08] text-white font-semibold" : "text-white/75 hover:text-white hover:bg-white/[.06]"
                  }`}
                >
                  <span aria-hidden className="w-6 h-6 shrink-0 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center">
                    {site.name.charAt(0).toUpperCase()}
                  </span>
                  <span className={`min-w-0 flex-1 ${r("collapsed:sr-only")}`}>
                    <span className="block text-sm font-medium truncate">{site.name}</span>
                    {site.memberStatus === "inactive" && (
                      <span className="block text-[10px] uppercase tracking-wider text-white/40">{t("account.nav.inactive")}</span>
                    )}
                  </span>
                </Link>
                {sub.length > 0 && (
                  <div className={`mt-1 mb-2 ml-6 pl-3 border-l border-white/10 space-y-1 ${r("collapsed:hidden")}`} data-account-site-menu>
                    {sub.map((i) => {
                      const href = memberSiteHref(site.id, i.seg);
                      const active = i.seg ? pathname === href || pathname.startsWith(`${href}/`) : pathname === href;
                      return (
                        <Link key={i.seg || "dashboard"} href={href} onClick={closeDrawer}
                          aria-current={active ? "page" : undefined}
                          className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                            active ? "bg-brand text-white font-semibold shadow-brand" : "text-white/70 hover:text-white hover:bg-white/[.06]"
                          }`}>
                          <span aria-hidden className="material-symbols-outlined text-[18px]">{i.icon}</span>
                          {t(i.labelKey)}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {marketLinks.length > 0 && heading(t("account.nav.marketplace"))}
          {marketLinks.map((l) => item(l, pathname === l.href || pathname.startsWith(`${l.href}/`)))}

          {heading(t("account.nav.section"))}
          {item({ href: "/account/statement", labelKey: "account.nav.statement", icon: "receipt_long" },
            pathname.startsWith("/account/statement") || pathname.startsWith("/account/receipts"))}
        </nav>

        <div className={`p-4 mt-auto space-y-1 ${r("collapsed:px-2")}`}>
          {rail && (
            <SidebarCollapseToggle collapseLabel="Collapse sidebar" expandLabel="Expand sidebar" />
          )}
          {/* A link here would navigate without ending the session — it has to
              invoke signOut, which clears the cookie and redirects. */}
          <form action={signOut}>
            <button
              type="submit"
              title={rail ? t("account.nav.logout") : undefined}
              className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl text-red-300/60 hover:text-red-300 hover:bg-red-500/10 transition-colors ${r("collapsed:justify-center collapsed:px-0")}`}
            >
              <span aria-hidden className="material-symbols-outlined text-[20px]">logout</span>
              <span className={`text-sm font-medium whitespace-nowrap ${r("collapsed:sr-only")}`}>{t("account.nav.logout")}</span>
            </button>
          </form>
        </div>
      </>
    );
  };

  return (
    <>
      {/* ── Phone: top bar that is itself the toggle ──────────────────── */}
      <details ref={drawer} className="md:hidden print:hidden">
        <summary
          aria-label="Menu"
          className="list-none cursor-pointer fixed top-0 left-0 right-0 h-14 bg-panel flex items-center px-4 z-50 gap-3 [&::-webkit-details-marker]:hidden"
        >
          <span aria-hidden className="material-symbols-outlined text-white text-xl p-1.5">
            menu
          </span>
          <Logo variant="light" height={20} />
        </summary>

        <div onClick={closeDrawer} className="fixed top-14 left-0 right-0 bottom-0 bg-black/50 z-40" />

        <aside className="fixed top-14 left-0 bottom-0 w-72 bg-panel text-white flex flex-col z-50 pt-6">
          {renderBody(false)}
        </aside>
      </details>

      {/* ── Desktop: full, or folded to an icon rail ──────────────────── */}
      <aside className="hidden md:flex print:hidden fixed top-0 left-0 h-full w-(--dash-sidebar-w) transition-[width] bg-panel text-white flex-col z-40 overflow-hidden">
        <div className="px-8 py-10 whitespace-nowrap collapsed:px-0 collapsed:text-center">
          <Link href="/" aria-label="Cosystem" className="inline-block collapsed:hidden">
            <Logo variant="light" height={26} />
          </Link>
          <Link
            href="/"
            aria-label="Cosystem"
            className="hidden collapsed:inline text-white font-black text-2xl leading-none tracking-tight"
          >
            c<span className="text-brand">.</span>
          </Link>
        </div>
        {renderBody(true)}
      </aside>
    </>
  );
}
