# Roam — travel budget

Roam is a mobile-first, installable travel budget app seeded with a multi-country backpacking trip. It runs locally without an account and stores trip data in IndexedDB (with a LocalStorage fallback), so logging and reviewing expenses works offline after the app has loaded once.

## Run locally

```powershell
npm install
npm run dev
```

Create a production build with `npm run build`, then serve `dist/` over HTTPS (or localhost) to install the PWA. The service worker caches the app shell and same-origin assets. Expense changes are saved locally; cloud authentication and cross-device sync are not configured until a Supabase project is connected.

## Included

- Trip and destination budgets, pacing, country timeline, sample India/Nepal/Thailand destinations, and sample transactions.
- Expense entry with arithmetic expressions, category, local currency, editable home-currency rate, payment method, date, notes, equal splits, and an exclude-from-budget option.
- Daily historical exchange-rate lookup where supported, with an IndexedDB/LocalStorage cache and an indicative offline fallback.
- Spending analytics, payment breakdown, shared-expense balances, and settlement recording.
- CSV export and JSON backup download.

## Supabase schema

`supabase/schema.sql` defines the relational tables and row-level security policies for trips, members, destinations, expenses, splits, and dated exchange rates. The app currently uses local device storage; configure Supabase URL/key and a sync/auth adapter before enabling account sign-in or cross-device synchronization.
