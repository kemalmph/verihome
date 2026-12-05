"use client";

import { SearchSelect } from "@/components/forms/SearchSelect";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSiteReservation } from "@/lib/actions/site-booking-actions";
import { unitTypeLabel, pricePeriodLabel } from "@/lib/coworking/taxonomy";
import { DiscountFields } from "@/components/forms/DiscountFields";

const inputCls =
  "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";

const idr = (n: number) => `IDR ${Math.round(n).toLocaleString("id-ID")}`;

function Field({
  label, hint, className = "", children,
}: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium text-ink mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}

export interface BookableUnit {
  id: string;
  name: string;
  unit_type: string;
  letting_mode: string;
  exclusive_use: boolean;
  capacity: number;
  price: number | null;
  /** Only members may book it: a private office, a hot desk, or a unit ticked members-only. */
  requires_membership: boolean;
}

/** An active membership at the site, for booking a members-only unit. */
export interface BookingMember {
  id: string;
  holder: string;
  member_contact: string | null;
  plan_name: string | null;
  starts_on: string;
  ends_on: string;
  /** Linked to a member account: the booking can go on their folio (20261202090000). */
  site_member_id?: string | null;
  /** The member's group, for "folio perusahaan". */
  group_name?: string | null;
}

/** A bundle with a unit: fixes the unit, the length and the price (20261201235000). */
export interface BookingBundle {
  id: string;
  name: string;
  price: number;
  unit_id: string;
  /** Hours for an hourly unit, days for a daily one. */
  unit_qty: number;
  /** "5× Cappuccino, 5× Snack" — shown under the select. */
  includes: string;
}

/** Minutes since midnight from "HH:MM"; NaN when unreadable. */
const minutes = (hhmm: string) => {
  const m = hhmm.match(/^(\d{2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

/** Whole days from one YYYY-MM-DD to another, both included. */
const daysInclusive = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1;

/**
 * Front-office booking: a meeting room or studio by the hour, a hot desk by
 * the day, for someone who may have no account. The price shown is an
 * estimate; the database computes the one that is stored.
 */
export function NewBookingForm({
  siteId, siteSlug, units, members, defaultDay, openingTime, closingTime, bundles = [], canManualDiscount = false,
}: {
  /** site.billing: may give a manual discount; a voucher anyone may use. */
  canManualDiscount?: boolean;
  /** Active bundles with a unit; picking one fixes unit, length and price. */
  bundles?: BookingBundle[];
  siteId: string;
  siteSlug: string;
  /** Units let by the hour or by the day, available. */
  units: BookableUnit[];
  /** Active memberships at the site. */
  members: BookingMember[];
  defaultDay: string;
  openingTime: string | null;
  closingTime: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [unitId, setUnitId] = useState(units[0]?.id ?? "");
  const [date, setDate] = useState(defaultDay);
  const [from, setFrom] = useState("10:00");
  const [to, setTo] = useState("12:00");
  const [lastDay, setLastDay] = useState(defaultDay);
  const [seats, setSeats] = useState(1);
  const [memberId, setMemberId] = useState("");
  const [bundleId, setBundleId] = useState("");
  const [folio, setFolio] = useState<"" | "member" | "group">("");
  const chosen = members.find((m) => m.id === memberId) ?? null;

  const bundle = bundles.find((b) => b.id === bundleId) ?? null;
  const unit = units.find((u) => u.id === (bundle?.unit_id ?? unitId)) ?? null;
  const hourly = unit?.letting_mode === "hourly";
  const hours = openingTime && closingTime
    ? `${openingTime.slice(0, 5)}–${closingTime.slice(0, 5)}`
    : null;

  // With a bundle the end follows from its length.
  const bundleEnd = useMemo(() => {
    if (!bundle || !unit) return null;
    if (unit.letting_mode === "hourly") {
      const m = minutes(from) + Math.round(bundle.unit_qty * 60);
      if (!Number.isFinite(m) || m > 24 * 60) return null;
      return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    }
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + bundle.unit_qty - 1);
    return d.toISOString().slice(0, 10);
  }, [bundle, unit, from, date]);

  const estimate = useMemo(() => {
    if (!unit || unit.price === null) return null;
    const n = unit.exclusive_use ? 1 : Math.max(1, seats || 1);
    if (bundle) return { total: bundle.price * n, what: `paket ${bundle.name}` };
    if (hourly) {
      const len = (minutes(to) - minutes(from)) / 60;
      return len > 0 ? { total: unit.price * len * n, what: `${len.toLocaleString("id-ID")} jam` } : null;
    }
    const d = daysInclusive(date, lastDay);
    return d > 0 ? { total: unit.price * d * n, what: `${d} hari` } : null;
  }, [unit, hourly, from, to, date, lastDay, seats, bundle]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    // The daily form names its first day "start_date"; the hourly one "date".
    if (!hourly) fd.set("start_date", date);
    const res = await createSiteReservation(siteId, fd);
    setBusy(false);
    if (!("success" in res) || !res.success) { setError(("error" in res && res.error) || "Booking gagal disimpan."); return; }
    // Straight to the booking, where items and documents are added; the
    // calendar refreshes behind it.
    if (res.code) router.push(`/site/booking/${res.code}`);
    else { setOpen(false); router.refresh(); }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong whitespace-nowrap"
      >
        Booking baru
      </button>
    );
  }

  if (units.length === 0) {
    return (
      <div className="w-full bg-white border border-line rounded-2xl p-6 max-w-3xl shadow-card">
        <h2 className="text-lg font-semibold text-ink mb-1">Booking baru</h2>
        <p className="text-sm text-ink-3">
          Belum ada unit yang disewakan per jam atau per hari. Tambahkan dulu di
          halaman site — misalnya ruang rapat atau studio (Per jam), atau hot
          desk (Harian).
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mt-4 px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas"
        >
          Tutup
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="w-full bg-white border border-line rounded-2xl p-6 max-w-3xl shadow-card">
      <h2 className="text-lg font-semibold text-ink mb-1">Booking baru</h2>
      <p className="text-sm text-ink-3 mb-5">
        Ruang rapat dan studio per jam, hot desk per hari. Booking tersimpan
        sebagai <em>menunggu</em> dan belum lunas sampai pembayarannya dicatat.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {bundles.length > 0 && (
          <Field label="Paket (opsional)" hint={bundle ? `Termasuk: ${bundle.includes}` : "Paket menentukan unit, lama sewa, dan harga"} className="sm:col-span-2">
            <select name="bundle_id" value={bundleId} onChange={(e) => { setBundleId(e.target.value); setSeats(1); }} className={inputCls}>
              <option value="">— tanpa paket —</option>
              {bundles.map((b) => (
                <option key={b.id} value={b.id}>{b.name} · {idr(b.price)}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Unit" className="sm:col-span-2">
          <select
            name="unit_id"
            value={bundle?.unit_id ?? unitId}
            disabled={!!bundle}
            onChange={(e) => { setUnitId(e.target.value); setSeats(1); }}
            className={inputCls}
          >
            {units.map((u) => (
              <option key={u.id} value={u.id} disabled={u.price === null}>
                {u.name} · {unitTypeLabel(u.unit_type)}{u.requires_membership ? " · khusus member" : ""} ·{" "}
                {u.price === null ? "belum ada harga" : `${idr(u.price)}${pricePeriodLabel(u.letting_mode)}`}
              </option>
            ))}
          </select>
        </Field>

        {/* Members only: the booker is a member chosen from the list — they
            register first, on the Members page. Other units take any name,
            and a member may still be chosen so the booking counts against
            their membership. */}
        {unit?.requires_membership && members.length === 0 ? (
          <div className="sm:col-span-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {unit.name} khusus member, dan belum ada member aktif di site ini.{" "}
            <Link href={`/site/${siteSlug}/members`} className="underline font-medium">Daftarkan member dulu</Link>.
          </div>
        ) : (
          <Field
            label={unit?.requires_membership ? "Member" : "Member (opsional)"}
            hint={unit?.requires_membership
              ? "Unit ini khusus member. Belum terdaftar? Daftarkan dulu di halaman Member."
              : "Pilih bila pemesannya member; kosongkan untuk tamu umum"}
            className="sm:col-span-2"
          >
            <SearchSelect
              name="membership_id"
              value={memberId}
              required={unit?.requires_membership}
              onChange={(v) => { setMemberId(v); setFolio(""); }}
              className={inputCls}
              emptyLabel={unit?.requires_membership ? undefined : "— bukan member —"}
              placeholder="Ketik nama member…"
              options={members.map((m) => ({
                value: m.id,
                label: `${m.holder}${m.plan_name ? ` · ${m.plan_name}` : ""} · s/d ${m.ends_on}`,
              }))}
            />
          </Field>
        )}

        {chosen?.site_member_id && (
          <Field label="Pembayaran" className="sm:col-span-2"
            hint={folio ? "Masuk folio sebagai tagihan tertunda; jadi tagihan saat ruangan selesai dipakai." : undefined}>
            <select name="folio" value={folio} onChange={(e) => setFolio(e.target.value as typeof folio)} className={inputCls}>
              <option value="">Belum lunas — dibayar di halaman booking</option>
              <option value="member">Tagihkan ke folio member (bayar belakangan)</option>
              {chosen.group_name && <option value="group">Tagihkan ke folio perusahaan: {chosen.group_name}</option>}
            </select>
          </Field>
        )}

        {!memberId && !unit?.requires_membership && (
          <>
            <Field label="Nama pemesan">
              <input name="tenant_name" required className={inputCls} placeholder="Nama orang atau perusahaan" />
            </Field>
            <Field label="Kontak" hint="Nomor WhatsApp atau email">
              <input name="tenant_contact" className={inputCls} />
            </Field>
          </>
        )}

        {hourly ? (
          <>
            <Field label="Tanggal" hint={hours ? `Jam operasional ${hours}` : "Waktu Jakarta"} className="sm:col-span-2">
              <input type="date" name="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Mulai">
              <input type="time" name="start_time" required step={1800} value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Selesai" hint={bundle ? `${bundle.unit_qty.toLocaleString("id-ID")} jam, dari paket` : undefined}>
              {bundle
                ? <input type="time" readOnly value={bundleEnd ?? ""} className={`${inputCls} bg-canvas`} aria-label="Selesai" />
                : <input type="time" name="end_time" required step={1800} value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} />}
            </Field>
          </>
        ) : (
          <>
            <Field label="Tanggal mulai">
              <input type="date" required value={date} onChange={(e) => { setDate(e.target.value); if (lastDay < e.target.value) setLastDay(e.target.value); }} className={inputCls} />
            </Field>
            <Field label="Tanggal terakhir" hint={bundle ? `${bundle.unit_qty} hari, dari paket` : "Termasuk hari ini; sama dengan tanggal mulai untuk satu hari"}>
              {bundle
                ? <input type="date" readOnly value={bundleEnd ?? ""} className={`${inputCls} bg-canvas`} aria-label="Tanggal terakhir" />
                : <input type="date" name="end_date" required min={date} value={lastDay} onChange={(e) => setLastDay(e.target.value)} className={inputCls} />}
            </Field>
          </>
        )}

        {unit && !unit.exclusive_use && (
          <Field label="Jumlah kursi" hint={`Kapasitas ${unit.capacity} kursi`}>
            <input
              type="number" name="seats" min={1} max={unit.capacity} required
              value={seats} onChange={(e) => setSeats(parseInt(e.target.value, 10) || 1)}
              className={inputCls}
            />
          </Field>
        )}

        <Field label="Catatan" className="sm:col-span-2">
          <textarea name="notes" rows={2} className={inputCls} />
        </Field>
      </div>

      <DiscountFields canManual={canManualDiscount} labelClass="block text-sm font-medium text-ink mb-1" fieldClass={inputCls} className="mt-4" />

      {estimate && (
        <p className="mt-4 text-sm text-ink-2">
          Perkiraan total: <span className="font-semibold text-ink tabular-nums whitespace-nowrap">{idr(estimate.total)}</span>
          <span className="text-ink-3"> · {estimate.what}{unit && !unit.exclusive_use && seats > 1 ? ` × ${seats} kursi` : ""}</span>
          {chosen && !bundle && (
            <span className="block text-xs text-ink-3 mt-1">
              Sebelum jatah bulanan membership (Flex / jam ruang rapat) dan diskon member — keduanya dihitung otomatis saat disimpan.
            </span>
          )}
        </p>
      )}

      {error && (
        <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex gap-3 mt-6">
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60"
        >
          {busy ? "Menyimpan…" : "Simpan booking"}
        </button>
        <button
          type="button"
          onClick={() => { setOpen(false); setError(""); }}
          className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas"
        >
          Batal
        </button>
      </div>
    </form>
  );
}
