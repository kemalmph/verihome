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
 * community button to the public site directory on /listings.
 * scripts/test-homepage-links.js checks every link lands.
 */
export const metadata = {
  title: "Cosystem — An ecosystem for spaces and communities",
  description: "Discover and grow spaces where people work, live, and connect.",
};

const CATEGORIES: { title: StringKey; desc: StringKey; img: string; alt: StringKey; icon: React.ReactNode }[] = [
  {
    title: "eco.cat.cowork.t",
    desc: "eco.cat.cowork.d",
    img: "/images/home/eco-coworking.jpg",
    alt: "eco.cat.cowork.a",
    icon: <><path d="m24 5 19 10-19 10L5 15 24 5Z" /><path d="m5 24 19 10 19-10M5 33l19 10 19-10" /></>,
  },
  {
    title: "eco.cat.hub.t",
    desc: "eco.cat.hub.d",
    img: "/images/home/model-creative-hub.jpg",
    alt: "eco.cat.hub.a",
    icon: <><circle cx="17" cy="15" r="7" /><path d="M4 40v-3a12 12 0 0 1 24 0v3M32 9a7 7 0 0 1 0 13M34 28a10 10 0 0 1 10 10v2" /></>,
  },
  {
    title: "eco.cat.live.t",
    desc: "eco.cat.live.d",
    img: "/images/home/eco-coliving.webp",
    alt: "eco.cat.live.a",
    icon: <><path d="M5 22h38v20H5zM9 22V9h30v13M5 31h38M13 42v-7M35 42v-7" /><path d="M15 15h18" /></>,
  },
  {
    title: "eco.cat.res.t",
    desc: "eco.cat.res.d",
    img: "/images/home/eco-residence.webp",
    alt: "eco.cat.res.a",
    icon: <path d="M5 42V19h15v23M20 42V7h14v35M34 42V14h9v28M10 25h5M10 32h5M25 14h4M25 22h4M25 30h4M25 37h4M38 21h1M38 29h1M38 36h1" />,
  },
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
        {/* ── Hero: the photo whole, full width, no crop; the copy sits on it
             (owner, 7 Dec 2026). On a phone the whole photo is too short to
             carry the copy, so there it is cropped to a tall frame, focused on the
             work table in the middle. Same photo as the /for-operators hero
             (owner, 7 Dec 2026). ── */}
        <section className="relative h-[520px] md:h-auto overflow-hidden bg-panel">
          <Image
            src="/images/home/hero-coworking.jpg"
            alt={t("eco.hero.alt", lang)}
            width={1672}
            height={941}
            preload
            sizes="100vw"
            className="absolute inset-0 w-full h-full object-cover object-[45%_center] md:static md:block md:h-auto"
          />
          <div aria-hidden className="md:hidden absolute inset-0 bg-[linear-gradient(0deg,rgba(15,17,18,.85)_0%,rgba(15,17,18,.55)_50%,rgba(15,17,18,.1)_100%)]" />
          <div aria-hidden className="hidden md:block absolute inset-0 bg-[linear-gradient(90deg,rgba(17,19,19,.72)_0%,rgba(17,19,19,.5)_38%,rgba(17,19,19,0)_70%)]" />
          <div className="absolute inset-0 flex items-end md:items-center">
            <div className={`${wrap} w-full`}>
            <div className="py-7 md:py-0 max-w-[640px] text-white">
              <h1 className="max-w-[560px] text-[40px] md:text-[clamp(52px,6.2vw,88px)] leading-[0.98] font-extrabold tracking-[-0.05em] mb-3 md:mb-6">
                {t("eco.hero.title", lang)}
                <span className="text-brand">.</span>
              </h1>
              <p className="text-base md:text-xl leading-[1.55] text-white/90 mb-5 md:mb-8 max-w-[480px]">
                {t("eco.hero.sub", lang)}
              </p>
              <div className="flex flex-wrap gap-3">
{/* The hero's two buttons are the two doors in (owner, 9 Dec 2026):
                    members to /account, site operators to /site. Each
                    shows its own login panel to a signed-out visitor.
                    Listings and /for-operators stay reachable from the navbar
                    and the sections below. */}
                <Link href="/account" className={pill.primary}>
                  <svg aria-hidden viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
                  </svg>
                  {t("eco.hero.member", lang)} <span aria-hidden>→</span>
                </Link>
                <Link href="/site" className={pill.secondary}>
                  <svg aria-hidden viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h6M10 21v-3h4v3" />
                  </svg>
                  {t("eco.hero.site", lang)} <span aria-hidden>→</span>
                </Link>
              </div>
            </div>
            </div>
          </div>
        </section>

        {/* ── Explore spaces ──────────────────────────────────────── */}
        <section id="spaces" className={`${wrap} scroll-mt-20 py-16 md:py-[90px]`}>
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 mb-8">
            <div>
              <p className={kicker}>{t("eco.list.kicker", lang)}</p>
              <h2 className={`${h2} mt-3 mb-3 text-ink`}>{t("eco.list.title", lang)}</h2>
              <p className="text-base text-ink-3 max-w-[560px]">{t("eco.list.sub", lang)}</p>
            </div>
            {/* Disabled, not removed (owner, 9 Dec 2026): shown but not a link.
                The footer's Marketplace link to /listings stays live. */}
            <span aria-disabled="true" data-disabled-cta="listings"
              className="shrink-0 text-sm font-bold text-brand-ink opacity-40 cursor-not-allowed select-none">
              {t("eco.list.more", lang)} <span aria-hidden>→</span>
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-[18px]">
            {CATEGORIES.map((c) => (
              <Link
                key={c.title}
                href="/listings"
                className="overflow-hidden rounded-[18px] bg-white border border-line transition-all duration-200 hover:-translate-y-1 hover:shadow-lift"
              >
                <div className="relative h-[130px] md:h-[190px]">
                  <Image src={c.img} alt={t(c.alt, lang)} fill sizes="(min-width: 1024px) 300px, 50vw" className="object-cover" />
                </div>
                <div className="p-3 md:p-[18px]">
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <svg aria-hidden viewBox="0 0 48 48" className="shrink-0 w-6 h-6 md:w-7 md:h-7 text-brand" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                      {c.icon}
                    </svg>
                    <h3 className="text-sm md:text-[17px] font-bold tracking-[-0.02em] text-ink">{t(c.title, lang)}</h3>
                  </div>
                  <p className="text-[12px] md:text-[13px] leading-[1.45] text-ink-3">{t(c.desc, lang)}</p>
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
              {/* Disabled, not removed (owner, 9 Dec 2026); see "Explore listings". */}
              <span aria-disabled="true" data-disabled-cta="community"
                className={`${pill.primary} opacity-40 cursor-not-allowed pointer-events-none select-none`}>
                {t("eco.com.cta", lang)} <span aria-hidden>→</span>
              </span>
            </div>
            <div className="relative min-h-[240px]">
              <Image src="/images/home/eco-community-table.webp" alt={t("eco.com.alt", lang)} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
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
