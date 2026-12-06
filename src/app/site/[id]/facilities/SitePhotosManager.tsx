"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { compressPhoto } from "@/lib/client/compress-photo";
import {
  addSitePhoto, deleteSitePhoto, setSiteBrandImage, updateSitePhoto,
  type BrandImage, type PhotoKind, type SitePhotoRow, type SitePhotos,
} from "@/lib/actions/site-photo-actions";

const smallBtn =
  "inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-line-strong bg-white text-xs font-semibold text-ink-2 hover:bg-canvas " +
  "disabled:opacity-50 disabled:pointer-events-none cursor-pointer";

const BRAND_NAME: Record<BrandImage, string> = { logo: "Logo", header: "Foto header", hero: "Foto utama" };

/** Under the server's 900 KB cap, keeping as much detail as a floor plan needs. */
async function shrink(file: File, max: number): Promise<Blob> {
  let blob = await compressPhoto(file, max, 0.85);
  for (const [m, q] of [[max, 0.7], [Math.round(max * 0.75), 0.7], [Math.round(max * 0.5), 0.7]] as const) {
    if (blob.size <= 880 * 1024) break;
    blob = await compressPhoto(file, m, q);
  }
  return blob;
}

/** A file button that shrinks the chosen image and hands it on. */
function Pick({ label, max, disabled, onPicked }: {
  label: string; max: number; disabled?: boolean; onPicked: (b: Blob) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <label className={`${smallBtn} ${disabled || busy ? "opacity-50 pointer-events-none" : ""}`}>
      <span className="material-symbols-outlined text-sm" aria-hidden>add_photo_alternate</span>
      {busy ? "Mengunggah…" : label}
      <input type="file" accept="image/*" className="sr-only" aria-label={label} disabled={disabled || busy}
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!file) return;
          setBusy(true);
          try { await onPicked(await shrink(file, max)); }
          catch (err) { alert(err instanceof Error ? err.message : "Gambar tidak bisa diproses."); }
          finally { setBusy(false); }
        }} />
    </label>
  );
}

function Thumbs({ list, canEdit, big = false, src, rename, remove }: {
  list: SitePhotoRow[]; canEdit: boolean; big?: boolean;
  src: (q: string) => string; rename: (p: SitePhotoRow) => void; remove: (p: SitePhotoRow) => void;
}) {
  if (!list.length) return null;
  return (
    <ul className={`grid gap-3 ${big ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-3 sm:grid-cols-5 lg:grid-cols-6"}`}>
      {list.map((p) => (
        <li key={p.id} className="group relative" data-site-photo={p.kind}>
          <a href={src(`photo=${p.id}`)} target="_blank" rel="noreferrer" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route */}
            <img src={src(`photo=${p.id}`)} alt={p.caption ?? (p.kind === "floor_plan" ? "Denah" : "Foto")} loading="lazy"
              className={`w-full rounded-xl border border-line bg-canvas ${big ? "max-h-96 object-contain" : "aspect-square object-cover"}`} />
          </a>
          {(p.caption || canEdit) && (
            <div className="mt-1 flex items-center gap-1 text-xs">
              <span className="text-ink-2 truncate flex-1">{p.caption}</span>
              {canEdit && (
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
  );
}

/**
 * Site images (20261209090000, owner 6 Dec 2026): logo and header photo,
 * floor plans, and photos of each unit and each site facility. Shown to
 * anyone with site.view; each part is editable with its own permission
 * (logo, header, floor plans and facilities: site.settings; units:
 * site.units) — the actions check again.
 */
export function SitePhotosManager({ siteId, photos, units, amenities, canSettings, canUnits }: {
  siteId: string;
  photos: SitePhotos;
  units: { id: string; name: string }[];
  /** This site's facilities (site_amenities). */
  amenities: { id: string; label: string; icon: string | null }[];
  canSettings: boolean;
  canUnits: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, startTransition] = useTransition();
  const src = (q: string) => `/api/site/${siteId}/photo?${q}`;

  function done(res: { error?: string } | { success: true }, ok: string) {
    if ("error" in res && res.error) setMsg({ ok: false, text: res.error });
    else setMsg({ ok: true, text: ok });
    startTransition(() => router.refresh());
  }

  async function brand(which: BrandImage, blob: Blob | null) {
    const name = BRAND_NAME[which];
    const fd = new FormData();
    if (blob) fd.set("photo", blob, `${which}.jpg`); else fd.set("remove", "1");
    done(await setSiteBrandImage(siteId, which, fd), blob
      ? `${name} disimpan.`
      : `${name} dihapus.`);
  }

  async function add(kind: PhotoKind, blob: Blob, target: { unit_id?: string; amenity_id?: string }, caption?: string) {
    const fd = new FormData();
    fd.set("kind", kind);
    if (target.unit_id) fd.set("unit_id", target.unit_id);
    if (target.amenity_id) fd.set("amenity_id", target.amenity_id);
    if (caption) fd.set("caption", caption);
    fd.set("photo", blob, "foto.jpg");
    done(await addSitePhoto(siteId, fd), kind === "floor_plan" ? "Denah ditambahkan." : "Foto ditambahkan.");
  }

  async function remove(p: SitePhotoRow) {
    if (!confirm(p.kind === "floor_plan" ? "Hapus denah ini?" : "Hapus foto ini?")) return;
    done(await deleteSitePhoto(siteId, p.id), "Dihapus.");
  }

  async function rename(p: SitePhotoRow) {
    const c = prompt("Keterangan:", p.caption ?? "");
    if (c === null) return;
    done(await updateSitePhoto(siteId, p.id, c), "Keterangan disimpan.");
  }

  const of = (kind: PhotoKind, key: "unit_id" | "amenity_id" | null, id: string | null) =>
    photos.photos.filter((p) => p.kind === kind && (!key || p[key] === id));

  const planCaption = useRef<HTMLInputElement>(null);
  const floorPlans = of("floor_plan", null, null);

  return (
    <section className="mt-10 space-y-6" data-panel="site-photos">
      <h2 className="text-xl font-bold text-ink">Foto & denah</h2>
      {msg && (
        <p role={msg.ok ? "status" : "alert"}
          className={`text-sm border rounded-xl px-3 py-2 ${msg.ok ? "text-success-ink bg-success-soft border-success-line" : "text-red-700 bg-red-50 border-red-200"}`}>
          {msg.text}
        </p>
      )}

      {/* Logo, header and hero */}
      <div className="bg-white border border-line rounded-2xl shadow-card p-5" data-panel="site-brand">
        <h3 className="text-sm font-semibold text-ink mb-1">Logo, foto header & foto utama</h3>
        <p className="text-xs text-ink-3 mb-4">
          Tampil di halaman site dan di formulir pendaftaran member. Header: banner lebar. Foto utama (hero): wajah
          site, misalnya eksterior gedung.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-6 items-start">
          <div>
            <div className="w-28 h-28 rounded-2xl border border-line bg-canvas flex items-center justify-center overflow-hidden">
              {photos.logo
                // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                ? <img src={src(`brand=logo&v=${photos.logo}`)} alt="Logo site" className="w-full h-full object-contain" data-brand-image="logo" />
                : <span className="material-symbols-outlined text-4xl text-ink-3" aria-hidden>storefront</span>}
            </div>
            {canSettings && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                <Pick label={photos.logo ? "Ganti logo" : "Unggah logo"} max={512} onPicked={(b) => brand("logo", b)} />
                {photos.logo && <button type="button" className={smallBtn} onClick={() => confirm("Hapus logo?") && brand("logo", null)}>Hapus</button>}
              </div>
            )}
          </div>
          <div>
            <div className="w-full aspect-[3/1] rounded-2xl border border-line bg-canvas flex items-center justify-center overflow-hidden">
              {photos.header
                // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                ? <img src={src(`brand=header&v=${photos.header}`)} alt="Foto header site" className="w-full h-full object-cover" data-brand-image="header" />
                : <span className="text-xs text-ink-3">Belum ada foto header</span>}
            </div>
            {canSettings && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                <Pick label={photos.header ? "Ganti foto header" : "Unggah foto header"} max={1600} onPicked={(b) => brand("header", b)} />
                {photos.header && <button type="button" className={smallBtn} onClick={() => confirm("Hapus foto header?") && brand("header", null)}>Hapus</button>}
              </div>
            )}
          </div>
        </div>
        <div className="mt-6 max-w-xl" data-brand-slot="hero">
          <span className="block text-xs font-semibold text-ink-2 mb-1.5">Foto utama (hero)</span>
          <div className="w-full aspect-[16/9] rounded-2xl border border-line bg-canvas flex items-center justify-center overflow-hidden">
            {photos.hero
              // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
              ? <img src={src(`brand=hero&v=${photos.hero}`)} alt="Foto utama site" className="w-full h-full object-cover" data-brand-image="hero" />
              : <span className="text-xs text-ink-3">Belum ada foto utama — mis. foto eksterior gedung</span>}
          </div>
          {canSettings && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              <Pick label={photos.hero ? "Ganti foto utama" : "Unggah foto utama"} max={1920} onPicked={(b) => brand("hero", b)} />
              {photos.hero && <button type="button" className={smallBtn} onClick={() => confirm("Hapus foto utama?") && brand("hero", null)}>Hapus</button>}
            </div>
          )}
        </div>
      </div>

      {/* Floor plans */}
      <div className="bg-white border border-line rounded-2xl shadow-card p-5" data-panel="floor-plans">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-ink">Denah ruangan ({floorPlans.length})</h3>
            <p className="text-xs text-ink-3">Gambar denah per lantai atau area. Klik untuk melihat ukuran penuh.</p>
          </div>
          {canSettings && (
            <div className="flex flex-wrap items-center gap-2">
              <input ref={planCaption} maxLength={200} placeholder="Keterangan, mis. Lantai 1" aria-label="Keterangan denah"
                className="h-8 rounded-lg border border-line-strong bg-white px-3 text-xs" />
              <Pick label="Tambah denah" max={1800} onPicked={async (b) => {
                await add("floor_plan", b, {}, planCaption.current?.value.trim() || undefined);
                if (planCaption.current) planCaption.current.value = "";
              }} />
            </div>
          )}
        </div>
        {floorPlans.length
          ? <Thumbs list={floorPlans} canEdit={canSettings} big src={src} rename={rename} remove={remove} />
          : <p className="text-sm text-ink-3">Belum ada denah.</p>}
      </div>

      {/* Units */}
      <div className="bg-white border border-line rounded-2xl shadow-card p-5" data-panel="unit-photos">
        <h3 className="text-sm font-semibold text-ink mb-3">Foto unit</h3>
        {units.length === 0 && <p className="text-sm text-ink-3">Belum ada unit.</p>}
        <ul className="divide-y divide-line">
          {units.map((u) => {
            const list = of("unit", "unit_id", u.id);
            return (
              <li key={u.id} className="py-3" data-unit-photos={u.name}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-sm font-semibold text-ink">{u.name} <span className="font-normal text-ink-3">· {list.length} foto</span></span>
                  {canUnits && <Pick label="Tambah foto" max={1400} onPicked={(b) => add("unit", b, { unit_id: u.id })} />}
                </div>
                <Thumbs list={list} canEdit={canUnits} src={src} rename={rename} remove={remove} />
              </li>
            );
          })}
        </ul>
      </div>

      {/* Facilities */}
      <div className="bg-white border border-line rounded-2xl shadow-card p-5" data-panel="amenity-photos">
        <h3 className="text-sm font-semibold text-ink mb-1">Foto fasilitas</h3>
        <p className="text-xs text-ink-3 mb-3">Fasilitas gedung (amenity site). Mencabut fasilitas dari site ikut menghapus fotonya.</p>
        {amenities.length === 0 && <p className="text-sm text-ink-3">Belum ada fasilitas gedung. Pilih di bagian Amenity.</p>}
        <ul className="divide-y divide-line">
          {amenities.map((a) => {
            const list = of("amenity", "amenity_id", a.id);
            return (
              <li key={a.id} className="py-3" data-amenity-photos={a.label}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-sm font-semibold text-ink inline-flex items-center gap-1.5">
                    {a.icon && <span className="material-symbols-outlined text-base text-ink-3" aria-hidden>{a.icon}</span>}
                    {a.label} <span className="font-normal text-ink-3">· {list.length} foto</span>
                  </span>
                  {canSettings && <Pick label="Tambah foto" max={1400} onPicked={(b) => add("amenity", b, { amenity_id: a.id })} />}
                </div>
                <Thumbs list={list} canEdit={canSettings} src={src} rename={rename} remove={remove} />
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
