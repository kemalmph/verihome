"use client";

import { useState, useTransition } from "react";
import { MEMBER_FEATURES } from "@/lib/member/features";
import { useRouter } from "next/navigation";
import {
  createPaymentChannel, updatePaymentChannel, setPaymentChannelActive, movePaymentChannel,
} from "@/lib/actions/payment-channel-actions";
import { PAYMENT_METHODS, paymentMethodLabel } from "@/lib/coworking/payment-methods";
import type { PaymentChannel } from "@/lib/coworking/payment-channels";

/**
 * Payment channels (20261215090000, owner 7 Dec 2026), on their own page in
 * Back office (moved off the dashboard the same day): where the site's money comes in — a bank
 * account, the cash drawer, a static QRIS, an EDC. Staff pick one when they
 * record a payment; the method is fixed per channel and copied onto it.
 * Channels marked "tampil di tagihan" show, with their account details, on
 * the statement a member opens from a sent link.
 *
 * Manual only for now: Cosystem Pay (money through the platform, recorded
 * automatically) is named here as not yet available — no promise of a date.
 *
 * The page requires site.settings, so canEdit is true there.
 */
export function PaymentChannelsPanel({ siteId, channels, canEdit }: {
  siteId: string;
  channels: PaymentChannel[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => startTransition(() => router.refresh());

  const active = channels.filter((c) => c.is_active);
  const inactive = channels.filter((c) => !c.is_active);

  async function run(fn: () => Promise<{ error?: string } | { success: true }>) {
    setBusy(true); setError("");
    const res = await fn();
    setBusy(false);
    if ("error" in res && res.error) { setError(res.error); return false; }
    refresh();
    return true;
  }

  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-10" data-panel="payment-channels">
      <div className="p-6 pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Daftar kanal</h2>
          <p className="text-sm text-ink-3 mt-0.5 max-w-2xl">
            Rekening, laci kasir, QRIS, EDC. Urutan di sini = urutan pilihan di form pembayaran.
          </p>
        </div>
        {canEdit && editing === null && (
          <button type="button" onClick={() => { setEditing("new"); setError(""); }} data-channel-add
            className="px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap inline-flex items-center gap-1">
            <span aria-hidden className="material-symbols-outlined text-base">add</span>
            Tambah kanal
          </button>
        )}
      </div>

      {error && (
        <p className="mx-6 mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2" role="alert">{error}</p>
      )}

      {editing === "new" && (
        <ChannelForm busy={busy} onCancel={() => setEditing(null)}
          onSave={async (input) => { if (await run(() => createPaymentChannel(siteId, input))) setEditing(null); }} />
      )}

      {active.length === 0 ? (
        <p className="px-6 pb-6 text-sm text-ink-3">Belum ada kanal aktif — pembayaran belum bisa dicatat.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {active.map((c, i) => (
            <li key={c.id} className="px-6 py-4" data-channel={c.label}>
              {editing === c.id ? (
                <ChannelForm channel={c} busy={busy} onCancel={() => setEditing(null)}
                  onSave={async (input) => { if (await run(() => updatePaymentChannel(siteId, c.id, input))) setEditing(null); }} />
              ) : (
                <ChannelRow channel={c}>
                  {canEdit && editing === null && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <IconBtn label="Naikkan" icon="arrow_upward" disabled={busy || i === 0}
                        onClick={() => run(() => movePaymentChannel(siteId, c.id, "up"))} />
                      <IconBtn label="Turunkan" icon="arrow_downward" disabled={busy || i === active.length - 1}
                        onClick={() => run(() => movePaymentChannel(siteId, c.id, "down"))} />
                      <button type="button" className={smallBtn} disabled={busy}
                        onClick={() => { setEditing(c.id); setError(""); }}>Ubah</button>
                      <button type="button" className={smallBtn} disabled={busy} data-channel-off
                        onClick={() => {
                          if (!confirm(`Nonaktifkan kanal "${c.label}"? Pembayaran yang sudah tercatat tetap; kanal ini tidak bisa dipilih lagi.`)) return;
                          run(() => setPaymentChannelActive(siteId, c.id, false));
                        }}>Nonaktifkan</button>
                    </div>
                  )}
                </ChannelRow>
              )}
            </li>
          ))}
        </ul>
      )}

      {inactive.length > 0 && (
        <details className="border-t border-line">
          <summary className="px-6 py-3 text-sm text-ink-3 cursor-pointer select-none">Nonaktif ({inactive.length})</summary>
          <ul className="divide-y divide-line">
            {inactive.map((c) => (
              <li key={c.id} className="px-6 py-3" data-channel-inactive={c.label}>
                <ChannelRow channel={c} muted>
                  {canEdit && editing === null && (
                    <button type="button" className={smallBtn} disabled={busy} data-channel-on
                      onClick={() => run(() => setPaymentChannelActive(siteId, c.id, true))}>Aktifkan</button>
                  )}
                </ChannelRow>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="px-6 py-4 border-t border-line bg-cream-2 flex items-start gap-3" data-cosystem-pay>
        <span aria-hidden className="material-symbols-outlined text-base text-brand mt-0.5">bolt</span>
        <p className="text-sm text-ink-2">
          <span className="font-semibold text-ink">Cosystem Pay</span> — member membayar lewat sistem dan
          transaksinya tercatat otomatis. <span className="text-ink-3">Belum tersedia; untuk sekarang semua kanal di atas dicatat manual oleh staf.</span>
        </p>
      </div>
    </section>
  );
}

function ChannelRow({ channel: c, muted = false, children }: {
  channel: PaymentChannel; muted?: boolean; children?: React.ReactNode;
}) {
  const account = [c.bank_name, c.account_number, c.account_holder && `a.n. ${c.account_holder}`].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className={`font-medium ${muted ? "text-ink-3" : "text-ink"}`}>
          {c.label}
          <span className="ml-2 text-xs font-normal px-2 py-0.5 rounded-full bg-canvas border border-line text-ink-3">
            {paymentMethodLabel(c.method)}
          </span>
          {c.show_on_invoice && !muted && (
            <span className="ml-1.5 text-xs font-normal px-2 py-0.5 rounded-full bg-brand-soft text-brand-ink" data-channel-on-invoice>
              tampil di tagihan
            </span>
          )}
          {MEMBER_FEATURES.paymentProof && c.accepts_proof && !muted && (
            <span className="ml-1.5 text-xs font-normal px-2 py-0.5 rounded-full bg-brand-soft text-brand-ink" data-channel-accepts-proof-badge>
              terima bukti bayar
            </span>
          )}
        </div>
        {account && <div className="text-sm text-ink-2 mt-0.5 break-words">{account}</div>}
        {c.instructions && <div className="text-xs text-ink-3 mt-0.5 whitespace-pre-line">{c.instructions}</div>}
      </div>
      {children}
    </div>
  );
}

type Input = {
  label: string; method: string; bank_name: string; account_number: string; account_holder: string;
  instructions: string; show_on_invoice: boolean; accepts_proof: boolean;
};

function ChannelForm({ channel, busy, onSave, onCancel }: {
  channel?: PaymentChannel; busy: boolean;
  onSave: (input: Input) => void; onCancel: () => void;
}) {
  const [method, setMethod] = useState(channel?.method ?? "transfer");
  const bankish = method === "transfer" || method === "ewallet";

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => String(fd.get(k) ?? "");
    onSave({
      label: s("label"), method,
      bank_name: s("bank_name"), account_number: s("account_number"), account_holder: s("account_holder"),
      instructions: s("instructions"), show_on_invoice: fd.get("show_on_invoice") === "1",
      // While proof is switched off the box is not shown: keep what is stored.
      accepts_proof: MEMBER_FEATURES.paymentProof ? fd.get("accepts_proof") === "1" : !!channel?.accepts_proof,
    });
  }

  return (
    <form onSubmit={submit} className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${channel ? "" : "mx-6 mb-6 p-4 border border-line rounded-xl bg-cream-2"}`}
      data-channel-form>
      <Field label="Nama kanal" hint="Yang dilihat staf saat mencatat, mis. BCA Lokalima, QRIS kasir">
        <input name="label" required maxLength={60} defaultValue={channel?.label ?? ""} className={inputCls} />
      </Field>
      <Field label="Metode bayar" hint={channel ? "Tidak bisa diubah setelah kanal dibuat." : "Untuk laporan per metode."}>
        <select name="method" value={method} onChange={(e) => setMethod(e.target.value)} disabled={!!channel} className={inputCls}>
          {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </Field>
      {(bankish || channel?.bank_name || channel?.account_number) && (
        <>
          <Field label={method === "ewallet" ? "Penyedia" : "Bank"}>
            <input name="bank_name" maxLength={60} defaultValue={channel?.bank_name ?? ""}
              placeholder={method === "ewallet" ? "GoPay, OVO, DANA…" : "BCA, Mandiri…"} className={inputCls} />
          </Field>
          <Field label={method === "ewallet" ? "Nomor akun" : "Nomor rekening"}>
            <input name="account_number" maxLength={40} defaultValue={channel?.account_number ?? ""} className={inputCls} />
          </Field>
          <Field label="Atas nama" className="sm:col-span-2">
            <input name="account_holder" maxLength={80} defaultValue={channel?.account_holder ?? ""} className={inputCls} />
          </Field>
        </>
      )}
      <Field label="Instruksi untuk member" className="sm:col-span-2" hint="Opsional, mis. cantumkan nama member di berita transfer.">
        <textarea name="instructions" rows={2} maxLength={1000} defaultValue={channel?.instructions ?? ""} className={inputCls} />
      </Field>
      <label className="sm:col-span-2 inline-flex items-start gap-2 text-sm text-ink-2">
        <input type="checkbox" name="show_on_invoice" value="1" defaultChecked={!!channel?.show_on_invoice} className="mt-0.5" />
        <span>
          <span className="font-medium text-ink">Tampilkan di tagihan member</span>
          <span className="block text-xs text-ink-3 mt-0.5">
            Nama kanal, rekening, dan instruksinya muncul di halaman tagihan yang dikirim ke member (email, WA, Telegram).
          </span>
        </span>
      </label>
      {MEMBER_FEATURES.paymentProof && <label className="sm:col-span-2 inline-flex items-start gap-2 text-sm text-ink-2" data-channel-accepts-proof>
        <input type="checkbox" name="accepts_proof" value="1" defaultChecked={!!channel?.accepts_proof} className="mt-0.5" />
        <span>
          <span className="font-medium text-ink">Terima bukti bayar dari member</span>
          <span className="block text-xs text-ink-3 mt-0.5">
            Member yang membayar lewat kanal ini bisa mengirim foto bukti bayar dari panel member. Bukti masuk ke antrean
            Konfirmasi pembayaran di Finance; uangnya baru tercatat setelah staf menerimanya. Hanya untuk kanal yang tampil di tagihan.
          </span>
        </span>
      </label>}
      <div className="sm:col-span-2 flex gap-2">
        <button type="submit" disabled={busy}
          className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium hover:bg-brand-strong disabled:opacity-60">
          {busy ? "Menyimpan…" : channel ? "Simpan" : "Tambah kanal"}
        </button>
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas">
          Batal
        </button>
      </div>
    </form>
  );
}

function IconBtn({ label, icon, onClick, disabled }: { label: string; icon: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line-strong text-ink-2 hover:bg-canvas disabled:opacity-40">
      <span aria-hidden className="material-symbols-outlined text-base">{icon}</span>
    </button>
  );
}

const smallBtn =
  "px-3 py-1.5 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-canvas whitespace-nowrap disabled:opacity-60";

const inputCls =
  "w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand disabled:bg-canvas disabled:text-ink-3";

function Field({ label, hint, className = "", children }: {
  label: string; hint?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium text-ink mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}
