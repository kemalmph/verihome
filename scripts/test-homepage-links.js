#!/usr/bin/env node
/**
 * Every link on the public pages must land somewhere.
 *
 * The copy this homepage was written from pointed at /listing — singular,
 * and a route that has never existed. The old footer pointed at /about,
 * /terms, /privacy and /cookies, none of which existed either: four 404s
 * sitting at the bottom of every page, for months, because nobody clicks
 * their own footer.
 *
 * So this walks every internal link the public pages render and asks for it.
 * A marketing page whose buttons 404 is worse than no marketing page: the
 * visitor concludes the product is broken, and they are not wrong to.
 *
 *   npm run build && npm run start
 *   node scripts/test-homepage-links.js
 */
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const PAGES = ["/", "/for-operators", "/about", "/contact", "/listings", "/terms", "/privacy"];

const pass = [];
const fail = [];
const check = (ok, what) => (ok ? pass : fail).push(what);

(async () => {
  const browser = await chromium.launch();
  // Pinned to Indonesian. This suite asserts on link labels, and since the
  // EN/ID switch went in those labels depend on the visitor's language —
  // which, with no cookie, follows the browser (Indonesian → ID, else EN). Leaving it to
  // Playwright's default would make a link test fail over a language change.
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addCookies([{ name: "cosystem_locale", value: "id", url: BASE }]);
  const page = await context.newPage();
  const serverErrors = [];
  page.on("response", (r) => { if (r.status() >= 500) serverErrors.push(`${r.status()} ${r.url()}`); });

  const seen = new Set();

  for (const path of PAGES) {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    check(res?.status() === 200, `${path} → ${res?.status()}`);

    const hrefs = await page.locator("a[href]").evaluateAll((as) =>
      as.map((a) => a.getAttribute("href")).filter(Boolean),
    );
    for (const h of hrefs) {
      // Internal paths only. An anchor is checked as a target id below, and
      // external links are not this test's business.
      if (!h.startsWith("/") || h.startsWith("//")) continue;
      seen.add(h.split("#")[0] || "/");
    }
  }

  check(seen.size > 5, `mengumpulkan ${seen.size} tautan internal yang berbeda`);

  for (const href of [...seen].sort()) {
    const res = await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
    const landed = new URL(page.url()).pathname;
    const ok = res?.status() === 200 || (res?.status() === 307 && landed === "/admin-login");
    check(ok, `${href} → ${res?.status()}${landed !== href ? ` (${landed})` : ""}`);
  }

  // ── anchors in the nav must point at ids that exist ───────────────────────
  //
  // Since 7 Dec 2026 the Product/Solutions anchors live on /for-operators,
  // the old homepage; the homepage itself is the ecosystem page.
  //
  // The previous menu linked #how-it-works and #neighborhoods; neither id was
  // on the page, so both scrolled nowhere and looked like a dead button.
  await page.goto(`${BASE}/for-operators`, { waitUntil: "domcontentloaded" });

  // Some of these anchors live inside the "Produk" dropdown and are not in
  // the DOM until it opens. Collecting without opening it would silently
  // stop checking them — a menu that folds links away must not also fold
  // away the test that proves they land somewhere.
  const fitur = page.locator('button:has-text("Produk")').first();
  check(await fitur.count() > 0, 'tombol "Produk" ada di nav');
  await fitur.click();
  // :visible and .first(): this link now exists twice — once in the desktop
  // "Produk" dropdown and once in the phone menu, whose <details> keeps its
  // contents in the DOM while closed. At this viewport only the desktop one
  // is on screen, and an unqualified locator matches both and fails strict
  // mode.
  await page
    .locator('a[href="/for-operators#platform"]:visible')
    .first()
    .waitFor({ state: "visible", timeout: 5000 });

  const anchors = await page.locator('a[href^="/for-operators#"], a[href^="#"]').evaluateAll((as) =>
    [...new Set(as.map((a) => a.getAttribute("href").split("#")[1]).filter(Boolean))],
  );
  check(anchors.length > 0, `menemukan ${anchors.length} anchor di halaman depan`);
  for (const id of anchors) {
    // Attribute selector, not `#id`: an id with a hyphen or digit start
    // needs escaping in CSS, and CSS.escape lives in the browser, not here.
    const exists = await page.locator(`[id="${id}"]`).count().catch(() => 0);
    check(exists > 0, `anchor #${id} punya target di halaman`);
  }

  // The homepage hero sends members to /account and site staff to /site.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });

  // Since 10 Dec 2026 the homepage is one hero and nothing else (owner):
  // one section in <main>, the photo filling the first screen, a
  // transparent navbar on top of it.
  const sections = await page.locator("main section").count();
  check(sections === 1, `homepage hanya satu section hero (${sections})`);
  const hero = await page.locator("main section").first().boundingBox();
  check(hero && Math.round(hero.height) >= 1000, `hero memenuhi layar (${hero && Math.round(hero.height)}px dari 1000)`);
  const headerBg = await page.locator('header[data-tone="hero"]').evaluate((h) => getComputedStyle(h).backgroundColor).catch(() => "no header");
  check(headerBg === "rgba(0, 0, 0, 0)", `navbar homepage transparan (${headerBg})`);
  // Hero buttons: the two doors in (owner, 9 Dec 2026).
  const heroMember = await page.locator('main a:has-text("Masuk Member")').first().getAttribute("href");
  const heroSite = await page.locator('main a:has-text("Masuk Operator Site")').first().getAttribute("href");
  check(heroMember === "/account", `"Masuk Member" (hero) → ${heroMember}`);
  check(heroSite === "/site", `"Masuk Operator Site" (hero) → ${heroSite}`);

  // The two busiest buttons of the operator page, by name, go where the brief says.
  await page.goto(`${BASE}/for-operators`, { waitUntil: "domcontentloaded" });
  // No self-serve trial and no pricing page yet, so both go to the team. The
  // hero's one button is "Kontak Kami" since 28 Nov 2026 (was "Coba Gratis",
  // beside a "Lihat Demo" that is gone).
  const trial = await page.locator('main a:has-text("Kontak Kami")').first().getAttribute("href");
  const demo = await page.locator('main a:has-text("Lihat Demo")').count();
  const talk = await page.locator('a:has-text("Hubungi Kami")').first().getAttribute("href");
  const listing = await page.locator('footer a:has-text("Marketplace")').first().getAttribute("href");
  const listProp = await page.locator('footer a[href="/list-your-property"]').count();
  const headerMarket = await page.locator('header a[href="/listings"]').count();
  check(trial === "/contact", `"Kontak Kami" (hero) → ${trial}`);
  check(demo === 0, `tombol "Lihat Demo" sudah tidak ada (${demo})`);
  check(talk === "/contact", `"Hubungi Kami" → ${talk}`);
  // The marketplace left the header on 1 Dec 2026 and came back with the
  // ecosystem homepage on 7 Dec 2026; it also stays in the footer.
  check(listing === "/listings", `"Marketplace" (footer) → ${listing} (bukan /listing)`);
  check(listProp > 0, `"Daftarkan Properti" ada di footer (${listProp})`);
  check(headerMarket > 0, `header menautkan /listings (${headerMarket})`);

  check(serverErrors.length === 0, `tidak ada 5xx (${serverErrors.slice(0, 3).join(" | ") || "none"})`);

  await browser.close();

  console.log(`\nPASS ${pass.length}`);
  for (const p of pass) console.log(`  ok   ${p}`);
  if (fail.length) {
    console.log(`\nFAIL ${fail.length}`);
    for (const f of fail) console.log(`  FAIL ${f}`);
  }
  process.exit(fail.length ? 1 : 0);
})().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(2);
});
