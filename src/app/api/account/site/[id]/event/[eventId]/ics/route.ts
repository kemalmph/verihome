import { siteMembership } from "@/lib/auth/member-access";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { createAdminClient } from "@/lib/supabase/admin";
import { memberEvent } from "@/lib/member/account-read";
import { eventIcs } from "@/lib/member/event-rules";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * "Tambahkan ke kalender": one event as an .ics file. Only for an active
 * member of the event's site, and only an event a member may see
 * (event-rules.ts) — a draft or internal event is not-found, like one that
 * does not exist.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; eventId: string }> }) {
  const { id, eventId } = await params;
  if (!looksLikeUuid(eventId)) return notFound();
  const access = await siteMembership(id);
  if (!access || access.status !== "active") return notFound();
  const event = await memberEvent(access.siteId, eventId);
  if (!event) return notFound();
  const { data: site } = await createAdminClient().from("sites").select("address").eq("id", access.siteId).maybeSingle();
  const body = eventIcs(event, { name: access.site.name, address: (site?.address as string | null) ?? null });
  const file = event.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "event";
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(file)}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
