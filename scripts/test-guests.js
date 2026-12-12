#!/usr/bin/env node
/**
 * Guest list (site_guests, 20261225090000; owner, 11 Dec 2026), end to end.
 *
 * A meeting room booked at the front office for someone who is not a member
 * asks for a guest: full name and email required, nickname, company, phone
 * and social media optional. The guest is added to the site's list and the
 * booking points at them. The same email again is the same guest (blanks
 * filled, nothing overwritten); next time the desk picks them from the list.
 * Missing email is refused. The Guests page lists visits and spend, edits a
 * guest, and "Jadikan member" registers them: an active site member, their
 * bookings now on the account, nickname and social media on the profile.
 * Another site's staff cannot see the list. Also: a coworking contract linked
 * to an account makes the tenant a member (20261224090000).
 *
 * Needs the local stack and a built app started with the local Supabase env:
 *   npx supabase start && npm run build && npm run start
 *   ANON=… SERVICE=… NODE_PATH=<dir with pg, @supabase/*> node scripts/test-guests.js
 * ANON / SERVICE are the local keys from `npx supabase status` (never written
 * to a file). OUT=<dir> also saves screenshots there.
 */
const { chromium } = require("playwright");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");
const OUT = process.env.OUT, SUPA = "http://127.0.0.1:54321", BASE = "http://127.0.0.1:3000";
const RUN = Date.now().toString(36);
const res = [];
const check = (ok, what) => { res.push([ok, what]); console.log(ok ? "  ok  " : "  FAIL", what); };

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const one = async (sql, a = []) => (await db.query(sql, a)).rows[0];
  const all = async (sql, a = []) => (await db.query(sql, a)).rows;
  const svc = createClient(SUPA, process.env.SERVICE, { auth: { persistSession: false } });

  async function staff(tag) {
    const email = `guest-${tag}-${RUN}@test.invalid`, pw = "GuestList!2468";
    const { data: u } = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true });
    await svc.from("users").upsert({ id: u.user.id, name: `Guest ${tag}`, email }, { onConflict: "id" });
    const jar = new Map();
    const sb = createServerClient(SUPA, process.env.ANON, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) } });
    await sb.auth.signInWithPassword({ email, password: pw });
    return { id: u.user.id, jar };
  }

  const slug = `tamu-${RUN}`;
  const site = await one("insert into sites(name, slug, status, site_type, opening_time, closing_time) values ($1,$2,'active','coworking','08:00','21:00') returning id", [`Tamu ${RUN}`, slug]);
  const other = await one("insert into sites(name, slug, status) values ($1,$2,'active') returning id", [`Lain ${RUN}`, `lain-${RUN}`]);
  const fo = await staff("fo"), stranger = await staff("other");
  await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'front_office'), ($3,$4,'front_office')", [site.id, fo.id, other.id, stranger.id]);
  const room = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'Ruang Rapat','meeting_room','hourly',8,100000) returning id", [site.id]);
  const office = await one("insert into lettable_units(site_id, name, unit_type, letting_mode, capacity, price) values ($1,'RO1','private_room','lease',4,3000000) returning id", [site.id]);

  const browser = await chromium.launch();
  const pageFor = async (who) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([...who.jar].map(([name, value]) => ({ name, value, url: BASE })));
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.accept());
    return p;
  };
  const email = `rina-${RUN}@tamu.test`;

  try {
    const p = await pageFor(fo);
    const book = async (day, from, to, fill) => {
      await p.goto("about:blank");
      await p.goto(`${BASE}/site/${slug}/front-office#booking`);
      await p.getByRole("button", { name: "Booking baru" }).click();
      await p.selectOption('select[name="unit_id"]', room.id);
      await fill();
      await p.fill('input[name="date"]', day);
      await p.fill('input[name="start_time"]', from);
      await p.fill('input[name="end_time"]', to);
      await p.getByRole("button", { name: "Simpan booking" }).click();
    };

    // ── 1. a new guest, all fields ──────────────────────────────────────────
    await book("2031-08-01", "10:00", "12:00", async () => {
      check(await p.locator("[data-booking-guest]").count() === 1, "meeting room without a member asks for a guest");
      check(await p.locator('input[name="tenant_name"]').count() === 0, "no free-typed booker name any more");
      await p.fill('input[name="guest_full_name"]', "Rina Kartika");
      await p.fill('input[name="guest_email"]', email.toUpperCase());
      await p.fill('input[name="guest_nickname"]', "Rin");
      await p.fill('input[name="guest_company"]', "PT Rapat Jaya");
      await p.fill('input[name="guest_profession"]', "Marketing manager");
      await p.fill('input[name="guest_social_media"]', "@rina.k");
      if (OUT) await p.screenshot({ path: `${OUT}/guest-booking-form.png`, fullPage: true });
    });
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 });
    const g = await one("select * from site_guests where site_id=$1", [site.id]);
    check(g && g.full_name === "Rina Kartika" && g.email === email && g.nickname === "Rin" && g.company === "PT Rapat Jaya" && g.profession === "Marketing manager" && g.social_media === "@rina.k" && g.phone === null,
      `guest added with the fields typed, email lower-cased (${g && g.email})`);
    const r1 = await one("select * from unit_reservations where unit_id=$1 order by created_at desc limit 1", [room.id]);
    check(r1.guest_id === g.id && r1.tenant_name === "Rina Kartika · PT Rapat Jaya" && r1.tenant_contact === email && r1.user_id === null,
      `booking points at the guest, name kept as text (${r1.tenant_name} / ${r1.tenant_contact})`);

    // ── 2. same email typed again: same guest, blanks filled only ───────────
    await book("2031-08-02", "10:00", "11:00", async () => {
      await p.fill('input[name="guest_full_name"]', "Rina K. (salah ketik)");
      await p.fill('input[name="guest_email"]', email);
      await p.fill('input[name="guest_phone"]', "0812-3456-7890");
      await p.fill('input[name="guest_company"]', "PT Lain");
    });
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 });
    const g2 = await one("select * from site_guests where id=$1", [g.id]);
    const n = await one("select count(*)::int n from site_guests where site_id=$1", [site.id]);
    check(n.n === 1 && g2.full_name === "Rina Kartika" && g2.company === "PT Rapat Jaya" && g2.phone === "0812-3456-7890",
      "same email: same guest; phone filled, name and company not overwritten");

    // ── 3. missing email refused ────────────────────────────────────────────
    await book("2031-08-03", "10:00", "11:00", async () => {
      await p.fill('input[name="guest_full_name"]', "Tanpa Email");
      await p.locator('input[name="guest_email"]').evaluate((el) => { el.removeAttribute("required"); el.type = "text"; });
    });
    await p.getByText("Email tamu harus diisi").waitFor({ timeout: 10000 });
    check(true, "a guest without email is refused with a readable message");
    check((await one("select count(*)::int n from site_guests where site_id=$1", [site.id])).n === 1, "…and nobody was added");

    // ── 4. next time: picked from the list ──────────────────────────────────
    await book("2031-08-04", "14:00", "15:00", async () => {
      await p.locator('input[type="hidden"][name="guest_id"] + input[role="combobox"]').fill("Rina");
      await p.getByRole("option", { name: /Rina Kartika/ }).first().click();
      check(await p.locator('input[name="guest_full_name"]').count() === 0, "picking a guest hides the new-guest fields");
    });
    await p.waitForURL(/\/site\/booking\//, { timeout: 15000 });
    const visits = await all("select id, total_price from unit_reservations where guest_id=$1", [g.id]);
    check(visits.length === 3, `three bookings on the guest (${visits.length})`);

    // ── 5. the Guests page ─────────────────────────────────────────────────
    await p.goto(`${BASE}/site/${slug}`);
    check(await p.locator(`aside a[href="/site/${slug}/tamu"]`).count() > 0, "Guests is in the site menu");
    check(await p.locator(`aside a[href="/site/${slug}/formulir"]`).count() > 0, "Registration form is in the site menu");
    await p.goto(`${BASE}/site/${slug}/tamu`);
    const row = p.locator(`[data-guest="${email}"]`);
    check(await row.count() === 1, "guest listed");
    const txt = await row.textContent();
    check(/Marketing manager, PT Rapat Jaya/.test(txt), "Jabatan / Skill shown with the company");
    check(/3\s*kunjungan/.test(txt) && /Rp400\.000/.test(txt), `visits and spend shown (${txt.replace(/\s+/g, " ").slice(0, 160)})`);
    if (OUT) await p.screenshot({ path: `${OUT}/guest-list.png`, fullPage: true });

    await row.getByRole("button", { name: "Ubah" }).click();
    await row.locator('input[name="nickname"]').fill("Rina");
    await row.locator('textarea[name="notes"]').fill("Suka ruang rapat pagi");
    await row.getByRole("button", { name: "Simpan" }).click();
    await p.waitForTimeout(1500);
    const g3 = await one("select nickname, notes from site_guests where id=$1", [g.id]);
    check(g3.nickname === "Rina" && g3.notes === "Suka ruang rapat pagi", "guest edited from the list");

    // ── 6. another site's staff cannot see it ───────────────────────────────
    const q = await pageFor(stranger);
    const resp = await q.goto(`${BASE}/site/${slug}/tamu`);
    check(resp.status() === 404, `another site's front office gets 404 (${resp.status()})`);

    // ── 7. Jadikan member ──────────────────────────────────────────────────
    await p.goto(`${BASE}/site/${slug}/tamu`);
    await p.locator(`[data-guest="${email}"] [data-guest-convert]`).click();
    await p.locator(`[data-guest="${email}"] [data-guest-member]`).waitFor({ timeout: 15000 });
    const u = await one("select id, name, nickname, social_media, profession, phone_whatsapp from users where lower(email)=$1", [email]);
    const sm = u && await one("select id, status, company_name from site_members where site_id=$1 and user_id=$2", [site.id, u.id]);
    check(sm && sm.status === "active" && sm.company_name === "PT Rapat Jaya", "guest became an active member (company kept)");
    check(u && u.nickname === "Rina" && u.social_media === "@rina.k" && u.profession === "Marketing manager", "nickname, social media and Jabatan / Skill on the new account");
    const g4 = await one("select site_member_id from site_guests where id=$1", [g.id]);
    check(g4.site_member_id === sm.id, "guest row points at the member");
    const owned = await one("select count(*) filter (where user_id=$2)::int mine, count(*)::int total from unit_reservations where guest_id=$1", [g.id, u.id]);
    check(owned.mine === 3 && owned.total === 3, "their three bookings now carry the account");
    check(await p.locator(`[data-guest="${email}"] [data-guest-convert]`).count() === 0, "no second Jadikan member");

    // ── 8. coworking contract linked to an account → member (20261224090000)
    const t = await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status, contract_ref)
      values ($1,$2,'Penyewa RO1', now() - interval '10 days', now() + interval '300 days', 'lease', 3000000, 30000000, true, 'confirmed', 'unpaid', $3) returning id`,
      [`CT-${RUN}`, office.id, `K-${RUN}`]).catch((e) => ({ err: e.message }));
    if (t.err) check(false, `contract insert: ${t.err}`);
    else {
      const { data: tu } = await svc.auth.admin.createUser({ email: `ro1-${RUN}@test.invalid`, email_confirm: true });
      await svc.from("users").upsert({ id: tu.user.id, name: "Penyewa RO1", email: `ro1-${RUN}@test.invalid` }, { onConflict: "id" });
      check(!(await one("select 1 x from site_members where site_id=$1 and user_id=$2", [site.id, tu.user.id])), "tenant is not a member before linking");
      await db.query("update unit_reservations set user_id=$2 where id=$1", [t.id, tu.user.id]);
      const tm = await one("select status, notes from site_members where site_id=$1 and user_id=$2", [site.id, tu.user.id]);
      check(tm && tm.status === "active" && /Otomatis dari kontrak/.test(tm.notes), "coworking contract linked to an account: tenant is now a member");
    }

    // ── 9. Front office → Tambah tamu (20261227090000) ──────────────────────
    await p.goto(`${BASE}/site/${slug}/front-office`);
    check(await p.locator("[data-front-office-guests]").count() === 1, "Front office has a Tamu counter");
    await p.locator("[data-front-office-add-guest]").click();
    await p.waitForURL(/\/tamu\?tambah=1/, { timeout: 15000 });
    const addForm = p.locator("[data-add-guest-form]");
    check(await addForm.count() === 1, "Tambah tamu opens the add form straight away");
    const desk = `desk-${RUN}@tamu.test`;
    await addForm.locator('input[name="full_name"]').fill("Budi Santoso");
    await addForm.locator('input[name="email"]').fill(desk);
    await addForm.locator('input[name="company"]').fill("CV Budi");
    await addForm.getByRole("button", { name: "Simpan tamu" }).click();
    await p.locator("[data-add-guest-done]").waitFor({ timeout: 15000 });
    const gb = await one("select full_name, company, source from site_guests where site_id=$1 and email=$2", [site.id, desk]);
    check(gb && gb.full_name === "Budi Santoso" && gb.company === "CV Budi" && gb.source === "desk", "guest added from the Guests page (source desk)");
    await p.locator("[data-add-guest]").click();
    await addForm.locator('input[name="full_name"]').fill("Budi Lagi");
    await addForm.locator('input[name="email"]').fill(desk.toUpperCase());
    await addForm.getByRole("button", { name: "Simpan tamu" }).click();
    await p.getByText(/sudah ada di daftar tamu/).waitFor({ timeout: 10000 });
    check((await one("select count(*)::int n from site_guests where site_id=$1 and email=$2", [site.id, desk])).n === 1, "same email again is refused with a message");

    // ── 10. back office: read only ──────────────────────────────────────────
    const bo = await staff("bo");
    await db.query("insert into site_staff(site_id, user_id, role) values ($1,$2,'back_office')", [site.id, bo.id]);
    const b = await pageFor(bo);
    await b.goto(`${BASE}/site/${slug}/tamu`);
    check(await b.locator("[data-guest-list]").count() === 1, "back office sees the guest list");
    await b.goto(`${BASE}/site/${slug}/formulir`);
    check(await b.locator("[data-guest-form-create]").count() === 0, "back office: no create-form button on Registration form");
    await b.goto(`${BASE}/site/${slug}/tamu`);
    check(await b.locator("[data-add-guest]").count() === 0 && await b.locator("[data-guest-edit-toggle]").count() === 0,
      "…but no add, edit or create-form buttons");

    // ── 11. the QR form ────────────────────────────────────────────────────
    await p.goto("about:blank");
    await p.goto(`${BASE}/site/${slug}/formulir`);
    // "Buat formulir" opens the builder, like a member form (20261228090000):
    // a title, an optional extra question, a live preview; saved, it is open.
    await p.locator("[data-guest-form-create]").click();
    const gb = p.locator("[data-guest-form-builder]");
    await gb.locator('input[name="title"]').fill("Data tamu kantor");
    await gb.getByRole("button", { name: "+ Tambah pertanyaan" }).click();
    await gb.getByLabel("Pertanyaan 1", { exact: true }).fill("Keperluan kunjungan");
    check(await p.locator("[data-guest-form-preview]").getByText("Keperluan kunjungan").count() > 0, "builder: the preview shows the new question");
    await gb.getByRole("button", { name: "Simpan formulir" }).click();
    await p.locator("[data-guest-form-row]").waitFor({ timeout: 15000 });
    const sf = await one("select guest_form_token t, guest_form_open o from sites where id=$1", [site.id]);
    check(sf.t && sf.t.length >= 20 && sf.o === true, "Buat formulir creates a token and opens the form");
    const formUrl = (await p.locator("[data-guest-form-url]").inputValue()).trim();
    check(formUrl.endsWith(`/daftar-tamu/${sf.t}`), `guest form row shows the public link (${formUrl})`);
    // The same buttons as a member form's row (owner, 12 Dec 2026).
    const row = p.locator("[data-guest-form-row]");
    for (const name of ["Salin tautan", "Buka", "Kode QR", "Bagikan ke Telegram"]) {
      check(await row.getByRole(name === "Salin tautan" ? "button" : "link", { name, exact: true }).count() === 1, `guest form row has "${name}", like a member form`);
    }
    check((await p.locator("[data-guest-form-view]").getAttribute("href")) === formUrl, "Registration form: Lihat formulir opens the public page");
    check(await p.locator("[data-registration-member]").count() === 1, "Registration form also holds the member forms (site.members.view)");
    const oldTab = await p.goto(`${BASE}/site/${slug}/members?tab=formulir`);
    check(oldTab.url().endsWith(`/site/${slug}/formulir`), "Member › Formulir redirects to Registration form");
    await p.goto(`${BASE}/site/${slug}/tamu`);
    check(await p.locator("[data-guest-form-moved]").count() === 1, "Guests links to Registration form for the QR form");
    await p.goto(`${BASE}/site/${slug}/formulir`);
    if (OUT) await p.screenshot({ path: `${OUT}/guest-qr-panel.png`, fullPage: true });

    const anon = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const fill = async (name, mail, extra = {}) => {
      await anon.goto("about:blank");
      await anon.goto(`${BASE}/daftar-tamu/${sf.t}`);
      await anon.fill('[data-guest-form] input[name="full_name"]', name);
      await anon.fill('[data-guest-form] input[name="email"]', mail);
      for (const [k, v] of Object.entries(extra)) {
        if (k === "website") await anon.locator('input[name="website"]').evaluate((el, v) => { el.value = v; }, v);
        else if (/\s/.test(k)) await anon.locator("[data-guest-form]").getByLabel(k).fill(v);
        else await anon.fill(`[data-guest-form] input[name="${k}"]`, v);
      }
      await anon.getByRole("button", { name: "Kirim" }).click();
    };
    const self = `self-${RUN}@tamu.test`;
    await anon.goto(`${BASE}/daftar-tamu/${sf.t}`);
    check(await anon.getByRole("heading", { name: "Data tamu kantor" }).count() === 1, "the public form shows the edited title");
    await fill("Sari Dewi", self, { phone: "0811111111", profession: "Desainer", "Keperluan kunjungan": "Rapat klien" });
    await anon.locator("[data-guest-form-sent]").waitFor({ timeout: 15000 });
    if (OUT) await anon.screenshot({ path: `${OUT}/guest-self-form.png`, fullPage: true });
    const gs = await one("select full_name, phone, profession, source from site_guests where site_id=$1 and email=$2", [site.id, self]);
    check(gs && gs.full_name === "Sari Dewi" && gs.phone === "0811111111" && gs.profession === "Desainer" && gs.source === "form", "a guest fills the form without logging in (source form)");
    const ga = await one("select form_answers from site_guests where site_id=$1 and email=$2", [site.id, self]);
    check(ga && ga.form_answers.length === 1 && ga.form_answers[0].label === "Keperluan kunjungan" && ga.form_answers[0].value === "Rapat klien",
      "the extra question's answer is kept with its label");

    await fill("Budi Ganti Nama", desk, { phone: "0822222222", company: "PT Lain" });
    await anon.locator("[data-guest-form-sent]").waitFor({ timeout: 15000 });
    const gb2 = await one("select full_name, company, phone, source from site_guests where site_id=$1 and email=$2", [site.id, desk]);
    check(gb2.full_name === "Budi Santoso" && gb2.company === "CV Budi" && gb2.phone === "0822222222" && gb2.source === "desk", "existing email: blanks filled, nothing overwritten");

    await fill("Bot", `bot-${RUN}@tamu.test`, { website: "http://spam" });
    await anon.locator("[data-guest-form-sent]").waitFor({ timeout: 15000 });
    check(!(await one("select 1 x from site_guests where site_id=$1 and email=$2", [site.id, `bot-${RUN}@tamu.test`])), "honeypot: looks sent, nothing saved");

    // the desk's booking form picks the new guest up with Muat ulang
    await p.goto("about:blank");
    await p.goto(`${BASE}/site/${slug}/front-office#booking`);
    await p.getByRole("button", { name: "Booking baru" }).click();
    await p.selectOption('select[name="unit_id"]', room.id);
    await p.locator("[data-reload-guests]").click();
    await p.waitForTimeout(1500);
    await p.locator('input[type="hidden"][name="guest_id"] + input[role="combobox"]').fill("Sari");
    check(await p.getByRole("option", { name: /Sari Dewi/ }).count() > 0, "Muat ulang daftar tamu brings the QR guest into the picker");

    await p.goto(`${BASE}/site/${slug}/tamu`);
    check(await p.locator(`[data-guest="${self}"] [data-guest-source-form]`).count() === 1, "the list marks guests who filled in the form themselves");
    check(/Keperluan kunjungan: Rapat klien/.test(await p.locator(`[data-guest="${self}"] [data-guest-answers]`).textContent().catch(() => "")),
      "the guest list shows the answer to the extra question");

    const poster = await p.goto(`${BASE}/site/${slug}/tamu/qr`);
    check(poster.status() === 200 && await p.getByText("Isi data tamu").count() > 0, "the A4 QR poster renders");
    if (OUT) await p.screenshot({ path: `${OUT}/guest-qr-poster.png`, fullPage: true });

    await p.goto(`${BASE}/site/${slug}/formulir`);
    // Closed from the builder's Status, like a member form.
    await p.locator("[data-guest-form-edit]").click();
    await p.locator("[data-guest-form-status]").selectOption("closed");
    await p.locator("[data-guest-form-builder]").getByRole("button", { name: "Simpan formulir" }).click();
    await p.locator("[data-guest-form-state]", { hasText: "Ditutup" }).waitFor({ timeout: 15000 });
    await anon.goto(`${BASE}/daftar-tamu/${sf.t}`);
    check(await anon.locator("[data-guest-form-closed]").count() === 1 && await anon.locator("[data-guest-form]").count() === 0, "a closed form shows a notice, not the form");
    const bad = await anon.goto(`${BASE}/daftar-tamu/bukan-token-yang-benar-xxxxx`);
    check(bad.status() === 404, `an unknown token is 404 (${bad.status()})`);

    // ── 12. Front office: "Buka formulir tamu lewat QR" (owner, 12 Dec 2026)
    // The form is closed now; the desk's button opens it and shows the QR.
    await p.goto(`${BASE}/site/${slug}/front-office`);
    await p.locator("[data-front-office-guest-qr]").click();
    await p.locator("[data-front-office-guest-qr-panel] [data-guest-qr] svg").waitFor({ timeout: 15000 });
    const sf2 = await one("select guest_form_token t, guest_form_open o from sites where id=$1", [site.id]);
    check(sf2.o === true && sf2.t === sf.t, "front office button reopens the closed form, same link");
    const deskUrl = (await p.locator("[data-front-office-guest-qr-panel] [data-guest-form-url]").textContent()).trim();
    check(deskUrl.endsWith(`/daftar-tamu/${sf.t}`), `front office shows the QR and the link (${deskUrl})`);
    check((await p.locator("[data-guest-form-open-tab]").getAttribute("href")) === deskUrl && (await p.locator("[data-guest-form-open-tab]").getAttribute("target")) === "_blank",
      "…with a link to open the form in a new tab");
    if (OUT) await p.screenshot({ path: `${OUT}/front-office-guest-qr.png`, fullPage: true });
    await anon.goto(`${BASE}/daftar-tamu/${sf.t}`);
    check(await anon.locator("[data-guest-form]").count() === 1, "…and guests can fill it again");

    // Booking baru opens in the counter like the other buttons: a pill, no second card title.
    await p.locator("[data-open-booking]").click();
    check(await p.locator("#booking [data-booking-form]").count() === 1 && await p.locator("#booking [data-booking-form] h2").count() === 0,
      "Booking baru opens inside its counter without its own title");
    check(await p.locator("#booking [data-discount-fields] input[name='voucher_code']").count() === 1 && await p.locator("#booking [data-discount-value]").count() === 1,
      "the booking shows the discount and voucher fields at once");
    if (OUT) await p.screenshot({ path: `${OUT}/front-office-booking-open.png`, fullPage: true });

    // ── 13. One signup card, two tabs (owner, 12 Dec 2026) ──────────────────
    // With a member form open too, each link shows Member and Tamu tabs and
    // opens on its own one.
    const mTok = `memberform${RUN}xxxxxxxxxxxx`;
    await db.query("insert into site_member_forms(site_id, title, public_token, status) values ($1,'Pendaftaran member',$2,'open')", [site.id, mTok]);
    await anon.goto("about:blank");
    await anon.goto(`${BASE}/daftar-tamu/${sf.t}`);
    check(await anon.locator('[data-signup-tabs="guest"]').count() === 1 && await anon.locator("[data-guest-form]").isVisible(),
      "guest link: tabs shown, Tamu open first");
    await anon.locator('[data-signup-tab="member"]').click();
    check(await anon.locator('[data-signup-panel="member"]').isVisible() && !(await anon.locator("[data-guest-form]").isVisible()),
      "…switching to Member shows the member form");
    if (OUT) await anon.screenshot({ path: `${OUT}/signup-tabs-member.png`, fullPage: true });

    await anon.goto(`${BASE}/daftar/${mTok}`);
    check(await anon.locator('[data-signup-tabs="member"]').count() === 1 && await anon.locator('[data-signup-panel="member"]').isVisible(),
      "member link: tabs shown, Member open first");
    await anon.locator('[data-signup-tab="guest"]').click();
    const viaMember = `via-member-${RUN}@tamu.test`;
    await anon.fill('[data-guest-form] input[name="full_name"]', "Tamu Lewat Tab");
    await anon.fill('[data-guest-form] input[name="email"]', viaMember);
    await anon.locator("[data-guest-form]").getByRole("button", { name: "Kirim" }).click();
    await anon.locator("[data-guest-form-sent]").waitFor({ timeout: 15000 });
    check(!!(await one("select 1 x from site_guests where site_id=$1 and email=$2 and source='form'", [site.id, viaMember])),
      "…the Tamu tab on the member link adds a guest");
    if (OUT) await anon.screenshot({ path: `${OUT}/signup-tabs-guest.png`, fullPage: true });

    // Guest form closed: the member link has no tabs.
    await db.query("update sites set guest_form_open=false where id=$1", [site.id]);
    await anon.goto(`${BASE}/daftar/${mTok}`);
    check(await anon.locator("[data-signup-tabs]").count() === 0, "guest form closed: member link without tabs");
  } catch (e) {
    check(false, `crashed: ${e.message}`);
  } finally {
    await browser.close();
    await db.end();
  }
  const failed = res.filter(([ok]) => !ok).length;
  console.log(`\n${res.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
