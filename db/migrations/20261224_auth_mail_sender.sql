-- Отправитель писем, который можно менять из админки без передеплоя.
-- Пустое значение означает «взять из секретов функции».

create table if not exists public.auth_mail_settings (
  id int primary key check (id = 1),
  sender_email text,
  sender_name text,
  reply_to text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.auth_mail_settings enable row level security;
-- Политик нет: таблица доступна только service_role, то есть функции auth-mail.

insert into public.auth_mail_settings (id) values (1) on conflict (id) do nothing;
