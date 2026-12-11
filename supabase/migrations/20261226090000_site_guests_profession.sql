-- ============================================================================
-- Guests get "Jabatan / Skill" (owner, 11 Dec 2026).
--
-- The member's profession field is now labelled "Jabatan / Skill" (job title
-- or skill); guests carry the same, optional. Named profession like the
-- account's column (users.profession), so "Jadikan member" copies it across.
-- ============================================================================

ALTER TABLE public.site_guests
  ADD COLUMN profession text CHECK (profession IS NULL OR length(profession) <= 200);

COMMENT ON COLUMN public.site_guests.profession IS
  'Jabatan / Skill: job title or skill, optional. Copied to users.profession when the guest becomes a member.';
