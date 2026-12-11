-- ============================================================================
-- Guest list (owner, 11 Dec 2026).
--
-- A guest is someone who books without being a member — a meeting room, a
-- studio — and is not asked to make an account. Until now each booking held
-- the guest as typed text (tenant_name, tenant_contact), retyped on every
-- visit, with no list of who came. site_guests keeps them once per site.
--
-- Fields (owner): full name, nickname, company, phone, email, social media.
-- Required: full name and email only. One guest per email per site — the
-- email is how the same person is found again at the desk.
--
-- A guest who later registers becomes a site member ("Jadikan member"): the
-- row keeps site_member_id so the list shows where they went, and their
-- bookings get the member's account (done by the app, not here).
--
-- unit_reservations.guest_id: the guest a booking was for. tenant_name and
-- tenant_contact are still written as before, so every page that reads them
-- keeps working; guest_id is what ties visits together. ON DELETE SET NULL:
-- deleting a guest leaves their bookings with the typed name.
--
-- Access as site_members: service role only (the app checks site
-- permissions in its server actions, §19.6); RLS on with no policy, and the
-- grants revoked from anon and authenticated (§19.15).
-- ============================================================================

CREATE TABLE public.site_guests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id         uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  full_name       text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 200),
  nickname        text CHECK (nickname IS NULL OR length(nickname) <= 100),
  company         text CHECK (company IS NULL OR length(company) <= 200),
  phone           text CHECK (phone IS NULL OR length(phone) <= 50),
  email           text NOT NULL CHECK (email = lower(btrim(email)) AND email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  social_media    text CHECK (social_media IS NULL OR length(social_media) <= 200),
  notes           text CHECK (notes IS NULL OR length(notes) <= 2000),
  site_member_id  uuid REFERENCES public.site_members(id) ON DELETE SET NULL,
  created_by      uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (site_id, email)
);

COMMENT ON TABLE public.site_guests IS
  'Guests of a site: people who book without being members (a meeting room, a studio). Full name and email required; one per email per site. site_member_id once they became a member. Service-role only.';

CREATE INDEX site_guests_site_name_idx ON public.site_guests (site_id, lower(full_name));

CREATE TRIGGER site_guests_set_updated_at BEFORE UPDATE ON public.site_guests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.site_guests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_guests FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.site_guests TO service_role;

ALTER TABLE public.unit_reservations
  ADD COLUMN guest_id uuid REFERENCES public.site_guests(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.unit_reservations.guest_id IS
  'The guest (site_guests) a front-office booking was for, when the booker is not a member. tenant_name/tenant_contact still hold the name as typed.';

CREATE INDEX unit_reservations_guest_idx ON public.unit_reservations (guest_id) WHERE guest_id IS NOT NULL;
