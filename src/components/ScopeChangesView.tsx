import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  createScopeChange,
  decideScopeChangeBusiness,
  type WorkspaceSnapshot,
} from '../lib/dataService';
import { formatMoney, toMinorUnits } from '../lib/money';
import type { AppPage, Organisation, ScopeChange } from '../types/proofloop';
import { AlertBanner, EmptyState, ModalDialog, StatusText } from './UiPrimitives';

interface ScopeChangesViewProps {
  org: Organisation;
  user: User;
  data: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function ScopeChangesView({
  org,
  user,
  data,
  onRefresh,
  onNavigate,
}: ScopeChangesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [agreementId, setAgreementId] = useState(data.agreements[0]?.id || '');
  const [title, setTitle] = useState('');
  const [requestedChange, setRequestedChange] = useState('');
  const [priceDeltaStr, setPriceDeltaStr] = useState('500.00');
  const [deadlineImpactDays, setDeadlineImpactDays] = useState('5');

  const selectedAgreement = data.agreements.find((a) => a.id === agreementId) || data.agreements[0];

  const openModal = () => {
    setAgreementId(data.agreements[0]?.id || '');
    setTitle('');
    setRequestedChange('');
    setPriceDeltaStr('500.00');
    setDeadlineImpactDays('5');
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreement) {
      setFeedback({ tone: 'error', message: 'Create an agreement first before logging scope changes.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await createScopeChange(org, user, selectedAgreement, {
        title,
        requestedChange,
        priceDeltaCents: toMinorUnits(priceDeltaStr, selectedAgreement.currency),
        deadlineImpactDays: parseInt(deadlineImpactDays || '0', 10) || 0,
      });
      setModalOpen(false);
      setFeedback({
        tone: 'success',
        message: 'Scope change logged. Original agreement terms remain intact.',
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to log scope change.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleBusinessDecision = async (
    change: ScopeChange,
    decision: 'accepted' | 'rejected',
  ) => {
    setBusy(true);
    try {
      await decideScopeChangeBusiness(org, user, change, decision);
      setFeedback({
        tone: 'success',
        message: `Scope change "${change.title}" marked ${decision} by business.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not record decision.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <AlertBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-slate-600 max-w-2xl">
          Track client requests separately from the baseline agreement. Price deltas and deadline extensions require
          explicit business and client approval without overwriting original records.
        </p>
        <button
          type="button"
          onClick={data.agreements.length > 0 ? openModal : () => onNavigate('agreements')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{data.agreements.length > 0 ? 'Log Scope Change' : 'Create Agreement First'}</span>
        </button>
      </div>

      {data.scopeChanges.length === 0 ? (
        <EmptyState
          title="No scope changes logged"
          description="When a client requests additional features or revisions beyond the agreed scope, log the price and schedule impact here."
          actionLabel={data.agreements.length > 0 ? 'Log Scope Change' : 'Create Agreement'}
          onAction={data.agreements.length > 0 ? openModal : () => onNavigate('agreements')}
        />
      ) : (
        <div className="space-y-4">
          {data.scopeChanges.map((sc) => (
            <div key={sc.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-950">{sc.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {sc.projectTitle} · {sc.clientEmail}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 mr-1.5">Business:</span>
                    <StatusText status={sc.businessDecision} />
                  </div>
                  <div>
                    <span className="text-slate-500 mr-1.5">Client:</span>
                    <StatusText status={sc.clientApproval} />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-xs font-semibold text-slate-500 mb-1">Original Baseline Scope (Preserved)</p>
                  <p className="text-slate-700 leading-relaxed">{sc.originalScope}</p>
                </div>
                <div className="p-4 bg-teal-50/40 border border-teal-200 rounded-lg">
                  <p className="text-xs font-semibold text-teal-800 mb-1">Requested Addition / Change</p>
                  <p className="text-slate-800 leading-relaxed">{sc.requestedChange}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums">
                  <span className="text-slate-900 font-semibold">
                    Price Impact: {sc.priceDeltaCents >= 0 ? '+' : ''}
                    {formatMoney(sc.priceDeltaCents, sc.currency)}
                  </span>
                  <span className="text-slate-700">
                    Schedule Impact: {sc.deadlineImpactDays >= 0 ? `+${sc.deadlineImpactDays}` : sc.deadlineImpactDays} days
                    {sc.newDeadline ? ` (New deadline: ${sc.newDeadline})` : ''}
                  </span>
                </div>

                {sc.businessDecision === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBusinessDecision(sc, 'accepted')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept Scope Change</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBusinessDecision(sc, 'rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        title="Log Scope Change Request"
        description="Original agreed scope is automatically copied and never overwritten."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Baseline Agreement *</label>
            <select
              value={agreementId}
              onChange={(e) => setAgreementId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {data.agreements.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} (v{a.version}) — {a.projectTitle}
                </option>
              ))}
            </select>
          </div>

          {selectedAgreement && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
              <p className="font-semibold text-slate-700 mb-1">Original Scope Snapshot</p>
              <p>{selectedAgreement.scopeSummary}</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Change Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Additional Analytics Export Dashboard"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Requested Change Details *</label>
            <textarea
              rows={3}
              required
              value={requestedChange}
              onChange={(e) => setRequestedChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Price Impact ({selectedAgreement?.currency || org.defaultCurrency})
              </label>
              <input
                type="text"
                required
                value={priceDeltaStr}
                onChange={(e) => setPriceDeltaStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Deadline Impact (Days)</label>
              <input
                type="number"
                required
                value={deadlineImpactDays}
                onChange={(e) => setDeadlineImpactDays(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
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
              {busy ? 'Saving...' : 'Log Scope Change'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
