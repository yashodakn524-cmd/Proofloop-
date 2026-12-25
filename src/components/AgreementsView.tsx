import React, { useState } from 'react';
import { Download, FileEdit, History, Plus, Send } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  createAgreement,
  reviseAgreement,
  sendAgreementToClient,
  type WorkspaceSnapshot,
} from '../lib/dataService';
import { formatMoney, formatTimestamp, fromMinorUnits, toMinorUnits } from '../lib/money';
import { downloadAgreementPdf } from '../lib/pdf';
import type { Agreement, AppPage, Organisation } from '../types/proofloop';
import { AlertBanner, EmptyState, ModalDialog, StatusText } from './UiPrimitives';

interface AgreementsViewProps {
  org: Organisation;
  user: User;
  data: WorkspaceSnapshot;
  timezone: string;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function AgreementsView({
  org,
  user,
  data,
  timezone,
  onRefresh,
  onNavigate,
}: AgreementsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [revising, setRevising] = useState<Agreement | null>(null);
  const [historyTarget, setHistoryTarget] = useState<Agreement | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [projectId, setProjectId] = useState(data.projects[0]?.id || '');
  const [title, setTitle] = useState('');
  const [scopeSummary, setScopeSummary] = useState('');
  const [deliverablesText, setDeliverablesText] = useState('');
  const [priceStr, setPriceStr] = useState('2500.00');
  const [deadline, setDeadline] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('50% upfront upon acknowledgement, 50% upon final approval (Net 14).');
  const [changeSummary, setChangeSummary] = useState('');
  const [sendImmediately, setSendImmediately] = useState(true);

  const openCreate = () => {
    const prj = data.projects[0];
    setRevising(null);
    setProjectId(prj?.id || '');
    setTitle(prj ? `${prj.title} — Service Agreement` : '');
    setScopeSummary('');
    setDeliverablesText('Milestone 1: Discovery & Architecture\nMilestone 2: Production Build & QA');
    setPriceStr(prj ? String(fromMinorUnits(prj.budgetCents, prj.currency)) : '2500.00');
    setDeadline(prj?.deadline || '');
    setPaymentTerms('50% upfront upon acknowledgement, 50% upon final approval (Net 14).');
    setSendImmediately(true);
    setModalOpen(true);
  };

  const openRevise = (ag: Agreement) => {
    setRevising(ag);
    setProjectId(ag.projectId);
    setTitle(ag.title);
    setScopeSummary(ag.scopeSummary);
    setDeliverablesText(ag.deliverablesList.join('\n'));
    setPriceStr(String(fromMinorUnits(ag.priceCents, ag.currency)));
    setDeadline(ag.deadline);
    setPaymentTerms(ag.paymentTerms);
    setChangeSummary('');
    setSendImmediately(true);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const deliverablesList = deliverablesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    setBusy(true);
    setFeedback(null);
    try {
      if (revising) {
        await reviseAgreement(org, user, revising, {
          title,
          scopeSummary,
          deliverablesList,
          priceCents: toMinorUnits(priceStr, revising.currency),
          deadline,
          paymentTerms,
          changeSummary: changeSummary || `Updated to version ${revising.version + 1}`,
          sendToClient: sendImmediately,
        });
        setFeedback({
          tone: 'success',
          message: `Created agreement version v${revising.version + 1} with full snapshot history.`,
        });
      } else {
        const prj = data.projects.find((p) => p.id === projectId);
        if (!prj) throw new Error('Select a project first.');
        await createAgreement(org, user, prj, {
          title,
          scopeSummary,
          deliverablesList,
          priceCents: toMinorUnits(priceStr, prj.currency),
          currency: prj.currency,
          startDate: prj.startDate,
          deadline: deadline || prj.deadline,
          paymentTerms,
          status: sendImmediately ? 'sent' : 'draft',
        });
        setFeedback({ tone: 'success', message: `Agreement "${title}" created (v1).` });
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to save agreement.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async (ag: Agreement) => {
    setBusy(true);
    try {
      await sendAgreementToClient(org, user, ag);
      setFeedback({
        tone: 'success',
        message: `Agreement "${ag.title}" sent to ${ag.clientEmail} in the Client Portal.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to send agreement.',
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
          Every revision preserves an immutable historical snapshot. Electronic acknowledgements record client approval
          for commercial tracking and are clearly labeled as non-statutory confirmations.
        </p>
        <button
          type="button"
          onClick={data.projects.length > 0 ? openCreate : () => onNavigate('projects')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{data.projects.length > 0 ? 'New Agreement' : 'Create Project First'}</span>
        </button>
      </div>

      {data.agreements.length === 0 ? (
        <EmptyState
          title="No agreements created yet"
          description="Define agreed scope, deliverables, price, deadline, and payment terms before work begins."
          actionLabel={data.projects.length > 0 ? 'Draft Agreement' : 'Create Project'}
          onAction={data.projects.length > 0 ? openCreate : () => onNavigate('projects')}
        />
      ) : (
        <div className="space-y-4">
          {data.agreements.map((ag) => (
            <div key={ag.id} className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-base font-semibold text-slate-950">{ag.title}</h3>
                    <span className="text-xs font-mono text-slate-500">v{ag.version}</span>
                    <StatusText status={ag.status} />
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    <span>{ag.clientName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ag.projectTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-800 font-medium">
                      {formatMoney(ag.priceCents, ag.currency)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Deadline {ag.deadline}</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed pt-1">{ag.scopeSummary}</p>
                  {ag.deliverablesList.length > 0 && (
                    <ul className="text-xs text-slate-600 list-disc pl-5 space-y-1 pt-1">
                      {ag.deliverablesList.map((d, idx) => (
                        <li key={idx}>{d}</li>
                      ))}
                    </ul>
                  )}
                  <p className="text-xs text-slate-500 pt-1">Payment Terms: {ag.paymentTerms}</p>
                  {ag.acknowledgedAt && (
                    <p className="text-xs text-emerald-700 font-medium pt-1">
                      Electronically acknowledged by {ag.acknowledgedBy} ({formatTimestamp(ag.acknowledgedAt, timezone)})
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {ag.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => handleSend(ag)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send to Client</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openRevise(ag)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                  >
                    <FileEdit className="w-3.5 h-3.5" />
                    <span>New Revision</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTarget(ag)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Versions</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadAgreementPdf(ag, org)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Revise Modal */}
      <ModalDialog
        open={modalOpen}
        title={revising ? `Create Version v${revising.version + 1}` : 'Create Project Agreement'}
        description="Version snapshots preserve all previous scope terms automatically."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!revising && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project *</label>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  const p = data.projects.find((x) => x.id === e.target.value);
                  if (p) {
                    setTitle(`${p.title} — Service Agreement`);
                    setPriceStr(String(fromMinorUnits(p.budgetCents, p.currency)));
                    setDeadline(p.deadline);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {data.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.clientName})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Agreement Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Agreed Scope *</label>
            <textarea
              rows={3}
              required
              value={scopeSummary}
              onChange={(e) => setScopeSummary(e.target.value)}
              placeholder="Clearly describe included pages, integrations, revision rounds, and exclusions..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Deliverables (one per line)
            </label>
            <textarea
              rows={3}
              value={deliverablesText}
              onChange={(e) => setDeliverablesText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Agreed Price *</label>
              <input
                type="text"
                required
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Deadline *</label>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Terms *</label>
            <input
              type="text"
              required
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {revising && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Summary of Changes in v{revising.version + 1} *
              </label>
              <input
                type="text"
                required
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="e.g. Adjusted delivery date and added milestone 3"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={sendImmediately}
              onChange={(e) => setSendImmediately(e.target.checked)}
              className="rounded border-slate-300 text-teal-600"
            />
            <span>Make immediately visible in the Client Approval Portal</span>
          </label>

          <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
            Note: Client acknowledgement in ProofLoop is a commercial workflow confirmation and is not represented as a
            legally binding statutory digital signature.
          </p>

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
              {busy ? 'Saving...' : revising ? `Save v${revising.version + 1}` : 'Save Agreement'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Version History Modal */}
      <ModalDialog
        open={Boolean(historyTarget)}
        title={historyTarget ? `Version History · ${historyTarget.title}` : ''}
        description="Immutable snapshots recorded for every agreement revision."
        onClose={() => setHistoryTarget(null)}
      >
        {historyTarget && (
          <div className="space-y-3">
            {data.agreementVersions
              .filter((v) => v.agreementId === historyTarget.id)
              .sort((a, b) => b.version - a.version)
              .map((v) => (
                <div key={v.id} className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-900">Version v{v.version}</span>
                    <span className="text-slate-500 font-mono">{formatTimestamp(v.createdAt, timezone)}</span>
                  </div>
                  <p className="text-xs font-medium text-teal-700">{v.changeSummary}</p>
                  <p className="text-xs text-slate-600">{v.scopeSummary}</p>
                  <p className="text-xs text-slate-500 font-mono">
                    {formatMoney(v.priceCents, v.currency)} · Deadline {v.deadline} · By {v.createdBy}
                  </p>
                </div>
              ))}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
