-- Восстановление скрытых по жалобам объявлений запускает pg_cron раз в 15 минут
-- от имени владельца базы. Клиентам эта функция не нужна: без отзыва прав любой
-- анонимный запрос снимал пометку модерации с объявления старше суток.
revoke execute on function public.restore_reports_hidden() from public;
grant execute on function public.restore_reports_hidden() to service_role;
