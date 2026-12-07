import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildStatement, loadFolio, type FolioHolder } from "@/lib/coworking/folio-read";
import { jakartaToday, statementByToken } from "@/lib/coworking/folio-statements";
import { StatementSheet } from "@/components/folio/StatementSheet";
import { invoicePaymentChannels } from "@/lib/coworking/payment-channels-read";
import { PrintButton } from "@/components/print/PrintButton";
import { PRINT_CSS } from "@/components/print/print.css";

export const dynamic = "force-dynamic";

// A member's statement: never indexed, never cached by a shared proxy.
export const metadata: Metadata = { title: "Tagihan", robots: { index: false, follow: false } };

/**
 * The statement a sent email or WhatsApp message links to
 * (folio_statement_sends.token, 20261207100000). No login: members have no
 * account to sign in with. The token is 32 random bytes and opens one
 * holder's statement for the period it was sent for, until it expires; an
 * unknown or expired token is a plain 404, the same answer either way.
 *
 * The figures are read now and run to today, not frozen at sending.
 */
export default async function PublicStatementPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const send = await statementByToken(token);
  if (!send) notFound();
  const admin = createAdminClient();

  const holder: FolioHolder = send.site_member_id
    ? { kind: "member", id: send.site_member_id as string }
    : { kind: "group", id: send.group_id as string };
  const [folio, { data: site }, channels] = await Promise.all([
    loadFolio(send.site_id as string, holder),
    admin.from("sites").select("name, address").eq("id", send.site_id).maybeSingle(),
    // How to pay: only the channels the operator marked for statements.
    invoicePaymentChannels(send.site_id as string),
  ]);
  if (!folio || !site) notFound();
  const from = send.period_from as string;
  // Up to today, not the day it was sent: a payment made since shows, so
  // nobody pays twice from an old link.
  const today = jakartaToday();
  const to = today > (send.period_to as string) ? today : (send.period_to as string);
  const st = buildStatement(folio, from, to);

  return (
    <main className="min-h-screen bg-canvas print:bg-white py-8 px-4">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="no-print max-w-3xl mx-auto mb-4 flex justify-end">
        <PrintButton label="Cetak / simpan PDF" />
      </div>
      <StatementSheet site={site as { name: string; address: string | null }} st={st} holder={holder}
        from={from} to={to} today={today} channels={channels} />
    </main>
  );
}
