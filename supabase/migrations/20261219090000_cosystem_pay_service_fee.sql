-- Cosystem Pay service fee (owner, 8 Dec 2026).
--
-- Every payment made through Cosystem Pay (the platform's Xendit gateway,
-- docs/rencana-pembayaran-site.md) carries a "Biaya layanan": Cosystem's own
-- fee for the service, the same whatever the payment method. A site chooses
-- whether the visitor pays it (one line on the invoice) or the site absorbs
-- it. Xendit's own charges are separate and always borne by the site: they
-- may not be passed to the payer per method (PBI 23/6/PBI/2021 art. 52).
--
-- The rate is a platform setting, changed by staff with platform.settings on
-- /admin/settings: a percentage of the bill, clamped to a minimum and a
-- maximum. The owner's starting values: 2%, at least Rp2.000, at most
-- Rp25.000.
--
-- Cosystem Pay itself is not built yet. When it is, each payment intent must
-- copy the fee it was created with (like bookings.commission_pct), so a later
-- change here never reprices a bill already issued.

alter table public.platform_settings
  add column service_fee_pct numeric(5,2) not null default 2,
  add column service_fee_min numeric(12,0) not null default 2000,
  add column service_fee_max numeric(12,0) not null default 25000;

alter table public.platform_settings
  add constraint platform_settings_service_fee_check check (
    service_fee_pct >= 0 and service_fee_pct <= 10
    and service_fee_min >= 0
    and service_fee_max >= service_fee_min
    and service_fee_max <= 1000000
  );

comment on column public.platform_settings.service_fee_pct is
  'Cosystem Pay service fee, percent of the bill (0-10). Same for every payment method.';
comment on column public.platform_settings.service_fee_min is
  'Cosystem Pay service fee floor, IDR.';
comment on column public.platform_settings.service_fee_max is
  'Cosystem Pay service fee ceiling, IDR.';

-- The one place the rule is computed. Whole rupiah, rounded half up; nothing
-- on a bill of zero or less.
create or replace function public.cosystem_pay_service_fee(p_amount numeric)
returns numeric
language sql
stable
set search_path = public
as $$
  select case
    when p_amount is null or p_amount <= 0 then 0::numeric
    else least(greatest(round(p_amount * s.service_fee_pct / 100), s.service_fee_min), s.service_fee_max)
  end
  from public.platform_settings s
  where s.id = 1
$$;

revoke all on function public.cosystem_pay_service_fee(numeric) from public, anon, authenticated;
grant execute on function public.cosystem_pay_service_fee(numeric) to service_role;
