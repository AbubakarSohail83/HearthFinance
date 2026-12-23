import { BANK_ACCOUNT_TYPES, GOAL_CATEGORIES, GOAL_PRESETS } from '../../config/constants.js';
import {
  clamp,
  escapeHtml,
  findCategoryBySlug,
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  getActiveSalaryCycle,
  getCurrencyMeta,
  isDateInCycle,
  isValidIsoDate,
  parseMonthKey,
  validateNonNegativeAmount,
  validatePositiveAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { tip } from '../../utils/tooltips.js';
import { calculateIncomeTax } from '../../utils/taxEngine.js';
import { store } from '../../state/store.js';

let editingBudgetGoal = false;
let editingSalaryCycle = false;
let topUpGoalId = null;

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

function getCategoryGoalMeta(id) {
  return GOAL_CATEGORIES.find((c) => c.id === id) || GOAL_CATEGORIES[1];
}

function getBankTypeMeta(id) {
  return BANK_ACCOUNT_TYPES.find((t) => t.id === id) || BANK_ACCOUNT_TYPES[0];
}

export function renderDashboardPage(state) {
  const profile = state.profile || {};
  const currency = profile.currency || 'SGD';
  const firstName = (profile.displayName || 'there').split(' ')[0];
  const activeTab = state.dashboardTab === 'wealth' ? 'wealth' : 'monthly';
  const monthKey = state.selectedMonth;
  const cycle = getActiveSalaryCycle(profile, monthKey);

  return `
    <div class="page-header" style="margin-bottom:18px;">
      <div>
        <h1 class="page-title">${getGreeting()}, ${escapeHtml(firstName)}</h1>
        <p class="page-subtitle">
          ${
            activeTab === 'monthly'
              ? `Salary cycle: <strong>${escapeHtml(cycle.fullLabel)}</strong> (${cycle.totalDays} days)
                 <button type="button" class="link-btn" id="dash-toggle-cycle-edit" style="margin-left:8px;font-size:0.84rem;">${editingSalaryCycle ? 'Close' : 'Edit cycle dates'}</button>`
              : 'What is sitting in your bank accounts and how close you are to your Short-Term and Long-Term goals.'
          }
        </p>
      </div>
      <div class="page-header-actions">
        ${
          activeTab === 'monthly'
            ? `
          <div class="month-switcher" aria-label="Select salary cycle">
            <button type="button" class="btn btn-ghost btn-icon-sm" data-dash-month="-1" title="Previous cycle">
              ${icon('chevronLeft', 16)}
            </button>
            <span class="month-switcher-label">${escapeHtml(cycle.payday === 1 && !cycle.isCustomRange ? formatMonthLabel(monthKey, 'short') : cycle.shortLabel)}</span>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-dash-month="1" title="Next cycle">
              ${icon('chevronRight', 16)}
            </button>
          </div>
          <button type="button" class="btn btn-primary" data-action="quick-add-expense">
            ${icon('plus', 17)}
            <span>Log Expense</span>
          </button>
        `
            : `
          <button type="button" class="btn btn-secondary" id="dash-manage-banks">
            ${icon('wallet', 16)}
            <span>Edit Banks</span>
          </button>
          <button type="button" class="btn btn-primary" id="dash-add-goal">
            ${icon('plus', 16)}
            <span>Add Goal</span>
          </button>
        `
        }
      </div>
    </div>

    <!-- Primary 2-Tab Dashboard Switcher -->
    <div class="dash-tab-bar" role="tablist" aria-label="Dashboard view">
      <button type="button" role="tab" aria-selected="${activeTab === 'monthly'}" class="dash-tab-btn ${activeTab === 'monthly' ? 'active' : ''}" data-dash-tab="monthly">
        ${icon('calendar', 16)}
        <span>Monthly Pulse</span>
      </button>
      <button type="button" role="tab" aria-selected="${activeTab === 'wealth'}" class="dash-tab-btn ${activeTab === 'wealth' ? 'active' : ''}" data-dash-tab="wealth">
        ${icon('wallet', 16)}
        <span>Banks &amp; Goals</span>
      </button>
    </div>

    ${activeTab === 'monthly' ? renderMonthlyPulseTab(state, profile, currency, monthKey) : renderBanksAndGoalsTab(state, profile, currency)}
  `;
}

// =============================================================================
// TAB 1: MONTHLY PULSE (Spent, Bandwidth Across Chosen Needs, Salary Leftover)
// =============================================================================
function renderMonthlyPulseTab(state, profile, currency, monthKey) {
  const curMeta = getCurrencyMeta(currency);
  const draft = profile.allocatorDraft || {};
  const grossSalary = Math.max(0, Number(profile.monthlySalary ?? draft.monthlySalary ?? 0));

  // Estimate monthly take-home after tax & employee PF using user's residency settings
  const pfEmp = (grossSalary * (Number(draft.pfEmployeePct) || 0)) / 100;
  const taxSummary = calculateIncomeTax({
    monthlySalary: grossSalary,
    countryCode: draft.countryCode || profile.residency?.countryCode || 'SG',
    arrivalDate: draft.arrivalDate || profile.residency?.arrivalDate || '',
    visaType: draft.visaType || profile.residency?.visaType || 'Employment Pass / Work Visa',
    customTaxRate: draft.customTaxRate ?? 15,
    annualPfEmployee: pfEmp * 12,
    applyThirtyPercentRuling: Boolean(draft.applyThirtyPercentRuling),
  });
  const takeHomeSalary = Math.max(0, taxSummary.monthlyTakeHome - pfEmp);

  const cycle = getActiveSalaryCycle(profile, monthKey);
  const monthExpenses = state.expenses.filter((e) => isDateInCycle(e.date, cycle));
  const totalSpent = monthExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const budgetGoal = Math.max(0, Number(profile.monthlyBudgetGoal) || 0);

  const salaryLeft = takeHomeSalary - totalSpent;
  const salaryUsedPct = takeHomeSalary > 0 ? (totalSpent / takeHomeSalary) * 100 : 0;
  const budgetRemaining = budgetGoal - totalSpent;
  const budgetPct = budgetGoal > 0 ? (totalSpent / budgetGoal) * 100 : 0;
  const budgetTone = budgetPct >= 95 ? 'terracotta' : budgetPct >= 75 ? 'amber' : 'emerald';

  const daysElapsed = Math.max(1, cycle.daysElapsed);
  const daysRemaining = cycle.daysRemaining;
  const avgDaily = totalSpent / daysElapsed;
  const safeDailyBudget = daysRemaining > 0 ? Math.max(0, budgetRemaining) / daysRemaining : 0;

  // Category spending & remaining bandwidth
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const catTotals = new Map();
  const catCounts = new Map();
  monthExpenses.forEach((e) => {
    catTotals.set(e.categoryId, (catTotals.get(e.categoryId) || 0) + (Number(e.amount) || 0));
    catCounts.set(e.categoryId, (catCounts.get(e.categoryId) || 0) + 1);
  });

  // Merge chosen Salary Funnel targets for core needs when user configured them
  const utilsDraft = draft.utilitiesBreakdown
    ? Object.values(draft.utilitiesBreakdown).reduce((a, b) => a + (Number(b) || 0), 0)
    : 0;
  const funnelTargetBySlug = {
    cat_rent: Number(draft.rent) || 0,
    cat_utilities: utilsDraft,
    cat_food: Number(draft.food) || 0,
    cat_home_misc: Number(draft.homeMisc) || 0,
    cat_remittance: Number(draft.remittance) || 0,
  };

  const expenseCategories = state.categories.filter((c) => c.type !== 'income');
  const recentExpenses = monthExpenses.slice(0, 5);
  const openGroceries = state.groceries.filter((g) => !g.checked).length;
  const pendingWish = state.wishlist.filter((w) => w.status === 'pending').length;

  return `
    ${
      editingSalaryCycle
        ? `
      <form id="dash-cycle-form" class="card card-compact" style="margin-bottom:18px;">
        <div style="display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap;">
          <div class="field" style="flex:1;min-width:170px;">
            <label for="dc-start">Salary Month Starting Date ${tip('The first day of your pay cycle (for example, your payday like the 25th).')}</label>
            <input class="input num" id="dc-start" name="startDate" type="date" value="${escapeHtml(cycle.startDate)}" required />
          </div>
          <div class="field" style="flex:1;min-width:170px;">
            <label for="dc-end">Salary Month Ending Date ${tip('The last day of your pay cycle (for example, the 24th of the next month).')}</label>
            <input class="input num" id="dc-end" name="endDate" type="date" value="${escapeHtml(cycle.endDate)}" required />
          </div>
          <div style="display:flex;gap:8px;">
            <button type="submit" class="btn btn-primary btn-sm">Save Cycle</button>
            <button type="button" class="btn btn-secondary btn-sm" id="dc-cancel">Cancel</button>
          </div>
        </div>
      </form>
    `
        : ''
    }

    ${
      grossSalary <= 0
        ? `
      <div class="alert-box alert-amber" style="margin-bottom:18px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${icon('compass', 18)}
          <span><strong>New here?</strong> Take 60 seconds to set your monthly salary &amp; strategy in the Money Funnel so Hearth can show exactly how much salary you have left each month.</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-nav="allocator">Set Up Money Funnel</button>
      </div>
    `
        : ''
    }

    <!-- 3-Part Monthly Salary & Spending Hero -->
    <section class="salary-pulse-grid">
      <div class="card pulse-stat-card">
        <div>
          <div class="section-label">
            Spent This Month ${tip('Total of every expense logged in this calendar month across all categories.')}
          </div>
          <div class="pulse-big num" style="margin-top:8px;">${formatCurrency(totalSpent, currency)}</div>
          <div class="secondary num" style="font-size:0.82rem;margin-top:4px;">
            of ${formatCurrency(budgetGoal, currency, { decimals: 0 })} monthly target
            <button type="button" class="link-btn" id="dash-toggle-budget-edit" style="margin-left:6px;font-size:0.78rem;">
              ${editingBudgetGoal ? 'Close' : 'Edit'}
            </button>
          </div>
        </div>

        ${
          editingBudgetGoal
            ? `
          <form id="dash-budget-form" style="display:flex;gap:8px;align-items:center;">
            <div class="input-prefix-wrap" style="flex:1;">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" name="goal" type="number" min="0" max="1000000000" step="50" value="${escapeHtml(budgetGoal)}" required />
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Save</button>
          </form>
        `
            : `
          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.76rem;margin-bottom:5px;">
              <span class="secondary num">${budgetPct.toFixed(0)}% of target used</span>
              <span class="num" style="font-weight:600;color:${budgetRemaining < 0 ? 'var(--terracotta)' : 'var(--accent-ink)'};">
                ${budgetRemaining < 0 ? `${formatCurrency(Math.abs(budgetRemaining), currency, { decimals: 0 })} over` : `${formatCurrency(budgetRemaining, currency, { decimals: 0 })} room`}
              </span>
            </div>
            <div class="progress-track progress-track-sm">
              <div class="progress-fill ${budgetTone !== 'emerald' ? `tone-${budgetTone}` : ''}" style="width:${clamp(budgetPct, 0, 100)}%;"></div>
            </div>
          </div>
        `
        }
      </div>

      <div class="card pulse-stat-card">
        <div>
          <div class="section-label">
            Left From Monthly Salary ${tip('Your estimated monthly take-home pay (after tax & employee PF) minus everything you have spent so far this month.')}
          </div>
          <div class="pulse-big num" style="margin-top:8px;color:${
            grossSalary <= 0 ? 'var(--ink-muted)' : salaryLeft < 0 ? 'var(--terracotta)' : 'var(--accent-ink)'
          };">
            ${grossSalary > 0 ? formatCurrency(salaryLeft, currency) : '—'}
          </div>
          <div class="secondary num" style="font-size:0.82rem;margin-top:4px;">
            ${
              grossSalary > 0
                ? `From ${formatCurrency(takeHomeSalary, currency, { decimals: 0 })} est. take-home (${salaryUsedPct.toFixed(0)}% spent)`
                : 'Add your salary in Money Funnel to unlock'
            }
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px solid var(--border);font-size:0.8rem;">
          <span class="muted">Gross: <strong class="num">${formatCurrency(grossSalary, currency, { decimals: 0 })}</strong></span>
          <button type="button" class="link-btn" style="font-size:0.8rem;" data-nav="allocator">Adjust Plan &rarr;</button>
        </div>
      </div>

      <div class="card pulse-stat-card">
        <div>
          <div class="section-label">
            Safe Daily Pace Left ${tip('How much you can spend each remaining day this month without exceeding your monthly target.')}
          </div>
          <div class="pulse-big num" style="margin-top:8px;">
            ${daysRemaining > 0 ? `${formatCurrency(safeDailyBudget, currency, { decimals: 0 })}/day` : 'Closed'}
          </div>
          <div class="secondary num" style="font-size:0.82rem;margin-top:4px;">
            Current avg: <strong>${formatCurrency(avgDaily, currency, { decimals: 0 })}/day</strong> &bull; ${daysRemaining}d left
          </div>
        </div>
        <div style="display:flex;gap:8px;padding-top:10px;border-top:1px solid var(--border);">
          <button type="button" class="btn btn-secondary btn-sm" style="flex:1;" data-nav="groceries">
            Groceries (${openGroceries})
          </button>
          <button type="button" class="btn btn-secondary btn-sm" style="flex:1;" data-nav="wishlist">
            Wishlist (${pendingWish})
          </button>
        </div>
      </div>
    </section>

    <!-- Bandwidth Across Chosen Needs & Categories -->
    <section style="margin-bottom:26px;">
      <div class="section-header-row">
        <div>
          <h2 class="section-title">
            Remaining Bandwidth by Need ${tip('Shows how much room you still have left this month in each spending bucket based on your chosen category limits and Money Funnel plan. Click any card to inspect transactions.')}
          </h2>
          <p class="secondary" style="font-size:0.84rem;">Green = plenty of room, Amber = getting close, Terracotta = over your chosen limit.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="manage-categories">
          ${icon('sliders', 15)}
          <span>Adjust Limits</span>
        </button>
      </div>

      <div class="category-cards-grid">
        ${expenseCategories
          .map((cat) => {
            const spent = catTotals.get(cat.id) || 0;
            const count = catCounts.get(cat.id) || 0;
            const funnelLimit = cat.slug ? funnelTargetBySlug[cat.slug] || 0 : 0;
            const plannedCap = funnelLimit > 0 ? funnelLimit : Number(cat.monthlyLimit) || 0;
            const remainingBw = plannedCap - spent;
            const pct = plannedCap > 0 ? (spent / plannedCap) * 100 : 0;
            const tone = pct >= 100 ? 'terracotta' : pct >= 80 ? 'amber' : 'emerald';

            return `
            <div class="card cat-spend-card card-interactive" data-cat-filter="${escapeHtml(cat.id)}" role="button" tabindex="0">
              <div class="cat-spend-top">
                <div class="cat-icon-badge" style="background:${escapeHtml(cat.color)}1A;color:${escapeHtml(cat.color)};">
                  ${icon(cat.icon, 18)}
                </div>
                ${
                  plannedCap > 0
                    ? `<span class="badge ${tone === 'terracotta' ? 'badge-terracotta' : tone === 'amber' ? 'badge-amber' : 'badge-emerald'} num">
                        ${remainingBw < 0 ? `Over ${formatCurrency(Math.abs(remainingBw), currency, { decimals: 0 })}` : `${formatCurrency(remainingBw, currency, { decimals: 0 })} left`}
                      </span>`
                    : `<span class="badge badge-neutral num">${count} ${count === 1 ? 'entry' : 'entries'}</span>`
                }
              </div>
              <div>
                <div class="cat-spend-name">${escapeHtml(cat.name)}</div>
                <div class="cat-spend-amount num">${formatCurrency(spent, currency, { decimals: 0 })}</div>
              </div>
              ${
                plannedCap > 0
                  ? `
                <div>
                  <div class="progress-track progress-track-sm">
                    <div class="progress-fill ${tone !== 'emerald' ? `tone-${tone}` : ''}" style="width:${clamp(pct, 0, 100)}%;${
                      tone === 'emerald' ? `background:${escapeHtml(cat.color)};` : ''
                    }"></div>
                  </div>
                  <div class="cat-spend-foot" style="margin-top:6px;">
                    <span class="num">${pct.toFixed(0)}% used</span>
                    <span class="num">of ${formatCurrency(plannedCap, currency, { decimals: 0 })}</span>
                  </div>
                </div>
              `
                  : `<div class="cat-spend-foot"><span>No limit set</span><span>Click to view</span></div>`
              }
            </div>
          `;
          })
          .join('')}
      </div>
    </section>

    <!-- Recent Activity -->
    <section class="card">
      <div class="section-header-row" style="margin-bottom:10px;">
        <h2 class="section-title">Recent Monthly Activity</h2>
        <button type="button" class="btn btn-ghost btn-sm" data-nav="expenses">
          View full ledger ${icon('chevronRight', 15)}
        </button>
      </div>
      ${
        recentExpenses.length === 0
          ? `
        <div class="empty-state" style="padding:28px 18px;">
          <div class="empty-state-icon">${icon('receipt', 22)}</div>
          <h3>No expenses logged yet this month</h3>
          <p>Log your first purchase to see live bandwidth updates across Food, Home Misc, and your other needs.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="quick-add-expense">Log First Expense</button>
        </div>
      `
          : `
        <div class="tx-list">
          ${recentExpenses
            .map((exp) => {
              const cat = catMap.get(exp.categoryId) || { name: 'Other', color: '#7D7367', icon: 'tag' };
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
    </section>
  `;
}

// =============================================================================
// TAB 2: BANKS & GOALS (Bank Balances, Net Worth, Short/Long-Term Achievements)
// =============================================================================
function renderBanksAndGoalsTab(state, profile, currency) {
  const curMeta = getCurrencyMeta(currency);
  const bankAccounts = store.getBankAccounts();
  const goalsList = store.getGoalsList();
  const draft = profile.allocatorDraft || {};

  const liquidTotal = bankAccounts
    .filter((a) => a.type === 'checking' || a.type === 'savings')
    .reduce((s, a) => s + (Number(a.balance) || 0), 0);
  const investedTotal = bankAccounts
    .filter((a) => a.type === 'investment' || a.type === 'locked')
    .reduce((s, a) => s + (Number(a.balance) || 0), 0);
  const totalNetBalance = liquidTotal + investedTotal;

  // Estimate monthly core needs to calculate emergency cash runway
  const utilsDraft = draft.utilitiesBreakdown
    ? Object.values(draft.utilitiesBreakdown).reduce((a, b) => a + (Number(b) || 0), 0)
    : 0;
  const monthlyCoreNeeds =
    (Number(draft.rent) || 0) + utilsDraft + (Number(draft.food) || 0) + (Number(draft.homeMisc) || 0);
  const runwayBase = monthlyCoreNeeds > 0 ? monthlyCoreNeeds : Math.max(1, Number(profile.monthlyBudgetGoal) || 0);
  const runwayMonths = runwayBase > 0 ? liquidTotal / runwayBase : 0;

  // Goal stats & filtering
  const achievedGoals = goalsList.filter((g) => g.savedAmount >= g.targetAmount);
  const totalGoalTarget = goalsList.reduce((s, g) => s + g.targetAmount, 0);
  const totalGoalSaved = goalsList.reduce((s, g) => s + Math.min(g.savedAmount, g.targetAmount), 0);
  const overallGoalPct = totalGoalTarget > 0 ? (totalGoalSaved / totalGoalTarget) * 100 : 0;

  const hFilter = state.goalHorizonFilter || 'all';
  const cFilter = state.goalCategoryFilter || 'all';
  const filteredGoals = goalsList.filter((g) => {
    if (hFilter !== 'all' && g.horizon !== hFilter) return false;
    if (cFilter !== 'all' && g.category !== cFilter) return false;
    return true;
  });

  const shortGoals = filteredGoals.filter((g) => g.horizon === 'short');
  const longGoals = filteredGoals.filter((g) => g.horizon === 'long');

  const renderGoalCard = (g) => {
    const cMeta = getCategoryGoalMeta(g.category);
    const pct = g.targetAmount > 0 ? (g.savedAmount / g.targetAmount) * 100 : 0;
    const isAchieved = g.savedAmount >= g.targetAmount;
    const remaining = Math.max(0, g.targetAmount - g.savedAmount);
    const monthlyNeeded = remaining / Math.max(1, g.months);
    const isToppingUp = topUpGoalId === g.id;

    return `
      <article class="card goal-progress-card ${isAchieved ? 'is-achieved' : ''}">
        <div>
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <span class="badge ${cMeta.badgeClass}">${escapeHtml(cMeta.shortLabel)}</span>
                <span class="badge badge-neutral">${g.horizon === 'long' ? 'Long-Term' : 'Short-Term'}</span>
                ${isAchieved ? '<span class="badge badge-emerald">&#10003; Achieved</span>' : ''}
              </div>
              <h3 style="font-size:1.05rem;font-weight:600;">${escapeHtml(g.name)}</h3>
            </div>
            <div style="display:flex;gap:4px;">
              <button type="button" class="btn btn-ghost btn-icon-sm" data-goal-edit="${escapeHtml(g.id)}" title="Edit goal">
                ${icon('edit', 14)}
              </button>
              <button type="button" class="btn btn-ghost btn-icon-sm" style="color:var(--terracotta);" data-goal-delete="${escapeHtml(g.id)}" title="Delete goal">
                ${icon('trash', 14)}
              </button>
            </div>
          </div>

          <div style="display:flex;align-items:baseline;justify-content:space-between;margin-top:12px;gap:10px;">
            <div class="num" style="font-family:var(--font-serif);font-size:1.5rem;font-weight:500;">
              ${formatCurrency(g.savedAmount, currency, { decimals: 0 })}
              <span class="muted" style="font-family:var(--font-sans);font-size:0.82rem;font-weight:500;">
                / ${formatCurrency(g.targetAmount, currency, { decimals: 0 })}
              </span>
            </div>
            <strong class="num" style="font-size:0.86rem;color:${isAchieved ? 'var(--accent-ink)' : 'var(--ink-secondary)'};">
              ${Math.min(100, pct).toFixed(0)}%
            </strong>
          </div>

          <div class="progress-track progress-track-sm" style="margin-top:7px;">
            <div class="progress-fill" style="width:${clamp(pct, 0, 100)}%;background:${escapeHtml(cMeta.color)};"></div>
          </div>
        </div>

        ${
          isToppingUp
            ? `
          <form class="goal-topup-form" data-goal-topup-form="${escapeHtml(g.id)}" style="display:flex;gap:8px;align-items:center;padding-top:10px;border-top:1px solid var(--border);">
            <div class="input-prefix-wrap" style="flex:1;">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" name="addAmount" type="number" min="1" max="1000000000" step="10" placeholder="Amount saved" required autofocus />
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
            <button type="button" class="btn btn-ghost btn-sm" data-goal-topup-cancel>Cancel</button>
          </form>
        `
            : `
          <div style="display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px solid var(--border);gap:8px;flex-wrap:wrap;">
            <span class="secondary num" style="font-size:0.79rem;">
              ${
                isAchieved
                  ? 'Target reached — great work!'
                  : `${formatCurrency(remaining, currency, { decimals: 0 })} to go (~${formatCurrency(monthlyNeeded, currency, { decimals: 0 })}/mo)`
              }
            </span>
            ${
              !isAchieved
                ? `<button type="button" class="btn btn-secondary btn-sm" data-goal-topup-open="${escapeHtml(g.id)}">
                    ${icon('plus', 14)} <span>Add Progress</span>
                  </button>`
                : ''
            }
          </div>
        `
        }
      </article>
    `;
  };

  return `
    <!-- Bank Balances & Wealth Summary Strip -->
    <section class="salary-pulse-grid">
      <div class="card pulse-stat-card">
        <div>
          <div class="section-label">
            Total Cash in Banks ${tip('Money you can access right away across your Daily Checking and High-Yield / Emergency Savings accounts.')}
          </div>
          <div class="pulse-big num" style="margin-top:8px;color:var(--accent-ink);">${formatCurrency(liquidTotal, currency, { decimals: 0 })}</div>
        </div>
        <div class="secondary num" style="font-size:0.82rem;">
          Emergency Runway: <strong>${runwayMonths.toFixed(1)} months</strong> ${tip('How many months your liquid cash could cover your core living expenses if your paycheck stopped.')}
        </div>
      </div>

      <div class="card pulse-stat-card">
        <div>
          <div class="section-label">
            Investments &amp; Locked PF ${tip('Long-term wealth growing in brokerage/ETFs and employer-matched Provident Fund / Pension accounts.')}
          </div>
          <div class="pulse-big num" style="margin-top:8px;">${formatCurrency(investedTotal, currency, { decimals: 0 })}</div>
        </div>
        <div class="secondary num" style="font-size:0.82rem;">
          Total Combined Worth: <strong>${formatCurrency(totalNetBalance, currency, { decimals: 0 })}</strong>
        </div>
      </div>

      <div class="card pulse-stat-card">
        <div>
          <div class="section-label">
            Goals Achievement ${tip('Tracks how much you have saved across all your Short-Term and Long-Term goals combined.')}
          </div>
          <div class="pulse-big num" style="margin-top:8px;">
            ${achievedGoals.length} <span class="muted" style="font-size:1.15rem;">of ${goalsList.length}</span>
          </div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:5px;">
            <span class="secondary num">${formatCurrency(totalGoalSaved, currency, { decimals: 0 })} saved</span>
            <span class="num" style="font-weight:600;">${overallGoalPct.toFixed(0)}%</span>
          </div>
          <div class="progress-track progress-track-sm">
            <div class="progress-fill" style="width:${clamp(overallGoalPct, 0, 100)}%;"></div>
          </div>
        </div>
      </div>
    </section>

    <!-- What's in the Banks Grid -->
    <section style="margin-bottom:28px;">
      <div class="section-header-row">
        <div>
          <h2 class="section-title">
            What's in the Banks ${tip('Snapshot of your accounts so you can see liquid cash separately from investments and locked retirement funds.')}
          </h2>
          <p class="secondary" style="font-size:0.84rem;">Update your account balances anytime—liquid cash automatically syncs with your Emergency Runway.</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="dash-manage-banks-inline">
          ${icon('edit', 14)} <span>Update Balances</span>
        </button>
      </div>

      <div class="bank-cards-grid">
        ${bankAccounts
          .map((acc) => {
            const tMeta = getBankTypeMeta(acc.type);
            return `
            <div class="card bank-card" style="border-top-color:${tMeta.color};">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                <span class="badge badge-neutral">${escapeHtml(tMeta.label.split(' / ')[0])}</span>
                ${tip(tMeta.tip)}
              </div>
              <div style="font-size:0.88rem;font-weight:600;color:var(--ink-secondary);">${escapeHtml(acc.name)}</div>
              <div class="num" style="font-family:var(--font-serif);font-size:1.5rem;font-weight:500;margin-top:4px;">
                ${formatCurrency(acc.balance, currency, { decimals: 0 })}
              </div>
            </div>
          `;
          })
          .join('')}
      </div>
    </section>

    <!-- Categorized Short-Term & Long-Term Goals & Achievements -->
    <section>
      <div class="section-header-row" style="margin-bottom:14px;">
        <div>
          <h2 class="section-title">
            Goals &amp; Achievements ${tip('Organize every life goal by horizon (Short-Term vs Long-Term) and type (Must-Have, Life Milestone like Marriage, Wealth, or Want).')}
          </h2>
          <p class="secondary" style="font-size:0.84rem;">Track Must-Haves, Life Milestones (Marriage, Home), Wealth building, and Wants separately.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <div class="tabs">
            <button type="button" class="tab-btn ${hFilter === 'all' ? 'active' : ''}" data-goal-hfilter="all">All</button>
            <button type="button" class="tab-btn ${hFilter === 'short' ? 'active' : ''}" data-goal-hfilter="short">Short-Term</button>
            <button type="button" class="tab-btn ${hFilter === 'long' ? 'active' : ''}" data-goal-hfilter="long">Long-Term</button>
          </div>
          <select class="select" id="dash-goal-cat-filter" style="width:auto;min-width:155px;" aria-label="Filter by goal category">
            <option value="all" ${cFilter === 'all' ? 'selected' : ''}>All Goal Types</option>
            ${GOAL_CATEGORIES.map(
              (c) => `<option value="${c.id}" ${cFilter === c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>`
            ).join('')}
          </select>
        </div>
      </div>

      ${
        goalsList.length === 0
          ? `
        <div class="empty-state">
          <div class="empty-state-icon">${icon('compass', 22)}</div>
          <h3>Start with your first financial goal</h3>
          <p>Click a popular template below to add a Short-Term or Long-Term goal instantly, or create your own custom goal.</p>
          <div class="preset-strip" style="justify-content:center;max-width:620px;margin:0 auto 18px;">
            ${GOAL_PRESETS.slice(0, 6)
              .map(
                (p, i) => `
              <button type="button" class="preset-chip" data-quick-add-preset="${i}">+ ${escapeHtml(p.name)}</button>
            `
              )
              .join('')}
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="dash-empty-add-goal">Create Custom Goal</button>
        </div>
      `
          : filteredGoals.length === 0
          ? `<div class="card card-compact"><p class="secondary">No goals match that filter. Try switching back to <strong>All</strong>.</p></div>`
          : `
        ${
          shortGoals.length > 0
            ? `
          <div style="margin-bottom:22px;">
            <div class="section-label" style="margin-bottom:10px;">
              Short-Term Goals (0–24 Months) ${tip('Keep short-term goal money safe in a bank or high-yield savings account so market dips cannot delay your plans.')}
            </div>
            <div class="goals-grid">
              ${shortGoals.map(renderGoalCard).join('')}
            </div>
          </div>
        `
            : ''
        }

        ${
          longGoals.length > 0
            ? `
          <div>
            <div class="section-label" style="margin-bottom:10px;">
              Long-Term Goals &amp; Milestones (2+ Years) ${tip('Multi-year horizons like Marriage, Property Downpayment, or Index Fund Investing where steady monthly contributions compound over time.')}
            </div>
            <div class="goals-grid">
              ${longGoals.map(renderGoalCard).join('')}
            </div>
          </div>
        `
            : ''
        }
      `
      }
    </section>
  `;
}

export function bindDashboardEvents(root, state) {
  // 2-Tab Switcher
  root.querySelectorAll('[data-dash-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.getAttribute('data-dash-tab');
      if (nextTab !== state.dashboardTab) {
        topUpGoalId = null;
        store.setState({ dashboardTab: nextTab }, 'page');
      }
    });
  });

  // Month Switcher
  root.querySelectorAll('[data-dash-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.getAttribute('data-dash-month'));
      const nextMonth = shiftMonth(state.selectedMonth, delta);
      store.setState(
        {
          selectedMonth: nextMonth,
          expenseFilters: { ...state.expenseFilters, month: nextMonth },
        },
        'page'
      );
    });
  });

  // Inline Salary Cycle Start/End Edit
  root.querySelector('#dash-toggle-cycle-edit')?.addEventListener('click', () => {
    editingSalaryCycle = !editingSalaryCycle;
    store.notify('page');
  });
  root.querySelector('#dc-cancel')?.addEventListener('click', () => {
    editingSalaryCycle = false;
    store.notify('page');
  });
  root.querySelector('#dash-cycle-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const startDate = String(fd.get('startDate') || '');
    const endDate = String(fd.get('endDate') || '');
    if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate) || endDate < startDate) {
      store.toast('Ending date must be on or after the starting date.', 'error');
      return;
    }
    const payday = clamp(Number(startDate.slice(8, 10)) || 1, 1, 28);
    await withSubmitLock(form, async () => {
      try {
        editingSalaryCycle = false;
        await store.saveSalaryCycle({ payday, startDate, endDate });
      } catch (err) {
        store.toast(err.message || 'Could not save salary cycle dates.', 'error');
      }
    });
  });

  // Inline Monthly Budget Target Edit
  root.querySelector('#dash-toggle-budget-edit')?.addEventListener('click', () => {
    editingBudgetGoal = !editingBudgetGoal;
    store.notify('page');
  });

  root.querySelector('#dash-budget-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const goal = Number(new FormData(form).get('goal'));
    if (!validateNonNegativeAmount(goal)) {
      store.toast('Monthly budget target must be between 0 and 1,000,000,000.', 'error');
      return;
    }
    await withSubmitLock(form, async () => {
      try {
        editingBudgetGoal = false;
        await store.updateProfile({ monthlyBudgetGoal: goal });
      } catch (err) {
        store.toast(err.message || 'Could not update budget goal.', 'error');
      }
    });
  });

  // Quick Nav / Category Filters
  root.querySelectorAll('[data-action="manage-categories"]').forEach((btn) => {
    btn.addEventListener('click', () => store.openModal('categories', null));
  });

  root.querySelectorAll('[data-cat-filter]').forEach((card) => {
    const cycle = getActiveSalaryCycle(state.profile || {}, state.selectedMonth);
    const useCycleFilter = cycle.payday !== 1 || cycle.isCustomRange;
    const go = () =>
      store.navigate('expenses', {
        expenseCategoryId: card.getAttribute('data-cat-filter'),
        expenseMonthFilter: useCycleFilter ? 'salary_cycle' : state.selectedMonth,
      });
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

  // Tab 2 — Banks & Goals Events
  const openBanks = () => store.openModal('banks', null);
  root.querySelector('#dash-manage-banks')?.addEventListener('click', openBanks);
  root.querySelector('#dash-manage-banks-inline')?.addEventListener('click', openBanks);

  const openNewGoal = () => store.openModal('goal', null);
  root.querySelector('#dash-add-goal')?.addEventListener('click', openNewGoal);
  root.querySelector('#dash-empty-add-goal')?.addEventListener('click', openNewGoal);

  root.querySelectorAll('[data-quick-add-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const preset = GOAL_PRESETS[Number(btn.getAttribute('data-quick-add-preset'))];
      if (!preset) return;
      await withSubmitLock(btn, async () => {
        try {
          await store.upsertGoal({ ...preset, savedAmount: 0 });
        } catch (err) {
          store.toast(err.message || 'Could not add goal.', 'error');
        }
      });
    });
  });

  root.querySelectorAll('[data-goal-hfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setState({ goalHorizonFilter: btn.getAttribute('data-goal-hfilter') }, 'page');
    });
  });

  root.querySelector('#dash-goal-cat-filter')?.addEventListener('change', (e) => {
    store.setState({ goalCategoryFilter: e.target.value }, 'page');
  });

  root.querySelectorAll('[data-goal-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = store.getGoalsList().find((item) => item.id === btn.getAttribute('data-goal-edit'));
      if (g) store.openModal('goal', g);
    });
  });

  root.querySelectorAll('[data-goal-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await withSubmitLock(btn, async () => {
        try {
          await store.removeGoal(btn.getAttribute('data-goal-delete'));
        } catch (err) {
          store.toast(err.message || 'Could not delete goal.', 'error');
        }
      });
    });
  });

  root.querySelectorAll('[data-goal-topup-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      topUpGoalId = btn.getAttribute('data-goal-topup-open');
      store.notify('page');
    });
  });

  root.querySelectorAll('[data-goal-topup-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      topUpGoalId = null;
      store.notify('page');
    });
  });

  root.querySelectorAll('[data-goal-topup-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = form.getAttribute('data-goal-topup-form');
      const amt = Number(new FormData(form).get('addAmount'));
      if (!validatePositiveAmount(amt)) {
        store.toast('Please enter a positive savings amount up to 1,000,000,000.', 'error');
        return;
      }
      await withSubmitLock(form, async () => {
        try {
          topUpGoalId = null;
          await store.topUpGoal(id, amt);
        } catch (err) {
          store.toast(err.message || 'Could not update goal progress.', 'error');
        }
      });
    });
  });

  // Delegate nav buttons rendered inside page body
  root.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => store.navigate(btn.getAttribute('data-nav')));
  });
  root.querySelectorAll('[data-action="quick-add-expense"]').forEach((btn) => {
    btn.addEventListener('click', () => store.openModal('expense', null));
  });
}
