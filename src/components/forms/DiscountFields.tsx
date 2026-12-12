"use client";

import { useState } from "react";

/**
 * Discount and voucher code on every transaction (20261205090000; owner,
 * 12 Dec 2026: "field diskon pada tiap transaksi, kode voucher di sebelah,
 * tidak perlu diisi"). Always shown, both optional. Plain form fields:
 * discount_value, discount_kind (amount | percent), discount_reason,
 * voucher_code. The server works out the amounts; this only collects them.
 *
 * A manual discount stays site.billing's (finance, superstaff, owner): for
 * anyone else the field is shown but disabled, and the server refuses it
 * anyway. The reason appears once a discount is typed, and is required then.
 */
export function DiscountFields({
  canManual, labelClass, fieldClass, className = "",
}: {
  canManual: boolean;
  labelClass: string;
  fieldClass: string;
  className?: string;
}) {
  const [kind, setKind] = useState<"amount" | "percent">("amount");
  const [value, setValue] = useState("");
  const hasDiscount = canManual && /[1-9]/.test(value);

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${className}`} data-discount-fields>
      <div className="block">
        <span className={labelClass}>Diskon</span>
        <div className="flex gap-2">
          <input name="discount_value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)}
            disabled={!canManual} className={`${fieldClass} flex-1 min-w-0 disabled:opacity-60`}
            placeholder={canManual ? (kind === "percent" ? "mis. 10" : "mis. 50.000") : "Hanya finance / superstaff"}
            aria-label="Besar diskon" data-discount-value />
          <select name="discount_kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}
            disabled={!canManual} className={`${fieldClass} w-24 disabled:opacity-60`} aria-label="Jenis diskon">
            <option value="amount">Rp</option>
            <option value="percent">%</option>
          </select>
        </div>
      </div>
      <label className="block">
        <span className={labelClass}>Kode voucher</span>
        <input name="voucher_code" className={`${fieldClass} uppercase`} placeholder="Opsional" autoComplete="off" />
      </label>
      {hasDiscount && (
        <label className="block sm:col-span-2">
          <span className={labelClass}>Alasan diskon</span>
          <input name="discount_reason" required className={fieldClass} placeholder="mis. kompensasi AC mati, tamu langganan" />
        </label>
      )}
      <p className="sm:col-span-2 text-xs text-ink-3 -mt-2">
        Keduanya boleh dikosongkan. Diskon member (dari paket membership) dihitung otomatis pada booking; total akhir dihitung ulang di server.
      </p>
    </div>
  );
}
