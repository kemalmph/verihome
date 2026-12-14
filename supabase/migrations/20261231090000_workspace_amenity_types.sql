-- ============================================================================
-- Six more standard facility types for workspace sites (owner, 14 Dec 2026).
--
-- Standard types (amenities.site_id IS NULL) change only by migration
-- (20261211090000). audience = 'workspace' offers them to coworking and
-- creative hub sites (20261212090000); display only.
--
-- Labels as the owner wrote them ("ekskusif" read as "eksklusif"). Two sit
-- close to existing types and were added anyway, at the owner's word:
-- "Direct internet" beside "LAN / kabel" (ethernet), "Direct electricity"
-- beside "Stopkontak memadai" (power_outlets). The residence type
-- "Meja & kursi kerja" (desk_chair) stays as it is; workspace sites do not
-- see it.
--
-- No site has its own type with any of these labels (checked on production
-- before this ran), so none collides with a site label.
-- ============================================================================

INSERT INTO public.amenities (code, label, category, icon, audience) VALUES
  ('work_desk',           'Meja kerja dan kursi kerja',           'comfort', 'desk',                 'workspace'),
  ('work_desk_exclusive', 'Meja kerja dan kursi kerja eksklusif', 'comfort', 'workspace_premium',    'workspace'),
  ('computer',            'Komputer',                             'tech',    'computer',             'workspace'),
  ('direct_internet',     'Direct internet',                      'tech',    'lan',                  'workspace'),
  ('direct_electricity',  'Direct electricity',                   'tech',    'electrical_services',  'workspace'),
  ('vr_headset',          'VR Headset',                           'tech',    'head_mounted_device',  'workspace')
ON CONFLICT (code) DO NOTHING;
