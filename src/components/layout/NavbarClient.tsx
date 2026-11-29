"use client";

import Link from "next/link";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { pill } from "@/components/brand/styles";
import { useT } from "@/lib/i18n/LocaleProvider";
import { UserMenu } from "./UserMenu";
import type { AccountArea } from "@/lib/nav/menu";

interface NavbarClientProps {
  user: { name: string; email: string } | null;
  /** Work areas this person may open (Admin, Site, Property, Survey), already filtered. */
  areas?: AccountArea[];
}

export function NavbarClient({ user, areas = [] }: NavbarClientProps) {
  const t = useT();

  return (
    <>
      <div className="flex items-center gap-3">
        <div className="hidden sm:block"><LanguageToggle /></div>

        {user ? (
          <UserMenu user={user} areas={areas} />
        ) : (
          /* Links, not buttons that open a modal.
             
             Both buttons used to open the same modal, and that modal always
             opened in sign-in mode — so pressing "Daftar" handed a new
             visitor a sign-in form and a small link at the bottom to find
             the real one. And being onClick, neither did anything at all
             until React had hydrated: on a phone the only account control
             in the header was dead for the first moment of a slow
             connection.
             
             /auth/login already solves both. It carries the same two tabs,
             posts without JavaScript, is translated, and honours ?next=.
             Two code paths for one job is what let the mislabelled modal
             live this long. */
          // The header's one account action is signing in (owner's call,
          // 28 Nov 2026). "Contact Us" is the hero's main action, and the
          // closing CTA repeats it.
          <Link href="/auth/login" className={`${pill.primarySm} text-xs sm:text-sm`}>
            {t("nav.signIn")}
          </Link>
        )}
      </div>
    </>
  );
}
