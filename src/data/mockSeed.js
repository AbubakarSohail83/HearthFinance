import { DEFAULT_CATEGORIES } from '../config/constants.js';
import { getRecentMonthKeys, parseMonthKey } from '../utils/format.js';
import { calculateIncomeTax } from '../utils/taxEngine.js';
import { computeAllocationPlan } from '../utils/allocatorEngine.js';

export const DEMO_USER_ID = 'demo_expat_alex';
export const DEMO_EMAIL = 'alex@hearthdemo.app';

export function buildDefaultUserProfile({ userId, displayName, email, currency = 'SGD', isDemo = false }) {
  return {
    userId,
    displayName: displayName || 'Alex Tan',
    email: email || DEMO_EMAIL,
    theme: 'light',
    currency,
    monthlyBudgetGoal: 5400,
    monthlySalary: 9000,
    baseBalance: 22000,
    residency: {
      countryCode: 'SG',
      arrivalDate: '2025-03-10',
      visaType: 'Employment Pass / Work Visa',
      customTaxRate: 15,
      applyThirtyPercentRuling: false,
    },
    allocatorDraft: {
      monthlySalary: 9000,
      baseBalance: 22000,
      countryCode: 'SG',
      arrivalDate: '2025-03-10',
      visaType: 'Employment Pass / Work Visa',
      customTaxRate: 15,
      applyThirtyPercentRuling: false,
      utilitiesBreakdown: {
        electricity: 115,
        water: 32,
        internet: 52,
        phone: 35,
      },
      rent: 2200,
      food: 880,
      homeMisc: 320,
      remittance: 1200,
      pfEmployeePct: 5,
      pfEmployerPct: 5,
      framework: 'baby-steps',
      emergencyMonthsTarget: 6,
      shortTermGoals: [
        { id: 'stg_1', name: 'Annual Flight Home', targetAmount: 2400, months: 8 },
        { id: 'stg_2', name: 'Pass Renewal & Health Check', targetAmount: 900, months: 6 },
      ],
      longTermGoals: ['index-funds', 'property'],
    },
    isDemo,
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

function isoFor(monthKey, day) {
  const { year, month } = parseMonthKey(monthKey);
  const maxDay = new Date(year, month, 0).getDate();
  const safeDay = String(Math.min(Math.max(1, day), maxDay)).padStart(2, '0');
  return `${monthKey}-${safeDay}`;
}

export function buildDemoSeedData(userId = DEMO_USER_ID) {
  const profile = buildDefaultUserProfile({
    userId,
    displayName: 'Alex Tan',
    email: DEMO_EMAIL,
    currency: 'SGD',
    isDemo: true,
  });

  const categories = buildDefaultCategories(userId);
  const monthKeys = getRecentMonthKeys(6);
  const currentMonth = monthKeys[monthKeys.length - 1];
  const prevMonth = monthKeys[monthKeys.length - 2];

  const expenses = [];
  let seq = 1;
  const pushExp = (monthKey, day, categoryId, amount, paymentMethod, note, source = 'manual') => {
    const date = isoFor(monthKey, day);
    expenses.push({
      id: `exp_seed_${seq++}`,
      userId,
      amount: Number(amount),
      categoryId,
      date,
      paymentMethod,
      note,
      source,
      createdAt: `${date}T10:15:00.000Z`,
      updatedAt: `${date}T10:15:00.000Z`,
    });
  };

  const historicalMonths = monthKeys.slice(0, 5);
  const variance = [0.95, 1.03, 0.92, 1.07, 0.98];

  historicalMonths.forEach((mKey, idx) => {
    const v = variance[idx] || 1;
    pushExp(mKey, 1, 'cat_rent', 2200, 'Bank Transfer', 'Monthly condo room rent');
    pushExp(mKey, 3, 'cat_remittance', 1200, 'Bank Transfer', 'Wise transfer home — family support');
    pushExp(mKey, 4, 'cat_utilities', Math.round(145 * v), 'Auto-Debit', 'SP Group electricity & water');
    pushExp(mKey, 5, 'cat_utilities', 52, 'Auto-Debit', 'Fiber home broadband');
    pushExp(mKey, 6, 'cat_utilities', 35, 'Card', 'SIM-only mobile plan');
    pushExp(mKey, 4, 'cat_food', Math.round(210 * v), 'Card', 'FairPrice Finest weekly groceries', 'grocery');
    pushExp(mKey, 9, 'cat_home_misc', Math.round(135 * v), 'Card', 'Laundry detergent, trash bags & dish soap');
    pushExp(mKey, 11, 'cat_food', Math.round(215 * v), 'Digital Wallet', 'Weekly groceries & hawker lunches', 'grocery');
    pushExp(mKey, 13, 'cat_transport', Math.round(118 * v), 'Digital Wallet', 'SimplyGo MRT/bus & Grab rides');
    pushExp(mKey, 16, 'cat_food', Math.round(190 * v), 'Card', 'Cold Storage & weekend dinner with friends');
    pushExp(mKey, 19, 'cat_home_misc', Math.round(148 * v), 'Card', 'Glass storage containers, LED bulbs & bath mat');
    pushExp(mKey, 21, 'cat_shopping', Math.round(265 * v), 'Card', 'Work shirts & running socks');
    pushExp(mKey, 23, 'cat_food', Math.round(220 * v), 'Card', 'Supermarket restock & coffee beans', 'grocery');
    pushExp(mKey, 25, 'cat_entertainment', Math.round(175 * v), 'Card', 'Cinema tickets, Spotify & museum pass');
    pushExp(mKey, 27, 'cat_transport', Math.round(85 * v), 'Digital Wallet', 'Airport & evening rides');
  });

  const todayDay = Math.max(12, Math.min(28, new Date().getDate()));
  const clampDay = (d) => Math.max(1, Math.min(d, todayDay));

  pushExp(currentMonth, 1, 'cat_rent', 2200, 'Bank Transfer', 'Monthly apartment rent — Tiong Bahru');
  pushExp(currentMonth, 2, 'cat_remittance', 1200, 'Bank Transfer', 'Monthly Wise transfer home');
  pushExp(currentMonth, 3, 'cat_utilities', 148, 'Auto-Debit', 'SP Group electricity & water');
  pushExp(currentMonth, 4, 'cat_utilities', 52, 'Auto-Debit', 'Home fiber internet');
  pushExp(currentMonth, 4, 'cat_utilities', 35, 'Card', 'Mobile data plan');
  pushExp(currentMonth, clampDay(3), 'cat_food', 198, 'Card', 'FairPrice — produce, eggs, oats & salmon', 'grocery');
  pushExp(currentMonth, clampDay(5), 'cat_home_misc', 112, 'Card', 'Dishwasher pods, kitchen towels & floor cleaner');
  pushExp(currentMonth, clampDay(6), 'cat_transport', 96, 'Digital Wallet', 'SimplyGo MRT & bus transit');
  pushExp(currentMonth, clampDay(8), 'cat_food', 154, 'Digital Wallet', 'Weekday hawker lunches & kopi');
  pushExp(currentMonth, clampDay(10), 'cat_home_misc', 138, 'Card', 'Water filter cartridge & cotton pillowcases');
  pushExp(currentMonth, clampDay(12), 'cat_food', 218, 'Card', 'Weekly grocery restock & spices', 'grocery');
  pushExp(currentMonth, clampDay(14), 'cat_shopping', 185, 'Card', 'Ergonomic laptop stand for home desk');
  pushExp(currentMonth, clampDay(15), 'cat_entertainment', 124, 'Card', 'Weekend jazz supper & cinema night');
  pushExp(currentMonth, clampDay(17), 'cat_transport', 64, 'Digital Wallet', 'Grab rides during thunderstorm');
  pushExp(currentMonth, clampDay(19), 'cat_food', 168, 'Card', 'Friday dinner & Tiong Bahru Bakery sourdough');
  pushExp(currentMonth, clampDay(20), 'cat_home_misc', 58, 'Cash', 'Hardware store — hooks, tape & AA batteries');

  const wishlist = [
    {
      id: 'wish_1',
      userId,
      name: 'Breville Bambino Espresso Machine',
      estimatedPrice: 549,
      priority: 'medium',
      status: 'pending',
      targetCategoryId: 'cat_home_misc',
      url: 'https://www.breville.com',
      notes: 'Saves ~S$120/mo on daily cafe lattes — wait for seasonal promo.',
      linkedExpenseId: null,
      purchasedAt: null,
      createdAt: `${currentMonth}-02T09:00:00.000Z`,
      updatedAt: `${currentMonth}-02T09:00:00.000Z`,
    },
    {
      id: 'wish_2',
      userId,
      name: 'Carry-On Hardshell Suitcase (40L)',
      estimatedPrice: 280,
      priority: 'high',
      status: 'pending',
      targetCategoryId: 'cat_shopping',
      url: '',
      notes: 'Needed before next quarterly flight back home.',
      linkedExpenseId: null,
      purchasedAt: null,
      createdAt: `${currentMonth}-05T14:20:00.000Z`,
      updatedAt: `${currentMonth}-05T14:20:00.000Z`,
    },
    {
      id: 'wish_3',
      userId,
      name: 'Noise-Cancelling Headphones',
      estimatedPrice: 449,
      priority: 'low',
      status: 'pending',
      targetCategoryId: 'cat_shopping',
      url: '',
      notes: 'Great for long-haul flights and deep focus sessions.',
      linkedExpenseId: null,
      purchasedAt: null,
      createdAt: `${prevMonth}-18T11:30:00.000Z`,
      updatedAt: `${prevMonth}-18T11:30:00.000Z`,
    },
    {
      id: 'wish_4',
      userId,
      name: 'Cast Iron Dutch Oven (24cm)',
      estimatedPrice: 145,
      priority: 'medium',
      status: 'pending',
      targetCategoryId: 'cat_home_misc',
      url: '',
      notes: 'Batch cooking stews and curries for weekday meal prep.',
      linkedExpenseId: null,
      purchasedAt: null,
      createdAt: `${currentMonth}-09T18:00:00.000Z`,
      updatedAt: `${currentMonth}-09T18:00:00.000Z`,
    },
    {
      id: 'wish_5',
      userId,
      name: 'Aluminum Laptop Stand',
      estimatedPrice: 185,
      priority: 'high',
      status: 'bought',
      targetCategoryId: 'cat_shopping',
      url: '',
      notes: 'Purchased and logged into Shopping.',
      linkedExpenseId: 'exp_seed_89',
      purchasedAt: `${currentMonth}-14T10:15:00.000Z`,
      createdAt: `${prevMonth}-25T08:00:00.000Z`,
      updatedAt: `${currentMonth}-14T10:15:00.000Z`,
    },
  ];

  const groceries = [
    { id: 'groc_1', userId, name: 'Baby spinach & avocados', quantity: '2 packs', aisle: 'Produce', checked: true, createdAt: `${currentMonth}-18T08:00:00.000Z`, updatedAt: `${currentMonth}-18T08:00:00.000Z` },
    { id: 'groc_2', userId, name: 'Cherry tomatoes & coriander', quantity: '1 punnet', aisle: 'Produce', checked: false, createdAt: `${currentMonth}-18T08:02:00.000Z`, updatedAt: `${currentMonth}-18T08:02:00.000Z` },
    { id: 'groc_3', userId, name: 'Free-range eggs', quantity: '12 pcs', aisle: 'Dairy & Eggs', checked: true, createdAt: `${currentMonth}-18T08:03:00.000Z`, updatedAt: `${currentMonth}-18T08:03:00.000Z` },
    { id: 'groc_4', userId, name: 'Greek yogurt (unsweetened)', quantity: '500g tub', aisle: 'Dairy & Eggs', checked: false, createdAt: `${currentMonth}-18T08:05:00.000Z`, updatedAt: `${currentMonth}-18T08:05:00.000Z` },
    { id: 'groc_5', userId, name: 'Atlantic salmon fillets', quantity: '400g', aisle: 'Meat & Protein', checked: false, createdAt: `${currentMonth}-18T08:06:00.000Z`, updatedAt: `${currentMonth}-18T08:06:00.000Z` },
    { id: 'groc_6', userId, name: 'Chicken breast', quantity: '1 kg', aisle: 'Meat & Protein', checked: true, createdAt: `${currentMonth}-18T08:07:00.000Z`, updatedAt: `${currentMonth}-18T08:07:00.000Z` },
    { id: 'groc_7', userId, name: 'Basmati rice & extra-virgin olive oil', quantity: '1 bag + 500ml', aisle: 'Pantry', checked: false, createdAt: `${currentMonth}-18T08:08:00.000Z`, updatedAt: `${currentMonth}-18T08:08:00.000Z` },
    { id: 'groc_8', userId, name: 'Wholegrain sourdough loaf', quantity: '1 loaf', aisle: 'Bakery', checked: false, createdAt: `${currentMonth}-18T08:09:00.000Z`, updatedAt: `${currentMonth}-18T08:09:00.000Z` },
    { id: 'groc_9', userId, name: 'Oat milk (barista blend)', quantity: '2 cartons', aisle: 'Beverages', checked: false, createdAt: `${currentMonth}-18T08:10:00.000Z`, updatedAt: `${currentMonth}-18T08:10:00.000Z` },
  ];

  const prevParts = parseMonthKey(prevMonth);
  const draft = profile.allocatorDraft;
  const utilitiesSum = Object.values(draft.utilitiesBreakdown).reduce((a, b) => a + b, 0);
  const pfEmployee = (draft.monthlySalary * draft.pfEmployeePct) / 100;
  const pfEmployer = (draft.monthlySalary * draft.pfEmployerPct) / 100;

  const taxSummary = calculateIncomeTax({
    monthlySalary: draft.monthlySalary,
    countryCode: draft.countryCode,
    arrivalDate: draft.arrivalDate,
    visaType: draft.visaType,
    annualPfEmployee: pfEmployee * 12,
  });

  const plan = computeAllocationPlan({
    monthlySalary: draft.monthlySalary,
    baseBalance: 19800,
    taxSummary,
    outflows: {
      utilities: utilitiesSum,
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

  const allocations = [
    {
      id: 'alloc_seed_1',
      userId,
      month: prevParts.month,
      year: prevParts.year,
      currency: profile.currency,
      framework: plan.framework,
      monthlySalary: draft.monthlySalary,
      baseBalance: 19800,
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
        utilities: utilitiesSum,
        utilitiesBreakdown: draft.utilitiesBreakdown,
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
      buckets: plan.buckets,
      createdAt: `${prevMonth}-28T16:30:00.000Z`,
    },
  ];

  return { profile, categories, expenses, wishlist, groceries, allocations };
}
