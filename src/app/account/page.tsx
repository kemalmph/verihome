import Link from "next/link";
import { AccountSidebar } from "@/components/layout/AccountSidebar";
import { ContractCard, EventRow, MemberChip, MembershipCard, SectionTitle, card, rupiah } from "@/components/member/MemberCards";
import { requireAccountUser } from "@/lib/auth/member-access";
import { memberContracts, memberEvents, memberMemberships, myMemberSites } from "@/lib/member/account-read";
import { mySiteBills } from "@/lib/member/bills-read";
import { memberSiteHref } from "@/lib/member/site-nav";
import { guestUnitOverview } from "@/lib/guest/unit";
import { fmtDay } from "@/lib/member/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";
import { pill } from "@/components/brand/styles";

export const dynamic = "force-dynamic";

/**
 * /account: the person's home in the ecosystem (docs/rencana-panel-member.md
 * "Beranda"). Everything here is theirs and nobody else's: one card per site
 * they belong to — a room or office contract, or a membership with this
 * month's quota — a marketplace stay, and upcoming events from every site,
 * each labelled with its site. Bills come first, per site and never summed
 * into one total: every site is a different payee (phase 4). An inactive
 * membership still shows its bill — decision #2 keeps it payable.
 *
 * Someone with no place sees an honest empty page with the directory — the
 * placeholder figures and the made-up consultation that stood here are gone.
 */
export default async function AccountHome() {
  const me = await requireAccountUser("/account");
  const lang = await getLocale();
  const admin = createAdminClient();

  const [{ data: u }, sites, stay] = await Promise.all([
    admin.from("users").select("name, nickname, photo_key").eq("id", me.id).maybeSingle(),
    myMemberSites(me.id),
    guestUnitOverview().catch(() => null),
  ]);
  const activeSites = sites.filter((s) => s.memberStatus === "active");
  const [bills, contracts, memberships, events] = await Promise.all([
    mySiteBills(me.id, sites.map((s) => ({ siteId: s.id, memberId: s.memberId }))),
    memberContracts(me.id, activeSites.map((s) => s.id)),
    memberMemberships(me.id, activeSites.map((s) => ({ siteId: s.id, memberId: s.memberId }))),
    memberEvents(activeSites.map((s) => s.id)),
  ]);

  const name = (u?.name as string | null) ?? me.email?.split("@")[0] ?? "";
  const greetName = (u?.nickname as string | null) || name.split(" ")[0];
  const siteName = new Map(sites.map((s) => [s.id, s.name]));
  const marketStay = stay?.current ?? stay?.next ?? null;
  const nothing = sites.length === 0 && !marketStay && !stay?.tenancy;
  // Sites where something is owed now, most first; each its own line and link.
  const owing = sites
    .map((s) => ({ site: s, bill: bills.get(s.id) }))
    .filter((x): x is { site: typeof sites[number]; bill: NonNullable<typeof x.bill> } => !!x.bill && x.bill.owedNow > 0)
    .sort((a, b) => b.bill.owedNow - a.bill.owedNow);

  return (
    <div className="flex min-h-screen bg-canvas">
      <AccountSidebar userName={greetName || name} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--dash-sidebar-w) md:transition-[margin] p-4 sm:p-6 md:p-12 pt-20 md:pt-12 max-w-6xl" data-account-home>
        <header className="flex items-center gap-4 mb-10">
          {u?.photo_key ? (
            // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
            <img src="/api/account/photo" alt="" className="w-16 h-16 rounded-full object-cover border-4 border-white shadow-card" />
          ) : (
            <span aria-hidden className="w-16 h-16 rounded-full bg-brand text-white text-2xl font-extrabold flex items-center justify-center shadow-brand">
              {(greetName || "?").charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-[32px] md:text-[44px] leading-[1.05] font-extrabold tracking-[-0.045em] text-ink truncate">
              {t("account.home.hello", lang)}, {greetName}
            </h1>
            <p className="text-base text-ink-3">{t("account.home.subtitle", lang)}</p>
          </div>
        </header>

        {nothing ? (
          <section className={`${card} p-8 max-w-2xl`} data-account-empty>
            <span aria-hidden className="material-symbols-outlined text-4xl text-brand">travel_explore</span>
            <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mt-2">{t("account.home.noPlaces", lang)}</h2>
            <p className="text-sm text-ink-2 mt-2 leading-[1.65]">{t("account.home.noPlacesBody", lang)}</p>
            <Link href="/search-site" className={`${pill.primary} mt-5`}>{t("account.home.explore", lang)}</Link>
          </section>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-8">
              {owing.length > 0 && (
                <section data-account-bills>
                  <SectionTitle>{t("member.bills.title", lang)}</SectionTitle>
                  <ul className={`${card} divide-y divide-line`}>
                    {owing.map(({ site, bill }) => (
                      <li key={site.id} data-account-bill={site.id}>
                        <Link href={memberSiteHref(site.id, "tagihan")} className="flex items-center justify-between gap-3 p-4 hover:bg-canvas transition-colors">
                          <div className="min-w-0">
                            <p className="font-bold text-ink truncate">{site.name}</p>
                            {bill.overdue > 0 && (
                              <p className="text-xs font-semibold text-amber-900 tabular-nums">{rupiah(bill.overdue)} {t("member.bills.overdue", lang)}</p>
                            )}
                          </div>
                          <span className="text-lg font-extrabold tracking-[-0.03em] text-ink tabular-nums whitespace-nowrap">{rupiah(bill.owedNow)} →</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {sites.length > 0 && (
                <section>
                  <SectionTitle>{t("account.home.places", lang)}</SectionTitle>
                  <div className="space-y-4">
                    {sites.map((s) => {
                      const sc = contracts.filter((c) => c.siteId === s.id);
                      const sm = memberships.filter((m) => m.siteId === s.id);
                      return (
                        <div key={s.id} className="space-y-3" data-account-site-card={s.id}>
                          <Link href={memberSiteHref(s.id, "")}
                            className={`${card} p-4 flex items-center gap-4 hover:-translate-y-0.5 hover:shadow-lift transition`}>
                            {s.logo ? (
                              // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                              <img src={`/api/account/site/${s.id}/photo?brand=logo&v=${s.logo}`} alt=""
                                className="w-12 h-12 rounded-full object-contain bg-white border border-line p-1" />
                            ) : (
                              <span aria-hidden className="w-12 h-12 rounded-full bg-brand text-white font-extrabold flex items-center justify-center">
                                {s.name.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-ink truncate">{s.name}</p>
                              <p className="text-sm text-ink-3">{t("member.since", lang)} {fmtDay(s.joinedOn, lang)}</p>
                            </div>
                            {s.memberStatus === "inactive"
                              ? <MemberChip tone="muted">{t("member.status.inactive", lang)}</MemberChip>
                              : <span className="text-sm font-semibold text-brand-ink whitespace-nowrap">{t("account.home.open", lang)} →</span>}
                          </Link>
                          {sc.map((c) => <ContractCard key={c.code} c={c} lang={lang} siteName={s.name} />)}
                          {sm.map((m) => <MembershipCard key={m.code} m={m} lang={lang} siteName={s.name} />)}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {(marketStay || stay?.tenancy) && (
                <section data-account-marketplace>
                  <SectionTitle href="/account/unit" linkLabel={t("account.home.seeUnit", lang)}>{t("account.home.marketplace", lang)}</SectionTitle>
                  <Link href={marketStay ? `/account/unit/${marketStay.id}` : "/account/unit"}
                    className={`${card} p-5 block hover:-translate-y-0.5 hover:shadow-lift transition`}>
                    <p className="text-lg font-extrabold tracking-[-0.03em] text-ink">{marketStay?.propertyName ?? stay?.tenancy?.propertyName}</p>
                    {(marketStay?.propertyArea ?? stay?.tenancy?.propertyArea) && (
                      <p className="text-sm text-ink-3">{marketStay?.propertyArea ?? stay?.tenancy?.propertyArea}</p>
                    )}
                    {marketStay && (
                      <p className="text-sm text-ink-2 mt-2">{fmtDay(marketStay.checkIn, lang)} – {fmtDay(marketStay.checkOut, lang)}</p>
                    )}
                  </Link>
                </section>
              )}
            </div>

            <div className="lg:col-span-5">
              <section data-account-events>
                <SectionTitle>{t("account.home.events", lang)}</SectionTitle>
                {events.upcoming.length ? (
                  <div className="space-y-3">
                    {events.upcoming.slice(0, 8).map((e) => (
                      <EventRow key={e.id} e={e} lang={lang} siteName={siteName.get(e.site_id)}
                        href={memberSiteHref(e.site_id, `event/${e.id}`)} />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-ink-3">{t("account.home.noEvents", lang)}</p>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
