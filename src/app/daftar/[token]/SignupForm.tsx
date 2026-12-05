"use client";

import { useState } from "react";
import { submitMemberApplication } from "@/lib/actions/member-form-actions";
import type { FormField } from "@/lib/coworking/member-forms";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={flow.label}>{label}{required && <span className="text-brand-ink"> *</span>}</span>
      {children}
    </label>
  );
}

export function SignupForm({ token, fields, siteName }: { token: string; fields: FormField[]; siteName: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    const res = await submitMemberApplication(token, new FormData(e.currentTarget));
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal mengirim."); return; }
    setDone(true);
  }

  if (done) {
    return (
      <div className="mt-6 rounded-2xl border border-success-line bg-success-soft px-4 py-4 text-sm text-success-ink" role="status" data-signup-done>
        <p className="font-semibold">Terima kasih, pendaftaran Anda sudah kami terima.</p>
        <p className="mt-1">Tim {siteName} akan meninjau dan menghubungi Anda.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4" data-signup-form>
      <Field label="Nama lengkap" required><input name="name" required maxLength={200} autoComplete="name" className={flow.field} /></Field>
      <Field label="Email" required><input name="email" type="email" required maxLength={320} autoComplete="email" className={flow.field} /></Field>
      <Field label="Nomor WhatsApp"><input name="phone" type="tel" maxLength={40} autoComplete="tel" placeholder="0812…" className={flow.field} /></Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Perusahaan"><input name="company_name" maxLength={200} autoComplete="organization" className={flow.field} /></Field>
        <Field label="Profesi"><input name="profession" maxLength={200} className={flow.field} /></Field>
      </div>
      <Field label="Jenis kelamin">
        <select name="gender" defaultValue="" className={flow.field}>
          <option value="">—</option>
          <option value="male">Laki-laki</option>
          <option value="female">Perempuan</option>
        </select>
      </Field>

      {fields.map((f) => (
        f.type === "checkbox" ? (
          <label key={f.id} className="flex items-start gap-3 text-sm text-ink-2">
            <input type="checkbox" name={`q_${f.id}`} required={f.required} className="accent-brand mt-1" />
            <span>{f.label}{f.required && <span className="text-brand-ink"> *</span>}</span>
          </label>
        ) : (
          <Field key={f.id} label={f.label} required={f.required}>
            {f.type === "textarea" ? (
              <textarea name={`q_${f.id}`} rows={3} required={f.required} maxLength={2000} className={flow.textarea} />
            ) : f.type === "select" ? (
              <select name={`q_${f.id}`} required={f.required} defaultValue="" className={flow.field}>
                <option value="">— pilih —</option>
                {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input name={`q_${f.id}`} required={f.required} maxLength={2000}
                type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                step={f.type === "number" ? "any" : undefined} className={flow.field} />
            )}
          </Field>
        )
      ))}

      {/* Honeypot: hidden from people, filled by bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      {error && <p role="alert" className={flow.error}>{error}</p>}
      <button type="submit" disabled={busy} className={`${pill.primary} w-full`}>{busy ? "Mengirim…" : "Kirim pendaftaran"}</button>
    </form>
  );
}
