import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { getCurrentUser } from "@/lib/supabase/get-current-user";
import { safeNext } from "@/lib/auth/safe-next";
import { LoginForm } from "../login/LoginForm";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * The login panel shown in place of /account and /site to a signed-out
 * visitor (owner, 9 Dec 2026). The proxy rewrites to this page, so the address
 * bar keeps the URL they typed: cosystem.co/account or cosystem.co/site, or a
 * deeper link under either. After signing in they land on that same URL —
 * members on their account, site operators on their site panel.
 *
 * Not linked from anywhere; opening /auth/panel directly is harmless, it is
 * just a sign-in form.
 */
export default async function AreaLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ area?: string; next?: string }>;
}) {
  const { area: rawArea, next: rawNext } = await searchParams;
  const area = rawArea === "site" ? "site" : "account";
  const next = safeNext(rawNext, `/${area}`);
  const lang = await getLocale();

  // A session that arrived between the proxy and here: go where they meant to.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(next);

  const isSite = area === "site";

  return (
    <>
      <Navbar />
      <main className="min-h-[70vh] bg-canvas px-4 py-14">
        <div className="max-w-sm mx-auto">
          <div className="mb-6 text-center">
            <span className="material-symbols-outlined text-brand text-4xl">
              {isSite ? "storefront" : "person"}
            </span>
            <h1 className="text-2xl font-bold text-ink mt-2">
              {t(isSite ? "areaLogin.siteTitle" : "areaLogin.accountTitle", lang)}
            </h1>
            <p className="text-sm text-ink-3 mt-1">
              {t(isSite ? "areaLogin.siteSub" : "areaLogin.accountSub", lang)}
            </p>
          </div>

          <LoginForm
            next={next}
            allowSignup={!isSite}
            googleEnabled={process.env.GOOGLE_AUTH_ENABLED === "true"}
          />

          {isSite && (
            <p className="text-xs text-ink-3 text-center mt-4">{t("areaLogin.noSignup", lang)}</p>
          )}

          <p className="text-xs text-ink-3 text-center mt-6">
            {t(isSite ? "areaLogin.toAccount" : "areaLogin.toSite", lang)}{" "}
            <Link href={isSite ? "/account" : "/site"} className="text-brand-ink font-semibold hover:underline">
              {t(isSite ? "areaLogin.toAccountLink" : "areaLogin.toSiteLink", lang)}
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
