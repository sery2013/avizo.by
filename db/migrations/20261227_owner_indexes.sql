-- Профиль и страница продавца читают owner_id + is_active с сортировкой по дате:
-- без индекса это seq scan по всей таблице на каждый запрос.
create index if not exists apartments_owner_idx
  on public.apartments (owner_id, is_active, created_at desc) where owner_id is not null;

create index if not exists services_owner_idx
  on public.services (owner_id, is_active, created_at desc) where owner_id is not null;

create index if not exists local_deals_owner_idx
  on public.local_deals (owner_id, is_active, created_at desc) where owner_id is not null;
