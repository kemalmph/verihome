-- ============================================================================
-- Member folios — the guest ledger (owner's decision, 1 Dec 2026).
--
-- A member, or the company group they belong to, can take goods, services
-- and bookings now and pay later, as a hotel guest charges to the room. The
-- folio is the running account: charges in, payments out, one balance.
--
-- The owner's choices:
--   * Booked as a hotel books it: a charge is a receivable and revenue when
--     the thing is delivered; a payment reduces the receivable.
--   * Goods and services, and front-office bookings, go on the folio.
--     Memberships do not (they keep their own payment and monthly
--     recognition, §13).
--   * A folio belongs to a site member, or to a member group (the company).
--   * An optional credit limit per member and per group.
--
-- When each charge reaches the ledger:
--   * A walk-in sale: at once — the goods have been handed over.
--       Dr accounts_receivable / Cr revenue_sales      (folio_charge_posted)
--     The sale's status becomes 'charged'.
--   * A booking: when it has been used, by the same completion step that
--     releases a paid booking (settle_unit_reservation_completion, cron):
--       Dr accounts_receivable / Cr revenue_coworking  (folio_charge_posted)
--     Until then the charge is 'pending': shown on the folio and counted
--     against the credit limit, but nothing is owed yet and nothing posted —
--     a hotel posts the room night when it is spent, not when it is booked.
--     Cancelling the booking voids a pending charge (trigger below).
--   * A payment: Dr cash / Cr accounts_receivable (folio_payment_received),
--     allocated to posted charges oldest first; a fully paid sale becomes
--     'paid', a fully paid booking's payment_status 'paid'.
--
-- A booking on a folio is paid through its folio only: record_reservation_
-- payment refuses it (on_folio), and a sale on a folio cannot be settled on
-- its own (settle_site_sale_payment refuses 'charged').
--
-- New account accounts_receivable (an asset: money members owe Cosystem),
-- two event types, ledger columns folio_charge_id and folio_payment_id with
-- once-only indexes.
--
-- §19.9: CHECKs widened by DROP then ADD with the whole list.
-- §19.2: every replaced function keeps its signature (CREATE OR REPLACE).
-- Service-role only: RLS on, no policies, every grant revoked (§19.15).
-- ============================================================================

-- ─── 1. credit limits ───────────────────────────────────────────────────────

ALTER TABLE public.site_members
  ADD COLUMN credit_limit numeric(12,0) CHECK (credit_limit IS NULL OR credit_limit >= 0);
ALTER TABLE public.site_member_groups
  ADD COLUMN credit_limit numeric(12,0) CHECK (credit_limit IS NULL OR credit_limit >= 0);
COMMENT ON COLUMN public.site_members.credit_limit IS
  'Most this member may owe on their folio (pending + open charges). Null: no limit.';

-- ─── 2. charges, payments, allocations ─────────────────────────────────────

CREATE TABLE public.folio_charges (
  id              uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id         uuid          NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  -- Whose folio: a member, or a group (the company). Exactly one.
  site_member_id  uuid,
  group_id        uuid,
  -- What was charged: a walk-in sale, or a booking. Exactly one, once.
  sale_id         uuid          UNIQUE REFERENCES public.site_sales(id) ON DELETE RESTRICT,
  reservation_id  uuid          UNIQUE REFERENCES public.unit_reservations(id) ON DELETE RESTRICT,
  amount          numeric(12,0) NOT NULL CHECK (amount > 0),
  paid_amount     numeric(12,0) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  description     text          NOT NULL,
  -- pending: a booking not yet used (nothing posted); open: posted, owed;
  -- paid: fully allocated; void: a pending booking that was cancelled.
  status          text          NOT NULL DEFAULT 'open'
                  CHECK (status IN ('pending', 'open', 'paid', 'void')),
  posted_at       timestamptz,
  created_by      uuid          REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT folio_charges_member_fkey
    FOREIGN KEY (site_member_id, site_id) REFERENCES public.site_members (id, site_id),
  CONSTRAINT folio_charges_group_fkey
    FOREIGN KEY (group_id, site_id) REFERENCES public.site_member_groups (id, site_id),
  CONSTRAINT folio_charges_one_holder CHECK ((site_member_id IS NULL) <> (group_id IS NULL)),
  CONSTRAINT folio_charges_one_source CHECK ((sale_id IS NULL) <> (reservation_id IS NULL)),
  CONSTRAINT folio_charges_paid_le_amount CHECK (paid_amount <= amount),
  CONSTRAINT folio_charges_posted_check
    CHECK ((status IN ('open', 'paid')) = (posted_at IS NOT NULL) OR status = 'void')
);

CREATE INDEX idx_folio_charges_member ON public.folio_charges (site_member_id, created_at) WHERE site_member_id IS NOT NULL;
CREATE INDEX idx_folio_charges_group  ON public.folio_charges (group_id, created_at)       WHERE group_id IS NOT NULL;

COMMENT ON TABLE public.folio_charges IS
  'A charge on a member''s or a group''s folio: a walk-in sale (posted at once) or a booking (posted when used). Service-role only.';

CREATE TABLE public.folio_payments (
  id              uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id         uuid          NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  site_member_id  uuid,
  group_id        uuid,
  amount          numeric(12,0) NOT NULL CHECK (amount > 0),
  paid_on         date          NOT NULL,
  notes           text,
  created_by      uuid          REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT folio_payments_member_fkey
    FOREIGN KEY (site_member_id, site_id) REFERENCES public.site_members (id, site_id),
  CONSTRAINT folio_payments_group_fkey
    FOREIGN KEY (group_id, site_id) REFERENCES public.site_member_groups (id, site_id),
  CONSTRAINT folio_payments_one_holder CHECK ((site_member_id IS NULL) <> (group_id IS NULL))
);

CREATE TABLE public.folio_allocations (
  payment_id  uuid          NOT NULL REFERENCES public.folio_payments(id) ON DELETE RESTRICT,
  charge_id   uuid          NOT NULL REFERENCES public.folio_charges(id) ON DELETE RESTRICT,
  amount      numeric(12,0) NOT NULL CHECK (amount > 0),
  PRIMARY KEY (payment_id, charge_id)
);

ALTER TABLE public.folio_charges     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folio_payments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folio_allocations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.folio_charges, public.folio_payments, public.folio_allocations FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.folio_charges, public.folio_payments, public.folio_allocations TO service_role;

-- A sale on a folio.
ALTER TABLE public.site_sales DROP CONSTRAINT site_sales_status_check;
ALTER TABLE public.site_sales ADD  CONSTRAINT site_sales_status_check
  CHECK (status IN ('unpaid', 'charged', 'paid', 'void'));

-- ─── 3. the ledger ──────────────────────────────────────────────────────────

ALTER TABLE public.ledger_entries
  ADD COLUMN folio_charge_id  uuid REFERENCES public.folio_charges(id),
  ADD COLUMN folio_payment_id uuid REFERENCES public.folio_payments(id);
CREATE INDEX idx_ledger_folio_charge  ON public.ledger_entries (folio_charge_id)  WHERE folio_charge_id IS NOT NULL;
CREATE INDEX idx_ledger_folio_payment ON public.ledger_entries (folio_payment_id) WHERE folio_payment_id IS NOT NULL;
CREATE UNIQUE INDEX ledger_once_per_folio_charge
  ON public.ledger_entries (event_type, folio_charge_id, account, direction) WHERE folio_charge_id IS NOT NULL;
CREATE UNIQUE INDEX ledger_once_per_folio_payment
  ON public.ledger_entries (event_type, folio_payment_id, account, direction) WHERE folio_payment_id IS NOT NULL;

ALTER TABLE public.ledger_entries DROP CONSTRAINT ledger_entries_account_check;
ALTER TABLE public.ledger_entries ADD  CONSTRAINT ledger_entries_account_check
  CHECK (account = ANY (ARRAY[
    'cash'::text, 'commission_receivable'::text, 'accounts_receivable'::text,
    'owner_payable'::text, 'deposits_held'::text,
    'credits_outstanding'::text, 'unearned_revenue'::text, 'revenue_booking_margin'::text,
    'revenue_consultation'::text, 'revenue_cleaning'::text, 'revenue_commission'::text,
    'revenue_forfeited_deposit'::text, 'revenue_coworking'::text, 'revenue_membership'::text,
    'revenue_sales'::text,
    'expense_operating'::text, 'equity_drawings'::text
  ]));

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
    'folio_charge_posted'::text, 'folio_payment_received'::text
  ]));

-- accounts_receivable is an asset, like commission_receivable.
CREATE OR REPLACE FUNCTION public.ledger_account_kind(p_account text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT CASE
    WHEN p_account IN ('cash','commission_receivable','accounts_receivable') THEN 'asset'
    WHEN p_account IN ('owner_payable','deposits_held','credits_outstanding','unearned_revenue') THEN 'liability'
    WHEN p_account IN ('expense_operating','equity_drawings') THEN 'expense'
    ELSE 'income'
  END;
$function$;

-- post_ledger_entries carries the two new columns. Same signature; the
-- checks are reproduced in full (20261123120000 §4).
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
    folio_charge_id, folio_payment_id,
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
    (e->>'folio_charge_id')::uuid, (e->>'folio_payment_id')::uuid,
    e->>'description', (e->>'created_by')::uuid, (e->>'reversed_by')::uuid
  FROM jsonb_array_elements(p_entries) e
  RETURNING *;
END;
$function$;

-- ─── 4. the folio's balance, and its holder ─────────────────────────────────

/** What the holder owes or has committed: pending and open charges, less what is paid. */
CREATE FUNCTION public.folio_balance(p_site_member_id uuid, p_group_id uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE(SUM(amount - paid_amount), 0)
    FROM folio_charges
   WHERE status IN ('pending', 'open')
     AND ((p_site_member_id IS NOT NULL AND site_member_id = p_site_member_id)
       OR (p_group_id IS NOT NULL AND group_id = p_group_id));
$function$;

/**
 * Lock the holder and check the credit limit for an extra amount. Locking
 * the holder's row serialises charges and payments on one folio, so two
 * charges at once cannot both pass a limit that only one fits under.
 */
CREATE FUNCTION public.folio_lock_and_check(p_site_id uuid, p_site_member_id uuid, p_group_id uuid, p_amount numeric)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_limit  numeric;
  v_status text;
  v_site   uuid;
BEGIN
  IF (p_site_member_id IS NULL) = (p_group_id IS NULL) THEN
    RAISE EXCEPTION 'folio_holder_required' USING ERRCODE = 'P0001';
  END IF;
  IF p_site_member_id IS NOT NULL THEN
    SELECT credit_limit, status, site_id INTO v_limit, v_status, v_site
      FROM site_members WHERE id = p_site_member_id FOR UPDATE;
  ELSE
    SELECT credit_limit, CASE WHEN status = 'archived' THEN 'inactive' ELSE 'active' END, site_id
      INTO v_limit, v_status, v_site
      FROM site_member_groups WHERE id = p_group_id FOR UPDATE;
  END IF;
  IF v_site IS NULL OR v_site <> p_site_id THEN
    RAISE EXCEPTION 'folio_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'folio_inactive' USING ERRCODE = 'P0001';
  END IF;
  IF p_amount > 0 AND v_limit IS NOT NULL
     AND folio_balance(p_site_member_id, p_group_id) + p_amount > v_limit THEN
    RAISE EXCEPTION 'credit_limit: % of % used', folio_balance(p_site_member_id, p_group_id), v_limit
      USING ERRCODE = 'P0001';
  END IF;
END;
$function$;

-- ─── 5. charging ────────────────────────────────────────────────────────────

/** Put an unpaid walk-in sale on a folio and post it: Dr receivable / Cr revenue_sales. */
CREATE FUNCTION public.charge_sale_to_folio(p_sale_id uuid, p_site_member_id uuid, p_group_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS folio_charges
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_s     site_sales%ROWTYPE;
  v_total numeric;
  v_c     folio_charges;
BEGIN
  SELECT * INTO v_s FROM site_sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sale_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_s.status <> 'unpaid' THEN
    RAISE EXCEPTION 'sale_not_chargeable: %', v_s.status USING ERRCODE = 'P0001';
  END IF;
  SELECT COALESCE(round(SUM(qty * sell_price)), 0) INTO v_total FROM site_sale_items WHERE sale_id = p_sale_id;
  IF v_total <= 0 THEN
    RAISE EXCEPTION 'nothing_to_pay' USING ERRCODE = 'P0001';
  END IF;

  PERFORM folio_lock_and_check(v_s.site_id, p_site_member_id, p_group_id, v_total);

  INSERT INTO folio_charges (site_id, site_member_id, group_id, sale_id, amount, description, status, posted_at, created_by)
  VALUES (v_s.site_id, p_site_member_id, p_group_id, v_s.id, v_total, 'Penjualan ' || v_s.sale_code, 'open', now(), p_actor)
  RETURNING * INTO v_c;

  PERFORM post_ledger_entries(jsonb_build_array(
    jsonb_build_object(
      'event_type','folio_charge_posted','account','accounts_receivable','direction','debit',
      'amount', v_total, 'site_sale_id', v_s.id, 'folio_charge_id', v_c.id, 'created_by', p_actor,
      'description','Sale ' || v_s.sale_code || ' charged to folio'
    ),
    jsonb_build_object(
      'event_type','folio_charge_posted','account','revenue_sales','direction','credit',
      'amount', v_total, 'site_sale_id', v_s.id, 'folio_charge_id', v_c.id, 'created_by', p_actor,
      'description','Goods and services, sale ' || v_s.sale_code
    )
  ));

  UPDATE site_sales SET status = 'charged', total = v_total WHERE id = p_sale_id;
  RETURN v_c;
END;
$function$;

/**
 * Put an unpaid front-office booking on a folio. Nothing posts yet: the
 * charge is 'pending' until the booking is used (§ completion below).
 */
CREATE FUNCTION public.charge_reservation_to_folio(p_reservation_id uuid, p_site_member_id uuid, p_group_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS folio_charges
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_r    unit_reservations%ROWTYPE;
  v_site uuid;
  v_c    folio_charges;
BEGIN
  SELECT * INTO v_r FROM unit_reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reservation_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_r.letting_mode NOT IN ('hourly', 'daily') OR v_r.event_id IS NOT NULL THEN
    RAISE EXCEPTION 'not_chargeable' USING ERRCODE = 'P0001';
  END IF;
  IF v_r.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'not_payable' USING ERRCODE = 'P0001';
  END IF;
  IF v_r.total_price <= 0 THEN
    RAISE EXCEPTION 'nothing_to_pay' USING ERRCODE = 'P0001';
  END IF;
  IF reservation_paid_total(p_reservation_id) > 0 THEN
    RAISE EXCEPTION 'already_partly_paid' USING ERRCODE = 'P0001';
  END IF;
  SELECT site_id INTO v_site FROM lettable_units WHERE id = v_r.unit_id;

  PERFORM folio_lock_and_check(v_site, p_site_member_id, p_group_id, v_r.total_price);

  INSERT INTO folio_charges (site_id, site_member_id, group_id, reservation_id, amount, description, status, created_by)
  VALUES (v_site, p_site_member_id, p_group_id, v_r.id, v_r.total_price, 'Booking ' || v_r.reservation_code, 'pending', p_actor)
  RETURNING * INTO v_c;

  -- Charged to an account the business extends credit to: the booking holds.
  UPDATE unit_reservations
     SET status = 'confirmed', confirmed_at = COALESCE(confirmed_at, now())
   WHERE id = p_reservation_id AND status = 'pending';
  RETURN v_c;
END;
$function$;

-- Cancelling or expiring a booking voids its pending charge; one already
-- posted (the booking was used) cannot be undone this way.
CREATE FUNCTION public.folio_reservation_status_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.status IN ('cancelled', 'expired') AND OLD.status NOT IN ('cancelled', 'expired') THEN
    IF EXISTS (SELECT 1 FROM folio_charges WHERE reservation_id = NEW.id AND status IN ('open', 'paid')) THEN
      RAISE EXCEPTION 'on_folio_posted' USING ERRCODE = 'P0001';
    END IF;
    UPDATE folio_charges SET status = 'void' WHERE reservation_id = NEW.id AND status = 'pending';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER unit_reservations_folio_guard
  AFTER UPDATE OF status ON public.unit_reservations
  FOR EACH ROW EXECUTE FUNCTION public.folio_reservation_status_guard();

-- ─── 6. a booking on a folio is used ────────────────────────────────────────

-- Same signature as 20261201180000; the folio branch is new. A booking on a
-- folio is completed whatever its payment_status, and posts its charge:
-- Dr accounts_receivable / Cr revenue_coworking.
CREATE OR REPLACE FUNCTION public.settle_unit_reservation_completion(p_reservation_id uuid, p_actor uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_res unit_reservations%ROWTYPE;
  v_amt numeric;
  v_c   folio_charges%ROWTYPE;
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

  SELECT * INTO v_c FROM folio_charges WHERE reservation_id = p_reservation_id AND status = 'pending' FOR UPDATE;
  IF FOUND THEN
    UPDATE unit_reservations SET status = 'completed' WHERE id = p_reservation_id;
    UPDATE folio_charges SET status = 'open', posted_at = now() WHERE id = v_c.id;
    PERFORM post_ledger_entries(jsonb_build_array(
      jsonb_build_object(
        'event_type','folio_charge_posted','account','accounts_receivable','direction','debit',
        'amount', v_c.amount, 'reservation_id', v_res.id, 'folio_charge_id', v_c.id,
        'user_id', v_res.user_id, 'created_by', p_actor,
        'description','Reservation ' || v_res.reservation_code || ' used, charged to folio'
      ),
      jsonb_build_object(
        'event_type','folio_charge_posted','account','revenue_coworking','direction','credit',
        'amount', v_c.amount, 'reservation_id', v_res.id, 'folio_charge_id', v_c.id,
        'user_id', v_res.user_id, 'created_by', p_actor,
        'description','Coworking revenue, reservation ' || v_res.reservation_code
      )
    ));
    RETURN;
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

-- ─── 7. paying a folio ──────────────────────────────────────────────────────

/**
 * Money received on a folio: never more than its posted, unpaid charges.
 * Dr cash / Cr accounts_receivable, then allocated oldest first.
 */
CREATE FUNCTION public.record_folio_payment(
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
  v_when   timestamptz;
  c        record;
BEGIN
  PERFORM folio_lock_and_check(p_site_id, p_site_member_id, p_group_id, 0);

  SELECT COALESCE(SUM(amount - paid_amount), 0) INTO v_owed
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
    v_take := least(v_left, c.amount - c.paid_amount);
    INSERT INTO folio_allocations (payment_id, charge_id, amount) VALUES (v_p.id, c.id, v_take);
    UPDATE folio_charges
       SET paid_amount = paid_amount + v_take,
           status = CASE WHEN paid_amount + v_take >= amount THEN 'paid' ELSE 'open' END
     WHERE id = c.id;
    IF c.paid_amount + v_take >= c.amount THEN
      IF c.sale_id IS NOT NULL THEN
        UPDATE site_sales SET status = 'paid', paid_at = now(), paid_by = p_actor WHERE id = c.sale_id;
      ELSE
        UPDATE unit_reservations SET payment_status = 'paid' WHERE id = c.reservation_id;
      END IF;
    ELSIF c.reservation_id IS NOT NULL THEN
      UPDATE unit_reservations SET payment_status = 'partial' WHERE id = c.reservation_id;
    END IF;
    v_left := v_left - v_take;
  END LOOP;

  RETURN v_p;
END;
$function$;

-- ─── 8. the other payment paths refuse a folio's items ──────────────────────

-- Same signature and body as 20261201180000, plus the folio check.
CREATE OR REPLACE FUNCTION public.record_reservation_payment(p_reservation_id uuid, p_amount numeric DEFAULT NULL::numeric, p_paid_on date DEFAULT NULL::date, p_actor uuid DEFAULT NULL::uuid, p_instalment_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text)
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
  IF EXISTS (SELECT 1 FROM folio_charges WHERE reservation_id = p_reservation_id AND status <> 'void') THEN
    RAISE EXCEPTION 'on_folio' USING ERRCODE = 'P0001';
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

-- Same signature as 20261201230000; a sale on a folio is paid through it.
CREATE OR REPLACE FUNCTION public.settle_site_sale_payment(p_sale_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS site_sales
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_s     site_sales%ROWTYPE;
  v_total numeric;
BEGIN
  SELECT * INTO v_s FROM site_sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sale_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_s.status = 'void' THEN
    RAISE EXCEPTION 'sale_void' USING ERRCODE = 'P0001';
  END IF;
  IF v_s.status = 'paid' THEN
    RAISE EXCEPTION 'already_paid' USING ERRCODE = 'P0001';
  END IF;
  IF v_s.status = 'charged' THEN
    RAISE EXCEPTION 'on_folio' USING ERRCODE = 'P0001';
  END IF;

  SELECT COALESCE(round(SUM(qty * sell_price)), 0) INTO v_total
    FROM site_sale_items WHERE sale_id = p_sale_id;
  IF v_total <= 0 THEN
    RAISE EXCEPTION 'nothing_to_pay' USING ERRCODE = 'P0001';
  END IF;

  PERFORM post_ledger_entries(jsonb_build_array(
    jsonb_build_object(
      'event_type','site_sale_payment_received','account','cash','direction','debit',
      'amount', v_total, 'site_sale_id', v_s.id, 'created_by', p_actor,
      'description','Sale ' || v_s.sale_code || ' paid'
    ),
    jsonb_build_object(
      'event_type','site_sale_payment_received','account','revenue_sales','direction','credit',
      'amount', v_total, 'site_sale_id', v_s.id, 'created_by', p_actor,
      'description','Goods and services, sale ' || v_s.sale_code
    )
  ));

  UPDATE site_sales
     SET status = 'paid', total = v_total, paid_at = now(), paid_by = p_actor
   WHERE id = p_sale_id
  RETURNING * INTO v_s;
  RETURN v_s;
END;
$function$;

-- ─── 9. grants ──────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.folio_balance(uuid, uuid)                              FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.folio_lock_and_check(uuid, uuid, uuid, numeric)        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_sale_to_folio(uuid, uuid, uuid, uuid)           FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_reservation_to_folio(uuid, uuid, uuid, uuid)    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_folio_payment(uuid, uuid, uuid, numeric, date, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.folio_reservation_status_guard()                       FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.folio_balance(uuid, uuid)                           TO service_role;
GRANT EXECUTE ON FUNCTION public.folio_lock_and_check(uuid, uuid, uuid, numeric)     TO service_role;
GRANT EXECUTE ON FUNCTION public.charge_sale_to_folio(uuid, uuid, uuid, uuid)        TO service_role;
GRANT EXECUTE ON FUNCTION public.charge_reservation_to_folio(uuid, uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_folio_payment(uuid, uuid, uuid, numeric, date, text, uuid) TO service_role;
