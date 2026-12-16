-- Второй заход по просьбе владельца: отзывы себе, поднятие только админом,
-- телефоны снятых объявлений.

-- 1. Отзыв на свое объявление запрещен.
create or replace function public.guard_review_self() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_item_owner(new.item_type, new.item_id) then
    raise exception 'Нельзя оставить отзыв на свое объявление';
  end if;
  return new;
end $$;

drop trigger if exists reviews_no_self on public.reviews;
create trigger reviews_no_self before insert on public.reviews
  for each row execute function public.guard_review_self();

-- 2. Поднятие в ленте - только админ. Автор может продлить срок через renew_listing.
create or replace function public.guard_listing_bump() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  privileged boolean;
  allow_renew boolean;
begin
  privileged := public.is_admin() or coalesce(
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', ''
  ) = 'service_role';
  allow_renew := coalesce(current_setting('app.allow_renew', true), '') = 'on';

  if not privileged then
    if new.bumped_at is distinct from old.bumped_at then
      raise exception 'Поднимать объявление может только администратор';
    end if;
    if not allow_renew then
      new.expires_at := old.expires_at;
    end if;
  end if;

  if allow_renew then
    new.bumped_at := old.bumped_at;
  end if;
  return new;
end $$;

create or replace function public.renew_listing(p_kind text, p_id uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  tbl text;
  current_exp timestamptz;
  new_exp timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Войдите в аккаунт';
  end if;

  tbl := case p_kind
    when 'apartment' then 'apartments'
    when 'service' then 'services'
    when 'deal' then 'local_deals'
  end;
  if tbl is null then
    raise exception 'Неизвестный тип объявления';
  end if;

  execute format('select expires_at from public.%I where id = $1 and (owner_id = $2 or public.is_admin())', tbl)
    into current_exp using p_id, auth.uid();
  if current_exp is null and not found then
    raise exception 'Объявление не найдено';
  end if;
  if current_exp is not null and current_exp > now() + interval '20 days' then
    raise exception 'Продлить можно, когда до конца публикации осталось меньше 20 дней';
  end if;

  new_exp := greatest(coalesce(current_exp, now()), now()) + interval '30 days';
  perform set_config('app.allow_renew', 'on', true);
  execute format('update public.%I set expires_at = $1 where id = $2', tbl) using new_exp, p_id;
  return new_exp;
end $$;

grant execute on function public.renew_listing(text, uuid) to authenticated;

-- 3. Снятые объявления: убираем публичное чтение таблицы, отдаем безопасные поля через функции.
drop policy if exists "apartments archived read" on public.apartments;
drop policy if exists "services archived read" on public.services;
drop policy if exists "deals archived read" on public.local_deals;

create or replace function public.public_archived_listing(p_kind text, p_id uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select case p_kind
    when 'apartment' then (
      select to_jsonb(t) - 'contact_phone' - 'contact_telegram' - 'contact_viber'
        - 'contact_instagram' - 'contact_email' - 'contact_whatsapp' - 'contact_name'
      from public.apartments t where t.id = p_id and t.archived_at is not null
    )
    when 'service' then (
      select to_jsonb(t) - 'contact_phone' - 'contact_telegram' - 'contact_viber'
        - 'contact_instagram' - 'contact_email' - 'contact_whatsapp' - 'contact_name'
      from public.services t where t.id = p_id and t.archived_at is not null
    )
    when 'deal' then (
      select to_jsonb(t) - 'contact_phone' - 'contact_telegram' - 'contact_viber'
        - 'contact_instagram' - 'contact_email' - 'contact_whatsapp' - 'contact_name'
      from public.local_deals t where t.id = p_id and t.archived_at is not null
    )
  end
$$;

create or replace function public.public_archived_listings(p_kind text, p_limit integer default 500)
returns setof jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  lim integer := greatest(1, least(coalesce(p_limit, 500), 2000));
begin
  if p_kind = 'apartment' then
    return query
      select to_jsonb(t) - 'contact_phone' - 'contact_telegram' - 'contact_viber'
        - 'contact_instagram' - 'contact_email' - 'contact_whatsapp' - 'contact_name'
      from public.apartments t
      where t.archived_at is not null
      order by t.archived_at desc
      limit lim;
  elsif p_kind = 'service' then
    return query
      select to_jsonb(t) - 'contact_phone' - 'contact_telegram' - 'contact_viber'
        - 'contact_instagram' - 'contact_email' - 'contact_whatsapp' - 'contact_name'
      from public.services t
      where t.archived_at is not null
      order by t.archived_at desc
      limit lim;
  elsif p_kind = 'deal' then
    return query
      select to_jsonb(t) - 'contact_phone' - 'contact_telegram' - 'contact_viber'
        - 'contact_instagram' - 'contact_email' - 'contact_whatsapp' - 'contact_name'
      from public.local_deals t
      where t.archived_at is not null
      order by t.archived_at desc
      limit lim;
  end if;
end $$;

grant execute on function public.public_archived_listing(text, uuid) to anon, authenticated;
grant execute on function public.public_archived_listings(text, integer) to anon, authenticated;
