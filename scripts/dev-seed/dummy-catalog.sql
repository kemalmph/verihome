-- ============================================================================
-- Dummy catalog and bundles for Co&Co Lokalima — development data
-- (owner's request, 1 Dec 2026). Undo with dummy-catalog-cleanup.sql.
--
-- What makes a row dummy: the name ends in " · dummy" (items and bundles).
-- Prices are illustrations, not quotes. Safe to run twice.
--
-- Bundles named here use the site's existing hourly units RO12 (meeting
-- room) and Studio; a bundle whose unit is missing is skipped.
-- ============================================================================

DO $seed$
DECLARE
  v_site uuid;
  v_bundle uuid;
  r record;
BEGIN
  SELECT id INTO v_site FROM sites WHERE slug = 'coco-lokalima';
  IF v_site IS NULL THEN
    RAISE NOTICE 'Site coco-lokalima not found; nothing written.';
    RETURN;
  END IF;

  FOR r IN SELECT * FROM (VALUES
    ('Print A4 hitam-putih · dummy', 'service',      'lembar',    300::numeric,   2000::numeric),
    ('Print A4 warna · dummy',       'service',      'lembar',   1000,            5000),
    ('Extra bandwidth internet · dummy', 'service',  'jam',         0,           25000),
    ('Cappuccino · dummy',           'consumable',   'gelas',    9000,           30000),
    ('Specialty coffee · dummy',     'consumable',   'gelas',   15000,           45000),
    ('Snack box · dummy',            'consumable',   'box',      7000,           15000),
    ('Tumbler Co&Co · dummy',        'merchandise',  'pcs',     60000,          120000),
    ('T-shirt Co&Co · dummy',        'merchandise',  'pcs',     75000,          150000)
  ) AS t(name, kind, unit, cost, sell)
  LOOP
    INSERT INTO items (site_id, name, kind, unit, cost_price, sell_price)
    SELECT v_site, r.name, r.kind, r.unit, r.cost, r.sell
    WHERE NOT EXISTS (SELECT 1 FROM items WHERE site_id = v_site AND name = r.name);
  END LOOP;

  -- Bundles: name, price, unit name (or null), hours/days, components.
  FOR r IN SELECT * FROM (VALUES
    ('Paket Meeting 3 Jam · dummy',  600000::numeric, 'RO12',   3::numeric,
       '[["Cappuccino · dummy",6],["Snack box · dummy",6]]'::jsonb),
    ('Paket Podcast 2 Jam · dummy',  600000::numeric, 'Studio', 2::numeric,
       '[["Specialty coffee · dummy",2]]'::jsonb),
    ('Paket Ngopi + Print · dummy',   55000::numeric, NULL,     NULL::numeric,
       '[["Specialty coffee · dummy",1],["Print A4 hitam-putih · dummy",10]]'::jsonb)
  ) AS t(name, price, unit_name, unit_qty, parts)
  LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM site_bundles WHERE site_id = v_site AND name = r.name);
    CONTINUE WHEN r.unit_name IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM lettable_units WHERE site_id = v_site AND name = r.unit_name);
    INSERT INTO site_bundles (site_id, name, price)
    VALUES (v_site, r.name, r.price)
    RETURNING id INTO v_bundle;
    -- Units live in site_bundle_units (20261206090000).
    INSERT INTO site_bundle_units (bundle_id, site_id, unit_id, qty)
    SELECT v_bundle, v_site, u.id, r.unit_qty
      FROM lettable_units u WHERE u.site_id = v_site AND u.name = r.unit_name;
    INSERT INTO site_bundle_items (bundle_id, item_id, qty)
    SELECT v_bundle, i.id, (p->>1)::numeric
      FROM jsonb_array_elements(r.parts) p
      JOIN items i ON i.site_id = v_site AND i.name = p->>0;
  END LOOP;
END
$seed$;
