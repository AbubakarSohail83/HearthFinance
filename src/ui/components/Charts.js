import { clamp, escapeHtml, formatCurrency } from '../../utils/format.js';

/**
 * Bespoke Editorial Interactive SVG Charts (Retina-sharp, zero external CDN, zero blue palette)
 */

export function renderCategoryDonutChart(slices, total, currency) {
  if (!slices.length || total <= 0) {
    return `<div class="empty-state" style="padding:36px 16px;"><p style="margin:0;">No spending recorded in this period.</p></div>`;
  }

  const size = 210;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 78;
  const strokeWidth = 26;
  const circumference = 2 * Math.PI * radius;

  let cumulativePct = 0;
  const segments = slices.map((slice) => {
    const pct = slice.amount / total;
    const dash = Math.max(2, pct * circumference - (slices.length > 1 ? 3 : 0));
    const offset = -cumulativePct * circumference;
    cumulativePct += pct;
    return { ...slice, pct, dash, offset };
  });

  return `
    <div class="donut-wrap">
      <div class="donut-svg-box">
        <svg viewBox="0 0 ${size} ${size}" width="100%" height="100%" role="img" aria-label="Category breakdown donut chart">
          <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="var(--bg-subtle)" stroke-width="${strokeWidth}" />
          ${segments
            .map(
              (seg) => `
            <circle
              cx="${cx}"
              cy="${cy}"
              r="${radius}"
              fill="none"
              stroke="${escapeHtml(seg.color)}"
              stroke-width="${strokeWidth}"
              stroke-dasharray="${seg.dash.toFixed(2)} ${circumference.toFixed(2)}"
              stroke-dashoffset="${seg.offset.toFixed(2)}"
              transform="rotate(-90 ${cx} ${cy})"
              style="cursor:pointer;transition:stroke-width 150ms ease, opacity 150ms ease;"
              data-donut-tip="${escapeHtml(seg.name)}: ${escapeHtml(formatCurrency(seg.amount, currency, { decimals: 0 }))} (${(seg.pct * 100).toFixed(1)}%)"
            />
          `
            )
            .join('')}
        </svg>
        <div class="donut-center">
          <span class="donut-center-label" id="donut-center-label">Total</span>
          <span class="donut-center-value num" id="donut-center-val">${formatCurrency(total, currency, { decimals: 0 })}</span>
        </div>
      </div>

      <div class="donut-legend">
        ${segments
          .slice(0, 8)
          .map(
            (seg) => `
          <div class="legend-row" data-donut-tip="${escapeHtml(seg.name)}: ${escapeHtml(formatCurrency(seg.amount, currency, { decimals: 0 }))} (${(seg.pct * 100).toFixed(1)}%)">
            <span class="legend-dot" style="background:${escapeHtml(seg.color)};"></span>
            <span class="legend-name">${escapeHtml(seg.name)}</span>
            <span class="legend-pct num">${(seg.pct * 100).toFixed(0)}%</span>
            <span class="legend-val num">${formatCurrency(seg.amount, currency, { decimals: 0 })}</span>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

export function renderMonthlyTrendChart(monthSeries, budgetGoal, currency) {
  if (!monthSeries.length) {
    return `<div class="empty-state" style="padding:36px 16px;"><p style="margin:0;">Not enough monthly history yet.</p></div>`;
  }

  const width = 540;
  const height = 240;
  const pad = { top: 22, right: 18, bottom: 34, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(budgetGoal || 0, ...monthSeries.map((m) => m.total), 100) * 1.12;
  const yFor = (val) => pad.top + plotH - (val / maxVal) * plotH;

  const stepW = plotW / monthSeries.length;
  const barW = Math.min(44, stepW * 0.56);

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const budgetY = budgetGoal > 0 ? yFor(budgetGoal) : null;

  // Connecting trend polyline points
  const linePoints = monthSeries
    .map((m, i) => {
      const cx = pad.left + stepW * i + stepW / 2;
      return `${cx.toFixed(1)},${yFor(m.total).toFixed(1)}`;
    })
    .join(' ');

  return `
    <div class="svg-chart-shell" data-chart-shell="trend">
      <div class="chart-tooltip num" data-chart-tooltip></div>
      <svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;overflow:visible;" role="img" aria-label="Month-over-month spending trend">
        ${gridTicks
          .map((t) => {
            const val = maxVal * t;
            const y = yFor(val);
            return `
            <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${t === 0 ? '' : '3 4'}" />
            <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="10.5" class="num">${escapeHtml(
              formatCurrency(val, currency, { compact: true, decimals: 0 })
            )}</text>
          `;
          })
          .join('')}

        ${
          budgetY !== null
            ? `
          <line x1="${pad.left}" y1="${budgetY.toFixed(1)}" x2="${width - pad.right}" y2="${budgetY.toFixed(1)}" stroke="var(--amber)" stroke-width="1.6" stroke-dasharray="6 4" />
          <text x="${width - pad.right}" y="${(budgetY - 6).toFixed(1)}" text-anchor="end" fill="var(--amber-ink)" font-size="10.5" font-weight="600">Budget Goal</text>
        `
            : ''
        }

        ${monthSeries
          .map((m, i) => {
            const cx = pad.left + stepW * i + stepW / 2;
            const x = cx - barW / 2;
            const y = yFor(m.total);
            const h = Math.max(2, pad.top + plotH - y);
            const over = budgetGoal > 0 && m.total > budgetGoal;
            const fill = m.isSelected
              ? over
                ? 'var(--terracotta)'
                : 'var(--accent)'
              : over
              ? 'rgba(194, 84, 56, 0.55)'
              : 'rgba(29, 107, 82, 0.42)';

            return `
            <g data-hover-tip="${escapeHtml(m.fullLabel)}: ${escapeHtml(formatCurrency(m.total, currency, { decimals: 0 }))}${
              over ? ' (Over Goal)' : ''
            }" style="cursor:pointer;">
              <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="7" fill="${fill}" />
              <text x="${cx.toFixed(1)}" y="${height - 10}" text-anchor="middle" fill="${
              m.isSelected ? 'var(--ink-primary)' : 'var(--ink-muted)'
            }" font-size="11" font-weight="${m.isSelected ? '700' : '500'}">${escapeHtml(m.shortLabel)}</text>
            </g>
          `;
          })
          .join('')}

        <polyline fill="none" stroke="var(--ink-primary)" stroke-opacity="0.35" stroke-width="1.8" points="${linePoints}" pointer-events="none" />
        ${monthSeries
          .map((m, i) => {
            const cx = pad.left + stepW * i + stepW / 2;
            const y = yFor(m.total);
            return `<circle cx="${cx.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="var(--bg-surface)" stroke="var(--ink-primary)" stroke-width="1.8" pointer-events="none" />`;
          })
          .join('')}
      </svg>
    </div>
  `;
}

export function renderBudgetVsActualBars(rows, currency) {
  if (!rows.length) {
    return `<div class="empty-state" style="padding:30px 16px;"><p style="margin:0;">Set monthly category limits in Manage Categories to compare targets against actuals.</p></div>`;
  }

  return `
    <div class="budget-vs-list">
      ${rows
        .map((r) => {
          const pct = r.limit > 0 ? (r.actual / r.limit) * 100 : 0;
          const over = r.limit > 0 && r.actual > r.limit;
          const tone = pct >= 100 ? 'terracotta' : pct >= 80 ? 'amber' : 'emerald';
          return `
          <div>
            <div class="bva-row-head">
              <span style="display:flex;align-items:center;gap:8px;font-weight:600;">
                <span style="width:9px;height:9px;border-radius:3px;background:${escapeHtml(r.color)};"></span>
                ${escapeHtml(r.name)}
              </span>
              <span class="num" style="font-size:0.82rem;color:${over ? 'var(--terracotta)' : 'var(--ink-secondary)'};">
                <strong>${formatCurrency(r.actual, currency, { decimals: 0 })}</strong> / ${formatCurrency(r.limit, currency, { decimals: 0 })}
                <span style="color:var(--ink-muted);margin-left:4px;">(${pct.toFixed(0)}%)</span>
              </span>
            </div>
            <div class="progress-track progress-track-sm">
              <div class="progress-fill ${tone !== 'emerald' ? `tone-${tone}` : ''}" style="width:${clamp(pct, 0, 100)}%;${
            tone === 'emerald' ? `background:${escapeHtml(r.color)};` : ''
          }"></div>
            </div>
          </div>
        `;
        })
        .join('')}
    </div>
  `;
}

export function renderDailyCadenceChart(dailySeries, avgDaily, currency) {
  if (!dailySeries.length) {
    return `<div class="empty-state" style="padding:30px 16px;"><p style="margin:0;">No daily transactions in this month.</p></div>`;
  }

  const width = 540;
  const height = 210;
  const pad = { top: 20, right: 12, bottom: 28, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(avgDaily * 1.4, ...dailySeries.map((d) => d.total), 50) * 1.1;
  const yFor = (val) => pad.top + plotH - (val / maxVal) * plotH;
  const stepW = plotW / dailySeries.length;
  const barW = Math.max(4, stepW * 0.66);
  const avgY = yFor(avgDaily);

  return `
    <div class="svg-chart-shell" data-chart-shell="daily">
      <div class="chart-tooltip num" data-chart-tooltip></div>
      <svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;overflow:visible;" role="img" aria-label="Daily spending cadence chart">
        ${[0, 0.5, 1]
          .map((t) => {
            const val = maxVal * t;
            const y = yFor(val);
            return `
            <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${t === 0 ? '' : '3 4'}" />
            <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="10" class="num">${escapeHtml(
              formatCurrency(val, currency, { compact: true, decimals: 0 })
            )}</text>
          `;
          })
          .join('')}

        ${dailySeries
          .map((d, idx) => {
            const cx = pad.left + idx * stepW + stepW / 2;
            const x = cx - barW / 2;
            const y = yFor(d.total);
            const h = Math.max(d.total > 0 ? 3 : 1, pad.top + plotH - y);
            const showTick = d.day === 1 || d.day % 5 === 0 || d.day === dailySeries.length;
            const fill =
              d.total === 0
                ? 'var(--bg-subtle)'
                : d.total > avgDaily * 2
                ? 'var(--terracotta)'
                : 'var(--accent)';

            return `
            <g data-hover-tip="Day ${d.day}: ${escapeHtml(formatCurrency(d.total, currency, { decimals: 0 }))}" style="cursor:pointer;">
              <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}" />
              ${
                showTick
                  ? `<text x="${cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="var(--ink-muted)" font-size="10" class="num">${d.day}</text>`
                  : ''
              }
            </g>
          `;
          })
          .join('')}

        <line x1="${pad.left}" y1="${avgY.toFixed(1)}" x2="${width - pad.right}" y2="${avgY.toFixed(1)}" stroke="var(--amber)" stroke-width="1.5" stroke-dasharray="5 4" pointer-events="none" />
        <text x="${width - pad.right}" y="${(avgY - 5).toFixed(1)}" text-anchor="end" fill="var(--amber-ink)" font-size="10" font-weight="600">Avg ${escapeHtml(
          formatCurrency(avgDaily, currency, { decimals: 0 })
        )}/d</text>
      </svg>
    </div>
  `;
}

export function bindChartInteractions(root) {
  // Interactive SVG tooltips for Trend & Daily charts
  root.querySelectorAll('[data-chart-shell]').forEach((shell) => {
    const tip = shell.querySelector('[data-chart-tooltip]');
    if (!tip) return;
    shell.querySelectorAll('[data-hover-tip]').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        tip.textContent = el.getAttribute('data-hover-tip');
        tip.classList.add('visible');
      });
      el.addEventListener('mouseleave', () => {
        tip.classList.remove('visible');
      });
    });
  });

  // Donut center live readout on hover
  const centerLabel = root.querySelector('#donut-center-label');
  const centerVal = root.querySelector('#donut-center-val');
  if (centerLabel && centerVal) {
    const defaultLabel = centerLabel.textContent;
    const defaultVal = centerVal.textContent;
    root.querySelectorAll('[data-donut-tip]').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        const text = el.getAttribute('data-donut-tip') || '';
        const [name, rest] = text.split(': ');
        centerLabel.textContent = name || defaultLabel;
        centerVal.textContent = (rest || defaultVal).split(' (')[0];
      });
      el.addEventListener('mouseleave', () => {
        centerLabel.textContent = defaultLabel;
        centerVal.textContent = defaultVal;
      });
    });
  }
}
