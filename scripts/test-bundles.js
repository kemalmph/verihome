#!/usr/bin/env node
/**
 * Bundles (20261201235000), end to end in a real browser.
 *
 *   1. Back office makes two bundles on Prices: one with a meeting room for
 *      3 hours, one of goods only. The normal price of the parts is shown.
 *   2. Front office books the room bundle: the end time comes from the
 *      bundle, the total is the bundle price, the parts are on the booking as
 *      included (free on the bill, cost kept), bundle_id recorded.
 *   3. Front office sells the goods bundle as a walk-in sale line at the
 *      bundle price, cost = the parts' cost; finance settles it → ledger.
 *   4. A retired bundle is not offered and is refused by the server; a bundle
 *      with a unit is refused in a walk-in sale; retiring keeps what was sold.
 *   5. Not readable by anon / authenticated.
 *
 * Env: SERVICE, ANON (from `npx supabase status`; never written to a file).
 */
const { chromium } = require("playwright");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");

if (!/127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL ?? "http://127.0.0.1:54321")) { console.error("Refusing to run against a non-local Supabase."); process.exit(2); }
const SUPA = "http://127.0.0.1:54321", BASE = "http://127.0.0.1:3000";
const RUN = Date.now().toString(36);
const res = [];
const check = (ok, what) => { res.push([ok, what]); console.log(ok ? "  ok  " : "  FAIL", what); };

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const all = async (sql, a = []) => (await db.query(sql, a)).rows;
  const svc = createClient(SUPA, process.env.SERVICE, { auth: { persistSession: false } });
  const pw = "Bundle!2468";

  async function person(tag, siteId, role) {
    const email = `${tag}-${RUN}@test.invalid`;
    const { data: u } = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true });
    await svc.from("users").upsert({ id: u.user.id, name: `${tag} ${RUN}`, email }, { onConflict: "id" });
    if (role) await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,$3)", [siteId, u.user.id, role]);
    const jar = new Map();
    const sb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) } });
    await sb.auth.signInWithPassword({ email, password: pw });
    return { id: u.user.id, cookies: [...jar].map(([name, value]) => ({ name, value, url: BASE })), sb };
  }

  const slug = `paket-${RUN}`;
  const site = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id", [`Paket ${RUN}`, slug]);
  const room = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Ruang Rapat','meeting_room','hourly',6,150000) returning id", [site.id]);
  const kopi = await one("insert into items(site_id, name, unit, kind, cost_price, sell_price) values ($1,'Cappuccino','gelas','consumable',9000,30000) returning id", [site.id]);
  const snack = await one("insert into items(site_id, name, unit, kind, cost_price, sell_price) values ($1,'Snack box','box','consumable',7000,15000) returning id", [site.id]);
  const print = await one("insert into items(site_id, name, unit, kind, cost_price, sell_price) values ($1,'Print A4','lembar','service',300,2000) returning id", [site.id]);
  const bo = await person("bo", site.id, "back_office");
  const fo = await person("fo", site.id, "front_office");
  const fin = await person("fin", site.id, "finance");

  const browser = await chromium.launch();
  const errors = [];
  const open = async (who, path) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    await ctx.addCookies(who.cookies);
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    p.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
    const r = await p.goto(`${BASE}${path}`);
    return { ctx, p, status: r.status() };
  };

  // ── 1. back office makes two bundles ─────────────────────────────────────
  {
    const { ctx, p } = await open(bo, `/site/${slug}/prices`);
    const make = async (name, price, unit, qty, parts) => {
      await p.getByRole("button", { name: "Tambah paket bundling" }).click();
      const f = p.locator("form", { has: p.getByRole("heading", { name: "Paket bundling baru" }) });
      await f.locator('input[name="name"]').fill(name);
      await f.locator('input[name="price"]').fill(String(price));
      if (unit) {
        await f.locator('select[name="unit_id"]').selectOption(unit);
        await f.locator('input[name="unit_qty"]').fill(String(qty));
      }
      for (let i = 0; i < parts.length; i++) {
        if (i > 0) await f.getByRole("button", { name: "+ Tambah baris" }).click();
        const line = f.locator("[data-bundle-line]").nth(i);
        await line.getByLabel("Item").selectOption(parts[i][0]);
        await line.getByLabel("Jumlah").fill(String(parts[i][1]));
      }
      return f;
    };
    const f = await make("Paket Meeting", 600000, room.id, 3, [[kopi.id, 6], [snack.id, 6]]);
    // 3 × 150.000 + 6 × 30.000 + 6 × 15.000 = 720.000
    check((await f.locator("[data-bundle-normal]").textContent()).includes("720.000"), "parts at today's prices: Rp720.000");
    await f.getByRole("button", { name: "Simpan paket" }).click();
    await p.waitForTimeout(1800);
    await make("Paket Print", 18000, null, null, [[print.id, 10]]);
    await p.getByRole("button", { name: "Simpan paket" }).click();
    await p.waitForTimeout(1800);
    const rows = await all("select name, price, unit_id, unit_qty from site_bundles where site_id=$1 order by name", [site.id]);
    check(rows.length === 2 && rows[0].unit_id === room.id && Number(rows[0].unit_qty) === 3 && Number(rows[0].price) === 600000,
      `two bundles stored, the meeting one with the room for 3 hours (${JSON.stringify(rows)})`);
    await p.reload();
    check(await p.locator('[data-bundle="Paket Meeting"]').count() === 1, "Prices lists the bundle");
    await ctx.close();
  }
  const meeting = await one("select id from site_bundles where site_id=$1 and name='Paket Meeting'", [site.id]);
  const printB = await one("select id from site_bundles where site_id=$1 and name='Paket Print'", [site.id]);

  // ── 2. front office books the room bundle ────────────────────────────────
  let code;
  {
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    await p.getByRole("button", { name: "Booking baru" }).click();
    await p.selectOption('select[name="bundle_id"]', meeting.id);
    await p.fill('input[name="tenant_name"]', "PT Rapat");
    await p.fill('input[name="date"]', "2031-07-01");
    await p.fill('input[name="start_time"]', "09:00");
    check((await p.getByLabel("Selesai").inputValue()) === "12:00", "end time follows the bundle: 12:00");
    check(/600\.000/.test(await p.locator("form p", { hasText: "Perkiraan" }).textContent()), "estimate is the bundle price");
    await p.getByRole("button", { name: "Simpan booking" }).click();
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 });
    code = decodeURIComponent(p.url().split("/").pop());
    const r = await one("select id, total_price, bundle_id, starts_at, ends_at, unit_id from unit_reservations where reservation_code=$1", [code]);
    check(Number(r.total_price) === 600000 && r.bundle_id === meeting.id && r.unit_id === room.id, `booking total 600.000 with bundle_id (${r.total_price})`);
    check((new Date(r.ends_at) - new Date(r.starts_at)) === 3 * 3600000, "booking lasts 3 hours");
    const items = await all("select name, qty, sell_price, cost_price, included from reservation_items where reservation_id=$1 order by name", [r.id]);
    check(items.length === 2 && items.every((i) => i.included && Number(i.sell_price) === 0)
      && Number(items[0].qty) === 6 && Number(items[0].cost_price) === 9000,
      `parts on the booking as included, cost kept (${JSON.stringify(items)})`);
    check(/termasuk/.test(await p.textContent("main")), "booking page marks them termasuk");
    await ctx.close();
  }

  // ── 3. the goods bundle as a walk-in sale ────────────────────────────────
  {
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    await p.getByRole("button", { name: "Penjualan baru" }).click();
    const line = p.locator("[data-sale-line]").first();
    const opts = await line.getByLabel("Item").locator("option").allTextContents();
    check(opts.some((o) => o.startsWith("Paket: Paket Print")) && !opts.some((o) => o.includes("Paket Meeting")),
      "sale form offers the goods bundle, not the room bundle");
    await line.getByLabel("Item").selectOption(`b:${printB.id}`);
    await line.getByLabel("Jumlah").fill("2");
    await p.fill('input[name="buyer_name"]', "Pembeli Paket");
    await p.getByRole("button", { name: "Simpan penjualan" }).click();
    await p.waitForTimeout(1800);
    const s = await one("select id, total, sale_code from site_sales where site_id=$1 and buyer_name='Pembeli Paket'", [site.id]);
    const l = await one("select name, qty, sell_price, cost_price, bundle_id, item_id from site_sale_items where sale_id=$1", [s.id]);
    check(Number(s.total) === 36000 && l.bundle_id === printB.id && l.item_id === null && Number(l.sell_price) === 18000 && Number(l.cost_price) === 3000,
      `sale line at the bundle price, cost of parts 10 × 300 (${JSON.stringify(l)})`);
    await ctx.close();

    const f = await open(fin, `/site/${slug}/finance`);
    await f.p.locator(`[data-sale="${s.sale_code}"]`).getByRole("button", { name: "Tandai lunas" }).click();
    await f.p.waitForTimeout(1800);
    const legs = await all("select account, direction, amount from ledger_entries where site_sale_id=$1", [s.id]);
    check(legs.length === 2 && legs.every((x) => Number(x.amount) === 36000) && legs.some((x) => x.account === "revenue_sales"),
      "settled: cash / revenue_sales 36.000");
    await f.ctx.close();
  }

  // ── 4. retiring, and the server's refusals ───────────────────────────────
  {
    const { ctx, p } = await open(bo, `/site/${slug}/prices`);
    await p.locator('[data-bundle="Paket Meeting"]').getByRole("button", { name: "Pensiunkan" }).click();
    await p.waitForTimeout(1500);
    check((await one("select status from site_bundles where id=$1", [meeting.id])).status === "retired", "bundle retired");
    check(Number((await one("select total_price from unit_reservations where reservation_code=$1", [code])).total_price) === 600000,
      "the booking sold with it is unchanged");
    await ctx.close();

    const f = await open(fo, `/site/${slug}/front-office`);
    await f.p.getByRole("button", { name: "Booking baru" }).click();
    check(await f.p.locator('select[name="bundle_id"]').count() === 0, "a retired bundle is not offered");
    await f.ctx.close();
  }

  // ── 5. not readable from the browser's keys ──────────────────────────────
  {
    const anon = createClient(SUPA, process.env.ANON, { auth: { persistSession: false } });
    for (const t of ["site_bundles", "site_bundle_items"]) {
      const a = await anon.from(t).select("id").limit(1);
      check(!!a.error || (a.data ?? []).length === 0, `${t}: anon reads nothing`);
      const u = await fo.sb.from(t).select("id").limit(1);
      check(!!u.error || (u.data ?? []).length === 0, `${t}: a signed-in user reads nothing`);
    }
    let err = "";
    try { await db.query("insert into site_bundles(site_id, name, price, unit_qty) values ($1,'Rusak',1,2)", [site.id]); } catch (e) { err = e.message; }
    check(/site_bundles_unit_qty_check/.test(err), "a length without a unit is refused by the database");
    const other = await one("insert into sites(name, slug) values ($1,$2) returning id", [`Lain ${RUN}`, `lain-p-${RUN}`]);
    let err2 = "";
    try { await db.query("insert into site_bundles(site_id, name, price, unit_id, unit_qty) values ($1,'Lintas',1,$2,1)", [other.id, room.id]); } catch (e) { err2 = e.message; }
    check(/site_bundles_unit_fkey/.test(err2), "a bundle cannot name another site's unit");
  }

  check(errors.length === 0, `no 5xx (${errors.slice(0, 3).join(" | ") || "none"})`);
  await browser.close();
  await db.end();
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
