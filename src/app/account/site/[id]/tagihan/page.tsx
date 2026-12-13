import { SiteBanner } from "@/components/site/SiteBanner";
import { StatementSheet } from "@/components/folio/StatementSheet";
import { PrintButton } from "@/components/print/PrintButton";
import { PRINT_CSS } from "@/components/print/print.css";
import { requireSiteMember } from "@/lib/auth/member-access";
import { memberSiteInfo } from "@/lib/member/account-read";
import { memberClaimTargets, memberSiteBill } from "@/lib/member/bills-read";
import { myClaims, proofChannels } from "@/lib/member/claims-read";
import { MEMBER_FEATURES } from "@/lib/member/features";
import { PaymentProofForm } from "@/components/member/PaymentProofForm";
import { BillSummary, DueList, MemberChip, SectionTitle, card, rupiah } from "@/components/member/MemberCards";
import { statementMonths, statementPeriod } from "@/lib/member/bill-rules";
import { buildStatement } from "@/lib/coworking/folio-read";
import { invoicePaymentChannels } from "@/lib/coworking/payment-channels-read";
import { jakartaToday } from "@/lib/coworking/folio-statements";
import { getLocale } from "@/lib/i18n/server";
import { t, type Lang } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

const monthLabel = (ym: string, lang: Lang) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString(lang === "en" ? "en-GB" : "id-ID", { month: "long", year: "numeric", timeZone: "UTC" });

/**
 * A member's bills at one site (docs/rencana-panel-member.md phase 4):
 *
 *   1. what is owed now and what is coming — folio and outside it together;
 *   2. outside the folio: contract instalments and membership months paid
 *      straight to the site, due and later;
 *   3. the personal folio as the same statement staff print and a sent link
 *      opens (StatementSheet), one month at a time, with "how to pay" from
 *      the site's manual channels. Print / save as PDF.
 *
 * Open to an inactive member too (owner's decision #2: to settle what is
 * left). The folio is the member's own; the team's folio stays with staff
 * (decision #4). Payment proof (phase 6: "Sudah membayar?", the member's
 * own claims) shows only while MEMBER_FEATURES.paymentProof is on. Paying
 * online (Cosystem Pay) is not built.
 */
export default async function MemberSiteBills({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ bulan?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const access = await requireSiteMember(id, { next: `/account/site/${id}/tagihan` });
  const today = jakartaToday();
  const period = statementPeriod(sp.bulan, today);
  const key = { userId: access.userId, siteId: access.siteId, memberId: access.memberId };

  const proof = MEMBER_FEATURES.paymentProof;
  const [lang, info, { folio, bill }, channels, targets, proofCh, claims] = await Promise.all([
    getLocale(),
    memberSiteInfo(access),
    memberSiteBill(key, today),
    invoicePaymentChannels(access.siteId),
    proof ? memberClaimTargets(key) : Promise.resolve([]),
    proof ? proofChannels(access.siteId) : Promise.resolve([]),
    proof ? myClaims(key) : Promise.resolve([]),
  ]);
  const st = folio ? buildStatement(folio, period.from, period.to) : null;
  const hasFolio = !!folio && (folio.charges.length > 0 || folio.payments.length > 0);
  const months = statementMonths(access.joinedOn, today);
  const outside = bill.dueItems.length + bill.laterItems.length;

  return (
    <div className="max-w-4xl" data-member-bills={access.siteId}>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="no-print">
        <SiteBanner siteId={access.siteId} name={info.name} brand={info.brand} imageBase={`/api/account/site/${access.siteId}/photo`} />
        <p className="text-sm font-semibold text-ink-3 text-center">{info.name}</p>
        <h1 className="text-[36px] md:text-[48px] leading-[1.02] font-extrabold tracking-[-0.045em] text-ink text-center">{t("member.bills.title", lang)}</h1>

        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <BillSummary bill={bill} lang={lang} />
            <p className="text-xs text-ink-3 leading-[1.6]">{t("member.bills.howToPay", lang)}</p>
            {access.groupId && <p className="text-xs text-ink-3 leading-[1.6]" data-member-bills-team>{t("member.bills.team", lang)}</p>}
          </div>

          <section className={`${card} p-5 lg:col-span-7`} data-member-bills-outside>
            <SectionTitle>{t("member.bills.outside", lang)}</SectionTitle>
            <p className="text-sm text-ink-3 -mt-1 mb-3">{t("member.bills.outsideNote", lang)}</p>
            {outside === 0 ? (
              <p className="text-sm text-ink-3">{t("member.bills.noneOutside", lang)}</p>
            ) : (
              <div className="space-y-4">
                {bill.dueItems.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-3">{t("member.bills.dueNow", lang)}</p>
                    <DueList items={bill.dueItems} lang={lang} overdueBefore={today} />
                  </div>
                )}
                {bill.laterItems.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-3">{t("member.bills.later", lang)}</p>
                    <DueList items={bill.laterItems} lang={lang} />
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {proof && (
          <section className={`${card} p-5 mt-6`} data-member-proof>
            <SectionTitle>{t("member.proof.title", lang)}</SectionTitle>
            <p className="text-sm text-ink-3 -mt-1 mb-4">{t("member.proof.lede", lang)}</p>
            <PaymentProofForm
              siteId={access.siteId}
              // Record ids stay on the server: the browser gets a token, label and amount.
              targets={targets.map(({ token, label, owed, exact }) => ({ token, label, owed, exact }))}
              channels={proofCh.map(({ id, label }) => ({ id, label }))}
              today={today}
            />
            {claims.length > 0 && (
              <div className="mt-6" data-member-proof-mine>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-3">{t("member.proof.mine", lang)}</p>
                <ul className="divide-y divide-line">
                  {claims.map((c) => (
                    <li key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{c.target} · {rupiah(c.amount)}</p>
                        <p className="text-sm text-ink-3">{c.channel} · {c.paidOn}{c.rejectReason ? ` · ${c.rejectReason}` : ""}</p>
                      </div>
                      <MemberChip tone={c.status === "accepted" ? "ok" : c.status === "rejected" ? "muted" : "warn"}>
                        {t(`member.proof.${c.status}`, lang)}
                      </MemberChip>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <div className="mt-10 mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{t("member.bills.folio", lang)}</h2>
            <p className="text-sm text-ink-3">{t("member.bills.folioNote", lang)}</p>
          </div>
          {hasFolio && (
            <form className="flex flex-wrap items-end gap-2" data-member-bills-period>
              <label className="text-xs font-semibold text-ink-2">{t("member.bills.month", lang)}
                <select name="bulan" defaultValue={period.month} className="block h-10 px-3 rounded-lg border border-line-strong bg-white text-sm">
                  {months.map((m) => <option key={m} value={m}>{monthLabel(m, lang)}</option>)}
                </select>
              </label>
              <button type="submit" className="h-10 px-4 rounded-lg border border-line-strong bg-white text-sm font-medium text-ink-2">{t("member.bills.show", lang)}</button>
              <PrintButton label={t("member.bills.print", lang)} />
            </form>
          )}
        </div>
      </div>

      {hasFolio && st ? (
        <StatementSheet site={{ name: info.name, address: info.address }} st={st} holder={{ kind: "member", id: access.memberId }}
          from={period.from} to={period.to} today={today} channels={channels} />
      ) : (
        <p className={`${card} no-print p-5 text-sm text-ink-3`}>{t("member.bills.noFolio", lang)}</p>
      )}
    </div>
  );
}
