import {
  ALLOCATION_FRAMEWORKS,
  GOAL_CATEGORIES,
  GOAL_PRESETS,
  VISA_TYPES,
} from '../../config/constants.js';
import { normalizeGoalsList } from '../../data/defaults.js';
import {
  clamp,
  computePaydayCycleDates,
  escapeHtml,
  findCategoryBySlug,
  formatCurrency,
  formatMonthLabel,
  getActiveSalaryCycle,
  getCurrencyMeta,
  getMonthKeyFromDate,
  getTodayIso,
  isValidIsoDate,
  parseMonthKey,
  validateNonNegativeAmount,
  validatePositiveAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { tip } from '../../utils/tooltips.js';
import { calculateIncomeTax, getTaxCountry, TAX_COUNTRIES } from '../../utils/taxEngine.js';
import { computeAllocationPlan, getFrameworkMeta } from '../../utils/allocatorEngine.js';
import { store } from '../../state/store.js';

let draftState = null;

function ensureDraft(profile) {
  if (draftState && draftState._uid === profile?.userId) {
    // Always stay synced with goals updated from Dashboard tab
    draftState.goalsList = normalizeGoalsList(profile?.allocatorDraft || {});
    return draftState;
  }
  const saved = profile?.allocatorDraft || {};
  const fw = saved.framework || 'baby-steps';
  const fwDefaults = getFrameworkMeta(fw).defaultWeights;
  const activeCycle = getActiveSalaryCycle(profile);

  draftState = {
    _uid: profile?.userId || 'user',
    monthlySalary: Number(saved.monthlySalary ?? profile?.monthlySalary ?? 0),
    baseBalance: Number(saved.baseBalance ?? profile?.baseBalance ?? 0),
    salaryCycle: {
      payday: activeCycle.payday,
      startDate: saved.salaryCycle?.startDate || activeCycle.startDate,
      endDate: saved.salaryCycle?.endDate || activeCycle.endDate,
    },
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
    framework: fw,
    emergencyMonthsTarget: Number(saved.emergencyMonthsTarget ?? 6),
    customWeights: {
      enabled: Boolean(saved.customWeights?.enabled),
      name: saved.customWeights?.name || 'My Custom Split',
      shortTermPct: Number(saved.customWeights?.shortTermPct ?? fwDefaults.shortTermPct),
      longTermPct: Number(saved.customWeights?.longTermPct ?? fwDefaults.longTermPct),
      funPct: Number(saved.customWeights?.funPct ?? fwDefaults.funPct),
      prioritizeEmergency:
        saved.customWeights?.prioritizeEmergency !== undefined
          ? Boolean(saved.customWeights.prioritizeEmergency)
          : fwDefaults.prioritizeEmergency,
    },
    goalsList: normalizeGoalsList(saved),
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
      goalsList: draft.goalsList,
    },
    framework: draft.framework,
    customWeights: draft.customWeights,
  });

  return { utilities, pfEmployee, pfEmployer, taxSummary, plan };
}

function renderFunnelRailContent(draft, currency, country, pfEmployee, taxSummary, plan) {
  const gross = Math.max(1, draft.monthlySalary);
  const takeHomePct = draft.monthlySalary > 0 ? (taxSummary.monthlyTakeHome / gross) * 100 : 0;
  const afterEssentials = Math.max(0, plan.netSpendableAfterTaxAndPf - plan.coreNeeds - plan.remittance);
  const afterEssentialsPct = draft.monthlySalary > 0 ? (afterEssentials / gross) * 100 : 0;

  return `
    <div class="card" style="margin-bottom:16px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
        <span class="section-label">
          Your Money Funnel ${tip('Watch how your gross monthly salary flows step by step: Taxes come out first, then Essentials & Remittance, leaving your Surplus for Goals, Investing, and Fun.')}
        </span>
        <span class="badge badge-neutral num">${escapeHtml(currency)}</span>
      </div>

      <div class="funnel-waterfall">
        <div class="funnel-tier">
          <div class="rail-summary-row" style="font-size:0.84rem;">
            <span class="secondary">1. Gross Salary</span>
            <strong class="num">${formatCurrency(draft.monthlySalary, currency, { decimals: 0 })}</strong>
          </div>
          <div class="funnel-tier-bar"><div class="funnel-tier-fill" style="width:${draft.monthlySalary > 0 ? 100 : 0}%;background:var(--ink-primary);"></div></div>
        </div>

        <div class="funnel-tier">
          <div class="rail-summary-row" style="font-size:0.84rem;">
            <span class="secondary">2. After Tax (${taxSummary.effectiveRate.toFixed(1)}%)</span>
            <strong class="num" style="color:var(--accent-ink);">${formatCurrency(taxSummary.monthlyTakeHome, currency, { decimals: 0 })}</strong>
          </div>
          <div class="funnel-tier-bar"><div class="funnel-tier-fill" style="width:${clamp(takeHomePct, 0, 100)}%;background:var(--accent);"></div></div>
        </div>

        <div class="funnel-tier">
          <div class="rail-summary-row" style="font-size:0.84rem;">
            <span class="secondary">3. After Essentials, PF &amp; Home</span>
            <strong class="num" style="color:${plan.isDeficit ? 'var(--terracotta)' : 'var(--amber-ink)'};">
              ${plan.isDeficit ? `-${formatCurrency(plan.deficitAmount, currency, { decimals: 0 })}` : formatCurrency(afterEssentials, currency, { decimals: 0 })}
            </strong>
          </div>
          <div class="funnel-tier-bar"><div class="funnel-tier-fill" style="width:${clamp(afterEssentialsPct, 0, 100)}%;background:var(--amber);"></div></div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border);font-size:0.83rem;">
        <div class="rail-summary-row">
          <span class="secondary">Est. Monthly Tax</span>
          <strong class="num" style="color:var(--terracotta);">-${formatCurrency(taxSummary.monthlyTax, currency, { decimals: 0 })}</strong>
        </div>
        <div class="rail-summary-row">
          <span class="secondary">PF Employee (${draft.pfEmployeePct}%)</span>
          <strong class="num">-${formatCurrency(pfEmployee, currency, { decimals: 0 })}</strong>
        </div>
        <div class="rail-summary-row">
          <span class="secondary">Monthly Essentials</span>
          <strong class="num">-${formatCurrency(plan.coreNeeds, currency, { decimals: 0 })}</strong>
        </div>
        <div class="rail-summary-row">
          <span class="secondary">Remittance Home</span>
          <strong class="num">-${formatCurrency(plan.remittance, currency, { decimals: 0 })}</strong>
        </div>
      </div>

      <div class="card-tinted" style="margin-top:14px;padding:12px 14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span style="font-size:0.74rem;font-weight:600;color:var(--ink-muted);text-transform:uppercase;">
            Total Wealth Added ${tip('Sum of your Short-Term Goal savings + Long-Term Investing + Locked Provident Fund (including employer match).')}
          </span>
          <span class="badge badge-emerald num">${plan.savingsRateOfGross.toFixed(0)}%</span>
        </div>
        <div class="num" style="font-size:1.2rem;font-weight:700;margin-top:4px;">
          ${formatCurrency(plan.totalMonthlyWealthAdded, currency, { decimals: 0 })}<span style="font-size:0.78rem;font-weight:500;color:var(--ink-muted);"> /mo</span>
        </div>
      </div>
    </div>

    <div class="card card-compact">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span class="section-label">
          Emergency Runway ${tip('How many months of essential living bills your current liquid bank balance can cover without a paycheck.')}
        </span>
        <span class="badge ${plan.currentRunwayMonths >= draft.emergencyMonthsTarget ? 'badge-emerald' : 'badge-amber'} num">
          ${plan.currentRunwayMonths.toFixed(1)} mo
        </span>
      </div>
      <p style="font-size:0.81rem;color:var(--ink-secondary);line-height:1.5;">
        Liquid cash of <strong class="num">${formatCurrency(draft.baseBalance, currency, { decimals: 0 })}</strong> covers
        <strong class="num">${plan.currentRunwayMonths.toFixed(1)} months</strong> of your essentials (${formatCurrency(plan.coreNeeds, currency, { decimals: 0 })}/mo).
      </p>
    </div>
  `;
}

export function renderAllocatorPage(state) {
  const profile = state.profile || {};
  const draft = ensureDraft(profile);
  const step = clamp(Number(state.allocatorStep) || 1, 1, 5);
  const country = getTaxCountry(draft.countryCode);
  const currency = profile.currency || country.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);

  const { utilities, pfEmployee, pfEmployer, taxSummary, plan } = computeLiveModel(draft);

  const stepsMeta = [
    { num: 1, label: 'Step 1', title: 'Income & Cash' },
    { num: 2, label: 'Step 2', title: 'Taxes' },
    { num: 3, label: 'Step 3', title: 'Essentials' },
    { num: 4, label: 'Step 4', title: 'Your Goals' },
    { num: 5, label: 'Step 5', title: 'Strategy & Plan' },
  ];

  return `
    <div class="page-header" style="margin-bottom:20px;">
      <div>
        <h1 class="page-title">Money Funnel &amp; Salary Planner</h1>
        <p class="page-subtitle">Follow five simple steps to turn your salary into clear monthly buckets—no finance jargon required.</p>
      </div>
      <div class="page-header-actions">
        <span class="badge badge-emerald">${escapeHtml(country.name)} &bull; ${escapeHtml(taxSummary.statusLabel)}</span>
      </div>
    </div>

    <!-- 5-Step Guided Funnel Stepper -->
    <nav class="funnel-stepper" aria-label="Money funnel steps">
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
      <div class="card">
        ${
          step === 1
            ? renderStep1(draft, currency, curMeta, plan)
            : step === 2
            ? renderStep2(draft, currency, country, taxSummary)
            : step === 3
            ? renderStep3(draft, currency, curMeta, country, utilities, pfEmployee, pfEmployer)
            : step === 4
            ? renderStep4(draft, currency, curMeta, plan)
            : renderStep5(draft, currency, country, plan)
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
              step < 5
                ? `<button type="button" class="btn btn-primary" data-alloc-step="${step + 1}">
                    <span>Next: ${stepsMeta[step].title}</span> ${icon('chevronRight', 16)}
                  </button>`
                : `
                <button type="button" class="btn btn-secondary" id="alloc-apply-budget">
                  Apply Plan to Dashboard
                </button>
                <button type="button" class="btn btn-primary" id="alloc-save-snapshot">
                  ${icon('check', 16)} <span>Save Monthly Snapshot</span>
                </button>
              `
            }
          </div>
        </div>
      </div>

      <!-- Sticky Live Funnel Rail (updates in place with zero lag!) -->
      <aside class="wizard-rail" id="funnel-live-rail">
        ${renderFunnelRailContent(draft, currency, country, pfEmployee, taxSummary, plan)}
      </aside>
    </div>

    <!-- Saved Snapshots History -->
    <section class="card" style="margin-top:24px;">
      <div class="section-header-row" style="margin-bottom:14px;">
        <div>
          <h2 class="section-title">
            Saved Monthly Plans ${tip('Archive a snapshot each time your salary, rent, or life goals change so you can compare past plans.')}
          </h2>
          <p class="secondary" style="font-size:0.84rem;">Your saved salary allocations over time.</p>
        </div>
        <span class="badge badge-neutral num">${state.allocations.length} saved</span>
      </div>

      ${
        state.allocations.length === 0
          ? `<p class="secondary" style="font-size:0.875rem;">Finish Step 5 and click <strong>Save Monthly Snapshot</strong> to keep a record of your plan.</p>`
          : `
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${state.allocations
            .map((snap) => {
              const mKey = `${snap.year}-${String(snap.month).padStart(2, '0')}`;
              const fw = getFrameworkMeta(snap.framework).name;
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
                    Essentials ${formatCurrency(snap.buckets?.needs, cur, { decimals: 0 })} &bull;
                    Short-Term ${formatCurrency(snap.buckets?.shortTermSavings, cur, { decimals: 0 })} &bull;
                    Long-Term ${formatCurrency(snap.buckets?.longTermInvesting, cur, { decimals: 0 })} &bull;
                    Fun ${formatCurrency(snap.buckets?.funMoney, cur, { decimals: 0 })}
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

// =============================================================================
// STEP 1: Income & Base Balance
// =============================================================================
function renderStep1(draft, currency, curMeta, plan) {
  const sc = draft.salaryCycle || { payday: 1, startDate: '', endDate: '' };
  const previewCycle = getActiveSalaryCycle({ allocatorDraft: { salaryCycle: sc } });
  const dateInvalid = isValidIsoDate(sc.startDate) && isValidIsoDate(sc.endDate) && sc.endDate < sc.startDate;

  return `
    <div>
      <span class="section-label">Step 1 of 5 &bull; Top of the Funnel</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">What Comes In Every Month?</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:22px;">
        Enter your monthly salary before tax, your salary month start &amp; end dates, and how much liquid cash you currently hold.
      </p>

      <div class="form-grid-2" style="margin-bottom:18px;">
        <div class="field">
          <label for="al-salary">
            Monthly Gross Salary (${escapeHtml(currency)}) ${tip('Your total monthly paycheck before income tax or provident fund deductions.')}
          </label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="al-salary" data-alloc-field="monthlySalary" type="number" min="0" max="1000000000" step="100" placeholder="e.g. 9000" value="${draft.monthlySalary || ''}" />
          </div>
          <span class="field-hint">Annualized gross: <strong class="num" data-live="annualGross">${formatCurrency(draft.monthlySalary * 12, currency, { decimals: 0 })}</strong> / year</span>
        </div>

        <div class="field">
          <label for="al-base">
            Liquid Cash in Banks (${escapeHtml(currency)}) ${tip('Money sitting in your checking & savings accounts today. Used to see if your emergency fund is already covered.')}
          </label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="al-base" data-alloc-field="baseBalance" type="number" min="0" max="1000000000" step="100" placeholder="e.g. 15000" value="${draft.baseBalance || ''}" />
          </div>
          <span class="field-hint">You can also break this down by bank account under <strong>Overview → Banks &amp; Goals</strong>.</span>
        </div>
      </div>

      <!-- Salary Month Start & End Dates -->
      <div class="card-tinted" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <span class="section-label">
            Salary Month Start &amp; End Date ${tip('If you get paid on the 25th instead of the 1st, set your cycle to 25th → 24th so your Dashboard monthly budget and leftover salary match your real payday!')}
          </span>
          <span class="badge ${dateInvalid ? 'badge-terracotta' : 'badge-emerald'} num" data-live="cycleSummary">
            ${dateInvalid ? 'End date must be after start date' : `${previewCycle.totalDays} days · ${previewCycle.shortLabel}`}
          </span>
        </div>

        <div class="preset-strip" style="margin-bottom:12px;">
          ${[
            { day: 1, label: '1st – End of Month' },
            { day: 15, label: '15th – 14th' },
            { day: 25, label: '25th – 24th' },
            { day: 28, label: '28th – 27th' },
          ]
            .map(
              (p) => `
            <button type="button" class="preset-chip ${Number(sc.payday) === p.day ? 'active' : ''}" data-payday-preset="${p.day}" style="${
                Number(sc.payday) === p.day ? 'border-style:solid;border-color:var(--accent);background:var(--accent-soft);color:var(--accent-ink);' : ''
              }">
              Payday: ${p.label}
            </button>
          `
            )
            .join('')}
        </div>

        <div class="form-grid-2">
          <div class="field">
            <label for="al-cycle-start">Salary Month Starting Date</label>
            <input class="input num" id="al-cycle-start" data-cycle-field="startDate" type="date" value="${escapeHtml(sc.startDate)}" />
          </div>
          <div class="field">
            <label for="al-cycle-end">Salary Month Ending Date</label>
            <input class="input num" id="al-cycle-end" data-cycle-field="endDate" type="date" value="${escapeHtml(sc.endDate)}" />
          </div>
        </div>
      </div>

      <div class="alert-box alert-emerald">
        ${icon('info', 18)}
        <div>
          <strong>New to budgeting?</strong> Don't worry about exact cents—rough monthly numbers are plenty to build a clear, stress-free money plan. You can tweak everything anytime.
        </div>
      </div>
    </div>
  `;
}

// =============================================================================
// STEP 2: Country, Visa & Tax Estimation
// =============================================================================
function renderStep2(draft, currency, country, taxSummary) {
  const showThirtyRuling = country.supportsThirtyPercentRuling && draft.visaType === 'Highly Skilled Migrant';
  const showCurrencySync = country.currency && country.currency !== currency && !country.isCustom;

  return `
    <div>
      <span class="section-label">Step 2 of 5 &bull; Tax Deduction</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">Where Do You Live &amp; Pay Tax?</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:22px;">
        Expat taxes often depend on whether you've stayed 182–183 days in the current year. We estimate your real take-home pay automatically.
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
          <label for="al-visa">
            Visa / Residency Type ${tip('Citizens and Permanent Residents are always treated as tax residents; work visa holders depend on days spent in the country.')}
          </label>
          <select class="select" id="al-visa" data-alloc-field="visaType">
            ${VISA_TYPES.map((v) => `<option value="${escapeHtml(v)}" ${draft.visaType === v ? 'selected' : ''}>${escapeHtml(v)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-grid-2" style="margin-bottom:18px;">
        <div class="field">
          <label for="al-arrival">
            Arrival Date in Country ${tip(`Staying ${country.residencyDaysThreshold}+ days in a calendar year generally qualifies you for progressive resident tax rates instead of a flat non-resident rate.`)}
          </label>
          <input class="input num" id="al-arrival" data-alloc-field="arrivalDate" type="date" value="${escapeHtml(draft.arrivalDate)}" />
          <span class="field-hint">${taxSummary.residency.daysInTaxYearToDate} days counted this year (threshold: ${country.residencyDaysThreshold} days)</span>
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
                    Rule: <strong>${escapeHtml(country.name)}</strong> (${country.residencyDaysThreshold}-day test)
                  </div>`
            }
          </div>
        `
        }
      </div>

      <div class="card-tinted" style="padding:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <div class="section-label">
              Estimated Take-Home Pay ${tip('What you actually keep each month after estimated income tax.')}
            </div>
            <div style="font-family:var(--font-serif);font-size:2rem;font-weight:500;margin-top:4px;color:var(--accent-ink);" class="num">
              ${formatCurrency(taxSummary.monthlyTakeHome, currency)}<span style="font-family:var(--font-sans);font-size:0.9rem;color:var(--ink-muted);font-weight:500;"> /month</span>
            </div>
          </div>
          <span class="badge ${taxSummary.residency.isTaxResident || country.zeroTax ? 'badge-emerald' : 'badge-amber'}">
            ${escapeHtml(taxSummary.statusLabel)}
          </span>
        </div>

        <div class="form-grid-3" style="padding:14px 0;border-top:1px solid var(--border);border-bottom:1px solid var(--border);">
          <div>
            <div style="font-size:0.74rem;color:var(--ink-muted);">Monthly Tax ${tip('Estimated annual tax divided by 12 months.')}</div>
            <strong class="num" style="font-size:1.05rem;">${formatCurrency(taxSummary.monthlyTax, currency, { decimals: 0 })}</strong>
          </div>
          <div>
            <div style="font-size:0.74rem;color:var(--ink-muted);">Annual Est. Tax</div>
            <strong class="num" style="font-size:1.05rem;">${formatCurrency(taxSummary.annualTax, currency, { decimals: 0 })}</strong>
          </div>
          <div>
            <div style="font-size:0.74rem;color:var(--ink-muted);">
              Effective / Marginal ${tip('Effective rate = average tax on all your pay. Marginal rate = tax rate on your top bracket only.')}
            </div>
            <strong class="num" style="font-size:1.05rem;">${taxSummary.effectiveRate.toFixed(1)}% / ${taxSummary.marginalRate.toFixed(0)}%</strong>
          </div>
        </div>

        <p style="font-size:0.82rem;color:var(--ink-secondary);margin-top:12px;line-height:1.55;">
          ${escapeHtml(taxSummary.explanation)}
        </p>
      </div>
    </div>
  `;
}

// =============================================================================
// STEP 3: Monthly Essentials & Outflows
// =============================================================================
function renderStep3(draft, currency, curMeta, country, utilities, pfEmployee, pfEmployer) {
  const b = draft.utilitiesBreakdown;
  return `
    <div>
      <span class="section-label">Step 3 of 5 &bull; Fixed &amp; Recurring Costs</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">What Must Be Paid Every Month?</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:20px;">
        Fill in your 5 regular monthly commitments. Anything left over flows into your Goals, Investing, and Guilt-Free Fun!
      </p>

      <!-- 1. Utilities -->
      <div class="outflow-step-block">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>1</span> Utility Bills ${tip('Average monthly electricity, water, fiber internet, and mobile plan.')}</div>
          <strong class="num" data-live="utilitiesTotal" style="color:var(--accent-ink);">${formatCurrency(utilities, currency, { decimals: 0 })}/mo</strong>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="al-elec">Electricity</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-elec" data-alloc-util="electricity" type="number" min="0" step="10" value="${b.electricity || ''}" placeholder="0" />
            </div>
          </div>
          <div class="field">
            <label for="al-water">Water</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-water" data-alloc-util="water" type="number" min="0" step="5" value="${b.water || ''}" placeholder="0" />
            </div>
          </div>
          <div class="field">
            <label for="al-net">Home Internet</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-net" data-alloc-util="internet" type="number" min="0" step="5" value="${b.internet || ''}" placeholder="0" />
            </div>
          </div>
          <div class="field">
            <label for="al-phone">Mobile Phone</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-phone" data-alloc-util="phone" type="number" min="0" step="5" value="${b.phone || ''}" placeholder="0" />
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Rent -->
      <div class="outflow-step-block">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>2</span> Rent / Housing</div>
          <strong class="num" data-live="rentVal">${formatCurrency(draft.rent, currency, { decimals: 0 })}/mo</strong>
        </div>
        <div class="field">
          <label for="al-rent">Monthly Rent or Mortgage</label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="al-rent" data-alloc-field="rent" type="number" min="0" step="50" value="${draft.rent || ''}" placeholder="0" />
          </div>
        </div>
      </div>

      <!-- 3. Food & Home Misc -->
      <div class="outflow-step-block">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>3</span> Food &amp; Home Misc ${tip('Keeping Food (groceries & meals) separate from Home Misc (detergent, toiletries, bulbs) prevents grocery budgets from drifting.')}</div>
          <button type="button" class="btn btn-secondary btn-sm" id="al-prefill-averages">Auto-fill from history</button>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="al-food">Food (Groceries &amp; Everyday Meals)</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-food" data-alloc-field="food" type="number" min="0" step="25" value="${draft.food || ''}" placeholder="0" />
            </div>
          </div>
          <div class="field">
            <label for="al-homemisc">Home Misc (Supplies, Toiletries, Cleaning)</label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
              <input class="input num" id="al-homemisc" data-alloc-field="homeMisc" type="number" min="0" step="25" value="${draft.homeMisc || ''}" placeholder="0" />
            </div>
          </div>
        </div>
      </div>

      <!-- 4. Remittance -->
      <div class="outflow-step-block">
        <div class="outflow-step-head">
          <div class="outflow-step-num"><span>4</span> Remittance Sent Back Home</div>
          <strong class="num" data-live="remitVal" style="color:var(--terracotta);">${formatCurrency(draft.remittance, currency, { decimals: 0 })}/mo</strong>
        </div>
        <div class="field">
          <label for="al-remit">Monthly Family / Home Country Support</label>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="al-remit" data-alloc-field="remittance" type="number" min="0" step="50" value="${draft.remittance || ''}" placeholder="0" />
          </div>
        </div>
      </div>

      <!-- 5. Provident Fund / Pension -->
      <div class="outflow-step-block" style="margin-bottom:0;">
        <div class="outflow-step-head">
          <div class="outflow-step-num">
            <span>5</span> ${escapeHtml(country.pfLabel || 'Provident Fund / Pension')} ${tip('Your employee share comes out of take-home pay, while your employer match is free extra long-term locked wealth added on top!')}
          </div>
          <span class="badge badge-emerald">Locked Savings</span>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="al-pf-emp">Your Contribution (% of gross)</label>
            <div class="input-suffix-wrap">
              <input class="input num" id="al-pf-emp" data-alloc-field="pfEmployeePct" type="number" min="0" max="50" step="0.5" value="${draft.pfEmployeePct || ''}" placeholder="0" />
              <span class="input-suffix">%</span>
            </div>
            <span class="field-hint num" data-live="pfEmpText">${formatCurrency(pfEmployee, currency, { decimals: 0 })}/mo from paycheck</span>
          </div>
          <div class="field">
            <label for="al-pf-er">Employer Match (% of gross)</label>
            <div class="input-suffix-wrap">
              <input class="input num" id="al-pf-er" data-alloc-field="pfEmployerPct" type="number" min="0" max="50" step="0.5" value="${draft.pfEmployerPct || ''}" placeholder="0" />
              <span class="input-suffix">%</span>
            </div>
            <span class="field-hint num" data-live="pfErText">+${formatCurrency(pfEmployer, currency, { decimals: 0 })}/mo employer match</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

// =============================================================================
// STEP 4: Categorized Short-Term & Long-Term Goals
// =============================================================================
function renderStep4(draft, currency, curMeta, plan) {
  const goals = draft.goalsList || [];

  return `
    <div>
      <span class="section-label">Step 4 of 5 &bull; What You're Saving For</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">Define Your Short-Term &amp; Long-Term Goals</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:18px;">
        Categorize each goal by horizon and priority—whether it's a <strong>Must-Have</strong> (Emergency Fund), a <strong>Life Milestone</strong> (Marriage, Home), <strong>Wealth</strong>, or a <strong>Want</strong>.
      </p>

      <!-- Emergency Buffer Target -->
      <div class="card-tinted" style="margin-bottom:18px;">
        <div class="form-grid-2" style="align-items:center;">
          <div class="field">
            <label for="al-ef-months">
              Emergency Fund Target ${tip('Most finance experts recommend holding 3 to 6 months of essential bills in safe liquid cash—6 months is ideal for expats on work visas.')}
            </label>
            <select class="select" id="al-ef-months" data-alloc-field="emergencyMonthsTarget">
              ${[3, 4, 6, 9, 12]
                .map(
                  (m) =>
                    `<option value="${m}" ${Number(draft.emergencyMonthsTarget) === m ? 'selected' : ''}>${m} months of essentials (${formatCurrency(
                      plan.coreNeeds * m,
                      currency,
                      { decimals: 0 }
                    )})</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <div class="section-label">Emergency Status</div>
            <div class="num" style="font-size:0.9rem;font-weight:600;margin-top:4px;color:${plan.emergencyGap > 0 ? 'var(--amber-ink)' : 'var(--accent-ink)'};">
              ${
                plan.emergencyGap > 0
                  ? `${formatCurrency(plan.emergencyGap, currency, { decimals: 0 })} more needed (${plan.currentRunwayMonths.toFixed(1)} mo covered)`
                  : `Fully covered! (${plan.currentRunwayMonths.toFixed(1)} months in bank)`
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Beginner Quick-Add Presets -->
      <div class="section-label" style="margin-bottom:8px;">
        One-Click Goal Templates ${tip('Click any preset to add it immediately, then adjust amounts or progress anytime.')}
      </div>
      <div class="preset-strip">
        ${GOAL_PRESETS.map(
          (p, i) => `
          <button type="button" class="preset-chip" data-funnel-preset="${i}">+ ${escapeHtml(p.name)}</button>
        `
        ).join('')}
      </div>

      <!-- Custom Goal Add Row -->
      <div class="card-tinted" style="margin-bottom:16px;">
        <div class="section-label" style="margin-bottom:10px;">Add a Custom Goal</div>
        <div class="form-grid-2" style="margin-bottom:10px;">
          <input class="input" id="fg-name" type="text" placeholder="Goal name (e.g. Marriage, Masters degree, Japan trip)" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <select class="select" id="fg-horizon" aria-label="Horizon">
              <option value="short">Short-Term</option>
              <option value="long">Long-Term</option>
            </select>
            <select class="select" id="fg-category" aria-label="Goal Type">
              ${GOAL_CATEGORIES.map((c) => `<option value="${c.id}">${escapeHtml(c.shortLabel)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 0.8fr auto;gap:8px;align-items:center;">
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="fg-target" type="number" min="1" placeholder="Target" />
          </div>
          <div class="input-prefix-wrap">
            <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
            <input class="input num" id="fg-saved" type="number" min="0" placeholder="Saved (0)" />
          </div>
          <input class="input num" id="fg-months" type="number" min="1" max="360" value="12" placeholder="Months" />
          <button type="button" class="btn btn-primary btn-sm" id="fg-add-btn">Add Goal</button>
        </div>
      </div>

      <!-- Active Goals List -->
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${
          goals.length === 0
            ? `<p class="secondary" style="font-size:0.86rem;">No goals added yet—click a template above (like <strong>Marriage / Wedding Fund</strong> or <strong>Emergency Fund</strong>) or add your own.</p>`
            : goals
                .map((g) => {
                  const cm = GOAL_CATEGORIES.find((c) => c.id === g.category) || GOAL_CATEGORIES[1];
                  const pct = g.targetAmount > 0 ? Math.min(100, (g.savedAmount / g.targetAmount) * 100) : 0;
                  return `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:var(--bg-surface);">
                    <div style="min-width:0;flex:1;">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <strong>${escapeHtml(g.name)}</strong>
                        <span class="badge ${cm.badgeClass}" style="font-size:0.68rem;">${escapeHtml(cm.shortLabel)}</span>
                        <span class="badge badge-neutral" style="font-size:0.68rem;">${g.horizon === 'long' ? 'Long-Term' : 'Short-Term'}</span>
                      </div>
                      <div class="secondary num" style="font-size:0.79rem;margin-top:4px;">
                        ${formatCurrency(g.savedAmount, currency, { decimals: 0 })} / ${formatCurrency(g.targetAmount, currency, { decimals: 0 })} (${pct.toFixed(0)}%) &bull; ${g.months} mo target
                      </div>
                    </div>
                    <button type="button" class="btn btn-ghost btn-icon-sm" style="color:var(--terracotta);" data-fg-remove="${escapeHtml(g.id)}" title="Remove goal">
                      ${icon('x', 15)}
                    </button>
                  </div>
                `;
                })
                .join('')
        }
      </div>
    </div>
  `;
}

// =============================================================================
// STEP 5: Choose or Customize Your Money Strategy & See Your Monthly Split
// =============================================================================
function renderStep5(draft, currency, country, plan) {
  const cw = draft.customWeights;
  const showSliders = draft.framework === 'custom' || Boolean(cw.enabled);
  const sumWeights = Math.max(1, cw.shortTermPct + cw.longTermPct + cw.funPct);
  const normShort = Math.round((cw.shortTermPct / sumWeights) * 100);
  const normLong = Math.round((cw.longTermPct / sumWeights) * 100);
  const normFun = Math.max(0, 100 - normShort - normLong);

  return `
    <div>
      <span class="section-label">Step 5 of 5 &bull; Your Money Rules</span>
      <h2 class="section-title" style="font-size:1.5rem;margin-top:4px;">Pick a Proven Strategy—or Build Your Own</h2>
      <p class="secondary" style="font-size:0.88rem;margin-top:4px;margin-bottom:16px;">
        Choose any classic framework below, or toggle <strong>Customize Sliders</strong> to adjust percentages to fit your exact life stage.
      </p>

      <!-- 6 Proven Techniques + Custom -->
      <div class="strategy-grid">
        ${ALLOCATION_FRAMEWORKS.map(
          (fw) => `
          <button type="button" class="framework-card ${draft.framework === fw.id ? 'active' : ''}" data-alloc-framework="${fw.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
              <strong style="font-size:0.9rem;">${escapeHtml(fw.name)}</strong>
              <span class="badge ${draft.framework === fw.id ? 'badge-emerald' : 'badge-neutral'}" style="font-size:0.68rem;">${escapeHtml(fw.badge)}</span>
            </div>
            <span style="font-size:0.78rem;color:var(--ink-secondary);line-height:1.45;">${escapeHtml(fw.tagline)}</span>
            <span style="font-size:0.73rem;color:var(--ink-muted);margin-top:2px;">Tip: ${escapeHtml(fw.beginnerTip)}</span>
          </button>
        `
        ).join('')}
      </div>

      <!-- Adjust / Customize Existing Strategy Toggle -->
      ${
        draft.framework !== 'custom'
          ? `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;padding:10px 14px;border:1px solid var(--border);border-radius:12px;background:var(--bg-surface);">
          <div style="font-size:0.84rem;">
            <strong>Want to tweak this strategy?</strong>
            <span class="secondary">Adjust the sliders while keeping this preset as your starting point.</span>
          </div>
          <label style="display:inline-flex;align-items:center;gap:8px;font-size:0.82rem;font-weight:600;cursor:pointer;white-space:nowrap;">
            <input type="checkbox" id="al-toggle-custom-sliders" ${cw.enabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--accent);" />
            <span>Tweak Sliders</span>
          </label>
        </div>
      `
          : ''
      }

      <!-- Custom / Adjustable Strategy Sliders -->
      ${
        showSliders
          ? `
        <div class="slider-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <strong style="font-size:0.9rem;">
              Adjust Your Surplus Split ${tip('Controls how every dollar LEFT OVER after Tax, Essentials, and Remittance is divided between Short-Term Goals, Long-Term Wealth, and Guilt-Free Fun.')}
            </strong>
            <span class="badge badge-emerald num" id="slider-ratio-badge">${normShort}% / ${normLong}% / ${normFun}%</span>
          </div>

          ${
            draft.framework === 'custom'
              ? `
            <div class="field">
              <label for="al-custom-name">Your Strategy Name</label>
              <input class="input" id="al-custom-name" type="text" maxlength="50" value="${escapeHtml(cw.name)}" placeholder="e.g. Marriage + Safety First Plan" />
            </div>
          `
              : ''
          }

          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:5px;">
              <span>Short-Term Goals &amp; Emergency Safety</span>
              <strong class="num" id="slider-val-short">${normShort}%</strong>
            </div>
            <input type="range" class="range-slider" data-weight-slider="shortTermPct" min="0" max="100" value="${cw.shortTermPct}" />
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:5px;">
              <span>Long-Term Wealth &amp; Life Milestones (Investing, Marriage, Home)</span>
              <strong class="num" id="slider-val-long">${normLong}%</strong>
            </div>
            <input type="range" class="range-slider" data-weight-slider="longTermPct" min="0" max="100" value="${cw.longTermPct}" />
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:5px;">
              <span>Guilt-Free Fun Money (Dining, Shopping, Treats)</span>
              <strong class="num" id="slider-val-fun">${normFun}%</strong>
            </div>
            <input type="range" class="range-slider" data-weight-slider="funPct" min="0" max="100" value="${cw.funPct}" />
          </div>

          <label style="display:flex;align-items:center;gap:9px;font-size:0.83rem;cursor:pointer;">
            <input type="checkbox" id="al-prio-ef" ${cw.prioritizeEmergency ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--accent);" />
            <span>
              Auto-boost Emergency Fund until it reaches ${draft.emergencyMonthsTarget} months ${tip('Temporarily routes extra surplus toward your Short-Term Safety bucket until your emergency bank balance reaches your target.')}
            </span>
          </label>
        </div>
      `
          : ''
      }

      <!-- Live Strategy Output Container (re-rendered smoothly in place when sliders move!) -->
      <div id="step5-plan-output">
        ${renderStep5PlanOutput(plan, currency, country)}
      </div>
    </div>
  `;
}

function renderStep5PlanOutput(plan, currency, country) {
  return `
    ${
      plan.isDeficit
        ? `
      <div class="alert-box alert-terracotta" style="margin-bottom:18px;">
        ${icon('alert', 18)}
        <div>
          <strong>${escapeHtml(plan.frameworkHeadline)}</strong>
          <div style="margin-top:4px;">Fixed essentials, taxes, PF, and remittance exceed salary by <strong class="num">${formatCurrency(plan.deficitAmount, currency, { decimals: 0 })}/mo</strong>. Revisit Step 3 to reduce fixed costs.</div>
        </div>
      </div>
    `
        : `
      <div class="alert-box alert-emerald" style="margin-bottom:18px;">
        ${icon('compass', 18)}
        <div>
          <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.06em;font-weight:700;">${escapeHtml(plan.frameworkStage)}</div>
          <div style="font-weight:600;margin-top:2px;">${escapeHtml(plan.frameworkHeadline)}</div>
        </div>
      </div>
    `
    }

    <div style="display:flex;justify-content:space-between;align-items:baseline;">
      <span class="section-label">Your Monthly Bucket Plan</span>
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

    <div class="bucket-grid">
      ${plan.bucketList
        .map(
          (b) => `
        <div class="bucket-card" style="border-left-color:${b.color};">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
            <div>
              <div style="font-weight:700;font-size:0.94rem;">${escapeHtml(b.label)} ${tip(b.tip)}</div>
              <div style="font-size:0.75rem;color:var(--ink-muted);">${escapeHtml(b.subtitle)}</div>
            </div>
            <span class="badge badge-neutral num">${b.pctOfGross.toFixed(0)}%</span>
          </div>
          <div style="font-family:var(--font-serif);font-size:1.6rem;font-weight:500;margin:10px 0 6px;" class="num">
            ${formatCurrency(b.amount, currency, { decimals: 0 })}<span style="font-family:var(--font-sans);font-size:0.78rem;color:var(--ink-muted);"> /mo</span>
          </div>
          <p style="font-size:0.79rem;color:var(--ink-secondary);line-height:1.45;">${escapeHtml(b.reason)}</p>
        </div>
      `
        )
        .join('')}
    </div>

    <div class="pf-locked-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="display:flex;align-items:center;gap:7px;font-weight:700;color:var(--olive);font-size:0.9rem;">
            ${icon('lock', 15)}
            <span>Long-Term Locked Savings — ${escapeHtml(country.pfLabel || 'Provident Fund / Pension')}</span>
          </div>
          <p style="font-size:0.82rem;color:var(--ink-secondary);margin-top:4px;">
            Your <strong class="num">${formatCurrency(plan.pfEmployee, currency, { decimals: 0 })}</strong> +
            <strong class="num">${formatCurrency(plan.pfEmployer, currency, { decimals: 0 })}</strong> employer match compounds separately from liquid cashflow.
          </p>
        </div>
        <div style="text-align:right;">
          <div class="num" style="font-family:var(--font-serif);font-size:1.45rem;font-weight:500;">${formatCurrency(plan.lockedProvidentFund, currency, { decimals: 0 })}/mo</div>
          <div class="num" style="font-size:0.76rem;color:var(--ink-muted);">${formatCurrency(plan.annualLockedProvidentFund, currency, { decimals: 0 })}/yr locked</div>
        </div>
      </div>
    </div>
  `;
}

// =============================================================================
// Events — Zero-Lag In-Place Updates (No Full-Page Teardown While Typing!)
// =============================================================================
export function bindAllocatorEvents(root, state) {
  const profile = state.profile || {};
  const draft = ensureDraft(profile);
  const currency = profile.currency || getTaxCountry(draft.countryCode).currency || 'SGD';

  const patchLiveSummaryInPlace = () => {
    const country = getTaxCountry(draft.countryCode);
    const { utilities, pfEmployee, pfEmployer, taxSummary, plan } = computeLiveModel(draft);

    const rail = root.querySelector('#funnel-live-rail');
    if (rail) {
      rail.innerHTML = renderFunnelRailContent(draft, currency, country, pfEmployee, taxSummary, plan);
    }

    const setText = (attr, text) => {
      const el = root.querySelector(`[data-live="${attr}"]`);
      if (el) el.textContent = text;
    };
    setText('annualGross', formatCurrency(draft.monthlySalary * 12, currency, { decimals: 0 }));
    setText('utilitiesTotal', `${formatCurrency(utilities, currency, { decimals: 0 })}/mo`);
    setText('rentVal', `${formatCurrency(draft.rent, currency, { decimals: 0 })}/mo`);
    setText('remitVal', `${formatCurrency(draft.remittance, currency, { decimals: 0 })}/mo`);
    setText('pfEmpText', `${formatCurrency(pfEmployee, currency, { decimals: 0 })}/mo from paycheck`);
    setText('pfErText', `+${formatCurrency(pfEmployer, currency, { decimals: 0 })}/mo employer match`);

    const step5Out = root.querySelector('#step5-plan-output');
    if (step5Out) {
      step5Out.innerHTML = renderStep5PlanOutput(plan, currency, country);
    }
  };

  const persistDraftQuietly = () => {
    const { _uid, ...cleanDraft } = draft;
    const existingBankAccounts = store.getBankAccounts();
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
        allocatorDraft: {
          ...cleanDraft,
          bankAccounts: existingBankAccounts,
        },
      },
      true
    );
  };

  // Step navigation
  root.querySelectorAll('[data-alloc-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetStep = Number(btn.getAttribute('data-alloc-step'));
      persistDraftQuietly();
      store.setState({ allocatorStep: targetStep }, 'page');
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  });

  // Payday shortcut chips & Salary Cycle Start/End Date inputs
  root.querySelectorAll('[data-payday-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const payday = Number(btn.getAttribute('data-payday-preset')) || 1;
      const computed = computePaydayCycleDates(getTodayIso().slice(0, 7), payday);
      draft.salaryCycle = {
        payday,
        startDate: computed.startDate,
        endDate: computed.endDate,
      };
      store.notify('page');
    });
  });

  root.querySelectorAll('[data-cycle-field]').forEach((el) => {
    const field = el.getAttribute('data-cycle-field');
    el.addEventListener('change', () => {
      draft.salaryCycle = draft.salaryCycle || { payday: 1, startDate: '', endDate: '' };
      draft.salaryCycle[field] = el.value;
      if (field === 'startDate' && isValidIsoDate(el.value)) {
        const dayNum = clamp(Number(el.value.slice(8, 10)) || 1, 1, 28);
        draft.salaryCycle.payday = dayNum;
      }
      store.notify('page');
    });
  });

  // Scalar inputs: smooth zero-lag in-place updates for typing, instant rerender for select/date
  root.querySelectorAll('[data-alloc-field]').forEach((el) => {
    const field = el.getAttribute('data-alloc-field');
    const isSelectOrDate = el.tagName === 'SELECT' || el.type === 'date';

    el.addEventListener(isSelectOrDate ? 'change' : 'input', () => {
      const val = el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value;
      draft[field] = val;

      if (field === 'countryCode') {
        const nextCountry = getTaxCountry(val);
        draft.pfEmployeePct = nextCountry.defaultPfEmployeePct;
        draft.pfEmployerPct = nextCountry.defaultPfEmployerPct;
      }

      if (isSelectOrDate) {
        store.notify('page');
      } else {
        patchLiveSummaryInPlace();
      }
    });
  });

  // Utilities breakdown — pure in-place live update (zero lag!)
  root.querySelectorAll('[data-alloc-util]').forEach((el) => {
    const key = el.getAttribute('data-alloc-util');
    el.addEventListener('input', () => {
      draft.utilitiesBreakdown[key] = Math.max(0, Number(el.value) || 0);
      patchLiveSummaryInPlace();
    });
  });

  root.querySelector('#al-ruling30')?.addEventListener('change', (e) => {
    draft.applyThirtyPercentRuling = e.target.checked;
    store.notify('page');
  });

  root.querySelector('#al-sync-currency')?.addEventListener('click', async () => {
    const c = getTaxCountry(draft.countryCode);
    await store.updateProfile({ currency: c.currency });
  });

  root.querySelector('#al-prefill-averages')?.addEventListener('click', () => {
    const months = new Set(state.expenses.map((e) => getMonthKeyFromDate(e.date)));
    const divisor = Math.max(1, months.size);
    const foodCat = findCategoryBySlug(state.categories, 'cat_food', 'Food');
    const homeCat = findCategoryBySlug(state.categories, 'cat_home_misc', 'Home Misc');
    const foodTotal = foodCat
      ? state.expenses.filter((e) => e.categoryId === foodCat.id).reduce((s, e) => s + (Number(e.amount) || 0), 0)
      : 0;
    const homeTotal = homeCat
      ? state.expenses.filter((e) => e.categoryId === homeCat.id).reduce((s, e) => s + (Number(e.amount) || 0), 0)
      : 0;

    if (foodTotal > 0) draft.food = Math.round(foodTotal / divisor);
    if (homeTotal > 0) draft.homeMisc = Math.round(homeTotal / divisor);
    store.toast('Filled Food and Home Misc from your expense history averages.');
    store.notify('page');
  });

  // Step 4 Goals presets & custom add
  root.querySelectorAll('[data-funnel-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const preset = GOAL_PRESETS[Number(btn.getAttribute('data-funnel-preset'))];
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

  root.querySelector('#fg-add-btn')?.addEventListener('click', async (e) => {
    const name = (root.querySelector('#fg-name')?.value || '').trim();
    const horizon = root.querySelector('#fg-horizon')?.value || 'short';
    const category = root.querySelector('#fg-category')?.value || 'milestone';
    const targetAmount = Number(root.querySelector('#fg-target')?.value || 0);
    const savedAmount = Number(root.querySelector('#fg-saved')?.value || 0);
    const months = Number(root.querySelector('#fg-months')?.value || 12);

    if (!name || name.length > 90) {
      store.toast('Goal name must be between 1 and 90 characters.', 'error');
      return;
    }
    if (!validatePositiveAmount(targetAmount)) {
      store.toast('Target amount must be between 1 and 1,000,000,000.', 'error');
      return;
    }
    if (!validateNonNegativeAmount(savedAmount)) {
      store.toast('Saved amount must be between 0 and 1,000,000,000.', 'error');
      return;
    }
    if (!Number.isFinite(months) || months < 1 || months > 360) {
      store.toast('Target timeline must be between 1 and 360 months.', 'error');
      return;
    }

    await withSubmitLock(e.currentTarget, async () => {
      try {
        await store.upsertGoal({ name, horizon, category, targetAmount, savedAmount, months });
      } catch (err) {
        store.toast(err.message || 'Could not add goal.', 'error');
      }
    });
  });

  root.querySelectorAll('[data-fg-remove]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await withSubmitLock(btn, async () => {
        try {
          await store.removeGoal(btn.getAttribute('data-fg-remove'));
        } catch (err) {
          store.toast(err.message || 'Could not remove goal.', 'error');
        }
      });
    });
  });

  // Step 5 Strategy Picker
  root.querySelectorAll('[data-alloc-framework]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextFw = btn.getAttribute('data-alloc-framework');
      draft.framework = nextFw;
      const defaults = getFrameworkMeta(nextFw).defaultWeights;
      if (nextFw !== 'custom') {
        draft.customWeights = {
          ...draft.customWeights,
          enabled: false,
          shortTermPct: defaults.shortTermPct,
          longTermPct: defaults.longTermPct,
          funPct: defaults.funPct,
          prioritizeEmergency: defaults.prioritizeEmergency,
        };
      }
      store.notify('page');
    });
  });

  root.querySelector('#al-toggle-custom-sliders')?.addEventListener('change', (e) => {
    draft.customWeights.enabled = e.target.checked;
    store.notify('page');
  });

  root.querySelector('#al-custom-name')?.addEventListener('input', (e) => {
    draft.customWeights.name = e.target.value;
    patchLiveSummaryInPlace();
  });

  root.querySelector('#al-prio-ef')?.addEventListener('change', (e) => {
    draft.customWeights.prioritizeEmergency = e.target.checked;
    patchLiveSummaryInPlace();
  });

  // Silky-smooth live sliders (zero page teardown!)
  root.querySelectorAll('[data-weight-slider]').forEach((slider) => {
    const key = slider.getAttribute('data-weight-slider');
    slider.addEventListener('input', () => {
      draft.customWeights[key] = Number(slider.value) || 0;
      const cw = draft.customWeights;
      const total = Math.max(1, cw.shortTermPct + cw.longTermPct + cw.funPct);
      const ns = Math.round((cw.shortTermPct / total) * 100);
      const nl = Math.round((cw.longTermPct / total) * 100);
      const nf = Math.max(0, 100 - ns - nl);

      const b = root.querySelector('#slider-ratio-badge');
      if (b) b.textContent = `${ns}% / ${nl}% / ${nf}%`;
      const vs = root.querySelector('#slider-val-short');
      if (vs) vs.textContent = `${ns}%`;
      const vl = root.querySelector('#slider-val-long');
      if (vl) vl.textContent = `${nl}%`;
      const vf = root.querySelector('#slider-val-fun');
      if (vf) vf.textContent = `${nf}%`;

      patchLiveSummaryInPlace();
    });
  });

  // Apply recommended budget to Dashboard
  root.querySelector('#alloc-apply-budget')?.addEventListener('click', async (e) => {
    if (!validateNonNegativeAmount(draft.monthlySalary) || !validateNonNegativeAmount(draft.baseBalance)) {
      store.toast('Salary and base balance must be between 0 and 1,000,000,000.', 'error');
      return;
    }
    await withSubmitLock(e.currentTarget, async () => {
      try {
        const { plan } = computeLiveModel(draft);
        const { _uid, ...cleanDraft } = draft;
        await store.updateProfile({
          monthlyBudgetGoal: Math.min(1_000_000_000, Math.round(plan.recommendedMonthlyBudgetGoal)),
          monthlySalary: cleanDraft.monthlySalary,
          baseBalance: cleanDraft.baseBalance,
          allocatorDraft: {
            ...cleanDraft,
            bankAccounts: store.getBankAccounts(),
          },
        });
        store.toast('Dashboard Monthly Pulse updated from your Money Funnel!');
      } catch (err) {
        store.toast(err.message || 'Could not apply plan to Dashboard.', 'error');
      }
    });
  });

  // Save Allocation Snapshot
  root.querySelector('#alloc-save-snapshot')?.addEventListener('click', async (e) => {
    if (!validatePositiveAmount(draft.monthlySalary)) {
      store.toast('Enter a valid Monthly Gross Salary in Step 1 (up to 1,000,000,000) before saving.', 'error');
      return;
    }
    if (!validateNonNegativeAmount(draft.baseBalance)) {
      store.toast('Base cash balance must be between 0 and 1,000,000,000.', 'error');
      return;
    }
    const sc = draft.salaryCycle || {};
    if (sc.startDate && sc.endDate && (!isValidIsoDate(sc.startDate) || !isValidIsoDate(sc.endDate) || sc.endDate < sc.startDate)) {
      store.toast('Salary month ending date must be on or after the starting date (Step 1).', 'error');
      return;
    }
    const { utilities, pfEmployee, pfEmployer, taxSummary, plan } = computeLiveModel(draft);
    const { year, month } = parseMonthKey(state.selectedMonth);
    const cur = state.profile?.currency || taxSummary.country.currency || 'SGD';

    await withSubmitLock(e.currentTarget, async () => {
      try {
        persistDraftQuietly();
        await store.saveAllocation({
          month,
          year,
          currency: cur,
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
            salaryCycle: { ...(draft.salaryCycle || {}) },
          },
          goals: {
            emergencyMonthsTarget: draft.emergencyMonthsTarget,
            goalsList: draft.goalsList.map((g) => ({ ...g })),
          },
          buckets: plan.buckets,
        });
      } catch (err) {
        store.toast(err.message || 'Could not save allocation snapshot.', 'error');
      }
    });
  });

  root.querySelectorAll('[data-alloc-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await withSubmitLock(btn, async () => {
        try {
          await store.removeAllocation(btn.getAttribute('data-alloc-delete'));
        } catch (err) {
          store.toast(err.message || 'Could not delete snapshot.', 'error');
        }
      });
    });
  });
}
