import { SiteBanner } from "@/components/site/SiteBanner";
import { HouseRulesView, houseRuleChips } from "@/components/site/HouseRulesView";
import { card } from "@/components/member/MemberCards";
import { requireSiteMember } from "@/lib/auth/member-access";
import { readSiteHouseRules } from "@/lib/coworking/house-rules-read";
import { memberSiteInfo } from "@/lib/member/account-read";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

/** The site's house rules, read-only — the same rendering as the signup form and the printed sheet. */
export default async function MemberSiteRules({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await requireSiteMember(id, { activeOnly: true, next: `/account/site/${id}/peraturan` });
  const [lang, rules, info] = await Promise.all([getLocale(), readSiteHouseRules(access.siteId), memberSiteInfo(access)]);
  const empty = !rules || (rules.rules.length === 0 && houseRuleChips(rules, lang).length === 0);

  return (
    <div className="max-w-3xl" data-member-rules={access.siteId}>
      <SiteBanner siteId={access.siteId} name={info.name} brand={info.brand} imageBase={`/api/account/site/${access.siteId}/photo`} />
      <p className="text-sm font-semibold text-ink-3 text-center">{info.name}</p>
      <h1 className="text-[36px] md:text-[48px] leading-[1.02] font-extrabold tracking-[-0.045em] text-ink text-center">{t("rules.title", lang)}</h1>
      <section className={`${card} p-6 mt-6`}>
        {empty ? <p className="text-sm text-ink-3">{t("member.rules.none", lang)}</p> : <HouseRulesView data={rules!} lang={lang} heading={false} />}
      </section>
    </div>
  );
}
