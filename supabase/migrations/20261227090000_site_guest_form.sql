-- ============================================================================
-- Guests fill in their own details by QR (owner, 11 Dec 2026).
--
-- A site gets one public guest form: /daftar-tamu/[token], opened from a QR
-- code at the desk. What the guest sends goes straight onto the guest list
-- (site_guests, 20261225090000) — no approval, because a guest holds no
-- right: no account, no booking, no money. A typed email already on the list
-- only fills that guest's blank fields, never overwrites what the desk wrote.
--
--   sites.guest_form_token  the link's key, random, 20–64 URL-safe characters;
--                           null until staff make the form. Replacing it kills
--                           the old link and every printed QR.
--   sites.guest_form_open   whether the link takes submissions.
--   site_guests.source      'desk' (added by staff or a booking) or 'form'
--                           (the guest themselves); also caps the public form
--                           at a number of new guests an hour.
-- ============================================================================

ALTER TABLE public.sites
  ADD COLUMN guest_form_token text UNIQUE CHECK (guest_form_token IS NULL OR guest_form_token ~ '^[A-Za-z0-9_-]{20,64}$'),
  ADD COLUMN guest_form_open  boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.sites.guest_form_token IS
  'Key of the public guest form /daftar-tamu/[token] (QR at the desk); null until made. Replacing it revokes the old link.';
COMMENT ON COLUMN public.sites.guest_form_open IS
  'Whether the public guest form takes submissions.';

ALTER TABLE public.site_guests
  ADD COLUMN source text NOT NULL DEFAULT 'desk' CHECK (source IN ('desk', 'form'));

COMMENT ON COLUMN public.site_guests.source IS
  'desk: added by staff or by a booking; form: the guest filled the public guest form.';

CREATE INDEX site_guests_form_recent_idx ON public.site_guests (site_id, created_at) WHERE source = 'form';
