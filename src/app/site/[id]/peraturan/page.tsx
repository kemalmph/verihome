import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRecordAccess, requireSitePage } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { readSiteHouseRules } from "@/lib/coworking/house-rules-read";
import { HouseRulesView } from "@/components/site/HouseRulesView";
import { PoweredBy } from "@/components/brand/PoweredBy";
import { PrintButton } from "@/components/print/PrintButton";
import { PRINT_CSS } from "@/components/print/print.css";
import { initials } from "@/lib/coworking/initials";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const SHEET_CSS = `
.rules-sheet { width: 210mm; min-height: 297mm; box-sizing: border-box; padding: 16mm 18mm 14mm; }
@media print {
  @page { size: A4; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; }
  .rules-sheet { border-radius: 0 !important; min-height: auto; }
}`;

const tanggal = (d: Date, lang: string) =>
  d.toLocaleDateString(lang === "en" ? "en-GB" : "id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

/**
 * The site's house rules ("Peraturan" / "House Rules") on an A4 sheet (owner,
 * 6 Dec 2026): print it for the wall, or save it as PDF.
 *
 * With ?reservasi=<id> it is a contract annex: the tenant, the unit and the
 * contract number at the top and two signature lines at the foot. Contracts
 * themselves are uploaded documents (§21), so the annex is printed and signed
 * beside them. The reservation must be this site's and the reader must see
 * reservations there (site.reservations.view); otherwise not-found.
 */
export default async function HouseRulesSheetPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ reservasi?: string }>;
}) {
  const [{ id: param }, sp] = await Promise.all([params, searchParams]);
  const access = await requireSitePage(param, "site.view");
  const lang = await getLocale();
  const admin = createAdminClient();

  let annex: { tenant: string; unit: string; ref: string } | null = null;
  if (sp.reservasi !== undefined) {
    if (!UUID.test(sp.reservasi)) notFound();
    try { await requireRecordAccess("reservation", sp.reservasi, "site.reservations.view", access.siteId); }
    catch { notFound(); }
    const { data: r } = await admin.from("unit_reservations")
      .select("reservation_code, contract_ref, tenant_name, lettable_units!inner(name, site_id)")
      .eq("id", sp.reservasi).eq("lettable_units.site_id", access.siteId).maybeSingle();
    if (!r) notFound();
    const unit = (Array.isArray(r.lettable_units) ? r.lettable_units[0] : r.lettable_units) as { name: string };
    annex = {
      tenant: (r.tenant_name as string | null) ?? "—",
      unit: unit.name,
      ref: (r.contract_ref as string | null) || (r.reservation_code as string),
    };
  }

  const [{ data: site }, rules] = await Promise.all([
    admin.from("sites").select("id, name, slug, address, logo_key").eq("id", access.siteId).single(),
    readSiteHouseRules(access.siteId),
  ]);
  if (!site || !rules) notFound();

  return (
    <main className="min-h-screen bg-canvas print:bg-white py-8 px-4">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS + SHEET_CSS }} />
      <div className="no-print max-w-[210mm] mx-auto mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/site/${site.slug}`} className="text-sm text-brand-ink hover:underline">← Dashboard</Link>
        <PrintButton label="Cetak / simpan PDF" />
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <article className="rules-sheet print-sheet mx-auto bg-white rounded-2xl shadow-card" data-rules-sheet>
          <header className="flex items-center gap-[5mm] pb-[5mm] border-b border-line">
            <div className="w-[18mm] h-[18mm] shrink-0 rounded-full border border-line overflow-hidden flex items-center justify-center">
              {site.logo_key ? (
                // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
                <img src={`/api/site/${site.id}/photo?brand=logo&v=${String(site.logo_key).slice(-12, -4)}`} alt={`Logo ${site.name}`}
                  className="w-full h-full object-contain p-[1.5mm]" />
              ) : (
                <span aria-hidden className="w-full h-full rounded-full bg-brand text-white text-[16pt] font-extrabold flex items-center justify-center">
                  {initials(site.name)}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[20pt] leading-tight font-extrabold tracking-[-0.03em] text-ink" data-site-name>{site.name}</p>
              {site.address && <p className="text-[9.5pt] text-ink-3">{site.address}</p>}
            </div>
          </header>

          <h1 className="mt-[6mm] text-[22pt] leading-none font-extrabold tracking-[-0.035em] text-brand-ink" data-rules-title>
            {t("rules.title", lang)}
          </h1>
          <p className="text-[9.5pt] text-ink-3 mt-[1.5mm]">{t("rules.appliesAll", lang)}</p>

          {annex && (
            <dl className="mt-[5mm] grid grid-cols-3 gap-[4mm] rounded-xl bg-canvas px-[4mm] py-[3mm] text-[9.5pt]" data-rules-annex>
              <div><dt className="text-ink-3">{lang === "en" ? "Tenant" : "Penyewa"}</dt><dd className="font-semibold text-ink">{annex.tenant}</dd></div>
              <div><dt className="text-ink-3">Unit</dt><dd className="font-semibold text-ink">{annex.unit}</dd></div>
              <div><dt className="text-ink-3">{lang === "en" ? "Contract / booking" : "Kontrak / booking"}</dt><dd className="font-semibold text-ink">{annex.ref}</dd></div>
            </dl>
          )}

          <div className="mt-[6mm]">
            <HouseRulesView data={rules} lang={lang} heading={false} />
          </div>

          {annex && (
            <section className="mt-[10mm] avoid-break" data-rules-signatures>
              <p className="text-[9.5pt] text-ink-2">
                {lang === "en"
                  ? "Annex to the contract above. The tenant has read and agrees to follow these house rules."
                  : "Lampiran kontrak di atas. Penyewa telah membaca dan setuju mengikuti peraturan ini."}
              </p>
              <div className="mt-[6mm] grid grid-cols-2 gap-[14mm] text-[9.5pt]">
                {[lang === "en" ? "Tenant" : "Penyewa", lang === "en" ? "Manager" : "Pengelola"].map((who) => (
                  <div key={who}>
                    <p className="text-ink-3">{who}</p>
                    <div className="h-[22mm] border-b border-ink" />
                    <p className="text-ink-3 mt-[1mm]">{lang === "en" ? "Name & date" : "Nama & tanggal"}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <footer className="mt-[10mm] pt-[3mm] border-t border-line flex items-center justify-between text-[8.5pt] text-ink-3">
            <span>{lang === "en" ? "Printed" : "Dicetak"} {tanggal(new Date(), lang)}</span>
            <PoweredBy />
          </footer>
        </article>
      </div>
    </main>
  );
}
