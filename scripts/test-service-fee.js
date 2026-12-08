#!/usr/bin/env node
/**
 * Cosystem Pay service fee (20261219090000): the rate on platform_settings
 * and the function that applies it.
 *
 *   1. The owner's starting rate: 2%, minimum Rp2.000, maximum Rp25.000.
 *   2. cosystem_pay_service_fee() clamps to the minimum and maximum, rounds to
 *      whole rupiah, charges nothing on nothing — and src/lib/payment/
 *      service-fee.ts, which draws the examples on /admin/settings, agrees
 *      with it on every amount, at the default rate and a changed one.
 *   3. The CHECK refuses a rate out of range or a maximum under the minimum.
 *   4. anon and authenticated cannot run the function.
 *
 * One transaction, rolled back. Needs Postgres with the migrations applied —
 * the local stack (default) or any database named by PG* env vars.
 *
 *   node scripts/test-service-fee.js
 */
const { Client } = require("pg");
const { serviceFee, serviceFeeRateError } = require("../src/lib/payment/service-fee.ts");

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
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const fails = async (sql, re) => {
    await db.query("savepoint s");
    try { await db.query(sql); await db.query("release savepoint s"); return "no error"; }
    catch (e) { await db.query("rollback to savepoint s"); return re.test(e.message) ? true : e.message; }
  };
  const fee = async (n) => Number((await one("select cosystem_pay_service_fee($1) f", [n])).f);

  await db.query("begin");
  try {
    const s = await one("select service_fee_pct, service_fee_min, service_fee_max from platform_settings where id = 1");
    check(Number(s.service_fee_pct) === 2 && Number(s.service_fee_min) === 2000 && Number(s.service_fee_max) === 25000,
      `starting rate 2% / Rp2.000 / Rp25.000 (${s.service_fee_pct} / ${s.service_fee_min} / ${s.service_fee_max})`);

    const cases = [
      [0, 0], [-5000, 0], [50_000, 2000], [100_000, 2000], [100_025, 2001], [250_000, 5000],
      [1_000_000, 20000], [1_250_000, 25000], [5_000_000, 25000], [50_000_000, 25000],
    ];
    const rate = { pct: 2, min: 2000, max: 25000 };
    for (const [amount, want] of cases) {
      const got = await fee(amount);
      check(got === want && serviceFee(amount, rate) === want, `Rp${amount}: Rp${want} (database ${got}, page ${serviceFee(amount, rate)})`);
    }

    await db.query("update platform_settings set service_fee_pct = 1.5, service_fee_min = 1000, service_fee_max = 40000 where id = 1");
    const r2 = { pct: 1.5, min: 1000, max: 40000 };
    let agree = true;
    for (const amount of [10_000, 66_667, 100_000, 333_333, 2_000_000, 10_000_000]) {
      if ((await fee(amount)) !== serviceFee(amount, r2)) agree = false;
    }
    check(agree, "a changed rate (1,5% / Rp1.000 / Rp40.000): database and page agree on six amounts");
    check(await fee(2_000_000) === 30000, "the function reads the rate as it is now");

    for (const [what, sql] of [
      ["more than 10%", "update platform_settings set service_fee_pct = 10.5 where id = 1"],
      ["a negative percentage", "update platform_settings set service_fee_pct = -1 where id = 1"],
      ["a negative minimum", "update platform_settings set service_fee_min = -1 where id = 1"],
      ["a maximum under the minimum", "update platform_settings set service_fee_min = 30000, service_fee_max = 20000 where id = 1"],
      ["a maximum over Rp1.000.000", "update platform_settings set service_fee_max = 1000001 where id = 1"],
    ]) {
      const e = await fails(sql, /platform_settings_service_fee_check/);
      check(e === true, `refused: ${what} (${e})`);
    }
    check(serviceFeeRateError({ pct: 10.5, min: 0, max: 1 }) && serviceFeeRateError({ pct: 2, min: 30000, max: 20000 })
      && serviceFeeRateError({ pct: 2, min: 2000.5, max: 25000 }) && serviceFeeRateError(rate) === null,
      "the page refuses the same rates before sending them");

    const g = await one(`select has_function_privilege('anon','cosystem_pay_service_fee(numeric)','execute') a,
      has_function_privilege('authenticated','cosystem_pay_service_fee(numeric)','execute') b,
      has_function_privilege('service_role','cosystem_pay_service_fee(numeric)','execute') c`);
    check(!g.a && !g.b && g.c, "anon/authenticated cannot run the function; service_role can");
  } finally {
    await db.query("rollback");
    await db.end();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
