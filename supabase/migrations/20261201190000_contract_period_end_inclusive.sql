-- ============================================================================
-- Contract months: read a contract's end the way it was written.
--
-- 20261201180000 took the Jakarta date of ends_at as the exclusive end. The
-- register import writes the last day at 23:59:59 (RO10: 16 Nov 2026 00:00 to
-- 15 Jan 2027 23:59:59 WIB — two whole months), so the final month came out a
-- day short and its share prorated: Rp3.557.377 + Rp3.442.623 instead of
-- 2 × Rp3.500.000. Found on production right after the backfill, before any
-- month had been recognised.
--
-- The rule now: an end with any time past midnight includes that day; an end
-- at exactly midnight (how the front desk and tests write it) does not. Both
-- conventions give the same months for the same contract.
--
-- Schedules with nothing recognised yet are rebuilt; none has ledger entries
-- (only recognition posts against a period). A schedule with a recognised
-- month is left alone.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.generate_reservation_periods(p_reservation_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_r        unit_reservations%ROWTYPE;
  v_from     date;
  v_to       date;      -- exclusive
  v_end      timestamp;
  v_n        integer := 0;
  v_k        integer;
  v_start    date;
  v_next     date;
  v_endx     date;
  v_w        numeric;
  v_wsum     numeric := 0;
  v_wrun     numeric := 0;
  v_prev     numeric := 0;
  v_run      numeric;
  v_count    integer := 0;
BEGIN
  SELECT * INTO v_r FROM unit_reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reservation_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_r.letting_mode NOT IN ('monthly', 'lease') THEN
    RAISE EXCEPTION 'not_a_contract' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM reservation_periods WHERE reservation_id = p_reservation_id) THEN
    RETURN 0;
  END IF;

  v_from := (v_r.starts_at AT TIME ZONE 'Asia/Jakarta')::date;
  v_end  := v_r.ends_at AT TIME ZONE 'Asia/Jakarta';
  -- 23:59:59 on the last day includes that day; 00:00 the next day does not.
  v_to   := v_end::date + CASE WHEN v_end::time > time '00:00' THEN 1 ELSE 0 END;
  IF v_to <= v_from THEN
    v_to := v_from + 1;
  END IF;

  LOOP
    v_start := (v_from + (v_n || ' months')::interval)::date;
    EXIT WHEN v_start >= v_to;
    v_next := (v_from + ((v_n + 1) || ' months')::interval)::date;
    v_endx := least(v_next, v_to);
    v_wsum := v_wsum + (v_endx - v_start)::numeric / (v_next - v_start);
    v_n := v_n + 1;
  END LOOP;

  FOR v_k IN 1..v_n LOOP
    v_start := (v_from + ((v_k - 1) || ' months')::interval)::date;
    v_next  := (v_from + (v_k || ' months')::interval)::date;
    v_endx  := least(v_next, v_to);
    v_w     := (v_endx - v_start)::numeric / (v_next - v_start);
    v_wrun  := v_wrun + v_w;
    v_run   := CASE WHEN v_k = v_n THEN round(v_r.total_price)
                    ELSE round(v_r.total_price * v_wrun / v_wsum) END;

    INSERT INTO reservation_periods (reservation_id, period_no, starts_on, ends_on, amount)
    VALUES (p_reservation_id, v_k, v_start, v_endx - 1, v_run - v_prev);
    v_prev  := v_run;
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$function$;

-- Rebuild schedules that nothing has been recognised against yet.
DO $rebuild$
DECLARE v_id uuid;
BEGIN
  FOR v_id IN
    SELECT DISTINCT p.reservation_id FROM reservation_periods p
     WHERE NOT EXISTS (SELECT 1 FROM reservation_periods q
                        WHERE q.reservation_id = p.reservation_id AND q.recognised_at IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM ledger_entries l
                        JOIN reservation_periods q ON q.id = l.reservation_period_id
                        WHERE q.reservation_id = p.reservation_id)
  LOOP
    DELETE FROM reservation_periods WHERE reservation_id = v_id;
    PERFORM generate_reservation_periods(v_id);
  END LOOP;
END
$rebuild$;

REVOKE ALL ON FUNCTION public.generate_reservation_periods(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_reservation_periods(uuid) TO service_role;
