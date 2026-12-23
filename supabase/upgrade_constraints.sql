-- =============================================================================
-- Hearth Finance — Upgrade Constraints & Cross-User FK RLS (Existing Database)
-- =============================================================================
-- Run this in: Supabase Dashboard -> SQL Editor (>_ icon) -> New query -> Run
-- Safe to re-run (idempotent). Does not redefine functions/triggers.
-- =============================================================================

-- 1. Profiles constraints & clean default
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

-- 2. Categories constraints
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

-- 3. Expenses constraints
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

-- 4. Wishlist constraints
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

-- 5. Groceries constraints
alter table public.grocery_items drop constraint if exists grocery_items_name_check;
alter table public.grocery_items add constraint grocery_items_name_check
  check (char_length(trim(name)) between 1 and 100);

alter table public.grocery_items drop constraint if exists grocery_items_quantity_check;
alter table public.grocery_items add constraint grocery_items_quantity_check
  check (char_length(quantity) <= 40);

alter table public.grocery_items drop constraint if exists grocery_items_aisle_check;
alter table public.grocery_items add constraint grocery_items_aisle_check
  check (char_length(aisle) <= 40);

-- 6. Allocations constraints (adds all 7 strategies + numeric bounds)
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

-- 7. Cross-User Foreign-Key RLS Policies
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
