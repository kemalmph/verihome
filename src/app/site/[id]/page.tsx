import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getSiteDashboard } from "@/lib/actions/coworking-dashboard";
import { listSitePhotos } from "@/lib/actions/site-photo-actions";
import { SITE_PAGES } from "@/lib/nav/menu";
import { unitTypeLabel, paymentStatusLabel } from "@/lib/coworking/taxonomy";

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

const tglPendek = (ymd: string) =>
  new Date(`${ymd}T00:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
const waktu = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
  });

/**
 * The site's own page: its dashboard. Panels and short facts, and a way into
 * every other part of the site (owner's order, 1 Dec 2026). The detail lives
 * on those pages — payment schedules on Finance, unit editing on Facilities.
 */
export default async function SiteDashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, "site.view");
  const id = access.siteId;
  // The other pages of this site, as shortcuts: the sidebar's list, filtered
  // by the same permissions.
  const shortcuts = SITE_PAGES.filter((p) => p.path !== "" && hasSitePermission(access.perms, p.requires));

  const [d, photos] = await Promise.all([getSiteDashboard(id), listSitePhotos(id)]);
  if (!d) notFound();

  // instalments: null without site.billing. committed_monthly: null without
  // site.revenue (global finance only, §20.7). Tiles are drawn only for what
  // the viewer was given.
  const { site, units, totals, instalments, ending_soon, members, week_bookings, week } = d;

  // Units by type: how many, and how many are free right now.
  const typeMap = new Map<string, { type: string; total: number; available: number }>();
  for (const u of units) {
    const t = typeMap.get(u.unit_type) ?? { type: u.unit_type, total: 0, available: 0 };
    t.total += 1;
    if (u.status === "available" && !u.occupied_by) t.available += 1;
    typeMap.set(u.unit_type, t);
  }
  const types = [...typeMap.values()].sort((a, b) => unitTypeLabel(a.type).localeCompare(unitTypeLabel(b.type), "id"));
  const overdue = instalments?.overdue ?? [];

  // Occupancy by area, not by unit count. Twelve empty cupboards and one let
  // hall is not "92% vacant" in any sense an operator cares about, and these
  // units are let by the square metre.
  const occPct = totals.sqm_total > 0 ? Math.round((totals.sqm_occupied / totals.sqm_total) * 100) : 0;

  // Images still to add, offered only to who can add them (site.settings).
  const canPhotos = hasSitePermission(access.perms, "site.settings");
  const missing = [
    !photos.header && "foto header",
    !photos.logo && "logo",
    !photos.hero && "foto utama",
  ].filter(Boolean) as string[];

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">{site.name}</span>
        </nav>

        {/*
          Cover (owner, 7 Dec 2026): the site's header photo as a banner, its
          logo over the banner's edge beside the name, and the hero picture
          (e.g. the exterior) next to the numbers. All three are set in Back
          office → Foto & Denah; each has a quiet stand-in when it is missing.
        */}
        <section className="mb-8" data-site-cover>
          <div className="relative h-40 sm:h-52 md:h-64 rounded-3xl overflow-hidden border border-line bg-gradient-to-br from-brand-soft via-cream to-cream-2">
            {photos.header ? (
              // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
              <img src={`/api/site/${id}/photo?brand=header&v=${photos.header}`} alt={`Foto ${site.name}`}
                className="absolute inset-0 w-full h-full object-cover" data-site-header />
            ) : (
              <span aria-hidden className="material-symbols-outlined absolute right-6 bottom-2 text-[140px] leading-none text-brand-light/60 select-none">
                apartment
              </span>
            )}
            {photos.header && <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink/35 via-transparent to-transparent" />}
            {canPhotos && missing.length > 0 && (
              <Link href={`/site/${site.slug}/photos`}
                className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 shadow-sm px-3 py-1.5 text-xs font-semibold text-ink-2 hover:text-ink">
                <span aria-hidden className="material-symbols-outlined text-sm text-brand">add_photo_alternate</span>
                Tambah {missing.join(", ")}
              </Link>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-5 px-4 sm:px-6 -mt-10 sm:-mt-12 relative">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white border-4 border-white shadow-lift overflow-hidden shrink-0 flex items-center justify-center">
              {photos.logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                <img src={`/api/site/${id}/photo?brand=logo&v=${photos.logo}`} alt={`Logo ${site.name}`}
                  className="w-full h-full object-contain" data-site-logo />
              ) : (
                <span aria-hidden className="w-full h-full rounded-[20px] bg-brand text-white text-3xl font-extrabold tracking-[-0.04em] flex items-center justify-center">
                  {initials(site.name)}
                </span>
              )}
            </div>
            <div className="min-w-0 pb-1">
              <h1 className="text-[28px] md:text-[36px] leading-[1.05] font-extrabold tracking-[-0.04em] text-ink break-words">{site.name}</h1>
              {site.address && (
                <p className="text-sm text-ink-2 mt-1 flex items-start gap-1">
                  <span aria-hidden className="material-symbols-outlined text-base text-brand">location_on</span>
                  <span className="min-w-0">{site.address}</span>
                </p>
              )}
            </div>
          </div>
        </section>

        {/* ── hero + the numbers ──────────────────────────────────────── */}
        <div className={`mb-8 grid gap-6 ${photos.hero ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-stretch" : ""}`}>
          {photos.hero && (
            <figure className="relative min-w-0 rounded-3xl overflow-hidden border border-line shadow-card bg-canvas aspect-[16/10] lg:aspect-auto lg:min-h-[320px]">
              {/* The site's hero picture (e.g. the exterior). */}
              {/* eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route */}
              <img src={`/api/site/${id}/photo?brand=hero&v=${photos.hero}`} alt={`Foto utama ${site.name}`}
                className="absolute inset-0 w-full h-full object-cover" data-site-hero />
              <figcaption className="absolute left-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white/95 shadow-sm px-3 py-1.5 text-xs font-semibold text-ink-2">
                <span aria-hidden className="material-symbols-outlined text-sm text-brand">photo_camera</span>
                Foto utama
              </figcaption>
            </figure>
          )}
          <div className={`grid gap-4 content-start ${photos.hero ? "grid-cols-2 xl:grid-cols-3" : "grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"}`}>
            <Stat
              label="Keterisian"
              value={`${occPct}%`}
              hint={`${totals.sqm_occupied.toFixed(1)} dari ${totals.sqm_total.toFixed(1)} m²`}
            />
            <Stat label="Terisi" value={`${totals.occupied} unit`} hint={`${totals.vacant} kosong`} />
            <Stat label="Member aktif" value={`${members.active}`} hint={`${members.inactive} nonaktif`} />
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
        </div>

        {/* ── shortcuts ───────────────────────────────────────────────── */}
        {shortcuts.length > 0 && (
          <nav aria-label="Fitur site" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mb-8">
            {shortcuts.map((p) => (
              <Link
                key={p.path}
                href={`/site/${site.slug}${p.path}`}
                className="min-w-0 flex items-center gap-3 bg-white border border-line rounded-2xl shadow-card px-4 py-3 hover:-translate-y-0.5 hover:shadow-lift transition"
              >
                <span aria-hidden className="material-symbols-outlined text-brand text-xl">{p.icon}</span>
                <span className="text-sm font-semibold text-ink truncate">{p.label}</span>
              </Link>
            ))}
          </nav>
        )}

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

        {/* ── unit types ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden min-w-0">
            <h2 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">
              Tipe unit ({units.length} unit)
            </h2>
            {types.length === 0 ? (
              <p className="p-8 text-center text-ink-3 text-sm">Belum ada unit di site ini.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left">
                  <tr className="border-b border-line">
                    <Th>Tipe</Th><Th className="text-right">Jumlah</Th><Th className="text-right">Tersedia</Th>
                  </tr>
                </thead>
                <tbody>
                  {types.map((t) => (
                    <tr key={t.type} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 font-medium text-ink">{unitTypeLabel(t.type)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-2">{t.total}</td>
                      <td className={`px-4 py-3 text-right tabular-nums font-semibold ${t.available > 0 ? "text-success-ink" : "text-ink-3"}`}>
                        {t.available}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="px-5 py-3 border-t border-line text-xs text-ink-3">
              Tersedia: unit aktif yang tidak sedang terisi saat ini. Detail unit ada di{" "}
              <Link href={`/site/${site.slug}/facilities`} className="text-brand-ink hover:underline">Facilities</Link>.
            </p>
          </section>

          {/* ── this week's bookings ──────────────────────────────────── */}
          <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden min-w-0">
            <h2 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">
              Booking minggu ini ({week_bookings.length})
              <span className="font-normal text-ink-3"> · {tglPendek(week.from)} – {tglPendek(week.to)}</span>
            </h2>
            {week_bookings.length === 0 ? (
              <p className="p-8 text-center text-ink-3 text-sm">Belum ada booking minggu ini.</p>
            ) : (
              <ul className="divide-y divide-line max-h-96 overflow-y-auto">
                {week_bookings.map((b) => (
                  <li key={b.id} className="px-5 py-3 text-sm flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/site/booking/${b.code}`} className="font-medium text-brand-ink hover:underline truncate block" title={b.tenant}>
                        {b.tenant}
                      </Link>
                      <div className="text-xs text-ink-3">{b.unit_name} · {waktu(b.starts_at)}</div>
                    </div>
                    <Pill tone={b.payment_status === "paid" ? "free" : "warn"}>{paymentStatusLabel(b.payment_status)}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {instalments && (
          <p className="text-sm text-ink-3">
            Jadwal termin, membership dan booking yang belum lunas ada di{" "}
            <Link href={`/site/${site.slug}/finance`} className="text-brand-ink hover:underline">Finance</Link>.
          </p>
        )}
      </main>
    </div>
  );
}

/** Two letters for a site without a logo: "Co&co Bandung" → "CB". */
function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : words[0]?.[1] ?? "")).toUpperCase() || "·";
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
