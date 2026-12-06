#!/usr/bin/env node
/**
 * Facility types a site adds and edits itself (20261211090000) — end-to-end.
 *
 * Drives the Facilities page as the superadmin and reads the database back
 * after every step: add a type, refuse a standard label and a duplicate,
 * rename and recategorise it, tick it on the building and a unit, refuse to
 * delete it while used, untick, delete. A second site must never see it.
 *
 *   npx supabase start && npx supabase db reset
 *   node scripts/seed-test-admin.js
 *   npm run build && npm run start
 *   NODE_PATH=/opt/node-tools/node_modules node scripts/test-amenity-types.js
 *
 * Exits non-zero on any failure.
 */
const { chromium } = require("playwright");
const { Client } = require("pg");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const EMAIL = process.env.ADMIN_EMAIL ?? "admin@verihome.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "LocalAdmin!123";
const OUT = process.env.ARTIFACT_DIR ?? require("os").tmpdir();
const RUN = Date.now().toString(36);

const pass = [];
const fail = [];
const check = (ok, what) => (ok ? pass : fail).push(what);

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args) => (await q(sql, args))[0];

  const A = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id, slug", [`TIPE-A-${RUN}`, `tipe-a-${RUN}`]);
  const B = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id, slug", [`TIPE-B-${RUN}`, `tipe-b-${RUN}`]);
  const unit = await one("insert into lettable_units(site_id, name, unit_type, letting_mode) values ($1,'Ruang Uji','private_room','monthly') returning id", [A.id]);
  const label = `Rooftop ${RUN}`;
  const renamed = `Rooftop garden ${RUN}`;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
  page.on("dialog", (d) => d.accept());

  try {
    await page.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
    await page.fill('input[name="email"]', EMAIL);
    await page.fill('input[name="password"]', PASSWORD);
    await page.locator("form").filter({ has: page.locator('input[name="password"]') }).first()
      .locator('button[type="submit"]').click();
    await page.waitForTimeout(2500);

    const facilities = `${BASE}/site/${A.slug}/facilities`;
    await page.goto(facilities, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Jenis fasilitas" }).click();
    const panel = page.locator('[data-panel="amenity-types"]');
    check(await panel.isVisible(), "Jenis fasilitas panel opens");
    check(await panel.getByText(/jenis standar/).isVisible(), "standard types listed as read-only");

    const newForm = panel.locator('[data-form="amenity-type-new"]');
    const settle = () => page.waitForTimeout(1500);

    // ── add ──
    await newForm.locator('input[name="label"]').fill(`  ${label}  `);
    await newForm.locator('select[name="category"]').selectOption("comfort");
    await newForm.getByRole("button", { name: "Tambah jenis" }).click();
    await settle();
    let rows = await q("select id, label, category, site_id from amenities where site_id=$1", [A.id]);
    check(rows.length === 1 && rows[0].label === label && rows[0].category === "comfort", `type added, trimmed, category kept (${JSON.stringify(rows)})`);
    check(await panel.locator(`[data-amenity-type="${label}"]`).isVisible(), "new type listed in the panel");
    const typeId = rows[0]?.id;

    // ── duplicates ──
    await newForm.locator('input[name="label"]').fill("wifi");
    await newForm.getByRole("button", { name: "Tambah jenis" }).click();
    await settle();
    check(await panel.getByText(/sudah ada sebagai jenis standar/).isVisible(), "standard label (any case) refused with a sentence");
    await newForm.locator('input[name="label"]').fill(label.toUpperCase());
    await newForm.getByRole("button", { name: "Tambah jenis" }).click();
    await settle();
    check(await panel.getByText(/sudah ada di site ini/).isVisible(), "own duplicate refused");
    check((await q("select 1 from amenities where site_id=$1", [A.id])).length === 1, "...and nothing written");

    // ── edit ──
    await panel.locator(`[data-amenity-type="${label}"]`).getByRole("button", { name: "Ubah" }).click();
    const editForm = panel.locator('[data-form="amenity-type-edit"]');
    await editForm.locator('input[name="label"]').fill(renamed);
    await editForm.locator('select[name="category"]').selectOption("service");
    await editForm.getByRole("button", { name: "Simpan" }).click();
    await settle();
    rows = await q("select label, category from amenities where id=$1", [typeId]);
    check(rows[0]?.label === renamed && rows[0]?.category === "service", "type renamed and recategorised");

    // ── standard types cannot be edited from a site (action level) ──
    // (the UI offers no button; the guard is covered by test-site-isolation.)

    // ── tick on the building and a unit ──
    await page.getByRole("button", { name: "Tutup" }).click();
    await page.locator('[data-panel="site-amenities"]').getByRole("button", { name: "Ubah" }).click();
    await page.locator('[data-panel="site-amenities"]').getByLabel(renamed).check();
    await page.getByRole("button", { name: "Simpan fasilitas" }).click();
    await settle();
    check((await q("select 1 from site_amenities where site_id=$1 and amenity_id=$2", [A.id, typeId])).length === 1, "own type ticked on the building");
    await q("insert into unit_amenities(unit_id, amenity_id) values ($1,$2)", [unit.id, typeId]);

    // ── delete refused while used ──
    await page.goto(facilities, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Jenis fasilitas" }).click();
    await panel.locator(`[data-amenity-type="${renamed}"]`).getByRole("button", { name: "Hapus" }).click();
    await settle();
    check(await panel.getByText(/Masih dipakai di gedung, 1 unit/).isVisible(), "delete refused while ticked, says where");
    check((await q("select 1 from amenities where id=$1", [typeId])).length === 1, "...and the type stays");
    await page.screenshot({ path: `${OUT}/amenity-types.png`, fullPage: true });

    // ── another site never sees it, and the DB refuses it there ──
    await page.goto(`${BASE}/site/${B.slug}/facilities`, { waitUntil: "networkidle" });
    check(!(await page.getByText(renamed).count()), "site B's Facilities does not show A's type");
    let refusedOnB = false;
    try { await q("insert into site_amenities(site_id, amenity_id) values ($1,$2)", [B.id, typeId]); } catch { refusedOnB = true; }
    check(refusedOnB, "DB refuses A's type on site B");

    // ── untick, then delete ──
    await q("delete from unit_amenities where amenity_id=$1", [typeId]);
    await q("delete from site_amenities where amenity_id=$1", [typeId]);
    await page.goto(facilities, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Jenis fasilitas" }).click();
    await panel.locator(`[data-amenity-type="${renamed}"]`).getByRole("button", { name: "Hapus" }).click();
    await settle();
    check((await q("select 1 from amenities where id=$1", [typeId])).length === 0, "unused type deleted");
    check(!(await panel.locator(`[data-amenity-type="${renamed}"]`).count()), "...and gone from the panel");

    check(errors.length === 0, `no page errors or 5xx (${errors.join(" | ")})`);
  } finally {
    await browser.close();
    await q("delete from sites where id = any($1::uuid[])", [[A.id, B.id]]);
    await db.end();
  }

  for (const p of pass) console.log("  ✓", p);
  for (const f of fail) console.log("  ✗", f);
  console.log(`\n${pass.length} passed, ${fail.length} failed`);
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
