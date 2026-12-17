-- Ключ Brevo можно хранить в базе и менять из админки.
-- Пустое значение означает «взять из секретов функции».

alter table public.auth_mail_settings add column if not exists brevo_api_key text;
