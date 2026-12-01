-- ============================================================================
-- Members-only units and amenities.
--
-- The owner's rule (1 Dec 2026): renting a private office and using a hot
-- desk are for members, who register first (a membership at the site). Every
-- other unit, and every site amenity, carries a "members only" checkbox that
-- only superstaff and above may change (site permission site.member_rules,
-- src/lib/auth/site-permissions.ts).
--
--   lettable_units.members_only        the checkbox
--   lettable_units.requires_membership GENERATED: the checkbox, or a type the
--                                      rule names (private_room, hot_desk).
--                                      Generated so the type rule cannot be
--                                      switched off by editing a row.
--   site_amenities.members_only        the checkbox for a building's
--                                      amenities (a lounge, a kitchen). Shown,
--                                      not enforced: nothing books an amenity.
--
-- Enforced where a booking is made, create_unit_reservation_if_available:
-- a unit that requires membership needs p_membership_id, and the membership
-- must be at the unit's site, active, and cover the booking's dates. The
-- holder defaults to the member. Its parameter list changes, so DROP and
-- CREATE (§19.2), with the grants restated.
--
-- Rows written outside that function — the register import, an event's room
-- hold — are not checked here. Existing private-office contracts (RO6, RO10)
-- predate the rule and are left as they are.
-- ============================================================================

ALTER TABLE public.lettable_units
  ADD COLUMN members_only boolean NOT NULL DEFAULT false;
ALTER TABLE public.lettable_units
  ADD COLUMN requires_membership boolean
  GENERATED ALWAYS AS (members_only OR unit_type IN ('private_room', 'hot_desk')) STORED;

COMMENT ON COLUMN public.lettable_units.members_only IS
  'Set by superstaff and above (site.member_rules): only members may book this unit.';
COMMENT ON COLUMN public.lettable_units.requires_membership IS
  'members_only, or a type that is always for members (private_room, hot_desk). Enforced by create_unit_reservation_if_available.';

ALTER TABLE public.site_amenities
  ADD COLUMN members_only boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.site_amenities.members_only IS
  'Shown as members-only on the site. Set by superstaff and above (site.member_rules).';

DROP FUNCTION public.create_unit_reservation_if_available(uuid, uuid, timestamptz, timestamptz, integer, numeric, integer, text, text, text);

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
  p_notes          text    DEFAULT NULL,
  p_membership_id  uuid    DEFAULT NULL
)
 RETURNS unit_reservations
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_unit      lettable_units%ROWTYPE;
  v_m         memberships%ROWTYPE;
  v_res       unit_reservations;
  v_hex       text;
  v_taken     integer;
  v_units     numeric;
  v_total     numeric;
  v_user      uuid := p_user_id;
  v_name      text := nullif(btrim(coalesce(p_tenant_name, '')), '');
  v_contact   text := nullif(btrim(coalesce(p_tenant_contact, '')), '');
BEGIN
  IF p_ends_at <= p_starts_at THEN
    RAISE EXCEPTION 'invalid_period' USING ERRCODE = 'P0001';
  END IF;
  IF p_seats IS NULL OR p_seats < 1 THEN
    RAISE EXCEPTION 'invalid_seats' USING ERRCODE = 'P0001';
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

  IF v_unit.status <> 'available' THEN
    RAISE EXCEPTION 'unit_not_lettable' USING ERRCODE = 'P0001';
  END IF;

  -- Members only: a membership at this site, active, covering the booking.
  IF p_membership_id IS NOT NULL THEN
    SELECT * INTO v_m FROM memberships WHERE id = p_membership_id;
    IF NOT FOUND
       OR v_m.site_id <> v_unit.site_id
       OR v_m.status <> 'active'
       OR v_m.starts_on > (p_starts_at AT TIME ZONE 'Asia/Jakarta')::date
       OR v_m.ends_on   < ((p_ends_at - interval '1 second') AT TIME ZONE 'Asia/Jakarta')::date THEN
      RAISE EXCEPTION 'membership_not_valid' USING ERRCODE = 'P0001';
    END IF;
    v_user    := COALESCE(v_user, v_m.user_id);
    v_name    := COALESCE(v_name, nullif(btrim(coalesce(v_m.member_name, '')), ''));
    v_contact := COALESCE(v_contact, v_m.member_contact);
  ELSIF v_unit.requires_membership THEN
    RAISE EXCEPTION 'members_only' USING ERRCODE = 'P0001';
  END IF;

  IF v_user IS NULL AND v_name IS NULL THEN
    RAISE EXCEPTION 'holder_required' USING ERRCODE = 'P0001';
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

  v_units := CASE v_unit.letting_mode
    WHEN 'hourly' THEN EXTRACT(epoch FROM (p_ends_at - p_starts_at)) / 3600.0
    WHEN 'daily'  THEN ceil(EXTRACT(epoch FROM (p_ends_at - p_starts_at)) / 86400.0)
    ELSE 1
  END;
  v_total := COALESCE(p_total_price, round(COALESCE(v_unit.price, 0) * v_units * p_seats));

  INSERT INTO unit_reservations (
    reservation_code, unit_id, user_id, tenant_name, tenant_contact, notes, membership_id,
    starts_at, ends_at, seats,
    letting_mode, unit_price, total_price, exclusive_use, expires_at
  ) VALUES (
    generate_reservation_code(), p_unit_id, v_user, v_name, v_contact,
    nullif(btrim(coalesce(p_notes, '')), ''), p_membership_id,
    p_starts_at, p_ends_at, p_seats,
    v_unit.letting_mode, COALESCE(v_unit.price, 0), v_total, v_unit.exclusive_use,
    CASE WHEN p_expires_hours IS NULL THEN NULL
         ELSE now() + (p_expires_hours || ' hours')::interval END
  )
  RETURNING * INTO v_res;

  RETURN v_res;
END;
$function$;

COMMENT ON FUNCTION public.create_unit_reservation_if_available(uuid, uuid, timestamptz, timestamptz, integer, numeric, integer, text, text, text, uuid) IS
  'Creates a pending reservation under a per-unit lock. A unit that requires membership needs an active membership at its site covering the dates. Holder is an account, a tenant name, or the member. Price defaults to rate × length × seats.';

REVOKE ALL ON FUNCTION public.create_unit_reservation_if_available(uuid, uuid, timestamptz, timestamptz, integer, numeric, integer, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_unit_reservation_if_available(uuid, uuid, timestamptz, timestamptz, integer, numeric, integer, text, text, text, uuid) TO service_role;
