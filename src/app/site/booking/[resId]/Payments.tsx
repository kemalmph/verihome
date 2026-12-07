"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { recordReservationPayment } from "@/lib/actions/site-booking-actions";
import { PaymentChannelSelect } from "@/components/forms/PaymentChannelSelect";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";
import { paymentChannelText } from "@/lib/coworking/payment-channels";

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const digits = (s: string) => Number(s.replace(/[^\d]/g, "") || "0");
const tanggal = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${ymd}T00:00:00Z`));
/** Today in Jakarta, as YYYY-MM-DD (en-CA formats dates that way). */
const todayJakarta = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

const INSTALMENT_LABEL: Record<string, string> = {
  due: "Belum dibayar", paid: "Lunas", waived: "Dihapuskan", cancelled: "Dibatalkan",
};

export interface PaymentsProps {
  reservationId: string;
  total: number;
  paidTotal: number;
  outstanding: number;
  payments: { id: string; amount: number; paid_on: string; notes: string | null; instalment_seq: number | null; payment_method: string | null; channel_label: string | null }[];
  /** The site's active payment channels. */
  channels: PaymentChannelOption[];
  instalments: { id: string; seq: number; due_date: string; amount: number; status: string; paid_at: string | null }[];
  months: { total: number; recognised: number; recognised_amount: number } | null;
  /** site.billing, an active reservation that is not an event hold. */
  canPay: boolean;
}

/**
 * What has been paid against a reservation, what is still owed, and the means
 * to record more: any amount (a down payment, a part payment) or one
 * instalment of a contract. Revenue is not shown as earned here until it is —
 * the line for a contract says how many months have been recognised.
 */
export function Payments(p: PaymentsProps) {
  const router = useRouter();
  const [amount, setAmount] = useState(Math.round(p.outstanding).toLocaleString("id-ID"));
  const [paidOn, setPaidOn] = useState(todayJakarta());
  const [channelId, setChannelId] = useState(p.channels[0]?.id ?? "");
  const channelLabel = p.channels.find((c) => c.id === channelId)?.label ?? "";
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const n = digits(amount);
  const valid = n > 0 && n <= p.outstanding;

  async function submit(fd: FormData, key: string, question: string) {
    if (!confirm(question)) return;
    setBusy(key); setError("");
    const res = await recordReservationPayment(p.reservationId, fd);
    setBusy(null);
    if (!("success" in res) || !res.success) {
      setError(("error" in res && res.error) || "Gagal mencatat pembayaran.");
      return;
    }
    router.refresh();
  }

  async function onRecord(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) { setError(`Jumlah antara Rp1 dan ${rp(p.outstanding)}.`); return; }
    const rest = p.outstanding - n;
    await submit(
      new FormData(e.currentTarget), "record",
      `Catat pembayaran ${rp(n)} (${channelLabel}) tanggal ${tanggal(paidOn)}?` +
        (rest > 0 ? `\n\nSisa tagihan setelah ini: ${rp(rest)}.` : "\n\nIni melunasi booking.") +
        `\n\nDicatat di buku besar sebagai uang masuk.`,
    );
  }

  async function onInstalment(i: PaymentsProps["instalments"][number]) {
    const fd = new FormData();
    fd.set("instalment_id", i.id);
    fd.set("paid_on", todayJakarta());
    fd.set("payment_channel_id", channelId);
    await submit(fd, i.id, `Tandai termin ${i.seq} lunas sebesar ${rp(i.amount)} (${channelLabel}), dibayar hari ini?\n\nDicatat di buku besar sebagai uang masuk.`);
  }

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-8">
      <div className="px-5 py-3 bg-canvas flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-ink">Pembayaran</h2>
        <p className="text-sm text-ink-2 tabular-nums">
          Dibayar <span className="font-semibold text-ink whitespace-nowrap">{rp(p.paidTotal)}</span>
          {" dari "}<span className="whitespace-nowrap">{rp(p.total)}</span>
          {p.outstanding > 0 && <> · sisa <span className="font-semibold text-red-700 whitespace-nowrap">{rp(p.outstanding)}</span></>}
        </p>
      </div>

      {p.months && (
        <p className="px-5 pt-3 text-xs text-ink-3">
          Pendapatan kontrak diakui per bulan sewa: {p.months.recognised} dari {p.months.total} bulan
          {p.months.recognised > 0 && <> ({rp(p.months.recognised_amount)})</>}. Bulan yang sudah lewat
          diakui setelah uangnya diterima.
        </p>
      )}

      {p.instalments.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead className="text-left">
              <tr className="border-b border-line">
                {["Termin", "Jatuh tempo", "Jumlah", "Status", ""].map((h, k) => (
                  <th key={k} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${h === "Jumlah" ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.instalments.map((i) => (
                <tr key={i.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 text-ink-2">{i.seq}</td>
                  <td className="px-4 py-3 text-ink-2">{tanggal(i.due_date)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink">{rp(i.amount)}</td>
                  <td className="px-4 py-3">
                    <span className={i.status === "paid" ? "text-success-ink" : i.status === "due" ? "text-ink-2" : "text-ink-3"}>
                      {INSTALMENT_LABEL[i.status] ?? i.status}
                      {i.status === "paid" && i.paid_at && ` · ${tanggal(i.paid_at)}`}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.canPay && i.status === "due" && i.amount <= p.outstanding && (
                      <button
                        type="button"
                        onClick={() => onInstalment(i)}
                        disabled={busy !== null}
                        className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas disabled:opacity-60"
                      >
                        {busy === i.id ? "Menyimpan…" : "Tandai lunas"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {p.payments.length > 0 ? (
        <ul className="divide-y divide-line border-t border-line">
          {p.payments.map((x) => (
            <li key={x.id} className="px-5 py-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
              <span className="text-ink-2">
                {tanggal(x.paid_on)}
                {x.instalment_seq !== null && <span className="text-ink-3"> · termin {x.instalment_seq}</span>}
                <span className="text-ink-3"> · {paymentChannelText(x.channel_label, x.payment_method)}</span>
                {x.notes && <span className="text-ink-3"> · {x.notes}</span>}
              </span>
              <span className="tabular-nums font-medium text-ink whitespace-nowrap">{rp(x.amount)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-4 text-sm text-ink-3 border-t border-line">Belum ada pembayaran.</p>
      )}

      {p.canPay && p.outstanding > 0 && (
        <form onSubmit={onRecord} className="px-5 py-4 border-t border-line bg-cream-2">
          <p className="text-sm font-medium text-ink mb-1">Catat pembayaran</p>
          <p className="text-xs text-ink-3 mb-3">
            DP atau bayar sebagian: isi jumlahnya, sisanya tetap tercatat sebagai tagihan.
            {p.instalments.some((i) => i.status === "due") && " Untuk satu termin, pakai tombol di tabel termin."}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-ink mb-1">Jumlah (IDR)</span>
              <input
                name="amount" inputMode="numeric" required value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-ink mb-1">Tanggal bayar</span>
              <input
                type="date" name="paid_on" required max={todayJakarta()} value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
                className="w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
            </label>
            <PaymentChannelSelect channels={p.channels} value={channelId} onChange={setChannelId} />
            <label className="block">
              <span className="block text-xs font-medium text-ink mb-1">Catatan</span>
              <input
                name="notes" placeholder="mis. DP, rekening BCA"
                className="w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <button
              type="submit"
              disabled={busy !== null || !valid}
              className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60 whitespace-nowrap"
            >
              {busy === "record" ? "Menyimpan…" : "Simpan pembayaran"}
            </button>
            {valid && n < p.outstanding && (
              <span className="text-xs text-ink-3">Sisa setelah ini {rp(p.outstanding - n)}</span>
            )}
          </div>
        </form>
      )}

      {error && (
        <p className="mx-5 my-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>
      )}
    </section>
  );
}
