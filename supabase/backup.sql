-- NomadPay weekly backup email (supabase/functions/nomadpay-backup). Run once in the SQL editor (already applied).
-- pg_cron calls the function every day at 05:17 UTC (07:17/08:17 in Israel) with a random key that lives only in Vault:
-- Monday–Saturday it only saves a copy in Storage, on Sunday it also emails it.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.nomadpay_backup_log (
  id       bigint generated always as identity primary key,
  sent_at  timestamptz not null default now(),
  ok       boolean not null,
  info     text
);
alter table public.nomadpay_backup_log enable row level security;
grant all on public.nomadpay_backup_log to service_role;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'nomadpay_backup_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'nomadpay_backup_key', 'Lets pg_cron call the nomadpay-backup function');
  end if;
end $$;

create or replace function public.nomadpay_backup_key() returns text
language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'nomadpay_backup_key'
$$;
revoke all on function public.nomadpay_backup_key() from public, anon, authenticated;
grant execute on function public.nomadpay_backup_key() to service_role;

-- Every day a copy goes to Storage; on Sundays it is also emailed (same time, so only one job runs a day).
select cron.unschedule(j) from unnest(array['nomadpay-weekly-backup', 'nomadpay-daily-backup']) j where exists (select 1 from cron.job where jobname = j);
select cron.schedule(
  'nomadpay-daily-backup',
  '17 5 * * 1-6',
  $job$
  select net.http_post(
    url := 'https://vnufoudpevieaoctdpsr.supabase.co/functions/v1/nomadpay-backup',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-backup-key', public.nomadpay_backup_key()),
    body := '{"email": false}'::jsonb,
    timeout_milliseconds := 120000
  )
  $job$
);
select cron.schedule(
  'nomadpay-weekly-backup',
  '17 5 * * 0',
  $job$
  select net.http_post(
    url := 'https://vnufoudpevieaoctdpsr.supabase.co/functions/v1/nomadpay-backup',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-backup-key', public.nomadpay_backup_key()),
    body := '{"email": true}'::jsonb,
    timeout_milliseconds := 120000
  )
  $job$
);

-- Private bucket that keeps the encrypted weekly zips (the function keeps the newest 90). Service role only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nomadpay-backups', 'nomadpay-backups', false, 52428800, array['application/zip'])
on conflict (id) do nothing;
