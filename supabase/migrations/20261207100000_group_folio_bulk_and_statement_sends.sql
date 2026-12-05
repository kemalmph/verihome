-- ============================================================================
-- Group memberships to the company folio in bulk, and folio statements sent
-- by email / WhatsApp (owner, 5 Dec 2026).
--
-- 1. charge_group_memberships_to_folio — put many of a group's memberships on
--    the GROUP's folio in one transaction: all of them or none. Each goes
--    through charge_membership_to_folio, the function that charges a single
--    one, so the months, the credit limit (checked cumulatively under the
--    group's row lock) and the ledger are exactly as one at a time. Until now
--    that could only be done member by member from each profile.
--
-- 2. folio_statement_sends — every statement sent: to whom, through which
--    channel, for which period, how much was owed, and whether it went. Each
--    carries an unguessable token for the public statement page
--    (/tagihan/<token>) the message links to; members have no login.
--    Owner's choice: email is sent automatically each month (cron, from the
--    1st) plus a manual button; WhatsApp is a prepared message the staff send
--    themselves (no WhatsApp API is connected), recorded as 'prepared'.
--    Once per folio per month: an automatic send claims its month BEFORE the
--    email goes out ('sending'), so a second cron run cannot send it twice;
--    a failure frees the month for a retry.
--
-- 3. sites.folio_statement_auto — the monthly automatic email per site, on by
--    default.
--
-- §19.2: no existing function is replaced. Service-role only (§19.15).
-- ============================================================================

-- ─── 1. bulk group memberships → group folio ────────────────────────────────

CREATE FUNCTION public.charge_group_memberships_to_folio(p_group_id uuid, p_membership_ids uuid[], p_actor uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_site  uuid;
  v_count integer := 0;
  m       record;
BEGIN
  SELECT site_id INTO v_site FROM site_member_groups WHERE id = p_group_id;
  IF v_site IS NULL THEN
    RAISE EXCEPTION 'folio_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF p_membership_ids IS NULL OR cardinality(p_membership_ids) = 0 THEN
    RAISE EXCEPTION 'nothing_selected' USING ERRCODE = 'P0001';
  END IF;
  -- Every id must be a membership billed to THIS group (and so this site).
  IF (SELECT count(*) FROM memberships
       WHERE id = ANY (p_membership_ids) AND group_id = p_group_id AND site_id = v_site)
     <> cardinality(ARRAY(SELECT DISTINCT unnest(p_membership_ids))) THEN
    RAISE EXCEPTION 'membership_not_found' USING ERRCODE = 'P0001';
  END IF;

  FOR m IN SELECT id, membership_code FROM memberships
            WHERE id = ANY (p_membership_ids) ORDER BY membership_code LOOP
    BEGIN
      PERFORM charge_membership_to_folio(m.id, NULL, p_group_id, p_actor);
    EXCEPTION WHEN OTHERS THEN
      -- Name the membership; the whole batch rolls back.
      RAISE EXCEPTION '%', SQLERRM USING ERRCODE = 'P0001', DETAIL = m.membership_code;
    END;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.charge_group_memberships_to_folio(uuid, uuid[], uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.charge_group_memberships_to_folio(uuid, uuid[], uuid) TO service_role;

-- ─── 2. statements sent ─────────────────────────────────────────────────────

CREATE TABLE public.folio_statement_sends (
  id              uuid          NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id         uuid          NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  site_member_id  uuid,
  group_id        uuid,
  channel         text          NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  trigger         text          NOT NULL CHECK (trigger IN ('auto', 'manual')),
  -- Automatic sends: the month they are for (its first day, Jakarta).
  period_month    date          CHECK (period_month IS NULL OR extract(day FROM period_month) = 1),
  period_from     date          NOT NULL,
  period_to       date          NOT NULL CHECK (period_to >= period_from),
  recipient       text          NOT NULL,
  amount          numeric(12,0) NOT NULL,
  -- The public statement link. Random; never derived from an id.
  token           text          NOT NULL UNIQUE CHECK (length(token) >= 32),
  expires_at      timestamptz   NOT NULL,
  status          text          NOT NULL CHECK (status IN ('sending', 'sent', 'failed', 'prepared')),
  error           text,
  provider_id     text,
  sent_by         uuid          REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT folio_statement_sends_one_holder CHECK (num_nonnulls(site_member_id, group_id) = 1),
  CONSTRAINT folio_statement_sends_member_fkey
    FOREIGN KEY (site_member_id, site_id) REFERENCES public.site_members (id, site_id) ON DELETE RESTRICT,
  CONSTRAINT folio_statement_sends_group_fkey
    FOREIGN KEY (group_id, site_id) REFERENCES public.site_member_groups (id, site_id) ON DELETE RESTRICT,
  CONSTRAINT folio_statement_sends_auto_month
    CHECK (trigger <> 'auto' OR (period_month IS NOT NULL AND channel = 'email'))
);
CREATE INDEX folio_statement_sends_member_idx ON public.folio_statement_sends (site_member_id, created_at DESC) WHERE site_member_id IS NOT NULL;
CREATE INDEX folio_statement_sends_group_idx  ON public.folio_statement_sends (group_id, created_at DESC)       WHERE group_id IS NOT NULL;
-- One automatic email per folio per month: claimed while sending, kept once sent.
CREATE UNIQUE INDEX folio_statement_sends_auto_once
  ON public.folio_statement_sends (site_id, COALESCE(site_member_id, group_id), period_month)
  WHERE trigger = 'auto' AND status IN ('sending', 'sent');

COMMENT ON TABLE public.folio_statement_sends IS
  'Folio statements sent by email or prepared for WhatsApp; the token opens the public statement page. Service-role only.';

ALTER TABLE public.folio_statement_sends ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.folio_statement_sends FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.folio_statement_sends TO service_role;

-- ─── 3. per-site switch ─────────────────────────────────────────────────────

ALTER TABLE public.sites
  ADD COLUMN folio_statement_auto boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.sites.folio_statement_auto IS
  'Email each folio with a balance owed its statement once a month (cron, from the 1st, Jakarta).';
