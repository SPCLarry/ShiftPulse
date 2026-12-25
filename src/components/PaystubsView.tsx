import React, { useMemo, useState } from 'react';
import {
  Bar,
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
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AppState, ImportResult, Paystub } from '../types';
import { calculatePaycheckTaxes } from '../lib/taxEngine';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateRange,
  formatHours,
  formatPercent,
  formatShortDate,
} from '../lib/format';
import { PdfImportDropzone } from './PdfImportDropzone';

interface PaystubsViewProps {
  state: AppState;
  onImportComplete: (mergedStubs: Paystub[], results: ImportResult[]) => void;
  onDeleteStub: (id: string) => void;
}

export const PaystubsView: React.FC<PaystubsViewProps> = ({
  state,
  onImportComplete,
  onDeleteStub,
}) => {
  const { paystubs, taxProfile } = state;
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(paystubs[0]?.id ?? null);

  const chronologicalStubs = useMemo(
    () => [...paystubs].sort((a, b) => a.payDate.localeCompare(b.payDate)),
    [paystubs]
  );

  const filteredStubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return paystubs;
    return paystubs.filter(
      (s) =>
        s.payDate.includes(q) ||
        s.payPeriodStart.includes(q) ||
        s.payPeriodEnd.includes(q) ||
        (s.receiptNumber ?? '').toLowerCase().includes(q) ||
        s.employer.toLowerCase().includes(q)
    );
  }, [paystubs, search]);

  const stats = useMemo(() => {
    if (paystubs.length === 0) return null;
    const latest = paystubs[0];
    const totalGross = paystubs.reduce((s, p) => s + p.totalGross, 0);
    const totalNet = paystubs.reduce((s, p) => s + p.netPay, 0);
    const totalTaxes = paystubs.reduce((s, p) => s + p.totalTaxes, 0);
    const totalHours = paystubs.reduce((s, p) => s + p.totalHoursWorked, 0);

    // Estimate PTO accrual per week if >= 2 stubs with PTO available
    const withPto = chronologicalStubs.filter((s) => s.ptoAvailable != null);
    let ptoRate: number | null = null;
    if (withPto.length >= 2) {
      const first = withPto[0].ptoAvailable!;
      const last = withPto[withPto.length - 1].ptoAvailable!;
      ptoRate = (last - first) / (withPto.length - 1);
    }

    return {
      count: paystubs.length,
      avgNet: totalNet / paystubs.length,
      avgGross: totalGross / paystubs.length,
      avgHours: totalHours / paystubs.length,
      effTaxRate: totalGross > 0 ? (totalTaxes / totalGross) * 100 : 0,
      latestYtdGross: latest.ytdGross || totalGross,
      latestYtdHoursWorked: latest.ytdHoursWorked || totalHours,
      latestPto: latest.ptoAvailable,
      ptoRate,
    };
  }, [paystubs, chronologicalStubs]);

  // Tax model verification against every real stub
  const taxAccuracy = useMemo(() => {
    if (paystubs.length === 0) return null;
    const rows = paystubs.map((stub) => {
      const predicted = calculatePaycheckTaxes(
        {
          grossPay: stub.totalGross,
          regularHours: 40,
          overtimeHours: Math.max(0, stub.totalHoursUnit - 40),
          regularPay: stub.totalGross,
          overtimePay: 0,
        },
        taxProfile
      );
      const diff = Math.round((predicted.totalTaxes - stub.totalTaxes) * 100) / 100;
      return {
        payDate: stub.payDate,
        actualTax: stub.totalTaxes,
        predictedTax: predicted.totalTaxes,
        diff,
      };
    });
    const maxAbsDiff = Math.max(...rows.map((r) => Math.abs(r.diff)));
    return { rows, maxAbsDiff };
  }, [paystubs, taxProfile]);

  const chartData = useMemo(
    () =>
      chronologicalStubs.map((s) => ({
        date: formatShortDate(s.payDate).replace(/,\s*\d{4}$/, ''),
        Gross: s.totalGross,
        Net: s.netPay,
        Taxes: s.totalTaxes,
        Hours: s.totalHoursWorked,
      })),
    [chronologicalStubs]
  );

  return (
    <div className="space-y-6">
      <PdfImportDropzone existingStubs={paystubs} onImportComplete={onImportComplete} />

      {stats && (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-[11px] font-medium uppercase text-slate-400">Stored Stubs</p>
              <p className="mt-1.5 text-2xl font-bold text-white tabular-nums">{stats.count}</p>
              <p className="text-xs text-slate-400">Unique paychecks</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-[11px] font-medium uppercase text-slate-400">Avg Weekly Net</p>
              <p className="mt-1.5 text-2xl font-bold text-emerald-400 tabular-nums">
                {formatCurrency(stats.avgNet)}
              </p>
              <p className="text-xs text-slate-400 tabular-nums">
                Gross {formatCurrency(stats.avgGross)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-[11px] font-medium uppercase text-slate-400">YTD Hours Worked</p>
              <p className="mt-1.5 text-2xl font-bold text-amber-300 tabular-nums">
                {formatHours(stats.latestYtdHoursWorked)}
              </p>
              <p className="text-xs text-slate-400 tabular-nums">
                Avg {formatHours(stats.avgHours)}/wk
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-[11px] font-medium uppercase text-slate-400">Real Eff. Tax Rate</p>
              <p className="mt-1.5 text-2xl font-bold text-rose-300 tabular-nums">
                {formatPercent(stats.effTaxRate)}
              </p>
              <p className="text-xs text-slate-400">Fed + {taxProfile.stateCode} + FICA</p>
            </div>
            <div className="col-span-2 lg:col-span-1 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-[11px] font-medium uppercase text-slate-400">PTO Balance</p>
              <p className="mt-1.5 text-2xl font-bold text-cyan-300 tabular-nums">
                {stats.latestPto != null ? formatHours(stats.latestPto) : '—'}
              </p>
              <p className="text-xs text-slate-400 tabular-nums">
                {stats.ptoRate != null && stats.ptoRate > 0
                  ? `+${stats.ptoRate.toFixed(2)}h / wk accrued`
                  : 'From latest stub'}
              </p>
            </div>
          </div>

          {/* Historical Paycheck Chart + Tax Model Verification */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-base font-semibold text-white">Paycheck History & Hours Worked</h3>
              <p className="mb-4 text-xs text-slate-400">
                Real imported gross pay, take-home pay, and hours worked per pay period
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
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
                      tickFormatter={(v) => `${v}h`}
                      tick={{ fill: '#f59e0b', fontSize: 11 }}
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
                      formatter={(val: number, name: string) =>
                        name === 'Hours' ? [`${val} hrs`, 'Hours Worked'] : [formatCurrency(val), name]
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar yAxisId="left" dataKey="Net" stackId="p" fill="#10b981" radius={[0, 0, 4, 4]} />
                    <Bar yAxisId="left" dataKey="Taxes" stackId="p" fill="#f43f5e" opacity={0.8} radius={[4, 4, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="Hours"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#f59e0b' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {taxAccuracy && (
              <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/70 p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-emerald-400">
                      <ShieldCheck className="h-5 w-5" />
                      <h3 className="text-sm font-semibold text-white">Tax Model Calibration</h3>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        taxAccuracy.maxAbsDiff <= 0.05
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      Max diff {formatCurrency(taxAccuracy.maxAbsDiff)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">
                    Comparing ShiftPulse&apos;s tax engine against your actual imported paystubs:
                  </p>

                  <div className="mt-4 space-y-2 max-h-52 overflow-y-auto pr-1">
                    {taxAccuracy.rows.map((r) => (
                      <div
                        key={r.payDate}
                        className="flex items-center justify-between rounded-xl bg-slate-800/60 px-3 py-2 text-xs tabular-nums"
                      >
                        <span className="text-slate-300">{formatShortDate(r.payDate)}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-400">Act {formatCurrency(r.actualTax)}</span>
                          <span
                            className={`font-semibold ${
                              Math.abs(r.diff) <= 0.05 ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {Math.abs(r.diff) <= 0.01 ? (
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Exact
                              </span>
                            ) : (
                              formatCurrency(r.diff, true)
                            )}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-slate-500">
                  Uses IRS 2026 Pub 15-T + {taxProfile.stateCode} withholding + $
                  {taxProfile.stateAdditionalWeekly.toFixed(2)} extra state withholding.
                </p>
              </div>
            )}
          </div>

          {/* Searchable Paystub Ledger */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-semibold text-white">Imported Paystubs</h3>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search date or receipt #..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredStubs.map((stub) => {
                const isOpen = expandedId === stub.id;
                return (
                  <div
                    key={stub.id}
                    className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/50 transition hover:border-slate-700"
                  >
                    <button
                      onClick={() => setExpandedId(isOpen ? null : stub.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left"
                    >
                      <div className="min-w-[180px]">
                        <p className="text-sm font-semibold text-white">
                          Pay Date: {formatShortDate(stub.payDate)}
                        </p>
                        <p className="text-xs text-slate-400">
                          Period {formatDateRange(stub.payPeriodStart, stub.payPeriodEnd)}
                          {stub.receiptNumber ? ` · DD #${stub.receiptNumber}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                        <div className="text-right">
                          <p className="text-slate-400">Hours</p>
                          <p className="font-semibold text-slate-200">
                            {formatHours(stub.totalHoursWorked)}
                            {stub.totalHoursUnit > stub.totalHoursWorked && (
                              <span className="text-cyan-400">
                                {' '}
                                (+{formatHours(stub.totalHoursUnit - stub.totalHoursWorked)} hol)
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-slate-400">Gross</p>
                          <p className="font-semibold text-slate-200">{formatCurrency(stub.totalGross)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-slate-400">Taxes</p>
                          <p className="font-semibold text-rose-300">-{formatCurrency(stub.totalTaxes)}</p>
                        </div>
                        <div className="text-right min-w-[82px]">
                          <p className="text-slate-400">Net Pay</p>
                          <p className="text-sm font-bold text-emerald-400">
                            {formatCurrency(stub.netPay)}
                          </p>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-slate-800/80 bg-slate-900/40 px-4 py-4 space-y-4">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          {/* Earnings Table */}
                          <div>
                            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                              Earnings
                            </h4>
                            <div className="overflow-x-auto rounded-lg border border-slate-800">
                              <table className="w-full text-xs tabular-nums">
                                <thead className="bg-slate-800/60 text-slate-400">
                                  <tr>
                                    <th className="px-2.5 py-1.5 text-left">Type</th>
                                    <th className="px-2.5 py-1.5 text-right">Rate</th>
                                    <th className="px-2.5 py-1.5 text-right">Hrs</th>
                                    <th className="px-2.5 py-1.5 text-right">Current</th>
                                    <th className="px-2.5 py-1.5 text-right">YTD</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                  {stub.earnings.map((e, i) => (
                                    <tr key={`${e.code}-${i}`}>
                                      <td className="px-2.5 py-1.5 font-medium text-slate-200">{e.code}</td>
                                      <td className="px-2.5 py-1.5 text-right text-slate-400">
                                        {e.rate > 0 ? `$${e.rate.toFixed(2)}` : '—'}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right text-slate-300">
                                        {e.currentHours > 0 ? e.currentHours.toFixed(2) : '—'}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right text-emerald-300">
                                        {e.currentAmount > 0 ? formatCurrency(e.currentAmount) : '—'}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right text-slate-400">
                                        {formatCurrency(e.ytdAmount)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Taxes Table */}
                          <div>
                            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                              Taxes & Deductions
                            </h4>
                            <div className="overflow-x-auto rounded-lg border border-slate-800">
                              <table className="w-full text-xs tabular-nums">
                                <thead className="bg-slate-800/60 text-slate-400">
                                  <tr>
                                    <th className="px-2.5 py-1.5 text-left">Code</th>
                                    <th className="px-2.5 py-1.5 text-right">Current</th>
                                    <th className="px-2.5 py-1.5 text-right">YTD</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                  {stub.taxes.map((t) => (
                                    <tr key={t.code}>
                                      <td className="px-2.5 py-1.5 font-medium text-slate-200">{t.code}</td>
                                      <td className="px-2.5 py-1.5 text-right text-rose-300">
                                        {formatCurrency(t.current)}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right text-slate-400">
                                        {formatCurrency(t.ytd)}
                                      </td>
                                    </tr>
                                  ))}
                                  {stub.deductions.map((d) => (
                                    <tr key={d.name}>
                                      <td className="px-2.5 py-1.5 font-medium text-indigo-300">
                                        {d.name} {d.preTax ? '(Pre-tax)' : ''}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right text-indigo-300">
                                        {formatCurrency(d.current)}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right text-slate-400">
                                        {formatCurrency(d.ytd)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs text-slate-400">
                          <span>
                            {stub.employer} · {stub.employeeName}
                            {stub.jobTitle ? ` (${stub.jobTitle})` : ''}
                            {stub.ptoAvailable != null ? ` · PTO Avail: ${stub.ptoAvailable}h` : ''}
                          </span>
                          <button
                            onClick={() => onDeleteStub(stub.id)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-rose-400 hover:bg-rose-500/10 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove Stub
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
