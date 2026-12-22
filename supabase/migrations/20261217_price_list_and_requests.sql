-- Прайс-лист услуг, заявки на объявления, значки проверенных продавцов.

-- ---------------------------------------------------------------------------
-- Прайс-лист мастера
-- ---------------------------------------------------------------------------
alter table public.services add column if not exists price_list jsonb not null default '[]'::jsonb;

alter table public.services drop constraint if exists services_price_list_shape;
alter table public.services add constraint services_price_list_shape check (
  jsonb_typeof(price_list) = 'array' and jsonb_array_length(price_list) <= 10
);

comment on column public.services.price_list is
  'Прайс-лист: [{"title": "Ремонт под ключ", "price": 120, "unit": "m2", "from": true, "free": false}]';

-- ---------------------------------------------------------------------------
-- Заявки на объявления
-- ---------------------------------------------------------------------------
create table if not exists public.listing_requests (
  id uuid primary key default gen_random_uuid(),
  listing_kind text not null check (listing_kind in ('apartment', 'service', 'deal')),
  listing_id uuid not null,
  listing_title text,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  phone text not null check (char_length(btrim(phone)) between 7 and 40),
  need text check (need is null or char_length(need) <= 160),
  address text check (address is null or char_length(address) <= 160),
  when_text text check (when_text is null or char_length(when_text) <= 80),
  comment text check (comment is null or char_length(comment) <= 1000),
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'closed')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists listing_requests_owner_idx on public.listing_requests (owner_id, created_at desc);
create index if not exists listing_requests_author_idx on public.listing_requests (author_id, created_at desc);
create index if not exists listing_requests_listing_idx on public.listing_requests (listing_kind, listing_id);

alter table public.listing_requests enable row level security;

drop policy if exists listing_requests_read on public.listing_requests;
create policy listing_requests_read on public.listing_requests
  for select to authenticated
  using (owner_id = auth.uid() or author_id = auth.uid() or public.is_admin());

drop policy if exists listing_requests_update on public.listing_requests;
create policy listing_requests_update on public.listing_requests
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

grant select, update on public.listing_requests to authenticated;
grant all on public.listing_requests to service_role;

-- ---------------------------------------------------------------------------
-- Связь заявки с перепиской
-- ---------------------------------------------------------------------------
alter table public.messages add column if not exists request_id uuid
  references public.listing_requests(id) on delete set null;

create index if not exists messages_request_idx on public.messages (request_id);

-- Гостевая заявка приходит без автора, поэтому from_user должен допускать NULL.
alter table public.messages alter column from_user drop not null;

-- Автоответ объявления не должен отвечать на заявку: у гостевой заявки нет from_user.
create or replace function public.messages_autoreply()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  info record;
  already integer;
  author text;
begin
  if new.request_id is not null then
    return new;
  end if;
  if new.from_user is null then
    return new;
  end if;

  select * into info from public.listing_autoreply(new.listing_kind, new.listing_id);
  if info.owner_id is null or info.auto_reply is null or btrim(info.auto_reply) = '' then
    return new;
  end if;
  if new.from_user = info.owner_id then
    return new;
  end if;

  select count(*) into already
    from public.messages m
   where m.listing_kind = new.listing_kind
     and m.listing_id = new.listing_id
     and m.from_user = info.owner_id
     and m.to_user = new.from_user;
  if already > 0 then
    return new;
  end if;

  select coalesce(p.full_name, 'Автор объявления') into author
    from public.profiles p where p.id = info.owner_id;

  insert into public.messages (listing_kind, listing_id, listing_title, to_user, from_user, from_name, body)
  values (new.listing_kind, new.listing_id, new.listing_title, new.from_user, info.owner_id, author, info.auto_reply);

  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Отправка заявки: запись заявки + карточка в переписке у автора объявления
-- ---------------------------------------------------------------------------
create or replace function public.submit_listing_request(
  p_kind text,
  p_id uuid,
  p_name text,
  p_phone text,
  p_need text default null,
  p_address text default null,
  p_when text default null,
  p_comment text default null
)
returns table (created_request uuid, created_message uuid)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_owner uuid;
  v_title text;
  v_active boolean;
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_need text := nullif(btrim(coalesce(p_need, '')), '');
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  v_when text := nullif(btrim(coalesce(p_when, '')), '');
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
  v_req uuid;
  v_msg uuid;
  v_body text;
  v_recent integer;
begin
  if p_kind is null or p_kind not in ('apartment', 'service', 'deal') then
    raise exception 'Неизвестный тип объявления';
  end if;
  if char_length(v_name) < 2 then
    raise exception 'Укажите имя';
  end if;
  if char_length(v_phone) < 7 then
    raise exception 'Укажите телефон';
  end if;
  if char_length(coalesce(v_comment, '')) > 1000 then
    raise exception 'Комментарий слишком длинный';
  end if;

  if p_kind = 'apartment' then
    select a.owner_id, a.title, a.is_active into v_owner, v_title, v_active
      from public.apartments a where a.id = p_id;
  elsif p_kind = 'service' then
    select s.owner_id, s.title, s.is_active into v_owner, v_title, v_active
      from public.services s where s.id = p_id;
  else
    select d.owner_id, d.title, d.is_active into v_owner, v_title, v_active
      from public.local_deals d where d.id = p_id;
  end if;

  if v_owner is null or v_active is not true then
    raise exception 'Объявление недоступно';
  end if;
  if v_uid = v_owner then
    raise exception 'Это ваше объявление';
  end if;

  select count(*) into v_recent
    from public.listing_requests r
   where r.phone = v_phone
     and r.created_at > now() - interval '1 hour';
  if v_recent >= 3 then
    raise exception 'Слишком много заявок с этого номера, попробуйте через час';
  end if;

  insert into public.listing_requests
    (listing_kind, listing_id, listing_title, owner_id, author_id, name, phone, need, address, when_text, comment)
  values
    (p_kind, p_id, v_title, v_owner, v_uid, v_name, v_phone, v_need, v_address, v_when, v_comment)
  returning id into v_req;

  v_body := 'Заявка: ' || coalesce(v_need, 'консультация')
    || case when v_address is not null then ', ' || v_address else '' end
    || case when v_when is not null then ', ' || v_when else '' end;

  insert into public.messages
    (listing_kind, listing_id, listing_title, to_user, from_user, from_name, from_contact, body, request_id)
  values
    (p_kind, p_id, v_title, v_owner, v_uid, v_name, v_phone, left(v_body, 500), v_req)
  returning id into v_msg;

  return query select v_req, v_msg;
end;
$function$;

grant execute on function public.submit_listing_request(text, uuid, text, text, text, text, text, text)
  to anon, authenticated;

-- Гостевая заявка: у неё нет автора, поэтому обычная переписка её не находит.
create or replace function public.guest_message_thread(p_request uuid, p_limit integer default 50)
returns setof public.messages
language sql
stable
security definer
set search_path to 'public'
as $function$
  select m.*
  from public.messages m
  where m.request_id = p_request
    and m.to_user = auth.uid()
    and m.from_user is null
  order by m.created_at
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;

grant execute on function public.guest_message_thread(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Значок «Проверен»: статус подтверждения номера для списка и переписки
-- ---------------------------------------------------------------------------
create or replace function public.verified_sellers(p_ids uuid[])
returns table (id uuid, phone_verified boolean)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select p.id, (p.phone_verified_at is not null)
  from public.profiles p
  where p.id = any(p_ids);
$function$;

grant execute on function public.verified_sellers(uuid[]) to anon, authenticated;
