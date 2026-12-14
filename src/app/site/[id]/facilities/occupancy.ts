import type { UnitOccupancy } from "@/lib/actions/coworking-dashboard";

/**
 * Where a unit stands right now, for the unit list and its filter (owner,
 * 14 Dec 2026).
 *
 * - inactive: not lettable (Perbaikan / Tidak aktif), whoever is in it.
 * - occupied: someone holds it now; a shared unit only when every seat is held.
 * - vacant: someone could take it now — an empty room, or a hot desk with
 *   seats left.
 *
 * Plain module, not "use server": the page and the client list both call it.
 */
export type OccupancyState = "vacant" | "occupied" | "inactive";

export function occupancyState(status: string, occ: UnitOccupancy | undefined): OccupancyState {
  if (status !== "available") return "inactive";
  const held = occ?.current.length ?? 0;
  if (!held) return "vacant";
  if (occ && !occ.exclusive && held < Math.max(occ.capacity, 1)) return "vacant";
  return "occupied";
}
