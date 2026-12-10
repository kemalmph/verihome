"use client";

import { useRef } from "react";
import Link from "next/link";
import { signOut } from "@/lib/supabase/auth-actions";
import { useT } from "@/lib/i18n/LocaleProvider";
import type { StringKey } from "@/lib/i18n/strings";
import type { AccountArea } from "@/lib/nav/menu";

export interface UserMenuUser {
  name: string;
  email: string;
}

interface UserMenuProps {
  user: UserMenuUser;
  /** Work areas this person may open (Admin, Site, Property, Survey), already filtered on the server. */
  areas?: AccountArea[];
  /**
   * "header": the public navbar (white bar, first name shown on wide screens).
   * "dashboard": top right of /admin, /site, /survey, /owner and /account —
   * on a phone it sits on the dark top bar, from md up on the light page.
   */
  tone?: "header" | "dashboard";
}

const ACCOUNT_LINKS: { href: string; icon: string; label: StringKey }[] = [
  { href: "/account", icon: "dashboard", label: "nav.account" },
  { href: "/account/profil", icon: "person", label: "account.nav.profile" },
];

/**
 * The signed-in user's button and its menu. One component for the public
 * header and every dashboard, so the two cannot list different things.
 *
 * It only draws links. Which areas appear is decided by accountAreas() on the
 * server; each page still enforces its own gate.
 */
export function UserMenu({ user, areas = [], tone = "header" }: UserMenuProps) {
  const t = useT();
  // A <details>, not useState + onClick: it opens with JavaScript off or
  // before hydration, like the sidebar drawers (§19.14). JavaScript only adds
  // closing on an outside click or after choosing a link.
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (menu.current) menu.current.open = false;
  };
  const dashboard = tone === "dashboard";

  const itemClass = "flex items-center gap-3 px-4 py-2.5 text-sm text-ink hover:bg-cream transition-colors";

  return (
    <details ref={menu} className="relative">
      <summary
        aria-label={user.name}
        className={`list-none cursor-pointer flex items-center gap-2 rounded-lg transition-colors [&::-webkit-details-marker]:hidden ${
          dashboard
            ? "px-2 py-1.5 hover:bg-white/10 md:hover:bg-cream"
            : "px-3 py-2 hover:bg-cream group-data-[tone=hero]/nav:hover:bg-white/15"
        }`}
      >
        <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-white text-sm font-bold">
          {user.name.charAt(0).toUpperCase()}
        </div>
        {!dashboard && (
          <span className="hidden lg:block text-sm font-medium text-ink group-data-[tone=hero]/nav:text-white">
            {user.name.split(" ")[0]}
          </span>
        )}
        {/* An SVG, not the icon font: until that font loads the ligature
            renders as the word "expand_more", which widened this control
            over the dashboard's phone menu bar. */}
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className={`w-4 h-4 shrink-0 ${dashboard ? "text-white/70 md:text-ink-3" : "text-ink-3 group-data-[tone=hero]/nav:text-white/70"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="fixed inset-0 z-10" onClick={close} />
      <div
        role="menu"
        className="absolute right-0 mt-2 w-56 bg-white border border-line rounded-2xl shadow-lift z-20 overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-line">
          <p className="text-sm font-semibold text-ink">{user.name}</p>
          <p className="text-xs text-ink-3 truncate">{user.email}</p>
        </div>
        {/* Home first: for now it goes back to the homepage. */}
        <div className="border-b border-line">
          <Link href="/" onClick={close} role="menuitem" className={itemClass}>
            <span aria-hidden className="material-symbols-outlined text-[18px] text-ink-3">home</span>
            {t("nav.home")}
          </Link>
        </div>
        {areas.length > 0 && (
          <div className="border-b border-line">
            {areas.map((item) => (
              <Link key={item.href} href={item.href} onClick={close} role="menuitem" className={itemClass}>
                <span aria-hidden className="material-symbols-outlined text-[18px] text-ink-3">{item.icon}</span>
                {t(item.labelKey)}
              </Link>
            ))}
          </div>
        )}
        {ACCOUNT_LINKS.map((item) => (
          <Link key={item.href} href={item.href} onClick={close} role="menuitem" className={itemClass}>
            <span aria-hidden className="material-symbols-outlined text-[18px] text-ink-3">{item.icon}</span>
            {t(item.label)}
          </Link>
        ))}
        <div className="border-t border-line">
          <form action={signOut}>
            <button
              type="submit"
              role="menuitem"
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
            >
              <span aria-hidden className="material-symbols-outlined text-[18px]">logout</span>
              {t("nav.signOut")}
            </button>
          </form>
        </div>
      </div>
    </details>
  );
}
