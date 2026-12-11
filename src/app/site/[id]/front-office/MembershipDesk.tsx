"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AddMemberForm, NewMembershipForm } from "../members/MemberForms";
import type { PlanRow } from "@/lib/actions/membership-actions";
import { setMembershipPayment } from "@/lib/actions/membership-actions";
import {
  approveApplication, listPendingApplications, type PendingApplication,
} from "@/lib/actions/member-form-actions";
import { PaymentChannelSelect } from "@/components/forms/PaymentChannelSelect";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";
import { pill } from "@/components/brand/styles";

/**
 * Selling a membership at the front office (owner, 11 Dec 2026). A walk-in
 * often has no account yet, so the desk starts with who the member is:
 *
 *   Member terdaftar  pick an existing member;
 *   Daftar di meja    staff fill in the full new-member form;
 *   Scan QR           the walk-in scans the site's signup form and fills it
 *                     on their phone; the desk sees it arrive and accepts it.
 *
 * Then the same membership form as everywhere (createMembership), with the
 * dates filled in from today and the plan, and then payment: finance
 * (site.billing) marks it paid on a channel here; anyone else leaves it
 * unpaid for finance, as before. Booking a hot desk is the next counter.
 */

export interface SignupFormQr { id: string; title: string; url: string; svg: string }

type Who = { id: string; name: string; group: string | null; note: string | null };
type Step =
  | { at: "who" }
  | { at: "plan"; who: Who }
  | { at: "pay"; who: Who; membershipId: string; folio: boolean; warning: string | null }
  | { at: "done"; who: Who; paid: boolean; note: string | null };

const tab = (on: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold border transition-colors ${
    on ? "bg-brand text-white border-brand" : "bg-white text-ink-2 border-line-strong hover:bg-canvas"}`;
const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";
const jam = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function MembershipDesk({
  siteId, siteSlug, today, members, plans, canManualDiscount, canBilling, canViewApplications,
  channels, forms, initialPending,
}: {
  siteId: string; siteSlug: string;
  /** Jakarta, YYYY-MM-DD. */
  today: string;
  members: { id: string; label: string; group_name?: string | null }[];
  plans: PlanRow[];
  canManualDiscount: boolean;
  /** site.billing: may mark the new membership paid here. */
  canBilling: boolean;
  /** site.members.view: sees the applications that arrive from the QR form. */
  canViewApplications: boolean;
  channels: PaymentChannelOption[];
  /** The site's open signup forms, each with its QR code. */
  forms: SignupFormQr[];
  initialPending: PendingApplication[];
}) {
  // Closed until the desk presses "Jual membership" (owner's flow), so the
  // other counters' forms are not crowded by a second set of fields.
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>({ at: "who" });
  const [mode, setMode] = useState<"existing" | "new" | "qr">(members.length ? "existing" : "new");
  const reset = () => setStep({ at: "who" });
  const close = () => { setOpen(false); setStep({ at: "who" }); };

  const steps = ["Member", "Paket", "Pembayaran"];
  const stepNo = step.at === "who" ? 0 : step.at === "plan" ? 1 : 2;

  if (!open) {
    return (
      <button type="button" className={pill.primarySm} onClick={() => setOpen(true)} data-open-membership-desk>
        Jual membership
      </button>
    );
  }

  return (
    <div data-membership-desk={step.at}>
      <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold mb-5" aria-label="Langkah">
        {steps.map((s, i) => (
          <li key={s} className={`inline-flex items-center gap-1.5 ${i <= stepNo ? "text-brand-ink" : "text-ink-3"}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${
              i < stepNo || step.at === "done" ? "bg-brand text-white" : i === stepNo ? "bg-brand-soft text-brand-ink" : "bg-canvas text-ink-3"}`}>
              {i + 1}
            </span>
            {s}
            {i < steps.length - 1 && <span aria-hidden className="text-ink-3 mx-1">›</span>}
          </li>
        ))}
      </ol>

      {step.at === "who" && (
        <>
          <div className="flex flex-wrap gap-2 mb-5" role="tablist">
            <button type="button" role="tab" aria-selected={mode === "existing"} className={tab(mode === "existing")}
              onClick={() => setMode("existing")} data-desk-mode="existing">
              <span aria-hidden className="material-symbols-outlined text-base">person_search</span>
              Member terdaftar
            </button>
            <button type="button" role="tab" aria-selected={mode === "new"} className={tab(mode === "new")}
              onClick={() => setMode("new")} data-desk-mode="new">
              <span aria-hidden className="material-symbols-outlined text-base">person_add</span>
              Daftar di meja
            </button>
            <button type="button" role="tab" aria-selected={mode === "qr"} className={tab(mode === "qr")}
              onClick={() => setMode("qr")} data-desk-mode="qr">
              <span aria-hidden className="material-symbols-outlined text-base">qr_code_2</span>
              Scan QR
            </button>
          </div>

          {mode === "existing" && (
            members.length === 0 ? (
              <p className="text-sm text-ink-3">Belum ada member aktif. Pakai &ldquo;Daftar di meja&rdquo; atau &ldquo;Scan QR&rdquo;.</p>
            ) : (
              <NewMembershipForm siteId={siteId} members={members} plans={plans} label="Jual membership"
                canManualDiscount={canManualDiscount} today={today} defaultOpen defaultStatus="active"
                onCancel={close}
                onCreated={(m) => {
                  const picked = members.find((x) => x.id === m.memberId);
                  setStep({ at: "pay", who: { id: m.memberId, name: picked?.label ?? "Member", group: picked?.group_name ?? null, note: null },
                    membershipId: m.id, folio: m.folio, warning: m.warning });
                }} />
            )
          )}

          {mode === "new" && (
            <div>
              <p className="text-sm text-ink-3 mb-4">
                Petugas mengisi data calon member. Setelah disimpan, langsung lanjut ke paket membership.
              </p>
              <AddMemberForm siteId={siteId} siteSlug={siteSlug}
                onCancel={close}
                onCreated={(m) => setStep({ at: "plan", who: {
                  id: m.id, name: m.name, group: null,
                  note: [m.created ? "Akun Cosystem baru dibuat." : "Email ini sudah punya akun Cosystem; akun itu yang dijadikan member.", m.note]
                    .filter(Boolean).join(" "),
                } })} />
            </div>
          )}

          {mode === "qr" && (
            <div className="mb-4 text-right">
              <button type="button" className={smallBtn} onClick={close}>Tutup</button>
            </div>
          )}
          {mode === "qr" && (
            <QrSignup siteId={siteId} siteSlug={siteSlug} forms={forms} initialPending={initialPending}
              canView={canViewApplications}
              onAccepted={(who) => setStep({ at: "plan", who })} />
          )}
        </>
      )}

      {step.at === "plan" && (
        <div>
          {step.who.note && (
            <p className="mb-4 text-sm text-success-ink bg-success-soft rounded-xl px-3 py-2" data-desk-member-note>
              {step.who.name} terdaftar sebagai member. {step.who.note}
            </p>
          )}
          <NewMembershipForm siteId={siteId} siteMemberId={step.who.id} memberName={step.who.name}
            groupName={step.who.group} plans={plans} canManualDiscount={canManualDiscount}
            today={today} defaultOpen defaultStatus="active"
            onCancel={reset}
            onCreated={(m) => setStep({ at: "pay", who: step.who, membershipId: m.id, folio: m.folio, warning: m.warning })} />
          <p className="text-xs text-ink-3 mt-3">
            Batal di sini tidak menghapus member yang baru dibuat; ia tetap ada di daftar member.
          </p>
        </div>
      )}

      {step.at === "pay" && (
        <PayStep siteId={siteId} step={step} canBilling={canBilling} channels={channels}
          onDone={(paid, note) => setStep({ at: "done", who: step.who, paid, note })} />
      )}

      {step.at === "done" && (
        <div className="space-y-4" data-desk-done={step.paid ? "paid" : "unpaid"}>
          <p className="text-sm text-success-ink bg-success-soft rounded-xl px-3 py-2">
            Membership tersimpan{step.paid ? " dan lunas" : ""}.{step.note ? ` ${step.note}` : ""}
          </p>
          <NextSteps onReset={reset} onClose={close} />
        </div>
      )}
    </div>
  );
}

// ─── Payment ────────────────────────────────────────────────────────────────

function PayStep({ siteId, step, canBilling, channels, onDone }: {
  siteId: string;
  step: Extract<Step, { at: "pay" }>;
  canBilling: boolean;
  channels: PaymentChannelOption[];
  onDone: (paid: boolean, note: string | null) => void;
}) {
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pay() {
    setBusy(true); setError("");
    const res = await setMembershipPayment(siteId, step.membershipId, "paid", channelId);
    setBusy(false);
    if (res?.error) { setError(res.error); return; }
    onDone(true, null);
  }

  return (
    <div className="space-y-4" data-desk-pay>
      {step.warning && <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{step.warning}</p>}
      {step.folio ? (
        <>
          <p className="text-sm text-ink-2">Membership tersimpan dan ditagihkan ke folio — dibayar lewat folio, bukan di sini.</p>
          <button type="button" className={pill.primarySm} onClick={() => onDone(false, "Ditagihkan ke folio.")}>Lanjut</button>
        </>
      ) : canBilling ? (
        <>
          <p className="text-sm text-ink-2">Membership tersimpan, belum lunas. Terima pembayarannya sekarang:</p>
          <div className="flex flex-wrap items-end gap-3">
            <PaymentChannelSelect channels={channels} value={channelId} onChange={setChannelId} className="w-56" />
            <button type="button" className={pill.primarySm} disabled={busy || !channelId} onClick={pay} data-desk-mark-paid>
              {busy ? "Menyimpan…" : "Tandai lunas"}
            </button>
            <button type="button" className={smallBtn} onClick={() => onDone(false, "Belum lunas — bisa dilunasi nanti dari halaman member.")}>
              Bayar nanti
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
        </>
      ) : (
        <>
          <p className="text-sm text-ink-2">
            Membership tersimpan, belum lunas. Pembayarannya dicatat bagian keuangan (izin tagihan diperlukan untuk menandai lunas).
          </p>
          <button type="button" className={pill.primarySm} onClick={() => onDone(false, null)}>Lanjut</button>
        </>
      )}
    </div>
  );
}

function NextSteps({ onReset, onClose }: { onReset: () => void; onClose: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <a href="#booking" className={pill.primarySm}>
        <span aria-hidden className="material-symbols-outlined text-lg mr-1.5">desk</span>
        Lanjut: booking hot desk / ruangan
      </a>
      <button type="button" className={smallBtn} onClick={onReset}>Jual membership lain</button>
      <button type="button" className={smallBtn} onClick={onClose}>Tutup</button>
    </div>
  );
}

// ─── QR signup ──────────────────────────────────────────────────────────────

const POLL_MS = 5000;

function QrSignup({ siteId, siteSlug, forms, initialPending, canView, onAccepted }: {
  siteId: string; siteSlug: string;
  forms: SignupFormQr[];
  initialPending: PendingApplication[];
  canView: boolean;
  onAccepted: (who: Who) => void;
}) {
  const [formId, setFormId] = useState(forms[0]?.id ?? "");
  const [pending, setPending] = useState(initialPending);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const form = forms.find((f) => f.id === formId) ?? forms[0];

  // Poll while the QR is on screen: the walk-in is filling it in right now.
  const load = useCallback(async () => {
    try { setPending(await listPendingApplications(siteId)); } catch { /* keep the last list */ }
  }, [siteId]);
  useEffect(() => {
    if (!canView) return;
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [canView, load]);

  async function accept(a: PendingApplication) {
    setBusy(a.id); setError("");
    const res = await approveApplication(siteId, a.id);
    setBusy("");
    if ("error" in res) { setError(res.error ?? "Gagal."); load(); return; }
    onAccepted({
      id: res.member_id, name: a.name, group: a.group_name,
      note: [res.already ? "Ia sudah member sebelumnya; pendaftarannya dikaitkan ke profilnya."
        : res.created_account ? "Akun Cosystem baru dibuat dengan username dan password yang ia isi." : null, res.note]
        .filter(Boolean).join(" ") || null,
    });
  }

  if (!form) {
    return (
      <p className="text-sm text-ink-2 bg-canvas rounded-xl px-4 py-3" data-desk-no-form>
        Site ini belum punya formulir pendaftaran yang terbuka.{" "}
        <Link href={`/site/${siteSlug}/members?tab=formulir`} className="text-brand-ink font-semibold hover:underline">
          Buat atau buka formulir
        </Link>{" "}
        di Member → Formulir, lalu kembali ke sini.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] gap-6" data-desk-qr>
      <div className="text-center">
        <div className="mx-auto w-56 h-56 p-3 bg-white border border-line rounded-2xl [&>svg]:w-full [&>svg]:h-full"
          role="img" aria-label={`Kode QR formulir ${form.title}`}
          dangerouslySetInnerHTML={{ __html: form.svg }} />
        {forms.length > 1 && (
          <select value={form.id} onChange={(e) => setFormId(e.target.value)} aria-label="Formulir"
            className="mt-3 w-full border border-line-strong rounded-lg px-3 py-2 text-sm bg-white">
            {forms.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
          </select>
        )}
        <p className="mt-2 text-xs text-ink-3 break-all">{form.url}</p>
      </div>

      <div className="min-w-0">
        <ol className="text-sm text-ink-2 list-decimal pl-5 space-y-1 mb-4">
          <li>Minta calon member memindai kode QR dengan ponselnya.</li>
          <li>Ia mengisi data diri, username, dan password, membaca Peraturan, lalu mengirim.</li>
          <li>Namanya muncul di bawah. Cocokkan dengan orangnya, lalu <b>Terima &amp; lanjut</b> ke paket.</li>
        </ol>

        {!canView ? (
          <p className="text-sm text-ink-3">Anda tidak punya izin melihat pendaftaran masuk.</p>
        ) : (
          <div className="border border-line rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-canvas flex items-center justify-between gap-3">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-3">
                Pendaftaran menunggu ({pending.length})
              </h4>
              <button type="button" className="text-xs text-brand-ink hover:underline" onClick={load}>Muat ulang</button>
            </div>
            {pending.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-ink-3">
                Belum ada. Daftar ini diperbarui otomatis tiap {POLL_MS / 1000} detik.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {pending.slice().reverse().map((a) => (
                  <li key={a.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3" data-desk-application={a.email}>
                    <div className="min-w-0">
                      <p className="font-medium text-ink truncate">{a.name}</p>
                      <p className="text-xs text-ink-3 truncate">
                        {a.email}{a.phone ? ` · ${a.phone}` : ""} · {jam(a.created_at)}{forms.length > 1 ? ` · ${a.form_title}` : ""}
                      </p>
                    </div>
                    <button type="button" className={pill.primarySm} disabled={!!busy} onClick={() => accept(a)}>
                      {busy === a.id ? "Memproses…" : "Terima & lanjut"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
        <p className="mt-3 text-xs text-ink-3">
          Pendaftaran yang tidak dikenal bisa ditolak di{" "}
          <Link href={`/site/${siteSlug}/members?tab=formulir`} className="text-brand-ink hover:underline">Member → Formulir</Link>.
        </p>
      </div>
    </div>
  );
}
