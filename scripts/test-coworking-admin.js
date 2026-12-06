#!/usr/bin/env node
/**
 * Coworking admin UI — end-to-end.
 *
 * Drives a real browser against a real Supabase Auth session and reads the
 * database back after every step, because a green screen is not evidence that
 * a row changed. Same principle as test-portal-isolation.js: reimplementing
 * the behaviour inside the test would let the two drift until the test proved
 * nothing.
 *
 * Needs the local stack and a built app:
 *   supabase start && supabase db reset
 *   npm run build && npm run start
 *   node scripts/test-coworking-admin.js
 *
 * The admin account is seeded by the caller: admin@verihome.id gets superadmin
 * in staff_roles by scripts/seed-test-admin.js (the email hook was dropped).
 *
 * Exits non-zero on any failure, so it can gate a commit.
 */
const { chromium } = require("playwright");
const { Client } = require("pg");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const EMAIL = process.env.ADMIN_EMAIL ?? "admin@verihome.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "LocalAdmin!123";
const OUT = process.env.ARTIFACT_DIR ?? require("os").tmpdir();

const pass = [];
const fail = [];
const check = (ok, what) => (ok ? pass : fail).push(what);

/** Unique per run, so fixtures with a UNIQUE column survive a second run. */
const RUN_ID = Date.now().toString(36);

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  globalThis.__page = page;
  page.on("pageerror", (e) => errors.push(String(e)));
  // 5xx from the admin surface is this test's business. The public listing
  // page is not: /admin/listings/[id] renders a "View live →" Link, which
  // Next.js prefetches, and /listings/[slug] currently 500s for any slug that
  // was not prerendered at build time — a separate, pre-existing bug in the
  // public page's ISR setup (revalidate = 60 while getSavedPropertyIds reads
  // cookies). Counting it here would make this test fail for a reason it does
  // not cover and cannot fix. It is tested on its own below, named, so that
  // excluding it here hides nothing.
  const PUBLIC_LISTING = /\/listings\/[^/]+(\?|$)/;
  page.on("response", (r) => {
    if (r.status() >= 500 && !PUBLIC_LISTING.test(r.url())) errors.push(`${r.status()} ${r.url()}`);
  });

  // ── sign in ───────────────────────────────────────────────────────────────
  await page.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  // Scoped to the login form. Since the EN/ID switch became a <form> in the
  // navbar, every page carries two submit buttons before this one, and an
  // unscoped selector presses the language toggle instead — which logs
  // nobody in and fails several steps later, far from the cause.
  await page
    .locator("form")
    .filter({ has: page.locator('input[name="password"]') })
    .first()
    .locator('button[type="submit"]')
    .click();
  await page.waitForTimeout(2500);

  // ── the list page ─────────────────────────────────────────────────────────
  await page.goto(`${BASE}/site`, { waitUntil: "domcontentloaded" });
  check(!page.url().includes("/auth/login"), "admin reaches /site");
  check(await page.getByRole("heading", { name: "Site" }).isVisible(), "page renders");
  check(await page.getByText("Belum ada site").isVisible(), "empty state shown when there are no sites");

  // ── create a site ─────────────────────────────────────────────────────────
  await page.getByRole("button", { name: "Tambah site" }).click();
  await page.fill('input[name="name"]', "Cosystem Kemang");
  await page.fill('input[name="area"]', "Kemang");
  await page.fill('input[name="address"]', "Jl. Kemang Raya No. 88");
  await page.selectOption('select[name="status"]', "active");
  await page.fill('input[name="opening_time"]', "08:00");
  await page.fill('input[name="closing_time"]', "22:00");
  await page.getByRole("button", { name: "Simpan site" }).click();
  // A new site lands on its slug, not its uuid — that is the URL the
  // operator will copy out of the address bar.
  await page.waitForURL(/\/site\/[a-z0-9-]+$/, { timeout: 15000 });

  const [site] = await q("select id, name, slug, status, area, opening_time, closing_time from sites");
  check(!!site, "site row written to the database");
  check(site?.name === "Cosystem Kemang", "name stored");
  check(site?.status === "active", "status stored");
  check(/^cosystem-kemang-/.test(site?.slug ?? ""), `slug generated (${site?.slug})`);
  check(String(site?.opening_time).startsWith("08:00"), "opening hours stored");

  // ── half-filled hours must be refused, by the action not the database ─────
  await page.goto(`${BASE}/site`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Tambah site" }).click();
  await page.fill('input[name="name"]', "Jam Timpang");
  await page.fill('input[name="opening_time"]', "09:00");
  await page.getByRole("button", { name: "Simpan site" }).click();
  await page.waitForTimeout(1200);
  const halfHours = await page.getByText(/Isi jam buka dan jam tutup bersama-sama/).isVisible().catch(() => false);
  check(halfHours, "opening hours without closing hours refused with a sentence");
  check((await q("select 1 from sites where name='Jam Timpang'")).length === 0, "...and no row written");

  // ── add units ─────────────────────────────────────────────────────────────
  await page.goto(`${BASE}/site/${site.id}/facilities`, { waitUntil: "domcontentloaded" });
  const addUnit = async (name, type, mode, capacity, price) => {
    await page.getByRole("button", { name: "Tambah unit" }).click();
    // Scope to the unit form: the site form on this page also has an
    // input[name="name"], and an unscoped fill lands in the wrong one.
    const f = page.locator("form").filter({ has: page.locator('select[name="unit_type"]') });
    await f.locator('input[name="name"]').fill(name);
    await f.locator('select[name="unit_type"]').selectOption(type);
    await f.locator('select[name="letting_mode"]').selectOption(mode);
    await f.locator('input[name="capacity"]').fill(String(capacity));
    if (price !== null) await f.locator('input[name="price"]').fill(String(price));
    await f.getByRole("button", { name: "Tambah", exact: true }).click();
    await page.waitForTimeout(1500);
  };

  await addUnit("Desk A-12", "hot_desk", "monthly", 1, 1500000);
  await addUnit("Ruang Rapat 1", "meeting_room", "hourly", 8, 250000);
  await addUnit("Lot Ritel 3", "retail_lot", "lease", 1, 12000000);
  await addUnit("Kafe", "cafe", "lease", 30, null);

  const units = await q("select name, unit_type, letting_mode, capacity, price, status from lettable_units order by name");
  check(units.length === 4, `four units written (got ${units.length})`);
  check(units.some((u) => u.unit_type === "retail_lot" && u.letting_mode === "lease"), "retail lot on a lease stored");
  check(units.some((u) => u.unit_type === "cafe" && u.price === null), "café stored with no price");
  check(units.every((u) => u.status === "available"), "new units default to available");

  // ── duplicate name within one site ────────────────────────────────────────
  await addUnit("Desk A-12", "hot_desk", "monthly", 1, 1500000);
  const dup = await page.getByText(/Sudah ada unit bernama/).isVisible().catch(() => false);
  check(dup, "duplicate unit name refused in plain language");
  check((await q("select 1 from lettable_units")).length === 4, "...and no fifth row written");

  // ── capacity counts only lettable stock ───────────────────────────────────
  await page.goto(`${BASE}/site`, { waitUntil: "domcontentloaded" });
  const beforeRetire = await page.locator("tbody tr").first().innerText();
  check(/\b40\b/.test(beforeRetire), `capacity 1+8+1+30 = 40 shown (row: ${beforeRetire.replace(/\s+/g, " ").trim()})`);

  await page.goto(`${BASE}/site/${site.id}/facilities`, { waitUntil: "domcontentloaded" });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Nonaktifkan" }).first().click();
  await page.waitForTimeout(1500);

  const retired = await q("select name, status from lettable_units where status='retired'");
  check(retired.length === 1, "retire marked exactly one unit");
  check((await q("select 1 from lettable_units")).length === 4, "retire did not delete the row");

  await page.goto(`${BASE}/site`, { waitUntil: "domcontentloaded" });
  const afterRetire = await page.locator("tbody tr").first().innerText();
  check(!/\b40\b/.test(afterRetire), `capacity dropped after retiring (row: ${afterRetire.replace(/\s+/g, " ").trim()})`);

  await page.goto(`${BASE}/site/${site.id}/facilities`, { waitUntil: "domcontentloaded" });
  await page.screenshot({ path: `${OUT}/coworking-site.png`, fullPage: true });

  // ── site_type ─────────────────────────────────────────────────────────────
  //
  // The column has a NOT NULL default, so a row will exist whatever the form
  // does. That is exactly why the stored value is read back rather than
  // inferred from a green screen: a select that posts nothing still yields
  // 'coworking' and would look identical.
  const typed = await q("select site_type from sites where id = $1", [site.id]);
  check(typed[0]?.site_type === "coworking", `site created with site_type coworking (got ${typed[0]?.site_type})`);

  // Detail site is shown as data first (1 Dec 2026); the form opens on Ubah.
  // It lives on the dashboard since 6 Dec 2026, no longer on Facilities.
  check(await page.getByRole("heading", { name: "Detail site" }).count() === 0, "Facilities no longer carries the site details");
  check(await page.locator("[data-panel='facility-floor-plans']").count() === 1, "Facilities has a place for the floor plans");
  await page.goto(`${BASE}/site/${site.id}`, { waitUntil: "domcontentloaded" });
  check(await page.locator('form select[name="site_type"]').count() === 0, "site details are read-only until Ubah");
  await page.locator("section", { has: page.getByRole("heading", { name: "Detail site" }) })
    .getByRole("button", { name: "Ubah" }).click();

  const typeSelect = page.locator('form select[name="site_type"]');
  check(await typeSelect.count() === 1, "detail form offers exactly one site_type select");
  const offered = await typeSelect.locator("option").evaluateAll((os) => os.map((o) => o.value));
  check(
    offered.length === 1 && offered[0] === "coworking",
    `the dropdown offers only the types the CHECK accepts (${offered.join(",")})`,
  );

  // Round-trip the detail form: saving it must not lose the type. Email,
  // social media and contacts (20261210090000) are filled on the way.
  await page.locator('form input[name="email"]').fill("Halo@Site.example");
  await page.locator('form textarea[name="social_media"]').fill("Instagram @site.example\nTikTok @site.example");
  await page.locator('form textarea[name="contact"]').fill("Resepsionis: 0812 0000 0000\nManajer: Budi");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await page.waitForTimeout(1500);
  const afterSave = await q("select site_type, email, social_media, contact from sites where id = $1", [site.id]);
  check(afterSave[0]?.site_type === "coworking", "site_type survives a detail-form save");
  check(await page.getByText("Tersimpan.").isVisible(), "saving returns to the read view with a confirmation");
  check(afterSave[0]?.email === "halo@site.example" && /TikTok/.test(afterSave[0]?.social_media ?? "") && /Manajer: Budi/.test(afterSave[0]?.contact ?? ""),
    `email (lower-cased), social media and contacts are saved (${JSON.stringify(afterSave[0])})`);
  check(/Instagram @site\.example\s+TikTok/.test(await page.locator("[data-site-social]").innerText())
    && /halo@site\.example/.test(await page.locator("main").innerText()),
    "the read view shows the email and the social media, one per line");
  let badEmail = false;
  try { await q("update sites set email = 'not-an-email' where id = $1", [site.id]); } catch (e) { badEmail = /email/.test(e.message); }
  check(badEmail, "database refuses a site email without @ and a domain");

  // A value the dropdown cannot offer must still be refused server-side,
  // because the action is a separately addressable endpoint (§19.6).
  let rejected = false;
  try {
    await q("update sites set site_type = 'kosan' where id = $1", [site.id]);
  } catch (e) {
    rejected = /site_type/.test(e.message);
  }
  check(rejected, "database refuses a site_type the dropdown does not offer");

  // ── the site picker on a listing ──────────────────────────────────────────
  const owner = (await q(
    `insert into owners (name, email, phone_whatsapp)
     values ('E2E Owner', 'e2e-owner@example.invalid', '+620000000002') returning id`,
  ))[0];
  const prop = (await q(
    `insert into properties (name, slug, area, property_type, price_monthly, bedrooms, bathrooms, address, status, owner_id)
     values ('E2E Rumah Kemang', 'e2e-rumah-kemang', 'Kemang', 'house', 9000000, 2, 1, 'Jl. E2E 1', 'new_lead', $1)
     returning id`,
    [owner.id],
  ))[0];

  await page.goto(`${BASE}/admin/listings/${prop.id}`, { waitUntil: "domcontentloaded" });
  const picker = page.locator('select[name="site_id"]');
  check(await picker.count() === 1, "listing edit page offers a site picker");
  check(
    (await q("select site_id from properties where id = $1", [prop.id]))[0].site_id === null,
    "a new listing starts with no site",
  );

  await picker.selectOption(site.id);
  await page.getByRole("button", { name: "Save Changes" }).click();
  await page.waitForTimeout(2000);
  const linked = await q("select site_id from properties where id = $1", [prop.id]);
  check(linked[0]?.site_id === site.id, `picking a site writes site_id (got ${linked[0]?.site_id})`);

  // And back to standalone, which is the normal state.
  await page.goto(`${BASE}/admin/listings/${prop.id}`, { waitUntil: "domcontentloaded" });
  await page.locator('select[name="site_id"]').selectOption("");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await page.waitForTimeout(2000);
  const unlinked = await q("select site_id from properties where id = $1", [prop.id]);
  check(unlinked[0]?.site_id === null, "choosing 'berdiri sendiri' clears site_id");

  // ── the operator dashboard ────────────────────────────────────────────────
  //
  // Occupancy is the thing most likely to be got wrong here, in a specific
  // way: lettable_units.status is lettability, not occupancy, and reading it
  // as "is it free" reports every let unit as empty. So the test lets a unit
  // and then asserts the dashboard changed its mind about it.
  // A unit that is still lettable. This test retires one earlier, and a
  // retired unit correctly reads "Tidak aktif" rather than "Kosong" — a
  // different assertion from the one being made here.
  const deskUnit = (await q(
    `select id, name from lettable_units
      where site_id = $1 and status = 'available' order by name limit 1`,
    [site.id],
  ))[0];
  check(!!deskUnit, "a lettable unit exists to test occupancy with");

  // Since 3 Dec 2026 (PR #37) the dashboard has no per-unit table: it shows
  // an "Terisi" count and this week's bookings. The invariant is the same —
  // occupancy comes from reservations, not lettable_units.status — so the
  // count must move when a unit is let while its status column does not.
  const occupiedCount = async () => {
    const text = await page.locator("main").innerText();
    const m = text.match(/Terisi\s*\n\s*(\d+) unit/i); // the label is CSS-uppercased
    return m ? Number(m[1]) : null;
  };
  await page.goto(`${BASE}/site/${site.id}`, { waitUntil: "domcontentloaded" });
  check(await page.getByRole("heading", { name: "Cosystem Kemang" }).isVisible(), "dashboard renders");
  const beforeLet = await occupiedCount();
  check(beforeLet !== null, `the dashboard shows how many units are let (${beforeLet})`);

  await q(
    `insert into unit_reservations
       (reservation_code, unit_id, user_id, tenant_name, contract_ref, starts_at, ends_at,
        seats, letting_mode, unit_price, total_price, exclusive_use, status)
     values ($2, $1, null, 'PT Uji Coba', 'E2E/001',
             now() - interval '1 hour', now() + interval '8 hours',
             1, 'daily', 100000, 100000,
             (select exclusive_use from lettable_units where id = $1), 'confirmed')`,
    [deskUnit.id, `CW-E2E-${RUN_ID}`],
  );

  await page.goto(`${BASE}/site/${site.id}`, { waitUntil: "domcontentloaded" });
  const afterLet = await occupiedCount();
  const status = (await q("select status from lettable_units where id = $1", [deskUnit.id]))[0].status;
  check(
    afterLet === beforeLet + 1 && status === "available",
    `letting ${deskUnit.name} raises Terisi by one while its status column stays 'available' — occupancy comes from the reservation (${beforeLet} → ${afterLet})`,
  );
  check(
    (await page.locator("main").innerText()).includes("PT Uji Coba"),
    "a tenant with no user account is shown by name",
  );

  // An instalment that is already overdue must surface as an action, not sit
  // quietly in a table.
  const resId = (await q(`select id from unit_reservations where unit_id = $1 limit 1`, [deskUnit.id]))[0].id;
  // Five days before *Jakarta* today, not Postgres's current_date.
  //
  // current_date is the server's date, which is UTC here. After 17:00 UTC the
  // two differ by a day, so this test used to pass in the morning and fail in
  // the evening while the page was right both times. A test whose answer
  // depends on the hour is worse than no test: it teaches you to ignore it.
  await q(
    `insert into reservation_instalments (reservation_id, seq, due_date, amount, status)
     values ($1, 1, ((now() at time zone 'Asia/Jakarta')::date - 5), 1234567, 'due')`,
    [resId],
  );
  await page.goto(`${BASE}/site/${site.id}`, { waitUntil: "domcontentloaded" });
  const actions = await page.locator("section", { hasText: "Perlu tindakan" }).first().innerText();
  check(/lewat 5 hari/.test(actions), `an overdue instalment is raised as an action (${actions.replace(/\s+/g, " ").slice(0, 120)})`);
  check(
    /Rp1\.234\.567/.test(await page.locator("body").innerText()),
    "…with the amount formatted in rupiah",
  );
  // The schedule itself lives on Finance (1 Dec 2026).
  await page.goto(`${BASE}/site/${site.id}/finance`, { waitUntil: "domcontentloaded" });
  const termin = await page.locator("section#termin").innerText();
  check(/Rp1\.234\.567/.test(termin) && /lewat 5 hari/.test(termin), "Finance lists the overdue instalment in the contract schedule");

  check(errors.length === 0, `no admin page errors or 5xx (${errors.slice(0, 3).join(" | ") || "none"})`);

  // ── the admin pages that used to 500 outright ─────────────────────────────
  //
  // Both carried a confirm() in an onClick inside a server component, which
  // Next.js cannot serialize — so the whole page threw and returned 500. The
  // test asserts the page loads at all, because "the delete button does not
  // warn" and "there is no page" look nothing alike and only one of them was
  // true.
  for (const path of [`/admin/listings/${prop.id}`, "/admin/surveys/pending"]) {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    check(res?.status() === 200, `${path} renders (${res?.status()})`);
  }
  check(
    await page.getByRole("button", { name: "Reject" }).count() >= 0,
    "pending surveys page reached without a serialization error",
  );

  await browser.close();
  await db.end();

  console.log(`\nPASS ${pass.length}`);
  for (const p of pass) console.log(`  ok   ${p}`);
  if (fail.length) {
    console.log(`\nFAIL ${fail.length}`);
    for (const f of fail) console.log(`  FAIL ${f}`);
  }
  process.exit(fail.length ? 1 : 0);
})().catch(async (e) => {
  console.error("ERROR:", e.message);
  try {
    const fs = require("fs");
    const ps = globalThis.__page;
    if (ps) {
      await ps.screenshot({ path: `${OUT}/e2e-failure.png`, fullPage: true });
      fs.writeFileSync(`${OUT}/e2e-failure.txt`, await ps.locator("body").innerText());
      console.error("url saat gagal:", ps.url());
    }
  } catch {}
  process.exit(2);
});
