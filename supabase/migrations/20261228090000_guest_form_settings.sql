-- ============================================================================
-- The guest form can be edited, like a member form (owner, 12 Dec 2026:
-- "Formulir tamu juga bisa diedit, perlu tombol ubah juga").
--
-- The guest form (20261227090000) is one per site, so its settings live on
-- sites next to its token, in the same shape as site_member_forms
-- (20261207090000):
--
--   sites.guest_form_title   the form's title; null shows "Data tamu".
--   sites.guest_form_intro   a short text above the fields; optional.
--   sites.guest_form_fields  extra questions, the member form's format:
--                            [{ id, label, type, options?, required }].
--                            Full name and email (required) and the other
--                            standard guest fields are always on the form.
--   site_guests.form_answers what a guest answered to those questions,
--                            labels copied in ([{ id, label, value }]), so an
--                            answer still reads right after the form changes.
--
-- Additive only: existing rows keep working with the defaults. site_guests
-- stays service-role only (20261225090000); sites keeps its grants.
-- ============================================================================

ALTER TABLE public.sites
  ADD COLUMN guest_form_title  text  CHECK (guest_form_title IS NULL OR (btrim(guest_form_title) <> '' AND length(guest_form_title) <= 200)),
  ADD COLUMN guest_form_intro  text  CHECK (guest_form_intro IS NULL OR length(guest_form_intro) <= 2000),
  ADD COLUMN guest_form_fields jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(guest_form_fields) = 'array');

COMMENT ON COLUMN public.sites.guest_form_title IS
  'Title of the public guest form; null shows the default ("Data tamu").';
COMMENT ON COLUMN public.sites.guest_form_intro IS
  'Optional text above the public guest form''s fields.';
COMMENT ON COLUMN public.sites.guest_form_fields IS
  'Extra questions on the guest form, as site_member_forms.fields: [{id,label,type,options?,required}].';

ALTER TABLE public.site_guests
  ADD COLUMN form_answers jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(form_answers) = 'array');

COMMENT ON COLUMN public.site_guests.form_answers IS
  'Answers to the guest form''s extra questions: [{id,label,value}], labels as they were when answered.';
