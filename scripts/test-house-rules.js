#!/usr/bin/env node
/**
 * House rules (20261213090000) — end-to-end.
 *
 * Drives the dashboard's "Peraturan" (House Rules) panel as the superadmin and reads the
 * database back after every step: the new CHECK values proven by writing rows
 * (§19.9); a coworking site is offered workspace rules, a kos residence rules;
 * tick rules with a note, set occupants and pets; add, refuse a duplicate,
 * reword, and delete a site's own rule; another site never sees it and the
 * database refuses it there; a ticked rule from the other batch stays offered.
 *
 *   npx supabase start && npx supabase db reset
 *   node scripts/seed-test-admin.js
 *   npm run build && npm run start
 *   NODE_PATH=/opt/node-tools/node_modules node scripts/test-house-rules.js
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
  const refuses = async (sql, args) => { try { await q(sql, args); return false; } catch { return true; } };

  const W = await one("insert into sites(name, slug, status, site_type) values ($1,$2,'active','coworking') returning id, slug", [`ATURAN-W-${RUN}`, `aturan-w-${RUN}`]);
  const K = await one("insert into sites(name, slug, status, site_type) values ($1,$2,'active','kos') returning id, slug", [`ATURAN-K-${RUN}`, `aturan-k-${RUN}`]);
  const rule = async (code) => (await one("select id from house_rules where code=$1 and site_id is null", [code])).id;
  const own = `Sepatu dilepas di depan pintu ${RUN}`;
  const reworded = `Sepatu dilepas di teras ${RUN}`;

  // ── §19.9: every new CHECK value proven by writing a row ──
  for (const g of ["male", "female", "mixed"]) {
    check(!(await refuses("update sites set occupant_gender=$1 where id=$2", [g, K.id])), `occupant_gender '${g}' accepted`);
  }
  for (const p of ["allowed", "not_allowed", "on_request"]) {
    check(!(await refuses("update sites set pets_policy=$1 where id=$2", [p, K.id])), `pets_policy '${p}' accepted`);
  }
  check(await refuses("update sites set occupant_gender='both' where id=$1", [K.id]), "unknown occupant_gender refused");
  check(await refuses("update sites set pets_policy='yes' where id=$1", [K.id]), "unknown pets_policy refused");
  for (const c of [true, false]) {
    check(!(await refuses("update sites set couples_allowed=$1 where id=$2", [c, K.id])), `couples_allowed ${c} accepted`);
  }
  await q("update sites set occupant_gender=null, pets_policy=null, couples_allowed=null where id=$1", [K.id]);
  for (const c of ["guests", "conduct", "space", "safety", "other"]) {
    check(!(await refuses("insert into house_rules(site_id, code, label, category) values ($1,$2,$3,$4)", [K.id, `t_${c}_${RUN}`, `Uji ${c}`, c])), `category '${c}' accepted`);
  }
  check(await refuses("insert into house_rules(site_id, code, label, category) values ($1,$2,'x','food')", [K.id, `t_bad_${RUN}`]), "unknown category refused");
  check(await refuses("insert into house_rules(site_id, code, label, audience) values ($1,$2,'x','office')", [K.id, `t_bad2_${RUN}`]), "unknown audience refused");
  check(await refuses("insert into house_rules(site_id, code, label) values ($1,$2,'   ')", [K.id, `t_blank_${RUN}`]), "blank label refused");
  await q("delete from house_rules where site_id=$1", [K.id]);
  const n = await one("select count(*) filter (where audience='all')::int a, count(*) filter (where audience='workspace')::int w, count(*) filter (where audience='residence')::int r from house_rules where site_id is null");
  check(n.a === 12 && n.w === 8 && n.r === 14, `standard rules: 12 all / 8 workspace / 14 residence (${JSON.stringify(n)})`);

  const browser = await chromium.launch();
  // Indonesian, as the operators use it; the English frame is checked at the end.
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const host = new URL(BASE).hostname;
  await context.addCookies([{ name: "cosystem_locale", value: "id", domain: host, path: "/" }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
  page.on("dialog", (d) => d.accept());
  const settle = () => page.waitForTimeout(1500);
  const panel = page.locator('[data-panel="house-rules"]');

  try {
    await page.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
    await page.fill('input[name="email"]', EMAIL);
    await page.fill('input[name="password"]', PASSWORD);
    await page.locator("form").filter({ has: page.locator('input[name="password"]') }).first()
      .locator('button[type="submit"]').click();
    await page.waitForTimeout(2500);

    const options = async (slug) => {
      await page.goto(`${BASE}/site/${slug}`, { waitUntil: "networkidle" });
      await panel.getByRole("button", { name: "Ubah", exact: true }).click();
      const labels = await panel.locator("[data-rule-option]").evaluateAll((els) => els.map((e) => e.getAttribute("data-rule-option")));
      const gender = await panel.locator('select[name="occupant_gender"]').count();
      const couples = await panel.locator('select[name="couples_allowed"]').count();
      return { labels, gender, couples };
    };

    // ── batches ──
    let o = await options(W.slug);
    check(o.labels.includes("Patuhi quiet zone: tidak menelepon atau bicara keras") && o.labels.includes("Dilarang merokok di dalam gedung"),
      "coworking site is offered workspace rules and rules for both");
    check(!o.labels.includes("Jam malam (pintu / gerbang dikunci)"), "...but not residence-only rules");
    check(o.gender === 0 && o.couples === 0, "...and no occupant (putra/putri) or pasutri choice");

    o = await options(K.slug);
    check(o.labels.includes("Jam malam (pintu / gerbang dikunci)") && o.labels.includes("Tamu wajib lapor ke resepsionis / pengelola"),
      "kos site is offered residence rules and rules for both");
    check(!o.labels.includes("Makan hanya di pantry / area makan"), "...but not workspace-only rules");
    check(o.gender === 1 && o.couples === 1, "...and the occupant and pasutri choices");

    // ── tick with a note, set the fixed choices ──
    const form = panel.locator('[data-form="house-rules"]');
    await form.locator('[data-rule-option="Jam malam (pintu / gerbang dikunci)"] input[type="checkbox"]').check();
    await form.locator('[data-rule-option="Jam malam (pintu / gerbang dikunci)"] input[name="notes"]').fill("  22.00  ");
    await form.locator('[data-rule-option="Dilarang merokok di dalam gedung"] input[type="checkbox"]').check();
    await form.locator('select[name="occupant_gender"]').selectOption("female");
    await form.locator('select[name="pets_policy"]').selectOption("on_request");
    await form.locator('select[name="couples_allowed"]').selectOption("no");
    await form.getByRole("button", { name: "Simpan peraturan" }).click();
    await settle();
    let rows = await q("select r.code, s.notes from site_house_rules s join house_rules r on r.id=s.rule_id where s.site_id=$1 order by r.code", [K.id]);
    check(JSON.stringify(rows) === JSON.stringify([{ code: "curfew", notes: "22.00" }, { code: "no_smoking", notes: null }]),
      `rules ticked, note trimmed, empty note stored as null (${JSON.stringify(rows)})`);
    let site = await one("select occupant_gender, pets_policy, couples_allowed from sites where id=$1", [K.id]);
    check(site.occupant_gender === "female" && site.pets_policy === "on_request" && site.couples_allowed === false, "occupants, pets and pasutri saved");
    check(await panel.locator('[data-house-rule="Jam malam (pintu / gerbang dikunci)"]').getByText("22.00").isVisible(), "rule shown with its note");
    check(await panel.locator("[data-house-gender]").getByText("Putri").isVisible(), "occupants shown");
    check(await panel.locator("[data-house-pets]").getByText("Boleh dengan izin pengelola").isVisible(), "pets shown");
    check(await panel.locator("[data-house-couples]").getByText("Pasutri tidak boleh").isVisible(), "pasutri shown");
    // Back to "not stated": null, not false.
    await panel.getByRole("button", { name: "Ubah", exact: true }).click();
    await form.locator('select[name="couples_allowed"]').selectOption("");
    await form.getByRole("button", { name: "Simpan peraturan" }).click();
    await settle();
    check((await one("select couples_allowed from sites where id=$1", [K.id])).couples_allowed === null, "pasutri back to not stated (null)");

    // ── untick one, change a note: the rest stays ──
    await panel.getByRole("button", { name: "Ubah", exact: true }).click();
    await form.locator('[data-rule-option="Dilarang merokok di dalam gedung"] input[type="checkbox"]').uncheck();
    await form.locator('[data-rule-option="Jam malam (pintu / gerbang dikunci)"] input[name="notes"]').fill("23.00");
    await form.getByRole("button", { name: "Simpan peraturan" }).click();
    await settle();
    rows = await q("select r.code, s.notes from site_house_rules s join house_rules r on r.id=s.rule_id where s.site_id=$1", [K.id]);
    check(rows.length === 1 && rows[0].code === "curfew" && rows[0].notes === "23.00", "untick removes, note updated");

    // ── the site's own rules ──
    await page.goto(`${BASE}/site/${K.slug}`, { waitUntil: "networkidle" });
    await panel.getByRole("button", { name: "Peraturan milik site" }).click();
    const types = page.locator('[data-panel="house-rule-types"]');
    check(await types.getByText(/\d+ peraturan standar untuk hunian/).isVisible(), "standard rules for the batch listed as read-only");
    const newForm = types.locator('[data-form="house-rule-new"]');
    await newForm.locator('input[name="label"]').fill(`  ${own}  `);
    await newForm.locator('select[name="category"]').selectOption("space");
    await newForm.getByRole("button", { name: "Tambah peraturan" }).click();
    await settle();
    rows = await q("select id, label, category from house_rules where site_id=$1", [K.id]);
    check(rows.length === 1 && rows[0].label === own && rows[0].category === "space", `own rule added, trimmed (${JSON.stringify(rows)})`);
    const ownId = rows[0]?.id;

    await newForm.locator('input[name="label"]').fill("dilarang merokok di dalam gedung");
    await newForm.getByRole("button", { name: "Tambah peraturan" }).click();
    await settle();
    check(await types.getByText(/sudah ada sebagai peraturan standar/).isVisible(), "standard wording (any case) refused");
    await newForm.locator('input[name="label"]').fill(own.toUpperCase());
    await newForm.getByRole("button", { name: "Tambah peraturan" }).click();
    await settle();
    check(await types.getByText(/sudah ada di site ini/).isVisible(), "own duplicate refused");
    check((await q("select 1 from house_rules where site_id=$1", [K.id])).length === 1, "...and nothing written");

    await types.locator(`[data-house-rule-type="${own}"]`).getByRole("button", { name: "Ubah" }).click();
    const editForm = types.locator('[data-form="house-rule-edit"]');
    await editForm.locator('input[name="label"]').fill(reworded);
    await editForm.locator('select[name="category"]').selectOption("conduct");
    await editForm.getByRole("button", { name: "Simpan" }).click();
    await settle();
    rows = await q("select label, category from house_rules where id=$1", [ownId]);
    check(rows[0]?.label === reworded && rows[0]?.category === "conduct", "own rule reworded and recategorised");

    // Tick it, then delete is refused while ticked.
    await page.goto(`${BASE}/site/${K.slug}`, { waitUntil: "networkidle" });
    await panel.getByRole("button", { name: "Ubah", exact: true }).click();
    await form.locator(`[data-rule-option="${reworded}"] input[type="checkbox"]`).check();
    await form.getByRole("button", { name: "Simpan peraturan" }).click();
    await settle();
    check((await q("select 1 from site_house_rules where site_id=$1 and rule_id=$2", [K.id, ownId])).length === 1, "own rule ticked");
    check((await q("select 1 from site_house_rules where site_id=$1 and rule_id=$2", [K.id, await rule("curfew")])).length === 1, "...and the earlier tick kept");
    await page.screenshot({ path: `${OUT}/house-rules.png`, fullPage: true });

    await panel.getByRole("button", { name: "Peraturan milik site" }).click();
    await types.locator(`[data-house-rule-type="${reworded}"]`).getByRole("button", { name: "Hapus" }).click();
    await settle();
    check(await types.getByText(/masih dicentang/).isVisible(), "delete refused while ticked");
    check((await q("select 1 from house_rules where id=$1", [ownId])).length === 1, "...and the rule stays");

    // ── another site never sees it; the database refuses it there ──
    o = await options(W.slug);
    check(!o.labels.includes(reworded), "coworking site does not see the kos site's rule");
    check(await refuses("insert into site_house_rules(site_id, rule_id) values ($1,$2)", [W.id, ownId]), "DB refuses another site's rule");
    check(await refuses("update house_rules set site_id=$1 where id=$2", [W.id, ownId]), "DB refuses moving a rule to another site");
    check(await refuses("insert into site_house_rules(site_id, rule_id, notes) values ($1,$2,$3)", [W.id, await rule("no_smoking"), "x".repeat(201)]), "note over 200 characters refused");

    // ── a ticked rule from the other batch stays offered ──
    await q("insert into site_house_rules(site_id, rule_id) values ($1,$2)", [W.id, await rule("curfew")]);
    o = await options(W.slug);
    check(o.labels.includes("Jam malam (pintu / gerbang dikunci)"), "a ticked residence rule stays offered on a workspace site");
    await page.screenshot({ path: `${OUT}/house-rules-workspace.png`, fullPage: true });

    // ── untick and delete ──
    await q("delete from site_house_rules where rule_id=$1", [ownId]);
    await page.goto(`${BASE}/site/${K.slug}`, { waitUntil: "networkidle" });
    await panel.getByRole("button", { name: "Peraturan milik site" }).click();
    await types.locator(`[data-house-rule-type="${reworded}"]`).getByRole("button", { name: "Hapus" }).click();
    await settle();
    check((await q("select 1 from house_rules where id=$1", [ownId])).length === 0, "unticked own rule deleted");

    // A workspace site saving its rules leaves occupant_gender alone.
    await q("update sites set occupant_gender='male', couples_allowed=true where id=$1", [W.id]);
    await page.goto(`${BASE}/site/${W.slug}`, { waitUntil: "networkidle" });
    await panel.getByRole("button", { name: "Ubah", exact: true }).click();
    await form.getByRole("button", { name: "Simpan peraturan" }).click();
    await settle();
    site = await one("select occupant_gender, couples_allowed from sites where id=$1", [W.id]);
    check(site.occupant_gender === "male" && site.couples_allowed === true, "workspace form leaves occupant_gender and couples_allowed as stored");

    // ── the term: "Peraturan" in Indonesian, "House Rules" in English ──
    await page.goto(`${BASE}/site/${K.slug}`, { waitUntil: "networkidle" });
    check(await panel.getByRole("heading", { name: "Peraturan", exact: true }).isVisible(), "panel titled Peraturan (id)");
    check(!(await page.getByText(/Aturan rumah/i).count()), "...and 'Aturan rumah' is gone");
    await context.addCookies([{ name: "cosystem_locale", value: "en", domain: host, path: "/" }]);
    await page.goto(`${BASE}/site/${K.slug}`, { waitUntil: "networkidle" });
    check(await panel.getByRole("heading", { name: "House Rules", exact: true }).isVisible(), "panel titled House Rules (en)");
    await context.addCookies([{ name: "cosystem_locale", value: "id", domain: host, path: "/" }]);

    check(errors.length === 0, `no page errors or 5xx (${errors.join(" | ")})`);
  } finally {
    await browser.close();
    await q("delete from sites where id = any($1::uuid[])", [[W.id, K.id]]);
    await db.end();
  }

  for (const p of pass) console.log("  ✓", p);
  for (const f of fail) console.log("  ✗", f);
  console.log(`\n${pass.length} passed, ${fail.length} failed`);
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
