-- Публикация новых объявлений в группу ВКонтакте
alter table public.app_settings add column if not exists vk_group_token text;
alter table public.app_settings add column if not exists vk_group_id text;
alter table public.app_settings add column if not exists vk_group_posting boolean not null default false;
