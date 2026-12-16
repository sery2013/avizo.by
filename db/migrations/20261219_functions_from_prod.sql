-- Снимок функций, которые до этого жили только в рабочей базе.
-- Определения выгружены из прода запросом pg_get_functiondef, тела не менялись.
-- Файл нужен, чтобы проект можно было поднять с нуля: без этих функций ломаются
-- статистика городов, профиль продавца, счётчик кликов по рекламе и бэкап.
-- Права на вызов (grant/revoke) выгрузка не содержит, при восстановлении
-- проверяй отдельно: \dp и has_function_privilege.

CREATE OR REPLACE FUNCTION public.admin_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  select jsonb_build_object(
    'apartments', (select count(*) from public.apartments),
    'services',   (select count(*) from public.services),
    'deals',      (select count(*) from public.local_deals),
    'users',      (select count(*) from public.profiles),
    'reviews',    (select count(*) from public.reviews),
    'ads',        (select count(*) from public.ads),
    'ad_clicks',  (select coalesce(sum(clicks), 0) from public.ads),
    'by_city',    coalesce((
      select jsonb_agg(row_to_json(city_rows))
      from (
        select city, count(*)::int as count
        from (
          select city from public.apartments where is_active
          union all
          select city from public.services where is_active
          union all
          select city from public.local_deals where is_active
        ) all_items
        group by city
        order by count(*) desc
        limit 30
      ) city_rows
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$function$

CREATE OR REPLACE FUNCTION public.backup_config()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'github_token', (select decrypted_secret from vault.decrypted_secrets where name = 'github_backup_token'),
    'cron_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'backup_cron_secret')
  )
$function$

CREATE OR REPLACE FUNCTION public.city_counts()
 RETURNS TABLE(city text, total bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as (select city, count(*) n from apartments where is_active group by 1),
       s as (select city, count(*) n from services where is_active group by 1)
  select coalesce(a.city, s.city)::text as city,
         (coalesce(a.n, 0) + coalesce(s.n, 0))::bigint as total
  from a full join s on a.city = s.city
  where coalesce(a.city, s.city) is not null;
$function$

CREATE OR REPLACE FUNCTION public.city_stats()
 RETURNS TABLE(city text, flats bigint, rent_long bigint, rent_daily bigint, sale bigint, houses bigint, masters bigint, services bigint, jobs bigint, deals bigint, min_long_price numeric, min_daily_price numeric, new_day bigint, new_week bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as (
    select city,
      count(*) as flats,
      count(*) filter (where deal_type = 'rent_long') as rent_long,
      count(*) filter (where deal_type = 'rent_daily') as rent_daily,
      count(*) filter (where deal_type = 'sale') as sale,
      count(*) filter (where property_type = 'house') as houses,
      min(price) filter (where deal_type = 'rent_long') as min_long_price,
      min(price) filter (where deal_type = 'rent_daily') as min_daily_price
    from apartments where is_active group by city
  ), s as (
    select city,
      count(*) filter (where section = 'repair') as masters,
      count(*) filter (where section is distinct from 'repair' and is_job = false) as services,
      count(*) filter (where is_job) as jobs
    from services where is_active group by city
  ), d as (
    select city, count(*) as deals from local_deals
    where coalesce(valid_until, current_date) >= current_date
    group by city
  ), f as (
    select city,
      count(*) filter (where created_at >= now() - interval '24 hours') as new_day,
      count(*) filter (where created_at >= now() - interval '7 days') as new_week
    from (
      select city, created_at from apartments where is_active
      union all
      select city, created_at from services where is_active
      union all
      select city, created_at from local_deals where coalesce(valid_until, current_date) >= current_date
    ) t
    group by city
  )
  select coalesce(a.city, s.city, d.city, f.city)::text,
    coalesce(a.flats, 0), coalesce(a.rent_long, 0), coalesce(a.rent_daily, 0),
    coalesce(a.sale, 0), coalesce(a.houses, 0),
    coalesce(s.masters, 0), coalesce(s.services, 0), coalesce(s.jobs, 0),
    coalesce(d.deals, 0),
    a.min_long_price, a.min_daily_price,
    coalesce(f.new_day, 0), coalesce(f.new_week, 0)
  from a
  full join s on a.city = s.city
  full join d on coalesce(a.city, s.city) = d.city
  full join f on coalesce(a.city, s.city, d.city) = f.city
  where coalesce(a.city, s.city, d.city, f.city) is not null;
$function$

CREATE OR REPLACE FUNCTION public.get_peer_info(ids uuid[])
 RETURNS TABLE(id uuid, full_name text, avatar_url text, last_seen_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.id, p.full_name, p.avatar_url, p.last_seen_at
  from public.profiles p
  where p.id = any(ids);
$function$

CREATE OR REPLACE FUNCTION public.increment_ad_clicks(ad_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.ads
     set clicks = clicks + 1
   where id = ad_id
     and is_active = true
     and (expires_at is null or expires_at > now());
$function$

CREATE OR REPLACE FUNCTION public.seller_public_profile(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'id', p.id,
    'name', coalesce(nullif(btrim(p.full_name), ''), 'Продавец'),
    'avatar_url', p.avatar_url,
    'member_since', p.created_at,
    'phone_verified', p.phone_verified_at is not null,
    'telegram', p.telegram_username,
    'listings', coalesce(s.listings, 0),
    'rating', s.rating,
    'reviews_count', coalesce(s.reviews_count, 0),
    'cities', coalesce(s.cities, '[]'::jsonb)
  )
  from public.profiles p
  left join lateral (
    select
      count(*) filter (where a.is_active) as listings,
      (select round(avg(r.rating)::numeric, 1) from public.reviews r
        where r.item_type = 'apartment'
          and r.item_id in (select id from public.apartments where owner_id = p.id)) as rating,
      (select count(*) from public.reviews r
        where r.item_type = 'apartment'
          and r.item_id in (select id from public.apartments where owner_id = p.id)) as reviews_count,
      (select jsonb_agg(distinct a2.city) from public.apartments a2
        where a2.owner_id = p.id and a2.is_active) as cities
    from public.apartments a
    where a.owner_id = p.id
  ) s on true
  where p.id = p_id;
$function$

CREATE OR REPLACE FUNCTION public.site_stats()
 RETURNS TABLE(total bigint, new_day bigint, new_week bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with all_rows as (
    select created_at from apartments where is_active
    union all
    select created_at from services where is_active
    union all
    select created_at from local_deals where coalesce(valid_until, current_date) >= current_date
  )
  select count(*)::bigint,
    count(*) filter (where created_at >= now() - interval '24 hours')::bigint,
    count(*) filter (where created_at >= now() - interval '7 days')::bigint
  from all_rows;
$function$
