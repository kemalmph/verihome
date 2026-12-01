-- ============================================================================
-- Remove the dummy members made by dummy-members.sql — and nothing else.
--
-- One transaction: if any step is refused, nothing is removed. The likely
-- refusal is a ledger entry: if someone marked a dummy membership or booking
-- paid, ledger_entries points at it and the append-only ledger cannot let it
-- go. That is the right outcome — reverse the journal first, then rerun.
-- ============================================================================

BEGIN;

CREATE TEMP TABLE dummy_users ON COMMIT DROP AS
  SELECT id FROM auth.users
   WHERE email LIKE '%@dev.cosystem.co'
     AND raw_app_meta_data ->> 'dev_seed' = 'true';

CREATE TEMP TABLE dummy_memberships ON COMMIT DROP AS
  SELECT id FROM memberships
   WHERE membership_code LIKE 'MB-DEV-%'
      OR user_id IN (SELECT id FROM dummy_users);

-- Bookings made for dummy members while developing.
DELETE FROM unit_reservations
 WHERE membership_id IN (SELECT id FROM dummy_memberships)
    OR user_id IN (SELECT id FROM dummy_users);

DELETE FROM memberships WHERE id IN (SELECT id FROM dummy_memberships);
DELETE FROM site_members WHERE user_id IN (SELECT id FROM dummy_users);

-- Dummy groups, unless a real member or membership still points at one.
DELETE FROM site_member_groups gr
 WHERE gr.name LIKE '% · dummy'
   AND NOT EXISTS (SELECT 1 FROM site_members sm WHERE sm.group_id = gr.id)
   AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.group_id = gr.id);

-- Dummy plans, unless something real was sold from one.
DELETE FROM membership_plans p
 WHERE p.name LIKE '% · dummy'
   AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.plan_id = p.id);

DELETE FROM public.users WHERE id IN (SELECT id FROM dummy_users);
DELETE FROM auth.identities WHERE user_id IN (SELECT id FROM dummy_users);
DELETE FROM auth.users WHERE id IN (SELECT id FROM dummy_users);

COMMIT;
