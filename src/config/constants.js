/**
 * Core Domain Constants — Warm Editorial Palette (Zero Blue Accents)
 */

export const CURRENCIES = [
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', locale: 'en-MY' },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', locale: 'en-AE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', locale: 'en-CA' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP' },
  { code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', locale: 'en-PK' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
];

export const PAYMENT_METHODS = [
  'Card',
  'Bank Transfer',
  'Digital Wallet',
  'Cash',
  'Auto-Debit',
];

export const GROCERY_AISLES = [
  'Produce',
  'Dairy & Eggs',
  'Meat & Protein',
  'Pantry',
  'Bakery',
  'Beverages',
  'Frozen',
  'Household',
];

export const CATEGORY_COLOR_SWATCHES = [
  { name: 'Forest Emerald', hex: '#1D6B52' },
  { name: 'Terracotta', hex: '#C25438' },
  { name: 'Warm Ochre', hex: '#C27D24' },
  { name: 'Sage Olive', hex: '#5F774B' },
  { name: 'Warm Chestnut', hex: '#8E5C3E' },
  { name: 'Fig Plum', hex: '#7C4B63' },
  { name: 'Pine Moss', hex: '#2D7563' },
  { name: 'Burnt Sienna', hex: '#A94B3A' },
  { name: 'Antique Gold', hex: '#9E7B2F' },
  { name: 'Warm Stone', hex: '#7D7367' },
];

export const CATEGORY_ICONS = [
  { key: 'utensils', label: 'Food & Dining' },
  { key: 'home', label: 'Home & Supplies' },
  { key: 'key', label: 'Rent & Housing' },
  { key: 'zap', label: 'Utilities' },
  { key: 'car', label: 'Transport' },
  { key: 'send', label: 'Remittance' },
  { key: 'bag', label: 'Shopping' },
  { key: 'spark', label: 'Entertainment' },
  { key: 'heart', label: 'Health & Fitness' },
  { key: 'book', label: 'Learning' },
  { key: 'plane', label: 'Travel' },
  { key: 'coffee', label: 'Cafe & Treats' },
  { key: 'gift', label: 'Gifts' },
  { key: 'briefcase', label: 'Work & Tools' },
  { key: 'shield', label: 'Insurance' },
  { key: 'leaf', label: 'Wellness' },
  { key: 'tag', label: 'General' },
  { key: 'wallet', label: 'Fees & Misc' },
];

/**
 * Default categories seeded for every new user.
 * Explicitly separates `Food` and `Home Misc`.
 */
export const DEFAULT_CATEGORIES = [
  {
    id: 'cat_food',
    slug: 'cat_food',
    name: 'Food',
    type: 'expense',
    color: '#1D6B52',
    icon: 'utensils',
    isDefault: true,
    monthlyLimit: 900,
  },
  {
    id: 'cat_home_misc',
    slug: 'cat_home_misc',
    name: 'Home Misc',
    type: 'expense',
    color: '#C27D24',
    icon: 'home',
    isDefault: true,
    monthlyLimit: 350,
  },
  {
    id: 'cat_rent',
    slug: 'cat_rent',
    name: 'Rent',
    type: 'expense',
    color: '#7D7367',
    icon: 'key',
    isDefault: true,
    monthlyLimit: 2200,
  },
  {
    id: 'cat_utilities',
    slug: 'cat_utilities',
    name: 'Utilities',
    type: 'expense',
    color: '#5F774B',
    icon: 'zap',
    isDefault: true,
    monthlyLimit: 280,
  },
  {
    id: 'cat_transport',
    slug: 'cat_transport',
    name: 'Transport',
    type: 'expense',
    color: '#8E5C3E',
    icon: 'car',
    isDefault: true,
    monthlyLimit: 220,
  },
  {
    id: 'cat_remittance',
    slug: 'cat_remittance',
    name: 'Remittance',
    type: 'expense',
    color: '#C25438',
    icon: 'send',
    isDefault: true,
    monthlyLimit: 1200,
  },
  {
    id: 'cat_shopping',
    slug: 'cat_shopping',
    name: 'Shopping',
    type: 'expense',
    color: '#7C4B63',
    icon: 'bag',
    isDefault: true,
    monthlyLimit: 400,
  },
  {
    id: 'cat_entertainment',
    slug: 'cat_entertainment',
    name: 'Entertainment',
    type: 'expense',
    color: '#9E7B2F',
    icon: 'spark',
    isDefault: true,
    monthlyLimit: 300,
  },
];

export const VISA_TYPES = [
  'Employment Pass / Work Visa',
  'Highly Skilled Migrant',
  'Permanent Resident',
  'Citizen',
  'Digital Nomad / Remote Visa',
  'Investor / Golden Visa',
  'Student / Dependant',
];

/**
 * Categorized Goal Types (for Short-Term & Long-Term Goals)
 */
export const GOAL_CATEGORIES = [
  {
    id: 'must-have',
    label: 'Must-Have / Need',
    shortLabel: 'Must-Have',
    badgeClass: 'badge-emerald',
    color: '#1D6B52',
    tip: 'Non-negotiable safety or essential goals like an emergency fund, visa renewal, medical buffer, or relocation costs.',
  },
  {
    id: 'milestone',
    label: 'Life Milestone',
    shortLabel: 'Milestone',
    badgeClass: 'badge-amber',
    color: '#C27D24',
    tip: 'Major personal or family milestones like marriage/wedding, home downpayment, education, or supporting parents.',
  },
  {
    id: 'wealth',
    label: 'Wealth & Freedom',
    shortLabel: 'Wealth',
    badgeClass: 'badge-neutral',
    color: '#5F774B',
    tip: 'Long-term compounding assets like global index funds, retirement/FIRE corpus, or starting a business.',
  },
  {
    id: 'want',
    label: 'Want / Lifestyle',
    shortLabel: 'Want',
    badgeClass: 'badge-terracotta',
    color: '#C25438',
    tip: 'Joyful optional goals like a holiday trip, laptop upgrade, car, or hobby gear—funded guilt-free once needs are covered.',
  },
];

export const GOAL_PRESETS = [
  { name: 'Emergency Fund (6 Months)', horizon: 'short', category: 'must-have', targetAmount: 18000, months: 12 },
  { name: 'Marriage / Wedding Fund', horizon: 'long', category: 'milestone', targetAmount: 30000, months: 30 },
  { name: 'Home / Property Downpayment', horizon: 'long', category: 'milestone', targetAmount: 60000, months: 48 },
  { name: 'Visa / Relocation Buffer', horizon: 'short', category: 'must-have', targetAmount: 3000, months: 6 },
  { name: 'Global Index Funds (ETFs)', horizon: 'long', category: 'wealth', targetAmount: 50000, months: 48 },
  { name: 'Flight Home / Vacation', horizon: 'short', category: 'want', targetAmount: 2500, months: 8 },
  { name: 'New Laptop / Phone', horizon: 'short', category: 'want', targetAmount: 2200, months: 6 },
  { name: 'Parents & Family Trust', horizon: 'long', category: 'milestone', targetAmount: 20000, months: 36 },
];

export const BANK_ACCOUNT_TYPES = [
  { id: 'checking', label: 'Daily Bank / Checking', liquid: true, color: '#1D6B52', tip: 'Day-to-day salary account used for rent, bills, and card payments.' },
  { id: 'savings', label: 'High-Yield / Emergency Savings', liquid: true, color: '#C27D24', tip: 'Liquid cash reserve earning interest for emergencies and short-term goals.' },
  { id: 'investment', label: 'Investments / Brokerage', liquid: false, color: '#5F774B', tip: 'ETFs, stocks, bonds, or robo-advisors growing long-term wealth.' },
  { id: 'locked', label: 'Locked PF / CPF / Pension', liquid: false, color: '#7D7367', tip: 'Employer-matched retirement or statutory fund locked for the long term.' },
];

/**
 * Proven Money Management Frameworks + Custom Strategy Builder
 * Every preset also carries default surplus-split weights so users can click
 * "Tweak Sliders" to adjust any framework to fit their life!
 */
export const ALLOCATION_FRAMEWORKS = [
  {
    id: 'baby-steps',
    name: "Dave Ramsey's Baby Steps",
    badge: 'Safety First',
    tagline: 'Zero-based plan: build a rock-solid emergency fund first, then invest 15%+ consistently.',
    beginnerTip: 'Great if you are new to budgeting or still building your emergency savings. Every dollar gets a clear job.',
    defaultWeights: { shortTermPct: 55, longTermPct: 30, funPct: 15, prioritizeEmergency: true },
  },
  {
    id: '50-30-20',
    name: '50 / 30 / 20 Balanced Rule',
    badge: 'Most Popular',
    tagline: 'Elizabeth Warren’s classic rule: ~50% Needs, ~30% Guilt-Free Wants, ~20% Savings & Investing.',
    beginnerTip: 'Simple and forgiving—keeps plenty of room for dining out and lifestyle while saving 20% automatically.',
    defaultWeights: { shortTermPct: 25, longTermPct: 35, funPct: 40, prioritizeEmergency: false },
  },
  {
    id: 'pay-yourself-first',
    name: 'Pay Yourself First (80 / 20)',
    badge: 'Low Effort',
    tagline: 'Auto-transfer savings & investing on payday first, then spend the rest freely without guilt.',
    beginnerTip: 'Best if you hate tracking every coffee: lock in your savings rate upfront and relax about the rest.',
    defaultWeights: { shortTermPct: 30, longTermPct: 40, funPct: 30, prioritizeEmergency: false },
  },
  {
    id: 'conscious-spending',
    name: 'Conscious Spending Plan',
    badge: 'Ramit Sethi',
    tagline: 'Cover fixed costs, invest 10%+, save for big goals (5–10%), and enjoy generous guilt-free spending.',
    beginnerTip: 'Encourages spending joyfully on things you truly love (travel, food) while cutting things you do not care about.',
    defaultWeights: { shortTermPct: 25, longTermPct: 30, funPct: 45, prioritizeEmergency: false },
  },
  {
    id: 'six-jars',
    name: '6-Jar Wealth Method',
    badge: 'T. Harv Eker',
    tagline: 'Structured jars balancing Necessities, Investing, Goal Savings, Play/Fun, and Giving/Remittance.',
    beginnerTip: 'Ideal if you like clear mental buckets so Play money never steals from Long-Term Freedom or Giving.',
    defaultWeights: { shortTermPct: 35, longTermPct: 35, funPct: 30, prioritizeEmergency: false },
  },
  {
    id: 'aggressive',
    name: 'Aggressive Expat Saver (FIRE)',
    badge: 'Max Growth',
    tagline: 'Caps lifestyle fun at ~10% of surplus to accelerate investing and early financial independence.',
    beginnerTip: 'Popular with expats on high-saving years who want to reach property, marriage, or independence goals fast.',
    defaultWeights: { shortTermPct: 30, longTermPct: 60, funPct: 10, prioritizeEmergency: true },
  },
  {
    id: 'custom',
    name: 'Custom Strategy (Your Rules)',
    badge: 'Tailored',
    tagline: 'Design your own percentage split across Short-Term Goals, Long-Term Investing, and Guilt-Free Fun.',
    beginnerTip: 'Move the three sliders below to match your exact life stage—or start from any strategy and tweak it.',
    defaultWeights: { shortTermPct: 35, longTermPct: 40, funPct: 25, prioritizeEmergency: true },
  },
];
