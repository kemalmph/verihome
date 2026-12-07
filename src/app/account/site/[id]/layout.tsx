import type { ReactNode } from "react";
import { AccountSidebar } from "@/components/layout/AccountSidebar";
import { MemberSiteBar } from "@/components/layout/MemberSiteBar";
import { requireSiteMember } from "@/lib/auth/member-access";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Frame of one site's member pages (docs/rencana-panel-member.md, phase 3).
 * The layout checks membership so a stranger never sees the frame; every page
 * below checks again for itself (layouts do not run on every navigation, and
 * each page decides whether an inactive member may open it).
 */
export default async function MemberSiteLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await requireSiteMember(id);
  const { data: u } = await createAdminClient().from("users").select("name, nickname").eq("id", access.userId).maybeSingle();
  const name = (u?.nickname as string | null) || (u?.name as string | null) || "User";
  return (
    <div className="flex min-h-screen bg-canvas print:bg-white">
      <AccountSidebar userName={name} />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--dash-sidebar-w) md:transition-[margin] p-4 sm:p-6 md:p-12 pt-20 md:pt-12 pb-28 md:pb-12 max-w-6xl print:m-0 print:p-0 print:max-w-none">
        {children}
      </main>
      <MemberSiteBar siteId={access.siteId} status={access.status} />
    </div>
  );
}
