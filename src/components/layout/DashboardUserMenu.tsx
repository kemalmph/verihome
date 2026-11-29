import { createClient } from "@/lib/supabase/server";
import { getNavContext, type NavContext } from "@/lib/nav/server";
import { accountAreas } from "@/lib/nav/menu";
import { UserMenu } from "./UserMenu";

/**
 * The public header's user button, pinned to the top right of every
 * dashboard (/admin, /site, /survey, /owner, /account), so the work-area
 * switch (Admin, Site, Property, Survey) is reachable from inside them too.
 *
 * Phone: on the right of the fixed dark top bar (h-14), above the drawer
 * toggle that fills the rest of that bar. From md up: floating top right of
 * the page, compact (avatar only) so it stays above the pages' own headers,
 * which start 40–64px down. Hidden when printing (receipts, statements).
 *
 * Pass `ctx` when the caller already has it (AppSidebar) to avoid a second
 * lookup. Renders nothing for a visitor who is not signed in.
 */
export async function DashboardUserMenu({ ctx }: { ctx?: NavContext } = {}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const nav = ctx ?? (await getNavContext());
  const profile = {
    name: user.user_metadata?.full_name ?? nav.viewer?.name ?? user.email?.split("@")[0] ?? "User",
    email: user.email ?? "",
  };

  return (
    <div
      data-dashboard-user-menu
      className="print:hidden fixed top-0 right-0 z-[60] h-14 flex items-center pr-2 md:h-auto md:top-2 md:right-3 md:pr-0"
    >
      <UserMenu user={profile} areas={accountAreas(nav)} tone="dashboard" />
    </div>
  );
}
