import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  PiggyBank,
  Plus,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  AppState,
  ExpenseCategory,
  ExpenseFrequency,
  RecurringExpense,
  SavingsGoal,
} from '../types';
import {
  calculateBreakEvenHours,
  calculateMonthlyExpenseTotal,
  calculatePeriodProjection,
  calculateWeeklyPaycheck,
  normalizeExpenseToMonthly,
} from '../lib/payEngine';
import {
  formatCompactCurrency,
  formatCurrency,
  formatCurrencyWhole,
  formatHours,
  formatPercent,
} from '../lib/format';

interface BudgetViewProps {
  state: AppState;
  onUpdateExpenses: (expenses: RecurringExpense[]) => void;
  onUpdateGoals: (goals: SavingsGoal[]) => void;
}

const CATEGORIES: ExpenseCategory[] = [
  'Housing',
  'Utilities',
  'Food & Groceries',
  'Auto & Fuel',
  'Debt & Loans',
  'Insurance',
  'Subscriptions',
  'Personal',
  'Savings & Investing',
  'Other',
];

const FREQUENCIES: { value: ExpenseFrequency; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Bi-Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'annual', label: 'Annual' },
];

const CAT_COLORS = [
  '#f43f5e',
  '#f59e0b',
  '#38bdf8',
  '#a855f7',
  '#10b981',
  '#ec4899',
  '#6366f1',
  '#14b8a6',
  '#eab308',
  '#64748b',
];

const QUICK_STARTERS: { name: string; category: ExpenseCategory; amount: number; frequency: ExpenseFrequency }[] = [
  { name: 'Rent / Mortgage', category: 'Housing', amount: 1100, frequency: 'monthly' },
  { name: 'Electric & Utilities', category: 'Utilities', amount: 180, frequency: 'monthly' },
  { name: 'Groceries & Food', category: 'Food & Groceries', amount: 120, frequency: 'weekly' },
  { name: 'Gas & Commute', category: 'Auto & Fuel', amount: 65, frequency: 'weekly' },
  { name: 'Auto Insurance', category: 'Insurance', amount: 145, frequency: 'monthly' },
  { name: 'Phone & Internet', category: 'Utilities', amount: 135, frequency: 'monthly' },
];

export const BudgetView: React.FC<BudgetViewProps> = ({
  state,
  onUpdateExpenses,
  onUpdateGoals,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Housing');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<ExpenseFrequency>('monthly');

  // Savings goal form
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');

  const weeklyPay = useMemo(
    () =>
      calculateWeeklyPaycheck(
        state.schedule,
        state.settings.baseHourlyRate,
        state.taxProfile
      ),
    [state.schedule, state.settings.baseHourlyRate, state.taxProfile]
  );

  const annualProj = useMemo(
    () =>
      calculatePeriodProjection({
        label: '2027 Annual',
        startDate: '2027-01-01',
        endDate: '2027-12-31',
        baseRate: state.settings.baseHourlyRate,
        schedule: state.schedule,
        taxProfile: state.taxProfile,
        bonusConfig: state.bonusConfig,
        includeBonus: state.settings.includeBonusInProjections,
        expenses: state.expenses,
        paystubs: state.paystubs,
        employeeStartDate: state.settings.employeeStartDate,
      }),
    [state]
  );

  const monthlyNetRegular = (weeklyPay.netPay * 52) / 12;
  const monthlyNetWithBonus = annualProj.totalNetPay / 12;
  const monthlyExpenses = useMemo(
    () => calculateMonthlyExpenseTotal(state.expenses),
    [state.expenses]
  );
  const monthlySavingsRegular = monthlyNetRegular - monthlyExpenses;
  const monthlySavingsWithBonus = monthlyNetWithBonus - monthlyExpenses;
  const savingsRateRegular =
    monthlyNetRegular > 0 ? (monthlySavingsRegular / monthlyNetRegular) * 100 : 0;

  const breakEven = useMemo(
    () =>
      calculateBreakEvenHours({
        monthlyExpenses,
        baseRate: state.settings.baseHourlyRate,
        schedule: state.schedule,
        taxProfile: state.taxProfile,
      }),
    [monthlyExpenses, state.settings.baseHourlyRate, state.schedule, state.taxProfile]
  );

  // Group expenses by category for pie chart
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of state.expenses) {
      if (!e.enabled) continue;
      const m = normalizeExpenseToMonthly(e.amount, e.frequency);
      map.set(e.category, (map.get(e.category) ?? 0) + m);
    }
    return Array.from(map.entries())
      .map(([cat, value]) => ({ name: cat, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value);
  }, [state.expenses]);

  const cashflowBarData = [
    {
      name: 'Monthly Flow',
      'Net Pay': Math.round(monthlyNetWithBonus),
      Expenses: Math.round(monthlyExpenses),
      Savings: Math.max(0, Math.round(monthlySavingsWithBonus)),
    },
  ];

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!name.trim() || !Number.isFinite(num) || num <= 0) return;
    const next: RecurringExpense = {
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      category,
      amount: num,
      frequency,
      enabled: true,
    };
    onUpdateExpenses([...state.expenses, next]);
    setName('');
    setAmount('');
  };

  const addStarter = (s: (typeof QUICK_STARTERS)[number]) => {
    const next: RecurringExpense = {
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: s.name,
      category: s.category,
      amount: s.amount,
      frequency: s.frequency,
      enabled: true,
    };
    onUpdateExpenses([...state.expenses, next]);
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(goalTarget);
    const current = parseFloat(goalCurrent) || 0;
    if (!goalName.trim() || !Number.isFinite(target) || target <= 0) return;
    const palette = ['#10b981', '#22d3ee', '#f59e0b', '#a855f7', '#38bdf8'];
    const next: SavingsGoal = {
      id: `goal_${Date.now()}`,
      name: goalName.trim(),
      targetAmount: target,
      currentAmount: Math.max(0, current),
      color: palette[state.savingsGoals.length % palette.length],
    };
    onUpdateGoals([...state.savingsGoals, next]);
    setGoalName('');
    setGoalTarget('');
    setGoalCurrent('0');
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Monthly Net (Reg)</span>
            <Wallet className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {formatCurrencyWhole(monthlyNetRegular)}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {state.settings.includeBonusInProjections
              ? `${formatCurrencyWhole(monthlyNetWithBonus)}/mo incl. bonus`
              : 'Regular paychecks only'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Monthly Expenses</span>
            <TrendingUp className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-300 tabular-nums">
            {formatCurrencyWhole(monthlyExpenses)}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {formatCurrencyWhole(monthlyExpenses * 12)} / year
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>Monthly Savings</span>
            <PiggyBank className="h-4 w-4 text-emerald-400" />
          </div>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              monthlySavingsRegular >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCurrencyWhole(monthlySavingsRegular)}
          </p>
          <p className="text-xs text-emerald-200/80 tabular-nums">
            {formatPercent(savingsRateRegular)} savings rate
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Break-Even (No OT)</span>
            <Target className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-cyan-300 tabular-nums">
            {formatHours(breakEven.fourWeekMonthHours)}
            <span className="text-sm font-normal text-slate-400">/wk</span>
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            4-check mo · {formatHours(breakEven.avgMonthHours)}/wk avg mo
          </p>
        </div>
      </div>

      {/* Add Recurring Expense + Charts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-white">Recurring Expenses</h3>
            <p className="text-xs text-slate-400">
              Add weekly, bi-weekly, monthly, quarterly, or annual bills — automatically normalized
              across all projections
            </p>
          </div>

          {/* Add Expense Form */}
          <form onSubmit={handleAddExpense} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Expense name (e.g. Rent, Car Loan)"
              className="sm:col-span-4 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="sm:col-span-3 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="$ Amount"
              className="sm:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 tabular-nums focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as ExpenseFrequency)}
              className="sm:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              {FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="sm:col-span-1 flex items-center justify-center rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition"
              title="Add Expense"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          {/* Quick Starter Templates */}
          {state.expenses.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-4">
              <p className="text-xs font-medium text-slate-300 mb-2.5">
                Quick-add common recurring bills (editable anytime):
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_STARTERS.map((s) => (
                  <button
                    key={s.name}
                    onClick={() => addStarter(s)}
                    className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition"
                  >
                    + {s.name} (${s.amount}/{s.frequency === 'weekly' ? 'wk' : 'mo'})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Expense Table */}
          {state.expenses.length > 0 && (
            <div className="space-y-2">
              {state.expenses.map((exp) => {
                const monthlyEq = normalizeExpenseToMonthly(exp.amount, exp.frequency);
                return (
                  <div
                    key={exp.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                      exp.enabled
                        ? 'border-slate-800 bg-slate-950/60'
                        : 'border-slate-800/40 bg-slate-950/20 opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-[160px]">
                      <input
                        type="checkbox"
                        checked={exp.enabled}
                        onChange={(e) =>
                          onUpdateExpenses(
                            state.expenses.map((x) =>
                              x.id === exp.id ? { ...x, enabled: e.target.checked } : x
                            )
                          )
                        }
                        className="h-4 w-4 accent-emerald-400"
                      />
                      <div>
                        <p className="font-semibold text-slate-100">{exp.name}</p>
                        <p className="text-[11px] text-slate-400">{exp.category}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 tabular-nums">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={exp.amount}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            if (Number.isFinite(v) && v >= 0) {
                              onUpdateExpenses(
                                state.expenses.map((x) =>
                                  x.id === exp.id ? { ...x, amount: v } : x
                                )
                              );
                            }
                          }}
                          className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right font-semibold text-white"
                        />
                        <select
                          value={exp.frequency}
                          onChange={(e) =>
                            onUpdateExpenses(
                              state.expenses.map((x) =>
                                x.id === exp.id
                                  ? { ...x, frequency: e.target.value as ExpenseFrequency }
                                  : x
                              )
                            )
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300"
                        >
                          {FREQUENCIES.map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <span className="w-20 text-right font-semibold text-rose-300">
                        {formatCurrency(monthlyEq)}/mo
                      </span>

                      <button
                        onClick={() =>
                          onUpdateExpenses(state.expenses.filter((x) => x.id !== exp.id))
                        }
                        className="rounded-lg p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                        aria-label={`Delete ${exp.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Expense Breakdown Donut + Monthly Comparison */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-semibold text-white">Expenses by Category</h3>
            {categoryData.length > 0 ? (
              <>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={74}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {categoryData.map((entry, idx) => (
                          <Cell key={entry.name} fill={CAT_COLORS[idx % CAT_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(v: number) => `${formatCurrency(v)}/mo`}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 text-xs">
                  {categoryData.map((c, idx) => (
                    <div key={c.name} className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-slate-300">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: CAT_COLORS[idx % CAT_COLORS.length] }}
                        />
                        {c.name}
                      </span>
                      <span className="font-semibold text-slate-100 tabular-nums">
                        {formatCurrency(c.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="py-12 text-center text-xs text-slate-500">
                Add expenses to see your category breakdown chart.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="mb-2 text-sm font-semibold text-white">Monthly Income vs Bills</h3>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashflowBarData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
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
                    formatter={(v: number) => formatCurrencyWhole(v)}
                  />
                  <Bar dataKey="Net Pay" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Expenses" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Savings" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* SAVINGS GOALS TRACKER */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-white">Savings Goals & Time-to-Goal ETA</h3>
          <p className="text-xs text-slate-400">
            See how quickly your projected savings rate hits major targets (Emergency Fund, Vehicle, House, Investments)
          </p>
        </div>

        <form onSubmit={handleAddGoal} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            value={goalName}
            onChange={(e) => setGoalName(e.target.value)}
            placeholder="Goal name (e.g., 6-Month Emergency Fund)"
            className="sm:col-span-5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <input
            type="number"
            min="1"
            value={goalTarget}
            onChange={(e) => setGoalTarget(e.target.value)}
            placeholder="Target $"
            className="sm:col-span-3 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 tabular-nums focus:border-emerald-500 focus:outline-none"
          />
          <input
            type="number"
            min="0"
            value={goalCurrent}
            onChange={(e) => setGoalCurrent(e.target.value)}
            placeholder="Saved so far $"
            className="sm:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 tabular-nums focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="sm:col-span-2 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition"
          >
            + Add Goal
          </button>
        </form>

        {state.savingsGoals.length > 0 && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {state.savingsGoals.map((g) => {
              const remaining = Math.max(0, g.targetAmount - g.currentAmount);
              const pct = Math.min(100, (g.currentAmount / g.targetAmount) * 100);
              const monthsToGoal =
                remaining === 0
                  ? 0
                  : monthlySavingsWithBonus > 0
                  ? remaining / monthlySavingsWithBonus
                  : null;

              return (
                <div
                  key={g.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-white">{g.name}</p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {formatCurrencyWhole(g.currentAmount)} of {formatCurrencyWhole(g.targetAmount)}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        onUpdateGoals(state.savingsGoals.filter((x) => x.id !== g.id))
                      }
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: g.color }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-slate-200">{formatPercent(pct, 0)}</span>
                    <span className="text-cyan-300">
                      {monthsToGoal === 0
                        ? 'Reached!'
                        : monthsToGoal != null
                        ? `~${monthsToGoal < 1 ? '<1' : monthsToGoal.toFixed(1)} months to go`
                        : 'Increase savings'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
