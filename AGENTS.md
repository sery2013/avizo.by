# AGENTS.md

## Project

CityPulse BY — mobile-first PWA (Vite + React + TypeScript + Tailwind) for housing, tradesmen,
services and local deals in Belarusian cities. Static build (`dist/`) deployed to GitHub Pages;
Supabase is the only backend and is called directly from the browser.

## Commands

- `npm run dev` — Vite dev server (default port 5173).
- `npm run build` — `tsc --noEmit && vite build && node scripts/postbuild.mjs`.
- `npm run preview` — serve the built `dist/`.
- `npm run typecheck` — types only.
- `npm run icons` — regenerate PNG icons from `public/icons/icon.svg` via sharp.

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
  case with rule-based fallbacks and an override map — add an override for irregular names.
- Desktop layout: `.app-frame` widens at `sm/md/lg/xl`; the feed grid is 1 → 2 (`sm`) → 3 (`xl`)
  columns, the header shows inline nav at `lg` and `BottomNav` is `lg:hidden`. Keep the mobile
  widths untouched when changing layout.
- Deep links rely on `dist/404.html` (copy of `index.html`) and `BrowserRouter` `basename`
  derived from `import.meta.env.BASE_URL` — keep both when touching routing.

## Verification

`npm run build` must pass. Browser QA can be done against a mock Supabase (`/rest/v1/*` REST
shapes) by pointing `VITE_SUPABASE_URL` at it; the schema file documents real column types.

## Production

- Live site: https://sery2013.github.io/citypulse-by/ (GitHub Pages, `build_type: workflow`).
- Supabase project ref `mmwkrcmhedslwaefdkmc` (region `eu-west-1`); schema applied from
  `supabase_schema.sql`.
- Repo secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ADMIN_EMAIL`.
  `deploy.yml` computes `VITE_BASE` and publishes `dist/` on every push to `main`.
- Pushing `.github/workflows/*` needs a token with the `workflow` scope; plain `repo` scope fails.
- OAuth buttons in `AuthSheet` are gated by `GET /auth/v1/settings` (`getEnabledAuthProviders`),
  so enabling Google/Yandex in the Supabase dashboard is enough — no rebuild or env change.
- `mailer_autoconfirm` is on (email confirmation off) for testing; turn it back on with SMTP
  before real signups.
