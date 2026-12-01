-- ============================================================================
-- Paying for a reservation in parts: down payments, partial payments, and the
-- instalments of a monthly contract — and recognising a contract's revenue
-- per month of occupancy.
--
-- The owner decided three things on 1 Dec 2026:
--
--   1. A contract (monthly / lease) earns its value per CONTRACT MONTH of
--      occupancy, the same rule as memberships (20261123120000): money in is a
--      liability; each month that has been served moves its share into
--      revenue_coworking.
--   2. A short booking (hourly / daily) paid only in part when it takes place
--      earns what was paid; the rest stays an open bill until it is paid.
--   3. Instalments already marked paid by the register import but never
--      posted (RO10, Rp7.000.000) are posted now, dated when they were paid.
--
-- This retires the note in 20261121154248 ("deliberately not wired to the
-- ledger yet"): marking an instalment paid now posts the money.
--
-- Shape, one rule for every kind of reservation:
--
--   money in (any amount)   -> cash debit,  unearned_revenue credit
--                              (revenue_coworking credit instead, for the
--                               rest of a short booking paid after it ended —
--                               there is nothing left to defer it to)
--   short booking ends      -> unearned_revenue debit, revenue_coworking credit
--                              for whatever unearned balance it holds
--   contract month served   -> the same, for that month's share, but never
--                              more than has been paid (revenue cannot be
--                              earned on money never received)
--
-- Paid-so-far and the unearned balance are read from the ledger, never stored
-- on the reservation: a stored running total is a second record of the same
-- money, and the two would eventually disagree (the reasoning behind
-- membership_usage, 20261121165205).
-- ============================================================================

-- ─── 1. payment_status 'partial' ────────────────────────────────────────────
--
-- §19.9: DROP then ADD with the whole list; proved by writing a row with it
-- (scripts/test-unit-reservations.js).

ALTER TABLE public.unit_reservations DROP CONSTRAINT unit_reservations_payment_status_check;
ALTER TABLE public.unit_reservations ADD  CONSTRAINT unit_reservations_payment_status_check
  CHECK (payment_status = ANY (ARRAY[
    'unpaid'::text, 'partial'::text, 'pending_verification'::text, 'paid'::text, 'refunded'::text
  ]));

-- ─── 2. the payments ────────────────────────────────────────────────────────
--
-- One row per sum of money received. What the ledger entries point at, and
-- what makes posting the same payment twice impossible rather than merely
-- discouraged (the once-only index below).

CREATE TABLE public.reservation_payments (
  id              uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  reservation_id  uuid NOT NULL REFERENCES public.unit_reservations(id) ON DELETE RESTRICT,
  amount          numeric(12,0) NOT NULL,
  /** The day the money arrived (Jakarta). The ledger entry is dated to it. */
  paid_on         date NOT NULL,
  /** The instalment this settles, when it settles one. */
  instalment_id   uuid REFERENCES public.reservation_instalments(id) ON DELETE RESTRICT,
  notes           text,
  created_by      uuid REFERENCES public.users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reservation_payments_amount_check CHECK (amount > 0),
  -- An instalment is settled once.
  CONSTRAINT reservation_payments_instalment_key UNIQUE (instalment_id)
);

CREATE INDEX idx_reservation_payments_reservation
  ON public.reservation_payments USING btree (reservation_id, paid_on);

COMMENT ON TABLE public.reservation_payments IS
  'Money received against a reservation: a down payment, a part payment, an instalment or the whole. Each row has its ledger entries (reservation_payment_id).';

ALTER TABLE public.reservation_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.reservation_payments FROM anon, authenticated;
GRANT  ALL ON TABLE public.reservation_payments TO service_role;

-- ─── 3. a contract's months ─────────────────────────────────────────────────
--
-- One row per contract month, anchored to the contract start (not the
-- calendar), exactly like membership_periods: the 31st behaves because every
-- start is computed from the anchor. A final part month is weighted by days.

CREATE TABLE public.reservation_periods (
  id              uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  reservation_id  uuid NOT NULL REFERENCES public.unit_reservations(id) ON DELETE CASCADE,
  period_no       integer NOT NULL,
  starts_on       date NOT NULL,
  /** Inclusive, in Jakarta dates. */
  ends_on         date NOT NULL,
  /** This month's share of the contract value, whole rupiah. */
  amount          numeric(12,0) NOT NULL,
  /** Set only by recognise_due_reservation_periods, with its entries. */
  recognised_at   timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reservation_periods_no_key       UNIQUE (reservation_id, period_no),
  CONSTRAINT reservation_periods_order_check  CHECK (ends_on >= starts_on),
  CONSTRAINT reservation_periods_no_check     CHECK (period_no >= 1),
  CONSTRAINT reservation_periods_amount_check CHECK (amount >= 0)
);

CREATE INDEX idx_reservation_periods_due
  ON public.reservation_periods USING btree (ends_on) WHERE (recognised_at IS NULL);

COMMENT ON TABLE public.reservation_periods IS
  'One row per contract month of a monthly / lease reservation, anchored to its start. Revenue is recognised per row, never beyond what has been paid.';

ALTER TABLE public.reservation_periods ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.reservation_periods FROM anon, authenticated;
GRANT  ALL ON TABLE public.reservation_periods TO service_role;

-- ─── 4. the ledger knows which payment and which month ──────────────────────

ALTER TABLE public.ledger_entries
  ADD COLUMN reservation_payment_id uuid REFERENCES public.reservation_payments(id),
  ADD COLUMN reservation_period_id  uuid REFERENCES public.reservation_periods(id);

CREATE INDEX idx_ledger_reservation_payment ON public.ledger_entries USING btree (reservation_payment_id)
  WHERE (reservation_payment_id IS NOT NULL);
CREATE INDEX idx_ledger_reservation_period  ON public.ledger_entries USING btree (reservation_period_id)
  WHERE (reservation_period_id IS NOT NULL);

-- Once-only, now in three keys. The per-reservation index keeps guarding the
-- one-off postings (a short booking's completion, a refund, the payment made
-- before this migration); a payment and a contract month each get their own.
DROP INDEX public.ledger_once_per_reservation;
CREATE UNIQUE INDEX ledger_once_per_reservation
  ON public.ledger_entries USING btree (event_type, reservation_id, account, direction)
  WHERE (reservation_id IS NOT NULL
         AND reservation_payment_id IS NULL
         AND reservation_period_id IS NULL
         AND event_type = ANY (ARRAY[
           'reservation_payment_received'::text,
           'reservation_revenue_earned'::text,
           'reservation_refund_issued'::text
         ]));
CREATE UNIQUE INDEX ledger_once_per_reservation_payment
  ON public.ledger_entries USING btree (event_type, reservation_payment_id, account, direction)
  WHERE (reservation_payment_id IS NOT NULL);
CREATE UNIQUE INDEX ledger_once_per_reservation_period
  ON public.ledger_entries USING btree (event_type, reservation_period_id, account, direction)
  WHERE (reservation_period_id IS NOT NULL);

-- post_ledger_entries carries the two new columns. Signature unchanged, so
-- CREATE OR REPLACE; the balance, minimum-entries and non-zero checks are
-- reproduced in full (20261123120000 §4: a partial body loses behaviour).
CREATE OR REPLACE FUNCTION public.post_ledger_entries(p_entries jsonb)
 RETURNS SETOF ledger_entries
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_debits numeric; v_credits numeric; v_count int;
BEGIN
  v_count := jsonb_array_length(p_entries);
  IF v_count IS NULL OR v_count < 2 THEN
    RAISE EXCEPTION 'ledger_incomplete: a financial event needs at least two entries, got %', COALESCE(v_count,0)
      USING ERRCODE = 'P0001';
  END IF;

  SELECT
    COALESCE(SUM((e->>'amount')::numeric) FILTER (WHERE e->>'direction' = 'debit'),  0),
    COALESCE(SUM((e->>'amount')::numeric) FILTER (WHERE e->>'direction' = 'credit'), 0)
  INTO v_debits, v_credits
  FROM jsonb_array_elements(p_entries) e;

  IF v_debits <> v_credits THEN
    RAISE EXCEPTION 'ledger_unbalanced: debits=% credits=% (difference %)',
      v_debits, v_credits, v_debits - v_credits USING ERRCODE = 'P0001';
  END IF;

  IF v_debits = 0 THEN
    RAISE EXCEPTION 'ledger_zero_value: an event that moves no money should not be posted'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  INSERT INTO ledger_entries (
    entry_date, event_type, account, direction, amount,
    booking_id, viewing_id, consultation_id, property_id, user_id, owner_id,
    reservation_id, membership_id, membership_period_id,
    reservation_payment_id, reservation_period_id,
    description, created_by, reversed_by
  )
  SELECT
    COALESCE((e->>'entry_date')::timestamptz, now()),
    e->>'event_type', e->>'account', e->>'direction', (e->>'amount')::numeric,
    (e->>'booking_id')::uuid, (e->>'viewing_id')::uuid, (e->>'consultation_id')::uuid,
    (e->>'property_id')::uuid, (e->>'user_id')::uuid, (e->>'owner_id')::uuid,
    (e->>'reservation_id')::uuid,
    (e->>'membership_id')::uuid, (e->>'membership_period_id')::uuid,
    (e->>'reservation_payment_id')::uuid, (e->>'reservation_period_id')::uuid,
    e->>'description', (e->>'created_by')::uuid, (e->>'reversed_by')::uuid
  FROM jsonb_array_elements(p_entries) e
  RETURNING *;
END;
$function$;

-- ─── 5. what has been paid, and what is still deferred ──────────────────────

CREATE FUNCTION public.reservation_paid_total(p_reservation_id uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE(SUM(amount), 0)
    FROM ledger_entries
   WHERE reservation_id = p_reservation_id
     AND event_type = 'reservation_payment_received'
     AND account = 'cash' AND direction = 'debit';
$function$;

CREATE FUNCTION public.reservation_unearned_balance(p_reservation_id uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE -amount END), 0)
    FROM ledger_entries
   WHERE reservation_id = p_reservation_id
     AND account = 'unearned_revenue';
$function$;

-- ─── 6. a contract's schedule ───────────────────────────────────────────────
--
-- Shares are slices of running totals (round(total × W_k / W)), which
-- telescope: the months sum to the contract value exactly, with no rupiah
-- stranded in unearned_revenue by twelve roundings.

CREATE FUNCTION public.generate_reservation_periods(p_reservation_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_r        unit_reservations%ROWTYPE;
  v_from     date;
  v_to       date;      -- exclusive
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
  v_to   := (v_r.ends_at   AT TIME ZONE 'Asia/Jakarta')::date;
  IF v_to <= v_from THEN
    v_to := v_from + 1;
  END IF;

  -- How many contract months, and their weights: 1 for a whole month, the
  -- fraction of days for a final part month.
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

-- ─── 7. money in ────────────────────────────────────────────────────────────

-- The posting itself, without the checks a person's request needs: used by
-- record_reservation_payment below and by the one-off backfill in §11.
CREATE FUNCTION public.post_reservation_payment(
  p_reservation_id uuid,
  p_amount         numeric,
  p_paid_on        date,
  p_instalment_id  uuid,
  p_notes          text,
  p_actor          uuid
)
 RETURNS reservation_payments
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_r      unit_reservations%ROWTYPE;
  v_p      reservation_payments;
  v_credit text;
  v_when   timestamptz;
  v_paid   numeric;
BEGIN
  SELECT * INTO v_r FROM unit_reservations WHERE id = p_reservation_id FOR UPDATE;

  INSERT INTO reservation_payments (reservation_id, amount, paid_on, instalment_id, notes, created_by)
  VALUES (p_reservation_id, p_amount, p_paid_on, p_instalment_id, nullif(btrim(coalesce(p_notes, '')), ''), p_actor)
  RETURNING * INTO v_p;

  -- A short booking that has already been used has nothing left to defer:
  -- money arriving after the fact is revenue at once.
  v_credit := CASE WHEN v_r.letting_mode IN ('hourly', 'daily') AND v_r.status = 'completed'
                   THEN 'revenue_coworking' ELSE 'unearned_revenue' END;
  -- Dated to the day it arrived (midday Jakarta, clear of either midnight);
  -- today means now.
  v_when := CASE WHEN p_paid_on >= (now() AT TIME ZONE 'Asia/Jakarta')::date THEN now()
                 ELSE (p_paid_on + time '12:00') AT TIME ZONE 'Asia/Jakarta' END;

  PERFORM post_ledger_entries(jsonb_build_array(
    jsonb_build_object(
      'event_type','reservation_payment_received','account','cash','direction','debit',
      'amount', p_amount, 'entry_date', v_when,
      'reservation_id', v_r.id, 'reservation_payment_id', v_p.id, 'user_id', v_r.user_id,
      'created_by', p_actor,
      'description','Reservation ' || v_r.reservation_code || ' payment received'
    ),
    jsonb_build_object(
      'event_type','reservation_payment_received','account', v_credit,'direction','credit',
      'amount', p_amount, 'entry_date', v_when,
      'reservation_id', v_r.id, 'reservation_payment_id', v_p.id, 'user_id', v_r.user_id,
      'created_by', p_actor,
      'description', CASE WHEN v_credit = 'unearned_revenue'
                          THEN 'Reservation ' || v_r.reservation_code || ' not yet used'
                          ELSE 'Coworking revenue, reservation ' || v_r.reservation_code || ' (paid after use)' END
    )
  ));

  IF p_instalment_id IS NOT NULL THEN
    UPDATE reservation_instalments
       SET status = 'paid', paid_at = COALESCE(paid_at, p_paid_on)
     WHERE id = p_instalment_id;
  END IF;

  v_paid := reservation_paid_total(p_reservation_id);
  UPDATE unit_reservations
     SET payment_status = CASE WHEN v_paid >= total_price THEN 'paid' ELSE 'partial' END,
         status         = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END,
         confirmed_at   = COALESCE(confirmed_at, now())
   WHERE id = p_reservation_id;

  RETURN v_p;
END;
$function$;

/**
 * Record money received against a reservation: a down payment, part of the
 * balance, an instalment (p_instalment_id: the amount defaults to it and must
 * match), or the rest. Never more than is still owed.
 */
CREATE FUNCTION public.record_reservation_payment(
  p_reservation_id uuid,
  p_amount         numeric DEFAULT NULL,
  p_paid_on        date    DEFAULT NULL,
  p_actor          uuid    DEFAULT NULL,
  p_instalment_id  uuid    DEFAULT NULL,
  p_notes          text    DEFAULT NULL
)
 RETURNS reservation_payments
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_r       unit_reservations%ROWTYPE;
  v_i       reservation_instalments%ROWTYPE;
  v_owed    numeric;
  v_amount  numeric;
  v_on      date;
BEGIN
  SELECT * INTO v_r FROM unit_reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reservation_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_r.status IN ('cancelled', 'expired') THEN
    RAISE EXCEPTION 'not_payable' USING ERRCODE = 'P0001';
  END IF;
  IF v_r.total_price <= 0 THEN
    RAISE EXCEPTION 'nothing_to_pay' USING ERRCODE = 'P0001';
  END IF;

  v_owed := v_r.total_price - reservation_paid_total(p_reservation_id);
  IF v_owed <= 0 THEN
    RAISE EXCEPTION 'already_paid' USING ERRCODE = 'P0001';
  END IF;

  IF p_instalment_id IS NOT NULL THEN
    SELECT * INTO v_i FROM reservation_instalments
     WHERE id = p_instalment_id AND reservation_id = p_reservation_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'instalment_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF v_i.status <> 'due' THEN
      RAISE EXCEPTION 'instalment_not_due' USING ERRCODE = 'P0001';
    END IF;
    IF p_amount IS NOT NULL AND p_amount <> v_i.amount THEN
      RAISE EXCEPTION 'instalment_amount_mismatch' USING ERRCODE = 'P0001';
    END IF;
    v_amount := v_i.amount;
  ELSE
    v_amount := COALESCE(p_amount, v_owed);
  END IF;

  IF v_amount <= 0 OR v_amount <> round(v_amount) THEN
    RAISE EXCEPTION 'invalid_amount' USING ERRCODE = 'P0001';
  END IF;
  IF v_amount > v_owed THEN
    RAISE EXCEPTION 'overpayment: % owed', v_owed USING ERRCODE = 'P0001';
  END IF;

  v_on := COALESCE(p_paid_on, (now() AT TIME ZONE 'Asia/Jakarta')::date);
  IF v_on > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'paid_in_future' USING ERRCODE = 'P0001';
  END IF;

  IF v_r.letting_mode IN ('monthly', 'lease') THEN
    PERFORM generate_reservation_periods(p_reservation_id);
  END IF;

  RETURN post_reservation_payment(p_reservation_id, v_amount, v_on, p_instalment_id, p_notes, p_actor);
END;
$function$;

-- The whole remaining balance, as before. Same signature, so the existing
-- callers (and tests) keep working; it is now one case of the above.
CREATE OR REPLACE FUNCTION public.settle_unit_reservation_payment(
  p_reservation_id uuid,
  p_actor          uuid DEFAULT NULL
)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
  PERFORM record_reservation_payment(p_reservation_id, NULL, NULL, p_actor, NULL, NULL);
END;
$function$;

-- ─── 8. a short booking is used ─────────────────────────────────────────────
--
-- Releases whatever it holds in unearned_revenue — all of it when fully paid,
-- the down payment when not (the owner's decision 2). Same signature.

CREATE OR REPLACE FUNCTION public.settle_unit_reservation_completion(
  p_reservation_id uuid,
  p_actor          uuid DEFAULT NULL
)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_res unit_reservations%ROWTYPE;
  v_amt numeric;
BEGIN
  SELECT * INTO v_res FROM unit_reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reservation_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_res.status = 'completed' THEN
    RAISE EXCEPTION 'already_completed' USING ERRCODE = 'P0001';
  END IF;
  IF v_res.letting_mode IN ('monthly', 'lease') THEN
    RAISE EXCEPTION 'contract_uses_periods' USING ERRCODE = 'P0001';
  END IF;
  IF v_res.payment_status NOT IN ('paid', 'partial') THEN
    RAISE EXCEPTION 'not_paid' USING ERRCODE = 'P0001';
  END IF;

  v_amt := reservation_unearned_balance(p_reservation_id);

  UPDATE unit_reservations SET status = 'completed' WHERE id = p_reservation_id;

  IF v_amt > 0 THEN
    PERFORM post_ledger_entries(jsonb_build_array(
      jsonb_build_object(
        'event_type','reservation_revenue_earned','account','unearned_revenue','direction','debit',
        'amount', v_amt, 'reservation_id', v_res.id, 'user_id', v_res.user_id,
        'created_by', p_actor,
        'description','Reservation ' || v_res.reservation_code || ' used'
      ),
      jsonb_build_object(
        'event_type','reservation_revenue_earned','account','revenue_coworking','direction','credit',
        'amount', v_amt, 'reservation_id', v_res.id, 'user_id', v_res.user_id,
        'created_by', p_actor,
        'description','Coworking revenue, reservation ' || v_res.reservation_code
      )
    ));
  END IF;
END;
$function$;

-- ─── 9. a contract month is served ──────────────────────────────────────────
--
-- Every ended, unrecognised month, oldest first, for contracts that are still
-- live. A month is recognised only while the reservation's unearned balance
-- covers it: a tenant behind on payment has served months waiting, and they
-- are recognised the night the money arrives. "Ended" is judged in Jakarta.

CREATE FUNCTION public.recognise_due_reservation_periods(p_actor uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_res   record;
  v_p     reservation_periods%ROWTYPE;
  v_bal   numeric;
  v_count integer := 0;
BEGIN
  -- Schedules for contracts that have money against them but no schedule yet.
  FOR v_res IN
    SELECT r.id FROM unit_reservations r
     WHERE r.letting_mode IN ('monthly', 'lease')
       AND r.status IN ('confirmed', 'completed')
       AND r.payment_status IN ('partial', 'paid')
       AND NOT EXISTS (SELECT 1 FROM reservation_periods p WHERE p.reservation_id = r.id)
  LOOP
    PERFORM generate_reservation_periods(v_res.id);
  END LOOP;

  FOR v_res IN
    SELECT DISTINCT r.id, r.reservation_code, r.user_id
      FROM unit_reservations r
      JOIN reservation_periods p ON p.reservation_id = r.id
     WHERE r.status IN ('confirmed', 'completed')
       AND p.recognised_at IS NULL
       AND p.ends_on < v_today
  LOOP
    PERFORM 1 FROM unit_reservations WHERE id = v_res.id FOR UPDATE;
    v_bal := reservation_unearned_balance(v_res.id);

    FOR v_p IN
      SELECT * FROM reservation_periods
       WHERE reservation_id = v_res.id AND recognised_at IS NULL AND ends_on < v_today
       ORDER BY period_no
    LOOP
      EXIT WHEN v_p.amount > v_bal;
      UPDATE reservation_periods SET recognised_at = now() WHERE id = v_p.id;
      IF v_p.amount > 0 THEN
        PERFORM post_ledger_entries(jsonb_build_array(
          jsonb_build_object(
            'event_type','reservation_revenue_earned','account','unearned_revenue','direction','debit',
            'amount', v_p.amount, 'reservation_id', v_res.id, 'reservation_period_id', v_p.id,
            'user_id', v_res.user_id, 'created_by', p_actor,
            'description','Reservation ' || v_res.reservation_code || ' month ' || v_p.period_no || ' served'
          ),
          jsonb_build_object(
            'event_type','reservation_revenue_earned','account','revenue_coworking','direction','credit',
            'amount', v_p.amount, 'reservation_id', v_res.id, 'reservation_period_id', v_p.id,
            'user_id', v_res.user_id, 'created_by', p_actor,
            'description','Coworking revenue, ' || v_res.reservation_code || ' month ' || v_p.period_no
          )
        ));
      END IF;
      v_bal   := v_bal - v_p.amount;
      v_count := v_count + 1;
    END LOOP;

    -- Every month served and recognised: the contract is done.
    UPDATE unit_reservations r
       SET status = 'completed'
     WHERE r.id = v_res.id AND r.status = 'confirmed'
       AND NOT EXISTS (SELECT 1 FROM reservation_periods p
                        WHERE p.reservation_id = r.id AND p.recognised_at IS NULL);
  END LOOP;

  RETURN v_count;
END;
$function$;

-- ─── 10. refunds work from what is still deferred ───────────────────────────
--
-- 20261201150000 refunded against the total. With part payments the base is
-- what the reservation still holds in unearned_revenue: the down payment of an
-- unfinished booking, or the unserved part of a contract. Same signature.

CREATE OR REPLACE FUNCTION public.settle_unit_reservation_cancellation(
  p_reservation_id uuid,
  p_refund_amount  numeric DEFAULT NULL,
  p_actor          uuid    DEFAULT NULL,
  p_reason         text    DEFAULT NULL
)
 RETURNS unit_reservations
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_res     unit_reservations%ROWTYPE;
  v_base    numeric;
  v_refund  numeric;
  v_kept    numeric;
  v_why     text;
  v_entries jsonb;
BEGIN
  SELECT * INTO v_res FROM unit_reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reservation_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_res.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'not_cancellable' USING ERRCODE = 'P0001';
  END IF;
  IF v_res.payment_status NOT IN ('paid', 'partial') THEN
    RAISE EXCEPTION 'not_paid' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM ledger_entries
     WHERE reservation_id = p_reservation_id
       AND event_type = 'reservation_payment_received'
       AND account = 'unearned_revenue' AND direction = 'credit'
  ) THEN
    RAISE EXCEPTION 'paid_without_ledger_entry' USING ERRCODE = 'P0001';
  END IF;

  v_base := reservation_unearned_balance(p_reservation_id);
  IF v_base <= 0 THEN
    RAISE EXCEPTION 'nothing_to_refund' USING ERRCODE = 'P0001';
  END IF;
  v_refund := COALESCE(p_refund_amount, v_base);
  IF v_refund < 0 OR v_refund > v_base THEN
    RAISE EXCEPTION 'invalid_refund' USING ERRCODE = 'P0001';
  END IF;
  v_kept := v_base - v_refund;
  v_why  := nullif(btrim(coalesce(p_reason, '')), '');

  UPDATE unit_reservations
     SET status        = 'cancelled',
         cancelled_at  = now(),
         payment_status = CASE WHEN v_refund > 0 THEN 'refunded' ELSE payment_status END
   WHERE id = p_reservation_id
  RETURNING * INTO v_res;

  v_entries := jsonb_build_array(jsonb_build_object(
    'event_type','reservation_refund_issued','account','unearned_revenue','direction','debit',
    'amount', v_base, 'reservation_id', v_res.id, 'user_id', v_res.user_id,
    'created_by', p_actor,
    'description','Reservation ' || v_res.reservation_code || ' cancelled' || COALESCE(': ' || v_why, '')
  ));
  IF v_refund > 0 THEN
    v_entries := v_entries || jsonb_build_object(
      'event_type','reservation_refund_issued','account','cash','direction','credit',
      'amount', v_refund, 'reservation_id', v_res.id, 'user_id', v_res.user_id,
      'created_by', p_actor,
      'description','Refund, reservation ' || v_res.reservation_code);
  END IF;
  IF v_kept > 0 THEN
    v_entries := v_entries || jsonb_build_object(
      'event_type','reservation_refund_issued','account','revenue_coworking','direction','credit',
      'amount', v_kept, 'reservation_id', v_res.id, 'user_id', v_res.user_id,
      'created_by', p_actor,
      'description','Cancellation fee kept, reservation ' || v_res.reservation_code);
  END IF;

  PERFORM post_ledger_entries(v_entries);
  RETURN v_res;
END;
$function$;

-- ─── 11. backfill: instalments the import marked paid ───────────────────────
--
-- The owner's decision 3. Every instalment with status 'paid' and no payment
-- row, on a reservation with no payment posting at all, is posted now — dated
-- to its paid_at, linked to the instalment. A reservation that already has a
-- payment posting is left alone: whatever posted it knew more than this does.
-- No ids are named; on an empty database this does nothing.

DO $backfill$
DECLARE v_i record;
BEGIN
  FOR v_i IN
    SELECT i.id, i.reservation_id, i.amount, i.paid_at
      FROM reservation_instalments i
      JOIN unit_reservations r ON r.id = i.reservation_id
     WHERE i.status = 'paid'
       AND r.status IN ('pending', 'confirmed', 'completed')
       AND NOT EXISTS (SELECT 1 FROM reservation_payments p WHERE p.instalment_id = i.id)
       AND NOT EXISTS (SELECT 1 FROM ledger_entries l
                        WHERE l.reservation_id = r.id AND l.event_type = 'reservation_payment_received')
     ORDER BY i.reservation_id, i.seq
  LOOP
    IF (SELECT letting_mode FROM unit_reservations WHERE id = v_i.reservation_id) IN ('monthly', 'lease') THEN
      PERFORM generate_reservation_periods(v_i.reservation_id);
    END IF;
    PERFORM post_reservation_payment(
      v_i.reservation_id, v_i.amount, COALESCE(v_i.paid_at, (now() AT TIME ZONE 'Asia/Jakarta')::date),
      v_i.id, 'Dari register impor; dijurnal 1 Des 2026', NULL);
  END LOOP;
END
$backfill$;

-- ─── 12. who may call these ─────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.reservation_paid_total(uuid)                 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reservation_unearned_balance(uuid)           FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_reservation_periods(uuid)           FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.post_reservation_payment(uuid, numeric, date, uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_reservation_payment(uuid, numeric, date, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recognise_due_reservation_periods(uuid)      FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.reservation_paid_total(uuid)                 TO service_role;
GRANT EXECUTE ON FUNCTION public.reservation_unearned_balance(uuid)           TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_reservation_periods(uuid)           TO service_role;
GRANT EXECUTE ON FUNCTION public.post_reservation_payment(uuid, numeric, date, uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_reservation_payment(uuid, numeric, date, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.recognise_due_reservation_periods(uuid)      TO service_role;
