import React, { useMemo } from 'react';
import { BarChart3, Clock, FileCheck2 } from 'lucide-react';
import type { WorkspaceSnapshot } from '../lib/dataService';
import { formatMoney, toDateOnlyString } from '../lib/money';
import type { Organisation } from '../types/proofloop';

interface AnalyticsViewProps {
  org: Organisation;
  data: WorkspaceSnapshot;
}

interface CurrencyRollup {
  currency: string;
  estimatedProjectValueCents: number;
  completedProjectValueCents: number;
  outstandingInvoiceCents: number;
  overdueInvoiceCents: number;
  confirmedPaymentsCents: number;
}

export function AnalyticsView({ org, data }: AnalyticsViewProps) {
  const today = toDateOnlyString();

  const metrics = useMemo(() => {
    const byCurrency = new Map<string, CurrencyRollup>();
    const ensure = (currency: string): CurrencyRollup => {
      const existing = byCurrency.get(currency);
      if (existing) return existing;
      const created: CurrencyRollup = {
        currency,
        estimatedProjectValueCents: 0,
        completedProjectValueCents: 0,
        outstandingInvoiceCents: 0,
        overdueInvoiceCents: 0,
        confirmedPaymentsCents: 0,
      };
      byCurrency.set(currency, created);
      return created;
    };

    for (const prj of data.projects) {
      const row = ensure(prj.currency);
      row.estimatedProjectValueCents += prj.budgetCents;
      if (prj.status === 'completed') {
        row.completedProjectValueCents += prj.budgetCents;
      }
    }

    for (const inv of data.invoices) {
      if (inv.status === 'void') continue;
      const row = ensure(inv.currency);
      if (inv.balanceCents > 0) {
        row.outstandingInvoiceCents += inv.balanceCents;
        if (inv.dueDate < today) {
          row.overdueInvoiceCents += inv.balanceCents;
        }
      }
    }

    for (const pay of data.payments) {
      const row = ensure(pay.currency);
      row.confirmedPaymentsCents += pay.amountCents;
    }

    const totalProjects = data.projects.length;
    const completedProjects = data.projects.filter((p) => p.status === 'completed').length;
    const completionRatePct =
      totalProjects > 0 ? ((completedProjects / totalProjects) * 100).toFixed(1) : '0.0';

    // Average approval waiting time from deliverables that have both submittedAt and reviewedAt
    const turnaroundHours: number[] = [];
    for (const del of data.deliverables) {
      if (del.submittedAt && del.reviewedAt) {
        const start = new Date(del.submittedAt).getTime();
        const end = new Date(del.reviewedAt).getTime();
        if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
          turnaroundHours.push((end - start) / 3_600_000);
        }
      }
    }
    const avgApprovalHours =
      turnaroundHours.length > 0
        ? turnaroundHours.reduce((a, b) => a + b, 0) / turnaroundHours.length
        : null;

    const primaryCurrency = org.defaultCurrency;
    const primary = ensure(primaryCurrency);

    return {
      rollups: Array.from(byCurrency.values()),
      primary,
      totalProjects,
      completedProjects,
      completionRatePct,
      avgApprovalHours,
      reviewedDeliverablesCount: turnaroundHours.length,
    };
  }, [data, org.defaultCurrency, today]);

  return (
    <div className="space-y-8">
      <div className="bg-slate-950 text-slate-100 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Verified Database Analytics</h2>
          <p className="text-xs text-slate-300 mt-1">
            All metrics are computed strictly from live Firestore records. Estimated project budgets are separated
            from confirmed manual payments received.
          </p>
        </div>
        <span className="text-xs font-mono text-teal-300 whitespace-nowrap">
          Primary Currency: {org.defaultCurrency}
        </span>
      </div>

      {/* Primary KPI Split: Estimated vs Confirmed */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">
            Estimated Project Value ({metrics.primary.currency})
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-950 mt-2">
            {formatMoney(metrics.primary.estimatedProjectValueCents, metrics.primary.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Estimated / budgeted across {metrics.totalProjects} projects</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">
            Completed Project Value ({metrics.primary.currency})
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-950 mt-2">
            {formatMoney(metrics.primary.completedProjectValueCents, metrics.primary.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {metrics.completedProjects} of {metrics.totalProjects} projects completed
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">
            Confirmed Payments Received ({metrics.primary.currency})
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-2">
            {formatMoney(metrics.primary.confirmedPaymentsCents, metrics.primary.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Actual recorded receipts only</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">
            Outstanding Invoices ({metrics.primary.currency})
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-2">
            {formatMoney(metrics.primary.outstandingInvoiceCents, metrics.primary.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Unpaid balances on issued invoices</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">
            Overdue Amounts ({metrics.primary.currency})
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-2">
            {formatMoney(metrics.primary.overdueInvoiceCents, metrics.primary.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Invoices past due date with balance &gt; 0</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Operational Velocity</p>
            <Clock className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-4">
            <div>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-950">
                {metrics.completionRatePct}%
              </p>
              <p className="text-xs text-slate-500">Completion rate</p>
            </div>
            <div className="pl-4 border-l border-slate-200">
              <p className="text-xl font-bold font-mono tabular-nums text-slate-950">
                {metrics.avgApprovalHours !== null
                  ? metrics.avgApprovalHours < 24
                    ? `${metrics.avgApprovalHours.toFixed(1)}h`
                    : `${(metrics.avgApprovalHours / 24).toFixed(1)}d`
                  : '—'}
              </p>
              <p className="text-xs text-slate-500">
                Avg approval wait ({metrics.reviewedDeliverablesCount} reviewed)
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Currency Breakdown Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-teal-600" />
            <h3 className="text-sm font-semibold text-slate-900">Multi-Currency Ledger Summary</h3>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>No cross-currency conversion assumptions applied</span>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Currency</th>
                <th className="py-3 px-5 text-right">Estimated Project Value</th>
                <th className="py-3 px-5 text-right">Completed Value</th>
                <th className="py-3 px-5 text-right">Outstanding</th>
                <th className="py-3 px-5 text-right">Overdue</th>
                <th className="py-3 px-5 text-right">Confirmed Payments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm font-mono tabular-nums">
              {metrics.rollups.map((row) => (
                <tr key={row.currency}>
                  <td className="py-3.5 px-5 font-semibold text-slate-900">{row.currency}</td>
                  <td className="py-3.5 px-5 text-right text-slate-700">
                    {formatMoney(row.estimatedProjectValueCents, row.currency)}
                  </td>
                  <td className="py-3.5 px-5 text-right text-slate-700">
                    {formatMoney(row.completedProjectValueCents, row.currency)}
                  </td>
                  <td className="py-3.5 px-5 text-right text-amber-700">
                    {formatMoney(row.outstandingInvoiceCents, row.currency)}
                  </td>
                  <td className="py-3.5 px-5 text-right text-red-700">
                    {formatMoney(row.overdueInvoiceCents, row.currency)}
                  </td>
                  <td className="py-3.5 px-5 text-right font-semibold text-emerald-700">
                    {formatMoney(row.confirmedPaymentsCents, row.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
