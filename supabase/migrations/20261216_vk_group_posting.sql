-- Публикация новых объявлений в группу ВКонтакте
alter table public.app_settings add column if not exists vk_group_token text default '';
alter table public.app_settings add column if not exists vk_group_id text default '';
alter table public.app_settings add column if not exists vk_group_posting boolean not null default false;

-- Пустые значения вместо null: админка читает эти поля как строки
update public.app_settings
set vk_group_token = coalesce(vk_group_token, ''),
    vk_group_id = coalesce(vk_group_id, '')
where id = 1;
