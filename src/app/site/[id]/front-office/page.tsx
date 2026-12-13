import { redirect } from "next/navigation";

/**
 * Front office was renamed Reception on 13 Dec 2026 (owner), address
 * included; "Front Office" is now the menu group it sits in. Old links and
 * bookmarks land on the new page, which holds the guard; this one reads
 * nothing.
 */
export default async function FrontOfficeMoved({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/site/${encodeURIComponent(id)}/reception`);
}
