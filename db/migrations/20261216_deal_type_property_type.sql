-- Разделяем жильё по типу сделки и типу объекта:
-- sale / rent_daily / rent_long, apartment / house.
-- price_unit получает значение 'total' для продажи (цена объекта целиком).

alter table public.apartments drop constraint if exists apartments_price_unit_check;
alter table public.apartments
  add constraint apartments_price_unit_check check (price_unit in ('month', 'day', 'total'));

alter table public.apartments
  add column if not exists deal_type text not null default 'rent_long';
alter table public.apartments
  add column if not exists property_type text not null default 'apartment';

alter table public.apartments drop constraint if exists apartments_deal_type_check;
alter table public.apartments
  add constraint apartments_deal_type_check check (deal_type in ('sale', 'rent_daily', 'rent_long'));

alter table public.apartments drop constraint if exists apartments_property_type_check;
alter table public.apartments
  add constraint apartments_property_type_check check (property_type in ('apartment', 'house'));

-- существующие строки: price_unit='day' -> посуточная аренда
update public.apartments
   set deal_type = case when price_unit = 'day' then 'rent_daily' else 'rent_long' end
 where deal_type is null or deal_type = 'rent_long' and price_unit = 'day';

create index if not exists apartments_section_idx
  on public.apartments (deal_type, property_type, is_active);
