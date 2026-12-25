export type FilingStatus = 'single' | 'married' | 'head_of_household';

export type DayOfWeek = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export const DAYS_ORDER: DayOfWeek[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const DAY_LABELS: Record<DayOfWeek, { short: string; full: string; note?: string }> = {
  sun: { short: 'Sun', full: 'Sunday Night', note: 'Workweek Mon' },
  mon: { short: 'Mon', full: 'Monday Night' },
  tue: { short: 'Tue', full: 'Tuesday Night' },
  wed: { short: 'Wed', full: 'Wednesday Night' },
  thu: { short: 'Thu', full: 'Thursday Night' },
  fri: { short: 'Fri', full: 'Friday Night', note: 'Optional OT' },
  sat: { short: 'Sat', full: 'Saturday Night' },
};

export interface EarningLine {
  code: string; // e.g., 'ST', 'OT', 'Holiday', 'PTO', 'Bonus'
  rate: number;
  currentHours: number;
  currentAmount: number;
  ytdHours: number;
  ytdAmount: number;
}

export interface TaxLine {
  code: string; // e.g., 'FITWH', 'MED', 'SOC', 'MO'
  current: number;
  ytd: number;
}

export interface DeductionLine {
  name: string;
  preTax: boolean;
  current: number;
  ytd: number;
}

export interface Paystub {
  id: string; // Unique canonical key for deduplication
  receiptNumber?: string; // DD RECEIPT / Direct Deposit #
  employer: string;
  employeeName: string;
  employeeId?: string;
  jobTitle?: string;
  payPeriodStart: string; // YYYY-MM-DD
  payPeriodEnd: string; // YYYY-MM-DD
  payDate: string; // YYYY-MM-DD
  filingStatusRaw?: string;
  stateCode?: string;
  stateAdditionalWithholding?: number;
  earnings: EarningLine[];
  totalGross: number;
  ytdGross: number;
  totalHoursUnit: number;
  ytdHoursUnit: number;
  totalHoursWorked: number;
  ytdHoursWorked: number;
  ptoAvailable?: number;
  ptoAccrued?: number;
  ptoTaken?: number;
  taxes: TaxLine[];
  totalTaxes: number;
  ytdTaxes: number;
  deductions: DeductionLine[];
  totalDeductions: number;
  netPay: number;
  baseRate: number;
  sourceFileName?: string;
  importedAt: string;
}

export interface ImportResult {
  fileName: string;
  pagesScanned: number;
  stubsFound: number;
  uniqueAdded: number;
  duplicatesSkipped: number;
  addedStubs: Paystub[];
  skippedStubs: Paystub[];
  warnings: string[];
}

export interface DayShiftConfig {
  enabled: boolean;
  clockHours: number; // Total time at work (e.g., 12.25 for 6:00pm - 6:15am)
  unpaidLunchMinutes: number; // e.g., 30 min unpaid lunch
  startTimeLabel?: string; // Optional display like "6:00 PM"
}

export interface WeeklySchedule {
  days: Record<DayOfWeek, DayShiftConfig>;
  dailyOtThreshold: number; // Hours worked per day before 1.5x OT kicks in (8)
  weeklyOtThreshold: number; // Straight-time hours per week before 1.5x OT kicks in (40)
  otMultiplier: number; // 1.5
  autoLunchMinShiftHours: number; // Apply lunch only if clockHours >= this (default 6)
}

export interface RecurringDeduction {
  id: string;
  name: string;
  type: 'flat_per_paycheck' | 'percent_of_gross';
  amount: number; // Dollars or percent (e.g. 5 for 5%)
  preTax: boolean; // Reduces federal/state taxable income
  ficaExempt: boolean; // e.g., Sec 125 health/dental/vision are FICA-exempt; 401k is NOT
  enabled: boolean;
}

export interface TaxProfile {
  filingStatus: FilingStatus;
  stateCode: string; // 'MO'
  stateTopRate: number; // 0.047 for 2026 Missouri
  stateStandardDeduction: number; // 16100 for 2026 MO Single
  stateBracketOffsetAnnual: number; // 179.30 MO graduated bracket offset
  stateAdditionalWeekly: number; // 10.00 (from real paystub!)
  federalAdditionalWeekly: number; // 0.00
  federalSupplementalRate: number; // 0.22 (IRS flat supplemental bonus rate)
  stateSupplementalRate: number; // 0.047 (MO supplemental bonus rate)
  socialSecurityRate: number; // 0.062
  socialSecurityWageCap: number; // 184500 (2026 est.)
  medicareRate: number; // 0.0145
  additionalMedicareRate: number; // 0.009 (above $200k)
  payPeriodsPerYear: number; // 52 (weekly)
  deductions: RecurringDeduction[];
}

export interface BonusYearRule {
  earnedYear: number; // e.g., 2026
  payoutYear: number; // e.g., 2027
  payoutMonth: number; // 4 = April
  percentage: number; // 50, 75, 100, 125
  goalMet: boolean;
  includeHolidayInHours: boolean; // Usually false (hours worked only)
  manualHoursOverride?: number | null; // Optional override
}

export interface BonusConfig {
  enabledByDefault: boolean;
  payoutMonth: number; // 4 = April
  payoutDay: number; // 15 = mid-April
  defaultFuturePercentage: number; // 125 for years beyond explicit list
  rules: BonusYearRule[];
}

export type ExpenseFrequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annual';

export type ExpenseCategory =
  | 'Housing'
  | 'Utilities'
  | 'Food & Groceries'
  | 'Auto & Fuel'
  | 'Debt & Loans'
  | 'Insurance'
  | 'Subscriptions'
  | 'Personal'
  | 'Savings & Investing'
  | 'Other';

export interface RecurringExpense {
  id: string;
  name: string;
  category: ExpenseCategory;
  amount: number;
  frequency: ExpenseFrequency;
  enabled: boolean;
  notes?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string;
  color: string;
}

export interface SavedScenario {
  id: string;
  name: string;
  description: string;
  baseRate: number;
  schedule: WeeklySchedule;
  createdAt: string;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  baseHourlyRate: number;
  autoCalibrateFromStubs: boolean;
  includeBonusInProjections: boolean;
  currency: string;
  employeeStartDate: string; // e.g. '2026-11-09'
}

export interface AppState {
  schemaVersion: number;
  updatedAt: string;
  settings: AppSettings;
  schedule: WeeklySchedule;
  taxProfile: TaxProfile;
  bonusConfig: BonusConfig;
  paystubs: Paystub[];
  expenses: RecurringExpense[];
  savingsGoals: SavingsGoal[];
  savedScenarios: SavedScenario[];
}

export interface PaycheckBreakdown {
  grossPay: number;
  regularHours: number;
  overtimeHours: number;
  totalHours: number;
  regularPay: number;
  overtimePay: number;
  preTaxDeductions: number;
  postTaxDeductions: number;
  ficaExemptDeductions: number;
  federalTax: number;
  stateTax: number;
  socialSecurityTax: number;
  medicareTax: number;
  totalTaxes: number;
  netPay: number;
  effectiveTaxRate: number;
  marginalFederalRate: number;
}

export interface BonusEstimate {
  earnedYear: number;
  payoutYear: number;
  payoutDate: string; // YYYY-MM-DD
  percentage: number;
  goalMet: boolean;
  actualHoursWorked: number;
  projectedRemainingHours: number;
  totalHoursUsed: number;
  baseRateUsed: number;
  grossBonus: number;
  federalTax: number;
  stateTax: number;
  socialSecurityTax: number;
  medicareTax: number;
  totalTaxes: number;
  netBonus: number;
  effectiveTaxRate: number;
}

export interface PeriodProjection {
  label: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  weeksEquivalent: number;
  actualStubsUsed: number;
  projectedWeeksCount: number;
  regularHours: number;
  overtimeHours: number;
  totalHours: number;
  grossRegularPay: number;
  grossBonusPay: number;
  totalGrossPay: number;
  federalTax: number;
  stateTax: number;
  socialSecurityTax: number;
  medicareTax: number;
  bonusTaxes: number;
  totalTaxes: number;
  totalDeductions: number;
  netRegularPay: number;
  netBonusPay: number;
  totalNetPay: number;
  totalExpenses: number;
  netSavings: number;
  savingsRate: number; // % of totalNetPay
  effectiveTaxRate: number; // % of totalGrossPay
  monthlyTimeline: MonthlyProjectionPoint[];
  bonusesIncluded: BonusEstimate[];
}

export interface MonthlyProjectionPoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g., "Jan '27"
  grossRegular: number;
  grossBonus: number;
  netRegular: number;
  netBonus: number;
  totalNet: number;
  taxes: number;
  deductions: number;
  expenses: number;
  savings: number;
  cumulativeSavings: number;
  hoursWorked: number;
  hasActualData: boolean;
}
