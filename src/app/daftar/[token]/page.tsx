import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { publicMemberForm } from "@/lib/actions/member-form-actions";
import { SignupForm } from "./SignupForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pendaftaran member", robots: { index: false, follow: false } };

/**
 * A site's member signup form (20261207090000), reached by its link or QR
 * code. No login. What is sent waits for the site's staff to accept it.
 */
export default async function SignupPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const form = await publicMemberForm(token);
  if (!form) notFound();

  return (
    <main className="min-h-screen bg-cream-2 py-10 px-4">
      <div className="max-w-xl mx-auto">
        <div className="mb-6"><Logo variant="dark" /></div>
        <section className="bg-white rounded-3xl border border-line shadow-card p-6 md:p-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-brand-ink">{form.site.name}</p>
          <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-ink mt-1">{form.title}</h1>
          {form.intro && <p className="text-sm text-ink-2 mt-2 whitespace-pre-line">{form.intro}</p>}
          {form.open ? (
            <SignupForm token={token} fields={form.fields} siteName={form.site.name} />
          ) : (
            <p className="mt-6 rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink-2" data-form-closed>
              Formulir ini sudah ditutup. Hubungi {form.site.name} untuk mendaftar.
            </p>
          )}
        </section>
        <p className="text-xs text-ink-3 mt-4 text-center">
          Data Anda disimpan oleh {form.site.name} untuk keperluan keanggotaan.
        </p>
      </div>
    </main>
  );
}
