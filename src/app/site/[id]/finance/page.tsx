import { redirect } from "next/navigation";

/**
 * Finance was renamed Billing on 13 Dec 2026 (owner: the page shows what is
 * owed, not the site's finances), address included. Old links and bookmarks
 * land on the new page, which holds the guard; this one reads nothing.
 */
export default async function FinanceMoved({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/site/${encodeURIComponent(id)}/billing`);
}
