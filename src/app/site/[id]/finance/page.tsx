import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getSiteDashboard, type DashboardInstalment } from "@/lib/actions/coworking-dashboard";
import { listMemberships } from "@/lib/actions/membership-actions";
import {
  listUnpaidBookings, marginSummary, paymentsByChannel,
  type MarginLine, type ChannelTotal,
} from "@/lib/actions/site-finance-actions";
import { getSitePaymentChannels } from "@/lib/actions/payment-channel-actions";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { paymentMethodLabel } from "@/lib/coworking/payment-methods";
import { paymentChannelText } from "@/lib/coworking/payment-channels";
import { paymentStatusLabel } from "@/lib/coworking/taxonomy";
import { listSiteSales } from "@/lib/actions/site-sale-actions";
import { SaleControls } from "../front-office/SaleForms";
import { listFolios } from "@/lib/actions/folio-actions";
import { SiteBanner } from "@/components/site/SiteBanner";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { siteClaimQueue } from "@/lib/member/claims-read";
import { MEMBER_FEATURES } from "@/lib/member/features";
import { ClaimQueue } from "./ClaimQueue";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tanggal = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso).toLocaleDateString("id-ID", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta",
  });

/**
 * Finance for one site: everything still owed, in one place (owner's choice,
 * 1 Dec 2026) — contract instalments, memberships not yet paid, front-
 * office bookings with a balance, and walk-in sales not yet paid. Walk-in
 * sales are the one kind settled here (settleSiteSale): they have no page of
 * their own. Payment is still taken where it always
 * was: on the booking's page and on the member's page, so each kind keeps
 * its one posting path to the ledger. This page reads; it posts nothing.
 *
 * site.billing, like each of the payment controls it links to.
 */
export default async function FinancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, "site.billing");
  const id = access.siteId;

  const [d, memberships, bookings, sales] = await Promise.all([
    getSiteDashboard(id), listMemberships(id), listUnpaidBookings(id), listSiteSales(id, { status: "unpaid", limit: 200 }),
  ]);
  const folios = await listFolios(id);
  // This month so far (Jakarta): money in by channel; margin for site.revenue.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const monthStart = `${today.slice(0, 8)}01`;
  const seeMargin = hasSitePermission(access.perms, "site.revenue");
  const [channels, byChannel, margin, claims] = await Promise.all([
    getSitePaymentChannels(id),
    paymentsByChannel(id, monthStart, today),
    seeMargin ? marginSummary(id, monthStart, today) : Promise.resolve(null as MarginLine[] | null),
    // Payment proof from members (20261230090000); read even while the
    // member side is off, so nothing sent before a switch-off is stranded.
    siteClaimQueue(id),
  ]);
  const folioOwed = folios.reduce((n, f) => n + f.owed, 0);
  const salesOwed = sales.reduce((n, x) => n + x.total, 0);
  if (!d) notFound();
  const { site, instalments } = d;

  const unpaidMemberships = memberships.filter(
    (m) => m.status !== "cancelled" && m.status !== "expired" && m.payment_status !== "paid" && m.price > 0 && !m.on_folio,
  );
  const membershipsOwed = unpaidMemberships.reduce((n, m) => n + m.price, 0);
  const bookingsOwed = bookings.reduce((n, b) => n + b.outstanding, 0);
  const open = instalments ? [...instalments.overdue, ...instalments.upcoming] : [];
  const memberHref = (smId: string | null) => (smId ? `/site/${site.slug}/members/${smId}` : `/site/${site.slug}/members`);

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/finance`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Finance</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site.name} brand={await getSiteBrand(access.siteId)} />

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-ink">Finance</h1>
          <p className="text-ink-2 mt-1">
            Semua tagihan yang belum lunas di {site.name}. Pembayaran dicatat di halaman booking
            atau halaman member masing-masing.
          </p>
        </header>

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-8">
          <Stat
            label="Termin kontrak terbuka"
            value={rupiah(instalments?.outstanding_total ?? 0)}
            hint={instalments && instalments.overdue.length > 0 ? `${instalments.overdue.length} lewat jatuh tempo` : "Tidak ada yang lewat tempo"}
            tone={instalments && instalments.overdue.length > 0 ? "bad" : undefined}
          />
          <Stat label="Membership belum lunas" value={rupiah(membershipsOwed)} hint={`${unpaidMemberships.length} membership`}
            tone={unpaidMemberships.length ? "warn" : undefined} />
          <Stat label="Booking belum lunas" value={rupiah(bookingsOwed)} hint={`${bookings.length} booking`}
            tone={bookings.length ? "warn" : undefined} />
          <Stat label="Piutang folio member" value={rupiah(folioOwed)} hint={`${folios.length} folio · bayar belakangan`}
            tone={folioOwed > 0 ? "warn" : undefined} />
          <Stat label="Penjualan belum lunas" value={rupiah(salesOwed)} hint={`${sales.length} penjualan`}
            tone={sales.length ? "warn" : undefined} />
          <Stat label="Termin sudah diterima" value={rupiah(instalments?.paid_total ?? 0)} hint="Total termin lunas" />
        </div>

        {/* ── payment proof from members ─────────────────────────────── */}
        {(MEMBER_FEATURES.paymentProof || claims.length > 0) && (
          <Card title={`Konfirmasi pembayaran (${claims.length})`} id="konfirmasi">
            <ClaimQueue siteId={id} slug={site.slug} rows={claims} />
            <Foot>
              Bukti bayar yang dikirim member dari panel member. Terima = pembayaran dicatat lewat kanal yang dipilih
              member, sama seperti mencatatnya sendiri. Cek dulu uangnya sudah masuk.
            </Foot>
          </Card>
        )}

        {/* ── contract instalments ────────────────────────────────────── */}
        <Card title={`Termin kontrak (${open.length})`} id="termin">
          {open.length === 0 ? (
            <Empty>Tidak ada termin terbuka.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-max">
                <thead className="text-left">
                  <tr className="border-b border-line">
                    <Th>Jatuh tempo</Th><Th>Unit</Th><Th>Penyewa</Th><Th>Termin</Th><Th className="text-right">Jumlah</Th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((i) => <InstalmentRow key={i.id} i={i} />)}
                </tbody>
              </table>
            </div>
          )}
          <Foot>
            Tandai termin lunas dari halaman booking-nya: pembayarannya masuk buku besar, dan
            pendapatan kontrak diakui per bulan sewa.
          </Foot>
        </Card>

        {/* ── memberships ─────────────────────────────────────────────── */}
        <Card title={`Membership belum lunas (${unpaidMemberships.length})`} id="membership">
          {unpaidMemberships.length === 0 ? (
            <Empty>Semua membership sudah lunas.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-max">
                <thead className="text-left">
                  <tr className="border-b border-line">
                    <Th>Member</Th><Th>Membership</Th><Th>Periode</Th><Th>Status bayar</Th><Th className="text-right">Jumlah</Th>
                  </tr>
                </thead>
                <tbody>
                  {unpaidMemberships.map((m) => (
                    <tr key={m.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3">
                        <Link href={memberHref(m.site_member_id)} className="text-brand-ink hover:underline">{m.holder}</Link>
                        {m.company_name && <div className="text-xs text-ink-3">tagihan ke {m.company_name}</div>}
                      </td>
                      <td className="px-4 py-3 text-ink-2">
                        {m.membership_code}
                        <div className="text-xs text-ink-3">{m.plan_name ?? "tanpa paket"}</div>
                      </td>
                      <td className="px-4 py-3 text-ink-2 whitespace-nowrap">{tanggal(m.starts_on)} – {tanggal(m.ends_on)}</td>
                      <td className="px-4 py-3 text-ink-2">{paymentStatusLabel(m.payment_status)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink font-medium whitespace-nowrap">{rupiah(m.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Foot>Lunasi dari halaman member (satu per satu) atau halaman team (sekaligus).</Foot>
        </Card>

        {/* ── front-office bookings ───────────────────────────────────── */}
        <Card title={`Booking belum lunas (${bookings.length})`} id="booking">
          {bookings.length === 0 ? (
            <Empty>Tidak ada booking dengan sisa tagihan.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-max">
                <thead className="text-left">
                  <tr className="border-b border-line">
                    <Th>Pemesan</Th><Th>Unit</Th><Th>Waktu</Th><Th>Status bayar</Th>
                    <Th className="text-right">Total</Th><Th className="text-right">Sisa</Th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3">
                        <Link href={`/site/booking/${b.code}`} className="text-brand-ink hover:underline">{b.who}</Link>
                        <div className="text-xs text-ink-3">{b.code}</div>
                      </td>
                      <td className="px-4 py-3 text-ink-2">{b.unit_name}</td>
                      <td className="px-4 py-3 text-ink-2 whitespace-nowrap">{tanggal(b.starts_at)}</td>
                      <td className="px-4 py-3 text-ink-2">{paymentStatusLabel(b.payment_status)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-2 whitespace-nowrap">{rupiah(b.total)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink font-medium whitespace-nowrap">{rupiah(b.outstanding)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Foot>Bayar penuh, DP, atau cicilan dicatat di halaman booking.</Foot>
        </Card>

        {/* ── member folios (20261202090000) ───────────────────────────── */}
        <Card title={`Folio member (${folios.length})`} id="folio">
          {folios.length === 0 ? (
            <Empty>Tidak ada folio dengan saldo.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {folios.map((f) => (
                <li key={`${f.holder.kind}-${f.holder.id}`} className="px-5 py-3 text-sm flex flex-wrap items-center justify-between gap-3" data-folio={f.name}>
                  <Link href={`/site/${site.slug}/folio/${f.holder.kind === "member" ? "m" : "g"}-${f.holder.id}`} className="text-brand-ink hover:underline font-medium">
                    {f.name}<span className="text-ink-3 font-normal"> · {f.holder.kind === "member" ? "member" : "perusahaan"}</span>
                  </Link>
                  <span className="tabular-nums text-ink-2">
                    terutang <b className="text-ink">{rupiah(f.owed)}</b> · tertunda {rupiah(f.pending)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Foot>Pembayaran folio dicatat di halaman folio-nya dan dibagikan ke tagihan terlama lebih dulu.</Foot>
        </Card>

        {/* ── walk-in sales ───────────────────────────────────────────── */}
        <Card title={`Penjualan lepas belum lunas (${sales.length})`} id="penjualan">
          {sales.length === 0 ? (
            <Empty>Tidak ada penjualan lepas yang belum lunas.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {sales.map((x) => (
                <li key={x.id} className="px-5 py-3 text-sm flex flex-wrap items-start justify-between gap-3" data-sale={x.sale_code}>
                  <div className="min-w-0">
                    <div className="font-medium text-ink">
                      {x.buyer} <span className="text-ink-3 font-normal">· {x.sale_code} · {tanggal(x.created_at)}</span>
                    </div>
                    <div className="text-xs text-ink-3">
                      {x.lines.map((l) => `${l.qty.toLocaleString("id-ID")}× ${l.name}`).join(", ")}
                    </div>
                    {x.discount_amount > 0 && (
                      <div className="text-xs text-ink-3">Diskon {rupiah(x.discount_amount)}{x.discount_note ? ` — ${x.discount_note}` : ""}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums font-semibold text-ink whitespace-nowrap">{rupiah(x.total)}</span>
                    <SaleControls saleId={x.id} canSettle canVoid channels={channels} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Foot>Tandai lunas setelah uangnya diterima: kas dan pendapatan penjualan masuk buku besar sekaligus.</Foot>
        </Card>

        {/* ── money in by channel (20261215090000) ────────────────────── */}
        <ChannelCard rows={byChannel} />

        {/* ── margin: site.revenue only (§20.7) ───────────────────────── */}
        {margin && <MarginCard rows={margin} />}
      </main>
    </div>
  );
}

function ChannelCard({ rows }: { rows: ChannelTotal[] }) {
  const total = rows.reduce((n, r) => n + r.amount, 0);
  return (
    <Card title="Uang masuk bulan ini per kanal pembayaran" id="kanal-pembayaran">
      {rows.length === 0 ? (
        <Empty>Belum ada uang masuk bulan ini.</Empty>
      ) : (
        <table className="w-full text-sm">
          <tbody>
            {rows.map((r) => (
              <tr key={r.channelId ?? `method-${r.method}`} className="border-b border-line last:border-0"
                data-channel={r.label ?? ""} data-method={r.method}>
                <td className="px-5 py-3 text-ink">
                  {paymentChannelText(r.label, r.method)}
                  {r.label && <span className="text-xs text-ink-3"> · {paymentMethodLabel(r.method)}</span>}
                  {!r.channelId && r.method !== "unrecorded" && <span className="text-xs text-ink-3"> · sebelum kanal</span>}
                </td>
                <td className="px-5 py-3 text-ink-3 text-right">{r.payments} transaksi</td>
                <td className="px-5 py-3 text-right tabular-nums font-semibold text-ink whitespace-nowrap">{rupiah(r.amount)}</td>
              </tr>
            ))}
            <tr className="bg-cream-2">
              <td className="px-5 py-3 font-semibold text-ink" colSpan={2}>Total</td>
              <td className="px-5 py-3 text-right tabular-nums font-bold text-ink whitespace-nowrap">{rupiah(total)}</td>
            </tr>
          </tbody>
        </table>
      )}
      <Foot>Pembayaran booking, folio, penjualan lepas dan membership, menurut tanggal bayar. Semua kanal tetap masuk akun kas di buku besar; pembagian ini untuk mencocokkan tiap laci kasir, rekening, dan settlement QRIS/kartu. Kanal diatur di Back office → Payment Methods.</Foot>
    </Card>
  );
}

const MARGIN_LABEL: Record<MarginLine["kind"], string> = {
  bookings: "Booking", sales: "Penjualan lepas", memberships: "Membership (per bulan)",
};

function MarginCard({ rows }: { rows: MarginLine[] }) {
  const sum = rows.reduce((a, r) => ({ revenue: a.revenue + r.revenue, discount: a.discount + r.discount, cost: a.cost + r.cost }),
    { revenue: 0, discount: 0, cost: 0 });
  const pct = (rev: number, cost: number) => (rev > 0 ? `${Math.round(((rev - cost) / rev) * 100)}%` : "—");
  return (
    <Card title="Margin kotor bulan ini" id="margin">
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-max">
          <thead className="text-left">
            <tr className="border-b border-line">
              {["", "Transaksi", "Diskon", "Pendapatan (neto)", "HPP", "Margin", "%"].map((h, k) => (
                <th key={k} className={`px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${k > 0 ? "text-right" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows.map((r) => ({ ...r, label: MARGIN_LABEL[r.kind] })), { label: "Total", count: rows.reduce((n, r) => n + r.count, 0), ...sum }].map((r) => (
              <tr key={r.label} className={`border-b border-line last:border-0 ${r.label === "Total" ? "bg-cream-2 font-semibold" : ""}`} data-margin={r.label}>
                <td className="px-5 py-3 text-ink">{r.label}</td>
                <td className="px-5 py-3 text-right text-ink-3">{r.count}</td>
                <td className="px-5 py-3 text-right tabular-nums text-ink-3 whitespace-nowrap">{rupiah(r.discount)}</td>
                <td className="px-5 py-3 text-right tabular-nums text-ink whitespace-nowrap">{rupiah(r.revenue)}</td>
                <td className="px-5 py-3 text-right tabular-nums text-ink-2 whitespace-nowrap">{rupiah(r.cost)}</td>
                <td className={`px-5 py-3 text-right tabular-nums whitespace-nowrap ${r.revenue - r.cost < 0 ? "text-red-700" : "text-success-ink"}`}>{rupiah(r.revenue - r.cost)}</td>
                <td className="px-5 py-3 text-right tabular-nums text-ink-2">{pct(r.revenue, r.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Foot>Booking yang mulai bulan ini, penjualan lepas yang lunas/ditagihkan, dan bulan membership yang mulai bulan ini. HPP disalin saat transaksi terjadi dan tidak diposting ke buku besar.</Foot>
    </Card>
  );
}

function InstalmentRow({ i }: { i: DashboardInstalment }) {
  const late = i.days_until_due < 0;
  return (
    <tr className="border-b border-line last:border-0">
      <td className="px-4 py-3">
        <span className={late ? "text-red-700 font-medium" : "text-ink-2"}>{tanggal(i.due_date)}</span>
        <div className="text-xs text-ink-3">
          {late ? `lewat ${Math.abs(i.days_until_due)} hari` : `${i.days_until_due} hari lagi`}
        </div>
      </td>
      <td className="px-4 py-3 text-ink-2">{i.unit_name}</td>
      <td className="px-4 py-3 max-w-xs truncate" title={i.tenant}>
        <Link href={`/site/booking/${i.reservation_id}`} className="text-brand-ink hover:underline">{i.tenant}</Link>
      </td>
      <td className="px-4 py-3 text-ink-3">{i.seq}</td>
      <td className="px-4 py-3 text-right tabular-nums text-ink font-medium whitespace-nowrap">{rupiah(i.amount)}</td>
    </tr>
  );
}

function Card({ title, id, children }: { title: string; id: string; children: React.ReactNode }) {
  return (
    <section id={id} className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-8">
      <h2 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="p-8 text-center text-ink-3 text-sm">{children}</p>;
}

function Foot({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-3 text-xs text-ink-3 border-t border-line">{children}</p>;
}

function Th({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <th className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${className}`}>{children}</th>;
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "warn" | "bad" }) {
  const color = tone === "bad" ? "text-red-700" : tone === "warn" ? "text-amber-600" : "text-ink";
  return (
    <div className="min-w-0 bg-white border border-line rounded-2xl shadow-card px-4 py-3">
      <div className="text-xs font-semibold text-ink-3">{label}</div>
      <div className={`text-2xl font-extrabold tracking-[-0.03em] tabular-nums break-words ${color}`}>{value}</div>
      {hint && <div className="text-xs text-ink-3">{hint}</div>}
    </div>
  );
}
