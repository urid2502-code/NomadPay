create extension if not exists pgcrypto;

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  start_date date not null,
  end_date date not null,
  home_currency char(3) not null check (home_currency in ('ILS', 'USD')),
  total_budget numeric(14, 2) not null default 0 check (total_budget >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  display_name text not null,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (trip_id, display_name)
);

create table public.destinations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  country text not null,
  flag text not null default '',
  start_date date not null,
  end_date date not null,
  local_currency char(3) not null,
  budget_amount numeric(14, 2) not null default 0 check (budget_amount >= 0),
  budget_mode text not null default 'fixed' check (budget_mode in ('fixed', 'daily')),
  color text not null default '#7bbda7',
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  destination_id uuid references public.destinations(id) on delete set null,
  description text not null,
  amount numeric(14, 4) not null check (amount > 0),
  currency char(3) not null,
  home_amount numeric(14, 4) not null check (home_amount >= 0),
  exchange_rate numeric(18, 8) not null check (exchange_rate > 0),
  category text not null,
  payment_method text not null,
  paid_by text not null,
  expense_date date not null,
  note text,
  tags text[] not null default '{}',
  excluded_from_budget boolean not null default false,
  spread_end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (spread_end_date is null or spread_end_date >= expense_date)
);

create table public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  participant_name text not null,
  split_mode text not null check (split_mode in ('equal', 'exact', 'percentage')),
  share_amount numeric(14, 4) not null check (share_amount >= 0),
  share_percentage numeric(7, 4) check (share_percentage is null or share_percentage between 0 and 100),
  created_at timestamptz not null default now(),
  unique (expense_id, participant_name)
);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  paid_by text not null,
  paid_to text not null,
  amount numeric(14, 4) not null check (amount > 0),
  settlement_date date not null,
  created_at timestamptz not null default now(),
  check (paid_by <> paid_to)
);

create table public.exchange_rates (
  rate_date date not null,
  base_currency char(3) not null,
  quote_currency char(3) not null,
  rate numeric(18, 8) not null check (rate > 0),
  source text not null default 'manual',
  updated_at timestamptz not null default now(),
  primary key (rate_date, base_currency, quote_currency),
  check (base_currency <> quote_currency)
);

create index destinations_trip_dates_idx on public.destinations (trip_id, start_date, end_date);
create index expenses_trip_date_idx on public.expenses (trip_id, expense_date desc);
create index expenses_destination_idx on public.expenses (destination_id, expense_date desc);
create index expense_splits_expense_idx on public.expense_splits (expense_id);

alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.destinations enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;
alter table public.exchange_rates enable row level security;

create policy "Owners manage their trips"
  on public.trips for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Trip owners manage members"
  on public.trip_members for all
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()));

create policy "Trip owners manage destinations"
  on public.destinations for all
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()));

create policy "Trip owners manage expenses"
  on public.expenses for all
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()));

create policy "Trip owners manage expense splits"
  on public.expense_splits for all
  using (exists (
    select 1 from public.expenses e
    join public.trips t on t.id = e.trip_id
    where e.id = expense_id and t.owner_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.expenses e
    join public.trips t on t.id = e.trip_id
    where e.id = expense_id and t.owner_id = auth.uid()
  ));

create policy "Trip owners manage settlements"
  on public.settlements for all
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()));

create policy "Exchange rates are readable by authenticated users"
  on public.exchange_rates for select
  using (auth.role() = 'authenticated');
