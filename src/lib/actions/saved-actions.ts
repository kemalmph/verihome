"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/auth/session";

/** Removes one saved listing, filtered by row id AND the session user. */
export async function removeSaved(savedId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "Tidak ditemukan." };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("saved_listings")
    .delete()
    .eq("id", savedId)
    .eq("user_id", user.id)
    .select("id");

  if (error) return { error: error.message };
  if (!data?.length) return { error: "Tidak ditemukan." };

  revalidatePath("/account/saved");
  revalidatePath("/account/unit");
  return { success: true };
}
