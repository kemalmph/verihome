"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { prepareFolioStatementWhatsapp, sendFolioStatementEmail, type StatementSendRow } from "@/lib/actions/statement-actions";

const btn =
  "h-10 px-4 rounded-lg border border-line-strong bg-white text-sm font-medium text-ink-2 hover:bg-canvas " +
  "disabled:opacity-50 disabled:pointer-events-none inline-flex items-center gap-1.5";
const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const STATUS: Record<string, string> = { sent: "Terkirim", failed: "Gagal", sending: "Mengirim…", prepared: "Dibuka di WhatsApp" };

/**
 * Send this statement (20261207100000): by email now, or as a WhatsApp
 * message the staff send themselves. site.billing. Below, what was sent.
 */
export function SendStatement({ siteId, holder, from, to, email, phone, history }: {
  siteId: string;
  holder: { kind: "member" | "group"; id: string };
  from: string;
  to: string;
  email: string | null;
  phone: string | null;
  history: StatementSendRow[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"" | "email" | "wa">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, startTransition] = useTransition();

  const fd = () => {
    const f = new FormData();
    f.set("holder_kind", holder.kind); f.set("holder_id", holder.id); f.set("from", from); f.set("to", to);
    return f;
  };

  async function sendEmail() {
    if (!confirm(`Kirim tagihan ini ke ${email}?`)) return;
    setBusy("email"); setMsg(null);
    const res = await sendFolioStatementEmail(siteId, fd());
    setBusy("");
    setMsg("error" in res ? { ok: false, text: res.error ?? "Gagal." } : { ok: true, text: `Tagihan terkirim ke ${res.recipient}.` });
    startTransition(() => router.refresh());
  }

  async function sendWa() {
    // Opened before the await: a window opened after it is blocked as a popup.
    const win = window.open("", "_blank");
    setBusy("wa"); setMsg(null);
    const res = await prepareFolioStatementWhatsapp(siteId, fd());
    setBusy("");
    if ("error" in res) {
      win?.close();
      setMsg({ ok: false, text: res.error ?? "Gagal." });
      return;
    }
    if (win) win.location.href = res.url; else window.location.href = res.url;
    setMsg({ ok: true, text: `Pesan WhatsApp ke ${res.recipient} dibuka. Tekan kirim di WhatsApp.` });
    startTransition(() => router.refresh());
  }

  return (
    <section className="no-print max-w-3xl mx-auto mb-4 bg-white border border-line rounded-2xl p-4" data-panel="send-statement">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-ink mr-1">Kirim tagihan ini</span>
        <button type="button" className={btn} disabled={!email || !!busy} onClick={sendEmail}
          title={email ? `Ke ${email}` : "Belum ada email"}>
          <span className="material-symbols-outlined text-base" aria-hidden>mail</span>
          {busy === "email" ? "Mengirim…" : "Email"}
        </button>
        <button type="button" className={btn} disabled={!phone || !!busy} onClick={sendWa}
          title={phone ? `Ke ${phone}` : "Belum ada nomor"}>
          <span className="material-symbols-outlined text-base" aria-hidden>chat</span>
          {busy === "wa" ? "Menyiapkan…" : "WhatsApp"}
        </button>
        <span className="text-xs text-ink-3">
          {email ?? "Belum ada email"} · {phone ?? "belum ada nomor"}
          {holder.kind === "group" ? " (PIC grup)" : ""}
        </span>
      </div>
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
                <span className="font-semibold text-ink">{h.channel === "email" ? "Email" : "WhatsApp"}{h.trigger === "auto" ? " (otomatis)" : ""}</span>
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
