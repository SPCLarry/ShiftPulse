import { AppState, BonusConfig, TaxProfile, WeeklySchedule } from '../types';

export const APP_SCHEMA_VERSION = 1;

export function createDefaultSchedule(): WeeklySchedule {
  // User's typical ~55h/week night shift schedule:
  // Sun-Wed: 6:00pm - 6:15am = 12.25h clock - 30m unpaid lunch = 11.75h paid (8 ST + 3.75 OT)
  // Thu: 8.5h clock - 30m unpaid lunch = 8.0h paid (8 ST + 0 OT)
  // Fri: optional OT (disabled by default, easily toggled to 6-8h)
  // Sat: off
  return {
    days: {
      sun: { enabled: true, clockHours: 12.25, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      mon: { enabled: true, clockHours: 12.25, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      tue: { enabled: true, clockHours: 12.25, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      wed: { enabled: true, clockHours: 12.25, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      thu: { enabled: true, clockHours: 8.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      fri: { enabled: false, clockHours: 7.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      sat: { enabled: false, clockHours: 0, unpaidLunchMinutes: 0 },
    },
    dailyOtThreshold: 8,
    weeklyOtThreshold: 40,
    otMultiplier: 1.5,
    autoLunchMinShiftHours: 6,
  };
}

export function createPresetSchedules(): Record<
  string,
  { name: string; description: string; schedule: WeeklySchedule }
> {
  const standard = createDefaultSchedule();

  const tenHourShifts: WeeklySchedule = {
    ...createDefaultSchedule(),
    days: {
      sun: { enabled: true, clockHours: 10, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      mon: { enabled: true, clockHours: 10, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      tue: { enabled: true, clockHours: 10, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      wed: { enabled: true, clockHours: 10, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      thu: { enabled: true, clockHours: 8.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      fri: { enabled: false, clockHours: 0, unpaidLunchMinutes: 0 },
      sat: { enabled: false, clockHours: 0, unpaidLunchMinutes: 0 },
    },
  };

  const heavyOt: WeeklySchedule = {
    ...createDefaultSchedule(),
    days: {
      sun: { enabled: true, clockHours: 12.25, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      mon: { enabled: true, clockHours: 12.25, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      tue: { enabled: true, clockHours: 12.25, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      wed: { enabled: true, clockHours: 12.25, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      thu: { enabled: true, clockHours: 10.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      fri: { enabled: true, clockHours: 7.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      sat: { enabled: false, clockHours: 0, unpaidLunchMinutes: 0 },
    },
  };

  const baseForty: WeeklySchedule = {
    ...createDefaultSchedule(),
    days: {
      sun: { enabled: true, clockHours: 8.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      mon: { enabled: true, clockHours: 8.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      tue: { enabled: true, clockHours: 8.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      wed: { enabled: true, clockHours: 8.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      thu: { enabled: true, clockHours: 8.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
      fri: { enabled: false, clockHours: 0, unpaidLunchMinutes: 0 },
      sat: { enabled: false, clockHours: 0, unpaidLunchMinutes: 0 },
    },
  };

  return {
    standard: {
      name: 'Standard 55h Week (12s + Thu 8h)',
      description: 'Sun–Wed 6:00 PM–6:15 AM (11.75h paid), Thu 8h paid',
      schedule: standard,
    },
    tens: {
      name: 'Reduced 10h Shifts (46h)',
      description: 'Sun–Wed 10h clock (9.5h paid) + Thu 8h paid — compare vs 12s',
      schedule: tenHourShifts,
    },
    heavyOt: {
      name: 'Heavy OT Week (64h)',
      description: 'Sun–Wed 11.75h paid + Thu 10h paid + Fri 7h paid OT',
      schedule: heavyOt,
    },
    baseForty: {
      name: 'Straight 40h (No OT)',
      description: 'Five 8-hour paid shifts, zero overtime baseline',
      schedule: baseForty,
    },
  };
}

export function createDefaultTaxProfile(): TaxProfile {
  // Calibrated to exact 2026 IRS Pub 15-T + 2026 Missouri withholding (Single + $10 extra MO)
  return {
    filingStatus: 'single',
    stateCode: 'MO',
    stateTopRate: 0.047,
    stateStandardDeduction: 16100,
    stateBracketOffsetAnnual: 179.3,
    stateAdditionalWeekly: 10,
    federalAdditionalWeekly: 0,
    federalSupplementalRate: 0.22,
    stateSupplementalRate: 0.047,
    socialSecurityRate: 0.062,
    socialSecurityWageCap: 184500,
    medicareRate: 0.0145,
    additionalMedicareRate: 0.009,
    payPeriodsPerYear: 52,
    deductions: [],
  };
}

export function createDefaultBonusConfig(): BonusConfig {
  return {
    enabledByDefault: true,
    payoutMonth: 4, // April
    payoutDay: 15,
    defaultFuturePercentage: 125,
    rules: [
      {
        earnedYear: 2026,
        payoutYear: 2027,
        payoutMonth: 4,
        percentage: 50,
        goalMet: true,
        includeHolidayInHours: false,
        manualHoursOverride: null,
      },
      {
        earnedYear: 2027,
        payoutYear: 2028,
        payoutMonth: 4,
        percentage: 75,
        goalMet: true,
        includeHolidayInHours: false,
        manualHoursOverride: null,
      },
      {
        earnedYear: 2028,
        payoutYear: 2029,
        payoutMonth: 4,
        percentage: 100,
        goalMet: true,
        includeHolidayInHours: false,
        manualHoursOverride: null,
      },
      {
        earnedYear: 2029,
        payoutYear: 2030,
        payoutMonth: 4,
        percentage: 125,
        goalMet: true,
        includeHolidayInHours: false,
        manualHoursOverride: null,
      },
    ],
  };
}

export function createDefaultAppState(): AppState {
  return {
    schemaVersion: APP_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    settings: {
      theme: 'dark',
      baseHourlyRate: 26,
      autoCalibrateFromStubs: true,
      includeBonusInProjections: true,
      currency: 'USD',
      employeeStartDate: '2026-11-09',
    },
    schedule: createDefaultSchedule(),
    taxProfile: createDefaultTaxProfile(),
    bonusConfig: createDefaultBonusConfig(),
    paystubs: [],
    expenses: [],
    savingsGoals: [],
    savedScenarios: [],
  };
}
