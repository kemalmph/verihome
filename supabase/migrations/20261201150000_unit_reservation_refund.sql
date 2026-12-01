-- ============================================================================
-- Cancelling a paid unit booking, with a refund.
--
-- settle_unit_reservation_payment (20261121142955) posts cash debit /
-- unearned_revenue credit. Until now nothing could undo that: a paid booking
-- could not be cancelled at all. This is the other half, the unit-booking
-- equivalent of settle_booking_cancellation, with one difference the owner's
-- front desk needs: the refund may be less than what was paid. Whatever is
-- kept (a cancellation fee) is earned at that moment — the service it was
-- charged for will never be delivered, so it is revenue now, not later.
--
--   unearned_revenue  debit   total paid        (the liability goes away)
--   cash              credit  refund            (money handed back)
--   revenue_coworking credit  total - refund    (kept, if any)
--
-- The event type 'reservation_refund_issued' has been in the CHECK list since
-- 20261121142955 but was never written; it is now. The once-only index on
-- reservation postings is widened to cover it, so a double click or a retry
-- cannot refund twice — the index, not the application, is the guarantee
-- (the lesson §8 records for double-booking).
-- ============================================================================

-- ─── once-only, now including refunds ───────────────────────────────────────

DROP INDEX public.ledger_once_per_reservation;
CREATE UNIQUE INDEX ledger_once_per_reservation
  ON public.ledger_entries USING btree (event_type, reservation_id, account, direction)
  WHERE (reservation_id IS NOT NULL AND event_type = ANY (ARRAY[
    'reservation_payment_received'::text,
    'reservation_revenue_earned'::text,
    'reservation_refund_issued'::text
  ]));

-- ─── the cancellation ───────────────────────────────────────────────────────

CREATE FUNCTION public.settle_unit_reservation_cancellation(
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
  v_total   numeric;
  v_refund  numeric;
  v_kept    numeric;
  v_why     text;
  v_entries jsonb;
BEGIN
  SELECT * INTO v_res FROM unit_reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reservation_not_found' USING ERRCODE = 'P0001';
  END IF;
  -- Completed means the revenue has already been recognised; cancelled or
  -- expired means there is nothing left to cancel.
  IF v_res.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'not_cancellable' USING ERRCODE = 'P0001';
  END IF;
  IF v_res.payment_status <> 'paid' THEN
    RAISE EXCEPTION 'not_paid' USING ERRCODE = 'P0001';
  END IF;
  -- The liability being released must exist. A row marked paid by an import,
  -- with no payment posting behind it, would leave unearned_revenue negative.
  IF NOT EXISTS (
    SELECT 1 FROM ledger_entries
     WHERE reservation_id = p_reservation_id
       AND event_type = 'reservation_payment_received'
       AND account = 'unearned_revenue' AND direction = 'credit'
  ) THEN
    RAISE EXCEPTION 'paid_without_ledger_entry' USING ERRCODE = 'P0001';
  END IF;

  v_total  := v_res.total_price;
  v_refund := COALESCE(p_refund_amount, v_total);
  IF v_refund < 0 OR v_refund > v_total THEN
    RAISE EXCEPTION 'invalid_refund' USING ERRCODE = 'P0001';
  END IF;
  v_kept := v_total - v_refund;
  v_why  := nullif(btrim(coalesce(p_reason, '')), '');

  UPDATE unit_reservations
     SET status        = 'cancelled',
         cancelled_at  = now(),
         -- Nothing handed back: the money is still the site's, so the row
         -- stays paid. Anything handed back makes it refunded.
         payment_status = CASE WHEN v_refund > 0 THEN 'refunded' ELSE 'paid' END
   WHERE id = p_reservation_id
  RETURNING * INTO v_res;

  v_entries := jsonb_build_array(jsonb_build_object(
    'event_type','reservation_refund_issued','account','unearned_revenue','direction','debit',
    'amount', v_total, 'reservation_id', v_res.id, 'user_id', v_res.user_id,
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

COMMENT ON FUNCTION public.settle_unit_reservation_cancellation(uuid, numeric, uuid, text) IS
  'Cancels a paid, not yet completed reservation. Releases unearned_revenue for the total; credits cash for the refund (default: all of it) and revenue_coworking for whatever is kept. One transaction; once-only by index.';

REVOKE ALL ON FUNCTION public.settle_unit_reservation_cancellation(uuid, numeric, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_unit_reservation_cancellation(uuid, numeric, uuid, text) TO service_role;
