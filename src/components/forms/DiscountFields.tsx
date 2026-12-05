"use client";

import { useState } from "react";

/**
 * Voucher code and, for site.billing, a manual discount with its reason
 * (20261205090000). Plain form fields: voucher_code, discount_value,
 * discount_kind (amount | percent), discount_reason. The server works out
 * the amounts; this only collects them. Collapsed until asked for.
 */
export function DiscountFields({
  canManual, labelClass, fieldClass, className = "",
}: {
  canManual: boolean;
  labelClass: string;
  fieldClass: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"amount" | "percent">("amount");

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className={`text-sm font-semibold text-brand-ink hover:underline ${className}`}>
        + Voucher{canManual ? " / diskon" : ""}
      </button>
    );
  }
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${className}`} data-discount-fields>
      <label className="block">
        <span className={labelClass}>Kode voucher</span>
        <input name="voucher_code" className={`${fieldClass} uppercase`} placeholder="Opsional" autoComplete="off" />
      </label>
      {canManual && (
        <>
          <div className="block">
            <span className={labelClass}>Diskon manual</span>
            <div className="flex gap-2">
              <input name="discount_value" inputMode="decimal" className={`${fieldClass} flex-1`}
                placeholder={kind === "percent" ? "mis. 10" : "mis. 50.000"} aria-label="Besar diskon manual" />
              <select name="discount_kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}
                className={`${fieldClass} w-24`} aria-label="Jenis diskon manual">
                <option value="amount">Rp</option>
                <option value="percent">%</option>
              </select>
            </div>
          </div>
          <label className="block sm:col-span-2">
            <span className={labelClass}>Alasan diskon manual</span>
            <input name="discount_reason" className={fieldClass} placeholder="Wajib bila ada diskon manual" />
          </label>
        </>
      )}
      <p className="sm:col-span-2 text-xs text-ink-3">
        Diskon member (dari paket membership) dihitung otomatis pada booking. Total akhir dihitung ulang di server.
      </p>
    </div>
  );
}
