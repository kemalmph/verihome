import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LAST_SITE_COOKIE, SIDEBAR_COOKIE_MAX_AGE } from "@/lib/sidebar/config";
import { siteSlugFromPath } from "@/lib/nav/menu";
import { countingFetch } from "@/lib/supabase/count-fetch";

/**
 * /site holds the coworking operator pages. They are staff-only, like /admin,
 * and were under it until the URLs were shortened — so it belongs here too.
 * Leaving it out would not have opened the data (every page and every action
 * calls requirePermission), but a signed-out visitor would have met an error
 * instead of the login page.
 */
// This proxy only asks "signed in?". It cannot ask "is staff?": staff_roles has
// no policy for anon/authenticated (service-role only) and the proxy holds the
// anon key. The role check is the /admin and /site layouts (any staff role may
// enter); each page and action then enforces its own permission.
const PROTECTED_PREFIXES = ["/account", "/admin", "/site"];

/**
 * Areas that show their own login panel, at their own URL, to a signed-out
 * visitor (owner, 9 Dec 2026): cosystem.co/account for members, cosystem.co/site
 * for site staff and owners. A rewrite, not a redirect, so the address stays
 * what they typed and signing in returns them to it. /admin keeps its
 * separate /admin-login.
 */
const PANEL_AREAS = ["/account", "/site"] as const;

function inArea(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      ...(countingFetch ? { global: { fetch: countingFetch } } : {}),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session — do not remove this call. getClaims() refreshes an
  // expired session like getUser() did, then verifies the access token
  // against the project's public signing key here, without a round trip to
  // Supabase Auth (src/lib/auth/session.ts has the trade-off).
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? claimsData.claims : null;

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  const isAdminLogin = pathname === "/admin-login";

  if (isProtected && !isAdminLogin && !user) {
    const area = PANEL_AREAS.find((p) => inArea(pathname, p));
    if (area) {
      const panelUrl = request.nextUrl.clone();
      panelUrl.pathname = "/auth/panel";
      panelUrl.search = "";
      panelUrl.searchParams.set("area", area.slice(1));
      panelUrl.searchParams.set("next", pathname + request.nextUrl.search);
      const rewrite = NextResponse.rewrite(panelUrl, { request });
      // Keep whatever the session refresh set (an expired session's cookies
      // being cleared, for one).
      supabaseResponse.cookies.getAll().forEach((c) => rewrite.cookies.set(c));
      return rewrite;
    }
    if (inArea(pathname, "/admin")) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/admin-login";
      redirectUrl.search = "";
      return NextResponse.redirect(redirectUrl);
    }
  }

  // Remember the site last opened, for the sidebar's active site off site
  // pages (AppSidebar). Set on the response only; a forged value merely picks
  // which of the viewer's own sites the menu opens on.
  const siteSlug = user ? siteSlugFromPath(pathname) : null;
  if (siteSlug && request.cookies.get(LAST_SITE_COOKIE)?.value !== siteSlug) {
    supabaseResponse.cookies.set(LAST_SITE_COOKIE, siteSlug, {
      path: "/", maxAge: SIDEBAR_COOKIE_MAX_AGE, sameSite: "lax",
    });
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
