-- Автоответ автора объявления на первое сообщение в переписке.
-- Вставлять сообщение от имени владельца может только эта функция (SECURITY DEFINER),
-- клиентская политика messages_send по-прежнему требует from_user = auth.uid().

alter table public.messages add column if not exists is_auto boolean not null default false;

create or replace function public.send_auto_reply(p_kind text, p_id uuid, p_to uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_text text;
  v_title text;
  v_first boolean;
begin
  if auth.uid() is null or p_to = auth.uid() then
    return false;
  end if;

  case p_kind
    when 'apartment' then
      select owner_id, auto_reply, title into v_owner, v_text, v_title from apartments where id = p_id;
    when 'repair', 'service' then
      select owner_id, auto_reply, title into v_owner, v_text, v_title from services where id = p_id;
    when 'deal' then
      select owner_id, auto_reply, title into v_owner, v_text, v_title from local_deals where id = p_id;
    else
      return false;
  end case;

  if v_owner is null or v_owner <> p_to or coalesce(btrim(v_text), '') = '' then
    return false;
  end if;

  select not exists (
    select 1
    from messages
    where listing_kind = p_kind
      and listing_id = p_id
      and from_user = p_to
      and to_user = auth.uid()
  ) into v_first;

  if not v_first then
    return false;
  end if;

  insert into messages (listing_kind, listing_id, listing_title, to_user, from_user, from_name, body, is_auto)
  values (
    p_kind,
    p_id,
    v_title,
    auth.uid(),
    p_to,
    (select full_name from profiles where id = p_to),
    btrim(v_text),
    true
  );

  return true;
end;
$$;

revoke all on function public.send_auto_reply(text, uuid, uuid) from public;
grant execute on function public.send_auto_reply(text, uuid, uuid) to authenticated;
