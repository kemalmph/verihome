-- ============================================================================
-- Facility types a site adds and edits itself (owner, 6 Dec 2026).
--
-- Until now the amenity vocabulary was migration-only, on purpose: one list,
-- so "AC" and "A/C" never become two facilities. The owner wants to add and
-- edit facility types from the app. The list is shared by every site, so a
-- site editing it would rename another site's facilities; instead:
--
--   amenities.site_id IS NULL      a standard type, for every site; still
--                                  changed only by migration.
--   amenities.site_id = <site>     the site's own type: added, renamed,
--                                  recategorised and deleted on Facilities
--                                  (site.settings), seen by no other site.
--
-- The duplicate guard the reference table existed for stays, per site: a
-- site's own label may not repeat another of its own (unique index below), nor
-- a standard label (checked by the server action, which also says which).
--
-- A site's type may only be used by that site: the triggers below refuse a
-- site_amenities / unit_amenities / site_bundle_amenities row that points at
-- another site's type, and a type cannot move to another site.
-- ============================================================================

ALTER TABLE public.amenities
  ADD COLUMN site_id uuid REFERENCES public.sites(id) ON DELETE CASCADE;

COMMENT ON COLUMN public.amenities.site_id IS
  'NULL: a standard facility type for every site (migration only). Set: the site''s own type, edited on Facilities and used by that site only.';

ALTER TABLE public.amenities
  ADD CONSTRAINT amenities_label_check CHECK (btrim(label) <> '' AND char_length(label) <= 60);

CREATE UNIQUE INDEX amenities_site_label_key
  ON public.amenities (site_id, lower(btrim(label))) WHERE site_id IS NOT NULL;
CREATE INDEX idx_amenities_site ON public.amenities (site_id) WHERE site_id IS NOT NULL;

-- ─── a type belongs to one site ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.amenities_site_fixed()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $function$
BEGIN
  IF NEW.site_id IS DISTINCT FROM OLD.site_id THEN
    RAISE EXCEPTION 'amenity % cannot change site', OLD.id;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER amenities_site_fixed
  BEFORE UPDATE ON public.amenities
  FOR EACH ROW EXECUTE FUNCTION public.amenities_site_fixed();

-- True when amenity a may be used at site s: a standard type or s's own.
CREATE OR REPLACE FUNCTION public.amenity_usable_at(a uuid, s uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $function$
  SELECT EXISTS (SELECT 1 FROM public.amenities WHERE id = a AND (site_id IS NULL OR site_id = s));
$function$;

CREATE OR REPLACE FUNCTION public.site_amenities_type_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $function$
BEGIN
  IF NOT public.amenity_usable_at(NEW.amenity_id, NEW.site_id) THEN
    RAISE EXCEPTION 'amenity % belongs to another site', NEW.amenity_id;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER site_amenities_type_guard
  BEFORE INSERT OR UPDATE ON public.site_amenities
  FOR EACH ROW EXECUTE FUNCTION public.site_amenities_type_guard();

CREATE OR REPLACE FUNCTION public.unit_amenities_type_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $function$
BEGIN
  IF NOT public.amenity_usable_at(NEW.amenity_id,
       (SELECT site_id FROM public.lettable_units WHERE id = NEW.unit_id)) THEN
    RAISE EXCEPTION 'amenity % belongs to another site', NEW.amenity_id;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER unit_amenities_type_guard
  BEFORE INSERT OR UPDATE ON public.unit_amenities
  FOR EACH ROW EXECUTE FUNCTION public.unit_amenities_type_guard();

CREATE OR REPLACE FUNCTION public.site_bundle_amenities_type_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $function$
BEGIN
  IF NOT public.amenity_usable_at(NEW.amenity_id,
       (SELECT site_id FROM public.site_bundles WHERE id = NEW.bundle_id)) THEN
    RAISE EXCEPTION 'amenity % belongs to another site', NEW.amenity_id;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER site_bundle_amenities_type_guard
  BEFORE INSERT OR UPDATE ON public.site_bundle_amenities
  FOR EACH ROW EXECUTE FUNCTION public.site_bundle_amenities_type_guard();

-- Helpers are for the triggers only.
REVOKE ALL ON FUNCTION public.amenity_usable_at(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.amenities_site_fixed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_amenities_type_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.unit_amenities_type_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_bundle_amenities_type_guard() FROM PUBLIC, anon, authenticated;
