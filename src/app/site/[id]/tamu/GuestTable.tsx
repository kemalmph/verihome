"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { flow } from "@/components/checkout/styles";
import { GuestFields } from "@/components/forms/GuestFields";
import { convertGuestToMember, createGuest, updateGuest, type SiteGuest } from "@/lib/actions/guest-actions";
import { setGuestForm } from "@/lib/actions/guest-form-actions";

const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";
const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
    .format(new Date(iso));

/** "Tambah tamu": a guest added by hand at the desk (owner, 11 Dec 2026). Opens at once with ?tambah=1. */
export function AddGuestForm({ siteId, defaultOpen = false }: { siteId: string; defaultOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, start] = useTransition();

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setError("");
    start(async () => {
      const res = await createGuest(siteId, fd);
      if (!("success" in res)) { setError(res.error); return; }
      setDone(`${fd.get("full_name")} ditambahkan ke daftar tamu.`);
      form.reset();
      setOpen(false);
      router.refresh();
    });
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setOpen(true); setDone(""); }} data-add-guest
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong">
          <span aria-hidden className="material-symbols-outlined text-base">person_add</span>
          Tambah tamu
        </button>
        {done && <span className="text-sm text-ink-2" data-add-guest-done>{done}</span>}
      </div>
    );
  }
  return (
    <form onSubmit={save} className="bg-white border border-line rounded-2xl shadow-card p-5 md:p-6 max-w-3xl" data-add-guest-form>
      <h2 className="text-lg font-bold text-ink mb-1">Tambah tamu</h2>
      <p className="text-sm text-ink-3 mb-4">Nama lengkap dan email wajib. Email yang sudah ada di daftar tidak bisa dipakai dua kali.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <GuestFields inputCls={flow.field} labelCls={flow.label} />
        <label className="block sm:col-span-2">
          <span className={flow.label}>Catatan (opsional)</span>
          <textarea name="notes" rows={2} className={flow.textarea} />
        </label>
      </div>
      {error && <p className={`${flow.error} mt-4`}>{error}</p>}
      <div className="flex gap-3 mt-5">
        <button type="submit" disabled={pending}
          className="px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong disabled:opacity-60">
          {pending ? "Menyimpan…" : "Simpan tamu"}
        </button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }}
          className="px-4 py-2 rounded-full border border-line-strong text-sm text-ink-2 hover:bg-canvas">Batal</button>
      </div>
    </form>
  );
}

/**
 * The site's QR guest form (20261227090000): the code, the link, open/close,
 * a new link, and the printable poster. Rendered on the server's QR SVG.
 */
export function GuestFormPanel({
  siteId, siteSlug, url, svg, open, canEdit,
}: { siteId: string; siteSlug: string; url: string | null; svg: string | null; open: boolean; canEdit: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const act = (a: "open" | "close" | "rotate") => {
    if (a === "rotate" && !confirm("Buat tautan baru? Tautan dan kode QR lama (termasuk yang sudah dicetak) tidak berlaku lagi.")) return;
    setError("");
    start(async () => {
      const res = await setGuestForm(siteId, a);
      if (!("success" in res)) { setError(res.error); return; }
      router.refresh();
    });
  };

  return (
    <section id="qr" className="bg-white border border-line rounded-2xl shadow-card p-5 md:p-6 scroll-mt-24" data-guest-form-panel>
      <div className="flex flex-col md:flex-row gap-5">
        {url && svg && (
          <div className="w-40 h-40 shrink-0 rounded-2xl border-2 border-ink p-2 bg-white self-center md:self-start" data-guest-qr
            role="img" aria-label={`Kode QR ke ${url}`}
            dangerouslySetInnerHTML={{ __html: svg.replace("<svg", '<svg width="100%" height="100%"') }} />
        )}
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-bold text-ink">
            Formulir tamu lewat QR{" "}
            {url && (
              <span className={`ml-1 align-middle inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${open ? "bg-brand-soft text-brand-ink" : "bg-canvas text-ink-3"}`} data-guest-form-state>
                {open ? "Dibuka" : "Ditutup"}
              </span>
            )}
          </h2>
          <p className="text-sm text-ink-2 mt-1">
            Tamu memindai kode ini dengan ponselnya dan mengisi datanya sendiri: nama lengkap dan email wajib, sisanya opsional.
            Datanya langsung masuk ke daftar di bawah; email yang sudah ada hanya melengkapi yang masih kosong.
          </p>
          {url ? (
            <p className="mt-3 text-sm font-semibold text-ink break-all" data-guest-form-url>{url}</p>
          ) : (
            <p className="mt-3 text-sm text-ink-3">Belum dibuat.</p>
          )}
          <div className="flex flex-wrap gap-2 mt-3">
            {canEdit && !url && (
              <button type="button" className={smallBtn} onClick={() => act("open")} disabled={pending} data-guest-form-create>Buat formulir & kode QR</button>
            )}
            {url && (
              <>
                <button type="button" className={smallBtn} data-guest-form-copy onClick={async () => {
                  try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* the link is shown */ }
                }}>{copied ? "Tersalin" : "Salin tautan"}</button>
                <a href={url} target="_blank" rel="noopener noreferrer" className={smallBtn} data-guest-form-view>Lihat formulir</a>
                <Link href={`/site/${siteSlug}/tamu/qr`} className={smallBtn} data-guest-form-poster>Cetak poster QR</Link>
                {canEdit && (open
                  ? <button type="button" className={smallBtn} onClick={() => act("close")} disabled={pending} data-guest-form-close>Tutup formulir</button>
                  : <button type="button" className={smallBtn} onClick={() => act("open")} disabled={pending} data-guest-form-open>Buka formulir</button>)}
                {canEdit && <button type="button" className={smallBtn} onClick={() => act("rotate")} disabled={pending}>Ganti tautan</button>}
              </>
            )}
          </div>
          {error && <p className={`${flow.error} mt-3`}>{error}</p>}
        </div>
      </div>
    </section>
  );
}

export function GuestTable({
  siteId, siteSlug, guests, canConvert, canEdit,
}: { siteId: string; siteSlug: string; guests: SiteGuest[]; canConvert: boolean; canEdit: boolean }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return guests;
    return guests.filter((g) =>
      [g.full_name, g.nickname, g.company, g.profession, g.email, g.phone, g.social_media]
        .some((v) => (v ?? "").toLowerCase().includes(k)));
  }, [q, guests]);

  if (guests.length === 0) {
    return (
      <section className="bg-white border border-line rounded-2xl shadow-card p-6 text-sm text-ink-3" data-guest-empty>
        Belum ada tamu. Tamu tercatat saat ditambahkan di sini, saat mengisi formulir QR, atau saat booking ruang rapat
        atau studio dibuat untuk orang yang bukan member di <Link href={`/site/${siteSlug}/front-office#booking`} className="underline">Front office</Link>.
      </section>
    );
  }

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden">
      <div className="px-5 py-3 border-b border-line">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, perusahaan, jabatan, email, telepon…"
          className={`${flow.field} h-10 max-w-md`} aria-label="Cari tamu" />
      </div>
      <ul className="divide-y divide-line" data-guest-list>
        {shown.map((g) => <GuestRow key={g.id} siteId={siteId} siteSlug={siteSlug} g={g} canConvert={canConvert} canEdit={canEdit} />)}
        {shown.length === 0 && <li className="px-5 py-4 text-sm text-ink-3">Tidak ada tamu yang cocok.</li>}
      </ul>
    </section>
  );
}

function GuestRow({ siteId, siteSlug, g, canConvert, canEdit }: { siteId: string; siteSlug: string; g: SiteGuest; canConvert: boolean; canEdit: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError("");
    start(async () => {
      const res = await updateGuest(siteId, g.id, fd);
      if (!("success" in res)) { setError(res.error); return; }
      setEditing(false);
      router.refresh();
    });
  }

  function convert() {
    if (!confirm(`Daftarkan ${g.full_name} sebagai member site ini? Akun Cosystem dibuat dengan email ${g.email} bila belum ada. Pendaftaran member gratis.`)) return;
    setError("");
    start(async () => {
      const res = await convertGuestToMember(siteId, g.id);
      if (!("success" in res)) { setError(res.error); return; }
      setNote(res.note ?? "");
      router.refresh();
    });
  }

  return (
    <li className="px-5 py-4" data-guest={g.email}>
      <div className="flex flex-col md:flex-row md:items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-ink">
            {g.full_name}
            {g.nickname && <span className="font-normal text-ink-3"> ({g.nickname})</span>}
            {g.site_member_id && (
              <Link href={`/site/${siteSlug}/members/${g.site_member_id}`}
                className="ml-2 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink hover:underline"
                data-guest-member>
                Sudah member
              </Link>
            )}
          </div>
          <div className="text-sm text-ink-2 break-words">
            {[g.profession && g.company ? `${g.profession}, ${g.company}` : (g.profession ?? g.company), g.email, g.phone, g.social_media].filter(Boolean).join(" · ")}
          </div>
          {g.notes && <div className="text-xs text-ink-3 mt-1">{g.notes}</div>}
          {g.source === "form" && <div className="text-xs text-ink-3 mt-1" data-guest-source-form>Diisi sendiri lewat QR</div>}
        </div>
        <div className="text-sm text-ink-2 md:text-right shrink-0 tabular-nums" data-guest-visits={g.visits}>
          <div><span className="font-semibold text-ink">{g.visits}</span> kunjungan · {rupiah(g.spent)}</div>
          <div className="text-xs text-ink-3">{g.last_visit ? `Terakhir ${tgl(g.last_visit)}` : "Belum ada booking"}</div>
        </div>
        <div className="flex gap-2 shrink-0">
          {canEdit && (
            <button type="button" className={smallBtn} onClick={() => setEditing((v) => !v)} disabled={pending} data-guest-edit-toggle>
              {editing ? "Tutup" : "Ubah"}
            </button>
          )}
          {canConvert && !g.site_member_id && (
            <button type="button" className={smallBtn} onClick={convert} disabled={pending} data-guest-convert>
              Jadikan member
            </button>
          )}
        </div>
      </div>

      {editing && canEdit && (
        <form onSubmit={save} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl" data-guest-edit>
          <GuestFields inputCls={flow.field} labelCls={flow.label} values={g} />
          <label className="block sm:col-span-2">
            <span className={flow.label}>Catatan (opsional)</span>
            <textarea name="notes" rows={2} defaultValue={g.notes ?? ""} className={flow.textarea} />
          </label>
          <div className="sm:col-span-2">
            <button type="submit" disabled={pending}
              className="px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:bg-brand-strong disabled:opacity-60">
              {pending ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </form>
      )}
      {error && <p className={`${flow.error} mt-3`}>{error}</p>}
      {note && <p className="mt-3 text-sm text-ink-2">{note}</p>}
    </li>
  );
}
