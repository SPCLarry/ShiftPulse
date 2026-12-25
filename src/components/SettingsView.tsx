import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileJson,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppSettings,
  AppState,
  FilingStatus,
  RecurringDeduction,
  TaxProfile,
  WeeklySchedule,
} from '../types';
import { createBackupJson, parseBackupJson } from '../lib/storage';

interface SettingsViewProps {
  state: AppState;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateTaxProfile: (patch: Partial<TaxProfile>) => void;
  onUpdateSchedule: (schedule: WeeklySchedule) => void;
  onRestoreBackup: (nextState: AppState) => void;
  onClearPaystubsOnly: () => void;
  onResetAllData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onUpdateSettings,
  onUpdateTaxProfile,
  onUpdateSchedule,
  onRestoreBackup,
  onClearPaystubsOnly,
  onResetAllData,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Deductions form
  const [dedName, setDedName] = useState('');
  const [dedType, setDedType] = useState<'flat_per_paycheck' | 'percent_of_gross'>(
    'flat_per_paycheck'
  );
  const [dedAmount, setDedAmount] = useState('');
  const [dedPreTax, setDedPreTax] = useState(true);
  const [dedFicaExempt, setDedFicaExempt] = useState(true);

  // Backup / Restore UI state
  const [copied, setCopied] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<AppState | null>(null);
  const [restoreSuccess, setRestoreSuccess] = useState(false);

  // Advanced reset confirmation
  const [confirmResetStep, setConfirmResetStep] = useState(false);

  const handleAddDeduction = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(dedAmount);
    if (!dedName.trim() || !Number.isFinite(num) || num <= 0) return;
    const next: RecurringDeduction = {
      id: `ded_${Date.now()}`,
      name: dedName.trim(),
      type: dedType,
      amount: num,
      preTax: dedPreTax,
      ficaExempt: dedPreTax ? dedFicaExempt : false,
      enabled: true,
    };
    onUpdateTaxProfile({ deductions: [...state.taxProfile.deductions, next] });
    setDedName('');
    setDedAmount('');
  };

  const handleExportDownload = () => {
    const json = createBackupJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `shiftpulse-backup-${dateStamp}.shiftpulse.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    const json = createBackupJson(state);
    await navigator.clipboard.writeText(json);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFileImport = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setRestoreSuccess(false);
    const text = await file.text();
    const res = parseBackupJson(text);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    setPendingRestore(res.state);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePasteImport = () => {
    setImportError(null);
    setRestoreSuccess(false);
    const res = parseBackupJson(pasteText);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    setPendingRestore(res.state);
  };

  const confirmRestore = () => {
    if (!pendingRestore) return;
    onRestoreBackup(pendingRestore);
    setPendingRestore(null);
    setPasteOpen(false);
    setPasteText('');
    setRestoreSuccess(true);
    setTimeout(() => setRestoreSuccess(false), 3500);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* CROSS-DEVICE EXPORT / IMPORT BACKUP */}
      <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 to-cyan-950/20 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
            <FileJson className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white">
              Export &amp; Import Device Data (Cross-Device Sync)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Because all your data stays 100% private and local on your device, export a{' '}
              <code className="text-cyan-300">.shiftpulse.json</code> backup file to share via
              Drive, email, or phone transfer and import it on another device. Importing cleanly
              overwrites existing local data upon success.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={handleExportDownload}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition"
          >
            <Download className="h-4 w-4" /> Export Backup File
          </button>

          <button
            onClick={() => void handleCopyJson()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied JSON!' : 'Copy Backup JSON'}
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition"
          >
            <Upload className="h-4 w-4" /> Import Backup File
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleFileImport(e.target.files?.[0])}
          />

          <button
            onClick={() => setPasteOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white transition"
          >
            Paste JSON
          </button>
        </div>

        {pasteOpen && (
          <div className="space-y-2 pt-2">
            <textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste ShiftPulse backup JSON here..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            />
            <button
              onClick={handlePasteImport}
              className="rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              Validate &amp; Preview Import
            </button>
          </div>
        )}

        {importError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {importError}
          </div>
        )}

        {restoreSuccess && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-300">
            Backup restored! All paystubs, schedules, expenses, goals, and settings are now active.
          </div>
        )}

        {pendingRestore && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <div>
                <p className="font-semibold text-amber-100">
                  Ready to overwrite current device data with backup:
                </p>
                <p className="mt-1 text-amber-200/90">
                  {pendingRestore.paystubs.length} paystubs · {pendingRestore.expenses.length}{' '}
                  expenses · {pendingRestore.savingsGoals.length} goals ·{' '}
                  {pendingRestore.savedScenarios.length} saved scenarios · Base rate $
                  {pendingRestore.settings.baseHourlyRate.toFixed(2)}/hr
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={confirmRestore}
                className="rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Confirm &amp; Overwrite Data
              </button>
              <button
                onClick={() => setPendingRestore(null)}
                className="rounded-xl bg-slate-800 px-4 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* TAX PROFILE & PAYCHECK RULES */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center gap-2 text-emerald-400">
            <Sliders className="h-4 w-4" />
            <h3 className="text-sm font-semibold text-white">Tax &amp; Withholding Profile</h3>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Federal Filing Status</label>
              <select
                value={state.taxProfile.filingStatus}
                onChange={(e) =>
                  onUpdateTaxProfile({ filingStatus: e.target.value as FilingStatus })
                }
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              >
                <option value="single">Single / Married Filing Sep.</option>
                <option value="married">Married Filing Jointly</option>
                <option value="head_of_household">Head of Household</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">State Code</label>
              <input
                type="text"
                maxLength={2}
                value={state.taxProfile.stateCode}
                onChange={(e) =>
                  onUpdateTaxProfile({ stateCode: e.target.value.toUpperCase() || 'MO' })
                }
                className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-right uppercase text-white"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Extra State Withholding ($/wk)</label>
              <input
                type="number"
                step="1"
                min="0"
                value={state.taxProfile.stateAdditionalWeekly}
                onChange={(e) =>
                  onUpdateTaxProfile({ stateAdditionalWeekly: Math.max(0, parseFloat(e.target.value) || 0) })
                }
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-right text-white tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Extra Fed Withholding ($/wk)</label>
              <input
                type="number"
                step="1"
                min="0"
                value={state.taxProfile.federalAdditionalWeekly}
                onChange={(e) =>
                  onUpdateTaxProfile({
                    federalAdditionalWeekly: Math.max(0, parseFloat(e.target.value) || 0),
                  })
                }
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-right text-white tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Fed Bonus Supplemental Rate (%)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                value={Math.round(state.taxProfile.federalSupplementalRate * 1000) / 10}
                onChange={(e) =>
                  onUpdateTaxProfile({
                    federalSupplementalRate: Math.max(0, (parseFloat(e.target.value) || 0) / 100),
                  })
                }
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-right text-white tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">State Bonus Supplemental Rate (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="20"
                value={Math.round(state.taxProfile.stateSupplementalRate * 1000) / 10}
                onChange={(e) =>
                  onUpdateTaxProfile({
                    stateSupplementalRate: Math.max(0, (parseFloat(e.target.value) || 0) / 100),
                  })
                }
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-right text-white tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* SHIFT & CALIBRATION DEFAULTS */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Shift, OT &amp; Calibration Rules</h3>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Daily OT Threshold (hrs/day)</label>
              <input
                type="number"
                step="0.5"
                min="4"
                max="24"
                value={state.schedule.dailyOtThreshold}
                onChange={(e) =>
                  onUpdateSchedule({
                    ...state.schedule,
                    dailyOtThreshold: Math.max(1, parseFloat(e.target.value) || 8),
                  })
                }
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-right text-white tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Weekly ST Cap (hrs/week)</label>
              <input
                type="number"
                step="1"
                min="20"
                max="60"
                value={state.schedule.weeklyOtThreshold}
                onChange={(e) =>
                  onUpdateSchedule({
                    ...state.schedule,
                    weeklyOtThreshold: Math.max(1, parseFloat(e.target.value) || 40),
                  })
                }
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-right text-white tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Overtime Multiplier</label>
              <input
                type="number"
                step="0.1"
                min="1"
                max="3"
                value={state.schedule.otMultiplier}
                onChange={(e) =>
                  onUpdateSchedule({
                    ...state.schedule,
                    otMultiplier: Math.max(1, parseFloat(e.target.value) || 1.5),
                  })
                }
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-right text-white tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-slate-300">Hire / Start Date (for 2026 bonus)</label>
              <input
                type="date"
                value={state.settings.employeeStartDate}
                onChange={(e) => onUpdateSettings({ employeeStartDate: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-slate-300">Auto-calibrate rate &amp; withholding from PDFs</span>
              <input
                type="checkbox"
                checked={state.settings.autoCalibrateFromStubs}
                onChange={(e) =>
                  onUpdateSettings({ autoCalibrateFromStubs: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-400"
              />
            </label>
          </div>
        </div>
      </div>

      {/* PRE-TAX / POST-TAX PAYCHECK DEDUCTIONS (401k, Medical, Dental, HSA) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Paycheck Deductions (401(k), Health Insurance, HSA, etc.)
          </h3>
          <p className="text-xs text-slate-400">
            Add future benefits or retirement deductions anytime to see how they affect your real
            taxable income and weekly take-home pay.
          </p>
        </div>

        <form onSubmit={handleAddDeduction} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            value={dedName}
            onChange={(e) => setDedName(e.target.value)}
            placeholder="e.g. 401(k), Medical Insurance"
            className="sm:col-span-4 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <select
            value={dedType}
            onChange={(e) =>
              setDedType(e.target.value as 'flat_per_paycheck' | 'percent_of_gross')
            }
            className="sm:col-span-3 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
          >
            <option value="flat_per_paycheck">$ per Paycheck</option>
            <option value="percent_of_gross">% of Gross</option>
          </select>
          <input
            type="number"
            step="0.5"
            min="0"
            value={dedAmount}
            onChange={(e) => setDedAmount(e.target.value)}
            placeholder={dedType === 'percent_of_gross' ? 'e.g. 6 (%)' : 'e.g. 45 ($)'}
            className="sm:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white tabular-nums"
          />
          <div className="sm:col-span-2 flex flex-col justify-center gap-1 text-[11px] text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={dedPreTax}
                onChange={(e) => setDedPreTax(e.target.checked)}
                className="accent-emerald-400"
              />
              Pre-Tax
            </label>
            {dedPreTax && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-400">
                <input
                  type="checkbox"
                  checked={dedFicaExempt}
                  onChange={(e) => setDedFicaExempt(e.target.checked)}
                  className="accent-cyan-400"
                />
                FICA-exempt
              </label>
            )}
          </div>
          <button
            type="submit"
            className="sm:col-span-1 flex items-center justify-center rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        {state.taxProfile.deductions.length > 0 && (
          <div className="space-y-2">
            {state.taxProfile.deductions.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={d.enabled}
                    onChange={(e) =>
                      onUpdateTaxProfile({
                        deductions: state.taxProfile.deductions.map((x) =>
                          x.id === d.id ? { ...x, enabled: e.target.checked } : x
                        ),
                      })
                    }
                    className="accent-emerald-400"
                  />
                  <span className="font-semibold text-slate-100">{d.name}</span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                    {d.preTax ? (d.ficaExempt ? 'Pre-Tax (Sec 125)' : 'Pre-Tax (401k)') : 'Post-Tax'}
                  </span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="font-semibold text-indigo-300">
                    {d.type === 'percent_of_gross' ? `${d.amount}%` : `$${d.amount.toFixed(2)}/wk`}
                  </span>
                  <button
                    onClick={() =>
                      onUpdateTaxProfile({
                        deductions: state.taxProfile.deductions.filter((x) => x.id !== d.id),
                      })
                    }
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ADVANCED / DEVELOPER SECTION */}
      <div className="rounded-2xl border border-rose-500/30 bg-rose-950/15 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-rose-200">
              Advanced &amp; Testing Tools
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Useful for testing single vs multi-stub PDF imports or starting completely fresh.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={onClearPaystubsOnly}
            disabled={state.paystubs.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Clear Imported Paystubs Only ({state.paystubs.length})
          </button>

          {!confirmResetStep ? (
            <button
              onClick={() => setConfirmResetStep(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 transition"
            >
              <Trash2 className="h-3.5 w-3.5" /> Reset All Local Data
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500 bg-rose-950/60 px-3 py-2 text-xs">
              <span className="font-semibold text-rose-200">
                Wipe ALL paystubs, expenses, goals &amp; settings?
              </span>
              <button
                onClick={() => {
                  onResetAllData();
                  setConfirmResetStep(false);
                }}
                className="rounded-lg bg-rose-500 px-3 py-1 font-bold text-white hover:bg-rose-400"
              >
                Yes, Reset Everything
              </button>
              <button
                onClick={() => setConfirmResetStep(false)}
                className="rounded-lg bg-slate-800 px-3 py-1 text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
