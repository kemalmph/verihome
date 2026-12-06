-- ============================================================================
-- Owner, 6 Dec 2026:
--   1. sign in with a username as well as an email;
--   2. a username and password chosen on the member signup form;
--   3. folio statements and payment reminders through Telegram (WhatsApp is
--      no longer offered; rows already sent that way stay as history);
--   4. a logo, a header photo and a hero picture (e.g. the exterior) per site, photos per unit and per site
--      facility, and floor-plan images.
--
-- Every image is an object key in the PRIVATE R2 bucket, never a URL, read
-- only through a route that checks access first (as member photos are).
-- ============================================================================

-- ─── 1. usernames ───────────────────────────────────────────────────────────
-- One username per account, unique without regard to case. Lower-case only
-- is enforced here so the unique index is the plain column.
ALTER TABLE public.users
  ADD COLUMN username text CHECK (username ~ '^[a-z][a-z0-9_.]{2,29}$');
CREATE UNIQUE INDEX users_username_key ON public.users (username);
COMMENT ON COLUMN public.users.username IS
  'Sign-in name, lower case, 3-30 letters/digits/underscore/dot, starting with a letter. The login form resolves it to the email server-side.';

-- ─── 2. username and password on the signup form ────────────────────────────
-- The password is never stored: only a bcrypt hash, handed to the auth
-- service as password_hash when the application is accepted, then cleared.
ALTER TABLE public.site_member_applications
  ADD COLUMN username      text CHECK (username ~ '^[a-z][a-z0-9_.]{2,29}$'),
  ADD COLUMN password_hash text CHECK (password_hash IS NULL OR password_hash ~ '^\$2[aby]\$');
COMMENT ON COLUMN public.site_member_applications.username IS
  'Username the person chose; given to the account on approval if still free and the account has none.';
COMMENT ON COLUMN public.site_member_applications.password_hash IS
  'bcrypt hash of the password the person chose; used only when approval creates a new account, then set to null.';

-- ─── 3. Telegram for statements and reminders ───────────────────────────────
ALTER TABLE public.folio_statement_sends
  DROP CONSTRAINT folio_statement_sends_channel_check,
  ADD  CONSTRAINT folio_statement_sends_channel_check
    CHECK (channel IN ('email', 'whatsapp', 'telegram')),
  ADD COLUMN purpose text NOT NULL DEFAULT 'statement' CHECK (purpose IN ('statement', 'reminder')),
  DROP CONSTRAINT folio_statement_sends_auto_month,
  ADD  CONSTRAINT folio_statement_sends_auto_month
    CHECK (trigger <> 'auto' OR (period_month IS NOT NULL AND channel IN ('email', 'telegram')));

-- One automatic send per folio, month, channel and purpose.
DROP INDEX public.folio_statement_sends_auto_once;
CREATE UNIQUE INDEX folio_statement_sends_auto_once
  ON public.folio_statement_sends (site_id, COALESCE(site_member_id, group_id), period_month, channel, purpose)
  WHERE trigger = 'auto' AND status IN ('sending', 'sent');

COMMENT ON TABLE public.folio_statement_sends IS
  'Folio statements and payment reminders sent by email or Telegram (whatsapp: history only); the token opens the public statement page. Service-role only.';

-- ─── 4. site images ─────────────────────────────────────────────────────────
ALTER TABLE public.sites
  ADD COLUMN logo_key   text,
  ADD COLUMN header_key text,
  ADD COLUMN hero_key   text;
COMMENT ON COLUMN public.sites.logo_key IS 'Site logo: object key in the private R2 bucket.';
COMMENT ON COLUMN public.sites.header_key IS 'Site header photo (a wide banner): object key in the private R2 bucket.';
COMMENT ON COLUMN public.sites.hero_key IS 'Site hero picture, e.g. the building exterior: object key in the private R2 bucket.';

-- Photos of a unit, of one of the site's facilities (site_amenities), and
-- floor plans of the site. Each row belongs to exactly one thing on its own
-- site: the composite keys make a photo of another site's unit impossible,
-- and removing the unit or the facility removes its photos.
CREATE TABLE public.site_photos (
  id           uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id      uuid        NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  kind         text        NOT NULL CHECK (kind IN ('unit', 'amenity', 'floor_plan')),
  unit_id      uuid,
  amenity_id   uuid,
  storage_key  text        NOT NULL UNIQUE,
  caption      text        CHECK (caption IS NULL OR length(caption) <= 200),
  sort_order   integer     NOT NULL DEFAULT 0,
  created_by   uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_photos_target CHECK (
    (kind = 'unit'       AND unit_id IS NOT NULL AND amenity_id IS NULL) OR
    (kind = 'amenity'    AND amenity_id IS NOT NULL AND unit_id IS NULL) OR
    (kind = 'floor_plan' AND unit_id IS NULL AND amenity_id IS NULL)),
  CONSTRAINT site_photos_unit_fkey
    FOREIGN KEY (unit_id, site_id) REFERENCES public.lettable_units (id, site_id) ON DELETE CASCADE,
  CONSTRAINT site_photos_amenity_fkey
    FOREIGN KEY (site_id, amenity_id) REFERENCES public.site_amenities (site_id, amenity_id) ON DELETE CASCADE
);
CREATE INDEX site_photos_site_idx ON public.site_photos (site_id, kind, sort_order, created_at);
CREATE INDEX site_photos_unit_idx ON public.site_photos (unit_id) WHERE unit_id IS NOT NULL;

COMMENT ON TABLE public.site_photos IS
  'Photos of units and site facilities, and floor plans. storage_key is in the private R2 bucket; read through /api/site/[id]/photo. Service-role only.';

ALTER TABLE public.site_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_photos FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.site_photos TO service_role;
