#!/usr/bin/env node
/**
 * /account/profil (20261216090000, docs/rencana-panel-member.md phase 1):
 * the member's profile is the account's, set by the person.
 *
 *   1. The page shows the account's data; email is read-only; the sidebar
 *      links here (the old /account/settings link is gone).
 *   2. Saving writes name, WhatsApp, username and the profile fields to
 *      public.users and sets profile_updated_at.
 *   3. updateMyProfile ignores slipped-in fields: status, group_id, notes,
 *      user_id, email, telegram_id, company_name — nothing on site_members,
 *      nobody else's account, no unverified Telegram id.
 *   4. A username another account holds is refused; a typed Telegram
 *      username drops the verified id.
 *   5. Password: refused with a wrong current password, changed with the
 *      right one (sign in with the new one).
 *   6. Photo: uploaded here, read back through /api/account/photo (own only;
 *      signed out → 404), and seen by the staff of a site the person is a
 *      member of.
 *   7. Staff of that site now see the profile read-only ("diatur oleh
 *      member").
 *
 * Needs the local stack and the app started with PRIVATE_STORAGE=local.
 * Env: SERVICE, ANON.
 */
const { chromium } = require("playwright");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");

const SUPA = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const RUN = Date.now().toString(36);
const res = [];
const check = (ok, what) => { res.push([ok, what]); console.log(ok ? "  ok  " : "  FAIL", what); };

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const svc = createClient(SUPA, process.env.SERVICE, { auth: { persistSession: false } });
  const pw = "Profil!2468";

  async function person(tag, extra = {}, password = pw) {
    const email = `${tag}-${RUN}@test.invalid`;
    const { data: u } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
    await svc.from("users").upsert({ id: u.user.id, name: `${tag} ${RUN}`, email, ...extra }, { onConflict: "id" });
    const jar = new Map();
    const sb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) } });
    await sb.auth.signInWithPassword({ email, password });
    return { id: u.user.id, email, cookies: [...jar].map(([name, value]) => ({ name, value, url: BASE })) };
  }

  const slug = `profil-${RUN}`;
  const site = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id", [`Profil ${RUN}`, slug]);
  const me = await person("me");
  const other = await person("other", { username: `other_${RUN}`.toLowerCase().slice(0, 30), nickname: "Orang Lain" });
  const fo = await person("fo");
  await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'front_office')", [site.id, fo.id]);
  const group = await one("insert into site_member_groups(site_id, name) values ($1,$2) returning id", [site.id, `Grup ${RUN}`]);
  const sm = await one("insert into site_members(site_id, user_id, company_name, notes) values ($1,$2,'PT Asli','catatan staf') returning id", [site.id, me.id]);
  // A verified Telegram from earlier (as the button would have stored it).
  await db.query("update users set telegram='Me_Verified', telegram_id=424242 where id=$1", [me.id]);

  const browser = await chromium.launch();
  const errors = [];
  const open = async (who, path) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    if (who) await ctx.addCookies(who.cookies);
    const p = await ctx.newPage();
    p.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
    const r = await p.goto(`${BASE}${path}`);
    return { ctx, p, status: r.status() };
  };
  const save = async (p) => {
    await p.locator("[data-profile-save]").click();
    await p.waitForTimeout(2000);
    return p.textContent("main");
  };

  try {
    // ── 1. the page ─────────────────────────────────────────────────────
    {
      const { ctx, p, status } = await open(me, "/account/profil");
      check(status === 200 && await p.locator("[data-profile-form]").count() === 1, `the profile page opens (${status})`);
      check(await p.locator("[data-profile-email]").isDisabled() && (await p.locator("[data-profile-email]").inputValue()) === me.email,
        "email is shown read-only");
      check(await p.locator('a[href="/account/profil"]').count() >= 1 && await p.locator('a[href="/account/settings"]').count() === 0,
        "the sidebar links to /account/profil, no dead /account/settings");
      check(await p.locator("[data-profile-shared-note]").isVisible(), "the page says the profile is seen by the sites");
      check(await p.locator("[data-telegram-verified]").isVisible(), "a verified Telegram shows as connected");
      await ctx.close();
      const anon = await open(null, "/account/profil");
      check(/\/auth\/login/.test(anon.p.url()), "signed out → sign in");
      await anon.ctx.close();
    }

    // ── 2 + 3. save, with slipped-in fields ─────────────────────────────
    {
      const { ctx, p } = await open(me, "/account/profil");
      await p.locator('input[name="name"]').fill(`Saya ${RUN}`);
      await p.locator('input[name="nickname"]').fill("Sayang");
      await p.locator('select[name="gender"]').selectOption("female");
      await p.locator('input[name="birth_year"]').fill("1992");
      await p.locator('input[name="profession"]').fill("Penulis");
      await p.locator('input[name="social_media"]').fill("@saya.ig");
      await p.locator('input[name="phone"]').fill("0812 1111 2222");
      await p.locator('input[name="username"]').fill(`saya_${RUN}`.toLowerCase().slice(0, 30));
      // Fields the form does not have, added the way anyone could.
      await p.evaluate(({ userId, groupId }) => {
        const f = document.querySelector("[data-profile-form]");
        for (const [k, v] of Object.entries({
          status: "inactive", group_id: groupId, notes: "HACK", company_name: "HACK", user_id: userId,
          email: "hack@test.invalid", telegram_id: "999", profile_updated_at: "2000-01-01", photo_key: "member-photos/x/y.jpg",
        })) { const i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = v; f.append(i); }
      }, { userId: other.id, groupId: group.id });
      const text = await save(p);
      check(/Profil tersimpan|Profile saved/.test(text), "saved");
      const u = await one("select * from users where id=$1", [me.id]);
      check(u.name === `Saya ${RUN}` && u.nickname === "Sayang" && u.gender === "female" && u.birth_year === 1992
        && u.profession === "Penulis" && u.social_media === "@saya.ig" && u.phone_whatsapp === "0812 1111 2222"
        && u.username === `saya_${RUN}`.toLowerCase().slice(0, 30),
        "name, WhatsApp, username and the profile fields are on the account");
      check(u.profile_updated_at && Date.now() - new Date(u.profile_updated_at).getTime() < 60000, "profile_updated_at is set to now");
      check(u.email === me.email && u.photo_key === null, "slipped-in email and photo_key are ignored");
      check(u.telegram === "Me_Verified" && Number(u.telegram_id) === 424242, "a slipped-in telegram_id is ignored");
      const row = await one("select status, group_id, notes, company_name from site_members where id=$1", [sm.id]);
      check(row.status === "active" && row.group_id === null && row.notes === "catatan staf" && row.company_name === "PT Asli",
        "slipped-in status, group_id, notes, company_name change nothing on the site's row");
      const o = await one("select name, nickname from users where id=$1", [other.id]);
      check(o.name === `other ${RUN}` && o.nickname === "Orang Lain", "a slipped-in user_id does not reach another account");
      await ctx.close();
    }

    // ── 4. username taken; typed Telegram drops the verified id ─────────
    {
      const { ctx, p } = await open(me, "/account/profil");
      await p.locator('input[name="username"]').fill(`other_${RUN}`.toLowerCase().slice(0, 30));
      check(/sudah dipakai/.test(await save(p)), "a username another account holds is refused");
      await p.locator('input[name="username"]').fill(`saya_${RUN}`.toLowerCase().slice(0, 30));
      await p.locator('input[name="telegram"]').fill("@Ketik_Sendiri");
      await save(p);
      const u = await one("select telegram, telegram_id from users where id=$1", [me.id]);
      check(u.telegram === "Ketik_Sendiri" && u.telegram_id === null, `a typed Telegram username drops the verified id (${u.telegram}, ${u.telegram_id})`);
      await ctx.close();
    }

    // ── 5. password ─────────────────────────────────────────────────────
    {
      const { ctx, p } = await open(me, "/account/profil");
      await p.locator('input[name="current_password"]').fill("salah-sekali-1");
      await p.locator('input[name="new_password"]').fill("BaruSekali#99");
      await p.locator('input[name="new_password_confirm"]').fill("BaruSekali#99");
      check(/Password lama salah/.test(await save(p)), "a wrong current password is refused");
      await p.locator('input[name="current_password"]').fill(pw);
      await p.locator('input[name="new_password"]').fill("BaruSekali#99");
      await p.locator('input[name="new_password_confirm"]').fill("BaruSekali#99");
      check(/Password sudah diganti|password has been changed/.test(await save(p)), "the password is changed with the right one");
      const fresh = createClient(SUPA, process.env.ANON, { auth: { persistSession: false } });
      const ok = await fresh.auth.signInWithPassword({ email: me.email, password: "BaruSekali#99" });
      const old = await fresh.auth.signInWithPassword({ email: me.email, password: pw });
      check(!ok.error && !!old.error, "…signs in with the new password, not the old");
      await ctx.close();
    }

    // ── 6. photo ────────────────────────────────────────────────────────
    {
      const { PNG } = require("pngjs");
      const img = new PNG({ width: 1200, height: 900 });
      for (let i = 0; i < img.data.length; i += 4) { img.data[i] = 30; img.data[i + 1] = 140; img.data[i + 2] = 200; img.data[i + 3] = 255; }
      const { ctx, p } = await open(me, "/account/profil");
      await p.locator("[data-photo-input]").setInputFiles({ name: "saya.png", mimeType: "image/png", buffer: PNG.sync.write(img) });
      await p.waitForTimeout(1000);
      await save(p);
      const u = await one("select photo_key from users where id=$1", [me.id]);
      check(new RegExp(`^account-photos/${me.id}/[0-9a-f-]+\\.jpg$`).test(u.photo_key ?? ""), `the photo is stored under the account (${u.photo_key})`);
      const r = await ctx.request.get(`${BASE}/api/account/photo`, { maxRedirects: 0 });
      check(r.status() === 200 && /^image\//.test(r.headers()["content-type"] ?? ""), `the person reads their own photo (${r.status()})`);
      await ctx.close();
      for (const [who, want, what] of [[null, 404, "signed out"], [other, 404, "another account (no photo of their own)"]]) {
        const c = await browser.newContext(); if (who) await c.addCookies(who.cookies);
        const rr = await c.request.get(`${BASE}/api/account/photo`, { maxRedirects: 0 });
        check(rr.status() === want, `/api/account/photo: ${what} → ${rr.status()}`);
        await c.close();
      }
      const c = await browser.newContext(); await c.addCookies(fo.cookies);
      const sr = await c.request.get(`${BASE}/api/site/${slug}/member-photo?member=${sm.id}`, { maxRedirects: 0 });
      check(sr.status() === 200, `staff of the person's site see the account's photo (${sr.status()})`);
      await c.close();
    }

    // ── 7. staff see it read-only ───────────────────────────────────────
    {
      const { ctx, p } = await open(fo, `/site/${slug}/members/${sm.id}?edit=1`);
      check(await p.locator('[data-profile-locked="member"]').isVisible() && await p.locator('input[name="nickname"]').isDisabled()
        && (await p.locator('input[name="nickname"]').inputValue()) === "Sayang",
        "the site's staff see the account's profile, read-only, \"diatur oleh member\"");
      await ctx.close();
    }
  } finally {
    await browser.close();
    await db.end();
  }
  check(errors.length === 0, `no server errors${errors.length ? `: ${errors.slice(0, 3).join(", ")}` : ""}`);
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed}/${res.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
