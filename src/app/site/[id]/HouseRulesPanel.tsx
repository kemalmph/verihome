"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale, useT } from "@/lib/i18n/LocaleProvider";
import { t } from "@/lib/i18n/strings";
import {
  saveSiteHouseRules, createHouseRuleType, updateHouseRuleType, deleteHouseRuleType,
  type HouseRule, type SiteHouseRules,
} from "@/lib/actions/house-rule-actions";
import {
  HOUSE_RULE_CATEGORIES, HOUSE_RULE_CATEGORY_LABEL, OCCUPANT_GENDERS, PET_POLICIES, SITE_GROUP_LABEL,
  occupantGenderLabel, petPolicyLabel, couplesAllowedLabel, type HouseRuleCategory,
} from "@/lib/coworking/taxonomy";

/**
 * House rules (owner, 6 Dec 2026), on the dashboard under Detail site: they
 * apply to the whole site, like its opening hours. Who may live here (residence
 * sites) and pets are fixed choices; the rest are ticks from the standard list
 * for the site's batch plus the site's own rules, each with an optional note.
 * site.settings edits; everyone who sees the dashboard reads.
 */
export function HouseRulesPanel({ siteId, data, canEdit }: {
  siteId: string;
  data: SiteHouseRules;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [typesOpen, setTypesOpen] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const refresh = () => startTransition(() => router.refresh());
  // "Peraturan" in Indonesian, "House Rules" in English (owner, 6 Dec 2026).
  const tr = useT();

  const residence = data.group === "residence";
  const labelOf = (id: string) => data.all.find((r) => r.id === id)?.label ?? id;
  const categoryOf = (id: string) => data.all.find((r) => r.id === id)?.category ?? "other";
  const byCategory = (ids: string[]) =>
    HOUSE_RULE_CATEGORIES.map((c) => ({ c, ids: ids.filter((id) => categoryOf(id) === c) })).filter((g) => g.ids.length);

  // While editing: what is ticked and each note.
  const [checked, setChecked] = useState<Map<string, string>>(new Map());
  const [gender, setGender] = useState("");
  const [pets, setPets] = useState("");
  const [couples, setCouples] = useState("");

  function open() {
    setChecked(new Map(data.ticked.map((t) => [t.id, t.notes ?? ""])));
    setGender(data.occupantGender ?? "");
    setPets(data.petsPolicy ?? "");
    setCouples(data.couplesAllowed === null ? "" : data.couplesAllowed ? "yes" : "no");
    setEditing(true); setTypesOpen(false); setSaved(false); setError("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const r = await saveSiteHouseRules(siteId, {
      rules: [...checked].map(([id, notes]) => ({ id, notes })),
      // A workspace site has no such field; leave whatever is stored.
      ...(residence ? { occupantGender: gender || null, couplesAllowed: couples === "" ? null : couples === "yes" } : {}),
      petsPolicy: pets || null,
    });
    setBusy(false);
    if ("error" in r && r.error) { setError(r.error); return; }
    setEditing(false); setSaved(true);
    refresh();
  }

  const genderText = occupantGenderLabel(data.occupantGender);
  const petsText = petPolicyLabel(data.petsPolicy);
  const couplesText = couplesAllowedLabel(data.couplesAllowed);
  const notesOf = (id: string) => data.ticked.find((t) => t.id === id)?.notes;

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-10" data-panel="house-rules">
      <div className="p-6 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">{tr("rules.title")}</h2>
          <p className="text-sm text-ink-3 mt-0.5">{tr("rules.appliesAll")}</p>
        </div>
        {!editing && (
          <div className="flex flex-wrap gap-2">
            {/* The printable A4 sheet, for the wall or a contract's annex. */}
            <Link href={`/site/${siteId}/peraturan`} data-rules-print-link
              className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap inline-flex items-center gap-1">
              <span aria-hidden className="material-symbols-outlined text-base">print</span>
              {tr("rules.print")}
            </Link>
            {canEdit && !typesOpen && (
              <button type="button" onClick={() => { setTypesOpen(true); setError(""); }}
                className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap inline-flex items-center gap-1">
                <span aria-hidden className="material-symbols-outlined text-base">tune</span>
                {tr("rules.own")}
              </button>
            )}
            {canEdit && (
              <button type="button" onClick={open}
                className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap">
                Ubah
              </button>
            )}
          </div>
        )}
      </div>

      {typesOpen && !editing && (
        <RuleTypeManager siteId={siteId} data={data} onChanged={refresh} onClose={() => setTypesOpen(false)} />
      )}

      {error && (
        <p className="mx-6 mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2" role="alert">{error}</p>
      )}

      {!editing ? (
        <div className="px-6 pb-6">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 mb-5">
            {(residence || genderText) && (
              <div data-house-gender>
                <dt className="text-xs font-semibold text-ink-3">Penghuni</dt>
                <dd className="mt-1 text-sm text-ink">{genderText ?? <span className="text-ink-3">—</span>}</dd>
              </div>
            )}
            {(residence || couplesText) && (
              <div data-house-couples>
                <dt className="text-xs font-semibold text-ink-3">Pasangan suami-istri</dt>
                <dd className="mt-1 text-sm text-ink">{couplesText ?? <span className="text-ink-3">—</span>}</dd>
              </div>
            )}
            <div data-house-pets>
              <dt className="text-xs font-semibold text-ink-3">Hewan peliharaan</dt>
              <dd className="mt-1 text-sm text-ink">{petsText ?? <span className="text-ink-3">—</span>}</dd>
            </div>
          </dl>
          {data.ticked.length === 0 ? (
            <p className="text-sm text-ink-3">Belum ada peraturan yang dicentang.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
              {byCategory(data.ticked.map((t) => t.id)).map(({ c, ids }) => (
                <div key={c}>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-3 mb-1.5">{HOUSE_RULE_CATEGORY_LABEL[c]}</h3>
                  <ul className="space-y-1">
                    {ids.map((id) => (
                      <li key={id} className="text-sm text-ink-2 flex gap-2" data-house-rule={labelOf(id)}>
                        <span aria-hidden className="material-symbols-outlined text-base text-brand">rule</span>
                        <span>
                          {labelOf(id)}
                          {notesOf(id) && <span className="text-ink"> — {notesOf(id)}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {saved && (
            <p className="mt-5 text-sm text-success-ink bg-success-soft border border-success-line rounded px-3 py-2">Tersimpan.</p>
          )}
        </div>
      ) : (
        <form className="px-6 pb-6" onSubmit={save} data-form="house-rules">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            {residence && (
              <label className="block">
                <span className="block text-sm font-medium text-ink mb-1">Penghuni</span>
                <select name="occupant_gender" value={gender} onChange={(e) => setGender(e.target.value)} className={inputCls}>
                  <option value="">— belum ditentukan —</option>
                  {OCCUPANT_GENDERS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                </select>
                <span className="block text-xs text-ink-3 mt-1">Dipakai sebagai filter di halaman publik.</span>
              </label>
            )}
            {residence && (
              <label className="block">
                <span className="block text-sm font-medium text-ink mb-1">Pasangan suami-istri</span>
                <select name="couples_allowed" value={couples} onChange={(e) => setCouples(e.target.value)} className={inputCls}>
                  <option value="">— belum ditentukan —</option>
                  <option value="yes">Pasutri boleh</option>
                  <option value="no">Pasutri tidak boleh</option>
                </select>
                <span className="block text-xs text-ink-3 mt-1">Dipakai sebagai filter di halaman publik.</span>
              </label>
            )}
            <label className="block">
              <span className="block text-sm font-medium text-ink mb-1">Hewan peliharaan</span>
              <select name="pets_policy" value={pets} onChange={(e) => setPets(e.target.value)} className={inputCls}>
                <option value="">— belum ditentukan —</option>
                {PET_POLICIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
              <span className="block text-xs text-ink-3 mt-1">Dipakai sebagai filter di halaman publik.</span>
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-5">
            {HOUSE_RULE_CATEGORIES.map((c) => {
              const list = data.all.filter((r) => r.category === c);
              if (!list.length) return null;
              return (
                <fieldset key={c}>
                  <legend className="text-xs font-semibold uppercase tracking-wide text-ink-3 mb-2">{HOUSE_RULE_CATEGORY_LABEL[c]}</legend>
                  <div className="space-y-2">
                    {list.map((r) => {
                      const on = checked.has(r.id);
                      return (
                        <div key={r.id} data-rule-option={r.label}>
                          <label className="flex items-start gap-2 text-sm text-ink-2">
                            <input type="checkbox" name="rule" value={r.id} checked={on}
                              onChange={(e) => setChecked((m) => {
                                const n = new Map(m);
                                if (e.target.checked) n.set(r.id, ""); else n.delete(r.id);
                                return n;
                              })}
                              className="rounded border-line-strong mt-0.5" />
                            <span>{r.label}{r.own && <span className="text-xs text-ink-3 ml-1">(milik site)</span>}</span>
                          </label>
                          {on && (
                            <input name="notes" value={checked.get(r.id) ?? ""} maxLength={200}
                              onChange={(e) => setChecked((m) => new Map(m).set(r.id, e.target.value))}
                              placeholder="Keterangan (opsional), mis. 22.00" aria-label={`Keterangan ${r.label}`}
                              className="mt-1 ml-6 w-[calc(100%-1.5rem)] rounded-lg border border-line-strong px-3 py-1.5 text-sm bg-white" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>
          {data.otherBatch > 0 && (
            <p className="text-xs text-ink-3 mt-4">
              {data.otherBatch} peraturan standar untuk {SITE_GROUP_LABEL[residence ? "workspace" : "residence"].toLowerCase()} tidak
              ditampilkan. Tipe site menentukan kelompoknya; ubah di Detail site.
            </p>
          )}

          <div className="flex gap-3 mt-6">
            <button type="submit" disabled={busy}
              className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60">
              {busy ? "Menyimpan…" : "Simpan peraturan"}
            </button>
            <button type="button" onClick={() => { setEditing(false); setError(""); }}
              className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas">
              Batal
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/** The site's own rules: add, reword, recategorise, delete. Standard rules are only listed. */
function RuleTypeManager({ siteId, data, onChanged, onClose }: {
  siteId: string; data: SiteHouseRules; onChanged: () => void; onClose: () => void;
}) {
  const lang = useLocale();
  const own = data.all.filter((r) => r.own);
  const standard = data.all.filter((r) => !r.own);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<{ error?: string; success?: boolean }>, after?: () => void) {
    setBusy(true); setError("");
    const r = await fn();
    setBusy(false);
    if ("error" in r && r.error) { setError(r.error); return false; }
    after?.();
    onChanged();
    return true;
  }

  return (
    <div className="px-6 pb-5 border-b border-line mb-5" data-panel="house-rule-types">
      <div className="rounded-xl border border-line bg-canvas p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">{t("rules.own", lang)}</h3>
            <p className="text-xs text-ink-3 mt-0.5">
              Tambah peraturan yang belum ada di daftar standar. Peraturan buatan site ini hanya terlihat di site ini; centang di Ubah.
            </p>
          </div>
          <button type="button" onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-white whitespace-nowrap">
            Tutup
          </button>
        </div>

        {error && (
          <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2" role="alert">{error}</p>
        )}

        <RuleForm key={`new-${own.length}`} submitLabel="Tambah peraturan" busy={busy} testId="house-rule-new"
          onSubmit={(label, category) => run(() => createHouseRuleType(siteId, { label, category }))} />

        <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-3 mt-5 mb-2">Peraturan milik site ini</h4>
        {own.length === 0 ? (
          <p className="text-sm text-ink-3">Belum ada.</p>
        ) : (
          <ul className="divide-y divide-line border border-line rounded-lg bg-white">
            {own.map((r: HouseRule) => (
              <li key={r.id} className="px-3 py-2" data-house-rule-type={r.label}>
                {editingId === r.id ? (
                  <RuleForm initial={{ label: r.label, category: r.category as HouseRuleCategory }}
                    submitLabel="Simpan" busy={busy} testId="house-rule-edit"
                    onSubmit={(label, category) =>
                      run(() => updateHouseRuleType(siteId, r.id, { label, category }), () => setEditingId(null))}
                    onCancel={() => { setEditingId(null); setError(""); }} />
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm text-ink min-w-0">
                      {r.label}
                      <span className="text-xs text-ink-3 ml-2">
                        {HOUSE_RULE_CATEGORY_LABEL[r.category as HouseRuleCategory] ?? r.category}
                      </span>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button type="button" disabled={busy} onClick={() => { setEditingId(r.id); setError(""); }}
                        className="px-2.5 py-1 rounded-lg border border-line-strong text-xs text-ink-2 hover:bg-canvas">
                        Ubah
                      </button>
                      <button type="button" disabled={busy}
                        onClick={() => { if (confirm(`Hapus peraturan "${r.label}"?`)) run(() => deleteHouseRuleType(siteId, r.id)); }}
                        className="px-2.5 py-1 rounded-lg border border-red-200 text-xs text-red-700 hover:bg-red-50">
                        Hapus
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <details className="mt-4">
          <summary className="text-xs text-ink-3 cursor-pointer">
            {standard.length} peraturan standar untuk {SITE_GROUP_LABEL[data.group].toLowerCase()} (berlaku untuk semua site, tidak bisa diubah di sini)
          </summary>
          <p className="text-sm text-ink-2 mt-2">{standard.map((r) => r.label).join(" · ")}</p>
        </details>
      </div>
    </div>
  );
}

function RuleForm({ initial, submitLabel, busy, onSubmit, onCancel, testId }: {
  initial?: { label: string; category: HouseRuleCategory };
  submitLabel: string;
  busy: boolean;
  onSubmit: (label: string, category: HouseRuleCategory) => Promise<boolean>;
  onCancel?: () => void;
  testId: string;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [category, setCategory] = useState<HouseRuleCategory>(initial?.category ?? "other");
  const i = "rounded-lg border border-line-strong px-3 py-1.5 text-sm bg-white";
  return (
    <form className="flex flex-wrap items-center gap-2 mt-3" data-form={testId}
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await onSubmit(label, category);
        if (ok && !initial) setLabel("");
      }}>
      <input name="label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} required
        placeholder="mis. Sepatu dilepas di depan pintu" aria-label="Bunyi peraturan" className={`${i} flex-1 min-w-48`} />
      <select name="category" value={category} onChange={(e) => setCategory(e.target.value as HouseRuleCategory)}
        aria-label="Kategori" className={i}>
        {HOUSE_RULE_CATEGORIES.map((c) => <option key={c} value={c}>{HOUSE_RULE_CATEGORY_LABEL[c]}</option>)}
      </select>
      <button type="submit" disabled={busy}
        className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60">
        {busy ? "Menyimpan…" : submitLabel}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel}
          className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas">
          Batal
        </button>
      )}
    </form>
  );
}

const inputCls =
  "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";
