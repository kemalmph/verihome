import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFolio, type FolioHolder } from "@/lib/actions/folio-actions";
import { getSitePaymentChannels } from "@/lib/actions/payment-channel-actions";
import { FolioPaymentForm, CreditLimitForm, AdjustChargeForm } from "../FolioForms";
import { SiteBanner } from "@/components/site/SiteBanner";
import { getSiteBrand } from "@/lib/actions/site-photo-actions";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso).toLocaleDateString("id-ID", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta",
  });

const STATUS: Record<string, [string, string]> = {
  pending: ["Tertunda — belum dipakai", "bg-canvas text-ink-3"],
  open: ["Terutang", "bg-amber-50 text-amber-900 border border-amber-200"],
  paid: ["Lunas", "bg-success-soft text-success-ink"],
  void: ["Batal", "bg-canvas text-ink-3"],
};

/**
 * One folio — a member's or a group's running account (20261202090000).
 * The desk (site.members) sees it; finance (site.billing) also takes the
 * payment and sets the credit limit. The holder is m-<id> or g-<id>.
 */
export default async function FolioPage({ params }: { params: Promise<{ id: string; holder: string }> }) {
  const { id: param, holder: raw } = await params;
  const access = await requireSitePage(param, ["site.billing", "site.members"]);
  const m = raw.match(/^([mg])-([0-9a-f-]{36})$/);
  if (!m) notFound();
  const holder: FolioHolder = { kind: m[1] === "m" ? "member" : "group", id: m[2] };
  const folio = await getFolio(access.siteId, holder).catch(() => null);
  if (!folio) notFound();
  const canPay = hasSitePermission(access.perms, "site.billing");

  const { data: site } = await createAdminClient().from("sites").select("name, slug").eq("id", access.siteId).single();
  const base = `/site/${site!.slug}`;
  const profile = holder.kind === "member" ? `${base}/members/${holder.id}` : `${base}/members/grup/${holder.id}`;
  const used = folio.owed + folio.pending;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref={canPay ? `${base}/finance` : `${base}/members`} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <nav className="text-sm text-ink-3 mb-4">
          <Link href="/site" className="hover:underline">Site</Link>
          <span className="mx-2">/</span>
          <Link href={base} className="hover:underline">{site!.name}</Link>
          <span className="mx-2">/</span>
          <Link href={`${base}/folio`} className="hover:underline">Folio</Link>
          <span className="mx-2">/</span>
          <span className="text-ink-2">{folio.name}</span>
        </nav>

        {/* The site's header photo with its logo centred; this page's own title below (owner, 6 Dec 2026). */}
        <SiteBanner siteId={access.siteId} name={site!.name} brand={await getSiteBrand(access.siteId)} />

        <header className="mb-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-brand-ink">
            {holder.kind === "member" ? "Folio member" : "Folio perusahaan"}
          </p>
          <h1 className="text-3xl font-bold text-ink">{folio.name}</h1>
          <p className="text-ink-2 mt-1">
            {folio.sub && <>{holder.kind === "member" ? "Team: " : "Tagihan: "}{folio.sub} · </>}
            <Link href={profile} className="text-brand-ink hover:underline">{holder.kind === "member" ? "Profil member" : "Halaman team"}</Link>
            {" · "}
            <Link href={`${base}/folio/${raw}/tagihan`} className="text-brand-ink hover:underline" data-statement-link>Cetak tagihan</Link>
          </p>
        </header>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          <Stat label="Terutang" value={rupiah(folio.owed)} hint="Sudah dipakai, belum dibayar" tone={folio.owed > 0 ? "warn" : undefined} />
          <Stat label="Tertunda" value={rupiah(folio.pending)} hint="Booking belum dipakai" />
          <Stat label="Batas kredit" value={folio.credit_limit === null ? "Tanpa batas" : rupiah(folio.credit_limit)}
            hint={folio.credit_limit === null ? undefined : `Sisa ${rupiah(Math.max(0, folio.credit_limit - used))}`}
            tone={folio.credit_limit !== null && used > folio.credit_limit ? "bad" : undefined} />
        </div>

        {canPay && (
          <section className="bg-white border border-line rounded-2xl shadow-card p-5 mb-8 space-y-5">
            <div>
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink mb-1">Terima pembayaran</h2>
              <p className="text-sm text-ink-3 mb-3">Dibagikan ke tagihan terutang yang paling lama lebih dulu. Bisa sebagian.</p>
              <FolioPaymentForm siteId={access.siteId} kind={holder.kind} id={holder.id} owed={folio.owed}
                channels={await getSitePaymentChannels(access.siteId)} />
            </div>
            <div className="border-t border-line pt-4">
              <CreditLimitForm siteId={access.siteId} kind={holder.kind} id={holder.id} limit={folio.credit_limit} />
            </div>
          </section>
        )}

        <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden mb-8">
          <h2 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">Tagihan ({folio.charges.length})</h2>
          {folio.charges.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-3">Belum ada tagihan di folio ini.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead className="text-left">
                  <tr className="border-b border-line">
                    {["Tanggal", "Tagihan", "Status", "Jumlah", "Dibayar", "Koreksi", "Refund"].map((h, i) => (
                      <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-3 ${i >= 3 ? "text-right" : ""}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {folio.charges.map((c) => (
                    <tr key={c.id} className="border-b border-line last:border-0" data-charge={c.booking_code ?? c.sale_code ?? c.id}>
                      <td className="px-4 py-3 text-ink-2 whitespace-nowrap">{tgl(c.posted_at ?? c.created_at)}</td>
                      <td className="px-4 py-3">
                        {c.booking_code
                          ? <Link href={`/site/booking/${c.booking_code}`} className="text-brand-ink hover:underline">{c.description}</Link>
                          : <span className="text-ink">{c.description}</span>}
                        {c.detail && <div className="text-xs text-ink-3">{c.detail}</div>}
                        {c.adjustments.map((a) => (
                          <div key={a.id} className="text-xs text-ink-3">
                            {a.kind === "correction" ? "Koreksi" : "Refund"} {rupiah(a.amount)} · {tgl(a.created_at)} · {a.reason}
                          </div>
                        ))}
                        {canPay && (c.status === "open" || c.status === "paid") && (
                          <AdjustChargeForm siteId={access.siteId} chargeId={c.id}
                            owed={c.amount - c.paid_amount - c.adjusted_amount}
                            refundable={c.paid_amount - c.refunded_amount} />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${STATUS[c.status][1]}`}>{STATUS[c.status][0]}</span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink whitespace-nowrap">{rupiah(c.amount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-2 whitespace-nowrap">{c.paid_amount ? rupiah(c.paid_amount) : "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-2 whitespace-nowrap">{c.adjusted_amount ? `−${rupiah(c.adjusted_amount)}` : "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-2 whitespace-nowrap">{c.refunded_amount ? rupiah(c.refunded_amount) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white border border-line rounded-2xl shadow-card overflow-hidden">
          <h2 className="px-5 py-3 bg-cream-2 border-b border-line text-sm font-semibold text-ink">Pembayaran ({folio.payments.length})</h2>
          {folio.payments.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-3">Belum ada pembayaran.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {folio.payments.map((p) => (
                <li key={p.id} className="px-5 py-3 flex justify-between gap-3">
                  <span className="text-ink-2">{tgl(p.paid_on)}{p.notes && <span className="text-ink-3"> · {p.notes}</span>}</span>
                  <span className="tabular-nums font-semibold text-ink whitespace-nowrap">{rupiah(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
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
