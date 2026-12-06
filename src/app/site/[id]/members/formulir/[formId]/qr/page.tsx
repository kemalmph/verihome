import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireSitePage } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { PoweredBy } from "@/components/brand/PoweredBy";
import { PrintButton } from "@/components/print/PrintButton";
import { PRINT_CSS } from "@/components/print/print.css";
import { initials } from "@/lib/coworking/initials";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** One A4 sheet, no browser margins: the poster is the page. */
const POSTER_CSS = `@media print { @page { size: A4; margin: 0; } .qr-poster { min-height: 297mm; } }`;

/**
 * A QR poster for the reception desk: scanning it opens the site's public
 * signup form (/daftar/[token]). Print it, save it as PDF, or download the
 * code as a PNG for a designer. Anyone who can see the forms can print it;
 * the QR only carries the public link, which the Formulir tab already shows.
 */
export default async function SignupFormQrPage({ params }: {
  params: Promise<{ id: string; formId: string }>;
}) {
  const { id: param, formId } = await params;
  const access = await requireSitePage(param, "site.members.view");
  if (!UUID.test(formId)) notFound();

  const admin = createAdminClient();
  const [{ data: form }, { data: site }] = await Promise.all([
    admin.from("site_member_forms").select("id, title, public_token, status")
      .eq("id", formId).eq("site_id", access.siteId).maybeSingle(),
    admin.from("sites").select("id, name, slug, logo_key").eq("id", access.siteId).single(),
  ]);
  if (!form || !site) notFound();

  // The printed code must point at the public address, never localhost.
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || (host ? `${proto}://${host}` : "")).replace(/\/$/, "");
  const url = `${origin}/daftar/${form.public_token}`;

  // Level M survives a scuffed or partly covered print; margin is the sheet's.
  const [svg, png] = await Promise.all([
    QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0 }),
    QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 4, width: 1200 }),
  ]);
  const fileName = `qr-${site.slug}-${form.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "formulir"}.png`;

  return (
    <main className="min-h-screen bg-canvas print:bg-white py-8 px-4">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS + POSTER_CSS }} />
      <div className="no-print max-w-[210mm] mx-auto mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/site/${site.slug}/members?tab=formulir`} className="text-sm text-brand-ink hover:underline">
          ← Kembali ke formulir
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a href={png} download={fileName} data-qr-png
            className="px-5 py-2.5 rounded-lg border border-line-strong bg-white text-sm font-medium text-ink-2 inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-base">image</span>
            Unduh PNG
          </a>
          <PrintButton label="Cetak / simpan PDF" />
        </div>
      </div>

      {form.status !== "open" && (
        <p className="no-print max-w-[210mm] mx-auto mb-4 rounded-lg border border-line bg-white px-4 py-3 text-sm text-ink-2" data-qr-closed>
          Formulir ini sedang <strong>ditutup</strong>: orang yang memindai kode ini akan melihat bahwa pendaftaran tidak
          dibuka. Buka kembali formulirnya di tab Formulir sebelum memasang poster.
        </p>
      )}

      <article className="qr-poster print-sheet max-w-[210mm] mx-auto bg-white rounded-2xl shadow-card px-10 py-12 flex flex-col items-center text-center">
        {/* The site leads (owner, 6 Dec 2026): its logo, centred, then its name, large. */}
        <div className="w-24 h-24 rounded-full bg-white border border-line overflow-hidden flex items-center justify-center" data-qr-logo>
          {site.logo_key ? (
            // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
            <img src={`/api/site/${site.id}/photo?brand=logo&v=${String(site.logo_key).slice(-12, -4)}`} alt={`Logo ${site.name}`}
              className="w-full h-full object-contain p-2" data-site-logo />
          ) : (
            <span aria-hidden data-site-logo-placeholder
              className="w-full h-full rounded-full bg-brand text-white text-4xl font-extrabold tracking-[-0.04em] flex items-center justify-center">
              {initials(site.name)}
            </span>
          )}
        </div>
        <p className="mt-5 text-[44px] leading-[1.05] font-extrabold tracking-[-0.045em] text-ink" data-site-name>{site.name}</p>
        <h1 className="mt-3 text-[28px] leading-[1.1] font-extrabold tracking-[-0.035em] text-brand-ink">
          Daftar jadi member
        </h1>
        <p className="mt-2 text-base text-ink-3">{form.title}</p>

        <div className="mt-10 w-full max-w-[110mm] aspect-square p-6 rounded-3xl border-2 border-ink" data-qr
          role="img" aria-label={`Kode QR ke ${url}`}
          dangerouslySetInnerHTML={{ __html: svg.replace("<svg", '<svg width="100%" height="100%"') }} />

        <ol className="mt-10 grid gap-3 sm:grid-cols-3 w-full max-w-[150mm] text-left">
          {["Buka kamera ponsel", "Arahkan ke kode QR", "Isi data, lalu kirim"].map((s, i) => (
            <li key={s} className="flex items-center gap-3 rounded-xl bg-canvas px-4 py-3">
              <span className="w-[26px] h-[26px] shrink-0 rounded-full bg-brand text-white text-sm font-bold flex items-center justify-center">{i + 1}</span>
              <span className="text-sm font-semibold text-ink-2">{s}</span>
            </li>
          ))}
        </ol>

        <p className="mt-10 text-xs text-ink-3">Atau buka tautan ini:</p>
        <p className="mt-1 text-sm font-semibold text-ink break-all" data-qr-url>{url}</p>
        <p className="mt-6 text-xs text-ink-3">Staf kami akan meninjau pendaftaran Anda.</p>
        <PoweredBy className="mt-12" />
      </article>
    </main>
  );
}
