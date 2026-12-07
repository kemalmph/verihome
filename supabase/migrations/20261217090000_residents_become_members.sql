-- ============================================================================
-- Residents become site members (owner, 7 Dec 2026 — decision C in
-- docs/rencana-panel-member.md, phase 2).
--
-- Someone who rents a home at a site belongs to that site: they get an active
-- site_members row there, without staff having to register them twice. Their
-- /account then shows the site (phase 3).
--
-- What makes someone a member:
--
--   unit_reservations  a contract — letting_mode 'monthly' or 'lease' — with
--                      an account (user_id), status pending or confirmed, on
--                      a unit at a residence site (site_type kos, coliving,
--                      apartment; the same batch as SITE_TYPES[].group in
--                      src/lib/coworking/taxonomy.ts). Pending counts: a
--                      front-office contract is held as pending until someone
--                      cancels it, and the tenant lives there meanwhile.
--   bookings           a marketplace rental — booking_type 'long_term' — that
--                      is confirmed, on a property whose site_id is set. Only
--                      confirmed: a pending marketplace booking is an unpaid
--                      hold that expires on its own in 48 hours, and a
--                      stranger must not become a member by starting a
--                      checkout. Any site type: a property is a home wherever
--                      it sits (20261121131011).
--
-- What does not: an hourly or daily booking (a meeting room, a day pass — a
-- guest is not a member); a short stay or a viewing on the marketplace; a
-- contract with only a typed tenant name (no account to attach); a property
-- with site_id NULL (no site, so no membership — the owner's exception).
--
-- How: AFTER triggers on both tables, not code in each RPC, so every path
-- that writes a contract — create_unit_reservation_if_available, the register
-- import, a future booking flow, an account attached to a contract later —
-- is covered by the same rule. The plan named "the function that creates the
-- reservation"; a trigger is that rule without the gaps.
--
--   * New row, or a row that newly qualifies (account attached, status moved
--     into a counting state): INSERT … ON CONFLICT (site_id, user_id). A new
--     member is active, joined on the contract's first day (today at the
--     latest), with a note naming the contract. An existing row that is
--     inactive becomes active again — a new contract is a new relationship.
--     An existing active row is left exactly as it is (notes, company,
--     joined_on are the operator's).
--   * A row that already qualified and still does (pending → confirmed) does
--     nothing: a member staff set inactive while the contract ran is not
--     reactivated behind them by a status change.
--   * Nothing is removed when a contract ends or is cancelled. Status stays
--     the operator's, as site_members has always said ("status is the
--     operator's, not a date") — owner decision #3.
--
-- added_by stays NULL: neither table records who made the contract, and the
-- note says where the row came from.
--
-- Backfill below: contracts and rentals that qualify and have not ended.
-- Production on 7 Dec 2026 (checked read-only): one site, coworking; two
-- lease contracts, both without an account; no property linked to a site —
-- so the backfill adds nothing there today.
--
-- The trigger functions are SECURITY DEFINER with a fixed search_path: a
-- contract written by any role must enroll its tenant, and site_members is
-- service-role only. They are trigger functions — nobody calls them — and
-- every EXECUTE grant is revoked all the same (§19.15).
-- ============================================================================

-- ─── the rule, once ─────────────────────────────────────────────────────────

CREATE FUNCTION public.enroll_site_member(
  p_site_id   uuid,
  p_user_id   uuid,
  p_joined_on date,
  p_note      text
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, pg_temp
AS $function$
BEGIN
  INSERT INTO public.site_members (site_id, user_id, status, joined_on, notes)
  VALUES (p_site_id, p_user_id, 'active',
          LEAST(COALESCE(p_joined_on, (now() AT TIME ZONE 'Asia/Jakarta')::date),
                (now() AT TIME ZONE 'Asia/Jakarta')::date),
          p_note)
  ON CONFLICT (site_id, user_id) DO UPDATE
     SET status = 'active'
   WHERE public.site_members.status = 'inactive';
END;
$function$;

COMMENT ON FUNCTION public.enroll_site_member(uuid, uuid, date, text) IS
  'Makes an account an active member of a site: inserts the row, or reactivates an inactive one. An active row is left untouched. Called by the resident triggers; service-role only.';

REVOKE ALL ON FUNCTION public.enroll_site_member(uuid, uuid, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_site_member(uuid, uuid, date, text) TO service_role;

-- Whether a unit reservation makes its holder a member. Kept separate so the
-- trigger can ask it of OLD as well as NEW.
CREATE FUNCTION public.reservation_makes_member(
  p_unit_id      uuid,
  p_user_id      uuid,
  p_letting_mode text,
  p_status       text
)
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path = public, pg_temp
AS $function$
  SELECT s.id
    FROM public.lettable_units u
    JOIN public.sites s ON s.id = u.site_id
   WHERE u.id = p_unit_id
     AND p_user_id IS NOT NULL
     AND p_letting_mode IN ('monthly', 'lease')
     AND p_status IN ('pending', 'confirmed')
     AND s.site_type IN ('kos', 'coliving', 'apartment');
$function$;

COMMENT ON FUNCTION public.reservation_makes_member(uuid, uuid, text, text) IS
  'The site whose member a reservation''s holder becomes, or NULL: a monthly/lease contract with an account, pending or confirmed, at a residence site (kos, coliving, apartment). Service-role only.';

REVOKE ALL ON FUNCTION public.reservation_makes_member(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservation_makes_member(uuid, uuid, text, text) TO service_role;

-- ─── unit_reservations ──────────────────────────────────────────────────────

CREATE FUNCTION public.unit_reservations_enroll_resident()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, pg_temp
AS $function$
DECLARE
  v_site uuid;
BEGIN
  v_site := public.reservation_makes_member(NEW.unit_id, NEW.user_id, NEW.letting_mode, NEW.status);
  IF v_site IS NULL THEN
    RETURN NULL;
  END IF;

  -- Already counted for this person at this site: nothing new happened.
  IF TG_OP = 'UPDATE'
     AND OLD.user_id IS NOT DISTINCT FROM NEW.user_id
     AND public.reservation_makes_member(OLD.unit_id, OLD.user_id, OLD.letting_mode, OLD.status)
         IS NOT DISTINCT FROM v_site THEN
    RETURN NULL;
  END IF;

  PERFORM public.enroll_site_member(
    v_site, NEW.user_id,
    (NEW.starts_at AT TIME ZONE 'Asia/Jakarta')::date,
    'Otomatis dari kontrak ' || NEW.reservation_code
  );
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.unit_reservations_enroll_resident() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER unit_reservations_enroll_resident
  AFTER INSERT OR UPDATE OF status, user_id, unit_id ON public.unit_reservations
  FOR EACH ROW EXECUTE FUNCTION public.unit_reservations_enroll_resident();

-- ─── bookings (marketplace) ─────────────────────────────────────────────────

CREATE FUNCTION public.bookings_enroll_resident()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, pg_temp
AS $function$
DECLARE
  v_site uuid;
BEGIN
  IF NEW.status <> 'confirmed' OR NEW.booking_type <> 'long_term' THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.status = 'confirmed' AND OLD.booking_type = 'long_term'
     AND OLD.user_id = NEW.user_id AND OLD.property_id = NEW.property_id THEN
    RETURN NULL;
  END IF;

  SELECT site_id INTO v_site FROM public.properties WHERE id = NEW.property_id;
  IF v_site IS NULL THEN
    RETURN NULL;   -- a standalone property: no site, no membership
  END IF;

  PERFORM public.enroll_site_member(
    v_site, NEW.user_id, NEW.check_in_date,
    'Otomatis dari sewa ' || NEW.booking_code
  );
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.bookings_enroll_resident() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER bookings_enroll_resident
  AFTER INSERT OR UPDATE OF status, booking_type, user_id, property_id ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.bookings_enroll_resident();

-- ─── backfill: contracts and rentals still running ──────────────────────────
-- Earliest contract first, so joined_on and the note name the first one.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT s_id, user_id, starts_on, code FROM (
      SELECT public.reservation_makes_member(ur.unit_id, ur.user_id, ur.letting_mode, ur.status) AS s_id,
             ur.user_id, (ur.starts_at AT TIME ZONE 'Asia/Jakarta')::date AS starts_on,
             'Otomatis dari kontrak ' || ur.reservation_code AS code
        FROM public.unit_reservations ur
       WHERE ur.ends_at > now()
      UNION ALL
      SELECT p.site_id, b.user_id, b.check_in_date,
             'Otomatis dari sewa ' || b.booking_code
        FROM public.bookings b
        JOIN public.properties p ON p.id = b.property_id
       WHERE b.status = 'confirmed' AND b.booking_type = 'long_term'
         AND p.site_id IS NOT NULL
         AND b.check_out_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
    ) q
    WHERE s_id IS NOT NULL
    ORDER BY starts_on
  LOOP
    -- Backfill only adds: a row staff already made (active or not) is theirs.
    INSERT INTO public.site_members (site_id, user_id, status, joined_on, notes)
    VALUES (r.s_id, r.user_id, 'active',
            LEAST(r.starts_on, (now() AT TIME ZONE 'Asia/Jakarta')::date), r.code)
    ON CONFLICT (site_id, user_id) DO NOTHING;
  END LOOP;
END;
$$;
