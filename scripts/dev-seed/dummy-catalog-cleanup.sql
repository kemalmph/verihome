-- ============================================================================
-- Removes what dummy-catalog.sql made: items and bundles named "… · dummy".
--
-- In one transaction, and it refuses (raises, so nothing is removed) if any
-- of them has been sold — on a booking, in a walk-in sale, or (bundles) as a
-- booking's package: a sold row is history, and its sale may be in the
-- ledger, which is append-only. Retire such rows on Back office › Prices.
-- ============================================================================

DO $cleanup$
DECLARE
  v_sold integer;
BEGIN
  SELECT count(*) INTO v_sold FROM (
    SELECT 1 FROM reservation_items ri JOIN items i ON i.id = ri.item_id WHERE i.name LIKE '% · dummy'
    UNION ALL
    SELECT 1 FROM site_sale_items si JOIN items i ON i.id = si.item_id WHERE i.name LIKE '% · dummy'
    UNION ALL
    SELECT 1 FROM site_sale_items si JOIN site_bundles b ON b.id = si.bundle_id WHERE b.name LIKE '% · dummy'
    UNION ALL
    SELECT 1 FROM unit_reservations r JOIN site_bundles b ON b.id = r.bundle_id WHERE b.name LIKE '% · dummy'
  ) x;
  IF v_sold > 0 THEN
    RAISE EXCEPTION 'dummy catalog has been sold % time(s); retire it instead of deleting', v_sold;
  END IF;

  DELETE FROM site_bundles WHERE name LIKE '% · dummy';   -- cascades to site_bundle_items/_units/_amenities/_costs
  DELETE FROM site_bundle_items bi USING items i WHERE bi.item_id = i.id AND i.name LIKE '% · dummy';
  DELETE FROM items WHERE name LIKE '% · dummy';
END
$cleanup$;
