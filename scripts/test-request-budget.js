#!/usr/bin/env node
/**
 * Request budget for the staff shell: how many calls one page view makes to
 * Supabase, and how long the longest chain of calls that waited on each other
 * is. A regression (a cache() dropped, a getUser() called directly again, a
 * Promise.all turned back into awaits one after another) shows up here as a
 * number over budget.
 *
 * Signs in as a superadmin, a site owner (not Cosystem staff) and a site
 * front_office member, then opens every page in PAGES one at a time. For each
 * request it reads the lines the app's Supabase clients appended to the
 * count file (src/lib/supabase/count-fetch.ts) and reports:
 *
 *   auth   calls to /auth/v1/user (a network round trip to Supabase Auth)
 *   rest   PostgREST calls (/rest/v1/…, RPC included)
 *   other  anything else (JWKS, storage)
 *   chain  the longest run of calls where each one started only after the
 *          previous one had finished — the waterfall the page has to sit
 *          through, whatever the total
 *
 * Needs the local stack and a built app started with the count flag:
 *   npx supabase start && npx supabase db reset
 *   npm run build
 *   TEST_COUNT_QUERIES=1 TEST_COUNT_QUERIES_DELAY_MS=20 TEST_COUNT_QUERIES_FILE=/tmp/q.log npm run start
 *   TEST_COUNT_QUERIES_FILE=/tmp/q.log NODE_PATH=/opt/node-tools/node_modules \
 *     node scripts/test-request-budget.js [--json out.json] [--compare before.json] [--no-budget]
 * Env: SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (from `npx supabase status`;
 * never written to a file), optional SUPABASE_URL and BASE_URL.
 * Exits non-zero when a number is over budget.
 */
const fs = require("fs");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const SUPA = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const LOG = process.env.TEST_COUNT_QUERIES_FILE;
if (!ANON || !SERVICE || !LOG) {
  console.error("Set SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and TEST_COUNT_QUERIES_FILE (the same file the app was started with).");
  process.exit(2);
}
if (!/127\.0\.0\.1|localhost/.test(SUPA)) {
  console.error("Refusing to run against a non-local Supabase.");
  process.exit(2);
}

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const JSON_OUT = arg("--json");
const COMPARE = arg("--compare");
const NO_BUDGET = process.argv.includes("--no-budget");

const RUN = Date.now().toString(36);
const PASSWORD = "Budget!2468";

/** Pages, with `{slug}` for the test site. */
const PAGES = ["/site", "/site/{slug}", "/site/{slug}/reception", "/site/{slug}/billing", "/admin"];
const PEOPLE = ["superadmin", "owner", "front_office"];

/**
 * Upper bounds, per page view, for every person and page above. PostgREST
 * calls are counted exactly — the same fixtures give the same count every
 * run — so one duplicated read (a cache() dropped) fails; a page that
 * legitimately needs a new query raises its number here, on purpose. The
 * chain gets one step of room for timing. Before PR #117, the worst case
 * per page was:
 *
 *   page                     auth  rest  chain
 *   /site                       9    23     15
 *   /site/{slug}               13    61     25
 *   /site/{slug}/reception     20   113     59
 *   /site/{slug}/billing       14    71     43
 *   /admin                      9    29     17
 *
 * auth: the session is verified locally (getClaims, ES256), so a page view
 * makes no call to /auth/v1/user; 1 leaves room for a token refresh.
 */
const BUDGET = {
  auth: 1,
  rest: { "/site": 10, "/site/{slug}": 22, "/site/{slug}/reception": 33, "/site/{slug}/billing": 21, "/admin": 19 },
  chain: { "/site": 6, "/site/{slug}": 4, "/site/{slug}/reception": 8, "/site/{slug}/billing": 4, "/admin": 7 },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function analyse(lines) {
  const calls = lines.map((l) => JSON.parse(l)).sort((a, b) => a.t0 - b.t0);
  const auth = calls.filter((c) => c.path === "/auth/v1/user").length;
  const rest = calls.filter((c) => c.path.startsWith("/rest/v1/")).length;
  const other = calls.length - auth - rest;
  // Longest chain: a call depends on every call that ended before it started.
  // The app adds TEST_COUNT_QUERIES_DELAY_MS to every call, so calls made side
  // by side overlap by about that much; 1 ms of slack for timer resolution.
  const depth = [];
  const prev = [];
  for (let i = 0; i < calls.length; i++) {
    let best = 0, from = -1;
    for (let j = 0; j < i; j++) {
      if (calls[j].t1 <= calls[i].t0 + 1 && depth[j] > best) { best = depth[j]; from = j; }
    }
    depth[i] = best + 1;
    prev[i] = from;
  }
  let end = -1;
  for (let i = 0; i < calls.length; i++) if (end < 0 || depth[i] > depth[end]) end = i;
  const chainPath = [];
  for (let i = end; i >= 0; i = prev[i]) chainPath.unshift(calls[i].path.replace(/^\/rest\/v1\//, ""));
  return { auth, rest, other, chain: end < 0 ? 0 : depth[end], chainPath };
}

(async () => {
  const db = new Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const svc = createClient(SUPA, SERVICE, { auth: { persistSession: false } });

  // ── fixtures ──────────────────────────────────────────────────────────────
  const users = {};
  for (const k of PEOPLE) {
    const email = `budget-${k.replace(/_/g, "-")}-${RUN}@test.invalid`;
    const { data, error } = await svc.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: k } });
    if (error) throw new Error(`createUser ${k}: ${error.message}`);
    await svc.from("users").upsert({ id: data.user.id, name: k, email }, { onConflict: "id" });
    users[k] = { id: data.user.id, email };
  }
  await q("insert into staff_roles(user_id, role) values ($1,'superadmin')", [users.superadmin.id]);
  const ownerId = (await one(
    "insert into owners(name, email, user_id, portal_access) values ($1,$2,$3,'active') returning id",
    [`BUDGET-${RUN}`, users.owner.email, users.owner.id])).id;
  const slug = `budget-${RUN}`;
  const siteId = (await one("insert into sites(name, slug, owner_id, status) values ($1,$2,$3,'active') returning id", [`BUDGET ${RUN}`, slug, ownerId])).id;
  await q("insert into site_staff(site_id, user_id, role) values ($1,$2,'front_office')", [siteId, users.front_office.id]);
  const unit = (await one("insert into lettable_units(site_id, name, unit_type, letting_mode, price, size_sqm) values ($1,'Ruang 1','private_room','monthly',1000000,10) returning id", [siteId])).id;
  const res = (await one(`insert into unit_reservations(reservation_code, unit_id, tenant_name, starts_at, ends_at, letting_mode, unit_price, total_price, exclusive_use, status, payment_status, utilities_included)
    values ($1,$2,'Penyewa', now() - interval '10 days', now() + interval '60 days', 'monthly', 1000000, 2000000, true, 'confirmed', 'unpaid', false) returning id`, [`CW-BUDGET-${RUN}`.toUpperCase(), unit])).id;
  await q("insert into reservation_instalments(reservation_id, seq, due_date, amount, status) values ($1,1,current_date - 3, 777000,'due')", [res]);
  await q("insert into site_members(site_id, user_id, company_name) values ($1,$2,'PT Budget')", [siteId, users.superadmin.id]);

  async function cookieFor(u) {
    const jar = new Map();
    const sb = createServerClient(SUPA, ANON, {
      cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach(({ name, value }) => jar.set(name, value)) },
    });
    const { data, error } = await sb.auth.signInWithPassword({ email: u.email, password: PASSWORD });
    if (error) throw new Error(`sign-in ${u.email}: ${error.message}`);
    u.alg = JSON.parse(Buffer.from(data.session.access_token.split(".")[0], "base64url").toString()).alg;
    return [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  }
  const cookies = {};
  for (const k of PEOPLE) cookies[k] = await cookieFor(users[k]);
  console.log(`Session tokens are signed with ${users.superadmin.alg}.`);

  // ── measure ───────────────────────────────────────────────────────────────
  const size = () => (fs.existsSync(LOG) ? fs.statSync(LOG).size : 0);
  async function measure(who, page) {
    const url = BASE + page.replace("{slug}", slug);
    const from = size();
    const r = await fetch(url, { headers: { cookie: cookies[who] }, redirect: "manual" });
    await r.text();
    await sleep(150); // a write from a finally block after the last byte
    const buf = fs.readFileSync(LOG).subarray(from).toString();
    return { status: r.status, ...analyse(buf.split("\n").filter(Boolean)) };
  }

  // Warm every route once (first-hit compilation, JWKS fetch) before counting.
  for (const who of PEOPLE) for (const p of PAGES) await measure(who, p);

  // The chain is only meaningful with the artificial latency on: without it a
  // local call is over before the next one starts, side by side or not.
  {
    const from = size();
    await measure("superadmin", "/site/{slug}");
    const calls = fs.readFileSync(LOG).subarray(from).toString().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const median = calls.map((c) => c.t1 - c.t0).sort((a, b) => a - b)[Math.floor(calls.length / 2)] ?? 0;
    if (median < 15) {
      console.error(`Calls take ${median.toFixed(1)} ms: start the app with TEST_COUNT_QUERIES_DELAY_MS=20.`);
      process.exit(2);
    }
  }

  const results = {};
  for (const who of PEOPLE) {
    for (const p of PAGES) {
      // Median of three, by chain, so one slow call on a busy machine does not
      // turn two parallel calls into a chain.
      const runs = [await measure(who, p), await measure(who, p), await measure(who, p)];
      runs.sort((a, b) => a.chain - b.chain);
      results[`${who} ${p}`] = { who, page: p, ...runs[1], auth: Math.max(...runs.map((x) => x.auth)), rest: Math.max(...runs.map((x) => x.rest)) };
    }
  }

  // ── report ────────────────────────────────────────────────────────────────
  const before = COMPARE ? JSON.parse(fs.readFileSync(COMPARE, "utf8")).results : null;
  const pad = (s, n) => String(s).padEnd(n);
  console.log("\n" + pad("person", 14) + pad("page", 26) + pad("status", 8) +
    (before ? "auth (before→after)  rest (before→after)  chain (before→after)" : "auth  rest  other  chain"));
  for (const r of Object.values(results)) {
    const b = before?.[`${r.who} ${r.page}`];
    const row = pad(r.who, 14) + pad(r.page, 26) + pad(r.status, 8);
    console.log(row + (b
      ? pad(`${b.auth} → ${r.auth}`, 21) + pad(`${b.rest} → ${r.rest}`, 21) + `${b.chain} → ${r.chain}`
      : pad(r.auth, 6) + pad(r.rest, 6) + pad(r.other, 7) + r.chain));
  }
  console.log("\nLongest chain per page:");
  for (const p of PAGES) {
    const worst = Object.values(results).filter((r) => r.page === p).sort((a, b) => b.chain - a.chain)[0];
    console.log(`  ${p} (${worst.who}, ${worst.chain}): ${worst.chainPath.join(" → ")}`);
  }
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ alg: users.superadmin.alg, results }, null, 2));

  // ── budget ────────────────────────────────────────────────────────────────
  const fail = [];
  if (!NO_BUDGET) {
    for (const r of Object.values(results)) {
      if (r.status >= 500) fail.push(`${r.who} ${r.page}: HTTP ${r.status}`);
      if (r.auth > BUDGET.auth) fail.push(`${r.who} ${r.page}: ${r.auth} calls to /auth/v1/user (budget ${BUDGET.auth})`);
      if (r.rest > BUDGET.rest[r.page]) fail.push(`${r.who} ${r.page}: ${r.rest} PostgREST calls (budget ${BUDGET.rest[r.page]})`);
      if (r.chain > BUDGET.chain[r.page]) fail.push(`${r.who} ${r.page}: chain of ${r.chain} (budget ${BUDGET.chain[r.page]})`);
    }
    console.log(fail.length ? `\nOVER BUDGET (${fail.length}):\n  ${fail.join("\n  ")}` : "\nAll within budget.");
  }

  await db.end();
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
