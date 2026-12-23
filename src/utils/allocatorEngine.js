/**
 * Smart Salary Allocator & Bucket Recommendation Engine
 *
 * Supports:
 *  - 'baby-steps' : Dave Ramsey's Baby Steps + Zero-Based Budgeting
 *  - '50-30-20'   : Expat-Adapted 50/30/20 Balanced Rule
 *  - 'aggressive' : Aggressive Expat Saver (high investing velocity)
 */

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function computeAllocationPlan({
  monthlySalary = 9000,
  baseBalance = 18000,
  taxSummary,
  outflows = {},
  goals = {},
  framework = 'baby-steps',
}) {
  const gross = Math.max(0, Number(monthlySalary) || 0);
  const cashOnHand = Math.max(0, Number(baseBalance) || 0);
  const monthlyTax = Math.max(0, Number(taxSummary?.monthlyTax) || 0);
  const takeHomeAfterTax = Math.max(0, gross - monthlyTax);

  // Core Fixed & Recurring Outflows
  const utilities = Math.max(0, Number(outflows.utilities) || 0);
  const rent = Math.max(0, Number(outflows.rent) || 0);
  const food = Math.max(0, Number(outflows.food) || 0);
  const homeMisc = Math.max(0, Number(outflows.homeMisc) || 0);
  const remittance = Math.max(0, Number(outflows.remittance) || 0);

  // Provident Fund / Pension (Employee deducted from take-home; Employer matched externally)
  const pfEmployee = Math.max(0, Number(outflows.pfEmployee) || 0);
  const pfEmployer = Math.max(0, Number(outflows.pfEmployer) || 0);
  const lockedProvidentFund = round2(pfEmployee + pfEmployer);

  const coreNeeds = round2(utilities + rent + food + homeMisc);
  const netSpendableAfterTaxAndPf = Math.max(0, round2(takeHomeAfterTax - pfEmployee));
  const committedOutflows = round2(coreNeeds + remittance);
  const rawSurplus = round2(netSpendableAfterTaxAndPf - committedOutflows);
  const isDeficit = rawSurplus < 0;
  const deficitAmount = isDeficit ? Math.abs(rawSurplus) : 0;
  const surplus = Math.max(0, rawSurplus);

  // Emergency Fund Runway & Gap Analysis
  const emergencyBaseMonthly = Math.max(coreNeeds, 1);
  const emergencyMonthsTarget = Math.min(12, Math.max(1, Number(goals.emergencyMonthsTarget) || 6));
  const emergencyTargetAmount = round2(coreNeeds * emergencyMonthsTarget);
  const currentRunwayMonths = coreNeeds > 0 ? round2(cashOnHand / emergencyBaseMonthly) : 0;
  const emergencyGap = Math.max(0, round2(emergencyTargetAmount - cashOnHand));

  // Starter Emergency Fund threshold (~1 month core needs for Ramsey Baby Step 1)
  const starterEmergencyTarget = round2(Math.max(1000, coreNeeds));
  const starterEmergencyGap = Math.max(0, round2(starterEmergencyTarget - cashOnHand));

  // Short-Term Custom Goals monthly pressure
  const customShortGoals = Array.isArray(goals.shortTermGoals) ? goals.shortTermGoals : [];
  const shortTermCustomMonthlyNeed = customShortGoals.reduce((sum, g) => {
    const target = Math.max(0, Number(g.targetAmount) || 0);
    const months = Math.max(1, Number(g.months) || 6);
    return sum + target / months;
  }, 0);

  let shortTermSavings = 0;
  let longTermInvesting = 0;
  let funMoney = 0;
  let frameworkHeadline = '';
  let frameworkStage = '';
  const reasoning = {};

  if (isDeficit || surplus === 0) {
    shortTermSavings = 0;
    longTermInvesting = 0;
    funMoney = 0;
    frameworkHeadline = isDeficit
      ? 'Cashflow Deficit Detected — Rebalance Outflows First'
      : 'Break-Even Budget — Zero Monthly Surplus';
    frameworkStage = isDeficit ? 'Action Needed' : 'Zero Margin';
    reasoning.shortTermSavings = isDeficit
      ? `Fixed needs, tax, PF, and remittance exceed salary by ${deficitAmount.toFixed(0)}/mo. Trim flexible expenses before funding new goals.`
      : 'All disposable income is absorbed by core needs and remittance.';
    reasoning.longTermInvesting =
      lockedProvidentFund > 0
        ? `Your Provident Fund still compounds ${lockedProvidentFund.toFixed(0)}/mo automatically, while liquid investing pauses until cashflow turns positive.`
        : 'Pause liquid investing until monthly cashflow returns to surplus.';
    reasoning.funMoney = 'No unallocated fun budget available until core outflows are reduced.';
  } else if (framework === 'baby-steps') {
    // Dave Ramsey Baby Steps + Zero-Based Budgeting
    if (starterEmergencyGap > 0) {
      frameworkStage = 'Baby Step 1 — Starter Emergency Fortress';
      frameworkHeadline = 'Build your initial 1-month emergency buffer immediately before aggressive investing.';
      funMoney = round2(Math.min(surplus * 0.12, surplus));
      shortTermSavings = round2(surplus - funMoney);
      longTermInvesting = 0;
      reasoning.shortTermSavings = `You currently hold ${currentRunwayMonths.toFixed(1)} months of expenses. Directing ${Math.round((shortTermSavings / surplus) * 100)}% of surplus closes your starter buffer quickly.`;
      reasoning.longTermInvesting =
        'Temporarily paused in liquid accounts during Baby Step 1 (your employer-matched Provident Fund continues uninterrupted).';
      reasoning.funMoney = 'Lean 12% sanity allowance while establishing your initial cash fortress.';
    } else if (emergencyGap > 0) {
      frameworkStage = `Baby Step 3 — Full ${emergencyMonthsTarget}-Month Emergency Fund`;
      frameworkHeadline = `Prioritize completing your ${emergencyMonthsTarget}-month expat safety net while starting steady wealth investing.`;
      const desiredFun = round2(Math.min(surplus * 0.18, takeHomeAfterTax * 0.12));
      const remaining = round2(surplus - desiredFun);
      // 65% toward emergency + short-term goals, 35% to keep long-term compounding active
      shortTermSavings = round2(remaining * 0.65);
      longTermInvesting = round2(remaining - shortTermSavings);
      funMoney = desiredFun;
      const monthsToFullEf = shortTermSavings > 0 ? Math.ceil(emergencyGap / shortTermSavings) : 0;
      reasoning.shortTermSavings = `Closes your ${emergencyMonthsTarget}-month emergency gap (~${monthsToFullEf} mo at this pace) alongside near-term goals.`;
      reasoning.longTermInvesting = 'Starts consistent global wealth compounding alongside your locked Provident Fund.';
      reasoning.funMoney = 'Zero-based guilt-free allowance capped tightly so every remaining unit builds resilience.';
    } else {
      frameworkStage = 'Baby Step 4+ — Wealth Building & Abundance';
      frameworkHeadline = 'Emergency fund is fully funded! Channel 15%+ of gross income into long-term wealth.';
      const target15PctGross = round2(Math.max(0, gross * 0.15 - pfEmployee));
      const shortTermCap = round2(Math.min(surplus * 0.30, Math.max(shortTermCustomMonthlyNeed, surplus * 0.15)));
      longTermInvesting = round2(Math.min(surplus - shortTermCap, Math.max(target15PctGross, (surplus - shortTermCap) * 0.62)));
      shortTermSavings = shortTermCap;
      funMoney = round2(Math.max(0, surplus - longTermInvesting - shortTermSavings));
      reasoning.shortTermSavings =
        shortTermCustomMonthlyNeed > 0
          ? 'Funds your upcoming short-term milestones (travel, purchases) without touching your emergency fund.'
          : 'Sinking fund for flights home, visa renewals, and annual lump-sum expenses.';
      reasoning.longTermInvesting =
        'Meets/exceeds the Baby Step 4 benchmark (15% of gross when combined with your Provident Fund) for long-term wealth.';
      reasoning.funMoney = 'Every remaining dollar assigned cleanly — enjoy guilt-free knowing your safety net and investing are funded.';
    }
  } else if (framework === '50-30-20') {
    // 50/30/20 Expat-Adapted Balanced Rule
    const needsShare = takeHomeAfterTax > 0 ? ((coreNeeds + remittance) / takeHomeAfterTax) * 100 : 0;
    frameworkStage = needsShare <= 55 ? 'Balanced Ratio (On Target)' : 'High Fixed-Cost Ratio (Adapted)';
    frameworkHeadline =
      needsShare <= 55
        ? 'Your essentials sit comfortably near the 50% guideline, leaving strong room for both enjoyment and saving.'
        : `Essentials + remittance take ${needsShare.toFixed(0)}% of take-home — balancing savings floor (20% target) with sustainable fun money.`;

    const targetSavingsFloor = round2(takeHomeAfterTax * 0.22);
    const totalSavingsPool = round2(Math.min(surplus, Math.max(targetSavingsFloor, surplus * 0.55)));
    funMoney = round2(Math.max(0, surplus - totalSavingsPool));

    // Split savings pool between Short-Term & Long-Term based on emergency gap
    const shortRatio = emergencyGap > 0 ? 0.6 : shortTermCustomMonthlyNeed > 0 ? 0.4 : 0.25;
    shortTermSavings = round2(totalSavingsPool * shortRatio);
    longTermInvesting = round2(totalSavingsPool - shortTermSavings);

    reasoning.shortTermSavings =
      emergencyGap > 0
        ? `Prioritizes 60% of your savings bucket to top up your ${emergencyMonthsTarget}-month emergency reserve & near-term goals.`
        : 'Dedicated sinking fund for travel, flights, and short-horizon goals.';
    reasoning.longTermInvesting =
      'Compounds your 20%+ future-self allocation in liquid investments alongside your locked Provident Fund.';
    reasoning.funMoney =
      'Your guilt-free lifestyle, dining out, hobbies, and spontaneous spending bucket under the 30% Wants lane.';
  } else {
    // Aggressive Expat Saver
    frameworkStage = 'High-Velocity Wealth Mode';
    frameworkHeadline = 'Minimizes lifestyle creep (10% fun cap) to maximize expat earning years.';
    funMoney = round2(Math.min(surplus * 0.12, takeHomeAfterTax * 0.08));
    const investablePool = round2(Math.max(0, surplus - funMoney));
    const shortRatio = emergencyGap > 0 ? 0.55 : shortTermCustomMonthlyNeed > 0 ? 0.25 : 0.15;
    shortTermSavings = round2(investablePool * shortRatio);
    longTermInvesting = round2(investablePool - shortTermSavings);

    reasoning.shortTermSavings =
      emergencyGap > 0
        ? `Rapidly closes your ${emergencyMonthsTarget}-month emergency runway before shifting 85%+ into equity investments.`
        : 'Lean liquid buffer for visa/travel needs while keeping capital invested.';
    reasoning.longTermInvesting =
      'Maximizes long-term compounding rate during peak expat savings years (in addition to locked Provident Fund match).';
    reasoning.funMoney = 'Disciplined 8–12% guilt-free cap so lifestyle inflation never erodes your savings velocity.';
  }

  // Exact reconciliation so allocated buckets sum cleanly to gross
  const unallocated = round2(
    Math.max(
      0,
      gross - monthlyTax - pfEmployee - coreNeeds - remittance - shortTermSavings - longTermInvesting - funMoney
    )
  );

  // Total Wealth Velocity (Liquid Short + Liquid Long + Locked PF Employee & Employer)
  const totalMonthlyWealthAdded = round2(shortTermSavings + longTermInvesting + lockedProvidentFund);
  const savingsRateOfGross = gross > 0 ? (totalMonthlyWealthAdded / (gross + pfEmployer)) * 100 : 0;

  const bucketList = [
    {
      id: 'needs',
      label: 'Core Needs',
      amount: coreNeeds,
      color: '#1D6B52',
      pctOfGross: gross > 0 ? (coreNeeds / gross) * 100 : 0,
      subtitle: 'Rent, Utilities, Food & Home Misc',
      reason: `Covers all essential monthly living costs (${formatRatio(coreNeeds, takeHomeAfterTax)} of take-home pay).`,
    },
    {
      id: 'taxReserve',
      label: 'Tax Reserve',
      amount: round2(monthlyTax),
      color: '#524B43',
      pctOfGross: gross > 0 ? (monthlyTax / gross) * 100 : 0,
      subtitle: taxSummary?.statusLabel || 'Income Tax Estimate',
      reason: `Estimated ${Number(taxSummary?.effectiveRate || 0).toFixed(1)}% effective rate in ${taxSummary?.country?.name || 'selected country'}. Keep ring-fenced if not withheld via payroll.`,
    },
    {
      id: 'remittance',
      label: 'Remittance',
      amount: remittance,
      color: '#C25438',
      pctOfGross: gross > 0 ? (remittance / gross) * 100 : 0,
      subtitle: 'Family & Home Transfers',
      reason:
        remittance > 0
          ? `Protected recurring transfer (${formatRatio(remittance, takeHomeAfterTax)} of take-home) funded ahead of discretionary spending.`
          : 'No monthly remittance configured.',
    },
    {
      id: 'shortTermSavings',
      label: 'Short-Term Savings',
      amount: shortTermSavings,
      color: '#C27D24',
      pctOfGross: gross > 0 ? (shortTermSavings / gross) * 100 : 0,
      subtitle: `Emergency Fund (${emergencyMonthsTarget}m) & Near Goals`,
      reason: reasoning.shortTermSavings,
    },
    {
      id: 'longTermInvesting',
      label: 'Long-Term Investing',
      amount: longTermInvesting,
      color: '#5F774B',
      pctOfGross: gross > 0 ? (longTermInvesting / gross) * 100 : 0,
      subtitle: 'Liquid Wealth & Investments',
      reason: reasoning.longTermInvesting,
    },
    {
      id: 'funMoney',
      label: 'Fun / Guilt-Free',
      amount: funMoney,
      color: '#7C4B63',
      pctOfGross: gross > 0 ? (funMoney / gross) * 100 : 0,
      subtitle: 'Dining, Shopping & Entertainment',
      reason: reasoning.funMoney,
    },
  ];

  return {
    framework,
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
