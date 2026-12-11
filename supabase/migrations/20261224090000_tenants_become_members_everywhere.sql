-- ============================================================================
-- Every tenant becomes a site member, at every kind of site (owner, 11 Dec
-- 2026).
--
-- The owner's rule: becoming a member costs nothing; what is paid is a
-- package (memberships) or a room (a contract). So whoever rents a room
-- under a contract belongs to the site — a coworking private office as much
-- as a kos room. 20261217090000 limited the enrolment to residence sites
-- (kos, coliving, apartment); a coworking tenant had to be registered again
-- by hand, and "Tautkan akun" on a register contract left them outside.
--
-- Changed: reservation_makes_member drops its site_type condition. The rest
-- of the rule stands as 20261217090000 describes it — a monthly or lease
-- contract with an account, pending or confirmed; an hourly or daily booking
-- (a meeting room, a desk for a day) still makes no one a member; nothing is
-- removed when a contract ends; an active row is the operator's.
--
-- Both triggers call this function, so the contract RPCs, the register
-- import and linkContractAccount are covered without code changes.
--
-- Backfill: running contracts with an account at non-residence sites. On
-- production today (11 Dec 2026, read-only check) the two running lease
-- contracts at the only site have no account, so it adds nothing; they are
-- enrolled when staff press "Tautkan akun".
-- ============================================================================

CREATE OR REPLACE FUNCTION public.reservation_makes_member(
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
  SELECT u.site_id
    FROM public.lettable_units u
   WHERE u.id = p_unit_id
     AND p_user_id IS NOT NULL
     AND p_letting_mode IN ('monthly', 'lease')
     AND p_status IN ('pending', 'confirmed');
$function$;

COMMENT ON FUNCTION public.reservation_makes_member(uuid, uuid, text, text) IS
  'The site whose member a reservation''s holder becomes, or NULL: a monthly/lease contract with an account, pending or confirmed, at any site. Service-role only.';

REVOKE ALL ON FUNCTION public.reservation_makes_member(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservation_makes_member(uuid, uuid, text, text) TO service_role;

-- ─── backfill: running contracts the old rule skipped ───────────────────────
-- Earliest contract first, so joined_on and the note name the first one.
-- Only adds: a row staff already made (active or not) is theirs.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT public.reservation_makes_member(ur.unit_id, ur.user_id, ur.letting_mode, ur.status) AS s_id,
           ur.user_id,
           (ur.starts_at AT TIME ZONE 'Asia/Jakarta')::date AS starts_on,
           'Otomatis dari kontrak ' || ur.reservation_code AS code
      FROM public.unit_reservations ur
     WHERE ur.ends_at > now()
       AND public.reservation_makes_member(ur.unit_id, ur.user_id, ur.letting_mode, ur.status) IS NOT NULL
     ORDER BY ur.starts_at
  LOOP
    INSERT INTO public.site_members (site_id, user_id, status, joined_on, notes)
    VALUES (r.s_id, r.user_id, 'active',
            LEAST(r.starts_on, (now() AT TIME ZONE 'Asia/Jakarta')::date), r.code)
    ON CONFLICT (site_id, user_id) DO NOTHING;
  END LOOP;
END;
$$;
