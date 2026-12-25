-- Единица цены в истории: без неё бейдж снижения сравнивал «за всё» с «в месяц».
alter table public.price_history add column if not exists price_unit text;

update public.price_history h
set price_unit = a.price_unit
from public.apartments a
where h.kind = 'apartment' and a.id = h.item_id and h.price_unit is null;

update public.price_history h
set price_unit = s.price_unit
from public.services s
where h.kind = 'service' and s.id = h.item_id and h.price_unit is null;

-- Настройки уведомлений автора и Telegram.
alter table public.profiles add column if not exists push_expiry boolean not null default true;
alter table public.profiles add column if not exists telegram_searches boolean not null default true;
alter table public.profiles add column if not exists telegram_messages boolean not null default true;

-- Ключ уведомления: не даёт продублировать напоминание об одном и том же сроке.
alter table public.notifications add column if not exists ref text;
create unique index if not exists notifications_user_kind_ref_key
  on public.notifications (user_id, kind, ref)
  where ref is not null;

-- Раздел админки «Срок объявлений»: страница по 15 штук.
create or replace function public.admin_expiring_listings(
  p_days int default 30,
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
  owner_id uuid,
  expires_at timestamptz,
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
    select a.id, a.title, a.city, a.price, a.price_unit, a.source, a.owner_id, a.expires_at
    from public.apartments a
    where a.is_active
      and a.archived_at is null
      and a.expires_at is not null
      and a.expires_at <= now() + make_interval(days => p_days)
  )
  select s.id, s.title, s.city, s.price, s.price_unit, s.source, s.owner_id, s.expires_at,
         count(*) over ()
  from scope s
  order by s.expires_at asc
  limit greatest(p_limit, 0)
  offset greatest(p_offset, 0);
end $$;

create or replace function public.admin_renew_listings(p_ids uuid[])
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  affected int;
begin
  if not public.is_admin() then
    raise exception 'Только администратор';
  end if;
  update public.apartments
  set expires_at = greatest(coalesce(expires_at, now()), now()) + interval '30 days'
  where id = any(p_ids) and is_active;
  get diagnostics affected = row_count;
  return affected;
end $$;

create or replace function public.admin_archive_listings(p_ids uuid[])
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  affected int;
begin
  if not public.is_admin() then
    raise exception 'Только администратор';
  end if;
  update public.apartments
  set is_active = false, archived_at = now()
  where id = any(p_ids) and is_active;
  get diagnostics affected = row_count;
  return affected;
end $$;

revoke all on function public.admin_expiring_listings(int, int, int) from public;
revoke all on function public.admin_renew_listings(uuid[]) from public;
revoke all on function public.admin_archive_listings(uuid[]) from public;
grant execute on function public.admin_expiring_listings(int, int, int) to authenticated;
grant execute on function public.admin_renew_listings(uuid[]) to authenticated;
grant execute on function public.admin_archive_listings(uuid[]) to authenticated;
