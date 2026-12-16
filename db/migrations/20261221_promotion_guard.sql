-- Закрепление и подъём объявления может менять только админ или сервисный ключ.
-- Функция и триггеры жили только в рабочей базе: при подъёме с нуля правило не
-- включалось, и владелец мог сам поставить себе закрепление.
-- Определения выгружены из прода, тело функции не менялось.

CREATE OR REPLACE FUNCTION public.guard_listing_promotion()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  admin_flag boolean;
  service_flag boolean;
begin
  if new.is_promoted is distinct from old.is_promoted
     or new.promoted_until is distinct from old.promoted_until
     or new.created_at is distinct from old.created_at then
    service_flag := coalesce(
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role',
      ''
    ) = 'service_role';
    if not service_flag then
      select coalesce(p.is_admin, false) into admin_flag from public.profiles p where p.id = auth.uid();
      if not coalesce(admin_flag, false) then
        raise exception 'Закреплять и поднимать объявления может только администратор';
      end if;
    end if;
  end if;
  return new;
end;
$function$

drop trigger if exists guard_promotion_apartments on public.apartments;
create trigger guard_promotion_apartments
  before update on public.apartments
  for each row execute function public.guard_listing_promotion();

drop trigger if exists guard_promotion_deals on public.local_deals;
create trigger guard_promotion_deals
  before update on public.local_deals
  for each row execute function public.guard_listing_promotion();

drop trigger if exists guard_promotion_services on public.services;
create trigger guard_promotion_services
  before update on public.services
  for each row execute function public.guard_listing_promotion();

drop trigger if exists app_settings_updated_at on public.app_settings;
create trigger app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();
