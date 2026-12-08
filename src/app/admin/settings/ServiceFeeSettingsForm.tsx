"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveServiceFee } from "@/lib/actions/settings-actions";
import { serviceFee, serviceFeeRateError, type ServiceFeeRate } from "@/lib/payment/service-fee";

interface Props {
  initial: ServiceFeeRate;
}

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

// Bills a site actually issues: a day pass, a membership, a month's rent, a contract.
const EXAMPLES = [100_000, 1_000_000, 5_000_000, 50_000_000];

export function ServiceFeeSettingsForm({ initial }: Props) {
  const router = useRouter();
  const [pct, setPct] = useState(String(initial.pct));
  const [min, setMin] = useState(String(initial.min));
  const [max, setMax] = useState(String(initial.max));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const rate: ServiceFeeRate = {
    pct: pct.trim() === "" ? NaN : Number(pct.replace(",", ".")),
    min: min.trim() === "" ? NaN : Number(min),
    max: max.trim() === "" ? NaN : Number(max),
  };
  const invalid = serviceFeeRateError(rate);
  const dirty = pct !== String(initial.pct) || min !== String(initial.min) || max !== String(initial.max);

  function edit(set: (v: string) => void) {
    return (e: React.ChangeEvent<HTMLInputElement>) => { set(e.target.value); setSaved(false); setError(""); };
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setSaved(false);
    const fd = new FormData();
    fd.set("service_fee_pct", pct.trim());
    fd.set("service_fee_min", min.trim());
    fd.set("service_fee_max", max.trim());
    const res = await saveServiceFee(fd);
    if (res?.error) { setError(res.error); return; }
    setSaved(true);
    startTransition(() => router.refresh());
  }

  const field = "w-full border border-line-strong rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand";
  const label = "block text-xs font-bold text-ink-2 uppercase tracking-wider mb-1.5";

  return (
    <form onSubmit={onSubmit} data-panel="service-fee" className="bg-white rounded-2xl border border-line shadow-card">
      <div className="p-6 border-b border-line">
        <h2 className="text-lg font-semibold text-ink">Biaya layanan Cosystem Pay</h2>
        <p className="text-sm text-ink-2 mt-1 max-w-2xl">
          Pendapatan Cosystem untuk setiap pembayaran lewat Cosystem Pay: persentase
          tagihan, dengan batas minimum dan maksimum, sama untuk semua metode bayar.
          Site memilih apakah pengunjung yang membayarnya (satu baris “Biaya layanan”
          di invoice) atau site yang menanggungnya. Biaya Xendit terpisah dan selalu
          ditanggung site.
        </p>
      </div>

      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="service_fee_pct" className={label}>Persentase (%)</label>
            <input id="service_fee_pct" type="number" min={0} max={10} step="0.01"
              value={pct} onChange={edit(setPct)} className={field} />
          </div>
          <div>
            <label htmlFor="service_fee_min" className={label}>Minimum (Rp)</label>
            <input id="service_fee_min" type="number" min={0} step={1}
              value={min} onChange={edit(setMin)} className={field} />
          </div>
          <div>
            <label htmlFor="service_fee_max" className={label}>Maksimum (Rp)</label>
            <input id="service_fee_max" type="number" min={0} step={1}
              value={max} onChange={edit(setMax)} className={field} />
          </div>
        </div>

        {invalid ? (
          <p className="text-xs text-red-600">{invalid}</p>
        ) : (
          <div className="border border-line rounded-lg overflow-hidden text-sm">
            <div className="bg-canvas px-4 py-2 text-xs font-semibold text-ink-2 uppercase tracking-wider">
              Contoh biaya layanan
            </div>
            <div className="divide-y divide-line">
              {EXAMPLES.map((amount) => {
                const fee = serviceFee(amount, rate);
                return (
                  <div key={amount} className="px-4 py-2.5 flex justify-between gap-4" data-example={amount}>
                    <span className="text-ink-2">Tagihan {rp(amount)}</span>
                    <span className="font-semibold text-ink tabular-nums">
                      {rp(fee)}{" "}
                      <span className="text-ink-3 font-normal">
                        ({((fee / amount) * 100).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%)
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="bg-canvas border border-line rounded-lg p-4 flex items-start gap-3">
          <span className="material-symbols-outlined text-ink-2 text-lg">info</span>
          <p className="text-sm text-ink-2 max-w-2xl">
            Cosystem Pay belum aktif; tarif ini berlaku begitu Cosystem Pay dibuka.
            Setiap tagihan Cosystem Pay akan menyimpan biaya layanan yang berlaku saat
            tagihan dibuat, jadi perubahan di sini tidak mengubah tagihan yang sudah terbit.
          </p>
        </div>

        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-4 py-2.5">{error}</p>
        )}
      </div>

      <div className="px-6 py-4 border-t border-line flex items-center gap-4 flex-wrap">
        <button
          type="submit"
          disabled={!dirty || !!invalid || isPending}
          className="px-4 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isPending ? "Menyimpan…" : "Simpan"}
        </button>
        {saved && !dirty && (
          <span className="text-sm text-brand-ink font-medium flex items-center gap-1">
            <span className="material-symbols-outlined text-base">check_circle</span>
            Tersimpan
          </span>
        )}
      </div>
    </form>
  );
}
