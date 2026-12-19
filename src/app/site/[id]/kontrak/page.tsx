import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";
import { contractFormOptions, listSiteContracts, type ContractState } from "@/lib/actions/contract-actions";
import { paymentStatusLabel } from "@/lib/coworking/taxonomy";
import { createAdminClient } from "@/lib/supabase/admin";
import { SiteBanner } from "@/components/site/SiteBanner";
import { NewContractForm } from "./ContractForms";
import { inquiryPrefill } from "@/lib/actions/inquiry-actions";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${ymd}T00:00:00Z`));

const STATE_LABEL: Record<ContractState, string> = {
  running: "Berjalan", draft: "Draft", upcoming: "Akan mulai", ended: "Selesai", cancelled: "Batal",
};
const FILTERS = [
  { v: "aktif", label: "Aktif" },
  { v: "segera", label: "Berakhir ≤ 30 hari" },
  { v: "selesai", label: "Selesai & batal" },
  { v: "semua", label: "Semua" },
] as const;

/**
 * Kontrak (owner, 7 Dec 2026): the site's monthly and lease contracts — a
 * room at a kos or coliving, a private office or a dedicated desk at a
 * coworking. Listed with what is still owed; made here (create_unit_contract);
 * each opens on the reservation page, where payments, instalments, items,
 * utilities and documents are, and where a contract without an account gets
 * one ("Tautkan akun").
 *
 * Seeing the list needs site.reservations.view; making one needs
 * site.reservations (and site.members to create the tenant's account).
 */
export default async function ContractsPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ f?: string; baru?: string; member?: string; permintaan?: string }>;
}) {
  const { id: param } = await params;
  const sp = await searchParams;
  const access = await requireSitePage(param, "site.reservations.view");
  const canCreate = hasSitePermission(access.perms, "site.reservations");
  const [{ data: site }, brand, contracts, options, fromInquiry] = await Promise.all([
    createAdminClient().from("sites").select("id, name, slug").eq("id", access.siteId).maybeSingle(),
    getSiteBrand(access.siteId),
    listSiteContracts(access.siteId),
    canCreate ? contractFormOptions(access.siteId) : Promise.resolve(null),
    canCreate ? inquiryPrefill(access.siteId, sp.permintaan) : Promise.resolve(null),
  ]);
  if (!site) notFound();

  const filter = FILTERS.some((f) => f.v === sp.f) ? sp.f! : "aktif";
  const live = (s: ContractState) => s === "running" || s === "draft" || s === "upcoming";
  const shown = contracts.filter((c) =>
    filter === "semua" ? true
    : filter === "selesai" ? !live(c.state)
    : filter === "segera" ? c.state === "running" && c.days_left <= 30
    : live(c.state));

  const running = contracts.filter((c) => c.state === "running");
  const endingSoon = running.filter((c) => c.days_left <= 30).length;
  const overdue = contracts.filter((c) => live(c.state) && c.overdue_count > 0).length;
  const unlinked = contracts.filter((c) => live(c.state) && !c.account).length;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={`/site/${site.slug}/kontrak`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12 max-w-[1200px]">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={`/site/${site.slug}`} className="hover:underline">{site.name}</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">Contracts</span>
        </nav>

        <SiteBanner siteId={access.siteId} name={site.name} brand={brand} />

        <header className="mb-6">
          <h1 className="text-3xl font-bold text-ink">Contracts</h1>
          <p className="text-ink-2 mt-1">
            Sewa bulanan dan kontrak: kamar, ruang kantor, meja tetap. Pembayaran dan termin dicatat di halaman tiap kontrak.
          </p>
        </header>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <Stat label="Berjalan" value={running.length} />
          <Stat label="Berakhir ≤ 30 hari" value={endingSoon} tone={endingSoon ? "warn" : undefined} />
          <Stat label="Termin lewat tempo" value={overdue} tone={overdue ? "bad" : undefined} sub="kontrak" />
          <Stat label="Belum tertaut akun" value={unlinked} tone={unlinked ? "warn" : undefined} sub="kontrak aktif" />
        </div>

        {canCreate && options && (
          <div className="mb-8" id="baru">
            <NewContractForm siteId={site.id} siteSlug={site.slug} options={options}
              defaultOpen={sp.baru === "1" || !!fromInquiry} defaultMember={sp.member ?? ""}
              inquiryId={fromInquiry?.id} prefill={fromInquiry?.guest}
              defaultUnit={fromInquiry?.unit_id ?? ""} defaultStarts={fromInquiry?.preferred_date ?? ""} />
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-4" role="tablist">
          {FILTERS.map((f) => (
            <Link key={f.v} href={`/site/${site.slug}/kontrak?f=${f.v}`} role="tab" aria-selected={filter === f.v}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold border ${filter === f.v ? "bg-ink text-white border-ink" : "bg-white text-ink-2 border-line-strong hover:bg-canvas"}`}>
              {f.label}
            </Link>
          ))}
        </div>

        {shown.length === 0 ? (
          <p className="text-sm text-ink-3 bg-white border border-line rounded-2xl p-6">Tidak ada kontrak di sini.</p>
        ) : (
          <div className="bg-white border border-line rounded-2xl shadow-card overflow-x-auto">
            <table className="w-full text-sm" data-contract-table>
              <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-ink-3">
                <tr>
                  <th className="px-4 py-3">Penyewa</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3 text-right">Nilai</th>
                  <th className="px-4 py-3">Tagihan</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className="border-t border-line align-top" data-contract-row={c.code}>
                    <td className="px-4 py-3 min-w-[180px]">
                      <Link href={`/site/booking/${c.code}`} className="font-semibold text-brand-ink hover:underline">{c.tenant}</Link>
                      <div className="text-xs text-ink-3">
                        {c.contract_ref ?? c.code}
                        {c.account
                          ? <> · <span className="text-success-ink">akun {c.account.email ?? c.account.name}</span></>
                          : <> · <span className="text-amber-800" data-unlinked>belum tertaut akun</span></>}
                      </div>
                    </td>
                    <td className="px-4 py-3">{c.unit_name}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {tgl(c.starts_on)} – {tgl(c.ends_on)}
                      {c.state === "running" && (
                        <div className={`text-xs ${c.days_left <= 30 ? "text-amber-800" : "text-ink-3"}`}>sisa {c.days_left} hari</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                      {rupiah(c.total_price)}
                      <div className="text-xs text-ink-3">{rupiah(c.monthly_rate)}/bln</div>
                    </td>
                    <td className="px-4 py-3">
                      {c.due_count > 0 ? (
                        <span className={c.overdue_count ? "text-red-700" : "text-ink-2"}>
                          {rupiah(c.due_total)} · {c.due_count} termin{c.overdue_count ? ` (${c.overdue_count} lewat tempo)` : ""}
                        </span>
                      ) : (
                        <span className="text-ink-3">{paymentStatusLabel(c.payment_status)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        c.state === "running" ? "bg-success-soft text-success-ink"
                        : c.state === "draft" || c.state === "upcoming" ? "bg-brand-soft text-brand-ink"
                        : "bg-canvas text-ink-3"}`}>
                        {STATE_LABEL[c.state]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: number; sub?: string; tone?: "warn" | "bad" }) {
  const colour = tone === "bad" ? "text-red-700" : tone === "warn" ? "text-amber-800" : "text-ink";
  return (
    <div className="bg-white border border-line rounded-2xl p-5 shadow-card">
      <div className="text-xs uppercase tracking-wide text-ink-3">{label}</div>
      <div className={`text-2xl font-bold mt-1 tabular-nums ${colour}`}>{value}</div>
      {sub && <div className="text-xs text-ink-3 mt-1">{sub}</div>}
    </div>
  );
}
