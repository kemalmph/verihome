-- ============================================================================
-- 25 dummy site members for Co&Co Lokalima — development data.
--
-- Safe to run twice: every insert skips what already exists. Undo with
-- dummy-members-cleanup.sql.
--
-- What makes a row dummy, so cleanup can find it and nothing else:
--   accounts   email ends in @dev.cosystem.co AND raw_app_meta_data.dev_seed
--   plans      name ends in " · dummy"
--   memberships membership_code starts with MB-DEV-
--   groups     name ends in " · dummy" (Kopi Nusantara, Data Laut, Hidayat Konsultan)
--
-- The accounts have NO password and an unconfirmed email: nobody can sign in
-- as them in production, and @dev.cosystem.co receives no mail. The local
-- seed script (seed-dummy-members.js) gives them a password locally only.
--
-- No membership is marked paid. Paying posts to ledger_entries, which is
-- append-only — dummy money in the production books could never be removed,
-- only reversed. payment_status stays 'unpaid' or 'pending_verification'.
--
-- Dates are relative to today (Jakarta), so the mix — active, ending soon,
-- pending, expired, cancelled, none — stays true whenever this is run.
-- ============================================================================

DO $seed$
DECLARE
  v_site   uuid;
  v_today  date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  r        record;
  v_uid    uuid;
  v_sm     uuid;
  v_plan   membership_plans%ROWTYPE;
  v_start  date;
  v_end    date;
BEGIN
  SELECT id INTO v_site FROM sites WHERE slug = 'coco-lokalima';
  IF v_site IS NULL THEN
    RAISE EXCEPTION 'site coco-lokalima not found';
  END IF;

  -- ── Plans ────────────────────────────────────────────────────────────────
  INSERT INTO membership_plans (site_id, name, price, period, day_passes_per_month,
                                meeting_room_hours_per_month, hot_desk_included, discount_pct,
                                mail_handling, address_use, notes)
  SELECT v_site, p.name, p.price, p.period, p.passes, p.hours, p.hot, p.disc, p.mail, p.addr,
         'Data dummy untuk development.'
    FROM (VALUES
      ('Hot Desk Flex · dummy',     750000::numeric, 'monthly', 0, 2::numeric, true,  0::numeric,  false, false),
      ('Day Pass 10 · dummy',       450000,          'monthly', 10, 0,          false, 0,           false, false),
      ('Dedicated Member · dummy',  1500000,         'monthly', 0, 8,          true,  10,          false, false),
      ('Virtual Office · dummy',    3600000,         'yearly',  2, 4,          false, 5,           true,  true)
    ) AS p(name, price, period, passes, hours, hot, disc, mail, addr)
   WHERE NOT EXISTS (SELECT 1 FROM membership_plans x WHERE x.site_id = v_site AND x.name = p.name);

  -- ── People ───────────────────────────────────────────────────────────────
  -- scenario: active | ending | yearly | pending | expired | none | inactive
  FOR r IN SELECT * FROM (VALUES
    ( 1, 'Rina Wulandari',     'rina.wulandari',     '0812-1100-0101', NULL,                      'Hot Desk Flex · dummy',    'active',   20, 'unpaid'),
    ( 2, 'Andi Pratama',       'andi.pratama',       '0812-1100-0102', 'PT Kopi Nusantara',       'Dedicated Member · dummy', 'active',   12, 'pending_verification'),
    ( 3, 'Siti Rahmawati',     'siti.rahmawati',     '0813-2200-0103', NULL,                      'Day Pass 10 · dummy',      'active',    5, 'unpaid'),
    ( 4, 'Bayu Saputra',       'bayu.saputra',       '0813-2200-0104', 'CV Bayu Kreatif',         'Hot Desk Flex · dummy',    'active',    9, 'unpaid'),
    ( 5, 'Dewi Lestari',       'dewi.lestari',       '0815-3300-0105', NULL,                      'Dedicated Member · dummy', 'active',    3, 'unpaid'),
    ( 6, 'Fajar Nugroho',      'fajar.nugroho',      '0815-3300-0106', 'PT Data Laut',            'Dedicated Member · dummy', 'active',   15, 'pending_verification'),
    ( 7, 'Putri Ayuningtyas',  'putri.ayuningtyas',  '0817-4400-0107', NULL,                      'Day Pass 10 · dummy',      'active',   18, 'unpaid'),
    ( 8, 'Gilang Ramadhan',    'gilang.ramadhan',    '0817-4400-0108', NULL,                      'Hot Desk Flex · dummy',    'active',    1, 'unpaid'),
    ( 9, 'Maya Anggraini',     'maya.anggraini',     '0818-5500-0109', 'Studio Maya Desain',      'Dedicated Member · dummy', 'active',    7, 'unpaid'),
    (10, 'Rizky Firmansyah',   'rizky.firmansyah',   '0818-5500-0110', NULL,                      'Hot Desk Flex · dummy',    'active',   11, 'unpaid'),
    (11, 'Nadia Paramitha',    'nadia.paramitha',    '0819-6600-0111', NULL,                      'Day Pass 10 · dummy',      'active',   14, 'unpaid'),
    (12, 'Yoga Prasetyo',      'yoga.prasetyo',      '0819-6600-0112', 'PT Yoga Teknologi',       'Dedicated Member · dummy', 'active',    2, 'pending_verification'),
    (13, 'Intan Permatasari',  'intan.permatasari',  '0821-7700-0113', NULL,                      'Hot Desk Flex · dummy',    'ending',   25, 'unpaid'),
    (14, 'Hendra Wijaya',      'hendra.wijaya',      '0821-7700-0114', 'Wijaya & Rekan',          'Dedicated Member · dummy', 'ending',   27, 'unpaid'),
    (15, 'Laras Kusumawardani','laras.kusumawardani','0822-8800-0115', NULL,                      'Day Pass 10 · dummy',      'ending',   29, 'unpaid'),
    (16, 'Arif Hidayat',       'arif.hidayat',       '0822-8800-0116', 'PT Hidayat Konsultan',    'Virtual Office · dummy',   'yearly',  60, 'unpaid'),
    (17, 'Citra Maharani',     'citra.maharani',     '0823-9900-0117', 'CV Citra Kriya',          'Virtual Office · dummy',   'yearly', 200, 'pending_verification'),
    (18, 'Dimas Aditya',       'dimas.aditya',       '0823-9900-0118', NULL,                      'Hot Desk Flex · dummy',    'pending',   7, 'unpaid'),
    (19, 'Eka Novitasari',     'eka.novitasari',     '0852-1010-0119', NULL,                      'Dedicated Member · dummy', 'pending',   3, 'unpaid'),
    (20, 'Teguh Santoso',      'teguh.santoso',      '0852-1010-0120', NULL,                      'Hot Desk Flex · dummy',    'expired',  40, 'unpaid'),
    (21, 'Wulan Sari',         'wulan.sari',         '0853-1111-0121', 'PT Sari Pangan',          'Day Pass 10 · dummy',      'expired',  75, 'unpaid'),
    (22, 'Bagus Kurniawan',    'bagus.kurniawan',    '0853-1111-0122', NULL,                      NULL,                       'none',      0, NULL),
    (23, 'Anisa Fitriani',     'anisa.fitriani',     '0856-1212-0123', NULL,                      NULL,                       'none',      0, NULL),
    (24, 'Reza Mahendra',      'reza.mahendra',      '0856-1212-0124', 'Mahendra Studio',         'Hot Desk Flex · dummy',    'inactive', 90, 'unpaid'),
    (25, 'Sekar Ayu',          'sekar.ayu',          '0857-1313-0125', NULL,                      'Day Pass 10 · dummy',      'inactive', 50, 'unpaid')
  ) AS t(n, full_name, local_part, phone, company, plan_name, scenario, days, pay)
  LOOP
    -- Account
    SELECT id INTO v_uid FROM auth.users WHERE email = r.local_part || '@dev.cosystem.co';
    IF v_uid IS NULL THEN
      v_uid := gen_random_uuid();
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) VALUES (
        '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
        r.local_part || '@dev.cosystem.co', '',
        jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'dev_seed', true),
        jsonb_build_object('full_name', r.full_name, 'dev_seed', true),
        now(), now(), '', '', '', ''
      );
      INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
      VALUES (v_uid::text, v_uid,
              jsonb_build_object('sub', v_uid::text, 'email', r.local_part || '@dev.cosystem.co',
                                 'email_verified', false, 'phone_verified', false),
              'email', now(), now());
    END IF;
    -- handle_new_user made public.users; make sure, and add the phone.
    INSERT INTO public.users (id, email, name, phone_whatsapp)
    VALUES (v_uid, r.local_part || '@dev.cosystem.co', r.full_name, r.phone)
    ON CONFLICT (id) DO UPDATE SET phone_whatsapp = EXCLUDED.phone_whatsapp,
                                   name = COALESCE(public.users.name, EXCLUDED.name);

    -- Site member
    INSERT INTO site_members (site_id, user_id, status, company_name, notes, joined_on)
    VALUES (v_site, v_uid,
            CASE WHEN r.scenario = 'inactive' THEN 'inactive' ELSE 'active' END,
            r.company,
            CASE r.n WHEN 2 THEN 'Suka ruang rapat kecil pagi hari.'
                     WHEN 9 THEN 'Sering bawa klien; minta tagihan atas nama studio.'
                     WHEN 24 THEN 'Pindah ke luar kota.'
                     ELSE NULL END,
            v_today - (r.days + 30 + r.n * 3))
    ON CONFLICT (site_id, user_id) DO NOTHING;
    SELECT id INTO v_sm FROM site_members WHERE site_id = v_site AND user_id = v_uid;

    -- Membership
    CONTINUE WHEN r.plan_name IS NULL;
    CONTINUE WHEN EXISTS (SELECT 1 FROM memberships WHERE membership_code = 'MB-DEV-' || lpad(r.n::text, 2, '0'));
    SELECT * INTO v_plan FROM membership_plans WHERE site_id = v_site AND name = r.plan_name;

    -- days: active → started N days ago; ending → ends in (30 - N) days;
    -- yearly → started N days ago, one year; pending → starts in N days;
    -- expired → ended N days ago; inactive → cancelled, started N days ago.
    IF r.scenario IN ('active', 'inactive') THEN
      v_start := v_today - r.days;
      v_end   := (v_start + interval '1 month')::date - 1;
    ELSIF r.scenario = 'ending' THEN
      v_end   := v_today + (30 - r.days);
      v_start := (v_end + 1 - interval '1 month')::date;
    ELSIF r.scenario = 'yearly' THEN
      v_start := v_today - r.days;
      v_end   := (v_start + interval '1 year')::date - 1;
    ELSIF r.scenario = 'pending' THEN
      v_start := v_today + r.days;
      v_end   := (v_start + interval '1 month')::date - 1;
    ELSE -- expired
      v_end   := v_today - r.days;
      v_start := (v_end + 1 - interval '1 month')::date;
    END IF;

    INSERT INTO memberships (
      membership_code, site_id, plan_id, site_member_id, user_id, member_name, member_contact,
      company_name, starts_on, ends_on, price, period,
      day_passes_per_month, meeting_room_hours_per_month, hot_desk_included, discount_pct,
      mail_handling, address_use, status, payment_status, notes
    ) VALUES (
      'MB-DEV-' || lpad(r.n::text, 2, '0'), v_site, v_plan.id, v_sm, v_uid, r.full_name, r.phone,
      r.company, v_start, v_end, v_plan.price, v_plan.period,
      v_plan.day_passes_per_month, v_plan.meeting_room_hours_per_month, v_plan.hot_desk_included,
      v_plan.discount_pct, v_plan.mail_handling, v_plan.address_use,
      CASE r.scenario WHEN 'pending' THEN 'pending' WHEN 'expired' THEN 'expired'
                      WHEN 'inactive' THEN 'cancelled' ELSE 'active' END,
      r.pay,
      'Data dummy untuk development.'
    );
  END LOOP;
END
$seed$;

-- ── Groups (20261201220000) ────────────────────────────────────────────────
-- Three dummy companies. Members already billed to the company on their
-- profile, plus two with no membership yet, so a bulk create, a bulk renewal
-- and a bulk settle can all be tried. Their existing MB-DEV memberships are
-- marked as billed to the group so renewal has something to follow.
DO $groups$
DECLARE
  v_site uuid;
  g      record;
  v_gid  uuid;
BEGIN
  SELECT id INTO v_site FROM sites WHERE slug = 'coco-lokalima';
  IF v_site IS NULL THEN RAISE EXCEPTION 'site coco-lokalima not found'; END IF;

  FOR g IN SELECT * FROM (VALUES
    ('Kopi Nusantara · dummy',    'PT Kopi Nusantara',    'Andi Pratama', '0812-1100-0102',
       ARRAY['andi.pratama', 'gilang.ramadhan', 'nadia.paramitha']),
    ('Data Laut · dummy',         'PT Data Laut',         'Fajar Nugroho', '0815-3300-0106',
       ARRAY['fajar.nugroho', 'rizky.firmansyah', 'dimas.aditya']),
    ('Hidayat Konsultan · dummy', 'PT Hidayat Konsultan', 'Arif Hidayat', '0822-8800-0116',
       ARRAY['arif.hidayat', 'bagus.kurniawan', 'anisa.fitriani'])
  ) AS t(name, billing, pic, phone, locals)
  LOOP
    INSERT INTO site_member_groups (site_id, name, billing_name, contact_name, contact_phone, notes)
    SELECT v_site, g.name, g.billing, g.pic, g.phone, 'Data dummy untuk development.'
     WHERE NOT EXISTS (SELECT 1 FROM site_member_groups x
                        WHERE x.site_id = v_site AND lower(btrim(x.name)) = lower(btrim(g.name)));
    SELECT id INTO v_gid FROM site_member_groups
     WHERE site_id = v_site AND lower(btrim(name)) = lower(btrim(g.name));

    UPDATE site_members sm SET group_id = v_gid
      FROM public.users u
     WHERE u.id = sm.user_id AND sm.site_id = v_site AND sm.group_id IS NULL
       AND u.email = ANY (SELECT l || '@dev.cosystem.co' FROM unnest(g.locals) l);

    UPDATE memberships m SET group_id = v_gid, company_name = g.billing
      FROM site_members sm
     WHERE sm.id = m.site_member_id AND sm.group_id = v_gid
       AND m.membership_code LIKE 'MB-DEV-%' AND m.group_id IS NULL;
  END LOOP;
END
$groups$;
