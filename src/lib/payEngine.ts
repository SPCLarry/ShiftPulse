import {
  BonusConfig,
  BonusEstimate,
  DAYS_ORDER,
  DayOfWeek,
  DayShiftConfig,
  ExpenseFrequency,
  MonthlyProjectionPoint,
  PaycheckBreakdown,
  Paystub,
  PeriodProjection,
  RecurringExpense,
  TaxProfile,
  WeeklySchedule,
} from '../types';
import { calculatePaycheckTaxes, roundCents } from './taxEngine';
import { calculateBonusForEarnedYear } from './bonusEngine';

export interface DailyPayDetail {
  day: DayOfWeek;
  enabled: boolean;
  clockHours: number;
  lunchHours: number;
  paidHours: number;
  regularHours: number;
  dailyOtHours: number;
  weeklyOtHours: number;
  totalOtHours: number;
  grossPay: number;
}

export interface WeeklyHoursBreakdown {
  days: Record<DayOfWeek, DailyPayDetail>;
  regularHours: number;
  overtimeHours: number;
  totalHours: number;
  totalLunchHours: number;
}

export function getPaidHoursForDay(
  dayCfg: DayShiftConfig,
  autoLunchMinShiftHours: number
): { paidHours: number; lunchHours: number } {
  if (!dayCfg.enabled || dayCfg.clockHours <= 0) {
    return { paidHours: 0, lunchHours: 0 };
  }
  const lunchHours =
    dayCfg.clockHours >= autoLunchMinShiftHours ? dayCfg.unpaidLunchMinutes / 60 : 0;
  const paidHours = Math.max(0, roundCents(dayCfg.clockHours - lunchHours));
  return { paidHours, lunchHours: roundCents(lunchHours) };
}

/**
 * Calculates daily & weekly ST vs OT breakdown following:
 * 1) Daily OT: anything > dailyOtThreshold (8h) in a day is 1.5x OT.
 * 2) Weekly OT: once cumulative straight-time hours in the week hit weeklyOtThreshold (40h),
 *    remaining hours on later days (like Friday night!) are also 1.5x OT.
 */
export function calculateWeeklyHoursBreakdown(
  schedule: WeeklySchedule,
  baseRate = 26
): WeeklyHoursBreakdown {
  let cumulativeRegular = 0;
  let totalRegular = 0;
  let totalOvertime = 0;
  let totalLunch = 0;

  const dayResults = {} as Record<DayOfWeek, DailyPayDetail>;

  for (const day of DAYS_ORDER) {
    const cfg = schedule.days[day];
    const { paidHours, lunchHours } = getPaidHoursForDay(cfg, schedule.autoLunchMinShiftHours);

    const rawStraight = Math.min(paidHours, schedule.dailyOtThreshold);
    const dailyOt = Math.max(0, roundCents(paidHours - schedule.dailyOtThreshold));

    const remainingWeeklyStraightCapacity = Math.max(
      0,
      roundCents(schedule.weeklyOtThreshold - cumulativeRegular)
    );
    const regularHours = roundCents(Math.min(rawStraight, remainingWeeklyStraightCapacity));
    const weeklyOt = roundCents(Math.max(0, rawStraight - regularHours));
    const totalOtHours = roundCents(dailyOt + weeklyOt);

    cumulativeRegular = roundCents(cumulativeRegular + regularHours);
    totalRegular = roundCents(totalRegular + regularHours);
    totalOvertime = roundCents(totalOvertime + totalOtHours);
    totalLunch = roundCents(totalLunch + lunchHours);

    const grossPay = roundCents(
      regularHours * baseRate + totalOtHours * baseRate * schedule.otMultiplier
    );

    dayResults[day] = {
      day,
      enabled: cfg.enabled,
      clockHours: cfg.enabled ? cfg.clockHours : 0,
      lunchHours,
      paidHours,
      regularHours,
      dailyOtHours: dailyOt,
      weeklyOtHours: weeklyOt,
      totalOtHours,
      grossPay,
    };
  }

  return {
    days: dayResults,
    regularHours: totalRegular,
    overtimeHours: totalOvertime,
    totalHours: roundCents(totalRegular + totalOvertime),
    totalLunchHours: roundCents(totalLunch),
  };
}

export function calculateWeeklyPaycheck(
  schedule: WeeklySchedule,
  baseRate: number,
  taxProfile: TaxProfile,
  ytdFicaWagesBefore = 0
): PaycheckBreakdown & { weeklyBreakdown: WeeklyHoursBreakdown } {
  const weeklyBreakdown = calculateWeeklyHoursBreakdown(schedule, baseRate);
  const regularPay = roundCents(weeklyBreakdown.regularHours * baseRate);
  const overtimePay = roundCents(
    weeklyBreakdown.overtimeHours * baseRate * schedule.otMultiplier
  );
  const grossPay = roundCents(regularPay + overtimePay);

  const paycheck = calculatePaycheckTaxes(
    {
      grossPay,
      regularHours: weeklyBreakdown.regularHours,
      overtimeHours: weeklyBreakdown.overtimeHours,
      regularPay,
      overtimePay,
      ytdFicaWagesBefore,
    },
    taxProfile
  );

  return {
    ...paycheck,
    weeklyBreakdown,
  };
}

export function normalizeExpenseToMonthly(amount: number, frequency: ExpenseFrequency): number {
  switch (frequency) {
    case 'weekly':
      return (amount * 52) / 12;
    case 'biweekly':
      return (amount * 26) / 12;
    case 'monthly':
      return amount;
    case 'quarterly':
      return amount / 3;
    case 'annual':
      return amount / 12;
  }
}

export function calculateExpensesForDays(expenses: RecurringExpense[], daysCount: number): number {
  const monthlyTotal = expenses
    .filter((e) => e.enabled)
    .reduce((sum, e) => sum + normalizeExpenseToMonthly(e.amount, e.frequency), 0);
  // 365.25 / 12 = 30.4375 average days per month
  return roundCents((monthlyTotal / 30.4375) * daysCount);
}

export function calculateMonthlyExpenseTotal(expenses: RecurringExpense[]): number {
  return roundCents(
    expenses
      .filter((e) => e.enabled)
      .reduce((sum, e) => sum + normalizeExpenseToMonthly(e.amount, e.frequency), 0)
  );
}

export interface BreakEvenResult {
  avgMonthHours: number; // Weekly hours needed assuming 52/12 (~4.33) paychecks/month
  fourWeekMonthHours: number; // Weekly hours needed on a strict 4-paycheck month (true worst-case)
  avgMonthRequiresOt: boolean;
  fourWeekRequiresOt: boolean;
  weeklyTargetAvg: number;
  weeklyTargetFourWeek: number;
  fortyHourNetWeekly: number;
  fortyHourNetFourWeekMonth: number;
  fortyHourNetAvgMonth: number;
}

/**
 * Solves exact minimum weekly hours needed to cover monthly expenses using real progressive taxes
 * at that lower income level (assuming straight-time only up to weeklyOtThreshold, with OT only if > 40h).
 * Never uses the inflated 55h blended OT rate!
 */
export function calculateBreakEvenHours(params: {
  monthlyExpenses: number;
  baseRate: number;
  schedule: WeeklySchedule;
  taxProfile: TaxProfile;
}): BreakEvenResult {
  const { monthlyExpenses, baseRate, schedule, taxProfile } = params;
  const weeklyCap = schedule.weeklyOtThreshold || 40;
  const otMult = schedule.otMultiplier || 1.5;

  const netAtHours = (hours: number): number => {
    if (hours <= 0) return 0;
    const reg = Math.min(hours, weeklyCap);
    const ot = Math.max(0, hours - weeklyCap);
    const regPay = roundCents(reg * baseRate);
    const otPay = roundCents(ot * baseRate * otMult);
    return calculatePaycheckTaxes(
      {
        grossPay: roundCents(regPay + otPay),
        regularHours: reg,
        overtimeHours: ot,
        regularPay: regPay,
        overtimePay: otPay,
      },
      taxProfile
    ).netPay;
  };

  const solveTarget = (weeklyNetTarget: number): number => {
    if (weeklyNetTarget <= 0 || baseRate <= 0) return 0;
    let lo = 0;
    let hi = 120;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (netAtHours(mid) >= weeklyNetTarget) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return roundCents(hi);
  };

  const weeklyTargetAvg = roundCents((monthlyExpenses * 12) / 52);
  const weeklyTargetFourWeek = roundCents(monthlyExpenses / 4);
  const avgMonthHours = solveTarget(weeklyTargetAvg);
  const fourWeekMonthHours = solveTarget(weeklyTargetFourWeek);
  const fortyHourNetWeekly = netAtHours(weeklyCap);

  return {
    avgMonthHours,
    fourWeekMonthHours,
    avgMonthRequiresOt: avgMonthHours > weeklyCap,
    fourWeekRequiresOt: fourWeekMonthHours > weeklyCap,
    weeklyTargetAvg,
    weeklyTargetFourWeek,
    fortyHourNetWeekly,
    fortyHourNetFourWeekMonth: roundCents(fortyHourNetWeekly * 4),
    fortyHourNetAvgMonth: roundCents((fortyHourNetWeekly * 52) / 12),
  };
}

function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMonthLabel(year: number, monthIndex: number): string {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[monthIndex]} '${String(year).slice(-2)}`;
}

/**
 * Projects income, taxes, expenses, savings, and optional April bonus payouts
 * over ANY date range (Monthly, Annual, or Custom Date Range).
 * Blends real imported paystubs for weeks that have actual stubs, and uses the
 * configured daily shift schedule for all remaining dates!
 */
export function calculatePeriodProjection(params: {
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  baseRate: number;
  schedule: WeeklySchedule;
  taxProfile: TaxProfile;
  bonusConfig: BonusConfig;
  includeBonus: boolean;
  expenses: RecurringExpense[];
  paystubs: Paystub[];
  employeeStartDate: string;
  useActualStubs?: boolean;
}): PeriodProjection {
  const {
    label,
    startDate,
    endDate,
    baseRate,
    schedule,
    taxProfile,
    bonusConfig,
    includeBonus,
    expenses,
    paystubs,
    employeeStartDate,
    useActualStubs = true,
  } = params;

  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (end < start) {
    return {
      label,
      startDate,
      endDate,
      daysCount: 0,
      weeksEquivalent: 0,
      actualStubsUsed: 0,
      projectedWeeksCount: 0,
      regularHours: 0,
      overtimeHours: 0,
      totalHours: 0,
      grossRegularPay: 0,
      grossBonusPay: 0,
      totalGrossPay: 0,
      federalTax: 0,
      stateTax: 0,
      socialSecurityTax: 0,
      medicareTax: 0,
      bonusTaxes: 0,
      totalTaxes: 0,
      totalDeductions: 0,
      netRegularPay: 0,
      netBonusPay: 0,
      totalNetPay: 0,
      totalExpenses: 0,
      netSavings: 0,
      savingsRate: 0,
      effectiveTaxRate: 0,
      monthlyTimeline: [],
      bonusesIncluded: [],
    };
  }

  const dayMs = 86400000;
  const daysCount = Math.round((end.getTime() - start.getTime()) / dayMs) + 1;
  const weeksEquivalent = roundCents(daysCount / 7);

  // Build map of monthly buckets spanning start..end
  const monthBuckets = new Map<
    string,
    {
      monthKey: string;
      label: string;
      daysInBucket: number;
      grossRegular: number;
      grossBonus: number;
      netRegular: number;
      netBonus: number;
      taxes: number;
      deductions: number;
      hoursWorked: number;
      hasActualData: boolean;
    }
  >();

  // Initialize every month touched by [start, end]
  const cursorMonth = new Date(start.getFullYear(), start.getMonth(), 1, 12);
  while (cursorMonth <= end) {
    const y = cursorMonth.getFullYear();
    const m = cursorMonth.getMonth();
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const mStart = new Date(y, m, 1, 12);
    const mEnd = new Date(y, m + 1, 0, 12);
    const effStart = mStart < start ? start : mStart;
    const effEnd = mEnd > end ? end : mEnd;
    const daysInBucket = Math.max(0, Math.round((effEnd.getTime() - effStart.getTime()) / dayMs) + 1);
    monthBuckets.set(key, {
      monthKey: key,
      label: getMonthLabel(y, m),
      daysInBucket,
      grossRegular: 0,
      grossBonus: 0,
      netRegular: 0,
      netBonus: 0,
      taxes: 0,
      deductions: 0,
      hoursWorked: 0,
      hasActualData: false,
    });
    cursorMonth.setMonth(cursorMonth.getMonth() + 1);
  }

  // Track which ISO dates are already covered by an actual imported paystub
  const coveredDates = new Set<string>();
  let actualStubsUsed = 0;

  let regularHours = 0;
  let overtimeHours = 0;
  let grossRegularPay = 0;
  let federalTax = 0;
  let stateTax = 0;
  let socialSecurityTax = 0;
  let medicareTax = 0;
  let totalDeductions = 0;
  let netRegularPay = 0;

  if (useActualStubs) {
    for (const stub of paystubs) {
      // Attribute a paystub to the range if its payDate (or period midpoint) falls in [startDate, endDate]
      const stubPayDate = parseIsoDate(stub.payDate);
      const pStart = parseIsoDate(stub.payPeriodStart);
      const pEnd = parseIsoDate(stub.payPeriodEnd);

      // Mark period dates covered so we don't double-project those days
      const c = new Date(pStart);
      while (c <= pEnd) {
        coveredDates.add(formatIsoDate(c));
        c.setDate(c.getDate() + 1);
      }

      if (stubPayDate >= start && stubPayDate <= end) {
        actualStubsUsed += 1;
        const stHrs = stub.earnings
          .filter((e) => e.code.toUpperCase() === 'ST')
          .reduce((s, e) => s + e.currentHours, 0);
        const otHrs = stub.earnings
          .filter((e) => e.code.toUpperCase() === 'OT' || e.code.toUpperCase() === 'DT')
          .reduce((s, e) => s + e.currentHours, 0);
        const fit = stub.taxes.find((t) => t.code.toUpperCase() === 'FITWH')?.current ?? 0;
        const med = stub.taxes.find((t) => t.code.toUpperCase() === 'MED')?.current ?? 0;
        const soc = stub.taxes.find((t) => t.code.toUpperCase() === 'SOC')?.current ?? 0;
        const stTax = stub.taxes
          .filter((t) => !['FITWH', 'MED', 'SOC'].includes(t.code.toUpperCase()))
          .reduce((s, t) => s + t.current, 0);

        regularHours += stHrs;
        overtimeHours += otHrs;
        grossRegularPay += stub.totalGross;
        federalTax += fit;
        stateTax += stTax;
        socialSecurityTax += soc;
        medicareTax += med;
        totalDeductions += stub.totalDeductions;
        netRegularPay += stub.netPay;

        const mKey = stub.payDate.slice(0, 7);
        const bucket = monthBuckets.get(mKey);
        if (bucket) {
          bucket.grossRegular += stub.totalGross;
          bucket.netRegular += stub.netPay;
          bucket.taxes += stub.totalTaxes;
          bucket.deductions += stub.totalDeductions;
          bucket.hoursWorked += stub.totalHoursWorked;
          bucket.hasActualData = true;
        }
      }
    }
  }

  // Group uncovered dates into calendar weeks (Sun-Sat) and compute exact shift pay & weekly taxes!
  const empStart = parseIsoDate(employeeStartDate);
  const weeklyTemplate = calculateWeeklyPaycheck(schedule, baseRate, taxProfile);
  const ytdFicaByYear = new Map<number, number>();

  // Walk day-by-day from start to end, grouping into workweeks starting Sunday
  let currentWeekDates: Date[] = [];
  const weekGroups: Date[][] = [];

  const dayCursor = new Date(start);
  while (dayCursor <= end) {
    const iso = formatIsoDate(dayCursor);
    const beforeHire = useActualStubs && paystubs.length > 0 && dayCursor < empStart;
    if (!coveredDates.has(iso) && !beforeHire) {
      if (currentWeekDates.length > 0 && dayCursor.getDay() === 0) {
        weekGroups.push(currentWeekDates);
        currentWeekDates = [];
      }
      currentWeekDates.push(new Date(dayCursor));
    } else if (currentWeekDates.length > 0 && dayCursor.getDay() === 0) {
      weekGroups.push(currentWeekDates);
      currentWeekDates = [];
    }
    dayCursor.setDate(dayCursor.getDate() + 1);
  }
  if (currentWeekDates.length > 0) {
    weekGroups.push(currentWeekDates);
  }

  let projectedWeeksCount = 0;
  const dayKeyMap: DayOfWeek[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

  for (const wDates of weekGroups) {
    if (wDates.length === 0) continue;

    // Build partial or full week schedule for these exact dates
    const activeDaySet = new Set<DayOfWeek>(wDates.map((d) => dayKeyMap[d.getDay()]));
    const isFullWeek = activeDaySet.size === 7;
    projectedWeeksCount += wDates.length / 7;

    let weekCalc: PaycheckBreakdown;
    if (isFullWeek) {
      const year = wDates[wDates.length - 1].getFullYear();
      const ytdBefore = ytdFicaByYear.get(year) ?? 0;
      weekCalc = calculatePaycheckTaxes(
        {
          grossPay: weeklyTemplate.grossPay,
          regularHours: weeklyTemplate.regularHours,
          overtimeHours: weeklyTemplate.overtimeHours,
          regularPay: weeklyTemplate.regularPay,
          overtimePay: weeklyTemplate.overtimePay,
          ytdFicaWagesBefore: ytdBefore,
        },
        taxProfile
      );
      ytdFicaByYear.set(year, ytdBefore + weekCalc.grossPay);
    } else {
      // Partial week (e.g., edge of a month or custom date range): compute exact daily hours for the days present,
      // and apply the full-week effective tax rate so partial-month edges don't artificially under-tax!
      const partialDays = { ...schedule.days };
      for (const dk of DAYS_ORDER) {
        if (!activeDaySet.has(dk)) {
          partialDays[dk] = { ...partialDays[dk], enabled: false };
        }
      }
      const partialBreakdown = calculateWeeklyHoursBreakdown(
        { ...schedule, days: partialDays },
        baseRate
      );
      const pRegPay = roundCents(partialBreakdown.regularHours * baseRate);
      const pOtPay = roundCents(
        partialBreakdown.overtimeHours * baseRate * schedule.otMultiplier
      );
      const pGross = roundCents(pRegPay + pOtPay);

      // Scale full-week taxes proportionally to this partial week's gross so monthly projections stay exact
      const ratio = weeklyTemplate.grossPay > 0 ? pGross / weeklyTemplate.grossPay : 0;
      const pFed = roundCents(weeklyTemplate.federalTax * ratio);
      const pState = roundCents(weeklyTemplate.stateTax * ratio);
      const pSoc = roundCents(weeklyTemplate.socialSecurityTax * ratio);
      const pMed = roundCents(weeklyTemplate.medicareTax * ratio);
      const pPreDed = roundCents(weeklyTemplate.preTaxDeductions * ratio);
      const pPostDed = roundCents(weeklyTemplate.postTaxDeductions * ratio);
      const pTotalTax = roundCents(pFed + pState + pSoc + pMed);
      const pNet = roundCents(pGross - pPreDed - pTotalTax - pPostDed);

      weekCalc = {
        grossPay: pGross,
        regularHours: partialBreakdown.regularHours,
        overtimeHours: partialBreakdown.overtimeHours,
        totalHours: partialBreakdown.totalHours,
        regularPay: pRegPay,
        overtimePay: pOtPay,
        preTaxDeductions: pPreDed,
        postTaxDeductions: pPostDed,
        ficaExemptDeductions: roundCents(weeklyTemplate.ficaExemptDeductions * ratio),
        federalTax: pFed,
        stateTax: pState,
        socialSecurityTax: pSoc,
        medicareTax: pMed,
        totalTaxes: pTotalTax,
        netPay: pNet,
        effectiveTaxRate: pGross > 0 ? (pTotalTax / pGross) * 100 : 0,
        marginalFederalRate: weeklyTemplate.marginalFederalRate,
      };
    }

    regularHours += weekCalc.regularHours;
    overtimeHours += weekCalc.overtimeHours;
    grossRegularPay += weekCalc.grossPay;
    federalTax += weekCalc.federalTax;
    stateTax += weekCalc.stateTax;
    socialSecurityTax += weekCalc.socialSecurityTax;
    medicareTax += weekCalc.medicareTax;
    totalDeductions += weekCalc.preTaxDeductions + weekCalc.postTaxDeductions;
    netRegularPay += weekCalc.netPay;

    // Distribute week amounts to month bucket(s) based on each day in the week
    const totalDaysInWeekGroup = wDates.length;
    const monthCounts = new Map<string, number>();
    for (const d of wDates) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthCounts.set(key, (monthCounts.get(key) ?? 0) + 1);
    }
    for (const [mKey, count] of monthCounts.entries()) {
      const frac = count / totalDaysInWeekGroup;
      const bucket = monthBuckets.get(mKey);
      if (bucket) {
        bucket.grossRegular += weekCalc.grossPay * frac;
        bucket.netRegular += weekCalc.netPay * frac;
        bucket.taxes += weekCalc.totalTaxes * frac;
        bucket.deductions += (weekCalc.preTaxDeductions + weekCalc.postTaxDeductions) * frac;
        bucket.hoursWorked += weekCalc.totalHours * frac;
      }
    }
  }

  // Check if any April bonus payouts fall inside [startDate, endDate]
  const bonusesIncluded: BonusEstimate[] = [];
  let grossBonusPay = 0;
  let bonusTaxes = 0;
  let netBonusPay = 0;

  if (includeBonus) {
    const startYear = start.getFullYear();
    const endYear = end.getFullYear();
    for (let payoutYear = startYear; payoutYear <= endYear; payoutYear++) {
      const earnedYear = payoutYear - 1;
      if (earnedYear < 2026) continue;
      const estimate = calculateBonusForEarnedYear({
        earnedYear,
        baseRate,
        schedule,
        taxProfile,
        bonusConfig,
        paystubs,
        employeeStartDate,
      });
      const payoutDt = parseIsoDate(estimate.payoutDate);
      if (payoutDt >= start && payoutDt <= end && estimate.grossBonus > 0) {
        bonusesIncluded.push(estimate);
        grossBonusPay += estimate.grossBonus;
        bonusTaxes += estimate.totalTaxes;
        netBonusPay += estimate.netBonus;

        const mKey = estimate.payoutDate.slice(0, 7);
        const bucket = monthBuckets.get(mKey);
        if (bucket) {
          bucket.grossBonus += estimate.grossBonus;
          bucket.netBonus += estimate.netBonus;
          bucket.taxes += estimate.totalTaxes;
        }
      }
    }
  }

  const totalGrossPay = roundCents(grossRegularPay + grossBonusPay);
  const totalTaxes = roundCents(
    federalTax + stateTax + socialSecurityTax + medicareTax + bonusTaxes
  );
  const totalNetPay = roundCents(netRegularPay + netBonusPay);
  const totalExpenses = calculateExpensesForDays(expenses, daysCount);
  const netSavings = roundCents(totalNetPay - totalExpenses);
  const savingsRate = totalNetPay > 0 ? (netSavings / totalNetPay) * 100 : 0;
  const effectiveTaxRate = totalGrossPay > 0 ? (totalTaxes / totalGrossPay) * 100 : 0;

  // Build sorted monthly timeline with cumulative savings
  let cumulativeSavings = 0;
  const monthlyExpenseBase = calculateMonthlyExpenseTotal(expenses);
  const monthlyTimeline: MonthlyProjectionPoint[] = Array.from(monthBuckets.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((b) => {
      const mYear = Number(b.monthKey.slice(0, 4));
      const mNum = Number(b.monthKey.slice(5, 7));
      const daysInFullMonth = new Date(mYear, mNum, 0).getDate();
      const mExp = roundCents(monthlyExpenseBase * (b.daysInBucket / daysInFullMonth));
      const mNet = roundCents(b.netRegular + b.netBonus);
      const mSav = roundCents(mNet - mExp);
      cumulativeSavings = roundCents(cumulativeSavings + mSav);

      return {
        monthKey: b.monthKey,
        label: b.label,
        grossRegular: roundCents(b.grossRegular),
        grossBonus: roundCents(b.grossBonus),
        netRegular: roundCents(b.netRegular),
        netBonus: roundCents(b.netBonus),
        totalNet: mNet,
        taxes: roundCents(b.taxes),
        deductions: roundCents(b.deductions),
        expenses: mExp,
        savings: mSav,
        cumulativeSavings,
        hoursWorked: roundCents(b.hoursWorked),
        hasActualData: b.hasActualData,
      };
    });

  return {
    label,
    startDate,
    endDate,
    daysCount,
    weeksEquivalent,
    actualStubsUsed,
    projectedWeeksCount: roundCents(projectedWeeksCount),
    regularHours: roundCents(regularHours),
    overtimeHours: roundCents(overtimeHours),
    totalHours: roundCents(regularHours + overtimeHours),
    grossRegularPay: roundCents(grossRegularPay),
    grossBonusPay: roundCents(grossBonusPay),
    totalGrossPay,
    federalTax: roundCents(federalTax),
    stateTax: roundCents(stateTax),
    socialSecurityTax: roundCents(socialSecurityTax),
    medicareTax: roundCents(medicareTax),
    bonusTaxes: roundCents(bonusTaxes),
    totalTaxes,
    totalDeductions: roundCents(totalDeductions),
    netRegularPay: roundCents(netRegularPay),
    netBonusPay: roundCents(netBonusPay),
    totalNetPay,
    totalExpenses,
    netSavings,
    savingsRate,
    effectiveTaxRate,
    monthlyTimeline,
    bonusesIncluded,
  };
}
