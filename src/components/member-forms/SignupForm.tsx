"use client";

import { useState } from "react";
import Link from "next/link";
import { HouseRulesView, houseRuleChips, type HouseRulesData } from "@/components/site/HouseRulesView";
import { t, type Lang } from "@/lib/i18n/strings";
import { submitMemberApplication } from "@/lib/actions/member-form-actions";
import type { FormField } from "@/lib/coworking/member-forms";
import { CircleCropDialog } from "@/components/photo/CircleCropDialog";
import { TelegramConnect, type TelegramAuth } from "./TelegramConnect";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { initials } from "@/lib/coworking/initials";
import { GuestSignupBody } from "./GuestSignupCard";

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={flow.label}>{label}{required && <span className="text-brand-ink"> *</span>}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}

export type SignupGroup = { id: string; name: string };

/** Profile photo: placed in a round frame in the browser (CircleCropDialog), shown as a round preview, sent as "photo". */
function PhotoField({ photo, onChange }: {
  photo: { blob: Blob; url: string } | null; onChange: (p: { blob: Blob; url: string } | null) => void;
}) {
  const [cropping, setCropping] = useState<File | null>(null);
  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (file) setCropping(file);
  }
  return (
    <div>
      <span className={flow.label}>Foto profil</span>
      <div className="flex items-center gap-4 mt-1">
        <div className="w-16 h-16 shrink-0 rounded-full bg-canvas border border-line overflow-hidden flex items-center justify-center">
          {photo
            // eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not a remote image
            ? <img src={photo.url} alt="Pratinjau foto profil" className="w-full h-full object-cover" data-photo-preview />
            : <span aria-hidden className="material-symbols-outlined text-3xl text-ink-3">person</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center rounded-full border border-line-strong bg-white px-4 py-2 text-sm font-semibold text-ink-2 hover:bg-canvas cursor-pointer">
            {photo ? "Ganti foto" : "Pilih foto"}
            <input type="file" accept="image/*" onChange={pick} className="sr-only" aria-label="Foto profil" data-photo-input />
          </label>
          {photo && (
            <button type="button" onClick={() => { URL.revokeObjectURL(photo.url); onChange(null); }}
              className="text-sm text-ink-3 hover:text-ink-2 underline">Hapus</button>
          )}
        </div>
      </div>
      {cropping && (
        <CircleCropDialog file={cropping} size={800} onCancel={() => setCropping(null)}
          onDone={(blob) => {
            setCropping(null);
            if (photo) URL.revokeObjectURL(photo.url);
            onChange({ blob, url: URL.createObjectURL(blob) });
          }} />
      )}
    </div>
  );
}

/**
 * The form a visitor fills in. With `preview` (the builder's live preview)
 * nothing is sent: the button only checks the fields the way the browser
 * would, and says so.
 */
export function SignupForm({ token, fields, siteName, groups = [], telegramBot = null, preview = false, rules = null, lang = "id" }: {
  token: string; fields: FormField[]; siteName: string; groups?: SignupGroup[];
  /** The site's house rules, shown inside the form at the bottom, just above the submit button (owner, 9 Dec 2026). */
  rules?: HouseRulesData | null; lang?: Lang;
  /** The bot for "Hubungkan Telegram"; without it only the typed username. */
  telegramBot?: string | null; preview?: boolean;
}) {
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [tg, setTg] = useState<TelegramAuth | null>(null);
  const thisYear = new Date().getFullYear();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [tried, setTried] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (preview) { setTried(true); return; }
    setError(""); setBusy(true);
    const fd = new FormData(e.currentTarget);
    if (fd.get("password") !== fd.get("password_confirm")) { setBusy(false); setError("Konfirmasi password tidak sama."); return; }
    if (photo) fd.set("photo", photo.blob, "foto.jpg");
    const res = await submitMemberApplication(token, fd);
    setBusy(false);
    if ("error" in res) { setError(res.error ?? "Gagal mengirim."); return; }
    setDone(true);
  }

  if (done) {
    return (
      <div className="mt-6 rounded-2xl border border-success-line bg-success-soft px-4 py-4 text-sm text-success-ink" role="status" data-signup-done>
        <p className="font-semibold">Terima kasih, pendaftaran Anda sudah kami terima.</p>
        <p className="mt-1">Tim {siteName} akan meninjau dan menghubungi Anda.</p>
        {/* Where to sign in (owner, 9 Dec 2026). The account only exists once
            the site accepts the application, so say "after", not "now". */}
        <p className="mt-3 border-t border-success-line pt-3" data-signup-login-hint>
          Setelah pendaftaran diterima, Anda bisa masuk ke akun Anda di{" "}
          <Link href="/account" className="font-semibold underline">cosystem.co/account</Link>{" "}
          dengan username atau email dan password Anda.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4" data-signup-form={preview ? "preview" : ""}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Nama lengkap" required><input name="name" required maxLength={200} autoComplete="name" className={flow.field} /></Field>
        <Field label="Nama panggilan" required><input name="nickname" required maxLength={100} autoComplete="nickname" className={flow.field} /></Field>
      </div>
      <Field label="Email" required><input name="email" type="email" required maxLength={320} autoComplete="email" className={flow.field} /></Field>
      <Field label="Nomor telepon"><input name="phone" type="tel" maxLength={40} autoComplete="tel" placeholder="0812…" className={flow.field} /></Field>
      {/* Sign-in (owner, 6 Dec 2026): a username and a password for the
          account made when the site accepts this application. */}
      <fieldset className="rounded-2xl border border-line bg-canvas/50 p-4 space-y-4" data-account-fields>
        <legend className="px-1 text-xs font-bold uppercase tracking-[0.08em] text-ink-2">Akun untuk masuk</legend>
        <Field label="Username" required hint="3–30 huruf kecil, angka, titik atau garis bawah; diawali huruf. Bisa dipakai masuk selain email.">
          <input name="username" required minLength={3} maxLength={30} pattern="@?[A-Za-z][A-Za-z0-9_.]{2,29}"
            autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder="mis. budi.santoso" className={flow.field} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Password" required hint="Minimal 8 karakter.">
            <input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={flow.field} />
          </Field>
          <Field label="Ulangi password" required>
            <input name="password_confirm" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={flow.field} />
          </Field>
        </div>
        <p className="text-xs text-ink-3">
          Akun aktif setelah pendaftaran diterima {siteName}. Kalau email Anda sudah terdaftar di Cosystem, password lama tetap berlaku.
        </p>
      </fieldset>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Tahun lahir" required>
          <input name="birth_year" type="number" inputMode="numeric" required min={1900} max={thisYear} step={1}
            placeholder="1995" className={flow.field} />
        </Field>
        <Field label="Jenis kelamin">
          <select name="gender" defaultValue="" className={flow.field}>
            <option value="">—</option>
            <option value="male">Laki-laki</option>
            <option value="female">Perempuan</option>
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Perusahaan"><input name="company_name" maxLength={200} autoComplete="organization" className={flow.field} /></Field>
        <Field label="Jabatan / Skill"><input name="profession" maxLength={200} placeholder="Desainer, developer, marketing manager…" className={flow.field} /></Field>
      </div>
      {groups.length > 0 && (
        <Field label="Team" hint={`Team atau perusahaan yang sudah terdaftar di ${siteName}.`}>
          <select name="group_id" defaultValue="" className={flow.field}>
            <option value="">— tidak ada / belum terdaftar —</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </Field>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Akun media sosial">
          <input name="social_media" maxLength={200} placeholder="Mis. @namaanda (Instagram)" className={flow.field} />
        </Field>
        <div>
          <span className={flow.label}>Akun Telegram</span>
          {telegramBot && (
            <div className="mt-1 mb-2">
              <TelegramConnect bot={telegramBot} value={tg} onChange={setTg} />
              {tg && <input type="hidden" name="telegram_auth" value={JSON.stringify(tg)} />}
            </div>
          )}
          {!tg && (
            <>
              <input name="telegram" maxLength={100} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                placeholder="@username" aria-label="Username Telegram" className={flow.field} />
              <span className="block text-xs text-ink-3 mt-1">
                {telegramBot ? "Atau ketik username Telegram, mis. @namaanda." : "Username Telegram, mis. @namaanda."}
              </span>
            </>
          )}
        </div>
      </div>
      <PhotoField photo={photo} onChange={setPhoto} />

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

      {rules && (rules.rules.length > 0 || houseRuleChips(rules, lang).length > 0) && (
        <div className="rounded-2xl border border-line bg-cream-2 p-4" data-signup-rules>
          <HouseRulesView data={rules} lang={lang} compact note={t("rules.signupNote", lang)} />
        </div>
      )}

      {/* Honeypot: hidden from people, filled by bots. */}
      {!preview && (
        <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
          <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
        </div>
      )}

      {error && <p role="alert" className={flow.error}>{error}</p>}
      {preview && tried && (
        <p role="status" className="text-sm rounded-xl border border-line bg-canvas px-3 py-2 text-ink-2" data-preview-sent>
          Ini pratinjau — isian lolos pemeriksaan, tetapi tidak dikirim.
        </p>
      )}
      <button type="submit" disabled={busy} className={`${pill.primary} w-full`}>{busy ? "Mengirim…" : "Kirim pendaftaran"}</button>
    </form>
  );
}

/** The white card of the public page: site, title, intro, then the form. */
export function SignupCard({ token, siteName, title, intro, fields, groups, telegramBot, open, preview = false, logoUrl = null, headerUrl = null, rules = null, lang = "id",
  guest = null, initialTab = "member" }: {
  /**
   * The site's guest form (owner, 12 Dec 2026): with it the card has two
   * tabs, Member and Tamu, and the person picks. Null: member form only.
   */
  guest?: { token: string; open: boolean } | null;
  /** The tab that opens first: the one whose link or QR was used. */
  initialTab?: "member" | "guest";
  token: string; siteName: string; title: string; intro: string | null; fields: FormField[];
  groups?: SignupGroup[]; telegramBot?: string | null; open: boolean; preview?: boolean;
  /** The site's own logo and header photo (20261209090000), when it has them. */
  logoUrl?: string | null; headerUrl?: string | null;
  /** The site's house rules ("Peraturan" / "House Rules"), shown above the form when there are any. */
  rules?: HouseRulesData | null;
  /** The reader's language, for the house rules' frame. */
  lang?: Lang;
}) {
  const showRules = !!rules && (rules.rules.length > 0 || houseRuleChips(rules, lang).length > 0);
  const [tab, setTab] = useState<"member" | "guest">(guest ? initialTab : "member");
  const asGuest = !!guest && tab === "guest";
  const tabCls = (on: boolean) =>
    `flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${on ? "bg-white text-ink shadow-card" : "text-ink-3 hover:text-ink"}`;
  return (
    <section className="bg-white rounded-3xl border border-line shadow-card overflow-hidden">
      {headerUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
        <img src={headerUrl} alt={`Foto ${siteName}`} className="w-full h-40 md:h-52 object-cover" data-site-header />
      )}
      <div className="p-6 md:p-8">
      {/*
        The site leads (owner, 6 Dec 2026): its logo in a circle, centred —
        over the header photo's edge when there is one — then its name, large,
        and the form's name a step smaller. Initials stand in for a missing logo.
      */}
      <div className="text-center" data-signup-head>
        <div className={`mx-auto mb-3 w-20 h-20 rounded-full bg-white border-4 border-white shadow-card overflow-hidden flex items-center justify-center ${headerUrl ? "-mt-16 relative" : ""}`}>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
            <img src={logoUrl} alt={`Logo ${siteName}`} className="w-full h-full object-contain" data-site-logo />
          ) : (
            <span aria-hidden data-site-logo-placeholder
              className="w-full h-full rounded-full bg-brand text-white text-2xl font-extrabold tracking-[-0.04em] flex items-center justify-center">
              {initials(siteName)}
            </span>
          )}
        </div>
        <p className="text-[26px] md:text-[30px] leading-[1.1] font-extrabold tracking-[-0.035em] text-ink" data-site-name>{siteName}</p>
        <h1 className="text-lg font-bold tracking-[-0.02em] text-ink-2 mt-1">{asGuest ? (lang === "en" ? "Guest details" : "Data tamu") : title}</h1>
      </div>
      {guest && (
        <div className="mt-5" data-signup-tabs={tab}>
          <div role="tablist" aria-label={lang === "en" ? "Sign up as" : "Daftar sebagai"} className="flex gap-1 rounded-full bg-canvas p-1">
            <button type="button" role="tab" aria-selected={!asGuest} className={tabCls(!asGuest)} onClick={() => setTab("member")} data-signup-tab="member">
              Member
            </button>
            <button type="button" role="tab" aria-selected={asGuest} className={tabCls(asGuest)} onClick={() => setTab("guest")} data-signup-tab="guest">
              {lang === "en" ? "Guest" : "Tamu"}
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-3 text-center">
            {asGuest
              ? (lang === "en" ? "Visiting or booking a room without becoming a member." : "Berkunjung atau booking ruangan tanpa menjadi member.")
              : (lang === "en" ? "Join as a member of this place." : "Bergabung sebagai member tempat ini.")}
          </p>
        </div>
      )}
      {/* Both stay mounted, so what is typed survives a switch of tab. */}
      {guest && (
        <div hidden={!asGuest} data-signup-panel="guest">
          <GuestSignupBody token={guest.token} open={guest.open} />
        </div>
      )}
      <div hidden={asGuest} data-signup-panel="member">
      {intro && <p className="text-sm text-ink-2 mt-3 whitespace-pre-line text-center">{intro}</p>}
      {!open && showRules && rules && (
        <div className="mt-6 rounded-2xl border border-line bg-cream-2 p-4" data-signup-rules>
          <HouseRulesView data={rules} lang={lang} compact />
        </div>
      )}
      {open ? (
        <SignupForm token={token} fields={fields} siteName={siteName} groups={groups} telegramBot={telegramBot} preview={preview} rules={rules} lang={lang} />
      ) : (
        <p className="mt-6 rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink-2" data-form-closed>
          Formulir ini sudah ditutup. Hubungi {siteName} untuk mendaftar.
        </p>
      )}
      </div>
      </div>
    </section>
  );
}
