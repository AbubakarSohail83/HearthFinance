import { PAYMENT_METHODS } from '../../config/constants.js';
import {
  escapeHtml,
  formatCurrency,
  formatDateReadable,
  formatMonthLabel,
  getActiveSalaryCycle,
  getCurrencyMeta,
  getMonthKeyFromDate,
  getRecentMonthKeys,
  getTodayIso,
  isDateInCycle,
  isValidIsoDate,
  validatePositiveAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { tip } from '../../utils/tooltips.js';
import { store } from '../../state/store.js';

function getFilteredExpenses(state) {
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const filters = state.expenseFilters;
  const query = (filters.search || '').trim().toLowerCase();
  const activeCycle = getActiveSalaryCycle(state.profile || {}, state.selectedMonth);

  return state.expenses
    .filter((exp) => {
      if (filters.month === 'salary_cycle') {
        if (!isDateInCycle(exp.date, activeCycle)) return false;
      } else if (filters.month !== 'all' && getMonthKeyFromDate(exp.date) !== filters.month) {
        return false;
      }
      if (filters.categoryId !== 'all' && exp.categoryId !== filters.categoryId) return false;
      if (filters.paymentMethod !== 'all' && exp.paymentMethod !== filters.paymentMethod) return false;
      if (query) {
        const catName = (catMap.get(exp.categoryId)?.name || '').toLowerCase();
        const note = (exp.note || '').toLowerCase();
        const pm = (exp.paymentMethod || '').toLowerCase();
        if (!catName.includes(query) && !note.includes(query) && !pm.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (filters.sortBy === 'date_asc') return a.date > b.date ? 1 : -1;
      if (filters.sortBy === 'amount_desc') return b.amount - a.amount;
      if (filters.sortBy === 'amount_asc') return a.amount - b.amount;
      return a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.createdAt < b.createdAt ? 1 : -1);
    });
}

function renderLedgerBody(state) {
  const currency = state.profile?.currency || 'SGD';
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const filters = state.expenseFilters;
  const filtered = getFilteredExpenses(state);
  const filteredTotal = filtered.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const hasActiveFilter =
    Boolean((filters.search || '').trim()) ||
    filters.categoryId !== 'all' ||
    filters.paymentMethod !== 'all' ||
    filters.month !== 'all';

  return `
    <div class="filter-summary-bar">
      <div class="num">
        Showing <strong>${filtered.length}</strong> ${filtered.length === 1 ? 'expense' : 'expenses'} &bull; Total:
        <strong style="color:var(--ink-primary);">${formatCurrency(filteredTotal, currency)}</strong>
      </div>
      ${
        hasActiveFilter
          ? `<button type="button" class="link-btn" style="font-size:0.82rem;" id="exp-reset-filters">Reset filters</button>`
          : ''
      }
    </div>

    ${
      filtered.length === 0
        ? `
      <div class="empty-state">
        <div class="empty-state-icon">${icon('receipt', 22)}</div>
        <h3>No matching expenses</h3>
        <p>Try broadening your filters or log a new expense using the fast entry bar above.</p>
        ${hasActiveFilter ? '<button type="button" class="btn btn-secondary btn-sm" id="exp-empty-reset">Show All Expenses</button>' : ''}
      </div>
    `
        : `
      <div class="tx-list">
        ${filtered
          .map((exp) => {
            const cat = catMap.get(exp.categoryId) || { name: 'Uncategorized', color: '#7D7367', icon: 'tag' };
            const sourceTag =
              exp.source === 'grocery'
                ? '<span class="badge badge-emerald" style="font-size:0.68rem;">Grocery Run</span>'
                : exp.source === 'wishlist'
                ? '<span class="badge badge-amber" style="font-size:0.68rem;">Wishlist</span>'
                : '';

            return `
            <div class="tx-row">
              <div class="cat-icon-badge" style="width:40px;height:40px;background:${escapeHtml(cat.color)}1A;color:${escapeHtml(cat.color)};">
                ${icon(cat.icon, 18)}
              </div>
              <div class="tx-main">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="tx-title">${escapeHtml(exp.note || cat.name)}</span>
                  ${sourceTag}
                </div>
                <div class="tx-meta">
                  <span style="font-weight:600;color:${escapeHtml(cat.color)};">${escapeHtml(cat.name)}</span>
                  <span>&bull;</span>
                  <span class="num">${escapeHtml(formatDateReadable(exp.date))}</span>
                  <span>&bull;</span>
                  <span>${escapeHtml(exp.paymentMethod || 'Card')}</span>
                </div>
              </div>
              <div class="tx-right">
                <span class="tx-amount num">${formatCurrency(exp.amount, currency)}</span>
                <div style="display:flex;gap:4px;">
                  <button type="button" class="btn btn-ghost btn-icon-sm" data-exp-edit="${escapeHtml(exp.id)}" title="Edit expense">
                    ${icon('edit', 15)}
                  </button>
                  <button type="button" class="btn btn-ghost btn-icon-sm" style="color:var(--terracotta);" data-exp-delete="${escapeHtml(exp.id)}" title="Delete expense">
                    ${icon('trash', 15)}
                  </button>
                </div>
              </div>
            </div>
          `;
          })
          .join('')}
      </div>
    `
    }
  `;
}

export function renderExpensesPage(state) {
  const currency = state.profile?.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);
  const categories = state.categories.filter((c) => c.type !== 'income');
  const filters = state.expenseFilters;

  const activeCycle = getActiveSalaryCycle(state.profile || {}, state.selectedMonth);
  const monthSet = new Set(getRecentMonthKeys(6));
  state.expenses.forEach((e) => monthSet.add(getMonthKeyFromDate(e.date)));
  const availableMonths = [...monthSet].sort((a, b) => (a < b ? 1 : -1));

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Daily Expense Tracker</h1>
        <p class="page-subtitle">Log everyday purchases quickly, with dedicated Food &amp; Home Misc separation and custom categories.</p>
      </div>
      <div class="page-header-actions">
        <button type="button" class="btn btn-secondary" data-action="manage-categories">
          ${icon('sliders', 16)}
          <span>Manage Categories</span>
        </button>
      </div>
    </div>

    <!-- Fast Inline Entry Form -->
    <section class="card quick-entry-card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
        <span class="section-label">
          Quick Log Expense ${tip('Every expense automatically updates your Monthly Pulse bandwidth cards and Analytics charts.')}
        </span>
        <span style="font-size:0.78rem;color:var(--ink-muted);">Food &amp; Home Misc are tracked separately</span>
      </div>
      <form id="inline-expense-form" class="quick-entry-grid">
        <div class="field">
          <label for="fast-amount">Amount</label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="fast-amount" name="amount" type="number" step="0.01" min="0.01" max="1000000000" placeholder="0.00" required />
          </div>
        </div>

        <div class="field">
          <label for="fast-category">Category</label>
          <select class="select" id="fast-category" name="categoryId" required>
            ${categories
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${
                    filters.categoryId === c.id ? 'selected' : ''
                  }>${escapeHtml(c.name)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="field">
          <label for="fast-date">Date</label>
          <input class="input num" id="fast-date" name="date" type="date" value="${escapeHtml(getTodayIso())}" required />
        </div>

        <div class="field">
          <label for="fast-payment">Method</label>
          <select class="select" id="fast-payment" name="paymentMethod">
            ${PAYMENT_METHODS.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label for="fast-note">Note (optional)</label>
          <input class="input" id="fast-note" name="note" type="text" maxlength="300" placeholder="e.g. Produce & chicken, dish soap..." />
        </div>

        <button type="submit" class="btn btn-primary" style="height:43px;">
          ${icon('plus', 16)}
          <span>Add</span>
        </button>
      </form>
    </section>

    <!-- Searchable & Filterable Ledger -->
    <section class="card">
      <div class="filter-toolbar">
        <div class="search-wrap">
          ${icon('search', 16)}
          <input class="input" id="exp-search-input" type="search" placeholder="Search notes, categories, or payment methods..." value="${escapeHtml(filters.search)}" />
        </div>

        <select class="select" id="exp-month-filter" style="width:auto;min-width:175px;" aria-label="Filter by period">
          <option value="salary_cycle" ${filters.month === 'salary_cycle' ? 'selected' : ''}>Salary Cycle (${escapeHtml(activeCycle.shortLabel)})</option>
          <option value="all" ${filters.month === 'all' ? 'selected' : ''}>All Months</option>
          ${availableMonths
            .map(
              (m) => `<option value="${escapeHtml(m)}" ${filters.month === m ? 'selected' : ''}>${escapeHtml(formatMonthLabel(m, 'short'))}</option>`
            )
            .join('')}
        </select>

        <select class="select" id="exp-cat-filter" style="width:auto;min-width:155px;" aria-label="Filter by category">
          <option value="all" ${filters.categoryId === 'all' ? 'selected' : ''}>All Categories</option>
          ${categories
            .map(
              (c) => `<option value="${escapeHtml(c.id)}" ${filters.categoryId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
            )
            .join('')}
        </select>

        <select class="select" id="exp-pm-filter" style="width:auto;min-width:145px;" aria-label="Filter by payment method">
          <option value="all" ${filters.paymentMethod === 'all' ? 'selected' : ''}>All Methods</option>
          ${PAYMENT_METHODS.map(
            (m) => `<option value="${escapeHtml(m)}" ${filters.paymentMethod === m ? 'selected' : ''}>${escapeHtml(m)}</option>`
          ).join('')}
        </select>

        <select class="select" id="exp-sort" style="width:auto;min-width:148px;" aria-label="Sort expenses">
          <option value="date_desc" ${filters.sortBy === 'date_desc' ? 'selected' : ''}>Newest First</option>
          <option value="date_asc" ${filters.sortBy === 'date_asc' ? 'selected' : ''}>Oldest First</option>
          <option value="amount_desc" ${filters.sortBy === 'amount_desc' ? 'selected' : ''}>Highest Amount</option>
          <option value="amount_asc" ${filters.sortBy === 'amount_asc' ? 'selected' : ''}>Lowest Amount</option>
        </select>
      </div>

      <div id="expenses-ledger-body">
        ${renderLedgerBody(state)}
      </div>
    </section>
  `;
}

function bindLedgerRowEvents(container) {
  const resetFilters = () => {
    store.setState(
      {
        expenseFilters: {
          ...store.state.expenseFilters,
          search: '',
          categoryId: 'all',
          paymentMethod: 'all',
          month: 'all',
        },
      },
      'page'
    );
  };
  container.querySelector('#exp-reset-filters')?.addEventListener('click', resetFilters);
  container.querySelector('#exp-empty-reset')?.addEventListener('click', resetFilters);

  container.querySelectorAll('[data-exp-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exp = store.state.expenses.find((e) => e.id === btn.getAttribute('data-exp-edit'));
      if (exp) store.openModal('expense', exp);
    });
  });

  container.querySelectorAll('[data-exp-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await withSubmitLock(btn, async () => {
        try {
          await store.removeExpense(btn.getAttribute('data-exp-delete'));
        } catch (err) {
          store.toast(err.message || 'Could not delete expense.', 'error');
        }
      });
    });
  });
}

export function bindExpensesEvents(root, state) {
  const ledgerHost = root.querySelector('#expenses-ledger-body');
  if (ledgerHost) bindLedgerRowEvents(ledgerHost);

  const patchLedgerInPlace = (patch) => {
    store.state = {
      ...store.state,
      expenseFilters: { ...store.state.expenseFilters, ...patch },
    };
    if (ledgerHost) {
      ledgerHost.innerHTML = renderLedgerBody(store.state);
      bindLedgerRowEvents(ledgerHost);
    }
  };

  const inlineForm = root.querySelector('#inline-expense-form');
  if (inlineForm) {
    inlineForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(inlineForm);
      const amount = Number(fd.get('amount'));
      const categoryId = String(fd.get('categoryId') || '');
      const date = String(fd.get('date') || getTodayIso());
      const paymentMethod = String(fd.get('paymentMethod') || 'Card');
      const note = String(fd.get('note') || '').trim();

      if (!validatePositiveAmount(amount)) {
        store.toast('Please enter an amount between 0.01 and 1,000,000,000.', 'error');
        return;
      }
      if (!isValidIsoDate(date)) {
        store.toast('Please select a valid date.', 'error');
        return;
      }

      await withSubmitLock(inlineForm, async () => {
        try {
          await store.addExpense({ amount, categoryId, date, paymentMethod, note });
          store.toast('Expense added to your ledger.');
          const loggedMonth = getMonthKeyFromDate(date);
          if (
            state.expenseFilters.month !== 'all' &&
            state.expenseFilters.month !== 'salary_cycle' &&
            state.expenseFilters.month !== loggedMonth
          ) {
            store.setState(
              {
                expenseFilters: { ...store.state.expenseFilters, month: loggedMonth },
                selectedMonth: loggedMonth,
              },
              'page'
            );
          }
        } catch (err) {
          store.toast(err.message || 'Could not log expense.', 'error');
        }
      });
    });
  }

  root.querySelectorAll('[data-action="manage-categories"]').forEach((btn) => {
    btn.addEventListener('click', () => store.openModal('categories', null));
  });

  // Zero-lag in-place search & filtering (never destroys input or loses focus!)
  root.querySelector('#exp-search-input')?.addEventListener('input', (e) => {
    patchLedgerInPlace({ search: e.target.value });
  });
  root.querySelector('#exp-month-filter')?.addEventListener('change', (e) => {
    patchLedgerInPlace({ month: e.target.value });
  });
  root.querySelector('#exp-cat-filter')?.addEventListener('change', (e) => {
    patchLedgerInPlace({ categoryId: e.target.value });
  });
  root.querySelector('#exp-pm-filter')?.addEventListener('change', (e) => {
    patchLedgerInPlace({ paymentMethod: e.target.value });
  });
  root.querySelector('#exp-sort')?.addEventListener('change', (e) => {
    patchLedgerInPlace({ sortBy: e.target.value });
  });
}
