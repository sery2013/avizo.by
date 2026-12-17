-- Почта через Brevo. Письма подтверждения регистрации шлёт Supabase Auth,
-- поэтому в базе храним только данные доступа: их админ видит на вкладке
-- «Почта» и копирует в настройки SMTP Supabase. Таблица app_settings закрыта
-- политиками: анонимный ключ её не читает (проверено, отдаёт пустой ответ).

alter table public.app_settings
  add column if not exists brevo_smtp_login text default '',
  add column if not exists brevo_smtp_key text default '',
  add column if not exists brevo_api_key text default '',
  add column if not exists mail_sender_email text default '',
  add column if not exists mail_sender_name text default 'Avizo BY',
  add column if not exists mail_enabled boolean not null default false;
