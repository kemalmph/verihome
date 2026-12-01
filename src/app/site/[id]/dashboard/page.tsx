import { redirect } from "next/navigation";

/**
 * The dashboard moved to the site's own address (/site/[id]) when the
 * sidebar was reordered (1 Dec 2026). Old links and bookmarks land there.
 * The site page checks access itself.
 */
export default async function OldDashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/site/${encodeURIComponent(id)}`);
}
