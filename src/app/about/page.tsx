import Image from "next/image";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { pill, kicker } from "@/components/brand/styles";
import { getLocale } from "@/lib/i18n/server";
import { t, type StringKey } from "@/lib/i18n/strings";

/**
 * About us — DRAFT (10 Dec 2026). Not linked from the navbar or footer yet
 * and kept out of search engines until the owner approves the copy; when it
 * is, drop `robots` below and add the link.
 *
 * The story: Cosystem grew out of running coworking spaces, creative hubs,
 * kos and residential living since 2014. The vision and its three cards are
 * the owner's wording. Photos reuse the space-category set in /images/home.
 * The closing section mirrors the homepage's two doors: operators and
 * members, then our address and email.
 */

const EXPERIENCE: { label: StringKey; img: string }[] = [
  { label: "about.exp.cowork", img: "/images/home/eco-coworking.jpg" },
  { label: "about.exp.hub", img: "/images/home/model-creative-hub.jpg" },
  { label: "about.exp.kos", img: "/images/home/eco-coliving.webp" },
  { label: "about.exp.res", img: "/images/home/eco-residence.webp" },
];

const ADDRESS = "Jl. Dipati Ukur No. 5, Bandung";
const EMAIL = "team@cosystem.co";

const ICON = {
  building: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h6M10 21v-3h4v3" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  network: (
    <>
      <circle cx="12" cy="5" r="2.5" />
      <circle cx="5" cy="18" r="2.5" />
      <circle cx="19" cy="18" r="2.5" />
      <path d="M10.8 7.2 6.2 15.8M13.2 7.2l4.6 8.6M7.5 18h9" />
    </>
  ),
};

const PILLARS: { title: StringKey; desc: StringKey; icon: React.ReactNode }[] = [
  { title: "about.v.owner.t", desc: "about.v.owner.d", icon: ICON.building },
  { title: "about.v.people.t", desc: "about.v.people.d", icon: ICON.person },
  { title: "about.v.eco.t", desc: "about.v.eco.d", icon: ICON.network },
];

const DOORS: { title: StringKey; desc: StringKey; cta: StringKey; href: string; icon: React.ReactNode; primary: boolean }[] = [
  { title: "about.join.op.t", desc: "about.join.op.d", cta: "about.join.op.cta", href: "/for-operators", icon: ICON.building, primary: true },
  { title: "about.join.mem.t", desc: "about.join.mem.d", cta: "about.join.mem.cta", href: "/account", icon: ICON.person, primary: false },
];

function Glyph({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export async function generateMetadata() {
  const lang = await getLocale();
  return {
    title: t("about.metaTitle", lang),
    description: t("about.metaDesc", lang),
    robots: { index: false, follow: false },
  };
}

export default async function AboutPage() {
  const lang = await getLocale();

  return (
    <>
      <Navbar />
      <main className="bg-white">
        {/* ── Header + the four kinds of space ────────────────────── */}
        <section className="bg-cream-2 pt-14 pb-12 md:pt-[84px] md:pb-[72px]">
          <div className="max-w-[1160px] mx-auto px-4 md:px-6">
            <p className={kicker}>{t("about.kicker", lang)}</p>
            <h1 className="mt-3.5 mb-6 max-w-[16ch] text-[40px] md:text-[clamp(48px,5.6vw,72px)] leading-[1.0] font-extrabold tracking-[-0.05em] text-ink">
              {t("about.title", lang)}
              <span className="text-brand">.</span>
            </h1>
            <p className="max-w-[660px] text-base md:text-lg leading-[1.65] text-ink-3">{t("about.lead", lang)}</p>

            <div className="mt-10 md:mt-14 grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
              {EXPERIENCE.map((e) => (
                <figure key={e.label} className="relative h-[170px] md:h-[250px] overflow-hidden rounded-[15px] md:rounded-[19px] bg-panel">
                  <Image src={e.img} alt="" fill sizes="(min-width: 1024px) 280px, 50vw" className="object-cover" />
                  <div aria-hidden className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,17,18,.7)_0%,rgba(15,17,18,0)_55%)]" />
                  <figcaption className="absolute left-4 bottom-3.5 md:left-5 md:bottom-4 text-white text-[15px] md:text-[18px] font-bold tracking-[-0.02em]">
                    {t(e.label, lang)}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* ── Story ───────────────────────────────────────────────── */}
        <section className="py-14 md:py-[84px]">
          <div className="max-w-[1160px] mx-auto px-4 md:px-6 grid grid-cols-1 lg:grid-cols-[.7fr_1.3fr] items-start gap-8 lg:gap-16">
            <div className="rounded-3xl bg-cream border border-[#f3e9df] p-7 md:p-9">
              <p className="text-sm font-semibold text-ink-3">{t("about.since", lang)}</p>
              <p className="mt-1 text-[72px] md:text-[96px] leading-none font-black tracking-[-0.06em] text-ink tabular-nums">
                2014
              </p>
            </div>
            <div className="min-w-0">
              <p className={kicker}>{t("about.story.kicker", lang)}</p>
              <h2 className="mt-3 mb-6 text-[32px] md:text-[clamp(32px,4vw,44px)] leading-[1.08] font-extrabold tracking-[-0.04em] text-ink">
                {t("about.story.title", lang)}
              </h2>
              <div className="grid gap-5 text-base leading-[1.7] text-ink-2">
                <p>{t("about.story.p1", lang)}</p>
                <p>{t("about.story.p2", lang)}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Vision ──────────────────────────────────────────────── */}
        <section className="pb-14 md:pb-[84px]">
          <div className="max-w-[1160px] mx-auto px-4 md:px-6">
            <div className="rounded-3xl bg-panel text-white px-6 py-10 md:px-14 md:py-16">
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-brand-light">
                {t("about.vision.kicker", lang)}
              </p>
              <blockquote className="mt-4 max-w-[900px] text-[26px] md:text-[clamp(30px,3.4vw,42px)] leading-[1.18] font-extrabold tracking-[-0.035em]">
                {t("about.vision.quote", lang)}
              </blockquote>

              <div className="mt-10 md:mt-14 grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
                {PILLARS.map((p) => (
                  <article key={p.title} className="rounded-2xl bg-white/[.06] border border-white/10 p-6">
                    <div className="mb-4 grid place-items-center w-[46px] h-[46px] rounded-[14px] bg-brand text-white">
                      <Glyph className="w-[22px] h-[22px]">{p.icon}</Glyph>
                    </div>
                    <h3 className="text-[17px] font-bold tracking-[-0.02em]">{t(p.title, lang)}</h3>
                    <p className="mt-2 text-sm leading-[1.6] text-white/70">{t(p.desc, lang)}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Two doors in ────────────────────────────────────────── */}
        <section className="pb-12 md:pb-[78px]">
          <div className="max-w-[1160px] mx-auto px-4 md:px-6">
            <p className={kicker}>{t("about.join.kicker", lang)}</p>
            <h2 className="mt-3 mb-7 text-[32px] md:text-[clamp(32px,4vw,44px)] leading-[1.08] font-extrabold tracking-[-0.04em] text-ink">
              {t("about.join.title", lang)}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
              {DOORS.map((d) => (
                <article key={d.title} className="flex flex-col items-start rounded-3xl bg-[#fff2e7] border border-[#ffead9] p-6 md:p-8">
                  <div className="mb-4 grid place-items-center w-[54px] h-[54px] rounded-[17px] bg-white text-brand">
                    <Glyph className="w-[25px] h-[25px]">{d.icon}</Glyph>
                  </div>
                  <h3 className="text-xl font-extrabold tracking-[-0.03em] text-ink">{t(d.title, lang)}</h3>
                  <p className="mt-2 mb-6 text-sm leading-[1.6] text-ink-3 max-w-[420px]">{t(d.desc, lang)}</p>
                  <Link href={d.href} className={`${d.primary ? pill.primary : pill.secondary} mt-auto w-full sm:w-auto`}>
                    {t(d.cta, lang)} <span aria-hidden>→</span>
                  </Link>
                </article>
              ))}
            </div>
            {/* Address and email (owner, 10 Dec 2026). */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
              <div className="flex items-start gap-4 rounded-2xl bg-white border border-line shadow-card p-5 md:p-6">
                <span className="grid place-items-center shrink-0 w-11 h-11 rounded-[14px] bg-brand-soft text-brand">
                  <Glyph className="w-[22px] h-[22px]">{ICON.pin}</Glyph>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-3">{t("about.address", lang)}</p>
                  <p className="mt-1 text-[15px] font-bold text-ink">{ADDRESS}</p>
                </div>
              </div>
              <a
                href={`mailto:${EMAIL}`}
                className="flex items-start gap-4 rounded-2xl bg-white border border-line shadow-card p-5 md:p-6 transition-all hover:-translate-y-0.5 hover:shadow-lift"
              >
                <span className="grid place-items-center shrink-0 w-11 h-11 rounded-[14px] bg-brand-soft text-brand">
                  <Glyph className="w-[22px] h-[22px]">{ICON.mail}</Glyph>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-3">{t("about.email", lang)}</p>
                  <p className="mt-1 text-[15px] font-bold text-brand-ink break-all">{EMAIL}</p>
                </div>
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
