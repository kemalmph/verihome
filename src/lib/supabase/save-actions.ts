"use server";

import { createClient } from "./server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth/session";

export async function toggleSave(propertyId: string, currentlySaved: boolean) {
  const user = await getSessionUser();
  const supabase = await createClient();

  if (!user) return { error: "unauthenticated" };

  if (currentlySaved) {
    const { error } = await supabase
      .from("saved_listings")
      .delete()
      .eq("user_id", user.id)
      .eq("property_id", propertyId);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase
      .from("saved_listings")
      .insert({ user_id: user.id, property_id: propertyId });
    if (error) return { error: error.message };
  }

  revalidatePath("/account/saved");
  return { saved: !currentlySaved };
}

export async function getSavedPropertyIds(): Promise<string[]> {
  const user = await getSessionUser();
  const supabase = await createClient();
  if (!user) return [];

  const { data } = await supabase
    .from("saved_listings")
    .select("property_id")
    .eq("user_id", user.id);

  return (data ?? []).map((r) => r.property_id as string);
}
