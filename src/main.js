import { store } from './state/store.js';
import { renderAuthPage, bindAuthPageEvents } from './ui/pages/AuthPage.js';
import { renderAppShell, bindShellEvents } from './ui/components/AppShell.js';
import { renderToasts } from './ui/components/Toast.js';
import { renderExpenseModal, bindExpenseModalEvents } from './ui/components/ExpenseModal.js';
import {
  renderCategoryManagerModal,
  bindCategoryManagerEvents,
  resetCategoryDraft,
} from './ui/components/CategoryManagerModal.js';
import { renderProfileModal, bindProfileModalEvents } from './ui/components/ProfileModal.js';
import { renderDashboardPage, bindDashboardEvents } from './ui/pages/DashboardPage.js';
import { renderExpensesPage, bindExpensesEvents } from './ui/pages/ExpensesPage.js';
import { renderAnalyticsPage, bindAnalyticsEvents } from './ui/pages/AnalyticsPage.js';
import {
  renderWishlistPage,
  bindWishlistEvents,
  renderWishlistConvertModal,
  bindWishlistConvertEvents,
} from './ui/pages/WishlistPage.js';
import {
  renderGroceriesPage,
  bindGroceriesEvents,
  renderGroceryLogModal,
  bindGroceryLogEvents,
} from './ui/pages/GroceriesPage.js';
import { renderAllocatorPage, bindAllocatorEvents } from './ui/pages/AllocatorPage.js';

const appRoot = document.getElementById('app');

function renderActivePage(state) {
  switch (state.route) {
    case 'expenses':
      return renderExpensesPage(state);
    case 'analytics':
      return renderAnalyticsPage(state);
    case 'wishlist':
      return renderWishlistPage(state);
    case 'groceries':
      return renderGroceriesPage(state);
    case 'allocator':
      return renderAllocatorPage(state);
    case 'dashboard':
    default:
      return renderDashboardPage(state);
  }
}

function bindActivePage(root, state) {
  switch (state.route) {
    case 'expenses':
      bindExpensesEvents(root, state);
      break;
    case 'analytics':
      bindAnalyticsEvents(root, state);
      break;
    case 'wishlist':
      bindWishlistEvents(root, state);
      break;
    case 'groceries':
      bindGroceriesEvents(root, state);
      break;
    case 'allocator':
      bindAllocatorEvents(root, state);
      break;
    case 'dashboard':
    default:
      bindDashboardEvents(root, state);
      break;
  }
}

function renderActiveModal(state) {
  if (!state.modal) return '';
  switch (state.modal.type) {
    case 'expense':
      return renderExpenseModal(state);
    case 'categories':
      return renderCategoryManagerModal(state);
    case 'profile':
      return renderProfileModal(state);
    case 'wishlist-convert':
      return renderWishlistConvertModal(state);
    case 'grocery-log':
      return renderGroceryLogModal(state);
    default:
      return '';
  }
}

function bindActiveModal(root, state) {
  if (!state.modal) return;
  const close = () => {
    if (state.modal.type === 'categories') resetCategoryDraft();
    store.closeModal();
  };

  root.querySelectorAll('[data-action="close-modal"]').forEach((btn) => {
    btn.addEventListener('click', close);
  });

  const backdrop = root.querySelector('[data-modal-backdrop="true"]');
  if (backdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
  }

  switch (state.modal.type) {
    case 'expense':
      bindExpenseModalEvents(root, state);
      break;
    case 'categories':
      bindCategoryManagerEvents(root, state);
      break;
    case 'profile':
      bindProfileModalEvents(root, state);
      break;
    case 'wishlist-convert':
      bindWishlistConvertEvents(root, state);
      break;
    case 'grocery-log':
      bindGroceryLogEvents(root, state);
      break;
    default:
      break;
  }
}

function render(state) {
  if (!state.authReady) {
    appRoot.innerHTML = `
      <div style="min-height:100vh;display:grid;place-items:center;padding:24px;">
        <div style="text-align:center;">
          <div class="brand-mark" style="margin:0 auto 14px;width:44px;height:44px;font-size:1.45rem;">H</div>
          <div class="section-title">Opening Hearth...</div>
        </div>
      </div>
    `;
    return;
  }

  // Strict route guard: unauthenticated users (or active password recovery flow) see AuthPage
  if (!state.user || state.passwordRecovery) {
    appRoot.innerHTML = `${renderAuthPage(state)}${renderToasts(state.toasts)}`;
    bindCommonEvents(appRoot);
    bindAuthPageEvents(appRoot);
    return;
  }

  const blocked = state.loadingWorkspace || Boolean(state.workspaceError);
  const pageMarkup = blocked ? '' : renderActivePage(state);
  const modalMarkup = blocked ? '' : renderActiveModal(state);

  appRoot.innerHTML = `
    ${renderAppShell(state, pageMarkup)}
    ${modalMarkup}
    ${renderToasts(state.toasts)}
  `;

  bindCommonEvents(appRoot);
  bindShellEvents(appRoot);
  if (!blocked) {
    bindActivePage(appRoot, state);
    bindActiveModal(appRoot, state);
  }
}

function bindCommonEvents(root) {
  root.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
    btn.addEventListener('click', () => store.toggleTheme());
  });
}

// Global Escape key closes modal or mobile drawer
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (store.state.modal) {
      if (store.state.modal.type === 'categories') resetCategoryDraft();
      store.closeModal();
    } else if (store.state.mobileMenuOpen) {
      store.setState({ mobileMenuOpen: false });
    }
  }
});

store.subscribe(render);
render(store.state);
store.initAuth();
