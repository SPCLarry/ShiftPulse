import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, CheckCircle2, Info, Sparkles, TrendingUp } from 'lucide-react';
import { AppState, BonusConfig, BonusYearRule } from '../types';
import { calculateMultiYearBonuses } from '../lib/bonusEngine';
import {
  formatCompactCurrency,
  formatCurrency,
  formatCurrencyWhole,
  formatHours,
  formatPercent,
} from '../lib/format';

interface BonusViewProps {
  state: AppState;
  onUpdateBonusConfig: (config: BonusConfig) => void;
  onToggleIncludeBonus: (include: boolean) => void;
}

export const BonusView: React.FC<BonusViewProps> = ({
  state,
  onUpdateBonusConfig,
  onToggleIncludeBonus,
}) => {
  const years = [2026, 2027, 2028, 2029];

  const estimates = useMemo(
    () =>
      calculateMultiYearBonuses({
        years,
        baseRate: state.settings.baseHourlyRate,
        schedule: state.schedule,
        taxProfile: state.taxProfile,
        bonusConfig: state.bonusConfig,
        paystubs: state.paystubs,
        employeeStartDate: state.settings.employeeStartDate,
      }),
    [state]
  );

  // Also calculate +$1/hr sensitivity for fun & insight!
  const raiseEstimates = useMemo(
    () =>
      calculateMultiYearBonuses({
        years,
        baseRate: state.settings.baseHourlyRate + 1,
        schedule: state.schedule,
        taxProfile: state.taxProfile,
        bonusConfig: state.bonusConfig,
        paystubs: state.paystubs,
        employeeStartDate: state.settings.employeeStartDate,
      }),
    [state]
  );

  const b2026 = estimates[0];
  const chartData = estimates.map((e) => ({
    label: `${e.earnedYear} (${e.percentage}%)`,
    payoutLabel: `Paid Apr ${e.payoutYear}`,
    'Net Bonus': e.netBonus,
    'Supplemental Taxes': e.totalTaxes,
    Gross: e.grossBonus,
  }));

  const updateRule = (earnedYear: number, patch: Partial<BonusYearRule>) => {
    const exists = state.bonusConfig.rules.some((r) => r.earnedYear === earnedYear);
    const rules = exists
      ? state.bonusConfig.rules.map((r) =>
          r.earnedYear === earnedYear ? { ...r, ...patch } : r
        )
      : [
          ...state.bonusConfig.rules,
          {
            earnedYear,
            payoutYear: earnedYear + 1,
            payoutMonth: 4,
            percentage: 125,
            goalMet: true,
            includeHolidayInHours: false,
            ...patch,
          },
        ];
    onUpdateBonusConfig({ ...state.bonusConfig, rules });
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner for Upcoming April 2027 Payout (Earned in 2026) */}
      <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/30 p-6 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
              <Award className="h-3.5 w-3.5" /> 2026 Goal Reached · Paid April 2027
            </div>
            <h2 className="text-2xl font-bold text-white">
              April Profit-Sharing Bonus Projector
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl">
              Formula: <strong className="text-slate-200">Base Rate × Total Hours Worked (incl. OT at 1.0×) × Tier %</strong>.
              Tiers step up annually: 2026 = 50%, 2027 = 75%, 2028 = 100%, 2029+ = 125%.
            </p>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-500/35 bg-slate-950/70 px-4 py-2.5 text-xs font-semibold text-amber-200">
            <input
              type="checkbox"
              checked={state.settings.includeBonusInProjections}
              onChange={(e) => onToggleIncludeBonus(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
            Include Bonus in Projections
          </label>
        </div>

        {/* 2026 Partial Year Breakdown */}
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-[11px] uppercase text-slate-400">2026 Hours Worked</p>
            <p className="mt-1 text-xl font-bold text-white tabular-nums">
              {formatHours(b2026.totalHoursUsed)}
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {formatHours(b2026.actualHoursWorked)} actual + {formatHours(b2026.projectedRemainingHours)} proj
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-[11px] uppercase text-slate-400">2026 Gross Bonus</p>
            <p className="mt-1 text-xl font-bold text-amber-300 tabular-nums">
              {formatCurrency(b2026.grossBonus)}
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums">
              ${b2026.baseRateUsed.toFixed(2)} × {b2026.percentage}% × {formatHours(b2026.totalHoursUsed)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-[11px] uppercase text-slate-400">Supplemental Tax</p>
            <p className="mt-1 text-xl font-bold text-rose-300 tabular-nums">
              -{formatCurrency(b2026.totalTaxes)}
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {formatPercent(b2026.effectiveTaxRate)} withheld
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="text-[11px] uppercase text-emerald-300">Est. Apr 2027 Net</p>
            <p className="mt-1 text-xl font-bold text-emerald-300 tabular-nums">
              {formatCurrency(b2026.netBonus)}
            </p>
            <p className="text-[11px] text-emerald-200/80">Take-home check</p>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <p className="text-[11px] uppercase text-slate-400">2029 Full-Tier Net</p>
            <p className="mt-1 text-xl font-bold text-cyan-300 tabular-nums">
              {formatCurrencyWhole(estimates[3].netBonus)}
            </p>
            <p className="text-[11px] text-slate-400">Paid Apr 2030 (125%)</p>
          </div>
        </div>
      </div>

      {/* Multi-Year Bonus Growth Chart + Supplemental Tax Explainer */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">
                Multi-Year Bonus Growth (2026 → 2029 Earned)
              </h3>
              <p className="text-xs text-slate-400">
                Stacked net payout + supplemental taxes across stepping tier percentages
              </p>
            </div>
            <TrendingUp className="h-5 w-5 text-amber-400" />
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: -6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#cbd5e1', fontSize: 12 }} axisLine={false} tickLine={false} />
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
                <Bar dataKey="Net Bonus" stackId="b" fill="#10b981" radius={[0, 0, 4, 4]} />
                <Bar dataKey="Supplemental Taxes" stackId="b" fill="#f43f5e" opacity={0.8} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Supplemental Tax & Raise Impact */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center gap-2 text-cyan-400">
            <Info className="h-4 w-4" />
            <h3 className="text-sm font-semibold text-white">How Bonuses Are Taxed</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Bonuses are taxed as <strong className="text-slate-200">Supplemental Wages</strong> at
            payout using flat IRS &amp; state supplemental withholding rates plus FICA:
          </p>
          <div className="space-y-2 text-xs tabular-nums">
            <div className="flex justify-between rounded-lg bg-slate-800/60 px-3 py-2">
              <span className="text-slate-300">Federal Supplemental (IRS Flat)</span>
              <span className="font-semibold text-rose-300">
                {formatPercent(state.taxProfile.federalSupplementalRate * 100)}
              </span>
            </div>
            <div className="flex justify-between rounded-lg bg-slate-800/60 px-3 py-2">
              <span className="text-slate-300">{state.taxProfile.stateCode} State Supplemental</span>
              <span className="font-semibold text-rose-300">
                {formatPercent(state.taxProfile.stateSupplementalRate * 100)}
              </span>
            </div>
            <div className="flex justify-between rounded-lg bg-slate-800/60 px-3 py-2">
              <span className="text-slate-300">Social Security (up to wage cap)</span>
              <span className="font-semibold text-rose-300">
                {formatPercent(state.taxProfile.socialSecurityRate * 100, 2)}
              </span>
            </div>
            <div className="flex justify-between rounded-lg bg-slate-800/60 px-3 py-2">
              <span className="text-slate-300">Medicare</span>
              <span className="font-semibold text-rose-300">
                {formatPercent(state.taxProfile.medicareRate * 100, 2)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" /> +$1.00/hr Bonus Compounding Effect
            </div>
            <p className="mt-1.5 text-xs text-slate-300 leading-relaxed tabular-nums">
              A <strong className="text-white">+$1/hr</strong> raise doesn&apos;t just boost weekly
              checks — at your current schedule it adds{' '}
              <strong className="text-emerald-300">
                +{formatCurrencyWhole(raiseEstimates[1].netBonus - estimates[1].netBonus)}
              </strong>{' '}
              net to your 2027 bonus and{' '}
              <strong className="text-emerald-300">
                +{formatCurrencyWhole(raiseEstimates[3].netBonus - estimates[3].netBonus)}
              </strong>{' '}
              net to your 2029 bonus!
            </p>
          </div>
        </div>
      </div>

      {/* Editable Tier Rules Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <h3 className="text-base font-semibold text-white">Year-by-Year Bonus Rules & Breakdown</h3>
        <p className="mb-4 text-xs text-slate-400">
          Customize bonus %, toggle whether company goals are met, or enter a custom hours override for any year
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 pr-3 text-left">Earned Year</th>
                <th className="px-3 py-2.5 text-left">Payout</th>
                <th className="px-3 py-2.5 text-center">Goal Met</th>
                <th className="px-3 py-2.5 text-right">Tier %</th>
                <th className="px-3 py-2.5 text-right">Hours Used</th>
                <th className="px-3 py-2.5 text-right">Gross Bonus</th>
                <th className="px-3 py-2.5 text-right">Taxes</th>
                <th className="pl-3 py-2.5 text-right">Net Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {estimates.map((est) => {
                const rule = state.bonusConfig.rules.find((r) => r.earnedYear === est.earnedYear);
                return (
                  <tr key={est.earnedYear} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-3 font-semibold text-white">
                      {est.earnedYear}
                      {est.earnedYear === 2026 && (
                        <span className="ml-2 rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-300">
                          Nov–Dec Partial
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-slate-300">April {est.payoutYear}</td>
                    <td className="px-3 py-3 text-center">
                      <button
                        onClick={() => updateRule(est.earnedYear, { goalMet: !est.goalMet })}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                          est.goalMet
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-500'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {est.goalMet ? 'Met' : 'Missed'}
                      </button>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <input
                        type="number"
                        min="0"
                        max="300"
                        step="5"
                        value={est.percentage}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v >= 0) {
                            updateRule(est.earnedYear, { percentage: v });
                          }
                        }}
                        className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-right font-semibold text-amber-300"
                      />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex flex-col items-end">
                        <input
                          type="number"
                          placeholder={String(est.totalHoursUsed)}
                          value={rule?.manualHoursOverride ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            updateRule(est.earnedYear, {
                              manualHoursOverride: raw === '' ? null : Math.max(0, parseFloat(raw) || 0),
                            });
                          }}
                          className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-right text-slate-100 placeholder-slate-400"
                          title="Leave blank to auto-calculate from paystubs + schedule"
                        />
                        <span className="mt-0.5 text-[10px] text-slate-500">
                          {rule?.manualHoursOverride != null ? 'manual override' : 'auto'}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-200">
                      {formatCurrency(est.grossBonus)}
                    </td>
                    <td className="px-3 py-3 text-right text-rose-300">
                      -{formatCurrency(est.totalTaxes)}
                    </td>
                    <td className="pl-3 py-3 text-right text-sm font-bold text-emerald-400">
                      {formatCurrency(est.netBonus)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
