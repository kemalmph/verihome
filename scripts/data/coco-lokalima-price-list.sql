-- ============================================================================
-- Co&Co Lokalima price list: "Daftar Harga Virtual Office / Pendirian Usaha"
-- (the owner's flyer, conco.id), entered 1 Dec 2026 at the owner's request.
--
--   Pendirian usaha (6)  → catalog items, kind 'service', unit 'paket'.
--                          Cost price 0: not given on the flyer.
--   Virtual Office 1–3   → membership plans, yearly, entitlements copied from
--                          the flyer. "Flex 2" / "Flex 5" are read as day
--                          passes per month; the flyer gives no discount
--                          percentage, so discount_pct is 0 and the benefit
--                          is in the notes until the owner sets one.
--
-- Real data, not dummy: no " · dummy" suffix. Safe to run twice — each row is
-- inserted only when the site has no row of that name yet. Prices are not
-- overwritten on a second run; change them on Back office › Prices.
-- ============================================================================

DO $data$
DECLARE
  v_site uuid;
  r record;
  pt_note constant text := 'Harga belum termasuk aktivasi EFIN, pengukuhan PKP, SPPL dan aktivasi izin usaha.';
  vo_terms constant text := 'Berlaku 1 tahun; apabila tidak memperpanjang SIL/SIUP akan dinonaktifkan. Bidang usaha yang memerlukan izin usaha selain SIUP dan IUI wajib menyewa ruangan. Bukan untuk bisnis/trading hasil bumi/energi (batu bara, minyak bumi, dll).';
BEGIN
  SELECT id INTO v_site FROM sites WHERE slug = 'coco-lokalima';
  IF v_site IS NULL THEN
    RAISE NOTICE 'Site coco-lokalima not found; nothing written.';
    RETURN;
  END IF;

  FOR r IN SELECT * FROM (VALUES
    ('PU-PT-PMDN',      'Pendirian PT Lokal (PMDN)',               7000000::numeric,  'Akta Pendirian, SK Kemenkumham, Berita Negara. ' || pt_note),
    ('PU-PT-PMA',       'Pendirian PT Asing (PMA)',                9000000::numeric,  'Akta Pendirian, SK Kemenkumham, Berita Negara. ' || pt_note),
    ('PU-PT-PMDN-IZIN', 'Pendirian PT Lokal (PMDN) + Perizinan',   12000000::numeric, 'SIUP dan/atau Izin Industri, pendaftaran NPWP, NIB (d/h TDP) berdasarkan OSS, Akta Pendirian, SK Kemenkumham, Berita Negara. ' || pt_note),
    ('PU-PT-PMA-IZIN',  'Pendirian PT Asing (PMA) + Perizinan',    21000000::numeric, 'SIUP dan/atau Izin Industri, pendaftaran NPWP, NIB (d/h TDP) berdasarkan OSS, Akta Pendirian, SK Kemenkumham, Berita Negara. ' || pt_note),
    ('PU-CV',           'Akta Pendirian CV',                       3750000::numeric,  'Akta Pendirian, pendaftaran ke Pengadilan setempat.'),
    ('PU-CV-SABU',      'Akta Pendirian CV + Pendaftaran SABU',    7750000::numeric,  'Akta Pendirian, pendaftaran SABU, pendaftaran ke Pengadilan setempat.')
  ) AS t(sku, name, price, notes)
  LOOP
    INSERT INTO items (site_id, sku, name, kind, unit, cost_price, sell_price, notes)
    SELECT v_site, r.sku, r.name, 'service', 'paket', 0, r.price, r.notes
    WHERE NOT EXISTS (SELECT 1 FROM items WHERE site_id = v_site AND name = r.name);
  END LOOP;

  FOR r IN SELECT * FROM (VALUES
    ('Virtual Office 1', 4800000::numeric, 1,
      'Alamat perusahaan, mail handling, daily pass 1×/bulan, high speed internet, hot-seat di area publik/outdoor, free flow kopi, teh & air di pantry. ' || vo_terms),
    ('Virtual Office 2', 5400000::numeric, 2,
      'Alamat perusahaan, mail handling, Flex 2 per bulan, high speed internet, hot-seat di area publik/outdoor, free flow kopi, teh & air di pantry, diskon member untuk event & ruang rapat (besaran belum ditetapkan). ' || vo_terms),
    ('Virtual Office 3', 7200000::numeric, 5,
      'Alamat perusahaan, mail handling, Flex 5 / ruang rapat per bulan, high speed internet, hot-seat di area publik/outdoor, free flow kopi, teh & air di pantry, diskon member untuk event & ruang rapat (besaran belum ditetapkan). ' || vo_terms)
  ) AS t(name, price, passes, notes)
  LOOP
    INSERT INTO membership_plans (site_id, name, price, period, day_passes_per_month, hot_desk_included, mail_handling, address_use, notes)
    SELECT v_site, r.name, r.price, 'yearly', r.passes, true, true, true, r.notes
    WHERE NOT EXISTS (SELECT 1 FROM membership_plans WHERE site_id = v_site AND name = r.name);
  END LOOP;
END
$data$;
