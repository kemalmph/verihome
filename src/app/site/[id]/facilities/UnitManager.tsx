"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createUnit, updateUnit, retireUnit, type UnitRow,
} from "@/lib/actions/coworking-actions";
import { setUnitMembersOnly } from "@/lib/actions/member-rules-actions";
import { setUnitAmenities, type Amenity } from "@/lib/actions/amenity-actions";
import { AmenityPicker } from "./AmenityPicker";
import type { SitePhotoRow } from "@/lib/actions/site-photo-actions";
import { PhotoField, PhotoLightbox, flushQueue, photoSrc, type QueuedPhoto } from "@/components/site-photos/PhotoParts";
import {
  UNIT_TYPES, LETTING_MODES, UNIT_STATUSES, unitTypesFor, type SiteGroup,
  lettingModeLabel, unitStatusLabel, pricePeriodLabel,
} from "@/lib/coworking/taxonomy";

const idr = (n: number) => new Intl.NumberFormat("id-ID").format(n);

/** Types that are always for members (owner's rule, 1 Dec 2026); mirrors lettable_units.requires_membership. */
const ALWAYS_MEMBERS = new Set(["private_room", "hot_desk"]);

export function UnitManager({ siteId, units, group = "workspace", canEdit = true, canMemberRules = false, costs = {}, photos = [], amenities = [], unitAmenities = {} }: {
  siteId: string; units: UnitRow[];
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
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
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

  async function onRetire(unit: UnitRow) {
    if (!confirm(
      `Nonaktifkan "${unit.name}"?\n\nUnit tidak dihapus — ia keluar dari kapasitas dan dashboard, ` +
      `tapi riwayat yang menunjuk padanya tetap utuh.`
    )) return;
    const fd = new FormData();
    fd.set("id", unit.id);
    await submit(fd, retireUnit);
  }

  // Grouped by type so a site with forty desks does not read as forty rows of noise.
  const grouped = UNIT_TYPES
    .map((t) => ({ type: t.value, label: t.label, rows: units.filter((u) => u.unit_type === t.value) }))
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
        <div className="border-t border-[#e8e3e0]">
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
                  // Phone: two lines — what the unit is, then price, status and
                  // actions. Side by side from sm up. On one line at phone width
                  // the name column was squeezed to nothing (text folded and
                  // overlapped) and the actions ran off the card.
                  <div
                    key={u.id}
                    data-unit-row={u.name}
                    className="px-6 py-3 border-t border-[#e8e3e0] flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4 hover:bg-[#faf9f8]"
                  >
                    <div className="flex gap-3 sm:gap-4 sm:flex-1 min-w-0">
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
                    </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <div className="text-sm tabular-nums text-ink-2 whitespace-nowrap">
                        {u.price === null
                          ? <span className="text-ink-3">belum ada harga</span>
                          : <>IDR {idr(Number(u.price))}<span className="text-ink-3">{pricePeriodLabel(u.letting_mode)}</span></>}
                        {canEdit && (costs[u.id] ?? 0) > 0 && (
                          <span className="block text-xs text-ink-3">HPP IDR {idr(costs[u.id])}{pricePeriodLabel(u.letting_mode)}</span>
                        )}
                      </div>

                      <UnitStatusPill status={u.status} />

                      {canMemberRules ? (
                        <MembersOnlyToggle unit={u} onDone={refresh} onError={setError} />
                      ) : u.requires_membership && (
                        <span className="text-xs px-2 py-0.5 rounded-full border whitespace-nowrap bg-brand-soft text-brand-ink border-brand-light">
                          Khusus member
                        </span>
                      )}

                      {canEdit && <div className="flex gap-2">
                        <button
                          onClick={() => { setEditingId(u.id); setAdding(false); setError(""); }}
                          className="text-sm text-brand-ink hover:underline"
                        >
                          Ubah
                        </button>
                        {u.status !== "retired" && (
                          <button
                            onClick={() => onRetire(u)}
                            className="text-sm text-[#8c3a2c] hover:underline"
                          >
                            Nonaktifkan
                          </button>
                        )}
                      </div>}
                    </div>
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
  const tile = "relative shrink-0 w-16 h-16 self-start sm:self-center";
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
      Khusus member{forced && " (wajib)"}
    </label>
  );
}

function UnitStatusPill({ status }: { status: string }) {
  const tone =
    status === "available" ? "bg-success-soft text-success-ink border-success-line"
    : status === "maintenance" ? "bg-[#fdf4e3] text-[#7a5518] border-[#e4c894]"
    : "bg-[#efeae8] text-ink-3 border-line-strong";
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${tone}`}>
      {unitStatusLabel(status)}
    </span>
  );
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
          : <p className="text-xs text-ink-3">Belum ada jenis fasilitas. Tambahkan lewat “Jenis fasilitas” di bagian Fasilitas.</p>}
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
