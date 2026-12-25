import {
  BonusConfig,
  BonusEstimate,
  BonusYearRule,
  Paystub,
  TaxProfile,
  WeeklySchedule,
} from '../types';
import { calculateBonusTaxes, roundCents } from './taxEngine';
import { calculateWeeklyHoursBreakdown } from './payEngine';

export function getBonusRuleForEarnedYear(
  bonusConfig: BonusConfig,
  earnedYear: number
): BonusYearRule {
  const found = bonusConfig.rules.find((r) => r.earnedYear === earnedYear);
  if (found) return found;

  // Fallback for future years (e.g. 2030+)
  const pct =
    earnedYear <= 2026
      ? 50
      : earnedYear === 2027
      ? 75
      : earnedYear === 2028
      ? 100
      : bonusConfig.defaultFuturePercentage;

  return {
    earnedYear,
    payoutYear: earnedYear + 1,
    payoutMonth: bonusConfig.payoutMonth || 4,
    percentage: pct,
    goalMet: true,
    includeHolidayInHours: false,
    manualHoursOverride: null,
  };
}

export function getActualYearHoursWorked(
  paystubs: Paystub[],
  earnedYear: number,
  includeHoliday = false
): {
  hours: number;
  latestStubDate: string | null;
  stubCount: number;
} {
  // Match stubs whose payPeriodEnd falls in earnedYear (or payDate falls in earnedYear)
  const yearStubs = paystubs
    .filter((s) => {
      const periodEndYear = Number(s.payPeriodEnd.slice(0, 4));
      return periodEndYear === earnedYear;
    })
    .sort((a, b) => a.payPeriodEnd.localeCompare(b.payPeriodEnd));

  if (yearStubs.length === 0) {
    return { hours: 0, latestStubDate: null, stubCount: 0 };
  }

  // Prefer the highest YTD hours from the latest stub if present (most accurate even if a middle stub wasn't uploaded),
  // otherwise sum individual stub hours.
  const latest = yearStubs[yearStubs.length - 1];
  const summed = yearStubs.reduce(
    (acc, s) => acc + (includeHoliday ? s.totalHoursUnit : s.totalHoursWorked),
    0
  );
  const ytdVal = includeHoliday ? latest.ytdHoursUnit : latest.ytdHoursWorked;

  return {
    hours: roundCents(Math.max(summed, ytdVal)),
    latestStubDate: latest.payPeriodEnd,
    stubCount: yearStubs.length,
  };
}

export function estimateRemainingYearHours(
  earnedYear: number,
  latestActualDate: string | null,
  employeeStartDate: string,
  schedule: WeeklySchedule
): number {
  const weekly = calculateWeeklyHoursBreakdown(schedule);
  if (weekly.totalHours <= 0) return 0;

  const yearStart = new Date(`${earnedYear}-01-01T12:00:00`);
  const yearEnd = new Date(`${earnedYear}-12-31T12:00:00`);
  const empStart = new Date(`${employeeStartDate}T12:00:00`);

  let projStart = yearStart;
  if (empStart > projStart) {
    projStart = empStart;
  }
  if (latestActualDate) {
    const afterLatest = new Date(`${latestActualDate}T12:00:00`);
    afterLatest.setDate(afterLatest.getDate() + 1);
    if (afterLatest > projStart) {
      projStart = afterLatest;
    }
  }

  if (projStart > yearEnd) return 0;

  // Count day-by-day using the exact weekly schedule!
  const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
  let totalHours = 0;
  const cursor = new Date(projStart);
  while (cursor <= yearEnd) {
    const dk = dayKeys[cursor.getDay()];
    const dayCfg = schedule.days[dk];
    if (dayCfg.enabled && dayCfg.clockHours > 0) {
      const lunchHrs =
        dayCfg.clockHours >= schedule.autoLunchMinShiftHours
          ? dayCfg.unpaidLunchMinutes / 60
          : 0;
      totalHours += Math.max(0, dayCfg.clockHours - lunchHrs);
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return roundCents(totalHours);
}

export function calculateBonusForEarnedYear(params: {
  earnedYear: number;
  baseRate: number;
  schedule: WeeklySchedule;
  taxProfile: TaxProfile;
  bonusConfig: BonusConfig;
  paystubs: Paystub[];
  employeeStartDate: string;
}): BonusEstimate {
  const { earnedYear, baseRate, schedule, taxProfile, bonusConfig, paystubs, employeeStartDate } =
    params;

  const rule = getBonusRuleForEarnedYear(bonusConfig, earnedYear);
  const actual = getActualYearHoursWorked(paystubs, earnedYear, rule.includeHolidayInHours);

  const projectedRemaining =
    rule.manualHoursOverride != null
      ? 0
      : estimateRemainingYearHours(earnedYear, actual.latestStubDate, employeeStartDate, schedule);

  const totalHoursUsed =
    rule.manualHoursOverride != null
      ? roundCents(rule.manualHoursOverride)
      : roundCents(actual.hours + projectedRemaining);

  const grossBonus = rule.goalMet
    ? roundCents(baseRate * totalHoursUsed * (rule.percentage / 100))
    : 0;

  // Estimate YTD wages by April (~15 weeks) so Social Security cap calculation is realistic
  const weekly = calculateWeeklyHoursBreakdown(schedule);
  const approxWeeklyGross =
    weekly.regularHours * baseRate + weekly.overtimeHours * baseRate * schedule.otMultiplier;
  const ytdWagesAtApril = approxWeeklyGross * 15;

  const taxes = calculateBonusTaxes(grossBonus, taxProfile, ytdWagesAtApril);

  const monthStr = String(rule.payoutMonth || 4).padStart(2, '0');
  const dayStr = String(bonusConfig.payoutDay || 15).padStart(2, '0');

  return {
    earnedYear,
    payoutYear: rule.payoutYear,
    payoutDate: `${rule.payoutYear}-${monthStr}-${dayStr}`,
    percentage: rule.percentage,
    goalMet: rule.goalMet,
    actualHoursWorked: actual.hours,
    projectedRemainingHours: projectedRemaining,
    totalHoursUsed,
    baseRateUsed: baseRate,
    grossBonus,
    federalTax: taxes.federalTax,
    stateTax: taxes.stateTax,
    socialSecurityTax: taxes.socialSecurityTax,
    medicareTax: taxes.medicareTax,
    totalTaxes: taxes.totalTaxes,
    netBonus: taxes.netBonus,
    effectiveTaxRate: taxes.effectiveTaxRate,
  };
}

export function calculateMultiYearBonuses(params: {
  years: number[];
  baseRate: number;
  schedule: WeeklySchedule;
  taxProfile: TaxProfile;
  bonusConfig: BonusConfig;
  paystubs: Paystub[];
  employeeStartDate: string;
}): BonusEstimate[] {
  return params.years.map((earnedYear) =>
    calculateBonusForEarnedYear({ ...params, earnedYear })
  );
}
