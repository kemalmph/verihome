import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { listApplications, listMemberForms } from "@/lib/actions/member-form-actions";
import { listMemberGroups } from "@/lib/actions/member-group-actions";
import { readSiteHouseRules } from "@/lib/coworking/house-rules-read";
import { telegramBotUsername } from "@/lib/telegram/login";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { publicOrigin } from "@/lib/server/public-origin";
import { SiteBanner } from "@/components/site/SiteBanner";
import { ApplicationsPanel, FormsPanel } from "../members/SignupForms";
import { GuestFormPanel } from "../tamu/GuestTable";
import type { FormField } from "@/lib/coworking/member-forms";

export const dynamic = "force-dynamic";

/**
 * Registration form (owner, 12 Dec 2026): the site's public signup forms in
 * one place — edited, seen and printed here.
 *
 *  - Member forms (20261207090000): make and change them (with a live
 *    preview), open the public page, the QR poster, share; and the
 *    applications they bring in, to accept. Was Member › Formulir
 *    (/members?tab=formulir now comes here). Needs site.members.view.
 *  - The guest form (20261227090000): make, open or close it, see it, print
 *    the poster, share, new link — the same buttons as a member form's row.
 *    Was a panel on Guests.
 *
 * When both are open, either link shows one card with Member and Tamu tabs,
 * opening on its own tab (src/lib/coworking/signup-pair.ts).
 */
export default async function RegistrationFormsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, ["site.members.view", "site.reservations"]);
  const { data: site } = await createAdminClient().from("sites")
    .select("id, name, slug, guest_form_token, guest_form_open, guest_form_title, guest_form_intro, guest_form_fields").eq("id", access.siteId).maybeSingle();
  if (!site) notFound();

  const canSeeMemberForms = hasSitePermission(access.perms, "site.members.view");
  const canEditMemberForms = hasSitePermission(access.perms, "site.members");
  const canEditGuestForm = hasSitePermission(access.perms, ["site.reservations", "site.members"]);

  const [forms, applications, groups, rules] = canSeeMemberForms
    ? await Promise.all([listMemberForms(site.id), listApplications(site.id), listMemberGroups(site.id), readSiteHouseRules(site.id)])
    : [[], [], [], null];

  const url = site.guest_form_token ? `${await publicOrigin()}/daftar-tamu/${site.guest_form_token}` : null;
  const { count: guestsByForm } = await createAdminClient().from("site_guests")
    .select("id", { count: "exact", head: true }).eq("site_id", site.id).eq("source", "form");
  const base = `/site/${site.slug}/formulir`;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={base} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-[1200px]">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Registration form</span>
        </nav>

        <SiteBanner siteId={access.siteId} name={site.name} brand={await getSiteBrand(access.siteId)} />

        <header className="mb-6">
          <h1 className="text-3xl font-bold text-ink">Formulir pendaftaran</h1>
          <p className="text-ink-2 mt-1 max-w-3xl">
            Formulir yang diisi sendiri lewat tautan atau kode QR: pendaftaran member dan data tamu. Bila keduanya dibuka,
            tiap tautan menampilkan satu formulir dengan tab Member dan Tamu, dan terbuka di tab miliknya sendiri.
          </p>
        </header>

        {canSeeMemberForms && (
          <section className="mb-10" data-registration-member>
            <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-3">Formulir member</h2>
            <FormsPanel siteId={site.id} siteName={site.name}
              groups={groups.filter((g) => g.status === "active").map((g) => ({ id: g.id, name: g.name })).sort((a, b) => a.name.localeCompare(b.name, "id"))}
              telegramBot={telegramBotUsername()}
              forms={forms} canEdit={canEditMemberForms} rules={rules} />
            <ApplicationsPanel siteId={site.id} siteSlug={site.slug} rows={applications} canEdit={canEditMemberForms} />
          </section>
        )}

        <section data-registration-guest>
          <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-3">Formulir tamu</h2>
          <GuestFormPanel siteId={site.id} siteSlug={site.slug} siteName={site.name} url={url}
            open={!!site.guest_form_open} canEdit={canEditGuestForm} total={guestsByForm ?? 0}
            title={site.guest_form_title} intro={site.guest_form_intro}
            fields={(Array.isArray(site.guest_form_fields) ? site.guest_form_fields : []) as FormField[]} />
        </section>
      </main>
    </div>
  );
}
