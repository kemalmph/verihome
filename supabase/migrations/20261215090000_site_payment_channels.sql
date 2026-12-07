-- ============================================================================
-- Payment channels per site (owner, 7 Dec 2026) — docs/rencana-pembayaran-site.md
-- phase 1: manual channels.
--
-- A METHOD (20261205090000) is what the money came in as: cash, transfer,
-- qris, card, ewallet — five fixed values, for reporting. A CHANNEL is where
-- it went and who records it: "BCA 123… a.n. PT Lokalima", "QRIS kasir
-- lantai 1", "EDC Mandiri". The operator makes channels; each manual channel
-- has one method. Staff record a payment against a channel, and the method is
-- copied from it, so every report by method keeps working.
--
-- kind 'cosystem' is reserved for Cosystem Pay (phase 3: money through the
-- platform's gateway, settled by its webhook). Nothing creates one yet, and
-- the *_via functions below refuse any channel that is not manual: a gateway
-- payment is never typed in by staff.
--
-- Every channel still debits `cash` in the ledger, exactly as every method
-- did. A channel is for reconciliation — which drawer, which account — not a
-- separate ledger account.
--
-- sites.payment_methods is no longer read by the app. It stays (with the
-- *_by wrappers that check it) so the code deployed before this migration
-- keeps recording payments in the window between applying it and the new
-- code going live. To be dropped in a later migration.
-- ============================================================================

CREATE TABLE public.site_payment_channels (
  id              uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id         uuid        NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  kind            text        NOT NULL DEFAULT 'manual',
  method          text,
  label           text        NOT NULL,
  bank_name       text,
  account_number  text,
  account_holder  text,
  /** Shown to members on their statement, with the account details. */
  instructions    text,
  /** Show this channel (and its account details) on the public statement. */
  show_on_invoice boolean     NOT NULL DEFAULT false,
  is_active       boolean     NOT NULL DEFAULT true,
  sort_order      integer     NOT NULL DEFAULT 0,
  created_by      uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT site_payment_channels_id_site_key UNIQUE (id, site_id),
  CONSTRAINT site_payment_channels_kind_check CHECK (kind IN ('manual', 'cosystem')),
  CONSTRAINT site_payment_channels_method_check CHECK (
    (kind = 'manual'   AND method IS NOT NULL
                        AND method IN ('cash', 'transfer', 'qris', 'card', 'ewallet'))
    OR (kind = 'cosystem' AND method IS NULL)
  ),
  CONSTRAINT site_payment_channels_label_check
    CHECK (btrim(label) <> '' AND char_length(label) <= 60),
  CONSTRAINT site_payment_channels_bank_check CHECK (
    (bank_name IS NULL OR char_length(bank_name) <= 60)
    AND (account_number IS NULL OR char_length(account_number) <= 40)
    AND (account_holder IS NULL OR char_length(account_holder) <= 80)
  ),
  CONSTRAINT site_payment_channels_instructions_check
    CHECK (instructions IS NULL OR char_length(instructions) <= 1000)
);

COMMENT ON TABLE public.site_payment_channels IS
  'Where a site''s money comes in (a bank account, a cash drawer, a static QRIS, an EDC). Manual: recorded by staff, method fixed per channel. cosystem: reserved for Cosystem Pay. Never deleted once used — deactivated.';

-- Two live channels with one name would be one choice twice in every form.
CREATE UNIQUE INDEX site_payment_channels_label_key
  ON public.site_payment_channels (site_id, lower(btrim(label))) WHERE is_active;
-- One Cosystem Pay channel per site (phase 3).
CREATE UNIQUE INDEX site_payment_channels_one_cosystem
  ON public.site_payment_channels (site_id) WHERE kind = 'cosystem';
CREATE INDEX site_payment_channels_site_idx
  ON public.site_payment_channels (site_id, sort_order);

-- A channel belongs to one site, and its kind and method never change once
-- made: payments already recorded against it copied that method.
CREATE FUNCTION public.site_payment_channels_fixed()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path = public
AS $function$
BEGIN
  IF NEW.site_id IS DISTINCT FROM OLD.site_id
     OR NEW.kind IS DISTINCT FROM OLD.kind
     OR NEW.method IS DISTINCT FROM OLD.method THEN
    RAISE EXCEPTION 'payment_channel_fixed' USING ERRCODE = 'P0001';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER site_payment_channels_fixed
  BEFORE UPDATE ON public.site_payment_channels
  FOR EACH ROW EXECUTE FUNCTION public.site_payment_channels_fixed();

ALTER TABLE public.site_payment_channels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_payment_channels FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_payment_channels TO service_role;

-- ─── the channel on each payment ────────────────────────────────────────────
--
-- NULL: recorded before channels (and not matched by the backfill below).
-- folio_payments and site_sales carry site_id, so their foreign key also pins
-- the channel to the same site. The other two reach their site through a join;
-- the *_via functions check it.

ALTER TABLE public.reservation_payments
  ADD COLUMN payment_channel_id uuid REFERENCES public.site_payment_channels(id) ON DELETE RESTRICT;
ALTER TABLE public.membership_periods
  ADD COLUMN payment_channel_id uuid REFERENCES public.site_payment_channels(id) ON DELETE RESTRICT;
ALTER TABLE public.folio_payments
  ADD COLUMN payment_channel_id uuid,
  ADD CONSTRAINT folio_payments_channel_fkey
    FOREIGN KEY (payment_channel_id, site_id)
    REFERENCES public.site_payment_channels (id, site_id) ON DELETE RESTRICT;
ALTER TABLE public.site_sales
  ADD COLUMN payment_channel_id uuid,
  ADD CONSTRAINT site_sales_channel_fkey
    FOREIGN KEY (payment_channel_id, site_id)
    REFERENCES public.site_payment_channels (id, site_id) ON DELETE RESTRICT;

CREATE INDEX reservation_payments_channel_idx ON public.reservation_payments (payment_channel_id) WHERE payment_channel_id IS NOT NULL;
CREATE INDEX membership_periods_channel_idx   ON public.membership_periods (payment_channel_id)   WHERE payment_channel_id IS NOT NULL;
CREATE INDEX folio_payments_channel_idx       ON public.folio_payments (payment_channel_id)       WHERE payment_channel_id IS NOT NULL;
CREATE INDEX site_sales_channel_idx           ON public.site_sales (payment_channel_id)           WHERE payment_channel_id IS NOT NULL;

-- ─── existing sites: one channel per method ─────────────────────────────────
--
-- Every method a site accepts becomes an active channel named after it; a
-- method the site has since switched off but that payments were taken in
-- becomes an inactive one, so that history has somewhere to point. Labels
-- mirror PAYMENT_METHODS in src/lib/coworking/payment-methods.ts.

CREATE FUNCTION public.payment_method_default_label(p_method text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT CASE p_method
    WHEN 'cash'     THEN 'Tunai'
    WHEN 'transfer' THEN 'Transfer bank'
    WHEN 'qris'     THEN 'QRIS'
    WHEN 'card'     THEN 'Kartu debit/kredit'
    WHEN 'ewallet'  THEN 'E-wallet'
  END;
$function$;

WITH used AS (
  SELECT u.site_id, rp.payment_method AS method
    FROM reservation_payments rp
    JOIN unit_reservations r ON r.id = rp.reservation_id
    JOIN lettable_units u    ON u.id = r.unit_id
   WHERE rp.payment_method IS NOT NULL
  UNION SELECT site_id, payment_method FROM folio_payments WHERE payment_method IS NOT NULL
  UNION SELECT site_id, payment_method FROM site_sales     WHERE payment_method IS NOT NULL
  UNION SELECT m.site_id, mp.payment_method
          FROM membership_periods mp JOIN memberships m ON m.id = mp.membership_id
         WHERE mp.payment_method IS NOT NULL
),
wanted AS (
  SELECT s.id AS site_id, x.method, true AS active
    FROM sites s CROSS JOIN LATERAL unnest(s.payment_methods) AS x(method)
  UNION
  SELECT site_id, method, false FROM used
)
INSERT INTO public.site_payment_channels (site_id, kind, method, label, is_active, sort_order)
SELECT site_id, 'manual', method, payment_method_default_label(method),
       bool_or(active),
       array_position(ARRAY['cash', 'transfer', 'qris', 'card', 'ewallet'], method)
  FROM wanted
 GROUP BY site_id, method;

-- Payments already taken point at the channel of their method. One channel
-- per (site, method) exists at this point, so the match is exact.
UPDATE public.reservation_payments rp
   SET payment_channel_id = c.id
  FROM unit_reservations r, lettable_units u, site_payment_channels c
 WHERE r.id = rp.reservation_id AND u.id = r.unit_id
   AND c.site_id = u.site_id AND c.method = rp.payment_method
   AND rp.payment_method IS NOT NULL;
UPDATE public.folio_payments fp
   SET payment_channel_id = c.id
  FROM site_payment_channels c
 WHERE c.site_id = fp.site_id AND c.method = fp.payment_method AND fp.payment_method IS NOT NULL;
UPDATE public.site_sales s
   SET payment_channel_id = c.id
  FROM site_payment_channels c
 WHERE c.site_id = s.site_id AND c.method = s.payment_method AND s.payment_method IS NOT NULL;
UPDATE public.membership_periods mp
   SET payment_channel_id = c.id
  FROM memberships m, site_payment_channels c
 WHERE m.id = mp.membership_id AND c.site_id = m.site_id
   AND c.method = mp.payment_method AND mp.payment_method IS NOT NULL;

-- A new site starts with a channel for each method it accepts — all five by
-- default, as before this migration — so a payment can be recorded on day one.
CREATE FUNCTION public.site_default_payment_channels()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path = public
AS $function$
BEGIN
  INSERT INTO site_payment_channels (site_id, kind, method, label, sort_order)
  SELECT NEW.id, 'manual', m, payment_method_default_label(m),
         array_position(ARRAY['cash', 'transfer', 'qris', 'card', 'ewallet'], m)
    FROM unnest(NEW.payment_methods) AS m;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER site_default_payment_channels
  AFTER INSERT ON public.sites
  FOR EACH ROW EXECUTE FUNCTION public.site_default_payment_channels();

COMMENT ON COLUMN public.sites.payment_methods IS
  'DEPRECATED (20261215090000): replaced by site_payment_channels. Read only by the *_by wrappers kept for the deploy window; seeds a new site''s channels. To be dropped.';

-- ─── recording a payment against a channel ──────────────────────────────────
--
-- The channel must be this site's, active and manual. Each wrapper calls the
-- same money function as the *_by wrapper (unchanged since 20261205090000),
-- in the same transaction, then stamps method and channel on the row it made.

CREATE FUNCTION public.check_payment_channel(p_site_id uuid, p_channel_id uuid)
 RETURNS site_payment_channels
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE v_c site_payment_channels;
BEGIN
  SELECT * INTO v_c FROM site_payment_channels
   WHERE id = p_channel_id AND site_id = p_site_id AND is_active AND kind = 'manual';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'payment_channel_not_accepted' USING ERRCODE = 'P0001';
  END IF;
  RETURN v_c;
END;
$function$;

CREATE FUNCTION public.record_reservation_payment_via(
  p_channel_id uuid, p_reservation_id uuid, p_amount numeric DEFAULT NULL, p_paid_on date DEFAULT NULL,
  p_actor uuid DEFAULT NULL, p_instalment_id uuid DEFAULT NULL, p_notes text DEFAULT NULL
)
 RETURNS reservation_payments
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_site uuid;
  v_c    site_payment_channels;
  v_p    reservation_payments;
BEGIN
  SELECT u.site_id INTO v_site
    FROM unit_reservations r JOIN lettable_units u ON u.id = r.unit_id
   WHERE r.id = p_reservation_id;
  v_c := check_payment_channel(v_site, p_channel_id);
  v_p := record_reservation_payment(p_reservation_id, p_amount, p_paid_on, p_actor, p_instalment_id, p_notes);
  UPDATE reservation_payments SET payment_method = v_c.method, payment_channel_id = v_c.id
   WHERE id = v_p.id RETURNING * INTO v_p;
  RETURN v_p;
END;
$function$;

CREATE FUNCTION public.record_folio_payment_via(
  p_channel_id uuid, p_site_id uuid, p_site_member_id uuid, p_group_id uuid,
  p_amount numeric, p_paid_on date DEFAULT NULL, p_notes text DEFAULT NULL, p_actor uuid DEFAULT NULL
)
 RETURNS folio_payments
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_c site_payment_channels;
  v_p folio_payments;
BEGIN
  v_c := check_payment_channel(p_site_id, p_channel_id);
  v_p := record_folio_payment(p_site_id, p_site_member_id, p_group_id, p_amount, p_paid_on, p_notes, p_actor);
  UPDATE folio_payments SET payment_method = v_c.method, payment_channel_id = v_c.id
   WHERE id = v_p.id RETURNING * INTO v_p;
  RETURN v_p;
END;
$function$;

CREATE FUNCTION public.settle_site_sale_payment_via(p_channel_id uuid, p_sale_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS site_sales
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_c site_payment_channels;
  v_s site_sales;
BEGIN
  v_c := check_payment_channel((SELECT site_id FROM site_sales WHERE id = p_sale_id), p_channel_id);
  v_s := settle_site_sale_payment(p_sale_id, p_actor);
  UPDATE site_sales SET payment_method = v_c.method, payment_channel_id = v_c.id
   WHERE id = v_s.id RETURNING * INTO v_s;
  RETURN v_s;
END;
$function$;

-- As settle_membership_payment_by: the periods this call settled are those
-- stamped paid_at = now() (the transaction's time) with no method yet.
CREATE FUNCTION public.settle_membership_payment_via(p_channel_id uuid, p_membership_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_c     site_payment_channels;
  v_count integer;
BEGIN
  v_c := check_payment_channel((SELECT site_id FROM memberships WHERE id = p_membership_id), p_channel_id);
  v_count := settle_membership_payment(p_membership_id, p_actor);
  UPDATE membership_periods SET payment_method = v_c.method, payment_channel_id = v_c.id
   WHERE membership_id = p_membership_id AND paid_at = now() AND payment_method IS NULL;
  RETURN v_count;
END;
$function$;

-- ─── money in, by channel ───────────────────────────────────────────────────
--
-- The same rows as site_payments_by_method, grouped by channel. A payment
-- with no channel is grouped by its method (NULL: 'unrecorded').

CREATE FUNCTION public.site_payments_by_channel(p_site_id uuid, p_from date, p_to date)
 RETURNS TABLE (channel_id uuid, label text, payment_method text, payments integer, amount numeric)
 LANGUAGE sql
 STABLE
AS $function$
  WITH money AS (
    SELECT rp.payment_channel_id AS channel_id, rp.payment_method, rp.amount
      FROM reservation_payments rp
      JOIN unit_reservations r ON r.id = rp.reservation_id
      JOIN lettable_units u    ON u.id = r.unit_id
     WHERE u.site_id = p_site_id AND rp.paid_on BETWEEN p_from AND p_to
    UNION ALL
    SELECT fp.payment_channel_id, fp.payment_method, fp.amount
      FROM folio_payments fp
     WHERE fp.site_id = p_site_id AND fp.paid_on BETWEEN p_from AND p_to
    UNION ALL
    SELECT s.payment_channel_id, s.payment_method, s.total
      FROM site_sales s
     WHERE s.site_id = p_site_id AND s.status = 'paid' AND s.total > 0
       AND NOT EXISTS (SELECT 1 FROM folio_charges c WHERE c.sale_id = s.id)
       AND (s.paid_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p_from AND p_to
    UNION ALL
    SELECT mp.payment_channel_id, mp.payment_method, mp.amount
      FROM membership_periods mp
      JOIN memberships m ON m.id = mp.membership_id
     WHERE m.site_id = p_site_id AND mp.paid_at IS NOT NULL AND mp.amount > 0
       AND NOT EXISTS (SELECT 1 FROM folio_charges c WHERE c.membership_period_id = mp.id)
       AND (mp.paid_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p_from AND p_to
  )
  SELECT money.channel_id, c.label,
         COALESCE(c.method, money.payment_method, 'unrecorded'),
         count(*)::integer, SUM(money.amount)
    FROM money
    LEFT JOIN site_payment_channels c ON c.id = money.channel_id
   GROUP BY money.channel_id, c.label, COALESCE(c.method, money.payment_method, 'unrecorded')
   ORDER BY 5 DESC;
$function$;

-- ─── grants ─────────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.site_payment_channels_fixed()   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_default_payment_channels() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.payment_method_default_label(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_payment_channel(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_reservation_payment_via(uuid, uuid, numeric, date, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_folio_payment_via(uuid, uuid, uuid, uuid, numeric, date, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_site_sale_payment_via(uuid, uuid, uuid)  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_membership_payment_via(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_payments_by_channel(uuid, date, date)      FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.payment_method_default_label(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_payment_channel(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_reservation_payment_via(uuid, uuid, numeric, date, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_folio_payment_via(uuid, uuid, uuid, uuid, numeric, date, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_site_sale_payment_via(uuid, uuid, uuid)  TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_membership_payment_via(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.site_payments_by_channel(uuid, date, date)      TO service_role;
