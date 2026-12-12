import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PoweredBy } from "@/components/brand/PoweredBy";
import { telegramBotUsername } from "@/lib/telegram/login";
import { publicMemberForm } from "@/lib/actions/member-form-actions";
import { SignupCard } from "@/components/member-forms/SignupForm";
import { getLocale } from "@/lib/i18n/server";
import { guestTokenForMemberToken } from "@/lib/coworking/signup-pair";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pendaftaran member", robots: { index: false, follow: false } };

/**
 * A site's member signup form (20261207090000), reached by its link or QR
 * code. No login. What is sent waits for the site's staff to accept it.
 *
 * When the site's guest form is open too, the card has a Tamu tab (owner,
 * 12 Dec 2026); this link opens on Member.
 */
export default async function SignupPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [form, lang, guestToken] = await Promise.all([publicMemberForm(token), getLocale(), guestTokenForMemberToken(token)]);
  if (!form) notFound();

  return (
    <main className="min-h-screen bg-cream-2 py-10 px-4">
      <div className="max-w-xl mx-auto">
        <SignupCard token={token} siteName={form.site.name} title={form.title} intro={form.intro}
          fields={form.fields} groups={form.groups} telegramBot={telegramBotUsername()} open={form.open}
          rules={form.rules} lang={lang}
          guest={guestToken && form.open ? { token: guestToken, open: true } : null} initialTab="member"
          logoUrl={form.site.hasLogo ? `/api/daftar/${token}/brand?which=logo` : null}
          headerUrl={form.site.hasHeader ? `/api/daftar/${token}/brand?which=header`
            : form.site.hasHero ? `/api/daftar/${token}/brand?which=hero` : null} />
        <p className="text-xs text-ink-3 mt-4 text-center">
          Data Anda disimpan oleh {form.site.name} untuk keperluan keanggotaan{guestToken && form.open ? ", kunjungan, dan booking" : ""}.
        </p>
        <div className="mt-6 text-center"><PoweredBy /></div>
      </div>
    </main>
  );
}
