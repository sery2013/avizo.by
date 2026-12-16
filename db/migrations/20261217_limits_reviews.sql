-- 1. Не больше 5 новых объявлений в сутки на человека. Админ и парсер (service_role) без лимита.
create or replace function public.guard_listing_daily_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  used integer;
begin
  if uid is null then
    return new;
  end if;
  if exists (select 1 from public.profiles p where p.id = uid and p.is_admin) then
    return new;
  end if;

  select
    (select count(*) from public.apartments where owner_id = uid and created_at > now() - interval '24 hours')
    + (select count(*) from public.services where owner_id = uid and created_at > now() - interval '24 hours')
    + (select count(*) from public.local_deals where owner_id = uid and created_at > now() - interval '24 hours')
  into used;

  if used >= 5 then
    raise exception 'Не больше 5 объявлений в сутки. Попробуйте завтра' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists apartments_daily_limit on public.apartments;
create trigger apartments_daily_limit before insert on public.apartments
for each row execute function public.guard_listing_daily_limit();

drop trigger if exists services_daily_limit on public.services;
create trigger services_daily_limit before insert on public.services
for each row execute function public.guard_listing_daily_limit();

drop trigger if exists local_deals_daily_limit on public.local_deals;
create trigger local_deals_daily_limit before insert on public.local_deals
for each row execute function public.guard_listing_daily_limit();

-- 2. Отзыв можно оставить только после переписки с владельцем объявления.
create or replace function public.guard_review_self() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  reviewer uuid := coalesce(new.user_id, auth.uid());
  owner uuid;
begin
  if public.is_item_owner(new.item_type, new.item_id) then
    raise exception 'Нельзя оставить отзыв на свое объявление';
  end if;

  if reviewer is null then
    return new;
  end if;

  select x.owner_id into owner from (
    select a.owner_id from public.apartments a where new.item_type = 'apartment' and a.id = new.item_id
    union all
    select s.owner_id from public.services s where new.item_type = 'service' and s.id = new.item_id
    union all
    select d.owner_id from public.local_deals d where new.item_type = 'deal' and d.id = new.item_id
  ) x
  limit 1;

  if owner is not null and not exists (
    select 1 from public.messages m
    where (m.from_user = reviewer and m.to_user = owner)
       or (m.from_user = owner and m.to_user = reviewer)
  ) then
    raise exception 'Отзыв можно оставить только после переписки с продавцом';
  end if;

  return new;
end $$;
