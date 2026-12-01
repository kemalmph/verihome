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
import { BookingItems, UtilitiesToggle } from "./BookingItems";
import { BookingDocuments } from "./BookingDocuments";
import { resolveReservationId } from "@/lib/coworking/resolve";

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

  // A short booking (per hour / per day) versus a contract (per month /
  // lease). The money reads differently: a total and a rate per hour or day,
  // not a contract value and a monthly rate.
  const short = r.letting_mode === "hourly" || r.letting_mode === "daily";
  // Same rules the server applies in cancelSiteReservation; this only decides
  // whether to offer the button.
  const cancellable = short && can("site.reservations") && !r.event_id &&
    (r.status === "pending" || r.status === "confirmed") && r.payment_status !== "paid";
  // Same rules as markReservationPaid (which also refuses a site with an
  // owner_id until the revenue share is decided).
  const payable = short && can("site.billing") && !r.event_id && r.total_price > 0 &&
    (r.status === "pending" || r.status === "confirmed") && r.payment_status !== "paid";
  // A paid booking that has not happened yet: finance can cancel it with a
  // refund (cancelPaidReservation applies the same rules server-side).
  const refundable = short && can("site.billing") && !r.event_id &&
    (r.status === "pending" || r.status === "confirmed") && r.payment_status === "paid";

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref="/site" />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-[1100px]">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${r.site_slug}`} className="hover:underline">{r.site_name}</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${r.site_slug}/calendar`} className="hover:underline">Kalender</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">{r.reservation_code}</span>
        </nav>

        <header className="mb-8 flex items-start justify-between gap-6 flex-wrap">
          <div className="min-w-0">
          <h1 className="text-3xl font-bold text-ink">{r.who}</h1>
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
          {(r.tenant_contact || r.seats > 1) && (
            <p className="text-sm text-ink-2 mt-1">
              {r.tenant_contact && `Kontak: ${r.tenant_contact}`}
              {r.tenant_contact && r.seats > 1 && " · "}
              {r.seats > 1 && `${r.seats} kursi`}
            </p>
          )}
          {r.notes && <p className="text-sm text-ink-3 mt-1 whitespace-pre-line">{r.notes}</p>}
          {r.refunded !== null && (
            <p className="text-sm text-[#8c3a2c] mt-2">
              Dibatalkan setelah lunas · dikembalikan {rupiah(r.refunded)}
              {r.fee_kept ? ` · biaya batal ditahan ${rupiah(r.fee_kept)}` : ""}
            </p>
          )}
          </div>
          {(payable || cancellable || refundable) && (
            <div className="flex flex-wrap items-start gap-2">
              {payable && <MarkPaid reservationId={r.id} label={r.reservation_code} amount={rupiah(r.total_price)} />}
              {cancellable && <CancelBooking reservationId={r.id} label={r.reservation_code} />}
              {refundable && <RefundCancel reservationId={r.id} label={r.reservation_code} total={r.total_price} />}
            </div>
          )}
        </header>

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
            value={`${rupiah(r.monthly_rate)}/bln`}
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
          {/* Item sales, COGS and margin: site.revenue only (global finance)
              until the revenue-share decision (§20.7). Null otherwise. */}
          {r.item_sales !== null && <Stat label="Barang terjual" value={rupiah(r.item_sales)} />}
          {r.cogs !== null && <Stat label="HPP konsumsi" value={rupiah(r.cogs)} tone={r.cogs > 0 ? "cost" : undefined} />}
          {r.margin !== null && (
            <Stat
              label="Margin"
              value={rupiah(r.margin)}
              hint="Sewa + barang terjual − HPP"
              tone={r.margin < 0 ? "alert" : "good"}
            />
          )}
        </div>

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
