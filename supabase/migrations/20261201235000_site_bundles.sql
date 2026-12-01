-- ============================================================================
-- Bundles: one price for several things sold together (owner's request,
-- 1 Dec 2026) — "Paket Meeting: ruang rapat 3 jam + 5 cappuccino + snack",
-- or goods and services alone ("Paket Print 50 lembar + jilid").
--
--   site_bundles       the bundle: name, price, and optionally one unit for a
--                      fixed length (unit_qty hours for an hourly unit, days
--                      for a daily one).
--   site_bundle_items  its catalog items and quantities.
--
-- How a bundle is sold, decided here so the rest stays unchanged:
--   * Without a unit → a walk-in sale (20261201230000). It is one sale line
--     at the bundle price; the line's cost is the components' cost, and
--     site_sale_items.bundle_id records which bundle it was. Payment posts
--     cash / revenue_sales as for any sale.
--   * With a unit → a booking. The reservation's total is the bundle price
--     (× seats on a shared unit), passed to create_unit_reservation_if_
--     available, and the components are written as reservation_items with
--     included = true (sell price 0, cost kept for margin).
--     unit_reservations.bundle_id records the bundle. The money follows the
--     reservation's own path: unearned_revenue, then revenue_coworking when
--     used — the whole bundle price, coffee included. Splitting a bundle's
--     price across accounts would need an allocation rule nobody has set.
--
-- The bundle's price and components are read at the time of sale and copied
-- (the sale line, the reservation total, the included items), so editing or
-- retiring a bundle never rewrites what was sold.
--
-- Service-role only: RLS on, no policies, every grant revoked (§19.15).
-- ============================================================================

-- A composite key target, so a bundle cannot name another site's unit.
ALTER TABLE public.lettable_units
  ADD CONSTRAINT lettable_units_id_site_key UNIQUE (id, site_id);

CREATE TABLE public.site_bundles (
  id          uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id     uuid          NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  name        text          NOT NULL CHECK (btrim(name) <> ''),
  price       numeric(12,0) NOT NULL CHECK (price >= 0),
  unit_id     uuid,
  -- Hours for an hourly unit, days for a daily one. Set iff unit_id is.
  unit_qty    numeric(6,2),
  status      text          NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  notes       text,
  created_by  uuid          REFERENCES public.users(id) ON DELETE SET NULL,
  created_at  timestamptz   NOT NULL DEFAULT now(),
  updated_at  timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT site_bundles_unit_fkey
    FOREIGN KEY (unit_id, site_id) REFERENCES public.lettable_units (id, site_id),
  CONSTRAINT site_bundles_unit_qty_check
    CHECK ((unit_id IS NULL AND unit_qty IS NULL) OR (unit_id IS NOT NULL AND unit_qty > 0))
);

CREATE UNIQUE INDEX site_bundles_site_name_key
  ON public.site_bundles (site_id, lower(btrim(name)));

COMMENT ON TABLE public.site_bundles IS
  'A bundle sold at one price: catalog items, optionally with one unit for a fixed length. Service-role only.';

CREATE TRIGGER site_bundles_set_updated_at BEFORE UPDATE ON public.site_bundles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.site_bundles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_bundles FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_bundles TO service_role;

CREATE TABLE public.site_bundle_items (
  id         uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bundle_id  uuid          NOT NULL REFERENCES public.site_bundles(id) ON DELETE CASCADE,
  item_id    uuid          NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
  qty        numeric(10,2) NOT NULL CHECK (qty > 0),
  CONSTRAINT site_bundle_items_once UNIQUE (bundle_id, item_id)
);

ALTER TABLE public.site_bundle_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_bundle_items FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_bundle_items TO service_role;

-- Which bundle a sale line or a reservation came from. Kept when the bundle
-- is retired; a bundle that has been sold cannot be deleted.
ALTER TABLE public.site_sale_items
  ADD COLUMN bundle_id uuid REFERENCES public.site_bundles(id) ON DELETE RESTRICT;
ALTER TABLE public.unit_reservations
  ADD COLUMN bundle_id uuid REFERENCES public.site_bundles(id) ON DELETE RESTRICT;
CREATE INDEX idx_unit_reservations_bundle ON public.unit_reservations (bundle_id)
  WHERE (bundle_id IS NOT NULL);
