import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getSiteDashboard, type DashboardUnit, type DashboardInstalment } from "@/lib/actions/coworking-dashboard";
import { unitTypeLabel, paymentStatusLabel, pricePeriodLabel } from "@/lib/coworking/taxonomy";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

/**
 * Dates are rendered in Jakarta time, explicitly.
 *
 * Without the timeZone this formats in whatever zone the server runs in, which
 * is UTC — and a contract stored as 2027-01-01T00:00:00+07:00 then displayed
 * as "31 Des 2026", a day early, because 17:00 UTC the previous day is the
 * same instant. It did exactly that. The business is in Bandung; the only
 * correct zone to show an operator is theirs.
 */
const tanggal = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta",
  });

export default async function SiteDashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, "site.view");
  const id = access.siteId;
  const canCalendar = hasSitePermission(access.perms, "site.reservations.view");

  const d = await getSiteDashboard(id);
  if (!d) notFound();

  // instalments: null without site.billing. committed_monthly: null without
  // site.revenue (global finance only, §20.7). Tiles are drawn only for what
  // the viewer was given.
  const { site, units, totals, instalments, ending_soon } = d;
  const overdue = instalments?.overdue ?? [];

  // Occupancy by area, not by unit count. Twelve empty cupboards and one let
  // hall is not "92% vacant" in any sense an operator cares about, and these
  // units are let by the square metre.
  const occPct = totals.sqm_total > 0 ? Math.round((totals.sqm_occupied / totals.sqm_total) * 100) : 0;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/dashboard`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Dashboard</span>
        </nav>

        <header className="mb-8 flex items-start justify-between gap-6 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-ink">{site.name}</h1>
            {site.address && <p className="text-ink-2 mt-1">{site.address}</p>}
          </div>
          <div className="flex gap-2">
            {canCalendar && (
              <Link
                href={`/site/${site.slug}/calendar`}
                className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-white"
              >
                Kalender
              </Link>
            )}
            <Link
              href={`/site/${site.slug}`}
              className="px-4 py-2 rounded-lg border border-line-strong text-sm text-ink-2 hover:bg-white"
            >
              Detail site
            </Link>
          </div>
        </header>

        {/* ── the numbers ─────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <Stat
            label="Keterisian"
            value={`${occPct}%`}
            hint={`${totals.sqm_occupied.toFixed(1)} dari ${totals.sqm_total.toFixed(1)} m²`}
          />
          <Stat label="Terisi" value={`${totals.occupied} unit`} hint={`${totals.vacant} kosong`} />
          {totals.committed_monthly !== null && (
            <Stat
              label="Sewa terikat"
              value={`${rupiah(totals.committed_monthly)}/bln`}
              hint="Dari kontrak yang berjalan, bukan price list"
            />
          )}
          {instalments && (
            <>
              <Stat
                label="Tagihan belum dibayar"
                value={rupiah(instalments.outstanding_total)}
                hint={instalments.overdue.length > 0 ? `${instalments.overdue.length} lewat jatuh tempo` : "Tidak ada yang lewat tempo"}
                tone={instalments.overdue.length > 0 ? "alert" : undefined}
              />
              <Stat label="Sudah diterima" value={rupiah(instalments.paid_total)} hint="Total termin lunas" />
            </>
          )}
        </div>

        {/* ── what needs doing ────────────────────────────────────────── */}
        {(overdue.length > 0 || totals.unpriced > 0 || ending_soon.length > 0) && (
          <section className="mb-8 bg-white border border-line rounded-2xl shadow-card overflow-hidden">
            <h2 className="px-5 py-3 bg-[#efeae8] text-sm font-semibold text-ink">Perlu tindakan</h2>
            <ul className="divide-y divide-[#e8e3e0]">
              {overdue.map((i) => (
                <Action key={i.id} tone="alert"
                  text={`${i.unit_name} · ${i.tenant} — termin ${i.seq} sebesar ${rupiah(i.amount)} lewat ${Math.abs(i.days_until_due)} hari (jatuh tempo ${tanggal(i.due_date)})`} />
              ))}
              {ending_soon.map((e) => (
                <Action key={e.reservation_id} tone={e.days_left <= 30 ? "alert" : "warn"}
                  text={`${e.unit_name} · ${e.tenant} — kontrak berakhir ${tanggal(e.ends_at)}, ${e.days_left} hari lagi`} />
              ))}
              {totals.unpriced > 0 && (
                <Action tone="warn"
                  text={`${totals.unpriced} unit belum punya harga. Unit tanpa harga tidak bisa ditawarkan atau disewakan.`} />
              )}
            </ul>
          </section>
        )}

        {/* ── units ───────────────────────────────────────────────────── */}
        <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-8">
          <h2 className="px-5 py-3 bg-[#efeae8] text-sm font-semibold text-ink">
            Unit ({units.length})
          </h2>
          {units.length === 0 ? (
            <p className="p-8 text-center text-ink-3 text-sm">Belum ada unit di site ini.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-max">
                <thead className="text-left">
                  <tr className="border-b border-[#e8e3e0]">
                    <Th>Unit</Th><Th>Tipe</Th><Th className="text-right">Luas</Th>
                    <Th className="text-right">Price list</Th><Th>Keadaan</Th><Th>Penyewa</Th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((u) => <UnitRow key={u.id} u={u} />)}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* ── the schedule (billing) ──────────────────────────────────── */}
        {instalments && <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden">
          <h2 className="px-5 py-3 bg-[#efeae8] text-sm font-semibold text-ink">Jadwal pembayaran</h2>
          {instalments.overdue.length + instalments.upcoming.length === 0 ? (
            <p className="p-8 text-center text-ink-3 text-sm">Tidak ada tagihan terbuka.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-max">
                <thead className="text-left">
                  <tr className="border-b border-[#e8e3e0]">
                    <Th>Jatuh tempo</Th><Th>Unit</Th><Th>Penyewa</Th><Th>Termin</Th><Th className="text-right">Jumlah</Th>
                  </tr>
                </thead>
                <tbody>
                  {[...instalments.overdue, ...instalments.upcoming].map((i) => <InstalmentRow key={i.id} i={i} />)}
                </tbody>
              </table>
            </div>
          )}
          <p className="px-5 py-3 text-xs text-ink-3 border-t border-[#e8e3e0]">
            Jadwal ini mencatat apa yang terutang. Tandai termin lunas dari
            halaman booking-nya: pembayarannya masuk buku besar, dan pendapatan
            kontrak diakui per bulan sewa.
          </p>
        </section>}
      </main>
    </div>
  );
}

function UnitRow({ u }: { u: DashboardUnit }) {
  const occ = u.occupied_by;
  return (
    <tr className="border-b border-[#f0ecea] last:border-0 hover:bg-[#faf9f8]">
      <td className="px-4 py-3 font-medium text-ink">{u.name}</td>
      <td className="px-4 py-3 text-ink-2">{unitTypeLabel(u.unit_type)}</td>
      <td className="px-4 py-3 text-right tabular-nums text-ink-2">
        {u.size_sqm !== null ? `${u.size_sqm} m²` : "—"}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">
        {u.price !== null
          ? (
            <>
              <span className="text-ink-2">{rupiah(u.price)}</span>
              <span className="text-ink-3 text-xs">{pricePeriodLabel(u.letting_mode)}</span>
            </>
          )
          : <span className="text-[#8c3a2c]">belum ada harga</span>}
      </td>
      <td className="px-4 py-3">
        {u.status !== "available"
          ? <Pill tone="muted">{u.status === "maintenance" ? "Perbaikan" : "Tidak aktif"}</Pill>
          : occ
            ? <Pill tone="busy">Terisi s/d {tanggal(occ.ends_at)}</Pill>
            : u.next_up
              ? <Pill tone="warn">Mulai {tanggal(u.next_up.starts_at)}</Pill>
              : <Pill tone="free">Kosong</Pill>}
      </td>
      <td className="px-4 py-3 text-ink-2">
        {occ ? (
          <>
            <div className="max-w-xs truncate" title={occ.tenant}>{occ.tenant}</div>
            <div className="text-xs text-ink-3">
              {occ.contract_ref ?? "tanpa no. kontrak"} · {paymentStatusLabel(occ.payment_status)}
            </div>
          </>
        ) : u.next_up ? (
          <div className="max-w-xs truncate text-ink-3" title={u.next_up.tenant}>{u.next_up.tenant}</div>
        ) : "—"}
      </td>
    </tr>
  );
}

function InstalmentRow({ i }: { i: DashboardInstalment }) {
  const late = i.days_until_due < 0;
  return (
    <tr className="border-b border-[#f0ecea] last:border-0">
      <td className="px-4 py-3">
        <span className={late ? "text-[#8c3a2c] font-medium" : "text-ink-2"}>{tanggal(i.due_date)}</span>
        <div className="text-xs text-ink-3">
          {late ? `lewat ${Math.abs(i.days_until_due)} hari` : `${i.days_until_due} hari lagi`}
        </div>
      </td>
      <td className="px-4 py-3 text-ink-2">{i.unit_name}</td>
      <td className="px-4 py-3 max-w-xs truncate" title={i.tenant}>
        {/* To the booking, where the instalment is marked paid. */}
        <Link href={`/site/booking/${i.reservation_id}`} className="text-brand-ink hover:underline">{i.tenant}</Link>
      </td>
      <td className="px-4 py-3 text-ink-3">{i.seq}</td>
      <td className="px-4 py-3 text-right tabular-nums text-ink font-medium">{rupiah(i.amount)}</td>
    </tr>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${className}`}>
      {children}
    </th>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "alert" }) {
  return (
    <div className={`min-w-0 bg-white border rounded-lg p-5 ${tone === "alert" ? "border-[#e2b3ab]" : "border-line-strong"}`}>
      <div className="text-xs uppercase tracking-wide text-ink-3">{label}</div>
      <div className={`text-2xl font-bold mt-1 tabular-nums break-words ${tone === "alert" ? "text-[#8c3a2c]" : "text-ink"}`}>
        {value}
      </div>
      {hint && <div className="text-xs text-ink-3 mt-1">{hint}</div>}
    </div>
  );
}

function Action({ text, tone }: { text: string; tone: "alert" | "warn" }) {
  return (
    <li className="px-5 py-3 flex items-start gap-3 text-sm">
      <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${tone === "alert" ? "bg-[#c2503c]" : "bg-[#d79a2b]"}`} />
      <span className="text-ink-2">{text}</span>
    </li>
  );
}

function Pill({ children, tone }: { children: React.ReactNode; tone: "free" | "busy" | "warn" | "muted" }) {
  const cls = {
    free:  "bg-success-soft text-success-ink border-success-line",
    busy:  "bg-[#eef2fb] text-[#2d4a86] border-[#b6c6e8]",
    warn:  "bg-[#fdf4e3] text-[#8a6416] border-[#e6d09a]",
    muted: "bg-[#efeae8] text-ink-3 border-line-strong",
  }[tone];
  return <span className={`inline-block text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${cls}`}>{children}</span>;
}
