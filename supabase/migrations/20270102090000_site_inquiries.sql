-- ============================================================================
-- Inquiries into Reception, Tahap 2 (owner, 19 Dec 2026).
--
-- A prospective tenant asks for a visit or a quote from the site's public
-- page /p/[slug]; staff follow it up from Reception and turn it into a
-- booking, a contract or a membership, or mark it lost with a reason.
--
-- Decided by the owner (K5): no account needed to ask — name, email and
-- WhatsApp — and the person goes on the site's guest list (site_guests), with
-- the new source 'marketplace'. Decided (K6): commission is charged only on
-- online payments (Tahap 4), so nothing here computes or stores commission.
-- source says where an inquiry came from, for reports only; 'agent' is kept
-- for the prospective tenant's AI agent that will write here later.
--
-- Same access shape as site_guests: RLS on, no policy, no grant to anon or
-- authenticated. The public form and the staff pages write through server
-- actions with the service role, each checking what it needs first.
-- ============================================================================

ALTER TABLE public.site_guests DROP CONSTRAINT site_guests_source_check;
ALTER TABLE public.site_guests ADD CONSTRAINT site_guests_source_check
  CHECK (source = ANY (ARRAY['desk'::text, 'form'::text, 'marketplace'::text]));

-- Composite keys for the composite foreign keys below: an inquiry can only
-- name a guest, unit or plan of its own site.
ALTER TABLE public.site_guests ADD CONSTRAINT site_guests_id_site_key UNIQUE (id, site_id);
ALTER TABLE public.membership_plans ADD CONSTRAINT membership_plans_id_site_key UNIQUE (id, site_id);
-- lettable_units already has (id, site_id) unique (site_photos_unit_fkey uses it).

CREATE TABLE public.site_inquiries (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id        uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  guest_id       uuid NOT NULL,
  kind           text NOT NULL CHECK (kind IN ('visit', 'quote', 'other')),
  unit_id        uuid,
  plan_id        uuid,
  preferred_date date,
  message        text CHECK (message IS NULL OR length(message) <= 2000),
  source         text NOT NULL DEFAULT 'marketplace' CHECK (source IN ('marketplace', 'desk', 'agent')),
  status         text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'converted', 'lost')),
  converted_kind text CHECK (converted_kind IN ('booking', 'contract', 'membership')),
  converted_id   uuid,
  lost_reason    text CHECK (lost_reason IS NULL OR length(lost_reason) <= 500),
  handled_by     uuid REFERENCES public.users(id) ON DELETE SET NULL,
  notified_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT site_inquiries_guest_fkey FOREIGN KEY (guest_id, site_id)
    REFERENCES public.site_guests(id, site_id) ON DELETE CASCADE,
  CONSTRAINT site_inquiries_unit_fkey FOREIGN KEY (unit_id, site_id)
    REFERENCES public.lettable_units(id, site_id),
  CONSTRAINT site_inquiries_plan_fkey FOREIGN KEY (plan_id, site_id)
    REFERENCES public.membership_plans(id, site_id),
  -- Converted means what it was turned into is known; lost means why.
  CONSTRAINT site_inquiries_converted_check CHECK (
    (status = 'converted') = (converted_kind IS NOT NULL AND converted_id IS NOT NULL)),
  CONSTRAINT site_inquiries_lost_check CHECK (
    status <> 'lost' OR (lost_reason IS NOT NULL AND length(btrim(lost_reason)) > 0))
);

COMMENT ON TABLE public.site_inquiries IS
  'Requests for a visit or a quote, from the public page /p/[slug] (Tahap 2), the desk, or later an AI agent. Followed up from Reception.';
COMMENT ON COLUMN public.site_inquiries.source IS
  'Where it came from, for reports only. Commission is never computed from it (owner, 19 Dec 2026: 5% only on online payments).';
COMMENT ON COLUMN public.site_inquiries.notified_at IS
  'When staff were told (email to sites.email, Telegram to staff who connected it). Set once, so a retry never notifies twice.';

CREATE INDEX site_inquiries_site_idx ON public.site_inquiries (site_id, status, created_at DESC);
CREATE INDEX site_inquiries_recent_idx ON public.site_inquiries (site_id, created_at) WHERE source = 'marketplace';

CREATE TRIGGER site_inquiries_updated_at BEFORE UPDATE ON public.site_inquiries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.site_inquiries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_inquiries FROM anon, authenticated;
