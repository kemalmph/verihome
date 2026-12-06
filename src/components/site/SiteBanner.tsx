import Link from "next/link";
import type { SiteBrand } from "@/lib/actions/site-photo-actions";

/**
 * The top of every site page (owner, 6 Dec 2026): the site's header photo
 * as a cover, with its logo in a circle centred on the cover's bottom edge.
 * Without a header the cover is a brand tint; without a logo the circle
 * holds the site's initials. Images come through /api/site/[id]/photo,
 * which checks site.view — every site role has it.
 *
 * Below it the dashboard puts the site's name, large; every other page puts
 * only its own title ("Front office", "Facilities", a member's name…). The
 * printed bill and the QR poster have no banner: they are paper.
 */
export function SiteBanner({ siteId, name, brand, size = "page", addHref, missing = [] }: {
  siteId: string;
  name: string;
  brand: Pick<SiteBrand, "logo" | "header">;
  /** "dashboard": a taller cover and a larger logo. */
  size?: "dashboard" | "page";
  /** Foto & Denah, offered (with `missing`) only to who may add images. */
  addHref?: string;
  missing?: string[];
}) {
  const big = size === "dashboard";
  const src = (which: "logo" | "header", v: string) => `/api/site/${siteId}/photo?brand=${which}&v=${v}`;
  return (
    <section className={`relative ${big ? "mb-16 md:mb-20" : "mb-14 md:mb-16"}`} data-site-cover>
      <div className={`relative w-full overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-brand-soft via-cream to-cream-2 ${big ? "h-44 sm:h-52 md:h-64" : "h-28 sm:h-32 md:h-40"}`}>
        {brand.header ? (
          // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
          <img src={src("header", brand.header)} alt={`Foto header ${name}`} className="absolute inset-0 w-full h-full object-cover" data-site-header />
        ) : (
          <span aria-hidden className={`material-symbols-outlined absolute right-6 bottom-2 leading-none text-brand-light/60 select-none ${big ? "text-[140px]" : "text-[96px]"}`}>
            apartment
          </span>
        )}
        {addHref && missing.length > 0 && (
          <Link href={addHref}
            className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 shadow-sm px-3 py-1.5 text-xs font-semibold text-ink-2 hover:text-ink">
            <span aria-hidden className="material-symbols-outlined text-sm text-brand">add_photo_alternate</span>
            Tambah {missing.join(", ")}
          </Link>
        )}
      </div>
      <div
        className={`absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 rounded-full bg-white border-4 border-white shadow-lift overflow-hidden flex items-center justify-center
          ${big ? "w-28 h-28 md:w-32 md:h-32" : "w-20 h-20 md:w-24 md:h-24"}`}
      >
        {brand.logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
          <img src={src("logo", brand.logo)} alt={`Logo ${name}`} className="w-full h-full object-contain p-1.5" data-site-logo />
        ) : (
          <span aria-hidden data-site-logo-placeholder
            className={`w-full h-full rounded-full bg-brand text-white font-extrabold tracking-[-0.04em] flex items-center justify-center ${big ? "text-4xl" : "text-2xl"}`}>
            {initials(name)}
          </span>
        )}
      </div>
    </section>
  );
}

/** Two letters for a site without a logo: "Co&co Bandung" → "CB". */
export function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : words[0]?.[1] ?? "")).toUpperCase() || "·";
}
