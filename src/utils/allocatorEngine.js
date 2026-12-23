import { ALLOCATION_FRAMEWORKS } from '../config/constants.js';

/**
 * Smart Salary Allocator & Bucket Recommendation Engine
 *
 * Supports 6 proven personal finance strategies + full Custom / Adjustable slider overrides:
 *  - 'baby-steps'         : Dave Ramsey's Baby Steps / Zero-Based
 *  - '50-30-20'           : Elizabeth Warren's 50/30/20 Balanced Rule
 *  - 'pay-yourself-first' : Automated 80/20 Pay Yourself First
 *  - 'conscious-spending' : Ramit Sethi's Conscious Spending Plan
 *  - 'six-jars'           : T. Harv Eker's 6-Jar Wealth Method
 *  - 'aggressive'         : Aggressive Expat Saver (FIRE)
 *  - 'custom'             : Fully User-Defined Percentage Split
 */

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function getFrameworkMeta(id) {
  return ALLOCATION_FRAMEWORKS.find((f) => f.id === id) || ALLOCATION_FRAMEWORKS[0];
}

export function computeAllocationPlan({
  monthlySalary = 0,
  baseBalance = 0,
  taxSummary,
  outflows = {},
  goals = {},
  framework = 'baby-steps',
  customWeights = null,
}) {
  const gross = Math.max(0, Number(monthlySalary) || 0);
  const cashOnHand = Math.max(0, Number(baseBalance) || 0);
  const monthlyTax = Math.max(0, Number(taxSummary?.monthlyTax) || 0);
  const takeHomeAfterTax = Math.max(0, gross - monthlyTax);

  const utilities = Math.max(0, Number(outflows.utilities) || 0);
  const rent = Math.max(0, Number(outflows.rent) || 0);
  const food = Math.max(0, Number(outflows.food) || 0);
  const homeMisc = Math.max(0, Number(outflows.homeMisc) || 0);
  const remittance = Math.max(0, Number(outflows.remittance) || 0);

  const pfEmployee = Math.max(0, Number(outflows.pfEmployee) || 0);
  const pfEmployer = Math.max(0, Number(outflows.pfEmployer) || 0);
  const lockedProvidentFund = round2(pfEmployee + pfEmployer);

  const coreNeeds = round2(utilities + rent + food + homeMisc);
  const netSpendableAfterTaxAndPf = Math.max(0, round2(takeHomeAfterTax - pfEmployee));
  const committedOutflows = round2(coreNeeds + remittance);
  const rawSurplus = round2(netSpendableAfterTaxAndPf - committedOutflows);
  const isDeficit = gross > 0 && rawSurplus < 0;
  const deficitAmount = isDeficit ? Math.abs(rawSurplus) : 0;
  const surplus = Math.max(0, rawSurplus);

  // Emergency Runway & Gap Analysis
  const emergencyMonthsTarget = Math.min(12, Math.max(1, Number(goals.emergencyMonthsTarget) || 6));
  const emergencyTargetAmount = round2(coreNeeds * emergencyMonthsTarget);
  const currentRunwayMonths = coreNeeds > 0 ? round2(cashOnHand / coreNeeds) : 0;
  const emergencyGap = Math.max(0, round2(emergencyTargetAmount - cashOnHand));
  const starterEmergencyTarget = round2(Math.max(1000, coreNeeds));
  const starterEmergencyGap = Math.max(0, round2(starterEmergencyTarget - cashOnHand));

  // Categorized Goals pressure (Short-Term Must-Haves, Milestones like Marriage, Wants, Long-Term)
  const goalsList = Array.isArray(goals.goalsList) ? goals.goalsList : [];
  const shortGoals = goalsList.filter((g) => g.horizon !== 'long');
  const longGoals = goalsList.filter((g) => g.horizon === 'long');
  const shortTermGoalMonthlyNeed = shortGoals.reduce((sum, g) => {
    const gap = Math.max(0, (Number(g.targetAmount) || 0) - (Number(g.savedAmount) || 0));
    return sum + gap / Math.max(1, Number(g.months) || 6);
  }, 0);
  const longTermGoalMonthlyNeed = longGoals.reduce((sum, g) => {
    const gap = Math.max(0, (Number(g.targetAmount) || 0) - (Number(g.savedAmount) || 0));
    return sum + gap / Math.max(1, Number(g.months) || 24);
  }, 0);

  const fwMeta = getFrameworkMeta(framework);
  const useCustomSliders = framework === 'custom' || Boolean(customWeights?.enabled);

  let shortTermSavings = 0;
  let longTermInvesting = 0;
  let funMoney = 0;
  let frameworkHeadline = '';
  let frameworkStage = '';
  const reasoning = {};

  if (gross <= 0) {
    frameworkStage = 'Step 1 Needed';
    frameworkHeadline = 'Enter your monthly salary in Step 1 to generate your personalized money funnel.';
    reasoning.shortTermSavings = 'Will calculate automatically once your salary is entered.';
    reasoning.longTermInvesting = 'Will calculate automatically once your salary is entered.';
    reasoning.funMoney = 'Will calculate automatically once your salary is entered.';
  } else if (isDeficit || surplus === 0) {
    frameworkHeadline = isDeficit
      ? 'Cashflow Deficit — Monthly Costs Exceed Take-Home'
      : 'Break-Even Budget — Zero Monthly Surplus Left';
    frameworkStage = isDeficit ? 'Rebalance Needed' : 'Zero Margin';
    reasoning.shortTermSavings = isDeficit
      ? `Essentials, tax, PF, and remittance exceed take-home by ${deficitAmount.toFixed(0)}/mo. Reduce fixed costs before funding goals.`
      : 'All disposable pay is absorbed by essentials and remittance.';
    reasoning.longTermInvesting =
      lockedProvidentFund > 0
        ? `Your employer-matched Provident Fund still builds ${lockedProvidentFund.toFixed(0)}/mo automatically.`
        : 'Pause liquid investing until monthly cashflow turns positive.';
    reasoning.funMoney = 'No guilt-free surplus left until essentials are trimmed.';
  } else if (useCustomSliders) {
    // User-customized sliders (either Custom Strategy OR tweaked preset)
    const rawS = Math.max(0, Number(customWeights?.shortTermPct ?? fwMeta.defaultWeights.shortTermPct));
    const rawL = Math.max(0, Number(customWeights?.longTermPct ?? fwMeta.defaultWeights.longTermPct));
    const rawF = Math.max(0, Number(customWeights?.funPct ?? fwMeta.defaultWeights.funPct));
    const sumW = Math.max(1, rawS + rawL + rawF);
    const sPct = rawS / sumW;
    const lPct = rawL / sumW;
    const fPct = rawF / sumW;

    const prioEf = Boolean(customWeights?.prioritizeEmergency) && emergencyGap > 0;
    if (prioEf) {
      // Shift half of long-term weight temporarily into short-term emergency completion
      const boost = lPct * 0.4;
      shortTermSavings = round2(surplus * (sPct + boost));
      longTermInvesting = round2(surplus * (lPct - boost));
      funMoney = round2(Math.max(0, surplus - shortTermSavings - longTermInvesting));
      frameworkStage = `${customWeights?.name || fwMeta.name} (Emergency Boost Active)`;
      frameworkHeadline = `Using your custom ${Math.round(sPct * 100)}/${Math.round(lPct * 100)}/${Math.round(fPct * 100)} split with a temporary boost to finish your ${emergencyMonthsTarget}-month emergency fund faster.`;
    } else {
      shortTermSavings = round2(surplus * sPct);
      longTermInvesting = round2(surplus * lPct);
      funMoney = round2(Math.max(0, surplus - shortTermSavings - longTermInvesting));
      frameworkStage = framework === 'custom' ? (customWeights?.name || 'Custom Strategy') : `${fwMeta.name} (Customized)`;
      frameworkHeadline = `Splitting your post-essential surplus exactly ${Math.round(sPct * 100)}% Short-Term Goals, ${Math.round(lPct * 100)}% Long-Term Wealth, and ${Math.round(fPct * 100)}% Guilt-Free Fun.`;
    }

    reasoning.shortTermSavings = `Custom ${Math.round((shortTermSavings / surplus) * 100)}% share funding your emergency buffer & short-term needs/milestones.`;
    reasoning.longTermInvesting = `Custom ${Math.round((longTermInvesting / surplus) * 100)}% share compounding long-term wealth & milestones (like property or marriage).`;
    reasoning.funMoney = `Custom ${Math.round((funMoney / surplus) * 100)}% guilt-free enjoyment budget.`;
  } else if (framework === 'baby-steps') {
    if (starterEmergencyGap > 0) {
      frameworkStage = 'Baby Step 1 — Starter Safety Net';
      frameworkHeadline = 'Focus almost all surplus on building your first 1-month emergency buffer right away.';
      funMoney = round2(surplus * 0.12);
      shortTermSavings = round2(surplus - funMoney);
      longTermInvesting = 0;
      reasoning.shortTermSavings = `Your bank balance covers ${currentRunwayMonths.toFixed(1)} months. Putting 88% of surplus here secures your starter buffer fast.`;
      reasoning.longTermInvesting = 'Paused briefly during Baby Step 1 (your employer-matched PF continues automatically).';
      reasoning.funMoney = 'Lean 12% sanity allowance while building your first emergency cushion.';
    } else if (emergencyGap > 0) {
      frameworkStage = `Baby Step 3 — Full ${emergencyMonthsTarget}-Month Emergency Fund`;
      frameworkHeadline = `Build your full ${emergencyMonthsTarget}-month safety net while steadily starting long-term investing.`;
      funMoney = round2(Math.min(surplus * 0.18, takeHomeAfterTax * 0.12));
      const rem = round2(surplus - funMoney);
      shortTermSavings = round2(rem * 0.65);
      longTermInvesting = round2(rem - shortTermSavings);
      const monthsToEf = shortTermSavings > 0 ? Math.ceil(emergencyGap / shortTermSavings) : 0;
      reasoning.shortTermSavings = `Closes your ${emergencyMonthsTarget}-month emergency gap (~${monthsToEf} mo) alongside short-term must-haves.`;
      reasoning.longTermInvesting = 'Keeps compounding active for long-term wealth & milestones alongside locked PF.';
      reasoning.funMoney = 'Tight zero-based fun allowance so every extra dollar strengthens security.';
    } else {
      frameworkStage = 'Baby Step 4+ — Wealth Building';
      frameworkHeadline = 'Your emergency fund is complete! Direct 15%+ of gross income into long-term wealth & life milestones.';
      const target15 = round2(Math.max(0, gross * 0.15 - pfEmployee));
      const shortCap = round2(Math.min(surplus * 0.3, Math.max(shortTermGoalMonthlyNeed, surplus * 0.15)));
      longTermInvesting = round2(Math.min(surplus - shortCap, Math.max(target15, (surplus - shortCap) * 0.62)));
      shortTermSavings = shortCap;
      funMoney = round2(Math.max(0, surplus - longTermInvesting - shortTermSavings));
      reasoning.shortTermSavings = 'Dedicated sinking fund for near-term needs, flights home, and wants.';
      reasoning.longTermInvesting = 'Hits the 15%+ Baby Step 4 wealth target for long-term investments & major milestones.';
      reasoning.funMoney = 'Zero-based guilt-free money—enjoy knowing your future is funded.';
    }
  } else if (framework === '50-30-20') {
    const needsRatio = takeHomeAfterTax > 0 ? ((coreNeeds + remittance) / takeHomeAfterTax) * 100 : 0;
    frameworkStage = needsRatio <= 55 ? '50/30/20 — Healthy Balance' : '50/30/20 — Adapted for Fixed Costs';
    frameworkHeadline =
      needsRatio <= 55
        ? 'Your essentials sit comfortably near 50% of take-home, leaving a healthy 20%+ for goals and ~30% for living.'
        : `Essentials + remittance take ${needsRatio.toFixed(0)}% of take-home—protecting a 20%+ savings floor while keeping balanced fun money.`;
    const savingsPool = round2(Math.min(surplus, Math.max(takeHomeAfterTax * 0.22, surplus * 0.55)));
    funMoney = round2(Math.max(0, surplus - savingsPool));
    const sRatio = emergencyGap > 0 ? 0.55 : shortTermGoalMonthlyNeed > longTermGoalMonthlyNeed ? 0.45 : 0.3;
    shortTermSavings = round2(savingsPool * sRatio);
    longTermInvesting = round2(savingsPool - shortTermSavings);
    reasoning.shortTermSavings = 'Funds emergency top-ups and short-term goals inside your 20%+ savings lane.';
    reasoning.longTermInvesting = 'Grows long-term investments and major milestones steadily every month.';
    reasoning.funMoney = 'Your generous Wants bucket for dining out, hobbies, and spontaneous treats.';
  } else if (framework === 'pay-yourself-first') {
    frameworkStage = 'Pay Yourself First (80/20 Automated)';
    frameworkHeadline = 'Auto-transfer your 25% wealth slice on payday first—spend the rest freely without micro-budgeting.';
    const autoSaveTarget = round2(Math.min(surplus * 0.72, Math.max(takeHomeAfterTax * 0.25, surplus * 0.65)));
    const sRatio = emergencyGap > 0 ? 0.5 : 0.35;
    shortTermSavings = round2(autoSaveTarget * sRatio);
    longTermInvesting = round2(autoSaveTarget - shortTermSavings);
    funMoney = round2(Math.max(0, surplus - autoSaveTarget));
    reasoning.shortTermSavings = 'Auto-transferred on payday to keep your cash safety net & short-term goals full.';
    reasoning.longTermInvesting = 'Auto-invested first before discretionary spending even begins.';
    reasoning.funMoney = 'Everything left over after paying yourself first—zero guilt, zero micromanaging.';
  } else if (framework === 'conscious-spending') {
    frameworkStage = 'Conscious Spending Plan (Ramit Sethi)';
    frameworkHeadline = 'Automate 10%+ into investments and 5–10% into goal savings, then spend boldly on what you love.';
    const investSlice = round2(Math.min(surplus * 0.45, Math.max(takeHomeAfterTax * 0.12, surplus * 0.32)));
    const saveSlice = round2(Math.min(surplus - investSlice, Math.max(takeHomeAfterTax * 0.1, surplus * 0.25)));
    shortTermSavings = saveSlice;
    longTermInvesting = investSlice;
    funMoney = round2(Math.max(0, surplus - investSlice - saveSlice));
    reasoning.shortTermSavings = 'Dedicated 5–10%+ savings for weddings, travel, gifts, and short-term milestones.';
    reasoning.longTermInvesting = 'Steady 10%+ automated investing into low-cost index funds.';
    reasoning.funMoney = 'Generous guilt-free lane—spend lavishly on what brings joy without stressing.';
  } else if (framework === 'six-jars') {
    frameworkStage = '6-Jar Wealth Method (T. Harv Eker)';
    frameworkHeadline = 'Balances Financial Freedom, Long-Term Goal Savings, Play money, and Giving/Remittance cleanly.';
    shortTermSavings = round2(surplus * 0.35);
    longTermInvesting = round2(surplus * 0.35);
    funMoney = round2(Math.max(0, surplus - shortTermSavings - longTermInvesting));
    reasoning.shortTermSavings = 'Long-Term Savings for Spending + Education jar (emergencies, milestones, upskilling).';
    reasoning.longTermInvesting = 'Financial Freedom jar—capital that stays invested to generate future passive income.';
    reasoning.funMoney = 'Play jar—meant to be enjoyed every month to nurture a healthy money mindset.';
  } else {
    // Aggressive Expat Saver (FIRE)
    frameworkStage = 'Aggressive Expat Saver (FIRE)';
    frameworkHeadline = 'Keeps fun lean (~10% of surplus) to maximize wealth building during high-saving years.';
    funMoney = round2(Math.min(surplus * 0.12, takeHomeAfterTax * 0.08));
    const pool = round2(Math.max(0, surplus - funMoney));
    const sRatio = emergencyGap > 0 ? 0.5 : 0.25;
    shortTermSavings = round2(pool * sRatio);
    longTermInvesting = round2(pool - shortTermSavings);
    reasoning.shortTermSavings = emergencyGap > 0
      ? `Finishes your ${emergencyMonthsTarget}-month cash reserve quickly before shifting 75%+ into equities.`
      : 'Lean short-term sinking fund so maximum capital stays compounding.';
    reasoning.longTermInvesting = 'Maximum wealth velocity toward financial independence, property, or major milestones.';
    reasoning.funMoney = 'Disciplined ~10% lifestyle cap so income growth translates directly into net worth.';
  }

  const unallocated = round2(
    Math.max(
      0,
      gross - monthlyTax - pfEmployee - coreNeeds - remittance - shortTermSavings - longTermInvesting - funMoney
    )
  );

  const totalMonthlyWealthAdded = round2(shortTermSavings + longTermInvesting + lockedProvidentFund);
  const savingsRateOfGross = gross > 0 ? (totalMonthlyWealthAdded / (gross + pfEmployer)) * 100 : 0;

  const bucketList = [
    {
      id: 'needs',
      label: 'Monthly Essentials',
      amount: coreNeeds,
      color: '#1D6B52',
      pctOfGross: gross > 0 ? (coreNeeds / gross) * 100 : 0,
      subtitle: 'Rent, Utilities, Food & Home Misc',
      tip: 'Your core monthly living bills needed to run your household comfortably.',
      reason: `Covers all essential living expenses (${formatRatio(coreNeeds, takeHomeAfterTax)} of take-home pay).`,
    },
    {
      id: 'taxReserve',
      label: 'Income Tax Reserve',
      amount: round2(monthlyTax),
      color: '#7D7367',
      pctOfGross: gross > 0 ? (monthlyTax / gross) * 100 : 0,
      subtitle: taxSummary?.statusLabel || 'Income Tax Estimate',
      tip: 'Estimated monthly income tax based on your country and 183-day residency status. Set aside monthly if your employer does not withhold tax.',
      reason: `Estimated ${Number(taxSummary?.effectiveRate || 0).toFixed(1)}% effective tax rate in ${taxSummary?.country?.name || 'your country'}.`,
    },
    {
      id: 'remittance',
      label: 'Family Remittance',
      amount: remittance,
      color: '#C25438',
      pctOfGross: gross > 0 ? (remittance / gross) * 100 : 0,
      subtitle: 'Money Sent Back Home',
      tip: 'Protected recurring support sent to family back home, budgeted ahead of lifestyle wants.',
      reason:
        remittance > 0
          ? `Protected recurring transfer (${formatRatio(remittance, takeHomeAfterTax)} of take-home).`
          : 'No monthly remittance configured.',
    },
    {
      id: 'shortTermSavings',
      label: 'Short-Term Goals & Safety',
      amount: shortTermSavings,
      color: '#C27D24',
      pctOfGross: gross > 0 ? (shortTermSavings / gross) * 100 : 0,
      subtitle: `Emergency (${emergencyMonthsTarget}m) & Near Goals`,
      tip: 'Liquid savings kept safe in a high-yield bank account for emergencies, must-haves, and goals under 2 years.',
      reason: reasoning.shortTermSavings,
    },
    {
      id: 'longTermInvesting',
      label: 'Long-Term Wealth & Milestones',
      amount: longTermInvesting,
      color: '#5F774B',
      pctOfGross: gross > 0 ? (longTermInvesting / gross) * 100 : 0,
      subtitle: 'Investing, Property, Marriage & FIRE',
      tip: 'Money working for your 2+ year future—index funds, property downpayment, marriage fund, or early retirement.',
      reason: reasoning.longTermInvesting,
    },
    {
      id: 'funMoney',
      label: 'Guilt-Free Fun Money',
      amount: funMoney,
      color: '#7C4B63',
      pctOfGross: gross > 0 ? (funMoney / gross) * 100 : 0,
      subtitle: 'Dining Out, Shopping & Treats',
      tip: 'Discretionary money you can spend freely on entertainment, shopping, and hobbies without hurting your goals.',
      reason: reasoning.funMoney,
    },
  ];

  return {
    framework,
    frameworkName: useCustomSliders && framework === 'custom' ? (customWeights?.name || 'Custom Strategy') : fwMeta.name,
    frameworkStage,
    frameworkHeadline,
    gross,
    cashOnHand,
    monthlyTax: round2(monthlyTax),
    takeHomeAfterTax: round2(takeHomeAfterTax),
    netSpendableAfterTaxAndPf,
    pfEmployee,
    pfEmployer,
    lockedProvidentFund,
    annualLockedProvidentFund: round2(lockedProvidentFund * 12),
    coreNeeds,
    remittance,
    shortTermSavings,
    longTermInvesting,
    funMoney,
    unallocated,
    isDeficit,
    deficitAmount,
    recommendedMonthlyBudgetGoal: round2(coreNeeds + funMoney + remittance),
    currentRunwayMonths,
    emergencyTargetAmount,
    emergencyGap,
    shortTermGoalMonthlyNeed: round2(shortTermGoalMonthlyNeed),
    longTermGoalMonthlyNeed: round2(longTermGoalMonthlyNeed),
    totalMonthlyWealthAdded,
    savingsRateOfGross: round2(savingsRateOfGross),
    buckets: {
      taxReserve: round2(monthlyTax),
      needs: coreNeeds,
      remittance,
      shortTermSavings,
      longTermInvesting,
      funMoney,
      lockedProvidentFund,
      pfEmployee,
      pfEmployer,
      unallocated,
    },
    bucketList,
  };
}

function formatRatio(part, whole) {
  if (!whole || whole <= 0) return '0%';
  return `${Math.round((part / whole) * 100)}%`;
}
