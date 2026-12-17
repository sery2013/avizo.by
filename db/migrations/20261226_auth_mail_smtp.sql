-- Способ отправки и SMTP: всё это можно задать в админке.
-- Пустые значения означают «не использовать SMTP».

alter table public.auth_mail_settings
  add column if not exists transport text,
  add column if not exists smtp_host text,
  add column if not exists smtp_port int,
  add column if not exists smtp_login text,
  add column if not exists smtp_password text;
