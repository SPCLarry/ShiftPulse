import {
  DeductionLine,
  EarningLine,
  ImportResult,
  Paystub,
  TaxLine,
} from '../types';

export interface PositionedTextItem {
  x: number;
  y: number;
  str: string;
}

function parseMoney(raw: string): number {
  const cleaned = raw.replace(/[$,\s]/g, '');
  const val = Number.parseFloat(cleaned);
  return Number.isFinite(val) ? val : 0;
}

function parseUsDateToIso(raw: string): string {
  const m = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return raw.trim();
  const [, mm, dd, yyyy] = m;
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

function isNumericToken(str: string): boolean {
  return /^-?\$?[\d,]+(?:\.\d+)?$/.test(str.trim());
}

/**
 * Generates a canonical deduplication ID for a paystub.
 * Primary key: DD Receipt # (unique per Paycor direct deposit/check).
 * Fallback key: normalized payDate + payPeriod + gross + net.
 */
export function buildPaystubDedupeId(stub: {
  receiptNumber?: string;
  payDate: string;
  payPeriodStart: string;
  payPeriodEnd: string;
  totalGross: number;
  netPay: number;
}): string {
  if (stub.receiptNumber && stub.receiptNumber.trim().length >= 5) {
    return `dd:${stub.receiptNumber.trim()}`;
  }
  return `comp:${stub.payDate}|${stub.payPeriodStart}|${stub.payPeriodEnd}|${stub.totalGross.toFixed(
    2
  )}|${stub.netPay.toFixed(2)}`;
}

interface TextRow {
  y: number;
  items: PositionedTextItem[];
}

function groupItemsIntoRows(items: PositionedTextItem[], yTolerance = 3): TextRow[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: TextRow[] = [];
  for (const item of sorted) {
    const existing = rows.find((r) => Math.abs(r.y - item.y) <= yTolerance);
    if (existing) {
      existing.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
  }
  return rows;
}

function nearestColumn(x: number, anchors: { key: string; x: number }[]): string {
  let best = anchors[0];
  let bestDist = Math.abs(x - best.x);
  for (let i = 1; i < anchors.length; i++) {
    const dist = Math.abs(x - anchors[i].x);
    if (dist < bestDist) {
      bestDist = dist;
      best = anchors[i];
    }
  }
  return best.key;
}

/**
 * Pure page-level Paycor paystub parser taking positioned text items.
 * Exported separately so it can be unit tested cleanly in both Node and Browser.
 */
export function parsePaycorPageItems(
  items: PositionedTextItem[],
  sourceFileName?: string
): Paystub | null {
  if (items.length === 0) return null;

  const rows = groupItemsIntoRows(items, 3);
  const fullText = rows.map((r) => r.items.map((i) => i.str).join(' ')).join('\n');

  // Verify page looks like a paystub
  if (!/Pay\s*Period|Total\s*Gross\s*Earnings|Net\s*Pay|Earnings/i.test(fullText)) {
    return null;
  }

  // Extract header metadata
  let receiptNumber: string | undefined;
  const ddReceiptMatch = fullText.match(/DD\s*RECEIPT\s*:\s*([A-Za-z0-9-]+)/i);
  const ddNumMatch = fullText.match(/Direct\s*Deposit\s*#\s*([A-Za-z0-9-]+)/i);
  const checkNumMatch = fullText.match(/Check\s*#\s*([A-Za-z0-9-]+)/i);
  receiptNumber = ddReceiptMatch?.[1] || ddNumMatch?.[1] || checkNumMatch?.[1];

  let payPeriodStart = '';
  let payPeriodEnd = '';
  const periodMatch = fullText.match(
    /Pay\s*Period\s+(\d{1,2}\/\d{1,2}\/\d{4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})/i
  );
  if (periodMatch) {
    payPeriodStart = parseUsDateToIso(periodMatch[1]);
    payPeriodEnd = parseUsDateToIso(periodMatch[2]);
  }

  let payDate = '';
  const payDateMatch = fullText.match(/Pay\s*Date\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  const topDateMatch = fullText.match(/\bDate\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  if (payDateMatch) {
    payDate = parseUsDateToIso(payDateMatch[1]);
  } else if (topDateMatch) {
    payDate = parseUsDateToIso(topDateMatch[1]);
  }

  // Employer & Employee details (located below the "THIS IS NOT A CHECK" banner, y < 530)
  const infoBannerRow = rows.find((r) =>
    r.items.some((i) => /THIS IS NOT A CHECK/i.test(i.str))
  );
  const detailsTopY = infoBannerRow ? infoBannerRow.y - 5 : 530;

  let employeeName = 'Employee';
  let employer = 'Employer';
  let employeeId: string | undefined;
  let jobTitle: string | undefined;

  const firstDetailRow = rows.find((r) => r.y < detailsTopY && r.y > detailsTopY - 40);
  if (firstDetailRow) {
    const left = firstDetailRow.items.find((i) => i.x < 250);
    const right = firstDetailRow.items.find((i) => i.x >= 250);
    if (left) employeeName = left.str;
    if (right) employer = right.str;
  }

  const empIdMatch = fullText.match(/EMPLOYEE\s*ID\s*:\s*([A-Za-z0-9-]+)/i);
  if (empIdMatch) employeeId = empIdMatch[1];

  // Job title is right beneath EMPLOYEE ID on the left column
  const empIdRow = rows.find((r) => r.items.some((i) => /EMPLOYEE\s*ID/i.test(i.str)));
  if (empIdRow) {
    const titleRow = rows.find((r) => r.y < empIdRow.y - 4 && r.y > empIdRow.y - 18);
    const titleItem = titleRow?.items.find((i) => i.x < 250 && !/DEPARTMENT/i.test(i.str));
    if (titleItem) jobTitle = titleItem.str;
  }

  // Filing status & extra withholding
  let filingStatusRaw: string | undefined;
  const fitwhRow = rows.find((r) =>
    r.items.some((i) => i.x < 250 && /^FITWH\b/i.test(i.str))
  );
  if (fitwhRow) {
    filingStatusRaw = fitwhRow.items
      .filter((i) => i.x < 280)
      .map((i) => i.str)
      .join(' ')
      .replace(/^FITWH\s*/i, '')
      .trim();
  }

  let stateCode: string | undefined;
  let stateAdditionalWithholding: number | undefined;
  const stateAddMatch = fullText.match(/([A-Z]{2})\s*-\s*Additional\s*:\s*\$?([\d,]+\.\d{2})/i);
  if (stateAddMatch) {
    stateCode = stateAddMatch[1].toUpperCase();
    stateAdditionalWithholding = parseMoney(stateAddMatch[2]);
  }

  // --- EARNINGS SECTION ---
  const earningsHeaderRow = rows.find((r) =>
    r.items.some((i) => /^Earnings$/i.test(i.str))
  );
  const totalGrossRow = rows.find((r) =>
    r.items.some((i) => /^Total\s*Gross\s*Earnings$/i.test(i.str))
  );

  const earnings: EarningLine[] = [];
  let totalGross = 0;
  let ytdGross = 0;
  let totalHoursUnit = 0;
  let ytdHoursUnit = 0;
  let totalHoursWorked = 0;
  let ytdHoursWorked = 0;

  if (earningsHeaderRow) {
    // Capture column header anchors (RATE, HOUR/UNIT, CURRENT, YTD HOUR/UNIT, YTD)
    // Header tokens might be 1-3 pts above the "Earnings" label
    const headerItems = items.filter(
      (i) => Math.abs(i.y - earningsHeaderRow.y) <= 5 && i.x > 100
    );
    const findAnchor = (regex: RegExp, fallbackX: number) => {
      const hit = headerItems.find((i) => regex.test(i.str));
      return hit ? hit.x + 15 : fallbackX;
    };
    const anchors = [
      { key: 'rate', x: findAnchor(/^RATE$/i, 180) },
      { key: 'currentHours', x: findAnchor(/^HOUR\/UNIT$/i, 268) },
      { key: 'currentAmount', x: findAnchor(/^CURRENT$/i, 390) },
      { key: 'ytdHours', x: findAnchor(/^YTD\s*HOUR\/UNIT$/i, 480) },
      { key: 'ytdAmount', x: findAnchor(/^YTD$/i, 570) },
    ];

    const bottomY = totalGrossRow ? totalGrossRow.y : earningsHeaderRow.y - 120;
    const earningRows = rows.filter(
      (r) => r.y < earningsHeaderRow.y - 4 && r.y > bottomY + 3
    );

    for (const r of earningRows) {
      const labelItems = r.items.filter((i) => i.x < 130);
      if (labelItems.length === 0) continue;
      const code = labelItems.map((i) => i.str).join(' ').trim();
      if (!code || /^Total/i.test(code)) continue;

      const line: EarningLine = {
        code,
        rate: 0,
        currentHours: 0,
        currentAmount: 0,
        ytdHours: 0,
        ytdAmount: 0,
      };

      for (const it of r.items) {
        if (it.x < 130 || !isNumericToken(it.str)) continue;
        const col = nearestColumn(it.x, anchors);
        const val = parseMoney(it.str);
        if (col === 'rate') line.rate = val;
        else if (col === 'currentHours') line.currentHours = val;
        else if (col === 'currentAmount') line.currentAmount = val;
        else if (col === 'ytdHours') line.ytdHours = val;
        else if (col === 'ytdAmount') line.ytdAmount = val;
      }

      earnings.push(line);
    }

    if (totalGrossRow) {
      const nums = totalGrossRow.items.filter((i) => i.x > 130 && isNumericToken(i.str));
      for (const n of nums) {
        const col = nearestColumn(n.x, anchors);
        if (col === 'currentAmount') totalGross = parseMoney(n.str);
        else if (col === 'ytdAmount') ytdGross = parseMoney(n.str);
      }
    }

    const hoursUnitRow = rows.find((r) =>
      r.items.some((i) => /^Total\s*Hours\/Unit$/i.test(i.str))
    );
    if (hoursUnitRow) {
      for (const n of hoursUnitRow.items.filter((i) => i.x > 130 && isNumericToken(i.str))) {
        const col = nearestColumn(n.x, anchors);
        if (col === 'currentHours') totalHoursUnit = parseMoney(n.str);
        else if (col === 'ytdHours') ytdHoursUnit = parseMoney(n.str);
      }
    }

    const hoursWorkedRow = rows.find((r) =>
      r.items.some((i) => /^Total\s*Hours\s*Worked$/i.test(i.str))
    );
    if (hoursWorkedRow) {
      for (const n of hoursWorkedRow.items.filter((i) => i.x > 130 && isNumericToken(i.str))) {
        const col = nearestColumn(n.x, anchors);
        if (col === 'currentHours') totalHoursWorked = parseMoney(n.str);
        else if (col === 'ytdHours') ytdHoursWorked = parseMoney(n.str);
      }
    }
  }

  // --- LOWER HALF: SPLIT LEFT (x < 305) & RIGHT (x >= 305) ---
  const splitX = 305;
  const lowerTopY = totalGrossRow ? totalGrossRow.y - 10 : 320;
  const leftItems = items.filter((i) => i.y < lowerTopY && i.x < splitX);
  const rightItems = items.filter((i) => i.y < lowerTopY && i.x >= splitX);
  const leftRows = groupItemsIntoRows(leftItems, 3);
  const rightRows = groupItemsIntoRows(rightItems, 3);

  // --- TIME OFF (LEFT SIDE) ---
  let ptoAvailable: number | undefined;
  let ptoAccrued: number | undefined;
  let ptoTaken: number | undefined;

  const timeOffHeader = leftRows.find((r) =>
    r.items.some((i) => /Time\s*Off/i.test(i.str))
  );
  if (timeOffHeader) {
    const tHeaderItems = leftItems.filter((i) => Math.abs(i.y - timeOffHeader.y) <= 5);
    const findT = (re: RegExp, fb: number) => {
      const h = tHeaderItems.find((i) => re.test(i.str));
      return h ? h.x + 15 : fb;
    };
    const tAnchors = [
      { key: 'accrued', x: findT(/ACCRUED/i, 145) },
      { key: 'taken', x: findT(/TAKEN/i, 210) },
      { key: 'available', x: findT(/AVAILABLE/i, 268) },
    ];
    const ptoRow = leftRows.find(
      (r) =>
        r.y < timeOffHeader.y - 4 &&
        r.items.some((i) => /^PTO$/i.test(i.str) || /Vacation/i.test(i.str))
    );
    if (ptoRow) {
      for (const n of ptoRow.items.filter((i) => i.x > 80 && isNumericToken(i.str))) {
        const col = nearestColumn(n.x, tAnchors);
        if (col === 'accrued') ptoAccrued = parseMoney(n.str);
        else if (col === 'taken') ptoTaken = parseMoney(n.str);
        else if (col === 'available') ptoAvailable = parseMoney(n.str);
      }
    }
  }

  // --- DEDUCTIONS (IF PRESENT ON EITHER LEFT OR RIGHT SIDE) ---
  const deductions: DeductionLine[] = [];
  const parseDeductionsFromSide = (sideRows: TextRow[], sideItems: PositionedTextItem[]) => {
    const dedHeader = sideRows.find((r) =>
      r.items.some((i) => /^Deductions$/i.test(i.str) || /^Pre-?Tax\s*Deductions$/i.test(i.str))
    );
    if (!dedHeader) return;
    const dHeaderItems = sideItems.filter((i) => Math.abs(i.y - dedHeader.y) <= 5);
    const curHeader = dHeaderItems.find((i) => /^CURRENT$/i.test(i.str));
    const ytdHeader = dHeaderItems.find((i) => /^YTD$/i.test(i.str));
    const dAnchors = [
      { key: 'current', x: curHeader ? curHeader.x + 15 : dedHeader.items[0].x + 155 },
      { key: 'ytd', x: ytdHeader ? ytdHeader.x + 15 : dedHeader.items[0].x + 245 },
    ];
    const belowRows = sideRows.filter((r) => r.y < dedHeader.y - 4);
    for (const r of belowRows) {
      const label = r.items
        .filter((i) => !isNumericToken(i.str))
        .map((i) => i.str)
        .join(' ')
        .trim();
      if (!label) continue;
      if (/^Total$/i.test(label) || /^Taxes$/i.test(label) || /^Time\s*Off/i.test(label)) {
        break;
      }
      let cur = 0;
      let ytd = 0;
      for (const n of r.items.filter((i) => isNumericToken(i.str))) {
        const col = nearestColumn(n.x, dAnchors);
        if (col === 'current') cur = parseMoney(n.str);
        else ytd = parseMoney(n.str);
      }
      if (cur !== 0 || ytd !== 0) {
        const isPreTax = /401|med|dental|vision|hsa|fsa|pre-?tax|health/i.test(label);
        deductions.push({ name: label, preTax: isPreTax, current: cur, ytd });
      }
    }
  };
  parseDeductionsFromSide(leftRows, leftItems);
  parseDeductionsFromSide(rightRows, rightItems);

  // --- TAXES (RIGHT SIDE) ---
  const taxes: TaxLine[] = [];
  let totalTaxes = 0;
  let ytdTaxes = 0;

  const taxesHeader = rightRows.find((r) => r.items.some((i) => /^Taxes$/i.test(i.str)));
  if (taxesHeader) {
    const txHeaderItems = rightItems.filter((i) => Math.abs(i.y - taxesHeader.y) <= 5);
    const curH = txHeaderItems.find((i) => /^CURRENT$/i.test(i.str));
    const ytdH = txHeaderItems.find((i) => /^YTD$/i.test(i.str));
    const txAnchors = [
      { key: 'current', x: curH ? curH.x + 15 : 480 },
      { key: 'ytd', x: ytdH ? ytdH.x + 15 : 570 },
    ];

    const belowTaxRows = rightRows.filter((r) => r.y < taxesHeader.y - 4);
    for (const r of belowTaxRows) {
      const label = r.items
        .filter((i) => i.x < 440 && !isNumericToken(i.str))
        .map((i) => i.str)
        .join(' ')
        .trim();
      if (!label) continue;
      if (/^Total$/i.test(label)) {
        for (const n of r.items.filter((i) => isNumericToken(i.str))) {
          const col = nearestColumn(n.x, txAnchors);
          if (col === 'current') totalTaxes = parseMoney(n.str);
          else ytdTaxes = parseMoney(n.str);
        }
        break;
      }
      if (/^Net\s*Pay|^Net\s*Direct/i.test(label)) break;

      let cur = 0;
      let ytd = 0;
      for (const n of r.items.filter((i) => isNumericToken(i.str))) {
        const col = nearestColumn(n.x, txAnchors);
        if (col === 'current') cur = parseMoney(n.str);
        else ytd = parseMoney(n.str);
      }
      taxes.push({ code: label, current: cur, ytd });
    }
  }

  // --- NET PAY ---
  let netPay = 0;
  const netPayHeader = rightRows.find((r) => r.items.some((i) => /^Net\s*Pay$/i.test(i.str)));
  if (netPayHeader) {
    const netValRow = rightRows.find(
      (r) => r.y < netPayHeader.y - 4 && r.y > netPayHeader.y - 25 && r.items.some((i) => isNumericToken(i.str))
    );
    const valItem = netValRow?.items.find((i) => isNumericToken(i.str));
    if (valItem) netPay = parseMoney(valItem.str);
  }
  if (netPay === 0) {
    const directDepMatch = fullText.match(/DIRECT\s*DEPOSIT\s*\$([\d,]+\.\d{2})/i);
    if (directDepMatch) netPay = parseMoney(directDepMatch[1]);
  }

  const totalDeductions = deductions.reduce((s, d) => s + d.current, 0);

  // Fallback calculations if summary rows were absent
  if (totalGross === 0 && earnings.length > 0) {
    totalGross = earnings.reduce((s, e) => s + e.currentAmount, 0);
  }
  if (totalTaxes === 0 && taxes.length > 0) {
    totalTaxes = taxes.reduce((s, t) => s + t.current, 0);
  }
  if (netPay === 0 && totalGross > 0) {
    netPay = Math.round((totalGross - totalTaxes - totalDeductions) * 100) / 100;
  }
  if (totalHoursUnit === 0 && earnings.length > 0) {
    totalHoursUnit = earnings.reduce((s, e) => s + e.currentHours, 0);
  }
  if (totalHoursWorked === 0 && earnings.length > 0) {
    totalHoursWorked = earnings
      .filter((e) => !/holiday|pto|vacation|sick|bereavement/i.test(e.code))
      .reduce((s, e) => s + e.currentHours, 0);
  }

  const stLine = earnings.find((e) => /^ST$/i.test(e.code) || /Regular/i.test(e.code));
  const otLine = earnings.find((e) => /^OT$/i.test(e.code));
  const baseRate =
    stLine && stLine.rate > 0
      ? stLine.rate
      : otLine && otLine.rate > 0
      ? Math.round((otLine.rate / 1.5) * 100) / 100
      : 26;

  if (!payDate && !payPeriodEnd && totalGross === 0) {
    return null;
  }

  const id = buildPaystubDedupeId({
    receiptNumber,
    payDate,
    payPeriodStart,
    payPeriodEnd,
    totalGross,
    netPay,
  });

  return {
    id,
    receiptNumber,
    employer,
    employeeName,
    employeeId,
    jobTitle,
    payPeriodStart: payPeriodStart || payDate,
    payPeriodEnd: payPeriodEnd || payDate,
    payDate: payDate || payPeriodEnd,
    filingStatusRaw,
    stateCode,
    stateAdditionalWithholding,
    earnings,
    totalGross,
    ytdGross,
    totalHoursUnit,
    ytdHoursUnit,
    totalHoursWorked,
    ytdHoursWorked,
    ptoAvailable,
    ptoAccrued,
    ptoTaken,
    taxes,
    totalTaxes,
    ytdTaxes,
    deductions,
    totalDeductions,
    netPay,
    baseRate,
    sourceFileName,
    importedAt: new Date().toISOString(),
  };
}

/**
 * Deduplicates newly parsed paystubs against existing stubs AND within the same PDF.
 */
export function mergeUniquePaystubs(
  existingStubs: Paystub[],
  parsedStubs: Paystub[]
): {
  merged: Paystub[];
  addedStubs: Paystub[];
  skippedStubs: Paystub[];
} {
  const seenIds = new Set<string>(existingStubs.map((s) => s.id));
  // Also build secondary fingerprint set in case one stub lacked receiptNumber
  const seenComposites = new Set<string>(
    existingStubs.map(
      (s) => `${s.payDate}|${s.payPeriodStart}|${s.payPeriodEnd}|${s.totalGross.toFixed(2)}`
    )
  );

  const addedStubs: Paystub[] = [];
  const skippedStubs: Paystub[] = [];

  for (const stub of parsedStubs) {
    const composite = `${stub.payDate}|${stub.payPeriodStart}|${stub.payPeriodEnd}|${stub.totalGross.toFixed(
      2
    )}`;
    if (seenIds.has(stub.id) || seenComposites.has(composite)) {
      skippedStubs.push(stub);
    } else {
      seenIds.add(stub.id);
      seenComposites.add(composite);
      addedStubs.push(stub);
    }
  }

  const merged = [...existingStubs, ...addedStubs].sort((a, b) =>
    b.payDate.localeCompare(a.payDate)
  );

  return { merged, addedStubs, skippedStubs };
}

let workerInitialized = false;

/**
 * Browser-safe PDF paystub parser using locally bundled pdfjs-dist worker (100% offline PWA compatible).
 */
export async function parsePdfBuffer(
  data: Uint8Array,
  fileName: string,
  existingStubs: Paystub[]
): Promise<{ result: ImportResult; mergedStubs: Paystub[] }> {
  const pdfjs = await import('pdfjs-dist');

  if (!workerInitialized && typeof window !== 'undefined') {
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    workerInitialized = true;
  }

  const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true });
  const doc = await loadingTask.promise;

  const parsedStubs: Paystub[] = [];
  const warnings: string[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items: PositionedTextItem[] = [];
    for (const rawItem of content.items) {
      if ('str' in rawItem && rawItem.str && rawItem.str.trim()) {
        items.push({
          x: Math.round(rawItem.transform[4]),
          y: Math.round(rawItem.transform[5]),
          str: rawItem.str.trim(),
        });
      }
    }

    const stub = parsePaycorPageItems(items, fileName);
    if (stub) {
      parsedStubs.push(stub);
    } else {
      warnings.push(`Page ${p} did not match a recognized paystub layout and was skipped.`);
    }
  }

  const { merged, addedStubs, skippedStubs } = mergeUniquePaystubs(existingStubs, parsedStubs);

  return {
    mergedStubs: merged,
    result: {
      fileName,
      pagesScanned: doc.numPages,
      stubsFound: parsedStubs.length,
      uniqueAdded: addedStubs.length,
      duplicatesSkipped: skippedStubs.length,
      addedStubs,
      skippedStubs,
      warnings,
    },
  };
}
