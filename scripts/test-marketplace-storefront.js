#!/usr/bin/env node
/**
 * Marketplace storefront, Tahap 1 (20270101090000) — end-to-end:
 *
 *   1. /p/[slug] shows only units and plans that are ticked AND pass the gate
 *      (a price not marked ESTIMASI, a description, a photo for a unit); a
 *      lease unit and a yearly plan read "mulai dari" with a quote button
 *      that opens the request form (Tahap 2); 404 for a site that is not listed or not active;
 *   2. the photo route opens a listed unit's photo and nothing else: an
 *      unlisted unit, a floor plan, another site's photo, an unknown id;
 *   3. the gate in the actions, through the dashboard as a superadmin: a unit
 *      with an ESTIMASI price is refused with that reason; a unit with a
 *      price, description and photo is listed; a plan without a description
 *      is refused, one with it is listed; unlisting always works;
 *   4. the directory card on /listings links to the storefront.
 *
 *   npx supabase start && npx supabase db reset
 *   node scripts/seed-test-admin.js
 *   PRIVATE_STORAGE=local npm run build && npm run start
 *   node scripts/test-marketplace-storefront.js
 *
 * Exits non-zero on any failure.
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { Client } = require("pg");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const EMAIL = process.env.ADMIN_EMAIL ?? "admin@verihome.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "LocalAdmin!123";
const RUN = Date.now().toString(36);

const pass = [];
const fail = [];
const check = (ok, what) => (ok ? pass : fail).push(what);

// A 1×1 PNG, written where PRIVATE_STORAGE=local reads it.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const putPhoto = (siteId) => {
  const key = `site-photos/${siteId}/${crypto.randomUUID()}.png`;
  const p = path.join(process.cwd(), ".local-private", key);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, PNG);
  return key;
};

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args) => (await q(sql, args))[0];

  const mkSite = (tag, listed, status = "active") =>
    one("insert into sites(name, slug, status, site_type, listed_publicly, address) values ($1,$2,$3,'coworking',$4,'Jl. Etalase 1') returning id, slug, name",
      [`ETALASE-${tag}-${RUN}`, `etalase-${tag}-${RUN}`.toLowerCase(), status, listed]);
  const L = await mkSite("L", true);
  const O = await mkSite("O", true);       // another listed site
  const U = await mkSite("U", false);      // not listed
  const C = await mkSite("C", true, "closed");

  const unit = (s, name, f = {}) => one(
    `insert into lettable_units(site_id, name, unit_type, letting_mode, price, notes, public_description, listed_publicly, status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
    [s.id, name, f.type ?? "meeting_room", f.mode ?? "hourly", f.price ?? 150000, f.notes ?? null,
      f.desc ?? null, f.listed ?? false, f.status ?? "available"]).then((r) => r.id);
  const photo = async (s, kind, unitId) => (await one(
    "insert into site_photos(site_id, kind, unit_id, storage_key) values ($1,$2,$3,$4) returning id",
    [s.id, kind, unitId, putPhoto(s.id)])).id;

  // Shown: listed, priced, described, with a photo.
  const good = await unit(L, "Ruang Rapat Terang", { listed: true, desc: "Muat delapan orang, layar 65 inci." });
  const goodPhoto = await photo(L, "unit", good);
  const lease = await unit(L, "Kantor RO-T", { type: "private_room", mode: "lease", price: 3500000, listed: true, desc: "Kantor privat untuk tim kecil." });
  await photo(L, "unit", lease);
  // Ticked in the database but failing the gate now: left off the page.
  const est = await unit(L, "Ruang Estimasi", { listed: true, desc: "x", notes: "HARGA ESTIMASI — belum disepakati" });
  await photo(L, "unit", est);
  const nophoto = await unit(L, "Ruang Tanpa Foto", { listed: true, desc: "x" });
  // Not ticked.
  const hidden = await unit(L, "Ruang Tersembunyi", { desc: "x" });
  const hiddenPhoto = await photo(L, "unit", hidden);
  const floor = await photo(L, "floor_plan", null);
  const oUnit = await unit(O, "Ruang Situs Lain", { listed: true, desc: "x" });
  const oPhoto = await photo(O, "unit", oUnit);
  // For the actions (section 3).
  const toList = await unit(L, "Studio Siap Tayang", { type: "studio", price: 300000 });
  await photo(L, "unit", toList);
  const toRefuse = await unit(L, "Studio Estimasi", { type: "studio", notes: "HARGA ESTIMASI" });
  await photo(L, "unit", toRefuse);

  const plan = (s, name, f = {}) => one(
    "insert into membership_plans(site_id, name, price, period, notes, listed_publicly, status) values ($1,$2,$3,$4,$5,$6,$7) returning id",
    [s.id, name, f.price ?? 100000, f.period ?? "daily", f.notes ?? null, f.listed ?? false, f.status ?? "active"]).then((r) => r.id);
  await plan(L, "Day Pass Etalase", { listed: true, notes: "Hot desk seharian." });
  await plan(L, "VO Tahunan Etalase", { listed: true, period: "yearly", price: 4800000, notes: "Alamat perusahaan." });
  await plan(L, "Paket Tersembunyi", { notes: "x" });
  await plan(L, "Paket Pensiun", { listed: true, notes: "x", status: "retired" });
  const planNoDesc = await plan(L, "Paket Tanpa Deskripsi", {});
  const planOk = await plan(L, "Mingguan Etalase", { period: "weekly", price: 400000, notes: "Tujuh hari." });

  const get = async (p) => {
    const r = await fetch(BASE + p, { redirect: "manual", headers: { Cookie: "cosystem_locale=id" } });
    return { status: r.status, text: r.status === 200 ? await r.text() : "" };
  };

  // ── 1. the page ─────────────────────────────────────────────────────────
  const page1 = await get(`/p/${L.slug}`);
  check(page1.status === 200, "listed site: /p/[slug] answers 200");
  const has = (s) => page1.text.includes(s);
  check(has("Ruang Rapat Terang") && has("Muat delapan orang"), "a listed unit that passes the gate is shown with its description");
  check(has("Kantor RO-T"), "a listed lease unit is shown");
  check(!has("Ruang Estimasi"), "a ticked unit whose price is marked ESTIMASI is left off");
  check(!has("Ruang Tanpa Foto"), "a ticked unit without a photo is left off");
  check(!has("Ruang Tersembunyi"), "an unticked unit is not shown");
  check(!has("Ruang Situs Lain"), "another site's unit is not shown");
  check(has("Day Pass Etalase") && has("VO Tahunan Etalase"), "listed plans are shown");
  check(!has("Paket Tersembunyi") && !has("Paket Pensiun"), "unticked and retired plans are not shown");
  check(!has("HARGA ESTIMASI") && !has("ESTIMASI"), "internal notes never reach the page");
  check(/mulai dari[\s\S]{0,200}3\.500\.000/.test(page1.text), "a lease unit reads 'mulai dari' its price");
  check(/mulai dari[\s\S]{0,200}4\.800\.000/.test(page1.text), "a yearly plan reads 'mulai dari' its price");
  check(/<a [^>]*data-request-quote[^>]*>/g.test(page1.text)
    && (page1.text.match(/<a [^>]*data-request-quote[^>]*>/g) ?? []).some((tag) => tag.includes(`href="/p/${L.slug}?unit=${lease}#permintaan"`)),
    "the lease unit's quote button opens the request form with the unit picked (Tahap 2)");
  check(page1.text.includes("data-inquiry-form"), "the request form is on the page");
  check(/150\.000[\s\S]{0,120}jam/.test(page1.text), "an hourly unit shows its price per hour");
  check((await get(`/p/${U.slug}`)).status === 404, "a site that is not listed answers 404");
  check((await get(`/p/${C.slug}`)).status === 404, "a listed site that is not active answers 404");
  check((await get("/p/no-such-site-xyz")).status === 404, "an unknown slug answers 404");

  // ── 2. the photo route ──────────────────────────────────────────────────
  const ph = async (slug, id) => (await fetch(`${BASE}/api/p/${slug}/photo?id=${id}`, { redirect: "manual" })).status;
  check(await ph(L.slug, goodPhoto) === 200, "photo route: a listed unit's photo opens");
  check(await ph(L.slug, hiddenPhoto) === 404, "photo route: an unlisted unit's photo is not-found");
  check(await ph(L.slug, floor) === 404, "photo route: a floor plan is not-found");
  check(await ph(L.slug, oPhoto) === 404, "photo route: another site's photo under this slug is not-found");
  check(await ph(U.slug, goodPhoto) === 404, "photo route: under an unlisted site's slug, not-found");
  check(await ph(L.slug, crypto.randomUUID()) === 404, "photo route: an unknown id is not-found");
  check(await ph(L.slug, "not-a-uuid") === 404, "photo route: a malformed id is not-found");

  // ── 3. the gate, through the dashboard ──────────────────────────────────
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });

  await page.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.locator("form").filter({ has: page.locator('input[name="password"]') }).first()
    .locator('button[type="submit"]').click();
  await page.waitForTimeout(2500);

  await page.goto(`${BASE}/site/${L.slug}/facilities`);
  const listingFlow = async (name, desc) => {
    await page.click(`[data-unit-listing-toggle="${name}"]`);
    const form = page.locator(`[data-unit-listing="${name}"]`);
    await form.locator('textarea[name="public_description"]').fill(desc);
    await form.locator('input[name="listed"]').check();
    await form.locator('button[type="submit"]').click();
    return form;
  };
  const refused = await listingFlow("Studio Estimasi", "Studio podcast.");
  await refused.locator("[data-listing-error]").waitFor({ timeout: 10000 });
  check(/ESTIMASI/.test(await refused.locator("[data-listing-error]").innerText()), "unit gate: an ESTIMASI price is refused, and says so");
  const r1 = await one("select listed_publicly, public_description from lettable_units where id=$1", [toRefuse]);
  check(r1.listed_publicly === false && r1.public_description === "Studio podcast.", "unit gate: refused stays unlisted, the description is kept");
  await refused.locator('button:has-text("Batal")').click();

  await listingFlow("Studio Siap Tayang", "Studio rekaman kedap suara.");
  await page.waitForFunction(() => !document.querySelector('[data-unit-listing="Studio Siap Tayang"]'), null, { timeout: 10000 });
  const r2 = await one("select listed_publicly, public_description from lettable_units where id=$1", [toList]);
  check(r2.listed_publicly === true && r2.public_description === "Studio rekaman kedap suara.", "unit gate: a unit with price, description and photo is listed");
  check((await get(`/p/${L.slug}`)).text.includes("Studio Siap Tayang"), "the newly listed unit appears on the storefront");

  await page.goto(`${BASE}/site/${L.slug}/prices`);
  await page.locator('[data-plan-listing="Paket Tanpa Deskripsi"] input[type="checkbox"]').check();
  await page.locator('[data-plan-listing="Paket Tanpa Deskripsi"] [data-listing-error]').waitFor({ timeout: 10000 });
  check(/Deskripsi/.test(await page.locator('[data-plan-listing="Paket Tanpa Deskripsi"] [data-listing-error]').innerText()), "plan gate: a plan without a description is refused, and says so");
  check((await one("select listed_publicly from membership_plans where id=$1", [planNoDesc])).listed_publicly === false, "plan gate: refused stays unlisted");
  await page.locator('[data-plan-listing="Mingguan Etalase"] input[type="checkbox"]').check();
  await page.waitForTimeout(1500);
  check((await one("select listed_publicly from membership_plans where id=$1", [planOk])).listed_publicly === true, "plan gate: a plan with price and description is listed");
  await page.locator('[data-plan-listing="Mingguan Etalase"] input[type="checkbox"]').uncheck();
  await page.waitForTimeout(1500);
  check((await one("select listed_publicly from membership_plans where id=$1", [planOk])).listed_publicly === false, "unlisting a plan always works");

  // ── 4. the directory card ───────────────────────────────────────────────
  await page.goto(`${BASE}/listings`);
  const card = page.locator(`[data-directory-site="${L.name}"] [data-directory-storefront]`);
  check(await card.getAttribute("href") === `/p/${L.slug}`, "the directory card links to the storefront");

  await page.goto(`${BASE}/p/${L.slug}`);
  await page.waitForSelector("[data-storefront-unit]");
  const broken = await page.$$eval("[data-storefront] img", (imgs) => imgs.filter((i) => !i.complete || i.naturalWidth === 0).length);
  check(broken === 0, "every image on the storefront loads");
  check(errors.length === 0, `no page errors or 5xx (${errors.join("; ")})`);

  await browser.close();
  await q("delete from site_photos where site_id = any($1::uuid[])", [[L.id, O.id, U.id, C.id]]);
  await db.end();

  for (const p of pass) console.log(`  ok   ${p}`);
  for (const f of fail) console.log(`  FAIL ${f}`);
  console.log(`\n${pass.length} passed, ${fail.length} failed`);
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
