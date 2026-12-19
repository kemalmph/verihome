import { createAdminClient } from "@/lib/supabase/admin";
import { requireSiteAccess } from "@/lib/auth/site-access";

/**
 * The book of a site run for someone else (20270103090000, Tahap 0; K2, K9 —
 * owner, 19 Dec 2026). Every entry that names this site's records sits in its
 * own book (ledger_entries.book_site_id), not in Cosystem's. Read here for the
 * Book page and its CSV: site.revenue, checked before anything is read; a
 * refusal is not-found (requireSiteAccess). A site Cosystem runs has no book
 * of its own, so null.
 */

export const BOOK_ACCOUNT_LABEL: Record<string, string> = {
  cash: "Kas operator",
  accounts_receivable: "Piutang folio",
  unearned_revenue: "Pendapatan diterima di muka",
  deposits_held: "Deposit ditahan",
  credits_outstanding: "Kredit member",
  revenue_coworking: "Sewa & booking",
  revenue_membership: "Membership",
  revenue_sales: "Penjualan barang",
};

export const accountLabel = (a: string) => BOOK_ACCOUNT_LABEL[a] ?? a;

export interface SiteBook {
  site: { id: string; name: string; slug: string };
  /** Balance per account, the sign of its kind (asset/expense debit, else credit). */
  balances: { account: string; kind: string; balance: number }[];
  /** Income per month (Jakarta) per account, the last `months` months. */
  months: { month: string; byAccount: Record<string, number>; total: number }[];
  incomeAccounts: string[];
}

export async function readSiteBook(siteId: string, months = 12): Promise<SiteBook | null> {
  const access = await requireSiteAccess(siteId, "site.revenue");
  const admin = createAdminClient();
  const { data: site } = await admin.from("sites").select("id, name, slug, owner_id").eq("id", access.siteId).maybeSingle();
  if (!site || !site.owner_id) return null;

  const [{ data: bal, error: e1 }, { data: rev, error: e2 }] = await Promise.all([
    admin.rpc("ledger_balances_for_site", { p_site_id: site.id, p_from: null, p_to: null }),
    admin.rpc("ledger_revenue_by_month_for_site", { p_site_id: site.id, p_months: months }),
  ]);
  if (e1) throw new Error(e1.message);
  if (e2) throw new Error(e2.message);

  const balances = ((bal ?? []) as { account: string; kind: string; balance: number | string }[])
    .map((b) => ({ account: b.account, kind: b.kind, balance: Math.round(Number(b.balance)) }));

  const byMonth = new Map<string, Record<string, number>>();
  const accounts = new Set<string>();
  for (const r of (rev ?? []) as { month: string; account: string; amount: number | string }[]) {
    const m = String(r.month).slice(0, 7);
    const row = byMonth.get(m) ?? {};
    row[r.account] = (row[r.account] ?? 0) + Math.round(Number(r.amount));
    byMonth.set(m, row);
    accounts.add(r.account);
  }
  return {
    site: { id: site.id, name: site.name, slug: site.slug },
    balances,
    months: [...byMonth.entries()].sort(([a], [b]) => b.localeCompare(a))
      .map(([month, byAccount]) => ({ month, byAccount, total: Object.values(byAccount).reduce((s, v) => s + v, 0) })),
    incomeAccounts: [...accounts].sort(),
  };
}

/** Every entry of the site's book, oldest first, for the CSV. site.revenue. */
export async function siteBookEntries(siteId: string, from: string | null, to: string | null) {
  const access = await requireSiteAccess(siteId, "site.revenue");
  const admin = createAdminClient();
  const { data: site } = await admin.from("sites").select("id, slug, owner_id").eq("id", access.siteId).maybeSingle();
  if (!site || !site.owner_id) return null;
  let q = admin.from("ledger_entries")
    .select("id, entry_date, event_type, account, direction, amount, description, reversed_by, reservation_id, membership_id, site_sale_id, folio_charge_id, folio_payment_id, folio_adjustment_id")
    .eq("book_site_id", site.id)
    .order("entry_date", { ascending: true }).order("created_at", { ascending: true });
  if (from) q = q.gte("entry_date", from);
  if (to) q = q.lt("entry_date", to);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return { slug: site.slug as string, rows: data ?? [] };
}
