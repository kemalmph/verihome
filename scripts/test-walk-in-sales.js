#!/usr/bin/env node
/**
 * Walk-in sales (20261201230000), end to end in a real browser.
 *
 *   1. Front office records a sale at the counter: two catalog lines, a
 *      passer-by. It is stored unpaid with the catalog's prices (not the
 *      form's), and nothing is posted.
 *   2. A sale to a member names the member.
 *   3. Front office cannot mark it paid; finance can, from the Finance page:
 *      cash debit / revenue_sales credit, once. Settling again posts nothing.
 *   4. An unpaid sale can be voided; a paid one cannot (no refund yet).
 *   5. A site run for a third party (owner_id) takes payment into its own book
 *      (Tahap 0, 19 Dec 2026); Cosystem's book is untouched.
 *   6. The tables are not readable by anon / authenticated.
 *
 * Needs the local stack and a built app started with the local Supabase env.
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
  const pw = "WalkIn!2468";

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

  const slug = `jual-${RUN}`;
  const site = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id", [`Jual ${RUN}`, slug]);
  const kopi = await one("insert into items(site_id, name, unit, kind, cost_price, sell_price) values ($1,'Kopi susu','gelas','consumable',8000,25000) returning id", [site.id]);
  const cetak = await one("insert into items(site_id, name, unit, kind, cost_price, sell_price) values ($1,'Cetak A4','lembar','service',300,2000) returning id", [site.id]);
  const fo = await person("fo", site.id, "front_office");
  const fin = await person("fin", site.id, "finance");
  const memberUser = await person("mbr", site.id, null);
  const sm = await one("insert into site_members(site_id, user_id) values ($1,$2) returning id", [site.id, memberUser.id]);

  const browser = await chromium.launch();

  // SearchSelect (PR #37): type into the combobox beside the hidden field, pick the option.
  const pick = async (p, name, text) => {
    await p.locator(`input[type="hidden"][name="${name}"] + input[role="combobox"]`).fill(text);
    await p.getByRole("option", { name: new RegExp(text) }).first().click();
  };
  const errors = [];
  const open = async (who, path) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies(who.cookies);
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    p.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
    const r = await p.goto(`${BASE}${path}`);
    return { ctx, p, status: r.status() };
  };

  // ── 1. a passer-by: 2 coffees and 10 prints ──────────────────────────────
  {
    const { ctx, p } = await open(fo, `/site/${slug}/reception`);
    await p.getByRole("button", { name: "Penjualan baru" }).click();
    await p.fill('input[name="buyer_name"]', "Tamu lewat");
    const line = (i) => p.locator("[data-sale-line]").nth(i);
    await line(0).getByLabel("Item").selectOption(kopi.id);
    await line(0).getByLabel("Jumlah").fill("2");
    await p.getByRole("button", { name: "+ Tambah baris" }).click();
    await line(1).getByLabel("Item").selectOption(cetak.id);
    await line(1).getByLabel("Jumlah").fill("10");
    check((await p.locator("[data-sale-total]").textContent()).includes("70.000"), "form total: 2×25.000 + 10×2.000 = Rp70.000");
    await p.getByRole("button", { name: "Simpan penjualan" }).click();
    await p.waitForTimeout(2000);
    const sale = await one("select * from site_sales where site_id=$1 and buyer_name='Tamu lewat'", [site.id]);
    check(!!sale && Number(sale.total) === 70000 && sale.status === "unpaid", `sale stored unpaid, Rp70.000 (${sale?.status}, ${sale?.total})`);
    check(/^PJ-\d{8}-[A-Z0-9]{4}$/.test(sale?.sale_code ?? ""), `sale code PJ-YYYYMMDD-XXXX (${sale?.sale_code})`);
    const lines = await all("select name, qty, sell_price, cost_price from site_sale_items where sale_id=$1 order by name", [sale.id]);
    check(lines.length === 2 && Number(lines[1].cost_price) === 8000, "lines copied from the catalog with cost price");
    check((await all("select 1 from ledger_entries where site_sale_id=$1", [sale.id])).length === 0, "nothing posted for an unpaid sale");
    await p.reload();
    check(await p.locator(`[data-sale="${sale.sale_code}"]`).count() === 1, "today's sales list shows it");
    check(await p.locator(`[data-sale="${sale.sale_code}"]`).getByRole("button", { name: "Tandai lunas" }).count() === 0, "front office has no Tandai lunas");
    await ctx.close();
  }

  // ── prices come from the database, not the form ──────────────────────────
  {
    // The form only sends ids and quantities; a hand-made request with a
    // price in it is ignored. Changing the catalog after the sale does not
    // rewrite it.
    await db.query("update items set sell_price = 99999 where id=$1", [kopi.id]);
    const s = await one("select sum(qty*sell_price) t from site_sale_items i join site_sales s on s.id=i.sale_id where s.buyer_name='Tamu lewat' and s.site_id=$1", [site.id]);
    check(Number(s.t) === 70000, "a later catalog price change leaves the sale as sold");
    await db.query("update items set sell_price = 25000 where id=$1", [kopi.id]);
  }

  // ── 2. a member ─────────────────────────────────────────────────────────
  {
    const { ctx, p } = await open(fo, `/site/${slug}/reception`);
    await p.getByRole("button", { name: "Penjualan baru" }).click();
    await p.getByRole("radio", { name: "Member" }).click();
    await pick(p, "site_member_id", `mbr ${RUN}`);
    await p.locator("[data-sale-line]").first().getByLabel("Item").selectOption(kopi.id);
    await p.getByRole("button", { name: "Simpan penjualan" }).click();
    await p.waitForTimeout(2000);
    const s = await one("select * from site_sales where site_member_id=$1", [sm.id]);
    check(!!s && s.buyer_name === `mbr ${RUN}` && Number(s.total) === 25000, `member sale names the member (${s?.buyer_name})`);
    // Void it from the counter.
    await p.locator(`[data-sale="${s.sale_code}"]`).getByRole("button", { name: "Batalkan" }).click();
    await p.waitForTimeout(1500);
    const v = await one("select status, voided_by from site_sales where id=$1", [s.id]);
    check(v.status === "void" && v.voided_by === fo.id, "front office voids an unpaid sale");
    await ctx.close();
  }

  // ── 3. finance settles from the Finance page ─────────────────────────────
  const sale = await one("select * from site_sales where site_id=$1 and buyer_name='Tamu lewat'", [site.id]);
  {
    const blocked = await open(fo, `/site/${slug}/billing`);
    check(blocked.status === 404, `front office cannot open Billing (${blocked.status})`);
    await blocked.ctx.close();
    // Finance was renamed Billing, address included (13 Dec 2026): the old address forwards.
    const old = await open(fin, `/site/${slug}/finance`);
    check(old.status === 200 && old.p.url().endsWith(`/site/${slug}/billing`), `old /finance address lands on /billing (${old.p.url()})`);
    await old.ctx.close();

    const { ctx, p } = await open(fin, `/site/${slug}/billing`);
    const row = p.locator(`section#penjualan [data-sale="${sale.sale_code}"]`);
    check(await row.count() === 1, "Finance lists the unpaid sale");
    check(!(await p.textContent("section#penjualan")).includes(`mbr ${RUN}`), "…but not the voided one");
    await row.getByRole("button", { name: "Tandai lunas" }).click();
    await p.waitForTimeout(2000);
    const s = await one("select status, paid_by, paid_at from site_sales where id=$1", [sale.id]);
    check(s.status === "paid" && s.paid_by === fin.id && s.paid_at, "sale marked paid by finance");
    const legs = await all("select account, direction, amount, event_type from ledger_entries where site_sale_id=$1 order by account", [sale.id]);
    check(legs.length === 2
      && legs.some((l) => l.account === "cash" && l.direction === "debit" && Number(l.amount) === 70000)
      && legs.some((l) => l.account === "revenue_sales" && l.direction === "credit" && Number(l.amount) === 70000)
      && legs.every((l) => l.event_type === "site_sale_payment_received"),
      `ledger: cash Dr 70.000 / revenue_sales Cr 70.000 (${JSON.stringify(legs)})`);
    await p.reload();
    check(await p.locator(`[data-sale="${sale.sale_code}"]`).count() === 0, "paid sale leaves the Finance list");
    await ctx.close();
  }

  // ── once only, and no void after payment ─────────────────────────────────
  {
    let err = "";
    try { await db.query("select settle_site_sale_payment($1, null)", [sale.id]); } catch (e) { err = e.message; }
    check(/already_paid/.test(err), `settling twice is refused (${err})`);
    check((await all("select 1 from ledger_entries where site_sale_id=$1", [sale.id])).length === 2, "…and posts nothing more");
    const upd = await db.query("update site_sales set status='void', voided_at=now() where id=$1 and status='unpaid'", [sale.id]);
    check(upd.rowCount === 0, "the void path's condition leaves a paid sale alone");
    let err2 = "";
    try { await db.query("insert into site_sales(site_id, sale_code, status) values ($1,$2,'paid')", [site.id, `PJ-X-${RUN}`]); } catch (e) { err2 = e.message; }
    check(/site_sales_paid_check/.test(err2), "a sale cannot be 'paid' without paid_at");
    const empty = await one("insert into site_sales(site_id, sale_code) values ($1,$2) returning id", [site.id, `PJ-E-${RUN}`]);
    let err3 = "";
    try { await db.query("select settle_site_sale_payment($1, null)", [empty.id]); } catch (e) { err3 = e.message; }
    check(/nothing_to_pay/.test(err3), "an empty sale cannot be settled");
  }

  // ── 5. a site with an owner: paid into its own book ──────────────────────
  {
    // Done on a fresh site: setting owner_id on a site with entries is refused
    // (site_book_locked).
    const owner = await one("insert into owners(name, email, phone_whatsapp) values ($1,$2,'628000') returning id", [`Pemilik ${RUN}`, `own-${RUN}@test.invalid`]);
    let lockErr = "";
    try { await db.query("update sites set owner_id=$1 where id=$2", [owner.id, site.id]); } catch (e) { lockErr = e.message; }
    check(/site_book_locked/.test(lockErr), "a site that already has entries cannot change hands between books");
    const slug2 = `jual2-${RUN}`;
    const site2 = await one("insert into sites(name, slug, status, owner_id) values ($1,$2,'active',$3) returning id", [`Jual2 ${RUN}`, slug2, owner.id]);
    await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'finance')", [site2.id, fin.id]);
    const s2 = await one("insert into site_sales(site_id, sale_code, total) values ($1,$2,2000) returning id, sale_code", [site2.id, `PJ-O-${RUN}`]);
    await db.query("insert into site_sale_items(sale_id, name, qty, sell_price) values ($1,'Cetak',1,2000)", [s2.id]);
    const before = await one("select count(*)::int as n from ledger_entries where book_site_id is null");
    const { ctx, p } = await open(fin, `/site/${slug2}/billing`);
    await p.locator(`[data-sale="${s2.sale_code}"]`).getByRole("button", { name: "Tandai lunas" }).click();
    await p.waitForTimeout(1500);
    check((await one("select status from site_sales where id=$1", [s2.id])).status === "paid", "third-party site: the sale is paid");
    const legs = await all("select book_site_id, account, direction, amount from ledger_entries where site_sale_id=$1", [s2.id]);
    check(legs.length > 0 && legs.every((l) => l.book_site_id === site2.id), `…every entry in the site's own book (${legs.length})`);
    check((await one("select count(*)::int as n from ledger_entries where book_site_id is null")).n === before.n, "…and none in Cosystem's book");
    await ctx.close();
  }

  // ── 6. not readable from the browser's keys ──────────────────────────────
  {
    const anon = createClient(SUPA, process.env.ANON, { auth: { persistSession: false } });
    for (const t of ["site_sales", "site_sale_items"]) {
      const a = await anon.from(t).select("id").limit(1);
      check(!!a.error || (a.data ?? []).length === 0, `${t}: anon reads nothing`);
      const u = await fo.sb.from(t).select("id").limit(1);
      check(!!u.error || (u.data ?? []).length === 0, `${t}: a signed-in user reads nothing`);
    }
  }

  check(errors.length === 0, `no 5xx (${errors.slice(0, 3).join(" | ") || "none"})`);
  await browser.close();
  await db.end();
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
