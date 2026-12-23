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
      shortTermGoals: [],
      longTermGoals: ['index-funds'],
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
