import { SiteBanner } from "@/components/site/SiteBanner";
import { BillSummary, ContractCard, EventRow, MemberChip, MembershipCard, SectionTitle, SiteInfoCard, card } from "@/components/member/MemberCards";
import { requireSiteMember } from "@/lib/auth/member-access";
import { memberContracts, memberEvents, memberMemberships, memberSiteInfo } from "@/lib/member/account-read";
import { memberSiteBill } from "@/lib/member/bills-read";
import { memberSiteHref } from "@/lib/member/site-nav";
import { MEMBER_FEATURES } from "@/lib/member/features";
import { fmtDay } from "@/lib/member/format";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

/**
 * A site's dashboard for one of its members: who they are here (status,
 * team, member since), what they hold (contracts, memberships with this
 * month's quota), what they owe here (phase 4), the next three events and
 * how to reach the place. Booking (phase 5) is linked from the membership
 * heading while MEMBER_FEATURES.booking is on; online payment stays hidden.
 *
 * An inactive member sees only the notice, what they still owe and the
 * contact details (owner's decision #2: bills and memberships, no events).
 */
export default async function MemberSiteDashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await requireSiteMember(id);
  const lang = await getLocale();
  const active = access.status === "active";

  const [info, { bill }, contracts, memberships, events] = await Promise.all([
    memberSiteInfo(access),
    memberSiteBill({ userId: access.userId, siteId: access.siteId, memberId: access.memberId }),
    active ? memberContracts(access.userId, [access.siteId]) : Promise.resolve([]),
    active ? memberMemberships(access.userId, [{ siteId: access.siteId, memberId: access.memberId }]) : Promise.resolve([]),
    active ? memberEvents([access.siteId]) : Promise.resolve({ upcoming: [], past: [] }),
  ]);
  const imageBase = `/api/account/site/${access.siteId}/photo`;

  return (
    <div data-member-site-dashboard={access.siteId}>
      <SiteBanner siteId={access.siteId} name={info.name} brand={info.brand} size="dashboard" imageBase={imageBase}>
        <h1 className="text-[32px] md:text-[44px] leading-[1.05] font-extrabold tracking-[-0.045em] text-ink">{info.name}</h1>
        <div className="flex flex-wrap gap-2 mt-2">
          {active
            ? <MemberChip tone="ok">{t("member.status.active", lang)}</MemberChip>
            : <MemberChip tone="muted">{t("member.status.inactive", lang)}</MemberChip>}
          {info.team && <MemberChip>{t("member.team", lang)}: {info.team}</MemberChip>}
          <MemberChip tone="muted">{t("member.since", lang)} {fmtDay(access.joinedOn, lang)}</MemberChip>
        </div>
      </SiteBanner>

      {!active ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className={`${card} p-6 lg:col-span-7`} data-member-inactive>
            <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink">{t("member.inactive.title", lang)}</h2>
            <p className="text-sm text-ink-2 mt-2 leading-[1.65]">{t("member.inactive.body", lang)}</p>
          </section>
          <div className="lg:col-span-5 space-y-6">
            <BillSummary bill={bill} lang={lang} href={memberSiteHref(access.siteId, "tagihan")} />
            <SiteInfoCard info={info} lang={lang} />
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-8">
            {(contracts.length > 0 || info.group === "residence") && (
              <section>
                <SectionTitle>{t("member.contract", lang)}</SectionTitle>
                {contracts.length
                  ? <div className="space-y-3">{contracts.map((c) => <ContractCard key={c.code} c={c} lang={lang} />)}</div>
                  : <p className="text-sm text-ink-3">{t("member.contract.none", lang)}</p>}
              </section>
            )}
            {(memberships.length > 0 || info.group === "workspace") && (
              <section>
                <SectionTitle
                  href={MEMBER_FEATURES.booking ? memberSiteHref(access.siteId, "booking") : undefined}
                  linkLabel={MEMBER_FEATURES.booking ? t("member.book.cta", lang) : undefined}>
                  {t("member.membership", lang)}
                </SectionTitle>
                {memberships.length
                  ? <div className="space-y-3">{memberships.map((m) => <MembershipCard key={m.code} m={m} lang={lang} />)}</div>
                  : <p className="text-sm text-ink-3">{t("member.membership.none", lang)}</p>}
              </section>
            )}
            <section>
              <SectionTitle href={memberSiteHref(access.siteId, "event")} linkLabel={t("member.events.all", lang)}>
                {t("member.events.next", lang)}
              </SectionTitle>
              {events.upcoming.length
                ? <div className="space-y-3">{events.upcoming.slice(0, 3).map((e) => (
                    <EventRow key={e.id} e={e} lang={lang} href={memberSiteHref(access.siteId, `event/${e.id}`)} />
                  ))}</div>
                : <p className="text-sm text-ink-3">{t("member.events.none", lang)}</p>}
            </section>
          </div>
          <div className="lg:col-span-5 space-y-6">
            <BillSummary bill={bill} lang={lang} href={memberSiteHref(access.siteId, "tagihan")} />
            <SiteInfoCard info={info} lang={lang} rulesHref={memberSiteHref(access.siteId, "peraturan")} />
          </div>
        </div>
      )}
    </div>
  );
}
