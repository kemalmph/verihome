-- ============================================================================
-- Site members: a Cosystem user who is a member of one site.
--
-- The owner's definition (1 Dec 2026): a site member is a USER of Cosystem
-- assigned as a member at a site. Until now a membership could name a person
-- by typing — member_name on the membership itself — so the same person
-- signing up twice was two strangers, and nothing said "this person belongs
-- to this building" apart from a paid period.
--
-- Two things, kept apart on purpose:
--
--   site_members  WHO belongs to the site: one row per (site, user). It lasts
--                 while the relationship lasts, paid or not. Its status is
--                 the operator's ('active' / 'inactive'), not a date.
--   memberships   WHAT they bought: a plan for a period, with a price and a
--                 ledger behind it. Many per site member over time.
--
-- A membership now points at its site member (site_member_id). The pair
-- (site_member_id, site_id) references site_members(id, site_id), so a
-- membership cannot belong to a member of another site. Old rows that name a
-- person only by member_name keep working: site_member_id is nullable, and
-- the app writes it on every new membership.
--
-- member_name / member_contact on memberships stay, filled from the user when
-- the membership is created: create_unit_reservation_if_available reads them
-- to name the holder of a members-only booking (20261201200000).
--
-- Name, email and phone live on public.users — the person is one person
-- across sites. company_name and notes are this site's view of them.
--
-- Service-role only, like site_staff: RLS on, no policies, every grant
-- revoked (REVOKE FROM PUBLIC alone is not enough on Supabase, §19.15).
-- ============================================================================

CREATE TABLE public.site_members (
  id           uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id      uuid        NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  user_id      uuid        NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  status       text        NOT NULL DEFAULT 'active'
               CHECK (status IN ('active', 'inactive')),
  -- Who the invoice goes to when a company pays. The member is still a person.
  company_name text,
  notes        text,
  joined_on    date        NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Jakarta')::date),
  added_by     uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_members_site_user_key UNIQUE (site_id, user_id),
  -- Target of the composite foreign key from memberships.
  CONSTRAINT site_members_id_site_key UNIQUE (id, site_id)
);

COMMENT ON TABLE public.site_members IS
  'A Cosystem user who is a member of a site. One row per (site, user); memberships are the plans they buy. Service-role only.';

CREATE INDEX site_members_user_idx ON public.site_members (user_id);

CREATE TRIGGER site_members_set_updated_at BEFORE UPDATE ON public.site_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.site_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_members FROM PUBLIC, anon, authenticated;

-- ─── memberships → site member ──────────────────────────────────────────────

ALTER TABLE public.memberships ADD COLUMN site_member_id uuid;
ALTER TABLE public.memberships
  ADD CONSTRAINT memberships_site_member_fkey
  FOREIGN KEY (site_member_id, site_id) REFERENCES public.site_members (id, site_id)
  ON DELETE RESTRICT;
CREATE INDEX idx_memberships_site_member ON public.memberships (site_member_id);

COMMENT ON COLUMN public.memberships.site_member_id IS
  'The site member who holds it. Same site enforced by the composite key. Null only on rows written before site_members existed.';

-- ─── Backfill ───────────────────────────────────────────────────────────────
-- A membership that already names an account makes that account a member of
-- its site. Rows with only a typed name stay as they are: there is no user to
-- attach them to, and inventing one would be guessing.

INSERT INTO public.site_members (site_id, user_id, company_name, joined_on)
SELECT DISTINCT ON (m.site_id, m.user_id) m.site_id, m.user_id, m.company_name, m.starts_on
  FROM public.memberships m
 WHERE m.user_id IS NOT NULL
 ORDER BY m.site_id, m.user_id, m.starts_on
ON CONFLICT (site_id, user_id) DO NOTHING;

UPDATE public.memberships m
   SET site_member_id = sm.id
  FROM public.site_members sm
 WHERE m.user_id IS NOT NULL
   AND sm.site_id = m.site_id AND sm.user_id = m.user_id
   AND m.site_member_id IS NULL;
