import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { createAdminClient } from "@/lib/supabase/admin";
import { readHouseRules } from "@/lib/coworking/house-rules-read";
import { HouseRulesView, houseRuleChips } from "@/components/site/HouseRulesView";
import { SITE_TYPES, siteGroupOf, siteTypeLabel, type SiteGroup } from "@/lib/coworking/taxonomy";
import { initials } from "@/lib/coworking/initials";
import { getLocale } from "@/lib/i18n/server";
import { t, type Lang } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const lang = await getLocale();
  return { title: `${t("dir.title", lang)} · Cosystem`, description: t("dir.subtitle", lang) };
}

type Search = { jenis?: string; penghuni?: string; pasutri?: string; hewan?: string };

const GENDERS = ["male", "female", "mixed"] as const;
const PETS = ["allowed", "not_allowed", "on_request"] as const;
const pick = <T extends string>(v: string | undefined, list: readonly T[]) =>
  list.find((x) => x === v) ?? null;

const hhmm = (v: string | null) => (v ? v.slice(0, 5) : "");

/**
 * The public directory of sites (owner, 6 Dec 2026; 20261214090000), with the
 * house-rule filters: type (workspace / residence / a site type), occupants
 * (putra / putri / campur), married couples, pets. Only sites whose operator
 * ticked "Tampilkan di direktori publik" and that are active. It lists; it
 * does not take bookings or money (§20.7) — the way in is the site's open
 * signup form.
 *
 * Read on the server with the service role, selecting only what is shown.
 * Filters are exact: "Putri" lists putri sites, not campur ones. Occupants and
 * couples are residence questions, so either one narrows the list to
 * residences.
 */
export default async function DirectoryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [sp, lang] = await Promise.all([searchParams, getLocale()]);

  const typeValues = SITE_TYPES.map((s) => s.value);
  const jenis = sp.jenis === "workspace" || sp.jenis === "residence" ? sp.jenis : pick(sp.jenis, typeValues);
  const penghuni = pick(sp.penghuni, GENDERS);
  const pasutri = sp.pasutri === "ya" ? true : sp.pasutri === "tidak" ? false : null;
  const hewan = pick(sp.hewan, PETS);

  let types: string[] = typeValues;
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

  const filtered = !!(jenis || penghuni || pasutri !== null || hewan);
  const sel = "h-11 rounded-xl border border-line-strong bg-white px-3 text-sm text-ink";

  return (
    <>
      <Navbar />
      <main className="bg-canvas min-h-[70vh]">
        <div className="max-w-[1160px] mx-auto px-4 md:px-6 py-12 md:py-16">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-brand-ink">Cosystem</p>
          <h1 className="text-[36px] md:text-[48px] leading-[1.02] font-extrabold tracking-[-0.045em] text-ink mt-2">{t("dir.title", lang)}</h1>
          <p className="text-base leading-[1.65] text-ink-3 mt-3 max-w-2xl">{t("dir.subtitle", lang)}</p>

          <form method="get" className="mt-8 bg-white rounded-3xl border border-line shadow-card p-4 md:p-5 flex flex-wrap items-end gap-3" data-directory-filters>
            <Select name="jenis" label={t("dir.type", lang)} value={jenis ?? ""} cls={sel} lang={lang}>
              <optgroup label={t("dir.workspace", lang)}>
                <option value="workspace">{t("dir.workspace", lang)} — {t("dir.any", lang).toLowerCase()}</option>
                {SITE_TYPES.filter((s) => s.group === "workspace").map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </optgroup>
              <optgroup label={t("dir.residence", lang)}>
                <option value="residence">{t("dir.residence", lang)} — {t("dir.any", lang).toLowerCase()}</option>
                {SITE_TYPES.filter((s) => s.group === "residence").map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </optgroup>
            </Select>
            <Select name="penghuni" label={`${t("rules.occupants", lang)} (${t("dir.residenceOnly", lang).toLowerCase()})`} value={penghuni ?? ""} cls={sel} lang={lang}>
              {GENDERS.map((g) => <option key={g} value={g}>{t(`rules.gender.${g}`, lang)}</option>)}
            </Select>
            <Select name="pasutri" label={t("rules.couples", lang)} value={pasutri === null ? "" : pasutri ? "ya" : "tidak"} cls={sel} lang={lang}>
              <option value="ya">{t("rules.couples.yes", lang)}</option>
              <option value="tidak">{t("rules.couples.no", lang)}</option>
            </Select>
            <Select name="hewan" label={t("rules.pets", lang)} value={hewan ?? ""} cls={sel} lang={lang}>
              {PETS.map((p) => <option key={p} value={p}>{t(`rules.pets.${p}`, lang)}</option>)}
            </Select>
            <button type="submit" className="h-11 px-5 rounded-full bg-brand text-white text-sm font-semibold shadow-brand hover:bg-brand-strong">
              {t("dir.filter", lang)}
            </button>
            {filtered && (
              <Link href="/search-site" className="h-11 px-4 inline-flex items-center text-sm text-brand-ink hover:underline">{t("dir.reset", lang)}</Link>
            )}
          </form>

          <p className="text-sm text-ink-3 mt-6" data-directory-count>{list.length} {t("dir.count", lang)}</p>

          {list.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-line-strong bg-white px-4 py-12 text-center text-sm text-ink-3" data-directory-empty>
              {t("dir.empty", lang)}
            </p>
          ) : (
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
                            <img src={`/api/search-site/${s.slug}/brand?which=logo`} alt={`Logo ${s.name}`} className="w-full h-full object-contain p-1" />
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
                      {form && (
                        <div className="mt-auto pt-4">
                          <Link href={`/daftar/${form}`} className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong" data-directory-signup>
                            {t("dir.signup", lang)}
                            <span aria-hidden className="material-symbols-outlined text-base">arrow_forward</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

function Select({ name, label, value, cls, lang, children }: {
  name: string; label: string; value: string; cls: string; lang: Lang; children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 min-w-40">
      <span className="text-xs font-semibold text-ink-2">{label}</span>
      <select name={name} defaultValue={value} className={cls}>
        <option value="">{t("dir.any", lang)}</option>
        {children}
      </select>
    </label>
  );
}
