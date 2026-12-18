import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in person, as the session says: id, email, and the metadata set
 * at sign-up. Nothing about roles or access — those are read from the
 * database by the guards on every request, so a revoked role stops working
 * on the very next one.
 *
 * Every server component, server action and route handler asks here instead
 * of calling supabase.auth.getUser() itself. Wrapped in React cache(): one
 * page view (layout, page, sidebar and every guard they call) asks Supabase
 * once, not once per caller. cache() lasts one server request and is never
 * shared between requests or people.
 */
export interface SessionUser {
  id: string;
  email: string | null;
  user_metadata: { full_name?: string; [k: string]: unknown };
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  return { id: user.id, email: user.email ?? null, user_metadata: user.user_metadata ?? {} };
});
