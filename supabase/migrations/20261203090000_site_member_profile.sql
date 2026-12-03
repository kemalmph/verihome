-- ============================================================================
-- Site members: gender and profession (owner, 3 Dec 2026).
--
-- Kept on site_members, beside company_name and notes: what this site records
-- about its member. Both optional; existing rows stay null.
-- ============================================================================

ALTER TABLE public.site_members
  ADD COLUMN gender     text CHECK (gender IN ('male', 'female')),
  ADD COLUMN profession text;

COMMENT ON COLUMN public.site_members.gender IS 'male / female, or null when not recorded.';
COMMENT ON COLUMN public.site_members.profession IS 'Free text, as the member gives it.';
