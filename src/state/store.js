import { authService } from '../services/authService.js';
import { dataService } from '../services/dataService.js';
import { normalizeBankAccounts, normalizeGoalsList } from '../data/defaults.js';
import { findCategoryBySlug, generateId, getTodayIso } from '../utils/format.js';

const THEME_STORAGE_KEY = 'hearth_theme_pref';
const VALID_ROUTES = ['dashboard', 'expenses', 'analytics', 'wishlist', 'groceries', 'allocator'];

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore
  }
  return 'light';
}

function applyThemeToDom(theme) {
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme === 'dark' ? 'dark' : 'light');
  } catch {
    // ignore
  }
}

class AppStore {
  constructor() {
    this.listeners = new Set();
    const initialTheme = getSavedTheme();
    applyThemeToDom(initialTheme);

    this.state = {
      authReady: false,
      configError: '',
      passwordRecovery: false,
      loadingWorkspace: false,
      workspaceError: '',
      user: null,
      profile: null,
      categories: [],
      expenses: [],
      wishlist: [],
      groceries: [],
      allocations: [],
      theme: initialTheme,
      route: this.readRouteFromHash(),
      dashboardTab: 'monthly', // 'monthly' | 'wealth'
      goalHorizonFilter: 'all', // 'all' | 'short' | 'long'
      goalCategoryFilter: 'all', // 'all' | 'must-have' | 'milestone' | 'wealth' | 'want'
      selectedMonth: getTodayIso().slice(0, 7),
      expenseFilters: {
        search: '',
        categoryId: 'all',
        paymentMethod: 'all',
        month: getTodayIso().slice(0, 7),
        sortBy: 'date_desc',
      },
      analyticsRange: 6,
      groceriesGroupByAisle: true,
      wishlistFilterStatus: 'pending',
      wishlistFilterPriority: 'all',
      allocatorStep: 1, // 1..5 guided funnel
      mobileMenuOpen: false,
      modal: null,
      toasts: [],
    };

    window.addEventListener('hashchange', () => {
      const next = this.readRouteFromHash();
      if (next !== this.state.route) {
        this.setState({ route: next, mobileMenuOpen: false }, 'page');
      }
    });
  }

  readRouteFromHash() {
    const raw = (window.location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return VALID_ROUTES.includes(raw) ? raw : 'dashboard';
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(scope = 'page') {
    this.listeners.forEach((fn) => fn(this.state, scope));
  }

  setState(patch, scope = 'page') {
    this.state = { ...this.state, ...patch };
    this.notify(scope);
  }

  navigate(route, options = {}) {
    if (!VALID_ROUTES.includes(route)) route = 'dashboard';
    if (window.location.hash !== `#/${route}`) {
      window.location.hash = `#/${route}`;
    }
    const patch = { route, mobileMenuOpen: false };
    if (options.expenseCategoryId) {
      patch.expenseFilters = {
        ...this.state.expenseFilters,
        categoryId: options.expenseCategoryId,
        month: options.expenseMonthFilter || this.state.selectedMonth,
      };
    }
    if (options.allocatorStep) {
      patch.allocatorStep = options.allocatorStep;
    }
    if (options.dashboardTab) {
      patch.dashboardTab = options.dashboardTab;
    }
    this.setState(patch, 'page');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  toast(message, tone = 'success') {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.state = { ...this.state, toasts: [...this.state.toasts, { id, message, tone }] };
    this.notify('toasts');
    setTimeout(() => {
      this.dismissToast(id);
    }, 4200);
  }

  dismissToast(id) {
    if (!this.state.toasts.some((t) => t.id === id)) return;
    this.state = { ...this.state, toasts: this.state.toasts.filter((t) => t.id !== id) };
    this.notify('toasts');
  }

  openModal(type, payload = null) {
    this.setState({ modal: { type, payload }, mobileMenuOpen: false }, 'modal');
  }

  closeModal() {
    this.setState({ modal: null }, 'modal');
  }

  async initAuth() {
    await authService.subscribe(async (user, meta = {}) => {
      if (meta.configError) {
        this.setState({ authReady: true, configError: meta.configError, user: null }, 'all');
        return;
      }

      if (meta.passwordRecovery) {
        this.setState(
          { authReady: true, configError: '', passwordRecovery: true, loadingWorkspace: false, user },
          'all'
        );
        return;
      }

      if (!user) {
        this.setState(
          {
            authReady: true,
            configError: '',
            passwordRecovery: false,
            loadingWorkspace: false,
            workspaceError: '',
            user: null,
            profile: null,
            categories: [],
            expenses: [],
            wishlist: [],
            groceries: [],
            allocations: [],
            modal: null,
          },
          'all'
        );
        return;
      }

      if (this.state.user?.uid === user.uid && this.state.profile && !this.state.workspaceError) {
        this.setState({ authReady: true, passwordRecovery: false }, 'page');
        return;
      }

      this.setState(
        {
          user,
          authReady: true,
          configError: '',
          passwordRecovery: false,
          loadingWorkspace: true,
          workspaceError: '',
        },
        'all'
      );

      try {
        const workspace = await dataService.loadUserWorkspace(user);
        const preferredTheme = workspace.profile?.theme || this.state.theme;
        applyThemeToDom(preferredTheme);
        this.setState(
          {
            loadingWorkspace: false,
            workspaceError: '',
            profile: workspace.profile,
            categories: workspace.categories,
            expenses: workspace.expenses,
            wishlist: workspace.wishlist,
            groceries: workspace.groceries,
            allocations: workspace.allocations,
            theme: preferredTheme,
          },
          'all'
        );
      } catch (err) {
        const msg = err.message || 'Could not load your financial workspace.';
        this.setState({ loadingWorkspace: false, workspaceError: msg }, 'all');
        this.toast(msg, 'error');
      }
    });
  }

  async reloadWorkspace() {
    if (!this.state.user) return;
    this.setState({ loadingWorkspace: true, workspaceError: '' }, 'page');
    try {
      const workspace = await dataService.loadUserWorkspace(this.state.user);
      this.setState(
        {
          loadingWorkspace: false,
          workspaceError: '',
          profile: workspace.profile,
          categories: workspace.categories,
          expenses: workspace.expenses,
          wishlist: workspace.wishlist,
          groceries: workspace.groceries,
          allocations: workspace.allocations,
        },
        'all'
      );
      this.toast('Workspace synced.');
    } catch (err) {
      const msg = err.message || 'Could not load workspace.';
      this.setState({ loadingWorkspace: false, workspaceError: msg }, 'page');
      this.toast(msg, 'error');
    }
  }

  async toggleTheme() {
    const next = this.state.theme === 'dark' ? 'light' : 'dark';
    applyThemeToDom(next);
    this.setState({ theme: next }, 'theme');
    if (this.state.user?.uid && this.state.profile) {
      try {
        const updated = await dataService.updateProfile(this.state.user, { theme: next });
        this.state = { ...this.state, profile: updated };
      } catch {
        // Local theme already applied
      }
    }
  }

  async updateProfile(patch, silent = false) {
    if (!this.state.user?.uid) return null;
    const updated = await dataService.updateProfile(this.state.user, patch);
    if (patch.theme) applyThemeToDom(patch.theme);
    this.state = {
      ...this.state,
      profile: updated,
      ...(patch.theme ? { theme: patch.theme } : {}),
    };
    if (!silent) {
      this.notify('page');
      this.toast('Preferences saved.');
    }
    return updated;
  }

  // Bank Accounts, Salary Cycle & Categorized Goals (persisted cleanly in profile.allocatorDraft)
  async saveSalaryCycle(salaryCycle) {
    const profile = this.state.profile || {};
    const draft = profile.allocatorDraft || {};
    await this.updateProfile(
      {
        allocatorDraft: {
          ...draft,
          salaryCycle,
        },
      },
      true
    );
    this.notify('page');
    this.toast('Salary month dates updated.');
  }

  async saveBankAccounts(bankAccounts) {
    const profile = this.state.profile || {};
    const draft = profile.allocatorDraft || {};
    const liquidCash = bankAccounts
      .filter((a) => a.type === 'checking' || a.type === 'savings')
      .reduce((s, a) => s + (Number(a.balance) || 0), 0);

    await this.updateProfile(
      {
        baseBalance: Math.round(liquidCash * 100) / 100,
        allocatorDraft: {
          ...draft,
          baseBalance: Math.round(liquidCash * 100) / 100,
          bankAccounts,
        },
      },
      true
    );
    this.notify('page');
    this.toast('Bank accounts & balances updated.');
  }

  async upsertGoal(goalInput) {
    const profile = this.state.profile || {};
    const draft = profile.allocatorDraft || {};
    const current = normalizeGoalsList(draft);
    const id = goalInput.id || generateId('goal');
    const clean = {
      id,
      name: String(goalInput.name || '').trim().slice(0, 90),
      horizon: goalInput.horizon === 'long' ? 'long' : 'short',
      category: ['must-have', 'milestone', 'wealth', 'want'].includes(goalInput.category)
        ? goalInput.category
        : 'milestone',
      targetAmount: Math.max(1, Math.round((Number(goalInput.targetAmount) || 0) * 100) / 100),
      savedAmount: Math.max(0, Math.round((Number(goalInput.savedAmount) || 0) * 100) / 100),
      months: Math.max(1, Math.round(Number(goalInput.months) || 12)),
    };

    const exists = current.some((g) => g.id === id);
    const nextList = exists ? current.map((g) => (g.id === id ? clean : g)) : [clean, ...current];

    await this.updateProfile({ allocatorDraft: { ...draft, goalsList: nextList } }, true);
    this.notify('page');
    this.toast(exists ? `Updated "${clean.name}".` : `Goal "${clean.name}" added.`);
    return clean;
  }

  async topUpGoal(goalId, addAmount) {
    const profile = this.state.profile || {};
    const draft = profile.allocatorDraft || {};
    const current = normalizeGoalsList(draft);
    let achievedNow = null;

    const nextList = current.map((g) => {
      if (g.id !== goalId) return g;
      const wasDone = g.savedAmount >= g.targetAmount;
      const nextSaved = Math.max(0, Math.round((g.savedAmount + Number(addAmount || 0)) * 100) / 100);
      if (!wasDone && nextSaved >= g.targetAmount) achievedNow = g.name;
      return { ...g, savedAmount: nextSaved };
    });

    await this.updateProfile({ allocatorDraft: { ...draft, goalsList: nextList } }, true);
    this.notify('page');
    if (achievedNow) {
      this.toast(`Goal achieved: "${achievedNow}"! Congratulations!`);
    } else {
      this.toast('Goal progress updated.');
    }
  }

  async removeGoal(goalId) {
    const profile = this.state.profile || {};
    const draft = profile.allocatorDraft || {};
    const nextList = normalizeGoalsList(draft).filter((g) => g.id !== goalId);
    await this.updateProfile({ allocatorDraft: { ...draft, goalsList: nextList } }, true);
    this.notify('page');
    this.toast('Goal removed.', 'info');
  }

  getBankAccounts() {
    return normalizeBankAccounts(this.state.profile || {});
  }

  getGoalsList() {
    return normalizeGoalsList(this.state.profile?.allocatorDraft || {});
  }

  // Expenses
  async addExpense(payload) {
    const created = await dataService.createExpense(this.state.user, payload);
    const expenses = [created, ...this.state.expenses].sort((a, b) =>
      a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.createdAt < b.createdAt ? 1 : -1)
    );
    this.setState({ expenses }, 'page');
    return created;
  }

  async editExpense(id, patch) {
    const updated = await dataService.updateExpense(this.state.user, id, patch);
    const expenses = this.state.expenses
      .map((e) => (e.id === id ? updated : e))
      .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.createdAt < b.createdAt ? 1 : -1)));
    this.setState({ expenses }, 'page');
    return updated;
  }

  async removeExpense(id) {
    await dataService.deleteExpense(this.state.user, id);
    this.setState({ expenses: this.state.expenses.filter((e) => e.id !== id) }, 'page');
    this.toast('Expense removed.', 'info');
  }

  // Categories
  async addCategory(payload) {
    const created = await dataService.createCategory(this.state.user, payload);
    this.setState({ categories: [...this.state.categories, created] }, 'all');
    this.toast(`Category "${created.name}" created.`);
    return created;
  }

  async editCategory(id, patch) {
    const updated = await dataService.updateCategory(this.state.user, id, patch);
    this.setState(
      { categories: this.state.categories.map((c) => (c.id === id ? updated : c)) },
      'all'
    );
    this.toast(`Category "${updated.name}" updated.`);
    return updated;
  }

  async removeCategory(id) {
    const homeMisc = findCategoryBySlug(this.state.categories, 'cat_home_misc', 'Home Misc');
    const fallbackId = homeMisc?.id || null;
    await dataService.deleteCategory(this.state.user, id, fallbackId);
    const expenses = this.state.expenses.map((e) =>
      e.categoryId === id ? { ...e, categoryId: fallbackId } : e
    );
    this.setState(
      { categories: this.state.categories.filter((c) => c.id !== id), expenses },
      'all'
    );
    this.toast('Custom category deleted.', 'info');
  }

  // Wishlist
  async addWishlistItem(payload) {
    const created = await dataService.createWishlistItem(this.state.user, payload);
    this.setState({ wishlist: [created, ...this.state.wishlist] }, 'page');
    this.toast(`Added "${created.name}" to Things to Buy.`);
    return created;
  }

  async editWishlistItem(id, patch) {
    const updated = await dataService.updateWishlistItem(this.state.user, id, patch);
    this.setState(
      { wishlist: this.state.wishlist.map((w) => (w.id === id ? updated : w)) },
      'page'
    );
    return updated;
  }

  async removeWishlistItem(id) {
    await dataService.deleteWishlistItem(this.state.user, id);
    this.setState({ wishlist: this.state.wishlist.filter((w) => w.id !== id) }, 'page');
    this.toast('Wishlist item removed.', 'info');
  }

  async purchaseWishlistItem(item, { convertToExpense, finalAmount, categoryId, date, paymentMethod, note }) {
    let linkedExpenseId = null;
    if (convertToExpense) {
      const expense = await this.addExpense({
        amount: finalAmount,
        categoryId,
        date,
        paymentMethod,
        note: note || `Wishlist purchase: ${item.name}`,
        source: 'wishlist',
      });
      linkedExpenseId = expense.id;
    }

    const updated = await this.editWishlistItem(item.id, {
      status: 'bought',
      purchasedAt: new Date().toISOString(),
      linkedExpenseId,
    });
    this.toast(
      convertToExpense
        ? `Marked "${item.name}" as bought and logged to Daily Expenses.`
        : `Marked "${item.name}" as purchased.`
    );
    return updated;
  }

  // Groceries
  async addGroceryItem(payload) {
    const created = await dataService.createGroceryItem(this.state.user, payload);
    this.setState({ groceries: [created, ...this.state.groceries] }, 'page');
    return created;
  }

  async toggleGroceryItem(item) {
    const updated = await dataService.updateGroceryItem(this.state.user, item.id, {
      checked: !item.checked,
    });
    this.setState(
      { groceries: this.state.groceries.map((g) => (g.id === item.id ? updated : g)) },
      'page'
    );
  }

  async removeGroceryItem(id) {
    await dataService.deleteGroceryItem(this.state.user, id);
    this.setState({ groceries: this.state.groceries.filter((g) => g.id !== id) }, 'page');
  }

  async clearCheckedGroceries() {
    const checkedIds = this.state.groceries.filter((g) => g.checked).map((g) => g.id);
    if (!checkedIds.length) return;
    await dataService.clearCheckedGroceries(this.state.user, checkedIds);
    const idSet = new Set(checkedIds);
    this.setState({ groceries: this.state.groceries.filter((g) => !idSet.has(g.id)) }, 'page');
    this.toast(`Cleared ${checkedIds.length} checked item${checkedIds.length > 1 ? 's' : ''}.`, 'info');
  }

  async logGroceryTripToFood({ amount, date, paymentMethod, note, clearChecked }) {
    const foodCat =
      findCategoryBySlug(this.state.categories, 'cat_food', 'Food') ||
      this.state.categories[0];

    await this.addExpense({
      amount,
      categoryId: foodCat?.id || null,
      date,
      paymentMethod,
      note: note || 'Grocery run',
      source: 'grocery',
    });

    if (clearChecked) {
      const checkedIds = this.state.groceries.filter((g) => g.checked).map((g) => g.id);
      if (checkedIds.length) {
        await dataService.clearCheckedGroceries(this.state.user, checkedIds);
        const idSet = new Set(checkedIds);
        this.setState({ groceries: this.state.groceries.filter((g) => !idSet.has(g.id)) }, 'page');
      }
    }
    this.toast('Grocery trip logged straight into Food!');
  }

  // Allocations
  async saveAllocation(snapshot) {
    const saved = await dataService.saveAllocationSnapshot(this.state.user, snapshot);
    this.setState({ allocations: [saved, ...this.state.allocations] }, 'page');
    this.toast('Monthly allocation plan saved to history.');
    return saved;
  }

  async removeAllocation(id) {
    await dataService.deleteAllocationSnapshot(this.state.user, id);
    this.setState({ allocations: this.state.allocations.filter((a) => a.id !== id) }, 'page');
    this.toast('Saved allocation removed.', 'info');
  }
}

export const store = new AppStore();
