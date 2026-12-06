-- ============================================================================
-- Owner, 6 Dec 2026: the site details (on the site dashboard) gain an email,
-- the site's social media accounts and its contacts. Free text for the last
-- two — a site lists as many accounts and people as it likes, one per line.
-- Nullable, no backfill; sites stays service-role only (no new grants).
-- ============================================================================

ALTER TABLE public.sites
  ADD COLUMN email        text CHECK (email IS NULL OR (char_length(email) <= 254 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  ADD COLUMN social_media text CHECK (social_media IS NULL OR char_length(social_media) <= 2000),
  ADD COLUMN contact      text CHECK (contact IS NULL OR char_length(contact) <= 2000);

COMMENT ON COLUMN public.sites.email IS 'The site''s own email address, shown in its details.';
COMMENT ON COLUMN public.sites.social_media IS 'The site''s social media accounts, free text (one per line).';
COMMENT ON COLUMN public.sites.contact IS 'Contacts for the site — people, phones, hours — free text.';
