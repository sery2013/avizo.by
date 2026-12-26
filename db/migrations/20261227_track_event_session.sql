-- Событие без session_id обходило лимиты track_event: можно было крутить
-- views объявления анонимными вызовами. Сессию теперь обязательно передавать.
create or replace function public.track_event(
  p_event text,
  p_path text default null,
  p_kind text default null,
  p_id uuid default null,
  p_city text default null,
  p_session text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed text[] := array['page_view', 'listing_view', 'contact_click'];
  seen integer;
  per_hour integer;
  target_table text;
  resolved_city text;
begin
  if p_event is null or not (p_event = any(allowed)) then
    return;
  end if;
  if p_session is null or length(btrim(p_session)) = 0 then
    return;
  end if;
  if p_event <> 'page_view' and p_id is null then
    return;
  end if;

  select count(*) into per_hour
    from public.analytics_events
   where session_id = p_session
     and created_at > now() - interval '1 hour';
  if per_hour > 400 then
    return;
  end if;

  if p_event = 'listing_view' then
    select count(*) into seen
      from public.analytics_events
     where event = 'listing_view'
       and listing_id = p_id
       and session_id = p_session
       and created_at > now() - interval '30 minutes';
    if seen > 0 then
      return;
    end if;

    target_table := case p_kind
      when 'apartment' then 'apartments'
      when 'service' then 'services'
      when 'deal' then 'local_deals'
    end;
    if target_table is not null then
      execute format('select city from public.%I where id = $1', target_table) into resolved_city using p_id;
    end if;
  end if;

  insert into public.analytics_events (event, path, listing_kind, listing_id, city, session_id, user_id)
  values (
    p_event,
    left(nullif(p_path, ''), 200),
    nullif(p_kind, ''),
    p_id,
    coalesce(resolved_city, nullif(p_city, '')),
    left(nullif(p_session, ''), 64),
    auth.uid()
  );

  if target_table is not null and p_event = 'listing_view' then
    execute format('update public.%I set views = coalesce(views, 0) + 1 where id = $1', target_table)
      using p_id;
  end if;
end $$;

revoke all on function public.track_event(text, text, text, uuid, text, text) from public;
grant execute on function public.track_event(text, text, text, uuid, text, text) to anon, authenticated, service_role;
