import { getSupabaseClient } from './supabaseClient.js';
import { buildDefaultCategories, buildDefaultUserProfile } from '../data/defaults.js';
import {
  isValidHexColor,
  isValidIsoDate,
  sanitizeUrl,
  validateNonNegativeAmount,
  validatePositiveAmount,
} from '../utils/format.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_FRAMEWORKS = [
  'baby-steps',
  '50-30-20',
  'pay-yourself-first',
  'conscious-spending',
  'six-jars',
  'aggressive',
  'custom',
];
const VALID_PRIORITIES = ['low', 'medium', 'high'];
const VALID_WISH_STATUS = ['pending', 'bought'];
const VALID_SOURCES = ['manual', 'wishlist', 'grocery'];

function isUuid(val) {
  return typeof val === 'string' && UUID_RE.test(val);
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function sortExpensesDesc(list) {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (a.createdAt || '') < (b.createdAt || '') ? 1 : -1;
  });
}

function formatSupabaseError(error, fallbackMsg) {
  if (!error) return fallbackMsg;
  const code = error.code || '';
  const msg = String(error.message || '');
  if (code === '42P01' || code === 'PGRST205' || msg.includes('Could not find the table')) {
    return 'Database tables not found yet. Run supabase/schema.sql in your Supabase SQL Editor first.';
  }
  if (code === '42501') {
    return 'Permission denied by Row-Level Security. Please sign in again.';
  }
  if (code === '23514') {
    return 'One or more values violated a database validation rule. Please check your inputs and try again.';
  }
  if (code === '23505') {
    return 'A duplicate record already exists.';
  }
  if (code === '22003') {
    return 'Number is too large. Enter an amount up to 1,000,000,000.';
  }
  if (code === '22007' || code === '22P02') {
    return 'Invalid input format (please check dates and numbers).';
  }
  return msg || fallbackMsg;
}

// =============================================================================
// Postgres snake_case <-> App camelCase Row Mappers
// =============================================================================

function mapProfileRow(row, fallbackUser = {}) {
  const defaults = buildDefaultUserProfile({
    userId: row?.user_id || fallbackUser.uid,
    displayName: row?.display_name || fallbackUser.displayName,
    email: row?.email || fallbackUser.email,
    currency: row?.currency || fallbackUser.currency || 'SGD',
  });

  return {
    ...defaults,
    userId: row.user_id,
    displayName: row.display_name || defaults.displayName,
    email: row.email || defaults.email,
    theme: row.theme === 'dark' ? 'dark' : 'light',
    currency: row.currency || 'SGD',
    monthlyBudgetGoal: Number(row.monthly_budget_goal ?? defaults.monthlyBudgetGoal),
    monthlySalary: Number(row.monthly_salary ?? defaults.monthlySalary),
    baseBalance: Number(row.base_balance ?? 0),
    residency: row.residency && Object.keys(row.residency).length ? row.residency : defaults.residency,
    allocatorDraft:
      row.allocator_draft && Object.keys(row.allocator_draft).length
        ? { ...defaults.allocatorDraft, ...row.allocator_draft }
        : defaults.allocatorDraft,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCategoryRow(row) {
  return {
    id: row.id,
    slug: row.slug || null,
    userId: row.user_id,
    name: row.name,
    type: row.type || 'expense',
    color: row.color || '#1D6B52',
    icon: row.icon || 'tag',
    isDefault: Boolean(row.is_default),
    monthlyLimit: row.monthly_limit !== null && row.monthly_limit !== undefined ? Number(row.monthly_limit) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapExpenseRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    categoryId: row.category_id,
    amount: Number(row.amount),
    date: row.expense_date,
    paymentMethod: row.payment_method || 'Card',
    note: row.note || '',
    source: row.source || 'manual',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapWishlistRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    estimatedPrice: Number(row.estimated_price ?? 0),
    priority: row.priority || 'medium',
    status: row.status || 'pending',
    targetCategoryId: row.target_category_id || null,
    url: row.url || '',
    notes: row.notes || '',
    linkedExpenseId: row.linked_expense_id || null,
    purchasedAt: row.purchased_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapGroceryRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    quantity: row.quantity || '',
    aisle: row.aisle || 'Produce',
    checked: Boolean(row.checked),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAllocationRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    month: Number(row.month),
    year: Number(row.year),
    currency: row.currency || 'SGD',
    framework: row.framework,
    monthlySalary: Number(row.monthly_salary),
    baseBalance: Number(row.base_balance ?? 0),
    residency: row.residency || {},
    taxSummary: row.tax_summary || {},
    outflows: row.outflows || {},
    goals: row.goals || {},
    buckets: row.buckets || {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Production Supabase Postgres Data Repository
 * Enforces strict service-layer validation mirroring every Postgres CHECK constraint.
 */
export const dataService = {
  async loadUserWorkspace(user) {
    if (!user?.uid) throw new Error('Authentication required.');
    const supabase = getSupabaseClient();

    let { data: profRow, error: profErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', user.uid)
      .maybeSingle();

    if (profErr) {
      throw new Error(formatSupabaseError(profErr, 'Failed to load user profile.'));
    }

    if (!profRow) {
      const defaults = buildDefaultUserProfile({
        userId: user.uid,
        displayName: user.displayName,
        email: user.email,
        currency: user.currency || 'SGD',
      });
      const { data: inserted, error: insErr } = await supabase
        .from('profiles')
        .upsert(
          {
            user_id: user.uid,
            display_name: defaults.displayName,
            email: defaults.email,
            theme: defaults.theme,
            currency: defaults.currency,
            monthly_budget_goal: defaults.monthlyBudgetGoal,
            monthly_salary: defaults.monthlySalary,
            base_balance: defaults.baseBalance,
            residency: defaults.residency,
            allocator_draft: defaults.allocatorDraft,
          },
          { onConflict: 'user_id' }
        )
        .select('*')
        .single();
      if (insErr) throw new Error(formatSupabaseError(insErr, 'Could not initialize user profile.'));
      profRow = inserted;
    }

    const [catRes, expRes, wishRes, grocRes, allocRes] = await Promise.all([
      supabase
        .from('categories')
        .select('*')
        .eq('user_id', user.uid)
        .order('is_default', { ascending: false })
        .order('name', { ascending: true }),
      supabase
        .from('expenses')
        .select('*')
        .eq('user_id', user.uid)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('wishlist_items')
        .select('*')
        .eq('user_id', user.uid)
        .order('created_at', { ascending: false }),
      supabase
        .from('grocery_items')
        .select('*')
        .eq('user_id', user.uid)
        .order('created_at', { ascending: false }),
      supabase
        .from('allocations')
        .select('*')
        .eq('user_id', user.uid)
        .order('year', { ascending: false })
        .order('month', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    for (const r of [catRes, expRes, wishRes, grocRes, allocRes]) {
      if (r.error) throw new Error(formatSupabaseError(r.error, 'Could not load workspace tables.'));
    }

    let categoryRows = catRes.data || [];
    if (categoryRows.length === 0) {
      const defaults = buildDefaultCategories(user.uid).map((c) => ({
        user_id: user.uid,
        slug: c.slug || c.id,
        name: c.name,
        type: c.type,
        color: c.color,
        icon: c.icon,
        is_default: true,
        monthly_limit: c.monthlyLimit,
      }));
      const { data: seededCats, error: seedErr } = await supabase
        .from('categories')
        .insert(defaults)
        .select('*');
      if (seedErr) throw new Error(formatSupabaseError(seedErr, 'Could not seed default categories.'));
      categoryRows = seededCats || [];
    }

    return {
      profile: mapProfileRow(profRow, user),
      categories: categoryRows.map(mapCategoryRow),
      expenses: sortExpensesDesc((expRes.data || []).map(mapExpenseRow)),
      wishlist: (wishRes.data || []).map(mapWishlistRow),
      groceries: (grocRes.data || []).map(mapGroceryRow),
      allocations: (allocRes.data || []).map(mapAllocationRow),
    };
  },

  async updateProfile(user, patch) {
    const supabase = getSupabaseClient();
    const dbPatch = {};

    if (patch.displayName !== undefined) {
      const cleanName = String(patch.displayName).trim();
      if (cleanName.length < 1 || cleanName.length > 80) {
        throw new Error('Display name must be between 1 and 80 characters.');
      }
      dbPatch.display_name = cleanName;
    }
    if (patch.theme !== undefined) {
      dbPatch.theme = patch.theme === 'dark' ? 'dark' : 'light';
    }
    if (patch.currency !== undefined) {
      const cleanCur = String(patch.currency).trim().toUpperCase();
      if (cleanCur.length < 2 || cleanCur.length > 6) {
        throw new Error('Currency code must be 2–6 characters.');
      }
      dbPatch.currency = cleanCur;
    }
    if (patch.monthlyBudgetGoal !== undefined) {
      if (!validateNonNegativeAmount(patch.monthlyBudgetGoal)) {
        throw new Error('Monthly budget goal must be between 0 and 1,000,000,000.');
      }
      dbPatch.monthly_budget_goal = round2(patch.monthlyBudgetGoal);
    }
    if (patch.monthlySalary !== undefined) {
      if (!validateNonNegativeAmount(patch.monthlySalary)) {
        throw new Error('Monthly salary must be between 0 and 1,000,000,000.');
      }
      dbPatch.monthly_salary = round2(patch.monthlySalary);
    }
    if (patch.baseBalance !== undefined) {
      if (!validateNonNegativeAmount(patch.baseBalance)) {
        throw new Error('Base balance must be between 0 and 1,000,000,000.');
      }
      dbPatch.base_balance = round2(patch.baseBalance);
    }
    if (patch.residency !== undefined) dbPatch.residency = patch.residency;
    if (patch.allocatorDraft !== undefined) dbPatch.allocator_draft = patch.allocatorDraft;

    const { data, error } = await supabase
      .from('profiles')
      .update(dbPatch)
      .eq('user_id', user.uid)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not save profile preferences.'));
    return mapProfileRow(data, user);
  },

  // ===========================================================================
  // Categories CRUD (`public.categories`)
  // ===========================================================================
  async createCategory(user, payload) {
    const name = String(payload.name || '').trim();
    if (name.length < 1 || name.length > 48) {
      throw new Error('Category name must be between 1 and 48 characters.');
    }
    const color = isValidHexColor(payload.color) ? payload.color : '#1D6B52';
    const iconName = String(payload.icon || 'tag').trim().slice(0, 32) || 'tag';

    let monthlyLimit = null;
    if (payload.monthlyLimit !== '' && payload.monthlyLimit !== null && payload.monthlyLimit !== undefined) {
      if (!validateNonNegativeAmount(payload.monthlyLimit)) {
        throw new Error('Monthly category limit must be between 0 and 1,000,000,000.');
      }
      monthlyLimit = round2(payload.monthlyLimit);
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('categories')
      .insert({
        user_id: user.uid,
        name,
        type: payload.type === 'income' ? 'income' : 'expense',
        color,
        icon: iconName,
        is_default: false,
        monthly_limit: monthlyLimit,
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not create category.'));
    return mapCategoryRow(data);
  },

  async updateCategory(user, categoryId, patch) {
    const dbPatch = {};
    if (patch.name !== undefined) {
      const name = String(patch.name).trim();
      if (name.length < 1 || name.length > 48) {
        throw new Error('Category name must be between 1 and 48 characters.');
      }
      dbPatch.name = name;
    }
    if (patch.color !== undefined) {
      if (!isValidHexColor(patch.color)) throw new Error('Invalid category color format.');
      dbPatch.color = patch.color;
    }
    if (patch.icon !== undefined) {
      const ic = String(patch.icon).trim().slice(0, 32);
      if (!ic) throw new Error('Category icon is required.');
      dbPatch.icon = ic;
    }
    if (patch.monthlyLimit !== undefined) {
      if (patch.monthlyLimit === '' || patch.monthlyLimit === null) {
        dbPatch.monthly_limit = null;
      } else {
        if (!validateNonNegativeAmount(patch.monthlyLimit)) {
          throw new Error('Monthly limit must be between 0 and 1,000,000,000.');
        }
        dbPatch.monthly_limit = round2(patch.monthlyLimit);
      }
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('categories')
      .update(dbPatch)
      .eq('id', categoryId)
      .eq('user_id', user.uid)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not update category.'));
    return mapCategoryRow(data);
  },

  async deleteCategory(user, categoryId, fallbackCategoryId = null) {
    const supabase = getSupabaseClient();
    if (fallbackCategoryId && isUuid(fallbackCategoryId)) {
      await supabase
        .from('expenses')
        .update({ category_id: fallbackCategoryId })
        .eq('user_id', user.uid)
        .eq('category_id', categoryId);
    }

    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', categoryId)
      .eq('user_id', user.uid)
      .eq('is_default', false);

    if (error) throw new Error(formatSupabaseError(error, 'Could not delete category.'));
    return true;
  },

  // ===========================================================================
  // Daily Expenses CRUD (`public.expenses`)
  // ===========================================================================
  async createExpense(user, payload) {
    if (!validatePositiveAmount(payload.amount)) {
      throw new Error('Expense amount must be greater than 0 and up to 1,000,000,000.');
    }
    if (!isValidIsoDate(payload.date)) {
      throw new Error('Please choose a valid expense date (YYYY-MM-DD).');
    }
    const paymentMethod = String(payload.paymentMethod || 'Card').trim().slice(0, 40) || 'Card';
    const note = String(payload.note || '').trim().slice(0, 300);
    const source = VALID_SOURCES.includes(payload.source) ? payload.source : 'manual';

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('expenses')
      .insert({
        user_id: user.uid,
        category_id: isUuid(payload.categoryId) ? payload.categoryId : null,
        amount: round2(payload.amount),
        expense_date: payload.date,
        payment_method: paymentMethod,
        note,
        source,
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not log expense.'));
    return mapExpenseRow(data);
  },

  async updateExpense(user, expenseId, patch) {
    const dbPatch = {};
    if (patch.amount !== undefined) {
      if (!validatePositiveAmount(patch.amount)) {
        throw new Error('Expense amount must be greater than 0 and up to 1,000,000,000.');
      }
      dbPatch.amount = round2(patch.amount);
    }
    if (patch.categoryId !== undefined) {
      dbPatch.category_id = isUuid(patch.categoryId) ? patch.categoryId : null;
    }
    if (patch.date !== undefined) {
      if (!isValidIsoDate(patch.date)) {
        throw new Error('Please choose a valid expense date (YYYY-MM-DD).');
      }
      dbPatch.expense_date = patch.date;
    }
    if (patch.paymentMethod !== undefined) {
      const pm = String(patch.paymentMethod).trim().slice(0, 40);
      if (!pm) throw new Error('Payment method is required.');
      dbPatch.payment_method = pm;
    }
    if (patch.note !== undefined) {
      dbPatch.note = String(patch.note || '').trim().slice(0, 300);
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('expenses')
      .update(dbPatch)
      .eq('id', expenseId)
      .eq('user_id', user.uid)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not update expense.'));
    return mapExpenseRow(data);
  },

  async deleteExpense(user, expenseId) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('user_id', user.uid);

    if (error) throw new Error(formatSupabaseError(error, 'Could not delete expense.'));
    return true;
  },

  // ===========================================================================
  // Wishlist CRUD (`public.wishlist_items`)
  // ===========================================================================
  async createWishlistItem(user, payload) {
    const name = String(payload.name || '').trim();
    if (name.length < 1 || name.length > 120) {
      throw new Error('Wishlist item name must be between 1 and 120 characters.');
    }
    if (!validateNonNegativeAmount(payload.estimatedPrice ?? 0)) {
      throw new Error('Estimated price must be between 0 and 1,000,000,000.');
    }
    const priority = VALID_PRIORITIES.includes(payload.priority) ? payload.priority : 'medium';

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('wishlist_items')
      .insert({
        user_id: user.uid,
        name,
        estimated_price: round2(payload.estimatedPrice ?? 0),
        priority,
        status: 'pending',
        target_category_id: isUuid(payload.targetCategoryId) ? payload.targetCategoryId : null,
        url: sanitizeUrl(payload.url),
        notes: String(payload.notes || '').trim().slice(0, 400),
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not add wishlist item.'));
    return mapWishlistRow(data);
  },

  async updateWishlistItem(user, itemId, patch) {
    const dbPatch = {};
    if (patch.name !== undefined) {
      const name = String(patch.name).trim();
      if (name.length < 1 || name.length > 120) {
        throw new Error('Wishlist item name must be between 1 and 120 characters.');
      }
      dbPatch.name = name;
    }
    if (patch.estimatedPrice !== undefined) {
      if (!validateNonNegativeAmount(patch.estimatedPrice)) {
        throw new Error('Estimated price must be between 0 and 1,000,000,000.');
      }
      dbPatch.estimated_price = round2(patch.estimatedPrice);
    }
    if (patch.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(patch.priority)) throw new Error('Invalid priority value.');
      dbPatch.priority = patch.priority;
    }
    if (patch.status !== undefined) {
      if (!VALID_WISH_STATUS.includes(patch.status)) throw new Error('Invalid status value.');
      dbPatch.status = patch.status;
    }
    if (patch.targetCategoryId !== undefined) {
      dbPatch.target_category_id = isUuid(patch.targetCategoryId) ? patch.targetCategoryId : null;
    }
    if (patch.url !== undefined) dbPatch.url = sanitizeUrl(patch.url);
    if (patch.notes !== undefined) dbPatch.notes = String(patch.notes || '').trim().slice(0, 400);
    if (patch.linkedExpenseId !== undefined) {
      dbPatch.linked_expense_id = isUuid(patch.linkedExpenseId) ? patch.linkedExpenseId : null;
    }
    if (patch.purchasedAt !== undefined) dbPatch.purchased_at = patch.purchasedAt;

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('wishlist_items')
      .update(dbPatch)
      .eq('id', itemId)
      .eq('user_id', user.uid)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not update wishlist item.'));
    return mapWishlistRow(data);
  },

  async deleteWishlistItem(user, itemId) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('wishlist_items')
      .delete()
      .eq('id', itemId)
      .eq('user_id', user.uid);

    if (error) throw new Error(formatSupabaseError(error, 'Could not delete wishlist item.'));
    return true;
  },

  // ===========================================================================
  // Grocery Run List CRUD (`public.grocery_items`)
  // ===========================================================================
  async createGroceryItem(user, payload) {
    const name = String(payload.name || '').trim();
    if (name.length < 1 || name.length > 100) {
      throw new Error('Grocery item name must be between 1 and 100 characters.');
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('grocery_items')
      .insert({
        user_id: user.uid,
        name,
        quantity: String(payload.quantity || '').trim().slice(0, 40),
        aisle: String(payload.aisle || 'Produce').trim().slice(0, 40) || 'Produce',
        checked: false,
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not add grocery item.'));
    return mapGroceryRow(data);
  },

  async updateGroceryItem(user, itemId, patch) {
    const dbPatch = {};
    if (patch.name !== undefined) {
      const name = String(patch.name).trim();
      if (name.length < 1 || name.length > 100) {
        throw new Error('Grocery item name must be between 1 and 100 characters.');
      }
      dbPatch.name = name;
    }
    if (patch.quantity !== undefined) dbPatch.quantity = String(patch.quantity).trim().slice(0, 40);
    if (patch.aisle !== undefined) dbPatch.aisle = String(patch.aisle).trim().slice(0, 40);
    if (patch.checked !== undefined) dbPatch.checked = Boolean(patch.checked);

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('grocery_items')
      .update(dbPatch)
      .eq('id', itemId)
      .eq('user_id', user.uid)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not update grocery item.'));
    return mapGroceryRow(data);
  },

  async deleteGroceryItem(user, itemId) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('grocery_items')
      .delete()
      .eq('id', itemId)
      .eq('user_id', user.uid);

    if (error) throw new Error(formatSupabaseError(error, 'Could not remove grocery item.'));
    return true;
  },

  async clearCheckedGroceries(user, checkedIds) {
    if (!checkedIds.length) return true;
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('grocery_items')
      .delete()
      .eq('user_id', user.uid)
      .in('id', checkedIds);

    if (error) throw new Error(formatSupabaseError(error, 'Could not clear checked items.'));
    return true;
  },

  // ===========================================================================
  // Salary Allocation Snapshots (`public.allocations`)
  // ===========================================================================
  async saveAllocationSnapshot(user, snapshot) {
    const month = Number(snapshot.month);
    const year = Number(snapshot.year);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new Error('Allocation month must be between 1 and 12.');
    }
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      throw new Error('Allocation year must be between 2020 and 2100.');
    }
    if (!VALID_FRAMEWORKS.includes(snapshot.framework)) {
      throw new Error('Selected money strategy is not recognized.');
    }
    if (!validatePositiveAmount(snapshot.monthlySalary)) {
      throw new Error('Monthly salary must be greater than 0 and up to 1,000,000,000.');
    }
    if (!validateNonNegativeAmount(snapshot.baseBalance ?? 0)) {
      throw new Error('Base cash balance must be between 0 and 1,000,000,000.');
    }
    const currency = String(snapshot.currency || 'SGD').trim().toUpperCase().slice(0, 6);
    if (currency.length < 2) throw new Error('Invalid currency code.');

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('allocations')
      .insert({
        user_id: user.uid,
        month,
        year,
        currency,
        framework: snapshot.framework,
        monthly_salary: round2(snapshot.monthlySalary),
        base_balance: round2(snapshot.baseBalance ?? 0),
        residency: snapshot.residency || {},
        tax_summary: snapshot.taxSummary || {},
        outflows: snapshot.outflows || {},
        goals: snapshot.goals || {},
        buckets: snapshot.buckets || {},
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not save allocation snapshot.'));
    return mapAllocationRow(data);
  },

  async deleteAllocationSnapshot(user, allocationId) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('allocations')
      .delete()
      .eq('id', allocationId)
      .eq('user_id', user.uid);

    if (error) throw new Error(formatSupabaseError(error, 'Could not delete snapshot.'));
    return true;
  },
};
