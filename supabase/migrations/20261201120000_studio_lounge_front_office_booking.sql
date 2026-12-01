-- ============================================================================
-- Studio units, a Lounge amenity, and front-office booking.
--
-- Three things the owner asked for on 1 Dec 2026, landing together:
--
--   1. A new unit type, 'studio' — a recording / podcast studio let by the
--      hour. Exclusive like every type but hot_desk, which exclusive_use
--      (generated: unit_type <> 'hot_desk') already gives it.
--   2. Two shared spaces as amenities, not units: 'lounge' is new, and the
--      existing 'pantry' is relabelled so the site's kitchen is findable.
--   3. create_unit_reservation_if_available learns what a front desk needs:
--      a booking for someone without an account (tenant_name, as the import
--      and event paths already store), and a price that follows the length
--      of the booking — before this, two hours of a Rp150.000/hour room
--      cost Rp150.000.
--
-- §19.9: the CHECK is widened by DROP then ADD, never ALTER, with the full
-- list restated, and the new value is proved by writing a row with it
-- (scripts/test-unit-reservations.js).
-- ============================================================================

-- ─── 1. unit type 'studio' ──────────────────────────────────────────────────

ALTER TABLE public.lettable_units DROP CONSTRAINT lettable_units_unit_type_check;
ALTER TABLE public.lettable_units ADD  CONSTRAINT lettable_units_unit_type_check
  CHECK (unit_type = ANY (ARRAY[
    'hot_desk'::text, 'dedicated_desk'::text, 'private_room'::text, 'meeting_room'::text,
    'event_space'::text, 'studio'::text, 'retail_lot'::text, 'cafe'::text, 'storage'::text
  ]));

-- ─── 2. amenities ───────────────────────────────────────────────────────────
--
-- A lounge and a kitchen are shared by everyone in the building and are not
-- booked, so they are amenities of the site, not units: as units they would
-- count towards occupancy and show on the dashboard as "vacant, unpriced".

INSERT INTO public.amenities (code, label, category, icon) VALUES
  ('lounge', 'Lounge bersama', 'comfort', 'weekend')
ON CONFLICT (code) DO NOTHING;

UPDATE public.amenities SET label = 'Dapur / pantry bersama' WHERE code = 'pantry';

-- ─── 3. front-office booking ────────────────────────────────────────────────
--
-- The signature changes (three new arguments), so the old function is dropped
-- rather than overloaded: two functions with the same name and different
-- rules is how one of them ends up unused and wrong.
--
-- Price, when the caller does not pass one, follows the booking's length:
--   hourly  -> rate × hours × seats   (hours may be fractional: 90 min = 1.5)
--   daily   -> rate × days × seats    (a part day counts as a day)
--   monthly / lease -> rate × seats   (a contract's total is negotiated and
--                                       passed in; unchanged from before)
--
-- p_expires_hours NULL means the hold does not lapse on its own: a booking
-- taken at the front desk is held until someone cancels it, not until a
-- timer nobody sees runs out.

DROP FUNCTION public.create_unit_reservation_if_available(uuid, uuid, timestamptz, timestamptz, integer, numeric, integer);

CREATE FUNCTION public.create_unit_reservation_if_available(
  p_unit_id        uuid,
  p_user_id        uuid,
  p_starts_at      timestamptz,
  p_ends_at        timestamptz,
  p_seats          integer DEFAULT 1,
  p_total_price    numeric DEFAULT NULL,
  p_expires_hours  integer DEFAULT 24,
  p_tenant_name    text    DEFAULT NULL,
  p_tenant_contact text    DEFAULT NULL,
  p_notes          text    DEFAULT NULL
)
 RETURNS unit_reservations
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_unit      lettable_units%ROWTYPE;
  v_res       unit_reservations;
  v_hex       text;
  v_taken     integer;
  v_units     numeric;
  v_total     numeric;
BEGIN
  IF p_ends_at <= p_starts_at THEN
    RAISE EXCEPTION 'invalid_period' USING ERRCODE = 'P0001';
  END IF;
  IF p_seats IS NULL OR p_seats < 1 THEN
    RAISE EXCEPTION 'invalid_seats' USING ERRCODE = 'P0001';
  END IF;
  -- Somebody has to hold it: an account, or a name. The table's CHECK says
  -- the same; saying it here gives the caller a name instead of a violation.
  IF p_user_id IS NULL AND nullif(btrim(coalesce(p_tenant_name, '')), '') IS NULL THEN
    RAISE EXCEPTION 'holder_required' USING ERRCODE = 'P0001';
  END IF;

  v_hex := replace(p_unit_id::text, '-', '');
  PERFORM pg_advisory_xact_lock(
    ('x' || left(v_hex,  8))::bit(32)::int,
    ('x' || right(v_hex, 8))::bit(32)::int
  );

  SELECT * INTO v_unit FROM lettable_units WHERE id = p_unit_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'unit_not_found' USING ERRCODE = 'P0001';
  END IF;

  -- status on lettable_units is lettability, not occupancy: a unit under
  -- maintenance or retired is not on the market at all.
  IF v_unit.status <> 'available' THEN
    RAISE EXCEPTION 'unit_not_lettable' USING ERRCODE = 'P0001';
  END IF;

  IF v_unit.exclusive_use THEN
    IF p_seats <> 1 THEN
      RAISE EXCEPTION 'exclusive_unit_takes_one_seat' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (
      SELECT 1 FROM unit_reservations
       WHERE unit_id = p_unit_id
         AND status IN ('pending', 'confirmed')
         AND tstzrange(starts_at, ends_at) && tstzrange(p_starts_at, p_ends_at)
    ) THEN
      RAISE EXCEPTION 'unit_already_taken' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    SELECT COALESCE(SUM(seats), 0) INTO v_taken
      FROM unit_reservations
     WHERE unit_id = p_unit_id
       AND status IN ('pending', 'confirmed')
       AND tstzrange(starts_at, ends_at) && tstzrange(p_starts_at, p_ends_at);

    IF v_taken + p_seats > v_unit.capacity THEN
      RAISE EXCEPTION 'unit_at_capacity: % of % seats already taken', v_taken, v_unit.capacity
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  -- The caller may pass a total, for a negotiated rate. With none, the unit's
  -- own rate times the length of the booking stands in — and it is recorded
  -- on the row either way, so a later price change cannot rewrite what was
  -- agreed.
  v_units := CASE v_unit.letting_mode
    WHEN 'hourly' THEN EXTRACT(epoch FROM (p_ends_at - p_starts_at)) / 3600.0
    WHEN 'daily'  THEN ceil(EXTRACT(epoch FROM (p_ends_at - p_starts_at)) / 86400.0)
    ELSE 1
  END;
  v_total := COALESCE(p_total_price, round(COALESCE(v_unit.price, 0) * v_units * p_seats));

  INSERT INTO unit_reservations (
    reservation_code, unit_id, user_id, tenant_name, tenant_contact, notes,
    starts_at, ends_at, seats,
    letting_mode, unit_price, total_price, exclusive_use, expires_at
  ) VALUES (
    generate_reservation_code(), p_unit_id, p_user_id,
    nullif(btrim(coalesce(p_tenant_name, '')), ''),
    nullif(btrim(coalesce(p_tenant_contact, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    p_starts_at, p_ends_at, p_seats,
    v_unit.letting_mode, COALESCE(v_unit.price, 0), v_total, v_unit.exclusive_use,
    CASE WHEN p_expires_hours IS NULL THEN NULL
         ELSE now() + (p_expires_hours || ' hours')::interval END
  )
  RETURNING * INTO v_res;

  RETURN v_res;
END;
$function$;

COMMENT ON FUNCTION public.create_unit_reservation_if_available(uuid, uuid, timestamptz, timestamptz, integer, numeric, integer, text, text, text) IS
  'Creates a pending reservation under a per-unit lock: no overlap on an exclusive unit, seats within capacity on a shared one. Holder is an account or a tenant name. Price defaults to rate × length (hours or days) × seats.';

-- Same hardening as every other money-adjacent function (20261123120000):
-- server-side only.
REVOKE ALL ON FUNCTION public.create_unit_reservation_if_available(uuid, uuid, timestamptz, timestamptz, integer, numeric, integer, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_unit_reservation_if_available(uuid, uuid, timestamptz, timestamptz, integer, numeric, integer, text, text, text) TO service_role;
