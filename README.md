# CityPulse BY

Мобильный PWA-сервис объявлений для городов Беларуси: аренда квартир от собственников,
мастера по ремонту, локальные услуги и скидки заведений.

Приложение собирается в **полностью статический** сайт (Vite + React + TypeScript) и хостится
на GitHub Pages. Бэкенд — **Supabase** (Auth, Postgres + RLS, Storage), обращения к нему идут
напрямую из браузера. Никакого серверного рантайма нет.

## Возможности

- **Город** — выбор города (Минск, Гродно, Брест, Витебск, Гомель, Могилёв и др.), выбор
  запоминается в `localStorage`, лента и сторис фильтруются по городу.
- **Лента** — квартиры, мастера, услуги и акции; сортировка (новые / цена / рейтинг),
  поиск по заголовку, адресу и категории, фильтры (район, комнаты, цена), VIP-поднятие в топ.
- **Сторис и нативная реклама** — полноэкранный просмотр с прогрессом, переход по ссылке,
  счётчик кликов (RPC `increment_ad_clicks`).
- **Карточка объявления** — галерея фото, цена, характеристики, контакты (телефон, Telegram,
  Viber, Instagram), отзывы со звёздами и формой оценки.
- **Избранное** — у гостя в `localStorage`, у авторизованного пользователя синхронизируется
  с таблицей `bookmarks`.
- **Публикация** — квартира, мастер, услуга или акция; загрузка до 6 фото в Supabase Storage
  (сжатие на клиенте), редактирование и снятие своих объявлений.
- **Профиль** — статистика, мои объявления, избранное, вход/регистрация (email + magic link,
  Google, Яндекс).
- **Админ-панель** — сторис и реклама, модерация объявлений, VIP-продвижение, аналитика
  по городам и кликам (только для `profiles.is_admin = true`).
- **PWA** — манифест, иконки (включая maskable), service worker с офлайн-оболочкой,
  установка на домашний экран, `404.html` для deep links на GitHub Pages.

## Стек

| Слой | Технологии |
| --- | --- |
| UI | React 18, TypeScript, Tailwind CSS, lucide-react |
| Сборка | Vite 5 (`base` из `VITE_BASE`), `output` — статические файлы в `dist/` |
| Роутинг | react-router-dom (`BrowserRouter` с `basename` из `import.meta.env.BASE_URL`) |
| Бэкенд | Supabase: Auth, Postgres (RLS), Storage, RPC |
| PWA | `manifest.webmanifest`, service worker, `404.html` |

## Быстрый старт

```bash
npm ci
cp .env.example .env.local   # заполните значения из Supabase → Project Settings → API
npm run dev                  # http://localhost:5173
```

Сборка и локальный просмотр production-версии:

```bash
npm run build     # tsc --noEmit && vite build && postbuild (404.html + .nojekyll)
npm run preview
```

## Настройка Supabase

1. Создайте проект на [supabase.com](https://supabase.com).
2. Откройте **SQL Editor** и выполните целиком [`supabase_schema.sql`](./supabase_schema.sql).
   Скрипт идемпотентен: создаёт таблицы `profiles`, `apartments`, `services`, `local_deals`,
   `ads`, `bookmarks`, `reviews`, триггеры, RLS-политики, бакет `listings` и функцию
   `admin_stats()`.
3. **Authentication → Providers**: включите Email (можно magic link), Google и/или Yandex.
   Для OAuth-провайдеров добавьте redirect URL вашего сайта:
   `https://<user>.github.io/<repo>/` и `http://localhost:5173/`.
4. **Authentication → URL Configuration**: Site URL — адрес приложения,
   Redirect URLs — те же адреса (и `/**` при необходимости).
5. Назначьте администратора после первой регистрации:

   ```sql
   update public.profiles set is_admin = true where email = 'you@example.com';
   ```

6. При необходимости добавьте демо-контент: создайте пару объявлений через интерфейс
   или вставьте строки в `apartments` / `services` / `local_deals` / `ads` от имени
   администратора (RLS требует `owner_id = auth.uid()`).

### Переменные окружения

| Переменная | Обязательна | Назначение |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | да | URL проекта Supabase |
| `VITE_SUPABASE_ANON_KEY` | да | Публичный anon-ключ (безопасен при включённом RLS) |
| `NEXT_PUBLIC_ADMIN_EMAIL` | нет | Email, для которого показывается ярлык «Админ-панель»; доступ всё равно проверяет RLS |
| `VITE_BASE` | нет | Базовый путь сборки: `/<repo>/` для project pages, `/` для user pages и своего домена |
| `VITE_YANDEX_PROVIDER` | нет | ID OAuth-провайдера Яндекса (`yandex` или `custom:yandex`) |

`service_role` ключ в клиент **не попадает** и не нужен.

## Деплой на GitHub Pages

1. Запушьте репозиторий на GitHub (ветка `main` или `master`).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. Добавьте секреты репозитория (**Settings → Secrets and variables → Actions**):
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, при необходимости
   `NEXT_PUBLIC_ADMIN_EMAIL` и `VITE_YANDEX_PROVIDER`.
4. Workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) сам вычислит
   `VITE_BASE` (`/<repo>/` или `/` для `*.github.io`) и опубликует `dist/`.

`dist/404.html` — копия `index.html`, поэтому прямые ссылки вида `/admin` или
`/profile/bookmarks` открываются корректно. `.nojekyll` отключает обработку Jekyll.

## Структура проекта

```
src/
  components/        Header, Stories, карточки, Sheet, DetailSheet, ReviewsSection, ...
  components/ui/     Sheet, Field, Avatar и другие примитивы
  pages/             FeedPage, ListingEditor, Profile, Admin, SetupNotice
  hooks/             useAuth, useCity, useBookmarks, useToast
  lib/               supabase-клиент, типы, запросы, константы, утилиты
public/              manifest.webmanifest, sw.js, icons/
scripts/             generate-icons.mjs, postbuild.mjs
supabase_schema.sql  схема БД, RLS, Storage, аналитика
```

## Безопасность

- RLS включён на всех таблицах: читать активные объявления может любой, изменять — только
  владелец или администратор.
- Триггеры `protect_promotion` и `protect_profile` не дают самостоятельно выдать себе VIP,
  сменить владельца или `is_admin`.
- `is_admin()` — `SECURITY DEFINER`-функция, политики не рекурсируют.
- Storage-политики разрешают запись только в папку `listings/<uid>/…`; размер файла до 5 МБ,
  MIME ограничен изображениями.
- `admin_stats()` и `increment_ad_clicks()` — единственные RPC; первая проверяет администратора,
  вторая меняет только счётчик кликов.
- Anon-ключ публичен по дизайну: вся защита данных обеспечивается RLS.

## Скрипты

| Команда | Что делает |
| --- | --- |
| `npm run dev` | dev-сервер Vite |
| `npm run build` | типы + production-сборка + `404.html`/`.nojekyll` |
| `npm run preview` | локальный просмотр собранного `dist/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run icons` | пересборка PNG-иконок из `public/icons/icon.svg` (sharp) |
