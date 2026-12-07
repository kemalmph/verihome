"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/LocaleProvider";
import { memberSiteHref, memberSiteNavFor } from "@/lib/member/site-nav";

/**
 * On a phone, the open site's menu as a bar along the bottom of the screen
 * (docs/rencana-panel-member.md "Sidebar"); switching to another site is in
 * the drawer's "Tempat saya". From md up the same items sit in the sidebar,
 * so the bar is hidden there.
 */
export function MemberSiteBar({ siteId, status }: { siteId: string; status: "active" | "inactive" }) {
  const t = useT();
  const pathname = usePathname() ?? "";
  const items = memberSiteNavFor(status);
  if (items.length < 2) return null;
  return (
    <nav aria-label="Menu tempat" data-member-site-bar
      className="md:hidden print:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-line shadow-lift flex justify-around px-2 pb-[env(safe-area-inset-bottom)]">
      {items.map((i) => {
        const href = memberSiteHref(siteId, i.seg);
        const active = i.seg ? pathname === href || pathname.startsWith(`${href}/`) : pathname === href;
        return (
          <Link key={i.seg || "dashboard"} href={href} aria-current={active ? "page" : undefined}
            className={`flex-1 flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active ? "text-brand-ink" : "text-ink-3"}`}>
            <span aria-hidden className="material-symbols-outlined text-[22px]">{i.icon}</span>
            {t(i.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
