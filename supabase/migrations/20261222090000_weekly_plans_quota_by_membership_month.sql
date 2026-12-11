-- ============================================================================
-- Weekly plans, and quotas counted by membership month (owner, 11 Dec 2026).
--
-- The owner's plans for walk-ins: Day Pass (a day), Mingguan (a week, hot
-- desk every day of it) and Day Pass 10 (ten hot-desk days to use within one
-- month of membership, then it expires).
--
--   1. period 'weekly'. price is per week; generate_membership_periods steps
--      by seven days (a term ending mid-week is prorated by day, as a term
--      ending mid-month is). A weekly membership with hot_desk_included gets
--      one hot-desk day per day of its term, like a daily one (20261221090000).
--
--   2. The day-pass and meeting-room quotas were counted per CALENDAR month
--      (membership_pass_guard, membership_usage). A Day Pass 10 bought on
--      20 December could then use ten days in December and ten more in
--      January — twenty for one fee. They are now counted per MEMBERSHIP
--      month, the same month the fee is billed and recognised in
--      (generate_membership_periods, anchored to starts_on); for a daily or
--      weekly membership, whose quota is its days, over the whole term.
--      membership_quota_window gives that window; both use it.
--
--      membership_usage(p_membership_id, p_month) keeps its signature:
--      p_month was always a date, and every caller passes a day (today, or
--      the booking's first day) — it now means "the window holding this day".
-- ============================================================================

ALTER TABLE public.membership_plans DROP CONSTRAINT membership_plans_period_check;
ALTER TABLE public.membership_plans ADD CONSTRAINT membership_plans_period_check
  CHECK (period = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text, 'yearly'::text]));

ALTER TABLE public.memberships DROP CONSTRAINT memberships_period_check;
ALTER TABLE public.memberships ADD CONSTRAINT memberships_period_check
  CHECK (period = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text, 'yearly'::text]));

COMMENT ON COLUMN public.membership_plans.period IS
  'daily (Day Pass), weekly, monthly or yearly. price is per this period.';

-- ─── 1. The schedule ─────────────────────────────────────────────────────────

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
  v_step      interval;
BEGIN
  SELECT * INTO v_m FROM memberships WHERE id = p_membership_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'membership_not_found' USING ERRCODE = 'P0001';
  END IF;

  -- Every start is the anchor plus n steps (see 20261123120000 for why).
  -- interval '1 month' * n is n whole months, so the 31st still behaves.
  v_step := CASE v_m.period
              WHEN 'daily'  THEN interval '1 day'
              WHEN 'weekly' THEN interval '7 days'
              ELSE interval '1 month'
            END;

  v_total := 0;
  LOOP
    EXIT WHEN (v_m.starts_on + v_step * v_total)::date > v_m.ends_on;
    v_total := v_total + 1;
  END LOOP;
  IF v_total = 0 THEN
    RAISE EXCEPTION 'membership_term_too_short' USING ERRCODE = 'P0001';
  END IF;

  FOR v_n IN 1..v_total LOOP
    v_start := (v_m.starts_on + v_step * (v_n - 1))::date;
    v_next  := (v_m.starts_on + v_step * v_n)::date;
    v_end   := least(v_next - 1, v_m.ends_on);

    IF v_m.period = 'yearly' THEN
      -- Running totals, so the slices sum to the fee exactly.
      v_running := round(v_m.price * v_n / v_total);
      v_amount  := v_running - v_prev;
      v_prev    := v_running;
    ELSE
      v_amount := round(v_m.price);
    END IF;

    -- A term ending part-way through a period has not earned all of it.
    -- A day is always whole, so a daily period is never cut.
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

-- ─── Hot desk every day of a daily or weekly term ───────────────────────────

CREATE OR REPLACE FUNCTION public.membership_day_pass_entitlement()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.period IN ('daily', 'weekly') AND NEW.hot_desk_included THEN
    NEW.day_passes_per_month := (NEW.ends_on - NEW.starts_on) + 1;
  END IF;
  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.membership_day_pass_entitlement() IS
  'A daily (Day Pass) or weekly membership with hot_desk_included gets one hot-desk day per day of its term, as its day-pass quota.';

-- ─── 2. The quota window ─────────────────────────────────────────────────────

CREATE FUNCTION public.membership_quota_window(p_membership_id uuid, p_day date)
 RETURNS TABLE(from_ts timestamptz, to_ts timestamptz)
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
  v_m  memberships%ROWTYPE;
  v_k  integer := 0;
BEGIN
  SELECT * INTO v_m FROM memberships WHERE id = p_membership_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_m.period IN ('daily', 'weekly') THEN
    -- The quota is the term's days: count over the whole term.
    from_ts := v_m.starts_on::timestamp AT TIME ZONE 'Asia/Jakarta';
    to_ts   := (v_m.ends_on + 1)::timestamp AT TIME ZONE 'Asia/Jakarta';
    RETURN NEXT;
    RETURN;
  END IF;

  -- The membership month holding p_day, anchored to starts_on like the
  -- billing periods. Before the start, the first month.
  IF p_day > v_m.starts_on THEN
    v_k := (EXTRACT(year FROM age(p_day, v_m.starts_on)) * 12
          + EXTRACT(month FROM age(p_day, v_m.starts_on)))::integer;
    -- age() can land one short of the anchor arithmetic at month ends.
    WHILE (v_m.starts_on + interval '1 month' * (v_k + 1))::date <= p_day LOOP
      v_k := v_k + 1;
    END LOOP;
    WHILE v_k > 0 AND (v_m.starts_on + interval '1 month' * v_k)::date > p_day LOOP
      v_k := v_k - 1;
    END LOOP;
  END IF;

  from_ts := (v_m.starts_on + interval '1 month' * v_k)::date::timestamp AT TIME ZONE 'Asia/Jakarta';
  to_ts   := (v_m.starts_on + interval '1 month' * (v_k + 1))::date::timestamp AT TIME ZONE 'Asia/Jakarta';
  RETURN NEXT;
END;
$function$;

COMMENT ON FUNCTION public.membership_quota_window(uuid, date) IS
  'The window a membership''s day-pass and meeting-room quotas are counted in for a given day: its membership month (anchored to starts_on), or the whole term for daily and weekly memberships.';

CREATE OR REPLACE FUNCTION public.membership_usage(p_membership_id uuid, p_month date)
 RETURNS TABLE(meeting_room_hours numeric, day_passes integer)
 LANGUAGE sql
 STABLE
AS $function$
  -- p_month: any day; the window is the membership month (or term) holding it.
  WITH bounds AS (
    SELECT from_ts, to_ts FROM public.membership_quota_window(p_membership_id, p_month)
  ),
  used AS (
    SELECT r.letting_mode, r.pass_units
      FROM public.unit_reservations r, bounds b
     WHERE r.membership_id = p_membership_id
       AND r.status IN ('pending', 'confirmed', 'completed')
       AND r.starts_at >= b.from_ts
       AND r.starts_at <  b.to_ts
  )
  SELECT
    COALESCE(SUM(pass_units) FILTER (WHERE letting_mode = 'hourly'), 0)::numeric(10,2),
    COALESCE(SUM(pass_units) FILTER (WHERE letting_mode = 'daily'), 0)::integer
  FROM used;
$function$;

CREATE OR REPLACE FUNCTION public.membership_pass_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_m      memberships%ROWTYPE;
  v_quota  numeric;
  v_used   numeric;
  v_len    numeric;
  v_from   timestamptz;
  v_to     timestamptz;
BEGIN
  IF NEW.pass_units = 0 THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.pass_units = OLD.pass_units THEN
    RETURN NEW;
  END IF;
  IF NEW.membership_id IS NULL THEN
    RAISE EXCEPTION 'pass_needs_membership' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_m FROM memberships WHERE id = NEW.membership_id FOR UPDATE;
  IF NEW.letting_mode = 'daily' THEN
    v_quota := v_m.day_passes_per_month;
    v_len   := ceil(EXTRACT(epoch FROM (NEW.ends_at - NEW.starts_at)) / 86400.0) * NEW.seats;
  ELSIF NEW.letting_mode = 'hourly' THEN
    v_quota := v_m.meeting_room_hours_per_month;
    v_len   := EXTRACT(epoch FROM (NEW.ends_at - NEW.starts_at)) / 3600.0 * NEW.seats;
  ELSE
    RAISE EXCEPTION 'pass_not_for_contracts' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.pass_units > v_len THEN
    RAISE EXCEPTION 'pass_exceeds_booking' USING ERRCODE = 'P0001';
  END IF;

  -- The membership month (or term) the booking starts in.
  SELECT w.from_ts, w.to_ts INTO v_from, v_to
    FROM public.membership_quota_window(NEW.membership_id, (NEW.starts_at AT TIME ZONE 'Asia/Jakarta')::date) w;

  SELECT COALESCE(SUM(pass_units), 0) INTO v_used
    FROM unit_reservations
   WHERE membership_id = NEW.membership_id
     AND letting_mode  = NEW.letting_mode
     AND status IN ('pending', 'confirmed', 'completed')
     AND starts_at >= v_from AND starts_at < v_to
     AND id <> NEW.id;

  IF v_used + NEW.pass_units > v_quota THEN
    RAISE EXCEPTION 'pass_quota_exceeded: % of % used', v_used, v_quota USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;

-- ─── Grants: service role only, as everywhere in the coworking schema ──────
-- membership_day_pass_entitlement (20261221090000) was left with the default
-- PUBLIC grant; closed here with the new function.
REVOKE ALL ON FUNCTION public.membership_day_pass_entitlement()     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.membership_quota_window(uuid, date)   FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.membership_quota_window(uuid, date) TO service_role;
