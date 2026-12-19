import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getSiteCalendar } from "@/lib/actions/coworking-calendar";
import { listMemberships, listPlans } from "@/lib/actions/membership-actions";
import { listSiteMembers } from "@/lib/actions/site-member-actions";
import { paymentStatusLabel } from "@/lib/coworking/taxonomy";
import { guestOptions } from "@/lib/actions/guest-actions";
import { NewBookingForm } from "../calendar/BookingForm";
import { MembershipDesk, type SignupFormQr } from "./MembershipDesk";
import { pill } from "@/components/brand/styles";
import { listItems } from "@/lib/actions/reservation-detail-actions";
import { listSiteSales } from "@/lib/actions/site-sale-actions";
import { NewSaleForm, SaleControls } from "./SaleForms";
import { listBundles } from "@/lib/actions/bundle-actions";
import { toBookingBundle } from "@/lib/coworking/bundle-cost";
import { SiteBanner } from "@/components/site/SiteBanner";
import { PendingApplicationsNotice } from "@/components/site/PendingApplicationsNotice";
import { countPendingApplications, listMemberForms, listPendingApplications } from "@/lib/actions/member-form-actions";
import { getSitePaymentChannels } from "@/lib/actions/payment-channel-actions";
import { publicOrigin } from "@/lib/server/public-origin";
import QRCode from "qrcode";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { GuestQrDesk } from "./GuestQrDesk";
import { NewInquiriesNotice } from "@/components/site/NewInquiriesNotice";
import { countNewInquiries } from "@/lib/actions/inquiry-actions";
import { AwaitingApprovals } from "@/components/site/AwaitingApprovals";
import { listAwaitingApprovals } from "@/lib/actions/marketplace-booking-actions";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

export const dynamic = "force-dynamic";

const jam = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/**
 * Reception (named Front office until 13 Dec 2026): the desk's page (owner, 1 Dec 2026). Today at the top —
 * who is booked in, what events run — then the counter, where transactions
 * are recorded: selling a membership, renting a room, and goods or services
 * (a walk-in sale, 20261201230000, or an item on a running booking).
 * Adding a member is one link away.
 *
 * Every form here is the same one used elsewhere (member page, calendar,
 * booking page) calling the same action, so the rules and the ledger paths
 * are unchanged. Money is not taken here: a new sale is unpaid until finance
 * records the payment (site.billing), as before.
 *
 * Open to site.reservations or site.members; each block needs its own.
 */
export default async function ReceptionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, ["site.reservations", "site.members"]);
  const id = access.siteId;
  const can = (p: SitePermission) => hasSitePermission(access.perms, p);
  const canBook = can("site.reservations");
  const canSellMembership = can("site.members");

  const canViewApps = can("site.members.view");
  // Everything below depends only on the site and the permissions above, so
  // it is read side by side, in one round, instead of one group after another.
  const [
    cal, members, plans, memberships, catalog, sales, pendingApps, bundles,
    openForms, pendingList, channels, origin, { data: guestForm }, brand, guests, newInquiries, awaiting,
  ] = await Promise.all([
    getSiteCalendar(id),
    can("site.members.view") ? listSiteMembers(id) : Promise.resolve([]),
    canSellMembership ? listPlans(id) : Promise.resolve([]),
    canBook && can("site.members.view") ? listMemberships(id) : Promise.resolve([]),
    canBook ? listItems(id) : Promise.resolve([]),
    canBook ? listSiteSales(id, { limit: 100 }) : Promise.resolve([]),
    can("site.members.view") ? countPendingApplications(id) : Promise.resolve(0),
    canBook ? listBundles(id, { activeOnly: true }) : Promise.resolve([]),
    // The membership desk (owner, 11 Dec 2026): a walk-in without an account
    // registers at the desk or scans the site's signup form; finance can take
    // the payment on the spot.
    canSellMembership && canViewApps ? listMemberForms(id) : Promise.resolve([]),
    canSellMembership && canViewApps ? listPendingApplications(id) : Promise.resolve([]),
    canSellMembership && can("site.billing") ? getSitePaymentChannels(id) : Promise.resolve([]),
    publicOrigin(),
    // The guest QR form (20261227090000), opened from the Tamu counter.
    createAdminClient().from("sites")
      .select("guest_form_token, guest_form_open").eq("id", id).maybeSingle(),
    getSiteBrand(id),
    canBook ? guestOptions(id) : Promise.resolve([]),
    // Inquiries from the public page (site_inquiries, Tahap 2).
    countNewInquiries(id),
    // Marketplace bookings waiting for the desk (Tahap 3).
    canBook ? listAwaitingApprovals(id) : Promise.resolve([]),
  ]);
  if (!cal) notFound();
  const { site, days, units, bookings, events } = cal;
  const today = days.find((d) => d.is_today) ?? days[0];

  const signupQrs: SignupFormQr[] = await Promise.all(
    openForms.filter((f) => f.status === "open").map(async (f) => {
      const url = `${origin}/daftar/${f.public_token}`;
      return { id: f.id, title: f.title, url, svg: await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0 }) };
    }),
  );
  const guestUrl = guestForm?.guest_form_token ? `${origin}/daftar-tamu/${guestForm.guest_form_token}` : null;
  const guestSvg = guestUrl ? await QRCode.toString(guestUrl, { type: "svg", errorCorrectionLevel: "M", margin: 0 }) : null;
  const bookingBundles = bundles.filter((b) => b.units.length > 0).map(toBookingBundle);
  // Today's walk-in sales (Jakarta day), newest first.
  const jktDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(iso));
  const todaysSales = sales.filter((x) => jktDay(x.created_at) === today.ymd);

  // The desk's day: bookings of rooms and desks let by the hour or the day.
  // Monthly offices and leases run for months and are not today's traffic.
  const shortUnits = new Map(
    units.filter((u) => u.letting_mode === "hourly" || u.letting_mode === "daily").map((u) => [u.id, u]),
  );
  const todays = bookings
    .filter((b) => shortUnits.has(b.unit_id) && b.days.includes(today.ymd) && b.status !== "cancelled")
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const todaysEvents = events.filter((e) => {
    const start = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(e.starts_at));
    const end = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(e.ends_at));
    return start <= today.ymd && end >= today.ymd;
  });
  // Goods and services go on a booking: the ones still running today.
  const forItems = todays.filter((b) => !b.event_id && (b.status === "pending" || b.status === "confirmed"));

  const activeMembers = members
    .filter((m) => m.status === "active")
    .map((m) => ({ id: m.id, label: [m.name ?? m.email ?? "—", m.company_name].filter(Boolean).join(" · "), group_name: m.group?.name ?? null }));
  const groupOf = new Map(members.map((m) => [m.id, m.group?.name ?? null]));
  const bookingMembers = memberships.filter((m) => m.status === "active").map((m) => ({
    id: m.id, holder: m.holder, member_contact: m.member_contact, plan_name: m.plan_name,
    starts_on: m.starts_on, ends_on: m.ends_on,
    site_member_id: m.site_member_id, group_name: m.site_member_id ? groupOf.get(m.site_member_id) ?? null : null,
  }));
  const unitName = (uid: string) => units.find((u) => u.id === uid)?.name ?? "—";

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/reception`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Reception</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site.name} brand={brand} />

        <header className="mb-8 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-ink">Reception</h1>
            <p className="text-ink-2 mt-1">{today.label} · waktu Jakarta</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canSellMembership && (
              <Link href={`/site/${site.slug}/members?tambah=1`} className={pill.secondary}>
                <span aria-hidden className="material-symbols-outlined text-lg mr-1.5">person_add</span>
                Tambah member
              </Link>
            )}
          </div>
        </header>

        <PendingApplicationsNotice siteSlug={site.slug} count={pendingApps} />
        <AwaitingApprovals rows={awaiting} />
        <NewInquiriesNotice siteSlug={site.slug} count={newInquiries} />

        {/* ── today at the desk ───────────────────────────────────────── */}
        <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">Meja hari ini</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
          <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden min-w-0">
            <h3 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">
              Booking hari ini ({todays.length})
            </h3>
            {todays.length === 0 ? (
              <p className="p-8 text-center text-ink-3 text-sm">Belum ada booking ruangan atau desk hari ini.</p>
            ) : (
              <ul className="divide-y divide-line">
                {todays.map((b) => (
                  <li key={b.id} className="px-5 py-3 text-sm flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/site/booking/${b.code}`} className="font-medium text-brand-ink hover:underline truncate block" title={b.who}>
                        {b.event_title ?? b.who}
                      </Link>
                      <div className="text-xs text-ink-3">
                        {unitName(b.unit_id)} · {b.time_label ?? `${jam(b.starts_at)} – ${jam(b.ends_at)}`}
                      </div>
                    </div>
                    {!b.event_id && (
                      <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${
                        b.payment_status === "paid" ? "bg-success-soft text-success-ink" : "bg-amber-50 text-amber-900 border border-amber-200"
                      }`}>
                        {paymentStatusLabel(b.payment_status)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden min-w-0">
            <h3 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">
              Event hari ini ({todaysEvents.length})
            </h3>
            {todaysEvents.length === 0 ? (
              <p className="p-8 text-center text-ink-3 text-sm">Tidak ada event hari ini.</p>
            ) : (
              <ul className="divide-y divide-line">
                {todaysEvents.map((e) => (
                  <li key={e.id} className="px-5 py-3 text-sm">
                    <div className="font-medium text-ink">{e.title}</div>
                    <div className="text-xs text-ink-3">
                      {jam(e.starts_at)} – {jam(e.ends_at)}
                      {e.unit_names.length > 0 ? ` · ${e.unit_names.join(", ")}` : " · belum ada ruangan"}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* ── the counter: transactions ───────────────────────────────── */}
        <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">Transaksi</h2>
        <p className="text-sm text-ink-3 mb-4">
          Penjualan dicatat di sini dan tersimpan belum lunas; pembayarannya dicatat bagian keuangan. Membership dari meja bisa langsung ditandai lunas oleh staf yang berizin keuangan.
        </p>
        <div className="space-y-4">
          {canSellMembership && (
            <Counter id="membership" icon="card_membership" title="Membership"
              text="Jual paket membership — ke member terdaftar, atau ke calon member yang didaftarkan di meja atau lewat scan QR.">
              <MembershipDesk
                siteId={site.id}
                siteSlug={site.slug}
                today={today.ymd}
                members={activeMembers}
                plans={plans}
                canManualDiscount={can("site.billing")}
                canBilling={can("site.billing")}
                canViewApplications={canViewApps}
                channels={channels}
                forms={signupQrs}
                initialPending={pendingList}
                canBook={canBook}
                hotDesks={units
                  .filter((u) => u.unit_type === "hot_desk" && u.letting_mode === "daily" && u.status === "available")
                  .map((u) => ({ id: u.id, name: u.name }))}
              />
            </Counter>
          )}

          {canBook && (
            <Counter id="booking" icon="meeting_room" title="Sewa ruangan" text="Ruang rapat atau studio per jam, hot desk per hari. Pemesan yang bukan member masuk daftar tamu.">
              <NewBookingForm
                siteId={site.id}
                siteSlug={site.slug}
                members={bookingMembers}
                units={units.filter((u) => u.status === "available" && (u.letting_mode === "hourly" || u.letting_mode === "daily"))}
                defaultDay={today.ymd}
                openingTime={site.opening_time}
                closingTime={site.closing_time}
                bundles={bookingBundles}
                canManualDiscount={can("site.billing")}
                guests={guests}
                embedded
              />
            </Counter>
          )}

          {/* Guests (owner, 11 Dec 2026): people who are not members — added by
              hand, or by themselves through the QR form. */}
          <Counter icon="person_pin" title="Tamu" text="Orang yang bukan member, misalnya pemesan ruang rapat. Catat di daftar tamu, atau minta mereka mengisi sendiri lewat kode QR.">
            <div className="flex flex-wrap gap-2" data-front-office-guests>
              <Link href={`/site/${site.slug}/tamu?tambah=1`} className={pill.primarySm} data-front-office-add-guest>Tambah tamu</Link>
              <Link href={`/site/${site.slug}/tamu`} className="inline-flex items-center rounded-full border border-line-strong bg-white px-4 py-2.5 text-sm font-semibold text-ink-2 hover:bg-canvas">
                Daftar tamu
              </Link>
              {/* Last in the row: its QR panel opens on a line of its own below. */}
              <GuestQrDesk siteId={site.id} siteSlug={site.slug} url={guestUrl} svg={guestSvg} formOpen={!!guestForm?.guest_form_open} />
            </div>
          </Counter>

          {canBook && (
            <Counter icon="contract" title="Kontrak sewa" text="Kamar, ruang kantor, atau meja tetap per bulan — dengan termin pembayaran.">
              <div className="flex flex-wrap gap-2" data-front-office-contract>
                <Link href={`/site/${site.slug}/kontrak?baru=1#baru`} className={pill.primarySm}>Buat kontrak</Link>
                <Link href={`/site/${site.slug}/kontrak`} className="inline-flex items-center rounded-full border border-line-strong bg-white px-4 py-2.5 text-sm font-semibold text-ink-2 hover:bg-canvas">
                  Lihat semua kontrak
                </Link>
              </div>
            </Counter>
          )}

          {canBook && (
            <Counter icon="shopping_bag" title="Barang & jasa"
              text="Penjualan lepas — tanpa booking — ke pembeli umum atau member. Pembayarannya dicatat bagian keuangan.">
              <NewSaleForm
                siteId={site.id}
                catalog={[
                  ...bundles.filter((b) => b.units.length === 0).map((b) => ({ id: `b:${b.id}`, name: `Paket: ${b.name}`, unit: "paket", sell_price: b.price, kind: "bundle" })),
                  ...catalog.map((c) => ({ id: c.id, name: c.name, unit: c.unit, sell_price: c.sell_price, kind: c.kind })),
                ]}
                members={activeMembers}
                canManualDiscount={can("site.billing")}
              />

              {todaysSales.length > 0 && (
                <div className="mt-5 border border-line rounded-2xl overflow-hidden">
                  <h4 className="px-4 py-2.5 bg-canvas text-xs font-semibold uppercase tracking-wide text-ink-3">
                    Penjualan hari ini ({todaysSales.length})
                  </h4>
                  <ul className="divide-y divide-line">
                    {todaysSales.map((x) => (
                      <li key={x.id} className="px-4 py-3 text-sm flex flex-wrap items-start justify-between gap-3" data-sale={x.sale_code}>
                        <div className="min-w-0">
                          <div className="font-medium text-ink">
                            {x.buyer} <span className="text-ink-3 font-normal">· {x.sale_code} · {jam(x.created_at)}</span>
                          </div>
                          <div className="text-xs text-ink-3">
                            {x.lines.map((l) => `${l.qty.toLocaleString("id-ID")}× ${l.name}`).join(", ")}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="tabular-nums font-semibold text-ink whitespace-nowrap">{rupiah(x.total)}</span>
                          <SaleStatus status={x.status} />
                          {x.status === "unpaid" && <SaleControls saleId={x.id} canSettle={false} canVoid />}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {forItems.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs text-ink-3 mb-2">Untuk tamu yang sedang booking, barang &amp; jasa bisa juga dicatat di booking-nya:</p>
                  <ul className="flex flex-wrap gap-2">
                    {forItems.map((b) => (
                      <li key={b.id}>
                        <Link href={`/site/booking/${b.code}#barang`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-3.5 py-1.5 text-xs font-semibold text-ink-2 hover:bg-canvas">
                          <span aria-hidden className="material-symbols-outlined text-base">add</span>
                          {b.who} · {unitName(b.unit_id)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Counter>
          )}
        </div>
      </main>
    </div>
  );
}

function SaleStatus({ status }: { status: "unpaid" | "charged" | "paid" | "void" }) {
  const [cls, label] = status === "paid"
    ? ["bg-success-soft text-success-ink", "Lunas"]
    : status === "charged"
      ? ["bg-brand-soft text-brand-ink", "Di folio"]
    : status === "void"
      ? ["bg-canvas text-ink-3", "Dibatalkan"]
      : ["bg-amber-50 text-amber-900 border border-amber-200", "Belum lunas"];
  return <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${cls}`}>{label}</span>;
}

function Counter({ id, icon, title, text, children }: { id?: string; icon: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 bg-white border border-line rounded-2xl shadow-card p-5 min-w-0">
      <div className="flex items-start gap-3 mb-4">
        <span aria-hidden className="w-10 h-10 shrink-0 rounded-xl bg-brand-soft text-brand material-symbols-outlined flex items-center justify-center">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{title}</h3>
          <p className="text-sm text-ink-3">{text}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
