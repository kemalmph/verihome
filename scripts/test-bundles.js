#!/usr/bin/env node
/**
 * Bundles (20261201235000, 20261206090000), end to end in a real browser.
 *
 *   1. Back office makes three bundles on Prices: one with a meeting room for
 *      3 hours, one of goods only, and one with two units, an amenity and two
 *      extra cost lines. The normal price of the parts and the HPP worked out
 *      line by line are shown.
 *   2. Front office books the room bundle: the end time comes from the
 *      bundle, the total is the bundle price, the parts are on the booking as
 *      included (free on the bill, cost kept), bundle_id recorded. The
 *      two-unit bundle books one booking per unit at its own time, the price
 *      split by the units' normal prices; one unit taken refuses the lot.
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
  const room = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price, cost_price) values ($1,'Ruang Rapat','meeting_room','hourly',6,150000,20000) returning id", [site.id]);
  const hall = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Aula','event_space','daily',40,100000) returning id", [site.id]);
  const wifi = await one("select id from amenities where code='wifi'");
  await db.query("insert into site_amenities(site_id, amenity_id) values ($1,$2)", [site.id, wifi.id]);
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
    const make = async (name, price, { units = [], parts = [], amenities = [], extras = [] }) => {
      await p.getByRole("button", { name: "Tambah paket bundling" }).click();
      const f = p.locator("form", { has: p.getByRole("heading", { name: "Paket bundling baru" }) });
      await f.locator('input[name="name"]').fill(name);
      await f.locator('input[name="price"]').fill(String(price));
      for (let i = 0; i < units.length; i++) {
        await f.getByRole("button", { name: "+ Tambah unit" }).click();
        const row = f.locator("[data-bundle-unit-row]").nth(i);
        await row.getByLabel("Unit", { exact: true }).selectOption(units[i][0]);
        await row.getByLabel(/^Lama/).fill(String(units[i][1]));
      }
      for (let i = 0; i < parts.length; i++) {
        await f.getByRole("button", { name: "+ Tambah barang/jasa" }).click();
        const line = f.locator("[data-bundle-line]").nth(i);
        await line.getByLabel("Item").selectOption(parts[i][0]);
        await line.getByLabel("Jumlah").fill(String(parts[i][1]));
      }
      for (let i = 0; i < amenities.length; i++) {
        await f.getByRole("button", { name: "+ Tambah fasilitas" }).click();
        const row = f.locator("[data-bundle-amenity-row]").nth(i);
        await row.getByLabel("Fasilitas", { exact: true }).selectOption(amenities[i][0]);
        await row.getByLabel("HPP per paket (Rp)").fill(String(amenities[i][1]));
      }
      for (let i = 0; i < extras.length; i++) {
        await f.getByRole("button", { name: "+ Tambah HPP tambahan" }).click();
        const row = f.locator("[data-bundle-extra-row]").nth(i);
        await row.getByLabel("Keterangan").fill(extras[i][0]);
        await row.getByLabel("Jumlah (Rp)").fill(String(extras[i][1]));
      }
      return f;
    };
    const f = await make("Paket Meeting", 600000, { units: [[room.id, 3]], parts: [[kopi.id, 6], [snack.id, 6]] });
    // 3 × 150.000 + 6 × 30.000 + 6 × 15.000 = 720.000
    check((await f.locator("[data-bundle-normal]").textContent()).includes("720.000"), "parts at today's prices: Rp720.000");
    // HPP: room 3 × 20.000 + 6 × 9.000 + 6 × 7.000 = 156.000
    check((await f.locator("[data-bundle-cost]").textContent()).includes("156.000"), "HPP worked out on the form: Rp156.000");
    check(await f.locator("[data-cost-line]").count() === 3, "one breakdown line per component");
    await f.getByRole("button", { name: "Simpan paket" }).click();
    await p.waitForTimeout(1800);
    await make("Paket Print", 18000, { parts: [[print.id, 10]] });
    await p.getByRole("button", { name: "Simpan paket" }).click();
    await p.waitForTimeout(1800);

    // A unit alone is refused (a plain booking does that).
    const lone = await make("Paket Sepi", 100000, { units: [[room.id, 1]] });
    await lone.getByRole("button", { name: "Simpan paket" }).click();
    await p.waitForTimeout(1200);
    check(/satu unit saja/.test(await lone.textContent()), "a bundle of one unit alone is refused");
    await lone.getByRole("button", { name: "Batal" }).click();

    // An extra line with an amount but no description is refused.
    const nodesc = await make("Paket Tanpa Ket", 100000, { parts: [[kopi.id, 1]], extras: [["", 5000]] });
    await nodesc.getByRole("button", { name: "Simpan paket" }).click();
    await p.waitForTimeout(1200);
    check(/perlu keterangan/.test(await nodesc.textContent()), "an extra cost without a description is refused");
    await nodesc.getByRole("button", { name: "Batal" }).click();

    const k = await make("Paket Kombo", 360000, {
      units: [[room.id, 2], [hall.id, 1]],
      parts: [[kopi.id, 2]],
      amenities: [[wifi.id, 5000]],
      extras: [["Kebersihan", 20000], ["Dekorasi", 10000]],
    });
    // room 2 × 20.000 + hall 0 + 2 × 9.000 + wifi 5.000 + 20.000 + 10.000 = 93.000
    check((await k.locator("[data-bundle-cost]").textContent()).includes("93.000"), "two units, amenity and two extra lines: HPP Rp93.000");
    check(await k.locator("[data-cost-line]").count() === 6, "six breakdown lines");
    check((await k.locator("[data-bundle-form-margin]").textContent()).includes("267.000"), "margin 360.000 − 93.000");
    await k.getByRole("button", { name: "Simpan paket" }).click();
    await p.waitForTimeout(1800);

    const rows = await all("select name, price, extra_cost from site_bundles where site_id=$1 order by name", [site.id]);
    check(rows.length === 3, `three bundles stored (${rows.map((r) => r.name).join(", ")})`);
    const mu = await all("select u.unit_id, u.qty from site_bundle_units u join site_bundles b on b.id=u.bundle_id where b.name='Paket Meeting' and b.site_id=$1", [site.id]);
    check(mu.length === 1 && mu[0].unit_id === room.id && Number(mu[0].qty) === 3, "the meeting bundle holds the room for 3 hours");
    const kb = await one("select id, extra_cost from site_bundles where site_id=$1 and name='Paket Kombo'", [site.id]);
    const ku = await all("select unit_id, qty from site_bundle_units where bundle_id=$1 order by sort", [kb.id]);
    const ka = await all("select amenity_id, cost from site_bundle_amenities where bundle_id=$1", [kb.id]);
    const kc = await all("select description, amount from site_bundle_costs where bundle_id=$1 order by sort", [kb.id]);
    check(ku.length === 2 && ku[0].unit_id === room.id && ku[1].unit_id === hall.id, "kombo: two units in order");
    check(ka.length === 1 && Number(ka[0].cost) === 5000, "kombo: wifi with its cost");
    check(kc.length === 2 && kc[0].description === "Kebersihan" && Number(kc[0].amount) === 20000 && kc[1].description === "Dekorasi",
      `kombo: two extra lines, description and amount apart (${JSON.stringify(kc)})`);
    check(Number(kb.extra_cost) === 35000, "extra_cost is amenity + lines: 35.000");
    await p.reload();
    check(await p.locator('[data-bundle="Paket Meeting"]').count() === 1, "Prices lists the bundle");
    const kombo = p.locator('[data-bundle="Paket Kombo"]');
    check(/HPP Rp93\.000/.test(await kombo.locator("[data-bundle-margin]").textContent()), "list shows the kombo HPP");
    await kombo.locator("[data-bundle-hpp] summary").click();
    const bd = await kombo.locator("[data-bundle-breakdown]").textContent();
    check(/Kebersihan/.test(bd) && /Dekorasi/.test(bd) && /WiFi/.test(bd) && /Aula/.test(bd), "list breakdown names every part");
    await ctx.close();
  }
  const kombo = await one("select id from site_bundles where site_id=$1 and name='Paket Kombo'", [site.id]);
  const meeting = await one("select id from site_bundles where site_id=$1 and name='Paket Meeting'", [site.id]);
  const printB = await one("select id from site_bundles where site_id=$1 and name='Paket Print'", [site.id]);

  // ── 2. front office books the room bundle ────────────────────────────────
  let code;
  {
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    await p.getByRole("button", { name: "Booking baru" }).click();
    await p.selectOption('select[name="bundle_id"]', meeting.id);
    await p.fill('input[name="guest_full_name"]', "PT Rapat");
    await p.fill('input[name="guest_email"]', `${String("PT Rapat").toLowerCase().replace(/[^a-z0-9]+/g, "-")}@tamu.test`);
    await p.fill(`input[name="slot_date_${room.id}"]`, "2031-07-01");
    await p.fill(`input[name="slot_time_${room.id}"]`, "09:00");
    check((await p.getByLabel("Selesai Ruang Rapat").inputValue()) === "12:00", "end time follows the bundle: 12:00");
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

  // ── 2b. the two-unit bundle: one booking per unit, each at its own time ──
  {
    const { ctx, p } = await open(fo, `/site/${slug}/front-office`);
    const fill = async (roomDay, roomTime, hallDay, who) => {
      await p.getByRole("button", { name: "Booking baru" }).click();
      await p.selectOption('select[name="bundle_id"]', kombo.id);
      await p.fill('input[name="guest_full_name"]', who);
      await p.fill('input[name="guest_email"]', `${String(who).toLowerCase().replace(/[^a-z0-9]+/g, "-")}@tamu.test`);
      await p.fill(`input[name="slot_date_${room.id}"]`, roomDay);
      await p.fill(`input[name="slot_time_${room.id}"]`, roomTime);
      await p.fill(`input[name="slot_date_${hall.id}"]`, hallDay);
      await p.getByRole("button", { name: "Simpan booking" }).click();
    };
    // The room is taken on 1 July 09:00–12:00 by the meeting bundle: the lot is refused.
    await fill("2031-07-01", "10:00", "2031-07-05", "PT Bentrok");
    await p.waitForTimeout(2000);
    check(/Ruang Rapat sudah dipesan/.test(await p.textContent("main")), "one unit taken: refused, naming the unit");
    check(Number((await one("select count(*) n from unit_reservations where tenant_name='PT Bentrok' and unit_id = any($1)", [[room.id, hall.id]])).n) === 0,
      "nothing booked for the refused bundle — not even the free hall");
    await p.getByRole("button", { name: "Batal" }).click();

    await fill("2031-07-02", "13:00", "2031-07-03", "PT Kombo");
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 });
    const rs = await all(
      `select r.id, r.reservation_code, r.unit_id, r.total_price, r.cost_total, r.bundle_id, r.bundle_group_id, r.starts_at, r.ends_at
         from unit_reservations r where tenant_name='PT Kombo' and unit_id = any($1) order by starts_at`, [[room.id, hall.id]]);
    check(rs.length === 2 && rs.every((r) => r.bundle_id === kombo.id) && rs[0].bundle_group_id && rs[0].bundle_group_id === rs[1].bundle_group_id,
      "two bookings, one bundle, one group");
    // Weights: room 2 × 150.000 = 300.000, hall 1 × 100.000 → 3 : 1 of 360.000.
    check(rs[0].unit_id === room.id && Number(rs[0].total_price) === 270000 && Number(rs[1].total_price) === 90000,
      `price split by normal price: ${rs.map((r) => r.total_price).join(" + ")}`);
    check((new Date(rs[0].ends_at) - new Date(rs[0].starts_at)) === 2 * 3600000 && rs[0].starts_at.toISOString() === "2031-07-02T06:00:00.000Z",
      "room 13:00–15:00 on 2 July");
    check(rs[1].starts_at.toISOString() === "2031-07-02T17:00:00.000Z" && (new Date(rs[1].ends_at) - new Date(rs[1].starts_at)) === 86400000,
      "hall the whole of 3 July");
    // Room's own cost 2 × 20.000 + its share of 35.000 (26.250); the hall 8.750.
    check(Number(rs[0].cost_total) === 66250 && Number(rs[1].cost_total) === 8750, `extra cost split too (${rs.map((r) => r.cost_total).join(", ")})`);
    const it = await all("select reservation_id, qty from reservation_items where reservation_id = any($1)", [rs.map((r) => r.id)]);
    check(it.length === 1 && it[0].reservation_id === rs[0].id && Number(it[0].qty) === 2, "items on the first booking only");
    check(/Paket Kombo/.test(await p.locator("[data-bundle-group]").textContent()) && /Aula/.test(await p.locator("[data-bundle-group]").textContent()),
      "booking page links to the other booking of the bundle");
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
    const offered = await f.p.locator('select[name="bundle_id"] option').allTextContents();
    check(!offered.some((o) => o.includes("Paket Meeting")) && offered.some((o) => o.includes("Paket Kombo")),
      `a retired bundle is not offered (${offered.join(" | ")})`);
    await f.ctx.close();
  }

  // ── 5. not readable from the browser's keys ──────────────────────────────
  {
    const anon = createClient(SUPA, process.env.ANON, { auth: { persistSession: false } });
    for (const t of ["site_bundles", "site_bundle_items", "site_bundle_units", "site_bundle_amenities", "site_bundle_costs"]) {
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
    let err3 = "";
    try { await db.query("insert into site_bundle_units(bundle_id, site_id, unit_id, qty) values ($1,$2,$3,1)", [kombo.id, other.id, room.id]); } catch (e) { err3 = e.message; }
    check(/site_bundle_units_unit_fkey|bundle_unit_wrong_site/.test(err3), "site_bundle_units cannot name another site's unit");
    let err4 = "";
    try { await db.query("insert into site_bundle_costs(bundle_id, description, amount) values ($1,'  ',1000)", [kombo.id]); } catch (e) { err4 = e.message; }
    check(/check/.test(err4), "an extra cost line needs a description");
  }

  check(errors.length === 0, `no 5xx (${errors.slice(0, 3).join(" | ") || "none"})`);
  await browser.close();
  await db.end();
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
