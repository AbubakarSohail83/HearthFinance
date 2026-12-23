/**
 * Core Domain Constants — Strictly Warm Editorial Palette (Zero Blue Accents)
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
 * Explicitly separates `Food` and `Home Misc` per project brief.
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

export const ALLOCATION_FRAMEWORKS = [
  {
    id: 'baby-steps',
    name: "Dave Ramsey's Baby Steps / Zero-Based",
    tagline: 'Every dollar assigned a job — emergency fortress first, then 15%+ wealth building.',
    highlights: [
      'Builds 3–6 months of core needs in cash before aggressive investing',
      'Targets 15% gross income toward long-term retirement & wealth',
      'Zero-based budgeting ensures zero unallocated idle drift',
    ],
  },
  {
    id: '50-30-20',
    name: '50 / 30 / 20 Expat Balanced',
    tagline: 'Balanced split across Essentials (50%), Guilt-Free Living (30%), and Future Wealth (20%+).',
    highlights: [
      'Benchmarks core needs & remittance against net take-home',
      'Preserves generous guilt-free spending without sacrificing savings',
      'Automatically funnels surplus above 20% into short & long-term goals',
    ],
  },
  {
    id: 'aggressive',
    name: 'Aggressive Expat Saver',
    tagline: 'High-velocity savings & investing (35%–50%+ savings rate) for rapid independence.',
    highlights: [
      'Caps guilt-free fun spending at 10% of post-essential surplus',
      'Accelerates emergency fund completion and global index investing',
      'Ideal for high-earning expat stints with defined multi-year wealth targets',
    ],
  },
];

export const LONG_TERM_GOAL_OPTIONS = [
  { id: 'index-funds', label: 'Global Index Funds / ETFs', description: 'Diversified low-cost equity portfolio' },
  { id: 'property', label: 'Property Downpayment', description: 'Home purchase at home or abroad' },
  { id: 'retirement', label: 'Early Retirement / FIRE', description: 'Financial independence corpus' },
  { id: 'business', label: 'Business / Venture Reserve', description: 'Capital for future venture or side business' },
  { id: 'education', label: 'Family & Education Trust', description: 'Long-horizon family milestones' },
];
