import React, { useMemo, useState } from 'react';
import { Ban, Download, Plus, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { createInvoice, voidInvoice, type WorkspaceSnapshot } from '../lib/dataService';
import {
  addDaysToDateString,
  computeInvoiceTotals,
  computeLineTotalCents,
  formatMoney,
  toDateOnlyString,
  toMinorUnits,
} from '../lib/money';
import { downloadInvoicePdf } from '../lib/pdf';
import type { AppPage, Invoice, Organisation } from '../types/proofloop';
import { AlertBanner, ConfirmDialog, EmptyState, ModalDialog, StatusText } from './UiPrimitives';

interface InvoicesViewProps {
  org: Organisation;
  user: User;
  data: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

interface DraftLine {
  description: string;
  quantity: string;
  unitPrice: string;
}

export function InvoicesView({ org, user, data, onRefresh, onNavigate }: InvoicesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [projectId, setProjectId] = useState(data.projects[0]?.id || '');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [issueDate, setIssueDate] = useState(toDateOnlyString());
  const [dueDate, setDueDate] = useState(addDaysToDateString(toDateOnlyString(), 14));
  const [taxLabel, setTaxLabel] = useState(org.taxLabel || 'Tax');
  const [taxPctStr, setTaxPctStr] = useState(String(((org.defaultTaxRateBps || 0) / 100).toFixed(2)));
  const [notes, setNotes] = useState('Please remit via bank transfer and quote the invoice number as reference.');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    { description: 'Project Milestone Delivery', quantity: '1', unitPrice: '1500.00' },
  ]);

  const selectedProject = data.projects.find((p) => p.id === projectId) || data.projects[0];
  const activeCurrency = selectedProject?.currency || org.defaultCurrency;

  const nextSuggestedNumber = () => {
    const year = new Date().getFullYear();
    const num = String(data.invoices.length + 1).padStart(3, '0');
    return `PL-${year}-${num}`;
  };

  const openModal = () => {
    const prj = data.projects[0];
    setProjectId(prj?.id || '');
    setInvoiceNumber(nextSuggestedNumber());
    const today = toDateOnlyString();
    setIssueDate(today);
    setDueDate(addDaysToDateString(today, 14));
    setTaxLabel(org.taxLabel || 'Tax');
    setTaxPctStr(String(((org.defaultTaxRateBps || 0) / 100).toFixed(2)));
    setLines([{ description: prj ? `${prj.title} — Milestone` : 'Project Delivery', quantity: '1', unitPrice: '1500.00' }]);
    setIdempotencyKey(`inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    setModalOpen(true);
  };

  const computedPreview = useMemo(() => {
    const mapped = lines.map((l) => {
      const qty = Math.max(0, Number(l.quantity) || 0);
      const unitCents = toMinorUnits(l.unitPrice, activeCurrency);
      return {
        description: l.description,
        quantity: qty,
        unitPriceCents: unitCents,
        lineTotalCents: computeLineTotalCents(qty, unitCents),
      };
    });
    const taxBps = Math.max(0, Math.min(5000, Math.round((Number(taxPctStr) || 0) * 100)));
    return computeInvoiceTotals(mapped, taxBps);
  }, [lines, activeCurrency, taxPctStr]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) {
      setFeedback({ tone: 'error', message: 'Create a project first before generating an invoice.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const taxRateBps = Math.max(0, Math.min(5000, Math.round((Number(taxPctStr) || 0) * 100)));
      await createInvoice(org, user, selectedProject, data.invoices, {
        invoiceNumber,
        issueDate,
        dueDate,
        currency: selectedProject.currency,
        taxLabel,
        taxRateBps,
        items: lines.map((l) => ({
          description: l.description,
          quantity: Number(l.quantity) || 1,
          unitPriceCents: toMinorUnits(l.unitPrice, selectedProject.currency),
        })),
        notes,
        status: 'issued',
        idempotencyKey,
      });
      setModalOpen(false);
      setFeedback({ tone: 'success', message: `Invoice ${invoiceNumber} issued.` });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to create invoice.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVoid = async () => {
    if (!voidTarget) return;
    setBusy(true);
    try {
      await voidInvoice(org, user, voidTarget);
      setVoidTarget(null);
      setFeedback({ tone: 'success', message: `Invoice ${voidTarget.invoiceNumber} voided.` });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to void invoice.',
      });
    } finally {
      setBusy(false);
    }
  };

  const today = toDateOnlyString();

  return (
    <div className="space-y-6">
      {feedback && (
        <AlertBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-slate-600 max-w-2xl">
          Unique invoice numbering and idempotency guards prevent accidental duplicate creation. Tax fields are
          configurable per invoice—verify jurisdiction-specific invoicing rules with a qualified advisor.
        </p>
        <button
          type="button"
          onClick={data.projects.length > 0 ? openModal : () => onNavigate('projects')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{data.projects.length > 0 ? 'Create Invoice' : 'Create Project First'}</span>
        </button>
      </div>

      {data.invoices.length === 0 ? (
        <EmptyState
          title="No invoices generated yet"
          description="Create multi-currency invoices linked to approved project milestones and export professional PDFs."
          actionLabel={data.projects.length > 0 ? 'Create First Invoice' : 'Create Project'}
          onAction={data.projects.length > 0 ? openModal : () => onNavigate('projects')}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Invoice #</th>
                <th className="py-3 px-5">Client & Project</th>
                <th className="py-3 px-5">Dates</th>
                <th className="py-3 px-5 text-right">Total</th>
                <th className="py-3 px-5 text-right">Balance</th>
                <th className="py-3 px-5">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {data.invoices.map((inv) => {
                const isOverdue =
                  inv.status !== 'paid' && inv.status !== 'void' && inv.balanceCents > 0 && inv.dueDate < today;
                const displayStatus = isOverdue ? 'overdue' : inv.status;
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900">{inv.clientName}</p>
                      <p className="text-xs text-slate-500">{inv.projectTitle}</p>
                    </td>
                    <td className="py-3.5 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                      Issued {inv.issueDate}
                      <br />
                      Due {inv.dueDate}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatMoney(inv.totalCents, inv.currency)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-slate-950 whitespace-nowrap">
                      {formatMoney(inv.balanceCents, inv.currency)}
                    </td>
                    <td className="py-3.5 px-5">
                      <StatusText status={displayStatus} />
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => downloadInvoicePdf(inv, org)}
                          title="Download PDF"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        {inv.status !== 'void' && inv.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => setVoidTarget(inv)}
                            title="Void invoice"
                            className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        title="Generate Invoice"
        description="Integer-cent financial totals prevent rounding drift across currencies."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project *</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {data.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unique Invoice Number *</label>
              <input
                type="text"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Issue Date *</label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Line Items ({activeCurrency})</label>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [...prev, { description: '', quantity: '1', unitPrice: '0.00' }])
                }
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                + Add Line
              </button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  required
                  placeholder="Description"
                  value={line.description}
                  onChange={(e) =>
                    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)))
                  }
                  className="col-span-6 px-2.5 py-2 text-xs border border-slate-300 rounded-md"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) =>
                    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)))
                  }
                  className="col-span-2 px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  required
                  placeholder="Price"
                  value={line.unitPrice}
                  onChange={(e) =>
                    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l)))
                  }
                  className="col-span-3 px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <button
                  type="button"
                  disabled={lines.length <= 1}
                  onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tax Label (Optional)</label>
              <input
                type="text"
                value={taxLabel}
                onChange={(e) => setTaxLabel(e.target.value)}
                placeholder="VAT / GST / Sales Tax"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tax Rate (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={taxPctStr}
                onChange={(e) => setTaxPctStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5 font-mono tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatMoney(computedPreview.subtotalCents, activeCurrency)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>{taxLabel || 'Tax'} ({taxPctStr || '0'}%)</span>
              <span>{formatMoney(computedPreview.taxCents, activeCurrency)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-slate-950 pt-1 border-t border-slate-200">
              <span>Total</span>
              <span>{formatMoney(computedPreview.totalCents, activeCurrency)}</span>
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
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-60"
            >
              {busy ? 'Issuing...' : 'Issue Invoice'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title={`Void invoice ${voidTarget?.invoiceNumber}?`}
        message="Voiding marks this invoice permanently cancelled while preserving its audit trail and number uniqueness."
        confirmLabel="Void Invoice"
        danger
        busy={busy}
        onConfirm={handleVoid}
        onCancel={() => setVoidTarget(null)}
      />
    </div>
  );
}
