"use client";

import { useState, useTransition, useMemo } from "react";
import { computePrice } from "@/lib/pricing";
import type { PricingTier } from "@/lib/pricing";

export interface ShortStayRateData {
  price_per_night:         number | null;
  price_per_night_weekend: number | null;
  price_per_week:          number | null;
  price_per_month:         number | null;
  min_nights:              number | null;
  max_nights:              number | null;
  cleaning_fee:            number | null;
  security_deposit:        number | null;
  check_in_time:           string;
  check_out_time:          string;
  buffer_days:             number;
  active:                  boolean;
}

/**
 * Commission lives on `properties`, not `short_stay_rates`, but it is edited
 * here because it is a pricing decision — and because a rate with no
 * commission cannot be split between Cosystem and the owner.
 */
export interface CommissionData {
  platform_commission_pct: number | null;
  cleaning_fee_goes_to:    "platform" | "owner";
}

interface Props {
  propertyId:       string;
  /** Current value of the Rental Mode dropdown (may not yet be saved) */
  rentalMode:       string;
  /** The value that is actually persisted in the DB */
  savedRentalMode:  string;
  initialRate:      ShortStayRateData | null;
  initialCommission: CommissionData;
  /** Used when the property has no rate of its own. null means no default set. */
  defaultCommissionPct: number | null;
}

const input = "w-full h-11 px-4 rounded-lg border border-line-strong focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-light/40 text-sm bg-white disabled:bg-canvas disabled:text-[#aaa] disabled:cursor-not-allowed";
const labelCls = "text-xs font-semibold text-ink-2 uppercase tracking-wider block mb-1";

function isShortStayMode(mode: string) {
  return mode === "short_stay" || mode === "both";
}

function fmt(n: number) {
  return n.toLocaleString("id-ID");
}

// ── Pricing preview ───────────────────────────────────────────

// Anchor dates for preview scenarios — fixed so results are deterministic.
// Mon 2026-01-05 is a known Monday; offsets give the required weekday/weekend mix.
const PREVIEW_SCENARIOS: { label: string; checkIn: string; checkOut: string }[] = [
  { label: "3 nights, weekdays only", checkIn: "2026-01-05", checkOut: "2026-01-08" }, // Mon-Wed
  { label: "3 nights incl. weekend",  checkIn: "2026-01-09", checkOut: "2026-01-12" }, // Fri-Sun
  { label: "10 nights",               checkIn: "2026-01-05", checkOut: "2026-01-15" }, // Mon+9
  { label: "30 nights",               checkIn: "2026-01-05", checkOut: "2026-02-04" }, // Mon+29
];

const tierLabel: Record<PricingTier, string> = {
  per_night: "per night",
  weekly:    "weekly rate",
  monthly:   "monthly rate",
};

function PricingPreview({ rate }: { rate: ShortStayRateData }) {
  const rows = useMemo(
    () => PREVIEW_SCENARIOS.map((s) => ({
      label: s.label,
      result: computePrice(
        rate,
        new Date(s.checkIn  + "T00:00:00Z"),
        new Date(s.checkOut + "T00:00:00Z"),
      ),
    })),
    [rate]
  );

  if (!rate.price_per_night) return null;

  return (
    <div className="border border-line rounded-lg overflow-hidden text-sm">
      <div className="bg-canvas px-4 py-2 text-xs font-semibold text-ink-2 uppercase tracking-wider">
        Live pricing preview
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max">
          <thead>
            <tr className="text-xs text-ink-3 border-b border-line">
              <th className="text-left px-4 py-2 font-medium">Scenario</th>
              <th className="text-left px-4 py-2 font-medium">Tier</th>
              <th className="text-right px-4 py-2 font-medium">Total (incl. cleaning)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-canvas last:border-0">
                <td className="px-4 py-2.5 text-ink-2">{row.label}</td>
                <td className="px-4 py-2.5">
                  {row.result ? (
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      row.result.tier === "monthly" ? "bg-purple-100 text-purple-700" :
                      row.result.tier === "weekly"  ? "bg-blue-100 text-blue-700" :
                      "bg-brand-soft text-brand-ink"
                    }`}>
                      {tierLabel[row.result.tier]}
                    </span>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold text-ink">
                  {row.result ? `IDR ${fmt(Math.round(row.result.total))}` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Inline warnings ───────────────────────────────────────────

function Warn({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-amber-700 text-xs mt-1.5">
      <span className="material-symbols-outlined text-amber-500" style={{ fontSize: 14, lineHeight: "1.1" }}>warning</span>
      {children}
    </p>
  );
}

function useWarnings(rate: ShortStayRateData) {
  return useMemo(() => {
    const warns: Record<string, string> = {};

    const max = rate.max_nights;
    const min = rate.min_nights;

    if (max !== null && max < 28 && rate.price_per_month)
      warns.monthly = "Monthly rate will never apply — max stay is under 28 nights.";

    if (max !== null && max < 7 && rate.price_per_week)
      warns.weekly = "Weekly rate will never apply — max stay is under 7 nights.";

    if (min !== null && max !== null && min > max)
      warns.minmax = "Minimum stay is longer than maximum stay.";

    if (rate.price_per_night_weekend && (rate.price_per_week || rate.price_per_month))
      warns.weekend = "Weekend rate applies only to stays under 7 nights. Weekly and monthly rates are flat totals.";

    if (rate.buffer_days > 0)
      warns.buffer = `Blocks ${rate.buffer_days} day${rate.buffer_days > 1 ? "s" : ""} after each checkout. Applies to new bookings only.`;

    return warns;
  }, [rate]);
}

// ── Main component ────────────────────────────────────────────

// ── Commission split preview ──────────────────────────────────────────────
// A 5-night stay at the configured rate, showing the three figures that matter
// to three different people: what the guest pays, what Cosystem keeps, and
// what the owner receives.

function CommissionPreview({ rate, commission, defaultPct }: {
  rate: ShortStayRateData; commission: CommissionData; defaultPct: number | null;
}) {
  const nights = 5;
  const perNight = rate.price_per_night ?? 0;
  const rent = perNight * nights;
  const cleaning = rate.cleaning_fee ?? 0;
  const deposit = rate.security_deposit ?? 0;

  // The property's own rate, or the platform default it inherits. The preview
  // has to show what will actually happen, not what this field alone says.
  const own = commission.platform_commission_pct;
  const pct = own !== null && Number.isFinite(own) ? own : defaultPct;
  const inherited = (own === null || !Number.isFinite(own)) && defaultPct !== null;

  if (!perNight) return null;

  const configured = pct !== null && Number.isFinite(pct);
  const margin = configured ? Math.round((rent * (pct as number)) / 100) : 0;
  const ownerRent = rent - margin;
  const cleaningToOwner = commission.cleaning_fee_goes_to === "owner";

  const cosystem = margin + (cleaningToOwner ? 0 : cleaning);
  const owner = ownerRent + (cleaningToOwner ? cleaning : 0);
  const guestPays = rent + cleaning + deposit;

  return (
    <div className="border border-line rounded-lg overflow-hidden text-sm">
      <div className="bg-canvas px-4 py-2 text-xs font-semibold text-ink-2 uppercase tracking-wider flex justify-between gap-2">
        <span>Contoh pembagian — menginap 5 malam</span>
        {inherited && (
          <span className="font-medium normal-case tracking-normal text-ink-3">
            komisi bawaan {pct}%
          </span>
        )}
      </div>

      {!configured ? (
        <div className="px-4 py-4 text-sm text-amber-800 bg-amber-50 flex items-start gap-2">
          <span className="material-symbols-outlined text-amber-500 text-base">warning</span>
          <span>
            Komisi belum diatur. Pemesanan pada properti ini tidak bisa dibagi —
            seluruh sewa akan tercatat sebagai hak pemilik sampai komisi diisi.
          </span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max">
            <tbody>
              <tr className="border-b border-canvas">
                <td className="px-4 py-2.5 text-ink-2">
                  Tamu membayar
                  <span className="block text-xs text-ink-3">
                    {nights} malam + kebersihan{deposit > 0 ? " + jaminan" : ""}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right font-semibold text-ink tabular-nums">
                  IDR {fmt(guestPays)}
                </td>
              </tr>
              <tr className="border-b border-canvas">
                <td className="px-4 py-2.5 text-ink-2">
                  Cosystem menerima
                  <span className="block text-xs text-ink-3">
                    {pct}% dari sewa{cleaningToOwner ? "" : " + biaya kebersihan"}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right font-semibold text-brand-ink tabular-nums">
                  IDR {fmt(cosystem)}
                </td>
              </tr>
              <tr className="border-b border-canvas">
                <td className="px-4 py-2.5 text-ink-2">
                  Pemilik menerima
                  <span className="block text-xs text-ink-3">
                    {100 - (pct as number)}% dari sewa{cleaningToOwner ? " + biaya kebersihan" : ""}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right font-semibold text-ink tabular-nums">
                  IDR {fmt(owner)}
                </td>
              </tr>
              {deposit > 0 && (
                <tr>
                  <td className="px-4 py-2.5 text-ink-3 text-xs">
                    Jaminan IDR {fmt(deposit)} dikembalikan ke tamu — bukan pendapatan
                  </td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ShortStayRateEditor({ propertyId, rentalMode, savedRentalMode, initialRate, initialCommission, defaultCommissionPct }: Props) {
  const isEditable  = isShortStayMode(savedRentalMode);
  const pendingSave = !isEditable && isShortStayMode(rentalMode);

  const [rate, setRate] = useState<ShortStayRateData>({
    price_per_night:         initialRate?.price_per_night         ?? null,
    price_per_night_weekend: initialRate?.price_per_night_weekend ?? null,
    price_per_week:          (initialRate as ShortStayRateData | null)?.price_per_week  ?? null,
    price_per_month:         (initialRate as ShortStayRateData | null)?.price_per_month ?? null,
    min_nights:              initialRate?.min_nights              ?? 1,
    max_nights:              initialRate?.max_nights              ?? null,
    cleaning_fee:            initialRate?.cleaning_fee            ?? 0,
    security_deposit:        (initialRate as ShortStayRateData | null)?.security_deposit ?? 0,
    check_in_time:           (initialRate as ShortStayRateData | null)?.check_in_time   ?? "14:00",
    check_out_time:          (initialRate as ShortStayRateData | null)?.check_out_time  ?? "12:00",
    buffer_days:             (initialRate as ShortStayRateData | null)?.buffer_days     ?? 0,
    active:                  initialRate?.active                  ?? true,
  });

  const [commission, setCommission] = useState<CommissionData>({
    platform_commission_pct: initialCommission?.platform_commission_pct ?? null,
    cleaning_fee_goes_to:    initialCommission?.cleaning_fee_goes_to ?? "platform",
  });

  const [isPending, startTransition] = useTransition();
  const [saved,  setSaved]  = useState(false);
  const [error,  setError]  = useState("");

  const warnings = useWarnings(rate);

  function field(key: keyof ShortStayRateData, value: string | number | boolean | null) {
    setSaved(false);
    setRate((prev) => ({ ...prev, [key]: value }));
  }

  function handleToggleActive() {
    if (!isEditable) return;
    field("active", !rate.active);
  }

  function handleSave() {
    if (!isEditable) return;
    if (!rate.price_per_night) { setError("Nightly rate is required."); return; }
    setError("");
    startTransition(async () => {
      const res = await fetch("/api/admin/short-stay-rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId, ...rate, ...commission }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error ?? "Save failed");
        return;
      }
      setSaved(true);
    });
  }

  return (
    <div className="bg-white rounded-2xl border border-line shadow-card p-6 space-y-5">
      {/* Header */}
      <div className="flex items-start gap-3 pb-2 border-b border-line">
        <span className="material-symbols-outlined text-brand-ink text-xl mt-0.5">nights_stay</span>
        <div className="flex-1">
          <h3 className="font-semibold text-ink">Short-stay Rates</h3>
          <p className="text-xs text-ink-3 mt-0.5">Nightly pricing and stay rules</p>
        </div>

        {isEditable && (
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={handleToggleActive}
              className="flex items-center gap-2 text-sm"
              title={rate.active
                ? "Deactivating stops new bookings. Confirmed future bookings are not affected."
                : "Activate to allow new short-stay bookings"}
            >
              <span className="text-ink-2">Active</span>
              <div className={`w-10 h-5 rounded-full relative transition-colors ${rate.active ? "bg-brand" : "bg-line-strong"}`}>
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${rate.active ? "translate-x-5" : ""}`} />
              </div>
            </button>
            {!rate.active && initialRate?.active && (
              <p className="text-[10px] text-ink-3 text-right max-w-[180px]">
                Stops new bookings only. Confirmed future bookings are unaffected.
              </p>
            )}
          </div>
        )}
      </div>

      {/* State notices */}
      {pendingSave && (
        <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm text-blue-800">
          <span className="material-symbols-outlined text-blue-500 text-base">info</span>
          Rental Mode has been changed but not saved yet.
          <strong className="ml-1">Save as Draft</strong> above first, then return here to set rates.
        </div>
      )}

      {!isEditable && !pendingSave && (
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
          <span className="material-symbols-outlined text-amber-500 text-base">lock</span>
          Short-stay rates are only editable when <strong className="mx-1">Rental Mode</strong> is
          set to <strong className="mx-1">&quot;Short stay only&quot;</strong> or <strong className="mx-1">&quot;Both&quot;</strong> and saved.
        </div>
      )}

      {/* Fields */}
      <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${!isEditable ? "opacity-50 pointer-events-none select-none" : ""}`}>
        <div>
          <label className={labelCls}>Nightly Rate (IDR) *</label>
          <input
            type="number" min={0} disabled={!isEditable}
            value={rate.price_per_night ?? ""}
            onChange={(e) => field("price_per_night", e.target.value ? Number(e.target.value) : null)}
            placeholder="500000" className={input}
          />
        </div>
        <div>
          <label className={labelCls}>Weekend Rate (IDR) <span className="font-normal normal-case text-[#aaa]">optional</span></label>
          <input
            type="number" min={0} disabled={!isEditable}
            value={rate.price_per_night_weekend ?? ""}
            onChange={(e) => field("price_per_night_weekend", e.target.value ? Number(e.target.value) : null)}
            placeholder="Same as weekday" className={input}
          />
          {warnings.weekend && <Warn>{warnings.weekend}</Warn>}
        </div>
        <div>
          <label className={labelCls}>Weekly Rate (IDR) <span className="font-normal normal-case text-[#aaa]">optional</span></label>
          <input
            type="number" min={0} disabled={!isEditable}
            value={rate.price_per_week ?? ""}
            onChange={(e) => field("price_per_week", e.target.value ? Number(e.target.value) : null)}
            placeholder="e.g. 2800000 (≥7 nights)" className={input}
          />
          {warnings.weekly && <Warn>{warnings.weekly}</Warn>}
        </div>
        <div>
          <label className={labelCls}>Monthly Rate (IDR) <span className="font-normal normal-case text-[#aaa]">optional</span></label>
          <input
            type="number" min={0} disabled={!isEditable}
            value={rate.price_per_month ?? ""}
            onChange={(e) => field("price_per_month", e.target.value ? Number(e.target.value) : null)}
            placeholder="e.g. 9000000 (≥28 nights)" className={input}
          />
          {warnings.monthly && <Warn>{warnings.monthly}</Warn>}
        </div>
        <div>
          <label className={labelCls}>Cleaning Fee (IDR)</label>
          <input
            type="text" inputMode="numeric" disabled={!isEditable}
            value={rate.cleaning_fee === 0 || rate.cleaning_fee == null ? "" : String(rate.cleaning_fee)}
            onChange={(e) => field("cleaning_fee", e.target.value.replace(/\D/g, "") ? Number(e.target.value.replace(/\D/g, "")) : 0)}
            placeholder="0" className={input}
          />
        </div>
        <div>
          <label className={labelCls}>Security Deposit (IDR) <span className="font-normal normal-case text-[#aaa]">refundable</span></label>
          <input
            type="text" inputMode="numeric" disabled={!isEditable}
            value={rate.security_deposit === 0 || rate.security_deposit == null ? "" : String(rate.security_deposit)}
            onChange={(e) => field("security_deposit", e.target.value.replace(/\D/g, "") ? Number(e.target.value.replace(/\D/g, "")) : 0)}
            placeholder="0" className={input}
          />
        </div>
        <div>
          <label className={labelCls}>Check-in Time</label>
          <input
            type="time" disabled={!isEditable}
            value={rate.check_in_time}
            onChange={(e) => field("check_in_time", e.target.value || "14:00")}
            className={input}
          />
        </div>
        <div>
          <label className={labelCls}>Check-out Time</label>
          <input
            type="time" disabled={!isEditable}
            value={rate.check_out_time}
            onChange={(e) => field("check_out_time", e.target.value || "12:00")}
            className={input}
          />
        </div>
        <div>
          <label className={labelCls}>Buffer Days <span className="font-normal normal-case text-[#aaa]">cleaning gap</span></label>
          <input
            type="number" min={0} max={7} disabled={!isEditable}
            value={rate.buffer_days}
            onChange={(e) => field("buffer_days", Number(e.target.value) || 0)}
            placeholder="0" className={input}
          />
          {warnings.buffer && <Warn>{warnings.buffer}</Warn>}
        </div>
        <div className="md:col-span-1" />
        <div>
          <label className={labelCls}>Min Nights</label>
          <input
            type="number" min={1} disabled={!isEditable}
            value={rate.min_nights ?? ""}
            onChange={(e) => field("min_nights", e.target.value ? Number(e.target.value) : 1)}
            className={input}
          />
        </div>
        <div>
          <label className={labelCls}>Max Nights <span className="font-normal normal-case text-[#aaa]">optional</span></label>
          <input
            type="number" min={1} disabled={!isEditable}
            value={rate.max_nights ?? ""}
            onChange={(e) => field("max_nights", e.target.value ? Number(e.target.value) : null)}
            placeholder="No limit" className={input}
          />
          {warnings.minmax && <Warn>{warnings.minmax}</Warn>}
        </div>
      </div>

      {/* Commission — a property-level setting, edited here because it is a
          pricing decision and because a rate without it cannot be split. */}
      <div className={`border-t border-line pt-5 space-y-4 ${!isEditable ? "opacity-50 pointer-events-none select-none" : ""}`}>
        <div>
          <h4 className="font-semibold text-ink text-sm">Pembagian pendapatan</h4>
          <p className="text-xs text-ink-3 mt-0.5">
            Komisi platform (%) — bagian Cosystem dari harga sewa. Sisanya menjadi hak pemilik.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelCls} htmlFor="platform_commission_pct">
              Komisi platform (%)
            </label>
            <input
              id="platform_commission_pct"
              type="number" min={0} max={100} step="0.01" disabled={!isEditable}
              value={commission.platform_commission_pct ?? ""}
              onChange={(e) => {
                setSaved(false);
                const raw = e.target.value;
                setCommission((p) => ({
                  ...p,
                  platform_commission_pct:
                    raw === "" ? null : Math.min(100, Math.max(0, Number(raw))),
                }));
              }}
              placeholder="mis. 15" className={input}
            />
            {commission.platform_commission_pct === null && (
              defaultCommissionPct !== null ? (
                <p className="text-xs text-ink-3 mt-1.5">
                  Kosong berarti mengikuti komisi bawaan platform,{" "}
                  <strong className="text-ink">{defaultCommissionPct}%</strong>. Isi
                  hanya jika properti ini berbeda.
                </p>
              ) : (
                <Warn>Belum diatur — pemesanan tidak bisa dibagi otomatis.</Warn>
              )
            )}
          </div>

          <div>
            <label className={labelCls} htmlFor="cleaning_fee_goes_to">
              Biaya kebersihan untuk
            </label>
            <select
              id="cleaning_fee_goes_to" disabled={!isEditable}
              value={commission.cleaning_fee_goes_to}
              onChange={(e) => {
                setSaved(false);
                setCommission((p) => ({
                  ...p,
                  cleaning_fee_goes_to: e.target.value as CommissionData["cleaning_fee_goes_to"],
                }));
              }}
              className={input}
            >
              <option value="platform">Cosystem</option>
              <option value="owner">Pemilik properti</option>
            </select>
          </div>
        </div>

        {isEditable && (
          <CommissionPreview rate={rate} commission={commission} defaultPct={defaultCommissionPct} />
        )}
      </div>

      {/* Live pricing preview */}
      {isEditable && <PricingPreview rate={rate} />}

      {error && <p className="text-sm text-red-600">{error}</p>}

      {saved && (
        <div className="flex items-center gap-2 text-sm text-brand-ink font-medium">
          <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
          Rate saved. Checklist updated.
        </div>
      )}

      <button
        type="button"
        disabled={!isEditable || isPending}
        onClick={handleSave}
        className="px-6 py-2.5 bg-brand text-white rounded-lg font-semibold text-sm hover:opacity-90 disabled:opacity-40 flex items-center gap-2"
      >
        {isPending ? (
          <><span className="material-symbols-outlined animate-spin text-sm">progress_activity</span> Saving…</>
        ) : (
          <><span className="material-symbols-outlined text-sm">save</span> Save Rate</>
        )}
      </button>
    </div>
  );
}
