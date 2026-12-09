"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createAmenityType, updateAmenityType, deleteAmenityType, type Amenity,
} from "@/lib/actions/amenity-actions";
import {
  AMENITY_CATEGORIES, AMENITY_CATEGORY_LABEL, SITE_GROUP_LABEL, type AmenityCategory, type SiteGroup,
} from "@/lib/coworking/taxonomy";

/**
 * Facility Types / Jenis Fasilitas (owner, 9 Dec 2026; briefly "Standard Facilities"):
 * every facility type this site can pick, for its units and its Shared
 * Facilities. The platform's standard types are shared by every site and only
 * listed here — changing one would change it for other sites too. The site's
 * own types ("khusus site ini") are added, renamed, recategorised and deleted
 * here with site.settings; everyone else sees the list read-only.
 */
export function AmenityTypeManager({ siteId, all, group, otherBatch, canEdit }: {
  siteId: string;
  all: Amenity[];
  /** The site's batch and how many standard types belong to the other one. */
  group: SiteGroup;
  otherBatch: number;
  /** site.settings */
  canEdit: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const own = all.filter((a) => a.own);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<{ error?: string; success?: boolean }>, after?: () => void) {
    setBusy(true); setError("");
    const r = await fn();
    setBusy(false);
    if ("error" in r && r.error) { setError(r.error); return false; }
    after?.();
    startTransition(() => router.refresh());
    return true;
  }

  const editingType = own.find((a) => a.id === editing);
  const cats: string[] = [...AMENITY_CATEGORIES, ...new Set(all.map((a) => a.category).filter((c) => !(AMENITY_CATEGORIES as readonly string[]).includes(c)))];
  const groups = cats
    .map((c) => ({ c, list: all.filter((a) => a.category === c) }))
    .filter((g) => g.list.length);

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card mt-8" data-panel="amenity-types">
      <div className="p-6 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex-1 min-w-[16rem]">
          <h2 className="text-lg font-semibold text-ink">Facility Types <span className="font-normal text-ink-3">(Jenis Fasilitas)</span></h2>
          <p className="text-sm text-ink-3 mt-0.5">
            Jenis fasilitas yang bisa dipilih untuk tiap unit dan untuk Shared Facilities. Jenis standar berlaku di
            semua site dan tidak bisa diubah di sini; jenis <span className="text-brand-ink font-medium">khusus site ini</span> bisa
            ditambah, diubah, dan dihapus.
          </p>
        </div>
        {canEdit && !adding && (
          <button type="button" onClick={() => { setAdding(true); setEditing(null); setError(""); }}
            className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap inline-flex items-center gap-1">
            <span aria-hidden className="material-symbols-outlined text-base">add</span>
            Tambah
          </button>
        )}
      </div>

      <div className="px-6 pb-6">
        {error && (
          <p className="mb-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2" role="alert">{error}</p>
        )}

        {adding && (
          <div className="rounded-xl border border-line bg-cream-2 p-4 mb-4">
            <span className="block text-sm font-semibold text-ink">Standard facility baru · khusus site ini</span>
            <TypeForm
              key={`new-${own.length}`}
              submitLabel="Tambah" busy={busy}
              onSubmit={(label, category) => run(() => createAmenityType(siteId, { label, category }))}
              onCancel={() => { setAdding(false); setError(""); }}
              testId="amenity-type-new"
            />
          </div>
        )}

        {editingType && (
          <div className="rounded-xl border border-line bg-cream-2 p-4 mb-4" data-amenity-type={editingType.label}>
            <span className="block text-sm font-semibold text-ink">Ubah “{editingType.label}”</span>
            <TypeForm
              initial={{ label: editingType.label, category: editingType.category as AmenityCategory }}
              submitLabel="Simpan" busy={busy}
              onSubmit={(label, category) =>
                run(() => updateAmenityType(siteId, editingType.id, { label, category }), () => setEditing(null))}
              onCancel={() => { setEditing(null); setError(""); }}
              testId="amenity-type-edit"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
          {groups.map(({ c, list }) => (
            <div key={c}>
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-3 mb-2">
                {AMENITY_CATEGORY_LABEL[c as AmenityCategory] ?? c} · {list.length}
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {list.map((a) => a.own ? (
                  <li key={a.id} data-amenity-type={a.label}
                    className="inline-flex items-center gap-1 text-xs pl-2.5 pr-1 py-0.5 rounded-full border bg-brand-soft text-brand-ink border-brand-light"
                    title="Khusus site ini">
                    {a.label}
                    {canEdit && (
                      <>
                        <button type="button" disabled={busy} aria-label={`Ubah ${a.label}`}
                          onClick={() => { setEditing(a.id); setAdding(false); setError(""); }}
                          className="w-5 h-5 rounded-full hover:bg-white/70 inline-flex items-center justify-center">
                          <span aria-hidden className="material-symbols-outlined" style={{ fontSize: 14 }}>edit</span>
                        </button>
                        <button type="button" disabled={busy} aria-label={`Hapus ${a.label}`}
                          onClick={() => {
                            if (!confirm(`Hapus "${a.label}"?`)) return;
                            run(() => deleteAmenityType(siteId, a.id));
                          }}
                          className="w-5 h-5 rounded-full hover:bg-white/70 hover:text-red-700 inline-flex items-center justify-center">
                          <span aria-hidden className="material-symbols-outlined" style={{ fontSize: 14 }}>close</span>
                        </button>
                      </>
                    )}
                  </li>
                ) : (
                  <li key={a.id} className="text-xs px-2.5 py-0.5 rounded-full border border-line text-ink-2 bg-white">{a.label}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="text-xs text-ink-3 mt-5">
          {all.length - own.length} jenis standar untuk {SITE_GROUP_LABEL[group].toLowerCase()}
          {own.length > 0 && `, ${own.length} khusus site ini`}.
          {otherBatch > 0 && (
            <> {otherBatch} jenis standar lain untuk {SITE_GROUP_LABEL[group === "workspace" ? "residence" : "workspace"].toLowerCase()} tidak
              ditampilkan; tipe site menentukan kelompoknya (Detail Site di Dashboard).</>
          )}
        </p>
      </div>
    </section>
  );
}

function TypeForm({ initial, submitLabel, busy, onSubmit, onCancel, testId }: {
  initial?: { label: string; category: AmenityCategory };
  submitLabel: string;
  busy: boolean;
  onSubmit: (label: string, category: AmenityCategory) => Promise<boolean>;
  onCancel?: () => void;
  testId: string;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [category, setCategory] = useState<AmenityCategory>(initial?.category ?? "other");
  const i = "rounded-lg border border-line-strong px-3 py-1.5 text-sm bg-white";
  return (
    <form
      className="flex flex-wrap items-center gap-2 mt-3"
      data-form={testId}
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await onSubmit(label, category);
        if (ok && !initial) setLabel("");
      }}
    >
      <input name="label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} required
        placeholder="mis. Rooftop, Shower, Smoking area" aria-label="Nama jenis fasilitas"
        className={`${i} flex-1 min-w-48`} />
      <select name="category" value={category} onChange={(e) => setCategory(e.target.value as AmenityCategory)}
        aria-label="Kategori" className={i}>
        {AMENITY_CATEGORIES.map((c) => <option key={c} value={c}>{AMENITY_CATEGORY_LABEL[c]}</option>)}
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
