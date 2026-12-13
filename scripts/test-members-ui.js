#!/usr/bin/env node
/**
 * The member and calendar pages, driven in a browser.
 *
 * The thing worth testing here is not that a form submits. It is that the
 * entitlement a member sees is the one the database computes from their
 * bookings — because that number is the whole reason memberships exist, and
 * a page that renders its own idea of it would be wrong in a way nobody
 * notices until someone is billed.
 *
 *   npx supabase db reset && seed admin && npm run build && npm run start
 *   node scripts/test-members-ui.js
 */
const { chromium } = require("playwright");
const { Client } = require("pg");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const EMAIL = process.env.ADMIN_EMAIL ?? "admin@verihome.id";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "LocalAdmin!123";

const pass = [];
const fail = [];
const check = (ok, what) => (ok ? pass : fail).push(what);
const RUN = Date.now().toString(36);

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;

  const site = (await q(
    `insert into sites (name, slug, status) values ($1, $2, 'active') returning id, name`,
    [`UI Site ${RUN}`, `ui-site-${RUN}`],
  ))[0];
  const room = (await q(
    `insert into lettable_units (site_id, name, unit_type, letting_mode, capacity, price, status)
     values ($1, 'Ruang Rapat UI', 'meeting_room', 'hourly', 8, 150000, 'available') returning id`,
    [site.id],
  ))[0];

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });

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

  const members = `${BASE}/site/${site.id}/members`;
  // Plans moved from the Member page's Paket tab to Back office › Prices (1 Dec 2026).
  const prices = `${BASE}/site/${site.id}/prices`;

  // ── a plan ────────────────────────────────────────────────────────────────
  await page.goto(members, { waitUntil: "domcontentloaded" });
  check(await page.getByRole("heading", { name: "Member" }).first().isVisible(), "members page renders");
  check(await page.getByText("Belum ada member di site ini.").isVisible(), "empty state shown");

  await page.goto(prices, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Tambah paket", exact: true }).click();
  const planForm = page.locator("form").filter({ has: page.locator('input[name="day_passes_per_month"]') });
  await planForm.locator('input[name="name"]').fill("Virtual Office 3");
  await planForm.locator('select[name="period"]').selectOption("yearly");
  await planForm.locator('input[name="price"]').fill("7200000");
  await planForm.locator('input[name="day_passes_per_month"]').fill("1");
  await planForm.locator('input[name="meeting_room_hours_per_month"]').fill("5");
  await planForm.locator('input[name="discount_pct"]').fill("10");
  await planForm.locator('input[name="hot_desk_included"]').check();
  await planForm.getByRole("button", { name: "Simpan paket" }).click();
  await page.waitForTimeout(1800);

  const plan = await q(`select * from membership_plans where site_id = $1`, [site.id]);
  check(plan.length === 1, "plan written to the database");
  check(Number(plan[0]?.meeting_room_hours_per_month) === 5, `plan carries 5 meeting hours (${plan[0]?.meeting_room_hours_per_month})`);
  check(plan[0]?.hot_desk_included === true, "plan carries hot desk");

  // A second plan, edited and then retired: a retired plan is not offered.
  await page.goto(prices, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Tambah paket", exact: true }).click();
  const p2 = page.locator("form").filter({ has: page.locator('input[name="day_passes_per_month"]') });
  await p2.locator('input[name="name"]').fill("Paket Lama");
  await p2.locator('input[name="price"]').fill("100000");
  await p2.getByRole("button", { name: "Simpan paket" }).click();
  await page.waitForTimeout(1500);
  await page.goto(prices, { waitUntil: "domcontentloaded" });
  const oldCard = page.locator('li[data-plan="Paket Lama"]');
  await oldCard.getByRole("button", { name: "Edit" }).click();
  await oldCard.locator('input[name="price"]').fill("125000");
  await oldCard.locator('input[name="meeting_room_hours_per_month"]').fill("3");
  await oldCard.getByRole("button", { name: "Simpan paket" }).click();
  await page.waitForTimeout(1500);
  const edited = (await q(`select * from membership_plans where site_id = $1 and name = 'Paket Lama'`, [site.id]))[0];
  check(Number(edited?.price) === 125000 && Number(edited?.meeting_room_hours_per_month) === 3,
    `plan edited in place (price ${edited?.price}, hours ${edited?.meeting_room_hours_per_month})`);
  page.once("dialog", (d) => d.accept());
  await page.locator('li[data-plan="Paket Lama"]').getByRole("button", { name: "Pensiunkan" }).click();
  await page.waitForTimeout(1500);
  check((await q(`select status from membership_plans where id = $1`, [edited.id]))[0]?.status === "retired",
    "plan retired (kept, not deleted)");

  // ── a member: a Cosystem user assigned to this site ──────────────────────
  const email = `budi-${RUN}@test.invalid`;
  await page.goto(members, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Tambah member" }).click();
  const mForm = page.locator("form").filter({ has: page.locator('input[name="email"]') });
  await mForm.locator('input[name="name"]').fill("Budi Santoso");
  await mForm.locator('input[name="email"]').fill(email.toUpperCase());
  await mForm.locator('input[name="phone"]').fill("0812-0000-1111");
  await mForm.locator('input[name="company_name"]').fill("PT Contoh Nusantara");
  await mForm.getByRole("button", { name: "Simpan member" }).click();
  await page.waitForURL(/\/members\/[0-9a-f-]{36}/, { timeout: 10000 }).catch(() => {});
  check(/\/members\/[0-9a-f-]{36}\?baru=akun/.test(page.url()), `a new account → the member's page (${page.url().slice(BASE.length)})`);

  const sm = (await q(
    `select sm.*, u.name, u.email, u.phone_whatsapp from site_members sm join users u on u.id = sm.user_id where sm.site_id = $1`,
    [site.id]))[0];
  check(sm?.email === email && sm?.name === "Budi Santoso" && sm?.phone_whatsapp === "0812-0000-1111",
    "an account was created for the email (lower-cased) with name and phone");
  check(sm?.company_name === "PT Contoh Nusantara" && sm?.status === "active", "the site member carries the company and is active");
  // GoTrue stores a random hash when no password is given: nobody knows it.
  const authRow = (await q(`select email_confirmed_at from auth.users where id = $1`, [sm.user_id]))[0];
  check(authRow && !authRow.email_confirmed_at, "the new account's email is unconfirmed (nothing was sent, nothing claimed)");

  // The same email again is refused with a sentence.
  await page.goto(members, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Tambah member" }).click();
  const dup = page.locator("form").filter({ has: page.locator('input[name="email"]') });
  await dup.locator('input[name="name"]').fill("Budi Lagi");
  await dup.locator('input[name="email"]').fill(email);
  await dup.getByRole("button", { name: "Simpan member" }).click();
  await page.waitForTimeout(1500);
  check(await page.getByText("sudah menjadi member di site ini").isVisible(), "the same person twice is refused");

  // An existing account is reused, not duplicated, and its name is not overwritten.
  const existing = (await q(
    `select id, email from users where email = 'admin@verihome.id'`))[0];
  await dup.locator('input[name="name"]').fill("Nama Tempelan");
  await dup.locator('input[name="email"]').fill(existing.email);
  await dup.getByRole("button", { name: "Simpan member" }).click();
  await page.waitForURL(/\?baru=1/, { timeout: 10000 }).catch(() => {});
  check(/\?baru=1/.test(page.url()), "an existing account is assigned as a member");
  const adminRow = (await q(`select name from users where id = $1`, [existing.id]))[0];
  check(adminRow?.name !== "Nama Tempelan", `an existing account keeps its own name (${adminRow?.name})`);
  // …and, being staff, its profile cannot be edited from the member page:
  // read-only, with the reason (20261216090000; before, PR #37, the save
  // was refused with a note).
  await page.getByRole("button", { name: "Edit info member" }).click();
  check(await page.locator('[data-profile-locked="staff"]').isVisible()
    && await page.locator('input[name="name"]').isDisabled()
    && await page.locator('input[name="nickname"]').isDisabled()
    && await page.locator('textarea[name="notes"]').isEnabled(),
    "a staff account's profile is read-only on a member page; the site's own fields are not");
  await page.locator('textarea[name="notes"]').fill("Catatan untuk akun staf.");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await page.waitForTimeout(1500);
  check((await q(`select name from users where id = $1`, [existing.id]))[0]?.name === adminRow?.name,
    "…and saving the member row leaves the staff account's name as it was");

  // ── edit a member ─────────────────────────────────────────────────────────
  const detail = `${members}/${sm.id}`;
  await page.goto(`${detail}?edit=1`, { waitUntil: "domcontentloaded" }); // editable profile (PR #37)
  // Nobody has signed in to Budi's account yet: staff may fill in the profile.
  check(await page.locator("[data-profile-locked]").count() === 0, "an account nobody has signed in to is editable by staff");
  await page.locator('input[name="phone"]').fill("0813-2222-3333");
  await page.locator('input[name="nickname"]').fill("Budi");
  await page.locator('input[name="profession"]').fill("Arsitek");
  await page.locator('textarea[name="notes"]').fill("Suka ruang rapat pagi.");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await page.waitForTimeout(1500);
  const sm2 = (await q(`select sm.notes, u.phone_whatsapp, u.nickname, u.profession from site_members sm join users u on u.id = sm.user_id where sm.id = $1`, [sm.id]))[0];
  check(sm2?.phone_whatsapp === "0813-2222-3333" && sm2?.notes === "Suka ruang rapat pagi.", "member edited: phone on the user, notes on the site member");
  check(sm2?.nickname === "Budi" && sm2?.profession === "Arsitek", "nickname and profession land on the account (20261216090000)");
  check((await q(`select 1 from information_schema.columns where table_schema = 'public' and table_name = 'site_members' and column_name in ('nickname', 'profession')`)).length === 0,
    "…and the site's row has no such columns (dropped in 20261229090000)");

  // ── a membership, from the member's page ─────────────────────────────────
  await page.goto(detail, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Buat membership" }).click();
  const msForm = page.locator("form").filter({ has: page.locator('input[name="starts_on"]') });
  const planOptions = await msForm.locator('select[name="plan_id"] option').allInnerTexts();
  check(!planOptions.some((t) => t.includes("Paket Lama")), "a retired plan is not offered");
  await msForm.locator('select[name="plan_id"]').selectOption({ label: planOptions.find((t) => t.includes("Virtual Office 3")) });
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
  await msForm.locator('input[name="starts_on"]').fill(today);
  await msForm.locator('input[name="ends_on"]').fill(nextYear);
  await msForm.locator('select[name="status"]').selectOption("active");
  await msForm.getByRole("button", { name: "Simpan membership" }).click();
  await page.waitForTimeout(2000);

  const mb = (await q(`select * from memberships where site_id = $1`, [site.id]))[0];
  check(!!mb, "membership written to the database");
  check(mb?.site_member_id === sm.id && mb?.user_id === sm.user_id, "the membership belongs to the site member and their account");
  check(mb?.member_name === "Budi Santoso" && mb?.company_name === "PT Contoh Nusantara",
    "member is a person, billed to the company on their profile");
  check(Number(mb?.meeting_room_hours_per_month) === 5,
    `entitlements copied from the plan, not referenced (${mb?.meeting_room_hours_per_month})`);
  check(Number(mb?.price) === 7200000, `price taken from the plan (${mb?.price})`);
  check(mb?.payment_status === "unpaid", "a new membership is unpaid");

  // ── list: search and filter ───────────────────────────────────────────────
  await page.goto(members, { waitUntil: "domcontentloaded" });
  check((await page.locator("tr[data-member-row]").count()) === 2, "both members listed");
  await page.getByLabel("Cari member").fill("contoh nusantara");
  check((await page.locator("tr[data-member-row]").count()) === 1, "search by company finds one");
  await page.getByLabel("Cari member").fill("");
  await page.getByRole("tab", { name: "Tanpa membership aktif" }).click();
  const noPlan = await page.locator("tr[data-member-row]").allInnerTexts();
  check(noPlan.length === 1 && !noPlan[0].includes("Budi"), "filter: members without an active membership");

  // Deactivated: no new membership can be made.
  await page.goto(`${detail}?edit=1`, { waitUntil: "domcontentloaded" }); // editable profile (PR #37)
  await page.locator('select[name="status"]').first().selectOption("inactive");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await page.waitForTimeout(1500);
  await page.goto(detail, { waitUntil: "domcontentloaded" });
  check(await page.getByRole("button", { name: "Buat membership" }).count() === 0, "an inactive member offers no new membership");
  await page.getByRole("button", { name: "Edit info member" }).click();
  await page.locator('select[name="status"]').first().selectOption("active");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await page.waitForTimeout(1500);

  // ── the number that matters ───────────────────────────────────────────────
  //
  // Two hours of the meeting room, booked against this membership and covered
  // by its quota (pass_units, 20261205090000). The page must show 2/5 because
  // the database says so, not because the page counted.
  await q(
    `insert into unit_reservations
       (reservation_code, unit_id, user_id, tenant_name, starts_at, ends_at, seats,
        letting_mode, unit_price, total_price, exclusive_use, status, membership_id, pass_units)
     select $3, u.id, null, 'Budi Santoso',
            (date_trunc('month', (now() at time zone 'Asia/Jakarta')) at time zone 'Asia/Jakarta') + interval '5 days 9 hours',
            (date_trunc('month', (now() at time zone 'Asia/Jakarta')) at time zone 'Asia/Jakarta') + interval '5 days 11 hours',
            1, 'hourly', 150000, 0, u.exclusive_use, 'confirmed', $2, 2
       from lettable_units u where u.id = $1`,
    [room.id, mb.id, `CW-UI-${RUN}`],
  );

  const dbUsage = (await q(`select * from membership_usage($1, (now() at time zone 'Asia/Jakarta')::date)`, [mb.id]))[0];
  check(Number(dbUsage.meeting_room_hours) === 2, `database says 2 hours used (${dbUsage.meeting_room_hours})`);

  await page.goto(detail, { waitUntil: "domcontentloaded" });
  const rowText = await page.locator("tbody tr").first().innerText();
  check(
    /2\s*\/\s*5/.test(rowText.replace(/\s+/g, " ")),
    `the page shows the database's 2 / 5 (row: ${rowText.replace(/\s+/g, " ").slice(0, 120)})`,
  );

  // The quota cannot be overspent (membership_pass_guard): a 7-hour booking
  // asking the membership to cover 4 more hours is refused, and one that
  // covers the 3 left — the other 4 charged — fills it to exactly 5/5.
  const longBooking = (code, pass) => q(
    `insert into unit_reservations
       (reservation_code, unit_id, user_id, tenant_name, starts_at, ends_at, seats,
        letting_mode, unit_price, total_price, exclusive_use, status, membership_id, pass_units)
     select $3, u.id, null, 'Budi Santoso',
            (date_trunc('month', (now() at time zone 'Asia/Jakarta')) at time zone 'Asia/Jakarta') + interval '6 days 9 hours',
            (date_trunc('month', (now() at time zone 'Asia/Jakarta')) at time zone 'Asia/Jakarta') + interval '6 days 16 hours',
            1, 'hourly', 150000, 600000, u.exclusive_use, 'confirmed', $2, $4
       from lettable_units u where u.id = $1`,
    [room.id, mb.id, code, pass],
  );
  const overspend = await longBooking(`CW-UI2X-${RUN}`, 4).then(() => "inserted", (e) => e.message);
  check(/pass_quota_exceeded/.test(overspend), `covering more than the quota left is refused (${overspend.slice(0, 60)})`);
  await longBooking(`CW-UI2-${RUN}`, 3);
  await page.goto(detail, { waitUntil: "domcontentloaded" });
  const fullText = (await page.locator("tbody tr").first().innerText()).replace(/\s+/g, " ");
  check(/5\s*\/\s*5/.test(fullText), `a quota used up reads 5 / 5 (${fullText.slice(0, 90)})`);

  // ── the calendar ──────────────────────────────────────────────────────────
  const calendar = `${BASE}/site/${site.id}/calendar`;
  await page.goto(calendar, { waitUntil: "domcontentloaded" });
  check(await page.getByRole("heading", { name: "Kalender" }).isVisible(), "calendar renders");
  check(
    (await page.locator("thead th").count()) === 8,
    "the week grid has a unit column and seven days",
  );

  // An event with no room booked is the failure the design exists to prevent.
  const ev = (await q(
    `insert into events (site_id, title, starts_at, ends_at, status, host_name)
     values ($1, 'Acara Tanpa Ruangan', date_trunc('week', now()) + interval '2 days 13 hours',
             date_trunc('week', now()) + interval '2 days 16 hours', 'confirmed', 'Panitia')
     returning id`,
    [site.id],
  ))[0];
  await page.goto(calendar, { waitUntil: "domcontentloaded" });
  const body = await page.locator("body").innerText();
  check(/Event tanpa ruangan/.test(body), "an event with no booking is raised at the top of the calendar");
  check(/Acara Tanpa Ruangan/.test(body), "…and named");

  // Book the room around it, and the warning must clear.
  await q(
    `insert into unit_reservations
       (reservation_code, unit_id, user_id, tenant_name, starts_at, ends_at, seats,
        letting_mode, unit_price, total_price, exclusive_use, status, event_id)
     select $3, u.id, null, 'Acara Tanpa Ruangan',
            date_trunc('week', now()) + interval '2 days 12 hours',
            date_trunc('week', now()) + interval '2 days 17 hours',
            1, 'hourly', 150000, 0, u.exclusive_use, 'confirmed', $2
       from lettable_units u where u.id = $1`,
    [room.id, ev.id, `CW-EV-${RUN}`],
  );
  await page.goto(calendar, { waitUntil: "domcontentloaded" });
  const body2 = await page.locator("body").innerText();
  check(!/Event tanpa ruangan/.test(body2), "booking the room clears the warning");
  check(/Ruangan: Ruang Rapat UI/.test(body2), "…and the event shows which room it holds");

  // ── readable URLs ─────────────────────────────────────────────────────────
  //
  // /site/coco-lokalima/dashboard is something a person can write
  // down. The uuid form must keep working anyway: links already exist in
  // chats and bookmarks, and a URL scheme improving is not a reason for them
  // to start returning 404.
  const slugRow = (await q(`select slug from sites where id = $1`, [site.id]))[0];

  for (const [label, seg] of [["slug", slugRow.slug], ["uuid", site.id]]) {
    for (const page_ of ["", "/dashboard", "/front-office", "/facilities", "/calendar", "/billing", "/prices", "/photos", "/payment-channels", "/members"]) {
      const r = await page.goto(`${BASE}/site/${seg}${page_}`, { waitUntil: "domcontentloaded" });
      check(r?.status() === 200, `${label}${page_ || " (site)"} → ${r?.status()}`);
    }
  }

  {
    await page.goto(`${members}?tab=paket`, { waitUntil: "domcontentloaded" });
    check(page.url().includes("/prices"), `the old Paket tab address lands on Prices (${page.url()})`);
  }
  const bad = await page.goto(`${BASE}/site/tidak-ada-site-ini/dashboard`, { waitUntil: "domcontentloaded" });
  check(bad?.status() === 404, `an unknown slug is 404, not a crash (${bad?.status()})`);

  // A booking is reachable by its code, in either case.
  const code = (await q(
    `select reservation_code from unit_reservations where unit_id = $1 limit 1`, [room.id]))[0]?.reservation_code;
  if (code) {
    const byCode = await page.goto(`${BASE}/site/booking/${code}`, { waitUntil: "domcontentloaded" });
    check(byCode?.status() === 200, `booking by code ${code} → ${byCode?.status()}`);
    const byLower = await page.goto(`${BASE}/site/booking/${code.toLowerCase()}`, { waitUntil: "domcontentloaded" });
    check(byLower?.status() === 200, "…and the same code lower-cased, as a mail client might send it");
  }

  // ── the move from /admin/coworking to /site ───────────────────────────────
  //
  // Two things had to travel with the pages: the layout's redirect for people
  // who are not admins, and the proxy's PROTECTED_PREFIXES. Moving a folder
  // silently drops both, and the pages would still render for a signed-in
  // admin, so nothing would look wrong.
  const oldPaths = [
    ["/admin/coworking", "/site"],
    // …/dashboard then forwards to the site page, where the dashboard now lives.
    [`/admin/coworking/${slugRow.slug}/dashboard`, `/site/${slugRow.slug}`],
    [`/admin/coworking/${slugRow.slug}/calendar`, `/site/${slugRow.slug}/calendar`],
  ];
  for (const [from, to] of oldPaths) {
    const r = await page.goto(`${BASE}${from}`, { waitUntil: "domcontentloaded" });
    const landed = new URL(page.url()).pathname;
    check(r?.status() === 200 && landed === to, `${from} → ${landed} (want ${to})`);
  }

  // The query string must survive, or a link to a particular week lands on
  // this week and quietly shows the wrong one.
  await page.goto(`${BASE}/admin/coworking/${slugRow.slug}/calendar?week=2026-11-16`, { waitUntil: "domcontentloaded" });
  const movedUrl = new URL(page.url());
  check(
    movedUrl.pathname === `/site/${slugRow.slug}/calendar` && movedUrl.searchParams.get("week") === "2026-11-16",
    `the week parameter survives the redirect (${movedUrl.pathname}?${movedUrl.searchParams})`,
  );

  // Signed out, /site must send you to the staff login — not to an error, and
  // not to the public one.
  const anon = await browser.newContext();
  const anonPage = await anon.newPage();
  const anonRes = await anonPage.goto(`${BASE}/site/${slugRow.slug}/dashboard`, { waitUntil: "domcontentloaded" });
  const anonPath = new URL(anonPage.url()).pathname;
  check(
    anonPath === "/admin-login",
    `a signed-out visitor to /site lands on ${anonPath} (want /admin-login), status ${anonRes?.status()}`,
  );
  await anon.close();

  check(errors.length === 0, `no page errors or 5xx (${errors.slice(0, 3).join(" | ") || "none"})`);

  await browser.close();
  await db.end();

  console.log(`\nPASS ${pass.length}`);
  for (const p of pass) console.log(`  ok   ${p}`);
  if (fail.length) {
    console.log(`\nFAIL ${fail.length}`);
    for (const f of fail) console.log(`  FAIL ${f}`);
  }
  process.exit(fail.length ? 1 : 0);
})().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(2);
});
