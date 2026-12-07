import Image from "next/image";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { pill, kicker } from "@/components/brand/styles";
import { getLocale } from "@/lib/i18n/server";
import { t, type StringKey } from "@/lib/i18n/strings";

/**
 * The homepage — the ecosystem page ("An ecosystem for spaces and
 * communities", owner prototype of 7 Dec 2026). It speaks to everyone who
 * uses a space; the operator pitch that used to be here lives on
 * /for-operators.
 *
 * Where the prototype links to something that does not exist yet, the link
 * goes to the nearest real thing: the space cards go to /listings, the
 * community button to the public site directory /search-site.
 * scripts/test-homepage-links.js checks every link lands.
 */
export const metadata = {
  title: "Cosystem — An ecosystem for spaces and communities",
  description: "Discover and grow spaces where people work, live, and connect.",
};

const CATEGORIES: { title: StringKey; desc: StringKey; icon: React.ReactNode }[] = [
  {
    title: "eco.cat.cowork.t",
    desc: "eco.cat.cowork.d",
    icon: <><path d="m24 5 19 10-19 10L5 15 24 5Z" /><path d="m5 24 19 10 19-10M5 33l19 10 19-10" /></>,
  },
  {
    title: "eco.cat.hub.t",
    desc: "eco.cat.hub.d",
    icon: <><circle cx="17" cy="15" r="7" /><path d="M4 40v-3a12 12 0 0 1 24 0v3M32 9a7 7 0 0 1 0 13M34 28a10 10 0 0 1 10 10v2" /></>,
  },
  {
    title: "eco.cat.live.t",
    desc: "eco.cat.live.d",
    icon: <><path d="M5 22h38v20H5zM9 22V9h30v13M5 31h38M13 42v-7M35 42v-7" /><path d="M15 15h18" /></>,
  },
  {
    title: "eco.cat.res.t",
    desc: "eco.cat.res.d",
    icon: <path d="M5 42V19h15v23M20 42V7h14v35M34 42V14h9v28M10 25h5M10 32h5M25 14h4M25 22h4M25 30h4M25 37h4M38 21h1M38 29h1M38 36h1" />,
  },
];

const SPACES: { img: string; title: StringKey; desc: StringKey; alt: StringKey }[] = [
  { img: "/images/home/eco-coworking.jpg",      title: "eco.sp.cowork.t", desc: "eco.sp.cowork.d", alt: "eco.sp.cowork.a" },
  { img: "/images/home/eco-meeting-room.jpg",   title: "eco.sp.meet.t",   desc: "eco.sp.meet.d",   alt: "eco.sp.meet.a" },
  { img: "/images/home/eco-private-office.jpg", title: "eco.sp.office.t", desc: "eco.sp.office.d", alt: "eco.sp.office.a" },
  { img: "/images/home/eco-event-space.jpg",    title: "eco.sp.event.t",  desc: "eco.sp.event.d",  alt: "eco.sp.event.a" },
];

const DASH_MENU: StringKey[] = [
  "eco.dash.overview", "eco.dash.members", "eco.dash.spaces",
  "eco.dash.bookings", "eco.dash.events", "eco.dash.payments",
];

const wrap = "max-w-[1240px] mx-auto px-4 md:px-6";
const h2 = "text-[32px] md:text-[clamp(32px,3.5vw,46px)] leading-[1.08] font-extrabold tracking-[-0.04em]";

export default async function HomePage() {
  const lang = await getLocale();

  return (
    <>
      <Navbar />
      <main className="bg-cream-2">
        {/* ── Hero ────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden">
          <div className={`${wrap} grid lg:grid-cols-[48%_52%] items-center`}>
            <div className="relative z-10 pt-14 pb-8 lg:py-[110px] max-w-[640px]">
              <h1 className="text-[44px] md:text-[clamp(46px,5.1vw,72px)] leading-[1.03] font-extrabold tracking-[-0.05em] text-ink mb-6">
                {t("eco.hero.title", lang)}
                <span className="text-brand">.</span>
              </h1>
              <p className="text-lg md:text-xl leading-[1.55] text-ink-3 mb-8 max-w-[480px]">
                {t("eco.hero.sub", lang)}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/listings" className={pill.primary}>
                  <svg aria-hidden viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                    <circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" />
                  </svg>
                  {t("eco.hero.listings", lang)} <span aria-hidden>→</span>
                </Link>
                <Link href="/for-operators" className={pill.secondary}>
                  <svg aria-hidden viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h6M10 21v-3h4v3" />
                  </svg>
                  {t("nav.forOperators", lang)} <span aria-hidden>→</span>
                </Link>
              </div>
            </div>
            <div className="relative h-[300px] sm:h-[400px] lg:h-[620px] -mx-4 md:-mx-6 lg:mx-0 lg:-mr-[calc((100vw-1240px)/2+24px)]">
              <Image
                src="/images/home/eco-hero-community.jpg"
                alt=""
                fill
                preload
                sizes="(min-width: 1024px) 55vw, 100vw"
                className="object-cover lg:rounded-bl-[40px]"
              />
            </div>
          </div>
        </section>

        {/* ── Categories ──────────────────────────────────────────── */}
        <section className={`${wrap} relative z-10 mt-6 lg:-mt-12`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-y-5 rounded-[26px] bg-white/90 border border-white shadow-lift p-6 lg:px-5 lg:py-7">
            {CATEGORIES.map((c, i) => (
              <article
                key={c.title}
                className={`flex items-center gap-4 px-2 lg:px-5 min-w-0 ${i > 0 ? "lg:border-l lg:border-line" : ""}`}
              >
                <svg aria-hidden viewBox="0 0 48 48" className="shrink-0 w-11 h-11 text-brand" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
                  {c.icon}
                </svg>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold tracking-[-0.02em] text-ink mb-1">{t(c.title, lang)}</h3>
                  <p className="text-[13px] leading-snug text-ink-3">{t(c.desc, lang)}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ── Explore spaces ──────────────────────────────────────── */}
        <section id="spaces" className={`${wrap} scroll-mt-20 py-16 md:py-[100px]`}>
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 mb-8">
            <div>
              <p className={kicker}>{t("eco.list.kicker", lang)}</p>
              <h2 className={`${h2} mt-3 mb-3 text-ink`}>{t("eco.list.title", lang)}</h2>
              <p className="text-base text-ink-3 max-w-[560px]">{t("eco.list.sub", lang)}</p>
            </div>
            <Link href="/listings" className="shrink-0 text-sm font-bold text-brand-ink hover:underline">
              {t("eco.list.more", lang)} <span aria-hidden>→</span>
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-[18px]">
            {SPACES.map((s) => (
              <Link
                key={s.title}
                href="/listings"
                className="overflow-hidden rounded-[18px] bg-white border border-line transition-all duration-200 hover:-translate-y-1 hover:shadow-lift"
              >
                <div className="relative h-[130px] md:h-[190px]">
                  <Image src={s.img} alt={t(s.alt, lang)} fill sizes="(min-width: 1024px) 300px, 50vw" className="object-cover" />
                </div>
                <div className="p-3 md:p-[18px]">
                  <h3 className="text-sm md:text-[17px] font-bold tracking-[-0.02em] text-ink mb-1">{t(s.title, lang)}</h3>
                  <p className="text-[12px] md:text-[13px] leading-[1.45] text-ink-3">{t(s.desc, lang)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── Community ───────────────────────────────────────────── */}
        <section id="community" className={`${wrap} scroll-mt-20 pb-6`}>
          <div className="grid md:grid-cols-2 overflow-hidden rounded-[28px] bg-panel text-white min-h-[340px]">
            <div className="p-8 md:p-[54px] self-center">
              <p className={`${kicker} text-brand-light`}>{t("eco.com.kicker", lang)}</p>
              <h2 className={`${h2} mt-3 mb-4`}>{t("eco.com.title", lang)}</h2>
              <p className="text-base leading-[1.6] text-white/75 mb-7 max-w-[460px]">{t("eco.com.sub", lang)}</p>
              <Link href="/search-site" className={pill.primary}>
                {t("eco.com.cta", lang)} <span aria-hidden>→</span>
              </Link>
            </div>
            <div className="relative min-h-[240px]">
              <Image src="/images/home/eco-hero-community.jpg" alt={t("eco.com.alt", lang)} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
            </div>
          </div>
        </section>

        {/* ── For operators ───────────────────────────────────────── */}
        <section id="operators" className={`${wrap} scroll-mt-20 pt-6 pb-16 md:pb-[100px]`}>
          <div className="grid md:grid-cols-2 overflow-hidden rounded-[28px] bg-cream border border-line min-h-[340px]">
            <div className="p-8 md:p-[54px] self-center">
              <p className={kicker}>{t("eco.op.kicker", lang)}</p>
              <h2 className={`${h2} mt-3 mb-4 text-ink`}>{t("eco.op.title", lang)}</h2>
              <p className="text-base leading-[1.6] text-ink-3 mb-7 max-w-[480px]">{t("eco.op.sub", lang)}</p>
              <Link href="/for-operators" className={pill.primary}>
                {t("eco.op.cta", lang)} <span aria-hidden>→</span>
              </Link>
            </div>
            {/* Illustrative dashboard, drawn in markup like the prototype. */}
            <div aria-hidden className="relative hidden md:flex items-center p-8 pr-0">
              <div className="w-full rounded-l-2xl bg-white shadow-lift border border-line overflow-hidden text-[12px]">
                <div className="flex justify-between items-center px-4 py-3 border-b border-line">
                  <b className="text-ink"><span className="text-brand">●</span> cosystem.</b>
                  <span className="text-ink-3">{t("eco.dash.overview", lang)}</span>
                </div>
                <div className="grid grid-cols-[120px_1fr]">
                  <ul className="bg-canvas p-4 space-y-2.5 text-ink-3">
                    {DASH_MENU.map((k, i) => (
                      <li key={k} className={i === 0 ? "font-bold text-brand-ink" : ""}>{t(k, lang)}</li>
                    ))}
                  </ul>
                  <div className="p-4">
                    <strong className="text-ink text-sm">{t("eco.dash.overview", lang)}</strong>
                    <div className="grid grid-cols-3 gap-2 my-3">
                      {([["128", "eco.dash.members"], ["24", "eco.dash.bookings"], ["06", "eco.dash.events"]] as const).map(([n, k]) => (
                        <div key={k} className="rounded-lg border border-line p-2 text-ink-3">
                          <b className="block text-lg text-ink">{n}</b>{t(k, lang)}
                        </div>
                      ))}
                    </div>
                    <div className="flex items-end gap-1.5 h-[90px]">
                      {[40, 62, 48, 75, 58, 88, 70, 95].map((h, i) => (
                        <i key={i} className="flex-1 rounded-t bg-brand-light" style={{ height: `${h}%` }} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
