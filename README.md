# NomadPay — Travel Budget & Expenses

Offline-first, mobile-first PWA for multi-country backpacking trips ("הטיול הגדול").
It covers TravelSpend's free and Pro features, plus Apple Pay automation.

**Live app:** https://urid2502-code.github.io/NomadPay/

![NomadPay mark](public/icon.svg)

**Stack:** Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS 4 · Framer Motion · Recharts · Leaflet · Lucide.
**Hosting:** GitHub Pages (front end) + a Supabase Edge Function (`nomadpay`) backed by a Supabase table.
**Data:** IndexedDB on the device, with an outbox sync queue to Supabase.

## Quick start

```powershell
npm install
npm run dev          # http://localhost:3000 (seeded East Asia trip loads automatically)
npm test             # unit tests (parsers, budgets, splits, webhook mapping, i18n coverage)
npm run build        # static export into out/
npm run preview      # serve out/ locally
```

The app talks to the hosted Edge Function even in development. Paste your token under **Settings → Cloud sync** to sync.

## Open it on your iPhone

1. On a device that is already connected, open **Settings → Open on your iPhone**.
2. Scan the QR code with the iPhone camera. Safari opens NomadPay with the sync token already applied (`#connect=<token>`).
3. In Safari: **Share → Add to Home Screen**. It now runs as a full-screen, offline-capable app.

## Features

| Area | What's included |
| --- | --- |
| Trip structure | A master trip (dates, total budget, home currency ₪/$) with any number of destination legs. Each leg has a flag, flag-derived colors, dates, local currency, and a budget set as a fixed total or daily target (entered in local currency, e.g. ฿50,000). |
| Quick add | **+** FAB → bottom sheet with a tactile keypad and `+ − × ÷` calculator. Live conversion to the home currency, one-tap pills for 12 categories plus custom ones, and 5 payment methods. Destination and currency are picked automatically from the date. |
| Pro options | Exclude from daily average · spread over multiple days · split equally/exact/% · tags · notes · compressed receipt photo · location pin (search, map or GPS) · manual exchange rate. |
| Budgets | Total trip and destination views with a countries carousel. A pace arc shows "Under budget by ₪12/day" / "On track" / "Warning: +₪8/day", plus today's allowance, runway, and projected end balance per country. Shared expenses count only **your share**. |
| Apple Pay | iOS Shortcuts *Transaction* automation → Edge Function. Matches the destination by timestamp, converts with live FX, categorizes by merchant keyword and adds an Apple Pay badge. Retries are de-duplicated; the open app picks new expenses up within seconds. |
| Smart import | Paste a card/bank SMS (Hebrew or English) or drop an Apple Wallet screenshot or receipt. OCR runs on the device with Tesseract.js. |
| Peers | Companions, balances, Splitwise-style simplified "who owes whom", one-tap **Settle up** (with undo). |
| Stats | Category donut and ranked list, spend by destination, daily burn timeline vs. target, cash vs. card with an ATM planner, top tags, and a Leaflet expense map. |
| Export | CSV (UTF-8 BOM, so Excel handles Hebrew), Excel `.xlsx`, and JSON backup/restore. |
| Offline | Service worker caches the app shell, map tiles and OCR assets. Every change is written to IndexedDB plus an outbox first, then synced when back online. |
| UX | Dark neon-teal theme (Auto/Light/Dark in Settings), Hebrew/English with full RTL (in Settings), tabular numbers, swipe to delete/edit, skeleton loaders, spring animations and haptics. |

## Apple Pay → NomadPay (iOS Shortcuts)

The full guide (with your URL and token) is in **Settings → iOS Shortcut setup guide**. In short:

1. Shortcuts → Automation → **+** → **Transaction** → pick your cards → *Run Immediately*.
2. Add **Get Contents of URL**: `https://<project-ref>.supabase.co/functions/v1/nomadpay/apple-pay`, Method `POST`, header `Authorization: Bearer <token>`.
3. JSON body: `amount` → *Amount*, `merchant` → *Merchant*, `card_name` → *Card or Pass*, `timestamp` → *Current Date (ISO 8601)*, `currency` optional.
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

This bundles [`supabase/functions/nomadpay`](supabase/functions/nomadpay/index.ts), deploys it with JWT verification off (it checks its own Bearer token) and sets its secrets.

### Front end (GitHub Pages)

Pushing to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml): tests, static build with `NEXT_PUBLIC_BASE_PATH=/NomadPay`, and deployment to Pages.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**.

The npm scripts run Node with `--use-system-ca`, so they also work on networks that inspect HTTPS with a company certificate.

## API (Edge Function)

| Route | Purpose |
| --- | --- |
| `POST /apple-pay` | iOS Shortcut target (Bearer / `X-Api-Token` / `?token=`) |
| `POST /sync` | push local changes (last-write-wins) + pull changes since a cursor |
| `GET /sync` | status check (Bearer) |
| `GET /rates` | daily USD-based exchange rates (public, cached) |

## Project layout

```
src/app/                    pages (/, /feed, /destinations, /stats, /settings)
src/components/             UI (expense sheet, keypad, gauges, charts, Shortcut guide, connect QR, …)
src/lib/                    domain logic: budgets, splits, parsers, currencies, flags, seed, i18n, config
src/lib/client/             IndexedDB, Zustand store + sync engine, export, OCR
supabase/functions/nomadpay Edge Function backend
scripts/                    flag assets/palette generators, Edge Function deploy
_legacy-vite/               the earlier Vite prototype, kept for reference
```
