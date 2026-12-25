-- Счётчики разделов: раньше их считал браузер девятью запросами и
-- подразделы («Продажа», «На сутки» и т.д.) оставались без цифр.
create or replace function public.listing_counts()
returns table (
  total bigint,
  apartments bigint,
  sale bigint,
  "long" bigint,
  daily bigint,
  houses bigint,
  houses_sale bigint,
  houses_long bigint,
  houses_daily bigint,
  masters bigint,
  services bigint,
  jobs bigint,
  deals bigint
)
language sql
stable
as $$
  with flats as (
    select deal_type
    from public.apartments
    where is_active
      and property_type = 'apartment'
      and coalesce(contact_phone, contact_telegram, contact_viber, contact_instagram, contact_email, contact_whatsapp) is not null
  ),
  houses as (
    select deal_type
    from public.apartments
    where is_active
      and property_type = 'house'
      and coalesce(contact_phone, contact_telegram, contact_viber, contact_instagram, contact_email, contact_whatsapp) is not null
  ),
  svc as (
    select section, is_job
    from public.services
    where is_active
      and coalesce(contact_phone, contact_telegram, contact_viber, contact_instagram, contact_email, contact_whatsapp) is not null
  ),
  ads as (
    select 1
    from public.local_deals
    where is_active
      and (valid_until is null or valid_until >= current_date)
  )
  select
    (select count(*) from flats) + (select count(*) from houses)
      + (select count(*) from svc where section = 'repair')
      + (select count(*) from svc where section = 'other' and not is_job)
      + (select count(*) from svc where is_job)
      + (select count(*) from ads),
    (select count(*) from flats),
    (select count(*) from flats where deal_type = 'sale'),
    (select count(*) from flats where deal_type = 'rent_long'),
    (select count(*) from flats where deal_type = 'rent_daily'),
    (select count(*) from houses),
    (select count(*) from houses where deal_type = 'sale'),
    (select count(*) from houses where deal_type = 'rent_long'),
    (select count(*) from houses where deal_type = 'rent_daily'),
    (select count(*) from svc where section = 'repair'),
    (select count(*) from svc where section = 'other' and not is_job),
    (select count(*) from svc where is_job),
    (select count(*) from ads)
$$;

grant execute on function public.listing_counts() to anon, authenticated;
