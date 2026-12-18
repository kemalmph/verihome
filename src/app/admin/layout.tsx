import { requireAdminPageOrRedirect } from "@/lib/auth/gate";
import { preloadNavContext } from "@/lib/nav/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPageOrRedirect();
  preloadNavContext();
  return <>{children}</>;
}
