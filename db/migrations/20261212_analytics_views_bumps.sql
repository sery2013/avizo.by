-- Просмотры объявлений, поднятие в топ и собственная аналитика сайта.

-- ---------------------------------------------------------------------------
-- 1. Счётчик просмотров, поднятие и поле сортировки ленты
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['apartments', 'services', 'local_deals'] loop
    execute format('alter table public.%I add column if not exists views integer not null default 0', t);
    execute format('alter table public.%I add column if not exists bumped_at timestamptz', t);
    execute format('alter table public.%I add column if not exists sort_at timestamptz', t);
    execute format('update public.%I set sort_at = created_at where sort_at is null', t);
    execute format('alter table public.%I alter column sort_at set default now()', t);
    execute format('alter table public.%I alter column sort_at set not null', t);
    execute format(
      'create index if not exists %I on public.%I (is_promoted desc, sort_at desc)',
      t || '_feed_sort_idx', t
    );
  end loop;
end $$;

create or replace function public.sync_listing_sort_at()
returns trigger
language plpgsql
as $$
begin
  new.sort_at := greatest(
    coalesce(new.created_at, now()),
    coalesce(new.bumped_at, coalesce(new.created_at, now()))
  );
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['apartments', 'services', 'local_deals'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_sort_at', t);
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.sync_listing_sort_at()',
      t || '_sort_at', t
    );
  end loop;
end $$;

-- Поднимать объявление может админ в любое время, владелец - не чаще раза в 12 часов.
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
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['apartments', 'services', 'local_deals'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_bump_guard', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.guard_listing_bump()',
      t || '_bump_guard', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Журнал событий сайта
-- ---------------------------------------------------------------------------

create table if not exists public.analytics_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  event text not null,
  path text,
  listing_kind text,
  listing_id uuid,
  city text,
  session_id text,
  user_id uuid
);

create index if not exists analytics_events_created_idx on public.analytics_events (created_at desc);
create index if not exists analytics_events_event_created_idx on public.analytics_events (event, created_at desc);
create index if not exists analytics_events_listing_idx
  on public.analytics_events (listing_kind, listing_id, created_at desc);

alter table public.analytics_events enable row level security;

drop policy if exists "analytics insert anyone" on public.analytics_events;
create policy "analytics insert anyone" on public.analytics_events
  for insert to anon, authenticated with check (true);

drop policy if exists "analytics read admin" on public.analytics_events;
create policy "analytics read admin" on public.analytics_events
  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 3. Запись события + инкремент просмотров
-- ---------------------------------------------------------------------------

create or replace function public.track_event(
  p_event text,
  p_path text default null,
  p_kind text default null,
  p_id uuid default null,
  p_city text default null,
  p_session text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  allowed text[] := array['page_view', 'listing_view', 'contact_click'];
  seen integer;
  per_hour integer;
  target_table text;
  resolved_city text;
begin
  if p_event is null or not (p_event = any(allowed)) then
    return;
  end if;
  if p_event <> 'page_view' and p_id is null then
    return;
  end if;

  if p_session is not null then
    select count(*) into per_hour
      from public.analytics_events
     where session_id = p_session
       and created_at > now() - interval '1 hour';
    if per_hour > 400 then
      return;
    end if;

    if p_event = 'listing_view' then
      select count(*) into seen
        from public.analytics_events
       where event = 'listing_view'
         and listing_id = p_id
         and session_id = p_session
         and created_at > now() - interval '30 minutes';
      if seen > 0 then
        return;
      end if;
    end if;
  end if;

  if p_event = 'listing_view' then
    target_table := case p_kind
      when 'apartment' then 'apartments'
      when 'service' then 'services'
      when 'deal' then 'local_deals'
    end;
    if target_table is not null then
      execute format('select city from public.%I where id = $1', target_table) into resolved_city using p_id;
    end if;
  end if;

  insert into public.analytics_events (event, path, listing_kind, listing_id, city, session_id, user_id)
  values (
    p_event,
    left(nullif(p_path, ''), 200),
    nullif(p_kind, ''),
    p_id,
    coalesce(resolved_city, nullif(p_city, '')),
    left(nullif(p_session, ''), 64),
    auth.uid()
  );

  if target_table is not null and p_event = 'listing_view' then
    execute format('update public.%I set views = coalesce(views, 0) + 1 where id = $1', target_table)
      using p_id;
  end if;
end;
$$;

grant execute on function public.track_event(text, text, text, uuid, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Сводка для админки
-- ---------------------------------------------------------------------------

create or replace function public.analytics_summary(
  p_from timestamptz,
  p_to timestamptz,
  p_bucket text default 'day'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  result jsonb;
  bucket_unit text := case when p_bucket = 'month' then 'month' when p_bucket = 'week' then 'week' else 'day' end;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  select jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'bucket', bucket_unit,
    'totals', (
      select jsonb_build_object(
        'site_views', count(*) filter (where event = 'page_view'),
        'listing_views', count(*) filter (where event = 'listing_view'),
        'contact_clicks', count(*) filter (where event = 'contact_click'),
        'visitors', count(distinct session_id),
        'events', count(*)
      )
      from public.analytics_events
      where created_at >= p_from and created_at < p_to
    ),
    'series', coalesce((
      select jsonb_agg(row_to_json(bucket_rows) order by bucket_rows.bucket)
      from (
        select
          date_trunc(bucket_unit, created_at) as bucket,
          count(*) filter (where event = 'page_view') as site_views,
          count(*) filter (where event = 'listing_view') as listing_views,
          count(*) filter (where event = 'contact_click') as contact_clicks,
          count(distinct session_id) as visitors
        from public.analytics_events
        where created_at >= p_from and created_at < p_to
        group by 1
      ) bucket_rows
    ), '[]'::jsonb),
    'by_kind', coalesce((
      select jsonb_agg(row_to_json(kind_rows))
      from (
        select listing_kind as kind, count(*) as views
        from public.analytics_events
        where event = 'listing_view'
          and created_at >= p_from and created_at < p_to
          and listing_kind is not null
        group by 1
        order by 2 desc
      ) kind_rows
    ), '[]'::jsonb),
    'by_city', coalesce((
      select jsonb_agg(row_to_json(city_rows))
      from (
        select city, count(*) as views
        from public.analytics_events
        where event = 'listing_view'
          and created_at >= p_from and created_at < p_to
          and city is not null
        group by 1
        order by 2 desc
        limit 15
      ) city_rows
    ), '[]'::jsonb),
    'top_listings', coalesce((
      select jsonb_agg(row_to_json(top_rows))
      from (
        select
          e.listing_kind as kind,
          e.listing_id as id,
          coalesce(a.title, s.title, d.title) as title,
          coalesce(a.city, s.city, d.city) as city,
          count(*) filter (where e.event = 'listing_view') as views,
          count(*) filter (where e.event = 'contact_click') as clicks
        from public.analytics_events e
        left join public.apartments a on e.listing_kind = 'apartment' and a.id = e.listing_id
        left join public.services s on e.listing_kind = 'service' and s.id = e.listing_id
        left join public.local_deals d on e.listing_kind = 'deal' and d.id = e.listing_id
        where e.created_at >= p_from and e.created_at < p_to
          and e.listing_id is not null
        group by 1, 2, 3, 4
        order by count(*) desc
        limit 15
      ) top_rows
    ), '[]'::jsonb),
    'new_listings', (
      select count(*) from (
        select id from public.apartments where created_at >= p_from and created_at < p_to
        union all
        select id from public.services where created_at >= p_from and created_at < p_to
        union all
        select id from public.local_deals where created_at >= p_from and created_at < p_to
      ) created_rows
    ),
    'new_users', (select count(*) from public.profiles where created_at >= p_from and created_at < p_to)
  ) into result;

  return result;
end;
$$;

grant execute on function public.analytics_summary(timestamptz, timestamptz, text) to authenticated;
