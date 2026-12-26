-- Уборка одноразовых записей и срок жизни админских сессий.
-- Раньше admin_sessions жила, пока существует браузерная сессия Supabase,
-- а сессии Supabase не истекают: украденный refresh-токен давал админку
-- навсегда. Теперь подтверждение входа стареет за 14 дней.
create or replace function public.cleanup_ephemeral()
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.admin_sessions s
   where not exists (select 1 from auth.sessions a where a.id = s.session_id)
      or (s.verified_at is null and s.created_at < now() - interval '1 day')
      or s.verified_at < now() - interval '14 days';
  delete from public.admin_trusted_ips where expires_at < now();
  delete from public.admin_login_codes where expires_at < now() - interval '1 hour';
  delete from public.telegram_link_tokens where expires_at < now() - interval '1 day';
  delete from public.phone_verifications where expires_at < now() - interval '1 day';
$$;

revoke all on function public.cleanup_ephemeral() from public, anon, authenticated;
grant execute on function public.cleanup_ephemeral() to service_role;

select cron.unschedule('cleanup-ephemeral')
 where exists (select 1 from cron.job where jobname = 'cleanup-ephemeral');
select cron.schedule('cleanup-ephemeral', '20 3 * * *', $job$select public.cleanup_ephemeral()$job$);
