"use client";

import { SearchSelect } from "@/components/forms/SearchSelect";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createMembership, createPlan, setMembershipStatus, setMembershipPayment,
  type PlanRow,
} from "@/lib/actions/membership-actions";
import {
  addSiteMember, updateSiteMember, updatePlan, setPlanStatus,
  type SiteMemberRow,
} from "@/lib/actions/site-member-actions";
import { PAYMENT_STATUSES, MEMBERSHIP_STATUS_LABEL, MEMBERSHIP_PERIODS, membershipEndsSoon, membershipPer } from "@/lib/coworking/taxonomy";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { DiscountFields } from "@/components/forms/DiscountFields";
import { PaymentChannelSelect } from "@/components/forms/PaymentChannelSelect";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";
import { compressPhoto } from "@/lib/client/compress-photo";
import { termEnd } from "@/lib/coworking/membership-term";

const inputCls = flow.field;
const areaCls = flow.textarea;
const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";

function Field({
  label, hint, className = "", children,
}: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className={flow.label}>{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}

function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-2">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="rounded border-line-strong accent-brand" />
      {label}
    </label>
  );
}

function ErrorNote({ text }: { text: string }) {
  if (!text) return null;
  return <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{text}</p>;
}

function WarnNote({ text }: { text: string }) {
  if (!text) return null;
  return <p className="mb-3 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{text}</p>;
}

const tgl = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
    .format(new Date(`${ymd}T00:00:00+07:00`));


// ─── Member list ────────────────────────────────────────────────────────────

/**
 * The site's members, with search and a status filter. Filtering is in the
 * browser: a site has tens or hundreds of members, not thousands, and the
 * page already holds them all.
 */
export function MemberTable({ siteSlug, members, canEdit = false }: { siteSlug: string; members: SiteMemberRow[]; canEdit?: boolean }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive" | "no_plan" | "ending">("active");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return members.filter((m) => {
      if (filter === "active" && m.status !== "active") return false;
      if (filter === "inactive" && m.status !== "inactive") return false;
      if (filter === "no_plan" && (m.status !== "active" || m.current?.status === "active")) return false;
      if (filter === "ending" && !(m.current?.status === "active" && membershipEndsSoon(m.current.period, m.current.days_left))) return false;
      if (!needle) return true;
      return [m.name, m.email, m.phone, m.company_name, m.group?.name, m.current?.code, m.current?.plan_name]
        .concat(m.profession, ...m.units)
        .some((v) => v?.toLowerCase().includes(needle));
    });
  }, [members, q, filter]);

  const FILTERS = [
    ["active", "Aktif"], ["ending", "Segera berakhir"], ["no_plan", "Tanpa membership aktif"],
    ["inactive", "Nonaktif"], ["all", "Semua"],
  ] as const;

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-center gap-3 px-5 py-4 border-b border-line">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari nama, email, telepon, perusahaan…"
          aria-label="Cari member"
          className={`${inputCls} md:max-w-sm h-10`}
        />
        <div className="flex gap-1 rounded-full bg-canvas p-1 w-fit max-w-full overflow-x-auto" role="tablist" aria-label="Filter member">
          {FILTERS.map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={filter === v}
              onClick={() => setFilter(v)}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${
                filter === v ? "bg-white text-ink shadow-card" : "text-ink-3 hover:text-ink-2"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-ink-3">
          {members.length === 0 ? "Belum ada member di site ini." : "Tidak ada member yang cocok."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead className="text-left">
              <tr className="border-b border-line">
                <Th>Member</Th><Th>Team / perusahaan</Th><Th>Bergabung</Th><Th>Unit disewa</Th><Th>Membership</Th><Th>Berlaku sampai</Th><Th>Status</Th><Th><span className="sr-only">Aksi</span></Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((m) => (
                <tr key={m.id} className="border-b border-line last:border-0 hover:bg-cream-2" data-member-row={m.email ?? ""}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 shrink-0 rounded-full bg-canvas border border-line overflow-hidden flex items-center justify-center" data-member-avatar>
                        {m.has_photo
                          // eslint-disable-next-line @next/next/no-img-element -- private, access-checked photo
                          ? <img src={`/api/site/${siteSlug}/member-photo?member=${m.id}`} alt="" loading="lazy" className="w-full h-full object-cover" />
                          : <span aria-hidden className="material-symbols-outlined text-xl text-ink-3">person</span>}
                      </div>
                      <div>
                        <Link href={`/site/${siteSlug}/members/${m.id}`} className="font-semibold text-ink hover:text-brand-ink hover:underline">
                          {m.name ?? m.email ?? "—"}
                        </Link>
                        <div className="text-xs text-ink-3">
                          {[m.username ? `@${m.username}` : null, m.email, m.phone].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-ink-2">
                    {m.group ? (
                      <Link href={`/site/${siteSlug}/members/grup/${m.group.id}`} className="text-ink hover:text-brand-ink hover:underline">
                        {m.group.name}
                      </Link>
                    ) : (m.company_name ?? "—")}
                    {m.profession && <div className="text-xs text-ink-3">{m.profession}</div>}
                  </td>
                  <td className="px-4 py-3 text-ink-2 whitespace-nowrap">{tgl(m.joined_on)}</td>
                  <td className="px-4 py-3 text-ink-2">
                    {m.units.length > 0 ? m.units.join(", ") : <span className="text-xs text-ink-3">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    {m.current ? (
                      <>
                        <div className="text-ink-2">{m.current.plan_name ?? "Tanpa paket"}</div>
                        <div className="text-xs text-ink-3">
                          {m.current.code} · {MEMBERSHIP_STATUS_LABEL[m.current.status] ?? m.current.status}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-ink-3">Belum ada membership</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-2 whitespace-nowrap">
                    {m.current && m.current.status !== "cancelled" ? (
                      <>
                        {tgl(m.current.ends_on)}
                        <div className={`text-xs ${m.current.status === "active" && membershipEndsSoon(m.current.period, m.current.days_left) ? "text-amber-600 font-semibold" : "text-ink-3"}`}>
                          {m.current.days_left >= 0 ? `${m.current.days_left} hari lagi` : `lewat ${Math.abs(m.current.days_left)} hari`}
                        </div>
                      </>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusChip active={m.status === "active"} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canEdit && <Link href={`/site/${siteSlug}/members/${m.id}?edit=1#profil`} className={smallBtn} aria-label={`Edit ${m.name ?? m.email ?? "member"}`}>
                      Edit
                    </Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="px-5 py-3 border-t border-line text-xs text-ink-3">
        Menampilkan {shown.length} dari {members.length} member.
      </p>
    </div>
  );
}

export function StatusChip({ active }: { active: boolean }) {
  return active ? (
    <span className="text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-1 font-semibold">Aktif</span>
  ) : (
    <span className="text-xs rounded-full bg-canvas text-ink-3 px-2.5 py-1 font-semibold">Nonaktif</span>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${className}`}>
      {children}
    </th>
  );
}

// ─── Add / edit a member ────────────────────────────────────────────────────

export function AddMemberForm({ siteId, siteSlug, defaultOpen = false, onCreated, onCancel }: {
  siteId: string; siteSlug: string;
  /** Open at once: the front office's "Tambah member" link lands here (?tambah=1). */
  defaultOpen?: boolean;
  /**
   * Embedded (the front office's membership desk): called with the new
   * member instead of going to their page, and the form is always open.
   */
  onCreated?: (m: { id: string; name: string; created: boolean; note: string | null }) => void;
  /** Embedded: what "Batal" does. */
  onCancel?: () => void;
}) {
  const router = useRouter();
  const embedded = !!onCreated;
  const [open, setOpen] = useState(defaultOpen || embedded);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    try {
      const blob = await compressPhoto(file);
      if (photo) URL.revokeObjectURL(photo.url);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (err) { setError(err instanceof Error ? err.message : "Foto tidak bisa diproses."); }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const fd = new FormData(e.currentTarget);
    if (photo) fd.set("photo", photo.blob, "foto.jpg");
    const res = await addSiteMember(siteId, fd);
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal menyimpan."); return; }
    if (onCreated) {
      onCreated({ id: res.id, name: String(fd.get("name") ?? ""), created: res.created, note: res.note });
      return;
    }
    if (res.note) alert(res.note);
    router.push(`/site/${siteSlug}/members/${res.id}${res.created ? "?baru=akun" : "?baru=1"}`);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={pill.primarySm}>
        Tambah member
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className={embedded ? "" : "bg-white border border-line rounded-3xl p-6 shadow-card"} data-add-member-form>
      <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">Member baru</h2>
      <p className="text-sm text-ink-3 mb-5 max-w-2xl">
        Setiap member adalah akun Cosystem. Kalau email ini sudah punya akun, akun itu
        yang dijadikan member (password-nya tidak diubah); kalau belum, akun baru dibuat —
        dengan username dan password di bawah bila diisi, sehingga member bisa langsung masuk.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2 flex items-center gap-4" data-new-member-photo>
          <div className="w-16 h-16 shrink-0 rounded-full bg-canvas border border-line overflow-hidden flex items-center justify-center">
            {photo
              // eslint-disable-next-line @next/next/no-img-element -- a local blob preview
              ? <img src={photo.url} alt="Pratinjau foto member" className="w-full h-full object-cover" />
              : <span aria-hidden className="material-symbols-outlined text-3xl text-ink-3">person</span>}
          </div>
          <label className={`${smallBtn} cursor-pointer`}>
            {photo ? "Ganti foto" : "Foto profil"}
            <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" aria-label="Foto profil member" />
          </label>
          {photo && <button type="button" className={smallBtn} onClick={() => { URL.revokeObjectURL(photo.url); setPhoto(null); }}>Hapus</button>}
        </div>
        <Field label="Nama lengkap">
          <input name="name" required autoFocus className={inputCls} placeholder="Budi Santoso" />
        </Field>
        <Field label="Email" hint="Dipakai untuk masuk ke Cosystem">
          <input name="email" type="email" required className={inputCls} placeholder="budi@contoh.id" />
        </Field>
        <Field label="Telepon">
          <input name="phone" className={inputCls} placeholder="0812-…" />
        </Field>
        <Field label="Username" hint="Opsional — untuk masuk selain email. Huruf kecil, angka, titik, garis bawah.">
          <input name="username" className={inputCls} placeholder="budi.santoso" autoCapitalize="none" spellCheck={false}
            pattern="@?[A-Za-z][A-Za-z0-9_.]{2,29}" maxLength={31} autoComplete="off" />
        </Field>
        <Field label="Password" hint="Opsional, minimal 8 karakter — hanya untuk akun baru">
          <input name="password" type="password" minLength={8} maxLength={72} className={inputCls} autoComplete="new-password" />
        </Field>
        <Field label="Perusahaan yang ditagih" hint="Opsional — kalau iuran dibayar perusahaan">
          <input name="company_name" className={inputCls} placeholder="PT Contoh Nusantara" />
        </Field>
        <Field label="Bergabung sejak">
          <input name="joined_on" type="date" className={inputCls} />
        </Field>
        <Field label="Jenis kelamin">
          <select name="gender" defaultValue="" className={inputCls}>
            <option value="">— tidak diisi —</option>
            <option value="male">Laki-laki</option>
            <option value="female">Perempuan</option>
          </select>
        </Field>
        <Field label="Jabatan / Skill">
          <input name="profession" className={inputCls} placeholder="Desainer, developer, marketing manager…" />
        </Field>
        <Field label="Catatan" className="sm:col-span-2">
          <textarea name="notes" rows={2} className={areaCls} />
        </Field>
      </div>

      <ErrorNote text={error} />

      <div className="flex gap-3 mt-6">
        <button type="submit" disabled={busy} className={pill.primarySm}>
          {busy ? "Menyimpan…" : "Simpan member"}
        </button>
        <button type="button" onClick={() => { setError(""); if (onCancel) onCancel(); else setOpen(false); }} className={smallBtn}>
          Batal
        </button>
      </div>
    </form>
  );
}

export function EditMemberForm({ siteId, member, canEditProfile, groups = [], startEditing = false }: {
  siteId: string;
  /** Open in edit mode (the member list's "Edit" link, ?edit=1). */
  startEditing?: boolean;
  member: SiteMemberRow;
  /** Active groups of this site, for the group field. */
  groups?: { id: string; name: string }[];
  /** site.members — without it the form is read-only. */
  canEditProfile: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(startEditing && canEditProfile);
  const [, startTransition] = useTransition();
  // Photo: a new one shrunk in the browser, or removal of the stored one.
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const storedPhoto = member.has_photo && !removePhoto
    ? `/api/site/${siteId}/member-photo?member=${member.id}&v=${photoVersion}` : null;
  const resetPhoto = () => { if (photo) URL.revokeObjectURL(photo.url); setPhoto(null); setRemovePhoto(false); };

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    try {
      const blob = await compressPhoto(file);
      if (photo) URL.revokeObjectURL(photo.url);
      setPhoto({ blob, url: URL.createObjectURL(blob) }); setRemovePhoto(false); setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Foto tidak bisa diproses."); }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setNote(""); setSaved(false); setBusy(true);
    const fd = new FormData(e.currentTarget);
    if (photo) fd.set("photo", photo.blob, "foto.jpg");
    else if (removePhoto) fd.set("remove_photo", "1");
    const res = await updateSiteMember(siteId, member.id, fd);
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal menyimpan."); return; }
    resetPhoto(); setPhotoVersion((v) => v + 1);
    setSaved(true);
    setEditing(false);
    if (res.note) setNote(res.note);
    startTransition(() => router.refresh());
  }

  const ro = !editing;
  // The account's profile (20261216090000): read-only once the person has
  // signed in (theirs, set at /account/profil) or when the account is also
  // staff/owner. Disabled fields are not sent, so the action is not asked.
  const locked = member.profile_locked;
  const pro = ro || locked !== null;
  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {locked && (
        <p className="sm:col-span-2 flex items-start gap-2 rounded-2xl bg-canvas border border-line px-4 py-3 text-sm text-ink-2" data-profile-locked={locked}>
          <span aria-hidden className="material-symbols-outlined text-lg text-ink-3">lock</span>
          <span>
            {locked === "member"
              ? "Diatur oleh member. Profil ini milik akun member dan tampil di semua tempat ia terdaftar; ia mengubahnya sendiri dari akunnya. Dari sini Anda mengatur status, team, perusahaan yang ditagih, tanggal bergabung, dan catatan."
              : "Akun ini juga staf atau pemilik; profilnya diatur di tempat lain. Dari sini Anda mengatur status, team, perusahaan yang ditagih, tanggal bergabung, dan catatan."}
          </span>
        </p>
      )}
      <div className="sm:col-span-2 flex items-center gap-4" data-member-photo>
        <div className="w-20 h-20 shrink-0 rounded-full bg-canvas border border-line overflow-hidden flex items-center justify-center">
          {photo || storedPhoto
            // eslint-disable-next-line @next/next/no-img-element -- a local preview or a private, access-checked photo
            ? <img src={photo?.url ?? storedPhoto!} alt={`Foto ${member.name ?? "member"}`} className="w-full h-full object-cover" />
            : <span aria-hidden className="material-symbols-outlined text-4xl text-ink-3">person</span>}
        </div>
        {!pro && (
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${smallBtn} cursor-pointer`}>
              {photo || storedPhoto ? "Ganti foto" : "Unggah foto"}
              <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" aria-label="Foto profil" />
            </label>
            {(photo || storedPhoto) && (
              <button type="button" className={smallBtn} onClick={() => { resetPhoto(); setRemovePhoto(member.has_photo); }}>
                Hapus foto
              </button>
            )}
          </div>
        )}
      </div>
      <Field label="Nama lengkap">
        <input name="name" defaultValue={member.name ?? ""} disabled={pro} className={inputCls} />
      </Field>
      <Field label="Nama panggilan">
        <input name="nickname" defaultValue={member.nickname ?? ""} maxLength={100} disabled={pro} className={inputCls} />
      </Field>
      <Field label="Email" hint="Alamat masuk akun — tidak diubah dari sini">
        <input value={member.email ?? ""} disabled readOnly className={`${inputCls} bg-canvas text-ink-3`} />
      </Field>
      <Field label="Username" hint="Untuk masuk selain email. Huruf kecil, angka, titik, garis bawah.">
        <input name="username" defaultValue={member.username ? member.username : ""} maxLength={31}
          pattern="@?[A-Za-z][A-Za-z0-9_.]{2,29}" autoCapitalize="none" spellCheck={false}
          disabled={pro} className={inputCls} data-member-username />
      </Field>
      <Field label="Telepon">
        <input name="phone" defaultValue={member.phone ?? ""} disabled={pro} className={inputCls} />
      </Field>
      <Field label="Perusahaan yang ditagih">
        <input name="company_name" defaultValue={member.company_name ?? ""} disabled={ro} className={inputCls} />
      </Field>
      <Field label="Bergabung sejak">
        <input name="joined_on" type="date" defaultValue={member.joined_on} disabled={ro} className={inputCls} />
      </Field>
      <Field label="Jenis kelamin">
        <select name="gender" defaultValue={member.gender ?? ""} disabled={pro} className={inputCls}>
          <option value="">— tidak diisi —</option>
          <option value="male">Laki-laki</option>
          <option value="female">Perempuan</option>
        </select>
      </Field>
      <Field label="Jabatan / Skill">
        <input name="profession" defaultValue={member.profession ?? ""} disabled={pro} className={inputCls} />
      </Field>
      <Field label="Tahun lahir">
        <input name="birth_year" type="number" min={1900} max={new Date().getFullYear()} step={1}
          defaultValue={member.birth_year ?? ""} disabled={pro} className={inputCls} />
      </Field>
      <Field label="Akun media sosial">
        <input name="social_media" defaultValue={member.social_media ?? ""} maxLength={200} disabled={pro} className={inputCls} />
      </Field>
      <Field label="Akun Telegram" hint={member.telegram_verified
        ? "Dihubungkan member lewat Telegram. Mengganti username memutus koneksi itu."
        : "Username, mis. @namaanda"}>
        <div className="flex items-center gap-2">
          <input name="telegram" defaultValue={member.telegram ? `@${member.telegram}` : ""} maxLength={100}
            autoCapitalize="none" spellCheck={false} disabled={pro} className={inputCls} />
          {member.telegram_verified && (
            <span title="Dihubungkan member lewat tombol Telegram" data-telegram-verified
              className="shrink-0 text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-1 font-semibold">Terverifikasi</span>
          )}
          {ro && member.telegram && (
            <a href={`https://t.me/${member.telegram}`} target="_blank" rel="noreferrer" className={`${smallBtn} shrink-0`} data-telegram-link>
              Chat
            </a>
          )}
        </div>
      </Field>
      <Field label="Team / perusahaan" hint="Membership team dikelola dari halaman team">
        <select name="group_id" defaultValue={member.group?.id ?? ""} disabled={ro} className={inputCls}>
          <option value="">— tidak dalam team —</option>
          {member.group && !groups.some((g) => g.id === member.group!.id) && (
            <option value={member.group.id}>{member.group.name} (diarsipkan)</option>
          )}
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </Field>
      <Field label="Status member" hint="Nonaktif: tidak bisa dibuatkan membership baru">
        <select name="status" defaultValue={member.status} disabled={ro} className={inputCls}>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
      </Field>
      <Field label="Catatan" className="sm:col-span-2">
        <textarea name="notes" rows={3} defaultValue={member.notes ?? ""} disabled={ro} className={areaCls} />
      </Field>

      {canEditProfile && (
        <div className="sm:col-span-2">
          <ErrorNote text={error} />
          {note && <WarnNote text={note} />}
          <div className="flex items-center gap-3 mt-2">
            {editing ? (
              <>
                <button type="submit" disabled={busy} className={pill.primarySm}>
                  {busy ? "Menyimpan…" : "Simpan perubahan"}
                </button>
                <button type="button" onClick={(e) => { e.currentTarget.form?.reset(); resetPhoto(); setEditing(false); setError(""); }} className={smallBtn}>
                  Batal
                </button>
              </>
            ) : (
              <button type="button" onClick={() => { setEditing(true); setSaved(false); }} className={pill.primarySm}>
                <span aria-hidden className="material-symbols-outlined text-lg mr-1.5">edit</span>
                Edit info member
              </button>
            )}
            {saved && !error && !editing && <span className="text-sm text-success-ink">Tersimpan.</span>}
          </div>
        </div>
      )}
    </form>
  );
}

// ─── Memberships ────────────────────────────────────────────────────────────

export function NewMembershipForm({
  siteId, siteMemberId, members, plans, defaultCompany, label = "Buat membership", groupName = null, canManualDiscount = false,
  memberName, heading, today, defaultOpen = false, defaultStatus = "pending", onCreated, onCancel,
}: {
  siteId: string;
  /** The fixed member's name, shown when the form is for one member chosen elsewhere (front office). */
  memberName?: string;
  /** Today in Jakarta (YYYY-MM-DD): the start date is filled with it and the end follows the plan. */
  today?: string;
  /** Open at once, without the "Jual paket membership" button (front office). */
  defaultOpen?: boolean;
  /** The status the form starts on: "active" at the desk, where the member is standing there. */
  defaultStatus?: "pending" | "active";
  /** Called with the new membership instead of closing the form. */
  onCreated?: (m: {
    id: string; memberId: string; folio: boolean; warning: string | null;
    planId: string; starts_on: string; ends_on: string; status: string;
  }) => void;
  /** What "Batal" does when the form was opened for someone (front office). */
  onCancel?: () => void;
  /** site.billing: may give a manual discount on the fee. */
  canManualDiscount?: boolean;
  /** The member it is for (the member's page). */
  siteMemberId?: string;
  /** Or a choice of members (the front office, where it is sold at the desk). */
  members?: { id: string; label: string; group_name?: string | null }[];
  /** The fixed member's group, for "folio perusahaan" (20261202120000). */
  groupName?: string | null;
  plans: PlanRow[]; defaultCompany?: string | null;
  label?: string;
  /** The form's heading; "Membership baru" when left out. */
  heading?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const sellable = plans.filter((p) => p.status === "active");
  // Dates: with `today`, start today and end one period of the chosen plan
  // later; the end keeps following the plan and the start until it is typed in.
  const [planId, setPlanId] = useState(sellable[0]?.id ?? "");
  const periodOf = (id: string) => sellable.find((p) => p.id === id)?.period ?? "monthly";
  const [startsOn, setStartsOn] = useState(today ?? "");
  const [endsOn, setEndsOn] = useState(today ? termEnd(today, periodOf(sellable[0]?.id ?? "")) : "");
  const [endTouched, setEndTouched] = useState(false);
  const follow = (start: string, plan: string) => {
    if (!endTouched && /^\d{4}-\d{2}-\d{2}$/.test(start)) setEndsOn(termEnd(start, periodOf(plan)));
  };
  const [pickedMember, setPickedMember] = useState("");
  const [folio, setFolio] = useState<"" | "member" | "group">("");
  const memberGroup = siteMemberId ? groupName : (members ?? []).find((m) => m.id === pickedMember)?.group_name ?? null;
  const hasMember = !!siteMemberId || !!pickedMember;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setWarning(""); setBusy(true);
    const fd = new FormData(e.currentTarget);
    const res = await createMembership(siteId, fd);
    setBusy(false);
    if (res?.error) { setError(res.error); return; }
    if (onCreated && res?.id) {
      onCreated({
        id: res.id, memberId: String(fd.get("site_member_id") ?? ""), folio: !!fd.get("folio"), warning: res.warning ?? null,
        planId: String(fd.get("plan_id") ?? ""), starts_on: String(fd.get("starts_on") ?? ""),
        ends_on: String(fd.get("ends_on") ?? ""), status: String(fd.get("status") ?? ""),
      });
      startTransition(() => router.refresh());
      return;
    }
    if (res?.warning) setWarning(res.warning);
    setOpen(false);
    startTransition(() => router.refresh());
  }

  if (!open) {
    return (
      <div>
        <WarnNote text={warning} />
        <button type="button" onClick={() => setOpen(true)} className={pill.primarySm}>
          {label}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card">
      {siteMemberId && <input type="hidden" name="site_member_id" value={siteMemberId} />}
      <h3 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">
        {heading ?? "Membership baru"}{memberName ? <span className="text-ink-3 font-bold"> · {memberName}</span> : null}
      </h3>
      <p className="text-sm text-ink-3 mb-5">
        Hak member disalin dari paket saat disimpan, dan tidak ikut berubah kalau paketnya nanti diubah.
        {onCreated
          ? " Membership tersimpan belum lunas; pembayarannya di langkah berikutnya."
          : " Membership baru selalu belum lunas; pelunasan dicatat terpisah oleh bagian keuangan."}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {!siteMemberId && (
          <Field label="Member" className="sm:col-span-2" hint={onCreated ? "Belum terdaftar? Pakai “Member baru” atau “Daftar dengan QR” di atas." : "Belum terdaftar? Tambahkan dulu sebagai member"}>
            <SearchSelect name="site_member_id" required value={pickedMember}
              onChange={(v) => { setPickedMember(v); setFolio(""); }} className={inputCls}
              placeholder="Ketik nama member…"
              options={(members ?? []).map((m) => ({ value: m.id, label: m.label }))} />
          </Field>
        )}
        <Field label="Paket" className="sm:col-span-2">
          <select name="plan_id" value={planId} className={inputCls}
            onChange={(e) => { setPlanId(e.target.value); follow(startsOn, e.target.value); }}>
            <option value="">— tanpa paket —</option>
            {sellable.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · Rp{p.price.toLocaleString("id-ID")}/{membershipPer(p.period)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mulai">
          <input type="date" name="starts_on" required className={inputCls} value={startsOn}
            onChange={(e) => { setStartsOn(e.target.value); follow(e.target.value, planId); }} />
        </Field>
        <Field label="Selesai" hint={today && !endTouched ? "Otomatis satu periode paket; bisa diubah" : undefined}>
          <input type="date" name="ends_on" required className={inputCls} value={endsOn}
            onChange={(e) => { setEndsOn(e.target.value); setEndTouched(true); }} />
        </Field>
        <Field label="Harga" hint="Kosongkan untuk memakai harga paket">
          <input name="price" type="number" min="0" className={inputCls} />
        </Field>
        {hasMember && (
          <Field label="Pembayaran" className="sm:col-span-2"
            hint={folio ? "Ditagihkan per bulan keanggotaan; tiap bulan jadi tagihan folio setelah dijalani. Membership langsung aktif." : undefined}>
            <select name="folio" value={folio} onChange={(e) => setFolio(e.target.value as typeof folio)} className={inputCls}>
              <option value="">Belum lunas — dilunasi terpisah</option>
              <option value="member">Tagihkan ke folio member (bayar belakangan)</option>
              {memberGroup && <option value="group">Tagihkan ke folio perusahaan: {memberGroup}</option>}
            </select>
          </Field>
        )}
        <Field label="Status">
          <select name="status" defaultValue={defaultStatus} className={inputCls}>
            <option value="pending">Menunggu</option>
            <option value="active">Aktif</option>
          </select>
        </Field>
        <Field label="Ditagihkan ke" hint="Kosongkan untuk memakai perusahaan di profil member">
          <input name="company_name" placeholder={defaultCompany ?? ""} className={inputCls} />
        </Field>
        <Field label="No. kontrak" hint="Opsional">
          <input name="contract_ref" className={inputCls} />
        </Field>
        <Field label="Catatan" className="sm:col-span-2">
          <textarea name="notes" rows={2} className={areaCls} />
        </Field>
      </div>

      <DiscountFields canManual={canManualDiscount} labelClass="block text-sm font-medium text-ink mb-1" fieldClass={inputCls} className="mt-4" />

      <ErrorNote text={error} />

      <div className="flex gap-3 mt-6">
        <button type="submit" disabled={busy} className={pill.primarySm}>
          {busy ? "Menyimpan…" : "Simpan membership"}
        </button>
        <button type="button" onClick={() => { setError(""); if (onCancel) onCancel(); else setOpen(false); }} className={smallBtn}>
          Batal
        </button>
      </div>
    </form>
  );
}

export function MembershipControls({
  siteId, membershipId, status, paymentStatus, canStatus = true, canPayment = true, onFolio = false, channels = [],
}: {
  siteId: string; membershipId: string; status: string; paymentStatus: string;
  /** The site's active payment channels, asked for when it is marked paid. */
  channels?: PaymentChannelOption[];
  /** On a member folio: paid through the folio, not here. */
  onFolio?: boolean;
  /** site.members — change the membership's status. */
  canStatus?: boolean;
  /** site.billing — change its payment status (settles to the ledger). */
  canPayment?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [, startTransition] = useTransition();

  const change = async (fn: () => Promise<{ error?: string }>) => {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (res?.error) { alert(res.error); return; }
    startTransition(() => router.refresh());
  };

  const sel = "text-xs border border-line-strong rounded-full px-2.5 py-1 bg-white";
  return (
    <div className="flex gap-1.5">
      <select
        value={status}
        aria-label="Status membership"
        disabled={busy || !canStatus}
        onChange={(e) => change(() => setMembershipStatus(siteId, membershipId, e.target.value))}
        className={sel}
      >
        {Object.entries(MEMBERSHIP_STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {onFolio ? (
        <span className="text-xs px-2 py-1 rounded-full bg-brand-soft text-brand-ink font-semibold">
          {paymentStatus === "paid" ? "Lunas · folio" : "Di folio"}
        </span>
      ) : canPayment && paying ? (
        // Marking it paid posts to the ledger: ask how the money came in.
        <span className="inline-flex items-center gap-1.5" data-membership-pay>
          <PaymentChannelSelect channels={channels} value={channelId} onChange={setChannelId} label={null} className="w-40" />
          <button type="button" disabled={busy} className="text-xs rounded-full bg-brand text-white px-3 py-1 font-semibold disabled:opacity-60"
            onClick={() => change(async () => {
              const res = await setMembershipPayment(siteId, membershipId, "paid", channelId);
              if (!res?.error) setPaying(false);
              return res;
            })}>
            Simpan lunas
          </button>
          <button type="button" className="text-xs text-ink-3 hover:underline" onClick={() => setPaying(false)}>Batal</button>
        </span>
      ) : canPayment && (paymentStatus === "paid" ? (
        // Paid is final until refunds have a policy and a reversing journal;
        // setMembershipPayment refuses it on the server too.
        <span className="text-xs px-1.5 py-1 font-semibold text-success-ink" title="Refund membership belum didukung">Lunas</span>
      ) : (
        <select
          value={paymentStatus}
          aria-label="Status pembayaran"
          disabled={busy}
          onChange={(e) => {
            if (e.target.value === "paid") { setPaying(true); return; }
            change(() => setMembershipPayment(siteId, membershipId, e.target.value));
          }}
          className={sel}
        >
          {/* Memberships have no part payment: their CHECK has no 'partial'. */}
          {PAYMENT_STATUSES.filter((s) => s.value !== "refunded" && s.value !== "partial").map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      ))}
    </div>
  );
}

// ─── Plans ──────────────────────────────────────────────────────────────────

function PlanFields({ plan, allowAllSites }: { plan?: PlanRow; allowAllSites?: boolean }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <Field label="Nama paket" className="sm:col-span-2">
        <input name="name" required autoFocus defaultValue={plan?.name} className={inputCls} placeholder="Virtual Office 3" />
      </Field>
      <Field label="Periode">
        <select name="period" defaultValue={plan?.period ?? "monthly"} className={inputCls}>
          {MEMBERSHIP_PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </Field>
      <Field label="Harga (Rp)">
        <input name="price" type="number" min="0" required defaultValue={plan?.price} className={inputCls} placeholder="1000000" />
      </Field>
      <Field label="HPP per periode (Rp)" hint="Biaya per bulan/tahun, untuk margin">
        <input name="cost_price" type="number" min="0" defaultValue={plan?.cost_price ?? 0} className={inputCls} />
      </Field>
      <Field label="Day pass / bulan (Flex)" hint="Hari hot desk gratis per bulan keanggotaan. Dengan “Hot desk termasuk”, kosongkan (0) untuk hot desk setiap hari; angka di sini jadi batasnya">
        <input name="day_passes_per_month" type="number" min="0" defaultValue={plan?.day_passes_per_month ?? 0} className={inputCls} />
      </Field>
      <Field label="Jam ruang rapat / bulan" hint="Jam gratis per bulan">
        <input name="meeting_room_hours_per_month" type="number" min="0" step="0.5" defaultValue={plan?.meeting_room_hours_per_month ?? 0} className={inputCls} />
      </Field>
      <Field label="Diskon member (%)" hint="Otomatis pada booking member, setelah jatah habis">
        <input name="discount_pct" type="number" min="0" max="100" defaultValue={plan?.discount_pct ?? 0} className={inputCls} />
      </Field>
      <div className="sm:col-span-2 grid grid-cols-2 gap-2 pt-7">
        <Check name="hot_desk_included" label="Hot desk termasuk (setiap hari berlaku)" defaultChecked={plan?.hot_desk_included} />
        <Check name="mail_handling" label="Terima surat" defaultChecked={plan?.mail_handling} />
        <Check name="address_use" label="Alamat perusahaan" defaultChecked={plan?.address_use} />
        {allowAllSites && <Check name="all_sites" label="Berlaku di semua site" />}
      </div>
      <Field label="Catatan" className="sm:col-span-3">
        <textarea name="notes" rows={2} defaultValue={plan?.notes ?? ""} className={areaCls} />
      </Field>
    </div>
  );
}

export function NewPlanForm({ siteId, allowAllSites = false }: { siteId: string; allowAllSites?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const res = await createPlan(siteId, new FormData(e.currentTarget));
    setBusy(false);
    if (res?.error) { setError(res.error); return; }
    setOpen(false);
    startTransition(() => router.refresh());
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={pill.primarySm}>
        Tambah paket
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card">
      <h3 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">Paket baru</h3>
      <PlanFields allowAllSites={allowAllSites} />
      <ErrorNote text={error} />
      <div className="flex gap-3 mt-5">
        <button type="submit" disabled={busy} className={pill.primarySm}>
          {busy ? "Menyimpan…" : "Simpan paket"}
        </button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }} className={smallBtn}>
          Batal
        </button>
      </div>
    </form>
  );
}

/**
 * One plan card: its summary (children) with Edit and retire/reactivate, or —
 * while editing — the form in its place.
 */
export function PlanCard({ siteId, plan, editable, children }: {
  siteId: string; plan: PlanRow; editable: boolean; children: React.ReactNode;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const res = await updatePlan(siteId, plan.id, new FormData(e.currentTarget));
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal menyimpan."); return; }
    setEditing(false);
    startTransition(() => router.refresh());
  }

  async function toggle() {
    const next = plan.status === "active" ? "retired" : "active";
    if (next === "retired" && !confirm(`Pensiunkan paket "${plan.name}"? Paket tidak bisa dipilih untuk membership baru; membership yang sudah ada tidak berubah.`)) return;
    setBusy(true);
    const res = await setPlanStatus(siteId, plan.id, next);
    setBusy(false);
    if ("error" in res) { alert(res.error); return; }
    startTransition(() => router.refresh());
  }

  if (!editing) {
    return (
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
        <div className="min-w-0">{children}</div>
        {editable && (
          <div className="flex gap-1.5 md:shrink-0">
            <button type="button" onClick={() => setEditing(true)} className={smallBtn}>Edit</button>
            <button type="button" onClick={toggle} disabled={busy} className={smallBtn}>
              {plan.status === "active" ? "Pensiunkan" : "Jual lagi"}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit}>
      <h3 className="text-base font-bold text-ink mb-1">Edit paket</h3>
      <p className="text-xs text-ink-3 mb-4">
        Perubahan berlaku untuk membership yang dibuat sesudahnya. Membership yang sudah
        berjalan tetap memakai harga dan kuota saat dibeli.
      </p>
      <PlanFields plan={plan} />
      <ErrorNote text={error} />
      <div className="flex gap-3 mt-5">
        <button type="submit" disabled={busy} className={pill.primarySm}>
          {busy ? "Menyimpan…" : "Simpan paket"}
        </button>
        <button type="button" onClick={() => { setEditing(false); setError(""); }} className={smallBtn}>
          Batal
        </button>
      </div>
    </form>
  );
}
