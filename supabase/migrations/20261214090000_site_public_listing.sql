-- ============================================================================
-- A public directory of sites, opt-in per site (owner, 6 Dec 2026).
--
-- The owner asked for the house-rule filters (putra / putri / campur, pasutri,
-- pets — 20261213090000) to be used publicly. No public page listed sites
-- before: /listings is the marketplace's properties, and §20.7 keeps site
-- units off it until revenue is split. /tempat is a directory, not a
-- booking page: a site's name, type, area, address, hours and house rules,
-- and a link to its open signup form. Nothing on it takes a booking or money.
--
-- A building's address on a public page is the operator's decision, so a site
-- is listed only when someone with site.settings ticks it. Default off: every
-- existing site stays off the page until then.
--
-- No grant changes. The page reads on the server with the service role and
-- selects only the columns it shows; anon reaches no row of sites (RLS on, no
-- policy), as before.
-- ============================================================================

ALTER TABLE public.sites
  ADD COLUMN listed_publicly boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.sites.listed_publicly IS
  'Shown on the public directory /tempat (name, type, area, address, hours, house rules, an open signup form). Set by site.settings; default off.';
