import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { requireSitePage } from "@/lib/auth/site-access";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { listPaymentChannels } from "@/lib/actions/payment-channel-actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { SiteBanner } from "@/components/site/SiteBanner";
import { PaymentChannelsPanel } from "./PaymentChannelsPanel";

export const dynamic = "force-dynamic";

/**
 * Back office → Kanal Pembayaran (owner, 7 Dec 2026; was a panel on the
 * dashboard): where the site's money comes in — bank accounts, the cash
 * drawer, a static QRIS, an EDC (20261215090000). Changing them is
 * site.settings, so the page requires it (SITE_PAGES says the same). Staff
 * who only record payments see the active channels in each payment form.
 */
export default async function PaymentChannelsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, "site.settings");
  const [{ data: site }, brand, channels] = await Promise.all([
    createAdminClient().from("sites").select("id, name, slug").eq("id", access.siteId).maybeSingle(),
    getSiteBrand(access.siteId),
    listPaymentChannels(access.siteId),
  ]);
  if (!site) notFound();

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/payment-channels`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-[1100px]">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Payment Methods</span>
        </nav>

        <SiteBanner siteId={access.siteId} name={site.name} brand={brand} />

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-ink">Payment Methods</h1>
          <p className="text-ink-2 mt-1">
            Ke mana uang member {site.name} masuk. Staf memilih kanal saat mencatat pembayaran; uang masuk per kanal
            terlihat di{" "}
            <Link href={`/site/${site.slug}/sales-report`} className="text-brand-ink hover:underline">Sales Report</Link>.
          </p>
        </header>

        <PaymentChannelsPanel siteId={site.id} channels={channels} canEdit />
      </main>
    </div>
  );
}
