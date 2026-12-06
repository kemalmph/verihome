"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  prepareFolioStatementTelegramShare, sendFolioStatementEmail, sendFolioStatementTelegram,
  type StatementSendRow,
} from "@/lib/actions/statement-actions";

const btn =
  "h-10 px-4 rounded-lg border border-line-strong bg-white text-sm font-medium text-ink-2 hover:bg-canvas " +
  "disabled:opacity-50 disabled:pointer-events-none inline-flex items-center gap-1.5";
const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const STATUS: Record<string, string> = { sent: "Terkirim", failed: "Gagal", sending: "Mengirim…", prepared: "Dibagikan lewat Telegram" };
const CHANNEL: Record<string, string> = { email: "Email", telegram: "Telegram", whatsapp: "WhatsApp" };

/**
 * Send this statement — or a payment reminder for it — by email, or through
 * Telegram (20261209090000, owner 6 Dec 2026, replacing WhatsApp): the bot
 * writes to a member who connected Telegram; anyone else gets a share link
 * the staff send themselves. site.billing. Below, what was sent.
 */
export function SendStatement({ siteId, holder, from, to, email, telegram, telegramBot, history }: {
  siteId: string;
  holder: { kind: "member" | "group"; id: string };
  from: string;
  to: string;
  email: string | null;
  /** Typed or connected username, for display. */
  telegram: string | null;
  /** The member connected Telegram with the login button: the bot can write to them. */
  telegramBot: boolean;
  history: StatementSendRow[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"" | "email" | "tg">("");
  const [purpose, setPurpose] = useState<"statement" | "reminder">("statement");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, startTransition] = useTransition();
  const what = purpose === "reminder" ? "Pengingat" : "Tagihan";

  const fd = () => {
    const f = new FormData();
    f.set("holder_kind", holder.kind); f.set("holder_id", holder.id); f.set("from", from); f.set("to", to);
    f.set("purpose", purpose);
    return f;
  };

  async function sendEmail() {
    if (!confirm(`Kirim ${what.toLowerCase()} ini ke ${email}?`)) return;
    setBusy("email"); setMsg(null);
    const res = await sendFolioStatementEmail(siteId, fd());
    setBusy("");
    setMsg("error" in res ? { ok: false, text: res.error ?? "Gagal." } : { ok: true, text: `${what} terkirim ke ${res.recipient}.` });
    startTransition(() => router.refresh());
  }

  async function sendTelegram() {
    if (telegramBot) {
      if (!confirm(`Kirim ${what.toLowerCase()} ini lewat bot Telegram ke ${telegram ? `@${telegram}` : "member"}?`)) return;
      setBusy("tg"); setMsg(null);
      const res = await sendFolioStatementTelegram(siteId, fd());
      setBusy("");
      setMsg("error" in res ? { ok: false, text: res.error ?? "Gagal." } : { ok: true, text: `${what} terkirim lewat Telegram ke ${res.recipient}.` });
      startTransition(() => router.refresh());
      return;
    }
    // Opened before the await: a window opened after it is blocked as a popup.
    const win = window.open("", "_blank");
    setBusy("tg"); setMsg(null);
    const res = await prepareFolioStatementTelegramShare(siteId, fd());
    setBusy("");
    if ("error" in res) {
      win?.close();
      setMsg({ ok: false, text: res.error ?? "Gagal." });
      return;
    }
    if (win) win.location.href = res.url; else window.location.href = res.url;
    setMsg({ ok: true, text: `Telegram dibuka dengan pesan ${what.toLowerCase()}. Pilih chat${telegram ? ` @${telegram}` : ""}, lalu kirim.` });
    startTransition(() => router.refresh());
  }

  return (
    <section className="no-print max-w-3xl mx-auto mb-4 bg-white border border-line rounded-2xl p-4" data-panel="send-statement">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-ink mr-1">Kirim</span>
        <select value={purpose} onChange={(e) => setPurpose(e.currentTarget.value as "statement" | "reminder")}
          aria-label="Jenis pesan" className="h-10 rounded-lg border border-line-strong bg-white px-3 text-sm text-ink-2" data-send-purpose>
          <option value="statement">Tagihan ini</option>
          <option value="reminder">Pengingat pembayaran</option>
        </select>
        <button type="button" className={btn} disabled={!email || !!busy} onClick={sendEmail}
          title={email ? `Ke ${email}` : "Belum ada email"}>
          <span className="material-symbols-outlined text-base" aria-hidden>mail</span>
          {busy === "email" ? "Mengirim…" : "Email"}
        </button>
        <button type="button" className={btn} disabled={!!busy} onClick={sendTelegram} data-send-telegram={telegramBot ? "bot" : "share"}
          title={telegramBot ? "Dikirim bot Telegram langsung ke member" : "Membuka Telegram untuk Anda kirim sendiri"}>
          <span className="material-symbols-outlined text-base" aria-hidden>send</span>
          {busy === "tg" ? "Menyiapkan…" : telegramBot ? "Telegram (bot)" : "Bagikan ke Telegram"}
        </button>
      </div>
      <p className="mt-2 text-xs text-ink-3">
        {email ?? "Belum ada email"} · {telegram ? `@${telegram}` : "belum ada akun Telegram"}
        {telegramBot ? " (terhubung — bot mengirim langsung)" : ""}
        {holder.kind === "group" ? " (PIC team)" : ""}
      </p>
      {msg && (
        <p role={msg.ok ? "status" : "alert"}
          className={`mt-3 text-sm border rounded-xl px-3 py-2 ${msg.ok ? "text-success-ink bg-success-soft border-success-line" : "text-red-700 bg-red-50 border-red-200"}`}>
          {msg.text}
        </p>
      )}
      {history.length > 0 && (
        <details className="mt-3">
          <summary className="text-xs font-semibold text-ink-3 cursor-pointer">Riwayat pengiriman ({history.length})</summary>
          <ul className="mt-2 divide-y divide-line text-xs">
            {history.map((h) => (
              <li key={h.id} className="py-1.5 flex flex-wrap gap-x-3 gap-y-0.5" data-statement-send={h.status}>
                <span className="text-ink-2">{when(h.created_at)}</span>
                <span className="font-semibold text-ink">
                  {CHANNEL[h.channel] ?? h.channel}{h.purpose === "reminder" ? " · pengingat" : ""}{h.trigger === "auto" ? " (otomatis)" : ""}
                </span>
                <span className="text-ink-2">{h.recipient}</span>
                <span className="tabular-nums text-ink-2">{rupiah(h.amount)}</span>
                <span className={h.status === "failed" ? "text-red-700" : h.status === "sent" ? "text-success-ink" : "text-ink-3"}>
                  {STATUS[h.status] ?? h.status}{h.error ? `: ${h.error}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
