import { createClient } from "@supabase/supabase-js";
import { countingFetch } from "./count-fetch";

// Service-role client — server-only, never expose to the browser
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
      ...(countingFetch ? { global: { fetch: countingFetch } } : {}),
    }
  );
}
