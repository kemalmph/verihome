#!/usr/bin/env node
/**
 * Dummy site members for development, on the LOCAL stack.
 *
 *   node scripts/seed-dummy-members.js            # seed (idempotent)
 *   node scripts/seed-dummy-members.js --cleanup  # remove them again
 *
 * After `supabase db reset` there is no Co&Co Lokalima locally, so this makes
 * one (name and slug only, plus a hot desk and a meeting room) before running
 * scripts/dev-seed/dummy-members.sql — the same SQL that is run against
 * production through the Supabase MCP tool.
 *
 * Locally only, every dummy account gets the password LocalMember!123 so you
 * can sign in as a member. Production accounts have no password.
 *
 * Refuses any database that is not 127.0.0.1:54322.
 */
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

const HOST = "127.0.0.1";
const PORT = 54322;
const LOCAL_PASSWORD = "LocalMember!123";

(async () => {
  const db = new Client({ host: HOST, port: PORT, user: "postgres", password: "postgres", database: "postgres" });
  await db.connect();
  const dir = path.join(__dirname, "dev-seed");

  if (process.argv.includes("--cleanup")) {
    await db.query(fs.readFileSync(path.join(dir, "dummy-members-cleanup.sql"), "utf8"));
    console.log("Dummy members removed.");
    await db.end();
    return;
  }

  const { rows } = await db.query("select id from sites where slug = 'coco-lokalima'");
  if (rows.length === 0) {
    const site = (await db.query(
      `insert into sites (name, slug, status) values ('Co&Co Lokalima', 'coco-lokalima', 'active') returning id`,
    )).rows[0];
    await db.query(
      `insert into lettable_units (site_id, name, unit_type, letting_mode, capacity, price, status)
       values ($1, 'Coworking Desk', 'hot_desk', 'daily', 12, 75000, 'available'),
              ($1, 'Ruang Rapat Kecil', 'meeting_room', 'hourly', 6, 100000, 'available')`,
      [site.id],
    );
    console.log("Created local site Co&Co Lokalima (coco-lokalima).");
  }

  await db.query(fs.readFileSync(path.join(dir, "dummy-members.sql"), "utf8"));
  await db.query(
    `update auth.users set encrypted_password = extensions.crypt($1, extensions.gen_salt('bf')),
            email_confirmed_at = coalesce(email_confirmed_at, now())
      where email like '%@dev.cosystem.co' and raw_app_meta_data ->> 'dev_seed' = 'true'`,
    [LOCAL_PASSWORD],
  );

  const summary = (await db.query(
    `select sm.status, coalesce(m.status, '—') as membership, count(*)::int as n
       from site_members sm
       join sites s on s.id = sm.site_id and s.slug = 'coco-lokalima'
       left join memberships m on m.site_member_id = sm.id
      group by 1, 2 order by 1, 2`,
  )).rows;
  console.table(summary);
  console.log(`Local password for every dummy account: ${LOCAL_PASSWORD}`);
  await db.end();
})().catch((e) => { console.error(e); process.exit(1); });
