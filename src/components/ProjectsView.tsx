import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { User } from 'firebase/auth';
import { createProject, updateProjectStatus, type WorkspaceSnapshot } from '../lib/dataService';
import {
  addDaysToDateString,
  formatMoney,
  SUPPORTED_CURRENCIES,
  toDateOnlyString,
  toMinorUnits,
} from '../lib/money';
import type { AppPage, Organisation, Project, ProjectStatus } from '../types/proofloop';
import { AlertBanner, EmptyState, ModalDialog, StatusText } from './UiPrimitives';

interface ProjectsViewProps {
  org: Organisation;
  user: User;
  data: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

const PROJECT_STATUSES: ProjectStatus[] = ['draft', 'active', 'on_hold', 'delayed', 'completed'];

export function ProjectsView({ org, user, data, onRefresh, onNavigate }: ProjectsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const activeClients = useMemo(
    () => data.clients.filter((c) => c.status === 'active'),
    [data.clients],
  );

  const [clientId, setClientId] = useState(activeClients[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [currency, setCurrency] = useState(org.defaultCurrency);
  const [budgetStr, setBudgetStr] = useState('2500.00');
  const [startDate, setStartDate] = useState(toDateOnlyString());
  const [deadline, setDeadline] = useState(addDaysToDateString(toDateOnlyString(), 30));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q)
      );
    });
  }, [data.projects, search, statusFilter]);

  const openModal = () => {
    const firstClient = activeClients[0];
    setClientId(firstClient?.id || '');
    setCurrency(firstClient?.currency || org.defaultCurrency);
    setTitle('');
    setDescription('');
    setStatus('active');
    setBudgetStr('2500.00');
    setStartDate(toDateOnlyString());
    setDeadline(addDaysToDateString(toDateOnlyString(), 30));
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = activeClients.find((c) => c.id === clientId);
    if (!client) {
      setFeedback({ tone: 'error', message: 'Please select an active client first.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await createProject(org, user, client, {
        title,
        description,
        status,
        currency,
        budgetCents: toMinorUnits(budgetStr, currency),
        startDate,
        deadline,
      });
      setModalOpen(false);
      setFeedback({ tone: 'success', message: `Project "${title}" created.` });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to create project.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (project: Project, nextStatus: ProjectStatus) => {
    try {
      await updateProjectStatus(org, user, project, nextStatus);
      setFeedback({
        tone: 'success',
        message: `"${project.title}" updated to ${nextStatus.replace('_', ' ')}.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not update project status.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <AlertBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects or clients..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg w-64"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {(['all', ...PROJECT_STATUSES] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  statusFilter === tab ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={activeClients.length > 0 ? openModal : () => onNavigate('clients')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{activeClients.length > 0 ? 'New Project' : 'Add Client First'}</span>
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No projects found"
          description="Projects tie together client agreements, scope changes, work evidence, and invoices."
          actionLabel={activeClients.length > 0 ? 'Create First Project' : 'Add a Client'}
          onAction={activeClients.length > 0 ? openModal : () => onNavigate('clients')}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Project</th>
                <th className="py-3 px-5">Client</th>
                <th className="py-3 px-5">Timeline</th>
                <th className="py-3 px-5 text-right">Budget</th>
                <th className="py-3 px-5">Status</th>
                <th className="py-3 px-5 text-right">Update Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((prj) => (
                <tr key={prj.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5">
                    <p className="font-medium text-slate-900">{prj.title}</p>
                    {prj.description && (
                      <p className="text-xs text-slate-500 max-w-xs truncate">{prj.description}</p>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-slate-700">{prj.clientName}</td>
                  <td className="py-3.5 px-5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {prj.startDate} → {prj.deadline}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    {formatMoney(prj.budgetCents, prj.currency)}
                  </td>
                  <td className="py-3.5 px-5">
                    <StatusText status={prj.status} />
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <select
                      aria-label={`Change status for ${prj.title}`}
                      value={prj.status}
                      onChange={(e) => handleStatusChange(prj, e.target.value as ProjectStatus)}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                    >
                      {PROJECT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        title="Create Project"
        description="Connect this project to an active client record."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Client *</label>
            <select
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value);
                const c = activeClients.find((x) => x.id === e.target.value);
                if (c) setCurrency(c.currency);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {activeClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.company}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Project Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Brand Identity & Web Platform"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estimated Budget</label>
              <input
                type="text"
                required
                value={budgetStr}
                onChange={(e) => setBudgetStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Initial Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Deadline</label>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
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
              {busy ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
