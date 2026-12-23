import { authService } from '../../services/authService.js';
import { escapeHtml } from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { store } from '../../state/store.js';
import { resetAuthView } from '../pages/AuthPage.js';

const PRIMARY_NAV = [
  { id: 'dashboard', label: 'Overview', icon: 'dashboard' },
  { id: 'expenses', label: 'Daily Expenses', icon: 'receipt' },
  { id: 'analytics', label: 'Trends & Analytics', icon: 'chart' },
];

const PLANNING_NAV = [
  { id: 'allocator', label: 'Salary & Tax Planner', icon: 'compass' },
  { id: 'wishlist', label: 'Things to Buy', icon: 'bookmark' },
  { id: 'groceries', label: 'Grocery Run', icon: 'cart' },
];

function getInitials(name = 'U') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function renderAppShell(state, pageMarkup) {
  const isLive = authService.isLiveMode() && !state.user?.isDemo;
  const isDark = state.theme === 'dark';
  const displayName = state.profile?.displayName || state.user?.displayName || 'Member';
  const email = state.profile?.email || state.user?.email || '';
  const pendingWishCount = state.wishlist.filter((w) => w.status === 'pending').length;
  const remainingGroceryCount = state.groceries.filter((g) => !g.checked).length;

  const navBadge = (id) => {
    if (id === 'wishlist' && pendingWishCount > 0) return `<span class="nav-badge num">${pendingWishCount}</span>`;
    if (id === 'groceries' && remainingGroceryCount > 0)
      return `<span class="nav-badge num">${remainingGroceryCount}</span>`;
    return '';
  };

  const renderNavBtn = (item) => `
    <button type="button" class="nav-item ${state.route === item.id ? 'active' : ''}" data-nav="${item.id}">
      ${icon(item.icon, 18)}
      <span>${item.label}</span>
      ${navBadge(item.id)}
    </button>
  `;

  return `
    <div class="app-shell">
      <!-- Desktop Sidebar -->
      <aside class="sidebar" aria-label="Primary navigation">
        <div class="brand-lockup">
          <div class="brand-mark">H</div>
          <div>
            <div class="brand-name">Hearth</div>
            <div class="brand-tag">Budget &amp; Wealth Ledger</div>
          </div>
        </div>

        <div class="sidebar-cta">
          <button type="button" class="btn btn-primary btn-block" data-action="quick-add-expense">
            ${icon('plus', 17)}
            <span>Log Expense</span>
          </button>
        </div>

        <div class="nav-section-label">Daily Money</div>
        <nav class="nav-list">
          ${PRIMARY_NAV.map(renderNavBtn).join('')}
        </nav>

        <div class="nav-section-label">Planning &amp; Lists</div>
        <nav class="nav-list">
          ${PLANNING_NAV.map(renderNavBtn).join('')}
        </nav>

        <div class="sidebar-footer">
          <div class="mode-pill" title="${
            isLive ? 'Synced live with Supabase Postgres (RLS enabled)' : 'Local browser sandbox with sample SGD data'
          }">
            <span style="display:flex;align-items:center;gap:7px;">
              <span class="mode-dot ${isLive ? 'live' : ''}"></span>
              ${isLive ? 'Supabase Live' : 'Local Demo Mode'}
            </span>
            <span class="num" style="color:var(--ink-muted);">${escapeHtml(state.profile?.currency || 'SGD')}</span>
          </div>

          <button type="button" class="user-card" data-action="open-profile" title="Profile & Preferences">
            <div class="user-avatar">${escapeHtml(getInitials(displayName))}</div>
            <div class="user-meta">
              <div class="user-meta-name">${escapeHtml(displayName)}</div>
              <div class="user-meta-email">${escapeHtml(email)}</div>
            </div>
            ${icon('settings', 15)}
          </button>

          <div class="sidebar-util-row">
            <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-theme" title="Toggle Light or Dark theme">
              ${icon(isDark ? 'sun' : 'moon', 15)}
              <span>${isDark ? 'Light' : 'Dark'}</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="logout" title="Sign out">
              ${icon('logout', 15)}
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      <!-- Main Column -->
      <div class="main-wrapper">
        <!-- Mobile Top Bar -->
        <header class="mobile-topbar">
          <div style="display:flex;align-items:center;gap:9px;">
            <div class="brand-mark" style="width:30px;height:30px;font-size:1rem;border-radius:9px;">H</div>
            <span class="brand-name" style="font-size:1.15rem;">Hearth</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" data-action="quick-add-expense">
              ${icon('plus', 15)}
              <span>Add</span>
            </button>
            <button type="button" class="btn btn-secondary btn-icon-sm" data-action="toggle-theme" aria-label="Toggle Theme">
              ${icon(isDark ? 'sun' : 'moon', 16)}
            </button>
          </div>
        </header>

        <main class="main-content">
          ${
            state.loadingWorkspace
              ? `<div class="card" style="text-align:center;padding:64px 24px;">
                  <div class="section-title">Loading your private ledger...</div>
                  <p class="secondary" style="margin-top:8px;">Fetching your categories, expenses, and goals.</p>
                </div>`
              : state.workspaceError
              ? `<div class="card" style="max-width:620px;margin:24px auto;">
                  <div class="alert-box alert-terracotta" style="margin-bottom:16px;">
                    ${icon('alert', 18)}
                    <div>
                      <strong>Database Setup Needed</strong>
                      <div style="margin-top:4px;">${escapeHtml(state.workspaceError)}</div>
                    </div>
                  </div>
                  <p class="secondary" style="font-size:0.875rem;line-height:1.55;margin-bottom:18px;">
                    Make sure you have executed <code>supabase/schema.sql</code> in your Supabase Dashboard (<strong>SQL Editor → New Query → Run</strong>), then retry syncing.
                  </p>
                  <div style="display:flex;gap:10px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary" data-action="retry-workspace">Retry Connection</button>
                    <button type="button" class="btn btn-secondary" data-action="logout">Sign Out</button>
                  </div>
                </div>`
              : pageMarkup
          }
        </main>
      </div>

      <!-- Mobile Bottom Navigation -->
      <nav class="mobile-bottom-nav" aria-label="Mobile navigation">
        <button type="button" class="mobile-nav-btn ${state.route === 'dashboard' ? 'active' : ''}" data-nav="dashboard">
          ${icon('dashboard', 20)}
          <span>Home</span>
        </button>
        <button type="button" class="mobile-nav-btn ${state.route === 'expenses' ? 'active' : ''}" data-nav="expenses">
          ${icon('receipt', 20)}
          <span>Expenses</span>
        </button>
        <button type="button" class="mobile-nav-btn ${state.route === 'allocator' ? 'active' : ''}" data-nav="allocator">
          ${icon('compass', 20)}
          <span>Planner</span>
        </button>
        <button type="button" class="mobile-nav-btn ${state.route === 'groceries' ? 'active' : ''}" data-nav="groceries">
          ${icon('cart', 20)}
          <span>Groceries</span>
        </button>
        <button type="button" class="mobile-nav-btn ${state.mobileMenuOpen ? 'active' : ''}" data-action="toggle-mobile-menu">
          ${icon('menu', 20)}
          <span>More</span>
        </button>
      </nav>

      ${
        state.mobileMenuOpen
          ? `
        <div class="mobile-drawer-backdrop" data-action="close-mobile-menu">
          <div class="mobile-drawer" data-stop-prop="true">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
              <div class="section-title">More &amp; Account</div>
              <button type="button" class="btn btn-ghost btn-icon-sm" data-action="close-mobile-menu">
                ${icon('x', 18)}
              </button>
            </div>
            <div class="nav-list" style="margin-bottom:14px;">
              <button type="button" class="nav-item ${state.route === 'analytics' ? 'active' : ''}" data-nav="analytics">
                ${icon('chart', 18)} <span>Trends &amp; Analytics</span>
              </button>
              <button type="button" class="nav-item ${state.route === 'wishlist' ? 'active' : ''}" data-nav="wishlist">
                ${icon('bookmark', 18)} <span>Things to Buy</span> ${navBadge('wishlist')}
              </button>
              <button type="button" class="nav-item" data-action="open-profile">
                ${icon('settings', 18)} <span>Profile &amp; Settings</span>
              </button>
            </div>
            <div style="display:flex;gap:10px;padding-top:12px;border-top:1px solid var(--border);">
              <button type="button" class="btn btn-secondary" style="flex:1;" data-action="toggle-theme">
                ${icon(isDark ? 'sun' : 'moon', 16)} <span>${isDark ? 'Light Mode' : 'Dark Mode'}</span>
              </button>
              <button type="button" class="btn btn-danger" style="flex:1;" data-action="logout">
                ${icon('logout', 16)} <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;
}

export function bindShellEvents(root) {
  root.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.navigate(btn.getAttribute('data-nav'));
    });
  });

  root.querySelectorAll('[data-action="quick-add-expense"]').forEach((btn) => {
    btn.addEventListener('click', () => store.openModal('expense', null));
  });

  root.querySelectorAll('[data-action="open-profile"]').forEach((btn) => {
    btn.addEventListener('click', () => store.openModal('profile', null));
  });

  root.querySelectorAll('[data-action="toggle-mobile-menu"]').forEach((btn) => {
    btn.addEventListener('click', () => store.setState({ mobileMenuOpen: !store.state.mobileMenuOpen }));
  });

  root.querySelectorAll('[data-action="close-mobile-menu"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target === el || el.tagName === 'BUTTON') {
        store.setState({ mobileMenuOpen: false });
      }
    });
  });

  root.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      resetAuthView();
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname);
      }
      await authService.logout();
      store.toast('Signed out securely.', 'info');
    });
  });

  root.querySelectorAll('[data-action="retry-workspace"]').forEach((btn) => {
    btn.addEventListener('click', () => store.reloadWorkspace());
  });
}
