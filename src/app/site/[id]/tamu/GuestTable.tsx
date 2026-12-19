"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { flow } from "@/components/checkout/styles";
import { GuestFields } from "@/components/forms/GuestFields";
import { convertGuestToMember, createGuest, updateGuest, type SiteGuest } from "@/lib/actions/guest-actions";
import { setGuestForm, updateGuestForm } from "@/lib/actions/guest-form-actions";
import type { FormField } from "@/lib/coworking/member-forms";
import { GuestSignupCard } from "@/components/member-forms/GuestSignupCard";
import { QuestionsEditor, draftsToJson, previewFields, toDraft, type Draft } from "../members/SignupForms";
import { telegramShareUrl } from "@/lib/telegram/share";
import { pill } from "@/components/brand/styles";

const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50 disabled:pointer-events-none";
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
 * The site's QR guest form (20261227090000), on Registration form. Laid out
 * like a member form's row (owner, 12 Dec 2026: "samakan tombol-tombol"):
 * a header with "Buat formulir", then title, status and count, and the link
 * with Salin tautan · Buka · Kode QR · Bagikan ke Telegram. "Buat formulir"
 * and "Ubah" open the same builder as a member form (title, intro, status,
 * extra questions, live preview; 20261228090000), with "Ganti tautan" in it.
 */
export function GuestFormPanel({
  siteId, siteSlug, siteName, url, open, canEdit, total = 0, title = null, intro = null, fields = [],
}: {
  siteId: string; siteSlug: string; siteName: string; url: string | null; open: boolean; canEdit: boolean;
  /** Guests who came in through this form (site_guests.source = 'form'). */
  total?: number;
  /** The form's settings; a null title shows "Data tamu". */
  title?: string | null; intro?: string | null; fields?: FormField[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [, start] = useTransition();
  const done = (m: string) => { setEditing(false); setMsg(m); start(() => router.refresh()); };

  if (editing) {
    return (
      <div className="mb-6">
        <GuestFormBuilder siteId={siteId} siteName={siteName} exists={!!url} open={url ? open : true}
          title={title} intro={intro} fields={fields} onDone={done} />
      </div>
    );
  }

  return (
    <section id="qr" className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-6 scroll-mt-24" data-guest-form-panel>
      <div className="px-5 py-3 bg-canvas flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Formulir tamu ({url ? 1 : 0})</h2>
        {canEdit && !url && (
          <button type="button" className={pill.primarySm} onClick={() => { setMsg(""); setEditing(true); }} data-guest-form-create>
            Buat formulir
          </button>
        )}
      </div>
      {msg && <p role="status" className="mx-5 mt-3 text-sm text-success-ink bg-success-soft rounded-xl px-3 py-2">{msg}</p>}
      {!url ? (
        <p className="px-5 py-8 text-center text-sm text-ink-3 max-w-lg mx-auto">
          Belum ada formulir tamu. Buat satu, lalu pasang kode QR-nya di meja depan: tamu memindai dan mengisi datanya
          sendiri (nama lengkap dan email wajib), dan datanya langsung masuk ke daftar tamu.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          <li className="px-5 py-4" data-guest-form-row>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">{title || "Data tamu"}</span>
              {open
                ? <span className="text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-0.5 font-semibold" data-guest-form-state>Dibuka</span>
                : <span className="text-xs rounded-full bg-canvas text-ink-3 px-2.5 py-0.5 font-semibold border border-line" data-guest-form-state>Ditutup</span>}
              <span className="text-xs text-ink-3">{fields.length} pertanyaan tambahan · {total} tamu mengisi lewat formulir</span>
              {canEdit && (
                <button type="button" className={`${smallBtn} ml-auto`} onClick={() => { setMsg(""); setEditing(true); }} data-guest-form-edit>Ubah</button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <input readOnly value={url} aria-label="Tautan formulir tamu"
                className="flex-1 min-w-0 h-9 rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink-2" data-guest-form-url
                onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className={smallBtn} data-guest-form-copy onClick={async () => {
                try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link is shown */ }
              }}>{copied ? "Tersalin" : "Salin tautan"}</button>
              <a href={url} target="_blank" rel="noreferrer" className={smallBtn} data-guest-form-view>Buka</a>
              <Link href={`/site/${siteSlug}/tamu/qr`} className={smallBtn} data-guest-form-poster>Kode QR</Link>
              <a href={telegramShareUrl(url, `Isi data tamu ${siteName} di tautan ini.`)}
                target="_blank" rel="noreferrer" className={smallBtn} data-guest-form-telegram>Bagikan ke Telegram</a>
            </div>
          </li>
        </ul>
      )}
    </section>
  );
}

/**
 * The guest form's builder (20261228090000), shaped like a member form's:
 * title, intro, status, the standard fields named, extra questions, and a
 * live preview beside it. "Ganti tautan" is here too, once the form exists.
 */
function GuestFormBuilder({ siteId, siteName, exists, open, title, intro, fields: initial, onDone }: {
  siteId: string; siteName: string; exists: boolean; open: boolean;
  title: string | null; intro: string | null; fields: FormField[];
  onDone: (msg: string) => void;
}) {
  const [fields, setFields] = useState<Draft[]>(initial.map(toDraft));
  const [t, setT] = useState(title ?? "Data tamu");
  const [i, setI] = useState(intro ?? "");
  const [status, setStatus] = useState<"open" | "closed">(open ? "open" : "closed");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("fields", draftsToJson(fields));
    fd.set("status", status);
    setError(""); setBusy(true);
    const res = await updateGuestForm(siteId, fd);
    setBusy(false);
    if (!("success" in res)) { setError(res.error ?? "Gagal menyimpan."); return; }
    onDone(exists ? "Formulir tamu tersimpan." : "Formulir tamu dibuat. Pasang kode QR-nya di meja depan.");
  }

  async function rotate() {
    if (!confirm("Buat tautan baru? Tautan dan kode QR lama (termasuk yang sudah dicetak) tidak berlaku lagi.")) return;
    setError(""); setBusy(true);
    const res = await setGuestForm(siteId, "rotate");
    setBusy(false);
    if (!("success" in res)) { setError(res.error); return; }
    onDone("Tautan baru dibuat. Cetak ulang poster QR-nya.");
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] gap-6 items-start">
      <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card" data-guest-form-builder>
        <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">{exists ? "Ubah formulir tamu" : "Formulir tamu baru"}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block sm:col-span-2">
            <span className={flow.label}>Judul</span>
            <input name="title" required value={t} onChange={(e) => setT(e.target.value)} className={flow.field} />
          </label>
          <label className="block sm:col-span-2">
            <span className={flow.label}>Pengantar</span>
            <textarea name="intro" rows={2} value={i} onChange={(e) => setI(e.target.value)} className={flow.textarea}
              placeholder="Mis. Isi data Anda agar petugas bisa mencatat kunjungan dan booking Anda." />
          </label>
          <label className="block">
            <span className={flow.label}>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={flow.field} data-guest-form-status>
              <option value="open">Dibuka (bisa diisi)</option>
              <option value="closed">Ditutup</option>
            </select>
          </label>
        </div>

        <div className="mt-6">
          <p className="text-sm font-semibold text-ink">Data standar</p>
          <p className="text-xs text-ink-3">
            Selalu ada di formulir: nama lengkap dan email (wajib), nama panggilan, perusahaan, jabatan / skill, telepon,
            akun media sosial. Masuk ke daftar tamu.
          </p>
        </div>

        <QuestionsEditor fields={fields} setFields={setFields} />

        {error && <p role="alert" className={`${flow.error} mt-4`}>{error}</p>}
        <div className="flex flex-wrap gap-3 mt-6">
          <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : "Simpan formulir"}</button>
          <button type="button" onClick={() => onDone("")} className={smallBtn}>Batal</button>
          {exists && <button type="button" onClick={rotate} disabled={busy} className={`${smallBtn} ml-auto`} data-guest-form-rotate>Ganti tautan</button>}
        </div>
      </form>

      {/* Outside the builder's <form>: a form may not contain another. */}
      <aside className="xl:sticky xl:top-6 rounded-3xl border border-line bg-cream-2 p-4" aria-label="Pratinjau formulir tamu" data-guest-form-preview>
        <div className="flex items-center justify-between gap-2 mb-3 px-1">
          <p className="text-sm font-semibold text-ink">Pratinjau</p>
          <span className="text-xs rounded-full bg-brand-soft text-brand-ink px-2.5 py-0.5 font-semibold">Belum disimpan</span>
        </div>
        <p className="text-xs text-ink-3 mb-3 px-1">Begini formulir ini terlihat oleh tamu. Bisa dicoba diisi; tidak ada yang terkirim.</p>
        <GuestSignupCard token="" siteName={siteName} open={status === "open"} logoUrl={null} headerUrl={null}
          title={t.trim() || "(tanpa judul)"} intro={i.trim() || null} fields={previewFields(fields)} preview />
      </aside>
    </div>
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
        atau studio dibuat untuk orang yang bukan member di <Link href={`/site/${siteSlug}/reception#booking`} className="underline">Reception</Link>.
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
          {g.form_answers.length > 0 && (
            <dl className="text-xs text-ink-3 mt-1 flex flex-wrap gap-x-3 gap-y-0.5" data-guest-answers>
              {g.form_answers.map((a) => (
                <div key={a.id}><dt className="inline">{a.label}: </dt><dd className="inline text-ink-2">{a.value}</dd></div>
              ))}
            </dl>
          )}
          {g.source === "form" && <div className="text-xs text-ink-3 mt-1" data-guest-source-form>Diisi sendiri lewat QR</div>}
          {g.source === "marketplace" && <div className="text-xs text-ink-3 mt-1" data-guest-source-marketplace>Dari permintaan di marketplace</div>}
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
