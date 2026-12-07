import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { photoResponse } from "@/lib/coworking/member-photos";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found.", { status: 404 });

/**
 * The signed-in person's own profile photo (users.photo_key,
 * 20261216090000): a short-lived link to the private bucket. No id is taken
 * from the request — it is always the session's own account.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return notFound();
  const { data } = await createAdminClient().from("users").select("photo_key").eq("id", user.id).maybeSingle();
  if (!data?.photo_key) return notFound();
  return photoResponse(data.photo_key as string);
}
