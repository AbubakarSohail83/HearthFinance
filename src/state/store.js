import { authService } from '../services/authService.js';
import { dataService } from '../services/dataService.js';
import { findCategoryBySlug, getTodayIso } from '../utils/format.js';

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
      allocatorStep: 1,
      mobileMenuOpen: false,
      modal: null,
      toasts: [],
    };

    window.addEventListener('hashchange', () => {
      const next = this.readRouteFromHash();
      if (next !== this.state.route) {
        this.setState({ route: next, mobileMenuOpen: false });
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

  notify() {
    this.listeners.forEach((fn) => fn(this.state));
  }

  setState(patch) {
    this.state = { ...this.state, ...patch };
    this.notify();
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
        month: this.state.selectedMonth,
      };
    }
    this.setState(patch);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  toast(message, tone = 'success') {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.setState({ toasts: [...this.state.toasts, { id, message, tone }] });
    setTimeout(() => {
      this.dismissToast(id);
    }, 4500);
  }

  dismissToast(id) {
    this.setState({ toasts: this.state.toasts.filter((t) => t.id !== id) });
  }

  openModal(type, payload = null) {
    this.setState({ modal: { type, payload }, mobileMenuOpen: false });
  }

  closeModal() {
    this.setState({ modal: null });
  }

  async initAuth() {
    await authService.subscribe(async (user, meta = {}) => {
      if (meta.passwordRecovery) {
        this.setState({
          authReady: true,
          passwordRecovery: true,
          loadingWorkspace: false,
          user,
        });
        return;
      }

      if (!user) {
        this.setState({
          authReady: true,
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
        });
        return;
      }

      // Skip reload if already loaded for the same user & mode
      if (
        this.state.user?.uid === user.uid &&
        Boolean(this.state.user?.isDemo) === Boolean(user.isDemo) &&
        this.state.profile &&
        !this.state.workspaceError
      ) {
        this.setState({ authReady: true, passwordRecovery: false });
        return;
      }

      this.setState({
        user,
        authReady: true,
        passwordRecovery: false,
        loadingWorkspace: true,
        workspaceError: '',
      });

      try {
        const workspace = await dataService.loadUserWorkspace(user);
        const preferredTheme = workspace.profile?.theme || this.state.theme;
        applyThemeToDom(preferredTheme);
        this.setState({
          loadingWorkspace: false,
          workspaceError: '',
          profile: workspace.profile,
          categories: workspace.categories,
          expenses: workspace.expenses,
          wishlist: workspace.wishlist,
          groceries: workspace.groceries,
          allocations: workspace.allocations,
          theme: preferredTheme,
        });
      } catch (err) {
        const msg = err.message || 'Could not load your financial workspace.';
        this.setState({ loadingWorkspace: false, workspaceError: msg });
        this.toast(msg, 'error');
      }
    });
  }

  async reloadWorkspace() {
    if (!this.state.user) return;
    this.setState({ loadingWorkspace: true, workspaceError: '' });
    try {
      const workspace = await dataService.loadUserWorkspace(this.state.user);
      this.setState({
        loadingWorkspace: false,
        workspaceError: '',
        profile: workspace.profile,
        categories: workspace.categories,
        expenses: workspace.expenses,
        wishlist: workspace.wishlist,
        groceries: workspace.groceries,
        allocations: workspace.allocations,
      });
      this.toast('Workspace synced with Supabase.');
    } catch (err) {
      const msg = err.message || 'Could not load workspace.';
      this.setState({ loadingWorkspace: false, workspaceError: msg });
      this.toast(msg, 'error');
    }
  }

  async toggleTheme() {
    const next = this.state.theme === 'dark' ? 'light' : 'dark';
    applyThemeToDom(next);
    this.setState({ theme: next });
    if (this.state.user?.uid && this.state.profile) {
      try {
        const updated = await dataService.updateProfile(this.state.user, { theme: next });
        this.setState({ profile: updated });
      } catch {
        // Local theme already applied
      }
    }
  }

  async updateProfile(patch, silent = false) {
    if (!this.state.user?.uid) return null;
    const updated = await dataService.updateProfile(this.state.user, patch);
    if (patch.theme) applyThemeToDom(patch.theme);
    this.setState({
      profile: updated,
      ...(patch.theme ? { theme: patch.theme } : {}),
    });
    if (!silent) this.toast('Preferences saved.');
    return updated;
  }

  // Expenses actions
  async addExpense(payload) {
    const created = await dataService.createExpense(this.state.user, payload);
    const expenses = [created, ...this.state.expenses].sort((a, b) =>
      a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.createdAt < b.createdAt ? 1 : -1)
    );
    this.setState({ expenses });
    return created;
  }

  async editExpense(id, patch) {
    const updated = await dataService.updateExpense(this.state.user, id, patch);
    const expenses = this.state.expenses
      .map((e) => (e.id === id ? updated : e))
      .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.createdAt < b.createdAt ? 1 : -1)));
    this.setState({ expenses });
    return updated;
  }

  async removeExpense(id) {
    await dataService.deleteExpense(this.state.user, id);
    this.setState({ expenses: this.state.expenses.filter((e) => e.id !== id) });
    this.toast('Expense removed.', 'info');
  }

  // Categories actions
  async addCategory(payload) {
    const created = await dataService.createCategory(this.state.user, payload);
    this.setState({ categories: [...this.state.categories, created] });
    this.toast(`Category "${created.name}" created.`);
    return created;
  }

  async editCategory(id, patch) {
    const updated = await dataService.updateCategory(this.state.user, id, patch);
    this.setState({
      categories: this.state.categories.map((c) => (c.id === id ? updated : c)),
    });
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
    this.setState({
      categories: this.state.categories.filter((c) => c.id !== id),
      expenses,
    });
    this.toast('Custom category deleted.', 'info');
  }

  // Wishlist actions
  async addWishlistItem(payload) {
    const created = await dataService.createWishlistItem(this.state.user, payload);
    this.setState({ wishlist: [created, ...this.state.wishlist] });
    this.toast(`Added "${created.name}" to Things to Buy.`);
    return created;
  }

  async editWishlistItem(id, patch) {
    const updated = await dataService.updateWishlistItem(this.state.user, id, patch);
    this.setState({
      wishlist: this.state.wishlist.map((w) => (w.id === id ? updated : w)),
    });
    return updated;
  }

  async removeWishlistItem(id) {
    await dataService.deleteWishlistItem(this.state.user, id);
    this.setState({ wishlist: this.state.wishlist.filter((w) => w.id !== id) });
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

  // Groceries actions
  async addGroceryItem(payload) {
    const created = await dataService.createGroceryItem(this.state.user, payload);
    this.setState({ groceries: [created, ...this.state.groceries] });
    return created;
  }

  async toggleGroceryItem(item) {
    const updated = await dataService.updateGroceryItem(this.state.user, item.id, {
      checked: !item.checked,
    });
    this.setState({
      groceries: this.state.groceries.map((g) => (g.id === item.id ? updated : g)),
    });
  }

  async removeGroceryItem(id) {
    await dataService.deleteGroceryItem(this.state.user, id);
    this.setState({ groceries: this.state.groceries.filter((g) => g.id !== id) });
  }

  async clearCheckedGroceries() {
    const checkedIds = this.state.groceries.filter((g) => g.checked).map((g) => g.id);
    if (!checkedIds.length) return;
    await dataService.clearCheckedGroceries(this.state.user, checkedIds);
    const idSet = new Set(checkedIds);
    this.setState({ groceries: this.state.groceries.filter((g) => !idSet.has(g.id)) });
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
        this.setState({ groceries: this.state.groceries.filter((g) => !idSet.has(g.id)) });
      }
    }
    this.toast('Grocery trip logged straight into Food!');
  }

  // Allocations actions
  async saveAllocation(snapshot) {
    const saved = await dataService.saveAllocationSnapshot(this.state.user, snapshot);
    this.setState({ allocations: [saved, ...this.state.allocations] });
    this.toast('Monthly allocation plan saved to history.');
    return saved;
  }

  async removeAllocation(id) {
    await dataService.deleteAllocationSnapshot(this.state.user, id);
    this.setState({ allocations: this.state.allocations.filter((a) => a.id !== id) });
    this.toast('Saved allocation removed.', 'info');
  }

  async resetDemoWorkspace() {
    if (!this.state.user?.uid) return;
    const fresh = await dataService.resetDemoData(this.state.user);
    if (fresh) {
      this.setState({
        profile: fresh.profile,
        categories: fresh.categories,
        expenses: fresh.expenses,
        wishlist: fresh.wishlist,
        groceries: fresh.groceries,
        allocations: fresh.allocations,
      });
      this.toast('Demo workspace restored to default sample SGD data.');
    }
  }
}

export const store = new AppStore();
