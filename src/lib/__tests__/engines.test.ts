import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  mergeUniquePaystubs,
  parsePaycorPageItems,
  PositionedTextItem,
} from '../pdfParser';
import { createDefaultAppState, createPresetSchedules } from '../defaults';
import { calculatePaycheckTaxes } from '../taxEngine';
import {
  calculateBreakEvenHours,
  calculatePeriodProjection,
  calculateWeeklyHoursBreakdown,
} from '../payEngine';
import { calculateBonusForEarnedYear } from '../bonusEngine';
import { createBackupJson, parseBackupJson } from '../storage';

const REAL_PDF_PATH =
  'C:/Users/Lawrene Quick/.t3/userdata/attachments/bf04142b-7b05-4db8-905c-51ab1bf34323-28680796-5fc9-4a0f-b373-3dc159f7b672-pdf.pdf';

async function loadRealPaystubs() {
  const data = new Uint8Array(fs.readFileSync(REAL_PDF_PATH));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  const stubs = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items: PositionedTextItem[] = [];
    for (const raw of content.items) {
      if ('str' in raw && raw.str && raw.str.trim()) {
        items.push({
          x: Math.round(raw.transform[4]),
          y: Math.round(raw.transform[5]),
          str: raw.str.trim(),
        });
      }
    }
    const stub = parsePaycorPageItems(items, 'AllPayStubs.pdf');
    if (stub) stubs.push(stub);
  }
  return stubs;
}

describe('Paycor PDF Parser + Deduplication + Tax Engine against REAL AllPayStubs.pdf', () => {
  it('parses all 6 paystubs from AllPayStubs.pdf with exact earnings, hours, PTO, taxes, and net pay', async () => {
    if (!fs.existsSync(REAL_PDF_PATH)) return;
    const stubs = await loadRealPaystubs();
    expect(stubs).toHaveLength(6);

    // Page 1: 12/24/2026
    const p1 = stubs[0];
    expect(p1.receiptNumber).toBe('1081324177');
    expect(p1.payDate).toBe('2026-12-24');
    expect(p1.payPeriodStart).toBe('2026-12-14');
    expect(p1.payPeriodEnd).toBe('2026-12-20');
    expect(p1.totalGross).toBe(1634.75);
    expect(p1.ytdGross).toBe(9386.0);
    expect(p1.totalHoursWorked).toBe(55.25);
    expect(p1.ytdHoursWorked).toBe(290.75);
    expect(p1.ytdHoursUnit).toBe(314.75);
    expect(p1.ptoAvailable).toBe(23.86);
    expect(p1.totalTaxes).toBe(383.89);
    expect(p1.netPay).toBe(1250.86);
    expect(p1.baseRate).toBe(26);
    expect(p1.stateAdditionalWithholding).toBe(10);

    // Holiday row on Page 1 must have 0 current hours and 24 YTD hours!
    const p1Holiday = p1.earnings.find((e) => e.code === 'Holiday');
    expect(p1Holiday?.currentHours).toBe(0);
    expect(p1Holiday?.currentAmount).toBe(0);
    expect(p1Holiday?.ytdHours).toBe(24);
    expect(p1Holiday?.ytdAmount).toBe(624);

    // Page 4: 12/04/2026 (has 16h Holiday current!)
    const p4 = stubs[3];
    expect(p4.payDate).toBe('2026-12-04');
    expect(p4.totalHoursUnit).toBe(47.5);
    expect(p4.totalHoursWorked).toBe(31.5);
    expect(p4.netPay).toBe(1020.93);
    const p4Holiday = p4.earnings.find((e) => e.code === 'Holiday');
    expect(p4Holiday?.currentHours).toBe(16);
    expect(p4Holiday?.currentAmount).toBe(416);

    // Page 6: 11/20/2026
    const p6 = stubs[5];
    expect(p6.payDate).toBe('2026-11-20');
    expect(p6.totalGross).toBe(1205.75);
    expect(p6.netPay).toBe(961.74);
  });

  it('deduplicates repeated PDF imports and partial overlaps accurately', async () => {
    if (!fs.existsSync(REAL_PDF_PATH)) return;
    const stubs = await loadRealPaystubs();

    // First import of 2 stubs
    const first = mergeUniquePaystubs([], stubs.slice(0, 2));
    expect(first.addedStubs).toHaveLength(2);
    expect(first.skippedStubs).toHaveLength(0);

    // Re-importing the full 6-stub PDF should only add the 4 new unique ones and skip 2 duplicates
    const second = mergeUniquePaystubs(first.merged, stubs);
    expect(second.addedStubs).toHaveLength(4);
    expect(second.skippedStubs).toHaveLength(2);
    expect(second.merged).toHaveLength(6);

    // Importing full 6-stub PDF again should add 0 and skip all 6
    const third = mergeUniquePaystubs(second.merged, stubs);
    expect(third.addedStubs).toHaveLength(0);
    expect(third.skippedStubs).toHaveLength(6);
  });

  it('matches real FITWH, MED, SOC, MO, and Net Pay on ALL 6 paystubs to the EXACT penny ($0.00 error)', async () => {
    if (!fs.existsSync(REAL_PDF_PATH)) return;
    const stubs = await loadRealPaystubs();
    const state = createDefaultAppState();

    for (const stub of stubs) {
      const calc = calculatePaycheckTaxes(
        {
          grossPay: stub.totalGross,
          regularHours: 40,
          overtimeHours: Math.max(0, stub.totalHoursUnit - 40),
          regularPay: stub.totalGross,
          overtimePay: 0,
        },
        state.taxProfile
      );

      const actualFit = stub.taxes.find((t) => t.code === 'FITWH')?.current ?? 0;
      const actualMed = stub.taxes.find((t) => t.code === 'MED')?.current ?? 0;
      const actualSoc = stub.taxes.find((t) => t.code === 'SOC')?.current ?? 0;
      const actualMo = stub.taxes.find((t) => t.code === 'MO')?.current ?? 0;

      expect(calc.federalTax).toBeCloseTo(actualFit, 2);
      expect(calc.medicareTax).toBeCloseTo(actualMed, 2);
      expect(calc.socialSecurityTax).toBeCloseTo(actualSoc, 2);
      expect(calc.stateTax).toBeCloseTo(actualMo, 2);
      expect(calc.totalTaxes).toBeCloseTo(stub.totalTaxes, 2);
      expect(calc.netPay).toBeCloseTo(stub.netPay, 2);
    }
  });
});

describe('Shift Schedule, Daily/Weekly OT, Bonus Tiers, Projections & Backup', () => {
  it('calculates daily >8h OT, unpaid 30m lunch, and weekly >40h ST OT accurately', () => {
    const presets = createPresetSchedules();

    // Standard week: Sun-Wed 12.25h clock - 0.5h lunch = 11.75h paid (8 ST + 3.75 OT) * 4 = 32 ST + 15 OT; Thu 8.5h - 0.5h = 8 ST => 40 ST + 15 OT = 55h
    const std = calculateWeeklyHoursBreakdown(presets.standard.schedule, 26);
    expect(std.regularHours).toBe(40);
    expect(std.overtimeHours).toBe(15);
    expect(std.totalHours).toBe(55);
    expect(std.days.sun.paidHours).toBe(11.75);
    expect(std.days.sun.dailyOtHours).toBe(3.75);

    // Heavy OT week: adds Thu +2h daily OT (10h paid) + Fri 7h paid (all weekly OT because 40 ST already met!)
    const heavy = calculateWeeklyHoursBreakdown(presets.heavyOt.schedule, 26);
    expect(heavy.regularHours).toBe(40);
    expect(heavy.overtimeHours).toBe(24); // 15 + 2 + 7
    expect(heavy.days.fri.weeklyOtHours).toBe(7);

    // 10h shifts preset: Sun-Wed 10h clock - 0.5h lunch = 9.5h paid (8 ST + 1.5 OT) * 4 = 32 ST + 6 OT; Thu 8h = 8 ST => 40 ST + 6 OT = 46h
    const tens = calculateWeeklyHoursBreakdown(presets.tens.schedule, 26);
    expect(tens.regularHours).toBe(40);
    expect(tens.overtimeHours).toBe(6);
    expect(tens.totalHours).toBe(46);
  });

  it('calculates tiered April bonus (2026=50%, 2027=75%, 2028=100%, 2029=125%) with supplemental taxes', async () => {
    const state = createDefaultAppState();
    const stubs = fs.existsSync(REAL_PDF_PATH) ? await loadRealPaystubs() : [];

    const b2026 = calculateBonusForEarnedYear({
      earnedYear: 2026,
      baseRate: 26,
      schedule: state.schedule,
      taxProfile: state.taxProfile,
      bonusConfig: state.bonusConfig,
      paystubs: stubs,
      employeeStartDate: '2026-11-09',
    });

    expect(b2026.percentage).toBe(50);
    expect(b2026.payoutDate).toBe('2027-04-15');
    if (stubs.length > 0) {
      expect(b2026.actualHoursWorked).toBe(290.75);
    }
    expect(b2026.grossBonus).toBeCloseTo(26 * b2026.totalHoursUsed * 0.5, 2);
    expect(b2026.federalTax).toBeCloseTo(b2026.grossBonus * 0.22, 2);
    expect(b2026.stateTax).toBeCloseTo(b2026.grossBonus * 0.047, 2);
    expect(b2026.netBonus).toBeLessThan(b2026.grossBonus);

    const b2027 = calculateBonusForEarnedYear({
      earnedYear: 2027,
      baseRate: 26,
      schedule: state.schedule,
      taxProfile: state.taxProfile,
      bonusConfig: state.bonusConfig,
      paystubs: [],
      employeeStartDate: '2026-11-09',
    });
    expect(b2027.percentage).toBe(75);
    expect(b2027.payoutYear).toBe(2028);
    expect(b2027.totalHoursUsed).toBeGreaterThan(2800);
  });

  it('includes April 2027 bonus in annual 2027 projection only when bonus toggle is ON', () => {
    const state = createDefaultAppState();
    const withBonus = calculatePeriodProjection({
      label: '2027 Annual',
      startDate: '2027-01-01',
      endDate: '2027-12-31',
      baseRate: 26,
      schedule: state.schedule,
      taxProfile: state.taxProfile,
      bonusConfig: state.bonusConfig,
      includeBonus: true,
      expenses: [],
      paystubs: [],
      employeeStartDate: '2026-11-09',
    });

    const withoutBonus = calculatePeriodProjection({
      label: '2027 Annual',
      startDate: '2027-01-01',
      endDate: '2027-12-31',
      baseRate: 26,
      schedule: state.schedule,
      taxProfile: state.taxProfile,
      bonusConfig: state.bonusConfig,
      includeBonus: false,
      expenses: [],
      paystubs: [],
      employeeStartDate: '2026-11-09',
    });

    expect(withBonus.grossBonusPay).toBeGreaterThan(0);
    expect(withoutBonus.grossBonusPay).toBe(0);
    expect(withBonus.totalNetPay).toBeGreaterThan(withoutBonus.totalNetPay);
    expect(withBonus.monthlyTimeline).toHaveLength(12);
    expect(withBonus.monthlyTimeline[3].grossBonus).toBeGreaterThan(0); // April
  });

  it('solves true worst-case straight-time break-even hours with progressive taxes (no OT inflation)', () => {
    const state = createDefaultAppState();
    const res = calculateBreakEvenHours({
      monthlyExpenses: 2800,
      baseRate: 26,
      schedule: state.schedule,
      taxProfile: state.taxProfile,
    });

    // Avg month ($646.15/wk): ~30.3h straight time, no OT needed
    expect(res.avgMonthHours).toBeGreaterThan(30);
    expect(res.avgMonthHours).toBeLessThan(31);
    expect(res.avgMonthRequiresOt).toBe(false);

    // Strict 4-paycheck month ($700/wk): ~33.1h straight time, still no OT needed
    expect(res.fourWeekMonthHours).toBeGreaterThan(32.5);
    expect(res.fourWeekMonthHours).toBeLessThan(33.5);
    expect(res.fourWeekRequiresOt).toBe(false);

    // 40h straight-time paycheck is well above $700/wk
    expect(res.fortyHourNetWeekly).toBeCloseTo(836.56, 2);
  });

  it('round-trips full backup JSON export and import safely', () => {
    const state = createDefaultAppState();
    state.settings.baseHourlyRate = 27.5;
    const json = createBackupJson(state);
    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.settings.baseHourlyRate).toBe(27.5);
    }
  });
});
