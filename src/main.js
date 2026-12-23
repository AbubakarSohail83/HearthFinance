import { store } from './state/store.js';
import { initGlobalTooltips, hideTooltip } from './utils/tooltips.js';
import { escapeHtml } from './utils/format.js';
import { icon } from './utils/icons.js';
import { renderAuthPage, bindAuthPageEvents } from './ui/pages/AuthPage.js';
import { renderAppShellFrame, syncShellChrome, bindShellEvents } from './ui/components/AppShell.js';
import { renderToasts } from './ui/components/Toast.js';
import { renderExpenseModal, bindExpenseModalEvents } from './ui/components/ExpenseModal.js';
import {
  renderCategoryManagerModal,
  bindCategoryManagerEvents,
  resetCategoryDraft,
} from './ui/components/CategoryManagerModal.js';
import { renderProfileModal, bindProfileModalEvents } from './ui/components/ProfileModal.js';
import { renderGoalModal, bindGoalModalEvents } from './ui/components/GoalModal.js';
import {
  renderBankAccountsModal,
  bindBankAccountsModalEvents,
  resetBankModalDraft,
} from './ui/components/BankAccountsModal.js';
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

// Mount independent top-level slots so modals & toasts NEVER re-render the page!
appRoot.innerHTML = `
  <div id="hearth-stage"></div>
  <div id="hearth-modal"></div>
  <div id="hearth-toasts"></div>
`;

const stageEl = document.getElementById('hearth-stage');
const modalEl = document.getElementById('hearth-modal');
const toastsEl = document.getElementById('hearth-toasts');

let mountedView = null; // 'boot' | 'auth' | 'shell'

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
    case 'goal':
      return renderGoalModal(state);
    case 'banks':
      return renderBankAccountsModal(state);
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
    if (state.modal.type === 'banks') resetBankModalDraft();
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
    case 'goal':
      bindGoalModalEvents(root, state);
      break;
    case 'banks':
      bindBankAccountsModalEvents(root, state);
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

function renderToastsOnly(state) {
  toastsEl.innerHTML = renderToasts(state.toasts);
}

function renderModalOnly(state) {
  hideTooltip();
  if (!state.user || state.passwordRecovery || state.loadingWorkspace || state.workspaceError) {
    modalEl.innerHTML = '';
    return;
  }
  modalEl.innerHTML = renderActiveModal(state);
  bindActiveModal(modalEl, state);
}

function renderPageIntoShell(state) {
  const mainEl = document.getElementById('shell-main');
  if (!mainEl) return;

  if (state.loadingWorkspace) {
    mainEl.innerHTML = `
      <div class="card" style="text-align:center;padding:64px 24px;">
        <div class="section-title">Loading your private ledger...</div>
        <p class="secondary" style="margin-top:8px;">Fetching your categories, expenses, banks, and goals.</p>
      </div>
    `;
    return;
  }

  if (state.workspaceError) {
    mainEl.innerHTML = `
      <div class="card" style="max-width:620px;margin:24px auto;">
        <div class="alert-box alert-terracotta" style="margin-bottom:16px;">
          ${icon('alert', 18)}
          <div>
            <strong>Database Setup Needed</strong>
            <div style="margin-top:4px;">${escapeHtml(state.workspaceError)}</div>
          </div>
        </div>
        <p class="secondary" style="font-size:0.875rem;line-height:1.55;margin-bottom:18px;">
          Make sure you have run <code>supabase/schema.sql</code> in your Supabase Dashboard (<strong>SQL Editor &rarr; New Query &rarr; Run</strong>), then retry syncing.
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" data-action="retry-workspace">Retry Connection</button>
          <button type="button" class="btn btn-secondary" data-action="logout">Sign Out</button>
        </div>
      </div>
    `;
    mainEl.querySelector('[data-action="retry-workspace"]')?.addEventListener('click', () => store.reloadWorkspace());
    bindShellEvents(mainEl);
    return;
  }

  mainEl.innerHTML = renderActivePage(state);
  bindActivePage(mainEl, state);
}

function render(state, scope = 'all') {
  // Fast paths — never re-render the stage when only toasts, modal, or theme changed!
  if (scope === 'toasts') {
    renderToastsOnly(state);
    return;
  }
  if (scope === 'modal') {
    renderModalOnly(state);
    return;
  }
  if (scope === 'theme' && mountedView === 'shell') {
    syncShellChrome(stageEl, state);
    return;
  }

  hideTooltip();
  renderToastsOnly(state);

  if (!state.authReady) {
    if (mountedView !== 'boot') {
      mountedView = 'boot';
      stageEl.innerHTML = `
        <div style="min-height:100vh;display:grid;place-items:center;padding:24px;">
          <div style="text-align:center;">
            <div class="brand-mark" style="margin:0 auto 14px;width:44px;height:44px;font-size:1.45rem;">H</div>
            <div class="section-title">Opening Hearth...</div>
          </div>
        </div>
      `;
    }
    modalEl.innerHTML = '';
    return;
  }

  // Strict route guard: unauthenticated users (or active password recovery flow) see AuthPage
  if (!state.user || state.passwordRecovery) {
    mountedView = 'auth';
    modalEl.innerHTML = '';
    stageEl.innerHTML = renderAuthPage(state);
    stageEl.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
      btn.addEventListener('click', () => store.toggleTheme());
    });
    bindAuthPageEvents(stageEl);
    return;
  }

  // Mount persistent AppShell frame ONCE for instant zero-lag navigation
  if (mountedView !== 'shell') {
    mountedView = 'shell';
    stageEl.innerHTML = renderAppShellFrame(state);
    bindShellEvents(stageEl);
  }

  syncShellChrome(stageEl, state);
  renderPageIntoShell(state);
  if (scope === 'all') {
    renderModalOnly(state);
  }
}

// Global Escape key closes modal or mobile drawer
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (store.state.modal) {
      if (store.state.modal.type === 'categories') resetCategoryDraft();
      if (store.state.modal.type === 'banks') resetBankModalDraft();
      store.closeModal();
    } else if (store.state.mobileMenuOpen) {
      store.setState({ mobileMenuOpen: false }, 'page');
    }
  }
});

initGlobalTooltips();
store.subscribe(render);
render(store.state, 'all');
store.initAuth();
