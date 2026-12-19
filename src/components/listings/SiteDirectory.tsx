import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { readHouseRules } from "@/lib/coworking/house-rules-read";
import { HouseRulesView, houseRuleChips } from "@/components/site/HouseRulesView";
import { SITE_TYPES, siteGroupOf, siteTypeLabel, type SiteGroup } from "@/lib/coworking/taxonomy";
import { initials } from "@/lib/coworking/initials";
import { t, type Lang } from "@/lib/i18n/strings";

export type SiteSearch = { jenis?: string; penghuni?: string; pasutri?: string; hewan?: string };

export const GENDERS = ["male", "female", "mixed"] as const;
export const PETS = ["allowed", "not_allowed", "on_request"] as const;
const pick = <T extends string>(v: string | undefined, list: readonly T[]) =>
  list.find((x) => x === v) ?? null;

const hhmm = (v: string | null) => (v ? v.slice(0, 5) : "");

/** The site filters, parsed; unknown values are dropped. */
export function parseSiteFilters(sp: SiteSearch) {
  const typeValues = SITE_TYPES.map((s) => s.value);
  const jenis = sp.jenis === "workspace" || sp.jenis === "residence" ? sp.jenis : pick(sp.jenis, typeValues);
  const penghuni = pick(sp.penghuni, GENDERS);
  const pasutri = sp.pasutri === "ya" ? true : sp.pasutri === "tidak" ? false : null;
  const hewan = pick(sp.hewan, PETS);
  const active = !!(jenis || penghuni || pasutri !== null || hewan);
  return { jenis, penghuni, pasutri, hewan, active };
}
export type SiteFilters = ReturnType<typeof parseSiteFilters>;

/**
 * The public directory of sites (owner, 6 Dec 2026; 20261214090000), with the
 * house-rule filters: type (workspace / residence / a site type), occupants
 * (putra / putri / campur), married couples, pets. Only sites whose operator
 * ticked "Tampilkan di direktori publik" and that are active. It lists; it
 * does not take bookings or money (§20.7) — the way in is the site's open
 * signup form, and its storefront /p/[slug] (Tahap 1, 19 Dec 2026). Was the page /search-site; merged into /listings (7 Dec 2026).
 *
 * Read on the server with the service role, selecting only what is shown.
 * Filters are exact: "Putri" lists putri sites, not campur ones. Occupants and
 * couples are residence questions, so either one narrows the list to
 * residences.
 */
export async function getDirectorySites(f: SiteFilters) {
  const { jenis, penghuni, pasutri, hewan } = f;
  let types: string[] = SITE_TYPES.map((s) => s.value);
  if (jenis === "workspace" || jenis === "residence") types = SITE_TYPES.filter((s) => s.group === jenis).map((s) => s.value);
  else if (jenis) types = [jenis];
  if (penghuni || pasutri !== null) types = types.filter((v) => siteGroupOf(v) === "residence");

  const admin = createAdminClient();
  let q = admin.from("sites")
    .select("id, name, slug, site_type, area, address, google_maps_url, opening_time, closing_time, logo_key, header_key")
    .eq("listed_publicly", true).eq("status", "active").in("site_type", types.length ? types : ["-"])
    .order("name");
  if (penghuni) q = q.eq("occupant_gender", penghuni);
  if (pasutri !== null) q = q.eq("couples_allowed", pasutri);
  if (hewan) q = q.eq("pets_policy", hewan);
  const { data: sites } = await q;
  const list = sites ?? [];
  const ids = list.map((s) => s.id as string);

  const [rules, { data: forms }] = await Promise.all([
    readHouseRules(ids),
    ids.length
      ? admin.from("site_member_forms").select("site_id, public_token, created_at")
          .in("site_id", ids).eq("status", "open").order("created_at")
      : Promise.resolve({ data: [] as { site_id: string; public_token: string }[] }),
  ]);
  const formOf = new Map<string, string>();
  for (const f of forms ?? []) if (!formOf.has(f.site_id as string)) formOf.set(f.site_id as string, f.public_token as string);
  return { list, rules, formOf };
}

export function SiteCards({ data, lang }: { data: Awaited<ReturnType<typeof getDirectorySites>>; lang: Lang }) {
  const { list, rules, formOf } = data;
  if (list.length === 0) {
    return (
      <p className="mt-4 rounded-2xl border border-dashed border-line-strong bg-white px-4 py-12 text-center text-sm text-ink-3" data-directory-empty>
        {t("dir.empty", lang)}
      </p>
    );
  }
  return (
    <ul className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
              {list.map((s) => {
                const r = rules.get(s.id as string);
                const group: SiteGroup = siteGroupOf(s.site_type as string);
                const chips = r ? houseRuleChips(r, lang) : [];
                const form = formOf.get(s.id as string);
                const hours = s.opening_time && s.closing_time
                  ? `${hhmm(s.opening_time as string)} – ${hhmm(s.closing_time as string)}`
                  : t("dir.open24", lang);
                return (
                  <li key={s.id as string} className="bg-white rounded-[19px] border border-line shadow-card overflow-hidden flex flex-col" data-directory-site={s.name as string}>
                    {s.header_key ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                      <img src={`/api/search-site/${s.slug}/brand?which=header`} alt="" className="w-full h-36 object-cover" />
                    ) : <div className="h-16 bg-cream-2" />}
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center gap-3 -mt-12">
                        <div className="w-16 h-16 shrink-0 rounded-full bg-white border-4 border-white shadow-card overflow-hidden flex items-center justify-center">
                          {s.logo_key ? (
                            // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                            <img src={`/api/search-site/${s.slug}/brand?which=logo`} alt={`Logo ${s.name}`} className="w-full h-full object-contain" />
                          ) : (
                            <span aria-hidden className="w-full h-full rounded-full bg-brand text-white text-lg font-extrabold flex items-center justify-center">{initials(s.name as string)}</span>
                          )}
                        </div>
                      </div>
                      <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink mt-2">{s.name as string}</h2>
                      <p className="text-sm text-ink-3">
                        {siteTypeLabel(s.site_type as string)} · {t(group === "workspace" ? "dir.workspace" : "dir.residence", lang)}
                        {s.area ? ` · ${s.area}` : ""}
                      </p>
                      {s.address && (
                        <p className="text-sm text-ink-2 mt-2 flex items-start gap-1">
                          <span aria-hidden className="material-symbols-outlined text-base text-brand">location_on</span>
                          {s.google_maps_url
                            ? <a href={s.google_maps_url as string} target="_blank" rel="noopener noreferrer" className="hover:underline">{s.address as string}</a>
                            : <span>{s.address as string}</span>}
                        </p>
                      )}
                      <p className="text-sm text-ink-2 mt-1 flex items-center gap-1">
                        <span aria-hidden className="material-symbols-outlined text-base text-brand">schedule</span>
                        {t("dir.hours", lang)}: {hours}
                      </p>
                      {chips.length > 0 && (
                        <ul className="flex flex-wrap gap-2 mt-3" data-directory-chips>
                          {chips.map((c) => <li key={c} className="text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-soft text-brand-ink border border-brand-light">{c}</li>)}
                        </ul>
                      )}
                      {r && r.rules.length > 0 && (
                        <details className="mt-3">
                          <summary className="text-sm font-semibold text-ink cursor-pointer">{t("rules.title", lang)} ({r.rules.length})</summary>
                          <div className="mt-2"><HouseRulesView data={{ ...r, occupantGender: null, couplesAllowed: null, petsPolicy: null }} lang={lang} heading={false} compact /></div>
                        </details>
                      )}
                      <div className="mt-auto pt-4 flex flex-wrap gap-2">
                        {/* The site's storefront: its listed units, plans and prices (Tahap 1). */}
                        <Link href={`/p/${s.slug}`} className="inline-flex items-center gap-1 px-4 py-2 rounded-full border border-line-strong text-ink text-sm font-semibold hover:bg-canvas" data-directory-storefront>
                          {t("dir.storefront", lang)}
                        </Link>
                      {form && (
                          <Link href={`/daftar/${form}`} className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong" data-directory-signup>
                            {t("dir.signup", lang)}
                            <span aria-hidden className="material-symbols-outlined text-base">arrow_forward</span>
                          </Link>
                      )}
                      </div>
                    </div>
                  </li>
                );
              })}
    </ul>
  );
}
