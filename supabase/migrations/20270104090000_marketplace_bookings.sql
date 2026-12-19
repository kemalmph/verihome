-- ============================================================================
-- Direct bookings from the marketplace, Tahap 3 (owner, 19 Dec 2026).
--
-- A guest with an account and a confirmed email (K5) books a unit let by the
-- hour or by the day from the site's public page /p/[slug]. The booking is
-- made by create_unit_reservation_if_available, the same function as the
-- front desk and the member panel, so the per-unit lock, capacity and the
-- members-only rule hold. Then it waits for staff (K4): it holds the unit as
-- 'pending' with approval = 'awaiting' and an expires_at; staff approve or
-- reject it with a reason; past expires_at it lapses to 'expired' and the
-- unit is free.
--
--   1. unit_reservations.source (desk | member | marketplace), for reports
--      only — no commission here (K6: 5% on online payments only, Tahap 4);
--   2. the approval columns and their rules;
--   3. a guard: nothing confirms or takes money for a booking still awaiting
--      approval (record_reservation_payment*, folio, accept_payment_claim all
--      go through the row's update and are refused here);
--   4. expire_due_marketplace_bookings(): lapses awaiting bookings past
--      expires_at. Vercel runs the cron once a day, so the app also calls it
--      before it reads availability or books;
--   5. reservation_notices: one row per message sent about a booking, so the
--      staff alert and each guest email go out once;
--   6. payment proof from a marketplace guest: site_payment_claims may name
--      no site member when it pays a reservation.
-- ============================================================================

-- ─── 1. source ──────────────────────────────────────────────────────────────

ALTER TABLE public.unit_reservations
  ADD COLUMN source text NOT NULL DEFAULT 'desk'
    CONSTRAINT unit_reservations_source_check CHECK (source IN ('desk', 'member', 'marketplace'));

COMMENT ON COLUMN public.unit_reservations.source IS
  'Where the booking was made: desk (staff), member (the member panel), marketplace (the public page, or a booking staff made from a marketplace inquiry). Reports only; commission is not derived from it (owner, 19 Dec 2026).';

-- Booked from the member panel (bookMyUnit writes this note), and bookings
-- staff made from a marketplace inquiry.
UPDATE public.unit_reservations SET source = 'member'
 WHERE notes LIKE 'Dibooking member dari panel%';
UPDATE public.unit_reservations r SET source = 'marketplace'
  FROM public.site_inquiries i
 WHERE i.converted_kind = 'booking' AND i.converted_id = r.id AND i.source = 'marketplace';

-- ─── 2. approval ────────────────────────────────────────────────────────────

ALTER TABLE public.unit_reservations
  ADD COLUMN approval text
    CONSTRAINT unit_reservations_approval_check CHECK (approval IN ('awaiting', 'approved', 'rejected')),
  ADD COLUMN approval_at timestamptz,
  -- No foreign key on purpose: a second key from unit_reservations to users
  -- would make every users(...) embed on this table ambiguous in PostgREST.
  ADD COLUMN approval_by uuid,
  ADD COLUMN reject_reason text
    CONSTRAINT unit_reservations_reject_reason_check CHECK (reject_reason IS NULL OR char_length(reject_reason) <= 500),
  ADD CONSTRAINT unit_reservations_approval_rules CHECK (
    -- Only a marketplace booking waits for approval.
    (approval IS NULL OR source = 'marketplace')
    -- Awaiting: still pending and unpaid, with a deadline.
    AND (approval IS DISTINCT FROM 'awaiting'
         OR (status IN ('pending', 'expired', 'cancelled') AND payment_status = 'unpaid' AND expires_at IS NOT NULL))
    -- Decided: when, and for a rejection why; a rejected booking is cancelled.
    AND (approval NOT IN ('approved', 'rejected') OR approval_at IS NOT NULL)
    AND (approval IS DISTINCT FROM 'rejected'
         OR (status = 'cancelled' AND reject_reason IS NOT NULL AND btrim(reject_reason) <> ''))
  );

COMMENT ON COLUMN public.unit_reservations.approval IS
  'Marketplace bookings only (K4, 19 Dec 2026): awaiting until staff approve or reject; NULL for every other booking. An awaiting booking holds the unit until expires_at.';

CREATE INDEX idx_unit_reservations_awaiting ON public.unit_reservations (expires_at)
  WHERE approval = 'awaiting' AND status = 'pending';

-- ─── 3. nothing confirms or takes money while awaiting ──────────────────────

CREATE FUNCTION public.marketplace_approval_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.approval = 'awaiting'
     AND (NEW.status = 'confirmed' OR NEW.status = 'completed' OR NEW.payment_status <> 'unpaid') THEN
    RAISE EXCEPTION 'awaiting_approval: booking % waits for staff approval', NEW.reservation_code
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER unit_reservations_approval_guard BEFORE UPDATE ON public.unit_reservations
  FOR EACH ROW EXECUTE FUNCTION public.marketplace_approval_guard();

REVOKE ALL ON FUNCTION public.marketplace_approval_guard() FROM PUBLIC, anon, authenticated;

-- ─── 4. lapsing ─────────────────────────────────────────────────────────────
-- One statement: each row is updated under its own row lock, and an approval
-- racing it either wins first (no longer awaiting) or finds it expired.

CREATE FUNCTION public.expire_due_marketplace_bookings()
RETURNS SETOF uuid
LANGUAGE sql
AS $$
  UPDATE public.unit_reservations
     SET status = 'expired'
   WHERE approval = 'awaiting' AND status = 'pending' AND expires_at <= now()
  RETURNING id;
$$;

COMMENT ON FUNCTION public.expire_due_marketplace_bookings() IS
  'Lapses marketplace bookings still awaiting approval past expires_at, freeing the unit. Called by the daily cron and by the app before reading availability or booking.';

REVOKE ALL ON FUNCTION public.expire_due_marketplace_bookings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_due_marketplace_bookings() TO service_role;

-- ─── 5. messages sent, once each ────────────────────────────────────────────

CREATE TABLE public.reservation_notices (
  reservation_id uuid NOT NULL REFERENCES public.unit_reservations(id) ON DELETE CASCADE,
  kind           text NOT NULL CHECK (kind IN ('staff_awaiting', 'guest_received', 'guest_approved', 'guest_rejected', 'guest_expired')),
  sent_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reservation_id, kind)
);

COMMENT ON TABLE public.reservation_notices IS
  'One row per message about a marketplace booking (Tahap 3). The row is written before sending; a second attempt finds it and sends nothing.';

ALTER TABLE public.reservation_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reservation_notices FROM anon, authenticated;

-- ─── 6. payment proof from a marketplace guest ──────────────────────────────
-- A guest who booked on the marketplace is not a member of the site: their
-- proof names the reservation and the person who sent it, no site member.
-- accept_payment_claim needs no site member for a reservation.

ALTER TABLE public.site_payment_claims ALTER COLUMN site_member_id DROP NOT NULL;
ALTER TABLE public.site_payment_claims ADD CONSTRAINT site_payment_claims_holder_check
  CHECK (site_member_id IS NOT NULL OR target_kind = 'reservation');

-- The claim guard: a claim with no site member is a marketplace guest's,
-- for their own approved marketplace booking. Otherwise as before.
CREATE OR REPLACE FUNCTION public.site_payment_claim_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_site uuid;
BEGIN
  IF NEW.site_member_id IS NULL THEN
    -- A marketplace guest (Tahap 3): their own approved marketplace booking.
    IF NEW.target_kind <> 'reservation' OR NOT EXISTS (
      SELECT 1 FROM unit_reservations
       WHERE id = NEW.reservation_id AND user_id = NEW.submitted_by
         AND source = 'marketplace' AND approval = 'approved'
    ) THEN
      RAISE EXCEPTION 'claim_member_mismatch' USING ERRCODE = 'P0001';
    END IF;
  ELSIF NOT EXISTS (SELECT 1 FROM site_members WHERE id = NEW.site_member_id AND site_id = NEW.site_id AND user_id = NEW.submitted_by) THEN
    RAISE EXCEPTION 'claim_member_mismatch' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.reservation_id IS NOT NULL THEN
    SELECT u.site_id INTO v_site FROM unit_reservations r JOIN lettable_units u ON u.id = r.unit_id WHERE r.id = NEW.reservation_id;
    IF v_site IS DISTINCT FROM NEW.site_id THEN
      RAISE EXCEPTION 'claim_target_mismatch' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.instalment_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM reservation_instalments WHERE id = NEW.instalment_id AND reservation_id = NEW.reservation_id) THEN
      RAISE EXCEPTION 'claim_target_mismatch' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF NEW.membership_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM memberships WHERE id = NEW.membership_id AND site_id = NEW.site_id) THEN
    RAISE EXCEPTION 'claim_target_mismatch' USING ERRCODE = 'P0001';
  END IF;
  -- Only a submitted claim moves, and what it claims does not change.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'submitted' THEN
      RAISE EXCEPTION 'claim_already_reviewed' USING ERRCODE = 'P0001';
    END IF;
    IF (NEW.site_id, NEW.channel_id, NEW.site_member_id, NEW.submitted_by, NEW.target_kind, NEW.reservation_id,
        NEW.instalment_id, NEW.membership_id, NEW.amount, NEW.paid_on, NEW.proof_key, NEW.created_at)
       IS DISTINCT FROM
       (OLD.site_id, OLD.channel_id, OLD.site_member_id, OLD.submitted_by, OLD.target_kind, OLD.reservation_id,
        OLD.instalment_id, OLD.membership_id, OLD.amount, OLD.paid_on, OLD.proof_key, OLD.created_at) THEN
      RAISE EXCEPTION 'claim_is_fixed' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
