-- Метро: справочник станций и расчёт ближайшей станции для квартир.
-- Координаты станций - из открытых данных (Википедия).

create table if not exists public.metro_stations (
  id   text primary key,
  city text not null default 'Минск',
  name text not null,
  line text not null,
  lat  double precision not null,
  lng  double precision not null
);

alter table public.metro_stations enable row level security;

drop policy if exists "metro stations public read" on public.metro_stations;
create policy "metro stations public read" on public.metro_stations
  for select to anon, authenticated using (true);

grant select on public.metro_stations to anon, authenticated;

insert into public.metro_stations (id, name, line, lat, lng) values
  ('malinovka', 'Малиновка', 'Московская', 53.84972, 27.47472),
  ('petrovshchina', 'Петровщина', 'Московская', 53.86472, 27.48611),
  ('mikhalovo', 'Михалово', 'Московская', 53.87667, 27.49694),
  ('grushevka', 'Грушевка', 'Московская', 53.88667, 27.51472),
  ('institut-kultury', 'Институт культуры', 'Московская', 53.88524, 27.53986),
  ('ploshchad-lenina', 'Площадь Ленина', 'Московская', 53.89167, 27.54797),
  ('oktyabrskaya', 'Октябрьская', 'Московская', 53.90167, 27.56083),
  ('ploshchad-pobedy', 'Площадь Победы', 'Московская', 53.90945, 27.57616),
  ('ploshchad-yakuba-kolasa', 'Площадь Якуба Коласа', 'Московская', 53.91596, 27.58389),
  ('akademiya-nauk', 'Академия наук', 'Московская', 53.92162, 27.59714),
  ('park-chelyuskintsev', 'Парк Челюскинцев', 'Московская', 53.9244, 27.61389),
  ('moskovskaya', 'Московская', 'Московская', 53.92798, 27.62735),
  ('vostok', 'Восток', 'Московская', 53.93456, 27.65103),
  ('borisovskiy-trakt', 'Борисовский тракт', 'Московская', 53.93917, 27.66722),
  ('uruchye', 'Уручье', 'Московская', 53.94583, 27.68972),
  ('kamennaya-gorka', 'Каменная Горка', 'Автозаводская', 53.90694, 27.43528),
  ('kuntsevshchina', 'Кунцевщина', 'Автозаводская', 53.90639, 27.45556),
  ('sportivnaya', 'Спортивная', 'Автозаводская', 53.90833, 27.47917),
  ('pushkinskaya', 'Пушкинская', 'Автозаводская', 53.90944, 27.49528),
  ('molodyozhnaya', 'Молодёжная', 'Автозаводская', 53.90639, 27.52111),
  ('frunzenskaya', 'Фрунзенская', 'Автозаводская', 53.90528, 27.53944),
  ('nemiga', 'Немига', 'Автозаводская', 53.90583, 27.55389),
  ('kupalovskaya', 'Купаловская', 'Автозаводская', 53.9017, 27.56096),
  ('pervomayskaya', 'Первомайская', 'Автозаводская', 53.89389, 27.57028),
  ('proletarskaya', 'Пролетарская', 'Автозаводская', 53.88998, 27.58656),
  ('traktornyy-zavod', 'Тракторный завод', 'Автозаводская', 53.88983, 27.61506),
  ('partizanskaya', 'Партизанская', 'Автозаводская', 53.8746, 27.63014),
  ('avtozavodskaya', 'Автозаводская', 'Автозаводская', 53.86904, 27.64865),
  ('mogilyovskaya', 'Могилёвская', 'Автозаводская', 53.86199, 27.6743),
  ('yubileynaya-ploshchad', 'Юбилейная площадь', 'Зеленолужская', 53.905, 27.5405),
  ('bogushevicha', 'Площадь Франтишка Богушевича', 'Зеленолужская', 53.8966, 27.5384),
  ('vokzalnaya', 'Вокзальная', 'Зеленолужская', 53.88972, 27.54694),
  ('kovalskaya-sloboda', 'Ковальская Слобода', 'Зеленолужская', 53.877, 27.5495),
  ('aerodromnaya', 'Аэродромная', 'Зеленолужская', 53.86813, 27.54585),
  ('nemorshanskiy-sad', 'Неморшанский сад', 'Зеленолужская', 53.84981, 27.53724),
  ('slutskiy-gostinets', 'Слуцкий гостинец', 'Зеленолужская', 53.842, 27.5337),
  ('profsoyuznaya', 'Профсоюзная', 'Зеленолужская', 53.9116, 27.54444),
  ('perespa', 'Переспа', 'Зеленолужская', 53.91745, 27.5581),
  ('komarovskaya', 'Комаровская', 'Зеленолужская', 53.92131, 27.56759),
  ('park-druzhby-narodov', 'Парк Дружбы народов', 'Зеленолужская', 53.93132, 27.57694)
on conflict (id) do update
  set name = excluded.name, line = excluded.line, lat = excluded.lat, lng = excluded.lng;

alter table public.apartments
  add column if not exists metro_station text,
  add column if not exists metro_minutes integer;

create index if not exists apartments_metro_idx
  on public.apartments (metro_station, metro_minutes);

-- Ближайшая станция: расстояние по прямой, время пешком при 80 м/мин и коэффициенте 1.3.
create or replace function public.set_apartment_metro()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  station_name text;
  distance double precision;
begin
  if new.lat is null or new.lng is null or coalesce(new.city, '') <> 'Минск' then
    new.metro_station := null;
    new.metro_minutes := null;
    return new;
  end if;

  select s.name,
        6371000 * 2 * asin(sqrt(
          power(sin(radians(s.lat - new.lat) / 2), 2) +
          cos(radians(new.lat)) * cos(radians(s.lat)) *
          power(sin(radians(s.lng - new.lng) / 2), 2)
        ))
    into station_name, distance
  from public.metro_stations s
  order by distance
  limit 1;

  if distance is not null and distance <= 4000 then
    new.metro_station := station_name;
    new.metro_minutes := greatest(1, round(distance * 1.3 / 80.0)::int);
  else
    new.metro_station := null;
    new.metro_minutes := null;
  end if;

  return new;
end;
$$;

drop trigger if exists apartments_metro on public.apartments;
create trigger apartments_metro
  before insert or update of lat, lng, city on public.apartments
  for each row execute function public.set_apartment_metro();

-- Пересчёт для уже опубликованных квартир.
update public.apartments set lat = lat where lat is not null and lng is not null;
