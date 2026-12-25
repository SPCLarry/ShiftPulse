import { AppState, FilingStatus, Paystub } from '../types';
import { APP_SCHEMA_VERSION, createDefaultAppState } from './defaults';

const STORAGE_KEY = 'shiftpulse_app_state_v1';

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultAppState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return hydrateAppState(parsed);
  } catch {
    return createDefaultAppState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    const next: AppState = {
      ...state,
      schemaVersion: APP_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.error('Failed to save ShiftPulse state to localStorage:', err);
  }
}

export function clearAppState(): AppState {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return createDefaultAppState();
}

export function hydrateAppState(partial: Partial<AppState>): AppState {
  const def = createDefaultAppState();
  return {
    schemaVersion: APP_SCHEMA_VERSION,
    updatedAt: partial.updatedAt || new Date().toISOString(),
    settings: {
      ...def.settings,
      ...(partial.settings || {}),
    },
    schedule: {
      ...def.schedule,
      ...(partial.schedule || {}),
      days: {
        ...def.schedule.days,
        ...(partial.schedule?.days || {}),
      },
    },
    taxProfile: {
      ...def.taxProfile,
      ...(partial.taxProfile || {}),
      deductions: Array.isArray(partial.taxProfile?.deductions)
        ? partial.taxProfile.deductions
        : def.taxProfile.deductions,
    },
    bonusConfig: {
      ...def.bonusConfig,
      ...(partial.bonusConfig || {}),
      rules:
        Array.isArray(partial.bonusConfig?.rules) && partial.bonusConfig.rules.length > 0
          ? partial.bonusConfig.rules
          : def.bonusConfig.rules,
    },
    paystubs: Array.isArray(partial.paystubs) ? partial.paystubs : [],
    expenses: Array.isArray(partial.expenses) ? partial.expenses : [],
    savingsGoals: Array.isArray(partial.savingsGoals) ? partial.savingsGoals : [],
    savedScenarios: Array.isArray(partial.savedScenarios) ? partial.savedScenarios : [],
  };
}

export interface BackupEnvelope {
  app: 'ShiftPulse';
  exportedAt: string;
  schemaVersion: number;
  state: AppState;
}

export function createBackupJson(state: AppState): string {
  const envelope: BackupEnvelope = {
    app: 'ShiftPulse',
    exportedAt: new Date().toISOString(),
    schemaVersion: APP_SCHEMA_VERSION,
    state,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseBackupJson(rawText: string): { ok: true; state: AppState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'File does not contain valid JSON object data.' };
    }

    // Support both wrapped BackupEnvelope and raw AppState
    const candidate: Partial<AppState> =
      parsed.app === 'ShiftPulse' && parsed.state ? parsed.state : parsed;

    if (!candidate.settings && !candidate.schedule && !Array.isArray(candidate.paystubs)) {
      return {
        ok: false,
        error: 'Unrecognized backup format. Please select a ShiftPulse backup (.json) file.',
      };
    }

    const hydrated = hydrateAppState(candidate);
    return { ok: true, state: hydrated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Could not parse backup file.',
    };
  }
}

/**
 * Calibrates settings & tax profile from the latest imported paystub when auto-calibrate is enabled.
 */
export function calibrateStateFromPaystubs(state: AppState, stubs: Paystub[]): AppState {
  if (!state.settings.autoCalibrateFromStubs || stubs.length === 0) {
    return { ...state, paystubs: stubs };
  }

  const sorted = [...stubs].sort((a, b) => b.payDate.localeCompare(a.payDate));
  const latest = sorted[0];
  const earliest = sorted[sorted.length - 1];

  let filingStatus: FilingStatus = state.taxProfile.filingStatus;
  if (latest.filingStatusRaw) {
    if (/married\s*filing\s*joint/i.test(latest.filingStatusRaw)) {
      filingStatus = 'married';
    } else if (/head\s*of\s*household/i.test(latest.filingStatusRaw)) {
      filingStatus = 'head_of_household';
    } else if (/single/i.test(latest.filingStatusRaw)) {
      filingStatus = 'single';
    }
  }

  return {
    ...state,
    paystubs: sorted,
    settings: {
      ...state.settings,
      baseHourlyRate: latest.baseRate > 0 ? latest.baseRate : state.settings.baseHourlyRate,
      employeeStartDate:
        earliest.payPeriodStart && earliest.payPeriodStart < state.settings.employeeStartDate
          ? earliest.payPeriodStart
          : state.settings.employeeStartDate,
    },
    taxProfile: {
      ...state.taxProfile,
      filingStatus,
      stateCode: latest.stateCode || state.taxProfile.stateCode,
      stateAdditionalWeekly:
        latest.stateAdditionalWithholding != null
          ? latest.stateAdditionalWithholding
          : state.taxProfile.stateAdditionalWeekly,
    },
  };
}
