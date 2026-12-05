/**
 * A bundle's HPP worked out part by part (5 Dec 2026), the same way on the
 * create form and in the list: each unit for its length, each item by its
 * quantity, each amenity's cost, each extra cost line. Pure; no server.
 */

export interface CostLine {
  kind: "unit" | "item" | "amenity" | "extra";
  label: string;
  /** "3 jam", "5 pcs", "1 paket". */
  qty: string;
  /** Cost of one, or null for an amenity / extra line (a single amount). */
  each: number | null;
  subtotal: number;
}

export interface CostInput {
  units: { name: string; letting_mode: string; qty: number; cost_price: number }[];
  items: { name: string; unit: string; qty: number; cost_price: number }[];
  amenities: { label: string; cost: number }[];
  extras: { description: string; amount: number }[];
}

const num = (n: number) => n.toLocaleString("id-ID");

export function bundleCostLines(c: CostInput): CostLine[] {
  const lines: CostLine[] = [];
  for (const u of c.units) {
    lines.push({
      kind: "unit", label: u.name,
      qty: `${num(u.qty)} ${u.letting_mode === "hourly" ? "jam" : "hari"}`,
      each: u.cost_price, subtotal: Math.round(u.cost_price * u.qty),
    });
  }
  for (const i of c.items) {
    lines.push({ kind: "item", label: i.name, qty: `${num(i.qty)} ${i.unit}`, each: i.cost_price, subtotal: Math.round(i.cost_price * i.qty) });
  }
  for (const a of c.amenities) {
    lines.push({ kind: "amenity", label: a.label, qty: "per paket", each: null, subtotal: Math.round(a.cost) });
  }
  for (const e of c.extras) {
    lines.push({ kind: "extra", label: e.description, qty: "per paket", each: null, subtotal: Math.round(e.amount) });
  }
  return lines;
}

export const KIND_LABEL: Record<CostLine["kind"], string> = {
  unit: "Unit", item: "Barang/jasa", amenity: "Fasilitas", extra: "Tambahan",
};

/**
 * Split an amount over parts in proportion to their weights, in whole
 * rupiah, the remainder on the last part so the parts add up exactly.
 * Equal shares when every weight is zero.
 */
export function splitByWeight(amount: number, weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const total = weights.reduce((s, w) => s + Math.max(0, w), 0);
  const ws = total > 0 ? weights.map((w) => Math.max(0, w) / total) : weights.map(() => 1 / n);
  const out = ws.map((w) => Math.floor(amount * w));
  out[n - 1] = amount - out.slice(0, n - 1).reduce((s, v) => s + v, 0);
  return out;
}

/** A bundle with units as the booking form needs it. */
export interface BookingBundle {
  id: string;
  name: string;
  price: number;
  /** Each unit with its length: hours for an hourly unit, days for a daily one. */
  units: { unit_id: string; qty: number }[];
  /** "5× Cappuccino, Snack, Lounge" — shown under the select. */
  includes: string;
}

export function toBookingBundle(b: {
  id: string; name: string; price: number;
  units: { unit_id: string; qty: number }[];
  components: { qty: number; name: string }[];
  amenities: { label: string }[];
}): BookingBundle {
  return {
    id: b.id, name: b.name, price: b.price,
    units: b.units.map((u) => ({ unit_id: u.unit_id, qty: u.qty })),
    includes: [
      ...b.components.map((c) => `${c.qty.toLocaleString("id-ID")}× ${c.name}`),
      ...b.amenities.map((a) => a.label),
    ].join(", "),
  };
}
