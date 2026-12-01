-- ============================================================================
-- Folios, part two (owner's request, 1 Dec 2026):
--
--   1. Corrections and refunds of a posted folio charge, by reversing entry.
--   2. Memberships charged to a folio.
--   (3. The printable folio statement is application code; nothing here.)
--
-- 1. folio_adjustments — one row per correction or refund, with a reason.
--    correction  part or all of what is still owed is taken off the charge:
--                  Dr revenue_* / Cr accounts_receivable   (folio_charge_adjusted)
--    refund      money already received on the charge is paid back:
--                  Dr revenue_* / Cr cash                  (folio_refund_issued)
--    The revenue account is the charge's own: revenue_sales for a sale,
--    revenue_coworking for a booking, revenue_membership for a membership
--    month. The original entries are never touched (§13, append-only); the
--    reversing entries name the original debit in reversed_by.
--    A charge carries adjusted_amount and refunded_amount; what is owed is
--    amount − paid − adjusted. Only posted charges are adjusted — a pending
--    one (a booking not yet used, a membership month not yet served) is
--    cancelled with its booking or membership instead.
--
-- 2. A membership on a folio is charged per membership month, like a hotel
--    posts each night: charge_membership_to_folio makes one 'pending' charge
--    per membership_periods row (all counted against the credit limit) and
--    activates the membership. post_due_folio_membership_periods (daily
--    cron) posts each month once it has been served:
--      Dr accounts_receivable / Cr revenue_membership   (folio_charge_posted)
--    Its cash-path twin refuses it: settle_membership_period_payment raises
--    on_folio for a period on a folio. Cancelling the membership voids its
--    pending months (trigger). When every month is paid the membership's
--    payment_status becomes 'paid'.
--
-- §19.2: replaced functions keep their signatures. §19.9: CHECKs widened by
-- DROP then ADD. Service-role only (§19.15).
-- ============================================================================

-- ─── 1. charges learn adjustments and membership months ────────────────────

ALTER TABLE public.folio_charges
  ADD COLUMN adjusted_amount numeric(12,0) NOT NULL DEFAULT 0 CHECK (adjusted_amount >= 0),
  ADD COLUMN refunded_amount numeric(12,0) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  ADD COLUMN membership_period_id uuid UNIQUE REFERENCES public.membership_periods(id) ON DELETE RESTRICT;

ALTER TABLE public.folio_charges DROP CONSTRAINT folio_charges_paid_le_amount;
ALTER TABLE public.folio_charges ADD  CONSTRAINT folio_charges_paid_le_amount
  CHECK (paid_amount + adjusted_amount <= amount AND refunded_amount <= paid_amount);

ALTER TABLE public.folio_charges DROP CONSTRAINT folio_charges_one_source;
ALTER TABLE public.folio_charges ADD  CONSTRAINT folio_charges_one_source
  CHECK (num_nonnulls(sale_id, reservation_id, membership_period_id) = 1);

CREATE TABLE public.folio_adjustments (
  id          uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  charge_id   uuid          NOT NULL REFERENCES public.folio_charges(id) ON DELETE RESTRICT,
  kind        text          NOT NULL CHECK (kind IN ('correction', 'refund')),
  amount      numeric(12,0) NOT NULL CHECK (amount > 0),
  reason      text          NOT NULL CHECK (btrim(reason) <> ''),
  created_by  uuid          REFERENCES public.users(id) ON DELETE SET NULL,
  created_at  timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX idx_folio_adjustments_charge ON public.folio_adjustments (charge_id);

ALTER TABLE public.folio_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.folio_adjustments FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.folio_adjustments TO service_role;

-- ─── 2. the ledger ──────────────────────────────────────────────────────────

ALTER TABLE public.ledger_entries
  ADD COLUMN folio_adjustment_id uuid REFERENCES public.folio_adjustments(id);
CREATE INDEX idx_ledger_folio_adjustment ON public.ledger_entries (folio_adjustment_id) WHERE folio_adjustment_id IS NOT NULL;
CREATE UNIQUE INDEX ledger_once_per_folio_adjustment
  ON public.ledger_entries (event_type, folio_adjustment_id, account, direction) WHERE folio_adjustment_id IS NOT NULL;

ALTER TABLE public.ledger_entries DROP CONSTRAINT ledger_entries_event_type_check;
ALTER TABLE public.ledger_entries ADD  CONSTRAINT ledger_entries_event_type_check
  CHECK (event_type = ANY (ARRAY[
    'booking_payment_received'::text, 'booking_revenue_earned'::text, 'booking_refund_issued'::text,
    'consultation_payment_received'::text, 'consultation_revenue_earned'::text,
    'viewing_deposit_received'::text, 'viewing_deposit_refunded'::text, 'viewing_deposit_forfeited'::text,
    'viewing_deposit_converted_to_credit'::text,
    'security_deposit_received'::text, 'security_deposit_refunded'::text, 'security_deposit_claimed'::text,
    'credit_issued'::text, 'credit_redeemed'::text, 'credit_expired'::text, 'credit_refunded'::text,
    'owner_payout_due'::text, 'owner_payout_paid'::text,
    'placement_commission_earned'::text, 'placement_commission_received'::text,
    'cleaning_fee_received'::text, 'operating_expense_paid'::text, 'equity_drawing_paid'::text,
    'reservation_payment_received'::text, 'reservation_revenue_earned'::text, 'reservation_refund_issued'::text,
    'membership_payment_received'::text, 'membership_revenue_earned'::text, 'membership_refund_issued'::text,
    'site_sale_payment_received'::text,
    'folio_charge_posted'::text, 'folio_payment_received'::text,
    'folio_charge_adjusted'::text, 'folio_refund_issued'::text
  ]));

-- post_ledger_entries carries folio_adjustment_id. Same signature; checks in full.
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
    reservation_payment_id, reservation_period_id, site_sale_id,
    folio_charge_id, folio_payment_id, folio_adjustment_id,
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
    (e->>'site_sale_id')::uuid,
    (e->>'folio_charge_id')::uuid, (e->>'folio_payment_id')::uuid, (e->>'folio_adjustment_id')::uuid,
    e->>'description', (e->>'created_by')::uuid, (e->>'reversed_by')::uuid
  FROM jsonb_array_elements(p_entries) e
  RETURNING *;
END;
$function$;

-- ─── 3. balance and payment count corrections ──────────────────────────────

CREATE OR REPLACE FUNCTION public.folio_balance(p_site_member_id uuid, p_group_id uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE(SUM(amount - paid_amount - adjusted_amount), 0)
    FROM folio_charges
   WHERE status IN ('pending', 'open')
     AND ((p_site_member_id IS NOT NULL AND site_member_id = p_site_member_id)
       OR (p_group_id IS NOT NULL AND group_id = p_group_id));
$function$;

-- Same signature as 20261202090000; owed and allocation net of corrections,
-- and a membership becomes paid when its last folio month is.
CREATE OR REPLACE FUNCTION public.record_folio_payment(
  p_site_id uuid, p_site_member_id uuid, p_group_id uuid,
  p_amount numeric, p_paid_on date DEFAULT NULL, p_notes text DEFAULT NULL, p_actor uuid DEFAULT NULL
)
 RETURNS folio_payments
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_owed   numeric;
  v_on     date;
  v_p      folio_payments;
  v_left   numeric;
  v_take   numeric;
  v_due    numeric;
  v_when   timestamptz;
  v_mid    uuid;
  c        record;
BEGIN
  PERFORM folio_lock_and_check(p_site_id, p_site_member_id, p_group_id, 0);

  SELECT COALESCE(SUM(amount - paid_amount - adjusted_amount), 0) INTO v_owed
    FROM folio_charges
   WHERE status = 'open'
     AND ((p_site_member_id IS NOT NULL AND site_member_id = p_site_member_id)
       OR (p_group_id IS NOT NULL AND group_id = p_group_id));
  IF v_owed <= 0 THEN
    RAISE EXCEPTION 'nothing_owed' USING ERRCODE = 'P0001';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount) THEN
    RAISE EXCEPTION 'invalid_amount' USING ERRCODE = 'P0001';
  END IF;
  IF p_amount > v_owed THEN
    RAISE EXCEPTION 'overpayment: % owed', v_owed USING ERRCODE = 'P0001';
  END IF;
  v_on := COALESCE(p_paid_on, (now() AT TIME ZONE 'Asia/Jakarta')::date);
  IF v_on > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'paid_in_future' USING ERRCODE = 'P0001';
  END IF;
  v_when := CASE WHEN v_on >= (now() AT TIME ZONE 'Asia/Jakarta')::date THEN now()
                 ELSE (v_on + time '12:00') AT TIME ZONE 'Asia/Jakarta' END;

  INSERT INTO folio_payments (site_id, site_member_id, group_id, amount, paid_on, notes, created_by)
  VALUES (p_site_id, p_site_member_id, p_group_id, p_amount, v_on, nullif(btrim(coalesce(p_notes, '')), ''), p_actor)
  RETURNING * INTO v_p;

  PERFORM post_ledger_entries(jsonb_build_array(
    jsonb_build_object(
      'event_type','folio_payment_received','account','cash','direction','debit',
      'amount', p_amount, 'entry_date', v_when, 'folio_payment_id', v_p.id, 'created_by', p_actor,
      'description','Folio payment'
    ),
    jsonb_build_object(
      'event_type','folio_payment_received','account','accounts_receivable','direction','credit',
      'amount', p_amount, 'entry_date', v_when, 'folio_payment_id', v_p.id, 'created_by', p_actor,
      'description','Folio payment'
    )
  ));

  v_left := p_amount;
  FOR c IN
    SELECT * FROM folio_charges
     WHERE status = 'open'
       AND ((p_site_member_id IS NOT NULL AND site_member_id = p_site_member_id)
         OR (p_group_id IS NOT NULL AND group_id = p_group_id))
     ORDER BY posted_at, created_at, id
     FOR UPDATE
  LOOP
    EXIT WHEN v_left <= 0;
    v_due  := c.amount - c.paid_amount - c.adjusted_amount;
    CONTINUE WHEN v_due <= 0;
    v_take := least(v_left, v_due);
    INSERT INTO folio_allocations (payment_id, charge_id, amount) VALUES (v_p.id, c.id, v_take);
    UPDATE folio_charges
       SET paid_amount = paid_amount + v_take,
           status = CASE WHEN v_take >= v_due THEN 'paid' ELSE 'open' END
     WHERE id = c.id;
    IF v_take >= v_due THEN
      IF c.sale_id IS NOT NULL THEN
        UPDATE site_sales SET status = 'paid', paid_at = now(), paid_by = p_actor WHERE id = c.sale_id AND status = 'charged';
      ELSIF c.reservation_id IS NOT NULL THEN
        UPDATE unit_reservations SET payment_status = 'paid' WHERE id = c.reservation_id;
      ELSE
        SELECT membership_id INTO v_mid FROM membership_periods WHERE id = c.membership_period_id;
        IF NOT EXISTS (
          SELECT 1 FROM folio_charges fc JOIN membership_periods mp ON mp.id = fc.membership_period_id
           WHERE mp.membership_id = v_mid AND fc.status IN ('pending', 'open')
        ) THEN
          UPDATE memberships SET payment_status = 'paid' WHERE id = v_mid;
        END IF;
      END IF;
    ELSIF c.reservation_id IS NOT NULL THEN
      UPDATE unit_reservations SET payment_status = 'partial' WHERE id = c.reservation_id;
    END IF;
    v_left := v_left - v_take;
  END LOOP;

  RETURN v_p;
END;
$function$;

-- ─── 4. corrections and refunds ────────────────────────────────────────────

CREATE FUNCTION public.adjust_folio_charge(
  p_charge_id uuid, p_kind text, p_amount numeric, p_reason text, p_actor uuid DEFAULT NULL
)
 RETURNS folio_adjustments
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_c        folio_charges%ROWTYPE;
  v_a        folio_adjustments;
  v_revenue  text;
  v_original uuid;
  v_label    text;
BEGIN
  SELECT * INTO v_c FROM folio_charges WHERE id = p_charge_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'charge_not_found' USING ERRCODE = 'P0001';
  END IF;
  -- Serialise with payments and charges on the same folio.
  PERFORM folio_lock_and_check(v_c.site_id, v_c.site_member_id, v_c.group_id, 0);

  IF v_c.status NOT IN ('open', 'paid') THEN
    RAISE EXCEPTION 'charge_not_posted' USING ERRCODE = 'P0001';
  END IF;
  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount) THEN
    RAISE EXCEPTION 'invalid_amount' USING ERRCODE = 'P0001';
  END IF;
  IF p_kind = 'correction' THEN
    IF p_amount > v_c.amount - v_c.paid_amount - v_c.adjusted_amount THEN
      RAISE EXCEPTION 'correction_exceeds_owed: %', v_c.amount - v_c.paid_amount - v_c.adjusted_amount USING ERRCODE = 'P0001';
    END IF;
  ELSIF p_kind = 'refund' THEN
    IF p_amount > v_c.paid_amount - v_c.refunded_amount THEN
      RAISE EXCEPTION 'refund_exceeds_paid: %', v_c.paid_amount - v_c.refunded_amount USING ERRCODE = 'P0001';
    END IF;
  ELSE
    RAISE EXCEPTION 'unknown_kind' USING ERRCODE = 'P0001';
  END IF;

  v_revenue := CASE
    WHEN v_c.sale_id IS NOT NULL THEN 'revenue_sales'
    WHEN v_c.reservation_id IS NOT NULL THEN 'revenue_coworking'
    ELSE 'revenue_membership' END;
  SELECT id INTO v_original FROM ledger_entries
   WHERE folio_charge_id = v_c.id AND event_type = 'folio_charge_posted' AND direction = 'debit'
   LIMIT 1;
  v_label := v_c.description || ': ' || btrim(p_reason);

  INSERT INTO folio_adjustments (charge_id, kind, amount, reason, created_by)
  VALUES (v_c.id, p_kind, p_amount, btrim(p_reason), p_actor)
  RETURNING * INTO v_a;

  PERFORM post_ledger_entries(jsonb_build_array(
    jsonb_build_object(
      'event_type', CASE WHEN p_kind = 'correction' THEN 'folio_charge_adjusted' ELSE 'folio_refund_issued' END,
      'account', v_revenue, 'direction', 'debit', 'amount', p_amount,
      'folio_adjustment_id', v_a.id, 'reservation_id', v_c.reservation_id, 'site_sale_id', v_c.sale_id,
      'membership_period_id', v_c.membership_period_id,
      'reversed_by', v_original, 'created_by', p_actor,
      'description', CASE WHEN p_kind = 'correction' THEN 'Correction, ' ELSE 'Refund, ' END || v_label
    ),
    jsonb_build_object(
      'event_type', CASE WHEN p_kind = 'correction' THEN 'folio_charge_adjusted' ELSE 'folio_refund_issued' END,
      'account', CASE WHEN p_kind = 'correction' THEN 'accounts_receivable' ELSE 'cash' END,
      'direction', 'credit', 'amount', p_amount,
      'folio_adjustment_id', v_a.id, 'reservation_id', v_c.reservation_id, 'site_sale_id', v_c.sale_id,
      'membership_period_id', v_c.membership_period_id,
      'reversed_by', v_original, 'created_by', p_actor,
      'description', CASE WHEN p_kind = 'correction' THEN 'Correction, ' ELSE 'Refund, ' END || v_label
    )
  ));

  IF p_kind = 'correction' THEN
    UPDATE folio_charges
       SET adjusted_amount = adjusted_amount + p_amount,
           status = CASE
             WHEN paid_amount + adjusted_amount + p_amount < amount THEN 'open'
             WHEN paid_amount > 0 THEN 'paid'
             ELSE 'void' END
     WHERE id = v_c.id;
    -- A sale corrected to nothing, never paid, is void.
    IF v_c.sale_id IS NOT NULL AND v_c.paid_amount = 0
       AND v_c.adjusted_amount + p_amount >= v_c.amount THEN
      UPDATE site_sales SET status = 'void', voided_at = now(), voided_by = p_actor,
             void_reason = btrim(p_reason)
       WHERE id = v_c.sale_id;
    ELSIF v_c.sale_id IS NOT NULL AND v_c.paid_amount > 0
       AND v_c.paid_amount + v_c.adjusted_amount + p_amount >= v_c.amount THEN
      UPDATE site_sales SET status = 'paid', paid_at = COALESCE(paid_at, now()), paid_by = COALESCE(paid_by, p_actor)
       WHERE id = v_c.sale_id AND status = 'charged';
    END IF;
  ELSE
    UPDATE folio_charges SET refunded_amount = refunded_amount + p_amount WHERE id = v_c.id;
  END IF;

  RETURN v_a;
END;
$function$;

-- ─── 5. memberships on a folio ──────────────────────────────────────────────

CREATE FUNCTION public.charge_membership_to_folio(p_membership_id uuid, p_site_member_id uuid, p_group_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_m     memberships%ROWTYPE;
  v_total numeric;
  v_count integer := 0;
  p       record;
BEGIN
  SELECT * INTO v_m FROM memberships WHERE id = p_membership_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'membership_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_m.status NOT IN ('pending', 'active') OR v_m.payment_status <> 'unpaid' THEN
    RAISE EXCEPTION 'not_chargeable' USING ERRCODE = 'P0001';
  END IF;
  IF v_m.price <= 0 THEN
    RAISE EXCEPTION 'nothing_to_pay' USING ERRCODE = 'P0001';
  END IF;

  PERFORM generate_membership_periods(p_membership_id);
  IF EXISTS (SELECT 1 FROM membership_periods WHERE membership_id = p_membership_id AND paid_at IS NOT NULL) THEN
    RAISE EXCEPTION 'already_partly_paid' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM folio_charges fc JOIN membership_periods mp ON mp.id = fc.membership_period_id
              WHERE mp.membership_id = p_membership_id AND fc.status <> 'void') THEN
    RAISE EXCEPTION 'already_on_folio' USING ERRCODE = 'P0001';
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_total FROM membership_periods WHERE membership_id = p_membership_id;
  PERFORM folio_lock_and_check(v_m.site_id, p_site_member_id, p_group_id, v_total);

  FOR p IN SELECT * FROM membership_periods WHERE membership_id = p_membership_id AND amount > 0 ORDER BY period_no LOOP
    INSERT INTO folio_charges (site_id, site_member_id, group_id, membership_period_id, amount, description, status, created_by)
    VALUES (v_m.site_id, p_site_member_id, p_group_id, p.id, p.amount,
            'Membership ' || v_m.membership_code || ' bulan ' || p.period_no
              || ' (' || to_char(p.starts_on, 'DD-MM-YYYY') || ' s/d ' || to_char(p.ends_on, 'DD-MM-YYYY') || ')',
            'pending', p_actor);
    v_count := v_count + 1;
  END LOOP;

  -- Credit extended: the membership is in force.
  UPDATE memberships SET status = 'active' WHERE id = p_membership_id AND status = 'pending';
  RETURN v_count;
END;
$function$;

/** Post every folio membership month that has been served (cron). */
CREATE FUNCTION public.post_due_folio_membership_periods(p_actor uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_count integer := 0;
  c       record;
BEGIN
  FOR c IN
    SELECT fc.id, fc.amount, mp.id AS period_id, mp.period_no, m.id AS membership_id, m.membership_code, m.user_id
      FROM folio_charges fc
      JOIN membership_periods mp ON mp.id = fc.membership_period_id
      JOIN memberships m ON m.id = mp.membership_id
     WHERE fc.status = 'pending' AND mp.ends_on < v_today AND m.status <> 'cancelled'
     ORDER BY mp.ends_on, mp.period_no
     FOR UPDATE OF fc
  LOOP
    UPDATE folio_charges SET status = 'open', posted_at = now() WHERE id = c.id;
    PERFORM post_ledger_entries(jsonb_build_array(
      jsonb_build_object(
        'event_type','folio_charge_posted','account','accounts_receivable','direction','debit',
        'amount', c.amount, 'folio_charge_id', c.id, 'membership_id', c.membership_id,
        'membership_period_id', c.period_id, 'user_id', c.user_id, 'created_by', p_actor,
        'description','Membership ' || c.membership_code || ' month ' || c.period_no || ' served, charged to folio'
      ),
      jsonb_build_object(
        'event_type','folio_charge_posted','account','revenue_membership','direction','credit',
        'amount', c.amount, 'folio_charge_id', c.id, 'membership_id', c.membership_id,
        'membership_period_id', c.period_id, 'user_id', c.user_id, 'created_by', p_actor,
        'description','Membership revenue, ' || c.membership_code || ' month ' || c.period_no
      )
    ));
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$function$;

-- Cancelling a membership voids its months not yet served.
CREATE FUNCTION public.folio_membership_status_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    UPDATE folio_charges fc SET status = 'void'
      FROM membership_periods mp
     WHERE mp.id = fc.membership_period_id AND mp.membership_id = NEW.id AND fc.status = 'pending';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER memberships_folio_guard
  AFTER UPDATE OF status ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.folio_membership_status_guard();

-- Same signature and body as 20261123120000, plus the folio check: a month
-- on a folio is paid through the folio, never in cash here as well.
CREATE OR REPLACE FUNCTION public.settle_membership_period_payment(p_period_id uuid, p_actor uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_p membership_periods%ROWTYPE;
  v_m memberships%ROWTYPE;
BEGIN
  SELECT * INTO v_p FROM membership_periods WHERE id = p_period_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'period_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM folio_charges WHERE membership_period_id = p_period_id AND status <> 'void') THEN
    RAISE EXCEPTION 'on_folio' USING ERRCODE = 'P0001';
  END IF;
  IF v_p.paid_at IS NOT NULL THEN
    RAISE EXCEPTION 'already_paid' USING ERRCODE = 'P0001';
  END IF;
  IF v_p.amount <= 0 THEN
    RAISE EXCEPTION 'nothing_to_pay' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_m FROM memberships WHERE id = v_p.membership_id;

  UPDATE membership_periods SET paid_at = now() WHERE id = p_period_id;

  PERFORM post_ledger_entries(jsonb_build_array(
    jsonb_build_object(
      'event_type','membership_payment_received','account','cash','direction','debit',
      'amount', v_p.amount,
      'membership_id', v_m.id, 'membership_period_id', v_p.id, 'user_id', v_m.user_id,
      'created_by', p_actor,
      'description', 'Membership ' || v_m.membership_code || ' month ' || v_p.period_no || ' paid'
    ),
    jsonb_build_object(
      'event_type','membership_payment_received','account','unearned_revenue','direction','credit',
      'amount', v_p.amount,
      'membership_id', v_m.id, 'membership_period_id', v_p.id, 'user_id', v_m.user_id,
      'created_by', p_actor,
      'description', 'Membership ' || v_m.membership_code || ' month ' || v_p.period_no || ' not yet served'
    )
  ));
END;
$function$;

-- ─── 6. grants ──────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.adjust_folio_charge(uuid, text, numeric, text, uuid)        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_membership_to_folio(uuid, uuid, uuid, uuid)          FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.post_due_folio_membership_periods(uuid)                     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.folio_membership_status_guard()                             FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_folio_charge(uuid, text, numeric, text, uuid)     TO service_role;
GRANT EXECUTE ON FUNCTION public.charge_membership_to_folio(uuid, uuid, uuid, uuid)       TO service_role;
GRANT EXECUTE ON FUNCTION public.post_due_folio_membership_periods(uuid)                  TO service_role;
