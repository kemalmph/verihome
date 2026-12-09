#!/usr/bin/env node
/**
 * Owner, 5 Dec 2026 — three features, end to end:
 *
 *   A. Member signup forms (20261207090000): the desk builds a form with its
 *      own questions, a stranger fills it in at /daftar/<token> without
 *      logging in, it waits as an application, the desk accepts it (account
 *      + site member) or rejects it; answers show on the profile.
 *   B. Group memberships to the company folio in bulk
 *      (charge_group_memberships_to_folio): at creation and afterwards, all
 *      or nothing, credit limit counted across the batch.
 *   C. Folio statements and reminders by email / Telegram
 *      (folio_statement_sends): sent from the statement page, linked to
 *      /tagihan/<token>, sent monthly by the cron once per folio, switchable
 *      per site. Telegram (20261209090000) by the bot to a connected member,
 *      or as a share link.
 *   D. (owner, 6 Dec 2026) username + password on the signup form, sign in
 *      by username; site logo, header, unit and facility photos, floor plans.
 *
 * Needs the app started with EMAIL_DELIVERY=log, TELEGRAM_DELIVERY=log,
 * PRIVATE_STORAGE=local and CRON_SECRET set, so nothing leaves the machine.
 * Env: SERVICE, ANON, CRON_SECRET.
 */
const { chromium } = require("playwright");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");

const SUPA = "http://127.0.0.1:54321", BASE = "http://127.0.0.1:3000";
const RUN = Date.now().toString(36);
const res = [];
const check = (ok, what) => { res.push([ok, what]); console.log(ok ? "  ok  " : "  FAIL", what); };

const fs = require("fs"), path = require("path"), crypto = require("crypto");
// A login as the Telegram widget signs it (core.telegram.org/widgets/login),
// with the bot token the local server was started with.
const tgSign = (user, token = process.env.TELEGRAM_BOT_TOKEN) => {
  const check = Object.keys(user).sort().map((k) => `${k}=${user[k]}`).join("\n");
  const secret = crypto.createHash("sha256").update(token).digest();
  return { ...user, hash: crypto.createHmac("sha256", secret).update(check).digest("hex") };
};
(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const all = async (sql, a = []) => (await db.query(sql, a)).rows;
  const svc = createClient(SUPA, process.env.SERVICE, { auth: { persistSession: false } });
  const pw = "Forms!2468";

  async function person(tag, siteId, role, extra = {}) {
    const email = `${tag}-${RUN}@test.invalid`;
    const { data: u } = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true });
    await svc.from("users").upsert({ id: u.user.id, name: `${tag} ${RUN}`, email, ...extra }, { onConflict: "id" });
    if (role) await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,$3)", [siteId, u.user.id, role]);
    const jar = new Map();
    const sb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) } });
    await sb.auth.signInWithPassword({ email, password: pw });
    return { id: u.user.id, email, cookies: [...jar].map(([name, value]) => ({ name, value, url: BASE })), sb };
  }

  const slug = `forms-${RUN}`;
  let sariMemberId = null;
  const site = await one("insert into sites(name, slug, status, opening_time, closing_time) values ($1,$2,'active','07:00','22:00') returning id", [`Forms ${RUN}`, slug]);
  const other = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id", [`Other ${RUN}`, `other-${RUN}`]);
  const fo = await person("fo", site.id, "front_office");
  const fin = await person("fin", site.id, "finance");
  const outsider = await person("out", other.id, "superstaff");

  const browser = await chromium.launch();
  const errors = [];
  const open = async (who, path) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    if (who) await ctx.addCookies(who.cookies);
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.type() === "prompt" ? d.accept("Data tidak lengkap") : d.accept());
    p.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
    const r = await p.goto(`${BASE}${path}`);
    return { ctx, p, status: r.status() };
  };

  // ── A. signup forms ──────────────────────────────────────────────────────
  let form;
  {
    const { ctx, p } = await open(fo, `/site/${slug}/members?tab=formulir`);
    check(await p.getByRole("tab", { name: /Formulir/ }).getAttribute("aria-selected") === "true", "members page has a Formulir tab");
    await p.getByRole("button", { name: "Buat formulir" }).click();
    await p.locator('input[name="title"]').fill(`Daftar ${RUN}`);
    await p.getByRole("button", { name: "+ Tambah pertanyaan" }).click();
    await p.getByLabel("Pertanyaan 1", { exact: true }).fill("Nomor KTP");
    await p.locator("[data-builder-field='0']").getByLabel("Wajib diisi").check();
    await p.getByRole("button", { name: "+ Tambah pertanyaan" }).click();
    await p.getByLabel("Pertanyaan 2", { exact: true }).fill("Paket diminati");
    await p.getByLabel("Jenis pertanyaan 2").selectOption("select");
    await p.getByLabel("Pilihan pertanyaan 2").fill("Hot desk\nDedicated desk");
    // The live preview: the unsaved draft as a visitor sees it, sending nothing.
    const pv = p.locator("[data-form-preview]");
    check(await pv.getByRole("heading", { name: `Daftar ${RUN}` }).count() === 1, "preview shows the unsaved title");
    check(await pv.getByLabel(/Nomor KTP/).count() === 1 && await pv.getByLabel(/Paket diminati/).locator("option").count() === 3,
      "preview shows the draft questions and the choice's options");
    check(await pv.locator('input[name="website"]').count() === 0, "preview has no honeypot");
    await pv.locator('input[name="name"]').fill("Coba Pratinjau");
    await pv.locator('input[name="email"]').fill(`pv-${RUN}@test.invalid`);
    await pv.locator('input[name="nickname"]').fill("Coba");
    await pv.locator('input[name="birth_year"]').fill("1990");
    await pv.locator('input[name="username"]').fill("coba.pratinjau");
    await pv.locator('input[name="password"]').fill("Rahasia#2468");
    await pv.locator('input[name="password_confirm"]').fill("Rahasia#2468");
    await pv.getByLabel(/Nomor KTP/).fill("123");
    await pv.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await pv.locator("[data-preview-sent]").waitFor({ timeout: 5000 }).catch(() => {});
    check(await pv.locator("[data-preview-sent]").count() === 1, "trying the preview says nothing was sent");
    check(Number((await one("select count(*) from site_member_forms where site_id=$1", [site.id])).count) === 0, "the preview saved no form");
    await p.getByRole("button", { name: "Simpan formulir" }).click();
    await p.waitForTimeout(1500);
    form = await one("select * from site_member_forms where site_id=$1", [site.id]);
    check(!!form && form.title === `Daftar ${RUN}` && form.fields.length === 2 && form.fields[0].required === true
      && form.fields[1].type === "select" && form.fields[1].options.length === 2,
      `form saved with two questions (required text, select) — ${JSON.stringify(form?.fields?.map((f) => f.type))}`);
    check(form && form.public_token.length >= 20 && !form.public_token.includes(form.id), "public token is random, not the id");
    check(await p.locator("[data-form-link]").inputValue().then((v) => v.endsWith(`/daftar/${form.public_token}`)), "the link is shown to copy");
    // The reception poster: a QR of the same public link, printable and as PNG.
    await p.locator("[data-form-qr]").click();
    await p.waitForURL(/\/formulir\/[0-9a-f-]+\/qr$/);
    check((await p.locator("[data-qr-url]").textContent()).endsWith(`/daftar/${form.public_token}`), "QR poster shows the form's public link");
    check(await p.locator("[data-qr] svg path").count() > 0, "QR poster draws the code");
    check(await p.locator("[data-qr-logo]").count() === 1 && (await p.locator("[data-site-name]").innerText()).trim() === `Forms ${RUN}`,
      "QR poster leads with the site's logo (or initials), centred, and its name large");
    check(await p.locator("[data-qr-closed]").count() === 0, "an open form has no closed warning");
    check(await p.locator('img[alt="cosystem."]').count() === 1 && await p.locator("[data-powered-by] img").count() === 1,
      "the poster carries Cosystem only as a small 'Powered by' credit");
    const png = await p.locator("[data-qr-png]").getAttribute("href");
    let decoded = null;
    try {
      const jsQR = require("jsqr"); const { PNG } = require("pngjs");
      const img = PNG.sync.read(Buffer.from(png.split(",")[1], "base64"));
      decoded = jsQR(new Uint8ClampedArray(img.data), img.width, img.height)?.data ?? null;
    } catch (e) { decoded = `decode error: ${e.message}`; }
    check(decoded === await p.locator("[data-qr-url]").textContent(), `the PNG decodes to the link — ${decoded}`);
    await ctx.close();
  }

  // Groups for the form's dropdown: one active, one archived (not offered),
  // and another site's (refused if forced in).
  const formGroup = await one("insert into site_member_groups(site_id, name) values ($1,$2) returning id", [site.id, `Grup Form ${RUN}`]);
  await db.query("insert into site_member_groups(site_id, name, status) values ($1,$2,'archived')", [site.id, `Grup Lama ${RUN}`]);
  const otherGroup = await one("insert into site_member_groups(site_id, name) values ($1,$2) returning id", [other.id, `Grup Lain ${RUN}`]);
  // A real photo, larger than it will be sent: the browser shrinks it.
  const { PNG } = require("pngjs");
  const big = new PNG({ width: 1600, height: 1200 });
  for (let i = 0; i < big.data.length; i += 4) { big.data[i] = 240; big.data[i + 1] = 120; big.data[i + 2] = 40; big.data[i + 3] = 255; }
  const photoFile = { name: "foto.png", mimeType: "image/png", buffer: PNG.sync.write(big) };

  const uname = (email) => `u${email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "")}`.slice(0, 30);
  const signupPw = "Rahasia#2468";
  const fill = async (p, { name, email, ktp, paket, phone, nickname = "Panggilan", birth = "1995", group, social, telegram, tgAuth, photo,
    username = uname(email), password = signupPw, confirm = password }) => {
    await p.locator('input[name="name"]').fill(name);
    await p.locator('input[name="username"]').fill(username);
    await p.locator('input[name="password"]').fill(password);
    await p.locator('input[name="password_confirm"]').fill(confirm);
    await p.locator('input[name="nickname"]').fill(nickname);
    await p.locator('input[name="birth_year"]').fill(birth);
    if (group) await p.locator('select[name="group_id"]').selectOption(group);
    if (social) await p.locator('input[name="social_media"]').fill(social);
    if (telegram !== undefined) await p.locator('input[name="telegram"]').fill(telegram);
    if (tgAuth) {
      // What Telegram's button calls after the person confirms.
      await p.evaluate((u) => window.__cosystemTelegramAuth(u), tgAuth);
      await p.locator("[data-telegram-connected]").waitFor({ timeout: 5000 });
    }
    if (photo) { await p.locator("[data-photo-input]").setInputFiles(photo); await p.locator("[data-photo-preview]").waitFor({ timeout: 8000 }); }
    await p.locator('input[name="email"]').fill(email);
    if (phone) await p.locator('input[name="phone"]').fill(phone);
    await p.locator('input[name="company_name"]').fill(`PT Baru ${RUN}`);
    await p.locator('select[name="gender"]').selectOption("female");
    if (ktp !== undefined) await p.getByLabel(/Nomor KTP/).fill(ktp);
    if (paket) await p.getByLabel(/Paket diminati/).selectOption(paket);
  };

  const newEmail = `baru-${RUN}@test.invalid`;
  // Someone already holds this username.
  { const t = await person("taken", null, null); await db.query("update users set username=$2 where id=$1", [t.id, "taken_" + RUN.toLowerCase()]); }
  {
    const { ctx, p, status } = await open(null, `/daftar/${form.public_token}`);
    check(await p.locator('img[alt="cosystem."]').count() === 1 && await p.locator("[data-powered-by] img").count() === 1,
      "the public form carries Cosystem only as a small 'Powered by' credit");
    check(status === 200 && /Daftar/.test(await p.textContent("h1")), "the form opens without logging in");
    check(/noindex/.test(await p.locator('meta[name="robots"]').getAttribute("content") ?? ""), "not indexed");
    check(await p.locator("[data-telegram-widget] script[data-telegram-login='cosystemcobot'][data-request-access='write']").count() === 1,
      "the form loads Telegram's connect button for @cosystemcobot, asking leave to message");
    const offered = await p.locator('select[name="group_id"] option').allTextContents();
    check(offered.includes(`Grup Form ${RUN}`) && !offered.some((o) => o.includes("Grup Lama")) && !offered.some((o) => o.includes("Grup Lain")),
      `the group dropdown offers this site's active groups only — ${offered.join(" | ")}`);
    await fill(p, { name: `Sari ${RUN}`, email: newEmail, ktp: "3171234567890001", paket: "Dedicated desk", phone: "0812 3456 7890",
      nickname: "Sari", birth: "1995", group: formGroup.id, social: "@sari.cowork (Instagram)", photo: photoFile,
      tgAuth: tgSign({ id: 777000111, first_name: "Sari", username: "Sari_Cowork", auth_date: Math.floor(Date.now() / 1000) - 60 }) });
    await p.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await p.locator("[data-signup-done]").waitFor({ timeout: 8000 });
    const app = await one("select * from site_member_applications where form_id=$1 and email=$2", [form.id, newEmail]);
    check(!!app && app.status === "pending" && app.gender === "female" && app.company_name === `PT Baru ${RUN}`
      && app.answers.length === 2 && app.answers[0].label === "Nomor KTP" && app.answers[1].value === "Dedicated desk",
      "submitted: a pending application with standard data and labelled answers");
    check(app && app.nickname === "Sari" && app.birth_year === 1995 && app.group_id === formGroup.id
      && app.social_media === "@sari.cowork (Instagram)" && /^member-photos\/[0-9a-f-]+\/[0-9a-f-]+\.jpg$/.test(app.photo_key ?? ""),
      `nickname, birth year, group, social media and photo stored — ${app?.photo_key}`);
    check(app?.username === uname(newEmail) && /^\$2[aby]\$10\$/.test(app?.password_hash ?? "") && !JSON.stringify(app).includes(signupPw),
      `the chosen username is kept and the password only as a bcrypt hash (${app?.username})`);
    check(app?.telegram === "Sari_Cowork" && Number(app?.telegram_id) === 777000111,
      `the Telegram button's verified login is stored: username and id (${app?.telegram}, ${app?.telegram_id})`);

    const stored = app?.photo_key && fs.existsSync(path.join(process.cwd(), ".local-private", app.photo_key))
      ? fs.readFileSync(path.join(process.cwd(), ".local-private", app.photo_key)) : null;
    check(!!stored && stored[0] === 0xff && stored[1] === 0xd8 && stored.length < photoFile.buffer.length && stored.length < 900 * 1024,
      `the photo was shrunk to JPEG in the browser (${photoFile.buffer.length} → ${stored?.length} bytes)`);
    check(!(await one("select 1 x from site_members sm join users u on u.id=sm.user_id where u.email=$1", [newEmail])),
      "…and no member yet: staff accept first");
    await ctx.close();

    // The same email again while it waits: refused, still one.
    const again = await open(null, `/daftar/${form.public_token}`);
    await fill(again.p, { name: `Sari ${RUN}`, email: newEmail.toUpperCase(), ktp: "1" });
    await again.p.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await again.p.waitForTimeout(1500);
    check(/sudah kami terima/.test(await again.p.textContent("main")), "a second submission with the same email is refused");
    // Required question missing: the server refuses even past the browser.
    await again.p.evaluate(() => document.querySelectorAll("[required], [min], [max], [pattern], [minlength]").forEach((e) => { for (const a of ["required", "min", "max", "pattern", "minlength"]) e.removeAttribute(a); }));
    for (const [what, patch, msg] of [
      ["no nickname", { nickname: "" }, /Nama panggilan harus diisi/],
      ["no birth year", { birth: "" }, /Tahun lahir harus diisi/],
      ["a birth year in 1850", { birth: "1850" }, /Tahun lahir tidak valid/],
      ["a birth year in the future", { birth: String(new Date().getFullYear() + 1) }, /Tahun lahir tidak valid/],
      ["a Telegram username too short", { telegram: "@abc" }, /Username Telegram tidak valid/],
      ["a Telegram username with a space", { telegram: "sari cowork" }, /Username Telegram tidak valid/],
      ["a Telegram login signed with another token", { telegram: "", tgAuth: tgSign({ id: 5, username: "Palsu_Saja", auth_date: Math.floor(Date.now() / 1000) }, "123:not-our-bot") }, /Verifikasi Telegram gagal/],
      ["a username with a space", { username: "sari cowork" }, /Username tidak valid/],
      ["a username taken by another account", { username: "taken_" + RUN.toLowerCase() }, /sudah dipakai/],
      ["a password of 5 characters", { password: "abc12", confirm: "abc12" }, /Password minimal 8 karakter/],
      ["a password confirmation that differs", { confirm: "Lain#2468xx" }, /Konfirmasi password tidak sama/],
      ["a Telegram login two days old", { telegram: "", tgAuth: tgSign({ id: 6, username: "Lama_Sekali", auth_date: Math.floor(Date.now() / 1000) - 2 * 86400 }) }, /kedaluwarsa/],
    ]) {
      await fill(again.p, { name: `Cek ${RUN}`, email: `cek-${RUN}@test.invalid`, ktp: "1", ...patch });
      await again.p.getByRole("button", { name: "Kirim pendaftaran" }).click();
      await again.p.waitForTimeout(1200);
      check(msg.test(await again.p.textContent("main")), `the server refuses ${what}`);
      if (await again.p.locator("[data-telegram-connected]").count()) await again.p.getByRole("button", { name: "Lepas" }).click();
    }
    // Another site's group forced into the dropdown.
    await again.p.evaluate((id) => { const o = document.createElement("option"); o.value = id; o.text = "x"; document.querySelector('select[name="group_id"]').append(o); }, otherGroup.id);
    await fill(again.p, { name: `Cek ${RUN}`, email: `cek-${RUN}@test.invalid`, ktp: "1", group: otherGroup.id, telegram: "" });
    await again.p.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await again.p.waitForTimeout(1200);
    check(/Team tidak dikenal/.test(await again.p.textContent("main")), "another site's team is refused");
    await again.p.locator('select[name="group_id"]').selectOption("");
    // Not an image: the browser refuses it before anything is sent.
    await again.p.locator("[data-photo-input]").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not an image at all") });
    await again.p.waitForTimeout(800);
    check(/Format foto tidak didukung/.test(await again.p.textContent("main")), "a file that is not an image is refused");
    check(!(await one("select 1 x from site_member_applications where email=$1", [`cek-${RUN}@test.invalid`])), "…none of the refused attempts stored anything");
    await fill(again.p, { name: `Tanpa KTP ${RUN}`, email: `noktp-${RUN}@test.invalid`, ktp: "" });
    await again.p.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await again.p.waitForTimeout(1500);
    check(/"Nomor KTP" wajib diisi/.test(await again.p.textContent("main")), "a required question left empty is refused by the server");
    // Honeypot filled: answered as done, nothing stored.
    await again.p.evaluate(() => { document.querySelector('input[name="website"]').value = "http://spam"; });
    await fill(again.p, { name: `Bot ${RUN}`, email: `bot-${RUN}@test.invalid`, ktp: "9" });
    await again.p.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await again.p.waitForTimeout(1500);
    check(!(await one("select 1 x from site_member_applications where email=$1", [`bot-${RUN}@test.invalid`])), "honeypot: nothing stored");
    await again.ctx.close();
  }

  // An existing member applies too, and a stranger who will be rejected.
  const existing = await person("ada", site.id, null);
  const existingSm = await one("insert into site_members(site_id, user_id) values ($1,$2) returning id", [site.id, existing.id]);
  // Ada's own profile (20261216090000: account data). A public form can be
  // sent with anybody's email: accepting it must not overwrite this.
  await db.query("update users set nickname='Ada Asli', birth_year=1980, profession=null, gender=null where id=$1", [existing.id]);
  for (const [n, e] of [[`Ada ${RUN}`, existing.email], [`Tolak ${RUN}`, `tolak-${RUN}@test.invalid`]]) {
    const { ctx, p } = await open(null, `/daftar/${form.public_token}`);
    await fill(p, { name: n, email: e, ktp: "123", telegram: n.startsWith("Ada") ? "t.me/Ada_Typed" : undefined });
    await p.getByRole("button", { name: "Kirim pendaftaran" }).click();
    await p.locator("[data-signup-done]").waitFor({ timeout: 8000 });
    await ctx.close();
  }

  {
    const { ctx, p } = await open(fo, `/site/${slug}/members?tab=formulir`);
    check(/Formulir \(3 baru\)/.test(await p.getByRole("tab", { name: /Formulir/ }).textContent()), "the tab counts 3 waiting");
    const q = await p.locator(`[data-application="${newEmail}"]`).textContent();
    check(/Dedicated desk/.test(q), "the queue shows the answers");
    check(/\(Sari\)/.test(q) && /1995/.test(q) && q.includes(`Grup Form ${RUN}`) && /@sari\.cowork/.test(q) && /@Sari_Cowork · terhubung & terverifikasi/.test(q), "…and nickname, birth year, group, social media and the verified Telegram");
    const img = p.locator(`[data-application="${newEmail}"] [data-application-photo]`);
    await img.waitFor({ timeout: 5000 }).catch(() => {});
    check(await img.evaluate((e) => e.complete && e.naturalWidth > 0 && e.naturalWidth <= 800).catch(() => false), "…and the photo, at most 800 px wide");
    await p.locator(`[data-application="${newEmail}"]`).getByRole("button", { name: "Terima" }).click();
    await p.waitForTimeout(2500);
    // The profile lands on the account (20261216090000), the company and group on the site's row.
    const sm = await one(`select sm.id, sm.user_id, sm.company_name, sm.group_id, sm.nickname as sm_nickname, sm.photo_key as sm_photo_key,
        u.name, u.phone_whatsapp, u.gender, u.nickname, u.birth_year, u.social_media, u.photo_key, u.telegram, u.telegram_id
      from site_members sm join users u on u.id=sm.user_id where sm.site_id=$1 and lower(u.email)=$2`, [site.id, newEmail]);
    const app = await one("select * from site_member_applications where form_id=$1 and email=$2", [form.id, newEmail]);
    check(!!sm && sm.name === `Sari ${RUN}` && sm.gender === "female" && sm.company_name === `PT Baru ${RUN}` && sm.phone_whatsapp === "0812 3456 7890",
      "accepted: a new account and site member with the data they typed");
    check(sm && sm.nickname === "Sari" && sm.birth_year === 1995 && sm.social_media === "@sari.cowork (Instagram)"
      && sm.group_id === formGroup.id && sm.photo_key === app.photo_key && sm.telegram === "Sari_Cowork" && Number(sm.telegram_id) === 777000111,
      "…with nickname, birth year, social media, Telegram, photo, and placed in the chosen group");
    check(sm && sm.sm_nickname === null && sm.sm_photo_key === null, "…the profile on the account, not on the site's row");
    check(app.status === "approved" && app.site_member_id === sm?.id && !!app.reviewed_at, "application approved and linked to the member");
    sariMemberId = sm?.id;
    const acct = await one("select username from users where lower(email)=$1", [newEmail]);
    check(acct?.username === uname(newEmail) && app.password_hash === null,
      `the new account got the chosen username, and the hash was cleared from the application (${acct?.username})`);
    // Sign in with the username and the password chosen on the form.
    {
      const lc = await browser.newContext();
      const lp = await lc.newPage();
      await lp.goto(`${BASE}/auth/login`);
      await lp.locator("#email").fill(uname(newEmail));
      await lp.locator("#password").fill(signupPw);
      await lp.locator("form:has(#password) button[type=submit]").click();
      await lp.waitForURL((u) => !/\/auth\/login/.test(u.pathname), { timeout: 10000 }).catch(() => {});
      check(!/\/auth\/login/.test(new URL(lp.url()).pathname) && (await lc.cookies()).some((c) => /auth-token/.test(c.name)),
        `signs in with the username and the form's password (${new URL(lp.url()).pathname})`);
      await lp.goto(`${BASE}/auth/login`);
      await lc.clearCookies();
      await lp.goto(`${BASE}/auth/login`);
      await lp.locator("#email").fill(uname(newEmail));
      await lp.locator("#password").fill("salah-sekali-1");
      await lp.locator("form:has(#password) button[type=submit]").click();
      await lp.waitForTimeout(2000);
      const wrong = await lp.textContent("main");
      await lp.locator("#email").fill("tidak_ada_" + RUN.toLowerCase());
      await lp.locator("#password").fill(signupPw);
      await lp.locator("form:has(#password) button[type=submit]").click();
      await lp.waitForTimeout(2000);
      check(/Invalid login credentials/.test(wrong) && /Invalid login credentials/.test(await lp.textContent("main")),
        "a wrong password and an unknown username get the same answer");
      await lc.close();
    }

    await p.locator(`[data-application="${existing.email}"]`).getByRole("button", { name: "Terima" }).click();
    await p.waitForTimeout(2500);
    const n = await one("select count(*)::int n from site_members where site_id=$1 and user_id=$2", [site.id, existing.id]);
    const ea = await one("select site_member_id, status from site_member_applications where email=$1", [existing.email]);
    check(n.n === 1 && ea.site_member_id === existingSm.id && ea.status === "approved", "an existing member is linked, not added twice");
    check(/password lamanya tetap berlaku/.test(await p.textContent("main")), "accepting an existing account says its old password stays");
    const ep = await existing.sb.auth.signInWithPassword({ email: existing.email, password: pw });
    check(!ep.error, "…and it does: the existing account still signs in with its own password");
    const et = await one("select telegram, telegram_id, nickname, birth_year, gender from users where id=$1", [existing.id]);
    check(et.telegram === "Ada_Typed" && et.telegram_id === null, `a typed t.me link fills the blank as a bare, unverified username (${et.telegram})`);
    check(et.nickname === "Ada Asli" && et.birth_year === 1980,
      `a form sent with an existing account's email does not overwrite its profile (${et.nickname}, ${et.birth_year})`);
    check(et.gender === "female", "…it only fills what the account had blank");

    await p.locator(`[data-application="tolak-${RUN}@test.invalid"]`).getByRole("button", { name: "Tolak" }).click();
    await p.waitForTimeout(2000);
    const ra = await one("select status, review_note from site_member_applications where email=$1", [`tolak-${RUN}@test.invalid`]);
    check(ra.status === "rejected" && ra.review_note === "Data tidak lengkap", "rejected with the reason kept");
    check((await one("select password_hash from site_member_applications where email=$1", [`tolak-${RUN}@test.invalid`])).password_hash === null,
      "…and its password hash is thrown away");
    check(!(await one("select 1 x from users where email=$1", [`tolak-${RUN}@test.invalid`])), "…and no account made for them");
    await ctx.close();

    const prof = await open(fo, `/site/${slug}/members/${sm.id}`);
    const ans = await prof.p.locator("[data-form-answers]").textContent().catch(() => "");
    check(/Nomor KTP/.test(ans) && /3171234567890001/.test(ans), "the profile shows the form answers");
    check(await prof.p.locator('input[name="nickname"]').inputValue() === "Sari"
      && await prof.p.locator('input[name="birth_year"]').inputValue() === "1995", "the profile shows nickname and birth year");
    check(await prof.p.locator("[data-telegram-link]").getAttribute("href") === "https://t.me/Sari_Cowork"
      && await prof.p.locator("[data-telegram-verified]").count() === 1, "the profile links to the member's Telegram chat, marked verified");
    check(await prof.p.locator("[data-member-photo] img").evaluate((e) => e.complete && e.naturalWidth > 0).catch(() => false), "the profile shows the photo");
    // Sari has signed in (above): her profile is hers now (20261216090000).
    // Staff see it read-only, and a forced save changes nothing.
    await prof.p.getByRole("button", { name: "Edit info member" }).click();
    check(await prof.p.locator('[data-profile-locked="member"]').isVisible()
      && await prof.p.locator('input[name="birth_year"]').isDisabled()
      && await prof.p.locator('[data-member-photo] input[type="file"]').count() === 0,
      "a member who has signed in: staff see the profile read-only, \"diatur oleh member\"");
    await prof.p.evaluate(() => document.querySelectorAll("input[disabled], select[disabled]").forEach((e) => e.removeAttribute("disabled")));
    await prof.p.locator('input[name="birth_year"]').fill("1996");
    await prof.p.locator('input[name="nickname"]').fill("Diganti Staf");
    await prof.p.getByRole("button", { name: "Simpan perubahan" }).click();
    await prof.p.waitForTimeout(2000);
    const sm2 = await one("select birth_year, nickname, photo_key from users where id=$1", [sm.user_id]);
    check(sm2.birth_year === 1995 && sm2.nickname === "Sari" && sm2.photo_key === sm.photo_key,
      "…and a forced save does not change it");
    check(/diatur oleh member sendiri/.test(await prof.p.textContent("main")), "…staff are told the member keeps it");
    await prof.ctx.close();

    // The photo route: this site's staff yes; another site's staff and the public, not-found.
    const route = (sitePart, q) => `/api/site/${sitePart}/member-photo?${q}`;
    for (const [who, url, want, what] of [
      [fo, route(slug, `member=${sm.id}`), 200, "this site's staff open the member's photo"],
      [fo, route(slug, `application=${app.id}`), 200, "…and the applicant's"],
      [outsider, route(slug, `member=${sm.id}`), 404, "another site's staff cannot, via this site"],
      [outsider, route(`other-${RUN}`, `member=${sm.id}`), 404, "…nor via their own site"],
      [null, route(slug, `member=${sm.id}`), 404, "the public cannot"],
    ]) {
      const c = await browser.newContext(); if (who) await c.addCookies(who.cookies);
      const r2 = await c.request.get(`${BASE}${url}`, { maxRedirects: 0 });
      check(r2.status() === want && (want !== 200 || /^image\//.test(r2.headers()["content-type"] ?? "")), `${what} (${r2.status()})`);
      await c.close();
    }
  }

  {
    // Another site's staff: the forms tab of this site is not theirs.
    const { ctx, status } = await open(outsider, `/site/${slug}/members?tab=formulir`);
    check(status === 404 || status === 403 || status === 307, `another site's staff cannot open this site's forms (${status})`);
    await ctx.close();
    // Closed form: shown closed, refused.
    await db.query("update site_member_forms set status='closed' where id=$1", [form.id]);
    const c = await open(null, `/daftar/${form.public_token}`);
    check(await c.p.locator("[data-form-closed]").count() === 1 && await c.p.locator("[data-signup-form]").count() === 0, "a closed form says so and has no fields");
    await c.ctx.close();
    const bad = await open(null, `/daftar/${"x".repeat(24)}`);
    check(bad.status === 404, "an unknown token is a 404");
    await bad.ctx.close();
  }

  // ── B. group memberships → company folio, in bulk ────────────────────────
  const group = await one("insert into site_member_groups(site_id, name, contact_name, contact_email, contact_phone) values ($1,$2,'Budi',$3,'081234567890') returning id",
    [site.id, `PT Grup ${RUN}`, `pic-${RUN}@test.invalid`]);
  const gm = [];
  for (const t of ["g1", "g2", "g3"]) {
    const u = await person(t, site.id, null);
    gm.push(await one("insert into site_members(site_id, user_id, group_id) values ($1,$2,$3) returning id", [site.id, u.id, group.id]));
  }
  const groupPage = `/site/${slug}/members/grup/${group.id}`;
  {
    const { ctx, p } = await open(fo, groupPage);
    await p.getByRole("checkbox", { name: "Pilih semua anggota" }).check();
    await p.getByRole("button", { name: "Buat membership" }).click();
    await p.locator('select[name="plan_id"]').selectOption("");
    await p.locator('input[name="starts_on"]').fill(new Date(Date.now() - 70 * 86400000).toISOString().slice(0, 10));
    await p.locator('input[name="ends_on"]').fill(new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10));
    await p.locator('input[name="price"]').fill("400000");
    await p.locator('select[name="folio"]').selectOption("group");
    await p.getByRole("button", { name: /Buat 3 membership/ }).click();
    await p.waitForTimeout(2500);
    const ms = await all("select id, status from memberships where group_id=$1", [group.id]);
    const ch = await all("select status, membership_period_id from folio_charges where group_id=$1", [group.id]);
    check(ms.length === 3 && ms.every((m) => m.status === "active"), `3 memberships created on the group folio, active (${ms.map((m) => m.status)})`);
    check(ch.length >= 9 && ch.every((c) => c.status === "pending" && c.membership_period_id), `one pending group-folio charge per month each (${ch.length})`);
    check(!(await one("select 1 x from folio_charges where site_member_id = any($1)", [gm.map((g) => g.id)])), "nothing on the members' own folios");
    await ctx.close();
  }
  {
    // Credit limit across the batch: room for one more membership, not two → none.
    const used = Number((await one("select folio_balance(null, $1) b", [group.id])).b);
    await db.query("update site_member_groups set credit_limit=$2 where id=$1", [group.id, used + 400000 * 4]);
    const before = Number((await one("select count(*) n from memberships where group_id=$1", [group.id])).n);
    const { ctx, p } = await open(fo, groupPage);
    await p.getByRole("checkbox", { name: "Pilih semua anggota" }).check();
    await p.getByRole("button", { name: "Buat membership" }).click();
    await p.locator('select[name="plan_id"]').selectOption("");
    await p.locator('input[name="starts_on"]').fill(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
    await p.locator('input[name="ends_on"]').fill(new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10));
    await p.locator('input[name="price"]').fill("400000");
    await p.locator('select[name="folio"]').selectOption("group");
    await p.getByRole("button", { name: /Buat 3 membership/ }).click();
    await p.waitForTimeout(2500);
    const after = Number((await one("select count(*) n from memberships where group_id=$1", [group.id])).n);
    check(/batas kredit/i.test(await p.textContent("main")) && after === before, "over the group's credit limit across the batch: refused, none kept");
    await db.query("update site_member_groups set credit_limit=null where id=$1", [group.id]);
    await ctx.close();
  }
  {
    // Existing unpaid group memberships (sold without folio) → folio in one go.
    const ids = [];
    for (const [i, g] of gm.entries()) {
      ids.push((await one(`insert into memberships(membership_code, site_id, site_member_id, group_id, member_name, starts_on, ends_on, price, period, status, payment_status)
        values ($1,$2,$3,$4,$5, current_date + 100, current_date + 160, 250000, 'monthly', 'pending', 'unpaid') returning id`,
        [`MB-B${i}-${RUN}`, site.id, g.id, group.id, `g${i} ${RUN}`])).id);
    }
    const paid = await one(`insert into memberships(membership_code, site_id, site_member_id, group_id, member_name, starts_on, ends_on, price, period, status, payment_status)
      values ($1,$2,$3,$4,'x', current_date + 200, current_date + 230, 250000, 'monthly', 'active', 'paid') returning id`, [`MB-BP-${RUN}`, site.id, gm[0].id, group.id]);
    const { ctx, p } = await open(fo, groupPage);
    for (const i of [0, 1, 2]) await p.getByRole("checkbox", { name: `Pilih MB-B${i}-${RUN}` }).check();
    await p.getByRole("checkbox", { name: `Pilih MB-BP-${RUN}` }).check();
    const btn = p.getByRole("button", { name: /Tagihkan ke folio team/ });
    check(/Rp750\.000/.test(await btn.textContent()), "the button totals only the chargeable ones (paid one left out)");
    await btn.click();
    await p.waitForTimeout(2500);
    const n = await one("select count(*)::int n from folio_charges fc join membership_periods mp on mp.id=fc.membership_period_id where mp.membership_id = any($1) and fc.group_id=$2", [ids, group.id]);
    const st = await all("select status from memberships where id = any($1)", [ids]);
    check(n.n >= 3 && st.every((s) => s.status === "active"), `3 existing memberships charged to the group folio at once (${n.n} months), active`);
    check(!(await one("select 1 x from folio_charges fc join membership_periods mp on mp.id=fc.membership_period_id where mp.membership_id=$1", [paid.id])), "the paid one was not charged");
    check(await p.locator(`[data-group-membership="MB-B0-${RUN}"] [data-on-folio]`).count() === 1, "marked “Di folio” in the list");
    await ctx.close();
  }
  {
    // All or nothing in the database too: one not chargeable stops the batch.
    const a = await one(`insert into memberships(membership_code, site_id, site_member_id, group_id, member_name, starts_on, ends_on, price, period, status, payment_status)
      values ($1,$2,$3,$4,'a', current_date + 300, current_date + 330, 100000, 'monthly', 'pending', 'unpaid') returning id`, [`MB-AN-${RUN}`, site.id, gm[1].id, group.id]);
    const c = await one(`insert into memberships(membership_code, site_id, site_member_id, group_id, member_name, starts_on, ends_on, price, period, status, payment_status)
      values ($1,$2,$3,$4,'c', current_date + 300, current_date + 330, 100000, 'monthly', 'cancelled', 'unpaid') returning id`, [`MB-CN-${RUN}`, site.id, gm[2].id, group.id]);
    let msg = "";
    try { await db.query("select charge_group_memberships_to_folio($1, $2)", [group.id, [a.id, c.id]]); } catch (e) { msg = `${e.message} ${e.detail}`; }
    const ok = !(await one("select 1 x from folio_charges fc join membership_periods mp on mp.id=fc.membership_period_id where mp.membership_id=$1", [a.id]));
    check(/not_chargeable/.test(msg) && msg.includes(`MB-CN-${RUN}`) && ok, "a cancelled one in the batch: refused, named, nothing charged");
    let foreign = "";
    const og = await one("insert into site_member_groups(site_id, name) values ($1,$2) returning id", [other.id, `Lain ${RUN}`]);
    try { await db.query("select charge_group_memberships_to_folio($1, $2)", [og.id, [a.id]]); } catch (e) { foreign = e.message; }
    check(/membership_not_found/.test(foreign), "another site's group cannot take this site's memberships");
  }

  // ── C. statements by email / Telegram ────────────────────────────────────
  await db.query("select post_due_folio_membership_periods(null)");
  const owed = Number((await one("select coalesce(sum(amount-paid_amount-adjusted_amount),0) s from folio_charges where group_id=$1 and status='open'", [group.id])).s);
  check(owed > 0, `served months posted: the group folio owes Rp${owed.toLocaleString("id-ID")}`);
  const statementPath = `/site/${slug}/folio/g-${group.id}/tagihan`;
  {
    const { ctx, p } = await open(fin, statementPath);
    check(await p.locator("[data-panel='send-statement']").count() === 1, "finance sees “Kirim tagihan ini”");
    await p.getByRole("button", { name: "Email" }).click();
    await p.waitForTimeout(2500);
    const s = await one("select * from folio_statement_sends where group_id=$1 and channel='email' order by created_at desc limit 1", [group.id]);
    check(!!s && s.status === "sent" && s.recipient === `pic-${RUN}@test.invalid` && s.trigger === "manual" && Number(s.amount) === owed,
      `email to the group's PIC recorded as sent with the amount owed (${s?.status}, ${s?.error ?? ""})`);
    check(/Tagihan terkirim/.test(await p.textContent("main")), "the page says it was sent");

    check(await p.getByRole("button", { name: /WhatsApp/ }).count() === 0, "WhatsApp is no longer offered");
    // t.me is outside this machine: answer it locally and read the URL asked for.
    await ctx.route(/t\.me/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>tg</p>" }));
    const [popup] = await Promise.all([ctx.waitForEvent("page"), p.getByRole("button", { name: "Bagikan ke Telegram" }).click()]);
    await popup.waitForURL(/t\.me/, { timeout: 10000 }).catch(() => {});
    const tgUrl = popup.url();
    const w = await one("select * from folio_statement_sends where group_id=$1 and channel='telegram'", [group.id]);
    check(/^https:\/\/t\.me\/share\/url\?url=/.test(tgUrl) && w?.status === "prepared" && w?.purpose === "statement",
      `a team's statement opens Telegram's share page, recorded as prepared (${tgUrl.slice(0, 60)})`);
    check(/tagihan%2F|tagihan\//.test(tgUrl), "the Telegram message carries the statement link");
    // A payment reminder by email.
    await p.locator("[data-send-purpose]").selectOption("reminder");
    await p.getByRole("button", { name: "Email" }).click();
    await p.waitForTimeout(2500);
    const rem = await one("select * from folio_statement_sends where group_id=$1 and purpose='reminder'", [group.id]);
    check(rem?.channel === "email" && rem?.status === "sent" && /Pengingat terkirim/.test(await p.textContent("main")),
      `a payment reminder is sent by email and recorded as a reminder (${rem?.status})`);
    await ctx.close();
    // A member who connected Telegram: the bot sends it to them.
    const mp = await open(fin, `/site/${slug}/folio/m-${sariMemberId}/tagihan`);
    check(await mp.p.locator("[data-send-telegram='bot']").count() === 1, "for a connected member the button is the bot");
    await mp.p.locator("[data-send-telegram]").click();
    await mp.p.waitForTimeout(2500);
    const tb = await one("select * from folio_statement_sends where site_member_id=$1 and channel='telegram'", [sariMemberId]);
    check(tb?.status === "sent" && tb?.recipient === "@Sari_Cowork" && /terkirim lewat Telegram/.test(await mp.p.textContent("main")),
      `the bot sent the statement to @Sari_Cowork (${tb?.status} ${tb?.error ?? ""})`);
    await mp.ctx.close();

    // The link: no login, the amount, unknown and expired tokens are 404.
    const pub = await open(null, `/tagihan/${s.token}`);
    const closing = await pub.p.locator("[data-statement-closing]").textContent();
    check(pub.status === 200 && closing.replace(/\D/g, "") === String(owed), `the public statement shows Rp${owed.toLocaleString("id-ID")} owed`);
    await pub.ctx.close();
    const nf = await open(null, `/tagihan/${"A".repeat(43)}`);
    check(nf.status === 404, "an unknown statement token is a 404");
    await nf.ctx.close();
    await db.query("update folio_statement_sends set expires_at = now() - interval '1 day' where id=$1", [w.id]);
    const ex = await open(null, `/tagihan/${w.token}`);
    check(ex.status === 404, "an expired statement link is a 404");
    await ex.ctx.close();

    const desk = await open(fo, statementPath);
    check(desk.status === 200 && await desk.p.locator("[data-panel='send-statement']").count() === 0, "the front desk can print but not send");
    await desk.ctx.close();
  }
  {
    // Monthly cron: once per folio per month.
    const day = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", day: "2-digit" }).format(new Date()));
    const cron = async () => (await (await fetch(`${BASE}/api/cron/daily`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).json())
      .steps.find((s) => s.step === "send-folio-statements");
    const r1 = await cron();
    const auto1 = await all("select * from folio_statement_sends where group_id=$1 and trigger='auto'", [group.id]);
    if (day <= 7) {
      check(auto1.length === 1 && auto1[0].status === "sent" && auto1[0].period_month.toISOString !== undefined, `cron emailed the group folio once (${r1?.succeeded} sent overall)`);
      const r2 = await cron();
      const auto2 = await all("select * from folio_statement_sends where group_id=$1 and trigger='auto'", [group.id]);
      check(auto2.length === 1, `a second cron run the same month sends nothing more (${JSON.stringify(r2?.notes ?? {})})`);
      const fromPrev = await one("select period_from from folio_statement_sends where id=$1", [auto1[0].id]);
      check(new Date(fromPrev.period_from).getUTCDate() === 1, "the monthly statement starts on the first of last month");
    } else {
      check(r1 && /only on days/.test(JSON.stringify(r1.notes)), "outside days 1–7 the cron step does nothing and says so");
    }
    const rem = (await (await fetch(`${BASE}/api/cron/daily`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).json())
      .steps.find((s) => s.step === "send-folio-reminders");
    if (day >= 15 && day <= 21) check(rem && rem.candidates > 0, `cron sends payment reminders mid-month (${JSON.stringify(rem)})`);
    else check(rem && /only on days 15-21/.test(JSON.stringify(rem.notes)), "outside days 15–21 the reminder step does nothing and says so");
    // Per-site switch off: finance unticks it; the site is left out.
    const { ctx, p } = await open(fin, `/site/${slug}/folio`);
    await p.locator('input[name="folio_statement_auto"]').uncheck();
    await p.waitForTimeout(1500);
    check((await one("select folio_statement_auto a from sites where id=$1", [site.id])).a === false, "finance can switch the monthly email off");
    await ctx.close();
  }

  // ── D. site logo, header, unit and facility photos, floor plans ─────────
  {
    const bo = await person("bo", site.id, "back_office");
    const unit = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,$2,'meeting_room','hourly',6,150000) returning id", [site.id, `Ruang Foto ${RUN}`]);
    const otherUnit = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,$2,'meeting_room','hourly',6,150000) returning id", [other.id, `Ruang Lain ${RUN}`]);
    const am = await one("select id, label from amenities where code='wifi'");
    await db.query("insert into site_amenities(site_id, amenity_id) values ($1,$2) on conflict do nothing", [site.id, am.id]);

    // Back office → Foto & Denah (7 Dec 2026): logo, header, hero, floor plans.
    const { ctx, p } = await open(bo, `/site/${slug}/photos`);
    check(await p.locator("[data-panel='site-photos']").count() === 1, "Back office has a Foto & Denah page");
    check(await p.locator("[data-app-sidebar] a[href$='/photos']").count() >= 1, "…linked from the sidebar");
    const upload = async (scope, label) => {
      await scope.getByLabel(label, { exact: true }).setInputFiles(photoFile);
      await p.waitForTimeout(3000);
    };
    await upload(p.locator("[data-panel='site-brand']"), "Unggah logo");
    await upload(p.locator("[data-panel='site-brand']"), "Unggah foto header");
    await upload(p.locator("[data-panel='site-brand']"), "Unggah foto utama");
    const keys = await one("select logo_key, header_key, hero_key from sites where id=$1", [site.id]);
    check(/^site-photos\//.test(keys.hero_key ?? "") && keys.hero_key !== keys.header_key, `the hero picture (exterior) is stored on its own (${keys.hero_key})`);
    check(/^site-photos\/[0-9a-f-]+\/[0-9a-f-]+\.jpg$/.test(keys.logo_key ?? "") && /^site-photos\//.test(keys.header_key ?? ""),
      `logo and header stored in the private bucket (${keys.logo_key})`);
    const logoFile = fs.readFileSync(path.join(process.cwd(), ".local-private", keys.logo_key));
    check(logoFile[0] === 0xff && logoFile.length < photoFile.buffer.length, `the logo was shrunk to JPEG in the browser (${logoFile.length} bytes)`);
    await p.locator("[data-panel='floor-plans'] input[aria-label='Keterangan denah']").fill("Lantai 1");
    await upload(p.locator("[data-panel='floor-plans']"), "Tambah denah");
    await p.reload();
    for (const img of await p.locator("[data-site-photo] img, img[data-brand-image]").all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate((e) => e.complete ? null : new Promise((r) => { e.onload = e.onerror = r; }));
    }
    const shownBo = await p.locator("[data-site-photo] img, img[data-brand-image]").evaluateAll((els) => els.map((e) => e.complete && e.naturalWidth > 0));
    check(shownBo.length === 4 && shownBo.every(Boolean), `Foto & Denah shows logo, header, hero and the floor plan (${shownBo.length})`);
    await ctx.close();

    // Facilities: no separate photo section; photos go in the unit and facility forms.
    const fac = await open(bo, `/site/${slug}/facilities`);
    // The floor plan added on Foto & Denah has its place on Facilities (6 Dec 2026).
    const planImg = fac.p.locator("[data-panel='facility-floor-plans'] img");
    await planImg.first().scrollIntoViewIfNeeded().catch(() => {});
    await planImg.first().evaluate((e) => e.complete ? null : new Promise((r) => { e.onload = e.onerror = r; })).catch(() => {});
    check(await planImg.count() === 1 && await planImg.first().evaluate((e) => e.naturalWidth > 0).catch(() => false)
      && /Lantai 1/.test(await fac.p.locator("[data-panel='facility-floor-plans']").innerText()),
      "Facilities shows the floor plan, with its caption");
    const fp = fac.p;
    const up = async (scope) => {
      await scope.getByLabel("Tambah foto", { exact: true }).setInputFiles(photoFile);
      await fp.waitForTimeout(3000);
    };
    check(await fp.locator("[data-panel='site-photos']").count() === 0, "Facilities no longer has its own photo section");
    // An existing unit: the photo is sent as soon as it is picked.
    await fp.locator(`[data-unit-row="Ruang Foto ${RUN}"]`).getByRole("button", { name: "Ubah" }).click();
    await up(fp.locator(`[data-unit-photos="Ruang Foto ${RUN}"]`));
    check(!!(await one("select 1 x from site_photos where unit_id=$1", [unit.id])), "the unit form uploads a photo of an existing unit at once");
    await fp.locator("[data-unit-form='edit']").getByRole("button", { name: "Batal" }).click();
    // A new unit: the photo waits in the browser and is sent after the unit is created.
    await fp.getByRole("button", { name: "Tambah unit" }).click();
    const cf = fp.locator("[data-unit-form='create']");
    await cf.locator("input[name='name']").fill(`Unit Baru ${RUN}`);
    await up(fp.locator(`[data-unit-photos="baru"]`));
    check(await fp.locator("[data-queued-photo]").count() === 1, "a photo picked while creating a unit is held as a preview");
    await cf.getByRole("button", { name: "Tambah", exact: true }).click();
    await fp.waitForTimeout(4000);
    const newUnit = await one("select id from lettable_units where site_id=$1 and name=$2", [site.id, `Unit Baru ${RUN}`]);
    check(!!newUnit && !!(await one("select 1 x from site_photos where unit_id=$1", [newUnit.id])), "…and sent once the unit exists");
    // Building facilities: photos inside the facility form; a facility ticked
    // now gets its photo after saving.
    const am2 = await one("select id, label from amenities where code<>'wifi' and id not in (select amenity_id from site_amenities where site_id=$1) order by code limit 1", [site.id]);
    const sa = fp.locator("[data-panel='site-amenities']");
    await fp.getByRole("button", { name: "Kelola fasilitas" }).click();
    await fp.getByRole("menuitem", { name: /Fasilitas bersama/ }).click();
    await up(sa.locator(`[data-amenity-photos="${am.label}"]`));
    check(!!(await one("select 1 x from site_photos where amenity_id=$1 and site_id=$2", [am.id, site.id])), "the facility form uploads a photo of a saved facility at once");
    await sa.getByLabel(am2.label, { exact: true }).check();
    await up(sa.locator(`[data-amenity-photos="${am2.label}"]`));
    check(!(await one("select 1 x from site_photos where amenity_id=$1 and site_id=$2", [am2.id, site.id])), "a newly ticked facility's photo waits for saving");
    await sa.getByRole("button", { name: "Simpan fasilitas" }).click();
    await fp.waitForTimeout(4000);
    check(!!(await one("select 1 x from site_amenities where amenity_id=$1 and site_id=$2", [am2.id, site.id]))
      && !!(await one("select 1 x from site_photos where amenity_id=$1 and site_id=$2", [am2.id, site.id])), "…and is sent after the facility is saved");
    const ph = await all("select kind, unit_id, amenity_id, caption, storage_key from site_photos where site_id=$1 order by kind", [site.id]);
    check(ph.length === 5 && ph.some((x) => x.kind === "floor_plan" && x.caption === "Lantai 1")
      && ph.some((x) => x.kind === "unit" && x.unit_id === unit.id) && ph.some((x) => x.kind === "amenity" && x.amenity_id === am.id),
      `a floor plan (captioned), two unit photos and two facility photos saved (${ph.map((x) => x.kind)})`);
    await fp.reload();
    for (const img of await fp.locator("[data-unit-thumb] img, [data-amenity-gallery] img").all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate((e) => e.complete ? null : new Promise((r) => { e.onload = e.onerror = r; }));
    }
    const shown = await fp.locator("[data-unit-thumb] img, [data-amenity-gallery] img").evaluateAll((els) => els.map((e) => e.complete && e.naturalWidth > 0));
    check(shown.length === 4 && shown.every(Boolean), `Facilities shows each unit's and facility's photos (${shown.length})`);
    await fac.ctx.close();

    // The dashboard shows logo and header; the public form shows them too.
    const dash = await open(fo, `/site/${slug}`);
    check(await dash.p.locator("img[data-site-logo]").evaluate((e) => e.complete && e.naturalWidth > 0).catch(() => false)
      && await dash.p.locator("img[data-site-header]").count() === 1
      && await dash.p.locator("img[data-site-hero]").evaluate((e) => e.complete && e.naturalWidth > 0).catch(() => false),
      "the site dashboard shows the logo, header and hero");
    check(await dash.p.locator("[data-site-cover]").count() === 1, "…in the cover layout");
    check(await dash.p.locator("[data-site-cover] a[href$='/photos']").count() === 0, "…with no 'add photos' link once all three are set, and none for the front desk");
    check(await dash.p.locator("[data-panel='site-photos'] input[type=file]").count() === 0, "…and the front desk cannot upload (no editor there)");
    check(await dash.p.locator("[data-site-cover-title] h1").innerText() === `Forms ${RUN}`, "…with the site's name, large, beside the logo");
    {
      // Dashboard only (owner, 6 Dec 2026): the logo on the cover's bottom-left edge, the name to its right.
      const cover = await dash.p.locator("[data-site-cover]").boundingBox();
      const logo = await dash.p.locator("[data-site-cover] img[data-site-logo]").boundingBox();
      const title = await dash.p.locator("[data-site-cover-title] h1").boundingBox();
      check(cover && logo && title && logo.x - cover.x < cover.width / 4 && title.x > logo.x + logo.width - 1,
        `the dashboard logo sits at the left with the name beside it (logo x ${Math.round(logo?.x - cover?.x)}, title x ${Math.round(title?.x - cover?.x)})`);
    }
    await dash.ctx.close();
    // Every other page: the same banner, and only the page's own title below it (owner, 6 Dec 2026).
    for (const [sub, title] of [["/front-office", "Front office"], ["/members", "Member"], ["/facilities", "Units & Facilities"]]) {
      const pg = await open(fo, `/site/${slug}${sub}`);
      const logoOk = await pg.p.locator("[data-site-cover] img[data-site-logo]").evaluate((e) => e.complete && e.naturalWidth > 0).catch(() => false);
      const h1 = (await pg.p.locator("h1").first().innerText()).trim();
      check(logoOk && await pg.p.locator("[data-site-cover] img[data-site-header]").count() === 1 && h1 === title,
        `${sub} has the site banner and its own title "${title}" (got "${h1}")`);
      await pg.ctx.close();
    }
    await db.query("update site_member_forms set status='open' where id=$1", [form.id]);
    const pubf = await open(null, `/daftar/${form.public_token}`);
    check(await pubf.p.locator("img[data-site-logo]").evaluate((e) => e.complete && e.naturalWidth > 0).catch(() => false)
      && await pubf.p.locator("img[data-site-header]").evaluate((e) => e.complete && e.naturalWidth > 0).catch(() => false),
      "the public signup form shows the site's logo and header");
    {
      // The logo centred over the header's edge, then the site's name, large (owner, 6 Dec 2026).
      const card = await pubf.p.locator("[data-signup-head]").boundingBox();
      const logo = await pubf.p.locator("[data-signup-head] img[data-site-logo]").boundingBox();
      check(card && logo && Math.abs((logo.x + logo.width / 2) - (card.x + card.width / 2)) < 4
        && (await pubf.p.locator("[data-site-name]").innerText()).trim() === `Forms ${RUN}`,
        "the public form centres the logo and shows the site's name large");
    }
    await pubf.ctx.close();

    // Who may: the front desk cannot change images; another site's ids are not-found.
    const fd = await open(fo, `/site/${slug}/facilities`);
    check(await fd.p.locator("input[type=file]").count() === 0 && await fd.p.locator("[data-unit-thumb] img").count() === 2,
      "front office sees the unit photos but has no upload");
    await fd.ctx.close();
    const foPhotos = await open(fo, `/site/${slug}/photos`);
    check(foPhotos.status === 404, `front office cannot open Foto & Denah (HTTP ${foPhotos.status})`);
    await foPhotos.ctx.close();
    const unitPhoto = ph.find((x) => x.kind === "unit");
    const pid = (await one("select id from site_photos where storage_key=$1", [unitPhoto.storage_key])).id;
    for (const [who, url, want, what] of [
      [fo, `/api/site/${slug}/photo?photo=${pid}`, 200, "this site's staff open a unit photo"],
      [fo, `/api/site/${slug}/photo?brand=logo`, 200, "…and the logo"],
      [fo, `/api/site/${slug}/photo?brand=hero`, 200, "…and the hero picture"],
      [outsider, `/api/site/${slug}/photo?brand=hero`, 404, "another site's staff cannot open the hero"],
      [null, `/api/daftar/${form.public_token}/brand?which=hero`, 200, "the public form's token opens the hero"],
      [outsider, `/api/site/${slug}/photo?photo=${pid}`, 404, "another site's staff cannot, via this site"],
      [outsider, `/api/site/other-${RUN}/photo?photo=${pid}`, 404, "…nor via their own site"],
      [null, `/api/site/${slug}/photo?brand=logo`, 404, "the public cannot use the staff route"],
      [null, `/api/daftar/${form.public_token}/brand?which=logo`, 200, "the public form's token opens the logo"],
      [null, `/api/daftar/${form.public_token}/brand?which=floor_plan`, 404, "…but nothing else of the site"],
    ]) {
      const c = await browser.newContext(); if (who) await c.addCookies(who.cookies);
      const r2 = await c.request.get(`${BASE}${url}`, { maxRedirects: 0 });
      check(r2.status() === want && (want !== 200 || /^image\//.test(r2.headers()["content-type"] ?? "")), `${what} (${r2.status()})`);
      await c.close();
    }
    // In the database: a photo cannot point at another site's unit.
    let fk = "";
    try { await db.query("insert into site_photos(site_id, kind, unit_id, storage_key) values ($1,'unit',$2,$3)", [site.id, otherUnit.id, `x-${RUN}`]); } catch (e) { fk = e.message; }
    check(/site_photos_unit_fkey/.test(fk), "a photo of another site's unit is refused by the database");
    // Removing the facility from the site removes its photos.
    await db.query("delete from site_amenities where site_id=$1 and amenity_id=$2", [site.id, am.id]);
    check(!(await one("select 1 x from site_photos where site_id=$1 and kind='amenity' and amenity_id=$2", [site.id, am.id])), "taking a facility off the site removes its photos");
  }

  // ── Locked down ──────────────────────────────────────────────────────────
  {
    const anon = createClient(SUPA, process.env.ANON, { auth: { persistSession: false } });
    for (const t of ["site_member_forms", "site_member_applications", "folio_statement_sends", "site_photos"]) {
      const a = await anon.from(t).select("*").limit(1);
      const u = await fo.sb.from(t).select("*").limit(1);
      check(!!a.error && !!u.error, `${t}: anon and signed-in users cannot read it`);
    }
    const rls = await all("select relname from pg_class where relname in ('site_member_forms','site_member_applications','folio_statement_sends','site_photos') and relrowsecurity");
    check(rls.length === 4, "RLS on for all four tables");
    const own = await fo.sb.from("users").select("username").eq("id", fo.id).maybeSingle();
    const upd = await fo.sb.from("users").update({ username: "hacked_" + RUN.toLowerCase() }).eq("id", fo.id).select("id");
    check(!own.error && (upd.error || !(upd.data ?? []).length), "a signed-in user cannot set their own username through the API");
    const g = await one("select has_function_privilege('authenticated', 'charge_group_memberships_to_folio(uuid, uuid[], uuid)', 'execute') a, has_function_privilege('anon', 'charge_group_memberships_to_folio(uuid, uuid[], uuid)', 'execute') b");
    check(!g.a && !g.b, "charge_group_memberships_to_folio: service_role only");
  }

  check(errors.length === 0, `no 5xx (${errors.join(", ")})`);
  await browser.close();
  await db.end();
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed}/${res.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
