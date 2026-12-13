#!/usr/bin/env node
/**
 * Residents become site members (20261217090000), in the database.
 *
 *   1. A monthly or lease contract with an account, at a residence site
 *      (kos, coliving, apartment), makes the account an active member there —
 *      through create_unit_reservation_if_available and through a direct
 *      insert (the register import's path) alike.
 *   2. Not a member: an hourly or daily booking (a guest); a contract with
 *      only a typed tenant name; a contract already cancelled or expired.
 *      A contract at a workspace site does make a member since
 *      20261224090000 (PR #96), checked here too.
 *   3. Attaching an account to a contract later enrolls it.
 *   4. An inactive member is made active again by a new contract; an active
 *      member's notes, company and joined_on are left alone; pending →
 *      confirmed does not reactivate a member staff set inactive meanwhile.
 *   5. Cancelling or ending a contract removes nothing.
 *   6. Marketplace: a confirmed long-term rental of a property linked to a
 *      site enrolls; pending, a short stay, a viewing, or a property with no
 *      site does not.
 *   7. The helper functions are closed to anon and authenticated.
 *
 * Runs inside one transaction and rolls it back: leaves nothing behind, so it
 * can run any number of times. Needs only Postgres with the migrations
 * applied — the local stack (default) or any database named by PG* env vars.
 *
 *   node scripts/test-residents-become-members.js
 */
const { Client } = require("pg");
const { randomUUID } = require("node:crypto");

let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗", msg); } };

(async () => {
  const db = new Client({
    host: process.env.PGHOST ?? "127.0.0.1",
    port: Number(process.env.PGPORT ?? 54322),
    user: process.env.PGUSER ?? "postgres",
    password: process.env.PGPASSWORD ?? "postgres",
    database: process.env.PGDATABASE ?? "postgres",
  });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const RUN = Math.random().toString(36).slice(2, 8);

  await db.query("begin");
  try {
    const site = async (n, type) => (await one(
      "insert into sites(slug, name, site_type) values ($1, $2, $3) returning id",
      [`rm-${n}-${RUN}`, `RM ${n} ${RUN}`, type])).id;
    const KOS = await site("kos", "kos");
    const COL = await site("col", "coliving");
    const CW = await site("cw", "coworking");

    const person = async (n) => {
      const id = randomUUID();
      await db.query("insert into auth.users(id, email) values ($1, $2)", [id, `rm-${n}-${RUN}@example.test`]);
      await db.query("insert into users(id, email, name) values ($1, $2, $3) on conflict (id) do nothing",
        [id, `rm-${n}-${RUN}@example.test`, `RM ${n}`]);
      return id;
    };
    const unit = async (siteId, n, type, mode) => (await one(
      "insert into lettable_units(site_id, name, unit_type, letting_mode, price, status) values ($1,$2,$3,$4,1000000,'available') returning id",
      [siteId, `${n}-${RUN}`, type, mode])).id;

    const room = await unit(KOS, "Kamar 1", "room", "monthly");
    const room2 = await unit(KOS, "Kamar 2", "room", "lease");
    const colBed = await unit(COL, "Bed 1", "shared_room_bed", "monthly");
    const kosDaily = await unit(KOS, "Kamar harian", "room", "daily");
    const cwDesk = await unit(CW, "Desk", "dedicated_desk", "monthly");
    const cwRoom = await unit(CW, "Rapat", "meeting_room", "hourly");

    const member = (siteId, userId) =>
      one("select status, notes, joined_on::text, company_name from site_members where site_id=$1 and user_id=$2", [siteId, userId]);
    const reserve = async (unitId, userId, from, to, name = null) => (await one(
      "select * from create_unit_reservation_if_available($1,$2,$3,$4,1,null,null,$5)",
      [unitId, userId, from, to, name]));

    console.log("1. contracts at a residence site");
    const ana = await person("ana");
    const r1 = await reserve(room, ana, "2027-01-01T00:00:00+07", "2027-02-01T00:00:00+07");
    let m = await member(KOS, ana);
    check(m?.status === "active", "monthly contract (pending) → active member");
    check(m?.notes === `Otomatis dari kontrak ${r1.reservation_code}`, "note names the contract");
    const today = (await one("select ((now() at time zone 'Asia/Jakarta')::date)::text d")).d;
    check(m?.joined_on === today, "joined_on is today when the contract starts later");

    const budi = await person("budi");
    await db.query(
      `insert into unit_reservations(reservation_code, unit_id, user_id, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status)
       values ($1,$2,$3,'2026-06-01T00:00:00+07','2027-06-01T00:00:00+07','lease',0,0,true,'confirmed')`,
      [`RM-B-${RUN}`, room2, budi]);
    m = await member(KOS, budi);
    check(m?.status === "active", "direct insert of a confirmed lease (register path) → member");
    check(m?.joined_on === "2026-06-01", "joined_on is the contract's first day when it already started");

    const cici = await person("cici");
    await reserve(colBed, cici, "2027-01-01T00:00:00+07", "2027-02-01T00:00:00+07");
    check((await member(COL, cici))?.status === "active", "coliving bed contract → member");

    console.log("2. not a member");
    const dodi = await person("dodi");
    await reserve(kosDaily, dodi, "2027-01-01T00:00:00+07", "2027-01-03T00:00:00+07");
    check(!(await member(KOS, dodi)), "daily stay at a kos → not a member");
    await reserve(cwRoom, dodi, "2027-01-05T09:00:00+07", "2027-01-05T11:00:00+07");
    check(!(await member(CW, dodi)), "hourly meeting room → not a member");
    // Since 20261224090000 (PR #96) a contract enrols its tenant at any site,
    // coworking included. A fresh person, so the hourly case above stays clean.
    const dewi = await person("dewi");
    await reserve(cwDesk, dewi, "2027-01-01T00:00:00+07", "2027-02-01T00:00:00+07");
    check((await member(CW, dewi))?.status === "active", "monthly desk at a coworking → member (20261224090000)");
    const typed = await reserve(room, null, "2027-03-01T00:00:00+07", "2027-04-01T00:00:00+07", "Penyewa Ketik");
    check(Number((await one("select count(*) n from site_members where notes = $1", [`Otomatis dari kontrak ${typed.reservation_code}`])).n) === 0,
      "contract with only a typed name → no member row");
    const eko = await person("eko");
    await db.query(
      `insert into unit_reservations(reservation_code, unit_id, user_id, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status)
       values ($1,$2,$3,'2027-05-01T00:00:00+07','2027-06-01T00:00:00+07','monthly',0,0,true,'cancelled')`,
      [`RM-E-${RUN}`, room, eko]);
    check(!(await member(KOS, eko)), "a contract written cancelled → not a member");

    console.log("3. account attached later");
    const fani = await person("fani");
    await db.query("update unit_reservations set user_id = $1 where id = $2", [fani, typed.id]);
    check((await member(KOS, fani))?.status === "active", "typed contract given an account → member");

    console.log("4. existing rows");
    const gita = await person("gita");
    await db.query("insert into site_members(site_id, user_id, status, notes, company_name, joined_on) values ($1,$2,'active','catatan staf','PT Gita','2025-01-01')", [KOS, gita]);
    await reserve(room, gita, "2027-07-01T00:00:00+07", "2027-08-01T00:00:00+07");
    m = await member(KOS, gita);
    check(m?.notes === "catatan staf" && m?.company_name === "PT Gita" && m?.joined_on === "2025-01-01",
      "active member: notes, company and joined_on untouched");

    const hadi = await person("hadi");
    await db.query("insert into site_members(site_id, user_id, status, notes) values ($1,$2,'inactive','keluar 2025')", [KOS, hadi]);
    const rh = await reserve(room, hadi, "2027-09-01T00:00:00+07", "2027-10-01T00:00:00+07");
    m = await member(KOS, hadi);
    check(m?.status === "active", "inactive member + new contract → active again");
    check(m?.notes === "keluar 2025", "reactivation keeps the operator's notes");

    await db.query("update site_members set status='inactive' where site_id=$1 and user_id=$2", [KOS, hadi]);
    await db.query("update unit_reservations set status='confirmed' where id=$1", [rh.id]);
    check((await member(KOS, hadi))?.status === "inactive", "pending → confirmed does not reactivate a member staff set inactive");

    console.log("5. contract ends");
    await db.query("update unit_reservations set status='cancelled' where id=$1", [r1.id]);
    check((await member(KOS, ana))?.status === "active", "cancelling the contract leaves the member active");

    console.log("6. marketplace");
    const prop = async (n, siteId) => (await one(
      "insert into properties(name, slug, site_id) values ($1,$2,$3) returning id", [`P ${n} ${RUN}`, `rm-p-${n}-${RUN}`, siteId])).id;
    const pSite = await prop("in", CW);
    const pFree = await prop("free", null);
    let n = 0;
    const book = async (propertyId, userId, type, status) => (await one(
      `insert into bookings(booking_code, property_id, user_id, booking_type, check_in_date, check_out_date, total_price, status)
       values ($1,$2,$3,$4,'2027-01-01','2027-07-01',0,$5) returning id`,
      [`RM-BK-${RUN}-${++n}`, propertyId, userId, type, status])).id;

    const ira = await person("ira");
    const bk = await book(pSite, ira, "long_term", "pending");
    check(!(await member(CW, ira)), "pending long-term rental → not yet a member");
    await db.query("update bookings set status='confirmed' where id=$1", [bk]);
    m = await member(CW, ira);
    check(m?.status === "active", "confirmed long-term rental on a property in a site → member");
    check(m?.notes?.startsWith("Otomatis dari sewa RM-BK-"), "note names the rental");

    const joko = await person("joko");
    await book(pSite, joko, "short_stay", "confirmed");
    check(!(await member(CW, joko)), "confirmed short stay → not a member");
    await book(pSite, joko, "viewing", "confirmed");
    check(!(await member(CW, joko)), "viewing → not a member");
    await book(pFree, joko, "long_term", "confirmed");
    check(Number((await one("select count(*) n from site_members where user_id=$1", [joko])).n) === 0,
      "property with no site → no membership anywhere");

    console.log("7. grants");
    for (const fn of ["enroll_site_member(uuid,uuid,date,text)", "reservation_makes_member(uuid,uuid,text,text)",
                      "unit_reservations_enroll_resident()", "bookings_enroll_resident()"]) {
      const g = await one(
        "select has_function_privilege('anon', $1, 'execute') a, has_function_privilege('authenticated', $1, 'execute') b",
        [`public.${fn}`]);
      check(!g.a && !g.b, `${fn} closed to anon and authenticated`);
    }
  } catch (e) {
    fail++;
    console.error(e);
  } finally {
    await db.query("rollback");
    await db.end();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
