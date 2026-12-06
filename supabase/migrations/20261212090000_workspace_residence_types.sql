-- ============================================================================
-- Workspace and residence (owner, 6 Dec 2026).
--
-- The sites expected on Cosystem: coworking spaces, creative hubs, kos,
-- coliving and rental apartments. The owner's rule, to keep it simple: two
-- batches, workspace and residence, rather than a vocabulary per site type.
--
--   1. sites.site_type widens to five values. Which batch a type belongs to
--      lives in src/lib/coworking/taxonomy.ts (SITE_TYPES[].group), with the
--      list; this CHECK and that list change together (§19.9: DROP then ADD,
--      full list restated, proven by writing a row).
--   2. lettable_units.unit_type gains three residential types: a room (kos,
--      coliving), a bed in a shared room (coliving), an apartment unit.
--   3. amenities.audience — 'workspace', 'residence' or 'all' — and the
--      residential standard types. The Facilities page offers a site the
--      types for its batch plus 'all', plus its own types, plus anything
--      already ticked (a site that changes type loses nothing it has).
--      A site's own types are 'all': they are only ever offered to that site.
--
-- Filtering is a display choice, not a rule: nothing refuses a residence
-- amenity on a workspace site. The data is the same either way.
-- ============================================================================

-- ─── 1. site types ──────────────────────────────────────────────────────────

ALTER TABLE public.sites DROP CONSTRAINT sites_site_type_check;
ALTER TABLE public.sites ADD  CONSTRAINT sites_site_type_check
  CHECK (site_type = ANY (ARRAY[
    'coworking'::text, 'creative_hub'::text, 'kos'::text, 'coliving'::text, 'apartment'::text
  ]));

-- ─── 2. unit types ──────────────────────────────────────────────────────────

ALTER TABLE public.lettable_units DROP CONSTRAINT lettable_units_unit_type_check;
ALTER TABLE public.lettable_units ADD  CONSTRAINT lettable_units_unit_type_check
  CHECK (unit_type = ANY (ARRAY[
    'hot_desk'::text, 'dedicated_desk'::text, 'private_room'::text, 'meeting_room'::text,
    'event_space'::text, 'studio'::text, 'retail_lot'::text, 'cafe'::text, 'storage'::text,
    'room'::text, 'shared_room_bed'::text, 'apartment_unit'::text
  ]));

-- ─── 3. amenity audience ────────────────────────────────────────────────────

ALTER TABLE public.amenities
  ADD COLUMN audience text NOT NULL DEFAULT 'all';
ALTER TABLE public.amenities ADD CONSTRAINT amenities_audience_check
  CHECK (audience = ANY (ARRAY['workspace'::text, 'residence'::text, 'all'::text]));

COMMENT ON COLUMN public.amenities.audience IS
  'Which batch of sites a standard type is offered to: workspace (coworking, creative hub), residence (kos, coliving, apartment) or all. Display only; a site''s own types are all.';

-- Standard types that only make sense in a workplace. The rest stay 'all'.
UPDATE public.amenities SET audience = 'workspace'
 WHERE site_id IS NULL
   AND code IN ('ethernet', 'projector', 'whiteboard', 'sound_system', 'power_outlets',
                'ergonomic_chair', 'phone_booth', 'printing');

-- Labels that read as office-only. 'parking' is ticked nowhere yet (checked
-- in production before this migration), so narrowing it to cars changes no
-- site's meaning; motorbikes get their own type below.
UPDATE public.amenities SET label = 'Dapur / pantry di dalam' WHERE code = 'private_pantry' AND site_id IS NULL;
UPDATE public.amenities SET label = 'Parkir mobil'            WHERE code = 'parking'        AND site_id IS NULL;

INSERT INTO public.amenities (code, label, category, icon, audience) VALUES
  -- both batches
  ('motor_parking',   'Parkir motor',               'service', 'two_wheeler',          'all'),
  ('security_24h',    'Satpam / keamanan 24 jam',   'safety',  'security',             'all'),
  ('access_card',     'Akses kartu / smart lock',   'safety',  'key',                  'all'),
  ('access_24h',      'Akses 24 jam',               'service', 'schedule',             'all'),
  ('lift',            'Lift',                       'comfort', 'elevator',             'all'),
  ('gym',             'Gym',                        'comfort', 'fitness_center',       'all'),
  ('outdoor_area',    'Rooftop / area outdoor',     'comfort', 'deck',                 'all'),
  ('drinking_water',  'Air minum isi ulang',        'service', 'water_drop',           'all'),
  -- workspace
  ('personal_locker', 'Loker pribadi',              'service', 'lock_person',          'workspace'),
  ('workshop',        'Ruang workshop / maker space','service','construction',         'workspace'),
  -- residence: the room
  ('ensuite_bathroom','Kamar mandi dalam',          'comfort', 'shower',               'residence'),
  ('water_heater',    'Water heater',               'comfort', 'hot_tub',              'residence'),
  ('bed',             'Kasur / tempat tidur',       'comfort', 'bed',                  'residence'),
  ('desk_chair',      'Meja & kursi kerja',         'comfort', 'desk',                 'residence'),
  ('fridge',          'Kulkas',                     'comfort', 'kitchen',              'residence'),
  ('balcony',         'Balkon',                     'comfort', 'balcony',              'residence'),
  ('furnished',       'Full furnished',             'comfort', 'weekend',              'residence'),
  -- residence: the building
  ('laundry',         'Laundry / mesin cuci',       'service', 'local_laundry_service','residence'),
  ('drying_area',     'Area jemur',                 'service', 'dry_cleaning',         'residence'),
  ('swimming_pool',   'Kolam renang',               'comfort', 'pool',                 'residence')
ON CONFLICT (code) DO NOTHING;
