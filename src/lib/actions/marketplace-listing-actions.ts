"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, siteGuard } from "@/lib/auth/site-access";
import { DESCRIPTION_MAX, planListingProblems, unitListingProblems } from "@/lib/marketplace/listing-gate";

/**
 * "Tayang di marketplace" for one unit or one membership plan (Tahap 1, owner
 * 19 Dec 2026). site.settings, like listing the site itself: what a building
 * shows the public is the operator's decision. Listing is refused with every
 * reason the gate finds (listing-gate.ts); unlisting is always allowed.
 */

type Result = { success: true } | { error: string; problems?: string[] };

async function revalidateSite(siteId: string) {
  const { data } = await createAdminClient().from("sites").select("slug").eq("id", siteId).maybeSingle();
  revalidatePath(`/site/${siteId}`);
  if (data?.slug) revalidatePath(`/p/${data.slug}`);
}

/** Saves the public description, and the listed flag behind the gate. */
export async function setUnitListing(unitId: string, input: { listed: boolean; description: string }): Promise<Result> {
  const res = await siteGuard(async (): Promise<Result> => {
    const access = await requireRecordAccess("unit", unitId, "site.settings");
    const description = String(input.description ?? "").trim();
    if (description.length > DESCRIPTION_MAX) return { error: `Deskripsi paling banyak ${DESCRIPTION_MAX} karakter.` };
    const admin = createAdminClient();

    const listed = input.listed === true;
    if (listed) {
      const [{ data: unit }, { count }] = await Promise.all([
        admin.from("lettable_units").select("price, notes, status").eq("id", unitId).eq("site_id", access.siteId).maybeSingle(),
        admin.from("site_photos").select("id", { count: "exact", head: true })
          .eq("site_id", access.siteId).eq("kind", "unit").eq("unit_id", unitId),
      ]);
      if (!unit) return { error: "Not found." };
      const problems = unitListingProblems({
        price: unit.price as number | null, notes: unit.notes as string | null,
        public_description: description, status: unit.status as string, photo_count: count ?? 0,
      });
      if (problems.length) {
        // The description is still worth keeping.
        await admin.from("lettable_units").update({ public_description: description || null })
          .eq("id", unitId).eq("site_id", access.siteId);
        return { error: "Unit belum bisa ditayangkan.", problems };
      }
    }

    const { error } = await admin.from("lettable_units")
      .update({ public_description: description || null, listed_publicly: listed })
      .eq("id", unitId).eq("site_id", access.siteId);
    if (error) return { error: error.message };
    await revalidateSite(access.siteId);
    return { success: true };
  });
  return res;
}

/** A plan of this one site; a plan sold at every site is not listed per site. */
export async function setPlanListed(planId: string, listed: boolean): Promise<Result> {
  return siteGuard(async (): Promise<Result> => {
    const access = await requireRecordAccess("plan", planId, "site.settings");
    const admin = createAdminClient();
    const { data: plan } = await admin.from("membership_plans")
      .select("site_id, price, notes, status").eq("id", planId).maybeSingle();
    if (!plan) return { error: "Not found." };
    if (plan.site_id !== access.siteId) {
      return { error: "Paket untuk semua site tidak bisa ditayangkan per site." };
    }
    if (listed === true) {
      const problems = planListingProblems({
        price: plan.price as number, notes: plan.notes as string | null, status: plan.status as string,
      });
      if (problems.length) return { error: "Paket belum bisa ditayangkan.", problems };
    }
    const { error } = await admin.from("membership_plans")
      .update({ listed_publicly: listed === true }).eq("id", planId).eq("site_id", access.siteId);
    if (error) return { error: error.message };
    await revalidateSite(access.siteId);
    return { success: true };
  });
}
