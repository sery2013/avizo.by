-- Push-уведомления в браузере: подписки, журнал отправок, настройки пользователя.
-- Отправку делает edge function `push-send` по расписанию pg_cron.

create table if not exists public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  endpoint     text not null,
  p256dh       text not null,
  auth         text not null,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push subs own" on public.push_subscriptions;
create policy "push subs own" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Журнал отправок: защита от повторов (один и тот же поиск, объявление, переписка).
create table if not exists public.push_log (
  id      bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind    text not null check (kind in ('search', 'price', 'message')),
  ref     text not null,
  sent_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);

create index if not exists push_log_sent_idx on public.push_log (sent_at desc);

alter table public.push_log enable row level security;

drop policy if exists "push log own read" on public.push_log;
create policy "push log own read" on public.push_log
  for select to authenticated
  using (user_id = auth.uid());

grant select on public.push_log to authenticated;

alter table public.profiles
  add column if not exists push_enabled  boolean not null default false,
  add column if not exists push_searches boolean not null default true,
  add column if not exists push_messages boolean not null default true,
  add column if not exists push_price    boolean not null default true;

alter table public.site_settings add column if not exists vapid_public_key text;
