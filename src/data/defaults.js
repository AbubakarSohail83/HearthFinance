import { DEFAULT_CATEGORIES } from '../config/constants.js';

export function buildDefaultUserProfile({ userId, displayName, email, currency = 'SGD' }) {
  return {
    userId,
    displayName: displayName || 'Member',
    email: email || '',
    theme: 'light',
    currency,
    monthlyBudgetGoal: 5200,
    monthlySalary: 0,
    baseBalance: 0,
    residency: {
      countryCode: 'SG',
      arrivalDate: '',
      visaType: 'Employment Pass / Work Visa',
      customTaxRate: 15,
      applyThirtyPercentRuling: false,
    },
    allocatorDraft: {
      monthlySalary: 0,
      baseBalance: 0,
      salaryCycle: {
        payday: 1,
        startDate: '',
        endDate: '',
      },
      countryCode: 'SG',
      arrivalDate: '',
      visaType: 'Employment Pass / Work Visa',
      customTaxRate: 15,
      applyThirtyPercentRuling: false,
      utilitiesBreakdown: {
        electricity: 0,
        water: 0,
        internet: 0,
        phone: 0,
      },
      rent: 0,
      food: 0,
      homeMisc: 0,
      remittance: 0,
      pfEmployeePct: 0,
      pfEmployerPct: 0,
      framework: 'baby-steps',
      emergencyMonthsTarget: 6,
      customWeights: {
        enabled: false,
        name: 'My Custom Split',
        shortTermPct: 35,
        longTermPct: 40,
        funPct: 25,
        prioritizeEmergency: true,
      },
      bankAccounts: [
        { id: 'bank_main', name: 'Main Bank Account', type: 'checking', balance: 0 },
        { id: 'bank_ef', name: 'Emergency Savings', type: 'savings', balance: 0 },
        { id: 'bank_inv', name: 'Investments / Brokerage', type: 'investment', balance: 0 },
        { id: 'bank_pf', name: 'Locked PF / Pension', type: 'locked', balance: 0 },
      ],
      goalsList: [],
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function buildDefaultCategories(userId) {
  const now = new Date().toISOString();
  return DEFAULT_CATEGORIES.map((cat) => ({
    ...cat,
    slug: cat.slug || cat.id,
    userId,
    createdAt: now,
    updatedAt: now,
  }));
}

/**
 * Normalizes legacy goal arrays (`shortTermGoals` / `longTermGoals`) into the
 * unified categorized `goalsList` format seamlessly so existing user profiles never lose data.
 */
export function normalizeGoalsList(allocatorDraft = {}) {
  if (Array.isArray(allocatorDraft.goalsList)) {
    return allocatorDraft.goalsList.map((g) => ({
      id: g.id || `goal_${Math.random().toString(36).slice(2, 8)}`,
      name: String(g.name || '').trim(),
      horizon: g.horizon === 'long' ? 'long' : 'short',
      category: ['must-have', 'milestone', 'wealth', 'want'].includes(g.category) ? g.category : 'milestone',
      targetAmount: Math.max(0, Number(g.targetAmount) || 0),
      savedAmount: Math.max(0, Number(g.savedAmount) || 0),
      months: Math.max(1, Number(g.months) || 12),
    }));
  }

  const migrated = [];
  if (Array.isArray(allocatorDraft.shortTermGoals)) {
    allocatorDraft.shortTermGoals.forEach((g) => {
      migrated.push({
        id: g.id || `goal_${Math.random().toString(36).slice(2, 8)}`,
        name: String(g.name || 'Short-Term Goal'),
        horizon: 'short',
        category: 'want',
        targetAmount: Math.max(0, Number(g.targetAmount) || 0),
        savedAmount: 0,
        months: Math.max(1, Number(g.months) || 6),
      });
    });
  }
  return migrated;
}

export function normalizeBankAccounts(profile = {}) {
  const draft = profile?.allocatorDraft || {};
  if (Array.isArray(draft.bankAccounts) && draft.bankAccounts.length > 0) {
    return draft.bankAccounts.map((b) => ({
      id: b.id || `bank_${Math.random().toString(36).slice(2, 8)}`,
      name: String(b.name || 'Account'),
      type: ['checking', 'savings', 'investment', 'locked'].includes(b.type) ? b.type : 'checking',
      balance: Math.max(0, Number(b.balance) || 0),
    }));
  }

  const base = Math.max(0, Number(profile?.baseBalance ?? draft.baseBalance ?? 0));
  return [
    { id: 'bank_main', name: 'Main Bank Account', type: 'checking', balance: base },
    { id: 'bank_ef', name: 'Emergency Savings', type: 'savings', balance: 0 },
    { id: 'bank_inv', name: 'Investments / Brokerage', type: 'investment', balance: 0 },
    { id: 'bank_pf', name: 'Locked PF / Pension', type: 'locked', balance: 0 },
  ];
}
