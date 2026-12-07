#!/usr/bin/env node
/**
 * Member profile → account data (20261216090000), in the database.
 *
 *   1. Backfill per person and per column: the non-null value from the
 *      site_members row updated last — a conflict between two sites goes to
 *      the newer one; a newer NULL does not hide an older value.
 *   2. Telegram as a pair: a verified id at one site wins over a typed
 *      username at another, even a newer one.
 *   3. An account column that already holds a value is never overwritten —
 *      not even a typed Telegram by a verified one — and a profile the person
 *      edited themselves (profile_updated_at) is left alone entirely.
 *   4. member_profile_conflicts counts disagreeing sites before, and site
 *      copies that lost after.
 *   5. users has the same CHECKs as site_members.
 *   6. users_ever_signed_in answers only for accounts that signed in.
 *   7. The three functions are closed to anon and authenticated.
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
    const A = await site("a"), B = await site("b"), C = await site("c");
    const person = async (n, signedIn = false) => {
      const id = randomUUID();
      await db.query("insert into auth.users(id, email, last_sign_in_at) values ($1, $2, $3)",
        [id, `mp-${n}-${RUN}@example.test`, signedIn ? new Date() : null]);
      // handle_new_user makes the public.users row; make sure, as the app does.
      await db.query("insert into users(id, email, name) values ($1, $2, $3) on conflict (id) do nothing",
        [id, `mp-${n}-${RUN}@example.test`, `MP ${n}`]);
      return id;
    };
    // Rows written with explicit updated_at, so "updated last" is known.
    const member = (siteId, userId, updatedAt, cols = {}) => {
      const keys = Object.keys(cols);
      return db.query(
        `insert into site_members(site_id, user_id, updated_at${keys.map((k) => `, ${k}`).join("")})
         values ($1, $2, $3${keys.map((_, i) => `, $${i + 4}`).join("")})`,
        [siteId, userId, updatedAt, ...Object.values(cols)]);
    };

    // X: member at A (older) and B (newer), with disagreements.
    const X = await person("x");
    await member(A, X, "2026-12-01T00:00:00Z", {
      nickname: "Budi", gender: "male", profession: "Developer", birth_year: 1990,
      social_media: "@budi.ig", telegram: "budi_verified", telegram_id: 4242, photo_key: `member-photos/${A}/x.jpg`,
    });
    await member(B, X, "2026-12-05T00:00:00Z", {
      nickname: "Bud", birth_year: 1991, telegram: "budi_typed", photo_key: `member-photos/${B}/x.jpg`,
    });
    // Y: already has account values, including a TYPED Telegram; a site has
    // a verified one and other values.
    const Y = await person("y");
    await db.query("update users set nickname='Yan', telegram='yan_account' where id=$1", [Y]);
    await member(A, Y, "2026-12-06T00:00:00Z", { nickname: "Yanto", profession: "Barista", telegram: "yan_verified", telegram_id: 777 });
    // Z: edited their own profile (cleared nickname on purpose).
    const Z = await person("z");
    await db.query("update users set profile_updated_at=now() where id=$1", [Z]);
    await member(A, Z, "2026-12-06T00:00:00Z", { nickname: "Zed", gender: "female" });
    // W: typed Telegram at two sites, the newer wins.
    const W = await person("w");
    await member(A, W, "2026-12-01T00:00:00Z", { telegram: "w_older" });
    await member(C, W, "2026-12-03T00:00:00Z", { telegram: "w_newer" });

    const conflicts = async () => Object.fromEntries((await q("select * from member_profile_conflicts()")).map((r) => [r.field, r]));
    const before = await conflicts();
    check(before.nickname.sites_disagree >= 1 && before.telegram.sites_disagree >= 2 && before.birth_year.sites_disagree >= 1,
      `before: sites disagree (nickname ${before.nickname.sites_disagree}, telegram ${before.telegram.sites_disagree}, birth_year ${before.birth_year.sites_disagree})`);

    // ── 1–3. backfill ────────────────────────────────────────────────────
    const filled = Object.fromEntries((await q("select * from backfill_member_profile_to_account()")).map((r) => [r.field, r.filled]));
    check(filled.nickname >= 1 && filled.telegram >= 2, `backfill reports what it filled (nickname ${filled.nickname}, telegram ${filled.telegram})`);
    const u = async (id) => one("select * from users where id=$1", [id]);
    const x = await u(X);
    check(x.nickname === "Bud" && x.birth_year === 1991, `conflict: the site updated last wins (nickname ${x.nickname}, birth_year ${x.birth_year})`);
    check(x.photo_key === `member-photos/${B}/x.jpg`, "conflict: photo from the site updated last (old site-keyed key kept as is)");
    check(x.profession === "Developer" && x.gender === "male" && x.social_media === "@budi.ig",
      "a newer NULL does not hide an older value (profession, gender, social media)");
    check(x.telegram_id === "4242" && x.telegram === "budi_verified",
      `telegram: a verified id wins over a newer typed username (${x.telegram} / ${x.telegram_id})`);
    const y = await u(Y);
    check(y.nickname === "Yan", `filled account column not overwritten (nickname ${y.nickname})`);
    check(y.telegram === "yan_account" && y.telegram_id === null, `account's typed Telegram not replaced (${y.telegram} / ${y.telegram_id})`);
    check(y.profession === "Barista", "an empty account column of the same person is filled");
    const z = await u(Z);
    check(z.nickname === null && z.gender === null, "a profile the person edited is left alone");
    const w = await u(W);
    check(w.telegram === "w_newer" && w.telegram_id === null, `typed vs typed: the newer (${w.telegram})`);

    const again = await q("select * from backfill_member_profile_to_account()");
    check(again.every((r) => r.filled === 0), "a second run fills nothing");
    const xAgain = await u(X);
    check(xAgain.nickname === "Bud", "a second run changes nothing");

    // ── 4. conflicts after ───────────────────────────────────────────────
    const after = await conflicts();
    check(after.nickname.account_differs >= 2 && after.telegram.account_differs >= 3,
      `after: site copies that lost are counted (nickname ${after.nickname.account_differs}, telegram ${after.telegram.account_differs})`);
    check(before.nickname.account_differs <= after.nickname.account_differs, "before the backfill fewer accounts differed");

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
    for (const fn of ["member_profile_conflicts()", "backfill_member_profile_to_account()", "users_ever_signed_in(uuid[])"]) {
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
