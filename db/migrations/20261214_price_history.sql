-- История цен: одна строка на каждое изменение цены объявления.
-- Заполняется парсером при каждом прогоне (scripts/autoparser.py).

create table if not exists public.price_history (
  id bigserial primary key,
  kind text not null check (kind in ('apartment', 'service')),
  item_id uuid not null,
  price numeric not null check (price > 0),
  recorded_at timestamptz not null default now()
);

create index if not exists price_history_item_idx
  on public.price_history (kind, item_id, recorded_at desc);

alter table public.price_history enable row level security;

drop policy if exists "price history is public" on public.price_history;
create policy "price history is public"
  on public.price_history for select
  to anon, authenticated
  using (true);

-- Стартовая точка для объявлений, которые уже есть в базе.
insert into public.price_history (kind, item_id, price, recorded_at)
select 'apartment', id, price, now()
from public.apartments
where price is not null and price > 0 and is_active
  and not exists (
    select 1 from public.price_history h
    where h.kind = 'apartment' and h.item_id = apartments.id
  );

insert into public.price_history (kind, item_id, price, recorded_at)
select 'service', id, price_from, now()
from public.services
where price_from is not null and price_from > 0 and is_active
  and not exists (
    select 1 from public.price_history h
    where h.kind = 'service' and h.item_id = services.id
  );
