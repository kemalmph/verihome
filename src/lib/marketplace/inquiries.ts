import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";

type Admin = ReturnType<typeof createAdminClient>;
export type ConvertedKind = "booking" | "contract" | "membership";

/**
 * Mark an inquiry as turned into a booking, a contract or a membership
 * (Tahap 2). The record must belong to the inquiry's site, and only an open
 * inquiry (new or contacted) changes; a second call finds nothing open and
 * says so. Callers have already checked the desk's permission at that site.
 */
export async function markInquiryConverted(
  admin: Admin, siteId: string, inquiryId: string, kind: ConvertedKind, recordId: string, actorId: string | null,
): Promise<{ ok: true } | { error: string }> {
  if (!looksLikeUuid(inquiryId) || !looksLikeUuid(recordId)) return { error: "Not found." };
  let belongs = false;
  if (kind === "membership") {
    const { data } = await admin.from("memberships").select("id").eq("id", recordId).eq("site_id", siteId).maybeSingle();
    belongs = !!data;
  } else {
    const { data } = await admin.from("unit_reservations")
      .select("id, letting_mode, lettable_units!inner(site_id)").eq("id", recordId).eq("lettable_units.site_id", siteId).maybeSingle();
    const contract = data && (data.letting_mode === "monthly" || data.letting_mode === "lease");
    belongs = !!data && (kind === "contract" ? !!contract : !contract);
  }
  if (!belongs) return { error: "Not found." };
  const { data, error } = await admin.from("site_inquiries")
    .update({ status: "converted", converted_kind: kind, converted_id: recordId, handled_by: actorId })
    .eq("id", inquiryId).eq("site_id", siteId).in("status", ["new", "contacted"]).select("id, source");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Permintaan ini sudah selesai." };
  // A booking or contract made from a marketplace inquiry counts as the
  // marketplace's in the reports (unit_reservations.source, Tahap 3).
  if (kind !== "membership" && data[0].source === "marketplace") {
    await admin.from("unit_reservations").update({ source: "marketplace" }).eq("id", recordId).eq("source", "desk");
  }
  return { ok: true };
}
