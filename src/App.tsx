import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Calculator,
  FileSpreadsheet,
  LayoutDashboard,
  PiggyBank,
  Settings,
} from 'lucide-react';
import {
  AppSettings,
  AppState,
  BonusConfig,
  ImportResult,
  Paystub,
  RecurringExpense,
  SavedScenario,
  SavingsGoal,
  TaxProfile,
  WeeklySchedule,
} from './types';
import {
  calibrateStateFromPaystubs,
  clearAppState,
  loadAppState,
  saveAppState,
} from './lib/storage';
import { DashboardView } from './components/DashboardView';
import { ProjectorView } from './components/ProjectorView';
import { PaystubsView } from './components/PaystubsView';
import { BonusView } from './components/BonusView';
import { BudgetView } from './components/BudgetView';
import { SettingsView } from './components/SettingsView';

type NavTab = 'dashboard' | 'projector' | 'paystubs' | 'bonus' | 'budget' | 'settings';

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'projector', label: 'Projector & What-If', shortLabel: 'Project', icon: Calculator },
  { id: 'paystubs', label: 'Paystub Vault', shortLabel: 'Stubs', icon: FileSpreadsheet },
  { id: 'bonus', label: 'April Bonus', shortLabel: 'Bonus', icon: Award },
  { id: 'budget', label: 'Budget & Savings', shortLabel: 'Budget', icon: PiggyBank },
  { id: 'settings', label: 'Settings & Backup', shortLabel: 'Settings', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const handleImportComplete = (mergedStubs: Paystub[], results: ImportResult[]) => {
    const added = results.reduce((s, r) => s + r.uniqueAdded, 0);
    const skipped = results.reduce((s, r) => s + r.duplicatesSkipped, 0);
    setState((prev) => calibrateStateFromPaystubs(prev, mergedStubs));
    if (added > 0) {
      showToast(
        `Imported ${added} unique paystub${added === 1 ? '' : 's'}${
          skipped > 0 ? ` (${skipped} duplicate${skipped === 1 ? '' : 's'} skipped)` : ''
        }`
      );
    } else if (skipped > 0) {
      showToast(`All ${skipped} paystub${skipped === 1 ? '' : 's'} already imported`);
    }
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleUpdateSchedule = (schedule: WeeklySchedule) => {
    setState((prev) => ({ ...prev, schedule }));
  };

  const handleUpdateTaxProfile = (patch: Partial<TaxProfile>) => {
    setState((prev) => ({
      ...prev,
      taxProfile: { ...prev.taxProfile, ...patch },
    }));
  };

  const handleUpdateBonusConfig = (bonusConfig: BonusConfig) => {
    setState((prev) => ({ ...prev, bonusConfig }));
  };

  const handleUpdateExpenses = (expenses: RecurringExpense[]) => {
    setState((prev) => ({ ...prev, expenses }));
  };

  const handleUpdateGoals = (savingsGoals: SavingsGoal[]) => {
    setState((prev) => ({ ...prev, savingsGoals }));
  };

  const handleSaveScenario = (scenario: SavedScenario) => {
    setState((prev) => ({
      ...prev,
      savedScenarios: [scenario, ...prev.savedScenarios],
    }));
    showToast(`Saved scenario "${scenario.name}"`);
  };

  const handleDeleteScenario = (id: string) => {
    setState((prev) => ({
      ...prev,
      savedScenarios: prev.savedScenarios.filter((s) => s.id !== id),
    }));
  };

  const handleDeleteStub = (id: string) => {
    setState((prev) => ({
      ...prev,
      paystubs: prev.paystubs.filter((p) => p.id !== id),
    }));
    showToast('Paystub removed');
  };

  const handleClearPaystubsOnly = () => {
    setState((prev) => ({ ...prev, paystubs: [] }));
    showToast('Cleared all imported paystubs');
  };

  const handleResetAllData = () => {
    const fresh = clearAppState();
    setState(fresh);
    showToast('All local data reset to defaults');
  };

  const handleRestoreBackup = (nextState: AppState) => {
    setState(nextState);
    showToast('Device data restored from backup');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab)!;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/80 bg-slate-950/95 px-4 py-6">
        <div className="flex items-center gap-3 px-2 mb-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20">
            <Activity className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">ShiftPulse</h1>
            <p className="text-[11px] text-slate-400">Income &amp; Savings Lab</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.id === 'paystubs' && state.paystubs.length > 0 && (
                  <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 tabular-nums">
                    {state.paystubs.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Base Rate</span>
            <span className="font-bold text-white tabular-nums">
              ${state.settings.baseHourlyRate.toFixed(2)}/hr
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Bonus Toggle</span>
            <button
              onClick={() =>
                handleUpdateSettings({
                  includeBonusInProjections: !state.settings.includeBonusInProjections,
                })
              }
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                state.settings.includeBonusInProjections
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {state.settings.includeBonusInProjections ? 'ON' : 'OFF'}
            </button>
          </div>
          <p className="pt-1 text-[10px] text-slate-500">
            100% local &amp; offline-ready PWA
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex lg:hidden h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950">
                <Activity className="h-4 w-4 stroke-[2.5]" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                  {activeNavMeta.label}
                </h2>
                <p className="hidden sm:block text-xs text-slate-400">
                  Real paystub calibration · Daily OT &amp; lunch aware · 100% local storage
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  handleUpdateSettings({
                    includeBonusInProjections: !state.settings.includeBonusInProjections,
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  state.settings.includeBonusInProjections
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Award className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bonus:</span>{' '}
                {state.settings.includeBonusInProjections ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              state={state}
              onImportComplete={handleImportComplete}
              onNavigate={(t) => setActiveTab(t as NavTab)}
              onToggleBonus={(include) =>
                handleUpdateSettings({ includeBonusInProjections: include })
              }
            />
          )}

          {activeTab === 'projector' && (
            <ProjectorView
              state={state}
              onUpdateSchedule={handleUpdateSchedule}
              onUpdateBaseRate={(rate) => handleUpdateSettings({ baseHourlyRate: rate })}
              onToggleBonus={(include) =>
                handleUpdateSettings({ includeBonusInProjections: include })
              }
              onSaveScenario={handleSaveScenario}
              onDeleteScenario={handleDeleteScenario}
            />
          )}

          {activeTab === 'paystubs' && (
            <PaystubsView
              state={state}
              onImportComplete={handleImportComplete}
              onDeleteStub={handleDeleteStub}
            />
          )}

          {activeTab === 'bonus' && (
            <BonusView
              state={state}
              onUpdateBonusConfig={handleUpdateBonusConfig}
              onToggleIncludeBonus={(include) =>
                handleUpdateSettings({ includeBonusInProjections: include })
              }
            />
          )}

          {activeTab === 'budget' && (
            <BudgetView
              state={state}
              onUpdateExpenses={handleUpdateExpenses}
              onUpdateGoals={handleUpdateGoals}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              state={state}
              onUpdateSettings={handleUpdateSettings}
              onUpdateTaxProfile={handleUpdateTaxProfile}
              onUpdateSchedule={handleUpdateSchedule}
              onRestoreBackup={handleRestoreBackup}
              onClearPaystubsOnly={handleClearPaystubsOnly}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Native PWA Feel) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md px-1 pt-1.5 safe-pb">
        <div className="grid grid-cols-6 gap-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-medium transition ${
                  active ? 'text-emerald-400 bg-emerald-500/10' : 'text-slate-400'
                }`}
              >
                <Icon className="h-4 w-4 mb-0.5" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-50 rounded-xl border border-emerald-500/40 bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-emerald-300 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
