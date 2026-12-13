-- NomadPay database. Run once in the Supabase SQL editor.
-- Only the Edge Function (service-role key) reads or writes these tables, so RLS is enabled with no public policies.

-- Synced records, private per signed-in user. Ids are unique per user (demo seeds reuse the same ids).
create table if not exists public.nomadpay_records (
  user_id     uuid,
  id          text not null,
  kind        text not null check (kind in ('trip', 'destination', 'expense', 'settlement')),
  data        jsonb not null,
  updated_at  bigint not null,
  deleted     boolean not null default false,
  server_ts   bigint not null
);

create unique index if not exists nomadpay_records_user_id_id_key on public.nomadpay_records (user_id, id);
create index if not exists nomadpay_records_user_ts on public.nomadpay_records (user_id, server_ts);
create index if not exists nomadpay_records_kind_idx on public.nomadpay_records (kind) where not deleted;

alter table public.nomadpay_records enable row level security;

-- Personal keys for iOS Shortcuts (Apple Pay automation, Lock Screen quick add), one per user.
create table if not exists public.nomadpay_tokens (
  token       text primary key,
  user_id     uuid not null unique,
  email       text,
  created_at  timestamptz not null default now()
);

alter table public.nomadpay_tokens enable row level security;

grant all on public.nomadpay_records, public.nomadpay_tokens to service_role;
