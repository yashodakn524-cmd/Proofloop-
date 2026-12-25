import React, { useMemo, useState } from 'react';
import { Banknote, Plus } from 'lucide-react';
import type { User } from 'firebase/auth';
import { recordManualPayment, type WorkspaceSnapshot } from '../lib/dataService';
import { formatMoney, fromMinorUnits, toDateOnlyString, toMinorUnits } from '../lib/money';
import type { AppPage, Invoice, Organisation, PaymentMethod } from '../types/proofloop';
import { AlertBanner, EmptyState, ModalDialog, StatusText } from './UiPrimitives';

interface PaymentsViewProps {
  org: Organisation;
  user: User;
  data: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function PaymentsView({ org, user, data, onRefresh, onNavigate }: PaymentsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unpaid' | 'partially_paid' | 'paid' | 'overdue'>('all');
  const [modalInvoice, setModalInvoice] = useState<Invoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [amountStr, setAmountStr] = useState('');
  const [paymentDate, setPaymentDate] = useState(toDateOnlyString());
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const today = toDateOnlyString();

  const filteredInvoices = useMemo(() => {
    return data.invoices.filter((inv) => {
      if (inv.status === 'void') return false;
      const isOverdue = inv.status !== 'paid' && inv.balanceCents > 0 && inv.dueDate < today;
      if (filter === 'all') return true;
      if (filter === 'overdue') return isOverdue;
      if (filter === 'unpaid') return inv.paidCents === 0 && !isOverdue;
      if (filter === 'partially_paid') return inv.status === 'partially_paid';
      if (filter === 'paid') return inv.status === 'paid';
      return true;
    });
  }, [data.invoices, filter, today]);

  const openRecord = (inv: Invoice) => {
    setModalInvoice(inv);
    setAmountStr(String(fromMinorUnits(inv.balanceCents, inv.currency)));
    setPaymentDate(toDateOnlyString());
    setMethod('bank_transfer');
    setReference('');
    setNotes('');
  };

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalInvoice) return;
    setBusy(true);
    setFeedback(null);
    try {
      const amountCents = toMinorUnits(amountStr, modalInvoice.currency);
      await recordManualPayment(org, user, modalInvoice, {
        amountCents,
        paymentDate,
        method,
        reference,
        notes,
      });
      setModalInvoice(null);
      setFeedback({
        tone: 'success',
        message: `Manual payment recorded against ${modalInvoice.invoiceNumber}.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to record payment.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {feedback && (
        <AlertBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All Open & Paid' },
              { id: 'unpaid', label: 'Unpaid' },
              { id: 'partially_paid', label: 'Partially Paid' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'paid', label: 'Fully Paid' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500">
          MVP records verified manual transfers, wires, checks, and offline receipts.
        </p>
      </div>

      {/* Balances Table */}
      {filteredInvoices.length === 0 ? (
        <EmptyState
          title="No matching invoices"
          description="Issue an invoice first to record partial or full payments and track outstanding balances."
          actionLabel="Go to Invoices"
          onAction={() => onNavigate('invoices')}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Invoice #</th>
                <th className="py-3 px-5">Client</th>
                <th className="py-3 px-5">Due Date</th>
                <th className="py-3 px-5 text-right">Invoiced</th>
                <th className="py-3 px-5 text-right">Paid</th>
                <th className="py-3 px-5 text-right">Outstanding</th>
                <th className="py-3 px-5">Status</th>
                <th className="py-3 px-5 text-right">Record</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredInvoices.map((inv) => {
                const isOverdue = inv.status !== 'paid' && inv.balanceCents > 0 && inv.dueDate < today;
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-mono font-semibold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="py-3.5 px-5 text-slate-700">{inv.clientName}</td>
                    <td className="py-3.5 px-5 font-mono text-xs text-slate-600">{inv.dueDate}</td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-700">
                      {formatMoney(inv.totalCents, inv.currency)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-emerald-700">
                      {formatMoney(inv.paidCents, inv.currency)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-slate-950">
                      {formatMoney(inv.balanceCents, inv.currency)}
                    </td>
                    <td className="py-3.5 px-5">
                      <StatusText status={isOverdue ? 'overdue' : inv.status} />
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {inv.balanceCents > 0 ? (
                        <button
                          type="button"
                          onClick={() => openRecord(inv)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-md whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Record Payment</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Settled</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Payment Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Banknote className="w-4 h-4 text-teal-600" />
          <h3 className="text-sm font-semibold text-slate-900">Recorded Payment Ledger</h3>
        </div>
        {data.payments.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No payments recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Payment Date</th>
                  <th className="py-3 px-5">Invoice #</th>
                  <th className="py-3 px-5">Reference</th>
                  <th className="py-3 px-5">Method</th>
                  <th className="py-3 px-5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.payments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="py-3 px-5 font-mono text-xs text-slate-700">{pay.paymentDate}</td>
                    <td className="py-3 px-5 font-mono font-medium text-slate-900">{pay.invoiceNumber}</td>
                    <td className="py-3 px-5 font-mono text-xs text-slate-700">{pay.reference}</td>
                    <td className="py-3 px-5 capitalize text-slate-600">{pay.method.replace('_', ' ')}</td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatMoney(pay.amountCents, pay.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ModalDialog
        open={Boolean(modalInvoice)}
        title={modalInvoice ? `Record Manual Payment · ${modalInvoice.invoiceNumber}` : ''}
        description={
          modalInvoice
            ? `Remaining balance: ${formatMoney(modalInvoice.balanceCents, modalInvoice.currency)}`
            : ''
        }
        onClose={() => setModalInvoice(null)}
      >
        <form onSubmit={handleRecord} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Amount Received ({modalInvoice?.currency}) *
              </label>
              <input
                type="text"
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Date *</label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method *</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="wire">International Wire</option>
                <option value="card">Card Terminal (Manual)</option>
                <option value="check">Check / Cheque</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Transaction Reference *</label>
              <input
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. WIRE-2026-4412"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalInvoice(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-60"
            >
              {busy ? 'Recording...' : 'Save Payment'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
