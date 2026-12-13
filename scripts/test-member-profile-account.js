#!/usr/bin/env node
/**
 * Member profile → account data, in the database: 20261216090000 moved it to
 * users; 20261229090000 (phase 7) dropped the old site_members copies.
 *
 *   1. site_members no longer has nickname, gender, profession, birth_year,
 *      social_media, telegram, telegram_id, photo_key; users has them all.
 *   2. site_members keeps the site's relationship columns.
 *   3. The backfill helpers are gone; site_member_applications is unchanged.
 *   4. One account value is read through every site's member row.
 *   5. users has the CHECKs site_members had.
 *   6. users_ever_signed_in answers only for accounts that signed in.
 *   7. users_ever_signed_in is closed to anon and authenticated.
 *
 * (The backfill itself was tested by this file before phase 7: 24/24, PR #69.)
 *
 * Runs inside one transaction and rolls it back: leaves nothing behind, so it
 * can run any number of times. Needs only Postgres with the migrations
 * applied — the local stack (default) or any database named by PG* env vars.
 *
 *   node scripts/test-member-profile-account.js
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
  const fails = async (sql, args, re) => {
    await db.query("savepoint s");
    try { await db.query(sql, args); await db.query("release savepoint s"); return "no error"; }
    catch (e) { await db.query("rollback to savepoint s"); return re.test(e.message) ? true : e.message; }
  };
  const RUN = Math.random().toString(36).slice(2, 8);

  await db.query("begin");
  try {
    const site = async (n) => (await one("insert into sites(slug, name) values ($1, $2) returning id", [`mp-${n}-${RUN}`, `MP ${n} ${RUN}`])).id;
    const A = await site("a"), B = await site("b");
    const person = async (n, signedIn = false) => {
      const id = randomUUID();
      await db.query("insert into auth.users(id, email, last_sign_in_at) values ($1, $2, $3)",
        [id, `mp-${n}-${RUN}@example.test`, signedIn ? new Date() : null]);
      // handle_new_user makes the public.users row; make sure, as the app does.
      await db.query("insert into users(id, email, name) values ($1, $2, $3) on conflict (id) do nothing",
        [id, `mp-${n}-${RUN}@example.test`, `MP ${n}`]);
      return id;
    };
    // The backfill itself (20261216090000) can no longer run: phase 7
    // (20261229090000) dropped the site_members columns it read and the two
    // helpers with them. What remains to check is that they are gone and that
    // the account side stands.
    const X = await person("x");
    const Y = await person("y");
    await db.query("insert into site_members(site_id, user_id) values ($1, $2), ($3, $2)", [A, X, B]);

    // ── 1–4. phase 7 ─────────────────────────────────────────────────────
    const OLD = ["nickname", "gender", "profession", "birth_year", "social_media", "telegram", "telegram_id", "photo_key"];
    const left = (await q(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'site_members' and column_name = any($1)`, [OLD])).map((r) => r.column_name);
    check(left.length === 0, `site_members no longer has the old profile columns (${left.join(", ") || "none left"})`);
    const onUsers = (await q(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'users' and column_name = any($1)`, [OLD])).length;
    check(onUsers === OLD.length, `users still has all ${OLD.length} profile columns (${onUsers})`);
    const kept = (await q(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'site_members'
          and column_name = any($1)`, [["company_name", "status", "joined_on", "group_id", "notes", "added_by", "credit_limit"]])).length;
    check(kept === 7, `site_members keeps the site's relationship columns (${kept}/7)`);
    for (const fn of ["member_profile_conflicts", "backfill_member_profile_to_account"]) {
      const n = Number((await one("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1", [fn])).count);
      check(n === 0, `backfill helper ${fn} dropped`);
    }
    const apps = (await q(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'site_member_applications' and column_name = any($1)`, [OLD])).length;
    check(apps >= 7, `site_member_applications keeps what the form asked (${apps} columns)`);
    await db.query("update users set nickname = 'Bud', telegram = 'budi_ok' where id = $1", [X]);
    const x = await one("select u.nickname, u.telegram from site_members sm join users u on u.id = sm.user_id where sm.site_id = $1 and sm.user_id = $2", [B, X]);
    check(x.nickname === "Bud" && x.telegram === "budi_ok", "one account value, read the same through every site's member row");

    // ── 5. CHECKs ────────────────────────────────────────────────────────
    for (const [what, sql, re] of [
      ["bad Telegram username", "update users set telegram='a b' where id=$1", /users_telegram_check/],
      ["Telegram id 0", "update users set telegram_id=0 where id=$1", /users_telegram_id_check/],
      ["birth year 1800", "update users set birth_year=1800 where id=$1", /users_birth_year_check/],
      ["blank nickname", "update users set nickname='  ' where id=$1", /users_nickname_check/],
      ["unknown gender", "update users set gender='x' where id=$1", /users_gender_check/],
    ]) {
      const e = await fails(sql, [X], re);
      check(e === true, `refused: ${what} (${e})`);
    }

    // ── 6. signed in ─────────────────────────────────────────────────────
    const S = await person("s", true);
    const signed = (await q("select user_id from users_ever_signed_in($1::uuid[])", [[X, S, Y]])).map((r) => r.user_id);
    check(signed.length === 1 && signed[0] === S, "users_ever_signed_in: only the account that signed in");

    // ── 7. closed ────────────────────────────────────────────────────────
    for (const fn of ["users_ever_signed_in(uuid[])"]) {
      const r = await one(
        `select has_function_privilege('anon', $1, 'execute') as anon,
                has_function_privilege('authenticated', $1, 'execute') as auth,
                has_function_privilege('service_role', $1, 'execute') as svc`, [`public.${fn}`]);
      check(!r.anon && !r.auth && r.svc, `${fn}: service_role only`);
    }
  } finally {
    await db.query("rollback");
    await db.end();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
