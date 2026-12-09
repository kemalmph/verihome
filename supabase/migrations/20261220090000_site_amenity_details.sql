-- Shared facilities get a description and a capacity (owner, 9 Dec 2026).
--
-- The building's facilities (site_amenities) were a bare list of ticked
-- types. The Units & Facilities page now shows each one as a card: its photo,
-- its name (the amenity type's label), a short description ("rooftop with
-- 20 seats, open 07–22") and how many people it holds. Both are optional:
-- a parking lot or a prayer room may need neither.
--
-- Set by whoever may edit the building's facilities (site.settings), through
-- the same server action; the columns add no new reader, as site_amenities is
-- read only through the service role (RLS on, no policy for anon).

alter table public.site_amenities
  add column description text,
  add column capacity integer;

alter table public.site_amenities
  add constraint site_amenities_description_check
    check (description is null or char_length(description) between 1 and 500),
  add constraint site_amenities_capacity_check
    check (capacity is null or capacity between 1 and 100000);

comment on column public.site_amenities.description is
  'Optional, up to 500 characters: what the shared facility is like. Set with site.settings.';
comment on column public.site_amenities.capacity is
  'Optional: how many people the shared facility holds. Set with site.settings.';
