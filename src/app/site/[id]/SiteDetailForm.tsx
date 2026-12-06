"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateSite } from "@/lib/actions/coworking-actions";
import { SITE_STATUSES, SITE_TYPE_GROUPS, siteStatusLabel, siteTypeLabel } from "@/lib/coworking/taxonomy";
import { PAYMENT_METHODS, paymentMethodLabel } from "@/lib/coworking/payment-methods";

interface Site {
  id: string;
  name: string;
  status: string;
  site_type: string;
  area: string | null;
  address: string | null;
  google_maps_url: string | null;
  owner_id: string | null;
  opening_time: string | null;
  closing_time: string | null;
  notes: string | null;
  /** Accepted payment methods (20261205090000). */
  payment_methods?: string[] | null;
  /** Email, social media accounts and contacts (20261210090000). */
  email?: string | null;
  social_media?: string | null;
  contact?: string | null;
  /** Shown on the public directory /search-site (20261214090000). */
  listed_publicly?: boolean;
}

export function SiteDetailForm({
  site, owners, canEdit,
}: {
  site: Site;
  /** Null unless the viewer is a superadmin: only they assign a site's owner. */
  owners: { id: string; name: string }[] | null;
  /** site.settings on this site. Without it there is no Ubah button. */
  canEdit: boolean;
}) {
  const router = useRouter();
  // Shown as data first; the form opens only on Ubah, like Unit and Fasilitas.
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setSaved(false);

    const fd = new FormData(e.currentTarget);
    fd.set("id", site.id);
    const res = await updateSite(fd);

    if (res?.error) { setError(res.error); return; }
    setSaved(true);
    setEditing(false);
    startTransition(() => router.refresh());
  }

  // <input type="time"> wants HH:MM; Postgres hands back HH:MM:SS.
  const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

  const ownerName = owners?.find((o) => o.id === site.owner_id)?.name ?? null;
  const hours =
    site.opening_time && site.closing_time
      ? `${hhmm(site.opening_time)} – ${hhmm(site.closing_time)}`
      : !site.opening_time && !site.closing_time
        ? "Buka 24 jam"
        : hhmm(site.opening_time) || hhmm(site.closing_time);

  if (!editing) {
    return (
      <section className="bg-white border border-line rounded-2xl p-6 mb-10 shadow-card">
        <div className="flex items-start justify-between gap-4 mb-5">
          <h2 className="text-lg font-semibold text-ink">Detail site</h2>
          {canEdit && (
            <button
              type="button"
              onClick={() => { setEditing(true); setSaved(false); setError(""); }}
              className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap"
            >
              Ubah
            </button>
          )}
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          <Item label="Nama" className="sm:col-span-2">{site.name}</Item>
          <Item label="Tipe">{siteTypeLabel(site.site_type)}</Item>
          <Item label="Area">{site.area}</Item>
          <Item label="Status">{siteStatusLabel(site.status)}</Item>
          {owners && <Item label="Pemilik">{ownerName ?? "Belum ditentukan"}</Item>}
          <Item label="Alamat" className="sm:col-span-2">{site.address}</Item>
          <Item label="Google Maps">
            {site.google_maps_url && (
              <a
                href={site.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-ink hover:underline break-all"
              >
                Buka peta
              </a>
            )}
          </Item>
          <Item label="Jam operasional">{hours}</Item>
          <Item label="Email">
            {site.email && <a href={`mailto:${site.email}`} className="text-brand-ink hover:underline break-all">{site.email}</a>}
          </Item>
          <Item label="Akun media sosial" className="sm:col-span-2">
            {site.social_media && <span className="whitespace-pre-line" data-site-social>{site.social_media}</span>}
          </Item>
          <Item label="Kontak" className="sm:col-span-2">
            {site.contact && <span className="whitespace-pre-line" data-site-contact>{site.contact}</span>}
          </Item>
          <Item label="Metode bayar diterima" className="sm:col-span-2">
            {(site.payment_methods ?? []).map(paymentMethodLabel).join(", ")}
          </Item>
          <Item label="Direktori publik" className="sm:col-span-2">
            <span data-site-listed>
              {site.listed_publicly
                ? <>Tampil di <a href="/search-site" className="text-brand-ink hover:underline">/search-site</a></>
                : "Tidak tampil"}
            </span>
          </Item>
          <Item label="Catatan" className="sm:col-span-2">
            {site.notes && <span className="whitespace-pre-line">{site.notes}</span>}
          </Item>
        </dl>

        {saved && (
          <p className="mt-5 text-sm text-success-ink bg-success-soft border border-success-line rounded px-3 py-2">
            Tersimpan.
          </p>
        )}
      </section>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="bg-white border border-line rounded-2xl p-6 mb-10 shadow-card"
    >
      <h2 className="text-lg font-semibold text-ink mb-5">Ubah detail site</h2>

      <fieldset disabled={isPending} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Nama" className="sm:col-span-2">
          <input name="name" required defaultValue={site.name} className={inputCls} />
        </Field>

        <Field label="Tipe">
          <select name="site_type" defaultValue={site.site_type} className={inputCls}>
            {SITE_TYPE_GROUPS.map((g) => (
              <optgroup key={g.group} label={g.label}>
                {g.types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>

        <Field label="Area">
          <input name="area" defaultValue={site.area ?? ""} className={inputCls} />
        </Field>

        <Field label="Status">
          <select name="status" defaultValue={site.status} className={inputCls}>
            {SITE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </Field>

        <Field label="Alamat" className="sm:col-span-2">
          <input name="address" defaultValue={site.address ?? ""} className={inputCls} />
        </Field>

        {owners && (
          <Field label="Pemilik">
            <select name="owner_id" defaultValue={site.owner_id ?? ""} className={inputCls}>
              <option value="">— belum ditentukan —</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Google Maps">
          <input name="google_maps_url" defaultValue={site.google_maps_url ?? ""} className={inputCls} />
        </Field>

        <Field label="Jam buka" hint="Kosongkan keduanya kalau buka 24 jam">
          <input type="time" name="opening_time" defaultValue={hhmm(site.opening_time)} className={inputCls} />
        </Field>

        <Field label="Jam tutup">
          <input type="time" name="closing_time" defaultValue={hhmm(site.closing_time)} className={inputCls} />
        </Field>

        <Field label="Email">
          <input type="email" name="email" maxLength={254} defaultValue={site.email ?? ""} placeholder="halo@site.co" className={inputCls} />
        </Field>

        <Field label="Akun media sosial" className="sm:col-span-2" hint="Satu akun per baris, mis. Instagram @cocolokalima">
          <textarea name="social_media" rows={3} maxLength={2000} defaultValue={site.social_media ?? ""} className={inputCls} />
        </Field>

        <Field label="Kontak" className="sm:col-span-2" hint="Nama, nomor telepon, jam bisa dihubungi — bebas, satu per baris">
          <textarea name="contact" rows={3} maxLength={2000} defaultValue={site.contact ?? ""} className={inputCls} />
        </Field>

        <div className="sm:col-span-2">
          <input type="hidden" name="payment_methods_present" value="1" />
          <span className="block text-sm font-medium text-ink mb-1">Metode bayar diterima</span>
          <div className="flex flex-wrap gap-x-5 gap-y-2" data-payment-methods>
            {PAYMENT_METHODS.map((m) => (
              <label key={m.value} className="inline-flex items-center gap-2 text-sm text-ink-2">
                <input type="checkbox" name="payment_methods" value={m.value}
                  defaultChecked={(site.payment_methods ?? []).includes(m.value)} />
                {m.label}
              </label>
            ))}
          </div>
          <span className="block text-xs text-ink-3 mt-1">Pilihan yang muncul saat mencatat pembayaran. Semua tetap dibukukan ke akun kas.</span>
        </div>

        <div className="sm:col-span-2">
          <input type="hidden" name="listed_publicly_present" value="1" />
          <label className="inline-flex items-start gap-2 text-sm text-ink-2">
            <input type="checkbox" name="listed_publicly" value="1" defaultChecked={!!site.listed_publicly} className="mt-0.5" />
            <span>
              <span className="font-medium text-ink">Tampilkan di direktori publik</span> (<code>/search-site</code>)
              <span className="block text-xs text-ink-3 mt-0.5">
                Nama, tipe, area, alamat, jam operasional, peraturan, dan formulir pendaftaran yang sedang dibuka.
                Bisa dilihat siapa saja tanpa login.
              </span>
            </span>
          </label>
        </div>

        <Field label="Catatan" className="sm:col-span-2">
          <textarea name="notes" rows={2} defaultValue={site.notes ?? ""} className={inputCls} />
        </Field>
      </fieldset>

      {error && (
        <p className="mt-4 text-sm text-[#8c3a2c] bg-[#fbeeec] border border-[#e2b3ab] rounded px-3 py-2">
          {error}
        </p>
      )}
      <div className="flex gap-3 mt-6">
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60"
        >
          {isPending ? "Menyimpan…" : "Simpan perubahan"}
        </button>
        <button
          type="button"
          onClick={() => { setEditing(false); setError(""); }}
          className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas"
        >
          Batal
        </button>
      </div>
    </form>
  );
}

function Item({
  label, className = "", children,
}: {
  label: string; className?: string; children: React.ReactNode;
}) {
  // Empty values read as a dash, so an unfilled field is visible as unfilled.
  const empty = children === null || children === undefined || children === "" || children === false;
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-xs font-semibold text-ink-3">{label}</dt>
      <dd className="mt-1 text-sm text-ink break-words">{empty ? <span className="text-ink-3">—</span> : children}</dd>
    </div>
  );
}

const inputCls =
  "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";

function Field({
  label, hint, className = "", children,
}: {
  label: string; hint?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium text-ink mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}
