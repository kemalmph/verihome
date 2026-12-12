import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PoweredBy } from "@/components/brand/PoweredBy";
import { publicGuestForm } from "@/lib/actions/guest-form-actions";
import { publicMemberForm } from "@/lib/actions/member-form-actions";
import { GuestSignupCard } from "@/components/member-forms/GuestSignupCard";
import { SignupCard } from "@/components/member-forms/SignupForm";
import { memberTokenForGuestToken } from "@/lib/coworking/signup-pair";
import { telegramBotUsername } from "@/lib/telegram/login";
import { getLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Data tamu", robots: { index: false, follow: false } };

/**
 * A site's guest form (20261227090000), opened from the QR code at the desk.
 * No login. What the guest sends goes onto the site's guest list.
 *
 * When the site also has an open member form, this is the same card as
 * /daftar/<token> with two tabs, Member and Tamu (owner, 12 Dec 2026), and
 * this link opens on Tamu.
 */
export default async function GuestFormPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const form = await publicGuestForm(token);
  if (!form) notFound();
  const brand = (w: string) => `/api/daftar-tamu/${token}/brand?which=${w}`;
  const logoUrl = form.site.hasLogo ? brand("logo") : null;
  const headerUrl = form.site.hasHeader ? brand("header") : form.site.hasHero ? brand("hero") : null;

  const memberToken = await memberTokenForGuestToken(token);
  const [member, lang] = memberToken ? await Promise.all([publicMemberForm(memberToken), getLocale()]) : [null, "id" as const];
  const tabs = !!member && member.open && !!memberToken;

  return (
    <main className="min-h-screen bg-cream-2 py-10 px-4">
      <div className="max-w-xl mx-auto">
        {tabs ? (
          <SignupCard token={memberToken} siteName={member.site.name} title={member.title} intro={member.intro}
            fields={member.fields} groups={member.groups} telegramBot={telegramBotUsername()} open
            rules={member.rules} lang={lang} logoUrl={logoUrl} headerUrl={headerUrl}
            guest={{ token, open: form.open, title: form.title, intro: form.intro, fields: form.fields }} initialTab="guest" />
        ) : (
          <GuestSignupCard token={token} siteName={form.site.name} open={form.open} logoUrl={logoUrl} headerUrl={headerUrl}
            title={form.title} intro={form.intro} fields={form.fields} />
        )}
        <p className="text-xs text-ink-3 mt-4 text-center">
          Data Anda disimpan oleh {form.site.name} untuk keperluan kunjungan dan booking{tabs ? ", serta keanggotaan" : ""}.
        </p>
        <div className="mt-6 text-center"><PoweredBy /></div>
      </div>
    </main>
  );
}
