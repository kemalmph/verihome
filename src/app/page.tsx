import { randomInt } from "node:crypto";
import Image from "next/image";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { pill } from "@/components/brand/styles";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

/**
 * The homepage: one hero and nothing else (owner, 10 Dec 2026). The photo
 * fills the first screen on desktop and phone, the navbar lies transparent
 * on top of it, and the footer only shows after a scroll. The title and the
 * two sign-in doors are all it says; the operator pitch lives on
 * /for-operators. scripts/test-homepage-links.js checks the two buttons.
 *
 * The photo is picked at random on every visit (owner, 14 Dec 2026). The
 * page is already rendered per request — getLocale() reads cookies — so the
 * pick happens on the server and the first paint is already the right
 * photo: no flash, no client script. Four photos, chosen by the owner.
 * eco-hero-people.webp is not in the list; it is the /for-operators hero.
 * Only photos wide enough for a
 * full-screen hero belong in the list (~1600px or more); the smaller ones
 * in /images/home (eco-coworking 755px, model-creative-hub 1000px, the
 * square co-living/residence shots) go soft when stretched to a desktop.
 */
const HERO_PHOTOS = [
  { src: "/images/home/hero-coworking.jpg", alt: "eco.hero.alt", position: "object-[45%_center]" },
  { src: "/images/home/hero-kampung-coworking.webp", alt: "eco.hero.alt2", position: "object-[62%_center]" },
  // Empty wall on the left by design: the copy sits there on a desktop. On
  // a phone the crop slides right, to the woman at the desk.
  { src: "/images/home/hero-home-office.webp", alt: "eco.hero.alt3", position: "object-[68%_center] md:object-[60%_center]" },
  { src: "/images/home/hero-beach-community.webp", alt: "eco.hero.alt4", position: "object-[70%_center] md:object-center" },
] as const;

export const metadata = {
  title: "Cosystem — An ecosystem for spaces and communities",
  description: "Discover and grow spaces where people work, live, and connect.",
};

export default async function HomePage() {
  const lang = await getLocale();
  const hero = HERO_PHOTOS[randomInt(HERO_PHOTOS.length)];

  return (
    <>
      <Navbar transparent />
      <main>
        {/* 100svh so the first screen is the photo and only the photo, on a
            phone too (svh leaves room for the browser's own bars). */}
        <section className="relative h-[100svh] min-h-[560px] overflow-hidden bg-panel">
          <Image
            src={hero.src}
            alt={t(hero.alt, lang)}
            fill
            preload
            // In portrait the photo fills the screen's height, so it is
            // drawn far wider than the screen: ask for that width, or a
            // phone gets a 640px file stretched to ~1500px and goes soft.
            sizes="(orientation: portrait) 200vh, 100vw"
            className={`object-cover ${hero.position}`}
          />
          {/* Darkens the top for the navbar, and the side (desktop) or the
              bottom (phone) for the copy. */}
          <div aria-hidden className="absolute inset-x-0 top-0 h-40 bg-[linear-gradient(180deg,rgba(15,17,18,.55)_0%,rgba(15,17,18,0)_100%)]" />
          <div aria-hidden className="md:hidden absolute inset-0 bg-[linear-gradient(0deg,rgba(15,17,18,.85)_0%,rgba(15,17,18,.5)_45%,rgba(15,17,18,0)_75%)]" />
          <div aria-hidden className="hidden md:block absolute inset-0 bg-[linear-gradient(90deg,rgba(17,19,19,.72)_0%,rgba(17,19,19,.45)_40%,rgba(17,19,19,0)_70%)]" />

          <div className="absolute inset-0 flex items-end md:items-center">
            <div className="max-w-[1160px] mx-auto px-4 md:px-6 w-full pb-12 md:pb-0">
              <div className="max-w-[640px] text-white">
                <h1 className="max-w-[560px] text-[40px] md:text-[clamp(52px,6.2vw,88px)] leading-[0.98] font-extrabold tracking-[-0.05em] mb-6 md:mb-9">
                  {t("eco.hero.title", lang)}
                  <span className="text-brand">.</span>
                </h1>
                <div className="flex flex-wrap gap-3">
                  {/* The two doors in (owner, 9 Dec 2026): members to
                      /account, site operators to /site. Each shows its own
                      login panel to a signed-out visitor. */}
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
      </main>
      <Footer />
    </>
  );
}
