import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission, type SitePermission } from "@/lib/auth/site-permissions";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { getSite } from "@/lib/actions/coworking-actions";
import { listPlans, type PlanRow } from "@/lib/actions/membership-actions";
import { listItems } from "@/lib/actions/reservation-detail-actions";
import { unitTypeLabel, pricePeriodLabel } from "@/lib/coworking/taxonomy";
import { NewPlanForm, PlanCard } from "../members/MemberForms";
import { NewItemForm } from "./CatalogForm";
import { listBundles, type BundleRow } from "@/lib/actions/bundle-actions";
import { NewBundleForm, BundleStatusButton } from "./BundleForms";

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

  const [result, plans, items] = await Promise.all([
    getSite(id),
    can("site.catalog") || can("site.members.view") ? listPlans(id) : Promise.resolve([] as PlanRow[]),
    can("site.catalog") ? listItems(id) : Promise.resolve([]),
  ]);
  const bundles: BundleRow[] = can("site.catalog") ? await listBundles(id) : [];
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="px-5 py-3 text-xs text-ink-3 border-t border-line">
            Harga unit diubah bersama data unitnya di{" "}
            <Link href={`/site/${site.slug}/facilities`} className="text-brand-ink hover:underline">Facilities</Link>.
          </p>
        </section>

        {/* ── membership plans ────────────────────────────────────────── */}
        <section id="paket" className="mb-10">
          <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink mb-4">Paket membership ({plans.length})</h2>
          <PlansTab
            siteId={site.id}
            plans={plans}
            canEdit={can("site.catalog")}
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
                items={items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, sell_price: i.sell_price }))}
                units={units.filter((u) => u.status === "available" && (u.letting_mode === "hourly" || u.letting_mode === "daily"))
                  .map((u) => ({ id: u.id, name: u.name, letting_mode: u.letting_mode, price: u.price === null ? null : Number(u.price) }))}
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
                          <span className="text-xs rounded-full bg-cream text-ink-2 px-2.5 py-0.5">{b.unit ? "Booking" : "Penjualan lepas"}</span>
                        </div>
                        <div className="mt-1 text-xl font-extrabold tracking-[-0.03em] tabular-nums text-ink whitespace-nowrap">
                          {rupiah(b.price)}
                          {b.normal_price !== null && b.normal_price > b.price && (
                            <span className="ml-2 text-sm font-semibold text-ink-3 line-through">{rupiah(b.normal_price)}</span>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                          {b.unit && (
                            <span className="rounded-full bg-brand-soft text-brand-ink px-2.5 py-1 font-semibold">
                              {b.unit.name} · {b.unit_qty?.toLocaleString("id-ID")} {b.unit.letting_mode === "hourly" ? "jam" : "hari"}
                            </span>
                          )}
                          {b.components.map((c) => (
                            <span key={c.item_id} className="rounded-full bg-cream border border-line px-2.5 py-1 text-ink-2">
                              {c.qty.toLocaleString("id-ID")}× {c.name}
                            </span>
                          ))}
                        </div>
                        {b.notes && <p className="mt-2 text-sm text-ink-3">{b.notes}</p>}
                      </div>
                      <BundleStatusButton bundleId={b.id} status={b.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function Th({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <th className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${className}`}>{children}</th>;
}

function PlansTab({ siteId, plans, canEdit, globalCatalog }: {
  siteId: string; plans: PlanRow[]; canEdit: boolean; globalCatalog: boolean;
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
                      <span className="text-sm font-semibold text-ink-3"> / {p.period === "yearly" ? "tahun" : "bulan"}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      {[
                        p.day_passes_per_month ? `${p.day_passes_per_month} day pass/bln` : null,
                        p.meeting_room_hours_per_month ? `${p.meeting_room_hours_per_month} jam rapat/bln` : null,
                        p.discount_pct ? `diskon ${p.discount_pct}%` : null,
                        p.hot_desk_included ? "hot desk" : null,
                        p.mail_handling ? "terima surat" : null,
                        p.address_use ? "alamat perusahaan" : null,
                      ].filter(Boolean).map((t) => (
                        <span key={t} className="rounded-full bg-cream border border-line px-2.5 py-1 text-ink-2">{t}</span>
                      ))}
                    </div>
                    {p.notes && <p className="mt-2 text-sm text-ink-3">{p.notes}</p>}
                </PlanCard>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

