import React, { useMemo } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Award,
  CalendarClock,
  Clock,
  DollarSign,
  PiggyBank,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { AppState, DAYS_ORDER, DAY_LABELS, ImportResult, Paystub } from '../types';
import {
  calculateBreakEvenHours,
  calculateMonthlyExpenseTotal,
  calculatePeriodProjection,
  calculateWeeklyPaycheck,
} from '../lib/payEngine';
import { calculateBonusForEarnedYear } from '../lib/bonusEngine';
import {
  formatCompactCurrency,
  formatCurrency,
  formatCurrencyWhole,
  formatHours,
  formatPercent,
  formatShortDate,
} from '../lib/format';
import { PdfImportDropzone } from './PdfImportDropzone';

interface DashboardViewProps {
  state: AppState;
  onImportComplete: (mergedStubs: Paystub[], results: ImportResult[]) => void;
  onNavigate: (tab: string) => void;
  onToggleBonus: (include: boolean) => void;
}

const PIE_COLORS = ['#10b981', '#f43f5e', '#f59e0b', '#38bdf8', '#a855f7', '#64748b'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  onImportComplete,
  onNavigate,
  onToggleBonus,
}) => {
  const { settings, schedule, taxProfile, bonusConfig, expenses, paystubs } = state;

  const weeklyPay = useMemo(
    () => calculateWeeklyPaycheck(schedule, settings.baseHourlyRate, taxProfile),
    [schedule, settings.baseHourlyRate, taxProfile]
  );

  // Full 2027 projection (next full year with April 2027 bonus for 2026!)
  const annualProjection = useMemo(
    () =>
      calculatePeriodProjection({
        label: '2027 Annual Projection',
        startDate: '2027-01-01',
        endDate: '2027-12-31',
        baseRate: settings.baseHourlyRate,
        schedule,
        taxProfile,
        bonusConfig,
        includeBonus: settings.includeBonusInProjections,
        expenses,
        paystubs,
        employeeStartDate: settings.employeeStartDate,
      }),
    [settings, schedule, taxProfile, bonusConfig, expenses, paystubs]
  );

  const nextBonus = useMemo(
    () =>
      calculateBonusForEarnedYear({
        earnedYear: 2026,
        baseRate: settings.baseHourlyRate,
        schedule,
        taxProfile,
        bonusConfig,
        paystubs,
        employeeStartDate: settings.employeeStartDate,
      }),
    [settings, schedule, taxProfile, bonusConfig, paystubs]
  );

  const monthlyExpenses = useMemo(() => calculateMonthlyExpenseTotal(expenses), [expenses]);
  const avgMonthlyNet = annualProjection.totalNetPay / 12;
  const avgMonthlySavings = annualProjection.netSavings / 12;

  // Daily breakdown for bar chart
  const dailyChartData = useMemo(
    () =>
      DAYS_ORDER.map((dk) => {
        const d = weeklyPay.weeklyBreakdown.days[dk];
        return {
          day: DAY_LABELS[dk].short,
          Regular: d.regularHours,
          Overtime: d.totalOtHours,
          gross: d.grossPay,
        };
      }),
    [weeklyPay]
  );

  // Dollar allocation donut chart
  const allocationData = useMemo(() => {
    const items = [
      { name: 'Net Savings', value: Math.max(0, annualProjection.netSavings) },
      { name: 'Expenses', value: annualProjection.totalExpenses },
      { name: 'Federal Tax', value: annualProjection.federalTax + (annualProjection.bonusesIncluded.reduce((s, b) => s + b.federalTax, 0)) },
      { name: `${taxProfile.stateCode} State Tax`, value: annualProjection.stateTax + (annualProjection.bonusesIncluded.reduce((s, b) => s + b.stateTax, 0)) },
      {
        name: 'FICA (SS+Med)',
        value:
          annualProjection.socialSecurityTax +
          annualProjection.medicareTax +
          annualProjection.bonusesIncluded.reduce((s, b) => s + b.socialSecurityTax + b.medicareTax, 0),
      },
      { name: 'Deductions', value: annualProjection.totalDeductions },
    ].filter((x) => x.value > 0);
    return items;
  }, [annualProjection, taxProfile.stateCode]);

  const latestStub = paystubs[0];
  const effectiveNetHourly =
    weeklyPay.totalHours > 0 ? weeklyPay.netPay / weeklyPay.totalHours : 0;
  const breakEven = useMemo(
    () =>
      calculateBreakEvenHours({
        monthlyExpenses,
        baseRate: settings.baseHourlyRate,
        schedule,
        taxProfile,
      }),
    [monthlyExpenses, settings.baseHourlyRate, schedule, taxProfile]
  );

  return (
    <div className="space-y-6">
      {/* Quick PDF Import */}
      <PdfImportDropzone
        existingStubs={paystubs}
        onImportComplete={onImportComplete}
        compact={paystubs.length > 0}
      />

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Annual Net */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              2027 Projected Net
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-white tabular-nums">
            {formatCurrencyWhole(annualProjection.totalNetPay)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
            <span>Gross {formatCompactCurrency(annualProjection.totalGrossPay)}</span>
            <span className="text-emerald-400 font-medium">
              {formatPercent(annualProjection.effectiveTaxRate)} eff. tax
            </span>
          </div>
        </div>

        {/* Card 2: Weekly Take-Home */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Weekly Take-Home
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-white tabular-nums">
            {formatCurrency(weeklyPay.netPay)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-400 tabular-nums">
            <span>
              {formatHours(weeklyPay.regularHours)} ST + {formatHours(weeklyPay.overtimeHours)} OT
            </span>
            <span className="text-cyan-400 font-medium">
              ${settings.baseHourlyRate.toFixed(2)}/hr
            </span>
          </div>
        </div>

        {/* Card 3: Monthly Savings */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Avg Monthly Savings
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <PiggyBank className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-3 text-3xl font-bold tracking-tight tabular-nums ${
              avgMonthlySavings >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCurrencyWhole(avgMonthlySavings)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-400 tabular-nums">
            <span>
              {expenses.length === 0 ? (
                <button
                  onClick={() => onNavigate('budget')}
                  className="text-cyan-400 hover:underline"
                >
                  + Add expenses
                </button>
              ) : (
                `Bills ${formatCurrencyWhole(monthlyExpenses)}/mo`
              )}
            </span>
            <span className="font-medium text-slate-200">
              {formatPercent(annualProjection.savingsRate)} saved
            </span>
          </div>
        </div>

        {/* Card 4: Next April Bonus */}
        <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-slate-900/90 to-amber-950/20 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-amber-300/90">
              Apr 2027 Bonus (Net)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-amber-300 tabular-nums">
            {formatCurrencyWhole(nextBonus.netBonus)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-400 tabular-nums">
            <span>
              2026 @ {nextBonus.percentage}% ({formatHours(nextBonus.totalHoursUsed)})
            </span>
            <button
              onClick={() => onToggleBonus(!settings.includeBonusInProjections)}
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold transition ${
                settings.includeBonusInProjections
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {settings.includeBonusInProjections ? 'Included' : 'Excluded'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Chart Row: 12-Month Cashflow & Cumulative Savings */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-white">
                2027 Monthly Cashflow & Cumulative Savings
              </h3>
              <p className="text-xs text-slate-400">
                Regular take-home, April profit-sharing payout, expenses, and cumulative savings curve
              </p>
            </div>
            <button
              onClick={() => onNavigate('projector')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition"
            >
              Open What-If Projector <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={annualProjection.monthlyTimeline}
                margin={{ top: 10, right: 12, left: -6, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="cumSavGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  yAxisId="left"
                  tickFormatter={(v) => formatCompactCurrency(v)}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tickFormatter={(v) => formatCompactCurrency(v)}
                  tick={{ fill: '#38bdf8', fontSize: 11 }}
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
                  formatter={(value: number, name: string) => [formatCurrency(value), name]}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  yAxisId="left"
                  dataKey="netRegular"
                  name="Net Regular"
                  stackId="income"
                  fill="#10b981"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  yAxisId="left"
                  dataKey="netBonus"
                  name="Net Bonus"
                  stackId="income"
                  fill="#f59e0b"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  yAxisId="left"
                  dataKey="expenses"
                  name="Expenses"
                  fill="#f43f5e"
                  opacity={0.75}
                  radius={[4, 4, 0, 0]}
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="cumulativeSavings"
                  name="Cumulative Savings"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  fill="url(#cumSavGrad)"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Where Every Dollar Goes Donut */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">Where Every Gross Dollar Goes</h3>
            <p className="text-xs text-slate-400">
              Annual 2027 split across taxes, bills & net savings
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={allocationData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={3}
                  stroke="none"
                >
                  {allocationData.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(v: number) => formatCurrencyWhole(v)}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {allocationData.map((item, idx) => (
              <div
                key={item.name}
                className="flex items-center justify-between rounded-lg bg-slate-800/50 px-2.5 py-1.5"
              >
                <span className="flex items-center gap-1.5 text-slate-300 truncate">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {item.name}
                </span>
                <span className="font-semibold text-slate-100 tabular-nums">
                  {formatCompactCurrency(item.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Weekly Shift Profile + Real Paystub & Insight Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Weekly Shift Hours Chart */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">Weekly Shift Schedule (Paid Hours)</h3>
              <p className="text-xs text-slate-400">
                Daily 1.5× OT over {schedule.dailyOtThreshold}h/day · 30m unpaid lunch deducted
              </p>
            </div>
            <span className="rounded-xl bg-slate-800 px-3 py-1 text-xs font-semibold text-emerald-300 tabular-nums">
              {formatHours(weeklyPay.totalHours)} / wk
            </span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(v: number, name: string) => [`${v} hrs`, name]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Regular" stackId="h" fill="#10b981" radius={[0, 0, 4, 4]} />
                <Bar dataKey="Overtime" stackId="h" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Real Data Snapshot & Smart Insights */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" /> Real Paystub Data
              </div>
              {latestStub ? (
                <div className="mt-3 space-y-2.5">
                  <div>
                    <p className="text-xs text-slate-400">Latest Paycheck ({formatShortDate(latestStub.payDate)})</p>
                    <p className="text-2xl font-bold text-white tabular-nums">
                      {formatCurrency(latestStub.netPay)}
                    </p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      Gross {formatCurrency(latestStub.totalGross)} · {formatHours(latestStub.totalHoursWorked)} worked
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                    <div>
                      <p className="text-[11px] text-slate-400">YTD Worked</p>
                      <p className="text-sm font-semibold text-slate-100 tabular-nums">
                        {formatHours(latestStub.ytdHoursWorked)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">PTO Balance</p>
                      <p className="text-sm font-semibold text-cyan-300 tabular-nums">
                        {latestStub.ptoAvailable != null ? formatHours(latestStub.ptoAvailable) : '—'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-400 leading-relaxed">
                  Import your Paycor PDF above to lock in real YTD hours, auto-calibrate your tax
                  rate, and track PTO accrual automatically.
                </p>
              )}
            </div>
            <button
              onClick={() => onNavigate('paystubs')}
              className="mt-4 w-full rounded-xl bg-slate-800 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
            >
              {paystubs.length > 0 ? `View All ${paystubs.length} Paystubs` : 'Go to Paystub Vault'}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                <Clock className="h-3.5 w-3.5" /> Shift Freedom Insights
              </div>
              <div className="mt-3 space-y-3">
                <div>
                  <p className="text-xs text-slate-400">Effective Net Rate (After Tax)</p>
                  <p className="text-2xl font-bold text-white tabular-nums">
                    {formatCurrency(effectiveNetHourly)}
                    <span className="text-sm font-normal text-slate-400">/hr</span>
                  </p>
                </div>
                <div className="space-y-1.5 border-t border-slate-800 pt-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Break-even (4-check mo, no OT)</span>
                    <span className="font-semibold text-slate-100 tabular-nums">
                      {monthlyExpenses > 0
                        ? `${formatHours(breakEven.fourWeekMonthHours)} (${formatHours(breakEven.avgMonthHours)} avg)`
                        : 'Add expenses'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Avg Monthly Net</span>
                    <span className="font-semibold text-emerald-300 tabular-nums">
                      {formatCurrencyWhole(avgMonthlyNet)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Marginal Fed Bracket</span>
                    <span className="font-semibold text-amber-300 tabular-nums">
                      {formatPercent(weeklyPay.marginalFederalRate * 100, 0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <button
              onClick={() => onNavigate('bonus')}
              className="mt-4 w-full rounded-xl bg-amber-500/15 border border-amber-500/30 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition"
            >
              Explore 2026–2029 Bonus Growth
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
