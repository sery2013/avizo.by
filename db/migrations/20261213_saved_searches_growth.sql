-- Подборки с уведомлениями, привязка Telegram, ответы на отзывы,
-- автоответ в переписке, ИИ-проверка, координаты и статистика автора.

-- ---------------------------------------------------------------------------
-- 1. Подборки (сохранённые поиски)
-- ---------------------------------------------------------------------------

create table if not exists public.saved_searches (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  title           text not null default '' check (char_length(title) <= 120),
  kind            text not null check (kind in ('apartment', 'service', 'deal')),
  city            text,
  rooms           integer check (rooms is null or rooms between 0 and 10),
  price_min       numeric(10, 2),
  price_max       numeric(10, 2),
  category        text,
  query           text check (query is null or char_length(query) <= 120),
  notify_site     boolean not null default true,
  notify_telegram boolean not null default false,
  last_seen_at    timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists saved_searches_user_idx
  on public.saved_searches (user_id, created_at desc);

drop trigger if exists saved_searches_updated_at on public.saved_searches;
create trigger saved_searches_updated_at
  before update on public.saved_searches
  for each row execute function public.set_updated_at();

alter table public.saved_searches enable row level security;

drop policy if exists "saved searches own" on public.saved_searches;
create policy "saved searches own" on public.saved_searches
  for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.saved_searches to authenticated;

-- Новые объявления, подходящие под подборку (с момента последней проверки).
create or replace function public.saved_search_matches(p_search uuid)
returns table (
  item_kind  text,
  item_id    uuid,
  title      text,
  city       text,
  price      numeric,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select * from public.saved_searches
     where id = p_search
       and (user_id = auth.uid() or coalesce(auth.role(), '') = 'service_role')
  )
  select 'apartment', a.id, a.title, a.city, a.price, a.created_at
    from public.apartments a, s
   where s.kind = 'apartment' and a.is_active
     and a.created_at > s.last_seen_at
     and (s.city is null or a.city = s.city)
     and (s.rooms is null or a.rooms = s.rooms)
     and (s.price_min is null or a.price >= s.price_min)
     and (s.price_max is null or a.price <= s.price_max)
     and (s.query is null or s.query = '' or a.title ilike '%' || s.query || '%')
  union all
  select 'service', v.id, v.title, v.city, v.price_from, v.created_at
    from public.services v, s
   where s.kind = 'service' and v.is_active
     and v.created_at > s.last_seen_at
     and (s.city is null or v.city = s.city)
     and (s.category is null or v.category = s.category)
     and (s.price_min is null or v.price_from >= s.price_min)
     and (s.price_max is null or v.price_from <= s.price_max)
     and (s.query is null or s.query = '' or v.title ilike '%' || s.query || '%')
  union all
  select 'deal', d.id, d.title, d.city, null::numeric, d.created_at
    from public.local_deals d, s
   where s.kind = 'deal' and d.is_active
     and d.created_at > s.last_seen_at
     and (s.city is null or d.city = s.city)
     and (s.category is null or d.category = s.category)
     and (s.query is null or s.query = '' or d.title ilike '%' || s.query || '%')
   order by 6 desc
$$;

revoke all on function public.saved_search_matches(uuid) from public;
grant execute on function public.saved_search_matches(uuid) to authenticated, service_role;

-- Счётчик новых объявлений по каждой подборке текущего пользователя.
create or replace function public.saved_search_counts()
returns table (search_id uuid, new_count integer)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, (select count(*)::int from public.saved_search_matches(s.id))
    from public.saved_searches s
   where s.user_id = auth.uid()
   order by s.created_at desc
$$;

revoke all on function public.saved_search_counts() from public;
grant execute on function public.saved_search_counts() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Привязка Telegram к профилю
-- ---------------------------------------------------------------------------

alter table public.profiles add column if not exists telegram_chat_id bigint;
alter table public.profiles add column if not exists telegram_username text;
alter table public.profiles add column if not exists telegram_linked_at timestamptz;

create table if not exists public.telegram_link_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '30 minutes',
  used_at    timestamptz,
  created_at timestamptz not null default now()
);

alter table public.telegram_link_tokens enable row level security;

drop policy if exists "telegram tokens own" on public.telegram_link_tokens;
create policy "telegram tokens own" on public.telegram_link_tokens
  for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.telegram_link_tokens to authenticated;

-- Смещение getUpdates: бот читает сообщения раз в полчаса из скрипта парсера.
create table if not exists public.telegram_bot_state (
  id             text primary key default 'main',
  last_update_id bigint not null default 0,
  updated_at     timestamptz not null default now()
);

insert into public.telegram_bot_state (id) values ('main') on conflict (id) do nothing;
alter table public.telegram_bot_state enable row level security;

-- ---------------------------------------------------------------------------
-- 3. Ответ владельца на отзыв
-- ---------------------------------------------------------------------------

alter table public.reviews add column if not exists reply text
  check (reply is null or char_length(reply) <= 1000);
alter table public.reviews add column if not exists replied_at timestamptz;

create or replace function public.is_item_owner(p_type text, p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.apartments a where p_type = 'apartment' and a.id = p_id and a.owner_id = auth.uid()
    union all
    select 1 from public.services s where p_type = 'service' and s.id = p_id and s.owner_id = auth.uid()
    union all
    select 1 from public.local_deals d where p_type = 'deal' and d.id = p_id and d.owner_id = auth.uid()
  );
$$;

revoke all on function public.is_item_owner(text, uuid) from public;
grant execute on function public.is_item_owner(text, uuid) to authenticated;

drop policy if exists "reviews owner reply" on public.reviews;
create policy "reviews owner reply" on public.reviews
  for update to authenticated
  using (public.is_item_owner(item_type, item_id) or public.is_admin())
  with check (public.is_item_owner(item_type, item_id) or public.is_admin());

-- Владелец может менять только ответ, оценку и текст отзыва — нет.
create or replace function public.guard_review_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and auth.uid() = old.user_id then
    return new;
  end if;
  if public.is_admin() then
    return new;
  end if;
  if new.rating is distinct from old.rating
     or new.comment is distinct from old.comment
     or new.user_id is distinct from old.user_id
     or new.item_type is distinct from old.item_type
     or new.item_id is distinct from old.item_id then
    raise exception 'Владелец может изменить только ответ на отзыв';
  end if;
  new.replied_at := coalesce(new.replied_at, now());
  return new;
end;
$$;

drop trigger if exists reviews_guard_reply on public.reviews;
create trigger reviews_guard_reply
  before update on public.reviews
  for each row execute function public.guard_review_reply();

-- ---------------------------------------------------------------------------
-- 4. Автоответ на первое сообщение по объявлению
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['apartments', 'services', 'local_deals'] loop
    execute format(
      'alter table public.%I add column if not exists auto_reply text check (auto_reply is null or char_length(auto_reply) <= 600)',
      t
    );
  end loop;
end $$;

create or replace function public.listing_autoreply(p_kind text, p_id uuid)
returns table (owner_id uuid, auto_reply text)
language sql
stable
security definer
set search_path = public
as $$
  select a.owner_id, a.auto_reply from public.apartments a where p_kind = 'apartment' and a.id = p_id
  union all
  select s.owner_id, s.auto_reply from public.services s where p_kind = 'service' and s.id = p_id
  union all
  select d.owner_id, d.auto_reply from public.local_deals d where p_kind = 'deal' and d.id = p_id
$$;

revoke all on function public.listing_autoreply(text, uuid) from public;

create or replace function public.messages_autoreply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  info record;
  already integer;
  author text;
begin
  select * into info from public.listing_autoreply(new.listing_kind, new.listing_id);
  if info.owner_id is null or info.auto_reply is null or btrim(info.auto_reply) = '' then
    return new;
  end if;
  if new.from_user = info.owner_id then
    return new;
  end if;

  select count(*) into already
    from public.messages m
   where m.listing_kind = new.listing_kind
     and m.listing_id = new.listing_id
     and m.from_user = info.owner_id
     and m.to_user = new.from_user;
  if already > 0 then
    return new;
  end if;

  select coalesce(p.full_name, 'Автор объявления') into author
    from public.profiles p where p.id = info.owner_id;

  insert into public.messages (listing_kind, listing_id, listing_title, to_user, from_user, from_name, body)
  values (new.listing_kind, new.listing_id, new.listing_title, new.from_user, info.owner_id, author, info.auto_reply);

  return new;
end;
$$;

drop trigger if exists messages_autoreply on public.messages;
create trigger messages_autoreply
  after insert on public.messages
  for each row execute function public.messages_autoreply();

-- ---------------------------------------------------------------------------
-- 5. ИИ-проверка объявлений, координаты и срок публикации
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['apartments', 'services', 'local_deals'] loop
    execute format(
      'alter table public.%I add column if not exists ai_status text check (ai_status is null or ai_status in (''ok'', ''suspect'', ''spam'', ''offtopic''))',
      t
    );
    execute format('alter table public.%I add column if not exists ai_reason text', t);
    execute format('alter table public.%I add column if not exists ai_checked_at timestamptz', t);
    execute format('alter table public.%I add column if not exists lat numeric(9, 6)', t);
    execute format('alter table public.%I add column if not exists lng numeric(9, 6)', t);
    execute format('alter table public.%I add column if not exists expires_at timestamptz', t);
    execute format(
      'update public.%I set expires_at = created_at + interval ''30 days'' where expires_at is null',
      t
    );
    execute format(
      'alter table public.%I alter column expires_at set default (now() + interval ''30 days'')',
      t
    );
    execute format('alter table public.%I alter column expires_at set not null', t);
    execute format(
      'create index if not exists %I on public.%I (ai_status) where ai_status is not null',
      t || '_ai_status_idx', t
    );
  end loop;
end $$;

-- Поднятие продлевает публикацию на 30 дней (владелец — не чаще раза в 12 часов).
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
    new.expires_at := greatest(coalesce(new.expires_at, now()), now() + interval '30 days');
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Статистика объявления для автора
-- ---------------------------------------------------------------------------

create or replace function public.listing_stats(p_kind text, p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
  view_count integer := 0;
begin
  if not (public.is_item_owner(p_kind, p_id) or public.is_admin()) then
    return '{}'::jsonb;
  end if;

  if p_kind = 'apartment' then
    select views into view_count from public.apartments where id = p_id;
  elsif p_kind = 'service' then
    select views into view_count from public.services where id = p_id;
  else
    select views into view_count from public.local_deals where id = p_id;
  end if;

  select jsonb_build_object(
    'views', coalesce(view_count, 0),
    'calls', (
      select count(*) from public.analytics_events
       where event = 'contact_click' and listing_kind = p_kind and listing_id = p_id
    ),
    'saved', (
      select count(*) from public.bookmarks
       where item_type = p_kind and item_id = p_id
    ),
    'messages', (
      select count(*) from public.messages
       where listing_kind = p_kind and listing_id = p_id
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.listing_stats(text, uuid) from public;
grant execute on function public.listing_stats(text, uuid) to authenticated;
