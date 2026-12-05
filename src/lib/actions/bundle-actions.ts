"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";

/**
 * Bundles (20261201235000, 20261206090000): one price for several things
 * sold together — units, each for its own length; catalog items; site
 * amenities; and extra cost lines.
 *
 *   listBundles      front office (to sell) and back office (to keep).
 *   createBundle     site.catalog.
 *   setBundleStatus  site.catalog — retire or sell again; never deleted.
 *
 * Selling lives with the thing sold: a bundle without a unit is a line of a
 * walk-in sale (createSiteSale), one with units is a booking per unit
 * (createSiteReservation → create_bundle_bookings). Both read the bundle from
 * the database at the time of sale and copy it, so a later edit never
 * rewrites a sale.
 */

export interface BundleComponent {
  item_id: string;
  name: string;
  unit: string;
  qty: number;
  sell_price: number;
  /** 0 unless the viewer may see cost prices (site.catalog, site.revenue). */
  cost_price: number;
}

export interface BundleUnit {
  unit_id: string;
  name: string;
  letting_mode: string;
  price: number | null;
  exclusive_use: boolean;
  /** Hours (hourly unit) or days (daily unit). */
  qty: number;
  /** Per hour / per day. 0 unless the viewer may see cost. */
  cost_price: number;
}

export interface BundleAmenity { amenity_id: string; label: string; icon: string | null; cost: number }
export interface BundleExtraCost { description: string; amount: number }

export interface BundleRow {
  id: string;
  name: string;
  price: number;
  status: "active" | "retired";
  notes: string | null;
  units: BundleUnit[];
  components: BundleComponent[];
  /** Site amenities included; cost 0 unless the viewer may see cost. */
  amenities: BundleAmenity[];
  /** Extra cost lines. Empty unless the viewer may see cost. */
  extra_costs: BundleExtraCost[];
  /** What the units and items cost bought one by one, at today's prices. Null when a part has no price. */
  normal_price: number | null;
  /** Amenity costs + extra lines (site_bundles.extra_cost). 0 unless the viewer may see cost. */
  extra_cost: number;
  /** HPP of one bundle at today's costs. 0 unless the viewer may see cost. */
  cost: number;
}

const txt = (fd: FormData, k: string) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  return v === "" ? null : v;
};
const rupiahInt = (v: string | null) => {
  if (v === null) return null;
  const n = Number(v.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : null;
};
const one = <T,>(v: unknown) => (Array.isArray(v) ? (v[0] ?? null) : v) as T | null;

export async function listBundles(siteId: string, opts: { activeOnly?: boolean } = {}): Promise<BundleRow[]> {
  const access = await requireSiteAccess(siteId, ["site.reservations", "site.catalog"]);
  const seeCost = hasSitePermission(access.perms, ["site.catalog", "site.revenue"]);
  const admin = createAdminClient();
  let q = admin
    .from("site_bundles")
    .select(
      "id, name, price, status, notes, extra_cost, " +
      "site_bundle_units(qty, sort, lettable_units(id, name, letting_mode, price, exclusive_use, cost_price)), " +
      "site_bundle_items(qty, items(id, name, unit, sell_price, cost_price)), " +
      "site_bundle_amenities(cost, amenities(id, label, icon)), " +
      "site_bundle_costs(description, amount, sort)",
    )
    .eq("site_id", siteId)
    .order("status")
    .order("price");
  if (opts.activeOnly) q = q.eq("status", "active");
  const { data } = await q;

  type Raw = {
    id: string; name: string; price: number; status: string; notes: string | null; extra_cost: number;
    site_bundle_units: { qty: number; sort: number; lettable_units: unknown }[] | null;
    site_bundle_items: { qty: number; items: unknown }[] | null;
    site_bundle_amenities: { cost: number; amenities: unknown }[] | null;
    site_bundle_costs: { description: string; amount: number; sort: number }[] | null;
  };
  return ((data ?? []) as unknown as Raw[]).map((b) => {
    const units = [...(b.site_bundle_units ?? [])].sort((a, z) => a.sort - z.sort).map((r) => {
      const u = one<{ id: string; name: string; letting_mode: string; price: number | null; exclusive_use: boolean; cost_price: number }>(r.lettable_units)!;
      return {
        unit_id: u.id, name: u.name, letting_mode: u.letting_mode,
        price: u.price === null ? null : Number(u.price), exclusive_use: u.exclusive_use,
        qty: Number(r.qty), cost_price: seeCost ? Number(u.cost_price ?? 0) : 0,
      };
    });
    const components = (b.site_bundle_items ?? []).map((c) => {
      const i = one<{ id: string; name: string; unit: string; sell_price: number; cost_price: number }>(c.items)!;
      return {
        item_id: i.id, name: i.name, unit: i.unit, qty: Number(c.qty),
        sell_price: Number(i.sell_price), cost_price: seeCost ? Number(i.cost_price) : 0,
      };
    }).sort((a, z) => a.name.localeCompare(z.name));
    const amenities = (b.site_bundle_amenities ?? []).map((r) => {
      const a = one<{ id: string; label: string; icon: string | null }>(r.amenities)!;
      return { amenity_id: a.id, label: a.label, icon: a.icon, cost: seeCost ? Number(r.cost) : 0 };
    }).sort((a, z) => a.label.localeCompare(z.label));
    const extra_costs = seeCost
      ? [...(b.site_bundle_costs ?? [])].sort((a, z) => a.sort - z.sort).map((c) => ({ description: c.description, amount: Number(c.amount) }))
      : [];
    const unitPart = units.some((u) => u.price === null) ? null : units.reduce((n, u) => n + (u.price ?? 0) * u.qty, 0);
    const itemsPart = components.reduce((n, c) => n + c.qty * c.sell_price, 0);
    const extra = seeCost ? Number(b.extra_cost ?? 0) : 0;
    return {
      id: b.id, name: b.name, price: Number(b.price), status: b.status as BundleRow["status"], notes: b.notes,
      units, components, amenities, extra_costs,
      normal_price: unitPart === null ? null : Math.round(unitPart + itemsPart),
      extra_cost: extra,
      cost: seeCost
        ? Math.round(components.reduce((n, c) => n + c.qty * c.cost_price, 0)
            + units.reduce((n, u) => n + u.cost_price * u.qty, 0) + extra)
        : 0,
    };
  });
}

/** Reads a JSON array field; null when it is not one. */
function jsonArray(fd: FormData, k: string): unknown[] | null {
  try {
    const v = JSON.parse(String(fd.get(k) ?? "[]"));
    return Array.isArray(v) ? v : null;
  } catch { return null; }
}

/**
 * Form: name, price, notes, and four JSON lists —
 *   units       [{ "unit_id", "qty" }]       hours or days each
 *   components  [{ "item_id", "qty" }]
 *   amenities   [{ "amenity_id", "cost" }]   this site's amenities
 *   extra_costs [{ "description", "amount" }]
 */
export async function createBundle(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.catalog");
    const admin = createAdminClient();

    const name = txt(fd, "name");
    if (!name) return { error: "Nama paket harus diisi." };
    const price = rupiahInt(txt(fd, "price"));
    if (price === null || price < 0) return { error: "Harga paket harus rupiah bulat." };

    const rawItems = jsonArray(fd, "components");
    const rawUnits = jsonArray(fd, "units");
    const rawAmen = jsonArray(fd, "amenities");
    const rawCosts = jsonArray(fd, "extra_costs");
    if (!rawItems || !rawUnits || !rawAmen || !rawCosts) return { error: "Isi paket tidak terbaca." };

    // ── items ──
    const wanted = new Map<string, number>();
    for (const c of rawItems) {
      const id = String((c as { item_id?: unknown })?.item_id ?? "");
      const qty = Number((c as { qty?: unknown })?.qty);
      if (!id) continue;
      if (!Number.isFinite(qty) || qty <= 0 || qty > 10000 || Math.round(qty * 100) !== qty * 100) {
        return { error: "Jumlah tiap barang/jasa harus lebih dari 0." };
      }
      wanted.set(id, (wanted.get(id) ?? 0) + qty);
    }
    if (wanted.size > 0) {
      const { data: items } = await admin.from("items").select("id, site_id, status").in("id", [...wanted.keys()]);
      const byId = new Map((items ?? []).map((i) => [i.id as string, i]));
      for (const id of wanted.keys()) {
        const i = byId.get(id);
        if (!i || (i.site_id !== null && i.site_id !== siteId) || i.status !== "active") return { error: "Not found." };
      }
    }

    // ── units ──
    const unitRows: { unit_id: string; qty: number }[] = [];
    for (const r of rawUnits) {
      const id = String((r as { unit_id?: unknown })?.unit_id ?? "");
      if (!id) continue;
      if (unitRows.some((x) => x.unit_id === id)) return { error: "Unit yang sama dimasukkan dua kali. Atur lamanya di satu baris." };
      unitRows.push({ unit_id: id, qty: Number((r as { qty?: unknown })?.qty) });
    }
    if (unitRows.length > 10) return { error: "Paket berisi paling banyak 10 unit." };
    if (unitRows.length > 0) {
      const { data: us } = await admin.from("lettable_units")
        .select("id, site_id, name, letting_mode").in("id", unitRows.map((r) => r.unit_id));
      const byId = new Map((us ?? []).map((u) => [u.id as string, u]));
      for (const r of unitRows) {
        const u = byId.get(r.unit_id);
        if (!u || u.site_id !== siteId) return { error: "Not found." };
        if (u.letting_mode !== "hourly" && u.letting_mode !== "daily") {
          return { error: `${u.name} disewakan per bulan / kontrak dan tidak bisa masuk paket.` };
        }
        const whole = u.letting_mode === "daily";
        if (!Number.isFinite(r.qty) || r.qty <= 0 || r.qty > 744 || (whole && !Number.isInteger(r.qty))
            || (!whole && Math.round(r.qty * 2) !== r.qty * 2)) {
          return { error: whole ? `Lama sewa ${u.name} harus jumlah hari bulat.` : `Lama sewa ${u.name} dalam jam, kelipatan setengah jam.` };
        }
      }
    }

    // ── amenities: this site's only ──
    const amenRows: { amenity_id: string; cost: number }[] = [];
    for (const r of rawAmen) {
      const id = String((r as { amenity_id?: unknown })?.amenity_id ?? "");
      if (!id) continue;
      if (amenRows.some((x) => x.amenity_id === id)) return { error: "Fasilitas yang sama dimasukkan dua kali." };
      const cost = rupiahInt(String((r as { cost?: unknown })?.cost ?? "0") || "0") ?? NaN;
      if (!Number.isFinite(cost) || cost < 0) return { error: "HPP fasilitas harus rupiah bulat." };
      amenRows.push({ amenity_id: id, cost });
    }
    if (amenRows.length > 0) {
      const { data: sa } = await admin.from("site_amenities")
        .select("amenity_id").eq("site_id", siteId).in("amenity_id", amenRows.map((r) => r.amenity_id));
      const have = new Set((sa ?? []).map((r) => r.amenity_id as string));
      if (amenRows.some((r) => !have.has(r.amenity_id))) return { error: "Fasilitas itu tidak ada di site ini." };
    }

    // ── extra cost lines: a description and an amount, both required ──
    const costRows: { description: string; amount: number }[] = [];
    for (const r of rawCosts) {
      const description = String((r as { description?: unknown })?.description ?? "").trim();
      const amountRaw = String((r as { amount?: unknown })?.amount ?? "").trim();
      if (!description && !amountRaw) continue;
      const amount = rupiahInt(amountRaw);
      if (!description) return { error: "Setiap HPP tambahan perlu keterangan." };
      if (amount === null || amount <= 0) return { error: `Jumlah HPP tambahan "${description}" harus rupiah lebih dari 0.` };
      costRows.push({ description, amount });
    }

    if (unitRows.length === 0 && wanted.size === 0 && amenRows.length === 0) {
      return { error: "Paket harus berisi unit, barang/jasa, atau fasilitas." };
    }
    if (unitRows.length === 1 && wanted.size === 0 && amenRows.length === 0) {
      return { error: "Tambahkan barang/jasa, fasilitas, atau unit lain; satu unit saja cukup dijual sebagai booking biasa." };
    }
    if (unitRows.length === 0 && wanted.size === 0) {
      return { error: "Paket tanpa unit dijual lewat penjualan barang & jasa, jadi harus berisi minimal satu barang/jasa." };
    }

    const extraCost = costRows.reduce((n, c) => n + c.amount, 0) + amenRows.reduce((n, a) => n + a.cost, 0);
    const { data: b, error } = await admin.from("site_bundles").insert({
      site_id: siteId, name, price, extra_cost: extraCost,
      notes: txt(fd, "notes"), created_by: access.actor.userId,
    }).select("id").single();
    if (error || !b) {
      if (error?.code === "23505") return { error: `Sudah ada paket bernama "${name}".` };
      return { error: error?.message ?? "Paket gagal disimpan." };
    }
    const writes = await Promise.all([
      wanted.size ? admin.from("site_bundle_items").insert([...wanted].map(([item_id, qty]) => ({ bundle_id: b.id, item_id, qty }))) : null,
      unitRows.length ? admin.from("site_bundle_units").insert(unitRows.map((r, i) => ({ bundle_id: b.id, site_id: siteId, unit_id: r.unit_id, qty: r.qty, sort: i }))) : null,
      amenRows.length ? admin.from("site_bundle_amenities").insert(amenRows.map((r) => ({ bundle_id: b.id, ...r }))) : null,
      costRows.length ? admin.from("site_bundle_costs").insert(costRows.map((r, i) => ({ bundle_id: b.id, ...r, sort: i }))) : null,
    ]);
    const failed = writes.find((w) => w?.error);
    if (failed?.error) {
      await admin.from("site_bundles").delete().eq("id", b.id);
      return { error: failed.error.message };
    }
    revalidatePath(`/site/${siteId}/prices`);
    return { success: true as const, id: b.id as string };
  });
}

export async function setBundleStatus(bundleId: string, status: string) {
  return siteGuard(async () => {
    // Guard first: a refusal must not depend on what else was sent.
    const access = await requireRecordAccess("bundle", bundleId, "site.catalog");
    if (status !== "active" && status !== "retired") return { error: "Status tidak dikenal." };
    const { error } = await createAdminClient().from("site_bundles").update({ status }).eq("id", bundleId);
    if (error) return { error: error.message };
    revalidatePath(`/site/${access.siteId}/prices`);
    return { success: true as const };
  });
}
