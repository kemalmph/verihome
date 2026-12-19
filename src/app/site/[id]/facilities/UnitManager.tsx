"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createUnit, updateUnit, type UnitRow,
} from "@/lib/actions/coworking-actions";
import { setUnitMembersOnly } from "@/lib/actions/member-rules-actions";
import { setUnitListing } from "@/lib/actions/marketplace-listing-actions";
import { DESCRIPTION_MAX } from "@/lib/marketplace/listing-gate";
import { setUnitAmenities, type Amenity } from "@/lib/actions/amenity-actions";
import { AmenityPicker } from "./AmenityPicker";
import type { SitePhotoRow } from "@/lib/actions/site-photo-actions";
import { PhotoField, PhotoLightbox, flushQueue, photoSrc, type QueuedPhoto } from "@/components/site-photos/PhotoParts";
import {
  UNIT_TYPES, LETTING_MODES, UNIT_STATUSES, unitTypesFor, type SiteGroup,
  lettingModeLabel, unitStatusLabel, pricePeriodLabel, paymentStatusLabel,
} from "@/lib/coworking/taxonomy";
import type { UnitOccupancy } from "@/lib/actions/coworking-dashboard";
import { occupancyState, type OccupancyState } from "./occupancy";

const idr = (n: number) => new Intl.NumberFormat("id-ID").format(n);

/** Types that are always for members (owner's rule, 1 Dec 2026); mirrors lettable_units.requires_membership. */
const ALWAYS_MEMBERS = new Set(["private_room", "hot_desk"]);

type Filter = "all" | OccupancyState;
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "vacant", label: "Kosong" },
  { value: "occupied", label: "Terisi" },
  { value: "inactive", label: "Perbaikan / tidak aktif" },
];

export function UnitManager({ siteId, units, group = "workspace", canEdit = true, canMemberRules = false, canListing = false, costs = {}, photos = [], amenities = [], unitAmenities = {}, occupancy = {} }: {
  siteId: string; units: UnitRow[];
  /** Who holds each unit right now, by unit id (owner, 14 Dec 2026). */
  occupancy?: Record<string, UnitOccupancy>;
  /** The amenity types this site offers, and which are ticked on each unit (unit_amenities). */
  amenities?: Amenity[];
  unitAmenities?: Record<string, string[]>;
  /** The site's batch: the unit types offered (owner, 6 Dec 2026). */
  group?: SiteGroup;
  /** This site's unit photos (site_photos kind 'unit'); uploaded inside the unit form (owner, 7 Dec 2026). */
  photos?: SitePhotoRow[];
  /** HPP per unit id (20261205090000), for those who keep units. */
  costs?: Record<string, number>;
  /** site.units on this site. Without it the list is read-only (the actions refuse regardless). */
  canEdit?: boolean;
  /** site.member_rules — superstaff and above may tick a unit members-only. */
  canMemberRules?: boolean;
  /** site.settings — may show a unit on the marketplace (Tahap 1). */
  canListing?: boolean;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [listingId, setListingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [, startTransition] = useTransition();

  const refresh = () => startTransition(() => router.refresh());

  async function submit(
    fd: FormData, fn: (f: FormData) => Promise<{ error?: string; id?: string }>, queue: QueuedPhoto[] = [],
    amenityIds?: { before: string[]; after: string[] },
  ) {
    setError("");
    fd.set("site_id", siteId);
    fd.delete("amenity");
    const res = await fn(fd);
    if (res?.error) { setError(res.error); return false; }
    // The unit's amenities, saved with it when the ticks changed.
    const unitId = res?.id ?? (fd.get("id") as string | null);
    if (amenityIds && unitId && !sameSet(amenityIds.before, amenityIds.after)) {
      const r = await setUnitAmenities(siteId, unitId, amenityIds.after);
      if (r?.error) { setError(`Unit tersimpan, tapi fasilitasnya gagal disimpan: ${r.error}`); refresh(); return false; }
    }
    // Photos picked while creating: the unit exists now, send them.
    if (res?.id && queue.length) {
      const err = await flushQueue(siteId, "unit", { unit_id: res.id }, queue);
      if (err) setError(`Unit tersimpan, tapi sebagian foto gagal diunggah: ${err}`);
    }
    refresh();
    return true;
  }
  const photosOf = (unitId: string) => photos.filter((p) => p.unit_id === unitId);
  const amenitiesOf = (unitId: string) => unitAmenities[unitId] ?? [];
  const labelOf = (id: string) => amenities.find((a) => a.id === id)?.label ?? id;
  const tickedIn = (fd: FormData) => fd.getAll("amenity").map(String);

  const stateOf = (u: UnitRow) => occupancyState(u.status, occupancy[u.id]);
  const countOf = (f: Filter) => f === "all" ? units.length : units.filter((u) => stateOf(u) === f).length;
  // The unit being edited stays in the list whatever the filter, so saving a
  // status change does not make the form vanish mid-edit.
  const shown = filter === "all" ? units : units.filter((u) => stateOf(u) === filter || u.id === editingId);

  // Grouped by type so a site with forty desks does not read as forty rows of noise.
  const grouped = UNIT_TYPES
    .map((t) => ({ type: t.value, label: t.label, rows: shown.filter((u) => u.unit_type === t.value) }))
    .filter((g) => g.rows.length > 0);

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden">
      <div className="flex items-start justify-between gap-4 p-6 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-ink">Unit</h2>
          <p className="text-sm text-ink-3 mt-0.5">
            Apa pun di site ini yang menghasilkan uang dari ruang
          </p>
        </div>
        {canEdit && !adding && (
          <button
            onClick={() => { setAdding(true); setEditingId(null); setError(""); }}
            className="px-3 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong whitespace-nowrap"
          >
            Tambah unit
          </button>
        )}
      </div>

      {error && (
        <p className="mx-6 mb-4 text-sm text-[#8c3a2c] bg-[#fbeeec] border border-[#e2b3ab] rounded px-3 py-2">
          {error}
        </p>
      )}

      {adding && (
        <div className="mx-6 mb-6">
          <UnitForm
            mode="create"
            siteId={siteId}
            group={group}
            onCancel={() => setAdding(false)}
            amenities={amenities}
            onSubmit={async (fd, queue) => {
              if (await submit(fd, createUnit, queue, { before: [], after: tickedIn(fd) })) setAdding(false);
            }}
          />
        </div>
      )}

      {units.length === 0 && !adding ? (
        <div className="px-6 pb-10 pt-4 text-center">
          <p className="text-ink font-semibold">Belum ada unit</p>
          <p className="text-ink-3 text-sm mt-1 max-w-md mx-auto">
            {group === "residence"
              ? "Kamar, bed di kamar bersama, atau unit apartemen."
              : "Meja, ruang rapat, lot ritel, atau area kafe."}{" "}
            Tipe menyebut wujudnya; cara sewa menyebut bagaimana ia disewakan.
          </p>
        </div>
      ) : (
        <div className="border-t border-[#e8e3e0] @container">
          {/* Free or taken right now (owner, 14 Dec 2026). */}
          {units.length > 0 && (
            <div className="px-6 py-3 flex flex-wrap gap-2" role="group" aria-label="Saring unit" data-unit-filter>
              {FILTERS.map((f) => (
                <button key={f.value} type="button" onClick={() => setFilter(f.value)} aria-pressed={filter === f.value}
                  className={`text-sm px-3 py-1 rounded-full border whitespace-nowrap ${filter === f.value
                    ? "bg-ink text-white border-ink"
                    : "bg-white text-ink-2 border-line-strong hover:bg-canvas"}`}>
                  {f.label} <span className="tabular-nums opacity-70">{countOf(f.value)}</span>
                </button>
              ))}
            </div>
          )}
          {grouped.length === 0 && (
            <p className="px-6 py-8 text-center text-sm text-ink-3 border-t border-[#e8e3e0]">Tidak ada unit dengan status ini.</p>
          )}
          {grouped.map((g) => (
            <div key={g.type}>
              <div className="px-6 py-2 bg-canvas text-xs font-semibold uppercase tracking-wide text-ink-3">
                {g.label} · {g.rows.length}
              </div>
              {g.rows.map((u) =>
                editingId === u.id ? (
                  <div key={u.id} className="px-6 py-4 bg-[#faf9f8]">
                    <UnitForm
                      mode="edit"
                      siteId={siteId}
                      group={group}
                      unit={u}
                      photos={photosOf(u.id)}
                      onPhotosChanged={refresh}
                      cost={costs[u.id] ?? 0}
                      amenities={amenities}
                      ticked={amenitiesOf(u.id)}
                      onCancel={() => setEditingId(null)}
                      onSubmit={async (fd) => {
                        fd.set("id", u.id);
                        const after = tickedIn(fd);
                        if (await submit(fd, updateUnit, [], { before: amenitiesOf(u.id), after })) setEditingId(null);
                      }}
                    />
                  </div>
                ) : (
                  // Narrow: two lines — what the unit is, then price, status and
                  // actions. Side by side once the list itself is 48rem wide
                  // (container query, not a screen breakpoint): the sidebar eats
                  // part of the screen, so on an iPad in portrait the list was
                  // past `sm` yet too narrow — the name column was squeezed to a
                  // word per line and the price overlapped the facility chips.
                  <div key={u.id}>
                  <div
                    data-unit-row={u.name}
                    className="px-6 py-3 border-t border-[#e8e3e0] flex flex-col gap-2 @3xl:flex-row @3xl:items-center @3xl:gap-4 hover:bg-[#faf9f8]"
                  >
                    <div className="flex gap-3 @3xl:gap-4 @3xl:flex-1 min-w-0">
                    <UnitThumb siteId={siteId} list={photosOf(u.id)} name={u.name}
                      onAdd={canEdit ? () => { setEditingId(u.id); setAdding(false); setError(""); } : undefined} />
                    <div className="flex-1 min-w-0 self-center">
                      <div className="font-medium text-ink">
                        {u.name}
                        {u.floor && <span className="text-ink-3 font-normal"> · {u.floor}</span>}
                      </div>
                      <div className="text-xs text-ink-3 mt-0.5">
                        {lettingModeLabel(u.letting_mode)} · kapasitas {u.capacity}
                        {u.size_sqm ? ` · ${u.size_sqm} m²` : ""}
                      </div>
                      <ul className="flex flex-wrap gap-1 mt-1.5" data-unit-amenities={u.name}>
                        {amenitiesOf(u.id).length
                          ? amenitiesOf(u.id).map((id) => (
                              <li key={id} className="text-[11px] px-2 py-0.5 rounded-full border border-line bg-cream text-ink-2">{labelOf(id)}</li>
                            ))
                          : <li className="text-[11px] text-ink-3">Belum ada fasilitas</li>}
                      </ul>
                      <OccupancyLine unit={u} occ={occupancy[u.id]} />
                    </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 @3xl:shrink-0">
                      <div className="text-sm tabular-nums text-ink-2 whitespace-nowrap">
                        {u.price === null
                          ? <span className="text-ink-3">belum ada harga</span>
                          : <>IDR {idr(Number(u.price))}<span className="text-ink-3">{pricePeriodLabel(u.letting_mode)}</span></>}
                        {canEdit && (costs[u.id] ?? 0) > 0 && (
                          <span className="block text-xs text-ink-3">HPP IDR {idr(costs[u.id])}{pricePeriodLabel(u.letting_mode)}</span>
                        )}
                      </div>

                      <OccupancyPill unit={u} occ={occupancy[u.id]} state={stateOf(u)} />

                      {canMemberRules ? (
                        <MembersOnlyToggle unit={u} onDone={refresh} onError={setError} />
                      ) : u.requires_membership && (
                        <span className="text-xs px-2 py-0.5 rounded-full border whitespace-nowrap bg-brand-soft text-brand-ink border-brand-light">
                          Khusus member
                        </span>
                      )}

                      {canListing ? (
                        <button type="button" data-unit-listing-toggle={u.name}
                          onClick={() => setListingId(listingId === u.id ? null : u.id)}
                          className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${u.listed_publicly
                            ? "bg-brand-soft text-brand-ink border-brand-light" : "bg-white text-ink-3 border-line-strong hover:bg-canvas"}`}>
                          {u.listed_publicly ? "Tayang di marketplace" : "Tidak tayang"}
                        </button>
                      ) : u.listed_publicly && (
                        <span className="text-xs px-2 py-0.5 rounded-full border whitespace-nowrap bg-brand-soft text-brand-ink border-brand-light">
                          Tayang di marketplace
                        </span>
                      )}

                      {canEdit && <div className="flex gap-2">
                        <button
                          onClick={() => { setEditingId(u.id); setAdding(false); setError(""); }}
                          className="text-sm text-brand-ink hover:underline"
                        >
                          Ubah
                        </button>
                      </div>}
                    </div>
                  </div>
                  {listingId === u.id && canListing && (
                    <UnitListingPanel unit={u} photoCount={photosOf(u.id).length}
                      onClose={() => setListingId(null)} onDone={() => { setListingId(null); refresh(); }} />
                  )}
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * The unit's first photo in its row, with how many there are; opens them in
 * a modal. Without a photo: an empty tile, which opens the unit form for
 * those who may edit it.
 */
function UnitThumb({ siteId, list, name, onAdd }: { siteId: string; list: SitePhotoRow[]; name: string; onAdd?: () => void }) {
  const [open, setOpen] = useState(false);
  const tile = "relative shrink-0 w-16 h-16 self-start @3xl:self-center";
  if (!list.length) {
    const empty = "w-16 h-16 rounded-xl border border-dashed border-line-strong bg-canvas flex items-center justify-center text-ink-3";
    return onAdd
      ? <button type="button" onClick={onAdd} className={`${tile} ${empty} hover:text-ink-2`} aria-label={`Tambah foto ${name}`} title="Tambah foto">
          <span className="material-symbols-outlined" aria-hidden>add_photo_alternate</span>
        </button>
      : <span className={`${tile} ${empty}`} aria-hidden><span className="material-symbols-outlined">image</span></span>;
  }
  const first = list[0];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Lihat foto ${name}`}
        className={`${tile} cursor-zoom-in`} data-unit-thumb={name} title={`${list.length} foto`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route */}
        <img src={photoSrc(siteId, `photo=${first.id}`)} alt={first.caption ?? `Foto ${name}`} loading="lazy"
          className="w-16 h-16 rounded-xl object-cover border border-line bg-canvas" />
        {list.length > 1 && (
          <span className="absolute -bottom-1 -right-1 text-[10px] font-semibold rounded-full bg-white border border-line px-1.5 shadow-sm text-ink-2">
            {list.length}
          </span>
        )}
      </button>
      {open && <PhotoLightbox siteId={siteId} list={list} start={0} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * "Tayang di marketplace" for one unit (Tahap 1): the public description and
 * the flag. The server refuses with every reason the gate finds — price,
 * ESTIMASI, description, photo — and they are listed here as they come back.
 */
function UnitListingPanel({ unit, photoCount, onClose, onDone }: {
  unit: UnitRow; photoCount: number; onClose: () => void; onDone: () => void;
}) {
  const [listed, setListed] = useState(unit.listed_publicly);
  const [description, setDescription] = useState(unit.public_description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  return (
    <form className="px-6 py-4 bg-[#faf9f8] border-t border-[#e8e3e0]" data-unit-listing={unit.name}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError(""); setProblems([]);
        const res = await setUnitListing(unit.id, { listed, description });
        setBusy(false);
        if ("error" in res) { setError(res.error); setProblems(("problems" in res && res.problems) || []); return; }
        onDone();
      }}>
      <p className="text-sm font-semibold text-ink">Marketplace · {unit.name}</p>
      <p className="text-xs text-ink-3 mt-0.5">
        Tampil di halaman publik site bila harganya bukan ESTIMASI, ada deskripsi, dan ada minimal satu foto ({photoCount} foto sekarang).
      </p>
      <label className="block mt-3 text-sm text-ink-2">
        Deskripsi untuk publik
        <textarea name="public_description" value={description} maxLength={DESCRIPTION_MAX} rows={3}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink" />
        <span className="block text-xs text-ink-3 text-right tabular-nums">{description.length}/{DESCRIPTION_MAX}</span>
      </label>
      <label className="mt-2 inline-flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" name="listed" checked={listed} onChange={(e) => setListed(e.target.checked)} className="rounded border-line-strong" />
        Tayang di marketplace
      </label>
      {error && (
        <div className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2" data-listing-error>
          {error}
          {problems.length > 0 && <ul className="list-disc ml-5 mt-1">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60">
          {busy ? "Menyimpan…" : "Simpan"}
        </button>
        <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas">Batal</button>
      </div>
    </form>
  );
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * The members-only checkbox. A type that is always for members shows it
 * ticked and locked: the rule is the database's (a generated column), not a
 * setting anyone can untick here.
 */
function MembersOnlyToggle({ unit, onDone, onError }: {
  unit: UnitRow; onDone: () => void; onError: (m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  // Shown at once, and put back if the server refuses.
  const [on, setOn] = useState(unit.requires_membership);
  const forced = ALWAYS_MEMBERS.has(unit.unit_type);
  return (
    <label
      className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${forced ? "text-ink-3" : "text-ink-2"}`}
      title={forced ? "Wajib untuk tipe unit ini" : "Hanya member yang bisa memesan unit ini"}
    >
      <input
        type="checkbox"
        checked={forced || on}
        disabled={forced || busy}
        onChange={async (e) => {
          const want = e.target.checked;
          setOn(want);
          setBusy(true);
          const res = await setUnitMembersOnly(unit.id, want);
          setBusy(false);
          if (!("success" in res) || !res.success) {
            setOn(!want);
            onError(("error" in res && res.error) || "Gagal menyimpan.");
            return;
          }
          onDone();
        }}
        className="rounded border-line-strong"
      />
      Khusus member
    </label>
  );
}

/**
 * Free or taken right now (owner, 14 Dec 2026). "Tersedia" used to show here,
 * which only meant lettable — a let room read as free. Now: Kosong / Terisi,
 * a seat count for shared units, or the status itself when the unit is not
 * lettable.
 */
function OccupancyPill({ unit, occ, state }: { unit: UnitRow; occ?: UnitOccupancy; state: OccupancyState }) {
  const held = occ?.current.length ?? 0;
  const shared = occ && !occ.exclusive;
  const tone =
    state === "vacant" ? "bg-success-soft text-success-ink border-success-line"
    : state === "occupied" ? "bg-brand-soft text-brand-ink border-brand-light"
    : unit.status === "maintenance" ? "bg-[#fdf4e3] text-[#7a5518] border-[#e4c894]"
    : "bg-[#efeae8] text-ink-3 border-line-strong";
  const label =
    state === "inactive" ? unitStatusLabel(unit.status)
    : shared && held > 0 ? `${held}/${occ.capacity} terisi`
    : state === "occupied" ? "Terisi"
    : "Kosong";
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${tone}`} data-unit-occupancy={state}>
      {label}
    </span>
  );
}

const JKT = "Asia/Jakarta";
const ymdJkt = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: JKT }).format(d);
/**
 * "pukul 14.00" when it falls today (Jakarta), else "31 Jan 2027". An end
 * reads as the last day held: a lease to 31 Jan ends at 1 Feb 00.00 Jakarta
 * (half-open range), so one millisecond is taken off before the date is read.
 */
function when(iso: string, isEnd = false) {
  const d = new Date(iso);
  if (ymdJkt(d) === ymdJkt(new Date()))
    return `pukul ${new Intl.DateTimeFormat("id-ID", { timeZone: JKT, hour: "2-digit", minute: "2-digit" }).format(d)}`;
  const day = isEnd ? new Date(d.getTime() - 1) : d;
  return new Intl.DateTimeFormat("id-ID", { timeZone: JKT, day: "numeric", month: "short", year: "numeric" }).format(day);
}

/** Who is in the unit now and until when; otherwise who comes next. */
function OccupancyLine({ unit, occ }: { unit: UnitRow; occ?: UnitOccupancy }) {
  if (!occ || unit.status !== "available") return null;
  const now = occ.current;
  if (now.length === 1) {
    const r = now[0];
    return (
      <p className="text-xs text-ink-2 mt-1.5" data-unit-tenant={unit.name}>
        <span className="font-medium text-ink">{r.tenant}</span>
        <span className="text-ink-3"> · s.d. {when(r.ends_at, true)}</span>
        {r.payment_status !== "paid" && <span className="text-brand-ink"> · {paymentStatusLabel(r.payment_status)}</span>}
      </p>
    );
  }
  if (now.length > 1) {
    const names = now.slice(0, 3).map((r) => r.tenant).join(", ");
    return (
      <p className="text-xs text-ink-2 mt-1.5" data-unit-tenant={unit.name}>
        <span className="font-medium text-ink">{names}</span>
        {now.length > 3 && <span className="text-ink-3"> +{now.length - 3} lainnya</span>}
      </p>
    );
  }
  if (occ.next_up) {
    return (
      <p className="text-xs text-ink-3 mt-1.5">
        Berikutnya: {occ.next_up.tenant}, mulai {when(occ.next_up.starts_at)}
      </p>
    );
  }
  return null;
}

function UnitForm({
  mode, siteId, group, unit, cost = 0, photos = [], onPhotosChanged, amenities = [], ticked = [], onSubmit, onCancel,
}: {
  /** The site's amenity types, and those ticked on this unit. */
  amenities?: Amenity[];
  ticked?: string[];
  mode: "create" | "edit";
  siteId: string;
  group: SiteGroup;
  unit?: UnitRow;
  cost?: number;
  /** Edit: the unit's saved photos (sent at once when picked). */
  photos?: SitePhotoRow[];
  onPhotosChanged?: () => void;
  /** Create: the photos picked come along, to be sent once the unit exists. */
  onSubmit: (fd: FormData, queue: QueuedPhoto[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  // The site's batch, plus the unit's own type if it is outside it (a site
  // whose type changed): editing must not silently change a unit's type.
  const offered = [
    ...unitTypesFor(group),
    ...UNIT_TYPES.filter((t) => t.value === unit?.unit_type && !unitTypesFor(group).some((o) => o.value === t.value)),
  ];

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit(new FormData(e.currentTarget), queue);
        setBusy(false);
      }}
      className="border border-line rounded-2xl p-4 bg-white shadow-card"
      data-unit-form={mode}
    >
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <L label="Nama" className="col-span-2">
          <input name="name" required defaultValue={unit?.name ?? ""} placeholder={group === "residence" ? "Kamar 101" : "Desk A-12"} className={i} />
        </L>
        <L label="Tipe">
          <select name="unit_type" defaultValue={unit?.unit_type ?? offered[0].value} className={i}>
            {offered.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </L>
        <L label="Cara sewa">
          <select name="letting_mode" defaultValue={unit?.letting_mode ?? "monthly"} className={i}>
            {LETTING_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </L>
        <L label="Kapasitas">
          <input type="number" name="capacity" min={1} step={1} defaultValue={unit?.capacity ?? 1} className={i} />
        </L>
        <L label="Harga (IDR)" hint="Kosongkan bila belum ditentukan">
          <input name="price" inputMode="numeric" defaultValue={unit?.price ?? ""} className={i} />
        </L>
        <L label="HPP (IDR)" hint="Biaya per jam/hari/bulan, per kursi — untuk margin">
          <input name="cost_price" inputMode="numeric" defaultValue={cost || ""} className={i} />
        </L>
        <L label="Lantai">
          <input name="floor" defaultValue={unit?.floor ?? ""} className={i} />
        </L>
        <L label="Luas (m²)">
          <input name="size_sqm" inputMode="decimal" defaultValue={unit?.size_sqm ?? ""} className={i} />
        </L>
        {mode === "edit" && (
          <L label="Status" hint="Kelayakan disewakan, bukan terisi atau tidak">
            <select name="status" defaultValue={unit?.status ?? "available"} className={i}>
              {UNIT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </L>
        )}
        <L label="Catatan" className="col-span-2 md:col-span-4">
          <input name="notes" defaultValue={unit?.notes ?? ""} className={i} />
        </L>
      </div>

      <div className="mt-4 pt-4 border-t border-line" data-unit-amenity-picker={unit?.name ?? "baru"}>
        <span className="block text-xs font-medium text-ink mb-2">Fasilitas di unit ini</span>
        {amenities.length
          ? <AmenityPicker all={amenities} checked={ticked} columns="grid-cols-2 md:grid-cols-4" />
          : <p className="text-xs text-ink-3">Belum ada jenis fasilitas. Tambahkan lewat Facility Types di bawah.</p>}
      </div>

      <div className="mt-4 pt-4 border-t border-line" data-unit-photos={unit?.name ?? "baru"}>
        {mode === "edit" && unit
          ? <PhotoField siteId={siteId} kind="unit" target={{ unit_id: unit.id }} photos={photos} onChanged={onPhotosChanged} label="Foto unit" />
          : <PhotoField siteId={siteId} kind="unit" photos={[]} queue={queue} onQueue={setQueue} label="Foto unit" />}
      </div>

      <div className="flex gap-3 mt-4">
        <button
          type="submit"
          disabled={busy}
          className="px-3 py-1.5 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60"
        >
          {busy ? "Menyimpan…" : mode === "create" ? "Tambah" : "Simpan"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas"
        >
          Batal
        </button>
      </div>
    </form>
  );
}

const i =
  "w-full border border-line-strong rounded-lg px-2.5 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand";

function L({
  label, hint, className = "", children,
}: {
  label: string; hint?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-xs font-medium text-ink mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-ink-3 mt-0.5">{hint}</span>}
    </label>
  );
}
