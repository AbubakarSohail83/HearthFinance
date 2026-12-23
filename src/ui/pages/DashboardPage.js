import {
  clamp,
  escapeHtml,
  findCategoryBySlug,
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  getCurrencyMeta,
  getDaysElapsedInMonth,
  getDaysInMonth,
  getMonthKeyFromDate,
  parseMonthKey,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { store } from '../../state/store.js';

let editingBudgetGoal = false;

function shiftMonth(monthKey, delta) {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(year, month - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
}

export function renderDashboardPage(state) {
  const profile = state.profile || {};
  const currency = profile.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);
  const firstName = (profile.displayName || 'there').split(' ')[0];
  const monthKey = state.selectedMonth;
  const monthLabel = formatMonthLabel(monthKey, 'long');

  const monthExpenses = state.expenses.filter((e) => getMonthKeyFromDate(e.date) === monthKey);
  const totalSpent = monthExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const budgetGoal = Math.max(0, Number(profile.monthlyBudgetGoal) || 0);
  const remaining = budgetGoal - totalSpent;
  const pctUsed = budgetGoal > 0 ? (totalSpent / budgetGoal) * 100 : 0;

  const tone = pctUsed >= 95 ? 'terracotta' : pctUsed >= 75 ? 'amber' : 'emerald';
  const statusBadge =
    budgetGoal <= 0
      ? '<span class="badge badge-neutral">No goal set</span>'
      : remaining < 0
      ? `<span class="badge badge-terracotta">Over by ${formatCurrency(Math.abs(remaining), currency, { decimals: 0 })}</span>`
      : pctUsed >= 75
      ? `<span class="badge badge-amber">Approaching limit (${pctUsed.toFixed(0)}%)</span>`
      : `<span class="badge badge-emerald">On track (${pctUsed.toFixed(0)}% used)</span>`;

  const daysInMonth = getDaysInMonth(monthKey);
  const daysElapsed = getDaysElapsedInMonth(monthKey);
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);
  const avgDaily = totalSpent / Math.max(1, daysElapsed);
  const safeDailyRemaining = daysRemaining > 0 ? Math.max(0, remaining) / daysRemaining : 0;

  // Build category map & totals
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const catTotals = new Map();
  const catCounts = new Map();
  monthExpenses.forEach((e) => {
    catTotals.set(e.categoryId, (catTotals.get(e.categoryId) || 0) + (Number(e.amount) || 0));
    catCounts.set(e.categoryId, (catCounts.get(e.categoryId) || 0) + 1);
  });

  const expenseCategories = state.categories.filter((c) => c.type !== 'income');
  const foodCat = findCategoryBySlug(state.categories, 'cat_food', 'Food');
  const homeMiscCat = findCategoryBySlug(state.categories, 'cat_home_misc', 'Home Misc');
  const foodSpent = foodCat ? catTotals.get(foodCat.id) || 0 : 0;
  const homeMiscSpent = homeMiscCat ? catTotals.get(homeMiscCat.id) || 0 : 0;

  const pendingWish = state.wishlist.filter((w) => w.status === 'pending');
  const pendingWishTotal = pendingWish.reduce((s, w) => s + (Number(w.estimatedPrice) || 0), 0);
  const openGroceries = state.groceries.filter((g) => !g.checked).length;

  const latestAllocation = state.allocations[0] || null;
  const recentExpenses = monthExpenses.slice(0, 6);

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">${getGreeting()}, ${escapeHtml(firstName)}</h1>
        <p class="page-subtitle">Here is your spending pulse and budget standing for ${escapeHtml(monthLabel)}.</p>
      </div>
      <div class="page-header-actions">
        <div class="month-switcher" aria-label="Select month">
          <button type="button" class="btn btn-ghost btn-icon-sm" data-dash-month="-1" title="Previous month">
            ${icon('chevronLeft', 16)}
          </button>
          <span class="month-switcher-label">${escapeHtml(formatMonthLabel(monthKey, 'short'))}</span>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-dash-month="1" title="Next month">
            ${icon('chevronRight', 16)}
          </button>
        </div>
        <button type="button" class="btn btn-primary" data-action="quick-add-expense">
          ${icon('plus', 17)}
          <span>Log Expense</span>
        </button>
      </div>
    </div>

    <!-- Monthly Budgeting Goal Hero + Side KPI Stack -->
    <section class="budget-hero">
      <div class="card budget-goal-card">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div>
            <div class="section-label">Monthly Budgeting Goal</div>
            <div style="display:flex;align-items:baseline;gap:12px;margin-top:8px;flex-wrap:wrap;">
              <div class="budget-big-figure num">${formatCurrency(totalSpent, currency)}</div>
              <span class="secondary num" style="font-size:0.95rem;">
                of ${formatCurrency(budgetGoal, currency, { decimals: 0 })} target
              </span>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:8px;">
            ${statusBadge}
            <button type="button" class="btn btn-secondary btn-sm" id="dash-toggle-budget-edit">
              ${icon('edit', 14)}
              <span>${editingBudgetGoal ? 'Close' : 'Edit Goal'}</span>
            </button>
          </div>
        </div>

        ${
          editingBudgetGoal
            ? `
          <form id="dash-budget-form" class="card-tinted" style="display:flex;align-items:flex-end;gap:10px;flex-wrap:wrap;">
            <div class="field" style="flex:1;min-width:180px;">
              <label for="dash-budget-input">Set Monthly Spending Target (${escapeHtml(currency)})</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="dash-budget-input" name="goal" type="number" min="0" step="50" value="${escapeHtml(budgetGoal)}" required />
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Save Target</button>
          </form>
        `
            : ''
        }

        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:7px;">
            <span class="secondary num"><strong>${pctUsed.toFixed(1)}%</strong> of monthly budget used</span>
            <span class="num" style="font-weight:600;color:${remaining < 0 ? 'var(--terracotta)' : 'var(--accent-ink)'};">
              ${
                remaining < 0
                  ? `${formatCurrency(Math.abs(remaining), currency)} exceeded`
                  : `${formatCurrency(remaining, currency)} remaining`
              }
            </span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuenow="${Math.round(pctUsed)}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill ${tone !== 'emerald' ? `tone-${tone}` : ''}" style="width:${clamp(pctUsed, 0, 100)}%;"></div>
          </div>
        </div>

        <div class="budget-meta-grid">
          <div class="budget-meta-item">
            <span>Avg Daily Spend</span>
            <strong class="num">${formatCurrency(avgDaily, currency, { decimals: 0 })}/day</strong>
          </div>
          <div class="budget-meta-item">
            <span>Safe Daily Pace Left</span>
            <strong class="num">${
              daysRemaining > 0
                ? `${formatCurrency(safeDailyRemaining, currency, { decimals: 0 })}/day`
                : 'Month closed'
            }</strong>
          </div>
          <div class="budget-meta-item">
            <span>Transactions Logged</span>
            <strong class="num">${monthExpenses.length} entries</strong>
          </div>
        </div>
      </div>

      <div class="kpi-stack">
        <div class="card kpi-mini-card">
          <div>
            <div class="kpi-mini-label">Food vs. Home Misc</div>
            <div style="display:flex;align-items:baseline;gap:14px;margin-top:6px;">
              <div>
                <div style="font-size:0.72rem;color:var(--ink-muted);">Food</div>
                <div class="kpi-mini-value num" style="font-size:1.15rem;color:var(--accent-ink);">${formatCurrency(foodSpent, currency, { decimals: 0 })}</div>
              </div>
              <div style="width:1px;height:28px;background:var(--border);"></div>
              <div>
                <div style="font-size:0.72rem;color:var(--ink-muted);">Home Misc</div>
                <div class="kpi-mini-value num" style="font-size:1.15rem;color:var(--amber-ink);">${formatCurrency(homeMiscSpent, currency, { decimals: 0 })}</div>
              </div>
            </div>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-nav="analytics">
            Trends ${icon('chevronRight', 15)}
          </button>
        </div>

        <div class="card kpi-mini-card">
          <div>
            <div class="kpi-mini-label">Base Cash Reserve</div>
            <div class="kpi-mini-value num">${formatCurrency(profile.baseBalance || 0, currency, { decimals: 0 })}</div>
            <div class="kpi-mini-sub">Gross salary: ${formatCurrency(profile.monthlySalary || 0, currency, { decimals: 0 })}/mo</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="allocator">
            ${icon('compass', 15)} Plan
          </button>
        </div>

        <div class="card kpi-mini-card" style="gap:10px;">
          <button type="button" class="card-tinted" style="flex:1;text-align:left;border:1px solid var(--border);cursor:pointer;padding:12px 14px;" data-nav="groceries">
            <div style="font-size:0.72rem;font-weight:600;color:var(--ink-muted);text-transform:uppercase;">Grocery Run</div>
            <div class="num" style="font-size:1.05rem;font-weight:700;margin-top:3px;">${openGroceries} to pick up</div>
          </button>
          <button type="button" class="card-tinted" style="flex:1;text-align:left;border:1px solid var(--border);cursor:pointer;padding:12px 14px;" data-nav="wishlist">
            <div style="font-size:0.72rem;font-weight:600;color:var(--ink-muted);text-transform:uppercase;">Wishlist</div>
            <div class="num" style="font-size:1.05rem;font-weight:700;margin-top:3px;">${formatCurrency(pendingWishTotal, currency, { compact: true })}</div>
          </button>
        </div>
      </div>
    </section>

    <!-- Category Spendage Cards -->
    <section>
      <div class="section-header-row">
        <div>
          <h2 class="section-title">Category Spending</h2>
          <p class="secondary" style="font-size:0.84rem;">Click any category card to inspect its transactions for ${escapeHtml(formatMonthLabel(monthKey, 'short'))}.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="manage-categories">
          ${icon('sliders', 15)}
          <span>Customize Categories</span>
        </button>
      </div>

      <div class="category-cards-grid">
        ${expenseCategories
          .map((cat) => {
            const spent = catTotals.get(cat.id) || 0;
            const count = catCounts.get(cat.id) || 0;
            const limit = Number(cat.monthlyLimit) || 0;
            const catPct = limit > 0 ? (spent / limit) * 100 : 0;
            const catTone = catPct >= 100 ? 'terracotta' : catPct >= 80 ? 'amber' : 'emerald';
            const shareOfTotal = totalSpent > 0 ? (spent / totalSpent) * 100 : 0;

            return `
            <div class="card cat-spend-card card-interactive" data-cat-filter="${escapeHtml(cat.id)}" role="button" tabindex="0">
              <div class="cat-spend-top">
                <div class="cat-icon-badge" style="background:${escapeHtml(cat.color)}1A;color:${escapeHtml(cat.color)};">
                  ${icon(cat.icon, 18)}
                </div>
                <span class="badge badge-neutral num">${shareOfTotal.toFixed(0)}%</span>
              </div>
              <div>
                <div class="cat-spend-name">${escapeHtml(cat.name)}</div>
                <div class="cat-spend-amount num">${formatCurrency(spent, currency, { decimals: 0 })}</div>
              </div>
              ${
                limit > 0
                  ? `
                <div>
                  <div class="progress-track progress-track-sm">
                    <div class="progress-fill ${catTone !== 'emerald' ? `tone-${catTone}` : ''}" style="width:${clamp(catPct, 0, 100)}%;${
                      catTone === 'emerald' ? `background:${escapeHtml(cat.color)};` : ''
                    }"></div>
                  </div>
                  <div class="cat-spend-foot" style="margin-top:6px;">
                    <span class="num">${count} ${count === 1 ? 'item' : 'items'}</span>
                    <span class="num">${formatCurrency(limit, currency, { decimals: 0 })} cap</span>
                  </div>
                </div>
              `
                  : `
                <div class="cat-spend-foot">
                  <span class="num">${count} ${count === 1 ? 'entry' : 'entries'}</span>
                  <span>No cap set</span>
                </div>
              `
              }
            </div>
          `;
          })
          .join('')}
      </div>
    </section>

    <!-- Lower Split: Recent Transactions & Saved Allocation Snapshot -->
    <section class="dashboard-lower-grid">
      <div class="card">
        <div class="section-header-row" style="margin-bottom:10px;">
          <h2 class="section-title">Recent Expenses</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-nav="expenses">
            View all ${icon('chevronRight', 15)}
          </button>
        </div>

        ${
          recentExpenses.length === 0
            ? `
          <div class="empty-state" style="padding:30px 18px;">
            <div class="empty-state-icon">${icon('receipt', 22)}</div>
            <h3>No expenses logged for ${escapeHtml(formatMonthLabel(monthKey, 'short'))}</h3>
            <p>Record your first daily expense to see category totals and live budget progress.</p>
            <button type="button" class="btn btn-primary btn-sm" data-action="quick-add-expense">Log Expense</button>
          </div>
        `
            : `
          <div class="tx-list">
            ${recentExpenses
              .map((exp) => {
                const cat = catMap.get(exp.categoryId) || { name: 'Other', color: '#524B43', icon: 'tag' };
                return `
                <div class="tx-row">
                  <div class="cat-icon-badge" style="width:36px;height:36px;background:${escapeHtml(cat.color)}1A;color:${escapeHtml(cat.color)};">
                    ${icon(cat.icon, 16)}
                  </div>
                  <div class="tx-main">
                    <div class="tx-title">${escapeHtml(exp.note || cat.name)}</div>
                    <div class="tx-meta">
                      <span>${escapeHtml(cat.name)}</span>
                      <span>&bull;</span>
                      <span class="num">${escapeHtml(formatDateShort(exp.date))}</span>
                      <span>&bull;</span>
                      <span>${escapeHtml(exp.paymentMethod || 'Card')}</span>
                    </div>
                  </div>
                  <div class="tx-right">
                    <span class="tx-amount num">${formatCurrency(exp.amount, currency)}</span>
                    <button type="button" class="btn btn-ghost btn-icon-sm" data-edit-expense="${escapeHtml(exp.id)}" title="Edit expense">
                      ${icon('edit', 14)}
                    </button>
                  </div>
                </div>
              `;
              })
              .join('')}
          </div>
        `
        }
      </div>

      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:16px;">
        <div>
          <div class="section-header-row" style="margin-bottom:8px;">
            <h2 class="section-title">Wealth Allocation Plan</h2>
            <span class="badge badge-emerald">${latestAllocation ? 'Active Snapshot' : 'Ready'}</span>
          </div>
          ${
            latestAllocation
              ? `
            <p class="secondary" style="font-size:0.84rem;margin-bottom:14px;">
              Latest saved split for <strong>${escapeHtml(latestAllocation.residency?.countryName || 'Expat Profile')}</strong> (${escapeHtml(latestAllocation.taxSummary?.statusLabel || 'Tax Resident')}).
            </p>
            <div style="display:flex;flex-direction:column;gap:9px;">
              ${[
                { label: 'Core Needs', val: latestAllocation.buckets?.needs, color: '#1D6B52' },
                { label: 'Est. Monthly Tax', val: latestAllocation.buckets?.taxReserve, color: '#524B43' },
                { label: 'Remittance Home', val: latestAllocation.buckets?.remittance, color: '#C25438' },
                { label: 'Short-Term Savings', val: latestAllocation.buckets?.shortTermSavings, color: '#C27D24' },
                { label: 'Long-Term Investing', val: latestAllocation.buckets?.longTermInvesting, color: '#5F774B' },
                { label: 'Fun / Guilt-Free', val: latestAllocation.buckets?.funMoney, color: '#7C4B63' },
              ]
                .map(
                  (row) => `
                <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.86rem;">
                  <span style="display:flex;align-items:center;gap:8px;color:var(--ink-secondary);">
                    <span style="width:9px;height:9px;border-radius:3px;background:${row.color};"></span>
                    ${row.label}
                  </span>
                  <strong class="num">${formatCurrency(row.val || 0, latestAllocation.currency || currency, { decimals: 0 })}</strong>
                </div>
              `
                )
                .join('')}
              <div class="card-tinted" style="margin-top:6px;padding:11px 13px;display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:0.8rem;font-weight:600;color:var(--olive);">Locked Provident Fund + Match</span>
                <strong class="num" style="font-size:0.9rem;">${formatCurrency(
                  latestAllocation.buckets?.lockedProvidentFund || 0,
                  latestAllocation.currency || currency,
                  { decimals: 0 }
                )}/mo</strong>
              </div>
            </div>
          `
              : `
            <p class="secondary" style="font-size:0.88rem;line-height:1.55;margin-top:6px;">
              Run the 4-step Smart Salary Allocator &amp; Tax Planner to estimate your local tax residency bracket and build a clear bucket plan across Needs, Remittance, Short-Term Savings, Investing, and Guilt-Free Fun.
            </p>
          `
          }
        </div>
        <button type="button" class="btn btn-secondary btn-block" data-nav="allocator">
          ${icon('compass', 16)}
          <span>${latestAllocation ? 'Refine Salary & Tax Plan' : 'Launch Salary & Tax Planner'}</span>
        </button>
      </div>
    </section>
  `;
}

export function bindDashboardEvents(root, state) {
  root.querySelectorAll('[data-dash-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.getAttribute('data-dash-month'));
      const nextMonth = shiftMonth(state.selectedMonth, delta);
      store.setState({
        selectedMonth: nextMonth,
        expenseFilters: { ...state.expenseFilters, month: nextMonth },
      });
    });
  });

  const toggleBudgetBtn = root.querySelector('#dash-toggle-budget-edit');
  if (toggleBudgetBtn) {
    toggleBudgetBtn.addEventListener('click', () => {
      editingBudgetGoal = !editingBudgetGoal;
      store.notify();
    });
  }

  const budgetForm = root.querySelector('#dash-budget-form');
  if (budgetForm) {
    budgetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(budgetForm);
      const goal = Math.max(0, Number(fd.get('goal') || 0));
      editingBudgetGoal = false;
      await store.updateProfile({ monthlyBudgetGoal: goal });
    });
  }

  root.querySelectorAll('[data-action="manage-categories"]').forEach((btn) => {
    btn.addEventListener('click', () => store.openModal('categories', null));
  });

  root.querySelectorAll('[data-cat-filter]').forEach((card) => {
    const go = () => {
      const catId = card.getAttribute('data-cat-filter');
      store.navigate('expenses', { expenseCategoryId: catId });
    };
    card.addEventListener('click', go);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        go();
      }
    });
  });

  root.querySelectorAll('[data-edit-expense]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exp = state.expenses.find((e) => e.id === btn.getAttribute('data-edit-expense'));
      if (exp) store.openModal('expense', exp);
    });
  });
}
