"use client";

import { useState } from "react";
import {
  createAmenityType, updateAmenityType, deleteAmenityType, type Amenity,
} from "@/lib/actions/amenity-actions";
import {
  AMENITY_CATEGORIES, AMENITY_CATEGORY_LABEL, SITE_GROUP_LABEL, type AmenityCategory, type SiteGroup,
} from "@/lib/coworking/taxonomy";

/**
 * The site's own facility types (owner, 6 Dec 2026): add, rename,
 * recategorise, delete. Standard types are shared by every site and are only
 * listed here — changing one would change it for other sites too.
 * site.settings, like the building's own facilities.
 */
export function AmenityTypeManager({ siteId, all, group, otherBatch, onChanged, onClose }: {
  siteId: string;
  all: Amenity[];
  /** The site's batch and how many standard types belong to the other one. */
  group: SiteGroup;
  otherBatch: number;
  onChanged: () => void;
  onClose: () => void;
}) {
  const own = all.filter((a) => a.own);
  const standard = all.filter((a) => !a.own);
  const [editing, setEditing] = useState<string | null>(null);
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
    <div className="px-6 pb-5 border-b border-line" data-panel="amenity-types">
      <div className="rounded-xl border border-line bg-canvas p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">Jenis fasilitas</h3>
            <p className="text-xs text-ink-3 mt-0.5">
              Tambah jenis yang belum ada di daftar standar. Jenis buatan site ini hanya terlihat di site ini.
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

        <TypeForm
          key={`new-${own.length}`}
          submitLabel="Tambah jenis" busy={busy}
          onSubmit={(label, category) => run(() => createAmenityType(siteId, { label, category }))}
          testId="amenity-type-new"
        />

        <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-3 mt-5 mb-2">Jenis milik site ini</h4>
        {own.length === 0 ? (
          <p className="text-sm text-ink-3">Belum ada.</p>
        ) : (
          <ul className="divide-y divide-line border border-line rounded-lg bg-white">
            {own.map((a) => (
              <li key={a.id} className="px-3 py-2" data-amenity-type={a.label}>
                {editing === a.id ? (
                  <TypeForm
                    initial={{ label: a.label, category: a.category as AmenityCategory }}
                    submitLabel="Simpan" busy={busy}
                    onSubmit={(label, category) =>
                      run(() => updateAmenityType(siteId, a.id, { label, category }), () => setEditing(null))}
                    onCancel={() => { setEditing(null); setError(""); }}
                    testId="amenity-type-edit"
                  />
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm text-ink">
                      {a.label}
                      <span className="text-xs text-ink-3 ml-2">
                        {AMENITY_CATEGORY_LABEL[a.category as AmenityCategory] ?? a.category}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" disabled={busy}
                        onClick={() => { setEditing(a.id); setError(""); }}
                        className="px-2.5 py-1 rounded-lg border border-line-strong text-xs text-ink-2 hover:bg-canvas">
                        Ubah
                      </button>
                      <button type="button" disabled={busy}
                        onClick={() => {
                          if (!confirm(`Hapus jenis "${a.label}"?`)) return;
                          run(() => deleteAmenityType(siteId, a.id));
                        }}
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
            {standard.length} jenis standar untuk {SITE_GROUP_LABEL[group].toLowerCase()} (berlaku untuk semua site, tidak bisa diubah di sini)
          </summary>
          <p className="text-sm text-ink-2 mt-2">{standard.map((a) => a.label).join(" · ")}</p>
          {otherBatch > 0 && (
            <p className="text-xs text-ink-3 mt-2">
              {otherBatch} jenis standar lain untuk {SITE_GROUP_LABEL[group === "workspace" ? "residence" : "workspace"].toLowerCase()} tidak
              ditampilkan. Tipe site menentukan kelompoknya; ubah di Detail Site (Dashboard).
            </p>
          )}
        </details>
      </div>
    </div>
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
