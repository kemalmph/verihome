import type { ReactNode } from "react";
import { DashboardUserMenu } from "@/components/layout/DashboardUserMenu";

/**
 * Display only: adds the user button at the top right of the customer area,
 * the same one /admin, /site, /survey and /owner get from AppSidebar. Each
 * /account page still checks the session itself.
 */
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <DashboardUserMenu />
    </>
  );
}
