-- ============================================================================
-- "Hot desk termasuk" means the hot desk every day (owner, 11 Dec 2026).
--
-- The owner: a coworking membership "uses the hot desk" — not a number of
-- free days, the member may sit at the hot desk any day of the membership.
-- Every membership the site sells today is a hot-desk membership (there are
-- no private desks yet). But the hot desk is a unit booked by the day at its
-- day rate, and a monthly plan's hot_desk_included changed nothing in that
-- price: a Coworking Bulanan member was charged Rp75.000 a day on top.
--
-- The rule, on the existing quota (day_passes_per_month, enforced per
-- membership month by membership_pass_guard since 20261222090000):
--
--   hot_desk_included, no day-pass number   → the hot desk every day:
--                                             daily/weekly: the term's days
--                                             (20261221090000); monthly and
--                                             yearly: 31 a membership month,
--                                             as many as a month has.
--   hot_desk_included, a day-pass number    → that number is the cap (the
--                                             Virtual Office plans: "daily
--                                             pass 1×/bulan", Flex 2, Flex 5).
--
-- Applied to a membership when it is written, as before; and to running
-- memberships now (backfill), so members already sold a hot-desk plan get it.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.membership_day_pass_entitlement()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NOT NEW.hot_desk_included THEN
    RETURN NEW;
  END IF;
  IF NEW.period IN ('daily', 'weekly') THEN
    -- One hot-desk day per day of the term.
    NEW.day_passes_per_month := (NEW.ends_on - NEW.starts_on) + 1;
  ELSIF COALESCE(NEW.day_passes_per_month, 0) = 0 THEN
    -- Every day of each membership month; a set number stays the cap.
    NEW.day_passes_per_month := 31;
  END IF;
  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.membership_day_pass_entitlement() IS
  'hot_desk_included = the hot desk every day: daily/weekly get one day per day of the term; monthly/yearly with no day-pass number get 31 per membership month. A day-pass number set on the plan stays the cap.';

REVOKE ALL ON FUNCTION public.membership_day_pass_entitlement() FROM PUBLIC, anon, authenticated;

-- Running memberships sold on a hot-desk plan before this rule.
UPDATE public.memberships
   SET day_passes_per_month = 31
 WHERE hot_desk_included
   AND period IN ('monthly', 'yearly')
   AND day_passes_per_month = 0
   AND status IN ('pending', 'active');
