import { SiteBanner } from "@/components/site/SiteBanner";
import { ContractCard, MemberChip, MembershipCard, SectionTitle, card } from "@/components/member/MemberCards";
import { requireSiteMember } from "@/lib/auth/member-access";
import { memberContracts, memberMemberships, memberSiteInfo } from "@/lib/member/account-read";
import { memberBookings, memberContractHistory, memberMembershipHistory } from "@/lib/member/bills-read";
import { fmtDay, fmtEventWhen } from "@/lib/member/format";
import { getLocale } from "@/lib/i18n/server";
import { t, type StringKey } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

const tone = (s: string): "ok" | "warn" | "muted" | "soft" =>
  s === "active" || s === "running" || s === "confirmed" ? "ok"
  : s === "pending" || s === "draft" ? "warn"
  : s === "upcoming" ? "soft" : "muted";

/**
 * Everything the person holds at this site, read-only (docs/rencana-panel-member.md
 * phase 4): running memberships with this month's quota, the membership
 * history, contracts of every state, and hourly/daily bookings in their
 * name. Booking from here waits for MEMBER_FEATURES.booking (phase 5): no
 * button, no route.
 *
 * Open to an inactive member (owner's decision #2); for them the "running"
 * cards are still shown, since what they hold has not changed.
 */
export default async function MemberSiteMembership({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await requireSiteMember(id, { next: `/account/site/${id}/membership` });
  const key = { userId: access.userId, siteId: access.siteId, memberId: access.memberId };

  const [lang, info, running, contracts, history, contractHistory, bookings] = await Promise.all([
    getLocale(),
    memberSiteInfo(access),
    memberMemberships(access.userId, [{ siteId: access.siteId, memberId: access.memberId }]),
    memberContracts(access.userId, [access.siteId]),
    memberMembershipHistory(key),
    memberContractHistory(key),
    memberBookings(key),
  ]);
  const state = (s: string) => t(`member.state.${s}` as StringKey, lang);

  return (
    <div className="max-w-4xl" data-member-membership-page={access.siteId}>
      <SiteBanner siteId={access.siteId} name={info.name} brand={info.brand} imageBase={`/api/account/site/${access.siteId}/photo`} />
      <p className="text-sm font-semibold text-ink-3 text-center">{info.name}</p>
      <h1 className="text-[36px] md:text-[48px] leading-[1.02] font-extrabold tracking-[-0.045em] text-ink text-center">{t("member.ms.title", lang)}</h1>
      <p className="text-sm text-ink-3 text-center mt-2">{t("member.ms.readOnly", lang)}</p>

      {(running.length > 0 || contracts.length > 0) && (
        <section className="mt-8">
          <SectionTitle>{t("member.ms.running", lang)}</SectionTitle>
          <div className="grid gap-3 md:grid-cols-2">
            {contracts.map((c) => <ContractCard key={c.code} c={c} lang={lang} />)}
            {running.map((m) => <MembershipCard key={m.code} m={m} lang={lang} />)}
          </div>
        </section>
      )}

      <section className={`${card} p-5 mt-8`} data-member-ms-history>
        <SectionTitle>{t("member.ms.history", lang)}</SectionTitle>
        {history.length === 0 ? <p className="text-sm text-ink-3">{t("member.ms.none", lang)}</p> : (
          <ul className="divide-y divide-line">
            {history.map((m) => (
              <li key={m.code} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{m.plan ?? m.code}</p>
                  <p className="text-sm text-ink-3">{fmtDay(m.startsOn, lang)} – {fmtDay(m.endsOn, lang)} · {m.code}</p>
                </div>
                <div className="flex gap-2">
                  <MemberChip tone={tone(m.status)}>{state(m.status)}</MemberChip>
                  {m.status !== "cancelled" && (
                    <MemberChip tone={m.paid ? "ok" : "warn"}>{t(m.paid ? "member.ms.paid" : "member.ms.unpaid", lang)}</MemberChip>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${card} p-5 mt-6`} data-member-ms-contracts>
        <SectionTitle>{t("member.ms.contracts", lang)}</SectionTitle>
        {contractHistory.length === 0 ? <p className="text-sm text-ink-3">{t("member.ms.noContracts", lang)}</p> : (
          <ul className="divide-y divide-line">
            {contractHistory.map((c) => (
              <li key={c.code} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{c.unit}</p>
                  <p className="text-sm text-ink-3">{fmtDay(c.startsOn, lang)} – {fmtDay(c.endsOn, lang)} · {c.code}</p>
                </div>
                <MemberChip tone={tone(c.state)}>{state(c.state)}</MemberChip>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${card} p-5 mt-6`} data-member-ms-bookings>
        <SectionTitle>{t("member.ms.bookings", lang)}</SectionTitle>
        <p className="text-sm text-ink-3 -mt-1 mb-3">{t("member.ms.bookingsNote", lang)}</p>
        {bookings.length === 0 ? <p className="text-sm text-ink-3">{t("member.ms.noBookings", lang)}</p> : (
          <ul className="divide-y divide-line">
            {bookings.map((b) => (
              <li key={b.code} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{b.unit}</p>
                  <p className="text-sm text-ink-3">{fmtEventWhen(b.startsAt, b.endsAt, lang)} · {b.code}</p>
                </div>
                <MemberChip tone={tone(b.status)}>{state(b.status)}</MemberChip>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
