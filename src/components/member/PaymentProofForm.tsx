"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitPaymentClaim } from "@/lib/actions/payment-claim-actions";
import { compressPhoto } from "@/lib/client/compress-photo";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { useT } from "@/lib/i18n/LocaleProvider";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

/** A bill the member may send proof for, as the browser sees it (no record ids). */
export interface ProofTargetView { token: string; label: string; owed: number; exact: boolean }

/**
 * "Sudah membayar?" on the member's Tagihan page (phase 6). The photo is
 * shrunk in the browser; everything — the bill, the channel, the amount — is
 * checked again on the server (submitPaymentClaim).
 */
export function PaymentProofForm({ siteId, targets, channels, today }: {
  siteId: string;
  targets: ProofTargetView[];
  channels: { id: string; label: string }[];
  today: string;
}) {
  const t = useT();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [token, setToken] = useState(targets[0]?.token ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const target = targets.find((x) => x.token === token) ?? null;

  if (!channels.length) return <p className="text-sm text-ink-3" data-member-proof-no-channel>{t("member.proof.noChannel")}</p>;
  if (!targets.length) return <p className="text-sm text-ink-3" data-member-proof-nothing>{t("member.proof.nothing")}</p>;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setSent(false); setBusy(true);
    const fd = new FormData(e.currentTarget);
    const file = fd.get("proof");
    if (file instanceof File && file.size > 0) {
      try { fd.set("proof", await compressPhoto(file, 1600, 0.85), "bukti.jpg"); } catch { /* the server checks the original */ }
    }
    const res = await submitPaymentClaim(siteId, fd);
    setBusy(false);
    if ("error" in res) { setError(res.error); return; }
    setSent(true);
    formRef.current?.reset();
    setToken(targets[0]?.token ?? "");
    startTransition(() => router.refresh());
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4" data-member-proof-form>
      <label className="block sm:col-span-2">
        <span className={flow.label}>{t("member.proof.target")}</span>
        <select name="target" value={token} onChange={(e) => setToken(e.target.value)} className={flow.field}>
          {targets.map((x) => (
            <option key={x.token} value={x.token}>
              {x.label} — {rupiah(x.owed)} {x.exact ? `(${t("member.proof.exact")})` : `(${t("member.proof.upTo")})`}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={flow.label}>{t("member.proof.channel")}</span>
        <select name="channel_id" className={flow.field}>
          {channels.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label className="block">
        <span className={flow.label}>{t("member.proof.amount")}</span>
        <input name="amount" inputMode="numeric" required key={token}
          defaultValue={target ? String(target.owed) : ""} readOnly={!!target?.exact} className={flow.field} />
      </label>
      <label className="block">
        <span className={flow.label}>{t("member.proof.paidOn")}</span>
        <input type="date" name="paid_on" max={today} defaultValue={today} required className={flow.field} />
      </label>
      <label className="block">
        <span className={flow.label}>{t("member.proof.photo")}</span>
        <input type="file" name="proof" accept="image/*" required className="block w-full text-sm text-ink-2 mt-3" />
      </label>
      <label className="block sm:col-span-2">
        <span className={flow.label}>{t("member.proof.note")}</span>
        <input name="note" maxLength={500} className={flow.field} />
      </label>
      {error && <p role="alert" className={`${flow.error} sm:col-span-2`}>{error}</p>}
      {sent && <p role="status" className="sm:col-span-2 text-sm font-semibold text-success-ink" data-member-proof-sent>{t("member.proof.sent")}</p>}
      <div className="sm:col-span-2">
        <button type="submit" disabled={busy} className={pill.primary}>{busy ? t("member.proof.sending") : t("member.proof.send")}</button>
      </div>
    </form>
  );
}
