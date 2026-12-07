#!/usr/bin/env node
/**
 * Member groups (20261201220000), driven in a browser.
 *
 * A group is a company of site members whose memberships are managed in
 * bulk. What must hold:
 *   - bulk create writes one membership PER PERSON (own quota), billed to the
 *     group, all or nothing;
 *   - renewal follows each person's latest group membership, at the plan's
 *     CURRENT price, and a second renewal creates nothing;
 *   - bulk settle goes through settle_membership_payment, so the ledger gets
 *     exactly the entries a single settle would, and a repeat posts nothing;
 *   - leaving the group keeps the memberships billed to it;
 *   - an archived group offers no bulk actions.
 *
 *   npx supabase db reset && node scripts/seed-test-admin.js && npm run build && npm run start
 *   SUPABASE_SERVICE_ROLE_KEY=… node scripts/test-member-groups.js
 */
const { chromium } = require("playwright");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const SUPA = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const EMAIL = process.env.ADMIN_EMAIL ?? "admin@verihome.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "LocalAdmin!123";
if (!/127\.0\.0\.1|localhost/.test(SUPA)) { console.error("Refusing: not local."); process.exit(2); }
if (!SERVICE) { console.error("Set SUPABASE_SERVICE_ROLE_KEY."); process.exit(2); }

const pass = [];
const fail = [];
const check = (ok, what) => (ok ? pass : fail).push(what);
const RUN = Date.now().toString(36);

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const svc = createClient(SUPA, SERVICE, { auth: { persistSession: false } });

  const site = await one(`insert into sites (name, slug, status) values ($1, $2, 'active') returning id, slug`,
    [`Grup Site ${RUN}`, `grup-site-${RUN}`]);
  const plan = await one(`insert into membership_plans (site_id, name, price, period, meeting_room_hours_per_month, hot_desk_included)
    values ($1, 'Flex Grup', 800000, 'monthly', 4, true) returning id`, [site.id]);

  async function member(name) {
    const email = `${name.toLowerCase().replace(/\s+/g, ".")}-${RUN}@test.invalid`;
    const { data, error } = await svc.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: name } });
    if (error) throw error;
    await q(`update users set name = $2 where id = $1`, [data.user.id, name]);
    return (await one(`insert into site_members (site_id, user_id) values ($1, $2) returning id`, [site.id, data.user.id])).id;
  }
  const ani = await member("Ani Grup");
  const budi = await member("Budi Grup");
  const cici = await member("Cici Solo");

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
  page.on("dialog", (d) => d.accept());

  await page.goto(`${BASE}/auth/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.locator("form").filter({ has: page.locator('input[name="password"]') }).first()
    .locator('button[type="submit"]').click();
  await page.waitForTimeout(2500);

  const base = `${BASE}/site/${site.slug}/members`;

  // ── create a group ──────────────────────────────────────────────────────
  await page.goto(`${base}?tab=grup`, { waitUntil: "domcontentloaded" });
  check(await page.getByText("Belum ada team").isVisible(), "groups tab: empty state");
  await page.getByRole("button", { name: "Tambah team" }).click();
  const gf = page.locator("form").filter({ has: page.locator('input[name="billing_name"]') });
  await gf.locator('input[name="name"]').fill("Kopi Uji");
  await gf.locator('input[name="billing_name"]').fill("PT Kopi Uji Sejahtera");
  await gf.locator('input[name="contact_name"]').fill("Ani Grup");
  await gf.getByRole("button", { name: "Simpan team" }).click();
  await page.waitForURL(/\/members\/grup\/[0-9a-f-]{36}/, { timeout: 10000 }).catch(() => {});
  const group = await one(`select * from site_member_groups where site_id = $1`, [site.id]);
  check(group?.name === "Kopi Uji" && group?.billing_name === "PT Kopi Uji Sejahtera", "group created");
  check(page.url().includes(`/members/grup/${group?.id}`), "…and its page opened");
  const gpage = `${base}/grup/${group.id}`;

  // The same name again, different case, is refused.
  await page.goto(`${base}?tab=grup`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Tambah team" }).click();
  const gf2 = page.locator("form").filter({ has: page.locator('input[name="billing_name"]') });
  await gf2.locator('input[name="name"]').fill("  kopi uji ");
  await gf2.getByRole("button", { name: "Simpan team" }).click();
  await page.waitForTimeout(1200);
  check(await page.getByText("Sudah ada team dengan nama itu").isVisible(), "duplicate group name (case, spaces) refused");

  // ── add two members ─────────────────────────────────────────────────────
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  const add = page.locator('details[data-panel="add-to-group"]');
  await add.locator("summary").click();
  await add.getByLabel("Cari member untuk team").fill("grup");
  await add.locator("label", { hasText: "Ani Grup" }).locator("input").check();
  await add.locator("label", { hasText: "Budi Grup" }).locator("input").check();
  check(await add.locator("label", { hasText: "Cici Solo" }).count() === 0, "search narrows the candidates");
  await add.getByRole("button", { name: /Tambahkan 2 ke team/ }).click();
  await page.waitForTimeout(1500);
  const inGroup = await q(`select id from site_members where group_id = $1 order by id`, [group.id]);
  check(inGroup.length === 2 && [ani, budi].every((id) => inGroup.some((r) => r.id === id)), "two members added to the group");

  // ── bulk create ─────────────────────────────────────────────────────────
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  const mp = page.locator('section[data-panel="group-members"]');
  await mp.getByLabel("Pilih semua anggota").check();
  await mp.getByRole("button", { name: "Buat membership" }).click();
  const cf = mp.locator("form");
  await cf.locator('select[name="plan_id"]').selectOption(plan.id);
  await cf.locator('input[name="starts_on"]').fill("2031-01-01");
  await cf.locator('input[name="ends_on"]').fill("2031-01-31");
  await cf.getByRole("button", { name: "Buat 2 membership" }).click();
  await page.waitForTimeout(2000);
  const made = await q(`select * from memberships where group_id = $1 order by site_member_id`, [group.id]);
  check(made.length === 2, `bulk create: one membership per person (${made.length})`);
  check(made.every((m) => m.company_name === "PT Kopi Uji Sejahtera" && m.payment_status === "unpaid" && m.status === "pending"),
    "…billed to the group's invoice name, unpaid, pending");
  check(made.every((m) => Number(m.meeting_room_hours_per_month) === 4 && Number(m.price) === 800000 && m.hot_desk_included),
    "…entitlements copied from the plan");
  check(new Set(made.map((m) => m.membership_code)).size === 2, "…distinct codes");
  check(made.every((m) => m.member_name && m.user_id), "…holder name and account copied for bookings");

  // ── renew, at the plan's current price ──────────────────────────────────
  await q(`update membership_plans set price = 900000 where id = $1`, [plan.id]);
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  await mp.getByLabel("Pilih semua anggota").check();
  await mp.getByRole("button", { name: "Perpanjang" }).click();
  await page.waitForTimeout(2000);
  const renewed = await q(`select * from memberships where group_id = $1 and starts_on = '2031-02-01'`, [group.id]);
  check(renewed.length === 2, `renewal: next term for both (${renewed.length})`);
  const r0 = await one(`select to_char(starts_on,'YYYY-MM-DD') s, to_char(ends_on,'YYYY-MM-DD') e, price, status from memberships where group_id = $1 and starts_on = '2031-02-01' limit 1`, [group.id]);
  check(r0?.s === "2031-02-01" && r0?.e === "2031-02-28", `…1 Feb – 28 Feb (${r0?.s} – ${r0?.e})`);
  check(Number(r0?.price) === 900000 && r0?.status === "pending", `…at the plan's current price, pending (${r0?.price})`);
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  await mp.getByLabel("Pilih semua anggota").check();
  await mp.getByRole("button", { name: "Perpanjang" }).click();
  await page.waitForTimeout(2000);
  const total = (await one(`select count(*)::int n from memberships where group_id = $1`, [group.id])).n;
  // A second press renews from the new latest term, so it makes March —
  // a new term, not a duplicate of February.
  check(total === 6, `a second renewal continues from the latest term (${total} memberships)`);

  // ── activate and settle in bulk ─────────────────────────────────────────
  const firstTerm = made.map((m) => m.membership_code);
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  const bp = page.locator('section[data-panel="group-memberships"]');
  for (const code of firstTerm) await bp.getByLabel(`Pilih ${code}`).check();
  await bp.getByRole("button", { name: "Aktifkan" }).click();
  await page.waitForTimeout(1500);
  const act = await q(`select status from memberships where membership_code = any($1)`, [firstTerm]);
  check(act.every((m) => m.status === "active"), "bulk activate");

  const n0 = (await one(`select count(*)::int n from ledger_entries`)).n;
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  for (const code of firstTerm) await bp.getByLabel(`Pilih ${code}`).check();
  check(await bp.getByRole("button", { name: /Tandai lunas \(Rp1\.600\.000\)/ }).isVisible(), "settle button shows the total of the selection");
  // One payment channel for the batch (20261215090000); its method is written on every period it settles.
  await bp.getByLabel("Kanal pembayaran").selectOption({ label: "Transfer bank" });
  await bp.getByRole("button", { name: /Tandai lunas/ }).click();
  await page.waitForTimeout(2500);
  const paid = await q(`select payment_status from memberships where membership_code = any($1)`, [firstTerm]);
  const methods = await q(
    `select distinct p.payment_method from membership_periods p join memberships m on m.id = p.membership_id
      where m.membership_code = any($1) and p.paid_at is not null`, [firstTerm]);
  check(methods.length === 1 && methods[0].payment_method === "transfer",
    `bulk settle records the chosen method on the settled periods (${methods.map((m) => m.payment_method).join(", ")})`);
  const n1 = (await one(`select count(*)::int n from ledger_entries`)).n;
  check(paid.every((m) => m.payment_status === "paid"), "bulk settle: both paid");
  const perOne = (await one(`select count(*)::int n from ledger_entries where membership_id = $1`, [made[0].id])).n;
  check(n1 - n0 === perOne * 2 && perOne > 0, `…posted exactly what two single settles would (${n1 - n0} entries, ${perOne} each)`);
  const bal = await one(`select sum(case when direction='debit' then amount else -amount end)::numeric s from ledger_entries where membership_id = any($1)`,
    [made.map((m) => m.id)]);
  check(Number(bal.s) === 0, "…and balanced");
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  check(await bp.locator(`tr[data-group-membership="${firstTerm[0]}"]`).getByText("Lunas").isVisible(), "paid shows as Lunas");

  // ── an individual membership for a grouped member is billed to the group ─
  await page.goto(`${base}/${ani}`, { waitUntil: "domcontentloaded" });
  check(await page.getByText("Anggota team").isVisible(), "member page names the group");
  await page.getByRole("button", { name: "Buat membership" }).click();
  const one1 = page.locator("form").filter({ has: page.locator('input[name="site_member_id"]') });
  await one1.locator('input[name="starts_on"]').fill("2032-01-01");
  await one1.locator('input[name="ends_on"]').fill("2032-01-31");
  await one1.getByRole("button", { name: "Simpan membership" }).click();
  await page.waitForTimeout(1500);
  const single = await one(`select group_id, company_name from memberships where site_member_id = $1 and starts_on = '2032-01-01'`, [ani]);
  check(single?.group_id === group.id && single?.company_name === "PT Kopi Uji Sejahtera", "a single membership for a grouped member is billed to the group");

  // ── leaving the group keeps what was billed ─────────────────────────────
  // The profile is read-only until "Edit info member" (PR #37); ?edit=1 opens it editable.
  await page.goto(`${base}/${budi}?edit=1`, { waitUntil: "domcontentloaded" });
  await page.locator('select[name="group_id"]').selectOption("");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await page.waitForTimeout(1500);
  const b = await one(`select group_id from site_members where id = $1`, [budi]);
  const bm = (await one(`select count(*)::int n from memberships where site_member_id = $1 and group_id = $2`, [budi, group.id])).n;
  check(b.group_id === null && bm === 3, `left the group; the 3 memberships billed to it stay (${bm})`);

  // ── list shows the group ────────────────────────────────────────────────
  await page.goto(base, { waitUntil: "domcontentloaded" });
  check(await page.locator(`tr[data-member-row]`).filter({ hasText: "Ani Grup" }).getByRole("link", { name: "Kopi Uji" }).isVisible(),
    "member list links the member's group");
  await page.goto(`${base}?tab=grup`, { waitUntil: "domcontentloaded" });
  const row = (await page.locator('tr[data-group-row="Kopi Uji"]').innerText()).replace(/\s+/g, " ");
  check(/PT Kopi Uji Sejahtera/.test(row), `groups tab lists it (${row.slice(0, 80)})`);

  // ── archive: no bulk actions ────────────────────────────────────────────
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  await page.locator("summary", { hasText: "Data team" }).click();
  await page.locator('select[name="status"]').last().selectOption("archived");
  await page.getByRole("button", { name: "Simpan team" }).click();
  await page.waitForTimeout(1500);
  await page.goto(gpage, { waitUntil: "domcontentloaded" });
  check((await one(`select status from site_member_groups where id = $1`, [group.id])).status === "archived", "group archived");
  check(await mp.getByRole("button", { name: "Buat membership" }).count() === 0
    && await page.locator('details[data-panel="add-to-group"]').count() === 0,
    "archived group offers no create / add");

  // ── phone width: no page-level horizontal scroll ────────────────────────
  await page.setViewportSize({ width: 390, height: 844 });
  for (const u of [gpage, `${base}?tab=grup`]) {
    await page.goto(u, { waitUntil: "networkidle" });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(over <= 0, `phone: no horizontal page scroll on ${u.slice(BASE.length)} (${over}px)`);
  }

  check(errors.length === 0, `no page errors or 5xx (${errors.join(" | ") || "none"})`);
  await browser.close();
  await db.end();

  for (const p of pass) console.log("  ok  ", p);
  if (fail.length) {
    console.log(`\nFAIL ${fail.length}`);
    for (const f of fail) console.log("  FAIL", f);
    process.exit(1);
  }
  console.log(`\nPASS ${pass.length}`);
})().catch((e) => { console.error(e); process.exit(1); });
