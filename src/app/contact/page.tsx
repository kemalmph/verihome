import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { getLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

const CONTACT_EMAIL = "team@cosystem.co";

export async function generateMetadata() {
  const lang = await getLocale();
  return {
    title: t("contact.metaTitle", lang),
    description: t("contact.metaDesc", lang),
  };
}

/**
 * The route every CTA on the homepage points at.
 *
 * The email is team@cosystem.co (owner, 7 Dec 2026; was contact@, briefly connect@). The
 * WhatsApp button renders only when NEXT_PUBLIC_WHATSAPP holds a number —
 * a button that opens a chat with nobody is worse than no button, because
 * the visitor blames themselves and leaves.
 */
export default async function ContactPage() {
  const lang = await getLocale();
  // The public contact address (owner, 3 Dec 2026).
  const email = CONTACT_EMAIL;

  // Digits only: wa.me rejects spaces, dashes and a leading +.
  const waRaw = process.env.NEXT_PUBLIC_WHATSAPP ?? "";
  const wa = waRaw.replace(/[^\d]/g, "") || null;

  return (
    <>
      <Navbar />
      <main className="bg-canvas min-h-[70vh]">
        <div className="max-w-5xl mx-auto px-4 md:px-16 py-16 md:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-ink">
            {t("nav.contact", lang)}
          </p>
          <h1 className="mt-3 text-3xl md:text-4xl font-bold text-ink max-w-2xl">
            {t("contact.title", lang)}
          </h1>
          <p className="mt-4 text-ink-2 text-lg max-w-2xl">
            {t("contact.sub", lang)}
          </p>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-line-strong rounded-2xl p-8">
              <span className="material-symbols-outlined text-brand-ink text-3xl">
                apartment
              </span>
              <h2 className="mt-4 text-xl font-bold text-ink">
                {t("contact.registerTitle", lang)}
              </h2>
              <p className="mt-3 text-ink-2 leading-relaxed">
                {t("contact.registerBody", lang)}
              </p>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="mt-6 inline-block px-5 py-3 rounded-lg bg-brand text-white font-semibold hover:bg-brand-strong transition-colors"
              >
                {t("contact.registerCta", lang)}
              </a>
            </div>

            <div className="bg-white border border-line-strong rounded-2xl p-8">
              <span className="material-symbols-outlined text-brand-ink text-3xl">
                support_agent
              </span>
              <h2 className="mt-4 text-xl font-bold text-ink">
                {t("contact.talkTitle", lang)}
              </h2>
              <p className="mt-3 text-ink-2 leading-relaxed">
                {t("contact.talkBody", lang)}
              </p>

              <div className="mt-6 space-y-3">
                {wa && (
                  <a
                    href={`https://wa.me/${wa}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 text-brand-ink font-semibold hover:underline"
                  >
                    <span className="material-symbols-outlined">chat</span>
                    WhatsApp
                  </a>
                )}
                {email && (
                  <a
                    href={`mailto:${email}`}
                    className="flex items-center gap-3 text-brand-ink font-semibold hover:underline"
                  >
                    <span className="material-symbols-outlined">mail</span>
                    {email}
                  </a>
                )}
                {!wa && !email && (
                  <p className="text-sm text-ink-3">
                    {t("contact.noChannels", lang)}
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>
      </main>
      <Footer />
    </>
  );
}
