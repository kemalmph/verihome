import Link from "next/link";
import { EventRow } from "@/components/member/MemberCards";
import { requireSiteMember } from "@/lib/auth/member-access";
import { memberEvents } from "@/lib/member/account-read";
import { memberSiteHref } from "@/lib/member/site-nav";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

/**
 * Events at the site a member may see (event-rules.ts): visibility members or
 * public; confirmed ones still to come, cancelled ones within a week labelled
 * "Dibatalkan"; "Sudah lewat" reaches back 90 days. Drafts and internal
 * events never appear. No RSVP yet (owner's decision #6).
 */
export default async function MemberSiteEvents({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const access = await requireSiteMember(id, { activeOnly: true, next: `/account/site/${id}/event` });
  const lang = await getLocale();
  const past = (await searchParams).tab === "past";
  const events = await memberEvents([access.siteId]);
  const list = past ? events.past : events.upcoming;
  const base = memberSiteHref(access.siteId, "event");
  const tab = (on: boolean) =>
    `px-4 py-2 rounded-full text-sm font-semibold transition-colors ${on ? "bg-white text-ink shadow-card" : "text-ink-3 hover:text-ink"}`;

  return (
    <div data-member-events={access.siteId}>
      <p className="text-sm font-semibold text-ink-3">{access.site.name}</p>
      <h1 className="text-[36px] md:text-[48px] leading-[1.02] font-extrabold tracking-[-0.045em] text-ink">{t("member.events.title", lang)}</h1>
      <div className="inline-flex gap-1 p-1 rounded-full bg-line/60 mt-6 mb-6" role="tablist">
        <Link href={base} role="tab" aria-selected={!past} className={tab(!past)}>{t("member.events.tabUpcoming", lang)}</Link>
        <Link href={`${base}?tab=past`} role="tab" aria-selected={past} className={tab(past)}>{t("member.events.tabPast", lang)}</Link>
      </div>
      {list.length ? (
        <div className="space-y-3 max-w-3xl">
          {list.map((e) => <EventRow key={e.id} e={e} lang={lang} href={`${base}/${e.id}`} />)}
        </div>
      ) : (
        <p className="text-sm text-ink-3">{t(past ? "member.events.nonePast" : "member.events.none", lang)}</p>
      )}
    </div>
  );
}
