import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HouseRulesView, houseRuleChips } from "@/components/site/HouseRulesView";
import { hasHouseRules } from "@/lib/coworking/house-rules-read";
import { getLocale } from "@/lib/i18n/server";
import { t, type Lang, type StringKey } from "@/lib/i18n/strings";
import { kicker } from "@/components/brand/styles";
import { initials } from "@/lib/coworking/initials";
import { siteTypeLabel, UNIT_TYPES } from "@/lib/coworking/taxonomy";
import { getStorefront, planIsQuoted, unitIsQuoted, type Storefront } from "@/lib/marketplace/storefront";
import { InquiryForm } from "./InquiryForm";
import { BookingForm } from "./BookingForm";
import { getSessionUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * A site's storefront on the marketplace (Tahap 1, owner 19 Dec 2026): the
 * units and membership plans its operator chose to publish, with prices,
 * photos, shared facilities and house rules. Units let by the hour or the day
 * are booked here directly (Tahap 3), waiting for the site's approval; no
 * money is taken online. Lease units and yearly plans read "from" with a quote button,
 * which opens the request form below (Tahap 2) with the card picked. 404 for
 * a site that is not listed publicly or not active.
 */

type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<{ unit?: string; plan?: string; book?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStorefront(slug);
  return data ? { title: data.site.name } : {};
}

const idr = (n: number) => `Rp${new Intl.NumberFormat("id-ID").format(n)}`;
const hhmm = (v: string | null) => (v ? v.slice(0, 5) : "");

const UNIT_PER: Record<string, StringKey> = { hourly: "p.perHour", daily: "p.perDay", monthly: "p.perMonth", lease: "p.perMonth" };
const PLAN_PER: Record<string, StringKey> = { daily: "p.perDay", weekly: "p.perWeek", monthly: "p.perMonth", yearly: "p.perYear" };

export default async function StorefrontPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = (await searchParams) ?? {};
  const [data, lang, me] = await Promise.all([getStorefront(slug), getLocale(), getSessionUser()]);
  if (!data) notFound();
  const { site, units, plans, amenities, rules, signupToken } = data;

  const hours = site.opening_time && site.closing_time
    ? `${hhmm(site.opening_time)} – ${hhmm(site.closing_time)}`
    : t("dir.open24", lang);
  const bookable = units.filter((u) => u.bookable);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const bookUnit = bookable.some((u) => u.id === sp.book) ? sp.book! : "";
  const loginHref = `/auth/login?next=${encodeURIComponent(`/p/${site.slug}${bookUnit ? `?book=${bookUnit}` : ""}#booking`)}`;
  const groups = UNIT_TYPES
    .map((ut) => ({ type: ut.value, rows: units.filter((u) => u.unit_type === ut.value) }))
    .filter((g) => g.rows.length > 0);

  return (
    <>
      <Navbar />
      <main className="bg-white" data-storefront={site.slug}>
        <section className="bg-cream-2 border-b border-line">
          {site.has_header ? (
            // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
            <img src={`/api/search-site/${site.slug}/brand?which=header`} alt="" className="w-full h-48 md:h-72 object-cover" />
          ) : <div className="h-20 md:h-28" />}
          <div className="max-w-[1160px] mx-auto px-4 md:px-6 pb-10">
            <div className="-mt-12 w-24 h-24 rounded-full bg-white border-4 border-white shadow-card overflow-hidden flex items-center justify-center">
              {site.has_logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                <img src={`/api/search-site/${site.slug}/brand?which=logo`} alt={`Logo ${site.name}`} className="w-full h-full object-contain" />
              ) : (
                <span aria-hidden className="w-full h-full rounded-full bg-brand text-white text-2xl font-extrabold flex items-center justify-center">{initials(site.name)}</span>
              )}
            </div>
            <p className={`${kicker} mt-4`}>{siteTypeLabel(site.site_type)}{site.area ? ` · ${site.area}` : ""}</p>
            <h1 className="mt-2 text-[32px] md:text-[44px] leading-[1.05] font-extrabold tracking-[-0.045em] text-ink">{site.name}</h1>
            <div className="mt-3 space-y-1 text-sm text-ink-2">
              {site.address && (
                <p className="flex items-start gap-1">
                  <span aria-hidden className="material-symbols-outlined text-base text-brand">location_on</span>
                  {site.google_maps_url
                    ? <a href={site.google_maps_url} target="_blank" rel="noopener noreferrer" className="hover:underline">{site.address}</a>
                    : <span>{site.address}</span>}
                </p>
              )}
              <p className="flex items-center gap-1">
                <span aria-hidden className="material-symbols-outlined text-base text-brand">schedule</span>
                {t("dir.hours", lang)}: {hours}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
            {signupToken && (
              <Link href={`/daftar/${signupToken}`} className="inline-flex items-center gap-1 px-5 py-2.5 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong">
                {t("p.signup", lang)}
                <span aria-hidden className="material-symbols-outlined text-base">arrow_forward</span>
              </Link>
            )}
            <a href="#permintaan" className="inline-flex items-center gap-1 px-5 py-2.5 rounded-full border border-line-strong bg-white text-sm font-semibold text-ink-2 hover:bg-canvas" data-storefront-ask>
              <span aria-hidden className="material-symbols-outlined text-base">forum</span>
              {t("p.ask", lang)}
            </a>
            </div>
          </div>
        </section>

        <div className="max-w-[1160px] mx-auto px-4 md:px-6 py-10 space-y-12">
          <section aria-labelledby="units">
            <h2 id="units" className="text-2xl font-extrabold tracking-[-0.03em] text-ink">{t("p.units", lang)}</h2>
            {groups.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center text-sm text-ink-3" data-storefront-empty>
                {t("p.noUnits", lang)}
              </p>
            ) : groups.map((g) => (
              <div key={g.type} className="mt-6">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-3">{t(`p.ut.${g.type}` as StringKey, lang)}</h3>
                <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {g.rows.map((u) => <UnitCard key={u.id} unit={u} slug={site.slug} lang={lang} />)}
                </ul>
              </div>
            ))}
          </section>

          {bookable.length > 0 && (
            <section aria-labelledby="booking-h" id="booking" className="scroll-mt-24 max-w-3xl">
              <h2 id="booking-h" className="text-2xl font-extrabold tracking-[-0.03em] text-ink mb-4">{t("p.book.title", lang)}</h2>
              <BookingForm
                key={bookUnit}
                slug={site.slug}
                lang={lang}
                units={bookable.map((u) => ({ id: u.id, name: u.name, letting_mode: u.letting_mode, price: u.price }))}
                initialUnit={bookUnit}
                signedIn={!!me}
                loginHref={loginHref}
                today={today}
                open={site.opening_time ? hhmm(site.opening_time) : null}
                close={site.closing_time ? hhmm(site.closing_time) : null}
              />
            </section>
          )}

          {plans.length > 0 && (
            <section aria-labelledby="plans">
              <h2 id="plans" className="text-2xl font-extrabold tracking-[-0.03em] text-ink">{t("p.plans", lang)}</h2>
              <ul className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {plans.map((p) => <PlanCard key={p.id} plan={p} slug={site.slug} lang={lang} />)}
              </ul>
            </section>
          )}

          {amenities.length > 0 && (
            <section aria-labelledby="amenities">
              <h2 id="amenities" className="text-2xl font-extrabold tracking-[-0.03em] text-ink">{t("p.amenities", lang)}</h2>
              <ul className="mt-4 flex flex-wrap gap-2" data-storefront-amenities>
                {amenities.map((a) => (
                  <li key={a.label} className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-full bg-cream border border-line text-ink-2">
                    {a.icon && <span aria-hidden className="material-symbols-outlined text-base text-brand">{a.icon}</span>}
                    {a.label}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="permintaan-h" id="permintaan" className="scroll-mt-24 max-w-3xl">
            <h2 id="permintaan-h" className="text-2xl font-extrabold tracking-[-0.03em] text-ink mb-4">{t("p.inq.title", lang)}</h2>
            <InquiryForm
              key={`${sp.unit ?? ""}|${sp.plan ?? ""}`}
              slug={site.slug}
              lang={lang}
              today={today}
              options={[
                ...units.map((u) => ({ value: `u:${u.id}`, label: u.name })),
                ...plans.map((p) => ({ value: `p:${p.id}`, label: p.name })),
              ]}
              initialAbout={sp.unit ? `u:${sp.unit}` : sp.plan ? `p:${sp.plan}` : ""}
              initialKind={sp.unit || sp.plan ? "quote" : "visit"}
            />
          </section>

          {rules && hasHouseRules(rules) && (
            <section aria-labelledby="rules" data-storefront-rules>
              <h2 id="rules" className="text-2xl font-extrabold tracking-[-0.03em] text-ink">{t("rules.title", lang)}</h2>
              {houseRuleChips(rules, lang).length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {houseRuleChips(rules, lang).map((c) => <li key={c} className="text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-soft text-brand-ink border border-brand-light">{c}</li>)}
                </ul>
              )}
              <div className="mt-4"><HouseRulesView data={rules} lang={lang} heading={false} /></div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

function QuoteButton({ href, lang }: { href: string; lang: Lang }) {
  // To the request form at the bottom, with this card picked (Tahap 2).
  return (
    <Link href={href} data-request-quote
      className="mt-3 w-full inline-flex justify-center px-4 py-2 rounded-full border border-line-strong text-sm font-semibold text-ink-2 hover:bg-canvas">
      {t("p.requestQuote", lang)}
    </Link>
  );
}

function UnitCard({ unit, slug, lang }: { unit: Storefront["units"][number]; slug: string; lang: Lang }) {
  const quoted = unitIsQuoted(unit.letting_mode);
  const first = unit.photos[0];
  return (
    <li className="bg-white rounded-[19px] border border-line shadow-card overflow-hidden flex flex-col" data-storefront-unit={unit.name}>
      {first && (
        // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
        <img src={`/api/p/${slug}/photo?id=${first.id}`} alt={first.caption ?? unit.name} loading="lazy" className="w-full h-44 object-cover" />
      )}
      <div className="p-5 flex-1 flex flex-col">
        <h4 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{unit.name}</h4>
        <p className="text-xs text-ink-3 mt-0.5">
          {unit.capacity} {t("p.capacity", lang)}{unit.size_sqm ? ` · ${unit.size_sqm} m²` : ""}
          {unit.photos.length > 1 ? ` · ${unit.photos.length} foto` : ""}
        </p>
        <p className="mt-2 text-sm text-ink-2 whitespace-pre-line">{unit.description}</p>
        <p className="mt-auto pt-4 text-lg font-extrabold tracking-[-0.03em] tabular-nums text-ink" data-storefront-price>
          {quoted && <span className="text-sm font-semibold text-ink-3">{t("p.from", lang)} </span>}
          {idr(unit.price)}
          <span className="text-sm font-semibold text-ink-3"> / {t(UNIT_PER[unit.letting_mode] ?? "p.perMonth", lang)}</span>
        </p>
        {quoted && <QuoteButton href={`/p/${slug}?unit=${unit.id}#permintaan`} lang={lang} />}
        {unit.bookable && (
          <Link href={`/p/${slug}?book=${unit.id}#booking`} data-book-unit
            className="mt-3 w-full inline-flex justify-center items-center gap-1 px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong">
            <span aria-hidden className="material-symbols-outlined text-base">event_available</span>
            {t("p.book", lang)}
          </Link>
        )}
      </div>
    </li>
  );
}

function PlanCard({ plan, slug, lang }: { plan: Storefront["plans"][number]; slug: string; lang: Lang }) {
  const quoted = planIsQuoted(plan.period);
  const perks = [
    plan.hot_desk ? t("p.hotDesk", lang) : null,
    plan.day_passes ? `${plan.day_passes} ${t("p.dayPasses", lang)}` : null,
    plan.meeting_hours ? `${plan.meeting_hours} ${t("p.meetingHours", lang)}` : null,
    plan.mail ? t("p.mail", lang) : null,
    plan.address ? t("p.address", lang) : null,
  ].filter(Boolean) as string[];
  return (
    <li className="bg-white rounded-[19px] border border-line shadow-card p-5 flex flex-col" data-storefront-plan={plan.name}>
      <h3 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{plan.name}</h3>
      <p className="mt-1 text-xl font-extrabold tracking-[-0.03em] tabular-nums text-ink" data-storefront-price>
        {quoted && <span className="text-sm font-semibold text-ink-3">{t("p.from", lang)} </span>}
        {idr(plan.price)}
        <span className="text-sm font-semibold text-ink-3"> / {t(PLAN_PER[plan.period] ?? "p.perMonth", lang)}</span>
      </p>
      {perks.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
          {perks.map((p) => <li key={p} className="rounded-full bg-cream border border-line px-2.5 py-1 text-ink-2">{p}</li>)}
        </ul>
      )}
      <p className="mt-3 text-sm text-ink-2 whitespace-pre-line">{plan.description}</p>
      {quoted && <div className="mt-auto"><QuoteButton href={`/p/${slug}?plan=${plan.id}#permintaan`} lang={lang} /></div>}
    </li>
  );
}
