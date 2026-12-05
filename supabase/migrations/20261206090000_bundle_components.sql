-- ============================================================================
-- Bundles, take two (owner's request, 5 Dec 2026): when a bundle is made,
--   * its HPP is shown worked out, part by part;
--   * it can hold several units, several site amenities, several goods and
--     services;
--   * its extra cost can be several lines, each with a description and an
--     amount in fields of their own.
--
--   site_bundle_units      the units, each for its own length (hours for an
--                          hourly unit, days for a daily one). Replaces
--                          site_bundles.unit_id / unit_qty.
--   site_bundle_amenities  site amenities included in the bundle (lounge,
--                          kitchen, WiFi …). Not booked; each may carry a
--                          cost per bundle, for margin.
--   site_bundle_costs      extra cost lines: description + amount per bundle.
--
-- site_bundles.extra_cost stays, and now holds the sum of the cost lines and
-- the amenity costs, written with them by the server action (a bundle is not
-- edited after it is made, only retired). The walk-in sale and the booking
-- read that one number, as they did.
--
-- site_bundles.unit_id / unit_qty are legacy: copied below into
-- site_bundle_units and no longer written. They stay until the code that
-- read them is gone from production, then go in a later migration.
--
-- Selling a bundle with units (owner's choice: "jadwal per unit"): one
-- booking per unit, each at the time the desk gives it. The bundle price is
-- split over the bookings in proportion to each unit's normal price for its
-- length; the extra cost and any discount the same way. If one unit is taken
-- the whole bundle is refused: create_bundle_bookings makes them all in one
-- transaction. unit_reservations.bundle_group_id ties the bookings of one
-- sale together.
--
-- Service-role only: RLS on, no policies, every grant revoked (§19.15).
-- ============================================================================

CREATE TABLE public.site_bundle_units (
  id         uuid         NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bundle_id  uuid         NOT NULL REFERENCES public.site_bundles(id) ON DELETE CASCADE,
  site_id    uuid         NOT NULL,
  unit_id    uuid         NOT NULL,
  -- Hours for an hourly unit, days for a daily one.
  qty        numeric(6,2) NOT NULL CHECK (qty > 0),
  sort       integer      NOT NULL DEFAULT 0,
  CONSTRAINT site_bundle_units_unit_fkey
    FOREIGN KEY (unit_id, site_id) REFERENCES public.lettable_units (id, site_id),
  CONSTRAINT site_bundle_units_once UNIQUE (bundle_id, unit_id)
);
CREATE INDEX idx_site_bundle_units_unit ON public.site_bundle_units (unit_id);

-- The unit's site must be the bundle's.
CREATE FUNCTION public.site_bundle_units_site_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM site_bundles WHERE id = NEW.bundle_id AND site_id = NEW.site_id) THEN
    RAISE EXCEPTION 'bundle_unit_wrong_site' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER site_bundle_units_site_guard
  BEFORE INSERT OR UPDATE ON public.site_bundle_units
  FOR EACH ROW EXECUTE FUNCTION public.site_bundle_units_site_guard();

ALTER TABLE public.site_bundle_units ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_bundle_units FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_bundle_units TO service_role;

CREATE TABLE public.site_bundle_amenities (
  id          uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bundle_id   uuid          NOT NULL REFERENCES public.site_bundles(id) ON DELETE CASCADE,
  amenity_id  uuid          NOT NULL REFERENCES public.amenities(id) ON DELETE RESTRICT,
  -- Cost per bundle, for margin only.
  cost        numeric(12,0) NOT NULL DEFAULT 0 CHECK (cost >= 0),
  CONSTRAINT site_bundle_amenities_once UNIQUE (bundle_id, amenity_id)
);

ALTER TABLE public.site_bundle_amenities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_bundle_amenities FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_bundle_amenities TO service_role;

CREATE TABLE public.site_bundle_costs (
  id           uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bundle_id    uuid          NOT NULL REFERENCES public.site_bundles(id) ON DELETE CASCADE,
  description  text          NOT NULL CHECK (btrim(description) <> ''),
  amount       numeric(12,0) NOT NULL CHECK (amount > 0),
  sort         integer       NOT NULL DEFAULT 0
);
CREATE INDEX idx_site_bundle_costs_bundle ON public.site_bundle_costs (bundle_id);

ALTER TABLE public.site_bundle_costs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_bundle_costs FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_bundle_costs TO service_role;

COMMENT ON COLUMN public.site_bundles.extra_cost IS
  'Cost per bundle beyond items and units: the sum of site_bundle_costs and site_bundle_amenities.cost, written with them. For margin only.';
COMMENT ON COLUMN public.site_bundles.unit_id IS
  'Legacy (20261206090000): units are in site_bundle_units. No longer written.';
COMMENT ON COLUMN public.site_bundles.unit_qty IS
  'Legacy (20261206090000): see site_bundle_units.qty. No longer written.';

-- ─── backfill ──────────────────────────────────────────────────────────────
INSERT INTO public.site_bundle_units (bundle_id, site_id, unit_id, qty, sort)
SELECT id, site_id, unit_id, unit_qty, 0
  FROM public.site_bundles
 WHERE unit_id IS NOT NULL;

INSERT INTO public.site_bundle_costs (bundle_id, description, amount, sort)
SELECT id, 'HPP tambahan', extra_cost, 0
  FROM public.site_bundles
 WHERE extra_cost > 0;

-- ─── the bookings of one bundle sale ───────────────────────────────────────
ALTER TABLE public.unit_reservations ADD COLUMN bundle_group_id uuid;
CREATE INDEX idx_unit_reservations_bundle_group ON public.unit_reservations (bundle_group_id)
  WHERE (bundle_group_id IS NOT NULL);
COMMENT ON COLUMN public.unit_reservations.bundle_group_id IS
  'Bookings made together from one bundle with several units share this id.';

-- All the bookings of a bundle, or none. p_slots, one per unit, in order:
--   [{ "unit_id", "starts_at", "ends_at", "seats", "total_price",
--      "discount_amount", "extra_cost" }]
-- Prices are the server action's arithmetic (the bundle price split by
-- weight, less its share of any discount); the voucher goes on the first
-- booking only, so it counts as one use; the included items on the first
-- too. A refusal names the unit in DETAIL ("unit:<id>").
CREATE FUNCTION public.create_bundle_bookings(
  p_bundle_id       uuid,
  p_slots           jsonb,
  p_tenant_name     text,
  p_tenant_contact  text,
  p_notes           text,
  p_membership_id   uuid,
  p_voucher_id      uuid,
  p_discount_note   text,
  p_items           jsonb,
  p_folio_member    uuid,
  p_folio_group     uuid,
  p_actor           uuid
)
 RETURNS SETOF unit_reservations
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_group  uuid := gen_random_uuid();
  v_slot   jsonb;
  v_i      integer := 0;
  v_r      unit_reservations;
  v_unit   uuid;
BEGIN
  IF jsonb_typeof(p_slots) <> 'array' OR jsonb_array_length(p_slots) < 1 THEN
    RAISE EXCEPTION 'no_slots' USING ERRCODE = 'P0001';
  END IF;

  FOR v_slot IN SELECT value FROM jsonb_array_elements(p_slots) LOOP
    v_i := v_i + 1;
    v_unit := (v_slot->>'unit_id')::uuid;
    BEGIN
      v_r := create_unit_reservation_if_available(
        v_unit, NULL,
        (v_slot->>'starts_at')::timestamptz, (v_slot->>'ends_at')::timestamptz,
        COALESCE((v_slot->>'seats')::integer, 1),
        (v_slot->>'total_price')::numeric,
        NULL, p_tenant_name, p_tenant_contact, p_notes, p_membership_id);

      UPDATE unit_reservations
         SET bundle_id       = p_bundle_id,
             bundle_group_id = v_group,
             discount_amount = COALESCE((v_slot->>'discount_amount')::numeric, 0),
             discount_note   = CASE WHEN COALESCE((v_slot->>'discount_amount')::numeric, 0) > 0 THEN p_discount_note END,
             voucher_id      = CASE WHEN v_i = 1 THEN p_voucher_id END,
             cost_total      = cost_total + COALESCE((v_slot->>'extra_cost')::numeric, 0)
       WHERE id = v_r.id
      RETURNING * INTO v_r;

      IF v_i = 1 AND jsonb_typeof(p_items) = 'array' THEN
        INSERT INTO reservation_items (reservation_id, item_id, name, qty, cost_price, sell_price, included, notes)
        SELECT v_r.id, (e->>'item_id')::uuid, e->>'name', (e->>'qty')::numeric,
               (e->>'cost_price')::numeric, 0, true, e->>'notes'
          FROM jsonb_array_elements(p_items) e;
      END IF;

      IF (p_folio_member IS NOT NULL OR p_folio_group IS NOT NULL) AND v_r.total_price > 0 THEN
        PERFORM charge_reservation_to_folio(v_r.id, CASE WHEN p_folio_group IS NULL THEN p_folio_member END, p_folio_group, p_actor);
        SELECT * INTO v_r FROM unit_reservations WHERE id = v_r.id;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION USING ERRCODE = SQLSTATE, MESSAGE = SQLERRM, DETAIL = 'unit:' || v_unit::text;
    END;
    RETURN NEXT v_r;
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_bundle_bookings(uuid, jsonb, text, text, text, uuid, uuid, text, jsonb, uuid, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_bundle_bookings(uuid, jsonb, text, text, text, uuid, uuid, text, jsonb, uuid, uuid, uuid)
  TO service_role;
