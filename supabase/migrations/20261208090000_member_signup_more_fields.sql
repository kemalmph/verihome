-- ============================================================================
-- More standard member data on the signup form (owner, 6 Dec 2026):
-- nickname and birth year (both required on the form), the member's group
-- picked from the site's own groups, a social media account, a Telegram
-- account (typed, or connected through the Telegram Login Widget, which also
-- gives a verified user id), and a profile photo.
--
-- Kept where the other per-site member data lives: on site_members (what this
-- site records about its member) and, for what a person sent and staff have
-- not yet accepted, on site_member_applications. All nullable: members added
-- before, or by staff, have none of it.
--
-- photo_key is an object key in the PRIVATE R2 bucket, never a URL. It is read
-- only through /api/site/[id]/member-photo, which checks site.members.view and
-- answers with a short-lived link.
-- ============================================================================

ALTER TABLE public.site_members
  ADD COLUMN nickname     text CHECK (nickname IS NULL OR btrim(nickname) <> ''),
  ADD COLUMN birth_year   smallint CHECK (birth_year BETWEEN 1900 AND 2100),
  ADD COLUMN social_media text,
  ADD COLUMN telegram     text CHECK (telegram ~ '^[A-Za-z][A-Za-z0-9_]{4,31}$'),
  ADD COLUMN telegram_id  bigint CHECK (telegram_id > 0),
  ADD COLUMN photo_key    text;

COMMENT ON COLUMN public.site_members.nickname IS 'What the member is called at the site.';
COMMENT ON COLUMN public.site_members.birth_year IS 'Year only; the full date is not asked.';
COMMENT ON COLUMN public.site_members.social_media IS 'Free text, as the member gives it (handle and platform).';
COMMENT ON COLUMN public.site_members.telegram IS 'Telegram username without @ (5-32 letters, digits, underscore); t.me/<it> opens a chat.';
COMMENT ON COLUMN public.site_members.telegram_id IS
  'Telegram user id, set only from a login verified with the bot token (Telegram Login Widget, @cosystemcobot). Null when the username was typed.';
COMMENT ON COLUMN public.site_members.photo_key IS 'Object key in the private R2 bucket; read through the member-photo route.';

ALTER TABLE public.site_member_applications
  ADD COLUMN nickname     text,
  ADD COLUMN birth_year   smallint CHECK (birth_year BETWEEN 1900 AND 2100),
  ADD COLUMN group_id     uuid,
  ADD COLUMN social_media text,
  ADD COLUMN telegram     text CHECK (telegram ~ '^[A-Za-z][A-Za-z0-9_]{4,31}$'),
  ADD COLUMN telegram_id  bigint CHECK (telegram_id > 0),
  ADD COLUMN photo_key    text;

-- The group a person said they belong to: one of THIS site's groups. Groups
-- are archived rather than deleted; should one go, only the pointer is cleared.
ALTER TABLE public.site_member_applications
  ADD CONSTRAINT site_member_applications_group_fkey
  FOREIGN KEY (group_id, site_id) REFERENCES public.site_member_groups (id, site_id)
  ON DELETE SET NULL (group_id);

COMMENT ON COLUMN public.site_member_applications.group_id IS
  'The group chosen on the form; applied to the member on approval when they have none.';
