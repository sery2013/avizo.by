-- Закрываем обходы, найденные при аудите 12.12.2026.
-- 1. При создании объявления клиент мог сам поставить закрепление, дату и просмотры.
-- 2. В профиле можно было самому отметить телефон подтверждённым.

create or replace function public.protect_promotion() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  privileged boolean;
begin
  privileged := public.is_admin() or coalesce(
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', ''
  ) = 'service_role';

  if tg_op = 'INSERT' then
    if not privileged then
      new.owner_id := auth.uid();
      new.is_promoted := false;
      new.promoted_until := null;
      new.created_at := now();
      new.bumped_at := null;
      new.views := 0;
    end if;
    return new;
  end if;

  new.owner_id := old.owner_id;
  if not privileged then
    new.is_promoted := old.is_promoted;
    new.promoted_until := old.promoted_until;
  end if;
  return new;
end $$;

drop trigger if exists apartments_protect_insert on public.apartments;
create trigger apartments_protect_insert before insert on public.apartments
  for each row execute function public.protect_promotion();

drop trigger if exists services_protect_insert on public.services;
create trigger services_protect_insert before insert on public.services
  for each row execute function public.protect_promotion();

drop trigger if exists deals_protect_insert on public.local_deals;
create trigger deals_protect_insert before insert on public.local_deals
  for each row execute function public.protect_promotion();

create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  privileged boolean;
begin
  privileged := public.is_admin() or coalesce(
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', ''
  ) = 'service_role';

  new.id := old.id;
  if not privileged then
    new.is_admin := old.is_admin;
    new.email := old.email;
    new.phone := old.phone;
    new.phone_verified_at := old.phone_verified_at;
    -- отвязать Телеграм пользователь может сам, привязать - только через бота
    if new.telegram_chat_id is distinct from old.telegram_chat_id
       and new.telegram_chat_id is not null then
      new.telegram_chat_id := old.telegram_chat_id;
      new.telegram_username := old.telegram_username;
      new.telegram_linked_at := old.telegram_linked_at;
    end if;
  end if;
  return new;
end $$;

-- 3. Статистику пишем только через rpc/track_event: там лимит частоты.
drop policy if exists "analytics insert anyone" on public.analytics_events;
