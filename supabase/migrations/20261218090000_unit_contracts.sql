-- ============================================================================
-- Contracts made in the app (owner, 7 Dec 2026): the site panel's "Kontrak"
-- page. Until now a monthly or lease contract came only from the register
-- import (scripts/import-coworking-register.js); the front office refuses
-- them, and create_unit_reservation_if_available is a booking — it starts a
-- 24-hour hold by default and asks a members-only unit for a membership plan.
--
-- create_unit_contract writes a contract the way the register does, under the
-- same per-unit lock as a booking:
--
--   * dates are whole Jakarta days, the last one included: starts at 00:00 of
--     the first day, ends 23:59:59 of the last (the register's convention,
--     read by generate_reservation_periods since 20261201190000);
--   * unit_price is the agreed rate per month, total_price the contract
--     value; nothing expires it;
--   * status 'pending' (a draft — the unit is already held) or 'confirmed'
--     (signed), confirmed_at set with it;
--   * the instalments (termin), when given, in the same transaction; their
--     sum must be the contract value.
--
-- Members-only units (private office, hot desk, or ticked — 20261201200000):
-- a contract on one needs a tenant who is an ACTIVE MEMBER of the site
-- (site_members), not a membership plan. A private-office contract carries
-- its own facilities and price (RO10: meeting room hours, coffee, mail
-- handling in a single monthly rate); asking for a separate plan would make
-- the tenant pay twice or force a fake one. The booking function keeps its
-- rule for bookings.
--
-- The holder is an account (p_user_id), or a typed name for a tenant who has
-- none yet — linked later from the contract page. The resident trigger
-- (20261217090000) makes the account a member at a residence site.
--
-- Service-role only (§19.15).
-- ============================================================================

CREATE FUNCTION public.create_unit_contract(
  p_unit_id        uuid,
  p_user_id        uuid,
  p_tenant_name    text,
  p_tenant_contact text,
  p_starts_on      date,
  p_ends_on        date,
  p_monthly_rate   numeric,
  p_total_price    numeric,
  p_contract_ref   text    DEFAULT NULL,
  p_status         text    DEFAULT 'confirmed',
  p_notes          text    DEFAULT NULL,
  p_instalments    jsonb   DEFAULT '[]'::jsonb
)
 RETURNS unit_reservations
 LANGUAGE plpgsql
 SET search_path = public, pg_temp
AS $function$
DECLARE
  v_unit     lettable_units%ROWTYPE;
  v_res      unit_reservations;
  v_hex      text;
  v_taken    integer;
  v_from     timestamptz;
  v_to       timestamptz;
  v_name     text := nullif(btrim(coalesce(p_tenant_name, '')), '');
  v_ref      text := nullif(btrim(coalesce(p_contract_ref, '')), '');
  v_sum      numeric := 0;
  v_i        jsonb;
  v_seq      integer := 0;
BEGIN
  IF p_starts_on IS NULL OR p_ends_on IS NULL OR p_ends_on < p_starts_on THEN
    RAISE EXCEPTION 'invalid_period' USING ERRCODE = 'P0001';
  END IF;
  IF p_monthly_rate IS NULL OR p_monthly_rate < 0 OR p_total_price IS NULL OR p_total_price < 0 THEN
    RAISE EXCEPTION 'invalid_price' USING ERRCODE = 'P0001';
  END IF;
  IF p_status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = 'P0001';
  END IF;
  IF p_user_id IS NULL AND v_name IS NULL THEN
    RAISE EXCEPTION 'holder_required' USING ERRCODE = 'P0001';
  END IF;

  v_from := (p_starts_on::timestamp) AT TIME ZONE 'Asia/Jakarta';
  v_to   := (p_ends_on::timestamp + time '23:59:59') AT TIME ZONE 'Asia/Jakarta';

  v_hex := replace(p_unit_id::text, '-', '');
  PERFORM pg_advisory_xact_lock(
    ('x' || left(v_hex,  8))::bit(32)::int,
    ('x' || right(v_hex, 8))::bit(32)::int
  );

  SELECT * INTO v_unit FROM lettable_units WHERE id = p_unit_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'unit_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_unit.letting_mode NOT IN ('monthly', 'lease') THEN
    RAISE EXCEPTION 'not_a_contract_unit' USING ERRCODE = 'P0001';
  END IF;
  IF v_unit.status <> 'available' THEN
    RAISE EXCEPTION 'unit_not_lettable' USING ERRCODE = 'P0001';
  END IF;

  IF v_unit.requires_membership AND NOT EXISTS (
    SELECT 1 FROM site_members
     WHERE site_id = v_unit.site_id AND user_id = p_user_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'members_only' USING ERRCODE = 'P0001';
  END IF;

  IF v_unit.exclusive_use THEN
    IF EXISTS (
      SELECT 1 FROM unit_reservations
       WHERE unit_id = p_unit_id
         AND status IN ('pending', 'confirmed')
         AND tstzrange(starts_at, ends_at) && tstzrange(v_from, v_to)
    ) THEN
      RAISE EXCEPTION 'unit_already_taken' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    SELECT COALESCE(SUM(seats), 0) INTO v_taken
      FROM unit_reservations
     WHERE unit_id = p_unit_id
       AND status IN ('pending', 'confirmed')
       AND tstzrange(starts_at, ends_at) && tstzrange(v_from, v_to);
    IF v_taken + 1 > v_unit.capacity THEN
      RAISE EXCEPTION 'unit_at_capacity: % of % seats already taken', v_taken, v_unit.capacity
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF v_ref IS NOT NULL AND EXISTS (SELECT 1 FROM unit_reservations WHERE contract_ref = v_ref) THEN
    RAISE EXCEPTION 'contract_ref_taken' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO unit_reservations (
    reservation_code, unit_id, user_id, tenant_name, tenant_contact, contract_ref, notes,
    starts_at, ends_at, seats, letting_mode, unit_price, total_price, exclusive_use,
    status, confirmed_at, expires_at
  ) VALUES (
    generate_reservation_code(), p_unit_id, p_user_id, v_name,
    nullif(btrim(coalesce(p_tenant_contact, '')), ''), v_ref,
    nullif(btrim(coalesce(p_notes, '')), ''),
    v_from, v_to, 1, v_unit.letting_mode, round(p_monthly_rate), round(p_total_price), v_unit.exclusive_use,
    p_status, CASE WHEN p_status = 'confirmed' THEN now() END, NULL
  )
  RETURNING * INTO v_res;

  FOR v_i IN SELECT * FROM jsonb_array_elements(coalesce(p_instalments, '[]'::jsonb)) LOOP
    v_seq := v_seq + 1;
    IF (v_i->>'due_date') IS NULL OR (v_i->>'amount') IS NULL OR (v_i->>'amount')::numeric <= 0 THEN
      RAISE EXCEPTION 'invalid_instalment' USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO reservation_instalments (reservation_id, seq, due_date, amount)
    VALUES (v_res.id, v_seq, (v_i->>'due_date')::date, round((v_i->>'amount')::numeric));
    v_sum := v_sum + round((v_i->>'amount')::numeric);
  END LOOP;
  IF v_seq > 0 AND v_sum <> round(p_total_price) THEN
    RAISE EXCEPTION 'instalments_total_mismatch: % vs %', v_sum, round(p_total_price) USING ERRCODE = 'P0001';
  END IF;

  RETURN v_res;
END;
$function$;

COMMENT ON FUNCTION public.create_unit_contract(uuid, uuid, text, text, date, date, numeric, numeric, text, text, text, jsonb) IS
  'Creates a monthly/lease contract under the per-unit lock: whole Jakarta days (last day included), agreed monthly rate and contract value, draft (pending) or signed (confirmed), optional instalments summing to the value. A members-only unit needs a tenant who is an active member of the site. Service-role only.';

REVOKE ALL ON FUNCTION public.create_unit_contract(uuid, uuid, text, text, date, date, numeric, numeric, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_unit_contract(uuid, uuid, text, text, date, date, numeric, numeric, text, text, text, jsonb) TO service_role;
