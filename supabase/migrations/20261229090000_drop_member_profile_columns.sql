-- ============================================================================
-- Phase 7 of docs/rencana-panel-member.md: drop the old member profile
-- columns from site_members.
--
-- 20261216090000 moved a member's personal data (nickname, gender,
-- profession, birth year, social media, Telegram, photo) to public.users and
-- left the site_members copies in place, marked deprecated, for the deploy
-- window. Every reader and writer moved in that same PR (#69); nothing in the
-- app, in a database function, view, index or policy reads them now. On
-- production (13 Dec 2026, read-only check) not one site_members row holds a
-- value in any of them.
--
--   1. Guard: refuse if a site_members value would be lost — a non-null old
--      column whose account column is still empty. The 20261216090000
--      backfill filled those; this is the belt to its braces.
--   2. The two helpers that existed only for that backfill
--      (member_profile_conflicts, backfill_member_profile_to_account) read
--      these columns and go with them.
--   3. The columns go; their CHECK constraints go with them.
--
-- company_name, status, joined_on, group_id, notes, added_by and
-- credit_limit are the site's relationship with the person and stay.
-- site_member_applications keeps its own columns: they are what a person
-- typed into a form.
-- ============================================================================

-- ─── 1. guard ───────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_lost integer;
BEGIN
  SELECT count(*) INTO v_lost
    FROM public.site_members sm
    JOIN public.users u ON u.id = sm.user_id
   WHERE (sm.nickname     IS NOT NULL AND u.nickname     IS NULL)
      OR (sm.gender       IS NOT NULL AND u.gender       IS NULL)
      OR (sm.profession   IS NOT NULL AND u.profession   IS NULL)
      OR (sm.birth_year   IS NOT NULL AND u.birth_year   IS NULL)
      OR (sm.social_media IS NOT NULL AND u.social_media IS NULL)
      OR (sm.telegram     IS NOT NULL AND u.telegram     IS NULL AND u.telegram_id IS NULL)
      OR (sm.telegram_id  IS NOT NULL AND u.telegram_id  IS NULL)
      OR (sm.photo_key    IS NOT NULL AND u.photo_key    IS NULL);
  IF v_lost > 0 THEN
    RAISE EXCEPTION 'drop_member_profile_columns: % site_members rows hold a value the account does not have; run the 20261216090000 backfill first', v_lost;
  END IF;
END;
$$;

-- ─── 2. backfill helpers ────────────────────────────────────────────────────
DROP FUNCTION public.member_profile_conflicts();
DROP FUNCTION public.backfill_member_profile_to_account();

-- ─── 3. columns ─────────────────────────────────────────────────────────────
ALTER TABLE public.site_members
  DROP COLUMN nickname,
  DROP COLUMN gender,
  DROP COLUMN profession,
  DROP COLUMN birth_year,
  DROP COLUMN social_media,
  DROP COLUMN telegram,
  DROP COLUMN telegram_id,
  DROP COLUMN photo_key;
