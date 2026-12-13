-- ============================================================================
--  Avizo BY — Supabase schema
--  Run this file in Supabase → SQL Editor (once, on a fresh project).
--  Tables: profiles, apartments, services, local_deals, ads, bookmarks, reviews
--  Storage bucket: listings (public read, per-user write)
--  Security: Row Level Security everywhere, admin = profiles.is_admin = true
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text,
  avatar_url  text,
  phone       text,
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- SECURITY DEFINER: читает profiles в обход RLS, поэтому политики не рекурсируют.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Профиль создаётся автоматически при регистрации (email, Google, Яндекс, magic link).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(new.raw_user_meta_data ->> 'preferred_username', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
      nullif(new.raw_user_meta_data ->> 'picture', '')
    )
  )
  on conflict (id) do update
    set email      = excluded.email,
        full_name  = coalesce(public.profiles.full_name, excluded.full_name),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Пользователь не может выдать себе is_admin или подменить id/email.
create or replace function public.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.id := old.id;
  if not public.is_admin() then
    new.is_admin := old.is_admin;
    new.email := old.email;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profile();

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- apartments — долгосрочная аренда от собственников
-- ---------------------------------------------------------------------------

create table if not exists public.apartments (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references public.profiles (id) on delete cascade,
  title             text not null check (char_length(title) between 5 and 120),
  description       text not null default '' check (char_length(description) <= 4000),
  city              text not null,
  district          text,
  address           text,
  rooms             integer check (rooms between 0 and 10),
  price             numeric(10, 2) not null check (price >= 0),
  price_unit        text not null default 'month' check (price_unit in ('month', 'day')),
  area              numeric(6, 1) check (area is null or area > 0),
  floor             integer,
  total_floors      integer,
  photos            text[] not null default '{}',
  contact_name      text,
  contact_phone     text,
  contact_telegram  text,
  contact_viber     text,
  contact_instagram text,
  is_owner          boolean not null default true,
  is_promoted       boolean not null default false,
  promoted_until    timestamptz,
  is_active         boolean not null default true,
  views             integer not null default 0,
  source            text,
  source_id         text,
  source_url        text,
  merged_sources    jsonb not null default '[]'::jsonb,
  checked_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists apartments_city_idx      on public.apartments (city);
create index if not exists apartments_created_idx   on public.apartments (created_at desc);
create index if not exists apartments_promoted_idx  on public.apartments (is_promoted, promoted_until);
create index if not exists apartments_price_idx     on public.apartments (price);

-- ---------------------------------------------------------------------------
-- services — мастера (section = 'repair') и прочие услуги (section = 'other')
-- ---------------------------------------------------------------------------

create table if not exists public.services (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references public.profiles (id) on delete cascade,
  section           text not null check (section in ('repair', 'other')),
  category          text not null,
  title             text not null check (char_length(title) between 5 and 120),
  description       text not null default '' check (char_length(description) <= 4000),
  city              text not null,
  address           text,
  price_from        numeric(10, 2) check (price_from is null or price_from >= 0),
  price_unit        text not null default 'job' check (price_unit in ('hour', 'm2', 'job', 'visit', 'day')),
  experience_years  integer check (experience_years is null or experience_years between 0 and 70),
  photos            text[] not null default '{}',
  contact_name      text,
  contact_phone     text,
  contact_telegram  text,
  contact_viber     text,
  contact_instagram text,
  rating            numeric(2, 1) not null default 0 check (rating between 0 and 5),
  reviews_count     integer not null default 0,
  is_promoted       boolean not null default false,
  promoted_until    timestamptz,
  source            text,
  source_id         text,
  source_url        text,
  merged_sources    jsonb not null default '[]'::jsonb,
  checked_at        timestamptz,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists services_city_idx     on public.services (city);
create index if not exists services_section_idx  on public.services (section);
create index if not exists services_created_idx  on public.services (created_at desc);
create index if not exists services_rating_idx   on public.services (rating desc);

-- ---------------------------------------------------------------------------
-- local_deals — акции заведений и магазинов
-- ---------------------------------------------------------------------------

create table if not exists public.local_deals (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references public.profiles (id) on delete cascade,
  title             text not null check (char_length(title) between 5 and 120),
  description       text not null default '' check (char_length(description) <= 4000),
  city              text not null,
  category          text not null default 'services'
                    check (category in ('food', 'beauty', 'fitness', 'shops', 'kids', 'services')),
  place_name        text,
  address           text,
  discount          text,
  valid_until       date,
  photos            text[] not null default '{}',
  contact_name      text,
  contact_phone     text,
  contact_telegram  text,
  contact_viber     text,
  contact_instagram text,
  rating            numeric(2, 1) not null default 0 check (rating between 0 and 5),
  reviews_count     integer not null default 0,
  is_promoted       boolean not null default false,
  promoted_until    timestamptz,
  source            text,
  source_id         text,
  source_url        text,
  merged_sources    jsonb not null default '[]'::jsonb,
  checked_at        timestamptz,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists deals_city_idx     on public.local_deals (city);
create index if not exists deals_created_idx  on public.local_deals (created_at desc);

-- ---------------------------------------------------------------------------
-- ads — сторис и нативная реклама в ленте (управляется только админом)
-- ---------------------------------------------------------------------------

create table if not exists public.ads (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 2 and 120),
  description  text not null default '',
  image_url    text,
  ad_type      text not null default 'feed' check (ad_type in ('story', 'feed')),
  target_tab   text not null default 'all' check (target_tab in ('all', 'home', 'masters', 'services', 'deals')),
  city         text not null default 'Вся Беларусь',
  link_url     text,
  expires_at   timestamptz,
  clicks       integer not null default 0,
  is_active    boolean not null default true,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists ads_active_idx on public.ads (ad_type, is_active, expires_at);

-- Инкремент кликов доступен анонимам, но не даёт доступа к остальным полям ads.
create or replace function public.increment_ad_clicks(ad_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.ads
     set clicks = clicks + 1
   where id = ad_id
     and is_active = true
     and (expires_at is null or expires_at > now());
$$;

revoke all on function public.increment_ad_clicks(uuid) from public;
grant execute on function public.increment_ad_clicks(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- bookmarks — избранное
-- ---------------------------------------------------------------------------

create table if not exists public.bookmarks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  item_type  text not null check (item_type in ('apartment', 'service', 'deal')),
  item_id    uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, item_type, item_id)
);

create index if not exists bookmarks_user_idx on public.bookmarks (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- reviews — оценки и отзывы
-- ---------------------------------------------------------------------------

create table if not exists public.reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  item_type   text not null check (item_type in ('apartment', 'service', 'deal')),
  item_id     uuid not null,
  rating      integer not null check (rating between 1 and 5),
  comment     text check (comment is null or char_length(comment) <= 600),
  author_name text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, item_type, item_id)
);

create index if not exists reviews_item_idx on public.reviews (item_type, item_id, created_at desc);

-- Автоматический пересчёт среднего рейтинга и количества отзывов.
create or replace function public.recalc_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text := coalesce(new.item_type, old.item_type);
  v_id   uuid := coalesce(new.item_id, old.item_id);
begin
  if v_type = 'service' then
    update public.services s
       set rating = coalesce((select round(avg(r.rating)::numeric, 1) from public.reviews r
                               where r.item_type = 'service' and r.item_id = v_id), 0),
           reviews_count = (select count(*) from public.reviews r
                             where r.item_type = 'service' and r.item_id = v_id)
     where s.id = v_id;
  elsif v_type = 'deal' then
    update public.local_deals d
       set rating = coalesce((select round(avg(r.rating)::numeric, 1) from public.reviews r
                               where r.item_type = 'deal' and r.item_id = v_id), 0),
           reviews_count = (select count(*) from public.reviews r
                             where r.item_type = 'deal' and r.item_id = v_id)
     where d.id = v_id;
  end if;
  return null;
end;
$$;

drop trigger if exists reviews_recalc on public.reviews;
create trigger reviews_recalc
  after insert or update or delete on public.reviews
  for each row execute function public.recalc_rating();

drop trigger if exists reviews_updated_at on public.reviews;
create trigger reviews_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Защита от самостоятельного VIP / смены владельца
-- ---------------------------------------------------------------------------

create or replace function public.protect_promotion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.owner_id := old.owner_id;
  if not public.is_admin() then
    new.is_promoted := old.is_promoted;
    new.promoted_until := old.promoted_until;
  end if;
  return new;
end;
$$;

drop trigger if exists apartments_protect on public.apartments;
create trigger apartments_protect before update on public.apartments
  for each row execute function public.protect_promotion();

drop trigger if exists services_protect on public.services;
create trigger services_protect before update on public.services
  for each row execute function public.protect_promotion();

drop trigger if exists deals_protect on public.local_deals;
create trigger deals_protect before update on public.local_deals
  for each row execute function public.protect_promotion();

drop trigger if exists apartments_updated_at on public.apartments;
create trigger apartments_updated_at before update on public.apartments
  for each row execute function public.set_updated_at();

drop trigger if exists services_updated_at on public.services;
create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();

drop trigger if exists deals_updated_at on public.local_deals;
create trigger deals_updated_at before update on public.local_deals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles    enable row level security;
alter table public.apartments  enable row level security;
alter table public.services    enable row level security;
alter table public.local_deals enable row level security;
alter table public.ads         enable row level security;
alter table public.bookmarks   enable row level security;
alter table public.reviews     enable row level security;

-- profiles ---------------------------------------------------------------
drop policy if exists "profiles select own or admin" on public.profiles;
create policy "profiles select own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles insert self" on public.profiles;
create policy "profiles insert self" on public.profiles
  for insert to authenticated with check (id = auth.uid() and is_admin = false);

drop policy if exists "profiles update own or admin" on public.profiles;
create policy "profiles update own or admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists "profiles delete admin" on public.profiles;
create policy "profiles delete admin" on public.profiles
  for delete to authenticated using (public.is_admin());

-- apartments -------------------------------------------------------------
drop policy if exists "apartments public read" on public.apartments;
create policy "apartments public read" on public.apartments
  for select using (is_active = true or owner_id = auth.uid() or public.is_admin());

drop policy if exists "apartments insert own" on public.apartments;
create policy "apartments insert own" on public.apartments
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "apartments update own or admin" on public.apartments;
create policy "apartments update own or admin" on public.apartments
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "apartments delete own or admin" on public.apartments;
create policy "apartments delete own or admin" on public.apartments
  for delete to authenticated using (owner_id = auth.uid() or public.is_admin());

-- services ---------------------------------------------------------------
drop policy if exists "services public read" on public.services;
create policy "services public read" on public.services
  for select using (is_active = true or owner_id = auth.uid() or public.is_admin());

drop policy if exists "services insert own" on public.services;
create policy "services insert own" on public.services
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "services update own or admin" on public.services;
create policy "services update own or admin" on public.services
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "services delete own or admin" on public.services;
create policy "services delete own or admin" on public.services
  for delete to authenticated using (owner_id = auth.uid() or public.is_admin());

-- local_deals ------------------------------------------------------------
drop policy if exists "deals public read" on public.local_deals;
create policy "deals public read" on public.local_deals
  for select using (is_active = true or owner_id = auth.uid() or public.is_admin());

drop policy if exists "deals insert own" on public.local_deals;
create policy "deals insert own" on public.local_deals
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "deals update own or admin" on public.local_deals;
create policy "deals update own or admin" on public.local_deals
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "deals delete own or admin" on public.local_deals;
create policy "deals delete own or admin" on public.local_deals
  for delete to authenticated using (owner_id = auth.uid() or public.is_admin());

-- ads --------------------------------------------------------------------
drop policy if exists "ads public read active" on public.ads;
create policy "ads public read active" on public.ads
  for select using (
    (is_active = true and (expires_at is null or expires_at > now()))
    or public.is_admin()
  );

drop policy if exists "ads admin insert" on public.ads;
create policy "ads admin insert" on public.ads
  for insert to authenticated with check (public.is_admin());

drop policy if exists "ads admin update" on public.ads;
create policy "ads admin update" on public.ads
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ads admin delete" on public.ads;
create policy "ads admin delete" on public.ads
  for delete to authenticated using (public.is_admin());

-- bookmarks --------------------------------------------------------------
drop policy if exists "bookmarks own read" on public.bookmarks;
create policy "bookmarks own read" on public.bookmarks
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "bookmarks own insert" on public.bookmarks;
create policy "bookmarks own insert" on public.bookmarks
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "bookmarks own delete" on public.bookmarks;
create policy "bookmarks own delete" on public.bookmarks
  for delete to authenticated using (user_id = auth.uid());

-- reviews ----------------------------------------------------------------
drop policy if exists "reviews public read" on public.reviews;
create policy "reviews public read" on public.reviews for select using (true);

drop policy if exists "reviews insert own" on public.reviews;
create policy "reviews insert own" on public.reviews
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "reviews update own or admin" on public.reviews;
create policy "reviews update own or admin" on public.reviews
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists "reviews delete own or admin" on public.reviews;
create policy "reviews delete own or admin" on public.reviews
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select on public.apartments, public.services, public.local_deals, public.ads, public.reviews
  to anon, authenticated;
grant insert, update, delete on public.apartments, public.services, public.local_deals, public.reviews
  to authenticated;
grant select, insert, update, delete on public.profiles, public.bookmarks, public.ads
  to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: bucket listings
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listings',
  'listings',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

drop policy if exists "listings public read" on storage.objects;
create policy "listings public read" on storage.objects
  for select using (bucket_id = 'listings');

drop policy if exists "listings insert own folder" on storage.objects;
create policy "listings insert own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listings' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "listings update own folder" on storage.objects;
create policy "listings update own folder" on storage.objects
  for update to authenticated
  using (bucket_id = 'listings' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'listings' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "listings delete own folder" on storage.objects;
create policy "listings delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listings' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Admin analytics (SECURITY DEFINER, доступ только администратору)
-- ---------------------------------------------------------------------------

create or replace function public.admin_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.admin_stats() from public;
grant execute on function public.admin_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin bootstrap
-- ---------------------------------------------------------------------------
-- 1) Зарегистрируйтесь в приложении через нужный email.
-- 2) Выполните:
--
--    update public.profiles set is_admin = true where email = 'you@example.com';
--
-- Дальше этот же email пропишите в NEXT_PUBLIC_ADMIN_EMAIL (см. .env.example).
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Site settings (контакты и текст футера, редактируются из админки)
-- ---------------------------------------------------------------------------

create table if not exists public.site_settings (
  id             text primary key default 'main',
  brand_tagline  text,
  about          text,
  phone          text,
  email          text,
  telegram       text,
  telegram_channel text,
  instagram      text,
  address        text,
  working_hours  text,
  footer_note    text,
  privacy_body   text,
  privacy_updated_at timestamptz,
  metrika_id     text,
  telegram_bot   text,
  home_limit     integer not null default 9,
  notify_sound_enabled boolean not null default true,
  notify_popup_enabled boolean not null default true,
  updated_at     timestamptz not null default now()
);

-- Настройки интеграций: Telegram-канал для автопостинга.
-- Таблица закрыта RLS: читать и писать может только админ.
create table if not exists public.integration_settings (
  id                 text primary key default 'main',
  telegram_bot_token text,
  telegram_channel   text,
  telegram_posting   boolean not null default false,
  updated_at         timestamptz not null default now()
);

alter table public.integration_settings enable row level security;

drop policy if exists "integration settings admin" on public.integration_settings;
create policy "integration settings admin" on public.integration_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update on public.integration_settings to authenticated;

insert into public.integration_settings (id) values ('main') on conflict (id) do nothing;

alter table public.site_settings enable row level security;

drop policy if exists "site settings public read" on public.site_settings;
create policy "site settings public read" on public.site_settings for select using (true);

drop policy if exists "site settings admin write" on public.site_settings;
create policy "site settings admin write" on public.site_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

insert into public.site_settings (id) values ('main') on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Storage: аватары профиля (сжимаются на клиенте до 320 px)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 1048576,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "avatars public read" on storage.objects;
create policy "avatars public read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars insert own folder" on storage.objects;
create policy "avatars insert own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars update own folder" on storage.objects;
create policy "avatars update own folder" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars delete own folder" on storage.objects;
create policy "avatars delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- master_works — примеры работ мастеров (портфолио)
-- ---------------------------------------------------------------------------

create table if not exists public.master_works (
  id          uuid primary key default gen_random_uuid(),
  service_id  uuid not null references public.services (id) on delete cascade,
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  image_url   text not null,
  caption     text not null default '' check (char_length(caption) <= 160),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists master_works_service_idx
  on public.master_works (service_id, sort_order, created_at desc);

alter table public.master_works enable row level security;

drop policy if exists "master_works public read" on public.master_works;
create policy "master_works public read" on public.master_works for select using (true);

drop policy if exists "master_works owner write" on public.master_works;
create policy "master_works owner write" on public.master_works for all
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- reports — жалобы на объявления (мошенничество, спам, неверные данные)
-- ---------------------------------------------------------------------------

create table if not exists public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid references public.profiles (id) on delete set null,
  item_type    text not null check (item_type in ('apartment', 'service', 'deal')),
  item_id      uuid not null,
  reason       text not null check (reason in ('scam', 'wrong_data', 'spam', 'no_answer', 'other')),
  comment      text not null default '' check (char_length(comment) <= 600),
  status       text not null default 'new' check (status in ('new', 'resolved', 'rejected')),
  admin_note   text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (reporter_id, item_type, item_id)
);

create index if not exists reports_status_idx on public.reports (status, created_at desc);

drop trigger if exists reports_updated_at on public.reports;
create trigger reports_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

alter table public.reports enable row level security;

drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own" on public.reports for insert
  to authenticated
  with check (reporter_id = auth.uid());

drop policy if exists "reports admin read" on public.reports;
create policy "reports admin read" on public.reports for select
  to authenticated
  using (public.is_admin());

drop policy if exists "reports admin update" on public.reports;
create policy "reports admin update" on public.reports for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "reports admin delete" on public.reports;
create policy "reports admin delete" on public.reports for delete
  to authenticated
  using (public.is_admin());
