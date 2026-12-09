"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addSitePhoto, deleteSitePhoto, setSiteBrandImage, updateSitePhoto,
  type BrandImage, type SitePhotoRow, type SitePhotos,
} from "@/lib/actions/site-photo-actions";
import { Pick, Thumbs, smallBtn } from "@/components/site-photos/PhotoParts";

const BRAND_NAME: Record<BrandImage, string> = { logo: "Logo", header: "Foto header", hero: "Foto utama" };

/** The size each slot expects, shown under it (owner, 9 Dec 2026). Matches the `max` each Pick shrinks to. */
function SizeHint({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1 text-xs text-ink-3 mt-1.5" data-size-hint>
      <span className="material-symbols-outlined text-sm leading-4" aria-hidden>straighten</span>
      <span>{children}</span>
    </p>
  );
}

/**
 * Back office → Foto & Denah (owner, 7 Dec 2026): the site's logo, header
 * photo, hero picture and floor plans, all site.settings (the page requires
 * it; the actions check again). Unit and facility photos are added in their
 * own forms in Facilities.
 */
export function SitePhotosManager({ siteId, photos }: {
  siteId: string;
  photos: SitePhotos;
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

  async function addPlan(blob: Blob, caption?: string) {
    const fd = new FormData();
    fd.set("kind", "floor_plan");
    if (caption) fd.set("caption", caption);
    fd.set("photo", blob, "denah.jpg");
    done(await addSitePhoto(siteId, fd), "Denah ditambahkan.");
  }

  async function remove(p: SitePhotoRow) {
    if (!confirm("Hapus denah ini?")) return;
    done(await deleteSitePhoto(siteId, p.id), "Dihapus.");
  }

  async function rename(p: SitePhotoRow) {
    const c = prompt("Keterangan:", p.caption ?? "");
    if (c === null) return;
    done(await updateSitePhoto(siteId, p.id, c), "Keterangan disimpan.");
  }

  const planCaption = useRef<HTMLInputElement>(null);
  const floorPlans = photos.photos.filter((p) => p.kind === "floor_plan");

  return (
    <section className="space-y-6" data-panel="site-photos">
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
            <div className="w-28 h-28 rounded-full border border-line bg-canvas flex items-center justify-center overflow-hidden" data-logo-slot>
              {photos.logo
                // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                ? <img src={src(`brand=logo&v=${photos.logo}`)} alt="Logo site" className="w-full h-full object-contain bg-white" data-brand-image="logo" />
                : <span className="material-symbols-outlined text-4xl text-ink-3" aria-hidden>storefront</span>}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <Pick label={photos.logo ? "Ganti logo" : "Unggah logo"} max={512} crop={512} onPicked={(b) => brand("logo", b)} />
              {photos.logo && <button type="button" className={smallBtn} onClick={() => confirm("Hapus logo?") && brand("logo", null)}>Hapus</button>}
            </div>
            <SizeHint>Persegi 1:1, minimal <b className="font-semibold text-ink-2">512 × 512 px</b>. Posisinya bisa diatur saat mengunggah.</SizeHint>
          </div>
          <div>
            <div className="w-full aspect-[3/1] rounded-2xl border border-line bg-canvas flex items-center justify-center overflow-hidden">
              {photos.header
                // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                ? <img src={src(`brand=header&v=${photos.header}`)} alt="Foto header site" className="w-full h-full object-cover" data-brand-image="header" />
                : <span className="text-xs text-ink-3">Belum ada foto header</span>}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <Pick label={photos.header ? "Ganti foto header" : "Unggah foto header"} max={1600} onPicked={(b) => brand("header", b)} />
              {photos.header && <button type="button" className={smallBtn} onClick={() => confirm("Hapus foto header?") && brand("header", null)}>Hapus</button>}
            </div>
            <SizeHint>
              Lanskap 3:1, ideal <b className="font-semibold text-ink-2">1600 × 533 px</b>. Di layar lebar bagian atas dan bawah
              terpotong, jadi letakkan objek penting di tengah.
            </SizeHint>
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
          <div className="flex flex-wrap gap-1.5 mt-2">
            <Pick label={photos.hero ? "Ganti foto utama" : "Unggah foto utama"} max={1920} onPicked={(b) => brand("hero", b)} />
            {photos.hero && <button type="button" className={smallBtn} onClick={() => confirm("Hapus foto utama?") && brand("hero", null)}>Hapus</button>}
          </div>
          <SizeHint>Lanskap 16:9, ideal <b className="font-semibold text-ink-2">1920 × 1080 px</b>. Tepinya bisa terpotong sedikit di halaman site.</SizeHint>
        </div>
      </div>

      {/* Floor plans */}
      <div className="bg-white border border-line rounded-2xl shadow-card p-5" data-panel="floor-plans">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-ink">Denah ruangan ({floorPlans.length})</h3>
            <p className="text-xs text-ink-3">Gambar denah per lantai atau area. Klik untuk melihat ukuran penuh.</p>
            <SizeHint>Orientasi bebas, sisi terpanjang sekitar <b className="font-semibold text-ink-2">1800 px</b> supaya tulisan di denah tetap terbaca.</SizeHint>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={planCaption} maxLength={200} placeholder="Keterangan, mis. Lantai 1" aria-label="Keterangan denah"
              className="h-8 rounded-lg border border-line-strong bg-white px-3 text-xs" />
            <Pick label="Tambah denah" max={1800} onPicked={async (b) => {
              await addPlan(b, planCaption.current?.value.trim() || undefined);
              if (planCaption.current) planCaption.current.value = "";
            }} />
          </div>
        </div>
        {floorPlans.length
          ? <Thumbs siteId={siteId} list={floorPlans} canEdit big rename={rename} remove={remove} />
          : <p className="text-sm text-ink-3">Belum ada denah.</p>}
      </div>
    </section>
  );
}
