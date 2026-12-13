# NomadPay — Travel Budget & Expenses

Offline-first, mobile-first PWA for multi-country backpacking trips ("הטיול הגדול").
It covers TravelSpend's free and Pro features, plus Apple Pay automation.

![NomadPay mark](public/icon.svg)

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Framer Motion · Recharts · Leaflet · Lucide.
**Data:** IndexedDB on the device, with an outbox sync queue to a server store (Supabase or a local JSON file).

## Quick start

```powershell
npm install
npm run dev          # http://localhost:.000 (seeded East Asia trip loads automatically)
npm test             # unit tests (parsers, budgets, splits, webhook mapping, i18n coverage)
npm run build; npm start
```

In development, a sync/webhook token is generated automatically into `.data/secret.json` and handed to the app.
Sync and the Apple Pay guide therefore work out of the box.

## Features

| Area | What's included |
| --- | --- |
| Trip structure | A master trip (dates, total budget, home currency ₪/$) with any number of destination legs. Each leg has a flag, cover gradient, dates, local currency, and a budget set as a fixed total or daily target. The budget can be entered in local currency (e.g. ฿50,000). |
| Quick add | **+** FAB → bottom sheet with a tactile keypad and `+ − × ÷` calculator. It shows live conversion to the home currency, one-tap pills for 12 categories plus your custom ones, and 5 payment methods. Destination and currency are picked automatically from the date. |
| Pro options | Exclude from daily average · spread over multiple days · split equally/exact/% · tags · notes · compressed receipt photo · GPS pin · manual exchange rate. |
| Budgets | Toggle between total trip and destination views. A pace arc shows ("Under budget by ₪12/day" / "On track" / "Warning: +₪8/day"), with a day-progress marker. Also: today's allowance, runway, and projected end balance per country. Shared expenses count only **your share**. |
| Apple Pay | `POST /api/webhooks/apple-pay` for an iOS Shortcuts *Transaction* automation. It matches the destination by timestamp, converts with live FX, categorizes by merchant keyword and adds an Apple Pay badge. Retries are de-duplicated. New expenses arrive in the open app in real time (Server-Sent Events) with an in-app banner, plus a system notification when the app is in the background. |
| Smart import | Paste a card/bank SMS (Hebrew or English) or drop an Apple Wallet screenshot or receipt. OCR runs on the device with Tesseract.js, then amount, currency, merchant, date and card are extracted. |
| Peers | Companions, balances, Splitwise-style simplified "who owes whom", one-tap **Settle up** (with undo). |
| Stats | Category donut and ranked list, stacked spend by destination (total / daily average), daily burn timeline vs. target, cash vs. card with an ATM planner, top tags, and a Leaflet expense map. |
| Export | CSV (UTF-8 BOM, so Excel handles Hebrew), Excel `.xlsx`, and JSON backup/restore. |
| Offline | Service worker caches the app shell, map tiles and OCR assets. Every change is written to IndexedDB plus an outbox first, then synced when back online (with a Background Sync wake-up). Settings show storage usage and can request persistent storage. |
| UX | Teal brand palette (#0.1716 · #0.2F.0 · #0A7075 · #0C969C · #6BA.BE · #274D60). Follows the phone's light/dark mode automatically (override in Settings), a Hebrew/English toggle with full RTL, and tabular numbers. Also: swipe left to delete (with undo) / right to edit, skeleton loaders, spring animations and haptics. |

## Apple Pay → NomadPay (iOS Shortcuts)

The full illustrated guide is in **Settings → iOS Shortcut setup guide**. In short:

1. Shortcuts → Automation → **+** → **Transaction** → pick your cards → *Run Immediately*.
2. Add **Get Contents of URL**: `https://<your-domain>/api/webhooks/apple-pay`, Method `POST`, header `Authorization: Bearer <token>`.
.. JSON body: `amount` → *Amount*, `merchant` → *Merchant*, `card_name` → *Card or Pass*, `timestamp` → *Current Date (ISO 8601)*, `currency` optional.
4. Optional: *Get Dictionary Value* `message` → *Show Notification*.

```bash
curl -X POST https://<host>/api/webhooks/apple-pay \
  -H "Authorization: Bearer $NOMADPAY_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"amount":"฿185.00","merchant":"7-Eleven","card_name":"Revolut","timestamp":"2026-12-1.T21:15"}'
```

Your iPhone must be able to reach the server. Deploy it (e.g. Vercel + Supabase), or use `npm run dev:lan` behind an HTTPS tunnel.

## Deploying with Supabase

1. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL editor.
2. Set `NOMADPAY_API_TOKEN`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (see [`.env.example`](.env.example)).
3. Paste the same token in the app under **Settings → Cloud sync** on each device.

`SUPABASE_SERVICE_ROLE_KEY` accepts either the new secret key (`sb_secret_…`) or the legacy `service_role` JWT.
The npm scripts start Next.js with `node --use-system-ca`, so the server also works on networks that inspect HTTPS with a company certificate (Windows trusts it; Node normally doesn't).

Without Supabase, the server keeps records in `.data/store.json`. That fits a single long-running server only, not serverless hosting.

## API

| Route | Purpose |
| --- | --- |
| `POST /api/webhooks/apple-pay` | iOS Shortcut target (Bearer / `X-Api-Token` / `?token=`) |
| `POST /api/sync` | push local changes (last-write-wins) + pull changes since a cursor |
| `GET /api/stream?token=` | Server-Sent Events `change` notifications for real-time pulls |
| `GET /api/rates` | daily USD-based exchange rates (cached, with offline fallback) |
| `GET /api/auth/bootstrap` | dev only: returns the auto-generated token |

## Project layout

```
src/app/             pages (/, /feed, /destinations, /stats, /settings) + API routes
src/components/      UI (expense sheet, keypad, gauges, charts, Shortcut guide, …)
src/lib/             domain logic: budgets, splits, parsers, currencies, seed, i18n
src/lib/client/      IndexedDB, Zustand store + sync engine, export, OCR
src/lib/server/      auth, record store (Supabase / file), rates
_legacy-vite/        the earlier Vite prototype, kept for reference
```
