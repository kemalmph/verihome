import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getSite, getUnitCosts } from "@/lib/actions/coworking-actions";
import { listVouchers, type VoucherRow } from "@/lib/actions/voucher-actions";
import { NewVoucherForm, VoucherStatusButton } from "./VoucherForms";
import { listPlans, type PlanRow } from "@/lib/actions/membership-actions";
import { listItems } from "@/lib/actions/reservation-detail-actions";
import { unitTypeLabel, pricePeriodLabel, membershipPer } from "@/lib/coworking/taxonomy";
import { NewPlanForm, PlanCard } from "../members/MemberForms";
import { PlanListingToggle } from "./PlanListingToggle";
import { NewItemForm } from "./CatalogForm";
import { listBundles, type BundleRow } from "@/lib/actions/bundle-actions";
import { NewBundleForm, BundleStatusButton, CostBreakdown } from "./BundleForms";
import { bundleCostLines } from "@/lib/coworking/bundle-cost";
import { getAmenityAssignments } from "@/lib/actions/amenity-actions";
import { SiteBanner } from "@/components/site/SiteBanner";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const KIND_LABEL: Record<string, string> = { consumable: "Konsumsi", service: "Jasa", merchandise: "Barang" };

/**
 * Back office › Prices: what this site sells and for how much, in one place
 * (1 Dec 2026) — unit rates, membership plans (moved here from the Member
 * page's Paket tab), the catalog of goods and services the front office
 * sells, and bundles (20261201235000) — one price for several of them,
 * optionally with a unit.
 *
 * Open to whoever keeps units or the catalog (site.units, site.catalog).
 * Unit rates are edited with the unit, on Facilities; plans and items here.
 */
export default async function PricesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, ["site.units", "site.catalog"]);
  const id = access.siteId;
  const can = (p: SitePermission) => hasSitePermission(access.perms, p);

  const [result, plans, items, bundles, vouchers, amen, costs, brand] = await Promise.all([
    getSite(id),
    can("site.catalog") || can("site.members.view") ? listPlans(id) : Promise.resolve([] as PlanRow[]),
    can("site.catalog") ? listItems(id) : Promise.resolve([]),
    can("site.catalog") ? listBundles(id) : Promise.resolve([] as BundleRow[]),
    can("site.catalog") ? listVouchers(id) : Promise.resolve([] as VoucherRow[]),
    can("site.catalog") ? getAmenityAssignments(id) : Promise.resolve(null),
    getUnitCosts(id),
    getSiteBrand(id),
  ]);
  const siteAmenities = amen ? amen.all.filter((a) => amen.site.includes(a.id)).map((a) => ({ id: a.id, label: a.label })) : [];
  if (!result) notFound();
  const { site, units } = result;
  const priced = units.filter((u) => u.status !== "inactive");
  const showCost = can("site.catalog");

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/prices`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Prices</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site.name} brand={brand} />

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-ink">Prices</h1>
          <p className="text-ink-2 mt-1">Harga sewa unit, paket membership, dan barang &amp; jasa di {site.name}.</p>
        </header>

        {/* ── unit rates ──────────────────────────────────────────────── */}
        <section id="unit" className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-10">
          <h2 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">
            Harga unit ({priced.length})
          </h2>
          {priced.length === 0 ? (
            <p className="p-8 text-center text-ink-3 text-sm">Belum ada unit.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-max">
                <thead className="text-left">
                  <tr className="border-b border-line">
                    <Th>Unit</Th><Th>Tipe</Th><Th className="text-right">Harga</Th>
                    <Th className="text-right">HPP</Th><Th className="text-right">Margin</Th>
                  </tr>
                </thead>
                <tbody>
                  {priced.map((u) => (
                    <tr key={u.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 font-medium text-ink">{u.name}</td>
                      <td className="px-4 py-3 text-ink-2">{unitTypeLabel(u.unit_type)}</td>
                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                        {u.price !== null && u.price !== undefined
                          ? <><span className="text-ink-2">{rupiah(Number(u.price))}</span><span className="text-ink-3 text-xs">{pricePeriodLabel(u.letting_mode)}</span></>
                          : <span className="text-red-700">belum ada harga</span>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-2 whitespace-nowrap">
                        {costs[u.id] ? rupiah(costs[u.id]) : <span className="text-ink-3">—</span>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                        <Margin price={u.price === null || u.price === undefined ? null : Number(u.price)} cost={costs[u.id] ?? 0} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="px-5 py-3 text-xs text-ink-3 border-t border-line">
            HPP per jam/hari/bulan per kursi, sama dengan dasar harganya; hanya untuk margin, tidak masuk buku besar.
            Harga dan HPP unit diubah bersama data unitnya di{" "}
            <Link href={`/site/${site.slug}/facilities`} className="text-brand-ink hover:underline">Units & Facilities</Link>.
          </p>
        </section>

        {/* ── membership plans ────────────────────────────────────────── */}
        <section id="paket" className="mb-10">
          <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">Paket membership ({plans.length})</h2>
          <PlansTab
            siteId={site.id}
            plans={plans}
            canEdit={can("site.catalog")}
            canListing={can("site.settings")}
            globalCatalog={access.actor.global.includes("site.catalog")}
          />
        </section>

        {/* ── goods & services ────────────────────────────────────────── */}
        {can("site.catalog") && (
          <section id="item">
            <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">Barang &amp; jasa ({items.length})</h2>
            <div className="mb-4"><NewItemForm siteId={site.id} /></div>
            <div className="bg-white border border-line rounded-2xl shadow-card overflow-hidden">
              {items.length === 0 ? (
                <p className="p-8 text-center text-ink-3 text-sm">Belum ada item. Air mineral, kopi, cetak, sewa proyektor.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-max">
                    <thead className="text-left">
                      <tr className="border-b border-line">
                        <Th>Item</Th><Th>Jenis</Th><Th>Satuan</Th>
                        {showCost && <Th className="text-right">HPP</Th>}<Th className="text-right">Harga jual</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((i) => (
                        <tr key={i.id} className="border-b border-line last:border-0">
                          <td className="px-4 py-3">
                            <div className="font-medium text-ink">{i.name}</div>
                            {i.notes && <div className="text-xs text-ink-3 max-w-md whitespace-normal">{i.notes}</div>}
                          </td>
                          <td className="px-4 py-3 text-ink-2">{KIND_LABEL[i.kind] ?? i.kind}</td>
                          <td className="px-4 py-3 text-ink-2">{i.unit}</td>
                          {showCost && <td className="px-4 py-3 text-right tabular-nums text-ink-2">{rupiah(i.cost_price)}</td>}
                          <td className="px-4 py-3 text-right tabular-nums text-ink">{rupiah(i.sell_price)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ── bundles ─────────────────────────────────────────────────── */}
        {can("site.catalog") && (
          <section id="bundling" className="mt-10">
            <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">Paket bundling ({bundles.length})</h2>
            <p className="text-sm text-ink-3 mb-4">
              Satu harga untuk beberapa barang/jasa, bisa sekaligus dengan sewa unit. Yang sudah terjual tidak berubah bila paket diubah atau dipensiunkan.
            </p>
            <div className="mb-4">
              <NewBundleForm
                siteId={site.id}
                items={items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, sell_price: i.sell_price, cost_price: i.cost_price }))}
                units={units.filter((u) => u.status === "available" && (u.letting_mode === "hourly" || u.letting_mode === "daily"))
                  .map((u) => ({ id: u.id, name: u.name, letting_mode: u.letting_mode, price: u.price === null ? null : Number(u.price), cost_price: costs[u.id] ?? 0 }))}
                amenities={siteAmenities}
              />
            </div>
            {bundles.length === 0 ? (
              <div className="bg-white border border-line rounded-2xl shadow-card p-8 text-center text-sm text-ink-3">
                Belum ada paket. Contoh: ruang rapat 3 jam + 5 cappuccino + snack.
              </div>
            ) : (
              <ul className="space-y-3">
                {bundles.map((b) => (
                  <li key={b.id} data-bundle={b.name}
                    className={`bg-white border border-line rounded-2xl shadow-card px-5 py-4 ${b.status === "retired" ? "opacity-70" : ""}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{b.name}</h3>
                          {b.status === "retired"
                            ? <span className="text-xs rounded-full bg-canvas text-ink-3 px-2.5 py-0.5 font-semibold">Tidak dijual</span>
                            : <span className="text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-0.5 font-semibold">Dijual</span>}
                          <span className="text-xs rounded-full bg-cream text-ink-2 px-2.5 py-0.5">{b.units.length > 0 ? (b.units.length > 1 ? `Booking ${b.units.length} unit` : "Booking") : "Penjualan lepas"}</span>
                        </div>
                        <div className="mt-1 text-xl font-extrabold tracking-[-0.03em] tabular-nums text-ink whitespace-nowrap">
                          {rupiah(b.price)}
                          {b.normal_price !== null && b.normal_price > b.price && (
                            <span className="ml-2 text-sm font-semibold text-ink-3 line-through">{rupiah(b.normal_price)}</span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-3" data-bundle-margin>
                          HPP {rupiah(b.cost)} · margin <Margin price={b.price} cost={b.cost} />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                          {b.units.map((u) => (
                            <span key={u.unit_id} className="rounded-full bg-brand-soft text-brand-ink px-2.5 py-1 font-semibold">
                              {u.name} · {u.qty.toLocaleString("id-ID")} {u.letting_mode === "hourly" ? "jam" : "hari"}
                            </span>
                          ))}
                          {b.components.map((c) => (
                            <span key={c.item_id} className="rounded-full bg-cream border border-line px-2.5 py-1 text-ink-2">
                              {c.qty.toLocaleString("id-ID")}× {c.name}
                            </span>
                          ))}
                          {b.amenities.map((a) => (
                            <span key={a.amenity_id} className="rounded-full bg-cream border border-line px-2.5 py-1 text-ink-2 inline-flex items-center gap-1">
                              {a.icon && <span aria-hidden className="material-symbols-outlined text-sm">{a.icon}</span>}{a.label}
                            </span>
                          ))}
                        </div>
                        {b.notes && <p className="mt-2 text-sm text-ink-3">{b.notes}</p>}
                        <details className="mt-3" data-bundle-hpp>
                          <summary className="cursor-pointer text-xs font-semibold text-ink-2">Rincian HPP</summary>
                          <div className="mt-2">
                            <CostBreakdown price={b.price} lines={bundleCostLines({
                              units: b.units.map((u) => ({ name: u.name, letting_mode: u.letting_mode, qty: u.qty, cost_price: u.cost_price })),
                              items: b.components.map((c) => ({ name: c.name, unit: c.unit, qty: c.qty, cost_price: c.cost_price })),
                              amenities: b.amenities.filter((a) => a.cost > 0).map((a) => ({ label: a.label, cost: a.cost })),
                              extras: b.extra_costs,
                            })} />
                          </div>
                        </details>
                      </div>
                      <BundleStatusButton bundleId={b.id} status={b.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* ── vouchers (20261205090000) ───────────────────────────────── */}
        {can("site.catalog") && (
          <section id="voucher" className="mt-10">
            <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-1">Voucher ({vouchers.length})</h2>
            <p className="text-sm text-ink-3 mb-4">
              Kode potongan untuk booking, penjualan lepas, dan membership. Diskon member dari paket membership berlaku otomatis dan tidak perlu voucher.
            </p>
            <div className="mb-4"><NewVoucherForm siteId={site.id} /></div>
            <VoucherList vouchers={vouchers} />
          </section>
        )}
      </main>
    </div>
  );
}

/** Price less cost, and its share of the price. */
function Margin({ price, cost }: { price: number | null; cost: number }) {
  if (price === null) return <span className="text-ink-3">—</span>;
  const m = price - cost;
  return (
    <span className={m < 0 ? "text-red-700" : "text-success-ink"}>
      {rupiah(m)}{price > 0 && <span className="text-ink-3"> ({Math.round((m / price) * 100)}%)</span>}
    </span>
  );
}

const rupiahOrPct = (v: VoucherRow) => (v.kind === "percent" ? `${v.value.toLocaleString("id-ID")}%` : rupiah(v.value));

function VoucherList({ vouchers }: { vouchers: VoucherRow[] }) {
  if (vouchers.length === 0) {
    return (
      <div className="bg-white border border-line rounded-2xl shadow-card p-8 text-center text-sm text-ink-3">
        Belum ada voucher. Contoh: HEMAT20 — 20% untuk booking, maksimal Rp100.000.
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {vouchers.map((v) => {
        const scope = [v.applies_bookings && "booking", v.applies_sales && "penjualan lepas", v.applies_memberships && "membership"].filter(Boolean).join(", ");
        const window = v.valid_from || v.valid_until
          ? `${v.valid_from ?? "…"} s/d ${v.valid_until ?? "…"}` : "tanpa batas waktu";
        return (
          <li key={v.id} data-voucher={v.code}
            className={`bg-white border border-line rounded-2xl shadow-card px-5 py-4 ${v.status === "retired" ? "opacity-70" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[17px] font-bold tracking-[-0.02em] text-ink font-mono">{v.code}</h3>
                  {v.status === "retired"
                    ? <span className="text-xs rounded-full bg-canvas text-ink-3 px-2.5 py-0.5 font-semibold">Nonaktif</span>
                    : <span className="text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-0.5 font-semibold">Aktif</span>}
                  {v.name && <span className="text-sm text-ink-2">{v.name}</span>}
                </div>
                <div className="mt-1 text-xl font-extrabold tracking-[-0.03em] tabular-nums text-ink">
                  {rupiahOrPct(v)}
                  {v.max_discount !== null && <span className="text-sm font-semibold text-ink-3"> maks. {rupiah(v.max_discount)}</span>}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  {[scope, window, v.min_spend > 0 ? `min. ${rupiah(v.min_spend)}` : null,
                    `dipakai ${v.uses}${v.max_uses !== null ? ` dari ${v.max_uses}` : "×"}`]
                    .filter(Boolean).map((t) => (
                      <span key={t as string} className="rounded-full bg-cream border border-line px-2.5 py-1 text-ink-2">{t}</span>
                    ))}
                </div>
                {v.notes && <p className="mt-2 text-sm text-ink-3">{v.notes}</p>}
              </div>
              <VoucherStatusButton voucherId={v.id} status={v.status} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Th({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <th className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${className}`}>{children}</th>;
}

function PlansTab({ siteId, plans, canEdit, canListing, globalCatalog }: {
  siteId: string; plans: PlanRow[]; canEdit: boolean; canListing: boolean; globalCatalog: boolean;
}) {
  const ordered = [...plans].sort((a, b) =>
    (a.status === b.status ? 0 : a.status === "active" ? -1 : 1) || a.price - b.price);
  return (
    <>
      {canEdit && (
        <div className="mb-6">
          {/* A plan for every site is a global decision (createPlan enforces it). */}
          <NewPlanForm siteId={siteId} allowAllSites={globalCatalog} />
        </div>
      )}

      {ordered.length === 0 ? (
        <div className="bg-white border border-line rounded-2xl shadow-card p-10 text-center text-sm text-ink-3">
          Belum ada paket. Paket Virtual Office 1/2/3 cocok dimasukkan di sini.
        </div>
      ) : (
        <ul className="space-y-3">
          {ordered.map((p) => {
            // A plan sold at every site is changed only by someone whose
            // catalog permission is global (updatePlan enforces it).
            const editable = canEdit && (p.site_id !== null || globalCatalog);
            return (
              <li key={p.id} data-plan={p.name}
                className={`bg-white border border-line rounded-2xl shadow-card px-5 py-4 ${p.status === "retired" ? "opacity-70" : ""}`}>
                <PlanCard siteId={siteId} plan={p} editable={editable}>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{p.name}</h3>
                      {p.status === "retired"
                        ? <span className="text-xs rounded-full bg-canvas text-ink-3 px-2.5 py-0.5 font-semibold">Tidak dijual</span>
                        : <span className="text-xs rounded-full bg-success-soft text-success-ink px-2.5 py-0.5 font-semibold">Dijual</span>}
                      <span className="text-xs rounded-full bg-cream text-ink-2 px-2.5 py-0.5">
                        {p.site_id === null ? "Semua site" : "Site ini"}
                      </span>
                    </div>
                    <div className="mt-1 text-xl font-extrabold tracking-[-0.03em] tabular-nums text-ink whitespace-nowrap">
                      {rupiah(p.price)}
                      <span className="text-sm font-semibold text-ink-3"> / {membershipPer(p.period)}</span>
                    </div>
                    {canEdit && (
                      <div className="mt-0.5 text-xs text-ink-3" data-plan-margin>
                        HPP {rupiah(p.cost_price)} · margin <Margin price={p.price} cost={p.cost_price} />
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      {[
                        p.day_passes_per_month ? `${p.day_passes_per_month} day pass/bln` : null,
                        p.meeting_room_hours_per_month ? `${p.meeting_room_hours_per_month} jam rapat/bln` : null,
                        p.discount_pct ? `diskon ${p.discount_pct}%` : null,
                        // 20261223090000: hot desk included = every day, unless a day-pass number caps it.
                        p.hot_desk_included
                          ? (p.period === "daily" || p.period === "weekly" || !p.day_passes_per_month ? "hot desk tiap hari berlaku" : "hot desk")
                          : null,
                        p.mail_handling ? "terima surat" : null,
                        p.address_use ? "alamat perusahaan" : null,
                      ].filter(Boolean).map((t) => (
                        <span key={t} className="rounded-full bg-cream border border-line px-2.5 py-1 text-ink-2">{t}</span>
                      ))}
                    </div>
                    {p.notes && <p className="mt-2 text-sm text-ink-3">{p.notes}</p>}
                    {/* Tahap 1: a plan of this site only; site.settings, like the site's own listing. */}
                    {canListing && p.site_id !== null
                      ? <PlanListingToggle planId={p.id} name={p.name} listed={p.listed_publicly} />
                      : p.listed_publicly && <p className="mt-2 text-xs font-semibold text-brand-ink">Tayang di marketplace</p>}
                </PlanCard>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

