"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";

/**
 * Bundles (20261201235000): one price for several things sold together —
 * catalog items, optionally with one unit for a fixed length.
 *
 *   listBundles      front office (to sell) and back office (to keep).
 *   createBundle     site.catalog.
 *   setBundleStatus  site.catalog — retire or sell again; never deleted.
 *
 * Selling lives with the thing sold: a bundle without a unit is a line of a
 * walk-in sale (createSiteSale), one with a unit is a booking
 * (createSiteReservation). Both read the bundle from the database at the
 * time of sale and copy it, so a later edit never rewrites a sale.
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

export interface BundleRow {
  id: string;
  name: string;
  price: number;
  status: "active" | "retired";
  notes: string | null;
  unit: { id: string; name: string; letting_mode: string; price: number | null; exclusive_use: boolean } | null;
  /** Hours (hourly unit) or days (daily unit). */
  unit_qty: number | null;
  components: BundleComponent[];
  /** What the parts cost bought one by one, at today's prices. Null when a part has no price. */
  normal_price: number | null;
  /** Cost beyond items and unit (20261205090000). 0 unless the viewer may see cost. */
  extra_cost: number;
  /** HPP of one bundle at today's costs: items + unit for its length + extra. 0 unless the viewer may see cost. */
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

export async function listBundles(siteId: string, opts: { activeOnly?: boolean } = {}): Promise<BundleRow[]> {
  const access = await requireSiteAccess(siteId, ["site.reservations", "site.catalog"]);
  const seeCost = hasSitePermission(access.perms, ["site.catalog", "site.revenue"]);
  const admin = createAdminClient();
  let q = admin
    .from("site_bundles")
    .select("id, name, price, status, notes, unit_qty, extra_cost, lettable_units(id, name, letting_mode, price, exclusive_use, cost_price), site_bundle_items(qty, items(id, name, unit, sell_price, cost_price))")
    .eq("site_id", siteId)
    .order("status")
    .order("price");
  if (opts.activeOnly) q = q.eq("status", "active");
  const { data } = await q;
  const one = <T,>(v: unknown) => (Array.isArray(v) ? (v[0] ?? null) : v) as T | null;

  return (data ?? []).map((b) => {
    const uc = one<{ id: string; name: string; letting_mode: string; price: number | null; exclusive_use: boolean; cost_price: number }>(b.lettable_units);
    const u = uc ? { id: uc.id, name: uc.name, letting_mode: uc.letting_mode, price: uc.price, exclusive_use: uc.exclusive_use } : null;
    const components = ((b.site_bundle_items ?? []) as { qty: number; items: unknown }[]).map((c) => {
      const i = one<{ id: string; name: string; unit: string; sell_price: number; cost_price: number }>(c.items)!;
      return {
        item_id: i.id, name: i.name, unit: i.unit, qty: Number(c.qty),
        sell_price: Number(i.sell_price), cost_price: seeCost ? Number(i.cost_price) : 0,
      };
    }).sort((a, z) => a.name.localeCompare(z.name));
    const unitQty = b.unit_qty === null ? null : Number(b.unit_qty);
    const unitPart = u ? (u.price === null ? null : Number(u.price) * (unitQty ?? 0)) : 0;
    const itemsPart = components.reduce((n, c) => n + c.qty * c.sell_price, 0);
    return {
      id: b.id, name: b.name, price: Number(b.price), status: b.status as BundleRow["status"], notes: b.notes,
      unit: u ? { ...u, price: u.price === null ? null : Number(u.price) } : null,
      unit_qty: unitQty, components,
      normal_price: unitPart === null ? null : Math.round(unitPart + itemsPart),
      extra_cost: seeCost ? Number(b.extra_cost ?? 0) : 0,
      cost: seeCost
        ? Math.round(components.reduce((n, c) => n + c.qty * c.cost_price, 0)
            + Number(uc?.cost_price ?? 0) * (unitQty ?? 0) + Number(b.extra_cost ?? 0))
        : 0,
    };
  });
}

/**
 * Form: name, price, notes, unit_id + unit_qty (optional, together), and
 * components as JSON [{ "item_id": "…", "qty": 2 }, …].
 */
export async function createBundle(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.catalog");
    const admin = createAdminClient();

    const name = txt(fd, "name");
    if (!name) return { error: "Nama paket harus diisi." };
    const price = rupiahInt(txt(fd, "price"));
    if (price === null || price < 0) return { error: "Harga paket harus rupiah bulat." };
    const extraCost = rupiahInt(txt(fd, "extra_cost")) ?? 0;

    let raw: unknown;
    try { raw = JSON.parse(String(fd.get("components") ?? "[]")); } catch { return { error: "Isi paket tidak terbaca." }; }
    if (!Array.isArray(raw)) return { error: "Isi paket tidak terbaca." };
    const wanted = new Map<string, number>();
    for (const c of raw) {
      const id = String((c as { item_id?: unknown })?.item_id ?? "");
      const qty = Number((c as { qty?: unknown })?.qty);
      if (!id) continue;
      if (!Number.isFinite(qty) || qty <= 0 || qty > 10000 || Math.round(qty * 100) !== qty * 100) {
        return { error: "Jumlah tiap item harus lebih dari 0." };
      }
      wanted.set(id, (wanted.get(id) ?? 0) + qty);
    }

    const unitId = txt(fd, "unit_id");
    let unitQty: number | null = null;
    if (unitId) {
      const { data: u } = await admin.from("lettable_units")
        .select("id, site_id, name, letting_mode, status").eq("id", unitId).maybeSingle();
      if (!u || u.site_id !== siteId) return { error: "Not found." };
      if (u.letting_mode !== "hourly" && u.letting_mode !== "daily") {
        return { error: `${u.name} disewakan per bulan / kontrak dan tidak bisa masuk paket.` };
      }
      unitQty = Number(txt(fd, "unit_qty"));
      const whole = u.letting_mode === "daily";
      if (!Number.isFinite(unitQty) || unitQty <= 0 || unitQty > 744 || (whole && !Number.isInteger(unitQty))
          || (!whole && Math.round(unitQty * 2) !== unitQty * 2)) {
        return { error: whole ? "Lama sewa harus jumlah hari bulat." : "Lama sewa dalam jam, kelipatan setengah jam." };
      }
    }
    if (!unitId && wanted.size < 1) return { error: "Paket harus berisi unit atau minimal satu item." };
    if (unitId && wanted.size < 1) return { error: "Tambahkan minimal satu barang atau jasa; unit saja cukup dijual sebagai booking biasa." };

    if (wanted.size > 0) {
      const { data: items } = await admin.from("items").select("id, site_id, status").in("id", [...wanted.keys()]);
      const byId = new Map((items ?? []).map((i) => [i.id as string, i]));
      for (const id of wanted.keys()) {
        const i = byId.get(id);
        if (!i || (i.site_id !== null && i.site_id !== siteId) || i.status !== "active") return { error: "Not found." };
      }
    }

    const { data: b, error } = await admin.from("site_bundles").insert({
      site_id: siteId, name, price, unit_id: unitId, unit_qty: unitQty, extra_cost: extraCost,
      notes: txt(fd, "notes"), created_by: access.actor.userId,
    }).select("id").single();
    if (error || !b) {
      if (error?.code === "23505") return { error: `Sudah ada paket bernama "${name}".` };
      return { error: error?.message ?? "Paket gagal disimpan." };
    }
    if (wanted.size > 0) {
      const { error: ce } = await admin.from("site_bundle_items")
        .insert([...wanted].map(([item_id, qty]) => ({ bundle_id: b.id, item_id, qty })));
      if (ce) {
        await admin.from("site_bundles").delete().eq("id", b.id);
        return { error: ce.message };
      }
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
