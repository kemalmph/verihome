import Link from "next/link";
import type { AwaitingBooking } from "@/lib/actions/marketplace-booking-actions";
import { MarketplaceApproval } from "./MarketplaceApproval";

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ...o }).format(new Date(iso));
const when = (b: AwaitingBooking) => {
  const day = { weekday: "short", day: "numeric", month: "short" } as const;
  if (b.letting_mode === "daily") {
    const a = fmt(b.starts_at, day);
    const z = fmt(new Date(Date.parse(b.ends_at) - 1).toISOString(), day);
    return a === z ? a : `${a} – ${z}`;
  }
  const hm = { hour: "2-digit", minute: "2-digit" } as const;
  return `${fmt(b.starts_at, day)}, ${fmt(b.starts_at, hm)}–${fmt(b.ends_at, hm)}`;
};

/**
 * "Menunggu persetujuan" — on Reception (Tahap 3, K4). Bookings made on the
 * site's public page wait here until the desk approves or rejects them; each
 * lapses by itself at its deadline and the unit is freed. Drawn only when
 * something waits.
 */
export function AwaitingApprovals({ rows }: { rows: AwaitingBooking[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="mb-6 rounded-2xl border border-brand-light bg-brand-soft p-5" data-awaiting-approvals={rows.length}>
      <h2 className="flex items-center gap-2 text-base font-bold text-ink">
        <span aria-hidden className="material-symbols-outlined text-2xl text-brand-ink">pending_actions</span>
        Menunggu persetujuan: {rows.length} booking marketplace
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        Dibooking tamu lewat halaman publik site. Unitnya ditahan sampai Anda menjawab, atau sampai batas waktunya lewat.
      </p>
      <ul className="mt-4 space-y-3">
        {rows.map((b) => (
          <li key={b.id} className="bg-white rounded-2xl border border-line shadow-card p-4 flex flex-col md:flex-row md:items-center gap-3" data-awaiting={b.code}>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold text-ink">
                <Link href={`/site/booking/${b.code}`} className="hover:underline">{b.unit}</Link>
                <span className="text-ink-3 font-normal"> · {when(b)} · {rupiah(b.total)}</span>
              </p>
              <p className="text-ink-2">{b.guest}{b.contact ? ` · ${b.contact}` : ""}</p>
              <p className="text-xs text-ink-3 mt-0.5">
                Kode {b.code} · batas jawab {fmt(b.expires_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} WIB
              </p>
            </div>
            <MarketplaceApproval reservationId={b.id} code={b.code} />
          </li>
        ))}
      </ul>
    </section>
  );
}
