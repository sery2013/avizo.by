-- Объявления с площадок живут, пока живы на источнике: срок им не нужен,
-- мёртвые убирает verify_links в парсере. Иначе рабочие объявления уезжали
-- в архив только потому, что истёк календарный срок.

alter table public.apartments alter column expires_at drop not null;
alter table public.services alter column expires_at drop not null;
alter table public.local_deals alter column expires_at drop not null;

alter table public.apartments alter column expires_at drop default;
alter table public.services alter column expires_at drop default;
alter table public.local_deals alter column expires_at drop default;

update public.apartments set expires_at = null where source is not null;
update public.services set expires_at = null where source is not null;
update public.local_deals set expires_at = null where source is not null;

create or replace function public.listing_expiry_guard()
returns trigger
language plpgsql
as $$
begin
  if new.source is not null then
    new.expires_at := null;
  end if;
  return new;
end $$;

drop trigger if exists listing_expiry_guard on public.apartments;
create trigger listing_expiry_guard before insert or update on public.apartments
  for each row execute function public.listing_expiry_guard();

drop trigger if exists listing_expiry_guard on public.services;
create trigger listing_expiry_guard before insert or update on public.services
  for each row execute function public.listing_expiry_guard();

drop trigger if exists listing_expiry_guard on public.local_deals;
create trigger listing_expiry_guard before insert or update on public.local_deals
  for each row execute function public.listing_expiry_guard();

-- Поднятие продлевает срок только тем объявлениям, у которых он вообще есть.
create or replace function public.guard_listing_bump()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.bumped_at is distinct from old.bumped_at and not public.is_admin() then
    if new.owner_id is null or new.owner_id <> auth.uid() then
      raise exception 'Поднимать объявление может только его автор';
    end if;
    if old.bumped_at is not null and old.bumped_at > now() - interval '12 hours' then
      raise exception 'Поднимать объявление можно раз в 12 часов';
    end if;
    if new.expires_at is not null then
      new.expires_at := greatest(new.expires_at, now() + interval '30 days');
    end if;
  end if;
  return new;
end;
$$;

-- Вместо «срока» админке нужнее другое: какие объявления давно не проверялись
-- на источнике. Парсер идёт по кругу, тут видно отстающие.
create or replace function public.admin_stale_listings(
  p_days int default 7,
  p_limit int default 15,
  p_offset int default 0
)
returns table (
  id uuid,
  title text,
  city text,
  price numeric,
  price_unit text,
  source text,
  checked_at timestamptz,
  days_ago int,
  total bigint
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Только администратор';
  end if;
  return query
  with scope as (
    select a.id, a.title, a.city, a.price, a.price_unit, a.source, a.checked_at
    from public.apartments a
    where a.is_active
      and a.archived_at is null
      and a.source is not null
      and (a.checked_at is null or a.checked_at <= now() - make_interval(days => p_days))
  )
  select s.id, s.title, s.city, s.price, s.price_unit, s.source, s.checked_at,
         case when s.checked_at is null then null
              else ceil(extract(epoch from (now() - s.checked_at)) / 86400)::int end,
         count(*) over ()
  from scope s
  order by s.checked_at asc nulls first
  limit greatest(p_limit, 0)
  offset greatest(p_offset, 0);
end $$;

revoke all on function public.admin_stale_listings(int, int, int) from public;
grant execute on function public.admin_stale_listings(int, int, int) to authenticated;
