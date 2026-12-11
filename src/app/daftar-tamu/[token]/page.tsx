import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PoweredBy } from "@/components/brand/PoweredBy";
import { publicGuestForm } from "@/lib/actions/guest-form-actions";
import { GuestSignupCard } from "./GuestSignupCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Data tamu", robots: { index: false, follow: false } };

/**
 * A site's guest form (20261227090000), opened from the QR code at the desk.
 * No login. What the guest sends goes onto the site's guest list.
 */
export default async function GuestFormPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const form = await publicGuestForm(token);
  if (!form) notFound();
  const brand = (w: string) => `/api/daftar-tamu/${token}/brand?which=${w}`;

  return (
    <main className="min-h-screen bg-cream-2 py-10 px-4">
      <div className="max-w-xl mx-auto">
        <GuestSignupCard token={token} siteName={form.site.name} open={form.open}
          logoUrl={form.site.hasLogo ? brand("logo") : null}
          headerUrl={form.site.hasHeader ? brand("header") : form.site.hasHero ? brand("hero") : null} />
        <p className="text-xs text-ink-3 mt-4 text-center">
          Data Anda disimpan oleh {form.site.name} untuk keperluan kunjungan dan booking.
        </p>
        <div className="mt-6 text-center"><PoweredBy /></div>
      </div>
    </main>
  );
}
