# AGENTS.md

## Project

Avizo BY - mobile-first PWA (Vite + React + TypeScript + Tailwind) for housing, tradesmen,
services and local deals in Belarusian cities. Static build (`dist/`) deployed to GitHub Pages;
Supabase is the only backend and is called directly from the browser.

## Commands

- `npm run dev` - Vite dev server (default port 5173).
- `npm run build` - `tsc --noEmit && vite build && node scripts/postbuild.mjs`.
- `npm run preview` - serve the built `dist/`.
- `npm run typecheck` - types only.
- `npm run icons` - regenerate PNG icons from `public/icons/icon.svg` via sharp.

## Conventions

- No server runtime: never add SSR, API routes or Node-only code to `src/`.
- All Supabase access goes through `src/lib/queries.ts`; components use hooks (`useAuth`,
  `useCity`, `useBookmarks`, `useToast`).
- Every table has RLS. New tables need policies plus a grant, and admin-only writes must check
  `public.is_admin()`. Owner/promotion fields are protected by triggers.
- UI copy is Russian, mobile-first (max width 480px, `app-frame`), Tailwind utility classes with
  design tokens in `tailwind.config.js` (`brand`, `ink`, `surface`).
- Price units are stored as `month | day | hour | m2 | job | visit` and localized in the UI with
  `unitLabel()`; city names in prose use `cityIn()` (prepositional case).
- Cities live in `src/lib/constants.ts` as `REGIONS` (6 областей + г. Минск, ~137 городов);
  `CITIES` is the flattened list used by filters, `cityIn()` declines names to the prepositional
  case with rule-based fallbacks and an override map - add an override for irregular names.
- Desktop layout: `.app-frame` widens at `sm/md/lg/xl`; the feed grid is 1 → 2 (`sm`) → 3 (`xl`)
  columns, the header shows inline nav at `lg` and `BottomNav` is `lg:hidden`. Keep the mobile
  widths untouched when changing layout.
- Deep links rely on `dist/404.html` (copy of `index.html`) and `BrowserRouter` `basename`
  derived from `import.meta.env.BASE_URL` - keep both when touching routing.

## Feed pagination

- `fetchApartments/fetchServices/fetchDeals` are paginated: `(city, filters, page, pageSize)` →
  `{ items, total }` with `count: 'exact'` + `.range()`. Page size lives in `FEED_PAGE_SIZE` (12).
- `FeedPage` keeps the page in the URL (`?page=2`) and resets it to 1 whenever filters/city/tab change;
  `src/components/ui/Pagination.tsx` renders the numbered control. Ads are interleaved on page 1 only.
- Ordering always adds `id` as a tiebreaker so pages never repeat or skip rows.

## Trust features

- `master_works` - master portfolio photos (up to 24 per listing), uploaded from
  `ListingEditor` («Примеры работ», only for `kind === 'repair'` when editing an existing listing) and
  rendered by `MasterWorks` in the detail sheet. Files go to the listings bucket under `works/`.
- `reports` - complaints with reasons `scam | wrong_data | spam | no_answer | other`, one per user per
  item, readable/writable by admins only (`ReportPanel` in the detail sheet, `ReportsAdmin` tab in the
  admin panel). "Скрыть объявление" sets `is_active = false` on the reported row.

## Autoparser (scripts/autoparser.py)

- Target schedule: GitHub Actions `.github/workflows/parser.yml` every 30 minutes. The file
  is kept in `scripts/parser.workflow.yml` because the current git token has no `workflow`
  scope; move it into `.github/workflows/` once a token with that scope is available.
- Needs only
  `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` repo secrets. The OpenRouter key, model,
  VK token and Telegram channel list live in `app_settings` (id = 1) and are edited in
  Admin → «ИИ».
- GitHub `schedule` triggers are unreliable here: over two days only a handful of scheduled
  runs fired and the daily Pages cron was missed too. Supabase pg_cron job `parser-dispatch`
  (`5 * * * *`) now dispatches `parser.yml` through `net.http_post` with the GitHub token
  stored in Vault (`github_parser_token`). Keep the GitHub cron as a fallback; the
  `autoparser` concurrency group prevents parallel runs.
- Sources: Onliner (`ak.api.onliner.by`, owner-only, phone parsed from the listing page),
  Realt.by (`__NEXT_DATA__` JSON, owner-only, skips agencies), Telegram (`t.me/s/<channel>`),
  VK (`groups.search` + `wall.get`, needs `vk_service_token`), Kufar (public search API,
  currently 403 for bots - collector degrades gracefully).
- Daily rent (посуточно) is allowed and published with `price_unit = 'day'` (UI already
  renders «BYN/сутки» and «Посуточно»). Rejected: realtors/agencies, spam, «сниму»/demand
  posts and listings without contacts.
- LLM step via OpenRouter returns strict JSON. Without a key the script falls back to
  heuristics and only publishes Onliner/Realt items; text-only sources are skipped on purpose.
- Publishing: Telegram takes up to 8 created cards per run (`TELEGRAM_POST_LIMIT`) with the first
  photo and an HTML link. VK group posting uses `app_settings.vk_group_token` / `vk_group_id` /
  `vk_group_posting` (Admin → «ИИ»), uploads the first photo through
  `photos.getWallUploadServer` → `saveWallPhoto` → `wall.post`, posts at most
  `VK_POST_LIMIT = 3` cards per run with a `VK_POST_PAUSE` 45-90 s pause, so ~36 posts/day stays
  under the VK 50/day limit. The service token can read only; posting needs a community token.
- VK photo upload is impossible in this setup: community tokens get "method is unavailable with
  group auth" for `photos.*`, personal tokens are bound to the IP that created them and the parser
  runs on GitHub Actions ("access_token was given to another ip address"), and `wall.post` with a
  link attachment fails with `link_photo_sizing_rule, No photo given`. Posts are text with the
  listing URL. The parser still supports `app_settings.vk_user_token` but the admin has no field
  for it.
- Dedupe: `(source, source_id)` unique index, then `contact_phone`; a repeat bumps
  `created_at` instead of inserting. Cleanup deletes only rows with `source is not null`
  (10 days for apartments, 30 for services/deals), so user listings are never touched.
- Imported rows are owned by the `parser@citypulse.by` profile (id
  `11111111-1111-4111-8111-111111111111`); listings carry `source`, `source_id`,
  `source_url` and the detail sheet shows a "Источник" link.
- Local run: `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… python scripts/autoparser.py --dry-run --limit 5`.

## Verification

`npm run build` must pass. Browser QA can be done against a mock Supabase (`/rest/v1/*` REST
shapes) by pointing `VITE_SUPABASE_URL` at it; the schema file documents real column types.

## Production

- Live site: https://avizo.by/ (GitHub Pages, `build_type: workflow`, custom domain из `public/CNAME`).
  Адрес `sery2013.github.io/avizo.by/` отдаёт 301 на домен.
- Домен: регистратор hostfly.by, NS `ns1/ns2.hostfly.by`, зона в их «Диспетчере DNS»
  (`my.hostfly.by` → Диспетчер DNS). A `@` → 185.199.108-111.153, `www` CNAME → `sery2013.github.io`.
- `base` в `vite.config.ts` захардкожен на `/` (сайт в корне домена); env `VITE_BASE` больше не читается.
- Яндекс.Метрика: счётчик `115062777` хранится в `site_settings.metrika_id` (правится в админке,
  «Интеграции»), цели - `listing_view` и `contact_click`.
- Автопостинг в Telegram: токен бота и канал в `integration_settings` (RLS: только админ),
  парсер постит до 8 новых карточек за прогон.
- Подтверждение поисковиков: meta-теги `google-site-verification` и `yandex-verification` в `index.html`.
- Supabase project ref `mmwkrcmhedslwaefdkmc` (region `eu-west-1`); schema applied from
  `supabase_schema.sql`.
- Repo secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ADMIN_EMAIL`.
  `deploy.yml` computes `VITE_BASE` and publishes `dist/` on every push to `main`.
- Pushing `.github/workflows/*` needs a token with the `workflow` scope; plain `repo` scope fails.
- OAuth buttons in `AuthSheet` are gated by `GET /auth/v1/settings` (`getEnabledAuthProviders`),
  so enabling Google/Yandex in the Supabase dashboard is enough - no rebuild or env change.
- `mailer_autoconfirm` is now OFF (email confirmation required, enabled 2026-12-12). Signup shows a
  "Подтвердите почту" panel with a resend button (`auth.resend({ type: 'signup' })`).
- Supabase free tier limits the built-in mailer to 2 emails/hour and blocks custom email templates
  (`entitlement_required`). Configure custom SMTP (Brevo/Resend) in the dashboard to raise the limit
  and localize the email body; the UI copy already matches the default English template.
- Auth `flowType` is `implicit` on purpose: PKCE confirmation links only work in the browser that
  started the signup, and users open email on their phones.
- Bootstrapping an admin: `public.protect_profile` reverts `is_admin` unless the caller is already
  an admin, so `update ... set is_admin = true` silently no-ops. Disable the trigger, update, re-enable:
  `alter table public.profiles disable trigger profiles_protect;` … `enable trigger`.
- Direct `insert into auth.users` needs empty strings in `confirmation_token`, `recovery_token`,
  `email_change*`, `phone_change*`, `reauthentication_token`, otherwise GoTrue answers
  "Database error querying schema" on password login.
- Footer contacts live in `public.site_settings` (single row `id = 'main'`), edited in
  Admin → Футер (`SettingsAdmin`); empty fields are simply hidden in `SiteFooter`.
- Parser sources: `onliner`, `realt`, `gohome`, `telegram`, `vk`, `kufar`. `gohome.by` is the widest
  source: per-city pages `/rent/flat/<slug>` (16 slugs in `GOHOME_SLUGS`), daily rent at
  `/rent/flat/one-day`, phones inline in HTML (`tel:` inside `_js-phones`), cards split by
  `class="w-object-list-item"`. Thumbs only come in 410x250 (`/thumbs/<hash>_410_250.jpg`); other
  sizes 404, so detail pages are the only way to get more than the slider preview.
- Not scrapable without extra work: Kufar (403 on API and site), av.by/bamper.by (403), deal.by and
  irr.by (client-side SPA, no listing data in HTML), baraholka.onliner.by (phpBB forum, no structured
  items). Goods/cars would need a new section plus a source that allows bots.
- `public.site_settings.home_limit` (3-24, default 9) controls how many cards the home page shows;
  edit in Admin → Футер → «Объявлений на главной».
- Listing cards open the full page `/listing/:kind/:id` (`ListingPage`), which renders the shared
  `DetailContent` from `DetailSheet.tsx`. There is no bottom-sheet detail anymore.
- Complaints land in `public.reports` and are handled in Admin → Жалобы (`ReportsAdmin`): hide the
  listing or reject the report.
- Supabase free tier blocks editing mailer templates (`auth.email_templates`), so confirmation emails
  keep the default English body with a link only; `verifyEmailCode` UI exists but a code appears in
  the letter only after a custom SMTP provider is configured.
- Only one workflow file may live in `.github/workflows` at a time in this repo's history: overwriting
  `deploy.yml` with the parser silently killed Pages deploys. Keep `deploy.yml` (Pages) and
  `parser.yml` (Autoparser) as separate files; both must be uploaded through the GitHub UI because
  the automation token has no `workflow` scope.
- Просмотры и поднятие: у `apartments`, `services`, `local_deals` есть `views`, `bumped_at` и
  `sort_at`. `sort_at = greatest(created_at, bumped_at)` поддерживается триггером
  `<table>_sort_at`; лента сортируется `is_promoted desc, sort_at desc` (и на сервере, и в
  `sortEntries`). `bumpListing(kind, id)` ставит `bumped_at = now()`; триггер `guard_listing_bump`
  разрешает это только админу (`is_admin()`), автору - нет: закрепление и поднятие станут платными
  для пользователей позже. `guard_listing_promotion` + `protect_promotion` не дают менять
  `is_promoted`/`promoted_until` не-админу (молча откатывают значения).
- Аналитика своя, без внешних сервисов: таблица `public.analytics_events` (page_view,
  listing_view, contact_click), RPC `track_event(...)` (пишет событие, для `listing_view`
  инкрементит `views`, дедуп 30 минут по `session_id`, лимит 400 событий/час) и RPC
  `analytics_summary(p_from, p_to, p_bucket)` для Admin → Статистика. Клиент: `src/lib/analytics.ts`
  (сессия в `sessionStorage`, `navigator.webdriver` не трекается). События пишутся от анонима,
  читать может только админ (RLS).
- Входы: Google идёт через штатный провайдер Supabase, Яндекс - через Edge Function
  `supabase/functions/yandex-auth` (у Яндекса нет OIDC-discovery, поэтому `custom:` не подходит).
  Client ID и секреты обоих провайдеров редактируются в админке («Входы»): ID - в
  `site_settings`, секреты - в `integration_settings` (RLS only admin). Функция Яндекса читает
  ключи из базы, поэтому изменения применяются без передеплоя. Кнопка «Применить в Supabase»
  вызывает `google-auth-apply` (проверяет `profiles.is_admin`) и обновляет конфиг Auth через
  Management API токеном из секрета функции `MANAGEMENT_TOKEN`.
- Миграции лежат в `db/migrations/*.sql` и применяются вручную через Supabase Management API
  (`POST /v1/projects/<ref>/database/query`), CLI-миграций в репозитории нет.
- Сообщения: переписка группируется по (объявление + собеседник) в `MessagesPage`, полная ветка
  открывается на `/profile/messages/:kind/:listingId/:peerId` (`MessageThreadPage`) через RPC
  `message_thread(kind, listing, peer)`; ответ - обычный `sendMessage` с `to_user = peer`.
  Доставка в реальном времени - Supabase Realtime (`messages` в публикации `supabase_realtime`,
  `replica identity full`), подписка в `src/hooks/MessageNotifications.tsx` (звук `src/lib/notify.ts`
  + тост). Настройки звука/подсказок - Admin → Уведомления (`site_settings.notify_sound_enabled`,
  `notify_popup_enabled`). Pusher не используется: для него нужен серверный секрет.
- Удалять объявления может автор и админ (`deleteListing` в «Мои объявления» и в Admin → Контент).
- Главная показывает микс из всех разделов (`fetchLatestEntries`: квартиры + услуги/мастера + акции,
  сортировка promoted → sort_at, лимит `site_settings.home_limit`). Раньше блок «Свежие объявления»
  тянул только `apartments`, из-за чего новые мастера и акции на главной не появлялись.
- Карточки ленты (`src/components/ListingCards.tsx`) намеренно унифицированы: у квартир, услуг и акций
  фото 4/3, цена поверх фото, одинаковая высота (`flex h-full flex-col`, мета-строка `mt-auto`).
  Менять один вид карточки без остальных нельзя - на главной они стоят в одной сетке.
- На странице объявления (`DetailContent`) у автора и админа есть блок «Это ваше объявление» /
  «Админ: управление объявлением» с кнопками «Изменить» и «Удалить» (двухшаговое подтверждение
  без `window.confirm`). После удаления вызывается `onDeleted` - `ListingPage` уводит в раздел.
- В футере (`SiteFooter`) счётчик объявлений: `fetchListingCounts()` (4 head-count запроса,
  кэш 60 с) - всего + по разделам со ссылками.
- Уведомление о новом сообщении (`src/hooks/MessageNotifications.tsx`) - собственный блок с реальной
  ссылкой `<Link to="/profile/messages/:kind/:listingId/:fromUser">`, а не toast: раньше прозрачный
  toast пропускал тап сквозь себя в карточку объявления. Звук - `playChime()` (две пары нот,
  компрессор) + `vibrateAlert()`.
- Имена в переписке: `profiles` читается только своим владельцем/админом, поэтому имя собеседника
  берётся через RPC `get_peer_info(uuid[])` (security definer, отдаёт id, full_name, avatar_url, last_seen_at).
  `sendMessage()` сам подставляет `from_name` из профиля отправителя. Имя меняется в профиле
  (блок «Ваше имя в объявлениях и переписке»).
- Непрочитанные: хук `useUnreadMessages()` (обновление раз в 45 с, по событию `citypulse:message`,
  при возврате на вкладку) - значок в шапке рядом с «Профиль» и красный счётчик в строке «Сообщения» профиля.


## Автопарсер (`scripts/autoparser.py`, workflow `parser.yml`)

- Запуск вручную: `gh workflow run parser.yml -f limit=120`; локально - `python scripts/autoparser.py --sources onliner --limit 0 --dry-run --no-cleanup`.
- Сбор идёт полностью до записи: исключение в любом коллекторе раньше валило весь прогон.
  Поэтому каждый источник вызывается через `add(...)` в `main()` (ошибка = пропуск источника).
- Kufar отдаёт `list_time` строкой (ISO или epoch в строке) - разбор в `kufar_time()`.
- `--extra-sources` (env `PARSER_EXTRA_SOURCES`, по умолчанию `anika`): добавляет источники поверх `--sources`.
  Сделано потому, что список источников в `parser.yml` нельзя править - токен без scope `workflow`.
- Перед LLM стоит дешёвый префильтр `looks_like_noise()`: дубли, риелторы, «сниму».
- Падение прогона видно сразу, двумя слоями. `run_guarded()` в
  `scripts/autoparser.py` ловит исключение, пишет админам в Telegram через
  `scripts/alert.py` и пробрасывает ошибку дальше, поэтому прогон краснеет
  (шага `|| echo` в `parser.yml` больше нет). Шаг `if: failure()` в workflow
  страхует случаи, когда до парсера дело не дошло (например, не поставились
  библиотеки): условие `steps.parse.outcome != 'failure'` не даёт отправить
  два сообщения про одну и ту же поломку. В `--dry-run` алерт не отправляется.
  Токен бота - из `integration_settings`, получатели - админы с привязанным
  Telegram.
- Проверенные источники: onliner, realt, gohome, vk, kufar (в CI; локально 403), anika,
  weekend, posutki.
  Заблокированы и не парсятся: minsk.oirr.by (403), ceny.by (403), edc.sale (captcha),
  tolkai.by (телефон только через `/ajax/`, запрещён robots.txt).

### Источники и удаление

- Включены: onliner, realt, gohome, telegram, vk, anika, vne (vne.by),
  weekend (weekend.by), posutki (posutki.by), domovita (domovita.by).
- Kufar отключён (`DISABLED_SOURCES`): площадка не отдаёт телефон, объявления не публикуются.
  Код удалён, чтобы не тратить запросы к LLM.
- 15.by удалён из кода: площадка отдаёт вилочные погрузчики, харвестеры и прочую технику,
  жилья и услуг там нет - за все прогоны ни одного объявления. Парсер и разметка карточек
  были рабочие, дело в содержимом.
- vne.by: карточки `/search/pageN.html?`, телефон через `GET /ajax_data/phone/?data=f_<id>`,
  город на площадке не указан - определяется из текста.
- weekend.by: посуточная аренда, страницы городов `/{slug}/kvartiry-na-sutki`. Ссылки на
  объявления берутся только из карточек `a.city-listing-card` с `data-id` - остальные ссылки
  на странице ведут в категории (районы, число комнат). Телефон в `tel:`, фото на
  `storage.weekend.by/cache/property/...` (в HTML бывают протокол-относительные `//`).
  CDN отдаёт фото только с подписью в query (`?w=...&s=...`), поэтому в базе хранится полный
  URL, а не путь: без подписи картинка отвечает 400.
  Слаги городов в `WEEKEND_SLUGS`; Новополоцк - `novopolock`. Порядок городов сдвигается
  по часам, иначе в лимит всегда попадал бы Минск.
- posutki.by: Next.js, каталог по городам грузится через `/api/` (запрещён robots.txt), поэтому
  обход идёт по `sitemap.xml` → `/kvartiry/<id>/`. Телефон владельца есть в HTML, служебный
  номер сайта `+375333556699` отфильтрован. Окно URL сдвигается по часам, чтобы за несколько
  прогонов обойти все карточки.
- Посуточно/долгосрочно в ленте: `FeedFilters.rent` (`'' | 'month' | 'day'`), запрос
  `apartments.price_unit`, чипы «Все / Длительно / Посуточно» в `FeedPage` (вкладка «Квартиры»).
- Срока жизни у парсенных объявлений нет: ни по `expires_at`, ни по возрасту.
  Раньше `cleanup` снимал их через 90 дней без просмотров и 180 с просмотрами —
  это календарное снятие живых объявлений, его убрали.
  Живость определяет только `verify_links`: 404/410 или текст «снято с публикации» →
  архив. Бюджет проверки — `VERIFY_PER_TABLE` (500) и `VERIFY_BUDGET_SECONDS` (600 на
  таблицу), очередь по `checked_at asc`, то есть круг по каталогу проходит примерно за сутки.
  `cleanup` оставляет: просроченные акции (`valid_until < сегодня`, ключ `deals_expired`)
  и purge архива старше года (`ARCHIVE_TTL_DAYS`). Объявления пользователей
  (source = null) не удаляются никогда.
- Правило «месяц без просмотров → архив» осознанно выключено: трафик ещё маленький,
  нулевые просмотры не признак мёртвого объявления. Вернуть, когда пойдёт поток людей.
- Число в шапке («Все») считает только активные объявления, поэтому оно меняется вслед за
  площадками: снял донор объявление — оно уходит из счётчика в тот же день.
- Снятое объявление остаётся в поиске 90 дней: страница доступна, контакты скрыты, в `<title>`
  приставка «Снято с публикации». Через 90 дней страница отдаёт `noindex, follow`
  (`ARCHIVED_INDEX_DAYS` в `src/pages/ListingPage.tsx` и `scripts/seo.mjs`, значения должны совпадать).
- `<title>` и `description` объявления собирают `listingSeoTitle()` и `listingSeoDescription()`
  из `src/lib/utils.ts`, в пререндере - одноимённые функции в `scripts/seo.mjs`. К заголовку
  добавляются адрес (или площадь, если адреса нет) и цена: без них у парсера получались
  сотни страниц с одинаковым «Аренда квартиры в Минске», и поиск их склеивал. Меняешь
  формат - правь оба файла, иначе пререндер и клиент разойдутся.

### Политика конфиденциальности

- Страница `/privacy` (`src/pages/PrivacyPage.tsx`) - отдельный документ со ссылкой в подвале
  каждой страницы и в окне входа.
- Текст хранится в `site_settings.privacy_body` (редактируется в админке: вкладка
  «Футер и документы»), дата редакции - `site_settings.privacy_updated_at`, обновляется только
  при изменении текста. Пустое поле → показывается `DEFAULT_PRIVACY_POLICY` из `src/lib/legal.ts`.
- Разметка текста: `## ` - заголовок, `- ` - пункт списка, пустая строка - новый абзац.

### Telegram-канал, проверка ссылок и склейка дублей

- Автопостинг: токен бота и канал задаются в админке, вкладка «Интеграции» (таблица
  `integration_settings`, RLS: только админ). Парсер читает их сервисным ключом
  (`telegram_settings()`), публикует до `TELEGRAM_POST_LIMIT = 8` новых карточек за прогон,
  фото уходит через `sendPhoto`, при ошибке - `sendMessage`. Ссылка в посте ведёт на
  `SITE_URL/listing/<kind>/<id>/`.
- Кнопка «Проверить связь» в админке вызывает `sendTelegramTest()` из `src/lib/queries.ts`
  (прямой запрос к Bot API из браузера - токен и так лежит в БД).
- `verify_links()` раз в прогон берёт до `VERIFY_PER_TABLE = 25` строк с `source_url`
  (самые давно проверенные) и снимает с публикации те, что отдают 404/410 или текст из
  `DEAD_MARKERS`. Живым ставит `checked_at` - по нему карточка показывает «проверено».
  Отключается флагом `--no-verify` / `-f verify=false`.
- `same_listing()` + `titles_alike()` склеивают одно объявление с разных площадок по телефону
  и похожему заголовку: источники складываются в `merged_sources` (jsonb), карточка показывает
  «на N площадках». Счётчик `merged` есть в статистике прогона. Отключается вместе с записью
  только в `--dry-run`.

## Domovita: адрес, этаж и текст

- В выдаче Domovita (`listingItemsFromSSR`) у посуточных `address: null` и `ads_text: null`,
  поэтому адрес берётся из заголовка карточки (`domovita_address_from_title`: «…, Слуцк,
  ул. Виленская, д. 63» → «ул. Виленская 63»), а этаж, координаты и описание - со страницы
  объявления (`domovita_detail`).
- `domovita_detail` читает `__NEXT_DATA__` → `pageProps.objectData` именно своего объявления.
  Регэксп по всему HTML брать нельзя: на странице есть блок `similarObjects`, и описание
  легко уедет от соседнего объявления.
- Догрузка карточки включается, когда нет адреса или описание короче 80 знаков, и
  ограничена `DOMOVITA_DETAIL_BUDGET` (по умолчанию 120 запросов за прогон, пауза 0.5 с).
- Текст площадки-донора при сохранении проходит `strip_source_mentions` + `uniquify_text`:
  иначе одно агентство даёт десятки страниц с одинаковым описанием и упоминанием бренда.
- `save_item` при повторной встрече известного объявления дозаполняет пустые `address`,
  `district`, `floor`, `total_floors`, `area`, `lat`, `lng`, `description` - старые записи
  лечатся сами, отдельный скрипт не нужен.
- Пустые описания добивает `scripts/describer.py` шаблоном из полей (уникален по адресу и
  цене); `description_origin` = `source` / `rules` / `template` / `llm`.

## Интеграции и SEO

- Яндекс.Метрика: номер счётчика хранится в `site_settings.metrika_id` (админка → «Интеграции»).
  Хук `useMetrika()` подключает `mc.yandex.ru/metrika/tag.js` и шлёт `hit` на каждой смене
  маршрута; `trackEvent()` дублирует события в цели (`reachGoal`). Пустой номер - счётчик не грузится.
- Городские страницы: `/city/<slug>` и `/city/<slug>/<masters|services|deals>` (`CityPage` в
  `src/App.tsx`). Slug считается транслитерацией (`citySlug()` в `src/lib/constants.ts`), список
  городов и падежи лежат в `src/data/cities.json` и `src/data/city-in.json` - их же читает
  `scripts/seo.mjs`, чтобы адреса в sitemap совпадали с фронтендом.
- `prerenderCities()` в `scripts/seo.mjs` пишет статические `dist/city/<slug>/index.html`
  со заголовком, описанием и списком ссылок на объявления города - только для городов, где есть
  активные объявления. Sitemap получает эти адреса автоматически.
- Страница объявления: блок «Поделиться» (`src/components/ShareRow.tsx`: Telegram, Viber,
  WhatsApp, копирование) и «Похожие объявления» (`fetchSimilarListings()` - та же категория и город).
- `lastmod` в sitemap - настоящая дата изменения содержимого: колонка `content_changed_at`
  (`apartments`, `services`, `local_deals`), её обновляет триггер `track_content_change`, который
  сравнивает строку без служебных полей (`updated_at`, `created_at`, `views`, `checked_at` и т.п.).
  `created_at` для этого не годится: парсер переписывает его каждый день при поднятии объявления.
- `scripts/indexnow.mjs` отправляет в Яндекс и Bing только адреса, у которых `lastmod` отличается
  от опубликованного sitemap, а не весь список из 1500 страниц при каждом деплое.
- `dist/sitemap.xml` - индекс из четырёх карт: `sitemap-pages.xml` (разделы, города, фильтры),
  `sitemap-apartments.xml`, `sitemap-services.xml`, `sitemap-deals.xml`. `pruneSitemap()` чистит
  каждую карту одинаково, `IndexNow` склеивает их в плоский список адресов.
- PostgREST отдаёт не больше 1000 строк за запрос: `fetchListings()` читает каталог страницами
  (`limit`/`offset` с сортировкой `created_at.desc,id.asc`), иначе в sitemap и в пререндер
  попадала только тысяча объявлений.
- Тег `<priority>` из карт убран (Яндекс и Google его игнорируют), `lastmod` - только дата.
- Просроченные акции в карту не попадают: фильтр `valid_until >= сегодня`, а конец акции парсер
  берёт и из заголовка (`until_from()` понимает «по 20 декабря» и «17-20 декабря»).
- Посадочные «город + категория `other`» не генерируются: в эту категорию валятся вакансии,
  товары и пристрой животных, отдельная страница под неё не нужна.
- Вакансии (`services.is_job`) - отдельный раздел `/services/vacancies`: своя статическая страница,
  запись в карте и ключ `job` в датах, в услуги города они больше не подмешиваются.
- Страницы пагинации ленты отдают себя же в canonical (`?page=2` -> `?page=2`), а не первую
  страницу: `useSeo` принимает `query`, номер страницы живёт в адресе и не схлопывается при заходе.
  Страница за пределами выдачи возвращает на первую.
- `robots.txt` закрывает формы и кабинет: `/admin`, `/profile`, `/edit`, `/new`, `/reports`, `/auth`.
- Разметка `Offer` в карточке живой ленты отдаёт `OutOfStock`, если объявление снято или акция истекла.
- Счётчики городов на главной - `flats + houses + masters + services + jobs + deals` из `city_stats()`.

## Бренд и переезд на домен avizo.by

- Публичное имя сервиса - **Avizo BY** (домен `avizo.by`). Прежнее имя CityPulse в коде
  заменено; внутренние ключи намеренно оставлены прежними, чтобы не разлогинивать людей
  и не терять избранное: `citypulse:city`, `citypulse:bookmarks:v1`, `citypulse:message`,
  `citypulse_viewed:*`, `citypulse_session`, `parser@citypulse.by` (профиль-владелец
  импортированных объявлений).
- Пока домен не подключён, сайт живёт на `https://sery2013.github.io/avizo.by/`.
  Адреса зашиты в четырёх местах: `src/lib/seo.ts` (`SITE_URL`), `scripts/seo.mjs`
  (fallback `SITE_URL`), `index.html` (canonical, og:url, JSON-LD), `public/robots.txt`,
  плюс `scripts/autoparser.py` (ссылка в Telegram-постах).
- Переезд делается одним коммитом, только после того как DNS домена указывает на GitHub Pages:
  `public/CNAME` = `avizo.by`, `base` в `vite.config.ts` → `/` (workflow задаёт
  `VITE_BASE=/<repo>/`, поэтому при своём домене константа должна игнорировать env),
  `SITE_URL` в `scripts/seo.mjs` и `src/lib/seo.ts` → `https://avizo.by`,
  адреса в `index.html`, `public/robots.txt`, `scripts/autoparser.py`.
  Если сделать это раньше - сайт отдаст 404 на ассеты и будет недоступен.
- Переименование репозитория меняет адрес страницы (`/<новое-имя>/`), поэтому его делают
  вместе с переездом на домен, а не отдельно.

## Акции: листовки сетей (salepost.by)

- `scripts/deals_parser.py` собирает акционные листовки с salepost.by (обложка + страницы)
  и пишет их в `local_deals` через upsert по `(source, source_id)`; `source='salepost'`,
  `source_id` = слаг листовки (`evroopt`, `mila`, ...), `photos` = URL страниц (хотлинк, копий нет).
- Уникальный индекс `local_deals_source_key` - обычный (не частичный): PostgREST/`ON CONFLICT`
  не умеет выводить частичный индекс.
- Запуск: `python scripts/deals_parser.py --limit 40` (нужны `SUPABASE_URL` и
  `SUPABASE_SERVICE_ROLE_KEY`), `--dry-run` и `--print-sql` - для проверки без записи.
- Обновление встроено в `scripts/autoparser.py` (`deals_are_stale()` - не чаще раза в 20 часов,
  отключается флагом `--no-deals`), потому что токен деплоя не имеет scope `workflow`
  и отдельный workflow-файл запушить нельзя.
- Листовки действуют по всей стране: `city = 'Вся Беларусь'`, поэтому `fetchDeals()`
  при выбранном городе добавляет `or(city.eq."<город>",city.eq."Вся Беларусь")`.
  Просроченные (`valid_until < сегодня`) скрываются на уровне запроса.
- Вёрстка: `isFlyerSource()` в `ListingCards.tsx` включает вертикальную обложку (3:4,
  `object-contain`) и галерею в режиме `contain`; в карточке вместо «Связаться» -
  кнопка «Открыть в полном размере».

## Вход через Telegram

- Кнопка «Войти через Telegram» рисуется виджетом telegram.org. Username бота хранится
  в `site_settings.telegram_bot` (без `@`) и меняется в админке → «Футер и контакты»;
  пустое значение скрывает кнопку. `VITE_TELEGRAM_BOT` - только локальный фолбэк.
- Проверка подписи и выдача сессии - edge-функция `supabase/functions/telegram-auth`
  (код в репозитории, деплой одним файлом без импортов через Management API:
  DELETE + POST `/v1/projects/{ref}/functions`). Токен бота функция читает из
  `integration_settings.telegram_bot_token` (админка → «Telegram-канал»),
  фолбэк - секрет `TELEGRAM_BOT_TOKEN`. `SUPABASE_URL` и
  `SUPABASE_SERVICE_ROLE_KEY` Supabase подставляет сам.
- Аккаунт Telegram-пользователя создаётся с синтетическим email `tg<id>@telegram.avizo.by`
  (email_confirmed), профиль создаёт существующий триггер `handle_new_user`.
  Клиент получает `token_hash` и вызывает `supabase.auth.verifyOtp({type:'magiclink'})`.
- В @BotFather обязательно `/setdomain` → `avizo.by`, иначе виджет не отдаст данные.


## Уведомления, срок объявлений и дубли

- Снижение цены: `price_history.price_unit` хранится рядом с ценой, парсер пишет её в
  `record_price()`. Бейдж показывает процент и появляется только при одинаковой единице
  цены и падении от 3% до 45% (`src/lib/priceHistory.ts`).
- Срока у объявлений с площадок нет: `expires_at` для строк с `source is not null`
  всегда `null` (триггер `listing_expiry_guard`), живёт объявление, пока живо на источнике.
  Мёртвые убирает `verify_links` в `scripts/autoparser.py`: открывает `source_url`, при
  404/410/маркере снятия ставит `is_active = false`, `archived_at`, `checked_at`.
  Календарное снятие рабочих объявлений было ошибкой: 30-дневный срок ставился при импорте.
- Админка → «Объявления» → «Проверка» (`admin/SourceCheckAdmin.tsx`): RPC
  `admin_stale_listings(p_days,p_limit,p_offset)` отдаёт объявления с площадок, которые
  парсер не открывал дольше 7 дней (`checked_at`), и `admin_archive_listings(uuid[])`
  снимает выбранные вручную. Обе проверяют `is_admin()`.
- Напоминание об истечении (секция 4 в `push-send`) осталось для объявлений, у которых
  срок выставлен вручную; у парсенных `expires_at` пустой, поэтому писем нет.
  Дедуп - уникальный индекс `notifications_user_kind_ref_key`.
- Telegram: `telegram-link` выдаёт одноразовый токен привязки для бота, бот пишет
  `telegram_chat_id`. Рассылка живёт в `push-send` рядом с web push: `profiles.telegram_searches`
  и `telegram_messages`, дедуп общий через `push_log`, потому что ключ `(user_id, kind, ref)`.
- Счётчики разделов: RPC `listing_counts()` (одна выборка вместо девяти запросов) отдаёт
  цифры и для подразделов; значения совпадают с фильтрами страниц, поэтому «Квартиры» -
  это только `property_type = 'apartment'`, а дома считаются отдельно.
- Проверка дублей при публикации: `src/lib/duplicates.ts`, предупреждение в `ListingEditor`
  с порогом 60% и кнопкой «Всё равно опубликовать»; публикацию не блокирует.
- Деплой функции: `SUPABASE_ACCESS_TOKEN=$(cat /workspace/.secrets/supabase_token) npx supabase functions deploy <slug> --project-ref mmwkrcmhedslwaefdkmc --no-verify-jwt --yes`
  (`--no-verify-jwt` нужен `push-send`, он ходит по `x-push-secret` из pg_cron).

## SEO и название сайта

- `site_settings`: `site_name`, `seo_title`, `seo_description` - правятся в админке
  («Настройки» → «Название и описание для поисковиков»).
- Клиент: `useSiteMeta()` в `src/lib/seo.ts` (название в `<title>`, логотип шапки и футера).
- Сборка: `scripts/seo.mjs` (`SITE_META`, `applyHomeMeta`) подставляет значения
  в `dist/index.html` и заголовки всех пререндеренных страниц.
- Каталог городов `/cities`: React-страница `src/pages/CitiesPage.tsx` плюс статичная
  версия из `prerenderCitiesHub`. Хаб ссылается на все города, у которых есть страница
  (`cityPageSlugs`); города вне списка областей добавляются блоком «Другие города»,
  иначе их страницы остаются без единой входящей ссылки.
- Перелинковка (инвариант: любая пререндеренная страница достижима из `/` максимум за
  3 клика). Схема: `/` → `/cities` (343 города) → `/city/<slug>` → `/city/<slug>/<раздел>`
  → объявление. На каждой странице объявления блок «Другие объявления в <город>» из
  `relatedInBucket()`: ссылки берутся с шагом по всему городу, иначе они замыкаются на
  первые карточки, а остальные объявления остаются сиротами. Плюс «Города рядом» в
  `CitySummary.tsx` и `cityLinksHtml`, ссылки на разделы города (`citySubpages`) и
  карточки разделов (`/apartments`, `/services`, `/services/vacancies`, `/deals`) - до 400
  ссылок на страницу.
- `renderCityPage(..., noindex)` действительно ставит `noindex, follow` (раньше флаг был
  пустышкой). Города с 1-4 объявлениями индексируются: они дают длинный хвост
  («снять квартиру в Скиделе»), заглушки без объявлений - закрыты.
- Сироты после сборки: 133 архивных «Снято с публикации» (в лентах их нет по определению),
  остальное должно быть 0. Проверка - обход ссылок по `dist/**/*.html` от `/`.
- Микроразметка: `WebSite` + `SearchAction` и `Organization` в `index.html`, `ItemList` и
  `BreadcrumbList` на городских страницах, `Product`/`Offer` на объявлениях, `FAQPage` где есть FAQ.
- IndexNow: `scripts/indexnow.mjs` (ключ в `public/<key>.txt`), вызов из `postbuild.mjs`
  при `CI=true`. API пока отвечает 403 `UserForbiddedToAccessSite` - нужна проверка домена
  в Bing Webmaster Tools / Яндекс.Вебмастере.


## Контакты в объявлении

- Поля: `contact_phone`, `contact_telegram`, `contact_viber`, `contact_instagram`
  (в форме публикации - блок «Контакты»).
- `DetailSheet` показывает номер текстом + «Копировать». Кнопки «Позвонить» и
  «Viber» рендерятся только на сенсорных устройствах (`pointer: coarse`),
  потому что на десктопе `tel:` и `viber:` не работают.
- «Написать в Telegram» ведёт на `t.me/<handle>` и появляется только если
  автор указал Telegram. Кнопки «Поделиться» живут отдельно, в блоке «Поделиться».

## Парсер: подводные камни

- `guard_listing_promotion()` запрещает менять `created_at`/`is_promoted` кому
  угодно, кроме админа. Парсер работает под service-role (без `auth.uid()`),
  поэтому в функции есть явная проверка
  `request.jwt.claims->>'role' = 'service_role'` - иначе обновление
  («refreshed») падало с 400 и объявления не обновлялись.
- GitHub-расписание `*/30` на этом репозитории фактически срабатывает 1-2 раза
  в сутки, поэтому `parser.yml` после правки делает несколько прогонов подряд
  (`LOOPS`, по умолчанию 16 с паузой 600 с, job timeout 355 мин).
- Правка файлов `.github/workflows/*` требует у токена scope `workflow`,
  иначе push отклоняется.
- Источник `telegram` отдаёт 403 «bot is not a member of the channel chat»,
  пока бот не добавлен админом в каналы.
- Публикации в канал идут с токеном `integration_settings.telegram_post_token`,
  а если он пуст - с `telegram_bot_token` (этот же ключ использует edge-функция
  входа через Telegram). Бот-публикатор должен быть админом канала
  с правом `can_post_messages`.

## Парсер: свежесть, дубли, каналы

- Окно свежести `FRESH_HOURS = 12`: в базу попадают только объявления,
  опубликованные за последние 12 часов (раньше было 24).
- Дедуп в три слоя: (1) `source` + `source_id`; (2) отпечаток текста
  `content_hash` (sha1 нормализованного текста) для `telegram`/`vk` -
  ловит один и тот же пост, пересланный в разные каналы; (3) совпадение
  телефона + город/комнаты/цена/площадь (`same_listing`) → `merged_sources`.
- Колонка `content_hash` есть в `apartments`, `services`, `local_deals`
  (индекс по ней тоже создан).
- Каналы берутся из `app_settings.telegram_channels` (админка → «Парсер»).
  Читаются через публичный веб-превью `t.me/s/<channel>`, поэтому бот в
  канале не нужен. Каналы «подслушано» публикуют городские новости, а не
  аренду - на 14.12.2026 в них 0 объявлений аренды за 48 часов.
- Каналы-ленты (`FlattyBy`, `RealtMinsk`, `realt_by_brest`) публикуют готовые
  карточки без телефона, только со ссылкой на площадку. Для источника
  `telegram` такие карточки разрешены (`CONTACTLESS_SOURCES`): в детальной
  карточке вместо кнопок связи показывается «Контакты на источнике», а бейдж
  «Собственник» ставится только при наличии телефона (`is_owner = bool(phone)`).
- Цены в долларах пересчитываются в BYN по курсу НБРБ (`fetch_usd_rate`,
  `api.nbrb.by/exrates/rates/USD`), курс подставляется в промпт вместо
  `__USD_RATE__`. Запасной курс - `USD_BYN_FALLBACK`.
- Квартиры с ценой вне границ (месяц 100-20000 BYN, сутки 10-3000 BYN)
  отбрасываются: модель иногда склеивает цену с номером телефона.
- Через `t.me/s/<channel>` читаются только публичные каналы. Закрытые
  (`kvartira_brest`, `kvartiramogilev`, `prorab_by`, `baraholka1minsk`,
  `baraholkavgrodno`, `Belarus_Earth`, `newBarahol`, `MinskStroikaRemont`)
  отдают пустую страницу - их без userbot или бота-админа не распарсить.
- Акции (`local_deals`) собирает `scripts/deals_parser.py` (листовки salepost.by)
  плюс `scripts/deals_sources.py` (агрегаторы: `hotskidki`, `reklamnyeigry` -
  WordPress-ленты `/feed/`, `skidy` - карточки `/deals/<id>`, `lovesales` -
  `sitemap-leaflets.xml`). Шаг запускается из `autoparser.main()`, только когда
  `deals_are_stale()` (`DEALS_STALE_HOURS = 4`) и не dry-run.
- Дедупликация акций: (1) `source + source_id` (unique-индекс, upsert);
  (2) кросс-источник - та же сеть (`place_name`) и срок окончания в пределах
  ±7 дней считается одной листовкой (`same_flyer`); (3) карточки, уже
  лежащие в базе, не дозагружаются - страницы открываются только для новых.
- `skidkaonline.by` отдаёт 403 (антибот) - не парсится. `skidkiest.by` -
  зеркало листовок тех же сетей (поддомены на магазин), поэтому пропущено:
  дало бы дубли с salepost/lovesales.

## История цен, карта с радиусом, тёмная тема

- История цен: таблица `price_history` (`db/migrations/20261214_price_history.sql`),
  уникальный ключ `(kind, item_id, recorded_at)`, RLS - только SELECT для anon.
  Базовая точка создана для всех активных объявлений (363 записи на 2026-12-14).
  Запись изменений делает `scripts/autoparser.py` (`record_price()`): только при
  фактической смене цены, для квартир - `price`, для услуг/мастеров - `price_from`.
  Парсер работает на service-role ключе, поэтому RLS ему не мешает.
- Фронт: `src/lib/priceHistory.ts` (`fetchPriceHistory`, `fetchDistrictAverage`,
  `usePriceDrop`), `src/components/PriceHistoryBlock.tsx` (график за 30 дней,
  бейдж «Цена снижена на N BYN», сравнение с медианой похожих объявлений).
  Бейдж в карточках - `src/components/ListingCards.tsx`. Сравнение с медианой
  показывается только при 5+ похожих объявлениях и разнице 3-60%.
- Карта и радиус (`src/components/ListingsMap.tsx`, `src/hooks/useNearby.ts`):
  состояние «рядом со мной» живёт в `FeedPage` и общее для списка и карты -
  кнопка «Рядом», чипы 500 м / 1 км / 3 км / 5 км, круг и точка «Вы здесь».
  Радиус фильтрует и маркеры, и список; при включённом радиусе лента грузит
  до `NEARBY_FETCH_SIZE = 300` объявлений города, чтобы фильтр не зависел от
  страницы пагинации. Ссылку можно шарить: `?near=53.9023,27.5619`
  (`parseNearParam`).
- Светлая тема - неоново-синяя (голубой фон с сеткой, бирюзовые рамки карточек), тёмная - неоново-зелёная. Обе живут в `src/theme-mirror.css`: светлые правила без `.dark`, тёмные - с `html.mirror.dark`. Новые светлые эффекты обязательно писать как `html.mirror:not(.dark) ...`, иначе они протекут в тёмную тему.
- Цвет системной полосы телефона берётся из переменной `--app-bar-color` (`src/index.css` для светлой, `html.mirror.dark` для тёмной) и применяется в `src/lib/theme.ts`. В манифесте `theme_color` статичный, поэтому в установленном приложении низ обновляется только после переустановки.
- Тёмная тема: `darkMode: 'class'`, класс `dark` на `<html>` ставит инлайн-скрипт
  в `index.html` до первой отрисовки (без вспышки). Состояние - `src/lib/theme.ts`
  (`useTheme`, ключ `avizo-theme`, режимы light/dark/system, слушатель
  системной темы). Переключатель - `src/components/ui/ThemeToggle.tsx`
  (компактный в шапке, полный в «Профиле»). Так как компоненты написаны на
  светлых утилитах, тёмная тема - слой переопределений в конце `src/index.css`:
  новые экраны подхватываются автоматически, если используют `bg-white`,
  `bg-slate-50/100`, `text-slate-*`, `border-slate-*`, `ring-slate-*`.

## Снижения цены в избранном и автоответ

- Избранное (`src/pages/Profile.tsx`, `BookmarksPage`): `usePriceDrops()`
  из `src/lib/priceHistory.ts` отдаёт снижения по списку объявлений одним
  запросом на тип; блок «Новые снижения цены» показывает было → стало,
  метку «новое» (по ключу `avizo-drops-seen` в localStorage) и кнопку
  «Отметить просмотренным». В профиле строка «Избранное» подсвечивается,
  если что-то подешевело.
- Автоответ: поле `auto_reply` в объявлении (`ListingEditor`), отправляет
  функция `public.send_auto_reply(kind, id, to_user)` из
  `db/migrations/20261215_auto_reply.sql` (SECURITY DEFINER, только на первое
  сообщение в переписке, ставит `messages.is_auto = true`). Клиент вызывает
  её в `src/lib/messages.ts` после отправки сообщения; в переписке у такого
  сообщения подпись «автоответ».

## Расстояние в карточках и сортировка «Ближайшие»

- `useNearby` хранит координаты (`near`) и отдельный флаг `filterRadius`: радиус
  включается кнопкой «Рядом», а сортировка «Сначала ближайшие» просит только
  координаты и показывает расстояния, не сужая выдачу.
- Карточки (`EntryCard`, `ApartmentCard`, `ServiceCard`, `DealCard`) принимают
  `near` и печатают `formatDistance(distanceKm(...))` из `src/lib/geo.ts`
  («950 м», «1,2 км») рядом с городом и временем.
- `sortEntries(entries, sort, near)` поддерживает `sort === 'near'`; при таком
  сортировке лента грузит до `NEARBY_FETCH_SIZE = 600` объявлений города,
  пагинация скрывается, объявления без координат уходят в конец.

## Главная и старая копия

- Главная (`src/pages/Home.tsx`) показывает объявления компонентом
  `src/components/CompactEntryCard.tsx`: фото 96×96 слева, цена и текст справа,
  сетка 1/2/3 колонки. Данные для карточки собирает `src/lib/cardInfo.ts`.
- Количество объявлений на главной задаётся в админке (`site_settings.home_limit`,
  3-24).
- Демо-страницы удалены полностью: маршрутов `/demo*` больше нет.

## Фото и водяные знаки

- `src/components/SafeImage.tsx` - единственная точка вывода фото объявлений
  (лента, карточка, галерея). Ошибка загрузки показывает заглушку, `Referer`
  не отправляется.
- `posutki.by`, `anika.by` и `domovita.by` ставят логотип в нижнюю полосу кадра.
  `src/lib/imageProxy.ts` отдаёт их фото через `wsrv.nl` с относительной обрезкой
  нижних 15% (`cx=0&cy=0&cw=100%&ch=85%`): кадр сохраняет свои пропорции, полоса
  с логотипом не попадает в вывод. Ширина 480 для карточки и 900 для галереи.
  Если прокси не ответил, `SafeImage` откатывается на исходный URL, и только
  затем - на заглушку.
- Превью ссылок (`og:image` и `image` в JSON-LD) идут через тот же приём:
  `socialImageUrl()` в `src/lib/imageProxy.ts` и в `scripts/seo.mjs`, ширина 1200,
  `output=jpg`. Иначе в мессенджере и в выдаче показывалась полоса с логотипом.
- Знак, стоящий в середине кадра, так не убирается - это осознанно.
- Посты в Telegram и ВК берут фото через `photo_for_post()` в
  `scripts/autoparser.py`: тот же приём, но `output=jpg` и ширина 1200 (Telegram
  не принимает webp в `sendPhoto`).
- Остальные источники (weekend.by, gohome, realt и др.) идут напрямую, без прокси.

## Функции базы

- В рабочей базе 35 функций, в репозитории описаны 34: `supabase_schema.sql`,
  `db/migrations/20261219_functions_from_prod.sql` (восемь функций, которые жили
  только в проде) и `db/migrations/20261221_promotion_guard.sql`
  (`guard_listing_promotion`).
- `get_presence(uuid[])` в репозиторий не перенесена сознательно: приложение её
  не вызывает, доступ закрыт (`revoke` от public, anon, authenticated). Если
  понадобится, сначала выгрузи определение из прода.
- `bump_listing_view` и `has_contact` в базе не существуют. `HAS_CONTACT` - это
  JS-константа в `src/lib/queries.ts`, а не объект базы.
- Триггеры: в базе 32, в репозитории описаны все. Часть создаётся циклом в
  `db/migrations/20261212_analytics_views_bumps.sql` (`*_sort_at` и `*_bump_guard`
  для apartments, services, local_deals), остальные лежат явными `create trigger`.

## Переезд на свой сервер

- План переноса (решения, проверенные цифры, этапы, подводные камни) лежит в
  `MIGRATION.md` в корне проекта. Там же копия в приватном служебном репозитории
  `sery2013/avizo-backups`. При правках обновлять оба файла.
- Переезд на свой сервер подготовлен и проверен: комплект в приватном репозитории
  `sery2013/avizo-backups`, каталог `deploy/`. Порядок: `docs/migration/DEPLOY_VPS.md`
  (установка сервера один раз), затем `docs/migration/CUTOVER_30MIN.md` (сам переезд
  за 20–30 минут, приёмка и откат). Не переписывать этот порядок по памяти: там
  зафиксированы три ловушки — права после `pg_restore`, бэкенд Storage и SMTP.
- В `MIGRATION.md` пишем только про переезд. Работа над функциями сайта остаётся в
  коде и коммитах, в план она не попадает.
- Читать этот репозиторий только через `GH_PAT`. OAuth-токен `GITHUB_TOKEN` доступа
  к приватным репозиториям не имеет и отвечает 404, поэтому `gh repo list` его не
  показывает.
- В том же репозитории в папке `db/` лежат ежедневные выгрузки базы, две последние.
  Их делает функция `db-backup` по расписанию pg_cron. Чистка старых копий работает
  только внутри `db/`, файлы в корне репозитория не удаляются.

## Картинки объявлений

- В `photos` лежат прямые ссылки на площадки, а не файлы в нашем хранилище. Замер
  на 1129 объявлениях: 6547 фото, из них в Supabase Storage ровно одно. Остальное
  это domovita (2846), realt (1011), onliner (872), weekend (565), gohome (366),
  posutki (250), anika (117), salepost (115) и другие.
- Поэтому картинки не занимают наш диск, но зависят от чужих сайтов: выборочная
  проверка 40 ссылок дала 39 живых и одну 404. Если площадка закроет картинки,
  часть объявлений останется без фото.
- Показ уже оптимизирован: `src/lib/imageProxy.ts` просит у wsrv.nl webp нужной
  ширины (240-1080) и качества 80-82, поэтому конвертировать исходники ради
  скорости посетителя не нужно.
- Если понадобится независимость, фото скачиваются к себе и переписываются ссылки
  в базе. Тогда же имеет смысл конвертировать в webp и ограничить длинную сторону
  1600 пикселями: lossless-webp для фото тяжелее исходного jpeg, а q80-82 даёт
  минус 25-35% без видимой разницы.

## Безопасность и зависимости

- `get_peer_info` вызывается только вошедшими: `revoke ... from public, anon` и
  `grant ... to authenticated, service_role`
  (`db/migrations/20261220_peer_info_auth_only.sql`). Иначе аноним по номеру
  профиля из публичной страницы продавца узнавал чужое время «был в сети».
- В настройках репозитория включены Dependabot alerts и security updates.
  `.github/dependabot.yml` раз в неделю проверяет npm, `scripts/requirements.txt`
  и GitHub Actions. Мажорные версии Dependabot не предлагает: их поднимаем
  вручную отдельной задачей. Security-алерты приходят независимо от этого.
- CodeQL (default setup, javascript-typescript) включён на стороне GitHub, файла
  workflow нет. Алерты - во вкладке Security.
- `npm audit` держим на нуле. Мажорные версии уже подняты: Vite 8, react-router 7,
  sharp 0.35. В `vite.config.ts` `manualChunks` задан функцией: объектную форму
  Vite 8 не принимает.
- Секретов в репозитории нет: ключи лежат в GitHub Secrets и локальном
  `.env.local`, который не коммитится. Service-role ключ в клиент не попадает.

## Контакты и ответственность

- Публикуем только объявления с контактами: хотя бы одно из полей `contact_phone`,
  `contact_telegram`, `contact_viber`, `contact_instagram`, `contact_email`,
  `contact_whatsapp`. Проверка - в
  `src/pages/ListingEditor.tsx`, фильтр `HAS_CONTACT` - в `src/lib/queries.ts`
  (ленты, счётчики, главная) и в `scripts/seo.mjs` (sitemap и пререндер).
- Акции (`local_deals`) без контактов разрешены: у них есть место и адрес.
- Парсер (`scripts/autoparser.py`) пропускает карточки без контактов
  (`CONTACTLESS_SOURCES` пуст).
- В карточке объявления под отзывами выводится блок «Важно знать»: администрация
  не участвует в сделках и не отвечает за последствия покупок.
- Ссылок на площадки-источники в интерфейсе нет.

## Скрытые контакты и акции

- Контакты в карточке объявления скрыты: показывается номер с маской
  (`+375 29 564-••-••`) и кнопка с глазом «Показать». После нажатия видны номер,
  кнопки мессенджеров и копирование. Событие - `contact_reveal`.
- У акций есть поле `website_url` («Сайт заведения»); вместо названия заведения
  можно указать ссылку. Выводится под блоком характеристик.
- Парсер (`strip_source_mentions`) вырезает из описаний акций упоминания площадок
  (Love Sales, salepost, ссылки и т. п.).

## Сообщения и кнопка «Подать объявление»

- Кнопка публикации живёт в шапке (`src/components/Header.tsx`), ссылка на `/new`, видна и гостям. Подписи адаптивные: только иконка до 380px, «Подать» до 1024px, «Подать объявление» на десктопе. Логотип-надпись скрывается до 420px, чтобы шапка не переполнялась; шапка использует `gap-2` на мобиле и `lg:gap-3`.
- Сообщения на десктопе (≥1024px) - два окна в одной карточке: `MessagesDesktopShell` + `MessageListPane` слева, открытый диалог справа. На мобиле всё как раньше: отдельные страницы списка и переписки.
- Логика переписки не менялась: `fetchMessages`, `fetchThread`, `fetchPeerInfo`, `groupThreads`, `markThreadRead`, `sendMessage`, событие `MESSAGE_EVENT` и опрос раз в 45 с. Автоскролл чата идёт через контейнер ленты (`streamRef`), а не через `scrollIntoView`, чтобы не дёргать страницу.
- Раскладка переключается хуком `useMediaQuery('(min-width: 1024px)')`; при серверном рендере стартует с `false`, поэтому в статике получается мобильный вариант.

### Шапка сайта
На десктопе в шапке только логотип, выбор города, тема, сообщения, профиль и кнопка «Подать объявление». Разделы (Квартиры/Мастера/Услуги/Акции) в шапку не возвращаем: навигация идёт через плитки на главной и нижнее меню на телефоне. Так шапка не переполняется на экранах 1280-1440.

### Разделы жилья и парсер weekend.by
В `apartments` есть `deal_type` (`sale` / `rent_daily` / `rent_long`) и `property_type` (`apartment` / `house`). Для продажи `price_unit = 'total'` - цена выводится без «/мес» и «/сутки». Страницы: квартиры - `/apartments` (все), `/sale`, `/long-term`, `/daily`; дома - `/houses` (все), `/houses/sale`, `/houses/long-term`, `/houses/daily` (все на `FeedPage` с props `deal`/`property`, `property` обязателен, иначе в раздел попадают и дома).

Раздел в боковой панели - аккордеон: `FeedSections` держит состояние раскрытия, «Квартиры» и «Дома» по клику раскрываются и сворачиваются, активный подраздел раскрывается автоматически. Пустые разделы (например, «Продажа домов», пока таких объявлений нет) отдаются с `noindex, follow` и не попадают в sitemap: `scripts/seo.mjs` проверяет `items.length`, `FeedPage` - `setPageRobots`.

`scripts/autoparser.py` → `collect_weekend()` парсит четыре раздела weekend.by: `kupit-kvartiru`, `kvartiry-na-sutki`, `arenda-kvartir-na-dlitelniy-srok`, `homestead` (кафе и рестораны не берём). Карточки парсятся из HTML списка, контакты - со страницы объявления. Для этих карточек LLM-классификация не вызывается: `item.extra["prebuilt"]` сразу идёт в `build_row`. Пагинации в HTML у weekend.by нет, поэтому каждый прогон берёт свой кусок первой страницы (`WEEKEND_OFFSET` - ручной сдвиг для разового добора).

### Фильтры ленты
- Состояние фильтров дублируется в query string (`q`, `rooms`, `priceMin`, `priceMax`, `district`, `category`, `rent`, `metro`, `metroWalk`, `fresh`, `owner`, `metroNear`). Так ссылку можно переслать, а «Сбросить» чистит и состояние, и адрес.
- «Сбросить» в шторке фильтров применяется сразу (`onApply` внутри `reset`): закрытие шторки без «Показать объявления» больше не оставляет фильтры как были.
- Эффект preset (`parsePreset`) реагирует только на смену `preset.slug` через ref - иначе он затирал `rooms` из адреса при монтировании.
- Канонический адрес ленты берётся из `location.pathname`. Раньше он собирался из вкладки, и `/sale`, `/daily`, `/houses` указывали canonical на `/apartments`.

### Главная страница: разделы и фильтры
- Порядок блоков на главной: баннер, «Что ищете?» (плитки разделов), затем ленты по разделам. Тёмный блок «Есть что предложить?» убран: кнопка «Подать объявление» есть в шапке.
- Ленты на главной задаются массивом `HOME_FEEDS` в `src/pages/Home.tsx`: продажа, долгосрочная аренда, посуточная аренда, дома, мастера, услуги. Акции на главной не выводим. Количество карточек в каждой ленте - настройка админки `home_limit`.
- В разделах жилья (кроме домов) над лентой есть чипы числа комнат: 1, 2, 3 - точное совпадение (`filters.rooms`), «4+» - через `filters.roomsMin` (в запросе `gte('rooms', 4)`).

## Демо-страницы

- Демо-страниц больше нет: `/demo/seller` и `src/pages/DemoSeller.tsx` удалены, `DemoVerifySheet` тоже. Подтверждение номера работает по-настоящему через `phone-verify` и бота, поэтому вымышленный экран не нужен.
- Из `robots.txt`, `postbuild.mjs` и sitemap упоминания демо убраны.

## Парсер domovita.by: разведка

- `robots.txt` разрешает `?page` и запрещает остальные query-параметры. Карточки отдаются в HTML, отдельного API нет.
- Долгосрочная аренда: `/{city}/flats/rent?page=N` - обычный HTML, карточки `div.found_item` с `data-key`, ссылка `.link-object`, цена в BYN, комнаты, площадь, этаж, фото. Телефон только на странице объекта.
- Продажа: `/{city}/flats/sale?page=N` - Next.js, данные в `__NEXT_DATA__` → `props.pageProps.listingCardsFromSSR.items` (18 на страницу, в Минске ~3070). В объекте сразу есть цена в BYN, комнаты, площадь, этаж, фото, телефон, координаты.
- Посуточно: `/travel/{city}/flats` - тоже `__NEXT_DATA__` → `listingItemsFromSSR.items` (в Минске ~196), есть цена, `beds`, площадь, телефон.
- Запасной путь: `sitemap-rent_flats.xml` и другие sitemap-файлы дают прямые ссылки на объекты, а на странице объекта есть JSON-LD (`Apartment`: комнаты, площадь, телефон, координаты, описание) и цена в тексте вида `2700BYN`.

## Подтверждение номера через Telegram (прод)

- Функции: `supabase/functions/phone-verify` (actions `status`/`send`/`check`) и `supabase/functions/telegram-bot` (webhook, `/start <token>` привязывает chat к профилю). Бот `@avizo_by_login_bot`, токен лежит в `integration_settings.telegram_bot_token`.
- Код 4 цифры, хранится хешем в `phone_verifications`; лимиты - `MAX_PER_HOUR`/`MAX_PER_DAY`. `profiles.phone_verified_at` = подтверждён.
- Фронт: `src/components/PhoneVerifySheet.tsx` + `src/lib/phoneVerification.ts`. После «Получить код» открывается шаг ожидания: опрос `status` каждые 3 с, отправка кода (`send`) не чаще раза в 20 с (иначе упирается в серверный rate limit). Кнопка ведёт на `tg://resolve?domain=...` (приложение открывается даже когда t.me не грузится), ниже - запасная ссылка на t.me и подсказка `/start <token>` для ручного ввода.
- В профиле под кнопкой «Подтвердить» короткая инструкция: «1. Введите номер · 2. Код в Telegram · 3. Введите 4 цифры».

## Парсер: отбраковка служебных картинок

- В галереи площадок попадают логотипы и аватары агентств (например `storage.weekend.by/cache/logo/logo_700_caps_colored.png`). Их отсекает `is_junk_photo()` в `scripts/autoparser.py` (маркеры `/logo/`, `logo_`, `/avatar/`, `watermark`, `no-photo`, `no_photo`, `placeholder`, `stub-`); фильтр применяется в `weekend_photos`, `enrich_weekend_detail` и на общем сборе `photos` в `build_row`.
- Клик по логотипу в шапке на главной перезагружает страницу (`Header.tsx`, `window.location.reload()`), с других страниц - обычный переход.

## Быстрая индексация новых объявлений (IndexNow: Яндекс и Bing)

- Ключ IndexNow: `public/0cc947c87d6f01f5a5a6987a0df9dfb5.txt` (внутри только сам ключ). После деплоя доступен по `https://avizo.by/0cc947c87d6f01f5a5a6987a0df9dfb5.txt`. Тот же ключ продублирован в GitHub Secrets как `INDEXNOW_KEY`; скрипт умеет брать ключ из секрета, а если его нет - находит файл в `public/`.
- Зачем очередь: сайт статический, страница нового объявления появляется только после сборки. До сборки `/listing/...` отдаёт 404, поэтому отправлять адреса сразу из парсера нельзя - поисковик получит битые ссылки.
- Схема: в конце прогона `autoparser.py` (флаг `--no-index` отключает) сначала запускает `scripts/indexnow.py`, который забирает до 180 неотправленных адресов из очереди, проверяет HEAD-запросом, что они уже отдают 200, отправляет одним POST в `https://api.indexnow.org/indexnow` (резервный адрес - `https://yandex.com/indexnow`) и помечает отправленные; затем складывает в очередь `indexing_queue` (`url`, `created_at`, `sent_at`, `provider`, `status`; доступ только у service_role) адреса, созданные в этом прогоне. Так свежие адреса уходят в поисковики на следующем прогоне, уже после сборки сайта.
- Скрипт на стандартной библиотеке, зависимостей не требует, ошибки сети и лимиты только логирует - деплой и парсер не падают. Ручной запуск: `python scripts/indexnow.py --dry-run` (посмотреть, что уйдёт) и `python scripts/indexnow.py --limit 180`.
- Google Indexing API не подключён осознанно: он официально работает только для страниц с разметкой JobPosting и BroadcastEvent, для обычных объявлений ускорения не даёт. Google забирает новые страницы из `sitemap.xml`, который пересобирается при каждом деплое. Если когда-нибудь понадобится: положить JSON сервисного аккаунта в секрет `GOOGLE_INDEXING_JSON`, добавить `google-auth` в `scripts/requirements.txt` и вызывать `https://indexing.googleapis.com/v3/urlNotifications:publish` с типом `URL_UPDATED` (квота по умолчанию 200 адресов в сутки, поэтому не больше 150-180 за прогон).

## Архив вместо удаления

- Колонка `archived_at` в `apartments`, `services`, `local_deals`. Снятие объявления (`verify_links` в `autoparser.py`, TTL-`cleanup`, `deleteListing()` и `setListingActive(false)` на фронте) ставит `is_active = false` + `archived_at`, строку не удаляет.
- Жёсткое удаление осталось только для архива старше `ARCHIVE_TTL_DAYS = 365` (`cleanup`), чтобы база не росла бесконечно.
- Страница архива отдаёт 200: `prerenderArchivedListings` в `scripts/seo.mjs` собирает HTML с баннером «снято», `<meta name="robots" content="noindex, follow">` и без контактов. В `DetailSheet.tsx` при `!item.is_active` показывается жёлтый баннер, блок «Связаться» заменяется пояснением (телефон не рендерится).
- RLS: политики `* archived read` (`supabase/migrations/20261215_archived_public_read.sql`) разрешают анонимный SELECT архивных строк, иначе прямая ссылка у посетителя отдавала бы «не найдено».
- Из `sitemap.xml` архив не попадает (запрос в `seo.mjs` фильтрует `is_active=eq.true`), из очереди IndexNow адрес удаляется через `drop_from_indexing()` при архивации.

## Генератор описаний (`scripts/describer.py`)

- Текст собирается из полей строки (комнаты, метраж, этаж, цена, район, стаж, город в предложном падеже через `CITY_IN`), вариант формулировки детерминирован хешем id. Затем `llm_polish()` переписывает черновик через OpenRouter (ключ и модель берутся из `app_settings`, как в `notifier.py`).
- `facts_preserved()` - обязательная проверка: все числа из полей (`price`, `area`, `rooms`, `floor`, `total_floors`, `price_from`, `experience_years`) и город должны остаться в ответе модели, иначе повторная попытка при `temperature=0`, затем откат на свой черновик. Происхождение пишется в `description_origin` (`llm`/`template`).
- Шаблоны не выдумывают условий (бесплатно, скидка, «отвечаю за день») - только нейтральные концовки со ссылкой на автора объявления.
- Запуск: `python scripts/describer.py --limit 30 [--table apartments] [--no-llm] [--dry-run]`. В конце прогона `autoparser.py` автоматически догенерирует `--describe 15` описаний (флаг `--describe 0` отключает). Обрабатываются только строки с `source is not null` и пустым `description_origin`, поэтому описания владельцев не трогаются.

## Проверка полей перед вставкой

- `validate_row()` в `autoparser.py` вызывается в `save_item()` до любых запросов: длина заголовка, город из `CITIES`, телефон строго `+375XXXXXXXXX`, длина контактов, лимиты цены/метража/этажей/комнат, допустимые `price_unit`, `deal_type`, `property_type`, `section`, `photos` только http(s). Строка с проблемами не пишется и логируется как `отклонено`, счётчик - `stats["invalid"]`.
- Телефон хранится каноническим `+375XXXXXXXXX` (так работает дедупликация по `contact_phone`), а отображается через `formatPhone()` в `src/lib/utils.ts` как `+375 (29) 123-45-67`.

## Парсер Domovita.by (продажа, аренда, посуточно)

- Onliner, помимо bbox по 14 крупным городам, идёт общим запросом по всей стране (`collect_onliner_country`, `--onliner-country-pages` 3, `--onliner-country-limit` 20): в выдаче попадаются Копище, Фаниполь, Орша и другие небольшие пункты.
- `resolve_city` / `city_from_text` сравнивают названия по границам слова: раньше «сельский» превращался в город Ельск, потому что внутри слова находился алиас.
- Три вкладки сайта: продажа (`/{slug}/flats/sale`), аренда (`/{slug}/flats/rent`), посуточно (`/travel/{slug}/flats`). Внутри каждой есть разделы по комнатности (`1-room-flats` … `4-room-flats`, `flats-from-owner`) - `collect_domovita` обходит и базовый раздел, и подразделы: выдача базы отдаёт только первые страницы, подразделы дают другие объявления при том же числе запросов.
- Продажа и посуточно отдают данные в `<script id="__NEXT_DATA__">` (`listingCardsFromSSR` / `listingItemsFromSSR`), аренда - обычный HTML: карточки режутся по `<div class="found_item`, поля берутся из JSON-LD (`numberOfRooms`, `floorSize`, `telephone`, `description`, `address`), цена/этаж/площадь - регулярками из карточки. Площадь в карточке аренды идёт как «общая / жилая / кухня», берём первое число.
- Города и деревни: базовый список в `DOMOVITA_CITY_SLUGS` (руками), остальные населённые пункты - в `src/data/towns.json` (349 штук, собирает `scripts/sync_towns.py` из карт сайта `sitemap-sale_flats.xml`, `sitemap-rent_flats.xml`, `sitemap-travel.xml`). `register_domovita_towns()` при старте дописывает их в `CITIES`, `DOMOVITA_CITY_SLUGS` (значение - список слагов: у деревень бывают одноимённые пункты) и `CITY_ALIASES`. Тот же скрипт дописывает новые пункты в `src/data/cities.json`, поэтому городские страницы появляются сами. Запуск: `python scripts/sync_towns.py` (1-2 минуты).
- Разделы домов: помимо квартир, обход идёт по `/{slug}/houses/rent` и `/{slug}/houses/sale`. Дома ставим в начало прогона квотой `step // 4` разделов (приоритет - `DOMOVITA_HOUSE_CITIES`), иначе редкие разделы домов ждали бы полного круга по квартирам. Участки из выдачи отбрасываются по `object_type`, заголовки собираются как «Продажа дома» / «Аренда дома», а `property_type='house'` уходит в `build_row` (там же для домов подняты лимиты цены и площади).

### Города на площадках

Города берутся из `src/data/towns.json` (349 населённых пунктов) и обходятся по кругу:
`town_rotation()`/`town_window()` сдвигают окно каждые два часа, поэтому Минск перестаёт
быть единственным городом в выдаче.
- Domovita: все 344 города и посёлка со своими разделами, 150 разделов за прогон.
- GoHome: 8 населённых пунктов за прогон, у площадки есть страницы и для деревень.
- Realt: 6 городов за прогон, адрес зависит от области (`/{region}-region/rent/flat-for-long/{slug}/`),
  Минская область живёт на базовом пути, областные центры - по адресу области.
- Weekend: Минск каждый прогон плюс 4 города по кругу из `WEEKEND_CITIES` (58 городов с сайта).
- Doska, Ibiz, Anika, Vne — национальные ленты без городских разделов: город берём из текста
  объявления, поэтому Минском они не ограничены.
- Слаги в towns.json домовитовские, для чужих площадок их приводит `plain_town_slug()`
  (снимает приставки «д./аг.» и хвост `-2`), а города без страницы на площадке тихо пропускаются. Выдачу продажи домов листаем по страницам (`?page=N`, `DOMOVITA_HOUSE_PAGES`), иначе каждый прогон видел бы одни и те же первые карточки. Склейка дублей (`same_listing`) сравнивает `property_type`: дом и квартира одного агентства - разные объявления.

Парсер не использует LLM: `domovita_prebuilt` собирает готовый `parsed`. За прогон берётся `--domovita-limit` (по умолчанию 400) объявлений по `--domovita-per-section` (8) с раздела, города идут подряд: `rent_long` → `rent_daily` → `sale`. Города без активных объявлений в базе идут первыми, остальные сдвигаются каждый час (`shift`).
- `drop_known()` перед сохранением выкидывает то, что уже есть в базе (проверка по `source_id` пачками по 100), и оставляет 1/8 старых объявлений - они обновляются по кругу. Так прогон тратит время на новые города, а не на пересохранение. Флаг `--no-skip-known` отключает.
- Реальные описания аренды помечаются `description_origin = "source"`, чтобы `describer.py` их не перезаписывал; у продажи описание в выдаче пустое, его генерирует describer.

## Имя и аватар парсера

- Все объявления парсера принадлежат профилю `parser@citypulse.by` (id `1111...`). Публично он показывается как «Дмитрий Ковалёв» с аватаром `/avatars/seller.svg` (файл в `public/avatars/`). Переименование - только в `profiles.full_name` / `avatar_url`, код парсера от имени не зависит.

## Переписка с продавцом

- Кнопка «Написать» на `/seller/:id` открывает внутреннюю переписку: `/profile/messages/{kind}/{listingId}/{sellerId}` (берётся первое активное объявление продавца, заголовок передаётся через `location.state.listingTitle`). Гостю показывается «Войдите, чтобы продолжить переписку».

## Прайс-лист и заявки с сайта

- Прайс-лист: колонка `services.price_list` (`jsonb`-массив `PriceRow` из `src/lib/types.ts`, до 10 строк, единицы `m2|job|hour|visit|day|month|item`). Просмотр - `src/components/PriceList.tsx` в `DetailWide`, редактор - `src/components/PriceListEditor.tsx` в `ListingEditor` (для услуг и мастеров, кроме вакансий).
- Заявки: гость (или пользователь) заполняет `RequestSheet`, отправка идёт через RPC `submit_listing_request(p_listing_id, p_kind, p_name, p_phone, p_need, p_address, p_when, p_comment)`. RPC сам пишет запись в `listing_requests` и сообщение в `messages` с `from_user = null` и `request_id`; лимит - одна заявка в час на номер телефона (`P0001`).
- В переписке заявка отображается карточкой `RequestCard`: поля из `listing_requests` (`fetchRequests` из `src/lib/requests.ts`), кнопка «В работу»/«Закрыть» меняет `status` (`setRequestStatus`).
- Гостевые переписки: `messages.from_user` может быть `null`, идентификатор собеседника в адресе - `guest-<request_id>` (`GUEST_PREFIX` в `src/lib/messages.ts`). На такой ветке имя берётся из заявки/`from_name`, вход в чат помечен «заявка с сайта», ответ (composer) недоступен - показывается подсказка позвонить по номеру.

## Проверка UI под авторизацией (Playwright + моки Supabase)

- Supabase Auth включает капчу, поэтому логин из скрипта невозможен. Для скриншотов закрытых страниц (чат, редактор) поднимается `npx vite --port 5199`, в контекст Playwright кладётся поддельная сессия в `localStorage` (`sb-<ref>-auth-token` с незашифрованным JWT и `expires_at` в будущем), а все запросы к `https://<ref>.supabase.co/**` перехватываются через `context.route()` и отдаются нужными JSON-ответами (включая `rpc/*`). Так проверяются вёрстка и состояния без входа в аккаунт.
- Тестовые объявления для проверки заявок создаются только под `set local request.jwt.claims`, иначе триггер `protect_promotion` обнуляет `owner_id`. После проверки объявление, заявки и сообщения удаляются, затем workflow `Deploy to GitHub Pages` перезапускается через `workflow_dispatch`, чтобы sitemap и пререндер не содержали удалённую запись.

## Города и SEO

- Счётчики по городам отдают RPC `city_counts()` (город, всего объявлений) и `city_stats()` (разбивка: аренда/продажа/мастера/услуги/вакансии/акции + минимальные цены). Обе функции `security definer`, доступны `anon`. При добавлении новых функций PostgREST нужно перезагрузить: `notify pgrst, 'reload schema';`.
- Порог «живого» города - `CITY_MIN_LISTINGS = 5` в `scripts/seo.mjs` и `CITY_MIN = 5` в `src/components/SiteFooter.tsx`. Города ниже порога не попадают в `sitemap.xml` и получают `noindex` в пререндере.
- Подвал показывает 24 города сразу (`CITY_VISIBLE`), остальные раскрываются кнопкой и группируются по областям.
- Тексты и FAQ на страницах городов собираются из `city_stats()` в `scripts/seo.mjs` (пререндер) и `src/components/CitySummary.tsx` (клиент). Числа должны совпадать, поэтому оба места берут данные из одной функции.

## Профиль

- Страница `/profile` (вход) собрана как кабинет: сверху карточка с аватаром, именем, метками (почта, телефон, админ) и четырьмя плашками счётчиков, ниже сетка «меню слева, раздел справа» на `lg`, а на телефоне меню становится строкой кнопок с прокруткой.
- Блок «Ваш старт на Avizo» считает шаги из реальных данных: есть объявления, подтверждён телефон, задано имя, есть избранное, есть подборка. Когда все пять готовы, блок скрывается.
- Ширина сайта на компьютере 1250 px: `.app-frame` в `src/index.css` и внутренние обёртки страниц (`max-w-[1250px]` в `SiteFooter`, `ListingPage`, `Profile`, `Admin`, `MessagesDesktopShell`). Менять ширину надо в этих местах вместе, иначе блоки перестанут выравниваться по краям.
- На ширине меньше 420 px в шапке скрыты значки избранного и сообщений: иначе строка не влезает в экран. Счётчики остаются в нижнем меню и в профиле.
- Меню админки двухуровневое: сверху переключатель групп (`ADMIN_TAB_GROUPS` в `src/pages/admin/shared.tsx`, поле `short`), ниже кнопки разделов выбранной группы. Так 13 разделов не сваливаются в одну кучу.
- Тёмная тема - слой переопределений в `src/index.css`. Если добавляешь свой фон через `background-image` (как `.gloss`), обязательно добавь пару `.dark ...`, иначе белый градиент перекроет тёмный фон и текст пропадёт.
- В том же слое отдельным блоком закрыты состояния наведения (`hover:bg-slate-50`, `hover:text-slate-900`) и плашки с прозрачностью (`bg-amber-50/70`, `text-amber-800`, `ring-amber-200`). Без них при наведении появлялся светлый фон, а текст оставался светлым и строка пропадала. Новые `hover:`-классы с фоном или тёмным текстом проверяй в тёмной теме. Порог: контраст текста не ниже 4.5 к 1.
- Адреса объявлений: `/listing/<kind>/<id>/<слова из заголовка>/`. Слова собирает `listingPath()` из `src/lib/slug.ts`, в `scripts/seo.mjs` лежит такой же `slugifyTitle()` (дублируется, менять вместе). Номер в адресе обязателен, без него объявление не найти. Старый короткий адрес `/listing/<kind>/<id>/` остаётся рабочим: в пререндере для него кладётся страница-переадресация, а в приложении ListingPage заменяет адрес на полный.
- Разметка товара в готовой странице помечена `data-seo="page"`: при загрузке приложения `useSeo` удаляет её и ставит свою, чтобы на странице не было двух разных описаний товара. Если добавляешь новую разметку в пререндер, ту же пометку ставь только тому блоку, который дублирует клиентский.
- В статичную страницу объявления попадают цена и основные параметры (`listingLead` в `scripts/seo.mjs`): робот без JavaScript должен видеть цену в тексте, а не только в разметке.
- Парсер и ИИ: модель зовём только за новыми объявлениями (`junk_verdict` отсеивает явный мусор правилами, известные объявления продлевает `refresh_known` без модели). Бюджет запросов на прогон ограничен `LLM_MAX_CALLS` (по умолчанию 60, `--llm-budget`), при нуле парсер работает только по правилам. Расписание - один прогон каждые 2 часа; не добавляй второй cron, раньше это удваивало расход. Описание от модели помечается `description_origin='llm'`, чтобы `describer.py` не переписывал его второй раз.

## Безопасность: доступы и капча

- `public.is_admin()` - единственная точка проверки админских прав. С 2026-12 она дополнительно требует **подтверждённую сессию**: `admin_sessions(session_id, verified_at)` + `admin_trusted_ips(ip, expires_at)`. Первый вход с нового IP просит код, который шлёт функция `supabase/functions/admin-guard` в Telegram; IP запоминается на 30 дней (`TRUST_DAYS`). Если сессия не подтверждена, все админские политики и RPC молча отказывают - админка выглядит пустой.
- Клиентская часть подтверждения - `src/lib/adminGuard.ts` (status/send/check) и экран кода в `src/pages/Admin.tsx`. Ошибка функции на экране означает, что у профиля нет `telegram_chat_id` или бот не может написать первым.
- Поднять объявление (`bump_listing`) может только админ: триггер `guard_promotions` и RPC `promote_listing`. Автор продлевает объявление на 30 дней через `renew_listing()` (кнопка «Продлить на 30 дней» появляется за 20 дней до конца).
- Своё объявление оценивать нельзя: триггер `guard_review_self`, форма отзыва владельцу не показывается (`isOwner` в `ReviewsSection`).
- Снятые объявления не отдают контакты: читать их можно только через `public_archived_listings()` / `public_archived_listing()` (SECURITY DEFINER, без `contact_*`). Прямой select архивных строк закрыт политикой; `scripts/seo.mjs` тоже ходит через эти RPC.
- Капча - Cloudflare Turnstile. Публичный ключ лежит в `site_settings.turnstile_site_key` (админка → Настройки → Соцсети), секретный - в Supabase → Authentication → Attack Protection. Без ключа виджет не рисуется и формы работают как раньше, поэтому включать можно в любой момент.
- GitHub-токен в этом окружении имеет только scope `repo`: файлы `.github/workflows/*` им не запушить (нужен scope `workflow`).

### Резервные копии базы
- Функция `db-backup` (supabase/functions/db-backup) выгружает все публичные таблицы в gzip-JSON и коммитит файл `db/avizo-ГГГГ-ММ-ДД.json.gz` в приватный репозиторий `sery2013/avizo-backups`, оставляя 2 последние копии.
- Расписание: pg_cron job `avizo-db-backup`, ежедневно 02:15 UTC, вызывает функцию через pg_net.
- Защита вызова: заголовок `x-backup-secret`, значения лежат в Vault (`backup_cron_secret`, `github_backup_token`), читаются через RPC `backup_config()` (доступ только service_role).
- Ручной запуск: `curl -X POST https://mmwkrcmhedslwaefdkmc.supabase.co/functions/v1/db-backup -H "x-backup-secret: <из Vault>"`.

### Лимиты и отзывы
- `guard_listing_daily_limit` (триггеры на apartments, services, local_deals): не больше 5 новых объявлений за 24 часа на пользователя. Админ и service_role (парсер) без лимита.
- `guard_review_self` дополнительно требует переписку с владельцем объявления: без сообщений между пользователями отзыв не создаётся.

### Постинг в ВК: лимиты
- `VK_DAILY_LIMIT = 20` постов за 24 часа, `VK_MIN_GAP_MINUTES = 30` между прогонами, `VK_POST_LIMIT = 3` за прогон, пауза 45-90 с внутри пачки.
- Учёт постов ведётся в `public.vk_post_log` (RLS включён, политик нет: доступ только service_role). Без записи в журнал пост не считается отправленным.
- Лимит ВК для сообщества около 50 постов в сутки, поэтому держим 20 с запасом.

## Почта: только два письма, отправка через функцию auth-mail

- Сайт отправляет ровно два письма: подтверждение почты при регистрации и ссылку для сброса пароля. Рассылок и уведомлений нет, магические ссылки для входа убраны намеренно.
- Оба письма собирает и отправляет `supabase/functions/auth-mail` через REST API Brevo (`POST https://api.brevo.com/v3/smtp/email`). Ключ живёт в секретах функции (`BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `MAIL_REPLY_TO`, `SITE_URL`, необязательный `TURNSTILE_SECRET`) и на фронтенд не попадает. Пароли SMTP в базе не хранятся: настройки почты в `app_settings` больше не нужны.
- Аккаунт при регистрации создаёт сама функция (`POST /auth/v1/admin/users`, `email_confirm: false`), поэтому письма Supabase в этом сценарии не участвуют. Подтверждение включает `email_confirm: true`.
- Токены свои: 32 случайных байта в ссылке (`?confirm=` / `?reset=`) плюс шестизначный код, в базе только SHA-256 хеши (`auth_mail_tokens`), срок 30 минут (`TOKEN_MINUTES` в `lib.ts`), одноразовые через `used_at`, у кода 5 попыток.
- Лимиты считает `auth_mail_allow()`: пауза 60 секунд, 5 писем в час на адрес, 20 в час с IP, 250 в сутки всего. Журнал `auth_mail_log` (sent / blocked / error) кормит вкладку «Почта» в админке.
- Одноразовые домены и кривой формат отсекаются до вызова Brevo (`isDisposableEmail`, `isValidEmail`). Ошибки Brevo переводятся в коды (`brevo_rate`, `brevo_auth`, ...), тексты для людей лежат в `src/lib/authMail.ts`.
- Фронтенд: `src/lib/authMail.ts` (вызовы функции), `src/components/EmailLinkSheet.tsx` (`?confirm=`, `?reset=`, а также старый хеш `type=recovery`), `src/hooks/useCooldown.ts` (обратный отсчёт 60 секунд на кнопках).
- Пока функция не задеплоена или недоступна, `useAuth` откатывается на письма Supabase (`isMailFunctionMissing`). Это страховка на время переезда: когда функция отвечает, ветка не используется.
- Состояние на 17.12.2026: функция `auth-mail` задеплоена (verify_jwt включён), секреты `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `MAIL_REPLY_TO`, `SITE_URL`, `TURNSTILE_SECRET` записаны, миграция `20261223_auth_mail.sql` применена, домен `avizo.by` в Brevo подтверждён и аутентифицирован, отправитель `noreply@avizo.by` создан. Письма доставляются, лимит 60 секунд проверен живым запросом.
- Важно про Brevo: пока домен не аутентифицирован, API всё равно отвечает `201` и выдаёт `messageId`, а письмо потом отклоняется с ошибкой «sender is not valid». Поэтому факт доставки проверяется по событиям `GET /v3/smtp/statistics/events?email=...`, а не по коду ответа.
- Запись подтверждения домена в Brevo: TXT `brevo-code:bbe2fa3c7d1fefeeac1a047c9f2db2f0` на apex. Если домен когда-нибудь пересоздадут в Brevo, код будет другой.
- Отправитель и ключ Brevo правятся в админке, раздел «Почта», карточка «Отправитель и ключ Brevo»: адрес, имя, Reply-To и `brevo_api_key` лежат в таблице `auth_mail_settings` (одна строка `id=1`) и перекрывают секреты `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `MAIL_REPLY_TO`, `BREVO_API_KEY`. Пустые поля означают «взять из секретов». Функция читает таблицу при каждой отправке, поэтому передеплой не нужен. Действия функции: `mail-settings` и `save-mail-settings`, оба только для админа.
- Способ отправки (`transport`) тоже из админки: `auto` (сначала API, потом SMTP), `api`, `smtp` (сначала SMTP, при сбое API). Настройки SMTP лежат в той же таблице: `smtp_host`, `smtp_port`, `smtp_login`, `smtp_password`. Пароль наружу не отдаётся, только `smtpPasswordSet`.
- Черновики форм живут в localStorage: `avizo.mailDraft.v1` в админке почты и `avizo.listingDraft.v1` в редакторе объявления (только для новых, разбор в `src/lib/listingDraft.ts`). Записываются с задержкой и сразу на `pagehide`/`visibilitychange`, чистятся после сохранения.
- Админка: раздел лежит в адресе (`/admin?tab=mail`), проверка входа кэшируется в sessionStorage (`avizo.adminGuard.<id>`, 1 час) и выполняется один раз на администратора. `loadProfile` не подменяет профиль заглушкой при ошибке сети, иначе панель пропадает и возвращается.
- Обновления: `public/sw.js` не вызывает `skipWaiting`/`clients.claim`, поэтому новая версия ждёт и открытые вкладки не перезагружаются. Кнопку «Есть обновление» рисует `src/lib/swUpdate.ts` (без React), перезагрузка только по нажатию.
- Настройки сайта кэшируются в localStorage (`avizo.siteSettings.v1`), чтобы после перезагрузки не было полноэкранной заглушки и страница не прыгала вверх.
- Прокрутка: `src/hooks/useRouteScroll.ts` возвращает позицию при кнопке «назад» (sessionStorage по `location.key`) и прокручивает наверх только при смене пути.
- Brevo блокирует отправку с незнакомых IP, если в аккаунте включено «Authorized IPs» (https://app.brevo.com/security/authorised_ips). Это ломает и API, и SMTP: SMTP отвечает `525 5.7.1 Unauthorized IP address`, API отвечает 401 «unrecognised IP address». У Supabase плавающие IP, поэтому список адресов не поможет: ограничение надо выключать. В журнале `auth_mail_log.detail` пишется канал (`via api` или `via smtp`) и текст ответа сервера при ошибке.
- SMTP-клиент свой, в `supabase/functions/auth-mail/smtp.ts`: EHLO, STARTTLS на 587, неявный TLS на 465, AUTH PLAIN с откатом на AUTH LOGIN, сборка MIME с base64 и RFC 2047 для кириллицы. Проверено живым рукопожатием с `smtp-relay.brevo.com`: порты 465 и 587 отвечают, STARTTLS проходит, сервер предлагает `AUTH PLAIN LOGIN CRAM-MD5`. Исходящие SMTP-соединения из edge-функций Supabase разрешены.
- Ключ Brevo наружу не отдаётся: `mail-settings` возвращает только `apiKeySet`, `apiKeyHint` (последние 6 символов) и `apiKeySource` (`admin`, `secret` или `none`). Пустая строка в `apiKey` стирает ключ из базы и возвращает секрет. Кривой ключ (не `xkeysib-` или короче 40 символов) отклоняется с `invalid_api_key`.
- Проверки: `npm run test:mail` (21 тест, включая сквозные вызовы функции с подменой Supabase и Brevo) и `npm run typecheck:functions` (функции не входят в основной tsconfig).

## Домен и DNS

- Регистратор avizo.by - hostfly.by, DNS ведёт Cloudflare, зона `avizo.by`, ID `78dffc59dcf9e280656c060143448272`, аккаунт `3b9b4ace3f95e0ffe04c512ed2484cf9`. Пары NS: `cody.ns.cloudflare.com` и `gina.ns.cloudflare.com`.
- Записи сайта: четыре A на `185.199.108-111.153` (DNS only) и CNAME `www` на `sery2013.github.io`, он проксируется Cloudflare. Apex оставлен без прокси, чтобы GitHub Pages сам продлевал сертификат: его сертификат покрывает только avizo.by, без www. Поэтому www идёт через прокси и правилом Redirect отдаёт 301 на `https://avizo.by` с сохранением пути и параметров. Режим SSL/TLS в зоне Full, Universal SSL покрывает `avizo.by` и `*.avizo.by`.
- Почта: TXT `v=spf1 include:spf.sendinblue.com include:spf.brevo.com ~all`, TXT `_dmarc` с `p=none`, CNAME `brevo1._domainkey` на `b1.avizo-by.dkim.brevo.com`, `brevo2._domainkey` на `b2.avizo-by.dkim.brevo.com`. DKIM только DNS only, иначе Brevo не увидит ключ.
- MX `0 avizo.by` - домен ничего не принимает, ответы на письма идут на `MAIL_REPLY_TO`.
- Turnstile: виджет `avizo.by`, sitekey `0x4AAAAAAGzAm21hUORG1zjJ`, секрет лежит в секретах функции как `TURNSTILE_SECRET` и в репозиторий не попадает.

## SEO: адреса всегда со слэшем

- GitHub Pages отдаёт страницы только по адресу со слэшем на конце: `/city/minsk` отвечает 301 на `/city/minsk/`. Поэтому и `sitemap.xml`, и `canonical` строятся через `pageUrl()` в `scripts/seo.mjs` и `canonicalUrl()` в `src/lib/seo.ts`. Новые разделы добавлять только через эти помощники, иначе Search Console снова покажет «Страница с переадресацией».

## Серверная часть для переезда на VPS

- Код сервера лежит в папке `server/` и в публичный репозиторий не попадает: папка добавлена в `.gitignore`. Копия хранится в приватном репозитории `sery2013/avizo-backups`.
- `server/` это отдельный проект со своим `package.json`: Express, `pg`, `sharp`, `jsonwebtoken`. Корневая сборка (`npm run build`) и деплой GitHub Pages от него не зависят, `tsconfig.json` смотрит только `src` и `vite.config.ts`.
- Внутри: `index.js` (запуск), `src/app.js` (порядок middleware: установщик, редирект на `/install`, API, статика из `dist`, SPA-фолбэк), `src/installer.js` (шаги и API установщика), `src/config.js` (config.json и install.lock), `src/db.js` (схема и первый админ), `src/auth.js` (JWT в HttpOnly куке), `src/images.js` (WebP через sharp), `src/install-ui/` (страницы установщика без сборки).
- Установка считается завершённой только когда есть и `server/config/config.json`, и `server/config/install.lock`. До этого любой адрес, кроме `/install`, отвечает 302 на `/install`; после этого `/install` отдаёт 404. Перезапуск после установки не нужен: конфиг читается на каждый запрос.
- `server/supabase_schema.sql` сверен с живой базой 2026-12-23 и проверен накатом на чистый PostgreSQL 17.12 дважды подряд. В нём 34 таблицы, 63 функции (без `backup_config`), 47 триггеров, 59 политик и права для `anon`/`authenticated`/`service_role`. Отчёт о сверке — в приватном репозитории `sery2013/avizo-backups`, `docs/migration/DB_STATE.md`, раздел 8. Особенности: схема `auth` создаётся заглушкой, `auth.uid()` и `auth.role()` читают `request.jwt.claims`; триггер `on_auth_user_created` добавлен отдельно, потому что он висит на `auth.users`, а не на `public`; тела функций создаются с `check_function_bodies = off`, иначе алфавитный порядок ломает ссылки между функциями; ограничения добавляются через `do $$ ... if not exists`, чтобы файл можно было прогнать повторно.
- Первого админа установщик создаёт сам: пишет строку в `auth.users`, пароль хранится как `scrypt$N$r$p$соль$хэш`, затем upsert в `profiles` с `is_admin = true`. Триггер `protect_profile` не даёт менять `is_admin`, поэтому на время транзакции ставится `request.jwt.claims = {"role":"service_role"}`, как это делает Supabase.
- Инструкция для сервера: `server/VPS_INSTALL.md` (systemd, nginx, certbot, бэкапы, переустановка).

## Блок-обложка на главной

- Разметка живёт в `src/pages/Home.tsx`: обложка с превью объявления, затем ряд счётчиков `-mt-10` поверх её нижнего края.
- Классы `hero-search`, `hero-preview`, `hero-float`, `stat-card` нужны тёмной теме: в `src/theme-mirror.css` они принудительно остаются светлыми или получают свою заливку. Переименование классов без правки CSS ломает тёмную тему.
- Превью показывает случайное объявление при каждой загрузке страницы: берём общее число активных объявлений по выбранному городу, выбираем случайную страницу по 6 штук и из неё случайное объявление с фотографией (`Math.floor(offset / pageSize) + 1`, потому что номер страницы умножается на размер страницы). Плашка мастера берётся из ленты `masters`. Если данных нет, вместо карточки показывается заглушка.
- В шапке кнопка профиля без текста, только иконка, чтобы не занимать место на телефоне.

- Бегущая строка «Сейчас в городе» берёт 18 свежих объявлений через `fetchLatestEntries(city, 18)`, дублирует список дважды и едет через `@keyframes avizo-ticker` в `src/theme-mirror.css`. Пауза при наведении через `.ticker:hover .ticker-track`, клик ведёт в объявление.
- Панель «Выберите раздел» это одна белая плашка с восемью пунктами и пастельными кружками `section-chip`; в тёмной теме кружки получают полупрозрачную подложку.
- Превью в шапке покачивается через `.hero-float-wrap` (`@keyframes avizo-float`). Обе анимации отключаются при `prefers-reduced-motion`.

## Тёмная тема и блики

- Блики на блоках намеренно почти невидимые: в `@keyframes mirror-glint` пик `opacity` 0.12, при наведении `::after` не выше 0.16. Сильнее делать не надо, пользователь просил убрать мельтешение.
- Палитра тёмной темы одна, «Неон»: почти чёрный фон с зелёным оттенком `#080e0a`, зелёное свечение по краям, обложка от тёмно-зелёного к лаймовому, неоново-зелёные кнопки, ссылки и цена. Живёт в `src/theme-mirror.css` в блоке `html.mirror.dark` и собрана на переменных `--dk-*`: фон, свечение по краям, поверхности блоков, рамки, текст, акцент, градиент обложки и промо-карточки. Базовые переопределения `bg-*` и `text-*` лежат в `src/index.css` в разделе «Тёмная тема» и берут акцент из тех же переменных (`--dk-accent-rgb`, `--dk-link`, `--dk-accent-strong`), поэтому смена палитры делается в одном месте.
- Раскрывающиеся списки делает `src/components/Select.tsx`, а не нативный `<select>`: у нативного попап красится системным синим и не поддаётся стилизации. Компонент принимает `options` или `groups` (области с заголовками), `value` и `onChange(value)`.
- Все страницы для поиска собираются заранее в `scripts/seo.mjs`: объявления, архив, города, фильтры, разделы, города-каталог и главная (`prerenderHome`). Главная пререндерится последней, потому что остальные страницы берут из `dist/index.html` пустой каркас `<div id="root"></div>`. Статичная разметка лежит внутри `#root`, при загрузке приложение её заменяет.
- `scripts/indexnow.mjs` отправляет адреса из sitemap в Яндекс и общий шлюз IndexNow; вызывается в `scripts/postbuild.mjs` при `CI`. Ключ лежит файлом в корне сайта.
- Параметр `?dark=1` в адресе включает тёмную тему при загрузке, удобно для проверки и скриншотов. Светлая тема от тёмной палитры не зависит.
- Плашка «Сейчас в городе» в шапке главной использует класс `ticker-pill`: в светлой теме фиолетовый градиент, в тёмной берёт `--dk-accent-1/2/3`, поэтому меняется вместе с палитрой.
- В тёмной теме все акценты одной зелёной гаммы: в `src/index.css` перекрашены утилиты `brand`, `sky`, `indigo`, `violet`, `blue` (текст, фоны, рамки, обводки и стопы градиентов `from-*`, `via-*`, `to-*`), в `src/theme-mirror.css` зелёные логотип `.logo-mark` и надпись `.logo-word`, блик заголовка `.hero-shimmer`, декоративные круги в обложке и кнопка `.promo-cta`. Новые синие классы в тёмной теме сразу перекрашивать, иначе останутся синие пятна.
- Блок закрепления и поднятия на странице объявления помечен классом `manage-promo`: в светлой теме янтарный, в тёмной зелёный и чуть светлее обычных карточек, чтобы действие выделялось.
- Обложка на главной использует класс `hero-cover`, промо-блок в ленте `promo-card`, их градиенты тоже заданы переменными, поэтому смена палитры меняет и их. Цвета `hero-cover` для светлой темы заданы отдельно и не меняются.
- Утилита `.dark .bg-white` перекрашивает белые поверхности в тёмные. Белые кнопки на цветных карточках помечаем классом `promo-cta`, иначе они становятся тёмными и нечитаемыми.
- Полупрозрачные тона `bg-emerald-50/80`, `bg-brand-50/70`, `bg-amber-50/70` не подхватываются автоматически, для них есть отдельные правила в `src/index.css`.

## Размеры шрифта

- Весь текст размечен произвольными классами `text-[Npx]`, единого масштаба нет. Один раз весь набор увеличен на 2px (10.5 → 12.5, 11 → 13, 13.5 → 15.5 и так далее), новые размеры держим в этом же шаге.
- Исключения с плотной сеткой: подписи нижнего меню `src/components/BottomNav.tsx` остаются на 12px, счётчик на иконке 10px. Иначе «Квартиры» и «Войти» обрезаются на 390px.
- Любое увеличение текста проверяем на горизонтальную прокрутку: `document.documentElement.scrollWidth` должен совпадать с шириной окна на 360, 390, 430, 500, 640 и 1440.
- Узкие места, где текст распирает блок: поле поиска в обложке (`w-0 min-w-0 flex-1` у `input`), ряд «Рядом / Карта / сортировка» в `src/pages/FeedPage.tsx` (группа без `shrink-0`, подпись в `truncate`), шапка `src/components/Header.tsx` (название сайта скрыто до 480px, подпись «Подать» до 640px).

## Лента: строки объявлений и разделы слева

- `src/pages/FeedPage.tsx` на десктопе (`lg`) раскладывается сеткой `248px + лента`. Слева `src/components/FeedSections.tsx`: разделы со счётчиками из `fetchListingCounts()` и фиолетовая карточка «Есть что предложить городу?». На телефоне вместо панели едет ряд чипов, промо-карточка скрыта.
- Объявления в ленте рисует `src/components/EntryRow.tsx` (строка: фото, метки, заголовок, плашки, автор, цена, сердечко, стрелка). Сетку карточек `EntryCard` в ленте не используем, но она осталась для других мест.
- Рекламные карточки `AdFeedCard` вставляются в колонку через обёртку `max-w-[520px]`, иначе баннер растягивается на всю ширину.
- Акции в строке показывают процент из заголовка (`−15%`), иначе слово «Акция». Юнит цены у услуг не дублируется плашкой: он уже стоит рядом с ценой.
- Верхний блок (обложка, счётчики, бегущая строка) вынесен в `src/components/HomeHero.tsx` и сам грузит данные: `fetchSiteStats`, `fetchLatestEntries(18)`, `fetchListingCounts`, превью объявления (`sale`, затем `rent_long`, затем `rent_daily`) и мастера. `Home.tsx` только вставляет `<HomeHero />`.
- Лента в строках теперь включена по умолчанию (`VITE_FEED_LAYOUT !== 'cards'`). Старый вид карточек остаётся только для сравнения при `VITE_FEED_LAYOUT=cards`.
- На главной вместо плиток «Выберите раздел» показывается `src/components/LatestFeed.tsx`: меню разделов слева и лента `fetchLatestEntries(city, 40)` то есть последние объявления всех разделов.
- В меню разделов есть отдельная рубрика «Вакансии» (`/services/vacancies`, ключ счётчика `jobs`). Счётчик «Все» в `fetchListingCounts` включает вакансии, ссылка «Все» ведёт на главную.
- В строке объявления вакансия подписана «Вакансии», а не категорией услуги.
- Логотипы площадок в фото: Onliner отдаёт картинку 32×32 (`imgproxy.onliner.by/.../w:32/h:32/...`, ассеты `directus.onliner.by/assets`) первым элементом `photos`. Её отсекают `isJunkPhoto`/`realPhotos` в `src/lib/utils.ts` (карточки, строки, галерея, обложка главной), `firstPhoto` в `scripts/seo.mjs` (og:image) и `JUNK_PHOTO_MARKERS` в `scripts/autoparser.py`. Старые записи в базе по-прежнему содержат логотип в `photos`, поэтому фильтр нужен на чтении.
- Новый вид объявления: `src/components/DetailWide.tsx`, подключён в `src/pages/ListingPage.tsx` для всех. Старый `DetailSheet.tsx` с узким видом удалён. Две колонки: слева галерея с миниатюрами, справа город и время, заголовок, крупная цена, плитки характеристик, описание, чипы «Что включено» (ищутся по тексту описания), карточка продавца, кнопки связи, админ-блоки, отзывы, «Похожие рядом», предупреждение, «Важно знать», безопасная сделка, жалоба и «Поделиться».

## Android-приложение (Capacitor)

- Проект обёрнут в Capacitor 6: `capacitor.config.ts`, папка `android/`. ID приложения `by.avizo.app`, название «Avizo BY».
- В приложении открывается живой сайт: `server.url = https://avizo.by`. Правки сайта приезжают сами, APK пересобирать не нужно. Локальная папка `dist` нужна только для офлайн-экрана `public/offline.html` (`server.errorPath`).
- `src/lib/native.ts`: внешние ссылки, звонки, `t.me` уходят в системные приложения (Capacitor перехватывает переход), кнопка «Назад» возвращает по истории и закрывает приложение только с главной, статус-бар красится в `#0044ff`.
- `src/components/OfflineBanner.tsx` показывает плашку «Нет подключения к интернету» с кнопкой «Повторить», когда сеть пропала при открытом приложении.
- Иконки и заставки Android генерируются из `public/icons/icon-512.png` скриптом `scripts/android-assets.mjs` (`npm run android:assets`).
- Сборка APK: `npm run build && npx cap sync android && cd android && ./gradlew assembleRelease`. Нужны JDK 17 и Android SDK 34 (`platforms;android-34`, `build-tools;34.0.0`), путь к SDK в `android/local.properties`.
- Подпись: `android/app/avizo-release.keystore`, пароли в `android/keystore.properties`, отпечаток и пароли в `ANDROID_SIGNING_INFO.txt`. Все три файла в `.gitignore`, в публичный репозиторий не попадают. Готовые файлы кладём в `release/`.
- `manifest.json` рядом с `manifest.webmanifest` создаёт `scripts/postbuild.mjs`: магазины приложений ищут именно `manifest.json`.
- Готовый APK для скачивания лежит в `public/downloads/avizo-by-v1.0.apk` (ссылка `/downloads/avizo-by-v1.0.apk`), кнопки «Android» и «Huawei» в футере (`src/components/SiteFooter.tsx`, блок «Приложение»). При новой версии файл заменяем и обновляем `APK_FILE`/`APK_SIZE`.
- Вход через Google, Яндекс и Telegram в приложении идёт через системный браузер: `src/lib/nativeAuth.ts` открывает страницу-мост `/?native_auth=<провайдер>`, там OAuth проходит на сайте, а сессия возвращается в приложение по схеме `by.avizo.app://auth-callback` (`<intent-filter>` в `AndroidManifest.xml`, `launchMode="singleTask"`). Обработчик возврата: `App.addListener('appUrlOpen')` → `setSession`.
- Флаг `avizo:native-auth` в localStorage переживает редиректы провайдеров: если Supabase срежет параметры адреса, страница всё равно поймёт, что вход начат из приложения.
- `yandex-auth` разрешает возврат на схему приложения (`APP_SCHEME_REDIRECTS`). После правки функцию нужно задеплоить в Supabase.
- Перед `npx cap sync android` папку `dist/downloads` удаляем (скрипт `npm run android:sync`): иначе APK попадает внутрь APK и тот растёт вдвое.
- Полоса статуса Android повторяет цвет шапки: берём `--app-bar-color` из темы (`#dbe9ff` светлая, `#121f18` тёмная) и обновляем при смене класса `dark` через MutationObserver.
- Вход через Telegram из приложения идёт без виджета: мост `/?native_auth=telegram` сразу ведёт на `https://oauth.telegram.org/auth?bot_id=<VITE_TELEGRAM_BOT_ID>&origin=<домен>&return_to=/?native_auth=done&provider=telegram`. Виджет нельзя - он открывает всплывающее окно, а в браузере Android (Custom Tabs) окна не открываются. Ответ Telegram приходит в `#tgAuthResult` (base64 JSON), мост меняет его в `telegram-auth` → `token_hash` → `verifyOtp`.
- Версия приложения 1.3 (versionCode 4). Сборка: `export JAVA_HOME=$HOME/tools/jdk-17.0.21.1+2; export ANDROID_HOME=$HOME/android-sdk; npx cap sync android && cd android && ./gradlew assembleRelease bundleRelease`. JDK и Android SDK в этой среде живут в `$HOME/tools` и `$HOME/android-sdk` (после перезапуска среды их нужно ставить заново: Temurin 17 + cmdline-tools).
- Админ-действия (закреп, поднятие, архив, удаление) пишут прямо в таблицу под RLS: если у сессии нет `verified_at` в `admin_sessions`, PostgREST возвращает 204/пустой список без ошибки. Поэтому все такие апдейты делаются с `.select('id')` и при нуле строк бросают понятную ошибку, а `DetailWide` заранее спрашивает `adminGuardStatus()` и показывает «Вход в админку не подтверждён» со ссылкой на /admin.
- Баннеры рекламы переиспользуют таблицу `ads` без изменения схемы: `ad_type='story'` + `target_tab` как место (`home` - над лентой, `deals` - левая колонка). `BANNER_SLOTS`/`bannerSlotOf` в `src/lib/queries.ts`, показ - `src/components/AdBanner.tsx`, поэтому `fetchStories` фильтрует `target_tab='all'`, чтобы баннеры не попадали в сторис.
- HTML-баннеры хранят код в `ads.description` с префиксом `html:`, читаются через `bannerHtmlOf`; `AdBanner` вставляет их вручную (innerHTML + пересоздание `<script>`, иначе теги не выполняются).
- Имя автора в карточке объявления берётся из RPC `seller_public_profile` через `useSellerName` (`src/lib/sellers.ts`, кеш в памяти) и ведёт на `/seller/:owner_id`. Прямое чтение таблицы `profiles` под anon-ключом возвращает пусто (RLS).
- `src/lib/native.ts` считает «своими» ссылки текущего хоста (а не только avizo.by): иначе на localhost и превью-домене внутренние ссылки открывались в новой вкладке.

- Ссылка на профиль продавца читаемая: `/seller/<slug>` (например `dmitriy-kovalev`). Индекс `public/sellers.json` (`{byId, bySlug}`) собирает `scripts/seller-slugs.mjs` как `prebuild`; продавца, которого ещё нет в индексе, ссылка ведёт по uuid - этот вариант тоже работает.
- Главная (`src/components/LatestFeed.tsx`) показывает `site_settings.home_limit` карточек (3-24), дальше кнопка «Показать ещё» шагом 9. При смене города счётчик сбрасывается.
- В текстах сайта используем обычный дефис `-`, длинные тире `—` и `–` не ставим (в том числе в комментариях, письмах и уведомлениях). Тексты объявлений в базе тоже чистятся от тире.
- Тексты страниц городов: `src/data/cityGuides.ts` - по городу массив абзацев про районы и транспорт (только для 16 городов с объявлениями 20+). Числа и цены в тексте не дублируются, они берутся из `city_stats` в `CitySummary`. Блок «Как снять без посредников» - общий `RENT_TIPS`.
- Старые адреса объявлений без слага (`/listing/<kind>/<id>/`) - отдельные страницы-заглушки с canonical, meta refresh и `noindex, follow`: дублей в выдаче не создают, ссылки не ломают.
- Города, где объявления были, но сейчас не проходят фильтр по контактам, получают страницу-заглушку «пока нет объявлений» + `noindex` (иначе старые адреса из Яндекса отдают 404).
- `robots.txt` собирается в `generateSitemap`: закрыты /admin, /profile, /edit, /auth (но не /new), добавлен `Clean-param` для utm/yclid/gclid/fbclid.
- GitHub Pages отдаёт 404.html с кодом 404 на неизвестный адрес, поэтому у каждого экрана приложения (/new, /profile, /profile/bookmarks, /profile/messages) есть пререндеренная заглушка (`prerenderAppRoutes`) - иначе Google видит битые ссылки. Кабинет закрыт `noindex, follow`, /new индексируется.
- Внутренние ссылки должны заканчиваться слэшем, как canonical: `normalizeInternalLinks` в postbuild правит все `href` в готовых страницах, иначе GitHub Pages отвечает 301.
- Тот же слэш нужен и в SPA: `Link to`/`navigate()` строим со слэшем на конце (`/city/lida/`, `/services/vacancies/`), иначе Google находит адреса без слэша и получает 301 на каждом переходе.
- Заголовок и `<title>` городской страницы квартир держим под запрос «снять квартиру в <городе>» (`CITY_SECTIONS` в `scripts/seo.mjs` и `cityRentTitle` в `FeedPage.tsx`). Город в `<title>` берём из адреса, а не из localStorage: на `/apartments/` и других общенациональных разделах город не подставляется.
- `/terms/` - страница для подтверждения региональности в Яндексе: в п. 1.3 прямо указано, что площадка работает в Минске и всех областях Беларуси, а цены указаны в BYN. Не удалять этот пункт.
- Ссылки на города строим только для тех, у кого реально создана страница (`cityPageSlugs`), иначе 404 на «города рядом» и в хабе /cities.
- Места баннеров в `ads.target_tab`: `home` - над лентой, `feed` - между объявлениями (после 3-й строки), `footer` - под лентой, `deals` - левая колонка. Карта в `BANNER_SLOTS`.
- `AdBanner`: код сети монтируется в блок целиком, все `<script>` пересоздаются на своём месте (иначе виджеты вроде Travelpayouts рисуют баннер в `<head>` и он не виден). Признак показа - любой непустой элемент (iframe или элемент с высотой), не только img.
- `useSiteSettings`: кэш в localStorage показывается сразу, но настройки перечитываются при каждой загрузке - иначе правки из админки не видны посетителям со старым кэшем.
- Если в выбранном городе объявлений меньше `home_limit`, лента добирается из «Вся Беларусь», над списком появляется пояснение «В городе X пока N объявлений».
- Баннерные сети (Mondiad и подобные) сканируют странице один раз при загрузке: их скрипт нельзя держать в `index.html`, иначе блок ещё не существует и показа не будет. Скрипт подключается вместе с блоком в `AdBanner`/`mountAdHtml`.
- `DOMParser` кладёт `<script>` без текста перед ним в `head`: в `mountAdHtml` монтируем и узлы из head (кроме meta/title/base), иначе код «из одного скрипта» терялся.
- Многие сети отвечают 204 (нет рекламы) или 404 (неверная ссылка зоны) - проверять ответ сети: `klmmnd.com/v1/<zone>` (Mondiad), `<domain>/<zone-path>` (massivesalad).
- Push-уведомления: подписки лежат в `push_subscriptions` (уникальность `user_id + endpoint`, чтобы два аккаунта в одном браузере не конфликтовали), флаги в `profiles.push_*`, журнал отправок в `push_log`. Отправляет `supabase/functions/push-send` (web-push + VAPID, секреты `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_CRON_SECRET`), вызывается из pg_cron каждые 10 минут с заголовком `x-push-secret`. Публичный ключ хранится в `site_settings.vapid_public_key`, клиент - `src/lib/push.ts`, интерфейс - `PushSettingsCard` в кабинете. `pushManager.subscribe` может зависнуть (нет сервиса push в браузере), поэтому вызов обёрнут в таймаут 20 секунд.
- Метро: справочник в `metro_stations`, ближайшую станцию и минуты пешком считает триггер `apartments_metro` (`set_apartment_metro`) при записи `lat/lng/city`, поля `apartments.metro_station` и `metro_minutes`. Фильтры - `metro` и `metroWalk` в `FeedFilters` (серверный отбор по этим колонкам), список станций для интерфейса - `src/data/metro.ts` (метро только для Минска, `hasMetro`). Внутри plpgsql нельзя в `order by` использовать имя переменной (например `distance`) - оно перекрывает псевдоним и сортировка молча ломается, поэтому псевдоним `d`, переменная `v_dist`.
- Подсказки поиска: `src/components/SearchBar.tsx` показывает недавние запросы (`src/lib/searchHistory.ts`, localStorage) и популярные фразы. Фразы подбираем по тому, что реально встречается в текстах объявлений (посуточно, мебель, собственник, у метро) - город к фразе не приписываем, иначе поиск по подстроке даёт ноль.
- Edge-функции, которые зовёт браузер (например `push-send` из кабинета), обязаны отвечать на OPTIONS и добавлять CORS-заголовки: без этого supabase-js показывает «Failed to send a request to the Edge Function». Проверка: `curl -i -X OPTIONS .../functions/v1/<slug>` должен отдать 204 с `access-control-allow-origin`.

## Быстрые фильтры и push о сообщениях

- Чипы «За сутки», «У метро», «Собственник» - в шапке ленты (`QuickFilter` в `FeedPage.tsx`) и в шторке фильтров (`FiltersSheet.tsx`). Поля `freshOnly`, `ownerOnly`, `nearMetro` в `FeedFilters`, в URL - `fresh=1`, `owner=1`, `metroNear=1`.
- Push о новом сообщении уходит сразу: `sendMessage` вызывает `push-send` с `{messageId}`, функция проверяет, что вызывает автор сообщения, и отправляет уведомление получателю (флаг `profiles.push_messages`, журнал `push_log`). Рассылка по крону раз в 10 минут осталась как страховка и не дублирует отправленное.
- Жалобы, защита от накрутки: каждая жалоба получает вес (`public.report_weight`): подтверждённый телефон или аккаунт старше недели - 1, от суток до недели - 0,5, свежий или без подтверждённой почты - 0. Вес пишется в `reports.weight` триггером `reports_before_insert`, он же держит лимит 5 жалоб в сутки с одного аккаунта.
- Жалобы, автоскрытие: `reports_auto_hide` (SECURITY DEFINER) суммирует веса жалоб со статусом `new`, созданных после последнего решения модератора, и при сумме >= 3 ставит объявлению `is_active = false` и `reports_hidden_at = now()`.
- Жалобы, возврат: `reports_on_review` при переводе жалобы из `new` ставит `reviewed_at` (счёт весов начинается заново), а при отклонении всех жалоб возвращает объявление. Плюс cron `restore-reports-hidden` каждые 15 минут вызывает `public.restore_reports_hidden()` и возвращает объявления, скрытые по жалобам более 24 часов назад без решения модератора.

- Жалобы как обращения: таблица `report_messages` (переписка модератора и заявителя, `by_admin`, `image_path`), статусы `new`, `in_progress`, `resolved`, `rejected`. Скриншоты - приватный бакет `reports` (путь `<uid>/...`), ссылки выдаются через `createSignedUrl`.
- Уведомления: таблица `notifications` + триггеры `reports_notify_new` (всем админам), `report_messages_notify` (ответ админа - заявителю, ответ заявителя - админам), `reports_notify_status` (смена статуса). В шапке колокольчик `NotificationsBell` с бейджем, ссылка ведёт на `/reports/<id>`.
- Админка жалоб: фильтры «Новые / Ждут доказательств / Все», массовые «Скрыть объявления» и «Отклонить», кнопка «Запросить доказательства» (статус `in_progress` + автосообщение), переход в обращение. Страница обращения `/reports/:id` доступна заявителю и админу. Свои обращения - `/profile/reports`.
- Админ-права в БД зависят от `admin_sessions`: `is_admin()` требует запись с текущим `session_id`. В тестах через REST её нужно создавать вручную, иначе админские политики не сработают.- RLS `reports`: вставка своей жалобы (`insert own`), правка своей жалобы (`update own`, только пока `status = 'new'`), чтение своих (`read own`) и полный доступ админа. Политика UPDATE обязательна: клиент пишет через `upsert`, а `ON CONFLICT DO UPDATE` без неё падает с `new row violates row-level security policy`.

- Безопасность жалоб: `push_report_notification` и `report_weight` без grant для anon/authenticated (только триггеры); `protect_profile` фиксирует `is_admin`, `email`, `phone`, `blocked_at`, `blocked_reason` для не-админов; `reports_protect_update` не даёт заявителю менять `weight`, `item_id`, `admin_note`, `reviewed_at`, `status`; `report_messages_limit` режет больше 30 сообщений за 10 минут; бакет `reports` приватный, скриншоты видят только автор и админ; у всех внешних ссылок `rel="noopener noreferrer"`.
- Уведомления по обращениям не плодятся: `push_report_notification` обновляет существующее непрочитанное уведомление того же пользователя, обращения и вида (поле `amount` считает, сколько сообщений скопилось, время обновляется - строка прыгает наверх), а бейдж `countUnreadNotifications` суммирует `amount`, поэтому каждая переписка видна админу, новое создаётся только после прочтения. Список жалоб в админке поднимает наверх обращения, где последнее слово за пользователем (`fetchReports` сортирует по `last_reply_by_admin`).
- Закрытое обращение не блокирует переписку: сообщение заявителя в `audience='all'` при статусе `resolved`/`rejected` возвращает обращение в `new` (триггер `report_messages_notify`, GUC `avizo.reopen_from_message` глушит лишние уведомления), админ может вернуть вручную кнопкой «Вернуть в работу».
- Разбор спора в `ReportCasePage`: админ видит две ветки рядом (заявитель / автор объявления), может ответить одной стороне, обеим сразу (`audience = 'both'` шлёт два сообщения) и переслать сообщение второй стороне (`Переслано от заявителя:`), не раскрывая стороны друг другу.
- Страница обращения одна на все роли: `/reports/<id>` (`ReportCasePage`), админу дополнительно показываются история пользователей, шаблоны, решения, блокировка и хлебные крошки в список жалоб. Отдельный список жалоб - вкладка в `/admin?tab=reports`, ссылка на него есть в подвале выпадающего колокольчика.
- Уведомления приходят в реальном времени: таблица `notifications` добавлена в публикацию `supabase_realtime`, клиент `useNotifications` подписан на INSERT/UPDATE по `user_id` плюс опрос раз в 20 секунд. В шапке `NotificationsBell` показывает счётчик в стиле избранного и сообщений; всплывающих карточек по жалобам нет намеренно - админ открывает обращение из списка колокольчика.
- Повторная отправка жалобы (upsert со `status='new'`) снова уведомляет админов: триггер `reports_notify_reopen`.
- Две ветки переписки в обращении: `report_messages.audience` = `all` (заявитель и админ) или `owner` (автор объявления и админ). RLS опирается на `is_report_reporter(uuid)` и `is_report_owner(uuid)` - обычный `exists` по `reports` не работает, у автора нет SELECT на `reports`. Шапка обращения для трёх ролей - RPC `report_case_header(uuid)`: у автора `comment` = null.
- Автор объявления получает уведомление `listing_hidden` при автоскрытии (`reports_auto_hide`) и при статусе `resolved` (`reports_notify_status`), ссылка ведёт в `/reports/<id>`, где он пишет возражение в ветку `owner`. Ответ админа в ветку `owner` уходит только автору, ответ автора - админам.
- Шаблоны ответов: таблица `report_templates` (только админ), кнопки в обращении (нажатие подставляет текст в поле, иконка копирует в буфер через `copyText` из `lib/clipboard.ts`) и редактор `ReportTemplatesEditor` в админке с кнопкой «Копировать».
- История по пользователю: RPC `report_subject_stats(uuid)` отдаёт автора объявления и заявителя со счётчиками жалоб, подтверждений и отклонений, только админу.
- Автоблокировка: при третьей подтверждённой жалобе на владельца `reports_notify_status` ставит `profiles.blocked_at`, скрывает все его объявления и уведомляет его и админов. `guard_blocked_owner` (BEFORE INSERT на трёх таблицах) запрещает новые объявления, `unblock_user(uuid)` снимает блокировку. В интерфейсе: баннер в профиле и заглушка в `ListingEditor`.
- Админка жалоб: фильтры «Новые / Ждут доказательств / Решённые / Все», после решения карточка сразу уходит из списка, кнопка «Обновить». Решённые жалобы удаляются массово: кнопка «Удалить» в панели выбора (только для решённых) и «Удалить все решённые» в фильтре «Решённые»; `deleteReport` чистит запись, сообщения и уведомления уходят каскадом по FK.
- Звук: `src/lib/notify.ts` играет `public/sounds/notification.mp3` (файл пользователя), резерв - короткий WebAudio-тон, если браузер ещё не разрешил звук; троттлинг 1.2 с; звук включается настройкой `notify_sound_enabled` и звучит в чатах и при новых жалобах/ответах.
- Скриншоты жалоб в бакете `reports` читают стороны спора: policy вызывает `can_read_report_evidence(name)` (SECURITY DEFINER), иначе подзапрос к `reports` режется RLS и владелец объявления не видит вложение.
- Автор объявления видит текст жалобы и её причину в шапке обращения (`report_case_header` отдаёт `comment` всем участникам, `admin_note` только админу).
- Картинку в обращении можно прикрепить файлом (`image_path`, бакет `reports`) или ссылкой (`image_url`, только http/https, до 500 символов, проверка в CHECK и в клиенте); рендер ссылки с `referrerPolicy=no-referrer`, битая ссылка показывает «Картинка не открылась».

## Backlog

Product ideas agreed with the owner live in `docs/BACKLOG.md`. Check it before starting new
promotion/feed work; add entries there instead of keeping them in chat.

## Dependencies

- `overrides` pin `tar` 8.x and `rimraf` 6.x, which keeps the Capacitor CLI tree free of
  known tar/minimatch advisories (`npm audit` must stay at 0). `tar` 8 needs Node >= 22
  locally for android work; the Pages build itself does not touch it and runs on Node 20.
- Do not bump `@capacitor/cli` to 9.x casually: Capacitor 9 requires AGP 8.7+/SDK 35 and the
  android project here is on AGP 8.2.1/SDK 34.
