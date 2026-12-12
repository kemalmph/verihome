"use client";

import type { HouseRulesData } from "@/components/site/HouseRulesView";
import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  approveApplication, createMemberForm, rejectApplication, updateMemberForm,
  type ApplicationRow, type MemberFormRow,
} from "@/lib/actions/member-form-actions";
import { FIELD_TYPES, FIELD_TYPE_LABEL, MAX_FIELDS, type FieldType, type FormField } from "@/lib/coworking/member-forms";
import { flow } from "@/components/checkout/styles";
import { telegramShareUrl } from "@/lib/telegram/share";
import { pill } from "@/components/brand/styles";
import { SignupCard } from "@/components/member-forms/SignupForm";

const inputCls = flow.field;
const areaCls = flow.textarea;
const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50 disabled:pointer-events-none";
const when = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const GENDER: Record<string, string> = { male: "Laki-laki", female: "Perempuan" };

function Note({ kind, text }: { kind: "error" | "ok"; text: string }) {
  if (!text) return null;
  return (
    <p role={kind === "error" ? "alert" : "status"}
      className={`mt-3 text-sm border rounded-xl px-3 py-2 ${kind === "error" ? "text-red-700 bg-red-50 border-red-200" : "text-success-ink bg-success-soft border-success-line"}`}>
      {text}
    </p>
  );
}

/** The public link; the origin is only known in the browser. */
const noSubscribe = () => () => {};
function useOrigin() {
  return useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
}

// ─── Builder ────────────────────────────────────────────────────────────────

export type Draft = FormField & { optionsText: string };
export const toDraft = (f: FormField): Draft => ({ ...f, optionsText: (f.options ?? []).join("\n") });
let seq = 0;
/** The drafts as the "fields" form value the actions parse (parseFields). */
export const draftsToJson = (fields: Draft[]) => JSON.stringify(fields.map(({ optionsText, ...f }) => ({
  ...f, options: f.type === "select" ? optionsText.split("\n") : undefined,
})));
const blank = (): Draft => ({ id: `n${Date.now().toString(36)}${seq++}`, label: "", type: "text", required: false, optionsText: "" });

/** The draft as a visitor would see it: unsaved labels and options included. */
export const previewFields = (fields: Draft[]): FormField[] => fields.map((f, i) => ({
  id: f.id, type: f.type, required: f.required,
  label: f.label.trim() || `Pertanyaan ${i + 1} (belum diberi judul)`,
  options: f.type === "select" ? [...new Set(f.optionsText.split("\n").map((o) => o.trim()).filter(Boolean))] : undefined,
}));

function FormBuilder({ siteId, siteName, groups, telegramBot, form, onDone, rules = null }: {
  siteId: string; siteName: string; groups: { id: string; name: string }[]; telegramBot: string | null;
  /** The site's house rules, so the preview shows them as the public form does. */
  rules?: HouseRulesData | null;
  form?: MemberFormRow; onDone: (msg: string) => void;
}) {
  const [fields, setFields] = useState<Draft[]>((form?.fields ?? []).map(toDraft));
  const [title, setTitle] = useState(form?.title ?? "Pendaftaran member");
  const [intro, setIntro] = useState(form?.intro ?? "");
  const [status, setStatus] = useState(form?.status ?? "open");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("fields", draftsToJson(fields));
    setError(""); setBusy(true);
    const res = form ? await updateMemberForm(siteId, form.id, fd) : await createMemberForm(siteId, fd);
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal menyimpan."); return; }
    onDone(form ? "Formulir tersimpan." : "Formulir dibuat. Bagikan tautannya ke calon member.");
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] gap-6 items-start">
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card" data-form-builder>
      <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">{form ? "Ubah formulir" : "Formulir baru"}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block sm:col-span-2">
          <span className={flow.label}>Judul</span>
          <input name="title" required value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
        </label>
        <label className="block sm:col-span-2">
          <span className={flow.label}>Pengantar</span>
          <textarea name="intro" rows={2} value={intro} onChange={(e) => setIntro(e.target.value)} className={areaCls}
            placeholder="Mis. Isi data berikut untuk bergabung sebagai member." />
        </label>
        {form && (
          <label className="block">
            <span className={flow.label}>Status</span>
            <select name="status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inputCls}>
              <option value="open">Dibuka (bisa diisi)</option>
              <option value="closed">Ditutup</option>
            </select>
          </label>
        )}
      </div>

      <div className="mt-6">
        <p className="text-sm font-semibold text-ink">Data standar</p>
        <p className="text-xs text-ink-3">
          Selalu ada di formulir: nama lengkap, nama panggilan, email, tahun lahir, username dan password untuk masuk (wajib), telepon, jenis kelamin, perusahaan, jabatan / skill, team (pilihan dari team aktif site ini — namanya terlihat oleh siapa pun yang membuka formulir), akun media sosial, akun Telegram, foto profil. Masuk ke data member saat diterima.
        </p>
      </div>

      <QuestionsEditor fields={fields} setFields={setFields} />

      <Note kind="error" text={error} />
      <div className="flex gap-3 mt-6">
        <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : "Simpan formulir"}</button>
        <button type="button" onClick={() => onDone("")} className={smallBtn}>Batal</button>
      </div>
    </form>

    {/* Outside the builder's <form>: a form may not contain another. */}
    <aside className="xl:sticky xl:top-6 rounded-3xl border border-line bg-cream-2 p-4" aria-label="Pratinjau formulir" data-form-preview>
      <div className="flex items-center justify-between gap-2 mb-3 px-1">
        <p className="text-sm font-semibold text-ink">Pratinjau</p>
        <span className="text-xs rounded-full bg-brand-soft text-brand-ink px-2.5 py-0.5 font-semibold">Belum disimpan</span>
      </div>
      <p className="text-xs text-ink-3 mb-3 px-1">Begini formulir ini terlihat oleh calon member. Bisa dicoba diisi; tidak ada yang terkirim.</p>
      <SignupCard token="" siteName={siteName} title={title.trim() || "(tanpa judul)"} intro={intro.trim() || null}
        fields={previewFields(fields)} groups={groups} telegramBot={telegramBot} open={status === "open"} preview rules={rules} />
    </aside>
    </div>
  );
}


/**
 * A form's extra questions, edited: label, type, options, required, order.
 * Shared by the member form builder and the guest form's (GuestFormBuilder,
 * 20261228090000).
 */
export function QuestionsEditor({ fields, setFields }: {
  fields: Draft[]; setFields: React.Dispatch<React.SetStateAction<Draft[]>>;
}) {
  const set = (i: number, patch: Partial<Draft>) => setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const move = (i: number, d: -1 | 1) => setFields((fs) => {
    const n = [...fs]; const j = i + d;
    if (j < 0 || j >= n.length) return fs;
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  return (
      <div className="mt-5">
        <p className="text-sm font-semibold text-ink">Pertanyaan tambahan ({fields.length})</p>
        <ul className="mt-2 space-y-3">
          {fields.map((f, i) => (
            <li key={f.id} className="border border-line rounded-2xl p-4 bg-cream-2" data-builder-field={i}>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_12rem] gap-3">
                <input aria-label={`Pertanyaan ${i + 1}`} value={f.label} onChange={(e) => set(i, { label: e.target.value })}
                  placeholder="Pertanyaan, mis. Nomor KTP" className={inputCls} />
                <select aria-label={`Jenis pertanyaan ${i + 1}`} value={f.type} onChange={(e) => set(i, { type: e.target.value as FieldType })} className={inputCls}>
                  {FIELD_TYPES.map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
                </select>
              </div>
              {f.type === "select" && (
                <textarea aria-label={`Pilihan pertanyaan ${i + 1}`} value={f.optionsText} onChange={(e) => set(i, { optionsText: e.target.value })}
                  rows={3} placeholder={"Satu pilihan per baris"} className={`${areaCls} mt-3`} />
              )}
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <label className="flex items-center gap-2 text-xs text-ink-2 mr-auto">
                  <input type="checkbox" checked={f.required} onChange={(e) => set(i, { required: e.target.checked })} className="accent-brand" />
                  Wajib diisi
                </label>
                <button type="button" className={smallBtn} onClick={() => move(i, -1)} disabled={i === 0} aria-label="Naikkan">↑</button>
                <button type="button" className={smallBtn} onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label="Turunkan">↓</button>
                <button type="button" className={smallBtn} onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}>Hapus</button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className={`${smallBtn} mt-3`} disabled={fields.length >= MAX_FIELDS}
          onClick={() => setFields((fs) => [...fs, blank()])}>
          + Tambah pertanyaan
        </button>
      </div>
  );
}

// ─── Forms list ─────────────────────────────────────────────────────────────

export function FormsPanel({ siteId, siteName, groups, telegramBot = null, forms, canEdit, rules = null }: {
  siteId: string; siteName: string; groups: { id: string; name: string }[]; telegramBot?: string | null;
  rules?: HouseRulesData | null;
  forms: MemberFormRow[]; canEdit: boolean;
}) {
  const router = useRouter();
  const origin = useOrigin();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState("");
  const [, startTransition] = useTransition();
  const done = (m: string) => { setEditing(null); setMsg(m); startTransition(() => router.refresh()); };
  const link = (f: MemberFormRow) => `${origin}/daftar/${f.public_token}`;

  async function copy(f: MemberFormRow) {
    try { await navigator.clipboard.writeText(link(f)); setCopied(f.id); setTimeout(() => setCopied(""), 2000); } catch { /* shown in the field */ }
  }

  if (editing === "new") return <div className="mb-6"><FormBuilder siteId={siteId} siteName={siteName} groups={groups} telegramBot={telegramBot} onDone={done} rules={rules} /></div>;
  const current = forms.find((f) => f.id === editing);
  if (current) return <div className="mb-6"><FormBuilder siteId={siteId} siteName={siteName} groups={groups} telegramBot={telegramBot} form={current} onDone={done} rules={rules} /></div>;

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-6" data-panel="member-forms">
      <div className="px-5 py-3 bg-canvas flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Formulir pendaftaran ({forms.length})</h2>
        {canEdit && <button type="button" className={pill.primarySm} onClick={() => { setMsg(""); setEditing("new"); }}>Buat formulir</button>}
      </div>
      {msg && <div className="px-5"><Note kind="ok" text={msg} /></div>}
      {forms.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-3 max-w-lg mx-auto">
          Belum ada formulir. Buat satu, lalu bagikan tautannya (Telegram, Instagram, atau QR di meja depan):
          calon member mengisi datanya sendiri, dan pendaftarannya masuk ke antrean di bawah untuk diterima.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {forms.map((f) => (
            <li key={f.id} className="px-5 py-4" data-member-form={f.title}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">{f.title}</span>
                {f.status === "open"
                  ? <span className="text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-0.5 font-semibold">Dibuka</span>
                  : <span className="text-xs rounded-full bg-canvas text-ink-3 px-2.5 py-0.5 font-semibold border border-line">Ditutup</span>}
                <span className="text-xs text-ink-3">
                  {f.fields.length} pertanyaan tambahan · {f.total} pendaftaran{f.pending ? ` · ${f.pending} menunggu` : ""}
                </span>
                {canEdit && <button type="button" className={`${smallBtn} ml-auto`} onClick={() => { setMsg(""); setEditing(f.id); }}>Ubah</button>}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <input readOnly value={origin ? link(f) : `/daftar/${f.public_token}`} aria-label={`Tautan ${f.title}`}
                  className="flex-1 min-w-0 h-9 rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink-2" data-form-link
                  onFocus={(e) => e.currentTarget.select()} />
                <button type="button" className={smallBtn} onClick={() => copy(f)}>{copied === f.id ? "Tersalin" : "Salin tautan"}</button>
                <a href={`/daftar/${f.public_token}`} target="_blank" rel="noreferrer" className={smallBtn}>Buka</a>
                <a href={`/site/${siteId}/members/formulir/${f.id}/qr`} className={smallBtn} data-form-qr>Kode QR</a>
                {/* Invite through Telegram: Telegram opens with the link and a
                    message; the staff pick the chat or group to send it to. */}
                <a href={telegramShareUrl(origin ? link(f) : `/daftar/${f.public_token}`, `Daftar jadi member ${siteName}: isi formulir "${f.title}" di tautan ini.`)}
                  target="_blank" rel="noreferrer" className={smallBtn} data-form-telegram>Bagikan ke Telegram</a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ─── Applications ───────────────────────────────────────────────────────────

export function ApplicationsPanel({ siteId, siteSlug, rows, canEdit }: {
  siteId: string; siteSlug: string; rows: ApplicationRow[]; canEdit: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [, startTransition] = useTransition();
  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending");

  async function approve(r: ApplicationRow) {
    setBusy(r.id); setMsg(null);
    const res = await approveApplication(siteId, r.id);
    setBusy("");
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    setMsg({ kind: "ok", text: (res.already
      ? `${r.name} sudah menjadi member; pendaftarannya dikaitkan ke profilnya.`
      : `${r.name} diterima sebagai member${res.created_account ? " (akun Cosystem baru dibuat)" : ""}.`)
      + (res.note ? ` ${res.note}` : "") });
    startTransition(() => router.refresh());
  }
  async function reject(r: ApplicationRow) {
    const note = prompt(`Tolak pendaftaran ${r.name}? Alasan (opsional):`);
    if (note === null) return;
    setBusy(r.id); setMsg(null);
    const res = await rejectApplication(siteId, r.id, note);
    setBusy("");
    if ("error" in res) { setMsg({ kind: "error", text: res.error ?? "Gagal." }); return; }
    setMsg({ kind: "ok", text: `Pendaftaran ${r.name} ditolak.` });
    startTransition(() => router.refresh());
  }

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden" data-panel="applications">
      <h2 className="px-5 py-3 bg-canvas text-sm font-semibold text-ink">Menunggu ditinjau ({pending.length})</h2>
      {msg && <div className="px-5"><Note kind={msg.kind} text={msg.text} /></div>}
      {pending.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-3">Tidak ada pendaftaran yang menunggu.</p>
      ) : (
        <ul className="divide-y divide-line">
          {pending.map((r) => (
            <li key={r.id} className="px-5 py-4" data-application={r.email}>
              <div className="flex flex-wrap items-start gap-3">
                {r.has_photo && (
                  // eslint-disable-next-line @next/next/no-img-element -- a private photo behind an access-checked route
                  <img src={`/api/site/${siteId}/member-photo?application=${r.id}`} alt={`Foto ${r.name}`}
                    className="w-14 h-14 rounded-full object-cover border border-line shrink-0" data-application-photo />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{r.name}{r.nickname ? <span className="font-normal text-ink-3"> ({r.nickname})</span> : null}</p>
                  <p className="text-xs text-ink-3">{r.email}{r.phone ? ` · ${r.phone}` : ""} · {r.form_title} · {when(r.created_at)}</p>
                  <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                    {([
                      ["Tahun lahir", r.birth_year ? String(r.birth_year) : null],
                      ["Username", r.username ? `@${r.username}` : null],
                      ["Team", r.group_name],
                      ["Perusahaan", r.company_name], ["Jabatan / Skill", r.profession],
                      ["Jenis kelamin", r.gender ? GENDER[r.gender] : null],
                      ["Media sosial", r.social_media],
                      ["Telegram", r.telegram_verified
                        ? `${r.telegram ? `@${r.telegram}` : "Akun tanpa username"} · terhubung & terverifikasi`
                        : r.telegram ? `@${r.telegram}` : null],
                      ...r.answers.map((a) => [a.label, a.value] as const),
                    ] as const).filter(([, v]) => v).map(([k, v], i) => (
                      <div key={i} className="min-w-0">
                        <dt className="text-xs text-ink-3">{k}</dt>
                        <dd className="text-ink-2 break-words whitespace-pre-line">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {canEdit && (
                  <div className="flex gap-1.5">
                    <button type="button" className={pill.primarySm} disabled={!!busy} onClick={() => approve(r)}>
                      {busy === r.id ? "Memproses…" : "Terima"}
                    </button>
                    <button type="button" className={smallBtn} disabled={!!busy} onClick={() => reject(r)}>Tolak</button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {decided.length > 0 && (
        <details className="border-t border-line">
          <summary className="px-5 py-3 text-sm font-semibold text-ink-2 cursor-pointer">Sudah diproses ({decided.length})</summary>
          <ul className="divide-y divide-line text-sm">
            {decided.map((r) => (
              <li key={r.id} className="px-5 py-2.5 flex flex-wrap gap-x-3" data-application-done={r.status}>
                {r.site_member_id
                  ? <Link href={`/site/${siteSlug}/members/${r.site_member_id}`} className="font-medium text-ink hover:underline">{r.name}</Link>
                  : <span className="font-medium text-ink">{r.name}</span>}
                <span className="text-ink-3">{r.email}</span>
                <span className={r.status === "approved" ? "text-success-ink" : "text-red-700"}>
                  {r.status === "approved" ? "Diterima" : "Ditolak"}{r.review_note ? `: ${r.review_note}` : ""}
                </span>
                {r.reviewed_at && <span className="text-ink-3">{when(r.reviewed_at)}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
