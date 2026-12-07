import { redirect } from "next/navigation";
import { AccountSidebar } from "@/components/layout/AccountSidebar";
import { getCurrentUser } from "@/lib/supabase/get-current-user";
import { getMyProfile } from "@/lib/actions/account-actions";
import { telegramBotUsername } from "@/lib/telegram/login";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";
import { ProfileForm } from "./ProfileForm";

export const dynamic = "force-dynamic";

/**
 * The person's own profile (20261216090000, docs/rencana-panel-member.md
 * phase 1): account data shown at every site they are a member of, changed
 * only here — site staff see it read-only once the person has signed in.
 */
export default async function ProfilePage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) redirect("/auth/login?next=/account/profil");
  const [profile, lang] = await Promise.all([getMyProfile(), getLocale()]);
  if (!profile) redirect("/auth/login?next=/account/profil");

  return (
    <div className="flex min-h-screen bg-canvas">
      <AccountSidebar activeHref="/account/profil" userName={profile.nickname ?? user.name} isActiveClient={user.is_active_client} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--dash-sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-3xl">
        <h1 className="text-[36px] md:text-[48px] leading-[1.02] font-extrabold tracking-[-0.045em] text-ink">{t("profile.title", lang)}</h1>
        <p className="text-base leading-[1.65] text-ink-3 mt-3">{t("profile.subtitle", lang)}</p>
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-brand-soft text-ink-2 px-4 py-3 text-sm" data-profile-shared-note>
          <span aria-hidden className="material-symbols-outlined text-lg text-brand-ink">visibility</span>
          <span>{t("profile.sharedNote", lang)}</span>
        </p>
        <ProfileForm profile={profile} telegramBot={telegramBotUsername()} />
      </main>
    </div>
  );
}
