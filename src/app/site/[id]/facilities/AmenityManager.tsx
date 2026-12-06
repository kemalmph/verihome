"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setSiteAmenityMembersOnly } from "@/lib/actions/member-rules-actions";
import {
  setSiteAmenities, setUnitAmenities,
  type Amenity, type AmenityAssignments,
} from "@/lib/actions/amenity-actions";
import { unitTypeLabel, AMENITY_CATEGORY_LABEL } from "@/lib/coworking/taxonomy";
import type { SitePhotoRow } from "@/lib/actions/site-photo-actions";
import { PhotoField, Thumbs, flushQueue, type QueuedPhoto } from "@/components/site-photos/PhotoParts";
import { AmenityTypeManager } from "./AmenityTypeManager";

const CATEGORY_LABEL: Record<string, string> = AMENITY_CATEGORY_LABEL;

export function AmenityManager({
  siteId, units, assignments, canEditSite = true, canEditUnits = true, canMemberRules = false, photos = [],
}: {
  siteId: string;
  /**
   * Photos of the site's facilities (site_photos kind 'amenity'). Added and
   * removed inside the "Seluruh gedung" form (owner, 7 Dec 2026); a facility
   * must be saved on the site before a photo can belong to it.
   */
  photos?: SitePhotoRow[];
  units: { id: string; name: string; unit_type: string }[];
  assignments: AmenityAssignments;
  /** site.settings — the site's own amenities. */
  canEditSite?: boolean;
  /** site.units — each unit's amenities. */
  canEditUnits?: boolean;
  /** site.member_rules — superstaff and above tick a building amenity members-only. */
  canMemberRules?: boolean;
}) {
  const router = useRouter();
  const [openUnit, setOpenUnit] = useState<string | null>(null);
  const [siteOpen, setSiteOpen] = useState(false);
  const [typesOpen, setTypesOpen] = useState(false);
  // While the building form is open: what is ticked, and photos picked for
  // facilities not saved on the site yet (sent after saving).
  const [siteChecked, setSiteChecked] = useState<string[]>([]);
  const [queues, setQueues] = useState<Record<string, QueuedPhoto[]>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  const byCategory = assignments.all.reduce<Record<string, Amenity[]>>((acc, a) => {
    (acc[a.category] ??= []).push(a);
    return acc;
  }, {});

  const labelOf = (id: string) => assignments.all.find((a) => a.id === id)?.label ?? id;
  const photosOf = (id: string) => photos.filter((p) => p.amenity_id === id);
  const refresh = () => startTransition(() => router.refresh());

  async function save(fn: () => Promise<{ error?: string }>, close: () => void) {
    setBusy(true); setError("");
    const res = await fn();
    setBusy(false);
    if (res?.error) { setError(res.error); return; }
    close();
    startTransition(() => router.refresh());
  }

  const picked = (form: HTMLFormElement) =>
    Array.from(form.querySelectorAll<HTMLInputElement>('input[name="amenity"]:checked')).map((i) => i.value);

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mt-8">
      <div className="p-6 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Fasilitas</h2>
          <p className="text-sm text-ink-3 mt-0.5">
            Apa yang melekat pada gedung dan pada tiap ruangan. Bukan barang
            sekali pakai seperti air mineral — itu dicatat per booking.
          </p>
        </div>
        {canEditSite && !typesOpen && (
          <button
            onClick={() => { setTypesOpen(true); setSiteOpen(false); setOpenUnit(null); setError(""); }}
            className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap inline-flex items-center gap-1"
          >
            <span aria-hidden className="material-symbols-outlined text-base">tune</span>
            Jenis fasilitas
          </button>
        )}
      </div>

      {typesOpen && (
        <AmenityTypeManager siteId={siteId} all={assignments.all} group={assignments.group} otherBatch={assignments.otherBatch} onChanged={refresh} onClose={() => setTypesOpen(false)} />
      )}

      {error && (
        <p className="mx-6 mb-4 text-sm text-[#8c3a2c] bg-[#fbeeec] border border-[#e2b3ab] rounded px-3 py-2">
          {error}
        </p>
      )}

      {/* ── site-wide ──────────────────────────────────────────────── */}
      <div className="px-6 pb-5 border-b border-[#e8e3e0]" data-panel="site-amenities">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink mb-1">Seluruh gedung</h3>
            {assignments.site.length ? (<>
              <ul className="flex flex-wrap gap-2 mt-1">
                {assignments.site.map((id) => {
                  const members = assignments.siteMembersOnly.includes(id);
                  return (
                    <li key={id} className="text-sm">
                      {canMemberRules ? (
                        <AmenityMembersOnly
                          siteId={siteId} amenityId={id} label={labelOf(id)} initial={members}
                          onDone={() => startTransition(() => router.refresh())} onError={setError}
                        />
                      ) : (
                        <span className={`inline-block px-2.5 py-1 rounded-full border ${members ? "bg-brand-soft text-brand-ink border-brand-light" : "border-line text-ink-2"}`}>
                          {labelOf(id)}{members && " · khusus member"}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {!siteOpen && photos.length > 0 && (
                <div className="mt-4 space-y-3" data-panel="amenity-photos">
                  {assignments.site.filter((id) => photosOf(id).length).map((id) => (
                    <div key={id} data-amenity-gallery={labelOf(id)}>
                      <div className="text-xs font-medium text-ink-2 mb-1.5">{labelOf(id)}</div>
                      <Thumbs siteId={siteId} list={photosOf(id)} canEdit={false} small />
                    </div>
                  ))}
                </div>
              )}
            </>) : (
              <p className="text-sm text-ink-3">Belum ada</p>
            )}
          </div>
          {canEditSite && !siteOpen && (
            <button
              onClick={() => { setSiteOpen(true); setOpenUnit(null); setTypesOpen(false); setSiteChecked(assignments.site); setQueues({}); }}
              className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap"
            >
              Ubah
            </button>
          )}
        </div>

        {siteOpen && (
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              const ids = picked(e.currentTarget);
              save(async () => {
                const res = await setSiteAmenities(siteId, ids);
                if (res?.error) return res;
                // Facilities just added to the site can now hold their photos.
                for (const id of ids) {
                  const q = queues[id] ?? [];
                  if (!q.length) continue;
                  const err = await flushQueue(siteId, "amenity", { amenity_id: id }, q);
                  if (err) return { error: `Fasilitas tersimpan, tapi foto ${labelOf(id)} gagal diunggah: ${err}` };
                }
                return {};
              }, () => { setSiteOpen(false); setQueues({}); });
            }}
          >
            <Picker byCategory={byCategory} checked={assignments.site}
              onChange={(id, on) => setSiteChecked((c) => on ? [...c, id] : c.filter((x) => x !== id))} />

            <div className="mt-6 pt-5 border-t border-line" data-panel="amenity-photos">
              <h4 className="text-sm font-semibold text-ink">Foto fasilitas</h4>
              <p className="text-xs text-ink-3 mb-3">
                Foto tiap fasilitas yang dicentang. Foto fasilitas yang sudah tersimpan langsung diunggah; untuk
                fasilitas yang baru dicentang, foto diunggah saat disimpan. Mencabut fasilitas ikut menghapus fotonya.
              </p>
              {siteChecked.length === 0 && <p className="text-sm text-ink-3">Centang fasilitas di atas untuk menambah fotonya.</p>}
              <ul className="space-y-4">
                {assignments.all.filter((a) => siteChecked.includes(a.id)).map((a) => {
                  const saved = assignments.site.includes(a.id);
                  return (
                    <li key={a.id} data-amenity-photos={a.label}>
                      {saved
                        ? <PhotoField siteId={siteId} kind="amenity" target={{ amenity_id: a.id }} photos={photosOf(a.id)} onChanged={refresh} label={a.label} />
                        : <PhotoField siteId={siteId} kind="amenity" photos={[]} label={`${a.label} (baru)`}
                            queue={queues[a.id] ?? []} onQueue={(q) => setQueues((all) => ({ ...all, [a.id]: q }))} />}
                    </li>
                  );
                })}
              </ul>
              {assignments.site.filter((id) => !siteChecked.includes(id) && photosOf(id).length).map((id) => (
                <p key={id} className="mt-3 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  {labelOf(id)} tidak dicentang: {photosOf(id).length} fotonya ikut terhapus bila disimpan.
                </p>
              ))}
            </div>

            <Buttons busy={busy} onCancel={() => { setSiteOpen(false); setQueues({}); setError(""); }} />
          </form>
        )}
      </div>

      {/* ── per unit ───────────────────────────────────────────────── */}
      {units.length === 0 ? (
        <p className="p-8 text-center text-ink-3 text-sm">Belum ada unit.</p>
      ) : (
        <ul className="divide-y divide-[#f0ecea]">
          {units.map((u) => {
            const mine = assignments.byUnit[u.id] ?? [];
            const isOpen = openUnit === u.id;
            return (
              <li key={u.id} className="px-6 py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-medium text-ink">
                      {u.name}
                      <span className="text-xs text-ink-3 font-normal ml-2">
                        {unitTypeLabel(u.unit_type)}
                      </span>
                    </div>
                    <p className="text-sm text-ink-2 mt-0.5">
                      {mine.length
                        ? mine.map(labelOf).join(" · ")
                        : <span className="text-ink-3">Belum ada fasilitas</span>}
                    </p>
                  </div>
                  {canEditUnits && !isOpen && (
                    <button
                      onClick={() => { setOpenUnit(u.id); setSiteOpen(false); setTypesOpen(false); setError(""); }}
                      className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap"
                    >
                      Ubah
                    </button>
                  )}
                </div>

                {isOpen && (
                  <form
                    className="mt-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const ids = picked(e.currentTarget);
                      save(() => setUnitAmenities(siteId, u.id, ids), () => setOpenUnit(null));
                    }}
                  >
                    <Picker byCategory={byCategory} checked={mine} />
                    <Buttons busy={busy} onCancel={() => { setOpenUnit(null); setError(""); }} />
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** One building amenity's members-only checkbox; shown at once, put back if refused. */
function AmenityMembersOnly({ siteId, amenityId, label, initial, onDone, onError }: {
  siteId: string; amenityId: string; label: string; initial: boolean;
  onDone: () => void; onError: (m: string) => void;
}) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <label
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${on ? "bg-brand-soft text-brand-ink border-brand-light" : "border-line-strong text-ink-2"}`}
      title="Centang bila fasilitas ini hanya untuk member"
    >
      {label}
      <input
        type="checkbox"
        checked={on}
        disabled={busy}
        onChange={async (e) => {
          const want = e.target.checked;
          setOn(want); setBusy(true); onError("");
          const r = await setSiteAmenityMembersOnly(siteId, amenityId, want);
          setBusy(false);
          if (!("success" in r) || !r.success) { setOn(!want); onError(("error" in r && r.error) || "Gagal menyimpan."); return; }
          onDone();
        }}
        className="rounded border-line-strong ml-1"
      />
      <span className="text-xs">khusus member</span>
    </label>
  );
}

function Picker({
  byCategory, checked, onChange,
}: {
  byCategory: Record<string, Amenity[]>;
  checked: string[];
  onChange?: (id: string, on: boolean) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
      {Object.entries(byCategory).map(([cat, list]) => (
        <div key={cat}>
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-3 mb-2">
            {CATEGORY_LABEL[cat] ?? cat}
          </div>
          <div className="space-y-1.5">
            {list.map((a) => (
              <label key={a.id} className="flex items-center gap-2 text-sm text-ink-2">
                <input
                  type="checkbox"
                  name="amenity"
                  value={a.id}
                  defaultChecked={checked.includes(a.id)}
                  onChange={onChange ? (e) => onChange(a.id, e.target.checked) : undefined}
                  className="rounded border-line-strong"
                />
                {a.label}
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Buttons({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  return (
    <div className="flex gap-3 mt-5">
      <button
        type="submit"
        disabled={busy}
        className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60"
      >
        {busy ? "Menyimpan…" : "Simpan fasilitas"}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas"
      >
        Batal
      </button>
    </div>
  );
}
