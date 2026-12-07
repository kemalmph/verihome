import { sessionAccount } from "@/lib/auth/member-access";
import { myMarketplaceItems, myMemberSites } from "@/lib/member/account-read";
import { AccountSidebarNav } from "./AccountSidebarNav";

/**
 * The /account sidebar. A server component: it reads the person's sites (for
 * "Tempat saya") and which marketplace pages hold anything, then hands the
 * client menu only names, ids and the member status — nothing staff wrote.
 *
 * `activeHref` is accepted for the pages that still pass it; the menu marks
 * the current page from the URL itself.
 */
export async function AccountSidebar({ userName = "User", isActiveClient = false }: {
  activeHref?: string;
  userName?: string;
  isActiveClient?: boolean;
}) {
  const user = await sessionAccount();
  const [sites, market] = user
    ? await Promise.all([myMemberSites(user.id), myMarketplaceItems(user.id)])
    : [[], null];
  return (
    <AccountSidebarNav
      userName={userName}
      isActiveClient={isActiveClient}
      sites={sites.map((s) => ({ id: s.id, name: s.name, memberStatus: s.memberStatus }))}
      market={market}
    />
  );
}
