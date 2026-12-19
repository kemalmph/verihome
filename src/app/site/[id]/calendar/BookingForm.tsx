"use client";

import { SearchSelect } from "@/components/forms/SearchSelect";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSiteReservation } from "@/lib/actions/site-booking-actions";
import { unitTypeLabel, pricePeriodLabel } from "@/lib/coworking/taxonomy";
import { DiscountFields } from "@/components/forms/DiscountFields";
import type { BookingBundle } from "@/lib/coworking/bundle-cost";
import { GuestFields } from "@/components/forms/GuestFields";
import { guestOptions } from "@/lib/actions/guest-actions";
import { pill } from "@/components/brand/styles";

const inputCls =
  "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";

/** The counter's white pill, beside pill.primarySm (Reception). */
const secondarySm =
  "inline-flex items-center rounded-full border border-line-strong bg-white px-4 py-2.5 text-sm font-semibold text-ink-2 hover:bg-canvas";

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

/** A bundle with units (20261201235000, 20261206090000): fixes the units, their lengths and the price. */
export type { BookingBundle } from "@/lib/coworking/bundle-cost";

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
  siteId, siteSlug, units, members, defaultDay, openingTime, closingTime, bundles: allBundles = [], canManualDiscount = false,
  guests = [], embedded = false,
  initialGuestId = "", initialUnitId = "", initialDate, inquiryId, defaultOpen = false,
}: {
  /**
   * Prefill from a marketplace inquiry (/site/[id]/permintaan): the guest,
   * unit and day it asked about. inquiryId goes along as a hidden field so
   * the inquiry is marked converted once the booking is saved.
   */
  initialGuestId?: string;
  initialUnitId?: string;
  initialDate?: string;
  inquiryId?: string;
  /** Start with the form open, not the button. */
  defaultOpen?: boolean;
  /**
   * Inside a Reception counter (owner, 12 Dec 2026): the same pill button
   * as the counter's other buttons, and the form opens in the counter's own
   * box, without a second card and title.
   */
  embedded?: boolean;
  /** The site's guest list (site_guests), for a booker who is not a member. */
  guests?: { id: string; label: string }[];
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
  const [open, setOpen] = useState(defaultOpen);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [unitId, setUnitId] = useState(
    units.some((u) => u.id === initialUnitId) ? initialUnitId : (units[0]?.id ?? ""),
  );
  const [date, setDate] = useState(initialDate || defaultDay);
  const [from, setFrom] = useState("10:00");
  const [to, setTo] = useState("12:00");
  const [lastDay, setLastDay] = useState(initialDate || defaultDay);
  const [seats, setSeats] = useState(1);
  const [memberId, setMemberId] = useState("");
  const [guestId, setGuestId] = useState(initialGuestId);
  // The guest list as loaded with the page; "Muat ulang" fetches it again,
  // for a guest who has just filled the QR form at the desk.
  const [guestList, setGuestList] = useState(guests);
  const [reloading, setReloading] = useState(false);
  async function reloadGuests() {
    setReloading(true);
    try { setGuestList(await guestOptions(siteId)); } catch { /* keep what is shown */ }
    setReloading(false);
  }
  const [bundleId, setBundleId] = useState("");
  const [folio, setFolio] = useState<"" | "member" | "group">("");
  const chosen = members.find((m) => m.id === memberId) ?? null;

  // Only bundles whose every unit can be booked here.
  const byUnit = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const bundles = useMemo(
    () => allBundles.filter((b) => b.units.every((x) => byUnit.get(x.unit_id)?.price != null)),
    [allBundles, byUnit],
  );
  const bundle = bundles.find((b) => b.id === bundleId) ?? null;
  // A bundle books each of its units at its own time ("jadwal per unit").
  const parts = bundle ? bundle.units.map((x) => ({ ...x, unit: byUnit.get(x.unit_id)! })) : [];
  const [slots, setSlots] = useState<Record<string, { date: string; time: string }>>({});
  const slot = (uid: string) => slots[uid] ?? { date, time: from };
  const setSlot = (uid: string, patch: Partial<{ date: string; time: string }>) =>
    setSlots((s) => ({ ...s, [uid]: { ...(s[uid] ?? { date, time: from }), ...patch } }));

  const unit = bundle ? null : (units.find((u) => u.id === unitId) ?? null);
  const hourly = unit?.letting_mode === "hourly";
  const requiresMembership = bundle ? parts.some((p) => p.unit.requires_membership) : !!unit?.requires_membership;
  const membersOnlyName = bundle ? parts.find((p) => p.unit.requires_membership)?.unit.name : unit?.name;
  // Seats: a shared unit alone, or a bundle whose every unit is shared.
  const shared = bundle ? parts.every((p) => !p.unit.exclusive_use) : !!unit && !unit.exclusive_use;
  const capacity = bundle ? Math.min(...parts.map((p) => p.unit.capacity)) : (unit?.capacity ?? 1);
  const hours = openingTime && closingTime
    ? `${openingTime.slice(0, 5)}–${closingTime.slice(0, 5)}`
    : null;

  const estimate = (() => {
    const n = shared ? Math.max(1, seats || 1) : 1;
    if (bundle) return { total: bundle.price * n, what: `paket ${bundle.name}` };
    if (!unit || unit.price === null) return null;
    if (hourly) {
      const len = (minutes(to) - minutes(from)) / 60;
      return len > 0 ? { total: unit.price * len * n, what: `${len.toLocaleString("id-ID")} jam` } : null;
    }
    const d = daysInclusive(date, lastDay);
    return d > 0 ? { total: unit.price * d * n, what: `${d} hari` } : null;
  })();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    // The daily form names its first day "start_date"; the hourly one "date".
    if (!bundle && !hourly) fd.set("start_date", date);
    const res = await createSiteReservation(siteId, fd);
    setBusy(false);
    if (!("success" in res) || !res.success) { setError(("error" in res && res.error) || "Booking gagal disimpan."); return; }
    // Straight to the booking, where items and documents are added; the
    // calendar refreshes behind it.
    if (res.code) router.push(`/site/booking/${res.code}`);
    else { setOpen(false); router.refresh(); }
  }

  // The open form: its own card on the calendar, the counter's cream box
  // (like "Penjualan baru") at the front office.
  const box = embedded
    ? "w-full border border-line rounded-2xl p-5 bg-cream-2"
    : "w-full bg-white border border-line rounded-2xl p-6 max-w-3xl shadow-card";

  if (!open) {
    if (embedded) {
      return (
        <button type="button" onClick={() => setOpen(true)} className={pill.primarySm} data-open-booking>
          Booking baru
        </button>
      );
    }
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
      <div className={box}>
        {!embedded && <h2 className="text-lg font-semibold text-ink mb-1">Booking baru</h2>}
        <p className="text-sm text-ink-3">
          Belum ada unit yang disewakan per jam atau per hari. Tambahkan dulu di
          halaman site — misalnya ruang rapat atau studio (Per jam), atau hot
          desk (Harian).
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={embedded ? `mt-4 ${secondarySm}` : "mt-4 px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas"}
        >
          Tutup
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className={box} data-booking-form>
      {inquiryId && <input type="hidden" name="inquiry_id" value={inquiryId} />}
      {!embedded && <h2 className="text-lg font-semibold text-ink mb-1">Booking baru</h2>}
      <p className="text-sm text-ink-3 mb-5">
        Ruang rapat dan studio per jam, hot desk per hari. Booking tersimpan
        sebagai <em>menunggu</em> dan belum lunas sampai pembayarannya dicatat.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {bundles.length > 0 && (
          <Field label="Paket (opsional)" hint={bundle ? (bundle.includes ? `Termasuk: ${bundle.includes}` : undefined) : "Paket menentukan unit, lama sewa, dan harga"} className="sm:col-span-2">
            <select name="bundle_id" value={bundleId} onChange={(e) => { setBundleId(e.target.value); setSeats(1); }} className={inputCls}>
              <option value="">— tanpa paket —</option>
              {bundles.map((b) => (
                <option key={b.id} value={b.id}>{b.name} · {idr(b.price)}</option>
              ))}
            </select>
          </Field>
        )}
        {!bundle && (
          <Field label="Unit" className="sm:col-span-2">
            <select
              name="unit_id"
              value={unitId}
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
        )}

        {/* Members only: the booker is a member chosen from the list — they
            register first, on the Members page. Other units take any name,
            and a member may still be chosen so the booking counts against
            their membership. */}
        {requiresMembership && members.length === 0 ? (
          <div className="sm:col-span-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {membersOnlyName} khusus member, dan belum ada member aktif di site ini.{" "}
            <Link href={`/site/${siteSlug}/members`} className="underline font-medium">Daftarkan member dulu</Link>.
          </div>
        ) : (
          <Field
            label={requiresMembership ? "Member" : "Member (opsional)"}
            hint={requiresMembership
              ? "Unit ini khusus member. Belum terdaftar? Daftarkan dulu di halaman Member."
              : "Pilih bila pemesannya member; kosongkan untuk tamu umum"}
            className="sm:col-span-2"
          >
            <SearchSelect
              name="membership_id"
              value={memberId}
              required={requiresMembership}
              onChange={(v) => { setMemberId(v); setFolio(""); }}
              className={inputCls}
              emptyLabel={requiresMembership ? undefined : "— bukan member —"}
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

        {/* Not a member: a guest (owner, 11 Dec 2026) — picked from the
            guest list, or typed and added to it. Full name and email
            required; the same email is found again next time. */}
        {!memberId && !requiresMembership && (
          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-line p-4" data-booking-guest>
            <p className="sm:col-span-2 text-sm font-medium text-ink -mb-1">Tamu (bukan member)</p>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3 -mt-2">
              <span>Tamu bisa mengisi datanya sendiri lewat <Link href={`/site/${siteSlug}/formulir`} className="underline">kode QR tamu</Link>, lalu dipilih di sini.</span>
              <button type="button" onClick={reloadGuests} disabled={reloading} className="underline disabled:opacity-60" data-reload-guests>
                {reloading ? "Memuat…" : "Muat ulang daftar tamu"}
              </button>
            </div>
            {guestList.length > 0 && (
              <Field label="Tamu terdaftar" hint="Sudah ada di daftar tamu? Pilih di sini." className="sm:col-span-2">
                <SearchSelect
                  name="guest_id"
                  value={guestId}
                  onChange={setGuestId}
                  className={inputCls}
                  emptyLabel="— tamu baru —"
                  placeholder="Ketik nama atau email tamu…"
                  options={guestList.map((g) => ({ value: g.id, label: g.label }))}
                />
              </Field>
            )}
            {!guestId && (
              <GuestFields prefix="guest_" inputCls={inputCls} labelCls="block text-sm font-medium text-ink mb-1" />
            )}
          </div>
        )}

        {bundle ? (
          <div className="sm:col-span-2 space-y-3" data-bundle-slots>
            <p className="text-sm font-medium text-ink">Jadwal tiap unit</p>
            {parts.map(({ unit: u, qty, unit_id }) => {
              const sl = slot(unit_id);
              const isHourly = u.letting_mode === "hourly";
              let end: string | null;
              if (isHourly) {
                const m = minutes(sl.time) + Math.round(qty * 60);
                end = Number.isFinite(m) && m <= 24 * 60
                  ? `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` : null;
              } else {
                const d = new Date(`${sl.date}T00:00:00Z`);
                d.setUTCDate(d.getUTCDate() + qty - 1);
                end = Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
              }
              return (
                <div key={unit_id} data-bundle-slot={u.name} className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-line p-3">
                  <div className="sm:col-span-3 text-sm text-ink">
                    <span className="font-semibold">{u.name}</span>
                    <span className="text-ink-3"> · {qty.toLocaleString("id-ID")} {isHourly ? "jam" : "hari"}</span>
                  </div>
                  <Field label={isHourly ? "Tanggal" : "Tanggal mulai"} hint={isHourly && hours ? `Jam operasional ${hours}` : undefined}>
                    <input type="date" name={`slot_date_${unit_id}`} required value={sl.date}
                      onChange={(e) => setSlot(unit_id, { date: e.target.value })} className={inputCls} />
                  </Field>
                  {isHourly && (
                    <Field label="Mulai">
                      <input type="time" name={`slot_time_${unit_id}`} required step={1800} value={sl.time}
                        onChange={(e) => setSlot(unit_id, { time: e.target.value })} className={inputCls} />
                    </Field>
                  )}
                  <Field label={isHourly ? "Selesai" : "Tanggal terakhir"} hint="Dari paket">
                    <input type={isHourly ? "time" : "date"} readOnly value={end ?? ""} className={`${inputCls} bg-canvas`}
                      aria-label={`Selesai ${u.name}`} />
                  </Field>
                </div>
              );
            })}
          </div>
        ) : hourly ? (
          <>
            <Field label="Tanggal" hint={hours ? `Jam operasional ${hours}` : "Waktu Jakarta"} className="sm:col-span-2">
              <input type="date" name="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Mulai">
              <input type="time" name="start_time" required step={1800} value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Selesai">
              <input type="time" name="end_time" required step={1800} value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} />
            </Field>
          </>
        ) : (
          <>
            <Field label="Tanggal mulai">
              <input type="date" required value={date} onChange={(e) => { setDate(e.target.value); if (lastDay < e.target.value) setLastDay(e.target.value); }} className={inputCls} />
            </Field>
            <Field label="Tanggal terakhir" hint="Termasuk hari ini; sama dengan tanggal mulai untuk satu hari">
              <input type="date" name="end_date" required min={date} value={lastDay} onChange={(e) => setLastDay(e.target.value)} className={inputCls} />
            </Field>
          </>
        )}

        {shared && (
          <Field label={bundle ? "Jumlah orang" : "Jumlah kursi"} hint={bundle ? `Harga paket × jumlah orang · kapasitas ${capacity} kursi` : `Kapasitas ${capacity} kursi`}>
            <input
              type="number" name="seats" min={1} max={capacity} required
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
          <span className="text-ink-3"> · {estimate.what}{shared && seats > 1 ? ` × ${seats} ${bundle ? "orang" : "kursi"}` : ""}</span>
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
          className={embedded ? pill.primarySm : "px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60"}
        >
          {busy ? "Menyimpan…" : "Simpan booking"}
        </button>
        <button
          type="button"
          onClick={() => { setOpen(false); setError(""); }}
          className={embedded ? secondarySm : "px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas"}
        >
          Batal
        </button>
      </div>
    </form>
  );
}
