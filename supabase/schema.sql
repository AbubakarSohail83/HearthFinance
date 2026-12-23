-- =============================================================================
-- Hearth Personal Budgeting & Wealth Allocation — Supabase Postgres Schema
-- =============================================================================
-- Safe to run / re-run (idempotent) in:
--   Supabase Dashboard -> SQL Editor -> New Query -> Run
--
-- Features:
--   1. Six user-scoped tables mirroring Hearth's full feature set (SGD default)
--   2. Strict Row-Level Security (RLS): every row isolated by auth.uid() = user_id
--   3. Input validation CHECK constraints (positive amounts, valid enums, ranges)
--   4. Composite indexes for fast monthly, category, wishlist, grocery & plan queries
--   5. Automatic profile + default categories seeding on new user sign-up
--      (explicitly separating Food and Home Misc)
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Helper Trigger: auto-update `updated_at`
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. User Profiles (`public.profiles`) — 1:1 with `auth.users`
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Member' check (char_length(display_name) between 1 and 80),
  email text not null check (char_length(email) between 3 and 160),
  theme text not null default 'light' check (theme in ('light', 'dark')),
  currency text not null default 'SGD' check (char_length(currency) between 2 and 6),
  monthly_budget_goal numeric(14, 2) not null default 5200 check (monthly_budget_goal >= 0),
  monthly_salary numeric(14, 2) not null default 9000 check (monthly_salary >= 0),
  base_balance numeric(14, 2) not null default 0 check (base_balance >= 0),
  residency jsonb not null default '{"countryCode":"SG","visaType":"Employment Pass / Work Visa"}'::jsonb,
  allocator_draft jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ensure defaults update cleanly if table already existed from an earlier run
alter table public.profiles alter column currency set default 'SGD';
alter table public.profiles alter column monthly_budget_goal set default 5200;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Categories (`public.categories`)
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text, -- stable key for defaults (e.g. 'cat_food', 'cat_home_misc')
  name text not null check (char_length(trim(name)) between 1 and 48),
  type text not null default 'expense' check (type in ('expense', 'income')),
  color text not null default '#1D6B52' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text not null default 'tag' check (char_length(icon) between 1 and 32),
  is_default boolean not null default false,
  monthly_limit numeric(14, 2) check (monthly_limit is null or monthly_limit >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

create index if not exists idx_categories_user on public.categories (user_id, is_default desc, name asc);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Daily Expenses (`public.expenses`)
-- -----------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  amount numeric(14, 2) not null check (amount > 0 and amount <= 1000000000),
  expense_date date not null,
  payment_method text not null default 'Card' check (char_length(payment_method) between 1 and 40),
  note text not null default '' check (char_length(note) <= 300),
  source text not null default 'manual' check (source in ('manual', 'wishlist', 'grocery')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_expenses_user_date
  on public.expenses (user_id, expense_date desc, created_at desc);

create index if not exists idx_expenses_user_category_date
  on public.expenses (user_id, category_id, expense_date desc);

create index if not exists idx_expenses_user_payment_date
  on public.expenses (user_id, payment_method, expense_date desc);

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Things to Buy / Wishlist (`public.wishlist_items`)
-- -----------------------------------------------------------------------------
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  estimated_price numeric(14, 2) not null default 0 check (estimated_price >= 0 and estimated_price <= 1000000000),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'pending' check (status in ('pending', 'bought')),
  target_category_id uuid references public.categories(id) on delete set null,
  url text not null default '' check (char_length(url) <= 500),
  notes text not null default '' check (char_length(notes) <= 400),
  linked_expense_id uuid references public.expenses(id) on delete set null,
  purchased_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_wishlist_user_status_priority
  on public.wishlist_items (user_id, status, priority, created_at desc);

drop trigger if exists trg_wishlist_updated_at on public.wishlist_items;
create trigger trg_wishlist_updated_at
  before update on public.wishlist_items
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Grocery Run List (`public.grocery_items`)
-- -----------------------------------------------------------------------------
create table if not exists public.grocery_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  quantity text not null default '' check (char_length(quantity) <= 40),
  aisle text not null default 'Produce' check (char_length(aisle) <= 40),
  checked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_groceries_user_checked_aisle
  on public.grocery_items (user_id, checked, aisle, created_at desc);

drop trigger if exists trg_groceries_updated_at on public.grocery_items;
create trigger trg_groceries_updated_at
  before update on public.grocery_items
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Saved Salary Allocation Snapshots (`public.allocations`)
-- -----------------------------------------------------------------------------
create table if not exists public.allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month smallint not null check (month between 1 and 12),
  year smallint not null check (year between 2020 and 2100),
  currency text not null default 'SGD' check (char_length(currency) between 2 and 6),
  framework text not null check (framework in ('baby-steps', '50-30-20', 'aggressive')),
  monthly_salary numeric(14, 2) not null check (monthly_salary > 0),
  base_balance numeric(14, 2) not null default 0 check (base_balance >= 0),
  residency jsonb not null default '{}'::jsonb,
  tax_summary jsonb not null default '{}'::jsonb,
  outflows jsonb not null default '{}'::jsonb,
  goals jsonb not null default '{}'::jsonb,
  buckets jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.allocations alter column currency set default 'SGD';

create index if not exists idx_allocations_user_period
  on public.allocations (user_id, year desc, month desc, created_at desc);

drop trigger if exists trg_allocations_updated_at on public.allocations;
create trigger trg_allocations_updated_at
  before update on public.allocations
  for each row execute function public.set_updated_at();

-- =============================================================================
-- Row-Level Security (RLS) — Strict Per-User Data Isolation
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.expenses enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.grocery_items enable row level security;
alter table public.allocations enable row level security;

-- Profiles
drop policy if exists "profiles_owner_all" on public.profiles;
create policy "profiles_owner_all" on public.profiles
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Categories (protects default categories from deletion)
drop policy if exists "categories_owner_select" on public.categories;
create policy "categories_owner_select" on public.categories
  for select using (auth.uid() = user_id);

drop policy if exists "categories_owner_insert" on public.categories;
create policy "categories_owner_insert" on public.categories
  for insert with check (auth.uid() = user_id);

drop policy if exists "categories_owner_update" on public.categories;
create policy "categories_owner_update" on public.categories
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "categories_owner_delete_custom_only" on public.categories;
create policy "categories_owner_delete_custom_only" on public.categories
  for delete using (auth.uid() = user_id and is_default = false);

-- Expenses
drop policy if exists "expenses_owner_all" on public.expenses;
create policy "expenses_owner_all" on public.expenses
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Wishlist
drop policy if exists "wishlist_owner_all" on public.wishlist_items;
create policy "wishlist_owner_all" on public.wishlist_items
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Groceries
drop policy if exists "groceries_owner_all" on public.grocery_items;
create policy "groceries_owner_all" on public.grocery_items
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Allocations
drop policy if exists "allocations_owner_all" on public.allocations;
create policy "allocations_owner_all" on public.allocations
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- =============================================================================
-- Auto-Seed Profile & Default Categories on New User Sign-Up
-- (Defaults to SGD; explicitly separates `Food` and `Home Misc`)
-- =============================================================================

create or replace function public.handle_new_hearth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_currency text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(new.email, 'Member'), '@', 1)
  );
  v_currency := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'currency'), ''),
    'SGD'
  );

  insert into public.profiles (user_id, display_name, email, currency)
  values (new.id, left(v_name, 80), coalesce(new.email, ''), left(v_currency, 6))
  on conflict (user_id) do nothing;

  insert into public.categories (user_id, slug, name, type, color, icon, is_default, monthly_limit)
  values
    (new.id, 'cat_food',          'Food',          'expense', '#1D6B52', 'utensils', true, 900),
    (new.id, 'cat_home_misc',     'Home Misc',     'expense', '#C27D24', 'home',     true, 350),
    (new.id, 'cat_rent',          'Rent',          'expense', '#7D7367', 'key',      true, 2200),
    (new.id, 'cat_utilities',     'Utilities',     'expense', '#5F774B', 'zap',      true, 280),
    (new.id, 'cat_transport',     'Transport',     'expense', '#8E5C3E', 'car',      true, 220),
    (new.id, 'cat_remittance',    'Remittance',    'expense', '#C25438', 'send',     true, 1200),
    (new.id, 'cat_shopping',      'Shopping',      'expense', '#7C4B63', 'bag',      true, 400),
    (new.id, 'cat_entertainment', 'Entertainment', 'expense', '#9E7B2F', 'spark',    true, 300)
  on conflict (user_id, slug) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hearth on auth.users;
create trigger on_auth_user_created_hearth
  after insert on auth.users
  for each row execute function public.handle_new_hearth_user();
