#!/usr/bin/env node
/**
 * Contracts made in the app: create_unit_contract (20261218090000) in the
 * database, and the month/instalment arithmetic the Kontrak form uses
 * (src/lib/coworking/contract-terms.ts).
 *
 *   1. contract-terms: RO10's dates (16 Nov 2026 – 15 Jan 2027) are two whole
 *      months, Rp7.000.000 at Rp3.500.000; a part month counts by days; a
 *      start on the 31st steps to month ends; the monthly scheme always sums
 *      to the value.
 *   2. create_unit_contract: whole Jakarta days (23:59:59 on the last), the
 *      agreed rate and value, no expiry, signed or draft; instalments in the
 *      same transaction, refused when they do not sum to the value; a clash
 *      with another contract refused; a members-only unit needs an active
 *      site member (not a membership plan); an hourly unit refused; a typed
 *      tenant without an account accepted; a contract_ref used twice refused.
 *   3. The resident trigger: an account's contract at a coliving makes them a
 *      member; linking an account later does too.
 *   4. Closed to anon and authenticated.
 *
 * Database part runs in one transaction and rolls back. Needs Postgres with
 * the migrations applied (PG* env vars; default the local stack) and Node 22.18+
 * (it imports the TypeScript module directly).
 *
 *   node scripts/test-unit-contracts.js
 */
const path = require("node:path");
const { Client } = require("pg");
const { randomUUID } = require("node:crypto");

let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗", msg); } };

(async () => {
  const terms = await import(path.join(__dirname, "../src/lib/coworking/contract-terms.ts"));

  console.log("1. contract-terms");
  const ro = terms.contractMonths("2026-11-16", "2027-01-15");
  check(ro.whole === 2 && ro.fraction === 0, "16 Nov 2026 – 15 Jan 2027 is two whole months");
  check(terms.contractValue(3_500_000, "2026-11-16", "2027-01-15") === 7_000_000, "RO10 value Rp7.000.000");
  const up = terms.buildInstalments("upfront", "2026-11-16", "2027-01-15", 3_500_000, 7_000_000);
  check(up.length === 1 && up[0].amount === 7_000_000 && up[0].due_date === "2026-11-16", "upfront: one instalment on the first day");
  const mo = terms.buildInstalments("monthly", "2026-11-16", "2027-01-15", 3_500_000, 7_000_000);
  check(mo.length === 2 && mo[1].due_date === "2026-12-16" && mo.every((i) => i.amount === 3_500_000), "monthly: two of Rp3.500.000");
  const part = terms.contractMonths("2027-01-01", "2027-02-14");
  check(part.whole === 1 && Math.abs(part.fraction - 14 / 28) < 1e-9, "1 Jan – 14 Feb: one month and 14/28");
  const pm = terms.buildInstalments("monthly", "2027-01-01", "2027-02-14", 1_000_000, 1_500_000);
  check(pm.length === 2 && pm[1].amount === 500_000, "monthly with a part month: the last instalment is the rest");
  check(terms.addMonths("2027-01-31", 1) === "2027-02-28" && terms.addMonths("2027-01-31", 2) === "2027-03-31",
    "the 31st steps to month ends, from the anchor");
  check(terms.buildInstalments("none", "2027-01-01", "2027-12-31", 1, 12).length === 0, "none: no instalments");
  const odd = terms.buildInstalments("monthly", "2027-01-01", "2027-03-31", 1_000_000, 2_900_000);
  check(odd.reduce((n, i) => n + i.amount, 0) === 2_900_000, "monthly always sums to the value");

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
  const fails = async (sql, args, re) => {
    await db.query("savepoint s");
    try { await db.query(sql, args); await db.query("release savepoint s"); return "no error"; }
    catch (e) { await db.query("rollback to savepoint s"); return re.test(e.message) ? true : e.message; }
  };
  const RUN = Math.random().toString(36).slice(2, 8);

  await db.query("begin");
  try {
    const site = async (n, type) => (await one(
      "insert into sites(slug, name, site_type) values ($1, $2, $3) returning id", [`uc-${n}-${RUN}`, `UC ${n}`, type])).id;
    const CW = await site("cw", "coworking");
    const COL = await site("col", "coliving");
    const person = async (n) => {
      const id = randomUUID();
      await db.query("insert into auth.users(id, email) values ($1, $2)", [id, `uc-${n}-${RUN}@example.test`]);
      await db.query("insert into users(id, email, name) values ($1, $2, $3) on conflict (id) do nothing", [id, `uc-${n}-${RUN}@example.test`, `UC ${n}`]);
      return id;
    };
    const unit = async (siteId, n, type, mode, extra = "") => (await one(
      `insert into lettable_units(site_id, name, unit_type, letting_mode, price, status${extra ? ", members_only" : ""})
       values ($1,$2,$3,$4,3500000,'available'${extra ? ", true" : ""}) returning id`, [siteId, `${n}-${RUN}`, type, mode])).id;
    const ro = await unit(CW, "RO", "private_room", "lease");
    const room = await unit(COL, "Kamar", "room", "monthly");
    const meeting = await unit(CW, "Rapat", "meeting_room", "hourly");

    const call = `select * from create_unit_contract($1,$2,$3,$4,$5::date,$6::date,$7,$8,$9,$10,$11,$12::jsonb)`;
    const args = (o) => [o.unit, o.user ?? null, o.name ?? null, o.contact ?? null, o.from, o.to, o.rate ?? 3500000,
      o.total ?? 7000000, o.ref ?? null, o.status ?? "confirmed", o.notes ?? null, JSON.stringify(o.inst ?? [])];

    console.log("2. create_unit_contract");
    const ratna = await person("ratna");
    check(await fails(call, args({ unit: ro, user: ratna, name: "Ratna", from: "2026-11-16", to: "2027-01-15" }), /members_only/) === true,
      "members-only unit, tenant not a member → refused");
    check(await fails(call, args({ unit: ro, name: "Penyewa Ketik", from: "2026-11-16", to: "2027-01-15" }), /members_only/) === true,
      "members-only unit, typed tenant without account → refused");
    await db.query("insert into site_members(site_id, user_id) values ($1, $2)", [CW, ratna]);
    const c = await one(call, args({
      unit: ro, user: ratna, name: "Ratna", from: "2026-11-16", to: "2027-01-15", ref: `007/${RUN}`,
      inst: [{ due_date: "2026-11-16", amount: 7000000 }],
    }));
    check(!!c?.id, "members-only unit, tenant an active site member (no membership plan) → made");
    const times = await one("select (starts_at at time zone 'Asia/Jakarta')::text s, (ends_at at time zone 'Asia/Jakarta')::text e from unit_reservations where id=$1", [c.id]);
    check(times.s === "2026-11-16 00:00:00" && times.e === "2027-01-15 23:59:59", "whole Jakarta days, 23:59:59 on the last");
    check(c.status === "confirmed" && c.confirmed_at && c.expires_at === null, "signed: confirmed, confirmed_at set, never expires");
    check(Number(c.unit_price) === 3500000 && Number(c.total_price) === 7000000 && c.letting_mode === "lease", "agreed rate and value; letting mode from the unit");
    const inst = await q("select seq, due_date::text d, amount from reservation_instalments where reservation_id=$1 order by seq", [c.id]);
    check(inst.length === 1 && Number(inst[0].amount) === 7000000, "instalment written with it");
    const periods = Number((await one("select count(*) n from reservation_periods where reservation_id=$1", [c.id])).n);
    check(periods === 0, "no contract months yet (they are made with the first payment)");
    check(await fails(call, args({ unit: ro, user: ratna, from: "2027-01-01", to: "2027-02-28" }), /unit_already_taken/) === true,
      "overlapping contract on the same unit → refused");
    check(await fails(call, args({ unit: ro, user: ratna, from: "2027-02-01", to: "2027-02-28", ref: `007/${RUN}` }), /contract_ref_taken/) === true,
      "contract number used twice → refused");
    check(await fails(call, args({ unit: ro, user: ratna, from: "2027-03-01", to: "2027-04-30", inst: [{ due_date: "2027-03-01", amount: 1000 }] }), /instalments_total_mismatch/) === true,
      "instalments that do not sum to the value → refused, nothing written");
    check(Number((await one("select count(*) n from unit_reservations where unit_id=$1 and starts_at >= '2027-03-01'", [ro])).n) === 0,
      "the refused contract left no row");
    check(await fails(call, args({ unit: meeting, user: ratna, from: "2027-03-01", to: "2027-03-31" }), /not_a_contract_unit/) === true,
      "hourly unit → refused");
    check(await fails(call, args({ unit: ro, user: ratna, from: "2027-03-31", to: "2027-03-01" }), /invalid_period/) === true,
      "end before start → refused");

    console.log("3. residents become members");
    const dina = await person("dina");
    const d = await one(call, args({ unit: room, user: dina, name: "Dina", from: "2027-01-01", to: "2027-06-30", status: "pending", total: 21000000 }));
    check(d.status === "pending" && !d.confirmed_at, "draft: pending, held, no confirmed_at");
    check((await one("select status from site_members where site_id=$1 and user_id=$2", [COL, dina]))?.status === "active",
      "coliving contract with an account → member");
    const typed = await one(call, args({ unit: room, name: "Eka (ketik)", contact: "0812", from: "2027-07-01", to: "2027-07-31", total: 3500000 }));
    check(typed.user_id === null && typed.tenant_name === "Eka (ketik)", "typed tenant without account accepted on a plain unit");
    const eka = await person("eka");
    await db.query("update unit_reservations set user_id=$1 where id=$2 and user_id is null", [eka, typed.id]);
    check((await one("select status from site_members where site_id=$1 and user_id=$2", [COL, eka]))?.status === "active",
      "linking the account later → member");

    console.log("4. grants");
    const g = await one(
      "select has_function_privilege('anon', $1, 'execute') a, has_function_privilege('authenticated', $1, 'execute') b",
      ["public.create_unit_contract(uuid,uuid,text,text,date,date,numeric,numeric,text,text,text,jsonb)"]);
    check(!g.a && !g.b, "create_unit_contract closed to anon and authenticated");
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
