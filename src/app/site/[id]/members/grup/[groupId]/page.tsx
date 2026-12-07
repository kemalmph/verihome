import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { FolioLink } from "../../../folio/FolioLink";
import { hasSitePermission as canOnSite } from "@/lib/auth/site-permissions";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import { getSitePaymentChannels } from "@/lib/actions/payment-channel-actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { listMemberships, listPlans } from "@/lib/actions/membership-actions";
import { listSiteMembers } from "@/lib/actions/site-member-actions";
import { getMemberGroup } from "@/lib/actions/member-group-actions";
import {
  AddToGroupPanel, EditGroupForm, GroupMembersPanel, GroupMembershipsPanel,
  type GroupMemberLine, type GroupMembershipLine,
} from "../../GroupForms";
import { SiteBanner } from "@/components/site/SiteBanner";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";

export const dynamic = "force-dynamic";

/**
 * One member group: its details, its members (create / renew memberships for
 * many at once, take them out), members to add, and the memberships billed
 * to it (activate, cancel, mark paid). Every membership stays one person's.
 */
export default async function MemberGroupPage({ params }: {
  params: Promise<{ id: string; groupId: string }>;
}) {
  const { id: param, groupId } = await params;
  const access = await requireSitePage(param, "site.members.view");
  const can = (p: SitePermission) => hasSitePermission(access.perms, p);

  const { data: site } = await createAdminClient()
    .from("sites").select("id, name, slug").eq("id", access.siteId).maybeSingle();
  if (!site) notFound();

  // Looked up within this site: another site's group is a 404 here.
  const group = await getMemberGroup(site.id, groupId);
  if (!group) notFound();

  const [members, memberships, plans] = await Promise.all([
    listSiteMembers(site.id), listMemberships(site.id), listPlans(site.id),
  ]);
  const base = `/site/${site.slug}/members`;

  const groupMemberships = memberships.filter((m) => m.group_id === group.id);
  const latestByMember = new Map<string, (typeof groupMemberships)[number]>();
  for (const m of [...groupMemberships].filter((m) => m.status !== "cancelled")
    .sort((a, b) => b.ends_on.localeCompare(a.ends_on))) {
    if (m.site_member_id && !latestByMember.has(m.site_member_id)) latestByMember.set(m.site_member_id, m);
  }

  const memberLines: GroupMemberLine[] = members
    .filter((m) => m.group?.id === group.id)
    .map((m) => {
      const l = latestByMember.get(m.id);
      return {
        id: m.id,
        name: m.name ?? m.email ?? "—",
        email: m.email,
        active: m.status === "active",
        latest: l ? { code: l.membership_code, plan: l.plan_name, starts_on: l.starts_on, ends_on: l.ends_on, status: l.status } : null,
      };
    });
  const candidates = members
    .filter((m) => !m.group && m.status === "active")
    .map((m) => ({ id: m.id, name: m.name ?? m.email ?? "—", email: m.email }));
  const membershipLines: GroupMembershipLine[] = groupMemberships.map((m) => ({
    id: m.id, code: m.membership_code, holder: m.holder, plan: m.plan_name,
    starts_on: m.starts_on, ends_on: m.ends_on, price: m.price, status: m.status,
    // Payment state is billing information (site.billing).
    payment_status: can("site.billing") ? m.payment_status : "",
    on_folio: m.on_folio,
    folio_chargeable: m.payment_status === "unpaid" && (m.status === "pending" || m.status === "active")
      && !m.on_folio && m.price > 0,
  }));
  const archived = group.status !== "active";

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={base} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <Link href={`${base}?tab=grup`} className="hover:underline">Team</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">{group.name}</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site.name} brand={await getSiteBrand(access.siteId)} />

        <header className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold text-ink">{group.name}</h1>
          {archived
            ? <span className="text-xs rounded-full bg-canvas text-ink-3 px-2.5 py-1 font-semibold border border-line">Diarsipkan</span>
            : <span className="text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-1 font-semibold">Aktif</span>}
          <span className="text-sm text-ink-3">
            {group.members} anggota · {group.active_memberships} membership aktif
            {group.unpaid_memberships !== null && ` · ${group.unpaid_memberships} belum lunas`}
          </span>
        </header>

        {canOnSite(access.perms, ["site.billing", "site.members"]) && (
          <FolioLink siteId={access.siteId} siteSlug={site.slug} holder={{ kind: "group", id: group.id }} />
        )}

        <GroupMembersPanel
          siteId={site.id} siteSlug={site.slug} groupId={group.id} archived={archived}
          canEdit={can("site.members")} members={memberLines} plans={plans}
        />

        {can("site.members") && !archived && (
          <AddToGroupPanel siteId={site.id} groupId={group.id} candidates={candidates} />
        )}

        <GroupMembershipsPanel
          siteId={site.id} groupId={group.id} rows={membershipLines}
          canStatus={can("site.members")} canBilling={can("site.billing")}
          channels={can("site.billing") ? await getSitePaymentChannels(site.id) : []}
        />

        {can("site.members") && (
          <details className="bg-white border border-line rounded-3xl shadow-card overflow-hidden">
            <summary className="px-6 py-4 text-base font-bold text-ink cursor-pointer">Data team</summary>
            <div className="px-6 pb-6">
              <EditGroupForm siteId={site.id} group={group} />
            </div>
          </details>
        )}

        <p className="text-xs text-ink-3 mt-8 max-w-3xl">
          Membership team tetap satu per orang: kuota jam rapat dan day pass dihitung per orang, dan
          booking unit khusus member memakai membership orangnya. Team menentukan siapa yang ditagih dan
          memungkinkan membuat, memperpanjang, dan melunasi banyak membership sekaligus. Perpanjangan
          memakai harga dan isi paket saat ini, dengan periode berikutnya setelah membership team terakhir.
        </p>
      </main>
    </div>
  );
}
