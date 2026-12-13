-- ============================================================================
-- Payment proof from members — phase 2 of docs/rencana-pembayaran-site.md,
-- phase 6 of docs/rencana-panel-member.md (owner, 13 Dec 2026: "Bukti bayar
-- saja"; Cosystem Pay waits for decisions #1, #4 and #5).
--
-- A member who paid a site through one of its manual channels (a transfer
-- to the site's account, a QRIS at the desk) tells the site so, with a photo
-- of the receipt. Staff look at it and accept or reject it. Accepting is the
-- ordinary "record a payment" the staff already do — the same server action,
-- the same *_via function, the same ledger entry. A claim itself never
-- touches the ledger.
--
--   1. site_payment_channels.accepts_proof: the site chooses which channels
--      a member may send proof for (default off).
--   2. site_payment_claims: one row per proof sent. What it pays for is one
--      of the member's own bills at that site:
--        folio        their personal folio (never the team's: decision #4)
--        reservation  a contract — one instalment, or part of what is left
--        membership   a membership paid outside the folio, all of what is
--                     left (the app settles memberships whole)
--      status: submitted → accepted | rejected. Only a submitted claim
--      moves; accepting and rejecting are recorded with who and when.
--   3. accept_payment_claim(claim, actor): lock, record the payment through
--      the *_via function for the claim's kind and channel, mark accepted —
--      one transaction, so two presses record it once.
--   4. RLS on, nothing granted to anon or authenticated: written and read
--      by the server only, behind the member's and the staff's own guards.
--
-- The member side is behind MEMBER_FEATURES.paymentProof (src/lib/member/
-- features.ts), off until the owner turns it on; this table and the staff
-- queue exist so turning it on is one deliberate deploy.
-- ============================================================================

-- ─── 1. which channels take proof ───────────────────────────────────────────
ALTER TABLE public.site_payment_channels
  ADD COLUMN accepts_proof boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.site_payment_channels.accepts_proof IS
  'A member may send proof of a payment through this channel (site_payment_claims). Only for a manual channel shown on the invoice.';

ALTER TABLE public.site_payment_channels
  ADD CONSTRAINT site_payment_channels_accepts_proof_check
  CHECK (NOT accepts_proof OR (kind = 'manual' AND show_on_invoice));

-- ─── 2. claims ──────────────────────────────────────────────────────────────
CREATE TABLE public.site_payment_claims (
  id              uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id         uuid        NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  channel_id      uuid        NOT NULL,
  /** The member who sent it: their row at this site, and their account. */
  site_member_id  uuid        NOT NULL REFERENCES public.site_members(id) ON DELETE CASCADE,
  submitted_by    uuid        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_kind     text        NOT NULL,
  reservation_id  uuid        REFERENCES public.unit_reservations(id) ON DELETE CASCADE,
  instalment_id   uuid        REFERENCES public.reservation_instalments(id) ON DELETE SET NULL,
  membership_id   uuid        REFERENCES public.memberships(id) ON DELETE CASCADE,
  amount          numeric(14,0) NOT NULL,
  paid_on         date        NOT NULL,
  /** The receipt photo, in the private R2 bucket (payment-proofs/<site>/…). */
  proof_key       text        NOT NULL,
  note            text,
  status          text        NOT NULL DEFAULT 'submitted',
  reviewed_by     uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at     timestamptz,
  reject_reason   text,
  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT site_payment_claims_channel_fkey
    FOREIGN KEY (channel_id, site_id) REFERENCES public.site_payment_channels (id, site_id) ON DELETE RESTRICT,
  CONSTRAINT site_payment_claims_target_check CHECK (
    (target_kind = 'folio'       AND reservation_id IS NULL     AND instalment_id IS NULL AND membership_id IS NULL)
    OR (target_kind = 'reservation' AND reservation_id IS NOT NULL AND membership_id IS NULL)
    OR (target_kind = 'membership'  AND membership_id IS NOT NULL  AND reservation_id IS NULL AND instalment_id IS NULL)
  ),
  CONSTRAINT site_payment_claims_amount_check CHECK (amount > 0 AND amount <= 1000000000),
  CONSTRAINT site_payment_claims_status_check CHECK (status IN ('submitted', 'accepted', 'rejected')),
  CONSTRAINT site_payment_claims_review_check CHECK (
    (status = 'submitted' AND reviewed_at IS NULL AND reject_reason IS NULL)
    OR (status = 'accepted' AND reviewed_at IS NOT NULL AND reject_reason IS NULL)
    OR (status = 'rejected' AND reviewed_at IS NOT NULL AND reject_reason IS NOT NULL AND btrim(reject_reason) <> '')
  ),
  CONSTRAINT site_payment_claims_note_check CHECK (note IS NULL OR char_length(note) <= 500),
  CONSTRAINT site_payment_claims_reason_check CHECK (reject_reason IS NULL OR char_length(reject_reason) <= 500)
);

COMMENT ON TABLE public.site_payment_claims IS
  'Proof of a manual payment sent by a member (rencana-pembayaran-site phase 2). Accepting one records the payment through the usual *_via function; the claim itself never posts to the ledger.';

-- The staff queue, and a member's own list.
CREATE INDEX site_payment_claims_queue_idx ON public.site_payment_claims (site_id, created_at) WHERE status = 'submitted';
CREATE INDEX site_payment_claims_member_idx ON public.site_payment_claims (site_member_id, created_at DESC);

-- A claim's targets belong to its site (a reservation's unit, a membership).
CREATE FUNCTION public.site_payment_claim_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_site uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM site_members WHERE id = NEW.site_member_id AND site_id = NEW.site_id AND user_id = NEW.submitted_by) THEN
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

REVOKE ALL ON FUNCTION public.site_payment_claim_guard() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER site_payment_claims_guard
  BEFORE INSERT OR UPDATE ON public.site_payment_claims
  FOR EACH ROW EXECUTE FUNCTION public.site_payment_claim_guard();

-- ─── 3. accepting a claim ───────────────────────────────────────────────────
-- One transaction: lock the claim, record the payment through the same *_via
-- function a staff member would use (channel checked there: this site,
-- active, manual), then mark the claim accepted. Two people pressing
-- "Terima" at once record it once: the second waits on the lock and finds
-- the claim already reviewed. If recording refuses (overpayment, a contract
-- cancelled meanwhile, a membership already paid), nothing is written and
-- the claim stays submitted for staff to reject with a reason.
--
-- The app checks the staff member's permission (site.billing) and the site's
-- rules (a site run for someone else records no folio or contract payment,
-- §20.7) before calling this.
CREATE FUNCTION public.accept_payment_claim(p_claim_id uuid, p_actor uuid)
 RETURNS site_payment_claims
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_c     site_payment_claims;
  v_note  text;
  v_count integer;
BEGIN
  SELECT * INTO v_c FROM site_payment_claims WHERE id = p_claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'claim_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_c.status <> 'submitted' THEN
    RAISE EXCEPTION 'claim_already_reviewed' USING ERRCODE = 'P0001';
  END IF;

  v_note := 'Bukti bayar member ' || left(v_c.id::text, 8) || COALESCE(' · ' || v_c.note, '');

  IF v_c.target_kind = 'folio' THEN
    PERFORM record_folio_payment_via(v_c.channel_id, v_c.site_id, v_c.site_member_id, NULL,
                                     v_c.amount, v_c.paid_on, v_note, p_actor);
  ELSIF v_c.target_kind = 'reservation' THEN
    PERFORM record_reservation_payment_via(v_c.channel_id, v_c.reservation_id,
                                           CASE WHEN v_c.instalment_id IS NULL THEN v_c.amount END,
                                           v_c.paid_on, p_actor, v_c.instalment_id, v_note);
  ELSE
    v_count := settle_membership_payment_via(v_c.channel_id, v_c.membership_id, p_actor);
    IF v_count = 0 THEN
      RAISE EXCEPTION 'already_paid' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE site_payment_claims
     SET status = 'accepted', reviewed_by = p_actor, reviewed_at = now()
   WHERE id = p_claim_id
  RETURNING * INTO v_c;
  RETURN v_c;
END;
$function$;

COMMENT ON FUNCTION public.accept_payment_claim(uuid, uuid) IS
  'Accept a member''s payment proof: records the payment through record_folio_payment_via / record_reservation_payment_via / settle_membership_payment_via and marks the claim accepted, in one transaction. Caller checks site.billing.';

REVOKE ALL ON FUNCTION public.accept_payment_claim(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_payment_claim(uuid, uuid) TO service_role;

-- ─── 4. access ──────────────────────────────────────────────────────────────
ALTER TABLE public.site_payment_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_payment_claims FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_payment_claims TO service_role;
