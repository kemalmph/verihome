-- ============================================================================
-- Day Pass: a membership by the day (owner, 11 Dec 2026).
--
-- A walk-in buys a membership for today. Until now a plan was monthly or
-- yearly only, and a one-day membership sold on a monthly plan was prorated
-- by generate_membership_periods to a thirtieth of its price — Rp50.000
-- reached the ledger as Rp1.667. Day passes are expected to be common, so:
--
--   1. period 'daily' on membership_plans and memberships. The price is per
--      day, like monthly is per month.
--   2. generate_membership_periods steps by day for a daily membership: one
--      period per day, each the full price, never prorated (a day cannot be
--      part-served). Monthly and yearly are unchanged.
--   3. A daily membership with hot_desk_included carries one hot-desk day per
--      day it covers, on the existing quota (day_passes_per_month, enforced
--      by membership_pass_guard): the hot-desk booking for that day costs
--      nothing. Set here, by trigger, so every path that writes a membership
--      (desk, member page, group sale) gets the same entitlement, and a
--      changed term moves it with it. The quota is counted per Jakarta month
--      and bookings must fall inside the term (create_unit_reservation_if_
--      available), so a term of N days can never use more than N.
-- ============================================================================

ALTER TABLE public.membership_plans DROP CONSTRAINT membership_plans_period_check;
ALTER TABLE public.membership_plans ADD CONSTRAINT membership_plans_period_check
  CHECK (period = ANY (ARRAY['daily'::text, 'monthly'::text, 'yearly'::text]));

ALTER TABLE public.memberships DROP CONSTRAINT memberships_period_check;
ALTER TABLE public.memberships ADD CONSTRAINT memberships_period_check
  CHECK (period = ANY (ARRAY['daily'::text, 'monthly'::text, 'yearly'::text]));

COMMENT ON COLUMN public.membership_plans.period IS
  'daily (Day Pass), monthly or yearly. price is per this period.';

-- ─── 2. The schedule ─────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.generate_membership_periods(p_membership_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_m         memberships%ROWTYPE;
  v_count     integer := 0;
  v_n         integer;
  v_total     integer;
  v_start     date;
  v_next      date;
  v_end       date;
  v_amount    numeric;
  v_full_days integer;
  v_days      integer;
  v_running   numeric := 0;
  v_prev      numeric := 0;
  v_unit      text;
BEGIN
  SELECT * INTO v_m FROM memberships WHERE id = p_membership_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'membership_not_found' USING ERRCODE = 'P0001';
  END IF;

  -- A daily membership steps by day; the others by month, anchored to the
  -- start (see 20261123120000 for why the anchor).
  v_unit := CASE WHEN v_m.period = 'daily' THEN ' days' ELSE ' months' END;

  v_total := 0;
  LOOP
    EXIT WHEN (v_m.starts_on + (v_total || v_unit)::interval)::date > v_m.ends_on;
    v_total := v_total + 1;
  END LOOP;
  IF v_total = 0 THEN
    RAISE EXCEPTION 'membership_term_too_short' USING ERRCODE = 'P0001';
  END IF;

  FOR v_n IN 1..v_total LOOP
    v_start := (v_m.starts_on + ((v_n - 1) || v_unit)::interval)::date;
    v_next  := (v_m.starts_on + (v_n       || v_unit)::interval)::date;
    v_end   := least(v_next - 1, v_m.ends_on);

    IF v_m.period = 'yearly' THEN
      -- Running totals, so the slices sum to the fee exactly.
      v_running := round(v_m.price * v_n / v_total);
      v_amount  := v_running - v_prev;
      v_prev    := v_running;
    ELSE
      v_amount := round(v_m.price);
    END IF;

    -- A term ending mid-month has not earned that whole month. A day is
    -- always whole, so a daily period is never cut.
    v_full_days := (v_next - v_start);
    v_days      := (v_end - v_start) + 1;
    IF v_days < v_full_days THEN
      v_amount := round(v_amount * v_days / v_full_days);
    END IF;

    INSERT INTO membership_periods (membership_id, period_no, starts_on, ends_on, amount)
    VALUES (p_membership_id, v_n, v_start, v_end, v_amount)
    ON CONFLICT (membership_id, period_no) DO NOTHING;

    IF FOUND THEN v_count := v_count + 1; END IF;
  END LOOP;

  RETURN v_count;
END;
$function$;

-- ─── 3. One hot-desk day per day covered ────────────────────────────────────

CREATE FUNCTION public.membership_day_pass_entitlement()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.period = 'daily' AND NEW.hot_desk_included THEN
    NEW.day_passes_per_month := (NEW.ends_on - NEW.starts_on) + 1;
  END IF;
  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.membership_day_pass_entitlement() IS
  'A daily membership (Day Pass) with hot_desk_included gets one hot-desk day per day of its term, as its day-pass quota.';

CREATE TRIGGER memberships_day_pass_entitlement
  BEFORE INSERT OR UPDATE OF period, hot_desk_included, starts_on, ends_on ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.membership_day_pass_entitlement();
