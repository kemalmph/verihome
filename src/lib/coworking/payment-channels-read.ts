import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The payment channels a member is shown on their statement: active, manual,
 * marked "tampil di tagihan" by the operator, with the account details and
 * instructions — nothing else (20261215090000).
 *
 * Deliberately not a server action (a "use server" export is an endpoint
 * anyone can call with any site id). Called only by pages that have already
 * decided the reader may see this site's statement: the public /tagihan page
 * by its token, and the staff statement page (site.billing).
 */
export interface InvoiceChannel {
  id: string;
  label: string;
  method: string;
  bank_name: string | null;
  account_number: string | null;
  account_holder: string | null;
  instructions: string | null;
}

export async function invoicePaymentChannels(siteId: string): Promise<InvoiceChannel[]> {
  const { data } = await createAdminClient()
    .from("site_payment_channels")
    .select("id, label, method, bank_name, account_number, account_holder, instructions")
    .eq("site_id", siteId).eq("is_active", true).eq("kind", "manual").eq("show_on_invoice", true)
    .order("sort_order").order("created_at");
  return (data ?? []) as InvoiceChannel[];
}
