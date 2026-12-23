import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient.js';
import {
  buildDefaultCategories,
  buildDefaultUserProfile,
  buildDemoSeedData,
  DEMO_USER_ID,
} from '../data/mockSeed.js';
import { generateId } from '../utils/format.js';

const LOCAL_DATA_PREFIX = 'hearth_user_data_v2_';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(val) {
  return typeof val === 'string' && UUID_RE.test(val);
}

function useLiveSupabase(user) {
  return isSupabaseConfigured() && !user?.isDemo;
}

function localKey(userId) {
  return `${LOCAL_DATA_PREFIX}${userId}`;
}

function readLocalUserBucket(user) {
  const key = localKey(user.uid);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.profile && Array.isArray(parsed.categories)) {
        return parsed;
      }
    }
  } catch {
    // Fall through to seed
  }

  const initial =
    user.uid === DEMO_USER_ID
      ? buildDemoSeedData(user.uid)
      : {
          profile: buildDefaultUserProfile({
            userId: user.uid,
            displayName: user.displayName,
            email: user.email,
            currency: user.currency || 'SGD',
            isDemo: true,
          }),
          categories: buildDefaultCategories(user.uid),
          expenses: [],
          wishlist: [],
          groceries: [],
          allocations: [],
        };

  writeLocalUserBucket(user.uid, initial);
  return initial;
}

function writeLocalUserBucket(userId, bucket) {
  localStorage.setItem(localKey(userId), JSON.stringify(bucket));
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
    return 'Database tables not found yet. Please run supabase/schema.sql in your Supabase SQL Editor first.';
  }
  if (code === '42501') {
    return 'Permission denied by Row-Level Security. Please sign in again.';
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
    isDemo: false,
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
    isDemo: false,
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
 * Unified User-Scoped Data Repository
 * Uses live Supabase Postgres (strict RLS) for authenticated Supabase accounts,
 * and isolated localStorage for Demo Workspace sessions.
 */
export const dataService = {
  async loadUserWorkspace(user) {
    if (!user?.uid) throw new Error('Authentication required.');

    if (!useLiveSupabase(user)) {
      const bucket = readLocalUserBucket(user);
      return {
        ...bucket,
        expenses: sortExpensesDesc(bucket.expenses || []),
      };
    }

    const supabase = await getSupabaseClient();

    // 1. Load or auto-create Profile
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
        isDemo: false,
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

    // 2. Fetch all user-scoped tables in parallel
    const [catRes, expRes, wishRes, grocRes, allocRes] = await Promise.all([
      supabase.from('categories').select('*').eq('user_id', user.uid).order('is_default', { ascending: false }).order('name', { ascending: true }),
      supabase.from('expenses').select('*').eq('user_id', user.uid).order('expense_date', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('wishlist_items').select('*').eq('user_id', user.uid).order('created_at', { ascending: false }),
      supabase.from('grocery_items').select('*').eq('user_id', user.uid).order('created_at', { ascending: false }),
      supabase.from('allocations').select('*').eq('user_id', user.uid).order('year', { ascending: false }).order('month', { ascending: false }).order('created_at', { ascending: false }),
    ]);

    for (const r of [catRes, expRes, wishRes, grocRes, allocRes]) {
      if (r.error) throw new Error(formatSupabaseError(r.error, 'Could not load workspace tables.'));
    }

    // Auto-seed default categories if trigger wasn't active when the account signed up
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
    const userId = user.uid;
    const now = new Date().toISOString();

    if (!useLiveSupabase(user)) {
      const bucket = readLocalUserBucket(user);
      bucket.profile = { ...bucket.profile, ...patch, userId, updatedAt: now };
      writeLocalUserBucket(userId, bucket);
      return bucket.profile;
    }

    const supabase = await getSupabaseClient();
    const dbPatch = {};
    if (patch.displayName !== undefined) dbPatch.display_name = String(patch.displayName).trim().slice(0, 80);
    if (patch.theme !== undefined) dbPatch.theme = patch.theme === 'dark' ? 'dark' : 'light';
    if (patch.currency !== undefined) dbPatch.currency = String(patch.currency).trim().slice(0, 6);
    if (patch.monthlyBudgetGoal !== undefined) dbPatch.monthly_budget_goal = Math.max(0, Number(patch.monthlyBudgetGoal) || 0);
    if (patch.monthlySalary !== undefined) dbPatch.monthly_salary = Math.max(0, Number(patch.monthlySalary) || 0);
    if (patch.baseBalance !== undefined) dbPatch.base_balance = Math.max(0, Number(patch.baseBalance) || 0);
    if (patch.residency !== undefined) dbPatch.residency = patch.residency;
    if (patch.allocatorDraft !== undefined) dbPatch.allocator_draft = patch.allocatorDraft;

    const { data, error } = await supabase
      .from('profiles')
      .update(dbPatch)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not save profile preferences.'));
    return mapProfileRow(data, user);
  },

  // ===========================================================================
  // Categories CRUD (`public.categories`)
  // ===========================================================================
  async createCategory(user, payload) {
    const userId = user.uid;
    const monthlyLimit =
      payload.monthlyLimit !== '' && payload.monthlyLimit !== null && Number(payload.monthlyLimit) >= 0
        ? Number(payload.monthlyLimit)
        : null;

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const record = {
        id: generateId('cat'),
        slug: null,
        userId,
        name: String(payload.name || '').trim().slice(0, 48),
        type: payload.type === 'income' ? 'income' : 'expense',
        color: payload.color || '#1D6B52',
        icon: payload.icon || 'tag',
        isDefault: false,
        monthlyLimit,
        createdAt: now,
        updatedAt: now,
      };
      const bucket = readLocalUserBucket(user);
      bucket.categories.push(record);
      writeLocalUserBucket(userId, bucket);
      return record;
    }

    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from('categories')
      .insert({
        user_id: userId,
        name: String(payload.name || '').trim().slice(0, 48),
        type: payload.type === 'income' ? 'income' : 'expense',
        color: payload.color || '#1D6B52',
        icon: payload.icon || 'tag',
        is_default: false,
        monthly_limit: monthlyLimit,
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not create category.'));
    return mapCategoryRow(data);
  },

  async updateCategory(user, categoryId, patch) {
    const userId = user.uid;
    const monthlyLimit =
      patch.monthlyLimit === undefined
        ? undefined
        : patch.monthlyLimit === '' || patch.monthlyLimit === null
        ? null
        : Math.max(0, Number(patch.monthlyLimit) || 0);

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const updates = {
        ...(patch.name !== undefined ? { name: String(patch.name).trim().slice(0, 48) } : {}),
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
        ...(monthlyLimit !== undefined ? { monthlyLimit } : {}),
        updatedAt: now,
      };
      const bucket = readLocalUserBucket(user);
      bucket.categories = bucket.categories.map((c) => (c.id === categoryId ? { ...c, ...updates } : c));
      writeLocalUserBucket(userId, bucket);
      return bucket.categories.find((c) => c.id === categoryId);
    }

    const supabase = await getSupabaseClient();
    const dbPatch = {};
    if (patch.name !== undefined) dbPatch.name = String(patch.name).trim().slice(0, 48);
    if (patch.color !== undefined) dbPatch.color = patch.color;
    if (patch.icon !== undefined) dbPatch.icon = patch.icon;
    if (monthlyLimit !== undefined) dbPatch.monthly_limit = monthlyLimit;

    const { data, error } = await supabase
      .from('categories')
      .update(dbPatch)
      .eq('id', categoryId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not update category.'));
    return mapCategoryRow(data);
  },

  async deleteCategory(user, categoryId, fallbackCategoryId = null) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const bucket = readLocalUserBucket(user);
      const target = bucket.categories.find((c) => c.id === categoryId);
      if (!target || target.isDefault) {
        throw new Error('Default categories cannot be deleted, though you can customize them.');
      }
      bucket.categories = bucket.categories.filter((c) => c.id !== categoryId);
      bucket.expenses = bucket.expenses.map((e) =>
        e.categoryId === categoryId
          ? { ...e, categoryId: fallbackCategoryId || 'cat_home_misc', updatedAt: new Date().toISOString() }
          : e
      );
      writeLocalUserBucket(userId, bucket);
      return true;
    }

    const supabase = await getSupabaseClient();
    if (fallbackCategoryId && isUuid(fallbackCategoryId)) {
      await supabase
        .from('expenses')
        .update({ category_id: fallbackCategoryId })
        .eq('user_id', userId)
        .eq('category_id', categoryId);
    }
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', categoryId)
      .eq('user_id', userId)
      .eq('is_default', false);

    if (error) throw new Error(formatSupabaseError(error, 'Could not delete category.'));
    return true;
  },

  // ===========================================================================
  // Daily Expenses CRUD (`public.expenses`)
  // ===========================================================================
  async createExpense(user, payload) {
    const userId = user.uid;
    const cleanAmount = Math.round(Number(payload.amount) * 100) / 100;

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const record = {
        id: generateId('exp'),
        userId,
        amount: cleanAmount,
        categoryId: payload.categoryId,
        date: payload.date,
        paymentMethod: payload.paymentMethod || 'Card',
        note: String(payload.note || '').trim().slice(0, 300),
        source: payload.source || 'manual',
        createdAt: now,
        updatedAt: now,
      };
      const bucket = readLocalUserBucket(user);
      bucket.expenses = sortExpensesDesc([record, ...bucket.expenses]);
      writeLocalUserBucket(userId, bucket);
      return record;
    }

    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from('expenses')
      .insert({
        user_id: userId,
        category_id: isUuid(payload.categoryId) ? payload.categoryId : null,
        amount: cleanAmount,
        expense_date: payload.date,
        payment_method: payload.paymentMethod || 'Card',
        note: String(payload.note || '').trim().slice(0, 300),
        source: ['manual', 'wishlist', 'grocery'].includes(payload.source) ? payload.source : 'manual',
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not log expense.'));
    return mapExpenseRow(data);
  },

  async updateExpense(user, expenseId, patch) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const updates = {
        ...(patch.amount !== undefined ? { amount: Math.round(Number(patch.amount) * 100) / 100 } : {}),
        ...(patch.categoryId !== undefined ? { categoryId: patch.categoryId } : {}),
        ...(patch.date !== undefined ? { date: patch.date } : {}),
        ...(patch.paymentMethod !== undefined ? { paymentMethod: patch.paymentMethod } : {}),
        ...(patch.note !== undefined ? { note: String(patch.note).trim().slice(0, 300) } : {}),
        updatedAt: now,
      };
      const bucket = readLocalUserBucket(user);
      bucket.expenses = sortExpensesDesc(
        bucket.expenses.map((e) => (e.id === expenseId ? { ...e, ...updates } : e))
      );
      writeLocalUserBucket(userId, bucket);
      return bucket.expenses.find((e) => e.id === expenseId);
    }

    const supabase = await getSupabaseClient();
    const dbPatch = {};
    if (patch.amount !== undefined) dbPatch.amount = Math.round(Number(patch.amount) * 100) / 100;
    if (patch.categoryId !== undefined) dbPatch.category_id = isUuid(patch.categoryId) ? patch.categoryId : null;
    if (patch.date !== undefined) dbPatch.expense_date = patch.date;
    if (patch.paymentMethod !== undefined) dbPatch.payment_method = patch.paymentMethod;
    if (patch.note !== undefined) dbPatch.note = String(patch.note).trim().slice(0, 300);

    const { data, error } = await supabase
      .from('expenses')
      .update(dbPatch)
      .eq('id', expenseId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not update expense.'));
    return mapExpenseRow(data);
  },

  async deleteExpense(user, expenseId) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const bucket = readLocalUserBucket(user);
      bucket.expenses = bucket.expenses.filter((e) => e.id !== expenseId);
      writeLocalUserBucket(userId, bucket);
      return true;
    }

    const supabase = await getSupabaseClient();
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('user_id', userId);

    if (error) throw new Error(formatSupabaseError(error, 'Could not delete expense.'));
    return true;
  },

  // ===========================================================================
  // Wishlist CRUD (`public.wishlist_items`)
  // ===========================================================================
  async createWishlistItem(user, payload) {
    const userId = user.uid;
    const price = Math.max(0, Math.round(Number(payload.estimatedPrice || 0) * 100) / 100);
    const priority = ['low', 'medium', 'high'].includes(payload.priority) ? payload.priority : 'medium';

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const record = {
        id: generateId('wish'),
        userId,
        name: String(payload.name || '').trim().slice(0, 120),
        estimatedPrice: price,
        priority,
        status: 'pending',
        targetCategoryId: payload.targetCategoryId || null,
        url: String(payload.url || '').trim().slice(0, 500),
        notes: String(payload.notes || '').trim().slice(0, 400),
        linkedExpenseId: null,
        purchasedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      const bucket = readLocalUserBucket(user);
      bucket.wishlist = [record, ...bucket.wishlist];
      writeLocalUserBucket(userId, bucket);
      return record;
    }

    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from('wishlist_items')
      .insert({
        user_id: userId,
        name: String(payload.name || '').trim().slice(0, 120),
        estimated_price: price,
        priority,
        status: 'pending',
        target_category_id: isUuid(payload.targetCategoryId) ? payload.targetCategoryId : null,
        url: String(payload.url || '').trim().slice(0, 500),
        notes: String(payload.notes || '').trim().slice(0, 400),
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not add wishlist item.'));
    return mapWishlistRow(data);
  },

  async updateWishlistItem(user, itemId, patch) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const bucket = readLocalUserBucket(user);
      bucket.wishlist = bucket.wishlist.map((w) => (w.id === itemId ? { ...w, ...patch, updatedAt: now } : w));
      writeLocalUserBucket(userId, bucket);
      return bucket.wishlist.find((w) => w.id === itemId);
    }

    const supabase = await getSupabaseClient();
    const dbPatch = {};
    if (patch.name !== undefined) dbPatch.name = String(patch.name).trim().slice(0, 120);
    if (patch.estimatedPrice !== undefined) dbPatch.estimated_price = Math.max(0, Number(patch.estimatedPrice) || 0);
    if (patch.priority !== undefined) dbPatch.priority = patch.priority;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.targetCategoryId !== undefined) {
      dbPatch.target_category_id = isUuid(patch.targetCategoryId) ? patch.targetCategoryId : null;
    }
    if (patch.url !== undefined) dbPatch.url = String(patch.url || '').trim().slice(0, 500);
    if (patch.notes !== undefined) dbPatch.notes = String(patch.notes || '').trim().slice(0, 400);
    if (patch.linkedExpenseId !== undefined) {
      dbPatch.linked_expense_id = isUuid(patch.linkedExpenseId) ? patch.linkedExpenseId : null;
    }
    if (patch.purchasedAt !== undefined) dbPatch.purchased_at = patch.purchasedAt;

    const { data, error } = await supabase
      .from('wishlist_items')
      .update(dbPatch)
      .eq('id', itemId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not update wishlist item.'));
    return mapWishlistRow(data);
  },

  async deleteWishlistItem(user, itemId) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const bucket = readLocalUserBucket(user);
      bucket.wishlist = bucket.wishlist.filter((w) => w.id !== itemId);
      writeLocalUserBucket(userId, bucket);
      return true;
    }

    const supabase = await getSupabaseClient();
    const { error } = await supabase
      .from('wishlist_items')
      .delete()
      .eq('id', itemId)
      .eq('user_id', userId);

    if (error) throw new Error(formatSupabaseError(error, 'Could not delete wishlist item.'));
    return true;
  },

  // ===========================================================================
  // Grocery Run List CRUD (`public.grocery_items`)
  // ===========================================================================
  async createGroceryItem(user, payload) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const record = {
        id: generateId('groc'),
        userId,
        name: String(payload.name || '').trim().slice(0, 100),
        quantity: String(payload.quantity || '').trim().slice(0, 40),
        aisle: String(payload.aisle || 'Produce').trim().slice(0, 40),
        checked: false,
        createdAt: now,
        updatedAt: now,
      };
      const bucket = readLocalUserBucket(user);
      bucket.groceries = [record, ...bucket.groceries];
      writeLocalUserBucket(userId, bucket);
      return record;
    }

    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from('grocery_items')
      .insert({
        user_id: userId,
        name: String(payload.name || '').trim().slice(0, 100),
        quantity: String(payload.quantity || '').trim().slice(0, 40),
        aisle: String(payload.aisle || 'Produce').trim().slice(0, 40),
        checked: false,
      })
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not add grocery item.'));
    return mapGroceryRow(data);
  },

  async updateGroceryItem(user, itemId, patch) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const bucket = readLocalUserBucket(user);
      bucket.groceries = bucket.groceries.map((g) => (g.id === itemId ? { ...g, ...patch, updatedAt: now } : g));
      writeLocalUserBucket(userId, bucket);
      return bucket.groceries.find((g) => g.id === itemId);
    }

    const supabase = await getSupabaseClient();
    const dbPatch = {};
    if (patch.name !== undefined) dbPatch.name = String(patch.name).trim().slice(0, 100);
    if (patch.quantity !== undefined) dbPatch.quantity = String(patch.quantity).trim().slice(0, 40);
    if (patch.aisle !== undefined) dbPatch.aisle = String(patch.aisle).trim().slice(0, 40);
    if (patch.checked !== undefined) dbPatch.checked = Boolean(patch.checked);

    const { data, error } = await supabase
      .from('grocery_items')
      .update(dbPatch)
      .eq('id', itemId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) throw new Error(formatSupabaseError(error, 'Could not update grocery item.'));
    return mapGroceryRow(data);
  },

  async deleteGroceryItem(user, itemId) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const bucket = readLocalUserBucket(user);
      bucket.groceries = bucket.groceries.filter((g) => g.id !== itemId);
      writeLocalUserBucket(userId, bucket);
      return true;
    }

    const supabase = await getSupabaseClient();
    const { error } = await supabase
      .from('grocery_items')
      .delete()
      .eq('id', itemId)
      .eq('user_id', userId);

    if (error) throw new Error(formatSupabaseError(error, 'Could not remove grocery item.'));
    return true;
  },

  async clearCheckedGroceries(user, checkedIds) {
    if (!checkedIds.length) return true;
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const idSet = new Set(checkedIds);
      const bucket = readLocalUserBucket(user);
      bucket.groceries = bucket.groceries.filter((g) => !idSet.has(g.id));
      writeLocalUserBucket(userId, bucket);
      return true;
    }

    const supabase = await getSupabaseClient();
    const { error } = await supabase
      .from('grocery_items')
      .delete()
      .eq('user_id', userId)
      .in('id', checkedIds);

    if (error) throw new Error(formatSupabaseError(error, 'Could not clear checked items.'));
    return true;
  },

  // ===========================================================================
  // Salary Allocation Snapshots (`public.allocations`)
  // ===========================================================================
  async saveAllocationSnapshot(user, snapshot) {
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const now = new Date().toISOString();
      const record = {
        ...snapshot,
        id: generateId('alloc'),
        userId,
        createdAt: now,
        updatedAt: now,
      };
      const bucket = readLocalUserBucket(user);
      bucket.allocations = [record, ...(bucket.allocations || [])];
      writeLocalUserBucket(userId, bucket);
      return record;
    }

    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from('allocations')
      .insert({
        user_id: userId,
        month: snapshot.month,
        year: snapshot.year,
        currency: snapshot.currency || 'SGD',
        framework: snapshot.framework,
        monthly_salary: snapshot.monthlySalary,
        base_balance: snapshot.baseBalance,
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
    const userId = user.uid;

    if (!useLiveSupabase(user)) {
      const bucket = readLocalUserBucket(user);
      bucket.allocations = (bucket.allocations || []).filter((a) => a.id !== allocationId);
      writeLocalUserBucket(userId, bucket);
      return true;
    }

    const supabase = await getSupabaseClient();
    const { error } = await supabase
      .from('allocations')
      .delete()
      .eq('id', allocationId)
      .eq('user_id', userId);

    if (error) throw new Error(formatSupabaseError(error, 'Could not delete snapshot.'));
    return true;
  },

  async resetDemoData(user) {
    if (useLiveSupabase(user)) return null;
    const fresh = buildDemoSeedData(user.uid);
    writeLocalUserBucket(user.uid, fresh);
    return fresh;
  },
};
