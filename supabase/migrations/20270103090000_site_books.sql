-- ============================================================================
-- Books per site, Tahap 0 (owner, 19 Dec 2026: K1, K2, K8, K9).
-- Design: docs/rencana-buku-per-site.md (approved by the owner, 19 Dec 2026,
-- with the reversing entries dated as the originals).
--
-- One ledger, one new column: ledger_entries.book_site_id. NULL is
-- Cosystem's book; a site id is the book of that third-party site
-- (sites.owner_id set). The money a third-party site takes is the
-- operator's, not Cosystem's, so it no longer lands in Cosystem's book.
--
-- The book is decided by the database, not by the caller: a BEFORE INSERT
-- trigger derives it from the record the entry names (reservation, payment,
-- period, membership, sale, folio). A reversing entry follows the book of the
-- entry it reverses. None of the 15 money functions is changed.
--
--   1. column, index, helpers (ledger_record_site, site_is_third_party,
--      ledger_entry_book) and the trigger;
--   2. post_ledger_entries refuses a set spanning two books (mixed_books);
--   3. sites.owner_id locked once the site has ledger entries;
--   4. once-only indexes on site records rebuilt with the book in the key;
--   5. Cosystem readers read the NULL book only; reservation_paid_total net
--      of credits (the RO10 correction adds a cash credit and a second debit);
--   6. readers for a site's own book;
--   7. the RO10 correction (K8): every entry of a third-party site's record in
--      the NULL book is reversed there, dated as the original, and posted
--      again in the site's book, dated as the original.
-- ============================================================================

-- ─── 1. the book column ─────────────────────────────────────────────────────

ALTER TABLE public.ledger_entries
  ADD COLUMN book_site_id uuid REFERENCES public.sites(id);

COMMENT ON COLUMN public.ledger_entries.book_site_id IS
  'Whose book: NULL = Cosystem; a site id = that third-party site''s own book (sites.owner_id set). Set by the ledger_entry_set_book trigger from the record the entry names; any value the caller sends is overwritten. A reversing entry keeps the book of the entry it reverses.';

CREATE INDEX idx_ledger_book ON public.ledger_entries (book_site_id, account, entry_date);

CREATE FUNCTION public.site_is_third_party(p_site_id uuid)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE((SELECT owner_id IS NOT NULL FROM sites WHERE id = p_site_id), false);
$$;

COMMENT ON FUNCTION public.site_is_third_party(uuid) IS
  'A site run for someone else (owner_id set, K1). Its money goes to its own book.';

-- The site a ledger entry's record belongs to, or NULL for entries about
-- properties, viewings, consultations, credits and expenses.
CREATE FUNCTION public.ledger_record_site(
  p_reservation_id uuid, p_reservation_payment_id uuid, p_reservation_period_id uuid,
  p_membership_id uuid, p_membership_period_id uuid, p_site_sale_id uuid,
  p_folio_charge_id uuid, p_folio_payment_id uuid, p_folio_adjustment_id uuid
) RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(
    (SELECT u.site_id FROM unit_reservations r JOIN lettable_units u ON u.id = r.unit_id
      WHERE r.id = COALESCE(
        p_reservation_id,
        (SELECT reservation_id FROM reservation_payments WHERE id = p_reservation_payment_id),
        (SELECT reservation_id FROM reservation_periods  WHERE id = p_reservation_period_id))),
    (SELECT m.site_id FROM memberships m
      WHERE m.id = COALESCE(
        p_membership_id,
        (SELECT membership_id FROM membership_periods WHERE id = p_membership_period_id))),
    (SELECT site_id FROM site_sales     WHERE id = p_site_sale_id),
    (SELECT site_id FROM folio_charges  WHERE id = p_folio_charge_id),
    (SELECT site_id FROM folio_payments WHERE id = p_folio_payment_id),
    (SELECT c.site_id FROM folio_adjustments a JOIN folio_charges c ON c.id = a.charge_id
      WHERE a.id = p_folio_adjustment_id)
  );
$$;

-- The book an entry goes to: the reversed entry's book for a reversal;
-- otherwise the record's site when that site is a third party; else NULL.
CREATE FUNCTION public.ledger_entry_book(
  p_reversed_by uuid,
  p_reservation_id uuid, p_reservation_payment_id uuid, p_reservation_period_id uuid,
  p_membership_id uuid, p_membership_period_id uuid, p_site_sale_id uuid,
  p_folio_charge_id uuid, p_folio_payment_id uuid, p_folio_adjustment_id uuid
) RETURNS uuid
LANGUAGE plpgsql STABLE
AS $$
DECLARE
  v_site uuid;
BEGIN
  IF p_reversed_by IS NOT NULL THEN
    RETURN (SELECT book_site_id FROM ledger_entries WHERE id = p_reversed_by);
  END IF;
  v_site := ledger_record_site(p_reservation_id, p_reservation_payment_id, p_reservation_period_id,
    p_membership_id, p_membership_period_id, p_site_sale_id,
    p_folio_charge_id, p_folio_payment_id, p_folio_adjustment_id);
  IF v_site IS NOT NULL AND site_is_third_party(v_site) THEN
    RETURN v_site;
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.ledger_entry_set_book()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.book_site_id := ledger_entry_book(NEW.reversed_by,
    NEW.reservation_id, NEW.reservation_payment_id, NEW.reservation_period_id,
    NEW.membership_id, NEW.membership_period_id, NEW.site_sale_id,
    NEW.folio_charge_id, NEW.folio_payment_id, NEW.folio_adjustment_id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER ledger_entry_set_book BEFORE INSERT ON public.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.ledger_entry_set_book();

-- ─── 2. one book per set ────────────────────────────────────────────────────
-- Same signature and body as before, plus the mixed_books refusal. Every set
-- is balanced and in one book, so every book balances by itself.

CREATE OR REPLACE FUNCTION public.post_ledger_entries(p_entries jsonb)
 RETURNS SETOF ledger_entries
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_debits numeric; v_credits numeric; v_count int; v_books int;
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

  -- The book each entry will get from ledger_entry_set_book, worked out the
  -- same way before anything is written.
  SELECT COUNT(DISTINCT COALESCE(ledger_entry_book(
           (e->>'reversed_by')::uuid,
           (e->>'reservation_id')::uuid, (e->>'reservation_payment_id')::uuid, (e->>'reservation_period_id')::uuid,
           (e->>'membership_id')::uuid, (e->>'membership_period_id')::uuid, (e->>'site_sale_id')::uuid,
           (e->>'folio_charge_id')::uuid, (e->>'folio_payment_id')::uuid, (e->>'folio_adjustment_id')::uuid),
         '00000000-0000-0000-0000-000000000000'::uuid))
    INTO v_books
    FROM jsonb_array_elements(p_entries) e;
  IF v_books > 1 THEN
    RAISE EXCEPTION 'mixed_books: one set of entries must stay in one book (Cosystem or one site), got % books', v_books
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

-- ─── 3. owner_id locked once there are entries ──────────────────────────────
-- Changing a site from Cosystem's own to a third party (or back) after money
-- was posted would leave a payment in one book and its recognition in the
-- other. Changing one owner for another keeps the same book and is allowed.

CREATE FUNCTION public.site_has_ledger_entries(p_site_id uuid)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (SELECT 1 FROM ledger_entries WHERE book_site_id = p_site_id)
      OR EXISTS (SELECT 1 FROM ledger_entries l JOIN unit_reservations r ON r.id = l.reservation_id
                   JOIN lettable_units u ON u.id = r.unit_id WHERE u.site_id = p_site_id)
      OR EXISTS (SELECT 1 FROM ledger_entries l JOIN membership_periods mp ON mp.id = l.membership_period_id
                   JOIN memberships m ON m.id = mp.membership_id WHERE m.site_id = p_site_id)
      OR EXISTS (SELECT 1 FROM ledger_entries l JOIN memberships m ON m.id = l.membership_id WHERE m.site_id = p_site_id)
      OR EXISTS (SELECT 1 FROM ledger_entries l JOIN site_sales s ON s.id = l.site_sale_id WHERE s.site_id = p_site_id)
      OR EXISTS (SELECT 1 FROM ledger_entries l JOIN folio_charges c ON c.id = l.folio_charge_id WHERE c.site_id = p_site_id)
      OR EXISTS (SELECT 1 FROM ledger_entries l JOIN folio_payments p ON p.id = l.folio_payment_id WHERE p.site_id = p_site_id);
$$;

CREATE FUNCTION public.site_book_lock()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF (OLD.owner_id IS NULL) <> (NEW.owner_id IS NULL) AND site_has_ledger_entries(OLD.id) THEN
    RAISE EXCEPTION 'site_book_locked: % already has ledger entries in % book; whether it is run for a third party can no longer change',
      OLD.name, CASE WHEN OLD.owner_id IS NULL THEN 'Cosystem''s' ELSE 'its own' END
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER site_book_locked BEFORE UPDATE OF owner_id ON public.sites
  FOR EACH ROW EXECUTE FUNCTION public.site_book_lock();

-- ─── 4. once-only indexes, per book ─────────────────────────────────────────
-- A real double post always lands in the same book (the database chooses it)
-- and is still refused; only a correction puts one record in two books.

DROP INDEX public.ledger_once_per_reservation;
CREATE UNIQUE INDEX ledger_once_per_reservation ON public.ledger_entries
  (event_type, reservation_id, account, direction, COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE reservation_id IS NOT NULL AND reservation_payment_id IS NULL AND reservation_period_id IS NULL
    AND event_type = ANY (ARRAY['reservation_payment_received'::text, 'reservation_revenue_earned'::text, 'reservation_refund_issued'::text]);

DROP INDEX public.ledger_once_per_reservation_payment;
CREATE UNIQUE INDEX ledger_once_per_reservation_payment ON public.ledger_entries
  (event_type, reservation_payment_id, account, direction, COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE reservation_payment_id IS NOT NULL;

DROP INDEX public.ledger_once_per_reservation_period;
CREATE UNIQUE INDEX ledger_once_per_reservation_period ON public.ledger_entries
  (event_type, reservation_period_id, account, direction, COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE reservation_period_id IS NOT NULL;

DROP INDEX public.ledger_once_per_membership_period;
CREATE UNIQUE INDEX ledger_once_per_membership_period ON public.ledger_entries
  (event_type, membership_period_id, account, direction, COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE membership_period_id IS NOT NULL
    AND event_type = ANY (ARRAY['membership_payment_received'::text, 'membership_revenue_earned'::text]);

DROP INDEX public.ledger_once_per_site_sale;
CREATE UNIQUE INDEX ledger_once_per_site_sale ON public.ledger_entries
  (event_type, site_sale_id, account, direction, COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE site_sale_id IS NOT NULL;

DROP INDEX public.ledger_once_per_folio_charge;
CREATE UNIQUE INDEX ledger_once_per_folio_charge ON public.ledger_entries
  (event_type, folio_charge_id, account, direction, COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE folio_charge_id IS NOT NULL;

DROP INDEX public.ledger_once_per_folio_payment;
CREATE UNIQUE INDEX ledger_once_per_folio_payment ON public.ledger_entries
  (event_type, folio_payment_id, account, direction, COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE folio_payment_id IS NOT NULL;

DROP INDEX public.ledger_once_per_folio_adjustment;
CREATE UNIQUE INDEX ledger_once_per_folio_adjustment ON public.ledger_entries
  (event_type, folio_adjustment_id, account, direction, COALESCE(book_site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE folio_adjustment_id IS NOT NULL;

-- ─── 5. Cosystem readers: the NULL book only ────────────────────────────────
-- Same signatures (no new overloads, §19.2); only the WHERE changes.

CREATE OR REPLACE FUNCTION public.ledger_balances(p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(account text, kind text, debits numeric, credits numeric, balance numeric)
 LANGUAGE sql
 STABLE
AS $function$
  SELECT
    l.account,
    ledger_account_kind(l.account),
    COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0),
    COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0),
    CASE WHEN ledger_account_kind(l.account) IN ('asset','expense')
      THEN COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0)
         - COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0)
      ELSE COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0)
         - COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0)
    END
  FROM ledger_entries l
  WHERE l.book_site_id IS NULL
    AND (p_from IS NULL OR l.entry_date >= p_from)
    AND (p_to   IS NULL OR l.entry_date <  p_to)
  GROUP BY l.account;
$function$;

CREATE OR REPLACE FUNCTION public.ledger_gbv(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE(SUM(amount), 0)
    FROM ledger_entries
   WHERE book_site_id IS NULL
     AND account = 'cash' AND direction = 'debit'
     AND event_type IN ('booking_payment_received',
                        'consultation_payment_received',
                        'viewing_deposit_received')
     AND (p_from IS NULL OR entry_date >= p_from)
     AND (p_to   IS NULL OR entry_date <  p_to);
$function$;

CREATE OR REPLACE FUNCTION public.ledger_revenue_by_stream(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(account text, amount numeric, entry_count bigint)
 LANGUAGE sql
 STABLE
AS $function$
  SELECT l.account,
         COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0)
       - COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0),
         COUNT(*) FILTER (WHERE l.direction = 'credit')
    FROM ledger_entries l
   WHERE l.book_site_id IS NULL
     AND ledger_account_kind(l.account) = 'income'
     AND (p_from IS NULL OR l.entry_date >= p_from)
     AND (p_to   IS NULL OR l.entry_date <  p_to)
   GROUP BY l.account;
$function$;

CREATE OR REPLACE FUNCTION public.ledger_monthly_revenue(p_months integer DEFAULT 12)
 RETURNS TABLE(month date, account text, amount numeric)
 LANGUAGE sql
 STABLE
AS $function$
  SELECT date_trunc('month', l.entry_date)::date,
         l.account,
         COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0)
       - COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0)
    FROM ledger_entries l
   WHERE l.book_site_id IS NULL
     AND ledger_account_kind(l.account) = 'income'
     AND l.entry_date >= date_trunc('month', now()) - make_interval(months => p_months - 1)
   GROUP BY 1, 2
   ORDER BY 1;
$function$;

CREATE OR REPLACE FUNCTION public.ledger_property_performance(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(property_id uuid, revenue numeric, owner_payable numeric, gbv numeric, booking_count bigint)
 LANGUAGE sql
 STABLE
AS $function$
  SELECT l.property_id,
         COALESCE(SUM(CASE WHEN ledger_account_kind(l.account) = 'income'
                           THEN CASE WHEN l.direction='credit' THEN l.amount ELSE -l.amount END
                      END), 0),
         COALESCE(SUM(CASE WHEN l.account = 'owner_payable'
                           THEN CASE WHEN l.direction='credit' THEN l.amount ELSE -l.amount END
                      END), 0),
         COALESCE(SUM(CASE WHEN l.account='cash' AND l.direction='debit'
                            AND l.event_type IN ('booking_payment_received',
                                                 'consultation_payment_received',
                                                 'viewing_deposit_received')
                           THEN l.amount END), 0),
         COUNT(DISTINCT l.booking_id) FILTER (WHERE l.event_type = 'booking_payment_received')
    FROM ledger_entries l
   WHERE l.book_site_id IS NULL
     AND l.property_id IS NOT NULL
     AND (p_from IS NULL OR l.entry_date >= p_from)
     AND (p_to   IS NULL OR l.entry_date <  p_to)
   GROUP BY l.property_id;
$function$;

-- Paid so far on a reservation, in whichever book: cash debits less cash
-- credits of reservation_payment_received. A correction (a reversing credit
-- and a repost) nets to the payment, not twice the payment.
CREATE OR REPLACE FUNCTION public.reservation_paid_total(p_reservation_id uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount ELSE -amount END), 0)
    FROM ledger_entries
   WHERE reservation_id = p_reservation_id
     AND event_type = 'reservation_payment_received'
     AND account = 'cash';
$function$;

-- ─── 6. a site's own book ───────────────────────────────────────────────────
-- service_role only (§19.15); the server checks site.revenue first.

CREATE FUNCTION public.ledger_balances_for_site(p_site_id uuid, p_from timestamptz, p_to timestamptz)
RETURNS TABLE(account text, kind text, debits numeric, credits numeric, balance numeric)
LANGUAGE sql STABLE
AS $$
  SELECT
    l.account,
    ledger_account_kind(l.account),
    COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0),
    COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0),
    CASE WHEN ledger_account_kind(l.account) IN ('asset','expense')
      THEN COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0)
         - COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0)
      ELSE COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0)
         - COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0)
    END
  FROM ledger_entries l
  WHERE l.book_site_id = p_site_id
    AND (p_from IS NULL OR l.entry_date >= p_from)
    AND (p_to   IS NULL OR l.entry_date <  p_to)
  GROUP BY l.account;
$$;

CREATE FUNCTION public.ledger_revenue_by_month_for_site(p_site_id uuid, p_months integer)
RETURNS TABLE(month date, account text, amount numeric)
LANGUAGE sql STABLE
AS $$
  SELECT date_trunc('month', l.entry_date AT TIME ZONE 'Asia/Jakarta')::date,
         l.account,
         COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'credit'), 0)
       - COALESCE(SUM(l.amount) FILTER (WHERE l.direction = 'debit'),  0)
    FROM ledger_entries l
   WHERE l.book_site_id = p_site_id
     AND ledger_account_kind(l.account) = 'income'
     AND l.entry_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta')
                          - make_interval(months => GREATEST(p_months, 1) - 1)) AT TIME ZONE 'Asia/Jakarta'
   GROUP BY 1, 2
   ORDER BY 1;
$$;

-- The integrity checks of one site book (§14, per book): what the book says
-- against what the site's own records carry in the ledger, whichever book.
-- A mismatch means an entry of this site sits in another book, or an entry of
-- another record sits in this one.
CREATE FUNCTION public.ledger_site_book_checks(p_site_id uuid)
RETURNS TABLE(check_id text, ledger numeric, expected numeric)
LANGUAGE sql STABLE
AS $$
  WITH book AS (
    SELECT * FROM ledger_entries WHERE book_site_id = p_site_id
  ), mine AS (
    SELECT l.* FROM ledger_entries l
     WHERE ledger_record_site(l.reservation_id, l.reservation_payment_id, l.reservation_period_id,
             l.membership_id, l.membership_period_id, l.site_sale_id,
             l.folio_charge_id, l.folio_payment_id, l.folio_adjustment_id) = p_site_id
  )
  SELECT 'balance',
         COALESCE((SELECT SUM(amount) FROM book WHERE direction = 'debit'), 0),
         COALESCE((SELECT SUM(amount) FROM book WHERE direction = 'credit'), 0)
  UNION ALL
  SELECT 'unearned',
         COALESCE((SELECT SUM(CASE WHEN direction='credit' THEN amount ELSE -amount END) FROM book WHERE account = 'unearned_revenue'), 0),
         COALESCE((SELECT SUM(CASE WHEN direction='credit' THEN amount ELSE -amount END) FROM mine WHERE account = 'unearned_revenue'), 0)
  UNION ALL
  SELECT 'receivable',
         COALESCE((SELECT SUM(CASE WHEN direction='debit' THEN amount ELSE -amount END) FROM book WHERE account = 'accounts_receivable'), 0),
         COALESCE((SELECT SUM(CASE WHEN direction='debit' THEN amount ELSE -amount END) FROM mine WHERE account = 'accounts_receivable'), 0);
$$;

COMMENT ON FUNCTION public.ledger_site_book_checks(uuid) IS
  'Integrity of one site book: balance (debits vs credits), and unearned revenue and receivables of the book against the same accounts of every entry naming this site''s records. Run for third-party sites from /admin.';

REVOKE ALL ON FUNCTION public.ledger_balances_for_site(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ledger_balances_for_site(uuid, timestamptz, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.ledger_revenue_by_month_for_site(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ledger_revenue_by_month_for_site(uuid, integer) TO service_role;
REVOKE ALL ON FUNCTION public.ledger_site_book_checks(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ledger_site_book_checks(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.ledger_record_site(uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ledger_record_site(uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.ledger_entry_book(uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ledger_entry_book(uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.site_is_third_party(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_is_third_party(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.site_has_ledger_entries(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_has_ledger_entries(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.ledger_entry_set_book() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_book_lock() FROM PUBLIC, anon, authenticated;

-- ─── 7. the RO10 correction (K8) ────────────────────────────────────────────
-- Every entry that names a third-party site's record, sits in Cosystem's book
-- and is neither a reversal nor reversed: reversed in Cosystem's book and
-- posted again in the site's book, both dated as the original (owner, 19 Dec
-- 2026). Grouped by the transaction that wrote them (created_at), so each
-- set is balanced. Run once and dropped.

CREATE FUNCTION public.rebook_third_party_site_entries()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  v_group record;
  v_moved integer := 0;
  v_left integer;
BEGIN
  FOR v_group IN
    WITH stray AS (
      SELECT l.*, ledger_record_site(l.reservation_id, l.reservation_payment_id, l.reservation_period_id,
               l.membership_id, l.membership_period_id, l.site_sale_id,
               l.folio_charge_id, l.folio_payment_id, l.folio_adjustment_id) AS rec_site
        FROM ledger_entries l
       WHERE l.book_site_id IS NULL
         AND l.reversed_by IS NULL
         AND NOT EXISTS (SELECT 1 FROM ledger_entries r WHERE r.reversed_by = l.id)
    )
    SELECT s.created_at, s.rec_site, st.name AS site_name,
           jsonb_agg(to_jsonb(s) ORDER BY s.id) AS rows
      FROM stray s JOIN sites st ON st.id = s.rec_site
     WHERE s.rec_site IS NOT NULL AND site_is_third_party(s.rec_site)
     GROUP BY s.created_at, s.rec_site, st.name
     ORDER BY s.created_at
  LOOP
    -- Reversal in Cosystem's book (the trigger keeps it there: reversed_by).
    PERFORM post_ledger_entries((
      SELECT jsonb_agg(jsonb_build_object(
        'entry_date', e->>'entry_date', 'event_type', e->>'event_type', 'account', e->>'account',
        'direction', CASE WHEN e->>'direction' = 'debit' THEN 'credit' ELSE 'debit' END,
        'amount', e->>'amount',
        'property_id', e->>'property_id', 'user_id', e->>'user_id', 'owner_id', e->>'owner_id',
        'reservation_id', e->>'reservation_id', 'membership_id', e->>'membership_id',
        'membership_period_id', e->>'membership_period_id',
        'reservation_payment_id', e->>'reservation_payment_id', 'reservation_period_id', e->>'reservation_period_id',
        'site_sale_id', e->>'site_sale_id', 'folio_charge_id', e->>'folio_charge_id',
        'folio_payment_id', e->>'folio_payment_id', 'folio_adjustment_id', e->>'folio_adjustment_id',
        'description', 'Koreksi: dipindah ke buku ' || v_group.site_name || ' (keputusan owner 19 Des 2026)',
        'reversed_by', e->>'id'))
      FROM jsonb_array_elements(v_group.rows) e));
    -- The same entries in the site's book (the trigger puts them there).
    PERFORM post_ledger_entries((
      SELECT jsonb_agg(jsonb_build_object(
        'entry_date', e->>'entry_date', 'event_type', e->>'event_type', 'account', e->>'account',
        'direction', e->>'direction', 'amount', e->>'amount',
        'property_id', e->>'property_id', 'user_id', e->>'user_id', 'owner_id', e->>'owner_id',
        'reservation_id', e->>'reservation_id', 'membership_id', e->>'membership_id',
        'membership_period_id', e->>'membership_period_id',
        'reservation_payment_id', e->>'reservation_payment_id', 'reservation_period_id', e->>'reservation_period_id',
        'site_sale_id', e->>'site_sale_id', 'folio_charge_id', e->>'folio_charge_id',
        'folio_payment_id', e->>'folio_payment_id', 'folio_adjustment_id', e->>'folio_adjustment_id',
        'description', e->>'description', 'created_by', e->>'created_by'))
      FROM jsonb_array_elements(v_group.rows) e));
    v_moved := v_moved + jsonb_array_length(v_group.rows);
  END LOOP;

  -- Nothing of a third-party site may be left un-reversed in Cosystem's book.
  SELECT COUNT(*) INTO v_left
    FROM ledger_entries l
   WHERE l.book_site_id IS NULL AND l.reversed_by IS NULL
     AND NOT EXISTS (SELECT 1 FROM ledger_entries r WHERE r.reversed_by = l.id)
     AND site_is_third_party(ledger_record_site(l.reservation_id, l.reservation_payment_id, l.reservation_period_id,
           l.membership_id, l.membership_period_id, l.site_sale_id,
           l.folio_charge_id, l.folio_payment_id, l.folio_adjustment_id));
  IF v_left > 0 THEN
    RAISE EXCEPTION 'rebook incomplete: % entries of third-party sites still in Cosystem''s book', v_left;
  END IF;
  RETURN v_moved;
END;
$$;

DO $$
DECLARE
  v_moved integer;
  v_row record;
BEGIN
  v_moved := rebook_third_party_site_entries();
  RAISE NOTICE 'site books: % entries moved from Cosystem''s book to their site''s book', v_moved;
  FOR v_row IN
    SELECT COALESCE(s.name, 'Cosystem') AS book, l.account,
           SUM(CASE WHEN l.direction = 'debit' THEN l.amount ELSE -l.amount END) AS net_debit
      FROM ledger_entries l LEFT JOIN sites s ON s.id = l.book_site_id
     GROUP BY 1, 2 ORDER BY 1, 2
  LOOP
    RAISE NOTICE 'book % · % · net debit %', v_row.book, v_row.account, v_row.net_debit;
  END LOOP;
  -- Every book balances by itself.
  IF EXISTS (
    SELECT 1 FROM ledger_entries GROUP BY book_site_id
    HAVING SUM(CASE WHEN direction = 'debit' THEN amount ELSE -amount END) <> 0
  ) THEN
    RAISE EXCEPTION 'site books: a book does not balance after the correction';
  END IF;
END;
$$;

DROP FUNCTION public.rebook_third_party_site_entries();
