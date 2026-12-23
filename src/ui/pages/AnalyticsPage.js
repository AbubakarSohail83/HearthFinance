import {
  escapeHtml,
  findCategoryBySlug,
  formatCurrency,
  formatMonthLabel,
  getDaysElapsedInMonth,
  getDaysInMonth,
  getMonthKeyFromDate,
  getRecentMonthKeys,
  parseMonthKey,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { tip } from '../../utils/tooltips.js';
import { store } from '../../state/store.js';
import {
  bindChartInteractions,
  renderBudgetVsActualBars,
  renderCategoryDonutChart,
  renderDailyCadenceChart,
  renderMonthlyTrendChart,
} from '../components/Charts.js';

function shiftMonth(monthKey, delta) {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(year, month - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function renderAnalyticsPage(state) {
  const currency = state.profile?.currency || 'SGD';
  const budgetGoal = Math.max(0, Number(state.profile?.monthlyBudgetGoal) || 0);
  const monthKey = state.selectedMonth;
  const prevMonthKey = shiftMonth(monthKey, -1);
  const rangeCount = state.analyticsRange || 6;

  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const monthExpenses = state.expenses.filter((e) => getMonthKeyFromDate(e.date) === monthKey);
  const prevMonthExpenses = state.expenses.filter((e) => getMonthKeyFromDate(e.date) === prevMonthKey);

  const monthTotal = monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const prevTotal = prevMonthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const momDelta = prevTotal > 0 ? ((monthTotal - prevTotal) / prevTotal) * 100 : 0;

  const daysInMonth = getDaysInMonth(monthKey);
  const daysElapsed = getDaysElapsedInMonth(monthKey);
  const avgDaily = monthTotal / Math.max(1, daysElapsed);
  const projectedMonthEnd = avgDaily * daysInMonth;

  // Category Breakdown for selected month
  const catSums = new Map();
  monthExpenses.forEach((e) => {
    catSums.set(e.categoryId, (catSums.get(e.categoryId) || 0) + (Number(e.amount) || 0));
  });

  const slices = [...catSums.entries()]
    .map(([id, amount]) => {
      const cat = catMap.get(id) || { name: 'Other', color: '#524B43' };
      return { id, name: cat.name, color: cat.color, amount };
    })
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const topCat = slices[0] || null;
  const foodCat = findCategoryBySlug(state.categories, 'cat_food', 'Food');
  const homeMiscCat = findCategoryBySlug(state.categories, 'cat_home_misc', 'Home Misc');
  const foodAmt = foodCat ? catSums.get(foodCat.id) || 0 : 0;
  const homeMiscAmt = homeMiscCat ? catSums.get(homeMiscCat.id) || 0 : 0;

  // Month-over-Month Trend Series
  const trendMonthKeys = getRecentMonthKeys(rangeCount, monthKey);
  const monthSeries = trendMonthKeys.map((mk) => {
    const total = state.expenses
      .filter((e) => getMonthKeyFromDate(e.date) === mk)
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return {
      key: mk,
      shortLabel: formatMonthLabel(mk, 'month-only').slice(0, 3),
      fullLabel: formatMonthLabel(mk, 'long'),
      total,
      isSelected: mk === monthKey,
    };
  });

  // Budget vs Actual per Category
  const bvaRows = state.categories
    .filter((c) => c.type !== 'income' && Number(c.monthlyLimit) > 0)
    .map((c) => ({
      name: c.name,
      color: c.color,
      limit: Number(c.monthlyLimit),
      actual: catSums.get(c.id) || 0,
    }))
    .sort((a, b) => b.actual / b.limit - a.actual / a.limit);

  // Daily Spend Cadence for selected month
  const dailyMap = new Map();
  monthExpenses.forEach((e) => {
    const dayNum = Number((e.date || '').slice(8, 10));
    if (dayNum >= 1 && dayNum <= daysInMonth) {
      dailyMap.set(dayNum, (dailyMap.get(dayNum) || 0) + (Number(e.amount) || 0));
    }
  });
  const dailySeries = Array.from({ length: daysInMonth }, (_, i) => ({
    day: i + 1,
    total: dailyMap.get(i + 1) || 0,
  }));

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Trends &amp; Analytics</h1>
        <p class="page-subtitle">Visual cash-flow patterns, category concentration, and budget discipline over time.</p>
      </div>
      <div class="page-header-actions">
        <div class="tabs" role="tablist" aria-label="Trend timeframe">
          <button type="button" class="tab-btn ${rangeCount === 3 ? 'active' : ''}" data-analytics-range="3">3 Months</button>
          <button type="button" class="tab-btn ${rangeCount === 6 ? 'active' : ''}" data-analytics-range="6">6 Months</button>
        </div>
        <div class="month-switcher">
          <button type="button" class="btn btn-ghost btn-icon-sm" data-analytics-month="-1" title="Previous month">
            ${icon('chevronLeft', 16)}
          </button>
          <span class="month-switcher-label">${escapeHtml(formatMonthLabel(monthKey, 'short'))}</span>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-analytics-month="1" title="Next month">
            ${icon('chevronRight', 16)}
          </button>
        </div>
      </div>
    </div>

    <!-- Editorial Insights Strip -->
    <section class="insights-grid">
      <div class="card insight-card">
        <div class="section-label">Top Category ${tip('The single spending category taking the largest share of your outflow this month.')}</div>
        <div class="insight-card-val">${topCat ? escapeHtml(topCat.name) : '—'}</div>
        <div class="insight-card-sub num">
          ${
            topCat
              ? `${formatCurrency(topCat.amount, currency, { decimals: 0 })} (${((topCat.amount / Math.max(1, monthTotal)) * 100).toFixed(0)}% of month)`
              : 'No data yet'
          }
        </div>
      </div>

      <div class="card insight-card">
        <div class="section-label">Average Daily Spend ${tip('Total spent this month divided by the number of days elapsed so far, plus your projected month-end total at this pace.')}</div>
        <div class="insight-card-val num">${formatCurrency(avgDaily, currency, { decimals: 0 })}/day</div>
        <div class="insight-card-sub num">
          Projected month-end: <strong>${formatCurrency(projectedMonthEnd, currency, { decimals: 0 })}</strong>
        </div>
      </div>

      <div class="card insight-card">
        <div class="section-label">Food vs. Home Misc ${tip('Compares grocery & dining spending (Food) directly against household supplies & toiletries (Home Misc).')}</div>
        <div class="insight-card-val num" style="font-size:1.3rem;">
          ${formatCurrency(foodAmt, currency, { decimals: 0 })} <span class="muted" style="font-size:0.95rem;">/</span> ${formatCurrency(homeMiscAmt, currency, { decimals: 0 })}
        </div>
        <div class="insight-card-sub">
          Food is ${
            foodAmt + homeMiscAmt > 0 ? `${Math.round((foodAmt / (foodAmt + homeMiscAmt)) * 100)}%` : '0%'
          } of combined household spend
        </div>
      </div>

      <div class="card insight-card">
        <div class="section-label">vs. Previous Month ${tip('Percentage change in total spending compared to the prior calendar month. Negative means you spent less!')}</div>
        <div class="insight-card-val num" style="color:${
          momDelta > 5 ? 'var(--terracotta)' : momDelta < -2 ? 'var(--accent-ink)' : 'var(--ink-primary)'
        };">
          ${prevTotal > 0 ? `${momDelta >= 0 ? '+' : ''}${momDelta.toFixed(1)}%` : '—'}
        </div>
        <div class="insight-card-sub num">
          ${formatMonthLabel(prevMonthKey, 'short')}: ${formatCurrency(prevTotal, currency, { decimals: 0 })}
        </div>
      </div>
    </section>

    <!-- Primary Charts Row -->
    <section class="charts-grid-2">
      <div class="card">
        <div class="chart-card-head">
          <div>
            <h2 class="section-title">Category Breakdown</h2>
            <p class="secondary" style="font-size:0.82rem;">Hover a ring segment or category to inspect exact totals.</p>
          </div>
          <span class="badge badge-neutral">${escapeHtml(formatMonthLabel(monthKey, 'short'))}</span>
        </div>
        ${renderCategoryDonutChart(slices, monthTotal, currency)}
      </div>

      <div class="card">
        <div class="chart-card-head">
          <div>
            <h2 class="section-title">Month-over-Month Trend</h2>
            <p class="secondary" style="font-size:0.82rem;">Total monthly outflow vs. your Monthly Budget Goal line.</p>
          </div>
          <span class="badge badge-amber num">Goal: ${formatCurrency(budgetGoal, currency, { decimals: 0 })}</span>
        </div>
        ${renderMonthlyTrendChart(monthSeries, budgetGoal, currency)}
      </div>
    </section>

    <!-- Secondary Charts Row -->
    <section class="charts-grid-2">
      <div class="card">
        <div class="chart-card-head">
          <div>
            <h2 class="section-title">Budget vs. Actual by Category</h2>
            <p class="secondary" style="font-size:0.82rem;">How each spending category tracks against its soft monthly cap.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="manage-categories">Edit caps</button>
        </div>
        ${renderBudgetVsActualBars(bvaRows, currency)}
      </div>

      <div class="card">
        <div class="chart-card-head">
          <div>
            <h2 class="section-title">Daily Spending Cadence</h2>
            <p class="secondary" style="font-size:0.82rem;">Day-by-day outflow spikes compared against your daily average.</p>
          </div>
          <span class="badge badge-neutral num">${daysInMonth} days</span>
        </div>
        ${renderDailyCadenceChart(dailySeries, avgDaily, currency)}
      </div>
    </section>
  `;
}

export function bindAnalyticsEvents(root, state) {
  bindChartInteractions(root);

  root.querySelectorAll('[data-analytics-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.getAttribute('data-analytics-month'));
      const next = shiftMonth(state.selectedMonth, delta);
      store.setState({ selectedMonth: next });
    });
  });

  root.querySelectorAll('[data-analytics-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setState({ analyticsRange: Number(btn.getAttribute('data-analytics-range')) });
    });
  });

  root.querySelectorAll('[data-action="manage-categories"]').forEach((btn) => {
    btn.addEventListener('click', () => store.openModal('categories', null));
  });
}
