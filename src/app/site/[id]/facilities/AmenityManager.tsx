"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setSiteAmenityMembersOnly } from "@/lib/actions/member-rules-actions";
import {
  createAmenityType, setSiteAmenities, setSiteAmenityDetails, type AmenityAssignments, type SiteAmenityDetail,
} from "@/lib/actions/amenity-actions";
import type { SitePhotoRow } from "@/lib/actions/site-photo-actions";
import { PhotoField, PhotoLightbox, flushQueue, photoSrc, type QueuedPhoto } from "@/components/site-photos/PhotoParts";
import { AmenityTypeManager } from "./AmenityTypeManager";
import { AmenityPicker } from "./AmenityPicker";
import { AMENITY_CATEGORIES, AMENITY_CATEGORY_LABEL, type AmenityCategory } from "@/lib/coworking/taxonomy";

export function AmenityManager({
  siteId, assignments, canEditSite = true, canMemberRules = false, photos = [],
}: {
  siteId: string;
  /**
   * Photos of the site's facilities (site_photos kind 'amenity'). Added and
   * removed inside the "Seluruh gedung" form (owner, 7 Dec 2026); a facility
   * must be saved on the site before a photo can belong to it.
   */
  photos?: SitePhotoRow[];
  assignments: AmenityAssignments;
  /** site.settings — the site's own amenities. */
  canEditSite?: boolean;
  /** site.member_rules — superstaff and above tick a building amenity members-only. */
  canMemberRules?: boolean;
}) {
  const router = useRouter();
  const [siteOpen, setSiteOpen] = useState(false);
  const [typesOpen, setTypesOpen] = useState(false);
  // While the building form is open: what is ticked, and photos picked for
  // facilities not saved on the site yet (sent after saving).
  const [siteChecked, setSiteChecked] = useState<string[]>([]);
  const [queues, setQueues] = useState<Record<string, QueuedPhoto[]>>({});
  // Types created from the shared-facility form, ticked as they appear.
  const [added, setAdded] = useState<string[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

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

  const openSite = () => { setSiteOpen(true); setTypesOpen(false); setError(""); setSiteChecked(assignments.site); setQueues({}); setAdded([]); };

  /** Tick a facility in the open form: one already listed at once, a new one once the page has it. */
  function tick(id: string) {
    setSiteChecked((c) => c.includes(id) ? c : [...c, id]);
    const box = formRef.current?.querySelector<HTMLInputElement>(`input[name="amenity"][value="${id}"]`);
    if (box) box.checked = true;
    else setAdded((a) => [...a, id]);
  }
  const openTypes = () => { setTypesOpen(true); setSiteOpen(false); setError(""); };

  const picked = (form: HTMLFormElement) =>
    Array.from(form.querySelectorAll<HTMLInputElement>('input[name="amenity"]:checked')).map((i) => i.value);

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card mt-8">
      <div className="p-6 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex-1 min-w-[16rem]">
          <h2 className="text-lg font-semibold text-ink">Fasilitas</h2>
          <p className="text-sm text-ink-3 mt-0.5">
            Apa yang melekat pada gedung. Fasilitas tiap unit diatur di daftar Unit di atas.
            Bukan barang sekali pakai seperti air mineral — itu dicatat per booking.
          </p>
        </div>
        {canEditSite && <ManageMenu onShared={openSite} onTypes={openTypes} />}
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
      <div className="px-6 pb-5" data-panel="site-amenities">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-ink mb-1">Fasilitas bersama · seluruh gedung</h3>
            {assignments.site.length ? (<>
              {!siteOpen && (
                <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-2" data-shared-facilities>
                  {assignments.site.map((id) => (
                    <SharedFacilityCard
                      key={id} siteId={siteId} amenityId={id} label={labelOf(id)}
                      detail={assignments.siteDetails[id]} photos={photosOf(id)}
                      membersOnly={assignments.siteMembersOnly.includes(id)} canMemberRules={canMemberRules}
                      onMembersDone={refresh} onError={setError}
                    />
                  ))}
                  {canEditSite && (
                    <li>
                      <button type="button" onClick={openSite}
                        className="w-full h-full min-h-[6.5rem] rounded-xl border border-dashed border-line-strong bg-canvas text-sm text-ink-2 hover:bg-white inline-flex items-center justify-center gap-1"
                        data-add-shared-facility>
                        <span aria-hidden className="material-symbols-outlined text-base">add</span>
                        Tambah fasilitas bersama
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </>) : (
              !siteOpen && (
                <div className="mt-2 rounded-xl border border-dashed border-line-strong bg-canvas px-4 py-6 text-center">
                  <p className="text-sm text-ink-3">Belum ada fasilitas bersama, mis. parkir, mushola, atau dapur bersama.</p>
                  {canEditSite && (
                    <button type="button" onClick={openSite}
                      className="mt-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line-strong bg-white text-sm text-ink-2 hover:bg-canvas">
                      <span aria-hidden className="material-symbols-outlined text-base">add</span>
                      Tambah fasilitas bersama
                    </button>
                  )}
                </div>
              )
            )}
          </div>
        </div>

        {siteOpen && (
          <form
            ref={formRef}
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              const ids = picked(e.currentTarget);
              const fd = new FormData(e.currentTarget);
              save(async () => {
                const res = await setSiteAmenities(siteId, ids);
                if (res?.error) return res;
                const det = await setSiteAmenityDetails(siteId, ids.map((id) => ({
                  amenity_id: id, description: String(fd.get(`description:${id}`) ?? ""), capacity: String(fd.get(`capacity:${id}`) ?? ""),
                })));
                if ("error" in det && det.error) return { error: `Fasilitas tersimpan, tapi detailnya belum: ${det.error}` };
                // Facilities just added to the site can now hold their photos.
                for (const id of ids) {
                  const q = queues[id] ?? [];
                  if (!q.length) continue;
                  const err = await flushQueue(siteId, "amenity", { amenity_id: id }, q);
                  if (err) return { error: `Fasilitas tersimpan, tapi foto ${labelOf(id)} gagal diunggah: ${err}` };
                }
                return {};
              }, () => { setSiteOpen(false); setQueues({}); setAdded([]); });
            }}
          >
            <NewSharedFacility siteId={siteId} all={assignments.all} onReady={(id) => { tick(id); refresh(); }} />
            <p className="text-xs text-ink-3 mb-3">
              Atau centang dari daftar di bawah: fasilitas yang dipakai bersama oleh seluruh penghuni gedung.
            </p>
            <AmenityPicker all={assignments.all} checked={[...assignments.site, ...added]}
              onChange={(id, on) => setSiteChecked((c) => on ? [...c, id] : c.filter((x) => x !== id))} />

            <div className="mt-6 pt-5 border-t border-line" data-panel="amenity-photos">
              <h4 className="text-sm font-semibold text-ink">Detail & foto fasilitas</h4>
              <p className="text-xs text-ink-3 mb-3">
                Deskripsi dan kapasitas boleh dikosongkan. Foto fasilitas yang sudah tersimpan langsung diunggah; untuk
                fasilitas yang baru dicentang, foto diunggah saat disimpan. Mencabut fasilitas ikut menghapus fotonya.
              </p>
              {siteChecked.length === 0 && <p className="text-sm text-ink-3">Centang fasilitas di atas untuk mengisi detail dan fotonya.</p>}
              <ul className="space-y-4">
                {assignments.all.filter((a) => siteChecked.includes(a.id)).map((a) => {
                  const saved = assignments.site.includes(a.id);
                  const d = assignments.siteDetails[a.id];
                  return (
                    <li key={a.id} className="rounded-xl border border-line p-4" data-amenity-detail={a.label}>
                      <div className="text-sm font-semibold text-ink mb-2">{a.label}{!saved && <span className="font-normal text-ink-3"> (baru)</span>}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_9rem] gap-3 mb-3">
                        <label className="block">
                          <span className="block text-xs font-medium text-ink mb-1">Deskripsi</span>
                          <textarea name={`description:${a.id}`} defaultValue={d?.description ?? ""} maxLength={500} rows={2}
                            placeholder="mis. Rooftop terbuka, buka 07.00–22.00"
                            className="w-full border border-line-strong rounded-lg px-2.5 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand" />
                        </label>
                        <label className="block">
                          <span className="block text-xs font-medium text-ink mb-1">Kapasitas (orang)</span>
                          <input type="number" name={`capacity:${a.id}`} defaultValue={d?.capacity ?? ""} min={1} step={1} placeholder="—"
                            className="w-full border border-line-strong rounded-lg px-2.5 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand" />
                        </label>
                      </div>
                      <div data-amenity-photos={a.label}>
                      {saved
                        ? <PhotoField siteId={siteId} kind="amenity" target={{ amenity_id: a.id }} photos={photosOf(a.id)} onChanged={refresh} label="Foto" />
                        : <PhotoField siteId={siteId} kind="amenity" photos={[]} label="Foto"
                            queue={queues[a.id] ?? []} onQueue={(q) => setQueues((all) => ({ ...all, [a.id]: q }))} />}
                      </div>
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

            <Buttons busy={busy} onCancel={() => { setSiteOpen(false); setQueues({}); setAdded([]); setError(""); }} />
          </form>
        )}
      </div>

    </section>
  );
}

/**
 * One button for everything the building's facilities need (owner, 9 Dec
 * 2026): the shared facilities themselves and the site's own facility types.
 * Replaces the separate "Ubah" and "Jenis fasilitas" buttons.
 */
function ManageMenu({ onShared, onTypes }: { onShared: () => void; onTypes: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const item = "w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-lg hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none";
  const pick = (fn: () => void) => () => { setOpen(false); fn(); };
  return (
    <div ref={ref} className="relative" data-amenity-menu>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap inline-flex items-center gap-1">
        <span aria-hidden className="material-symbols-outlined text-base">tune</span>
        Kelola fasilitas
        <span aria-hidden className="material-symbols-outlined text-base">{open ? "expand_less" : "expand_more"}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1 z-20 w-72 rounded-xl border border-line bg-white shadow-lift p-1.5">
          <button type="button" role="menuitem" className={item} onClick={pick(onShared)}>
            <span aria-hidden className="material-symbols-outlined text-xl text-brand-ink">apartment</span>
            <span>
              <span className="block text-sm font-semibold text-ink">Fasilitas bersama</span>
              <span className="block text-xs text-ink-3">Tambah atau ubah fasilitas seluruh gedung, beserta fotonya</span>
            </span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={pick(onTypes)}>
            <span aria-hidden className="material-symbols-outlined text-xl text-brand-ink">category</span>
            <span>
              <span className="block text-sm font-semibold text-ink">Jenis fasilitas</span>
              <span className="block text-xs text-ink-3">Buat jenis baru yang belum ada di daftar standar</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Adding a shared facility that is not in the list yet (owner, 9 Dec 2026):
 * a name and a category make the site's own type (createAmenityType, as under
 * Jenis fasilitas) and tick it in the form around it. A name the list already
 * has just ticks that one. Not a <form>: it sits inside the facility form, so
 * Enter is caught here rather than submitting the whole form.
 */
function NewSharedFacility({ siteId, all, onReady }: {
  siteId: string; all: { id: string; label: string }[]; onReady: (id: string) => void;
}) {
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<AmenityCategory>("comfort");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function add() {
    const name = label.trim().replace(/\s+/g, " ");
    if (!name) return;
    setNote(null);
    const known = all.find((a) => a.label.toLowerCase() === name.toLowerCase());
    if (known) {
      onReady(known.id); setLabel("");
      setNote({ ok: true, text: `"${known.label}" sudah ada di daftar dan kini dicentang.` });
      return;
    }
    setBusy(true);
    const r = await createAmenityType(siteId, { label: name, category });
    setBusy(false);
    if (!("success" in r) || !r.success || !r.id) { setNote({ ok: false, text: ("error" in r && r.error) || "Gagal menambah." }); return; }
    onReady(r.id); setLabel("");
    setNote({ ok: true, text: `"${name}" ditambahkan dan dicentang. Isi detailnya di bawah, lalu Simpan fasilitas.` });
  }

  const i = "rounded-lg border border-line-strong px-3 py-1.5 text-sm bg-white";
  return (
    <div className="rounded-xl border border-line bg-cream-2 p-4 mb-5" data-new-shared-facility>
      <span className="block text-sm font-semibold text-ink">Fasilitas baru</span>
      <span className="block text-xs text-ink-3 mb-2">Belum ada di daftar? Tulis namanya, mis. Rooftop, Pantry, atau Ruang laktasi.</span>
      <div className="flex flex-wrap items-center gap-2">
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="Nama fasilitas"
          aria-label="Nama fasilitas baru" className={`${i} flex-1 min-w-48`}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <select value={category} onChange={(e) => setCategory(e.target.value as AmenityCategory)} aria-label="Kategori" className={i}>
          {AMENITY_CATEGORIES.map((c) => <option key={c} value={c}>{AMENITY_CATEGORY_LABEL[c]}</option>)}
        </select>
        <button type="button" onClick={add} disabled={busy || !label.trim()}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60">
          <span aria-hidden className="material-symbols-outlined text-base">add</span>
          {busy ? "Menambah…" : "Tambah"}
        </button>
      </div>
      {note && <p role={note.ok ? "status" : "alert"} className={`text-xs mt-2 ${note.ok ? "text-success-ink" : "text-red-700"}`}>{note.text}</p>}
    </div>
  );
}

/**
 * One shared facility in the list (owner, 9 Dec 2026): its first photo
 * (opens all of them in a modal), name, description and capacity, the last
 * two optional. Members-only is a checkbox for site.member_rules, a badge for
 * everyone else.
 */
function SharedFacilityCard({ siteId, amenityId, label, detail, photos, membersOnly, canMemberRules, onMembersDone, onError }: {
  siteId: string; amenityId: string; label: string; detail?: SiteAmenityDetail; photos: SitePhotoRow[];
  membersOnly: boolean; canMemberRules: boolean; onMembersDone: () => void; onError: (m: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const first = photos[0];
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-white p-3" data-shared-facility={label}>
      {first ? (
        <button type="button" onClick={() => setOpen(true)} aria-label={`Lihat foto ${label}`}
          className="relative shrink-0 w-20 h-20 cursor-zoom-in" data-amenity-gallery={label} title={`${photos.length} foto`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route */}
          <img src={photoSrc(siteId, `photo=${first.id}`)} alt={first.caption ?? label} loading="lazy"
            className="w-20 h-20 rounded-lg object-cover border border-line bg-canvas" />
          {photos.length > 1 && (
            <span className="absolute -bottom-1 -right-1 text-[10px] font-semibold rounded-full bg-white border border-line px-1.5 shadow-sm text-ink-2">
              {photos.length}
            </span>
          )}
        </button>
      ) : (
        <span aria-hidden className="shrink-0 w-20 h-20 rounded-lg border border-dashed border-line-strong bg-canvas flex items-center justify-center text-ink-3">
          <span className="material-symbols-outlined">image</span>
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-ink">{label}</span>
          {!canMemberRules && membersOnly && (
            <span className="text-[11px] px-2 py-0.5 rounded-full border bg-brand-soft text-brand-ink border-brand-light">Khusus member</span>
          )}
        </div>
        {detail?.description
          ? <p className="text-xs text-ink-2 mt-1 whitespace-pre-line line-clamp-3">{detail.description}</p>
          : <p className="text-xs text-ink-3 mt-1">Belum ada deskripsi</p>}
        {detail?.capacity && (
          <p className="text-xs text-ink-2 mt-1 inline-flex items-center gap-1">
            <span aria-hidden className="material-symbols-outlined text-sm text-ink-3">group</span>
            Kapasitas {new Intl.NumberFormat("id-ID").format(detail.capacity)} orang
          </p>
        )}
        {canMemberRules && (
          <AmenityMembersOnly siteId={siteId} amenityId={amenityId} initial={membersOnly} onDone={onMembersDone} onError={onError} />
        )}
      </div>
      {open && <PhotoLightbox siteId={siteId} list={photos} start={0} onClose={() => setOpen(false)} />}
    </li>
  );
}

/** One building amenity's members-only checkbox; shown at once, put back if refused. */
function AmenityMembersOnly({ siteId, amenityId, initial, onDone, onError }: {
  siteId: string; amenityId: string; initial: boolean;
  onDone: () => void; onError: (m: string) => void;
}) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <label className={`mt-2 flex items-center gap-1.5 text-xs ${on ? "text-brand-ink" : "text-ink-2"}`}
      title="Centang bila fasilitas ini hanya untuk member">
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
        className="rounded border-line-strong"
      />
      Khusus member
    </label>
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
