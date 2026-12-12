"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AddMemberForm, NewMembershipForm } from "../members/MemberForms";
import type { PlanRow } from "@/lib/actions/membership-actions";
import { setMembershipPayment } from "@/lib/actions/membership-actions";
import { createSiteReservation } from "@/lib/actions/site-booking-actions";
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
 *   Member baru       staff fill in the full new-member form;
 *   Daftar dengan QR  the walk-in scans the site's signup form and fills it
 *                     on their phone; the desk sees it arrive and accepts it.
 *
 * Then the same membership form as everywhere (createMembership), with the
 * dates filled in from today and the plan, and then payment: finance
 * (site.billing) marks it paid on a channel here; anyone else leaves it
 * unpaid for finance, as before. Booking a hot desk is the next counter.
 */

export interface SignupFormQr { id: string; title: string; url: string; svg: string }

type Who = { id: string; name: string; group: string | null; note: string | null };
/** What was sold, for the Day Pass's hot-desk booking. */
type Sold = { membershipId: string; planId: string; starts_on: string; ends_on: string; status: string };
type Step =
  | { at: "who" }
  | { at: "plan"; who: Who }
  | { at: "pay"; who: Who; sold: Sold; folio: boolean; warning: string | null }
  | { at: "done"; who: Who; sold: Sold; paid: boolean; note: string | null };

/** A hot desk the desk can book a Day Pass onto. */
export interface DeskUnit { id: string; name: string }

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
  channels, forms, initialPending, hotDesks, canBook,
}: {
  /** Hot desks let by the day: where a Day Pass sits. */
  hotDesks: DeskUnit[];
  /** site.reservations: may book the desk. */
  canBook: boolean;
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
  // Closed until the desk presses "Jual paket membership" (owner's flow), so the
  // other counters' forms are not crowded by a second set of fields.
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>({ at: "who" });
  const [mode, setMode] = useState<"existing" | "new" | "qr">(members.length ? "existing" : "new");
  const reset = () => setStep({ at: "who" });
  const close = () => { setOpen(false); setStep({ at: "who" }); };

  const soldOf = (m: { id: string; planId: string; starts_on: string; ends_on: string; status: string }): Sold =>
    ({ membershipId: m.id, planId: m.planId, starts_on: m.starts_on, ends_on: m.ends_on, status: m.status });
  // A plan that gives the hot desk (every day, or a number of days —
  // 20261223090000): book today's desk in the same visit. A Day Pass books
  // all its days; any other plan books today, and the member's other days
  // are booked when they come in.
  const dayPass = (s: Sold) => {
    const plan = plans.find((p) => p.id === s.planId);
    return !!plan && (plan.hot_desk_included || plan.day_passes_per_month > 0);
  };
  const deskRange = (s: Sold) => {
    const daily = plans.find((p) => p.id === s.planId)?.period === "daily";
    if (daily) return { from: s.starts_on, to: s.ends_on };
    const day = today >= s.starts_on && today <= s.ends_on ? today : s.starts_on;
    return { from: day, to: day };
  };

  const steps = ["Member", "Paket", "Pembayaran"];
  const stepNo = step.at === "who" ? 0 : step.at === "plan" ? 1 : 2;

  if (!open) {
    return (
      <button type="button" className={pill.primarySm} onClick={() => setOpen(true)} data-open-membership-desk>
        Jual paket membership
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
              Member baru
            </button>
            <button type="button" role="tab" aria-selected={mode === "qr"} className={tab(mode === "qr")}
              onClick={() => setMode("qr")} data-desk-mode="qr">
              <span aria-hidden className="material-symbols-outlined text-base">qr_code_2</span>
              Daftar dengan QR
            </button>
          </div>

          {mode === "existing" && (
            members.length === 0 ? (
              <p className="text-sm text-ink-3">Belum ada member aktif. Pakai &ldquo;Member baru&rdquo; atau &ldquo;Daftar dengan QR&rdquo;.</p>
            ) : (
              <NewMembershipForm siteId={siteId} members={members} plans={plans} label="Jual paket membership" heading="Paket untuk member terdaftar"
                canManualDiscount={canManualDiscount} today={today} defaultOpen defaultStatus="active"
                onCancel={close}
                onCreated={(m) => {
                  const picked = members.find((x) => x.id === m.memberId);
                  setStep({ at: "pay", who: { id: m.memberId, name: picked?.label ?? "Member", group: picked?.group_name ?? null, note: null },
                    sold: soldOf(m), folio: m.folio, warning: m.warning });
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
            onCreated={(m) => setStep({ at: "pay", who: step.who, sold: soldOf(m), folio: m.folio, warning: m.warning })} />
          <p className="text-xs text-ink-3 mt-3">
            Batal di sini tidak menghapus member yang baru dibuat; ia tetap ada di daftar member.
          </p>
        </div>
      )}

      {step.at === "pay" && (
        <PayStep siteId={siteId} step={step} canBilling={canBilling} channels={channels}
          onDone={(paid, note) => setStep({ at: "done", who: step.who, sold: step.sold, paid, note })} />
      )}

      {step.at === "done" && (
        <div className="space-y-4" data-desk-done={step.paid ? "paid" : "unpaid"}>
          <p className="text-sm text-success-ink bg-success-soft rounded-xl px-3 py-2">
            Membership tersimpan{step.paid ? " dan lunas" : ""}.{step.note ? ` ${step.note}` : ""}
          </p>
          {dayPass(step.sold) && canBook && (
            <DayPassDesk siteId={siteId} sold={step.sold} hotDesks={hotDesks} range={deskRange(step.sold)} today={today} />
          )}
          <NextSteps onReset={reset} onClose={close} deskDone={dayPass(step.sold) && canBook && hotDesks.length > 0} />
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
    const res = await setMembershipPayment(siteId, step.sold.membershipId, "paid", channelId);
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

function NextSteps({ onReset, onClose, deskDone = false }: {
  onReset: () => void; onClose: () => void;
  /** A Day Pass: its hot desk has its own button above, so this is only for other rooms. */
  deskDone?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {deskDone ? (
        <a href="#booking" className={smallBtn}>Booking ruangan lain</a>
      ) : (
        <a href="#booking" className={pill.primarySm}>
          <span aria-hidden className="material-symbols-outlined text-lg mr-1.5">desk</span>
          Lanjut: booking hot desk / ruangan
        </a>
      )}
      <button type="button" className={smallBtn} onClick={onReset}>Jual paket membership lain</button>
      <button type="button" className={smallBtn} onClick={onClose}>Tutup</button>
    </div>
  );
}

// ─── Day Pass: the hot desk ─────────────────────────────────────────────────

/**
 * One press books the hot desk for the Day Pass's days, on the membership:
 * the database counts it against the pass's own quota (one day per day,
 * 20261221090000), so it costs nothing and needs no second payment.
 */
function DayPassDesk({ siteId, sold, hotDesks, range, today }: {
  siteId: string; sold: Sold; hotDesks: DeskUnit[];
  /** The days to book: the whole Day Pass, or one day of a week. */
  range: { from: string; to: string };
  today: string;
}) {
  const [unitId, setUnitId] = useState(hotDesks[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [booked, setBooked] = useState<{ code: string | null; total: number; pricing: string | null } | null>(null);
  const tgl = (ymd: string) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
  const days = range.from === range.to
    ? (range.from === today ? "hari ini" : tgl(range.from))
    : `${tgl(range.from)} – ${tgl(range.to)}`;
  const partOfTerm = range.from !== sold.starts_on || range.to !== sold.ends_on;

  if (hotDesks.length === 0) {
    return <p className="text-sm text-ink-3">Site ini belum punya hot desk harian untuk paket ini.</p>;
  }
  if (booked) {
    return (
      <p className="text-sm text-success-ink bg-success-soft rounded-xl px-3 py-2" data-day-pass-booked={booked.total}>
        Hot desk dibooking untuk {days}
        {booked.total > 0 ? ` — sisa tagihan Rp${booked.total.toLocaleString("id-ID")}` : " — gratis dari paket"}.{" "}
        {booked.code && <Link href={`/site/booking/${booked.code}`} className="font-semibold hover:underline">Lihat booking {booked.code}</Link>}
      </p>
    );
  }

  async function book() {
    setBusy(true); setError("");
    const fd = new FormData();
    fd.set("unit_id", unitId);
    fd.set("membership_id", sold.membershipId);
    fd.set("start_date", range.from);
    fd.set("end_date", range.to);
    fd.set("seats", "1");
    const res = await createSiteReservation(siteId, fd);
    setBusy(false);
    if (!("success" in res) || !res.success) { setError(("error" in res && res.error) || "Booking gagal."); return; }
    setBooked({ code: res.code ?? null, total: Number(res.total ?? 0), pricing: res.pricing ?? null });
  }

  return (
    <div className="rounded-2xl border border-line p-4" data-day-pass-desk>
      <p className="text-sm font-semibold text-ink mb-1">Hot desk {days}</p>
      <p className="text-xs text-ink-3 mb-3">
        Termasuk di paket — tidak ada tagihan tambahan.
        {partOfTerm && " Hari lain dalam masa berlaku dibooking saat member datang (Sewa ruangan → hot desk, pilih membership-nya)."}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        {hotDesks.length > 1 && (
          <label className="block">
            <span className="block text-xs font-medium text-ink mb-1">Hot desk</span>
            <select value={unitId} onChange={(e) => setUnitId(e.target.value)}
              className="border border-line-strong rounded-lg px-3 py-2 text-sm bg-white">
              {hotDesks.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
        )}
        <button type="button" className={pill.primarySm} disabled={busy || !unitId} onClick={book} data-day-pass-book>
          {busy ? "Membooking…" : `Booking hot desk ${days}`}
        </button>
      </div>
      {sold.status !== "active" && (
        <p className="mt-2 text-xs text-amber-900">Membership ini berstatus Menunggu; hot desk hanya bisa dibooking dengan membership aktif.</p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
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
        <Link href={`/site/${siteSlug}/formulir`} className="text-brand-ink font-semibold hover:underline">
          Buat atau buka formulir
        </Link>{" "}
        di Registration form, lalu kembali ke sini.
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
          <Link href={`/site/${siteSlug}/formulir`} className="text-brand-ink hover:underline">Registration form</Link>.
        </p>
      </div>
    </div>
  );
}
