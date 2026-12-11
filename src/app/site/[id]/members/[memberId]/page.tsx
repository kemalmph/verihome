import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { FolioLink } from "../../folio/FolioLink";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { listMemberships, listPlans, type MembershipRow } from "@/lib/actions/membership-actions";
import { getSiteMember } from "@/lib/actions/site-member-actions";
import { listMemberGroups } from "@/lib/actions/member-group-actions";
import { memberApplications } from "@/lib/actions/member-form-actions";
import { MEMBERSHIP_STATUS_LABEL } from "@/lib/coworking/taxonomy";
import { EditMemberForm, MembershipControls, NewMembershipForm, StatusChip } from "../MemberForms";
import { SiteBanner } from "@/components/site/SiteBanner";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { listSiteContracts } from "@/lib/actions/contract-actions";
import { getSitePaymentChannels } from "@/lib/actions/payment-channel-actions";
import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
    .format(new Date(`${ymd}T00:00:00+07:00`));

/** One site member: their profile at this site and every membership they hold here. */
export default async function SiteMemberPage({ params, searchParams }: {
  params: Promise<{ id: string; memberId: string }>;
  searchParams: Promise<{ baru?: string; edit?: string }>;
}) {
  const { id: param, memberId } = await params;
  const { baru, edit } = await searchParams;
  const access = await requireSitePage(param, "site.members.view");
  const can = (p: SitePermission) => hasSitePermission(access.perms, p);

  const { data: site } = await createAdminClient()
    .from("sites").select("id, name, slug").eq("id", access.siteId).maybeSingle();
  if (!site) notFound();
  const channels = can("site.billing") ? await getSitePaymentChannels(site.id) : [];

  // Looked up within this site: another site's member is a 404 here.
  const member = await getSiteMember(site.id, memberId);
  if (!member) notFound();

  const [memberships, plans, groups, applications] = await Promise.all([
    listMemberships(site.id, member.id), listPlans(site.id), listMemberGroups(site.id),
    memberApplications(site.id, member.id),
  ]);
  const formAnswers = applications.filter((a) => a.answers.length > 0);
  const base = `/site/${site.slug}/members`;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={base} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <Link href={base} className="hover:underline">Member</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">{member.name ?? member.email}</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site.name} brand={await getSiteBrand(access.siteId)} />

        <header className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold text-ink">{member.name ?? member.email}</h1>
          <StatusChip active={member.status === "active"} />
        </header>

        {(can("site.billing") || can("site.members")) && (
          <FolioLink siteId={site.id} siteSlug={site.slug} holder={{ kind: "member", id: member.id }} />
        )}

        {baru && (
          <p className="mb-6 text-sm text-success-ink bg-success-soft border border-success-line rounded-xl px-4 py-3">
            {baru === "akun"
              ? "Member ditambahkan. Akun Cosystem baru dibuat untuk email ini — belum ada kata sandi dan tidak ada email yang dikirim."
              : "Member ditambahkan, memakai akun Cosystem yang sudah ada untuk email ini."}
            {" "}Langkah berikutnya: buat membership di bawah.
          </p>
        )}

        <section id="profil" className="bg-white border border-line rounded-3xl shadow-card p-6 mb-6 scroll-mt-20">
          <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">Profil member</h2>
          <EditMemberForm siteId={site.id} member={member} canEditProfile={can("site.members")} startEditing={edit === "1"}
            groups={groups.filter((g) => g.status === "active").map((g) => ({ id: g.id, name: g.name }))} />
          {member.group && (
            <p className="mt-4 text-sm text-ink-3">
              Anggota team{" "}
              <Link href={`${base}/grup/${member.group.id}`} className="font-semibold text-ink hover:text-brand-ink hover:underline">
                {member.group.name}
              </Link>
              {" "}— membership team dibuat dan diperpanjang dari halaman team.
            </p>
          )}
          {/* What they answered on the site's signup form (20261207090000). */}
          {formAnswers.map((a) => (
            <div key={a.id} className="mt-5 border-t border-line pt-4" data-form-answers>
              <p className="text-sm font-semibold text-ink">Data formulir: {a.form_title}</p>
              <p className="text-xs text-ink-3 mb-2">
                Diisi sendiri lewat formulir pendaftaran, {new Date(a.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}.
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {a.answers.map((x) => (
                  <div key={x.id} className="min-w-0">
                    <dt className="text-xs text-ink-3">{x.label}</dt>
                    <dd className="text-ink-2 break-words whitespace-pre-line">{x.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </section>

        <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-6">
          <h2 className="px-5 py-3 bg-canvas text-sm font-semibold text-ink">
            Membership ({memberships.length})
          </h2>
          {memberships.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-3">
              Belum ada membership. Member tanpa membership aktif belum bisa memesan
              unit khusus member (private office, hot desk).
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead className="text-left">
                  <tr className="border-b border-line">
                    <Th>Kode</Th><Th>Paket</Th><Th>Periode</Th><Th className="text-right">Harga</Th>
                    <Th>Kuota periode ini</Th><Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {memberships.map((m) => (
                    <Row key={m.id} m={m} siteId={site.id}
                      canStatus={can("site.members")} canPayment={can("site.billing")}
                      channels={channels} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {can("site.reservations.view") && (
          <MemberContracts siteSlug={site.slug} siteId={site.id} memberId={member.id} userId={member.user_id}
            canCreate={can("site.reservations") && member.status === "active"} />
        )}

        {can("site.members") && member.status === "active" && (
          <NewMembershipForm siteId={site.id} siteMemberId={member.id} plans={plans} defaultCompany={member.company_name} groupName={member.group?.name ?? null} canManualDiscount={can("site.billing")} />
        )}
        {member.status !== "active" && (
          <p className="text-sm text-ink-3">Member nonaktif tidak bisa dibuatkan membership baru.</p>
        )}

        <p className="text-xs text-ink-3 mt-8 max-w-3xl">
          Kuota dihitung dari booking yang menunjuk membership ini, dalam bulan berjalan
          waktu Jakarta — bukan saldo yang disimpan. Menandai lunas memposting iuran ke buku
          besar sebagai pendapatan diterima di muka, lalu diakui per bulan keanggotaan.
        </p>
      </main>
    </div>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${className}`}>
      {children}
    </th>
  );
}

function Row({ m, siteId, canStatus, canPayment, channels }: {
  channels: PaymentChannelOption[];
  m: MembershipRow; siteId: string; canStatus: boolean; canPayment: boolean;
}) {
  return (
    <tr className="border-b border-line last:border-0" data-membership={m.membership_code}>
      <td className="px-4 py-3">
        <div className="font-medium text-ink">{m.membership_code}</div>
        <div className="text-xs text-ink-3">
          {MEMBERSHIP_STATUS_LABEL[m.status] ?? m.status}
          {m.company_name && ` · ditagih ke ${m.company_name}`}
        </div>
      </td>
      <td className="px-4 py-3 text-ink-2">{m.plan_name ?? "—"}</td>
      <td className="px-4 py-3 text-ink-2 whitespace-nowrap">
        {tgl(m.starts_on)} – {tgl(m.ends_on)}
        <div className="text-xs text-ink-3">
          {m.days_left >= 0 ? `${m.days_left} hari lagi` : `lewat ${Math.abs(m.days_left)} hari`}
        </div>
      </td>
      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-ink-2">{rupiah(m.price)}</td>
      <td className="px-4 py-3">
        <Quota used={m.used_hours} total={m.meeting_room_hours_per_month} unit="jam rapat" />
        <Quota used={m.used_passes} total={m.day_passes_per_month} unit="day pass" />
        {m.meeting_room_hours_per_month === 0 && m.day_passes_per_month === 0 && (
          <span className="text-xs text-ink-3">tanpa kuota</span>
        )}
      </td>
      <td className="px-4 py-3">
        <MembershipControls
          siteId={siteId}
          membershipId={m.id}
          status={m.status}
          paymentStatus={m.payment_status}
          onFolio={m.on_folio}
          canStatus={canStatus}
          canPayment={canPayment}
          channels={channels}
        />
      </td>
    </tr>
  );
}

function Quota({ used, total, unit }: { used: number; total: number; unit: string }) {
  if (total === 0) return null;
  const over = used > total;
  const pct = Math.min(100, Math.round((used / total) * 100));
  return (
    <div className="mb-1 last:mb-0">
      <div className="flex justify-between text-xs mb-0.5">
        <span className="text-ink-3">{unit}</span>
        <span className={over ? "text-red-700 font-medium" : "text-ink-2 tabular-nums"}>
          {used} / {total}
        </span>
      </div>
      <div className="w-28 bg-line h-1.5 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${over ? "bg-red-700" : "bg-brand"}`} style={{ width: `${over ? 100 : pct}%` }} />
      </div>
    </div>
  );
}

const tglKontrak = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${ymd}T00:00:00Z`));

/** This member's contracts at this site (owner, 7 Dec 2026), and a shortcut to make one. */
async function MemberContracts({ siteSlug, siteId, memberId, userId, canCreate }: {
  siteSlug: string; siteId: string; memberId: string; userId: string; canCreate: boolean;
}) {
  const contracts = (await listSiteContracts(siteId)).filter((c) => c.user_id === userId);
  return (
    <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-6" data-member-contracts>
      <h2 className="px-5 py-3 bg-canvas text-sm font-semibold text-ink flex items-center justify-between gap-3">
        Kontrak ({contracts.length})
        {canCreate && (
          <Link href={`/site/${siteSlug}/kontrak?baru=1&member=${memberId}#baru`} className="text-xs font-semibold text-brand-ink hover:underline">
            Buat kontrak
          </Link>
        )}
      </h2>
      {contracts.length === 0 ? (
        <p className="px-5 py-6 text-center text-sm text-ink-3">Belum ada kontrak sewa atas nama member ini.</p>
      ) : (
        <ul className="divide-y divide-line">
          {contracts.map((c) => (
            <li key={c.id} className="px-5 py-3 text-sm flex flex-wrap justify-between gap-2">
              <Link href={`/site/booking/${c.code}`} className="font-semibold text-brand-ink hover:underline">
                {c.unit_name} · {c.contract_ref ?? c.code}
              </Link>
              <span className="text-ink-2">{tglKontrak(c.starts_on)} – {tglKontrak(c.ends_on)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
