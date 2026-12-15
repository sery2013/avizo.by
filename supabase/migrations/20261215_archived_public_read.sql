-- Архивные объявления должны открываться по прямой ссылке у обычных посетителей
-- (контакты скрывает интерфейс, лента и sitemap их не показывают).
create policy "apartments archived read" on public.apartments for select using (archived_at is not null);
create policy "services archived read" on public.services for select using (archived_at is not null);
create policy "deals archived read" on public.local_deals for select using (archived_at is not null);
