-- =============================================================================
-- Hearth Personal Budgeting & Wealth Allocation — Supabase Postgres Schema
-- =============================================================================
-- Safe to run / re-run (idempotent) in:
--   Supabase Dashboard -> SQL Editor -> New Query -> Run
--
-- Hardened 3-layer security & integrity:
--   1. Strict Row-Level Security (RLS): auth.uid() = user_id on every table
--   2. Cross-user FK RLS checks: expenses & wishlist can only reference categories
--      and expenses owned by the same authenticated user
--   3. Consistent CHECK constraints: trimmed non-empty text, max lengths,
--      monetary bounds (<= 1,000,000,000), valid hex colors & strict enums
--   4. Composite indexes & automatic sign-up trigger (SGD default; Food & Home Misc)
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
  display_name text not null default 'Member',
  email text not null,
  theme text not null default 'light',
  currency text not null default 'SGD',
  monthly_budget_goal numeric(14, 2) not null default 5200,
  monthly_salary numeric(14, 2) not null default 0,
  base_balance numeric(14, 2) not null default 0,
  residency jsonb not null default '{"countryCode":"SG","visaType":"Employment Pass / Work Visa"}'::jsonb,
  allocator_draft jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles alter column currency set default 'SGD';
alter table public.profiles alter column monthly_budget_goal set default 5200;
alter table public.profiles alter column monthly_salary set default 0;

alter table public.profiles drop constraint if exists profiles_display_name_check;
alter table public.profiles add constraint profiles_display_name_check
  check (char_length(trim(display_name)) between 1 and 80);

alter table public.profiles drop constraint if exists profiles_email_check;
alter table public.profiles add constraint profiles_email_check
  check (char_length(trim(email)) between 3 and 160);

alter table public.profiles drop constraint if exists profiles_theme_check;
alter table public.profiles add constraint profiles_theme_check
  check (theme in ('light', 'dark'));

alter table public.profiles drop constraint if exists profiles_currency_check;
alter table public.profiles add constraint profiles_currency_check
  check (char_length(trim(currency)) between 2 and 6);

alter table public.profiles drop constraint if exists profiles_monthly_budget_goal_check;
alter table public.profiles add constraint profiles_monthly_budget_goal_check
  check (monthly_budget_goal >= 0 and monthly_budget_goal <= 1000000000);

alter table public.profiles drop constraint if exists profiles_monthly_salary_check;
alter table public.profiles add constraint profiles_monthly_salary_check
  check (monthly_salary >= 0 and monthly_salary <= 1000000000);

alter table public.profiles drop constraint if exists profiles_base_balance_check;
alter table public.profiles add constraint profiles_base_balance_check
  check (base_balance >= 0 and base_balance <= 1000000000);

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
  slug text,
  name text not null,
  type text not null default 'expense',
  color text not null default '#1D6B52',
  icon text not null default 'tag',
  is_default boolean not null default false,
  monthly_limit numeric(14, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

alter table public.categories drop constraint if exists categories_name_check;
alter table public.categories add constraint categories_name_check
  check (char_length(trim(name)) between 1 and 48);

alter table public.categories drop constraint if exists categories_type_check;
alter table public.categories add constraint categories_type_check
  check (type in ('expense', 'income'));

alter table public.categories drop constraint if exists categories_color_check;
alter table public.categories add constraint categories_color_check
  check (color ~ '^#[0-9a-fA-F]{6}$');

alter table public.categories drop constraint if exists categories_icon_check;
alter table public.categories add constraint categories_icon_check
  check (char_length(trim(icon)) between 1 and 32);

alter table public.categories drop constraint if exists categories_monthly_limit_check;
alter table public.categories add constraint categories_monthly_limit_check
  check (monthly_limit is null or (monthly_limit >= 0 and monthly_limit <= 1000000000));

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
  amount numeric(14, 2) not null,
  expense_date date not null,
  payment_method text not null default 'Card',
  note text not null default '',
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.expenses drop constraint if exists expenses_amount_check;
alter table public.expenses add constraint expenses_amount_check
  check (amount > 0 and amount <= 1000000000);

alter table public.expenses drop constraint if exists expenses_payment_method_check;
alter table public.expenses add constraint expenses_payment_method_check
  check (char_length(trim(payment_method)) between 1 and 40);

alter table public.expenses drop constraint if exists expenses_note_check;
alter table public.expenses add constraint expenses_note_check
  check (char_length(note) <= 300);

alter table public.expenses drop constraint if exists expenses_source_check;
alter table public.expenses add constraint expenses_source_check
  check (source in ('manual', 'wishlist', 'grocery'));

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
  name text not null,
  estimated_price numeric(14, 2) not null default 0,
  priority text not null default 'medium',
  status text not null default 'pending',
  target_category_id uuid references public.categories(id) on delete set null,
  url text not null default '',
  notes text not null default '',
  linked_expense_id uuid references public.expenses(id) on delete set null,
  purchased_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.wishlist_items drop constraint if exists wishlist_items_name_check;
alter table public.wishlist_items add constraint wishlist_items_name_check
  check (char_length(trim(name)) between 1 and 120);

alter table public.wishlist_items drop constraint if exists wishlist_items_estimated_price_check;
alter table public.wishlist_items add constraint wishlist_items_estimated_price_check
  check (estimated_price >= 0 and estimated_price <= 1000000000);

alter table public.wishlist_items drop constraint if exists wishlist_items_priority_check;
alter table public.wishlist_items add constraint wishlist_items_priority_check
  check (priority in ('low', 'medium', 'high'));

alter table public.wishlist_items drop constraint if exists wishlist_items_status_check;
alter table public.wishlist_items add constraint wishlist_items_status_check
  check (status in ('pending', 'bought'));

alter table public.wishlist_items drop constraint if exists wishlist_items_url_check;
alter table public.wishlist_items add constraint wishlist_items_url_check
  check (char_length(url) <= 500);

alter table public.wishlist_items drop constraint if exists wishlist_items_notes_check;
alter table public.wishlist_items add constraint wishlist_items_notes_check
  check (char_length(notes) <= 400);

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
  name text not null,
  quantity text not null default '',
  aisle text not null default 'Produce',
  checked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.grocery_items drop constraint if exists grocery_items_name_check;
alter table public.grocery_items add constraint grocery_items_name_check
  check (char_length(trim(name)) between 1 and 100);

alter table public.grocery_items drop constraint if exists grocery_items_quantity_check;
alter table public.grocery_items add constraint grocery_items_quantity_check
  check (char_length(quantity) <= 40);

alter table public.grocery_items drop constraint if exists grocery_items_aisle_check;
alter table public.grocery_items add constraint grocery_items_aisle_check
  check (char_length(aisle) <= 40);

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
  month smallint not null,
  year smallint not null,
  currency text not null default 'SGD',
  framework text not null,
  monthly_salary numeric(14, 2) not null,
  base_balance numeric(14, 2) not null default 0,
  residency jsonb not null default '{}'::jsonb,
  tax_summary jsonb not null default '{}'::jsonb,
  outflows jsonb not null default '{}'::jsonb,
  goals jsonb not null default '{}'::jsonb,
  buckets jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.allocations alter column currency set default 'SGD';

alter table public.allocations drop constraint if exists allocations_month_check;
alter table public.allocations add constraint allocations_month_check
  check (month between 1 and 12);

alter table public.allocations drop constraint if exists allocations_year_check;
alter table public.allocations add constraint allocations_year_check
  check (year between 2020 and 2100);

alter table public.allocations drop constraint if exists allocations_currency_check;
alter table public.allocations add constraint allocations_currency_check
  check (char_length(trim(currency)) between 2 and 6);

alter table public.allocations drop constraint if exists allocations_framework_check;
alter table public.allocations add constraint allocations_framework_check
  check (framework in ('baby-steps', '50-30-20', 'pay-yourself-first', 'conscious-spending', 'six-jars', 'aggressive', 'custom'));

alter table public.allocations drop constraint if exists allocations_monthly_salary_check;
alter table public.allocations add constraint allocations_monthly_salary_check
  check (monthly_salary > 0 and monthly_salary <= 1000000000);

alter table public.allocations drop constraint if exists allocations_base_balance_check;
alter table public.allocations add constraint allocations_base_balance_check
  check (base_balance >= 0 and base_balance <= 1000000000);

create index if not exists idx_allocations_user_period
  on public.allocations (user_id, year desc, month desc, created_at desc);

drop trigger if exists trg_allocations_updated_at on public.allocations;
create trigger trg_allocations_updated_at
  before update on public.allocations
  for each row execute function public.set_updated_at();

-- =============================================================================
-- Row-Level Security (RLS) — Strict Per-User Isolation + Cross-User FK Guard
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

-- Expenses (verifies referenced category_id belongs to the same user)
drop policy if exists "expenses_owner_all" on public.expenses;
create policy "expenses_owner_all" on public.expenses
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = category_id and c.user_id = auth.uid()
      )
    )
  );

-- Wishlist (verifies referenced target_category_id and linked_expense_id belong to same user)
drop policy if exists "wishlist_owner_all" on public.wishlist_items;
create policy "wishlist_owner_all" on public.wishlist_items
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      target_category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = target_category_id and c.user_id = auth.uid()
      )
    )
    and (
      linked_expense_id is null
      or exists (
        select 1 from public.expenses e
        where e.id = linked_expense_id and e.user_id = auth.uid()
      )
    )
  );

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
