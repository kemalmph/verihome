import { t, type Lang, type StringKey } from "@/lib/i18n/strings";
import { HOUSE_RULE_CATEGORIES } from "@/lib/coworking/taxonomy";

/**
 * A site's house rules ("Peraturan" / "House Rules"), read-only: the fixed
 * choices as chips, then the ticked rules by category with their notes.
 * One rendering for the public signup form, the public directory and the
 * printed sheet, so the three never disagree. The rule wording is the site's
 * (Indonesian); the frame follows the reader's language.
 *
 * No hooks: usable from server and client components alike.
 */

export interface HouseRulesData {
  group: "workspace" | "residence";
  occupantGender: string | null;
  couplesAllowed: boolean | null;
  petsPolicy: string | null;
  rules: { label: string; category: string; notes: string | null }[];
}

/** The fixed choices that are stated, as reader-language labels. */
export function houseRuleChips(v: HouseRulesData, lang: Lang): string[] {
  const out: string[] = [];
  const residence = v.group === "residence";
  if (residence && v.occupantGender) out.push(t(`rules.gender.${v.occupantGender}` as StringKey, lang));
  if (residence && v.couplesAllowed !== null) out.push(t(v.couplesAllowed ? "rules.couples.yes" : "rules.couples.no", lang));
  if (v.petsPolicy) out.push(t(`rules.pets.${v.petsPolicy}` as StringKey, lang));
  return out.filter(Boolean);
}

export function HouseRulesView({ data, lang, heading = true, compact = false, note }: {
  data: HouseRulesData;
  lang: Lang;
  /** Show the "Peraturan" / "House Rules" title. */
  heading?: boolean;
  /** Smaller type and one column (signup form, directory card). */
  compact?: boolean;
  /** A line under the rules, e.g. "By signing up you agree…". */
  note?: string;
}) {
  const chips = houseRuleChips(data, lang);
  const groups = HOUSE_RULE_CATEGORIES
    .map((c) => ({ c, list: data.rules.filter((r) => r.category === c) }))
    .filter((g) => g.list.length);

  return (
    <div data-house-rules-view>
      {heading && (
        <h2 className={`${compact ? "text-base" : "text-lg"} font-bold tracking-[-0.02em] text-ink flex items-center gap-1.5`}>
          <span aria-hidden className="material-symbols-outlined text-brand text-xl">gavel</span>
          {t("rules.title", lang)}
        </h2>
      )}
      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-2 mt-2" data-house-rule-chips>
          {chips.map((c) => (
            <li key={c} className="text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-soft text-brand-ink border border-brand-light">{c}</li>
          ))}
        </ul>
      )}
      {groups.length > 0 ? (
        <div className={`mt-3 grid gap-x-6 gap-y-3 ${compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
          {groups.map(({ c, list }) => (
            <div key={c} className="break-inside-avoid">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-3 mb-1">
                {t(`rules.cat.${c}` as StringKey, lang)}
              </h3>
              <ul className="space-y-1">
                {list.map((r) => (
                  <li key={r.label} className={`${compact ? "text-[13px]" : "text-sm"} text-ink-2 flex gap-2`} data-house-rule={r.label}>
                    <span aria-hidden className="text-brand-ink">•</span>
                    <span>{r.label}{r.notes && <span className="text-ink font-medium"> — {r.notes}</span>}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : chips.length === 0 ? (
        <p className="text-sm text-ink-3 mt-2">{t("rules.none", lang)}</p>
      ) : null}
      {note && <p className="text-xs text-ink-3 mt-3">{note}</p>}
    </div>
  );
}
