-- Поднятие объявлений: только администратор, пока нет платного режима для пользователей.

create or replace function public.guard_listing_bump()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.bumped_at is distinct from old.bumped_at and not public.is_admin() then
    raise exception 'Поднимать объявления может только администратор';
  end if;
  return new;
end;
$$;
