/**
 * Expat Income Tax & Residency Estimation Engine
 *
 * Implements progressive resident tax brackets vs. non-resident flat/foreign-resident
 * rules using standard 182/183-day tax-residency tests across major expat hubs.
 * Figures reflect 2025/2026 statutory planning estimates (not formal tax advice).
 */

export const TAX_COUNTRIES = [
  {
    code: 'MY',
    name: 'Malaysia',
    currency: 'MYR',
    residencyDaysThreshold: 182,
    personalRelief: 9000,
    pfReliefCap: 4000,
    nonResidentFlatRate: 0.30,
    residentBrackets: [
      { limit: 5000, rate: 0.00 },
      { limit: 20000, rate: 0.01 },
      { limit: 35000, rate: 0.03 },
      { limit: 50000, rate: 0.06 },
      { limit: 70000, rate: 0.11 },
      { limit: 100000, rate: 0.19 },
      { limit: 400000, rate: 0.25 },
      { limit: 600000, rate: 0.26 },
      { limit: 2000000, rate: 0.28 },
      { limit: Infinity, rate: 0.30 },
    ],
    defaultPfEmployeePct: 11,
    defaultPfEmployerPct: 12,
    pfLabel: 'EPF (KWSP)',
    ruleNote:
      'Malaysia applies a 182-day calendar-year residency test. Tax residents use progressive 0%–30% brackets with RM 9,000 personal relief (+ up to RM 4,000 EPF relief). Non-residents pay a flat 30% on employment income (often refundable once residency is established).',
  },
  {
    code: 'SG',
    name: 'Singapore',
    currency: 'SGD',
    residencyDaysThreshold: 183,
    personalRelief: 1000,
    pfReliefCap: 0,
    nonResidentFlatRate: 0.15,
    nonResidentHigherOfResident: true,
    residentBrackets: [
      { limit: 20000, rate: 0.00 },
      { limit: 30000, rate: 0.02 },
      { limit: 40000, rate: 0.035 },
      { limit: 80000, rate: 0.07 },
      { limit: 120000, rate: 0.115 },
      { limit: 160000, rate: 0.15 },
      { limit: 200000, rate: 0.18 },
      { limit: 240000, rate: 0.19 },
      { limit: 280000, rate: 0.195 },
      { limit: 320000, rate: 0.20 },
      { limit: 500000, rate: 0.22 },
      { limit: 1000000, rate: 0.23 },
      { limit: Infinity, rate: 0.24 },
    ],
    defaultPfEmployeePct: 0,
    defaultPfEmployerPct: 0,
    pfLabel: 'CPF / SRS',
    ruleNote:
      'Singapore treats stays of 183+ days in a calendar year as tax resident (progressive 0%–24%). Non-resident employment income is taxed at a flat 15% or the progressive resident rate, whichever is higher.',
  },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    residencyDaysThreshold: 183,
    personalRelief: 0,
    pfReliefCap: 0,
    zeroTax: true,
    residentBrackets: [{ limit: Infinity, rate: 0 }],
    defaultPfEmployeePct: 0,
    defaultPfEmployerPct: 8.33,
    pfLabel: 'End-of-Service / DEWS',
    ruleNote:
      'The UAE levies 0% personal income tax on employment salaries for both residents and non-residents. Statutory gratuity or workplace savings (DEWS) accrues separately.',
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    residencyDaysThreshold: 183,
    personalRelief: 12570,
    pfReliefCap: 0,
    taperPersonalAllowanceAbove: 100000,
    residentBrackets: [
      { limit: 37700, rate: 0.20 },
      { limit: 112570, rate: 0.40 },
      { limit: Infinity, rate: 0.45 },
    ],
    socialRateEstimate: (annualGross) => {
      if (annualGross <= 12570) return 0;
      const mainBand = Math.min(annualGross, 50270) - 12570;
      const upperBand = Math.max(0, annualGross - 50270);
      return mainBand * 0.08 + upperBand * 0.02;
    },
    defaultPfEmployeePct: 5,
    defaultPfEmployerPct: 5,
    pfLabel: 'Workplace Pension',
    ruleNote:
      'UK Statutory Residence Test uses 183 days. Includes Personal Allowance (£12,570, tapered above £100k), Income Tax (20%/40%/45%), and estimated Class 1 Employee National Insurance (8%/2%).',
  },
  {
    code: 'DE',
    name: 'Germany',
    currency: 'EUR',
    residencyDaysThreshold: 183,
    personalRelief: 12096,
    pfReliefCap: 0,
    residentBrackets: [
      { limit: 17443 - 12096, rate: 0.18 },
      { limit: 68480 - 12096, rate: 0.31 },
      { limit: 277825 - 12096, rate: 0.42 },
      { limit: Infinity, rate: 0.45 },
    ],
    defaultPfEmployeePct: 9.3,
    defaultPfEmployerPct: 9.3,
    pfLabel: 'Rentenversicherung / bAV',
    ruleNote:
      'Germany establishes tax residency after 183 days or habitual abode. Progressive Tax Class I estimate above €12,096 Grundfreibetrag (statutory health/pension contributions tracked separately).',
  },
  {
    code: 'NL',
    name: 'Netherlands',
    currency: 'EUR',
    residencyDaysThreshold: 183,
    personalRelief: 0,
    pfReliefCap: 0,
    supportsThirtyPercentRuling: true,
    residentBrackets: [
      { limit: 38441, rate: 0.3582 },
      { limit: 76817, rate: 0.3748 },
      { limit: Infinity, rate: 0.495 },
    ],
    defaultPfEmployeePct: 5,
    defaultPfEmployerPct: 7,
    pfLabel: 'Pensioenfonds',
    ruleNote:
      'Netherlands Box 1 progressive rates (35.82%–49.5%). Highly Skilled Migrants may qualify for the expat 30% ruling, making 30% of gross salary tax-free (toggleable below when eligible).',
  },
  {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    residencyDaysThreshold: 183,
    personalRelief: 0,
    pfReliefCap: 0,
    residentBrackets: [
      { limit: 18200, rate: 0.00 },
      { limit: 45000, rate: 0.16 },
      { limit: 135000, rate: 0.30 },
      { limit: 190000, rate: 0.37 },
      { limit: Infinity, rate: 0.45 },
    ],
    nonResidentBrackets: [
      { limit: 135000, rate: 0.30 },
      { limit: 190000, rate: 0.37 },
      { limit: Infinity, rate: 0.45 },
    ],
    medicareLevyResident: 0.02,
    defaultPfEmployeePct: 0,
    defaultPfEmployerPct: 11.5,
    pfLabel: 'Superannuation',
    ruleNote:
      'Australia uses the 183-day residency test. Residents receive the A$18,200 tax-free threshold (+ 2% Medicare Levy); foreign residents are taxed starting at 30% from the first dollar.',
  },
  {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    residencyDaysThreshold: 183,
    personalRelief: 15000,
    pfReliefCap: 23500,
    nonResidentNoStandardDeduction: true,
    residentBrackets: [
      { limit: 11925, rate: 0.10 },
      { limit: 48475, rate: 0.12 },
      { limit: 103350, rate: 0.22 },
      { limit: 197300, rate: 0.24 },
      { limit: 250525, rate: 0.32 },
      { limit: 626350, rate: 0.35 },
      { limit: Infinity, rate: 0.37 },
    ],
    socialRateEstimate: (annualGross) => Math.min(annualGross, 176100) * 0.062 + annualGross * 0.0145,
    defaultPfEmployeePct: 6,
    defaultPfEmployerPct: 4,
    pfLabel: '401(k)',
    ruleNote:
      'US Federal single-filer progressive brackets + FICA (7.65% up to SS cap). Substantial Presence Test (183 days) unlocks the $15,000 standard deduction; state income tax varies by state.',
  },
  {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    residencyDaysThreshold: 183,
    personalRelief: 16129,
    pfReliefCap: 0,
    residentBrackets: [
      { limit: 57375, rate: 0.205 },
      { limit: 114750, rate: 0.295 },
      { limit: 177882, rate: 0.37 },
      { limit: 253414, rate: 0.42 },
      { limit: Infinity, rate: 0.46 },
    ],
    defaultPfEmployeePct: 5,
    defaultPfEmployerPct: 5,
    pfLabel: 'RRSP / Pension',
    ruleNote:
      'Combined Canada Federal + representative provincial (Ontario-like) progressive estimate with Basic Personal Amount. 183-day sojourn rule establishes deemed tax residency.',
  },
  {
    code: 'JP',
    name: 'Japan',
    currency: 'JPY',
    residencyDaysThreshold: 183,
    personalRelief: 480000,
    pfReliefCap: 0,
    nonResidentFlatRate: 0.2042,
    residentBrackets: [
      { limit: 1950000, rate: 0.15 },
      { limit: 3300000, rate: 0.20 },
      { limit: 6950000, rate: 0.30 },
      { limit: 9000000, rate: 0.33 },
      { limit: 18000000, rate: 0.43 },
      { limit: 40000000, rate: 0.50 },
      { limit: Infinity, rate: 0.55 },
    ],
    defaultPfEmployeePct: 5,
    defaultPfEmployerPct: 5,
    pfLabel: 'iDeCo / Corporate DC',
    ruleNote:
      'Japan resident estimate combines national progressive brackets (5%–45%) + ~10% local inhabitant tax. Non-residents (< 1 year / < 183 days with no domicile) pay a flat 20.42% on Japan-sourced wages.',
  },
  {
    code: 'OTHER',
    name: 'Other / Custom Country',
    currency: 'USD',
    residencyDaysThreshold: 183,
    isCustom: true,
    defaultPfEmployeePct: 5,
    defaultPfEmployerPct: 5,
    pfLabel: 'Provident Fund / Pension',
    ruleNote:
      'Using your custom effective income tax rate for planning. Adjust the rate to reflect your local jurisdiction and treaty relief.',
  },
];

export function getTaxCountry(code) {
  return TAX_COUNTRIES.find((c) => c.code === code) || TAX_COUNTRIES[0];
}

function computeProgressiveTax(taxableIncome, brackets) {
  if (taxableIncome <= 0) return { tax: 0, marginalRate: brackets[0]?.rate || 0 };
  let remaining = taxableIncome;
  let prevLimit = 0;
  let totalTax = 0;
  let marginalRate = brackets[0]?.rate || 0;

  for (const bracket of brackets) {
    const bandWidth = bracket.limit === Infinity ? remaining : Math.max(0, bracket.limit - prevLimit);
    const inBand = Math.min(remaining, bandWidth);
    if (inBand > 0) {
      totalTax += inBand * bracket.rate;
      marginalRate = bracket.rate;
      remaining -= inBand;
    }
    prevLimit = bracket.limit;
    if (remaining <= 0) break;
  }

  return { tax: totalTax, marginalRate };
}

/**
 * Calculates days present in the country during the current calendar tax year
 * and total elapsed days since arrival.
 */
export function evaluateResidencyDays(arrivalDateIso, threshold = 183, visaType = '') {
  const now = new Date();
  const currentYear = now.getFullYear();
  const yearStart = new Date(currentYear, 0, 1);
  const yearEnd = new Date(currentYear, 11, 31);

  // Citizens and Permanent Residents are always treated as tax residents
  const alwaysResidentVisa = visaType === 'Citizen' || visaType === 'Permanent Resident';

  if (!arrivalDateIso) {
    return {
      daysInTaxYearToDate: threshold,
      projectedDaysInTaxYear: 365,
      totalDaysSinceArrival: 365,
      isTaxResident: true,
      willReachResidencyThisYear: true,
      daysRemainingToThreshold: 0,
      threshold,
    };
  }

  const [y, m, d] = arrivalDateIso.split('-').map(Number);
  const arrival = new Date(y, (m || 1) - 1, d || 1);
  const msPerDay = 86_400_000;

  const totalDaysSinceArrival = Math.max(0, Math.floor((now - arrival) / msPerDay) + 1);
  const effectiveStartThisYear = arrival > yearStart ? arrival : yearStart;

  const daysInTaxYearToDate =
    effectiveStartThisYear > now ? 0 : Math.floor((now - effectiveStartThisYear) / msPerDay) + 1;

  const projectedDaysInTaxYear =
    effectiveStartThisYear > yearEnd ? 0 : Math.floor((yearEnd - effectiveStartThisYear) / msPerDay) + 1;

  const isTaxResident = alwaysResidentVisa || daysInTaxYearToDate >= threshold || arrival < yearStart;
  const willReachResidencyThisYear = alwaysResidentVisa || projectedDaysInTaxYear >= threshold;
  const daysRemainingToThreshold = isTaxResident ? 0 : Math.max(0, threshold - daysInTaxYearToDate);

  return {
    daysInTaxYearToDate,
    projectedDaysInTaxYear,
    totalDaysSinceArrival,
    isTaxResident,
    willReachResidencyThisYear,
    daysRemainingToThreshold,
    threshold,
  };
}

/**
 * Main Tax Calculator
 */
export function calculateIncomeTax({
  monthlySalary = 0,
  countryCode = 'SG',
  arrivalDate = '',
  visaType = 'Employment Pass / Work Visa',
  customTaxRate = 15,
  annualPfEmployee = 0,
  applyThirtyPercentRuling = false,
}) {
  const country = getTaxCountry(countryCode);
  const grossMonthly = Math.max(0, Number(monthlySalary) || 0);
  const grossAnnual = grossMonthly * 12;

  const residency = evaluateResidencyDays(arrivalDate, country.residencyDaysThreshold, visaType);

  if (grossAnnual <= 0) {
    return {
      country,
      residency,
      grossMonthly: 0,
      grossAnnual: 0,
      taxableAnnual: 0,
      annualTax: 0,
      monthlyTax: 0,
      effectiveRate: 0,
      marginalRate: 0,
      monthlyTakeHome: 0,
      annualTakeHome: 0,
      statusLabel: residency.isTaxResident ? 'Tax Resident' : 'Non-Resident',
      explanation: 'Enter your monthly salary to estimate income tax and take-home pay.',
    };
  }

  // Zero-tax jurisdictions (e.g., UAE)
  if (country.zeroTax) {
    return {
      country,
      residency,
      grossMonthly,
      grossAnnual,
      taxableAnnual: 0,
      annualTax: 0,
      monthlyTax: 0,
      effectiveRate: 0,
      marginalRate: 0,
      monthlyTakeHome: grossMonthly,
      annualTakeHome: grossAnnual,
      statusLabel: '0% Tax Jurisdiction',
      explanation: country.ruleNote,
    };
  }

  // Custom tax rate mode
  if (country.isCustom) {
    const rate = Math.min(60, Math.max(0, Number(customTaxRate) || 0)) / 100;
    const annualTax = grossAnnual * rate;
    const monthlyTax = annualTax / 12;
    return {
      country,
      residency,
      grossMonthly,
      grossAnnual,
      taxableAnnual: grossAnnual,
      annualTax,
      monthlyTax,
      effectiveRate: rate * 100,
      marginalRate: rate * 100,
      monthlyTakeHome: Math.max(0, grossMonthly - monthlyTax),
      annualTakeHome: Math.max(0, grossAnnual - annualTax),
      statusLabel: residency.isTaxResident ? 'Tax Resident (Custom)' : 'Non-Resident (Custom)',
      explanation: `Custom effective rate of ${(rate * 100).toFixed(1)}% applied to annual gross income.`,
    };
  }

  // Resident vs Non-Resident computation
  let annualTax = 0;
  let marginalRate = 0;
  let taxableAnnual = grossAnnual;
  let statusLabel = residency.isTaxResident ? 'Tax Resident' : 'Non-Resident';
  let explanation = country.ruleNote;

  // Netherlands 30% ruling if applicable
  let adjustedGross = grossAnnual;
  if (country.supportsThirtyPercentRuling && applyThirtyPercentRuling && visaType === 'Highly Skilled Migrant') {
    adjustedGross = grossAnnual * 0.7;
    statusLabel = 'Tax Resident (30% Ruling)';
  }

  if (residency.isTaxResident) {
    let relief = country.personalRelief || 0;
    if (country.taperPersonalAllowanceAbove && adjustedGross > country.taperPersonalAllowanceAbove) {
      relief = Math.max(0, relief - (adjustedGross - country.taperPersonalAllowanceAbove) / 2);
    }
    const pfRelief = country.pfReliefCap ? Math.min(country.pfReliefCap, Math.max(0, annualPfEmployee)) : 0;
    taxableAnnual = Math.max(0, adjustedGross - relief - pfRelief);

    const prog = computeProgressiveTax(taxableAnnual, country.residentBrackets);
    annualTax = prog.tax;
    marginalRate = prog.marginalRate;

    if (country.medicareLevyResident) {
      annualTax += taxableAnnual * country.medicareLevyResident;
    }
    if (typeof country.socialRateEstimate === 'function') {
      annualTax += country.socialRateEstimate(grossAnnual);
    }
  } else {
    // Non-Resident calculation
    statusLabel = `Non-Resident (< ${country.residencyDaysThreshold} days)`;
    if (country.nonResidentBrackets) {
      const prog = computeProgressiveTax(adjustedGross, country.nonResidentBrackets);
      annualTax = prog.tax;
      marginalRate = prog.marginalRate;
    } else if (typeof country.nonResidentFlatRate === 'number') {
      const flatTax = adjustedGross * country.nonResidentFlatRate;
      if (country.nonResidentHigherOfResident) {
        const residentEquivalent = computeProgressiveTax(adjustedGross, country.residentBrackets);
        if (residentEquivalent.tax > flatTax) {
          annualTax = residentEquivalent.tax;
          marginalRate = residentEquivalent.marginalRate;
        } else {
          annualTax = flatTax;
          marginalRate = country.nonResidentFlatRate;
        }
      } else {
        annualTax = flatTax;
        marginalRate = country.nonResidentFlatRate;
      }
    } else if (country.nonResidentNoStandardDeduction) {
      const prog = computeProgressiveTax(adjustedGross, country.residentBrackets);
      annualTax = prog.tax;
      marginalRate = prog.marginalRate;
    } else {
      const prog = computeProgressiveTax(adjustedGross, country.residentBrackets);
      annualTax = prog.tax;
      marginalRate = prog.marginalRate;
    }

    if (residency.willReachResidencyThisYear && residency.daysRemainingToThreshold > 0) {
      explanation += ` You have ~${residency.daysRemainingToThreshold} days left before crossing the ${country.residencyDaysThreshold}-day mark this year, which typically triggers resident rates and a potential year-end tax refund.`;
    }
  }

  annualTax = Math.min(grossAnnual, Math.max(0, annualTax));
  const monthlyTax = annualTax / 12;
  const effectiveRate = grossAnnual > 0 ? (annualTax / grossAnnual) * 100 : 0;

  return {
    country,
    residency,
    grossMonthly,
    grossAnnual,
    taxableAnnual,
    annualTax,
    monthlyTax,
    effectiveRate,
    marginalRate: marginalRate * 100,
    monthlyTakeHome: Math.max(0, grossMonthly - monthlyTax),
    annualTakeHome: Math.max(0, grossAnnual - annualTax),
    statusLabel,
    explanation,
  };
}
