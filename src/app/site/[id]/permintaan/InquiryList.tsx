"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchSelect } from "@/components/forms/SearchSelect";
import {
  linkInquiryMembership, markInquiryContacted, markInquiryLost, type InquiryRow,
} from "@/lib/actions/inquiry-actions";

const KIND_LABEL: Record<InquiryRow["kind"], string> = {
  visit: "Minta kunjungan", quote: "Minta penawaran", other: "Pertanyaan lain",
};
const STATUS: Record<InquiryRow["status"], { label: string; cls: string }> = {
  new: { label: "Baru", cls: "bg-brand-soft text-brand-ink" },
  contacted: { label: "Sudah dihubungi", cls: "bg-amber-50 text-amber-900 border border-amber-200" },
  converted: { label: "Jadi transaksi", cls: "bg-success-soft text-success-ink" },
  lost: { label: "Tidak jadi", cls: "bg-canvas text-ink-3" },
};
const CONVERTED_LABEL = { booking: "Booking", contract: "Kontrak", membership: "Membership" } as const;

const small =
  "inline-flex items-center rounded-full border border-line-strong bg-white px-3 py-1.5 text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-60";
const inputCls =
  "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";

const tgl = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${ymd}T00:00:00Z`));
const waktu = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    .format(new Date(iso));
/** wa.me wants digits with the country code: 08… becomes 628…. */
const waLink = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return `https://wa.me/${d.startsWith("0") ? `62${d.slice(1)}` : d}`;
};

export function InquiryList({
  siteSlug, rows, canBook, canMembers, memberships,
}: {
  siteSlug: string;
  rows: InquiryRow[];
  canBook: boolean;
  canMembers: boolean;
  memberships: { id: string; label: string }[];
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-ink-3 bg-white border border-line rounded-2xl p-6" data-inquiries-empty>Tidak ada permintaan di sini.</p>;
  }
  return (
    <ul className="space-y-3" data-inquiry-list>
      {rows.map((r) => (
        <InquiryCard key={r.id} r={r} siteSlug={siteSlug} canBook={canBook} canMembers={canMembers} memberships={memberships} />
      ))}
    </ul>
  );
}

function InquiryCard({
  r, siteSlug, canBook, canMembers, memberships,
}: {
  r: InquiryRow; siteSlug: string; canBook: boolean; canMembers: boolean; memberships: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<"" | "lost" | "membership">("");
  const [reason, setReason] = useState("");
  const [membership, setMembership] = useState("");
  const open = r.status === "new" || r.status === "contacted";
  // A room let by the hour or the day is a booking; monthly and lease is a contract.
  const mode = r.unit?.letting_mode;
  const bookable = !mode || mode === "hourly" || mode === "daily";
  const contractable = !mode || mode === "monthly" || mode === "lease";

  function run(fn: () => Promise<{ error?: string } | { success: true }>) {
    setError("");
    start(async () => {
      const res = await fn();
      if ("error" in res && res.error) { setError(res.error); return; }
      setPanel("");
      router.refresh();
    });
  }

  return (
    <li className="bg-white border border-line rounded-2xl shadow-card p-5" data-inquiry={r.id} data-inquiry-status={r.status}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">{r.guest.full_name}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
            <span className="text-xs text-ink-3">{KIND_LABEL[r.kind]}</span>
          </div>
          <div className="text-xs text-ink-3 mt-1 flex flex-wrap gap-x-3 gap-y-1">
            <a href={`mailto:${r.guest.email}`} className="underline">{r.guest.email}</a>
            {r.guest.phone && (
              <a href={waLink(r.guest.phone)} target="_blank" rel="noopener noreferrer" className="underline" data-inquiry-wa>
                WhatsApp {r.guest.phone}
              </a>
            )}
            <span>Masuk {waktu(r.created_at)}</span>
          </div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2 text-sm">
        <div><dt className="text-xs text-ink-3">Tentang</dt><dd className="text-ink">{r.unit?.name ?? r.plan?.name ?? "—"}</dd></div>
        <div><dt className="text-xs text-ink-3">Tanggal yang diinginkan</dt><dd className="text-ink">{r.preferred_date ? tgl(r.preferred_date) : "—"}</dd></div>
        {r.status === "converted" && r.converted_kind && (
          <div>
            <dt className="text-xs text-ink-3">Menjadi</dt>
            <dd className="text-ink" data-inquiry-converted={r.converted_kind}>
              {CONVERTED_LABEL[r.converted_kind]}{" "}
              {r.converted_label && r.converted_kind !== "membership"
                ? <Link href={`/site/booking/${r.converted_label}`} className="text-brand-ink underline">{r.converted_label}</Link>
                : r.converted_label}
            </dd>
          </div>
        )}
        {r.status === "lost" && r.lost_reason && (
          <div><dt className="text-xs text-ink-3">Alasan</dt><dd className="text-ink">{r.lost_reason}</dd></div>
        )}
      </dl>
      {r.message && <p className="mt-3 text-sm text-ink-2 whitespace-pre-line bg-canvas rounded-lg px-3 py-2">{r.message}</p>}
      {open && r.unit?.requires_membership && (
        <p className="mt-3 text-xs text-ink-3" data-inquiry-members-only>
          {r.unit.name} khusus member: daftarkan dulu sebagai member, lalu pilih &ldquo;Member site&rdquo; di form booking atau kontrak.
        </p>
      )}

      {open && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {r.status === "new" && (
            <button type="button" disabled={pending} className={small} data-inquiry-contacted
              onClick={() => run(() => markInquiryContacted(r.id))}>
              Sudah dihubungi
            </button>
          )}
          {canBook && bookable && (
            <Link href={`/site/${siteSlug}/calendar?permintaan=${r.id}`} className={small} data-inquiry-book>Buat booking</Link>
          )}
          {canBook && contractable && (
            <Link href={`/site/${siteSlug}/kontrak?permintaan=${r.id}#baru`} className={small} data-inquiry-contract>Buat kontrak</Link>
          )}
          {canMembers && (
            <button type="button" className={small} onClick={() => setPanel(panel === "membership" ? "" : "membership")} data-inquiry-membership>
              Tautkan membership
            </button>
          )}
          <button type="button" className={small} onClick={() => setPanel(panel === "lost" ? "" : "lost")} data-inquiry-lost>
            Tidak jadi
          </button>
        </div>
      )}

      {open && panel === "lost" && (
        <form className="mt-3 flex flex-wrap items-end gap-2" data-inquiry-lost-form
          onSubmit={(e) => { e.preventDefault(); run(() => markInquiryLost(r.id, reason)); }}>
          <label className="block flex-1 min-w-60">
            <span className="block text-xs text-ink-3 mb-1">Alasan</span>
            <input name="reason" required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder="Mis. harga tidak cocok, sudah dapat tempat lain" className={inputCls} />
          </label>
          <button type="submit" disabled={pending} className={small}>Simpan</button>
        </form>
      )}

      {open && panel === "membership" && (
        <form className="mt-3 flex flex-wrap items-end gap-2" data-inquiry-membership-form
          onSubmit={(e) => { e.preventDefault(); if (membership) run(() => linkInquiryMembership(r.id, membership)); }}>
          <div className="flex-1 min-w-60">
            <span className="block text-xs text-ink-3 mb-1">Membership yang dijual dari permintaan ini</span>
            <SearchSelect name="membership_id" value={membership} onChange={setMembership} className={inputCls}
              placeholder="Ketik kode atau nama member…" options={memberships.map((m) => ({ value: m.id, label: m.label }))} />
          </div>
          <button type="submit" disabled={pending || !membership} className={small}>Tautkan</button>
        </form>
      )}

      {error && <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">{error}</p>}
    </li>
  );
}
