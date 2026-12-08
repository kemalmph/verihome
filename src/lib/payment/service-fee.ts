/**
 * Cosystem Pay service fee ("Biaya layanan"), owner 8 Dec 2026: a percentage
 * of the bill, clamped to a minimum and a maximum, the same for every payment
 * method. Set on /admin/settings (platform_settings.service_fee_*).
 *
 * The database function cosystem_pay_service_fee() is the authority; this
 * copy only draws examples on the settings page, and must compute the same.
 */
export interface ServiceFeeRate {
  pct: number;
  min: number;
  max: number;
}

export const DEFAULT_SERVICE_FEE: ServiceFeeRate = { pct: 2, min: 2000, max: 25000 };

/** Whole rupiah, half up, as Postgres round() does for numeric. */
export function serviceFee(amount: number, rate: ServiceFeeRate): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const raw = Math.round((amount * rate.pct) / 100);
  return Math.min(Math.max(raw, rate.min), rate.max);
}

/** Validates a rate as the CHECK on platform_settings does. Null when fine. */
export function serviceFeeRateError(rate: ServiceFeeRate): string | null {
  const { pct, min, max } = rate;
  if (![pct, min, max].every(Number.isFinite)) return "Isi ketiga angka.";
  if (pct < 0 || pct > 10) return "Persentase harus antara 0 dan 10.";
  if (!Number.isInteger(min) || !Number.isInteger(max)) return "Minimum dan maksimum harus rupiah bulat.";
  if (min < 0) return "Minimum tidak boleh negatif.";
  if (max < min) return "Maksimum tidak boleh lebih kecil dari minimum.";
  if (max > 1_000_000) return "Maksimum paling besar Rp1.000.000.";
  return null;
}
