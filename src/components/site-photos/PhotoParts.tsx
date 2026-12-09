"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { compressPhoto } from "@/lib/client/compress-photo";
import { CircleCropDialog } from "@/components/photo/CircleCropDialog";
import {
  addSitePhoto, deleteSitePhoto, updateSitePhoto,
  type PhotoKind, type SitePhotoRow,
} from "@/lib/actions/site-photo-actions";

/**
 * Pieces shared by the site's image editors (owner, 6–7 Dec 2026): the
 * "Foto & Denah" back-office page (logo, header, hero, floor plans) and the
 * unit and facility forms in Facilities, which carry their own photos.
 */

export const smallBtn =
  "inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-line-strong bg-white text-xs font-semibold text-ink-2 hover:bg-canvas " +
  "disabled:opacity-50 disabled:pointer-events-none cursor-pointer";

/** Same cap as the server (addSitePhoto). */
export const MAX_PHOTOS_PER_TARGET = 12;

/** Under the server's 900 KB cap, keeping as much detail as a floor plan needs. */
export async function shrink(file: File, max: number): Promise<Blob> {
  let blob = await compressPhoto(file, max, 0.85);
  for (const [m, q] of [[max, 0.7], [Math.round(max * 0.75), 0.7], [Math.round(max * 0.5), 0.7]] as const) {
    if (blob.size <= 880 * 1024) break;
    blob = await compressPhoto(file, m, q);
  }
  return blob;
}

/**
 * A file button that shrinks the chosen image(s) and hands each on. With
 * `crop` (a round slot such as the logo), one picture opens CircleCropDialog
 * first and comes out as a `crop`-pixel square placed by the person.
 */
export function Pick({ label, max, disabled, multiple = false, crop, onPicked }: {
  label: string; max: number; disabled?: boolean; multiple?: boolean; crop?: number; onPicked: (b: Blob) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [cropping, setCropping] = useState<File | null>(null);
  return (
    <>
      <label className={`${smallBtn} ${disabled || busy ? "opacity-50 pointer-events-none" : ""}`}>
        <span className="material-symbols-outlined text-sm" aria-hidden>add_photo_alternate</span>
        {busy ? "Mengunggah…" : label}
        <input type="file" accept="image/*" multiple={multiple && !crop} className="sr-only" aria-label={label} disabled={disabled || busy}
          onChange={async (e) => {
            const files = [...(e.currentTarget.files ?? [])];
            e.currentTarget.value = "";
            if (!files.length) return;
            if (crop) { setCropping(files[0]); return; }
            setBusy(true);
            try { for (const f of files) await onPicked(await shrink(f, max)); }
            catch (err) { alert(err instanceof Error ? err.message : "Gambar tidak bisa diproses."); }
            finally { setBusy(false); }
          }} />
      </label>
      {cropping && crop && (
        <CircleCropDialog file={cropping} size={crop} onCancel={() => setCropping(null)}
          onDone={async (blob) => {
            setCropping(null); setBusy(true);
            try { await onPicked(blob); }
            catch (err) { alert(err instanceof Error ? err.message : "Gambar tidak bisa diproses."); }
            finally { setBusy(false); }
          }} />
      )}
    </>
  );
}

export const photoSrc = (siteId: string, q: string) => `/api/site/${siteId}/photo?${q}`;

export function Thumbs({ siteId, list, canEdit, big = false, small = false, rename, remove }: {
  siteId: string; list: SitePhotoRow[]; canEdit: boolean; big?: boolean; small?: boolean;
  rename?: (p: SitePhotoRow) => void; remove?: (p: SitePhotoRow) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (!list.length) return null;
  const grid = big ? "grid-cols-1 sm:grid-cols-2" : small ? "grid-cols-4 sm:grid-cols-6" : "grid-cols-3 sm:grid-cols-5 lg:grid-cols-6";
  return (
    <>
      <ul className={`grid gap-3 ${grid}`}>
        {list.map((p, i) => (
          <li key={p.id} className="group relative min-w-0" data-site-photo={p.kind}>
            <button type="button" onClick={() => setOpen(i)} className="block w-full cursor-zoom-in"
              aria-label={`Perbesar ${p.caption ?? (p.kind === "floor_plan" ? "denah" : "foto")}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route */}
              <img src={photoSrc(siteId, `photo=${p.id}`)} alt={p.caption ?? (p.kind === "floor_plan" ? "Denah" : "Foto")} loading="lazy"
                className={`w-full rounded-xl border border-line bg-canvas ${big ? "max-h-96 object-contain" : "aspect-square object-cover"}`} />
            </button>
            {(p.caption || (canEdit && rename && remove)) && (
              <div className="mt-1 flex items-center gap-1 text-xs">
                <span className="text-ink-2 truncate flex-1">{p.caption}</span>
                {canEdit && rename && remove && (
                  <>
                    <button type="button" onClick={() => rename(p)} className="text-ink-3 hover:text-ink" aria-label="Ubah keterangan">
                      <span className="material-symbols-outlined text-sm" aria-hidden>edit</span>
                    </button>
                    <button type="button" onClick={() => remove(p)} className="text-ink-3 hover:text-red-700" aria-label="Hapus">
                      <span className="material-symbols-outlined text-sm" aria-hidden>delete</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {open !== null && <PhotoLightbox siteId={siteId} list={list} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * A photo enlarged in a modal instead of a new tab (owner, 9 Dec 2026):
 * fitted to the screen first; a click (or Z) shows it at full size, to be
 * scrolled, for reading a floor plan's labels. Arrows step through the list,
 * Escape or the backdrop closes it.
 */
export function PhotoLightbox({ siteId, list, start, onClose }: {
  siteId: string; list: SitePhotoRow[]; start: number; onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const p = list[index];
  const many = list.length > 1;
  const go = useCallback((d: number) => { setZoomed(false); setIndex((i) => (i + d + list.length) % list.length); }, [list.length]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && many) go(-1);
      else if (e.key === "ArrowRight" && many) go(1);
      else if (e.key === "z" || e.key === "Z") setZoomed((z) => !z);
    }
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose, go, many]);

  const label = p.caption ?? (p.kind === "floor_plan" ? "Denah" : "Foto");
  const iconBtn = "w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center";
  return (
    <div className="fixed inset-0 z-[100] bg-black/90 flex flex-col" role="dialog" aria-modal="true" aria-label={label}
      onClick={onClose} data-photo-lightbox>
      <div className="flex items-center gap-3 px-4 py-3 text-white/80 text-sm" onClick={(e) => e.stopPropagation()}>
        <span className="truncate flex-1">{label}{many && ` · ${index + 1} / ${list.length}`}</span>
        <button type="button" className={iconBtn} onClick={() => setZoomed((z) => !z)}
          aria-label={zoomed ? "Sesuaikan ke layar" : "Ukuran penuh"} title={zoomed ? "Sesuaikan ke layar" : "Ukuran penuh"}>
          <span className="material-symbols-outlined" aria-hidden>{zoomed ? "zoom_out" : "zoom_in"}</span>
        </button>
        <button type="button" className={iconBtn} onClick={onClose} aria-label="Tutup" autoFocus>
          <span className="material-symbols-outlined" aria-hidden>close</span>
        </button>
      </div>
      <div className={`relative flex-1 min-h-0 ${zoomed ? "overflow-auto" : "flex items-center justify-center px-4 pb-4 sm:px-16"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route */}
        <img key={p.id} src={photoSrc(siteId, `photo=${p.id}`)} alt={label}
          onClick={(e) => { e.stopPropagation(); setZoomed((z) => !z); }}
          className={zoomed
            ? "max-w-none mx-auto cursor-zoom-out bg-white"
            : "max-w-full max-h-full object-contain rounded-lg bg-white cursor-zoom-in"}
          data-lightbox-image />
      </div>
      {many && !zoomed && (
        <>
          <button type="button" className={`${iconBtn} absolute left-3 top-1/2 -translate-y-1/2`} aria-label="Sebelumnya"
            onClick={(e) => { e.stopPropagation(); go(-1); }}>
            <span className="material-symbols-outlined" aria-hidden>chevron_left</span>
          </button>
          <button type="button" className={`${iconBtn} absolute right-3 top-1/2 -translate-y-1/2`} aria-label="Berikutnya"
            onClick={(e) => { e.stopPropagation(); go(1); }}>
            <span className="material-symbols-outlined" aria-hidden>chevron_right</span>
          </button>
        </>
      )}
    </div>
  );
}

/** Upload one queued or picked photo to a unit or a site facility. */
export async function uploadPhoto(
  siteId: string, kind: PhotoKind, target: { unit_id?: string; amenity_id?: string }, blob: Blob, caption?: string,
) {
  const fd = new FormData();
  fd.set("kind", kind);
  if (target.unit_id) fd.set("unit_id", target.unit_id);
  if (target.amenity_id) fd.set("amenity_id", target.amenity_id);
  if (caption) fd.set("caption", caption);
  fd.set("photo", blob, "foto.jpg");
  return addSitePhoto(siteId, fd);
}

/** A picked photo not yet sent: its target does not exist yet (a new unit, a facility not yet saved). */
export interface QueuedPhoto { key: string; blob: Blob }

function QueuedThumb({ photo, onRemove }: { photo: QueuedPhoto; onRemove: () => void }) {
  const url = useMemo(() => URL.createObjectURL(photo.blob), [photo.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <li className="relative min-w-0" data-queued-photo>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob: URL) */}
      <img src={url} alt="Foto baru, belum disimpan" className="w-full aspect-square object-cover rounded-xl border border-dashed border-brand-light" />
      <button type="button" onClick={onRemove} aria-label="Batalkan foto ini"
        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/95 shadow-sm text-ink-2 hover:text-red-700 flex items-center justify-center">
        <span className="material-symbols-outlined text-sm" aria-hidden>close</span>
      </button>
    </li>
  );
}

/**
 * The photo block inside a unit or facility form.
 *
 *  - The target exists (`target` given): a picked photo is sent at once,
 *    the list refreshes through `onChanged`; saved photos can be captioned
 *    and deleted.
 *  - The target does not exist yet (`queue` given): picked photos are kept
 *    in the browser and shown as previews; the form sends them after it has
 *    created the unit or saved the facility.
 */
export function PhotoField({
  siteId, kind, target, photos, queue, onQueue, onChanged, label = "Foto",
}: {
  siteId: string;
  kind: "unit" | "amenity";
  target?: { unit_id?: string; amenity_id?: string };
  photos: SitePhotoRow[];
  queue?: QueuedPhoto[];
  onQueue?: (q: QueuedPhoto[]) => void;
  onChanged?: () => void;
  label?: string;
}) {
  const [error, setError] = useState("");
  const count = photos.length + (queue?.length ?? 0);
  const full = count >= MAX_PHOTOS_PER_TARGET;

  async function picked(blob: Blob) {
    setError("");
    if (target) {
      const res = await uploadPhoto(siteId, kind, target, blob);
      if ("error" in res && res.error) { setError(res.error); return; }
      onChanged?.();
    } else if (onQueue) {
      onQueue([...(queue ?? []), { key: `${Date.now()}-${Math.random()}`, blob }]);
    }
  }

  async function remove(p: SitePhotoRow) {
    if (!confirm("Hapus foto ini?")) return;
    const res = await deleteSitePhoto(siteId, p.id);
    if ("error" in res && res.error) { setError(res.error); return; }
    onChanged?.();
  }

  async function rename(p: SitePhotoRow) {
    const c = prompt("Keterangan:", p.caption ?? "");
    if (c === null) return;
    const res = await updateSitePhoto(siteId, p.id, c);
    if ("error" in res && res.error) { setError(res.error); return; }
    onChanged?.();
  }

  return (
    <div data-photo-field={kind}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-medium text-ink">
          {label} <span className="font-normal text-ink-3">· {count}/{MAX_PHOTOS_PER_TARGET}</span>
        </span>
        <Pick label="Tambah foto" max={1400} multiple disabled={full} onPicked={picked} />
      </div>
      {error && <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 mb-2">{error}</p>}
      {count === 0 && <p className="text-xs text-ink-3">Belum ada foto.</p>}
      <Thumbs siteId={siteId} list={photos} canEdit small rename={rename} remove={remove} />
      {!!queue?.length && (
        <>
          <ul className="grid gap-3 grid-cols-4 sm:grid-cols-6 mt-2">
            {queue.map((q) => (
              <QueuedThumb key={q.key} photo={q} onRemove={() => onQueue?.(queue.filter((x) => x.key !== q.key))} />
            ))}
          </ul>
          <p className="text-[11px] text-ink-3 mt-1">Foto bergaris putus-putus diunggah saat disimpan.</p>
        </>
      )}
    </div>
  );
}

/** Send a queue to its now-existing target; returns the first error, if any. */
export async function flushQueue(
  siteId: string, kind: "unit" | "amenity", target: { unit_id?: string; amenity_id?: string }, queue: QueuedPhoto[],
): Promise<string | null> {
  for (const q of queue) {
    const res = await uploadPhoto(siteId, kind, target, q.blob);
    if ("error" in res && res.error) return res.error;
  }
  return null;
}
