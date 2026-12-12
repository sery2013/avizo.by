-- Переписка в реальном времени и настройки уведомлений.

-- ---------------------------------------------------------------------------
-- 1. Realtime для сообщений
-- ---------------------------------------------------------------------------

alter table public.messages replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

create index if not exists messages_thread_idx
  on public.messages (listing_kind, listing_id, to_user, from_user, created_at);

create index if not exists messages_to_user_idx
  on public.messages (to_user, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Настройки уведомлений в site_settings
-- ---------------------------------------------------------------------------

alter table public.site_settings
  add column if not exists notify_sound_enabled boolean not null default true,
  add column if not exists notify_popup_enabled boolean not null default true;

-- ---------------------------------------------------------------------------
-- 3. Вся переписка по объявлению с одним человеком
-- ---------------------------------------------------------------------------

create or replace function public.message_thread(
  p_kind text,
  p_listing uuid,
  p_peer uuid,
  p_limit integer default 200
)
returns setof public.messages
language sql
stable
security definer
set search_path to 'public'
as $$
  select m.*
  from public.messages m
  where m.listing_kind = p_kind
    and m.listing_id = p_listing
    and (
      (m.from_user = auth.uid() and m.to_user = p_peer)
      or (m.from_user = p_peer and m.to_user = auth.uid())
    )
  order by m.created_at
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

grant execute on function public.message_thread(text, uuid, uuid, integer) to authenticated;
