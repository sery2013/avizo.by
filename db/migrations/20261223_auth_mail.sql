-- Письма сайта: подтверждение регистрации и сброс пароля.
-- Ключ Brevo и адрес отправителя живут в секретах функции auth-mail, а не в базе:
-- на фронтенд они не попадают.
--
-- Пароли и коды хранятся только в виде SHA-256 хешей, живут 30 минут,
-- одноразовые: после использования ставится used_at.

create table if not exists public.auth_mail_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  email text not null,
  kind text not null check (kind in ('signup', 'reset')),
  token_hash text not null unique,
  code_hash text,
  attempts int not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  ip text,
  created_at timestamptz not null default now()
);

create index if not exists auth_mail_tokens_email_idx on public.auth_mail_tokens (lower(email), kind, created_at desc);
create index if not exists auth_mail_tokens_user_idx on public.auth_mail_tokens (user_id, kind);

alter table public.auth_mail_tokens enable row level security;
-- Политик нет: таблица доступна только service_role, то есть функции auth-mail.

create table if not exists public.auth_mail_log (
  id bigserial primary key,
  email text not null,
  kind text not null,
  ip text,
  status text not null check (status in ('sent', 'error', 'blocked')),
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists auth_mail_log_created_idx on public.auth_mail_log (created_at desc);
create index if not exists auth_mail_log_email_idx on public.auth_mail_log (lower(email), created_at desc);
create index if not exists auth_mail_log_ip_idx on public.auth_mail_log (ip, created_at desc);

alter table public.auth_mail_log enable row level security;

-- Лимиты: не чаще раза в 60 секунд, не больше 5 писем в час на адрес,
-- 20 в час с одного IP и 250 в сутки всего (запас под бесплатный тариф Brevo).
-- Возвращает 'ok' или причину отказа. Блокировка на email+kind делает проверку атомарной.
create or replace function public.auth_mail_allow(
  p_email text,
  p_kind text,
  p_ip text default null,
  p_gap_seconds int default 60,
  p_email_hour int default 5,
  p_ip_hour int default 20,
  p_global_day int default 250
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_last timestamptz;
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtext(v_email || ':' || p_kind));

  select max(created_at) into v_last
    from public.auth_mail_log
   where lower(email) = v_email and kind = p_kind and status = 'sent';

  if v_last is not null and v_last > now() - make_interval(secs => p_gap_seconds) then
    return 'too_soon';
  end if;

  select count(*) into v_count
    from public.auth_mail_log
   where lower(email) = v_email and created_at > now() - interval '1 hour';
  if v_count >= p_email_hour then
    return 'email_limit';
  end if;

  if p_ip is not null and length(p_ip) > 0 then
    select count(*) into v_count
      from public.auth_mail_log
     where ip = p_ip and created_at > now() - interval '1 hour';
    if v_count >= p_ip_hour then
      return 'ip_limit';
    end if;
  end if;

  select count(*) into v_count
    from public.auth_mail_log
   where created_at > now() - interval '24 hours';
  if v_count >= p_global_day then
    return 'global_limit';
  end if;

  delete from public.auth_mail_tokens where expires_at < now() - interval '7 days';

  return 'ok';
end;
$$;

revoke all on function public.auth_mail_allow(text, text, text, int, int, int, int) from public;
grant execute on function public.auth_mail_allow(text, text, text, int, int, int, int) to service_role;

-- Поиск пользователя по почте для сброса пароля: auth.users закрыт от PostgREST.
create or replace function public.auth_user_id_by_email(p_email text)
returns uuid
language sql
security definer
set search_path = public, auth
as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;

revoke all on function public.auth_user_id_by_email(text) from public;
grant execute on function public.auth_user_id_by_email(text) to service_role;

-- Сводка для админки: сколько писем ушло и что сломалось.
create or replace function public.auth_mail_stats()
returns json
language sql
security definer
set search_path = public
as $$
  select json_build_object(
    'sent', (select count(*) from public.auth_mail_log where status = 'sent' and created_at > now() - interval '24 hours'),
    'errors', (select count(*) from public.auth_mail_log where status = 'error' and created_at > now() - interval '24 hours'),
    'blocked', (select count(*) from public.auth_mail_log where status = 'blocked' and created_at > now() - interval '24 hours'),
    'last', coalesce((
      select json_agg(row_to_json(t)) from (
        select email, kind, status, detail, created_at
          from public.auth_mail_log
         order by created_at desc
         limit 10
      ) t
    ), '[]'::json)
  );
$$;

revoke all on function public.auth_mail_stats() from public;
grant execute on function public.auth_mail_stats() to service_role;
