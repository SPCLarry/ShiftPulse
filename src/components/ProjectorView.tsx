import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRightLeft,
  BookmarkPlus,
  Calendar,
  Clock,
  DollarSign,
  Minus,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AppState,
  DAYS_ORDER,
  DAY_LABELS,
  DayOfWeek,
  SavedScenario,
  WeeklySchedule,
} from '../types';
import { createPresetSchedules } from '../lib/defaults';
import {
  calculatePeriodProjection,
  calculateWeeklyPaycheck,
} from '../lib/payEngine';
import {
  formatCompactCurrency,
  formatCurrency,
  formatCurrencyWhole,
  formatHours,
  formatPercent,
} from '../lib/format';

interface ProjectorViewProps {
  state: AppState;
  onUpdateSchedule: (schedule: WeeklySchedule) => void;
  onUpdateBaseRate: (rate: number) => void;
  onToggleBonus: (include: boolean) => void;
  onSaveScenario: (scenario: SavedScenario) => void;
  onDeleteScenario: (id: string) => void;
}

type HorizonMode = 'monthly' | 'annual' | 'custom';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function getMonthBounds(year: number, monthIndex: number): { start: string; end: string } {
  const m = String(monthIndex + 1).padStart(2, '0');
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return {
    start: `${year}-${m}-01`,
    end: `${year}-${m}-${String(lastDay).padStart(2, '0')}`,
  };
}

export const ProjectorView: React.FC<ProjectorViewProps> = ({
  state,
  onUpdateSchedule,
  onUpdateBaseRate,
  onToggleBonus,
  onSaveScenario,
  onDeleteScenario,
}) => {
  const presets = useMemo(() => createPresetSchedules(), []);

  // Horizon Controls
  const [horizon, setHorizon] = useState<HorizonMode>('monthly');
  const [selectedYear, setSelectedYear] = useState(2027);
  const [selectedMonth, setSelectedMonth] = useState(0); // Jan 2027
  const [customStart, setCustomStart] = useState('2027-01-01');
  const [customEnd, setCustomEnd] = useState('2027-06-30');
  const [blendActualStubs, setBlendActualStubs] = useState(true);

  // What-If Scenario Comparator State
  const [compareOpen, setCompareOpen] = useState(false);
  const [scenarioName, setScenarioName] = useState('10h Shifts Instead of 12s');
  const [scenarioRate, setScenarioRate] = useState(state.settings.baseHourlyRate);
  const [scenarioSchedule, setScenarioSchedule] = useState<WeeklySchedule>(presets.tens.schedule);

  const { startDate, endDate, periodLabel } = useMemo(() => {
    if (horizon === 'monthly') {
      const b = getMonthBounds(selectedYear, selectedMonth);
      return {
        startDate: b.start,
        endDate: b.end,
        periodLabel: `${MONTH_NAMES[selectedMonth]} ${selectedYear}`,
      };
    }
    if (horizon === 'annual') {
      return {
        startDate: `${selectedYear}-01-01`,
        endDate: `${selectedYear}-12-31`,
        periodLabel: `Full Year ${selectedYear}`,
      };
    }
    return {
      startDate: customStart,
      endDate: customEnd,
      periodLabel: `Custom (${customStart} → ${customEnd})`,
    };
  }, [horizon, selectedYear, selectedMonth, customStart, customEnd]);

  const weeklyPay = useMemo(
    () =>
      calculateWeeklyPaycheck(
        state.schedule,
        state.settings.baseHourlyRate,
        state.taxProfile
      ),
    [state.schedule, state.settings.baseHourlyRate, state.taxProfile]
  );

  const baselineProjection = useMemo(
    () =>
      calculatePeriodProjection({
        label: periodLabel,
        startDate,
        endDate,
        baseRate: state.settings.baseHourlyRate,
        schedule: state.schedule,
        taxProfile: state.taxProfile,
        bonusConfig: state.bonusConfig,
        includeBonus: state.settings.includeBonusInProjections,
        expenses: state.expenses,
        paystubs: state.paystubs,
        employeeStartDate: state.settings.employeeStartDate,
        useActualStubs: blendActualStubs,
      }),
    [
      periodLabel,
      startDate,
      endDate,
      state,
      blendActualStubs,
    ]
  );

  const scenarioProjection = useMemo(() => {
    if (!compareOpen) return null;
    return calculatePeriodProjection({
      label: scenarioName,
      startDate,
      endDate,
      baseRate: scenarioRate,
      schedule: scenarioSchedule,
      taxProfile: state.taxProfile,
      bonusConfig: state.bonusConfig,
      includeBonus: state.settings.includeBonusInProjections,
      expenses: state.expenses,
      paystubs: state.paystubs,
      employeeStartDate: state.settings.employeeStartDate,
      useActualStubs: blendActualStubs,
    });
  }, [
    compareOpen,
    scenarioName,
    startDate,
    endDate,
    scenarioRate,
    scenarioSchedule,
    state,
    blendActualStubs,
  ]);

  const updateDay = (
    day: DayOfWeek,
    patch: Partial<WeeklySchedule['days'][DayOfWeek]>,
    target: 'baseline' | 'scenario' = 'baseline'
  ) => {
    const src = target === 'baseline' ? state.schedule : scenarioSchedule;
    const next: WeeklySchedule = {
      ...src,
      days: {
        ...src.days,
        [day]: {
          ...src.days[day],
          ...patch,
        },
      },
    };
    if (target === 'baseline') onUpdateSchedule(next);
    else setScenarioSchedule(next);
  };

  const applyQuickCompare = (kind: 'tens' | 'raise1' | 'raise2' | 'fridayOt' | 'base40') => {
    setCompareOpen(true);
    if (kind === 'tens') {
      setScenarioName('10h Shifts Instead of 12s');
      setScenarioRate(state.settings.baseHourlyRate);
      setScenarioSchedule(presets.tens.schedule);
    } else if (kind === 'raise1') {
      setScenarioName(`+$1.00/hr Raise ($${(state.settings.baseHourlyRate + 1).toFixed(2)}/hr)`);
      setScenarioRate(Math.round((state.settings.baseHourlyRate + 1) * 100) / 100);
      setScenarioSchedule(state.schedule);
    } else if (kind === 'raise2') {
      setScenarioName(`+$2.00/hr Raise ($${(state.settings.baseHourlyRate + 2).toFixed(2)}/hr)`);
      setScenarioRate(Math.round((state.settings.baseHourlyRate + 2) * 100) / 100);
      setScenarioSchedule(state.schedule);
    } else if (kind === 'fridayOt') {
      setScenarioName('Add Friday 7h OT');
      setScenarioRate(state.settings.baseHourlyRate);
      setScenarioSchedule({
        ...state.schedule,
        days: {
          ...state.schedule.days,
          fri: { enabled: true, clockHours: 7.5, unpaidLunchMinutes: 30, startTimeLabel: '6:00 PM' },
        },
      });
    } else if (kind === 'base40') {
      setScenarioName('40h Straight-Time Week');
      setScenarioRate(state.settings.baseHourlyRate);
      setScenarioSchedule(presets.baseForty.schedule);
    }
  };

  const handleSaveCurrentScenario = () => {
    const id = `scen_${Date.now()}`;
    onSaveScenario({
      id,
      name: scenarioName.trim() || `Scenario ($${scenarioRate.toFixed(2)}/hr)`,
      description: `$${scenarioRate.toFixed(2)}/hr custom schedule`,
      baseRate: scenarioRate,
      schedule: scenarioSchedule,
      createdAt: new Date().toISOString(),
    });
  };

  const comparisonBarData = useMemo(() => {
    if (!scenarioProjection) return [];
    return [
      {
        metric: 'Gross Pay',
        Baseline: baselineProjection.totalGrossPay,
        Scenario: scenarioProjection.totalGrossPay,
      },
      {
        metric: 'Net Pay',
        Baseline: baselineProjection.totalNetPay,
        Scenario: scenarioProjection.totalNetPay,
      },
      {
        metric: 'Taxes',
        Baseline: baselineProjection.totalTaxes,
        Scenario: scenarioProjection.totalTaxes,
      },
      {
        metric: 'Net Savings',
        Baseline: baselineProjection.netSavings,
        Scenario: scenarioProjection.netSavings,
      },
    ];
  }, [baselineProjection, scenarioProjection]);

  return (
    <div className="space-y-6">
      {/* Top Horizon & Rate Control Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Horizon Segmented Buttons */}
          <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
            {(['monthly', 'annual', 'custom'] as HorizonMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setHorizon(mode)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold capitalize transition ${
                  horizon === mode
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode === 'custom' ? 'Custom Range' : mode}
              </button>
            ))}
          </div>

          {/* Date Picker Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {horizon === 'monthly' && (
              <>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {[2026, 2027, 2028, 2029, 2030].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </>
            )}

            {horizon === 'annual' && (
              <div className="flex items-center gap-1.5">
                {[2026, 2027, 2028, 2029, 2030].map((y) => (
                  <button
                    key={y}
                    onClick={() => setSelectedYear(y)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums transition ${
                      selectedYear === y
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}

            {horizon === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Calendar className="h-4 w-4 text-slate-400" />
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <span className="text-slate-500">to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}

            {/* Bonus Toggle */}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200">
              <input
                type="checkbox"
                checked={state.settings.includeBonusInProjections}
                onChange={(e) => onToggleBonus(e.target.checked)}
                className="accent-amber-400"
              />
              Include April Bonus
            </label>
          </div>
        </div>

        {/* Hourly Rate & Quick What-If Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-400">Base Rate:</span>
            <div className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-950">
              <button
                onClick={() => onUpdateBaseRate(Math.max(1, Math.round((state.settings.baseHourlyRate - 0.5) * 100) / 100))}
                className="px-2.5 py-1.5 text-slate-400 hover:text-white"
                aria-label="Decrease rate"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <div className="flex items-center px-1">
                <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
                <input
                  type="number"
                  step="0.25"
                  min="1"
                  value={state.settings.baseHourlyRate}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) onUpdateBaseRate(v);
                  }}
                  className="w-16 bg-transparent py-1 text-center text-sm font-bold text-white tabular-nums focus:outline-none"
                />
                <span className="pr-1.5 text-xs text-slate-400">/hr</span>
              </div>
              <button
                onClick={() => onUpdateBaseRate(Math.round((state.settings.baseHourlyRate + 0.5) * 100) / 100)}
                className="px-2.5 py-1.5 text-slate-400 hover:text-white"
                aria-label="Increase rate"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">
              OT (1.5×):{' '}
              <strong className="text-amber-300">
                ${(state.settings.baseHourlyRate * state.schedule.otMultiplier).toFixed(2)}/hr
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Quick What-If:</span>
            <button
              onClick={() => applyQuickCompare('tens')}
              className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 transition"
            >
              10s vs 12s
            </button>
            <button
              onClick={() => applyQuickCompare('raise1')}
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
            >
              +$1/hr Raise
            </button>
            <button
              onClick={() => applyQuickCompare('fridayOt')}
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition"
            >
              +Fri 7h OT
            </button>
            <button
              onClick={() => setCompareOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                compareOpen
                  ? 'bg-indigo-500 text-white'
                  : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              {compareOpen ? 'Hide Compare' : 'Compare Mode'}
            </button>
          </div>
        </div>
      </div>

      {/* Period Projection Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-[11px] font-medium uppercase text-slate-400">{periodLabel} Gross</p>
          <p className="mt-1.5 text-2xl font-bold text-white tabular-nums">
            {formatCurrencyWhole(baselineProjection.totalGrossPay)}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {formatHours(baselineProjection.totalHours)} ({formatHours(baselineProjection.overtimeHours)} OT)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-[11px] font-medium uppercase text-slate-400">Net Take-Home</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-400 tabular-nums">
            {formatCurrencyWhole(baselineProjection.totalNetPay)}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {baselineProjection.netBonusPay > 0
              ? `Incl. ${formatCurrencyWhole(baselineProjection.netBonusPay)} net bonus`
              : 'Regular paychecks'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-[11px] font-medium uppercase text-slate-400">Total Taxes</p>
          <p className="mt-1.5 text-2xl font-bold text-rose-300 tabular-nums">
            {formatCurrencyWhole(baselineProjection.totalTaxes)}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {formatPercent(baselineProjection.effectiveTaxRate)} effective rate
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-[11px] font-medium uppercase text-slate-400">Period Expenses</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-200 tabular-nums">
            {formatCurrencyWhole(baselineProjection.totalExpenses)}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {baselineProjection.daysCount} days modeled
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-slate-900 to-emerald-950/30 p-4">
          <p className="text-[11px] font-medium uppercase text-emerald-300">Net Savings</p>
          <p
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              baselineProjection.netSavings >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCurrencyWhole(baselineProjection.netSavings)}
          </p>
          <p className="text-xs text-emerald-200/80 tabular-nums">
            {formatPercent(baselineProjection.savingsRate)} savings rate
          </p>
        </div>
      </div>

      {/* WHAT-IF SCENARIO COMPARISON PANEL */}
      {compareOpen && scenarioProjection && (
        <div className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/30 p-5 space-y-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">
                  What-If Scenario Lab ({periodLabel})
                </h3>
                <p className="text-xs text-slate-400">
                  Compare your baseline schedule & rate side-by-side against an alternate scenario
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-white focus:border-indigo-400 focus:outline-none"
                placeholder="Scenario name..."
              />
              <button
                onClick={handleSaveCurrentScenario}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400 transition"
              >
                <BookmarkPlus className="h-3.5 w-3.5" /> Save Scenario
              </button>
            </div>
          </div>

          {/* Scenario Controls: Rate + Day Hours */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Scenario Hourly Rate
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.25"
                  value={scenarioRate}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) setScenarioRate(v);
                  }}
                  className="w-24 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm font-bold text-white tabular-nums"
                />
                <div className="flex gap-1">
                  {[1, 2, 3].map((delta) => (
                    <button
                      key={delta}
                      onClick={() =>
                        setScenarioRate(
                          Math.round((state.settings.baseHourlyRate + delta) * 100) / 100
                        )
                      }
                      className="rounded-lg bg-slate-800 px-2 py-1 text-xs font-semibold text-emerald-300 hover:bg-slate-700"
                    >
                      +${delta}
                    </button>
                  ))}
                  <button
                    onClick={() => setScenarioRate(state.settings.baseHourlyRate)}
                    className="rounded-lg bg-slate-800 px-2 py-1 text-xs text-slate-400 hover:text-white"
                    title="Reset to baseline rate"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-400">Load Scenario Preset:</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => applyQuickCompare('tens')}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                  >
                    10h Shifts
                  </button>
                  <button
                    onClick={() => applyQuickCompare('raise1')}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                  >
                    +$1/hr
                  </button>
                  <button
                    onClick={() => applyQuickCompare('raise2')}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                  >
                    +$2/hr
                  </button>
                  <button
                    onClick={() => applyQuickCompare('fridayOt')}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                  >
                    +Fri OT
                  </button>
                  <button
                    onClick={() => applyQuickCompare('base40')}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                  >
                    40h Base
                  </button>
                </div>
              </div>

              {state.savedScenarios.length > 0 && (
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-400">Saved Scenarios:</p>
                  <div className="space-y-1 max-h-24 overflow-y-auto">
                    {state.savedScenarios.map((sc) => (
                      <div
                        key={sc.id}
                        className="flex items-center justify-between rounded-lg bg-slate-900 px-2.5 py-1 text-xs"
                      >
                        <button
                          onClick={() => {
                            setScenarioName(sc.name);
                            setScenarioRate(sc.baseRate);
                            setScenarioSchedule(sc.schedule);
                          }}
                          className="truncate text-left text-indigo-300 hover:underline"
                        >
                          {sc.name}
                        </button>
                        <button
                          onClick={() => onDeleteScenario(sc.id)}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Scenario Mini Day Toggles */}
            <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Scenario Daily Clock Hours (30m Unpaid Lunch Deducted Automatically)
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {DAYS_ORDER.map((dk) => {
                  const d = scenarioSchedule.days[dk];
                  return (
                    <div
                      key={dk}
                      className={`rounded-xl border p-2.5 text-center transition ${
                        d.enabled
                          ? 'border-indigo-500/40 bg-indigo-500/10'
                          : 'border-slate-800 bg-slate-900/50 opacity-60'
                      }`}
                    >
                      <label className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={d.enabled}
                          onChange={(e) =>
                            updateDay(dk, { enabled: e.target.checked, clockHours: d.clockHours || 8.5 }, 'scenario')
                          }
                          className="accent-indigo-400"
                        />
                        {DAY_LABELS[dk].short}
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        max="18"
                        disabled={!d.enabled}
                        value={d.enabled ? d.clockHours : 0}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v >= 0) {
                            updateDay(dk, { clockHours: v }, 'scenario');
                          }
                        }}
                        className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 py-1 text-center text-xs font-bold text-white tabular-nums disabled:opacity-40"
                      />
                      <span className="mt-1 block text-[10px] text-slate-400">
                        {d.enabled && d.clockHours >= scenarioSchedule.autoLunchMinShiftHours
                          ? `${Math.max(0, d.clockHours - d.unpaidLunchMinutes / 60).toFixed(2)}h paid`
                          : d.enabled
                          ? `${d.clockHours}h paid`
                          : 'Off'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Delta KPI Strip + Comparison Chart */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <div className="lg:col-span-2 grid grid-cols-2 gap-3">
              {[
                {
                  label: 'Net Pay Impact',
                  delta: scenarioProjection.totalNetPay - baselineProjection.totalNetPay,
                  sub: `${formatCurrencyWhole(scenarioProjection.totalNetPay)} vs ${formatCurrencyWhole(
                    baselineProjection.totalNetPay
                  )}`,
                },
                {
                  label: 'Savings Impact',
                  delta: scenarioProjection.netSavings - baselineProjection.netSavings,
                  sub: `${formatPercent(scenarioProjection.savingsRate)} vs ${formatPercent(
                    baselineProjection.savingsRate
                  )} rate`,
                },
                {
                  label: 'Taxes Difference',
                  delta: scenarioProjection.totalTaxes - baselineProjection.totalTaxes,
                  sub: `${formatCurrencyWhole(scenarioProjection.totalTaxes)} total tax`,
                  invertColor: true,
                },
                {
                  label: 'Hours Difference',
                  deltaHours: scenarioProjection.totalHours - baselineProjection.totalHours,
                  sub: `${formatHours(scenarioProjection.totalHours)} total`,
                },
              ].map((item) => {
                const isHours = 'deltaHours' in item && item.deltaHours !== undefined;
                const val = isHours ? item.deltaHours! : item.delta!;
                const positiveGood = !item.invertColor;
                const colorClass =
                  Math.abs(val) < 0.01
                    ? 'text-slate-300'
                    : (val > 0 && positiveGood) || (val < 0 && !positiveGood)
                    ? 'text-emerald-400'
                    : 'text-rose-400';

                return (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                  >
                    <p className="text-[11px] font-medium text-slate-400">{item.label}</p>
                    <p className={`mt-1 text-xl font-bold tabular-nums ${colorClass}`}>
                      {isHours
                        ? `${val > 0 ? '+' : ''}${formatHours(val)}`
                        : formatCurrencyWhole(val, true)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">{item.sub}</p>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <p className="mb-2 text-xs font-semibold text-slate-300">
                Baseline vs {scenarioName} ({periodLabel})
              </p>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonBarData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="metric" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      tickFormatter={(v) => formatCompactCurrency(v)}
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(v: number) => formatCurrency(v)}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="Baseline" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Scenario" fill="#818cf8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PER-DAY SHIFT BUILDER (BASELINE SCHEDULE) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Daily Shift Control (Sun–Sat Workweek)
              </h3>
              <p className="text-xs text-slate-400">
                1.5× OT after {state.schedule.dailyOtThreshold}h/day or{' '}
                {state.schedule.weeklyOtThreshold}h ST/week · 30m unpaid lunch on shifts ≥{' '}
                {state.schedule.autoLunchMinShiftHours}h
              </p>
            </div>
          </div>

          {/* Preset Schedule Chips */}
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(presets).map(([key, p]) => (
              <button
                key={key}
                onClick={() => onUpdateSchedule(p.schedule)}
                className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition"
                title={p.description}
              >
                {p.name.split(' (')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {DAYS_ORDER.map((dk) => {
            const cfg = state.schedule.days[dk];
            const calc = weeklyPay.weeklyBreakdown.days[dk];
            const meta = DAY_LABELS[dk];
            return (
              <div
                key={dk}
                className={`rounded-2xl border p-3.5 transition ${
                  cfg.enabled
                    ? 'border-slate-700/90 bg-slate-950/70'
                    : 'border-slate-800/60 bg-slate-950/30 opacity-65'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-white">{meta.short}</p>
                    <p className="text-[10px] text-slate-400">{meta.note ?? 'Night Shift'}</p>
                  </div>
                  <button
                    onClick={() =>
                      updateDay(dk, {
                        enabled: !cfg.enabled,
                        clockHours: !cfg.enabled && cfg.clockHours === 0 ? 8.5 : cfg.clockHours,
                        unpaidLunchMinutes: !cfg.enabled && cfg.unpaidLunchMinutes === 0 ? 30 : cfg.unpaidLunchMinutes,
                      })
                    }
                    className={`h-6 w-11 rounded-full p-0.5 transition ${
                      cfg.enabled ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                    aria-label={`Toggle ${meta.full}`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                        cfg.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Clock Hours Stepper */}
                <div className="mt-3">
                  <label className="text-[10px] uppercase tracking-wide text-slate-400">
                    Clock Hrs
                  </label>
                  <div className="mt-1 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900">
                    <button
                      disabled={!cfg.enabled}
                      onClick={() =>
                        updateDay(dk, { clockHours: Math.max(0, Math.round((cfg.clockHours - 0.25) * 100) / 100) })
                      }
                      className="px-2 py-1.5 text-slate-400 hover:text-white disabled:opacity-30"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      max="18"
                      disabled={!cfg.enabled}
                      value={cfg.enabled ? cfg.clockHours : 0}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v) && v >= 0 && v <= 24) {
                          updateDay(dk, { clockHours: v });
                        }
                      }}
                      className="w-12 bg-transparent text-center text-xs font-bold text-white tabular-nums focus:outline-none disabled:opacity-40"
                    />
                    <button
                      disabled={!cfg.enabled}
                      onClick={() =>
                        updateDay(dk, { clockHours: Math.min(20, Math.round((cfg.clockHours + 0.25) * 100) / 100) })
                      }
                      className="px-2 py-1.5 text-slate-400 hover:text-white disabled:opacity-30"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Unpaid Lunch Toggle */}
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Lunch</span>
                  <button
                    disabled={!cfg.enabled}
                    onClick={() =>
                      updateDay(dk, {
                        unpaidLunchMinutes: cfg.unpaidLunchMinutes > 0 ? 0 : 30,
                      })
                    }
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition ${
                      cfg.enabled && cfg.unpaidLunchMinutes > 0
                        ? 'bg-slate-800 text-slate-200'
                        : 'bg-slate-900 text-slate-500'
                    }`}
                  >
                    {cfg.unpaidLunchMinutes > 0 ? `-${cfg.unpaidLunchMinutes}m` : 'No lunch'}
                  </button>
                </div>

                {/* Daily Calculated Output */}
                <div className="mt-3 space-y-1 border-t border-slate-800/80 pt-2.5 text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Paid</span>
                    <span className="font-semibold text-white">{formatHours(calc.paidHours)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-400/90">ST / OT</span>
                    <span>
                      <span className="text-emerald-300">{calc.regularHours}</span>
                      <span className="text-slate-600"> / </span>
                      <span className="text-amber-300">{calc.totalOtHours}</span>
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span className="text-slate-400">Gross</span>
                    <span className="text-slate-100">{formatCurrencyWhole(calc.grossPay)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Weekly Rollup Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/70 px-4 py-3 text-xs tabular-nums border border-slate-800/80">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              Weekly Paid: <strong className="text-white">{formatHours(weeklyPay.totalHours)}</strong>
            </span>
            <span className="text-emerald-300">ST: {formatHours(weeklyPay.regularHours)}</span>
            <span className="text-amber-300">OT (1.5×): {formatHours(weeklyPay.overtimeHours)}</span>
            <span className="text-slate-400">
              Weekly Gross: <strong className="text-slate-100">{formatCurrency(weeklyPay.grossPay)}</strong>
            </span>
            <span className="text-emerald-400 font-semibold">
              Weekly Net: {formatCurrency(weeklyPay.netPay)}
            </span>
          </div>

          {state.paystubs.length > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-400">
              <input
                type="checkbox"
                checked={blendActualStubs}
                onChange={(e) => setBlendActualStubs(e.target.checked)}
                className="accent-emerald-400"
              />
              Blend imported actual stubs ({baselineProjection.actualStubsUsed} used)
            </label>
          )}
        </div>
      </div>

      {/* Period Timeline Chart + Itemized Tax Breakdown */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-base font-semibold text-white">
            {periodLabel} — Income, Expenses & Savings Trajectory
          </h3>
          <p className="mb-4 text-xs text-slate-400">
            Interactive monthly breakdown across your selected range
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={baselineProjection.monthlyTimeline}
                margin={{ top: 8, right: 12, left: -6, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactCurrency(v)}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(v: number, name: string) => [formatCurrency(v), name]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="netRegular" name="Net Regular" stackId="a" fill="#10b981" />
                <Bar dataKey="netBonus" name="Net Bonus" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#f43f5e" opacity={0.75} radius={[4, 4, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="savings"
                  name="Monthly Savings"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#22d3ee' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Itemized Period Ledger */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">Period Pay & Tax Ledger</h3>
            <p className="text-xs text-slate-400">{periodLabel}</p>

            <div className="mt-4 space-y-2 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-300">Gross Regular + OT Pay</span>
                <span className="font-semibold text-white">
                  {formatCurrency(baselineProjection.grossRegularPay)}
                </span>
              </div>
              {baselineProjection.grossBonusPay > 0 && (
                <div className="flex justify-between text-amber-300">
                  <span>April Bonus (Gross)</span>
                  <span className="font-semibold">
                    +{formatCurrency(baselineProjection.grossBonusPay)}
                  </span>
                </div>
              )}
              <div className="my-2 border-t border-slate-800" />
              <div className="flex justify-between text-rose-300/90">
                <span>Federal Withholding (FITWH)</span>
                <span>-{formatCurrency(baselineProjection.federalTax)}</span>
              </div>
              <div className="flex justify-between text-rose-300/90">
                <span>{state.taxProfile.stateCode} State Tax</span>
                <span>-{formatCurrency(baselineProjection.stateTax)}</span>
              </div>
              <div className="flex justify-between text-rose-300/90">
                <span>Social Security (6.2%)</span>
                <span>-{formatCurrency(baselineProjection.socialSecurityTax)}</span>
              </div>
              <div className="flex justify-between text-rose-300/90">
                <span>Medicare (1.45%)</span>
                <span>-{formatCurrency(baselineProjection.medicareTax)}</span>
              </div>
              {baselineProjection.bonusTaxes > 0 && (
                <div className="flex justify-between text-amber-300/90">
                  <span>Bonus Supplemental Taxes</span>
                  <span>-{formatCurrency(baselineProjection.bonusTaxes)}</span>
                </div>
              )}
              {baselineProjection.totalDeductions > 0 && (
                <div className="flex justify-between text-indigo-300">
                  <span>Paycheck Deductions</span>
                  <span>-{formatCurrency(baselineProjection.totalDeductions)}</span>
                </div>
              )}
              <div className="my-2 border-t border-slate-800" />
              <div className="flex justify-between text-sm font-bold text-emerald-400">
                <span>Total Take-Home Pay</span>
                <span>{formatCurrency(baselineProjection.totalNetPay)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Recurring Expenses</span>
                <span>-{formatCurrency(baselineProjection.totalExpenses)}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-emerald-500/10 px-3 py-2 text-sm font-bold text-emerald-300">
                <span>Projected Savings</span>
                <span>{formatCurrency(baselineProjection.netSavings)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
