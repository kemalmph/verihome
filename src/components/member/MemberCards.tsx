import Link from "next/link";
import { t, type Lang } from "@/lib/i18n/strings";
import { eventTile, fmtDay, fmtEventWhen } from "@/lib/member/format";
import type { MemberContract, MemberEvent, MemberMembership, MemberSiteInfo } from "@/lib/member/account-read";
import type { DueItem, SiteBill } from "@/lib/member/bill-rules";

/**
 * Pieces of the member pages (/account and /account/site/[id]). Server
 * components without hooks; every string through t() in the reader's
 * language. They only draw what account-read.ts already chose to return.
 */

export const card = "bg-white rounded-2xl border border-line shadow-card";

export function SectionTitle({ children, href, linkLabel }: { children: React.ReactNode; href?: string; linkLabel?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{children}</h2>
      {href && linkLabel && (
        <Link href={href} className="text-sm font-semibold text-brand-ink hover:underline whitespace-nowrap">{linkLabel} →</Link>
      )}
    </div>
  );
}

function Chip({ children, tone = "soft" }: { children: React.ReactNode; tone?: "soft" | "ok" | "warn" | "muted" }) {
  const cls = {
    soft: "bg-brand-soft text-brand-ink border-brand-light",
    ok: "bg-success-soft text-success-ink border-success-line",
    warn: "bg-amber-50 text-amber-900 border-amber-200",
    muted: "bg-canvas text-ink-3 border-line",
  }[tone];
  return <span className={`inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full border ${cls}`}>{children}</span>;
}

export { Chip as MemberChip };

const endsLabel = (daysLeft: number, lang: Lang) =>
  daysLeft <= 0 ? t("member.endsToday", lang) : `${t("member.endsIn", lang)} ${daysLeft} ${t("member.days", lang)}`;

export function ContractCard({ c, lang, siteName }: { c: MemberContract; lang: Lang; siteName?: string }) {
  return (
    <div className={`${card} p-5`} data-member-contract={c.code}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink-3">{t("member.contract", lang)}{siteName ? ` · ${siteName}` : ""}</p>
          <p className="text-lg font-extrabold tracking-[-0.03em] text-ink mt-0.5">{c.unit}</p>
        </div>
        {c.status === "pending"
          ? <Chip tone="warn">{t("member.contract.pending", lang)}</Chip>
          : c.daysLeft <= 30 ? <Chip tone="warn">{endsLabel(c.daysLeft, lang)}</Chip> : null}
      </div>
      <p className="text-sm text-ink-2 mt-3">{fmtDay(c.startsOn, lang)} – {fmtDay(c.endsOn, lang)}</p>
      <p className="text-sm text-ink-3 mt-1 tabular-nums">{c.daysLeft} {t("member.daysLeft", lang)} · {c.code}</p>
    </div>
  );
}

function Quota({ label, used, total }: { label: string; used: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs text-ink-2">
        <span>{label}</span>
        <span className="tabular-nums font-semibold text-ink">{used.toLocaleString("id-ID")} / {total.toLocaleString("id-ID")}</span>
      </div>
      <div className="h-1.5 rounded-full bg-canvas mt-1 overflow-hidden">
        <div className="h-full bg-brand rounded-full" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function MembershipCard({ m, lang, siteName }: { m: MemberMembership; lang: Lang; siteName?: string }) {
  return (
    <div className={`${card} p-5`} data-member-membership={m.code}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink-3">{t("member.membership", lang)}{siteName ? ` · ${siteName}` : ""}</p>
          <p className="text-lg font-extrabold tracking-[-0.03em] text-ink mt-0.5">{m.plan ?? m.code}</p>
        </div>
        {m.status === "pending"
          ? <Chip tone="warn">{t("member.membership.pending", lang)}</Chip>
          : m.endsSoon ? <Chip tone="warn">{endsLabel(m.daysLeft, lang)}</Chip> : <Chip tone="ok">{t("member.status.active", lang)}</Chip>}
      </div>
      <p className="text-sm text-ink-2 mt-3">{fmtDay(m.startsOn, lang)} – {fmtDay(m.endsOn, lang)}</p>
      {(m.dayPasses > 0 || m.meetingHours > 0 || m.hotDesk) && (
        <div className="mt-4 space-y-3">
          {m.dayPasses > 0 && <Quota label={t("member.quota.passes", lang)} used={m.usedPasses} total={m.dayPasses} />}
          {m.meetingHours > 0 && <Quota label={t("member.quota.hours", lang)} used={m.usedHours} total={m.meetingHours} />}
          {m.hotDesk && <p className="text-xs text-ink-2 flex items-center gap-1"><span aria-hidden className="material-symbols-outlined text-base text-brand">check_circle</span>{t("member.quota.hotDesk", lang)}</p>}
        </div>
      )}
    </div>
  );
}

export function EventRow({ e, lang, href, siteName }: { e: MemberEvent & { cancelled?: boolean }; lang: Lang; href: string; siteName?: string }) {
  const tile = eventTile(e.starts_at, lang);
  return (
    <Link href={href} data-member-event={e.id}
      className={`${card} p-4 flex items-center gap-4 hover:-translate-y-0.5 hover:shadow-lift transition ${e.cancelled ? "opacity-70" : ""}`}>
      <div className="w-14 h-14 shrink-0 rounded-[17px] bg-brand-soft text-brand-ink flex flex-col items-center justify-center leading-none">
        <span className="text-lg font-extrabold tabular-nums">{tile.day}</span>
        <span className="text-[10px] font-bold uppercase tracking-wider mt-0.5">{tile.month}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className={`font-bold text-ink truncate ${e.cancelled ? "line-through" : ""}`}>{e.title}</p>
        <p className="text-sm text-ink-3 truncate">{siteName ? `${siteName} · ` : ""}{fmtEventWhen(e.starts_at, e.ends_at, lang)}</p>
      </div>
      {e.cancelled && <Chip tone="warn">{t("member.events.cancelled", lang)}</Chip>}
    </Link>
  );
}

export function SiteInfoCard({ info, lang, rulesHref }: { info: MemberSiteInfo; lang: Lang; rulesHref?: string }) {
  const row = (icon: string, label: string, body: React.ReactNode) => (
    <div className="flex gap-3">
      <span aria-hidden className="material-symbols-outlined text-brand text-xl shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-ink-3">{label}</p>
        <div className="text-sm text-ink-2 break-words whitespace-pre-line">{body}</div>
      </div>
    </div>
  );
  return (
    <section className={`${card} p-5 space-y-4`} data-member-site-info>
      <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{t("member.info", lang)}</h2>
      {row("schedule", t("member.info.hours", lang),
        info.opens && info.closes ? <span className="tabular-nums">{info.opens}–{info.closes}</span> : t("member.info.allDay", lang))}
      {(info.address || info.mapsUrl) && row("location_on", t("member.info.address", lang), (
        <>
          {info.address ?? info.area}
          {info.mapsUrl && (
            <a href={info.mapsUrl} target="_blank" rel="noopener noreferrer" className="block mt-1 font-semibold text-brand-ink hover:underline">
              {t("member.info.maps", lang)} ↗
            </a>
          )}
        </>
      ))}
      {info.contact && row("call", t("member.info.contact", lang), info.contact)}
      {info.email && row("mail", t("member.info.email", lang),
        <a href={`mailto:${info.email}`} className="text-brand-ink hover:underline">{info.email}</a>)}
      {info.socialMedia && row("public", t("member.info.social", lang), info.socialMedia)}
      {rulesHref && (
        <Link href={rulesHref} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
          <span aria-hidden className="material-symbols-outlined text-base">gavel</span>{t("member.info.rules", lang)} →
        </Link>
      )}
    </section>
  );
}

export const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

/**
 * What is owed at one site: due now (with the overdue part), and what is
 * coming. Shown per site on the home page and on the site's dashboard —
 * never added up across sites, every site is a different payee.
 */
export function BillSummary({ bill, lang, href, siteName }: { bill: SiteBill; lang: Lang; href?: string; siteName?: string }) {
  const settled = bill.owedNow <= 0;
  return (
    <div className={`${card} p-5`} data-member-bill={settled ? "settled" : "owed"}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink-3">{t("member.bills.title", lang)}{siteName ? ` · ${siteName}` : ""}</p>
          {settled ? (
            <p className="text-lg font-extrabold tracking-[-0.03em] text-ink mt-0.5">{t("member.bills.settled", lang)}</p>
          ) : (
            <>
              <p className="text-xs text-ink-3 mt-1">{t("member.bills.owedNow", lang)}</p>
              <p className="text-2xl font-extrabold tracking-[-0.03em] text-ink tabular-nums" data-member-bill-owed>{rupiah(bill.owedNow)}</p>
            </>
          )}
        </div>
        {bill.overdue > 0 && <Chip tone="warn">{rupiah(bill.overdue)} {t("member.bills.overdue", lang)}</Chip>}
      </div>
      {bill.upcoming > 0 && (
        <p className="text-sm text-ink-3 mt-2 tabular-nums">{t("member.bills.upcoming", lang)}: {rupiah(bill.upcoming)}</p>
      )}
      {href && (
        <Link href={href} className="inline-block mt-3 text-sm font-semibold text-brand-ink hover:underline">{t("member.bills.see", lang)} →</Link>
      )}
    </div>
  );
}

/** "Termin 2/4", "Bulan ke-3", or "Sisa pembayaran". */
export function duePart(d: DueItem, lang: Lang) {
  if (!d.part) return t("member.bills.remaining", lang);
  if (d.part.kind === "instalment") return `${t("member.bills.instalment", lang)} ${d.part.no}${d.part.of ? `/${d.part.of}` : ""}`;
  return `${t("member.bills.monthNo", lang)}${d.part.no}`;
}

export function DueList({ items, lang, overdueBefore }: { items: DueItem[]; lang: Lang; overdueBefore?: string }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((d) => {
        const late = overdueBefore ? d.dueOn < overdueBefore : false;
        return (
          <li key={`${d.code}-${d.part?.kind ?? "rest"}-${d.part?.no ?? 0}`} className="py-3 flex items-start justify-between gap-3" data-member-due={d.source}>
            <div className="min-w-0">
              <p className="font-semibold text-ink truncate">{d.label}</p>
              <p className="text-sm text-ink-3">
                {duePart(d, lang)} · {d.code} · {t("member.bills.dueOn", lang)} {fmtDay(d.dueOn, lang)}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="tabular-nums font-semibold text-ink">{rupiah(d.amount)}</p>
              {late && <Chip tone="warn">{t("member.bills.overdue", lang)}</Chip>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
