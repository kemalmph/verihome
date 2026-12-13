import { notFound } from "next/navigation";
import { SiteBanner } from "@/components/site/SiteBanner";
import { MemberChip, MembershipCard, SectionTitle, card, rupiah } from "@/components/member/MemberCards";
import { CancelMyBookingButton, MemberBookingForm } from "@/components/member/MemberBookingForm";
import { requireSiteMember } from "@/lib/auth/member-access";
import { memberMemberships, memberSiteInfo } from "@/lib/member/account-read";
import { bookableUnits, myUpcomingBookings, siteHasOwner } from "@/lib/member/booking-read";
import { BOOKING_HORIZON_DAYS, addDays } from "@/lib/member/booking-rules";
import { MEMBER_FEATURES } from "@/lib/member/features";
import { fmtEventWhen } from "@/lib/member/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLocale } from "@/lib/i18n/server";
import { t, type StringKey } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

const jakartaYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);

/**
 * Book a space at this site (docs/rencana-panel-member.md, phase 5): the
 * hourly and daily units the front office books, for the member themselves.
 * Behind MEMBER_FEATURES.booking (not found while off) and for active members
 * only. The price is the server's (quoteMyBooking); what is left to pay goes
 * on the member's own folio, except at a site run for someone else, where
 * only what the membership covers is booked here (booking-rules.ts).
 */
export default async function MemberSiteBooking({ params }: { params: Promise<{ id: string }> }) {
  if (!MEMBER_FEATURES.booking) notFound();
  const { id } = await params;
  const access = await requireSiteMember(id, { activeOnly: true, next: `/account/site/${id}/booking` });
  const key = { userId: access.userId, siteId: access.siteId, memberId: access.memberId };

  const [lang, info, units, mine, running, ownerSite, { data: hours }] = await Promise.all([
    getLocale(),
    memberSiteInfo(access),
    bookableUnits(access.siteId),
    myUpcomingBookings(key),
    memberMemberships(access.userId, [{ siteId: access.siteId, memberId: access.memberId }]),
    siteHasOwner(access.siteId),
    createAdminClient().from("sites").select("opening_time, closing_time").eq("id", access.siteId).maybeSingle(),
  ]);
  const today = jakartaYmd(new Date());
  const open = (hours?.opening_time as string | null)?.slice(0, 5) ?? null;
  const close = (hours?.closing_time as string | null)?.slice(0, 5) ?? null;

  return (
    <div className="max-w-4xl" data-member-booking-page={access.siteId}>
      <SiteBanner siteId={access.siteId} name={info.name} brand={info.brand} imageBase={`/api/account/site/${access.siteId}/photo`} />
      <p className="text-sm font-semibold text-ink-3 text-center">{info.name}</p>
      <h1 className="text-[36px] md:text-[48px] leading-[1.02] font-extrabold tracking-[-0.045em] text-ink text-center">{t("member.book.title", lang)}</h1>
      <p className="text-sm text-ink-3 text-center mt-2 max-w-xl mx-auto">{t("member.book.lede", lang)}</p>

      {running.filter((m) => m.status === "active").length > 0 && (
        <section className="mt-8 grid gap-3 md:grid-cols-2">
          {running.filter((m) => m.status === "active").map((m) => <MembershipCard key={m.code} m={m} lang={lang} />)}
        </section>
      )}

      <section className={`${card} p-5 mt-6`}>
        <MemberBookingForm
          siteId={access.siteId}
          units={units}
          ownerSite={ownerSite}
          today={today}
          lastDay={addDays(today, BOOKING_HORIZON_DAYS)}
          open={open && close ? open : null}
          close={open && close ? close : null}
        />
      </section>

      <section className={`${card} p-5 mt-6`} data-member-book-mine>
        <SectionTitle>{t("member.book.mine", lang)}</SectionTitle>
        {mine.length === 0 ? <p className="text-sm text-ink-3">{t("member.book.mineNone", lang)}</p> : (
          <ul className="divide-y divide-line">
            {mine.map((b) => (
              <li key={b.code} className="py-3 flex flex-wrap items-center justify-between gap-2" data-member-book-row={b.code}>
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{b.unit}</p>
                  <p className="text-sm text-ink-3">
                    {fmtEventWhen(b.startsAt, b.endsAt, lang)} · {b.code} · {b.total > 0 ? rupiah(b.total) : t("member.book.free", lang)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <MemberChip tone={b.status === "confirmed" ? "ok" : "warn"}>{t(`member.state.${b.status}` as StringKey, lang)}</MemberChip>
                  {b.cancellable && <CancelMyBookingButton siteId={access.siteId} code={b.code} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
