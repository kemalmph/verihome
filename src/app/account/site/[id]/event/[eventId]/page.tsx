import Link from "next/link";
import { notFound } from "next/navigation";
import { MemberChip, card } from "@/components/member/MemberCards";
import { requireSiteMember } from "@/lib/auth/member-access";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { memberEvent } from "@/lib/member/account-read";
import { memberSiteHref } from "@/lib/member/site-nav";
import { fmtEventWhen } from "@/lib/member/format";
import { pill } from "@/components/brand/styles";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

/**
 * One event, as a member sees it: title, time, host, description and an .ics
 * to add it to a calendar. No expected attendees, no staff notes. An event
 * a member may not see — draft, internal, another site's, long past — is a
 * 404 like one that does not exist.
 */
export default async function MemberSiteEvent({ params }: { params: Promise<{ id: string; eventId: string }> }) {
  const { id, eventId } = await params;
  const access = await requireSiteMember(id, { activeOnly: true, next: `/account/site/${id}/event/${eventId}` });
  if (!looksLikeUuid(eventId)) notFound();
  const event = await memberEvent(access.siteId, eventId);
  if (!event) notFound();
  const lang = await getLocale();

  return (
    <div className="max-w-3xl" data-member-event-detail={event.id}>
      <Link href={memberSiteHref(access.siteId, "event")} className="text-sm font-semibold text-brand-ink hover:underline">
        ← {t("member.events.back", lang)}
      </Link>
      <p className="text-sm font-semibold text-ink-3 mt-6">{access.site.name}</p>
      <h1 className={`text-[32px] md:text-[44px] leading-[1.05] font-extrabold tracking-[-0.045em] text-ink ${event.cancelled ? "line-through" : ""}`}>
        {event.title}
      </h1>
      <div className="flex flex-wrap gap-2 mt-3">
        {event.cancelled && <MemberChip tone="warn">{t("member.events.cancelled", lang)}</MemberChip>}
        <MemberChip tone="muted">{t(event.visibility === "public" ? "member.events.public" : "member.events.members", lang)}</MemberChip>
      </div>
      <section className={`${card} p-6 mt-6 space-y-4`}>
        <p className="flex items-center gap-2 text-ink font-semibold">
          <span aria-hidden className="material-symbols-outlined text-brand">schedule</span>
          {fmtEventWhen(event.starts_at, event.ends_at, lang)}
        </p>
        {event.host_name && (
          <p className="text-sm text-ink-2"><span className="text-ink-3">{t("member.events.host", lang)}:</span> {event.host_name}</p>
        )}
        {event.description && <p className="text-base leading-[1.65] text-ink-2 whitespace-pre-line">{event.description}</p>}
        {!event.ended && (
          <a href={`/api/account/site/${access.siteId}/event/${event.id}/ics`} data-member-event-ics
            className={pill.primarySm}>
            <span aria-hidden className="material-symbols-outlined text-lg">calendar_add_on</span>
            {t("member.events.calendar", lang)}
          </a>
        )}
      </section>
    </div>
  );
}
