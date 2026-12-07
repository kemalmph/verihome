-- ============================================================================
-- Member profile becomes account data — docs/rencana-panel-member.md, phase 1
-- ("B. Data member jadi data akun"; owner, 7 Dec 2026).
--
-- Until now each site kept its own copy of a member's personal data on
-- site_members: nickname, gender, profession, birth year, social media,
-- Telegram and photo. They belong to the person, not to the site: filled in
-- once, shown at every site they are a member of, and changed by the person
-- at /account/profil.
--
--   1. The columns are added to public.users with the same CHECKs as on
--      site_members, plus profile_updated_at (when the person last changed
--      their own profile; set only by /account/profil).
--   2. Backfill, per person and per column: the non-null value of the
--      site_members row updated last, and only into a users column that is
--      still empty. Telegram travels as a pair (username + verified id); a
--      verified id from any site wins over a typed username from another.
--      The number of people whose sites disagree is reported before and
--      after; the migration fails if any site value was left behind.
--   3. The site_members columns STAY, marked deprecated, for the deploy
--      window (code deployed before this migration still reads them). They
--      are dropped in phase 7. company_name, status, joined_on, group_id,
--      notes, added_by and credit_limit are the site's relationship with the
--      person and stay on site_members for good.
--   4. users_ever_signed_in(ids): which accounts have ever signed in. Site
--      staff may edit an account's profile only while it has not (the person
--      has not claimed it yet); auth.users is not readable by service_role,
--      hence a SECURITY DEFINER function.
--
-- site_member_applications is unchanged: it is what a person typed into a
-- form. Accepting one copies into users, filling blanks only.
--
-- Photos: keys already stored (prefixed with a site id) stay valid; only the
-- pointer moves. The staff route /api/site/[id]/member-photo now reads
-- users.photo_key, still behind site.members.view and only for a member of
-- that site. New uploads by the person are keyed by account.
-- ============================================================================

-- ─── 1. columns on users ────────────────────────────────────────────────────
ALTER TABLE public.users
  ADD COLUMN nickname           text     CONSTRAINT users_nickname_check CHECK (nickname IS NULL OR btrim(nickname) <> ''),
  ADD COLUMN gender             text     CONSTRAINT users_gender_check CHECK (gender IN ('male', 'female')),
  ADD COLUMN profession         text,
  ADD COLUMN birth_year         smallint CONSTRAINT users_birth_year_check CHECK (birth_year BETWEEN 1900 AND 2100),
  ADD COLUMN social_media       text,
  ADD COLUMN telegram           text     CONSTRAINT users_telegram_check CHECK (telegram ~ '^[A-Za-z][A-Za-z0-9_]{4,31}$'),
  ADD COLUMN telegram_id        bigint   CONSTRAINT users_telegram_id_check CHECK (telegram_id > 0),
  ADD COLUMN photo_key          text,
  ADD COLUMN profile_updated_at timestamptz;

COMMENT ON COLUMN public.users.nickname IS 'What the person likes to be called; shown at every site they are a member of.';
COMMENT ON COLUMN public.users.gender IS 'male / female, or null when not given.';
COMMENT ON COLUMN public.users.profession IS 'Free text, as the person gives it.';
COMMENT ON COLUMN public.users.birth_year IS 'Year only; the full date is not asked.';
COMMENT ON COLUMN public.users.social_media IS 'Free text, as the person gives it (handle and platform).';
COMMENT ON COLUMN public.users.telegram IS 'Telegram username without @ (5-32 letters, digits, underscore); t.me/<it> opens a chat.';
COMMENT ON COLUMN public.users.telegram_id IS
  'Telegram user id, set only from a login verified with the bot token (Telegram Login Widget, @cosystemcobot). Null when the username was typed. Statements and reminders are sent only to this id.';
COMMENT ON COLUMN public.users.photo_key IS
  'Profile photo: object key in the private R2 bucket (member-photos/<site>/… from before 20261216090000, account-photos/<user>/… after). Read through an access-checked route only.';
COMMENT ON COLUMN public.users.profile_updated_at IS
  'When the person last changed their own profile at /account/profil. Null: never.';

-- ─── 2. backfill ────────────────────────────────────────────────────────────
-- Both functions stay until phase 7 drops the old columns, so the backfill
-- can be run again by hand after the new code is live, to pick up what the
-- old code wrote to site_members in the deploy window. A second run fills
-- only what is still empty and never touches a profile the person has
-- edited themselves (profile_updated_at set).

-- Per field: how many people's sites disagree (more than one distinct value
-- across their site_members rows), and how many people have an account value
-- that differs from at least one of their site values (the site copies that
-- did not win the backfill).
CREATE FUNCTION public.member_profile_conflicts()
 RETURNS TABLE(field text, sites_disagree integer, account_differs integer)
 LANGUAGE sql STABLE
 SET search_path = public, pg_temp
AS $function$
  WITH vals AS (
    SELECT sm.user_id, x.field, x.site_value, x.account_value
      FROM site_members sm
      JOIN users u ON u.id = sm.user_id
     CROSS JOIN LATERAL (VALUES
       (1, 'nickname',     sm.nickname,             u.nickname),
       (2, 'gender',       sm.gender,               u.gender),
       (3, 'profession',   sm.profession,           u.profession),
       (4, 'birth_year',   sm.birth_year::text,     u.birth_year::text),
       (5, 'social_media', sm.social_media,         u.social_media),
       (6, 'telegram',     lower(sm.telegram),      lower(u.telegram)),
       (7, 'telegram_id',  sm.telegram_id::text,    u.telegram_id::text),
       (8, 'photo_key',    sm.photo_key,            u.photo_key)
     ) AS x(n, field, site_value, account_value)
     WHERE x.site_value IS NOT NULL
  ), per_person AS (
    SELECT field, user_id,
           count(DISTINCT site_value) > 1 AS disagree,
           bool_or(account_value IS NOT NULL AND account_value <> site_value) AS differs
      FROM vals GROUP BY field, user_id
  )
  SELECT f.field,
         COALESCE(sum(p.disagree::int), 0)::integer,
         COALESCE(sum(p.differs::int), 0)::integer
    FROM unnest(ARRAY['nickname', 'gender', 'profession', 'birth_year', 'social_media',
                      'telegram', 'telegram_id', 'photo_key']) WITH ORDINALITY AS f(field, n)
    LEFT JOIN per_person p ON p.field = f.field
   GROUP BY f.field, f.n
   ORDER BY f.n;
$function$;

CREATE FUNCTION public.backfill_member_profile_to_account()
 RETURNS TABLE(field text, filled integer)
 LANGUAGE plpgsql
 SET search_path = public, pg_temp
AS $function$
DECLARE
  v_col text;
  v_n   integer;
BEGIN
  FOREACH v_col IN ARRAY ARRAY['nickname', 'gender', 'profession', 'birth_year', 'social_media', 'photo_key'] LOOP
    EXECUTE format($q$
      WITH latest AS (
        SELECT DISTINCT ON (sm.user_id) sm.user_id, sm.%1$I AS v
          FROM site_members sm
         WHERE sm.%1$I IS NOT NULL
         ORDER BY sm.user_id, sm.updated_at DESC, sm.created_at DESC, sm.id
      )
      UPDATE users u SET %1$I = l.v
        FROM latest l
       WHERE u.id = l.user_id AND u.%1$I IS NULL AND u.profile_updated_at IS NULL
    $q$, v_col);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    field := v_col; filled := v_n; RETURN NEXT;
  END LOOP;

  -- Telegram, as a pair. A verified id (from the Telegram button) wins over
  -- a typed username at another site, however recent; among verified ones,
  -- and among typed ones, the row updated last. Only into an account with
  -- no Telegram at all.
  WITH latest AS (
    SELECT DISTINCT ON (sm.user_id) sm.user_id, sm.telegram, sm.telegram_id
      FROM site_members sm
     WHERE sm.telegram IS NOT NULL OR sm.telegram_id IS NOT NULL
     ORDER BY sm.user_id, (sm.telegram_id IS NOT NULL) DESC, sm.updated_at DESC, sm.created_at DESC, sm.id
  )
  UPDATE users u SET telegram = l.telegram, telegram_id = l.telegram_id
    FROM latest l
   WHERE u.id = l.user_id AND u.telegram IS NULL AND u.telegram_id IS NULL
     AND u.profile_updated_at IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  field := 'telegram'; filled := v_n; RETURN NEXT;
END;
$function$;

REVOKE ALL ON FUNCTION public.member_profile_conflicts() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.backfill_member_profile_to_account() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_profile_conflicts() TO service_role;
GRANT EXECUTE ON FUNCTION public.backfill_member_profile_to_account() TO service_role;

DO $$
DECLARE
  r record;
  v_missing integer;
BEGIN
  FOR r IN SELECT * FROM public.member_profile_conflicts() LOOP
    RAISE NOTICE 'before: %: sites disagree for % people; account differs for %', r.field, r.sites_disagree, r.account_differs;
  END LOOP;
  FOR r IN SELECT * FROM public.backfill_member_profile_to_account() LOOP
    RAISE NOTICE 'backfill: % filled for % people', r.field, r.filled;
  END LOOP;
  FOR r IN SELECT * FROM public.member_profile_conflicts() LOOP
    RAISE NOTICE 'after: %: sites disagree for % people; account differs from a site for % (latest won)', r.field, r.sites_disagree, r.account_differs;
  END LOOP;

  -- Nothing left behind: everyone with a value at some site has one on
  -- their account.
  SELECT count(*) INTO v_missing
    FROM public.users u
   WHERE EXISTS (
     SELECT 1 FROM public.site_members sm
      WHERE sm.user_id = u.id
        AND (   (sm.nickname     IS NOT NULL AND u.nickname     IS NULL)
             OR (sm.gender       IS NOT NULL AND u.gender       IS NULL)
             OR (sm.profession   IS NOT NULL AND u.profession   IS NULL)
             OR (sm.birth_year   IS NOT NULL AND u.birth_year   IS NULL)
             OR (sm.social_media IS NOT NULL AND u.social_media IS NULL)
             OR (sm.photo_key    IS NOT NULL AND u.photo_key    IS NULL)
             OR ((sm.telegram IS NOT NULL OR sm.telegram_id IS NOT NULL)
                 AND u.telegram IS NULL AND u.telegram_id IS NULL)));
  IF v_missing > 0 THEN
    RAISE EXCEPTION 'member profile backfill left % accounts without a value their site has', v_missing;
  END IF;
END;
$$;

-- ─── 3. old columns: deprecated ─────────────────────────────────────────────
COMMENT ON COLUMN public.site_members.nickname     IS 'DEPRECATED (20261216090000): read users.nickname. Dropped in phase 7.';
COMMENT ON COLUMN public.site_members.gender       IS 'DEPRECATED (20261216090000): read users.gender. Dropped in phase 7.';
COMMENT ON COLUMN public.site_members.profession   IS 'DEPRECATED (20261216090000): read users.profession. Dropped in phase 7.';
COMMENT ON COLUMN public.site_members.birth_year   IS 'DEPRECATED (20261216090000): read users.birth_year. Dropped in phase 7.';
COMMENT ON COLUMN public.site_members.social_media IS 'DEPRECATED (20261216090000): read users.social_media. Dropped in phase 7.';
COMMENT ON COLUMN public.site_members.telegram     IS 'DEPRECATED (20261216090000): read users.telegram. Dropped in phase 7.';
COMMENT ON COLUMN public.site_members.telegram_id  IS 'DEPRECATED (20261216090000): read users.telegram_id. Dropped in phase 7.';
COMMENT ON COLUMN public.site_members.photo_key    IS 'DEPRECATED (20261216090000): read users.photo_key. Dropped in phase 7.';

-- ─── 4. has the account ever signed in ──────────────────────────────────────
-- The ids, out of those given, whose account has signed in at least once.
-- SECURITY DEFINER because it reads auth.users, which service_role cannot
-- select; it answers only yes or no per id, nothing else of auth.users.
CREATE FUNCTION public.users_ever_signed_in(p_user_ids uuid[])
 RETURNS TABLE(user_id uuid)
 LANGUAGE sql STABLE
 SECURITY DEFINER
 SET search_path = public, pg_temp
AS $function$
  SELECT a.id FROM auth.users a
   WHERE a.id = ANY (p_user_ids) AND a.last_sign_in_at IS NOT NULL;
$function$;

REVOKE ALL ON FUNCTION public.users_ever_signed_in(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.users_ever_signed_in(uuid[]) TO service_role;
