"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { flow } from "@/components/checkout/styles";
import { GuestFields } from "@/components/forms/GuestFields";
import { convertGuestToMember, updateGuest, type SiteGuest } from "@/lib/actions/guest-actions";

const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";
const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
    .format(new Date(iso));

export function GuestTable({
  siteId, siteSlug, guests, canConvert,
}: { siteId: string; siteSlug: string; guests: SiteGuest[]; canConvert: boolean }) {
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
        Belum ada tamu. Tamu tercatat saat booking ruang rapat atau studio dibuat untuk orang yang bukan member,
        di <Link href={`/site/${siteSlug}/front-office#booking`} className="underline">Front office</Link>.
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
        {shown.map((g) => <GuestRow key={g.id} siteId={siteId} siteSlug={siteSlug} g={g} canConvert={canConvert} />)}
        {shown.length === 0 && <li className="px-5 py-4 text-sm text-ink-3">Tidak ada tamu yang cocok.</li>}
      </ul>
    </section>
  );
}

function GuestRow({ siteId, siteSlug, g, canConvert }: { siteId: string; siteSlug: string; g: SiteGuest; canConvert: boolean }) {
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
        </div>
        <div className="text-sm text-ink-2 md:text-right shrink-0 tabular-nums" data-guest-visits={g.visits}>
          <div><span className="font-semibold text-ink">{g.visits}</span> kunjungan · {rupiah(g.spent)}</div>
          <div className="text-xs text-ink-3">{g.last_visit ? `Terakhir ${tgl(g.last_visit)}` : "Belum ada booking"}</div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button type="button" className={smallBtn} onClick={() => setEditing((v) => !v)} disabled={pending}>
            {editing ? "Tutup" : "Ubah"}
          </button>
          {canConvert && !g.site_member_id && (
            <button type="button" className={smallBtn} onClick={convert} disabled={pending} data-guest-convert>
              Jadikan member
            </button>
          )}
        </div>
      </div>

      {editing && (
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
