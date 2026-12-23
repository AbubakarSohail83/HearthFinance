import {
  ALLOCATION_FRAMEWORKS,
  LONG_TERM_GOAL_OPTIONS,
  VISA_TYPES,
} from '../../config/constants.js';
import {
  escapeHtml,
  findCategoryBySlug,
  formatCurrency,
  formatMonthLabel,
  generateId,
  getCurrencyMeta,
  getMonthKeyFromDate,
  parseMonthKey,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { calculateIncomeTax, getTaxCountry, TAX_COUNTRIES } from '../../utils/taxEngine.js';
import { computeAllocationPlan } from '../../utils/allocatorEngine.js';
import { store } from '../../state/store.js';

let draftState = null;

function ensureDraft(profile) {
  if (draftState && draftState._uid === profile?.userId) return draftState;
  const saved = profile?.allocatorDraft || {};
  draftState = {
    _uid: profile?.userId || 'user',
    monthlySalary: Number(saved.monthlySalary ?? profile?.monthlySalary ?? 0),
    baseBalance: Number(saved.baseBalance ?? profile?.baseBalance ?? 0),
    countryCode: saved.countryCode || profile?.residency?.countryCode || 'SG',
    arrivalDate: saved.arrivalDate || profile?.residency?.arrivalDate || '',
    visaType: saved.visaType || profile?.residency?.visaType || VISA_TYPES[0],
    customTaxRate: Number(saved.customTaxRate ?? 15),
    applyThirtyPercentRuling: Boolean(saved.applyThirtyPercentRuling),
    utilitiesBreakdown: {
      electricity: Number(saved.utilitiesBreakdown?.electricity ?? 0),
      water: Number(saved.utilitiesBreakdown?.water ?? 0),
      internet: Number(saved.utilitiesBreakdown?.internet ?? 0),
      phone: Number(saved.utilitiesBreakdown?.phone ?? 0),
    },
    rent: Number(saved.rent ?? 0),
    food: Number(saved.food ?? 0),
    homeMisc: Number(saved.homeMisc ?? 0),
    remittance: Number(saved.remittance ?? 0),
    pfEmployeePct: Number(saved.pfEmployeePct ?? 0),
    pfEmployerPct: Number(saved.pfEmployerPct ?? 0),
    framework: saved.framework || 'baby-steps',
    emergencyMonthsTarget: Number(saved.emergencyMonthsTarget ?? 6),
    shortTermGoals: Array.isArray(saved.shortTermGoals)
      ? saved.shortTermGoals.map((g) => ({ ...g }))
      : [],
    longTermGoals: Array.isArray(saved.longTermGoals) ? [...saved.longTermGoals] : ['index-funds'],
  };
  return draftState;
}

function getUtilitiesTotal(draft) {
  const b = draft.utilitiesBreakdown;
  return (
    Math.max(0, Number(b.electricity) || 0) +
    Math.max(0, Number(b.water) || 0) +
    Math.max(0, Number(b.internet) || 0) +
    Math.max(0, Number(b.phone) || 0)
  );
}

function computeLiveModel(draft) {
  const utilities = getUtilitiesTotal(draft);
  const pfEmployee = Math.round(((draft.monthlySalary * (Number(draft.pfEmployeePct) || 0)) / 100) * 100) / 100;
  const pfEmployer = Math.round(((draft.monthlySalary * (Number(draft.pfEmployerPct) || 0)) / 100) * 100) / 100;

  const taxSummary = calculateIncomeTax({
    monthlySalary: draft.monthlySalary,
    countryCode: draft.countryCode,
    arrivalDate: draft.arrivalDate,
    visaType: draft.visaType,
    customTaxRate: draft.customTaxRate,
    annualPfEmployee: pfEmployee * 12,
    applyThirtyPercentRuling: draft.applyThirtyPercentRuling,
  });

  const plan = computeAllocationPlan({
    monthlySalary: draft.monthlySalary,
    baseBalance: draft.baseBalance,
    taxSummary,
    outflows: {
      utilities,
      rent: draft.rent,
      food: draft.food,
      homeMisc: draft.homeMisc,
      remittance: draft.remittance,
      pfEmployee,
      pfEmployer,
    },
    goals: {
      emergencyMonthsTarget: draft.emergencyMonthsTarget,
      shortTermGoals: draft.shortTermGoals,
      longTermGoals: draft.longTermGoals,
    },
    framework: draft.framework,
  });

  return { utilities, pfEmployee, pfEmployer, taxSummary, plan };
}

export function renderAllocatorPage(state) {
  const profile = state.profile || {};
  const draft = ensureDraft(profile);
  const step = state.allocatorStep || 1;
  const country = getTaxCountry(draft.countryCode);
  const currency = profile.currency || country.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);

  const { utilities, pfEmployee, pfEmployer, taxSummary, plan } = computeLiveModel(draft);

  const stepsMeta = [
    { num: 1, label: 'Step 1', title: 'Income & Base' },
    { num: 2, label: 'Step 2', title: 'Country & Tax' },
    { num: 3, label: 'Step 3', title: 'Fixed Outflows' },
    { num: 4, label: 'Step 4', title: 'Goals & Plan' },
  ];

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Smart Salary Allocator &amp; Tax Planner</h1>
        <p class="page-subtitle">A guided 4-step expat planner that estimates your residency taxes and splits every paycheck purposefully.</p>
      </div>
      <div class="page-header-actions">
        <span class="badge badge-emerald">${escapeHtml(country.name)} &bull; ${escapeHtml(taxSummary.statusLabel)}</span>
      </div>
    </div>

    <!-- Stepper -->
    <nav class="wizard-stepper" aria-label="Allocator wizard steps">
      ${stepsMeta
        .map(
          (s) => `
        <button type="button" class="stepper-btn ${step === s.num ? 'active' : ''} ${step > s.num ? 'completed' : ''}" data-alloc-step="${s.num}">
          <span class="stepper-num">${step > s.num ? icon('check', 14) : s.num}</span>
          <span>
            <div class="stepper-label">${s.label}</div>
            <div class="stepper-title">${s.title}</div>
          </span>
        </button>
      `
        )
        .join('')}
    </nav>

    <div class="wizard-layout">
      <!-- Active Step Column -->
      <div class="card">
        ${
          step === 1
            ? renderStep1(draft, currency, curMeta, plan)
            : step === 2
            ? renderStep2(draft, currency, country, taxSummary)
            : step === 3
            ? renderStep3(draft, currency, curMeta, country, utilities, pfEmployee, pfEmployer)
            : renderStep4(draft, currency, curMeta, country, taxSummary, plan)
        }

        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:26px;padding-top:18px;border-top:1px solid var(--border);gap:10px;flex-wrap:wrap;">
          <div>
            ${
              step > 1
                ? `<button type="button" class="btn btn-secondary" data-alloc-step="${step - 1}">
                    ${icon('chevronLeft', 16)} <span>Back</span>
                  </button>`
                : ''
            }
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            ${
              step < 4
                ? `<button type="button" class="btn btn-primary" data-alloc-step="${step + 1}">
                    <span>Continue to Step ${step + 1}</span> ${icon('chevronRight', 16)}
                  </button>`
                : `
                <button type="button" class="btn btn-secondary" id="alloc-apply-budget">
                  Apply Budget Goal to Dashboard
                </button>
                <button type="button" class="btn btn-primary" id="alloc-save-snapshot">
                  ${icon('check', 16)} <span>Save Monthly Snapshot</span>
                </button>
              `
            }
          </div>
        </div>
      </div>

      <!-- Sticky Live Summary Rail -->
      <aside class="wizard-rail">
        <div class="card" style="margin-bottom:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
            <span class="section-label">Live Monthly Summary</span>
            <span class="badge badge-neutral num">${escapeHtml(currency)}</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:10px;font-size:0.86rem;">
            <div class="rail-summary-row">
              <span class="secondary">Gross Monthly Salary</span>
              <strong class="num">${formatCurrency(draft.monthlySalary, currency, { decimals: 0 })}</strong>
            </div>
            <div class="rail-summary-row">
              <span class="secondary">Est. Monthly Tax (${taxSummary.effectiveRate.toFixed(1)}%)</span>
              <strong class="num" style="color:var(--terracotta);">-${formatCurrency(taxSummary.monthlyTax, currency, { decimals: 0 })}</strong>
            </div>
            <div class="rail-summary-row" style="padding-top:10px;border-top:1px solid var(--border);">
              <span style="font-weight:600;">Est. Take-Home Pay</span>
              <strong class="num" style="color:var(--accent-ink);font-size:1.05rem;">${formatCurrency(taxSummary.monthlyTakeHome, currency, { decimals: 0 })}</strong>
            </div>
            <div class="rail-summary-row">
              <span class="secondary">PF Deduction (${draft.pfEmployeePct}%)</span>
              <strong class="num">-${formatCurrency(pfEmployee, currency, { decimals: 0 })}</strong>
            </div>
            <div class="rail-summary-row">
              <span class="secondary">Core Needs</span>
              <strong class="num">-${formatCurrency(plan.coreNeeds, currency, { decimals: 0 })}</strong>
            </div>
            <div class="rail-summary-row">
              <span class="secondary">Remittance Home</span>
              <strong class="num">-${formatCurrency(plan.remittance, currency, { decimals: 0 })}</strong>
            </div>
            <div class="rail-summary-row" style="padding-top:10px;border-top:1px solid var(--border);">
              <span style="font-weight:600;">${plan.isDeficit ? 'Monthly Deficit' : 'Allocatable Surplus'}</span>
              <strong class="num" style="color:${plan.isDeficit ? 'var(--terracotta)' : 'var(--accent-ink)'};">
                ${plan.isDeficit ? `-${formatCurrency(plan.deficitAmount, currency, { decimals: 0 })}` : formatCurrency(plan.shortTermSavings + plan.longTermInvesting + plan.funMoney, currency, { decimals: 0 })}
              </strong>
            </div>
          </div>

          <div class="card-tinted" style="margin-top:16px;padding:13px 15px;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;">
              <span style="font-size:0.76rem;font-weight:600;color:var(--ink-muted);text-transform:uppercase;">Total Wealth Velocity</span>
              <span class="badge badge-emerald num">${plan.savingsRateOfGross.toFixed(0)}% rate</span>
            </div>
            <div class="num" style="font-size:1.25rem;font-weight:700;margin-top:4px;">
              ${formatCurrency(plan.totalMonthlyWealthAdded, currency, { decimals: 0 })}<span style="font-size:0.8rem;font-weight:500;color:var(--ink-muted);"> /mo</span>
            </div>
            <div style="font-size:0.76rem;color:var(--ink-secondary);margin-top:3px;">
              Liquid savings + investing + locked ${escapeHtml(country.pfLabel)} (incl. employer match)
            </div>
          </div>
        </div>

        <div class="card card-compact">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="section-label">Cash Runway Check</span>
            <span class="badge ${plan.currentRunwayMonths >= draft.emergencyMonthsTarget ? 'badge-emerald' : 'badge-amber'} num">
              ${plan.currentRunwayMonths.toFixed(1)} mo
            </span>
          </div>
          <p style="font-size:0.82rem;color:var(--ink-secondary);line-height:1.5;">
            Your base balance of <strong class="num">${formatCurrency(draft.baseBalance, currency, { decimals: 0 })}</strong> currently covers
            <strong class="num">${plan.currentRunwayMonths.toFixed(1)} months</strong> of core needs (${formatCurrency(plan.coreNeeds, currency, { decimals: 0 })}/mo).
          </p>
        </div>
      </aside>
    </div>

    <!-- Saved Snapshots History -->
    <section class="card" style="margin-top:24px;">
      <div class="section-header-row" style="margin-bottom:14px;">
        <div>
          <h2 class="section-title">Saved Monthly Allocation Snapshots</h2>
          <p class="secondary" style="font-size:0.84rem;">Historical salary splits stored in Supabase <code>public.allocations</code>.</p>
        </div>
        <span class="badge badge-neutral num">${state.allocations.length} saved</span>
      </div>

      ${
        state.allocations.length === 0
          ? `<p class="secondary" style="font-size:0.875rem;">Complete Step 4 and click <strong>Save Monthly Snapshot</strong> to archive your monthly plan.</p>`
          : `
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${state.allocations
            .map((snap) => {
              const mKey = `${snap.year}-${String(snap.month).padStart(2, '0')}`;
              const fw = ALLOCATION_FRAMEWORKS.find((f) => f.id === snap.framework)?.name || snap.framework;
              const cur = snap.currency || currency;
              return `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 16px;border:1px solid var(--border);border-radius:12px;flex-wrap:wrap;">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <strong>${escapeHtml(formatMonthLabel(mKey, 'long'))}</strong>
                    <span class="badge badge-emerald">${escapeHtml(fw)}</span>
                    <span class="badge badge-neutral">${escapeHtml(snap.residency?.countryName || '')}</span>
                  </div>
                  <div class="secondary num" style="font-size:0.8rem;margin-top:5px;">
                    Salary ${formatCurrency(snap.monthlySalary, cur, { decimals: 0 })} &bull;
                    Needs ${formatCurrency(snap.buckets?.needs, cur, { decimals: 0 })} &bull;
                    Short-Term ${formatCurrency(snap.buckets?.shortTermSavings, cur, { decimals: 0 })} &bull;
                    Long-Term ${formatCurrency(snap.buckets?.longTermInvesting, cur, { decimals: 0 })} &bull;
                    Fun ${formatCurrency(snap.buckets?.funMoney, cur, { decimals: 0 })} &bull;
                    Locked PF ${formatCurrency(snap.buckets?.lockedProvidentFund, cur, { decimals: 0 })}
                  </div>
                </div>
                <button type="button" class="btn btn-ghost btn-icon-sm" style="color:var(--terracotta);" data-alloc-delete="${escapeHtml(snap.id)}" title="Delete snapshot">
                  ${icon('trash', 15)}
                </button>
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

function renderStep1(draft, currency, curMeta, plan) {
  return `
    <div>
      <span class="section-label">Step 1 of 4</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">Income &amp; Base Balance</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:22px;">
        Start with your monthly gross salary and your existing cash on hand so Hearth can calculate both tax brackets and emergency runway.
      </p>

      <div class="form-grid-2">
        <div class="field">
          <label for="al-salary">Monthly Gross Salary (${escapeHtml(currency)})</label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="al-salary" data-alloc-field="monthlySalary" type="number" min="0" step="100" value="${escapeHtml(draft.monthlySalary)}" />
          </div>
          <span class="field-hint">Annualized gross: <strong class="num">${formatCurrency(draft.monthlySalary * 12, currency, { decimals: 0 })}</strong> / year</span>
        </div>

        <div class="field">
          <label for="al-base">Current Base Account Balance (${escapeHtml(currency)})</label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="al-base" data-alloc-field="baseBalance" type="number" min="0" step="100" value="${escapeHtml(draft.baseBalance)}" />
          </div>
          <span class="field-hint">Liquid checking + emergency cash available today</span>
        </div>
      </div>

      <div class="alert-box alert-emerald" style="margin-top:20px;">
        ${icon('info', 18)}
        <div>
          <strong>Why base balance matters:</strong> Personal finance frameworks like Dave Ramsey's Baby Steps adjust your monthly split depending on whether your cash reserve already covers 3–6 months of core needs (currently <strong class="num">${plan.currentRunwayMonths.toFixed(1)} months</strong>).
        </div>
      </div>
    </div>
  `;
}

function renderStep2(draft, currency, country, taxSummary) {
  const showThirtyRuling = country.supportsThirtyPercentRuling && draft.visaType === 'Highly Skilled Migrant';
  const showCurrencySync = country.currency && country.currency !== currency && !country.isCustom;

  return `
    <div>
      <span class="section-label">Step 2 of 4</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">Country, Visa &amp; Tax Estimation</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:22px;">
        Tax residency often switches at 182–183 days in a calendar year, dramatically changing your take-home pay.
      </p>

      <div class="form-grid-2" style="margin-bottom:16px;">
        <div class="field">
          <label for="al-country">Country of Residence</label>
          <select class="select" id="al-country" data-alloc-field="countryCode">
            ${TAX_COUNTRIES.map(
              (c) => `<option value="${c.code}" ${draft.countryCode === c.code ? 'selected' : ''}>${escapeHtml(c.name)} (${c.currency})</option>`
            ).join('')}
          </select>
        </div>

        <div class="field">
          <label for="al-visa">Visa / Residency Type</label>
          <select class="select" id="al-visa" data-alloc-field="visaType">
            ${VISA_TYPES.map((v) => `<option value="${escapeHtml(v)}" ${draft.visaType === v ? 'selected' : ''}>${escapeHtml(v)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-grid-2" style="margin-bottom:18px;">
        <div class="field">
          <label for="al-arrival">Arrival Date in Country</label>
          <input class="input num" id="al-arrival" data-alloc-field="arrivalDate" type="date" value="${escapeHtml(draft.arrivalDate)}" />
          <span class="field-hint">Used for the ${country.residencyDaysThreshold}-day tax residency test (${taxSummary.residency.daysInTaxYearToDate} days this year)</span>
        </div>

        ${
          country.isCustom
            ? `
          <div class="field">
            <label for="al-custom-tax">Custom Effective Tax Rate (%)</label>
            <div class="input-suffix-wrap">
              <input class="input num" id="al-custom-tax" data-alloc-field="customTaxRate" type="number" min="0" max="60" step="0.5" value="${escapeHtml(draft.customTaxRate)}" />
              <span class="input-suffix">%</span>
            </div>
          </div>
        `
            : showThirtyRuling
            ? `
          <div class="field" style="justify-content:center;">
            <label>Netherlands Expat Relief</label>
            <label style="display:flex;align-items:center;gap:9px;padding:10px 12px;border:1px solid var(--border-strong);border-radius:10px;cursor:pointer;font-weight:500;">
              <input type="checkbox" id="al-ruling30" ${draft.applyThirtyPercentRuling ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--accent);" />
              <span>Apply 30% Expat Ruling</span>
            </label>
          </div>
        `
            : `
          <div class="field" style="justify-content:flex-end;">
            ${
              showCurrencySync
                ? `<button type="button" class="btn btn-secondary btn-sm" id="al-sync-currency" style="align-self:flex-start;">
                    Switch display currency to ${escapeHtml(country.currency)}
                  </button>`
                : `<div class="card-tinted" style="padding:10px 13px;font-size:0.8rem;color:var(--ink-secondary);">
                    Tax system: <strong>${escapeHtml(country.name)}</strong> (${country.residencyDaysThreshold}-day rule)
                  </div>`
            }
          </div>
        `
        }
      </div>

      <!-- Tax Estimation Output Card -->
      <div class="card-tinted" style="padding:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <div class="section-label">Estimated Tax &amp; Take-Home</div>
            <div style="font-family:var(--font-serif);font-size:2rem;font-weight:500;margin-top:4px;color:var(--accent-ink);" class="num">
              ${formatCurrency(taxSummary.monthlyTakeHome, currency)}<span style="font-family:var(--font-sans);font-size:0.9rem;color:var(--ink-muted);font-weight:500;"> /month take-home</span>
            </div>
          </div>
          <span class="badge ${taxSummary.residency.isTaxResident || country.zeroTax ? 'badge-emerald' : 'badge-amber'}">
            ${escapeHtml(taxSummary.statusLabel)}
          </span>
        </div>

        <div class="form-grid-3" style="padding:14px 0;border-top:1px solid var(--border);border-bottom:1px solid var(--border);">
          <div>
            <div style="font-size:0.74rem;color:var(--ink-muted);">Monthly Income Tax</div>
            <strong class="num" style="font-size:1.05rem;">${formatCurrency(taxSummary.monthlyTax, currency, { decimals: 0 })}</strong>
          </div>
          <div>
            <div style="font-size:0.74rem;color:var(--ink-muted);">Annual Est. Tax</div>
            <strong class="num" style="font-size:1.05rem;">${formatCurrency(taxSummary.annualTax, currency, { decimals: 0 })}</strong>
          </div>
          <div>
            <div style="font-size:0.74rem;color:var(--ink-muted);">Effective / Marginal</div>
            <strong class="num" style="font-size:1.05rem;">${taxSummary.effectiveRate.toFixed(1)}% / ${taxSummary.marginalRate.toFixed(0)}%</strong>
          </div>
        </div>

        <p style="font-size:0.82rem;color:var(--ink-secondary);margin-top:12px;line-height:1.55;">
          ${escapeHtml(taxSummary.explanation)}
        </p>
        <p style="font-size:0.73rem;color:var(--ink-muted);margin-top:8px;">
          Note: Planning estimate based on standard statutory brackets; verify deductions with a local tax advisor.
        </p>
      </div>
    </div>
  `;
}

function renderStep3(draft, currency, curMeta, country, utilities, pfEmployee, pfEmployer) {
  const b = draft.utilitiesBreakdown;
  return `
    <div>
      <span class="section-label">Step 3 of 4</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">Fixed &amp; Recurring Outflows</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:20px;">
        Walk through your 5 essential monthly commitments sequentially so your bucket plan reflects real life.
      </p>

      <!-- 1. Utility Bills -->
      <div class="outflow-step-block">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>1</span> Average Utility Bills</div>
          <strong class="num" style="color:var(--accent-ink);">${formatCurrency(utilities, currency, { decimals: 0 })}/mo</strong>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="al-elec">Electricity</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-elec" data-alloc-util="electricity" type="number" min="0" step="10" value="${escapeHtml(b.electricity)}" />
            </div>
          </div>
          <div class="field">
            <label for="al-water">Water</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-water" data-alloc-util="water" type="number" min="0" step="5" value="${escapeHtml(b.water)}" />
            </div>
          </div>
          <div class="field">
            <label for="al-net">Home Internet</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-net" data-alloc-util="internet" type="number" min="0" step="5" value="${escapeHtml(b.internet)}" />
            </div>
          </div>
          <div class="field">
            <label for="al-phone">Mobile Phone</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-phone" data-alloc-util="phone" type="number" min="0" step="5" value="${escapeHtml(b.phone)}" />
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Rent / Housing -->
      <div class="outflow-step-block">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>2</span> Rent / Housing</div>
          <strong class="num">${formatCurrency(draft.rent, currency, { decimals: 0 })}/mo</strong>
        </div>
        <div class="field">
          <label for="al-rent">Monthly Rent or Mortgage Payment</label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="al-rent" data-alloc-field="rent" type="number" min="0" step="50" value="${escapeHtml(draft.rent)}" />
          </div>
        </div>
      </div>

      <!-- 3. Food & Home Misc -->
      <div class="outflow-step-block">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>3</span> Monthly Food &amp; Home Misc</div>
          <button type="button" class="btn btn-secondary btn-sm" id="al-prefill-averages">
            Use logged averages
          </button>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="al-food">Food (Groceries &amp; Everyday Meals)</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-food" data-alloc-field="food" type="number" min="0" step="25" value="${escapeHtml(draft.food)}" />
            </div>
          </div>
          <div class="field">
            <label for="al-homemisc">Home Misc (Supplies, Toiletries, Cleaning)</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-homemisc" data-alloc-field="homeMisc" type="number" min="0" step="25" value="${escapeHtml(draft.homeMisc)}" />
            </div>
          </div>
        </div>
      </div>

      <!-- 4. Remittance -->
      <div class="outflow-step-block">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>4</span> Remittance Sent Back Home</div>
          <strong class="num" style="color:var(--terracotta);">${formatCurrency(draft.remittance, currency, { decimals: 0 })}/mo</strong>
        </div>
        <div class="field">
          <label for="al-remit">Monthly Family / Home Country Transfer</label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="al-remit" data-alloc-field="remittance" type="number" min="0" step="50" value="${escapeHtml(draft.remittance)}" />
          </div>
          <span class="field-hint">Ring-fenced separately from discretionary spending so support home is never squeezed.</span>
        </div>
      </div>

      <!-- 5. Employer-Matched Provident Fund / Pension -->
      <div class="outflow-step-block" style="margin-bottom:0;">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>5</span> ${escapeHtml(country.pfLabel || 'Provident Fund / Pension')}</div>
          <span class="badge badge-emerald">Tracked as Locked Savings</span>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="al-pf-emp">Your Contribution (% of gross)</label>
            <div class="input-suffix-wrap">
              <input class="input num" id="al-pf-emp" data-alloc-field="pfEmployeePct" type="number" min="0" max="50" step="0.5" value="${escapeHtml(draft.pfEmployeePct)}" />
              <span class="input-suffix">%</span>
            </div>
            <span class="field-hint num">${formatCurrency(pfEmployee, currency, { decimals: 0 })}/mo deducted from paycheck</span>
          </div>
          <div class="field">
            <label for="al-pf-er">Employer Match (% of gross)</label>
            <div class="input-suffix-wrap">
              <input class="input num" id="al-pf-er" data-alloc-field="pfEmployerPct" type="number" min="0" max="50" step="0.5" value="${escapeHtml(draft.pfEmployerPct)}" />
              <span class="input-suffix">%</span>
            </div>
            <span class="field-hint num">+${formatCurrency(pfEmployer, currency, { decimals: 0 })}/mo employer match</span>
          </div>
        </div>
        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);display:flex;justify-content:space-between;font-size:0.84rem;">
          <span class="secondary">Combined Locked Long-Term Savings Added</span>
          <strong class="num" style="color:var(--olive);">${formatCurrency(pfEmployee + pfEmployer, currency, { decimals: 0 })}/mo (${formatCurrency((pfEmployee + pfEmployer) * 12, currency, { decimals: 0 })}/yr)</strong>
        </div>
      </div>
    </div>
  `;
}

function renderStep4(draft, currency, curMeta, country, taxSummary, plan) {
  return `
    <div>
      <span class="section-label">Step 4 of 4</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">Goals &amp; Smart Bucket Plan</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:18px;">
        Choose a proven personal finance framework and tune your short- and long-term priorities to get exact monthly bucket targets.
      </p>

      <!-- Framework Selector -->
      <div class="section-label" style="margin-bottom:10px;">Select Financial Framework</div>
      <div class="framework-cards">
        ${ALLOCATION_FRAMEWORKS.map(
          (fw) => `
          <button type="button" class="framework-card ${draft.framework === fw.id ? 'active' : ''}" data-alloc-framework="${fw.id}">
            <strong style="font-size:0.88rem;line-height:1.25;">${escapeHtml(fw.name)}</strong>
            <span style="font-size:0.76rem;color:var(--ink-secondary);line-height:1.4;">${escapeHtml(fw.tagline)}</span>
          </button>
        `
        ).join('')}
      </div>

      <!-- Short-Term & Long-Term Goals Config -->
      <div class="card-tinted" style="margin-bottom:20px;">
        <div class="form-grid-2" style="margin-bottom:16px;">
          <div class="field">
            <label for="al-ef-months">Emergency Fund Target (Months of Needs)</label>
            <select class="select" id="al-ef-months" data-alloc-field="emergencyMonthsTarget">
              ${[3, 4, 6, 9, 12]
                .map(
                  (m) =>
                    `<option value="${m}" ${Number(draft.emergencyMonthsTarget) === m ? 'selected' : ''}>${m} months (${formatCurrency(
                      plan.coreNeeds * m,
                      currency,
                      { decimals: 0 }
                    )})</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="field" style="justify-content:center;">
            <label>Emergency Fund Status</label>
            <div style="font-size:0.85rem;font-weight:600;color:${plan.emergencyGap > 0 ? 'var(--amber-ink)' : 'var(--accent-ink)'};" class="num">
              ${
                plan.emergencyGap > 0
                  ? `${formatCurrency(plan.emergencyGap, currency, { decimals: 0 })} more needed to reach ${draft.emergencyMonthsTarget} months`
                  : `Fully funded! (${plan.currentRunwayMonths.toFixed(1)} months covered)`
              }
            </div>
          </div>
        </div>

        <!-- Short-Term Custom Goals -->
        <div style="margin-bottom:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <span class="section-label">Short-Term Goals (Travel, Upcoming Purchases)</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;">
            ${draft.shortTermGoals
              .map(
                (g) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;background:var(--bg-surface);border:1px solid var(--border);border-radius:10px;font-size:0.84rem;">
                <div>
                  <strong>${escapeHtml(g.name)}</strong>
                  <span class="secondary num" style="margin-left:8px;">
                    ${formatCurrency(g.targetAmount, currency, { decimals: 0 })} over ${g.months} mo (~${formatCurrency(g.targetAmount / Math.max(1, g.months), currency, { decimals: 0 })}/mo)
                  </span>
                </div>
                <button type="button" class="btn btn-ghost btn-icon-sm" data-stg-remove="${escapeHtml(g.id)}" title="Remove goal">
                  ${icon('x', 14)}
                </button>
              </div>
            `
              )
              .join('')}
          </div>
          <div style="display:grid;grid-template-columns:1.5fr 1fr 0.7fr auto;gap:8px;">
            <input class="input" id="stg-new-name" type="text" placeholder="Add goal (e.g. Europe trip, new MacBook)" />
            <input class="input num" id="stg-new-amount" type="number" min="1" placeholder="Target (${escapeHtml(curMeta.symbol)})" />
            <input class="input num" id="stg-new-months" type="number" min="1" max="36" value="6" placeholder="Months" />
            <button type="button" class="btn btn-secondary btn-sm" id="stg-add-btn">Add</button>
          </div>
        </div>

        <!-- Long-Term Goals -->
        <div>
          <div class="section-label" style="margin-bottom:8px;">Long-Term Wealth Focus</div>
          <div class="goal-chip-grid">
            ${LONG_TERM_GOAL_OPTIONS.map((opt) => {
              const active = draft.longTermGoals.includes(opt.id);
              return `
                <button type="button" class="goal-chip ${active ? 'active' : ''}" data-ltg-toggle="${opt.id}" title="${escapeHtml(opt.description)}">
                  ${active ? '&#10003; ' : ''}${escapeHtml(opt.label)}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <!-- Framework Verdict & Deficit Guard -->
      ${
        plan.isDeficit
          ? `
        <div class="alert-box alert-terracotta" style="margin-bottom:18px;">
          ${icon('alert', 18)}
          <div>
            <strong>${escapeHtml(plan.frameworkHeadline)}</strong>
            <div style="margin-top:4px;">Your fixed needs, taxes, PF deduction, and remittance exceed salary by <strong class="num">${formatCurrency(plan.deficitAmount, currency, { decimals: 0 })}/mo</strong>. Revisit Step 3 to reduce housing, food, or remittance before allocating new savings.</div>
          </div>
        </div>
      `
          : `
        <div class="alert-box alert-emerald" style="margin-bottom:18px;">
          ${icon('compass', 18)}
          <div>
            <div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.06em;font-weight:700;">${escapeHtml(plan.frameworkStage)}</div>
            <div style="font-weight:600;margin-top:2px;">${escapeHtml(plan.frameworkHeadline)}</div>
          </div>
        </div>
      `
      }

      <!-- Visual Proportional Allocation Bar -->
      <div style="display:flex;justify-content:space-between;align-items:baseline;">
        <span class="section-label">Recommended Monthly Split</span>
        <span class="secondary num" style="font-size:0.8rem;">Gross: ${formatCurrency(plan.gross, currency, { decimals: 0 })}/mo</span>
      </div>
      <div class="stacked-bar" aria-label="Monthly salary split bar">
        ${plan.bucketList
          .filter((b) => b.amount > 0)
          .map(
            (b) =>
              `<div class="stacked-seg" style="width:${Math.max(1.5, b.pctOfGross)}%;background:${b.color};" title="${escapeHtml(b.label)}: ${escapeHtml(
                formatCurrency(b.amount, currency, { decimals: 0 })
              )}"></div>`
          )
          .join('')}
      </div>

      <!-- Detailed Bucket Cards -->
      <div class="bucket-grid">
        ${plan.bucketList
          .map(
            (b) => `
          <div class="bucket-card" style="border-left-color:${b.color};">
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
              <div>
                <div style="font-weight:700;font-size:0.95rem;">${escapeHtml(b.label)}</div>
                <div style="font-size:0.76rem;color:var(--ink-muted);">${escapeHtml(b.subtitle)}</div>
              </div>
              <span class="badge badge-neutral num">${b.pctOfGross.toFixed(0)}%</span>
            </div>
            <div style="font-family:var(--font-serif);font-size:1.65rem;font-weight:500;margin:10px 0 6px;" class="num">
              ${formatCurrency(b.amount, currency, { decimals: 0 })}<span style="font-family:var(--font-sans);font-size:0.78rem;color:var(--ink-muted);"> /mo</span>
            </div>
            <p style="font-size:0.79rem;color:var(--ink-secondary);line-height:1.45;">${escapeHtml(b.reason)}</p>
          </div>
        `
          )
          .join('')}
      </div>

      <!-- Locked Provident Fund Separate Callout -->
      <div class="pf-locked-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:7px;font-weight:700;color:var(--olive);font-size:0.9rem;">
              ${icon('lock', 15)}
              <span>Long-Term Locked Savings — ${escapeHtml(country.pfLabel || 'Provident Fund / Pension')}</span>
            </div>
            <p style="font-size:0.82rem;color:var(--ink-secondary);margin-top:4px;">
              Your <strong class="num">${formatCurrency(plan.pfEmployee, currency, { decimals: 0 })}</strong> employee contribution +
              <strong class="num">${formatCurrency(plan.pfEmployer, currency, { decimals: 0 })}</strong> employer match compounds separately from liquid cashflow.
            </p>
          </div>
          <div style="text-align:right;">
            <div class="num" style="font-family:var(--font-serif);font-size:1.5rem;font-weight:500;">${formatCurrency(plan.lockedProvidentFund, currency, { decimals: 0 })}/mo</div>
            <div class="num" style="font-size:0.76rem;color:var(--ink-muted);">${formatCurrency(plan.annualLockedProvidentFund, currency, { decimals: 0 })} locked / year</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function bindAllocatorEvents(root, state) {
  const profile = state.profile || {};
  const draft = ensureDraft(profile);

  const persistDraftQuietly = () => {
    const { _uid, ...cleanDraft } = draft;
    store.updateProfile(
      {
        monthlySalary: cleanDraft.monthlySalary,
        baseBalance: cleanDraft.baseBalance,
        residency: {
          countryCode: cleanDraft.countryCode,
          arrivalDate: cleanDraft.arrivalDate,
          visaType: cleanDraft.visaType,
          customTaxRate: cleanDraft.customTaxRate,
          applyThirtyPercentRuling: cleanDraft.applyThirtyPercentRuling,
        },
        allocatorDraft: cleanDraft,
      },
      true
    );
  };

  // Step navigation
  root.querySelectorAll('[data-alloc-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetStep = Number(btn.getAttribute('data-alloc-step'));
      persistDraftQuietly();
      store.setState({ allocatorStep: targetStep });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Generic scalar field bindings (debounced rerender so typing stays smooth)
  let inputTimer = null;
  const scheduleRender = (focusId, selStart) => {
    clearTimeout(inputTimer);
    inputTimer = setTimeout(() => {
      store.notify();
      if (focusId) {
        requestAnimationFrame(() => {
          const el = document.getElementById(focusId);
          if (el) {
            el.focus();
            if (typeof selStart === 'number' && el.type === 'text') {
              el.setSelectionRange(selStart, selStart);
            }
          }
        });
      }
    }, 240);
  };

  root.querySelectorAll('[data-alloc-field]').forEach((el) => {
    const field = el.getAttribute('data-alloc-field');
    const isSelectOrDate = el.tagName === 'SELECT' || el.type === 'date';
    const evt = isSelectOrDate ? 'change' : 'input';

    el.addEventListener(evt, () => {
      const val = el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value;
      draft[field] = val;

      // When country switches, suggest that country's statutory PF defaults
      if (field === 'countryCode') {
        const nextCountry = getTaxCountry(val);
        draft.pfEmployeePct = nextCountry.defaultPfEmployeePct;
        draft.pfEmployerPct = nextCountry.defaultPfEmployerPct;
      }

      if (isSelectOrDate) {
        store.notify();
      } else {
        scheduleRender(el.id, el.selectionStart);
      }
    });
  });

  // Utilities breakdown fields
  root.querySelectorAll('[data-alloc-util]').forEach((el) => {
    const key = el.getAttribute('data-alloc-util');
    el.addEventListener('input', () => {
      draft.utilitiesBreakdown[key] = Math.max(0, Number(el.value) || 0);
      scheduleRender(el.id);
    });
  });

  // 30% ruling checkbox
  root.querySelector('#al-ruling30')?.addEventListener('change', (e) => {
    draft.applyThirtyPercentRuling = e.target.checked;
    store.notify();
  });

  // Sync display currency to country
  root.querySelector('#al-sync-currency')?.addEventListener('click', async () => {
    const c = getTaxCountry(draft.countryCode);
    await store.updateProfile({ currency: c.currency });
  });

  // Prefill Food & Home Misc from logged monthly averages (UUID-safe)
  root.querySelector('#al-prefill-averages')?.addEventListener('click', () => {
    const months = new Set(state.expenses.map((e) => getMonthKeyFromDate(e.date)));
    const divisor = Math.max(1, months.size);
    const foodCat = findCategoryBySlug(state.categories, 'cat_food', 'Food');
    const homeCat = findCategoryBySlug(state.categories, 'cat_home_misc', 'Home Misc');
    const foodTotal = foodCat
      ? state.expenses
          .filter((e) => e.categoryId === foodCat.id)
          .reduce((s, e) => s + (Number(e.amount) || 0), 0)
      : 0;
    const homeTotal = homeCat
      ? state.expenses
          .filter((e) => e.categoryId === homeCat.id)
          .reduce((s, e) => s + (Number(e.amount) || 0), 0)
      : 0;

    if (foodTotal > 0) draft.food = Math.round(foodTotal / divisor);
    if (homeTotal > 0) draft.homeMisc = Math.round(homeTotal / divisor);
    store.toast('Filled Food and Home Misc from your expense history averages.');
    store.notify();
  });

  // Framework selection
  root.querySelectorAll('[data-alloc-framework]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draft.framework = btn.getAttribute('data-alloc-framework');
      store.notify();
    });
  });

  // Short-term goals add/remove
  root.querySelector('#stg-add-btn')?.addEventListener('click', () => {
    const nameEl = root.querySelector('#stg-new-name');
    const amtEl = root.querySelector('#stg-new-amount');
    const moEl = root.querySelector('#stg-new-months');
    const name = (nameEl?.value || '').trim();
    const targetAmount = Math.max(0, Number(amtEl?.value) || 0);
    const months = Math.max(1, Number(moEl?.value) || 6);
    if (!name || targetAmount <= 0) {
      store.toast('Enter a goal name and positive target amount.', 'error');
      return;
    }
    draft.shortTermGoals.push({ id: generateId('stg'), name, targetAmount, months });
    store.notify();
  });

  root.querySelectorAll('[data-stg-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-stg-remove');
      draft.shortTermGoals = draft.shortTermGoals.filter((g) => g.id !== id);
      store.notify();
    });
  });

  // Long-term goals toggle
  root.querySelectorAll('[data-ltg-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-ltg-toggle');
      if (draft.longTermGoals.includes(id)) {
        draft.longTermGoals = draft.longTermGoals.filter((g) => g !== id);
      } else {
        draft.longTermGoals.push(id);
      }
      store.notify();
    });
  });

  // Apply recommended spendable budget to Dashboard
  root.querySelector('#alloc-apply-budget')?.addEventListener('click', async () => {
    const { plan } = computeLiveModel(draft);
    const { _uid, ...cleanDraft } = draft;
    await store.updateProfile({
      monthlyBudgetGoal: Math.round(plan.recommendedMonthlyBudgetGoal),
      monthlySalary: cleanDraft.monthlySalary,
      baseBalance: cleanDraft.baseBalance,
      allocatorDraft: cleanDraft,
    });
    store.toast('Dashboard Monthly Budget Goal updated from your allocation plan.');
  });

  // Save Allocation Snapshot
  root.querySelector('#alloc-save-snapshot')?.addEventListener('click', async () => {
    if (!draft.monthlySalary || Number(draft.monthlySalary) <= 0) {
      store.toast('Enter your Monthly Gross Salary in Step 1 before saving a snapshot.', 'error');
      return;
    }
    const { utilities, pfEmployee, pfEmployer, taxSummary, plan } = computeLiveModel(draft);
    const { year, month } = parseMonthKey(state.selectedMonth);
    const currency = state.profile?.currency || taxSummary.country.currency || 'SGD';

    try {
      persistDraftQuietly();
      await store.saveAllocation({
        month,
        year,
        currency,
        framework: draft.framework,
        monthlySalary: draft.monthlySalary,
        baseBalance: draft.baseBalance,
        residency: {
          countryCode: draft.countryCode,
          countryName: taxSummary.country.name,
          arrivalDate: draft.arrivalDate,
          visaType: draft.visaType,
          daysInTaxYear: taxSummary.residency.daysInTaxYearToDate,
          isTaxResident: taxSummary.residency.isTaxResident,
        },
        taxSummary: {
          monthlyTax: taxSummary.monthlyTax,
          annualTax: taxSummary.annualTax,
          effectiveRate: taxSummary.effectiveRate,
          marginalRate: taxSummary.marginalRate,
          monthlyTakeHome: taxSummary.monthlyTakeHome,
          statusLabel: taxSummary.statusLabel,
        },
        outflows: {
          utilities,
          utilitiesBreakdown: { ...draft.utilitiesBreakdown },
          rent: draft.rent,
          food: draft.food,
          homeMisc: draft.homeMisc,
          remittance: draft.remittance,
          pfEmployee,
          pfEmployer,
        },
        goals: {
          emergencyMonthsTarget: draft.emergencyMonthsTarget,
          shortTermGoals: draft.shortTermGoals.map((g) => ({ ...g })),
          longTermGoals: [...draft.longTermGoals],
        },
        buckets: plan.buckets,
      });
    } catch (err) {
      store.toast(err.message || 'Could not save allocation snapshot.', 'error');
    }
  });

  // Delete saved snapshot
  root.querySelectorAll('[data-alloc-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.removeAllocation(btn.getAttribute('data-alloc-delete'));
    });
  });
}
