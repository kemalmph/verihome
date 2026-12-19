import { getSiteActor } from "@/lib/auth/site-access";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import { redirect } from "next/navigation";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getReservationDetail, listItems } from "@/lib/actions/reservation-detail-actions";
import {
  unitTypeLabel, paymentStatusLabel, reservationStatusLabel, pricePeriodLabel,
} from "@/lib/coworking/taxonomy";
import { CancelBooking } from "./CancelBooking";
import { MarkPaid } from "./MarkPaid";
import { RefundCancel } from "./RefundCancel";
import { Payments } from "./Payments";
import { BookingItems, UtilitiesToggle } from "./BookingItems";
import { BookingDocuments } from "./BookingDocuments";
import { resolveReservationId } from "@/lib/coworking/resolve";
import { createAdminClient } from "@/lib/supabase/admin";
import { contractFormOptions } from "@/lib/actions/contract-actions";
import { LinkAccountForm } from "../../[id]/kontrak/ContractForms";
import { MarketplaceApproval } from "@/components/site/MarketplaceApproval";
import { MarketplaceBadge } from "@/components/site/MarketplaceBadge";

export const dynamic = "force-dynamic";

/**
 * Whole rupiah.
 *
 * toLocaleString defaults to three fraction digits, so a rate that is not a
 * whole number rendered as "Rp4.166.666,667" — sen, which nothing here
 * transacts in, and three of them at that. Rounding at the point of display
 * keeps the stored figure exact and the shown one readable.
 */
const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const waktu = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));

export default async function BookingDetailPage({ params }: { params: Promise<{ resId: string }> }) {
  if (!(await getSiteActor())) redirect("/admin-login");
  const { resId: param } = await params;
  const resId = await resolveReservationId(param);
  if (!resId) notFound();

  // The site comes from the reservation, inside getReservationDetail, which
  // throws not-found for a reservation whose site the viewer cannot see.
  const r = await getReservationDetail(resId).catch(() => null);
  if (!r) notFound();
  const can = (p: SitePermission) => hasSitePermission(r.perms, p);

  const catalog = can("site.reservations") || can("site.catalog") ? await listItems(r.site_id) : [];

  // On a member folio (20261202090000): paid through the folio, not here.
  const { data: folioCharge } = await createAdminClient()
    .from("folio_charges").select("status, site_member_id, group_id, paid_amount, amount")
    .eq("reservation_id", r.id).neq("status", "void").maybeSingle();
  const folioHref = folioCharge
    ? `/site/${r.site_slug}/folio/${folioCharge.site_member_id ? `m-${folioCharge.site_member_id}` : `g-${folioCharge.group_id}`}`
    : null;

  // A short booking (per hour / per day) versus a contract (per month /
  // lease). The money reads differently: a total and a rate per hour or day,
  // not a contract value and a monthly rate.
  const short = r.letting_mode === "hourly" || r.letting_mode === "daily";
  // A contract without an account (the register's): offer to link one.
  const linkOptions = !short && !r.account && can("site.reservations") ? await contractFormOptions(r.site_id) : null;
  const backHref = short ? `/site/${r.site_slug}/calendar` : `/site/${r.site_slug}/kontrak`;
  // Same rules the server applies in cancelSiteReservation; this only decides
  // whether to offer the button.
  const active = r.status === "pending" || r.status === "confirmed";
  // A plain cancel only while nothing has been paid; with money in, it is a
  // refund (cancelSiteReservation enforces the same).
  const cancellable = short && can("site.reservations") && !r.event_id && active && r.payment_status === "unpaid";
  // Taking money: any reservation with a price and a balance, short or
  // contract, still running or (a short one) already used. On a site run for
  // someone else the entries go to that site's own book.
  // A marketplace booking still waiting for the desk takes no money until
  // approved (the database refuses it too: marketplace_approval_guard).
  const awaiting = r.approval === "awaiting" && r.status === "pending";
  const canTakeMoney = !awaiting && !folioCharge && can("site.billing") && !r.event_id && r.total_price > 0 &&
    (active || (short && r.status === "completed"));
  const payable = canTakeMoney && r.outstanding > 0;
  // Money in on a booking that has not happened yet: finance can cancel it
  // with a refund (cancelPaidReservation applies the same rules).
  const refundable = !folioCharge && short && can("site.billing") && !r.event_id && active &&
    (r.payment_status === "paid" || r.payment_status === "partial");

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={backHref} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-[1100px]">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${r.site_slug}`} className="hover:underline">{r.site_name}</Link>
          <span className="mx-2">/</span>
          <Link href={backHref} className="hover:underline">{short ? "Kalender" : "Kontrak"}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">{r.reservation_code}</span>
        </nav>

        <header className="mb-8 flex items-start justify-between gap-6 flex-wrap">
          <div className="min-w-0">
          <h1 className="text-3xl font-bold text-ink flex flex-wrap items-center gap-3">
            {r.who}
            {r.source === "marketplace" && <MarketplaceBadge />}
          </h1>
          <p className="text-ink-2 mt-1">
            {r.unit_name} · {unitTypeLabel(r.unit_type)} · {waktu(r.starts_at)} – {waktu(r.ends_at)}
          </p>
          <p className="text-sm text-ink-3 mt-1">
            {r.reservation_code}
            {r.contract_ref && ` · ${r.contract_ref}`}
            {` · ${reservationStatusLabel(r.status)} · ${paymentStatusLabel(r.payment_status)}`}
            {r.event_title && ` · untuk event: ${r.event_title}`}
            {r.membership_holder && ` · kuota member: ${r.membership_holder}`}
          </p>
          {!short && (
            <div className="mt-2 text-sm" data-contract-account>
              {r.account ? (
                <span className="text-success-ink">
                  Akun penyewa: {r.account.name ?? r.account.email}{r.account.name && r.account.email ? ` (${r.account.email})` : ""}
                </span>
              ) : (
                <>
                  <span className="text-amber-800 mr-2">Belum tertaut ke akun Cosystem.</span>
                  {linkOptions && (
                    <LinkAccountForm reservationId={r.id} siteSlug={r.site_slug}
                      members={linkOptions.members} canCreateAccount={linkOptions.canCreateAccount} />
                  )}
                </>
              )}
            </div>
          )}
          {/* The site's house rules as a contract annex, with the tenant and signature lines (owner, 6 Dec 2026). */}
          <Link href={`/site/${r.site_slug}/peraturan?reservasi=${r.id}`} data-rules-annex-link
            className="mt-2 inline-flex items-center gap-1 text-sm text-brand-ink hover:underline">
            <span aria-hidden className="material-symbols-outlined text-base">gavel</span>
            Lampiran peraturan (cetak)
          </Link>
          {r.bundle && (
            <p className="text-sm text-ink-2 mt-1" data-bundle-group>
              Paket: <span className="font-semibold text-ink">{r.bundle.name}</span>
              {r.bundle.siblings.length > 0 && (
                <>
                  {" · bersama "}
                  {r.bundle.siblings.map((x, i) => (
                    <span key={x.id}>
                      {i > 0 && ", "}
                      <Link href={`/site/booking/${x.code}`} className="text-brand-ink underline">
                        {x.unit_name} ({waktu(x.starts_at)})
                      </Link>
                    </span>
                  ))}
                </>
              )}
            </p>
          )}
          {(r.tenant_contact || r.seats > 1) && (
            <p className="text-sm text-ink-2 mt-1">
              {r.tenant_contact && `Kontak: ${r.tenant_contact}`}
              {r.tenant_contact && r.seats > 1 && " · "}
              {r.seats > 1 && `${r.seats} kursi`}
            </p>
          )}
          {r.notes && <p className="text-sm text-ink-3 mt-1 whitespace-pre-line">{r.notes}</p>}
          {(r.pass_units > 0 || r.discount_amount > 0) && (
            <p className="text-sm text-ink-2 mt-1" data-pricing>
              {r.pass_units > 0 && `Jatah membership: ${r.pass_units.toLocaleString("id-ID")} ${r.letting_mode === "daily" ? "hari" : "jam"} gratis`}
              {r.pass_units > 0 && r.discount_amount > 0 && " · "}
              {r.discount_amount > 0 && `Diskon ${rupiah(r.discount_amount)}${r.discount_note ? ` — ${r.discount_note}` : ""}`}
            </p>
          )}
          {folioCharge && folioHref && (
            <p className="text-sm mt-2 inline-flex flex-wrap items-center gap-2 rounded-full bg-brand-soft text-brand-ink px-3 py-1" data-on-folio>
              Ditagihkan ke folio · {folioCharge.status === "pending" ? "tertunda sampai dipakai" : folioCharge.status === "paid" ? "lunas" : "terutang"} ·{" "}
              <Link href={folioHref} className="font-semibold underline">Lihat folio</Link>
            </p>
          )}
          {r.refunded !== null && (
            <p className="text-sm text-[#8c3a2c] mt-2">
              Dibatalkan setelah lunas · dikembalikan {rupiah(r.refunded)}
              {r.fee_kept ? ` · biaya batal ditahan ${rupiah(r.fee_kept)}` : ""}
            </p>
          )}
          </div>
          {(payable || cancellable || refundable) && (
            <div className="flex flex-wrap items-start gap-2">
              {payable && <MarkPaid reservationId={r.id} label={r.reservation_code} amount={rupiah(r.outstanding)} channels={r.payment_channels} />}
              {cancellable && <CancelBooking reservationId={r.id} label={r.reservation_code} />}
              {refundable && <RefundCancel reservationId={r.id} label={r.reservation_code} total={r.paid_total} />}
            </div>
          )}
        </header>

        {r.source === "marketplace" && r.approval && (
          <section className={`mb-8 rounded-2xl border p-5 ${awaiting ? "border-brand-light bg-brand-soft" : "border-line bg-white shadow-card"}`} data-approval-state={r.approval}>
            {awaiting ? (
              <>
                <p className="font-semibold text-ink">Menunggu persetujuan</p>
                <p className="text-sm text-ink-2 mt-1 mb-4">
                  Dibooking tamu lewat halaman publik site. Jawab sebelum {r.expires_at ? waktu(r.expires_at) : "—"} WIB;
                  setelah itu booking batal sendiri dan unitnya dilepas. Tamu diberi tahu lewat email.
                </p>
                {can("site.reservations") && <MarketplaceApproval reservationId={r.id} code={r.reservation_code} />}
              </>
            ) : r.approval === "approved" ? (
              <p className="text-sm text-ink-2"><span className="font-semibold text-success-ink">Disetujui</span>{r.approval_at ? ` ${waktu(r.approval_at)}` : ""}. Dibayar di site atau lewat transfer dengan bukti dari tamu.</p>
            ) : r.approval === "rejected" ? (
              <p className="text-sm text-ink-2"><span className="font-semibold text-red-700">Ditolak</span>{r.approval_at ? ` ${waktu(r.approval_at)}` : ""}{r.reject_reason ? ` — ${r.reject_reason}` : ""}</p>
            ) : (
              <p className="text-sm text-ink-2">{r.status === "expired" ? "Batal sendiri: tidak disetujui sebelum batas waktunya." : "Dibatalkan sebelum disetujui."}</p>
            )}
          </section>
        )}

        {/* ── the money ───────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          {short ? (
            <>
              <Stat label="Total" value={rupiah(r.total_price)} hint={paymentStatusLabel(r.payment_status)} />
              <Stat
                label="Tarif"
                value={rupiah(r.monthly_rate)}
                suffix={pricePeriodLabel(r.letting_mode)}
                hint={r.seats > 1 ? `× ${r.seats} kursi` : "tarif unit saat dipesan"}
              />
            </>
          ) : (<>
          <Stat
            label="Nilai kontrak"
            value={rupiah(r.total_price)}
            hint={r.monthly_rate ? `${rupiah(r.monthly_rate)}/bulan disepakati` : "untuk seluruh masa kontrak"}
          />
          <Stat
            label="Tarif disepakati"
            value={rupiah(r.monthly_rate)}
            suffix="/bln"
            hint={
              r.list_price === null ? "price list unit belum diisi"
              // Compared in whole rupiah, like they are shown. Comparing the
              // raw numerics made a two-thirds-of-a-rupiah rounding gap read
              // as a discount.
              : Math.round(r.monthly_rate) < Math.round(r.list_price) ? `di bawah price list ${rupiah(r.list_price)}`
              : Math.round(r.monthly_rate) > Math.round(r.list_price) ? `di atas price list ${rupiah(r.list_price)}`
              : "sama dengan price list"
            }
            tone={
              r.list_price !== null && Math.round(r.monthly_rate) < Math.round(r.list_price)
                ? "cost" : undefined
            }
          />
          </>)}
          {/* Item sales, COGS and margin: site.revenue only (the site owner
              and global finance). Null otherwise. */}
          {r.item_sales !== null && <Stat label="Barang terjual" value={rupiah(r.item_sales)} />}
          {r.cogs !== null && <Stat
            label="HPP"
            value={rupiah(r.cogs)}
            hint={r.unit_cost_total ? `unit ${rupiah(r.unit_cost_total)} + konsumsi ${rupiah(r.cogs - r.unit_cost_total)}` : "konsumsi"}
            tone={r.cogs > 0 ? "cost" : undefined}
          />}
          {r.margin !== null && (
            <Stat
              label="Margin"
              value={rupiah(r.margin)}
              hint="Sewa + barang terjual − HPP"
              tone={r.margin < 0 ? "alert" : "good"}
            />
          )}
        </div>

        {!r.event_id && r.total_price > 0 && (
          <Payments
            // Remount after each payment so the amount field starts from the
            // new balance rather than the one the page first loaded with.
            key={`${r.paid_total}-${r.payment_status}`}
            reservationId={r.id}
            total={r.total_price}
            paidTotal={r.paid_total}
            outstanding={r.outstanding}
            payments={r.payments}
            channels={r.payment_channels}
            instalments={r.instalments}
            months={r.months}
            canPay={canTakeMoney}
          />
        )}

        <div className="bg-white border border-line rounded-2xl p-5 mb-8 shadow-card">
          <UtilitiesToggle reservationId={r.id} included={r.utilities_included} canEdit={can("site.reservations")} />
          {!r.utilities_included && (
            <p className="text-xs text-[#8a6416] bg-[#fdf4e3] border border-[#e6d09a] rounded px-3 py-2 mt-3">
              Penyewa membayar listrik &amp; internet sendiri. Biaya itu tidak
              ditanggung site, karena memang bukan biaya kita.
            </p>
          )}
        </div>

        <BookingItems
          reservationId={r.id}
          siteId={r.site_id}
          items={r.items}
          catalog={catalog}
          canEdit={can("site.reservations")}
          canCatalog={can("site.catalog")}
          showCost={can("site.revenue")}
        />

        {(can("site.documents") || can("site.documents.view")) && (
          <BookingDocuments reservationId={r.id} documents={r.documents} canManage={can("site.documents")} />
        )}

        {r.margin !== null && <p className="text-xs text-ink-3 mt-6 max-w-3xl">
          Margin di sini hanya menghitung yang bisa diukur per booking: sewa,
          barang yang keluar, dan harga pokoknya. Biaya tetap gedung — listrik,
          internet, cleaning — tidak dibagi ke tiap booking, karena pembagian
          itu perkiraan, bukan pengukuran, selama belum ada sub-meter.
        </p>}
      </main>
    </div>
  );
}

function Stat({
  label, value, suffix, hint, tone,
}: {
  label: string; value: string;
  /** A period after the amount ("/jam"), set smaller so the figure fits a phone-width card. */
  suffix?: string;
  hint?: string; tone?: "good" | "alert" | "cost";
}) {
  const colour =
    tone === "alert" ? "text-[#8c3a2c]"
    : tone === "good" ? "text-success-ink"
    : tone === "cost" ? "text-[#8a6416]"
    : "text-ink";
  return (
    <div className="min-w-0 bg-white border border-line rounded-2xl p-5 shadow-card">
      <div className="text-xs uppercase tracking-wide text-ink-3">{label}</div>
      <div className={`text-xl font-bold mt-1 tabular-nums ${colour}`}>
        {value}
        {/* <wbr> lets "/jam" drop to the next line whole on a narrow card,
            instead of the amount overflowing or the word splitting. */}
        {suffix && <><wbr /><span className="text-sm font-medium text-ink-3 whitespace-nowrap">{suffix}</span></>}
      </div>
      {hint && <div className="text-xs text-ink-3 mt-1">{hint}</div>}
    </div>
  );
}
