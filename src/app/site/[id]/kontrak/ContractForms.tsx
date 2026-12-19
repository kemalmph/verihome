"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchSelect } from "@/components/forms/SearchSelect";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { createSiteContract, linkContractAccount, type ContractFormOptions } from "@/lib/actions/contract-actions";
import { buildInstalments, contractMonths, contractValue, type InstalmentScheme } from "@/lib/coworking/contract-terms";
import { unitTypeLabel } from "@/lib/coworking/taxonomy";

const inputCls = flow.field;
const areaCls = flow.textarea;
const smallBtn =
  "inline-flex items-center justify-center rounded-full border border-line-strong bg-white px-3.5 py-1.5 " +
  "text-xs font-semibold text-ink-2 hover:bg-canvas disabled:opacity-50";
const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${ymd}T00:00:00Z`));

function Field({ label, hint, className = "", children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className={flow.label}>{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}

function ErrorNote({ text }: { text: string }) {
  if (!text) return null;
  return <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{text}</p>;
}

type Mode = "member" | "account" | "name";

/**
 * Who the tenant is: a member of this site, an account by email (found or
 * created — needs site.members), or, for a new contract only, a typed name to
 * be linked to an account later.
 */
export interface TenantPrefill { name: string; email: string; phone: string | null }

function TenantFields({
  siteSlug, members, canCreateAccount, allowName, defaultMember = "", prefill,
}: {
  siteSlug: string; members: ContractFormOptions["members"]; canCreateAccount: boolean; allowName: boolean; defaultMember?: string;
  /** From a marketplace inquiry: the person who asked, typed in already. */
  prefill?: TenantPrefill;
}) {
  const [mode, setMode] = useState<Mode>(
    prefill && !defaultMember ? (canCreateAccount ? "account" : "name")
    : members.length ? "member" : canCreateAccount ? "account" : "name");
  const [member, setMember] = useState(defaultMember);
  const modes: { v: Mode; label: string }[] = [
    { v: "member", label: "Member site" },
    ...(canCreateAccount ? [{ v: "account" as Mode, label: "Akun lewat email" }] : []),
    ...(allowName ? [{ v: "name" as Mode, label: "Nama saja (tautkan nanti)" }] : []),
  ];
  return (
    <fieldset className="sm:col-span-2" data-tenant-fields>
      <legend className={flow.label}>Penyewa</legend>
      <input type="hidden" name="tenant_mode" value={mode} />
      <div className="flex flex-wrap gap-2 mb-3" role="radiogroup">
        {modes.map((m) => (
          <button key={m.v} type="button" role="radio" aria-checked={mode === m.v} onClick={() => setMode(m.v)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border ${mode === m.v ? "bg-brand-soft text-brand-ink border-brand-light" : "bg-white text-ink-2 border-line-strong"}`}>
            {m.label}
          </button>
        ))}
      </div>
      {mode === "member" && (
        <Field label="Member" hint="Belum ada? Pakai akun lewat email, atau tambahkan dulu di halaman Member.">
          <SearchSelect name="site_member_id" required value={member} onChange={setMember} className={inputCls}
            placeholder="Ketik nama member…" options={members.map((m) => ({ value: m.id, label: m.label }))} />
        </Field>
      )}
      {mode === "account" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Nama"><input name="account_name" required defaultValue={prefill?.name} className={inputCls} /></Field>
          <Field label="Email" hint="Akun dicari dari email ini; kalau belum ada, dibuat tanpa password.">
            <input name="account_email" type="email" required defaultValue={prefill?.email} className={inputCls} />
          </Field>
          <Field label="WhatsApp"><input name="account_phone" defaultValue={prefill?.phone ?? ""} className={inputCls} /></Field>
        </div>
      )}
      {mode === "name" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Nama penyewa"><input name="tenant_name" required defaultValue={prefill?.name} className={inputCls} /></Field>
          <Field label="Kontak" hint="Opsional">
            <input name="tenant_contact" defaultValue={prefill ? [prefill.phone, prefill.email].filter(Boolean).join(" · ") : ""} className={inputCls} />
          </Field>
        </div>
      )}
      {mode === "member" && !members.length && (
        <p className="text-xs text-ink-3 mt-2">
          Belum ada member aktif. <Link href={`/site/${siteSlug}/members?tambah=1`} className="text-brand-ink underline">Tambah member</Link>
        </p>
      )}
    </fieldset>
  );
}

export function NewContractForm({
  siteId, siteSlug, options, defaultOpen = false, defaultMember = "", inquiryId, prefill, defaultUnit = "", defaultStarts = "",
}: {
  siteId: string; siteSlug: string; options: ContractFormOptions; defaultOpen?: boolean; defaultMember?: string;
  /** Made from a marketplace inquiry: sent along so the inquiry is marked converted. */
  inquiryId?: string;
  prefill?: TenantPrefill;
  defaultUnit?: string;
  defaultStarts?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const [unitId, setUnitId] = useState(
    options.units.some((u) => u.id === defaultUnit) ? defaultUnit : (options.units[0]?.id ?? ""),
  );
  const unit = options.units.find((u) => u.id === unitId) ?? null;
  const [starts, setStarts] = useState(defaultStarts);
  const [ends, setEnds] = useState("");
  const [rate, setRate] = useState("");
  const [total, setTotal] = useState("");
  const [scheme, setScheme] = useState<InstalmentScheme>("upfront");

  const datesOk = /^\d{4}-\d{2}-\d{2}$/.test(starts) && /^\d{4}-\d{2}-\d{2}$/.test(ends) && ends >= starts;
  const rateN = Number(rate || unit?.price || 0);
  const suggested = datesOk && rateN > 0 ? contractValue(rateN, starts, ends) : null;
  const totalN = total ? Number(total) : suggested ?? 0;
  const months = datesOk ? contractMonths(starts, ends) : null;
  const plan = useMemo(
    () => (datesOk && totalN > 0 ? buildInstalments(scheme, starts, ends, rateN, totalN) : []),
    [datesOk, scheme, starts, ends, rateN, totalN],
  );

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const fd = new FormData(e.currentTarget);
    if (!rate && unit?.price) fd.set("monthly_rate", String(unit.price));
    const res = await createSiteContract(siteId, fd);
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal menyimpan."); return; }
    setDone(res.code ? `Kontrak ${res.code} tersimpan.` : "Kontrak tersimpan.");
    setOpen(false);
    startTransition(() => router.refresh());
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setOpen(true); setDone(""); }} className={pill.primarySm} data-new-contract>
          <span aria-hidden className="material-symbols-outlined text-lg mr-1.5">add</span>
          Kontrak baru
        </button>
        {done && <span className="text-sm text-success-ink" role="status">{done}</span>}
      </div>
    );
  }

  if (!options.units.length) {
    return (
      <div className="bg-white border border-line rounded-3xl p-6 shadow-card text-sm text-ink-2">
        Belum ada unit bulanan/kontrak yang tersedia. Atur unit di{" "}
        <Link href={`/site/${siteSlug}/facilities`} className="text-brand-ink underline">Units & Facilities</Link>.
        <button type="button" onClick={() => setOpen(false)} className={`${smallBtn} ml-3`}>Tutup</button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="bg-white border border-line rounded-3xl p-6 shadow-card" data-contract-form>
      {inquiryId && <input type="hidden" name="inquiry_id" value={inquiryId} />}
      <h3 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">Kontrak baru</h3>
      <p className="text-sm text-ink-3 mb-5">
        Unit langsung ditahan untuk tanggal ini. Pembayaran dan termin dicatat di halaman kontrak setelah disimpan.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TenantFields siteSlug={siteSlug} members={options.members} canCreateAccount={options.canCreateAccount}
          allowName defaultMember={defaultMember} prefill={prefill} />

        <Field label="Unit" className="sm:col-span-2"
          hint={unit?.requires_membership ? "Unit khusus member: penyewanya harus member aktif site ini." : undefined}>
          <select name="unit_id" value={unitId} onChange={(e) => setUnitId(e.target.value)} className={inputCls}>
            {options.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} · {unitTypeLabel(u.unit_type)}{u.price ? ` · ${rupiah(u.price)}/bln` : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mulai">
          <input type="date" name="starts_on" required value={starts} onChange={(e) => setStarts(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Sampai dengan" hint="Hari terakhir, ikut dihitung">
          <input type="date" name="ends_on" required value={ends} onChange={(e) => setEnds(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Harga sewa per bulan" hint={unit?.price ? `Price list ${rupiah(unit.price)}` : "Unit belum punya price list"}>
          <input name="monthly_rate" type="number" min="0" inputMode="numeric" value={rate} placeholder={unit?.price ? String(unit.price) : ""}
            onChange={(e) => setRate(e.target.value)} required={!unit?.price} className={inputCls} />
        </Field>
        <Field label="Nilai kontrak"
          hint={suggested !== null && months ? `Kosongkan untuk ${rupiah(suggested)} (${months.months.toLocaleString("id-ID", { maximumFractionDigits: 2 })} bulan)` : "Harga × lama sewa, bila dikosongkan"}>
          <input name="total_price" type="number" min="0" inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Skema bayar">
          <select name="scheme" value={scheme} onChange={(e) => setScheme(e.target.value as InstalmentScheme)} className={inputCls}>
            <option value="upfront">Lunas di muka (1 termin)</option>
            <option value="monthly">Per bulan (1 termin per bulan)</option>
            <option value="none">Tanpa termin</option>
          </select>
        </Field>
        <Field label="Status">
          <select name="status" defaultValue="confirmed" className={inputCls}>
            <option value="confirmed">Ditandatangani</option>
            <option value="pending">Draft (unit sudah ditahan)</option>
          </select>
        </Field>
        <Field label="No. kontrak" hint="Opsional, mis. 007/PMK/OPS/SK-DU/XI/2026">
          <input name="contract_ref" className={inputCls} />
        </Field>
        <Field label="Catatan" hint="Opsional: bidang usaha, fasilitas khusus, dll.">
          <textarea name="notes" rows={2} className={areaCls} />
        </Field>
      </div>

      {plan.length > 0 && (
        <div className="mt-5 rounded-2xl bg-canvas p-4" data-instalment-preview>
          <p className="text-xs uppercase tracking-wide text-ink-3 mb-2">Termin</p>
          <ul className="text-sm text-ink-2 space-y-1">
            {plan.map((p, i) => (
              <li key={i} className="flex justify-between gap-4 tabular-nums">
                <span>Termin {i + 1} · jatuh tempo {tgl(p.due_date)}</span><span>{rupiah(p.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ErrorNote text={error} />

      <div className="flex gap-3 mt-6">
        <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menyimpan…" : "Simpan kontrak"}</button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }} className={smallBtn}>Batal</button>
      </div>
    </form>
  );
}

/** On a contract that names its tenant only: attach the account. */
export function LinkAccountForm({
  reservationId, siteSlug, members, canCreateAccount,
}: {
  reservationId: string; siteSlug: string; members: ContractFormOptions["members"]; canCreateAccount: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const res = await linkContractAccount(reservationId, new FormData(e.currentTarget));
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal menyimpan."); return; }
    setOpen(false);
    startTransition(() => router.refresh());
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={smallBtn} data-link-account>
        <span aria-hidden className="material-symbols-outlined text-base mr-1">link</span>
        Tautkan akun
      </button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="mt-3 bg-white border border-line rounded-2xl p-5 shadow-card max-w-2xl" data-link-account-form>
      <p className="text-sm text-ink-3 mb-4">
        Kontrak ini belum tertaut ke akun Cosystem. Setelah ditautkan, penyewanya bisa melihat kontrak dan tagihannya
        dari akunnya, dan ia otomatis jadi member site ini (gratis).
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TenantFields siteSlug={siteSlug} members={members} canCreateAccount={canCreateAccount} allowName={false} />
      </div>
      <ErrorNote text={error} />
      <div className="flex gap-3 mt-5">
        <button type="submit" disabled={busy} className={pill.primarySm}>{busy ? "Menautkan…" : "Tautkan"}</button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }} className={smallBtn}>Batal</button>
      </div>
    </form>
  );
}
