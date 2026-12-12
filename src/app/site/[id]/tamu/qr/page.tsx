import Link from "next/link";
import { publicOrigin } from "@/lib/server/public-origin";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireSitePage } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { PoweredBy } from "@/components/brand/PoweredBy";
import { PrintButton } from "@/components/print/PrintButton";
import { PRINT_CSS } from "@/components/print/print.css";
import { initials } from "@/lib/coworking/initials";

export const dynamic = "force-dynamic";

/**
 * One A4 sheet, no browser margins: the poster is the page (owner, 6 Dec
 * 2026). Sized in mm and pt, not screen pixels, and exactly 210 × 297 mm with
 * overflow hidden, so the font, a long site name or a browser's own margins
 * can never push it onto a second page. The screen shows the same sheet.
 */
const POSTER_CSS = `
.qr-sheet { width: 210mm; height: 297mm; box-sizing: border-box; padding: 16mm 18mm 12mm; overflow: hidden;
  display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; }
.qr-sheet .qr-logo { width: 26mm; height: 26mm; }
.qr-sheet .qr-site { font-size: 28pt; line-height: 1.1; margin-top: 5mm; max-width: 170mm;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.qr-sheet .qr-head { font-size: 18pt; line-height: 1.15; margin-top: 3mm; }
.qr-sheet .qr-title { font-size: 11pt; line-height: 1.3; margin-top: 1.5mm; max-width: 160mm;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.qr-sheet .qr-code { width: 105mm; height: 105mm; padding: 5mm; box-sizing: border-box; }
.qr-sheet .qr-steps { width: 160mm; font-size: 10pt; }
.qr-sheet .qr-link { font-size: 9.5pt; max-width: 170mm; }
.qr-sheet .qr-small { font-size: 8.5pt; }
@media print {
  @page { size: A4; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; }
  .qr-sheet { border-radius: 0 !important; break-after: avoid; page-break-after: avoid; }
}`;

/**
 * The guest form's QR poster (20261227090000; owner, 11 Dec 2026): scanning
 * it opens /daftar-tamu/[token], where a guest fills in their own details.
 * Same A4 sheet as the member signup poster. Anyone who can see the guest
 * list can print it; the QR only carries the public link the page shows.
 */
export default async function GuestFormQrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const access = await requireSitePage(param, ["site.members.view", "site.reservations"]);
  const { data: site } = await createAdminClient().from("sites")
    .select("id, name, slug, logo_key, guest_form_token, guest_form_open").eq("id", access.siteId).single();
  if (!site || !site.guest_form_token) notFound();

  const url = `${await publicOrigin()}/daftar-tamu/${site.guest_form_token}`;
  const [svg, png] = await Promise.all([
    QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0 }),
    QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 4, width: 1200 }),
  ]);

  return (
    <main className="min-h-screen bg-canvas print:bg-white py-8 px-4">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS + POSTER_CSS }} />
      <div className="no-print max-w-[210mm] mx-auto mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/site/${site.slug}/formulir`} className="text-sm text-brand-ink hover:underline">
          ← Kembali ke formulir pendaftaran
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a href={png} download={`qr-tamu-${site.slug}.png`} data-qr-png
            className="px-5 py-2.5 rounded-lg border border-line-strong bg-white text-sm font-medium text-ink-2 inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-base">image</span>
            Unduh PNG
          </a>
          <PrintButton label="Cetak / simpan PDF" />
        </div>
      </div>

      {!site.guest_form_open && (
        <p className="no-print max-w-[210mm] mx-auto mb-4 rounded-lg border border-line bg-white px-4 py-3 text-sm text-ink-2" data-qr-closed>
          Formulir tamu sedang <strong>ditutup</strong>: orang yang memindai kode ini akan diminta menyampaikan datanya ke
          petugas. Buka formulirnya di halaman Guests sebelum memasang poster.
        </p>
      )}

      <div className="overflow-x-auto print:overflow-visible">
      <article className="qr-poster qr-sheet print-sheet mx-auto bg-white rounded-2xl shadow-card">
        <div className="flex flex-col items-center">
          <div className="qr-logo rounded-full bg-white border border-line overflow-hidden flex items-center justify-center">
            {site.logo_key ? (
              // eslint-disable-next-line @next/next/no-img-element -- private image behind a checked route
              <img src={`/api/site/${site.id}/photo?brand=logo&v=${String(site.logo_key).slice(-12, -4)}`} alt={`Logo ${site.name}`}
                className="w-full h-full object-contain" />
            ) : (
              <span aria-hidden className="w-full h-full rounded-full bg-brand text-white text-[24pt] font-extrabold tracking-[-0.04em] flex items-center justify-center">
                {initials(site.name)}
              </span>
            )}
          </div>
          <p className="qr-site font-extrabold tracking-[-0.04em] text-ink">{site.name}</p>
          <h1 className="qr-head font-extrabold tracking-[-0.03em] text-brand-ink">Selamat datang! Isi data tamu</h1>
          <p className="qr-title text-ink-3">Untuk kunjungan dan booking ruang rapat</p>
        </div>

        <div className="qr-code rounded-3xl border-2 border-ink" data-qr
          role="img" aria-label={`Kode QR ke ${url}`}
          dangerouslySetInnerHTML={{ __html: svg.replace("<svg", '<svg width="100%" height="100%"') }} />

        <ol className="qr-steps grid grid-cols-3 gap-[3mm] text-left">
          {["Buka kamera ponsel", "Arahkan ke kode QR", "Isi data, lalu kirim"].map((s, i) => (
            <li key={s} className="flex items-center gap-[2.5mm] rounded-xl bg-canvas px-[3.5mm] py-[2.5mm]">
              <span className="w-[6.5mm] h-[6.5mm] shrink-0 rounded-full bg-brand text-white font-bold flex items-center justify-center">{i + 1}</span>
              <span className="font-semibold text-ink-2 leading-tight">{s}</span>
            </li>
          ))}
        </ol>

        <div className="flex flex-col items-center">
          <p className="qr-small text-ink-3">Atau buka tautan ini:</p>
          <p className="qr-link mt-[1mm] font-semibold text-ink break-all" data-qr-url>{url}</p>
          <p className="qr-small mt-[3mm] text-ink-3">Setelah mengirim, kembali ke petugas kami.</p>
          <PoweredBy className="mt-[5mm]" />
        </div>
      </article>
      </div>
    </main>
  );
}
