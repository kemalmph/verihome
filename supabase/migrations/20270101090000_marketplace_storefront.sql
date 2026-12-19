-- ============================================================================
-- Marketplace storefront, Tahap 1 (owner, 19 Dec 2026).
--
-- A listed site (sites.listed_publicly) gets a public page /p/[slug] showing
-- the units and membership plans its operator chooses to publish, with their
-- prices. Nothing on it takes a booking or money: that is Tahap 2 (requests)
-- and Tahap 3 (bookings).
--
-- Publishing is per unit and per plan, default off, set by site.settings in
-- the application, behind a gate (a real price not marked ESTIMASI, a
-- description, a photo for a unit). The gate lives in the application, not
-- in a CHECK, because "ESTIMASI" is a word in the notes, not a column; the
-- public page applies the same gate again when it reads, so a listed unit
-- whose price is later marked an estimate drops off the page by itself.
--
-- No grant changes. The page and its photo route read on the server with the
-- service role and select only the columns they show; anon reaches no row of
-- lettable_units or membership_plans (RLS on, no policy), as before.
-- ============================================================================

ALTER TABLE public.lettable_units
  ADD COLUMN listed_publicly boolean NOT NULL DEFAULT false,
  ADD COLUMN public_description text,
  ADD CONSTRAINT lettable_units_public_description_check
    CHECK (public_description IS NULL OR length(public_description) <= 1000);

ALTER TABLE public.membership_plans
  ADD COLUMN listed_publicly boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.lettable_units.listed_publicly IS
  'Shown on the site''s public page /p/[slug] (Tahap 1). Set by site.settings behind the listing gate; default off.';
COMMENT ON COLUMN public.lettable_units.public_description IS
  'What the public page says about this unit (at most 1000 characters). notes stays internal.';
COMMENT ON COLUMN public.membership_plans.listed_publicly IS
  'Shown on the site''s public page /p/[slug] (Tahap 1). Only a plan of that one site; set by site.settings behind the listing gate; default off.';

-- The public page reads listed rows of one site.
CREATE INDEX lettable_units_listed_idx ON public.lettable_units (site_id) WHERE listed_publicly;
CREATE INDEX membership_plans_listed_idx ON public.membership_plans (site_id) WHERE listed_publicly;
