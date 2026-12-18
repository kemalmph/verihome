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
 *
 * getClaims(), not getUser(): the session's access token is checked against
 * the project's public signing key (asymmetric, ES256), on this server, with
 * no call to Supabase Auth; the key set is fetched once and kept. (With a
 * legacy HS256 secret getClaims falls back to getUser and asks Auth.) The
 * trade-off: a session signed out elsewhere stays valid here until its access
 * token expires (jwt_expiry, one hour). Roles and access are not in the token
 * — the guards read them from the database on every request — so taking a
 * role away still works on the very next request.
 */
export interface SessionUser {
  id: string;
  email: string | null;
  user_metadata: { full_name?: string; [k: string]: unknown };
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return {
    id: claims.sub,
    email: (claims.email as string | undefined) || null,
    user_metadata: (claims.user_metadata as SessionUser["user_metadata"] | undefined) ?? {},
  };
});
