-- ============================================================================
-- Pricing, the four things the owner asked for on 5 Dec 2026:
--
--   1. Flex: x days a month. membership_plans already carried
--      day_passes_per_month and meeting_room_hours_per_month, but nothing read
--      them when a member booked: a member's booking was charged in full and
--      the quota was a number on a card. A booking now says how much of it the
--      membership covers (pass_units); that part is free, the rest is charged.
--      Owner's rule: free while the month's quota lasts, then the normal price
--      less the member discount — never refused for lack of quota.
--
--   2. Discounts and vouchers. Owner's rule: revenue is posted NET. The
--      discount is recorded on the transaction (discount_amount,
--      discount_note, voucher_id) so it can be reported, and the price that
--      reaches the ledger is the price after it. No new ledger account, no
--      contra-revenue line.
--
--   3. Payment methods: cash, bank transfer, QRIS, card, e-wallet — recorded
--      on every payment, chosen from the methods a site accepts. All of them
--      still debit `cash`; separate cash and bank accounts were not asked for.
--
--   4. Cost of goods (HPP) on units, bundles and membership plans, copied onto
--      what is sold so margin can be seen in the back office. Owner's rule:
--      for margin only, never posted — the same as catalog items today.
--
-- Nothing already posted changes. The functions replaced here are the two
-- that compute a walk-in sale's total from its lines (they now subtract the
-- discount) and membership_usage (it now reads pass_units).
-- ============================================================================

-- ─── 1. Cost of goods ───────────────────────────────────────────────────────
--
-- Same basis as the price beside it: a unit's cost is per hour / day / month
-- of its letting mode, per seat on a shared unit; a plan's is per period
-- (month or year). A bundle's cost is its items' cost, the unit's cost for its
-- hours or days, plus extra_cost — whatever the bundle costs on top (cleaning
-- after a meeting, a printed banner).

ALTER TABLE public.lettable_units
  ADD COLUMN cost_price numeric(12,0) NOT NULL DEFAULT 0
  CONSTRAINT lettable_units_cost_check CHECK (cost_price >= 0);
COMMENT ON COLUMN public.lettable_units.cost_price IS
  'Cost (HPP) per hour / day / month of the letting mode, per seat on a shared unit. For margin only; never posted.';

ALTER TABLE public.site_bundles
  ADD COLUMN extra_cost numeric(12,0) NOT NULL DEFAULT 0
  CONSTRAINT site_bundles_extra_cost_check CHECK (extra_cost >= 0);
COMMENT ON COLUMN public.site_bundles.extra_cost IS
  'Cost of the bundle beyond its items and unit (per bundle). For margin only.';

ALTER TABLE public.membership_plans
  ADD COLUMN cost_price numeric(12,0) NOT NULL DEFAULT 0
  CONSTRAINT membership_plans_cost_check CHECK (cost_price >= 0);
COMMENT ON COLUMN public.membership_plans.cost_price IS
  'Cost (HPP) per period of the plan — per month or per year. For margin only.';

ALTER TABLE public.memberships
  ADD COLUMN cost_price numeric(12,0) NOT NULL DEFAULT 0
  CONSTRAINT memberships_cost_check CHECK (cost_price >= 0);
COMMENT ON COLUMN public.memberships.cost_price IS
  'The plan''s cost per period, copied at sale like price. For margin only.';

-- A reservation copies its unit's cost when it is written, whoever writes it
-- (front office, register, event, portal), the way unit_price is copied.
ALTER TABLE public.unit_reservations
  ADD COLUMN unit_cost  numeric(12,0) NOT NULL DEFAULT 0
    CONSTRAINT unit_reservations_unit_cost_check CHECK (unit_cost >= 0),
  ADD COLUMN cost_total numeric(12,0) NOT NULL DEFAULT 0
    CONSTRAINT unit_reservations_cost_total_check CHECK (cost_total >= 0);
COMMENT ON COLUMN public.unit_reservations.cost_total IS
  'Cost of the unit for this booking (unit_cost × length × seats), plus a bundle''s extra cost. Items carry their own cost on reservation_items.';

CREATE FUNCTION public.unit_reservation_copy_cost()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_cost   numeric;
  v_units  numeric;
  v_age    interval;
BEGIN
  SELECT cost_price INTO v_cost FROM lettable_units WHERE id = NEW.unit_id;
  NEW.unit_cost := COALESCE(v_cost, 0);
  IF NEW.unit_cost = 0 THEN
    RETURN NEW;
  END IF;
  IF NEW.letting_mode = 'hourly' THEN
    v_units := EXTRACT(epoch FROM (NEW.ends_at - NEW.starts_at)) / 3600.0;
  ELSIF NEW.letting_mode = 'daily' THEN
    v_units := ceil(EXTRACT(epoch FROM (NEW.ends_at - NEW.starts_at)) / 86400.0);
  ELSE
    -- Contract months, counted the way a calendar counts them; a part month
    -- counts as one.
    v_age   := age(NEW.ends_at, NEW.starts_at);
    v_units := greatest(1, EXTRACT(year FROM v_age) * 12 + EXTRACT(month FROM v_age)
                          + CASE WHEN EXTRACT(day FROM v_age) > 0 THEN 1 ELSE 0 END);
  END IF;
  NEW.cost_total := NEW.cost_total + round(NEW.unit_cost * v_units * COALESCE(NEW.seats, 1));
  RETURN NEW;
END;
$function$;

CREATE TRIGGER unit_reservations_copy_cost
  BEFORE INSERT ON public.unit_reservations
  FOR EACH ROW EXECUTE FUNCTION public.unit_reservation_copy_cost();

-- ─── 2. Vouchers ────────────────────────────────────────────────────────────
--
-- A voucher belongs to one site, has a code the desk types, and is either a
-- percentage (optionally capped) or a fixed amount. It says what it can be
-- used on, from when to when, the least the bill must come to, and how many
-- times it can be used in all. Uses are counted from the transactions that
-- name it — never stored as a counter, which would drift from them.

CREATE TABLE public.site_vouchers (
  id                  uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id             uuid          NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  code                text          NOT NULL,
  name                text,
  kind                text          NOT NULL,
  value               numeric(12,2) NOT NULL,
  max_discount        numeric(12,0),
  min_spend           numeric(12,0) NOT NULL DEFAULT 0,
  applies_bookings    boolean       NOT NULL DEFAULT true,
  applies_sales       boolean       NOT NULL DEFAULT true,
  applies_memberships boolean       NOT NULL DEFAULT true,
  valid_from          date,
  valid_until         date,
  max_uses            integer,
  status              text          NOT NULL DEFAULT 'active',
  notes               text,
  created_by          uuid          REFERENCES public.users(id) ON DELETE SET NULL,
  created_at          timestamptz   NOT NULL DEFAULT now(),
  updated_at          timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT site_vouchers_code_check   CHECK (code ~ '^[A-Z0-9][A-Z0-9-]{2,31}$'),
  CONSTRAINT site_vouchers_kind_check   CHECK (kind IN ('percent', 'amount')),
  CONSTRAINT site_vouchers_value_check  CHECK (value > 0 AND (kind <> 'percent' OR value <= 100)),
  CONSTRAINT site_vouchers_cap_check    CHECK (max_discount IS NULL OR (kind = 'percent' AND max_discount > 0)),
  CONSTRAINT site_vouchers_min_check    CHECK (min_spend >= 0),
  CONSTRAINT site_vouchers_scope_check  CHECK (applies_bookings OR applies_sales OR applies_memberships),
  CONSTRAINT site_vouchers_window_check CHECK (valid_from IS NULL OR valid_until IS NULL OR valid_until >= valid_from),
  CONSTRAINT site_vouchers_uses_check   CHECK (max_uses IS NULL OR max_uses > 0),
  CONSTRAINT site_vouchers_status_check CHECK (status IN ('active', 'retired'))
);

CREATE UNIQUE INDEX site_vouchers_site_code_key ON public.site_vouchers (site_id, code);

COMMENT ON TABLE public.site_vouchers IS
  'Discount codes per site: percent (optionally capped) or a fixed amount, with scope, validity, minimum spend and a use limit. Uses are counted from the transactions naming it. Service-role only.';

CREATE TRIGGER site_vouchers_set_updated_at BEFORE UPDATE ON public.site_vouchers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.site_vouchers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_vouchers FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_vouchers TO service_role;

-- What a transaction was discounted by. discount_amount is the sum of every
-- discount on it (member, voucher, manual); discount_note says which, in
-- words, as the desk saw it. The price the transaction carries is already net.

ALTER TABLE public.unit_reservations
  ADD COLUMN discount_amount numeric(12,0) NOT NULL DEFAULT 0
    CONSTRAINT unit_reservations_discount_check CHECK (discount_amount >= 0),
  ADD COLUMN discount_note   text,
  ADD COLUMN voucher_id      uuid REFERENCES public.site_vouchers(id) ON DELETE RESTRICT;

ALTER TABLE public.site_sales
  ADD COLUMN discount_amount numeric(12,0) NOT NULL DEFAULT 0
    CONSTRAINT site_sales_discount_check CHECK (discount_amount >= 0),
  ADD COLUMN discount_note   text,
  ADD COLUMN voucher_id      uuid REFERENCES public.site_vouchers(id) ON DELETE RESTRICT;

-- memberships.price is per period, net; discount_amount is per period too, so
-- price + discount_amount is what the plan would have cost.
ALTER TABLE public.memberships
  ADD COLUMN discount_amount numeric(12,0) NOT NULL DEFAULT 0
    CONSTRAINT memberships_discount_amount_check CHECK (discount_amount >= 0),
  ADD COLUMN discount_note   text,
  ADD COLUMN voucher_id      uuid REFERENCES public.site_vouchers(id) ON DELETE RESTRICT;

CREATE INDEX idx_unit_reservations_voucher ON public.unit_reservations (voucher_id) WHERE voucher_id IS NOT NULL;
CREATE INDEX idx_site_sales_voucher        ON public.site_sales (voucher_id)        WHERE voucher_id IS NOT NULL;
CREATE INDEX idx_memberships_voucher       ON public.memberships (voucher_id)       WHERE voucher_id IS NOT NULL;

-- How many times a voucher has been used, by transactions still standing.
CREATE FUNCTION public.voucher_uses(p_voucher_id uuid, p_except uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE sql
 STABLE
AS $function$
  SELECT (
    (SELECT count(*) FROM unit_reservations
      WHERE voucher_id = p_voucher_id AND status NOT IN ('cancelled', 'expired')
        AND id IS DISTINCT FROM p_except)
  + (SELECT count(*) FROM site_sales
      WHERE voucher_id = p_voucher_id AND status <> 'void'
        AND id IS DISTINCT FROM p_except)
  + (SELECT count(*) FROM memberships
      WHERE voucher_id = p_voucher_id AND status <> 'cancelled'
        AND id IS DISTINCT FROM p_except)
  )::integer;
$function$;

-- The voucher is checked where it is attached, under a lock on the voucher,
-- so two desks cannot both spend its last use. The amount it takes off is
-- the server action's arithmetic; what this guards is that the voucher may be
-- used here, now, once more.
CREATE FUNCTION public.voucher_use_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_v     site_vouchers%ROWTYPE;
  v_site  uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_scope boolean;
BEGIN
  IF NEW.voucher_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.voucher_id IS NOT DISTINCT FROM OLD.voucher_id THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_v FROM site_vouchers WHERE id = NEW.voucher_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'voucher_not_found' USING ERRCODE = 'P0001';
  END IF;

  IF TG_TABLE_NAME = 'unit_reservations' THEN
    SELECT site_id INTO v_site FROM lettable_units WHERE id = NEW.unit_id;
    v_scope := v_v.applies_bookings;
  ELSIF TG_TABLE_NAME = 'site_sales' THEN
    v_site  := NEW.site_id;
    v_scope := v_v.applies_sales;
  ELSE
    v_site  := NEW.site_id;
    v_scope := v_v.applies_memberships;
  END IF;

  IF v_v.site_id IS DISTINCT FROM v_site THEN
    RAISE EXCEPTION 'voucher_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_v.status <> 'active' THEN
    RAISE EXCEPTION 'voucher_retired' USING ERRCODE = 'P0001';
  END IF;
  IF NOT v_scope THEN
    RAISE EXCEPTION 'voucher_wrong_scope' USING ERRCODE = 'P0001';
  END IF;
  IF (v_v.valid_from IS NOT NULL AND v_today < v_v.valid_from)
     OR (v_v.valid_until IS NOT NULL AND v_today > v_v.valid_until) THEN
    RAISE EXCEPTION 'voucher_out_of_window' USING ERRCODE = 'P0001';
  END IF;
  IF v_v.max_uses IS NOT NULL AND voucher_uses(v_v.id, NEW.id) >= v_v.max_uses THEN
    RAISE EXCEPTION 'voucher_used_up' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER unit_reservations_voucher_guard
  BEFORE INSERT OR UPDATE OF voucher_id ON public.unit_reservations
  FOR EACH ROW EXECUTE FUNCTION public.voucher_use_guard();
CREATE TRIGGER site_sales_voucher_guard
  BEFORE INSERT OR UPDATE OF voucher_id ON public.site_sales
  FOR EACH ROW EXECUTE FUNCTION public.voucher_use_guard();
CREATE TRIGGER memberships_voucher_guard
  BEFORE INSERT OR UPDATE OF voucher_id ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.voucher_use_guard();

-- ─── 3. Flex: the membership's quota, actually used ─────────────────────────
--
-- pass_units: how much of the booking the membership covers — days for a
-- daily unit (day passes), hours for an hourly one (meeting-room hours),
-- counted per seat. That part is free; the rest is charged.
--
-- The quota is per Jakarta calendar month of the booking's start, the month
-- membership_usage has always counted in. It is checked under a lock on the
-- membership, so two bookings at once cannot both take the last day.

ALTER TABLE public.unit_reservations
  ADD COLUMN pass_units numeric(10,2) NOT NULL DEFAULT 0
  CONSTRAINT unit_reservations_pass_units_check CHECK (pass_units >= 0);
COMMENT ON COLUMN public.unit_reservations.pass_units IS
  'Days (daily unit) or hours (hourly unit) of this booking covered by the membership''s monthly quota, per seat summed. Free; the rest is charged.';

CREATE FUNCTION public.membership_pass_guard()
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

  v_from := date_trunc('month', NEW.starts_at AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  v_to   := (date_trunc('month', NEW.starts_at AT TIME ZONE 'Asia/Jakarta') + interval '1 month') AT TIME ZONE 'Asia/Jakarta';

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

CREATE TRIGGER unit_reservations_pass_guard
  BEFORE INSERT OR UPDATE OF pass_units ON public.unit_reservations
  FOR EACH ROW EXECUTE FUNCTION public.membership_pass_guard();

-- Usage now means quota used: what bookings took from the membership, not
-- every booking that named it. A booking charged at the full (member) price
-- used nothing.
CREATE OR REPLACE FUNCTION public.membership_usage(p_membership_id uuid, p_month date)
 RETURNS TABLE (meeting_room_hours numeric, day_passes integer)
 LANGUAGE sql
 STABLE
AS $function$
  WITH bounds AS (
    SELECT (date_trunc('month', p_month::timestamp) AT TIME ZONE 'Asia/Jakarta')                       AS from_ts,
           ((date_trunc('month', p_month::timestamp) + interval '1 month') AT TIME ZONE 'Asia/Jakarta') AS to_ts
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

COMMENT ON FUNCTION public.membership_usage(uuid, date) IS
  'Quota used in a Jakarta calendar month: the pass_units of bookings under the membership. Never stored as a balance.';

-- ─── 4. Payment methods ─────────────────────────────────────────────────────
--
-- The list mirrors PAYMENT_METHODS in src/lib/coworking/payment-methods.ts.
-- NULL on a payment means it was recorded before methods were (history).

ALTER TABLE public.sites
  ADD COLUMN payment_methods text[] NOT NULL
    DEFAULT ARRAY['cash', 'transfer', 'qris', 'card', 'ewallet']::text[]
  CONSTRAINT sites_payment_methods_check CHECK (
    cardinality(payment_methods) >= 1
    AND payment_methods <@ ARRAY['cash', 'transfer', 'qris', 'card', 'ewallet']::text[]
  );
COMMENT ON COLUMN public.sites.payment_methods IS
  'Payment methods this site accepts: cash, transfer, qris, card, ewallet.';

ALTER TABLE public.reservation_payments
  ADD COLUMN payment_method text
  CONSTRAINT reservation_payments_method_check
    CHECK (payment_method IN ('cash', 'transfer', 'qris', 'card', 'ewallet'));
ALTER TABLE public.folio_payments
  ADD COLUMN payment_method text
  CONSTRAINT folio_payments_method_check
    CHECK (payment_method IN ('cash', 'transfer', 'qris', 'card', 'ewallet'));
ALTER TABLE public.site_sales
  ADD COLUMN payment_method text
  CONSTRAINT site_sales_method_check
    CHECK (payment_method IN ('cash', 'transfer', 'qris', 'card', 'ewallet'));
ALTER TABLE public.membership_periods
  ADD COLUMN payment_method text
  CONSTRAINT membership_periods_method_check
    CHECK (payment_method IN ('cash', 'transfer', 'qris', 'card', 'ewallet'));

CREATE FUNCTION public.check_payment_method(p_site_id uuid, p_method text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
AS $function$
BEGIN
  IF p_method IS NULL OR NOT EXISTS (
    SELECT 1 FROM sites WHERE id = p_site_id AND p_method = ANY (payment_methods)
  ) THEN
    RAISE EXCEPTION 'payment_method_not_accepted' USING ERRCODE = 'P0001';
  END IF;
END;
$function$;

-- Each payment path keeps its function; these wrap it, in the same
-- transaction, to check the method against the site and write it on the row
-- the payment made. Wrapping rather than rewriting leaves the money logic —
-- already verified against production — exactly as it is.

CREATE FUNCTION public.record_reservation_payment_by(
  p_method text, p_reservation_id uuid, p_amount numeric DEFAULT NULL, p_paid_on date DEFAULT NULL,
  p_actor uuid DEFAULT NULL, p_instalment_id uuid DEFAULT NULL, p_notes text DEFAULT NULL
)
 RETURNS reservation_payments
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_site uuid;
  v_p    reservation_payments;
BEGIN
  SELECT u.site_id INTO v_site
    FROM unit_reservations r JOIN lettable_units u ON u.id = r.unit_id
   WHERE r.id = p_reservation_id;
  PERFORM check_payment_method(v_site, p_method);
  v_p := record_reservation_payment(p_reservation_id, p_amount, p_paid_on, p_actor, p_instalment_id, p_notes);
  UPDATE reservation_payments SET payment_method = p_method WHERE id = v_p.id RETURNING * INTO v_p;
  RETURN v_p;
END;
$function$;

CREATE FUNCTION public.record_folio_payment_by(
  p_method text, p_site_id uuid, p_site_member_id uuid, p_group_id uuid,
  p_amount numeric, p_paid_on date DEFAULT NULL, p_notes text DEFAULT NULL, p_actor uuid DEFAULT NULL
)
 RETURNS folio_payments
 LANGUAGE plpgsql
AS $function$
DECLARE v_p folio_payments;
BEGIN
  PERFORM check_payment_method(p_site_id, p_method);
  v_p := record_folio_payment(p_site_id, p_site_member_id, p_group_id, p_amount, p_paid_on, p_notes, p_actor);
  UPDATE folio_payments SET payment_method = p_method WHERE id = v_p.id RETURNING * INTO v_p;
  RETURN v_p;
END;
$function$;

CREATE FUNCTION public.settle_site_sale_payment_by(p_method text, p_sale_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS site_sales
 LANGUAGE plpgsql
AS $function$
DECLARE v_s site_sales;
BEGIN
  PERFORM check_payment_method((SELECT site_id FROM site_sales WHERE id = p_sale_id), p_method);
  v_s := settle_site_sale_payment(p_sale_id, p_actor);
  UPDATE site_sales SET payment_method = p_method WHERE id = v_s.id RETURNING * INTO v_s;
  RETURN v_s;
END;
$function$;

-- settle_membership_period_payment stamps paid_at = now(), the transaction's
-- time, so the periods this call settled are exactly those with paid_at =
-- now() and no method yet.
CREATE FUNCTION public.settle_membership_payment_by(p_method text, p_membership_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE v_count integer;
BEGIN
  PERFORM check_payment_method((SELECT site_id FROM memberships WHERE id = p_membership_id), p_method);
  v_count := settle_membership_payment(p_membership_id, p_actor);
  UPDATE membership_periods SET payment_method = p_method
   WHERE membership_id = p_membership_id AND paid_at = now() AND payment_method IS NULL;
  RETURN v_count;
END;
$function$;

-- Money received at a site in a date range (Jakarta), by method. Reads the
-- payment rows; NULL is 'unrecorded' (payments taken before 5 Dec 2026).
CREATE FUNCTION public.site_payments_by_method(p_site_id uuid, p_from date, p_to date)
 RETURNS TABLE (payment_method text, payments integer, amount numeric)
 LANGUAGE sql
 STABLE
AS $function$
  WITH money AS (
    SELECT rp.payment_method, rp.amount
      FROM reservation_payments rp
      JOIN unit_reservations r ON r.id = rp.reservation_id
      JOIN lettable_units u    ON u.id = r.unit_id
     WHERE u.site_id = p_site_id AND rp.paid_on BETWEEN p_from AND p_to
    UNION ALL
    SELECT fp.payment_method, fp.amount
      FROM folio_payments fp
     WHERE fp.site_id = p_site_id AND fp.paid_on BETWEEN p_from AND p_to
    UNION ALL
    SELECT s.payment_method, s.total
      FROM site_sales s
     WHERE s.site_id = p_site_id AND s.status = 'paid' AND s.total > 0
       AND NOT EXISTS (SELECT 1 FROM folio_charges c WHERE c.sale_id = s.id)
       AND (s.paid_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p_from AND p_to
    UNION ALL
    SELECT mp.payment_method, mp.amount
      FROM membership_periods mp
      JOIN memberships m ON m.id = mp.membership_id
     WHERE m.site_id = p_site_id AND mp.paid_at IS NOT NULL AND mp.amount > 0
       AND NOT EXISTS (SELECT 1 FROM folio_charges c WHERE c.membership_period_id = mp.id)
       AND (mp.paid_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p_from AND p_to
  )
  SELECT COALESCE(payment_method, 'unrecorded'), count(*)::integer, SUM(amount)
    FROM money
   GROUP BY 1
   ORDER BY 3 DESC;
$function$;

-- ─── 5. A walk-in sale's total is its lines less its discount ───────────────
--
-- Both functions as they were (md5 checked against production before this
-- was written), with the discount taken off. A sale discounted to nothing is
-- settled without posting: there is no money to move, and post_ledger_entries
-- takes no zero lines.

CREATE OR REPLACE FUNCTION public.settle_site_sale_payment(p_sale_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS site_sales
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_s     site_sales%ROWTYPE;
  v_lines numeric;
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

  SELECT COALESCE(round(SUM(qty * sell_price)), 0) INTO v_lines
    FROM site_sale_items WHERE sale_id = p_sale_id;
  IF v_lines <= 0 THEN
    RAISE EXCEPTION 'nothing_to_pay' USING ERRCODE = 'P0001';
  END IF;
  IF v_s.discount_amount > v_lines THEN
    RAISE EXCEPTION 'discount_exceeds_total' USING ERRCODE = 'P0001';
  END IF;
  v_total := v_lines - v_s.discount_amount;

  IF v_total > 0 THEN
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
  END IF;

  UPDATE site_sales
     SET status = 'paid', total = v_total, paid_at = now(), paid_by = p_actor
   WHERE id = p_sale_id
  RETURNING * INTO v_s;
  RETURN v_s;
END;
$function$;

CREATE OR REPLACE FUNCTION public.charge_sale_to_folio(p_sale_id uuid, p_site_member_id uuid, p_group_id uuid, p_actor uuid DEFAULT NULL)
 RETURNS folio_charges
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_s     site_sales%ROWTYPE;
  v_lines numeric;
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
  SELECT COALESCE(round(SUM(qty * sell_price)), 0) INTO v_lines FROM site_sale_items WHERE sale_id = p_sale_id;
  v_total := v_lines - v_s.discount_amount;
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

-- ─── Grants: service role only, as everywhere in the coworking schema ──────

REVOKE ALL ON FUNCTION public.unit_reservation_copy_cost()  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.voucher_uses(uuid, uuid)      FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.voucher_use_guard()           FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.membership_pass_guard()       FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.membership_usage(uuid, date)  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_payment_method(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_reservation_payment_by(text, uuid, numeric, date, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_folio_payment_by(text, uuid, uuid, uuid, numeric, date, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_site_sale_payment_by(text, uuid, uuid)  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_membership_payment_by(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_payments_by_method(uuid, date, date)      FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_site_sale_payment(uuid, uuid)           FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_sale_to_folio(uuid, uuid, uuid, uuid)   FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.voucher_uses(uuid, uuid)      TO service_role;
GRANT EXECUTE ON FUNCTION public.membership_usage(uuid, date)  TO service_role;
GRANT EXECUTE ON FUNCTION public.check_payment_method(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_reservation_payment_by(text, uuid, numeric, date, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_folio_payment_by(text, uuid, uuid, uuid, numeric, date, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_site_sale_payment_by(text, uuid, uuid)  TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_membership_payment_by(text, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.site_payments_by_method(uuid, date, date)      TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_site_sale_payment(uuid, uuid)           TO service_role;
GRANT EXECUTE ON FUNCTION public.charge_sale_to_folio(uuid, uuid, uuid, uuid)   TO service_role;
