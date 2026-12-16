-- get_peer_info отдаёт имя, аватар и время «был в сети» по номеру профиля.
-- Номер профиля виден на публичной странице продавца, поэтому анонимный вызов
-- позволял узнать чужую активность без входа на сайт. Оставляем только вошедшим.
-- Вызов есть только в переписке (MessageListPane, MessageThreadPage), то есть
-- после входа; при ошибке интерфейс показывает запасное имя.
revoke execute on function public.get_peer_info(uuid[]) from public, anon;
grant execute on function public.get_peer_info(uuid[]) to authenticated, service_role;
