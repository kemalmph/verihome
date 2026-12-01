-- ============================================================================
-- Walk-in sales: goods and services sold at a site's front office without a
-- booking (owner's request, 1 Dec 2026). A coffee, a print job, a day's
-- locker — to someone who booked nothing, or to a member at the counter.
--
--   site_sales        one sale: who bought (a name, optionally a site member),
--                     its total, whether it is paid or voided.
--   site_sale_items   its lines, copied from the catalog (items) at the time
--                     of sale: name, quantity, sell price and cost price.
--
-- The flow follows the rest of the front office:
--   1. The front office records the sale (site.reservations). It is unpaid:
--      the desk does not take money into the books.
--   2. Finance marks it paid (site.billing) → settle_site_sale_payment posts
--      cash debit / revenue_sales credit, in the same transaction, once.
--   3. An unpaid sale can be voided (nothing was posted, nothing to reverse).
--      A paid sale cannot: refunding goods is not built (it would need a
--      reversal entry), and is refused rather than half-done.
--
-- Revenue is recognised at payment: the goods are handed over at the counter,
-- so there is no unearned period to defer, unlike a booking or a membership.
--
-- New ledger account revenue_sales (goods and services sold by a site), kept
-- apart from revenue_coworking (space) and revenue_membership. New event
-- site_sale_payment_received. Cost prices are kept on the lines for margin;
-- nothing posts COGS, as with items sold on a booking — there is no
-- inventory account yet.
--
-- A site with an owner_id is refused payment in the action, as bookings are,
-- until the revenue share is decided (§20.7).
--
-- §19.9: CHECKs widened by DROP then ADD with the whole list.
-- Service-role only: RLS on, no policies, every grant revoked (§19.15).
-- ============================================================================

-- ─── 1. the sale ────────────────────────────────────────────────────────────

CREATE TABLE public.site_sales (
  id              uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id         uuid        NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  sale_code       text        NOT NULL UNIQUE,
  -- Who bought. Free text for a passer-by; a member when it was one.
  buyer_name      text,
  site_member_id  uuid,
  total           numeric(12,0) NOT NULL DEFAULT 0 CHECK (total >= 0),
  status          text        NOT NULL DEFAULT 'unpaid'
                  CHECK (status IN ('unpaid', 'paid', 'void')),
  notes           text,
  paid_at         timestamptz,
  paid_by         uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  voided_at       timestamptz,
  voided_by       uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  void_reason     text,
  created_by      uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  -- A sale cannot point at another site's member.
  CONSTRAINT site_sales_member_fkey
    FOREIGN KEY (site_member_id, site_id) REFERENCES public.site_members (id, site_id),
  CONSTRAINT site_sales_paid_check CHECK ((status = 'paid') = (paid_at IS NOT NULL)),
  CONSTRAINT site_sales_void_check CHECK ((status = 'void') = (voided_at IS NOT NULL))
);

CREATE INDEX idx_site_sales_site ON public.site_sales USING btree (site_id, created_at DESC);
CREATE INDEX idx_site_sales_unpaid ON public.site_sales USING btree (site_id) WHERE (status = 'unpaid');

COMMENT ON TABLE public.site_sales IS
  'A walk-in sale of goods or services at a site, without a booking. Unpaid until finance settles it (settle_site_sale_payment). Service-role only.';

ALTER TABLE public.site_sales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_sales FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_sales TO service_role;

-- ─── 2. its lines ───────────────────────────────────────────────────────────

CREATE TABLE public.site_sale_items (
  id          uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sale_id     uuid          NOT NULL REFERENCES public.site_sales(id) ON DELETE CASCADE,
  -- The catalog item it came from. The line keeps its own copy of the name
  -- and prices, so changing the catalog never rewrites a past sale.
  item_id     uuid          REFERENCES public.items(id) ON DELETE SET NULL,
  name        text          NOT NULL CHECK (btrim(name) <> ''),
  unit        text          NOT NULL DEFAULT 'pcs',
  qty         numeric(10,2) NOT NULL CHECK (qty > 0),
  sell_price  numeric(12,0) NOT NULL CHECK (sell_price >= 0),
  cost_price  numeric(12,0) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  created_at  timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX idx_site_sale_items_sale ON public.site_sale_items USING btree (sale_id);

COMMENT ON TABLE public.site_sale_items IS
  'Lines of a walk-in sale, copied from the catalog at the time of sale. Service-role only.';

ALTER TABLE public.site_sale_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_sale_items FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_sale_items TO service_role;

-- ─── 3. the ledger ──────────────────────────────────────────────────────────

ALTER TABLE public.ledger_entries ADD COLUMN site_sale_id uuid REFERENCES public.site_sales(id);
CREATE INDEX idx_ledger_site_sale ON public.ledger_entries USING btree (site_sale_id)
  WHERE (site_sale_id IS NOT NULL);
-- Once-only: a sale is paid into the books once, whatever retries.
CREATE UNIQUE INDEX ledger_once_per_site_sale
  ON public.ledger_entries USING btree (event_type, site_sale_id, account, direction)
  WHERE (site_sale_id IS NOT NULL);

ALTER TABLE public.ledger_entries DROP CONSTRAINT ledger_entries_account_check;
ALTER TABLE public.ledger_entries ADD  CONSTRAINT ledger_entries_account_check
  CHECK (account = ANY (ARRAY[
    'cash'::text, 'commission_receivable'::text, 'owner_payable'::text, 'deposits_held'::text,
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
    'site_sale_payment_received'::text
  ]));

-- post_ledger_entries carries the new column. Signature unchanged, so CREATE
-- OR REPLACE; the balance, minimum-entries and non-zero checks are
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
    reservation_payment_id, reservation_period_id, site_sale_id,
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
    e->>'description', (e->>'created_by')::uuid, (e->>'reversed_by')::uuid
  FROM jsonb_array_elements(p_entries) e
  RETURNING *;
END;
$function$;

-- ─── 4. money in ────────────────────────────────────────────────────────────

/**
 * Settle a walk-in sale: the whole total, once. Locks the row, refuses a
 * voided, already-paid or zero sale, posts cash / revenue_sales and marks it
 * paid — all or nothing. The total is recomputed from the lines here, so the
 * books never trust a stored total that drifted from its lines.
 */
CREATE FUNCTION public.settle_site_sale_payment(p_sale_id uuid, p_actor uuid DEFAULT NULL)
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

REVOKE ALL ON FUNCTION public.settle_site_sale_payment(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_site_sale_payment(uuid, uuid) TO service_role;
