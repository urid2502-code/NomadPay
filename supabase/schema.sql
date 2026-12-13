-- NomadPay sync store. Run once in the Supabase SQL editor.
-- The Next.js server talks to this table with the service-role key only (never shipped to the browser),
-- so RLS is enabled with no public policies.

create table if not exists public.nomadpay_records (
  id          text primary key,
  kind        text not null check (kind in ('trip', 'destination', 'expense', 'settlement')),
  data        jsonb not null,
  updated_at  bigint not null,
  deleted     boolean not null default false,
  server_ts   bigint not null
);

create index if not exists nomadpay_records_server_ts_idx on public.nomadpay_records (server_ts);
create index if not exists nomadpay_records_kind_idx on public.nomadpay_records (kind) where not deleted;

alter table public.nomadpay_records enable row level security;
