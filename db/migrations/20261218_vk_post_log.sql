-- Журнал постов в группу ВК: нужен, чтобы держать дневной лимит и паузы между постами.
create table if not exists public.vk_post_log (
  id bigserial primary key,
  item_kind text not null,
  item_id uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists vk_post_log_created_idx on public.vk_post_log (created_at desc);

alter table public.vk_post_log enable row level security;

-- Частота прогонов парсера: не чаще одного раза в 3.5 часа (около 6 в сутки).
alter table public.app_settings add column if not exists parser_last_run_at timestamptz;
