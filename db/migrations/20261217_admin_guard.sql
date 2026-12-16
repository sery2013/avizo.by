-- Вход в админку с нового IP подтверждается кодом из Телеграма.
-- Права администратора действуют только в проверенной сессии.

create table if not exists public.admin_trusted_ips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  ip text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  unique (user_id, ip)
);

create table if not exists public.admin_sessions (
  session_id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  ip text,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

create table if not exists public.admin_login_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  code_hash text not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

create index if not exists admin_login_codes_user_idx on public.admin_login_codes (user_id, created_at desc);
create index if not exists admin_trusted_ips_user_idx on public.admin_trusted_ips (user_id, expires_at desc);

-- Политик нет: таблицы доступны только серверу (service_role).
alter table public.admin_trusted_ips enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.admin_login_codes enable row level security;

create or replace function public.current_session_id() returns uuid
language sql stable as $$
  select nullif(coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id',
    nullif(current_setting('request.jwt.claim.session_id', true), '')
  ), '')::uuid
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.is_admin and exists (
      select 1
      from public.admin_sessions s
      where s.session_id = public.current_session_id()
        and s.user_id = p.id
        and s.verified_at is not null
    )
    from public.profiles p
    where p.id = auth.uid()
  ), false)
$$;

-- Ключ капчи Turnstile хранится в настройках сайта: менять можно без пересборки.
alter table public.site_settings add column if not exists turnstile_site_key text;
