import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { createAdminClient } from "@/lib/supabase/admin";
import { listMemberships, listPlans } from "@/lib/actions/membership-actions";
import { listSiteMembers } from "@/lib/actions/site-member-actions";
import { listMemberGroups, type MemberGroupRow } from "@/lib/actions/member-group-actions";
import { membershipEndsSoon } from "@/lib/coworking/taxonomy";
import { AddMemberForm, MemberTable } from "./MemberForms";
import { NewGroupForm } from "./GroupForms";
import { listApplications, listMemberForms } from "@/lib/actions/member-form-actions";
import { ApplicationsPanel, FormsPanel } from "./SignupForms";
import { readSiteHouseRules } from "@/lib/coworking/house-rules-read";
import { telegramBotUsername } from "@/lib/telegram/login";
import { SiteBanner } from "@/components/site/SiteBanner";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
    .format(new Date(`${ymd}T00:00:00+07:00`));

/**
 * Site members: the people who belong to this site (site_members) and the
 * groups (companies) they belong to. Tabs on one URL: ?tab=grup opens the
 * groups, ?tab=formulir the signup forms and the applications waiting. The plans moved to Back office › Prices (1 Dec 2026); ?tab=paket
 * goes there.
 */
export default async function MembersPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; tambah?: string }>;
}) {
  const { id: param } = await params;
  const { tab, tambah } = await searchParams;
  const access = await requireSitePage(param, "site.members.view");
  const id = access.siteId;
  const can = (p: SitePermission) => hasSitePermission(access.perms, p);

  const admin = createAdminClient();
  const { data: site } = await admin.from("sites").select("id, name, slug").eq("id", id).maybeSingle();
  if (!site) notFound();
  if (tab === "paket") redirect(`/site/${site.slug}/prices#paket`);

  const [members, memberships, plans, groups, forms, applications] = await Promise.all([
    listSiteMembers(id), listMemberships(id), listPlans(id), listMemberGroups(id),
    listMemberForms(id), listApplications(id),
  ]);
  const waiting = applications.filter((a) => a.status === "pending").length;

  const activeMembers = members.filter((m) => m.status === "active");
  const activeMemberships = memberships.filter((m) => m.status === "active");
  const endingSoon = activeMemberships.filter((m) => membershipEndsSoon(m.period, m.days_left));
  // Who has not paid is billing information (site.billing); front office
  // handles members, not their payments.
  const unpaid = can("site.billing")
    ? memberships.filter((m) => m.status !== "cancelled" && m.status !== "expired" && m.payment_status !== "paid" && !m.on_folio)
    : [];
  const view = tab === "grup" ? "groups" : tab === "formulir" ? "forms" : "members";
  const base = `/site/${site.slug}/members`;
  const memberHref = (smId: string | null) => (smId ? `${base}/${smId}` : null);

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={base} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Member</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site.name} brand={await getSiteBrand(access.siteId)} />

        <header className="mb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-ink">Member</h1>
            <p className="text-ink-2 mt-1">
              Pengguna Cosystem yang menjadi member {site.name}, dan team perusahaannya.
            </p>
          </div>
          <div className="flex gap-1 rounded-full bg-white border border-line p-1 w-fit max-w-full overflow-x-auto" role="tablist">
            {([
              ["members", base, `Member (${members.length})`],
              ["groups", `${base}?tab=grup`, `Team (${groups.length})`],
              ["forms", `${base}?tab=formulir`, waiting ? `Formulir (${waiting} baru)` : "Formulir"],
            ] as const).map(([v, href, label]) => (
              <Link key={v} href={href} role="tab" aria-selected={view === v}
                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${view === v ? "bg-ink text-white" : "text-ink-3 hover:text-ink"}`}>
                {label}
              </Link>
            ))}
          </div>
        </header>

        {view === "members" ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
              <Stat label="Member aktif" value={activeMembers.length} sub={`dari ${members.length} terdaftar`} />
              <Stat label="Membership aktif" value={activeMemberships.length} />
              <Stat label="Segera berakhir" sub="≤ 7 hari (bulanan), ≤ 30 hari (tahunan)" value={endingSoon.length} tone={endingSoon.length ? "warn" : undefined} />
              {can("site.billing")
                ? <Stat label="Belum lunas" value={unpaid.length} tone={unpaid.length ? "bad" : undefined} />
                : <Stat label="Paket dijual" value={plans.filter((p) => p.status === "active").length} />}
            </div>

            {(endingSoon.length > 0 || unpaid.length > 0) && (
              <details className="mb-6 bg-white border border-line rounded-2xl shadow-card overflow-hidden">
                <summary className="px-5 py-3 bg-cream-2 text-sm font-semibold text-ink cursor-pointer">
                  Perlu tindakan ({endingSoon.length + unpaid.length})
                </summary>
                <ul className="divide-y divide-line text-sm">
                  {endingSoon.map((m) => (
                    <ActionItem key={`e-${m.id}`} tone="warn" href={memberHref(m.site_member_id)}>
                      {m.holder} — membership {m.membership_code} berakhir {tgl(m.ends_on)}, {m.days_left} hari lagi
                    </ActionItem>
                  ))}
                  {unpaid.map((m) => (
                    <ActionItem key={`u-${m.id}`} tone="bad" href={memberHref(m.site_member_id)}>
                      {m.holder} — {m.membership_code}, {rupiah(m.price)} belum lunas
                      {m.company_name && ` (tagihan ke ${m.company_name})`}
                    </ActionItem>
                  ))}
                </ul>
              </details>
            )}

            {can("site.members") && (
              <div className="mb-6">
                <AddMemberForm siteId={site.id} siteSlug={site.slug} defaultOpen={tambah === "1"} />
              </div>
            )}

            <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden">
              <MemberTable siteSlug={site.slug} members={members} canEdit={can("site.members")} />
            </section>

            <LegacyMemberships rows={memberships.filter((m) => !m.site_member_id)} />
          </>
        ) : view === "groups" ? (
          <GroupsTab siteId={site.id} base={base} groups={groups} canEdit={can("site.members")} />
        ) : (
          <>
            <FormsPanel siteId={site.id} siteName={site.name}
              groups={groups.filter((g) => g.status === "active").map((g) => ({ id: g.id, name: g.name })).sort((a, b) => a.name.localeCompare(b.name, "id"))}
              telegramBot={telegramBotUsername()}
              forms={forms} canEdit={can("site.members")} rules={await readSiteHouseRules(site.id)} />
            <ApplicationsPanel siteId={site.id} siteSlug={site.slug} rows={applications} canEdit={can("site.members")} />
          </>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: number; sub?: string; tone?: "warn" | "bad" }) {
  const color = tone === "bad" ? "text-red-700" : tone === "warn" ? "text-amber-600" : "text-ink";
  return (
    <div className="bg-white border border-line rounded-2xl shadow-card px-4 py-3 min-w-0">
      <div className="text-xs font-semibold text-ink-3">{label}</div>
      <div className={`text-2xl font-extrabold tracking-[-0.03em] tabular-nums ${color}`}>{value}</div>
      {sub && <div className="text-xs text-ink-3">{sub}</div>}
    </div>
  );
}

function ActionItem({ tone, href, children }: { tone: "warn" | "bad"; href: string | null; children: React.ReactNode }) {
  return (
    <li className="px-5 py-3 flex items-start gap-3">
      <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${tone === "bad" ? "bg-red-700" : "bg-amber-600"}`} />
      {href
        ? <Link href={href} className="text-ink-2 hover:underline">{children}</Link>
        : <span className="text-ink-2">{children}</span>}
    </li>
  );
}

/**
 * Memberships written before site_members existed name a person by typing
 * only. They still count and still work for bookings; they are listed so
 * nobody wonders where they went.
 */
function LegacyMemberships({ rows }: { rows: Awaited<ReturnType<typeof listMemberships>> }) {
  if (rows.length === 0) return null;
  return (
    <section className="mt-6 bg-white border border-line rounded-2xl shadow-card overflow-hidden">
      <h2 className="px-5 py-3 bg-canvas text-sm font-semibold text-ink">
        Membership tanpa akun ({rows.length})
      </h2>
      <p className="px-5 pt-3 text-xs text-ink-3">
        Dibuat sebelum member wajib berupa akun Cosystem. Untuk mengaitkannya, tambahkan
        orangnya sebagai member lalu buat membership berikutnya dari profilnya.
      </p>
      <ul className="divide-y divide-line text-sm">
        {rows.map((m) => (
          <li key={m.id} className="px-5 py-3">
            <span className="font-medium text-ink">{m.holder}</span>
            <span className="text-ink-3"> · {m.membership_code} · {m.plan_name ?? "tanpa paket"} · {tgl(m.starts_on)} – {tgl(m.ends_on)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GroupsTab({ siteId, base, groups, canEdit }: {
  siteId: string; base: string; groups: MemberGroupRow[]; canEdit: boolean;
}) {
  return (
    <>
      {canEdit && (
        <div className="mb-6">
          <NewGroupForm siteId={siteId} base={base} />
        </div>
      )}
      {groups.length === 0 ? (
        <div className="bg-white border border-line rounded-2xl shadow-card p-10 text-center">
          <p className="text-ink font-semibold">Belum ada team</p>
          <p className="text-ink-3 text-sm mt-1 max-w-md mx-auto">
            Team mengumpulkan member dari satu perusahaan, supaya membership mereka bisa
            dibuat, diperpanjang, dan dilunasi sekaligus — tetap satu membership per orang.
          </p>
        </div>
      ) : (
        <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead className="text-left">
                <tr className="border-b border-line">
                  {["Team", "Kontak", "Anggota", "Membership aktif", ...(groups[0].unpaid_memberships !== null ? ["Belum lunas"] : []), "Status"].map((h) => (
                    <th key={h} className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.id} className="border-b border-line last:border-0 hover:bg-cream-2" data-group-row={g.name}>
                    <td className="px-4 py-3">
                      <Link href={`${base}/grup/${g.id}`} className="font-semibold text-ink hover:text-brand-ink hover:underline">{g.name}</Link>
                      {g.billing_name && <div className="text-xs text-ink-3">Tagihan: {g.billing_name}</div>}
                    </td>
                    <td className="px-4 py-3 text-ink-2">
                      {g.contact_name ?? "—"}
                      <div className="text-xs text-ink-3">{[g.contact_phone, g.contact_email].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-ink-2">{g.members}</td>
                    <td className="px-4 py-3 tabular-nums text-ink-2">{g.active_memberships}</td>
                    {g.unpaid_memberships !== null && (
                      <td className={`px-4 py-3 tabular-nums ${g.unpaid_memberships ? "text-red-700 font-semibold" : "text-ink-2"}`}>{g.unpaid_memberships}</td>
                    )}
                    <td className="px-4 py-3">
                      {g.status === "active"
                        ? <span className="text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-1 font-semibold">Aktif</span>
                        : <span className="text-xs rounded-full bg-canvas text-ink-3 px-2.5 py-1 font-semibold">Diarsipkan</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
