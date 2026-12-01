-- ============================================================================
-- Member groups: a company (or any group) of site members, so memberships
-- can be managed for the whole group at once.
--
-- The owner's choice (1 Dec 2026): a group belongs to ONE site, and managing
-- it is bulk management — create, renew or settle memberships for every
-- chosen member of the group in one go, billed to the group. Each person
-- still holds their own membership with their own entitlement and quota, so
-- nothing about bookings (create_unit_reservation_if_available) or the ledger
-- (settle_membership_payment, membership_periods) changes. A shared-quota
-- group contract was considered and not chosen.
--
--   site_member_groups   the group: name, who the invoice goes to, contact.
--   site_members.group_id     a member is in at most one group.
--   memberships.group_id      the membership was sold to / billed to the group.
--
-- Both foreign keys are composite with site_id, onto (id, site_id), so a
-- member or a membership cannot point at another site's group.
--
-- Service-role only, like site_members: RLS on, no policies, every grant
-- revoked (§19.15).
-- ============================================================================

CREATE TABLE public.site_member_groups (
  id              uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id         uuid        NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  name            text        NOT NULL CHECK (btrim(name) <> ''),
  -- Legal name on the invoice, when it differs from the everyday name.
  billing_name    text,
  contact_name    text,
  contact_phone   text,
  contact_email   text,
  notes           text,
  status          text        NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active', 'archived')),
  created_by      uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_member_groups_id_site_key UNIQUE (id, site_id)
);

-- One name per site, ignoring case and surrounding spaces.
CREATE UNIQUE INDEX site_member_groups_site_name_key
  ON public.site_member_groups (site_id, lower(btrim(name)));

COMMENT ON TABLE public.site_member_groups IS
  'A company or other group of site members at one site; memberships are managed for it in bulk. Service-role only.';

CREATE TRIGGER site_member_groups_set_updated_at BEFORE UPDATE ON public.site_member_groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.site_member_groups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_member_groups FROM PUBLIC, anon, authenticated;

-- ─── members → group ────────────────────────────────────────────────────────

ALTER TABLE public.site_members ADD COLUMN group_id uuid;
ALTER TABLE public.site_members
  ADD CONSTRAINT site_members_group_fkey
  FOREIGN KEY (group_id, site_id) REFERENCES public.site_member_groups (id, site_id)
  ON DELETE RESTRICT;
CREATE INDEX site_members_group_idx ON public.site_members (group_id);

COMMENT ON COLUMN public.site_members.group_id IS
  'The group (company) this member belongs to at this site, if any. Same site enforced by the composite key.';

-- ─── memberships → group ────────────────────────────────────────────────────

ALTER TABLE public.memberships ADD COLUMN group_id uuid;
ALTER TABLE public.memberships
  ADD CONSTRAINT memberships_group_fkey
  FOREIGN KEY (group_id, site_id) REFERENCES public.site_member_groups (id, site_id)
  ON DELETE RESTRICT;
CREATE INDEX idx_memberships_group ON public.memberships (group_id);

COMMENT ON COLUMN public.memberships.group_id IS
  'Set when the membership was sold to and billed to a group. Stays when the member later leaves the group: it records who was billed, not who the member is with now.';
