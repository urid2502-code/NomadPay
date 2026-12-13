# NomadPay — Travel Budget & Expenses

Offline-first, mobile-first PWA for multi-country backpacking trips ("הטיול הגדול").
It covers TravelSpend's free and Pro features, plus Apple Pay automation.

**Live app:** https://urid2502-code.github.io/NomadPay/

![NomadPay mark](public/icon.svg)

**Stack:** Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS 4 · Framer Motion · Recharts · Leaflet · Lucide.
**Hosting:** GitHub Pages (front end) + a Supabase Edge Function (`nomadpay`) backed by Supabase tables, with Google sign-in (Supabase Auth).
**Data:** IndexedDB on the device, with an outbox sync queue to the signed-in user's private trip in Supabase.

## Quick start

```powershell
npm install
npm run dev          # http://localhost:3000 (seeded East Asia trip loads automatically)
npm test             # unit tests (parsers, budgets, splits, webhook mapping, i18n coverage)
npm run build        # static export into out/
npm run preview      # serve out/ locally
```

The app talks to the hosted Edge Function even in development. Sign in with Google under **Settings → Account** to sync.

## Open it on your iPhone

1. Open https://urid2502-code.github.io/NomadPay/ in Safari and tap **Share → Add to Home Screen**.
2. Open the installed app → **Settings → Continue with Google** and sign in with the same Google account as on your computer.

## Features

| Area | What's included |
| --- | --- |
| Trip structure | A master trip (dates, total budget, home currency ₪/$) with any number of destination legs. Each leg has a flag, flag-derived colors, dates, local currency, and a budget set as a fixed total or daily target (entered in local currency, e.g. ฿50,000). |
| Quick add | **+** FAB → bottom sheet with a tactile keypad and `+ − × ÷` calculator. Live conversion to the home currency, one-tap pills for 12 categories plus custom ones, and 5 payment methods. Destination and currency are picked automatically from the date. |
| Pro options | Exclude from daily average · spread over multiple days · split equally/exact/% · tags · notes · compressed receipt photo · location pin (search, map or GPS) · manual exchange rate. |
| Budgets | Total trip and destination views with a countries carousel. A pace arc shows "Under budget by ₪12/day" / "On track" / "Warning: +₪8/day", plus today's allowance, runway, and projected end balance per country. Shared expenses count only **your share**. |
| Apple Pay | iOS Shortcuts *Transaction* automation → Edge Function. Matches the destination by timestamp, converts with live FX, categorizes by merchant keyword and adds an Apple Pay badge. Retries are de-duplicated; the open app picks new expenses up within seconds. |
| Lock Screen | A Shortcut on the iOS 18 Lock Screen (or Control Center / Action Button / Back Tap) asks for amount, category and payment method and logs the expense without opening the app. |
| Account | Sign in with Google; every account has its own private trip. Signed out, everything stays on the device. |
| Smart import | Paste a card/bank SMS (Hebrew or English) or drop an Apple Wallet screenshot or receipt. OCR runs on the device with Tesseract.js. |
| Peers | Invite friends with a link (WhatsApp share): they sign in with Google, optionally claim an existing name, and see only the shared expenses that involve them plus their balance with each person; they can add shared expenses and settle up. Splitwise-style "who owes whom" with one-tap **Settle up** (with undo). |
| Stats | Category donut and ranked list, spend by destination, daily burn timeline vs. target, cash vs. card with an ATM planner, top tags, and a Leaflet expense map. |
| Offline | Service worker caches the app shell, map tiles and OCR assets. Every change is written to IndexedDB plus an outbox first, then synced when back online. |
| UX | Dark neon-teal theme (Auto/Light/Dark in Settings), Hebrew/English with full RTL (in Settings), tabular numbers, swipe to delete/edit, skeleton loaders, spring animations and haptics. |

## Apple Pay → NomadPay (iOS Shortcuts)

The full guide (with your URL and personal key) is in **Settings → iOS Shortcut setup guide**; the Lock Screen version is in **Settings → Lock Screen quick add**. Shortcuts can't sign in with Google, so each account gets a personal key that can only add expenses. In short:

1. Shortcuts → Automation → **+** → **Transaction** → pick your cards → *Run Immediately*.
2. Add **Get Contents of URL**: `https://<project-ref>.supabase.co/functions/v1/nomadpay/apple-pay`, Method `POST`, header `Authorization: Bearer <personal key>`.
3. JSON body: `amount` → *Amount*, `merchant` → *Merchant*, `card_name` → *Card or Pass*, `timestamp` → *Current Date (ISO 8601)*, `currency` optional. For manual quick adds also send `category` and `payment_method` (ids or labels such as `Food & Drink`, `Cash`).
4. Optional: *Get Dictionary Value* `message` → *Show Notification*.

```bash
curl -X POST https://<project-ref>.supabase.co/functions/v1/nomadpay/apple-pay \
  -H "Authorization: Bearer $NOMADPAY_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"amount":"฿185.00","merchant":"7-Eleven","card_name":"Revolut","timestamp":"2026-12-13T21:15"}'
```

## Deploying

### Backend (Supabase Edge Function)

1. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL editor.
2. Fill `.env.local` (see [`.env.example`](.env.example)).
3. Create a personal access token at supabase.com/dashboard/account/tokens and run:

```powershell
$env:SUPABASE_ACCESS_TOKEN = 'sbp_…'; npm run deploy:function
```

This bundles [`supabase/functions/nomadpay`](supabase/functions/nomadpay/index.ts), deploys it with JWT verification off (it validates sessions and personal keys itself) and sets its secrets.

### Google sign-in

1. Google Cloud Console → Credentials → OAuth client ID (Web application). Redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Supabase → Authentication → Providers → Google: paste the client ID and secret.
3. Supabase → Authentication → URL configuration: site URL `https://<user>.github.io/NomadPay/`, redirect URLs `https://<user>.github.io/NomadPay/**` and `http://localhost:3000/**`.

`NOMADPAY_OWNER_EMAIL` (optional) adopts data synced before accounts existed, and keeps the old `NOMADPAY_API_TOKEN` working as that user's personal key.

### Front end (GitHub Pages)

Pushing to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml): tests, static build with `NEXT_PUBLIC_BASE_PATH=/NomadPay`, and deployment to Pages.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**.

The npm scripts run Node with `--use-system-ca`, so they also work on networks that inspect HTTPS with a company certificate.

## API (Edge Function)

| Route | Purpose |
| --- | --- |
| `GET /me` | signed-in user + personal Shortcut key (Supabase session) |
| `POST /invite` · `GET /invite?code=` | create your group invite code · public preview for the join screen |
| `POST /join` | join a trip's group by invite code, optionally claiming an existing name (Supabase session) |
| `GET /groups` · `POST /groups/write` · `POST /groups/leave` | groups you joined: only shared expenses/settlements involving you; add/edit only those (Supabase session) |
| `POST /apple-pay` | iOS Shortcut target (personal key as Bearer / `X-Api-Token` / `?token=`) |
| `POST /sync` | push local changes (last-write-wins) + pull changes since a cursor (Supabase session) |
| `GET /sync` | status check (Supabase session) |
| `GET /rates` | daily USD-based exchange rates (public, cached) |

## Project layout

```
src/app/                    pages (/, /feed, /destinations, /stats, /settings)
src/components/             UI (expense sheet, keypad, gauges, charts, Shortcut guide, connect QR, …)
src/lib/                    domain logic: budgets, splits, parsers, currencies, flags, seed, i18n, config
src/lib/client/             IndexedDB, Zustand store + sync engine, Google sign-in, OCR
supabase/functions/nomadpay Edge Function backend
scripts/                    flag assets/palette generators, Edge Function deploy
_legacy-vite/               the earlier Vite prototype, kept for reference
```
