"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateMyProfile, type MyProfile } from "@/lib/actions/account-actions";
import { CircleCropDialog } from "@/components/photo/CircleCropDialog";
import { TelegramConnect, type TelegramAuth } from "@/components/member-forms/TelegramConnect";
import { flow } from "@/components/checkout/styles";
import { pill } from "@/components/brand/styles";
import { useLocale, useT } from "@/lib/i18n/LocaleProvider";

function Field({ label, hint, children, className = "" }: {
  label: string; hint?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className={flow.label}>{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}

/**
 * /account/profil: the person's own account data. Sends only whitelisted
 * fields to updateMyProfile, which reads only those anyway.
 */
export function ProfileForm({ profile, telegramBot }: { profile: MyProfile; telegramBot: string | null }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  // Photo: a new one shrunk in the browser, or removal of the stored one.
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const stored = profile.has_photo && !removePhoto ? `/api/account/photo?v=${photoVersion}` : null;

  // Telegram: a fresh connection from the button, or dropping the verified one.
  const [tg, setTg] = useState<TelegramAuth | null>(null);
  const [disconnect, setDisconnect] = useState(false);
  const verified = profile.telegram_verified && !disconnect;

  // A chosen photo is placed in the round frame first (CircleCropDialog).
  const [cropping, setCropping] = useState<File | null>(null);
  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    setError(""); setCropping(file);
  }
  function placedPhoto(blob: Blob) {
    setCropping(null);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto({ blob, url: URL.createObjectURL(blob) }); setRemovePhoto(false);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setDone(""); setBusy(true);
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (photo) fd.set("photo", photo.blob, "foto.jpg");
    else if (removePhoto) fd.set("remove_photo", "1");
    if (tg) fd.set("telegram_auth", JSON.stringify(tg));
    else if (disconnect) fd.set("telegram_disconnect", "1");
    const res = await updateMyProfile(fd);
    setBusy(false);
    if ("error" in res) { setError(res.error ?? ""); return; }
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(null); setRemovePhoto(false); setPhotoVersion((v) => v + 1);
    setTg(null); setDisconnect(false);
    for (const k of ["current_password", "new_password", "new_password_confirm"]) {
      const el = form.elements.namedItem(k) as HTMLInputElement | null;
      if (el) el.value = "";
    }
    setDone(res.passwordChanged ? `${t("profile.saved")} ${t("profile.passwordChanged")}` : t("profile.saved"));
    startTransition(() => router.refresh());
  }

  const card = "bg-white rounded-3xl border border-line shadow-card p-6 md:p-7";
  const sectionTitle = "text-xl font-extrabold tracking-[-0.03em] text-ink mb-5";
  const updated = profile.profile_updated_at
    ? new Date(profile.profile_updated_at).toLocaleString(locale === "id" ? "id-ID" : "en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" })
    : null;

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-6" data-profile-form>
      <section className={card}>
        <h2 className={sectionTitle}>{t("profile.section.about")}</h2>
        <div className="flex items-center gap-4 mb-6" data-profile-photo>
          <div className="w-20 h-20 shrink-0 rounded-full bg-canvas border border-line overflow-hidden flex items-center justify-center">
            {photo || stored
              // eslint-disable-next-line @next/next/no-img-element -- a local preview or the private, session-checked photo
              ? <img src={photo?.url ?? stored!} alt={t("profile.photo")} className="w-full h-full object-cover" />
              : <span aria-hidden className="material-symbols-outlined text-4xl text-ink-3">person</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center rounded-full border border-line-strong bg-white px-4 py-2 text-sm font-semibold text-ink-2 hover:bg-canvas cursor-pointer">
              {photo || stored ? t("profile.photo.change") : t("profile.photo.pick")}
              <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" aria-label={t("profile.photo")} data-photo-input />
            </label>
            {(photo || stored) && (
              <button type="button" className="text-sm text-ink-3 hover:text-ink-2 underline"
                onClick={() => { if (photo) URL.revokeObjectURL(photo.url); setPhoto(null); setRemovePhoto(profile.has_photo); }}>
                {t("profile.photo.remove")}
              </button>
            )}
          </div>
        </div>
        {cropping && <CircleCropDialog file={cropping} size={800} onCancel={() => setCropping(null)} onDone={placedPhoto} />}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label={t("profile.name")}>
            <input name="name" required maxLength={200} defaultValue={profile.name ?? ""} className={flow.field} autoComplete="name" />
          </Field>
          <Field label={t("profile.nickname")}>
            <input name="nickname" maxLength={100} defaultValue={profile.nickname ?? ""} className={flow.field} autoComplete="nickname" />
          </Field>
          <Field label={t("profile.gender")}>
            <select name="gender" defaultValue={profile.gender ?? ""} className={flow.field}>
              <option value="">{t("profile.gender.none")}</option>
              <option value="male">{t("profile.gender.male")}</option>
              <option value="female">{t("profile.gender.female")}</option>
            </select>
          </Field>
          <Field label={t("profile.birthYear")}>
            <input name="birth_year" type="number" inputMode="numeric" min={1900} max={new Date().getFullYear()} step={1}
              defaultValue={profile.birth_year ?? ""} className={flow.field} />
          </Field>
          <Field label={t("profile.profession")}>
            <input name="profession" maxLength={200} defaultValue={profile.profession ?? ""} className={flow.field} autoComplete="organization-title" />
          </Field>
          <Field label={t("profile.socialMedia")}>
            <input name="social_media" maxLength={200} defaultValue={profile.social_media ?? ""} placeholder={t("profile.socialMediaPh")} className={flow.field} />
          </Field>
        </div>
      </section>

      <section className={card}>
        <h2 className={sectionTitle}>{t("profile.section.contact")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label={t("profile.email")} hint={t("profile.emailHint")}>
            <input value={profile.email ?? ""} readOnly disabled className={`${flow.field} bg-canvas text-ink-3`} data-profile-email />
          </Field>
          <Field label={t("profile.phone")}>
            <input name="phone" type="tel" maxLength={40} defaultValue={profile.phone ?? ""} className={flow.field} autoComplete="tel" />
          </Field>
          <div className="sm:col-span-2" data-profile-telegram>
            <span className={flow.label}>{t("profile.telegram")}</span>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              {verified && !tg ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft text-success-ink px-3 py-1.5 text-sm font-semibold" data-telegram-verified>
                    <span aria-hidden className="material-symbols-outlined text-base">check_circle</span>
                    {profile.telegram ? `@${profile.telegram}` : t("profile.telegramVerified")}
                  </span>
                  <button type="button" onClick={() => setDisconnect(true)} className="text-sm text-ink-3 hover:text-ink-2 underline">
                    {t("profile.telegramDisconnect")}
                  </button>
                </>
              ) : telegramBot ? (
                <TelegramConnect bot={telegramBot} value={tg} onChange={setTg} />
              ) : null}
            </div>
            {!tg && (
              <Field label={t("profile.telegramTyped")} hint={t("profile.telegramHint")}>
                <input name="telegram" maxLength={100} defaultValue={profile.telegram ? `@${profile.telegram}` : ""}
                  autoCapitalize="none" spellCheck={false} className={flow.field} placeholder="@username" />
              </Field>
            )}
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className={sectionTitle}>{t("profile.section.signin")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label={t("profile.username")} hint={t("profile.usernameHint")} className="sm:col-span-2">
            <input name="username" maxLength={31} defaultValue={profile.username ?? ""}
              pattern="@?[A-Za-z][A-Za-z0-9_.]{2,29}" autoCapitalize="none" spellCheck={false} autoComplete="username"
              className={flow.field} data-profile-username />
          </Field>
          <Field label={t("profile.password.current")} className="sm:col-span-2">
            <input name="current_password" type="password" autoComplete="current-password" maxLength={72} className={flow.field} />
          </Field>
          <Field label={t("profile.password.new")} hint={t("profile.password.hint")}>
            <input name="new_password" type="password" autoComplete="new-password" minLength={8} maxLength={72} className={flow.field} />
          </Field>
          <Field label={t("profile.password.confirm")}>
            <input name="new_password_confirm" type="password" autoComplete="new-password" minLength={8} maxLength={72} className={flow.field} />
          </Field>
        </div>
      </section>

      {error && <p role="alert" className={flow.error}>{error}</p>}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className={pill.primary} data-profile-save>
          {busy ? t("profile.saving") : t("profile.save")}
        </button>
        {done && <span role="status" className="text-sm text-success-ink" data-profile-saved>{done}</span>}
        {updated && !done && <span className="text-xs text-ink-3">{t("profile.lastChanged")}: {updated}</span>}
      </div>
    </form>
  );
}
