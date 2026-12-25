import { FilingStatus, PaycheckBreakdown, TaxProfile } from '../types';

interface TaxBracket {
  threshold: number; // Taxable income over this amount
  baseTax: number;
  rate: number;
}

// 2026 IRS Pub 15-T Annualized Percentage Method tables (verified to exact penny against 2026 Paycor stubs)
const FEDERAL_STANDARD_DEDUCTION_2026: Record<FilingStatus, number> = {
  single: 16100,
  married: 32200,
  head_of_household: 24150,
};

const FEDERAL_BRACKETS_2026: Record<FilingStatus, TaxBracket[]> = {
  single: [
    { threshold: 0, baseTax: 0, rate: 0.1 },
    { threshold: 12400, baseTax: 1240, rate: 0.12 },
    { threshold: 50400, baseTax: 5800, rate: 0.22 },
    { threshold: 105700, baseTax: 17966, rate: 0.24 },
    { threshold: 201775, baseTax: 41024, rate: 0.32 },
    { threshold: 256225, baseTax: 58448, rate: 0.35 },
    { threshold: 640600, baseTax: 192979.25, rate: 0.37 },
  ],
  married: [
    { threshold: 0, baseTax: 0, rate: 0.1 },
    { threshold: 24800, baseTax: 2480, rate: 0.12 },
    { threshold: 100800, baseTax: 11600, rate: 0.22 },
    { threshold: 211400, baseTax: 35932, rate: 0.24 },
    { threshold: 403550, baseTax: 82048, rate: 0.32 },
    { threshold: 512450, baseTax: 116896, rate: 0.35 },
    { threshold: 768700, baseTax: 206583.5, rate: 0.37 },
  ],
  head_of_household: [
    { threshold: 0, baseTax: 0, rate: 0.1 },
    { threshold: 17700, baseTax: 1770, rate: 0.12 },
    { threshold: 67450, baseTax: 7740, rate: 0.22 },
    { threshold: 105700, baseTax: 16155, rate: 0.24 },
    { threshold: 201750, baseTax: 39207, rate: 0.32 },
    { threshold: 256200, baseTax: 56631, rate: 0.35 },
    { threshold: 640600, baseTax: 191171, rate: 0.37 },
  ],
};

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateAnnualFederalTax(
  annualTaxableIncome: number,
  filingStatus: FilingStatus
): { annualTax: number; marginalRate: number } {
  const stdDed = FEDERAL_STANDARD_DEDUCTION_2026[filingStatus];
  const taxable = Math.max(0, annualTaxableIncome - stdDed);
  if (taxable <= 0) {
    return { annualTax: 0, marginalRate: 0.1 };
  }

  const brackets = FEDERAL_BRACKETS_2026[filingStatus];
  let active = brackets[0];
  for (const b of brackets) {
    if (taxable >= b.threshold) {
      active = b;
    } else {
      break;
    }
  }
  const annualTax = active.baseTax + (taxable - active.threshold) * active.rate;
  return { annualTax, marginalRate: active.rate };
}

export function calculateWeeklyStateTax(
  taxableWeeklyPay: number,
  taxProfile: TaxProfile
): number {
  const periods = taxProfile.payPeriodsPerYear || 52;
  const annualized = taxableWeeklyPay * periods;
  const filingMultiplier =
    taxProfile.filingStatus === 'married'
      ? 2
      : taxProfile.filingStatus === 'head_of_household'
      ? 1.5
      : 1;

  const stateStdDed = taxProfile.stateStandardDeduction * filingMultiplier;
  const taxableAnnual = Math.max(0, annualized - stateStdDed);

  if (taxableAnnual <= 0) {
    return roundCents(taxProfile.stateAdditionalWeekly);
  }

  // Missouri graduated schedule collapses cleanly above ~$9,191 into:
  // taxableAnnual * topRate - bracketOffsetAnnual, then rounded to nearest whole dollar per paycheck
  let annualStateTax: number;
  if (taxProfile.stateCode.toUpperCase() === 'MO' && taxableAnnual < 9200) {
    // Progressive lower MO brackets (0% up to $1,313, scaling smoothly up to top rate)
    const moSteps = [
      { cap: 1313, rate: 0.0 },
      { cap: 2626, rate: 0.02 },
      { cap: 3939, rate: 0.025 },
      { cap: 5252, rate: 0.03 },
      { cap: 6565, rate: 0.035 },
      { cap: 7878, rate: 0.04 },
      { cap: 9191, rate: 0.045 },
    ];
    let prev = 0;
    let sum = 0;
    for (const s of moSteps) {
      if (taxableAnnual > prev) {
        sum += (Math.min(taxableAnnual, s.cap) - prev) * s.rate;
        prev = s.cap;
      }
    }
    if (taxableAnnual > prev) {
      sum += (taxableAnnual - prev) * taxProfile.stateTopRate;
    }
    annualStateTax = sum;
  } else {
    annualStateTax = Math.max(
      0,
      taxableAnnual * taxProfile.stateTopRate - taxProfile.stateBracketOffsetAnnual
    );
  }

  // Missouri DOR withholding rounds base withholding to the nearest whole dollar before adding extra withholding
  const weeklyBase =
    taxProfile.stateCode.toUpperCase() === 'MO'
      ? Math.round(annualStateTax / periods)
      : roundCents(annualStateTax / periods);

  return roundCents(weeklyBase + taxProfile.stateAdditionalWeekly);
}

export function calculatePaycheckTaxes(
  params: {
    grossPay: number;
    regularHours: number;
    overtimeHours: number;
    regularPay: number;
    overtimePay: number;
    ytdFicaWagesBefore?: number;
  },
  taxProfile: TaxProfile
): PaycheckBreakdown {
  const { grossPay, regularHours, overtimeHours, regularPay, overtimePay } = params;
  const ytdBefore = params.ytdFicaWagesBefore ?? 0;

  // Compute recurring pre-tax & post-tax deductions
  let preTaxDeductions = 0;
  let postTaxDeductions = 0;
  let ficaExemptDeductions = 0;

  for (const ded of taxProfile.deductions) {
    if (!ded.enabled) continue;
    const amt =
      ded.type === 'percent_of_gross' ? roundCents(grossPay * (ded.amount / 100)) : roundCents(ded.amount);
    if (ded.preTax) {
      preTaxDeductions += amt;
      if (ded.ficaExempt) {
        ficaExemptDeductions += amt;
      }
    } else {
      postTaxDeductions += amt;
    }
  }

  preTaxDeductions = roundCents(Math.min(grossPay, preTaxDeductions));
  ficaExemptDeductions = roundCents(Math.min(grossPay, ficaExemptDeductions));
  postTaxDeductions = roundCents(postTaxDeductions);

  const taxableForIncomeTax = Math.max(0, grossPay - preTaxDeductions);
  const taxableForFica = Math.max(0, grossPay - ficaExemptDeductions);

  // Federal withholding (Pub 15-T weekly annualized percentage method)
  const periods = taxProfile.payPeriodsPerYear || 52;
  const { annualTax: annualFedTax, marginalRate } = calculateAnnualFederalTax(
    taxableForIncomeTax * periods,
    taxProfile.filingStatus
  );
  const federalTax = roundCents(annualFedTax / periods + taxProfile.federalAdditionalWeekly);

  // State withholding
  const stateTax = calculateWeeklyStateTax(taxableForIncomeTax, taxProfile);

  // Social Security (respecting annual wage cap)
  const ssRemaining = Math.max(0, taxProfile.socialSecurityWageCap - ytdBefore);
  const ssTaxable = Math.min(taxableForFica, ssRemaining);
  const socialSecurityTax = roundCents(ssTaxable * taxProfile.socialSecurityRate);

  // Medicare (+ Additional Medicare 0.9% over $200,000)
  const baseMed = taxableForFica * taxProfile.medicareRate;
  const over200k = Math.max(0, ytdBefore + taxableForFica - 200000) - Math.max(0, ytdBefore - 200000);
  const addMed = over200k * taxProfile.additionalMedicareRate;
  const medicareTax = roundCents(baseMed + addMed);

  const totalTaxes = roundCents(federalTax + stateTax + socialSecurityTax + medicareTax);
  const netPay = roundCents(grossPay - preTaxDeductions - totalTaxes - postTaxDeductions);
  const effectiveTaxRate = grossPay > 0 ? (totalTaxes / grossPay) * 100 : 0;

  return {
    grossPay: roundCents(grossPay),
    regularHours: roundCents(regularHours),
    overtimeHours: roundCents(overtimeHours),
    totalHours: roundCents(regularHours + overtimeHours),
    regularPay: roundCents(regularPay),
    overtimePay: roundCents(overtimePay),
    preTaxDeductions,
    postTaxDeductions,
    ficaExemptDeductions,
    federalTax,
    stateTax,
    socialSecurityTax,
    medicareTax,
    totalTaxes,
    netPay,
    effectiveTaxRate,
    marginalFederalRate: marginalRate,
  };
}

export function calculateBonusTaxes(
  grossBonus: number,
  taxProfile: TaxProfile,
  ytdWagesAtPayout = 25000 // Mid-April ~15 weeks of regular pay before bonus hits
): {
  federalTax: number;
  stateTax: number;
  socialSecurityTax: number;
  medicareTax: number;
  totalTaxes: number;
  netBonus: number;
  effectiveTaxRate: number;
} {
  if (grossBonus <= 0) {
    return {
      federalTax: 0,
      stateTax: 0,
      socialSecurityTax: 0,
      medicareTax: 0,
      totalTaxes: 0,
      netBonus: 0,
      effectiveTaxRate: 0,
    };
  }

  const federalTax = roundCents(grossBonus * taxProfile.federalSupplementalRate);
  const stateTax = roundCents(grossBonus * taxProfile.stateSupplementalRate);

  const ssRemaining = Math.max(0, taxProfile.socialSecurityWageCap - ytdWagesAtPayout);
  const ssTaxable = Math.min(grossBonus, ssRemaining);
  const socialSecurityTax = roundCents(ssTaxable * taxProfile.socialSecurityRate);

  const baseMed = grossBonus * taxProfile.medicareRate;
  const over200k =
    Math.max(0, ytdWagesAtPayout + grossBonus - 200000) - Math.max(0, ytdWagesAtPayout - 200000);
  const medicareTax = roundCents(baseMed + over200k * taxProfile.additionalMedicareRate);

  const totalTaxes = roundCents(federalTax + stateTax + socialSecurityTax + medicareTax);
  const netBonus = roundCents(grossBonus - totalTaxes);
  const effectiveTaxRate = (totalTaxes / grossBonus) * 100;

  return {
    federalTax,
    stateTax,
    socialSecurityTax,
    medicareTax,
    totalTaxes,
    netBonus,
    effectiveTaxRate,
  };
}
