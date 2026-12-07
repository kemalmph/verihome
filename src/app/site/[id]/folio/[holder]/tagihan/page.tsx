import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSitePage } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFolioStatement, type FolioHolder } from "@/lib/actions/folio-actions";
import { PrintButton } from "@/components/print/PrintButton";
import { PRINT_CSS } from "@/components/print/print.css";
import { StatementSheet } from "@/components/folio/StatementSheet";
import { invoicePaymentChannels } from "@/lib/coworking/payment-channels-read";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { listStatementSends } from "@/lib/actions/statement-actions";
import { statementContact } from "@/lib/coworking/folio-statements";
import { SendStatement } from "./SendStatement";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A folio statement to print or save as PDF and send to the member or the
 * company (20261202120000): opening balance, every movement in the period,
 * closing balance, and what is still to come. Print-to-PDF like the owner
 * statement (§15): the page is the document.
 */
export default async function FolioStatementPage({ params, searchParams }: {
  params: Promise<{ id: string; holder: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { id: param, holder: raw } = await params;
  const sp = await searchParams;
  const access = await requireSitePage(param, ["site.billing", "site.members"]);
  const m = raw.match(/^([mg])-([0-9a-f-]{36})$/);
  if (!m) notFound();
  const holder: FolioHolder = { kind: m[1] === "m" ? "member" : "group", id: m[2] };

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const from = sp.from && DATE.test(sp.from) ? sp.from : `${today.slice(0, 8)}01`;
  const to = sp.to && DATE.test(sp.to) && sp.to >= from ? sp.to : today;

  const st = await getFolioStatement(access.siteId, holder, from, to).catch(() => null);
  if (!st) notFound();
  const { data: site } = await createAdminClient().from("sites").select("name, slug, address").eq("id", access.siteId).single();
  // The same "how to pay" the member sees on the sent link.
  const channels = await invoicePaymentChannels(access.siteId);
  const back = `/site/${site!.slug}/folio/${raw}`;
  // Sending is billing (site.billing); the desk can print, not send.
  const canSend = hasSitePermission(access.perms, "site.billing");
  const [contact, history] = canSend
    ? await Promise.all([statementContact(access.siteId, holder), listStatementSends(access.siteId, holder)])
    : [null, []];

  return (
    <main className="min-h-screen bg-canvas print:bg-white py-8 px-4">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="no-print max-w-3xl mx-auto mb-4 flex flex-wrap items-end justify-between gap-3">
        <Link href={back} className="text-sm text-brand-ink hover:underline">← Kembali ke folio</Link>
        <form className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold text-ink-2">Dari
            <input type="date" name="from" defaultValue={from} className="block h-10 px-3 rounded-lg border border-line-strong bg-white text-sm" />
          </label>
          <label className="text-xs font-semibold text-ink-2">Sampai
            <input type="date" name="to" defaultValue={to} max={today} className="block h-10 px-3 rounded-lg border border-line-strong bg-white text-sm" />
          </label>
          <button type="submit" className="h-10 px-4 rounded-lg border border-line-strong bg-white text-sm font-medium text-ink-2">Tampilkan</button>
          <PrintButton label="Cetak / simpan PDF" />
        </form>
      </div>

      {canSend && contact && (
        <SendStatement siteId={access.siteId} holder={holder} from={from} to={to}
          email={contact.email} telegram={contact.telegram} telegramBot={!!contact.telegramId} history={history} />
      )}

      <StatementSheet site={site!} st={st} holder={holder} from={from} to={to} today={today} channels={channels} />
    </main>
  );
}
