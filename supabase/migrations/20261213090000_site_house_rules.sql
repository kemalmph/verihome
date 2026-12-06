-- ============================================================================
-- House rules (owner, 6 Dec 2026).
--
-- A site had opening hours, "members only" ticks per unit and per facility,
-- and sites.notes (internal) — no house rules at all. properties.house_rules
-- belongs to the old VeriHome listings, not to a site, and is not reused.
--
-- The shape copies facilities (20261211090000, 20261212090000), as the owner
-- asked:
--
--   house_rules.site_id IS NULL     a standard rule, for every site; changed
--                                   only by migration.
--   house_rules.site_id = <site>    the site's own rule: added, edited and
--                                   deleted from the app (site.settings),
--                                   seen by no other site.
--   house_rules.audience            workspace / residence / all — which batch
--                                   a standard rule is offered to (display
--                                   only, like amenities.audience).
--   site_house_rules                the rules a site ticks, with an optional
--                                   note per rule ("22.00", "maks. 2 jam").
--                                   Site-wide only: rules are not per unit.
--
-- Two rules are fixed choices on sites rather than ticks, because they are
-- what a public listing would filter on and a filter needs one answer, not
-- a tick that may or may not be there:
--
--   sites.occupant_gender   male / female / mixed (kos putra / putri /
--                           campur). Residence only in the app; NULL = not
--                           stated.
--   sites.pets_policy       allowed / not_allowed / on_request. NULL = not
--                           stated.
--   sites.couples_allowed   married couples may live together (kos pasutri).
--                           Residence only in the app; NULL = not stated.
--
-- The lists live in src/lib/coworking/taxonomy.ts (OCCUPANT_GENDERS,
-- PET_POLICIES, HOUSE_RULE_CATEGORIES) and change with these CHECKs (§19.9).
-- ============================================================================

-- ─── fixed choices on the site ──────────────────────────────────────────────

ALTER TABLE public.sites
  ADD COLUMN occupant_gender text
    CONSTRAINT sites_occupant_gender_check
    CHECK (occupant_gender IS NULL OR occupant_gender = ANY (ARRAY['male'::text, 'female'::text, 'mixed'::text])),
  ADD COLUMN pets_policy text
    CONSTRAINT sites_pets_policy_check
    CHECK (pets_policy IS NULL OR pets_policy = ANY (ARRAY['allowed'::text, 'not_allowed'::text, 'on_request'::text])),
  ADD COLUMN couples_allowed boolean;

COMMENT ON COLUMN public.sites.occupant_gender IS
  'Who may live here: male (putra), female (putri) or mixed (campur). Residence sites; NULL = not stated. A public filter, so a fixed choice rather than a house rule tick.';
COMMENT ON COLUMN public.sites.pets_policy IS
  'Pets: allowed, not_allowed, or on_request (with the manager''s permission). NULL = not stated. A public filter, so a fixed choice rather than a house rule tick.';
COMMENT ON COLUMN public.sites.couples_allowed IS
  'Married couples may live together (kos pasutri). Residence sites; NULL = not stated. A public filter, so a fixed choice rather than a house rule tick.';

-- ─── the rules ──────────────────────────────────────────────────────────────

CREATE TABLE public.house_rules (
  id         uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id    uuid REFERENCES public.sites(id) ON DELETE CASCADE,
  code       text NOT NULL,
  label      text NOT NULL,
  category   text NOT NULL DEFAULT 'other',
  audience   text NOT NULL DEFAULT 'all',
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT house_rules_code_key UNIQUE (code),
  CONSTRAINT house_rules_label_check CHECK (btrim(label) <> '' AND char_length(label) <= 120),
  CONSTRAINT house_rules_category_check
    CHECK (category = ANY (ARRAY['guests'::text, 'conduct'::text, 'space'::text, 'safety'::text, 'other'::text])),
  CONSTRAINT house_rules_audience_check
    CHECK (audience = ANY (ARRAY['workspace'::text, 'residence'::text, 'all'::text]))
);

COMMENT ON TABLE public.house_rules IS
  'House rule vocabulary. site_id NULL: a standard rule for every site (migration only). Set: the site''s own rule, edited from the app and used by that site only.';
COMMENT ON COLUMN public.house_rules.audience IS
  'Which batch of sites a standard rule is offered to: workspace, residence or all. Display only; a site''s own rules are all.';

CREATE UNIQUE INDEX house_rules_site_label_key
  ON public.house_rules (site_id, lower(btrim(label))) WHERE site_id IS NOT NULL;
CREATE INDEX idx_house_rules_site ON public.house_rules (site_id) WHERE site_id IS NOT NULL;

CREATE TABLE public.site_house_rules (
  site_id    uuid NOT NULL REFERENCES public.sites(id)       ON DELETE CASCADE,
  rule_id    uuid NOT NULL REFERENCES public.house_rules(id) ON DELETE CASCADE,
  notes      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (site_id, rule_id),
  CONSTRAINT site_house_rules_notes_check CHECK (notes IS NULL OR (btrim(notes) <> '' AND char_length(notes) <= 200))
);

COMMENT ON TABLE public.site_house_rules IS
  'The house rules a site applies, site-wide, each with an optional note (a time, a limit).';

-- ─── a rule belongs to one site ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.house_rules_site_fixed()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $function$
BEGIN
  IF NEW.site_id IS DISTINCT FROM OLD.site_id THEN
    RAISE EXCEPTION 'house rule % cannot change site', OLD.id;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER house_rules_site_fixed
  BEFORE UPDATE ON public.house_rules
  FOR EACH ROW EXECUTE FUNCTION public.house_rules_site_fixed();

CREATE OR REPLACE FUNCTION public.site_house_rules_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.house_rules
                  WHERE id = NEW.rule_id AND (site_id IS NULL OR site_id = NEW.site_id)) THEN
    RAISE EXCEPTION 'house rule % belongs to another site', NEW.rule_id;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER site_house_rules_guard
  BEFORE INSERT OR UPDATE ON public.site_house_rules
  FOR EACH ROW EXECUTE FUNCTION public.site_house_rules_guard();

-- ─── access: server actions only (service role) ─────────────────────────────

ALTER TABLE public.house_rules      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_house_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.house_rules      FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.site_house_rules FROM PUBLIC, anon, authenticated;
GRANT  ALL ON TABLE public.house_rules      TO service_role;
GRANT  ALL ON TABLE public.site_house_rules TO service_role;

REVOKE ALL ON FUNCTION public.house_rules_site_fixed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_house_rules_guard() FROM PUBLIC, anon, authenticated;

-- ─── the standard rules ─────────────────────────────────────────────────────
--
-- Pets, who may live here and married couples are not here: they are
-- sites.pets_policy, sites.occupant_gender and sites.couples_allowed. Rules
-- that take a value (curfew, visiting hours, meeting-room limit) take it in
-- site_house_rules.notes.

INSERT INTO public.house_rules (code, label, category, audience) VALUES
  -- both batches
  ('no_smoking',          'Dilarang merokok di dalam gedung',                          'conduct', 'all'),
  ('smoking_area_only',   'Merokok hanya di area merokok',                             'conduct', 'all'),
  ('no_alcohol',          'Dilarang membawa atau minum minuman beralkohol',            'conduct', 'all'),
  ('keep_quiet',          'Jaga ketenangan, jangan membuat gaduh',                     'conduct', 'all'),
  ('keep_clean',          'Jaga kebersihan, buang sampah di tempatnya',                'conduct', 'all'),
  ('guests_register',     'Tamu wajib lapor ke resepsionis / pengelola',               'guests',  'all'),
  ('no_drugs',            'Dilarang narkoba dan barang terlarang',                     'safety',  'all'),
  ('no_weapons',          'Dilarang membawa senjata tajam atau senjata api',           'safety',  'all'),
  ('no_flammables',       'Dilarang menyimpan bahan mudah terbakar',                   'safety',  'all'),
  ('no_subletting',       'Dilarang menyewakan ulang atau memindahtangankan ruang',    'other',   'all'),
  ('damage_liability',    'Kerusakan karena kelalaian ditanggung penyewa',             'other',   'all'),
  ('save_energy',         'Matikan lampu dan AC saat meninggalkan ruangan',            'other',   'all'),
  -- workspace
  ('quiet_zone',          'Patuhi quiet zone: tidak menelepon atau bicara keras',      'space',   'workspace'),
  ('calls_in_booth',      'Telepon dan video call di phone booth / area yang disediakan', 'space', 'workspace'),
  ('food_in_pantry',      'Makan hanya di pantry / area makan',                        'space',   'workspace'),
  ('meeting_room_limit',  'Batas durasi booking ruang rapat',                          'space',   'workspace'),
  ('clean_desk',          'Kosongkan meja setelah dipakai (hot desk)',                 'space',   'workspace'),
  ('return_equipment',    'Kembalikan peralatan pinjaman setelah dipakai',             'space',   'workspace'),
  ('no_sleeping',         'Dilarang menginap di area kerja',                           'space',   'workspace'),
  ('guests_accompanied',  'Tamu didampingi member selama di area kerja',               'guests',  'workspace'),
  -- residence
  ('curfew',              'Jam malam (pintu / gerbang dikunci)',                       'guests',  'residence'),
  ('visiting_hours',      'Jam berkunjung tamu',                                       'guests',  'residence'),
  ('no_overnight_guests', 'Tamu dilarang menginap',                                    'guests',  'residence'),
  ('overnight_permit',    'Tamu menginap wajib izin pengelola',                        'guests',  'residence'),
  ('no_guests_in_room',   'Tamu lawan jenis dilarang masuk kamar',                     'guests',  'residence'),
  ('quiet_hours',         'Jam tenang',                                                'conduct', 'residence'),
  ('cooking_in_room',     'Boleh memasak di kamar',                                    'space',   'residence'),
  ('cooking_kitchen_only','Memasak hanya di dapur bersama',                            'space',   'residence'),
  ('drying_area_only',    'Menjemur pakaian hanya di area jemur',                      'space',   'residence'),
  ('no_wall_changes',     'Dilarang memaku atau mengecat dinding kamar',               'space',   'residence'),
  ('extra_appliance_fee', 'Alat listrik tambahan dikenakan biaya',                     'other',   'residence'),
  ('lock_gate',           'Pintu gerbang wajib ditutup dan dikunci',                   'safety',  'residence'),
  ('room_inspection',     'Pengelola boleh memeriksa kamar dengan pemberitahuan',      'other',   'residence'),
  ('move_out_notice',     'Pemberitahuan sebelum pindah keluar',                       'other',   'residence')
ON CONFLICT (code) DO NOTHING;
