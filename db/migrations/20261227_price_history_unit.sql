-- Часть точек истории цен записана без единицы (источник её не отдал), из-за этого
-- клиент не может сравнить «было/стало» и снижение не показывается. Подставляем
-- единицу из ближайшей более ранней точки того же объявления.
with first_unit as (
  select distinct on (kind, item_id) kind, item_id, price_unit
    from public.price_history
   where price_unit is not null
   order by kind, item_id, recorded_at
)
update public.price_history ph
   set price_unit = f.price_unit
  from first_unit f
 where ph.kind = f.kind
   and ph.item_id = f.item_id
   and ph.price_unit is null;
