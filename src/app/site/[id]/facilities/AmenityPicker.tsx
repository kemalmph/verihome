"use client";

import type { Amenity } from "@/lib/actions/amenity-actions";
import { AMENITY_CATEGORY_LABEL } from "@/lib/coworking/taxonomy";

const CATEGORY_LABEL: Record<string, string> = AMENITY_CATEGORY_LABEL;

/** The site's amenity types grouped by category, for the pickers below. */
export function byCategory(all: Amenity[]) {
  return all.reduce<Record<string, Amenity[]>>((acc, a) => {
    (acc[a.category] ??= []).push(a);
    return acc;
  }, {});
}

/**
 * Checkboxes named "amenity", one per type, grouped by category. Used inside
 * a form: the building's amenities (AmenityManager) and a unit's (the unit
 * form in UnitManager, owner 9 Dec 2026).
 */
export function AmenityPicker({ all, checked, onChange, columns = "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" }: {
  all: Amenity[];
  checked: string[];
  onChange?: (id: string, on: boolean) => void;
  columns?: string;
}) {
  return (
    <div className={`grid ${columns} gap-x-6 gap-y-4`}>
      {Object.entries(byCategory(all)).map(([cat, list]) => (
        <div key={cat}>
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-3 mb-2">
            {CATEGORY_LABEL[cat] ?? cat}
          </div>
          <div className="space-y-1.5">
            {list.map((a) => (
              <label key={a.id} className="flex items-center gap-2 text-sm text-ink-2">
                <input
                  type="checkbox"
                  name="amenity"
                  value={a.id}
                  defaultChecked={checked.includes(a.id)}
                  onChange={onChange ? (e) => onChange(a.id, e.target.checked) : undefined}
                  className="rounded border-line-strong"
                />
                {a.label}
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
