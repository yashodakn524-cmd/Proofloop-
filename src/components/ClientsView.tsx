import React, { useMemo, useState } from 'react';
import { Archive, Edit3, FolderPlus, History, Plus, RotateCcw, Search } from 'lucide-react';
import type { User } from 'firebase/auth';
import { createClient, updateClientRecord, type WorkspaceSnapshot } from '../lib/dataService';
import { COMMON_TIMEZONES, formatMoney, SUPPORTED_CURRENCIES } from '../lib/money';
import type { AppPage, Client, Organisation } from '../types/proofloop';
import { AlertBanner, ConfirmDialog, EmptyState, ModalDialog, StatusText } from './UiPrimitives';

interface ClientsViewProps {
  org: Organisation;
  user: User;
  data: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function ClientsView({ org, user, data, onRefresh, onNavigate }: ClientsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [historyClient, setHistoryClient] = useState<Client | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Client | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [currency, setCurrency] = useState(org.defaultCurrency);
  const [timezone, setTimezone] = useState(org.timezone);
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [data.clients, search, statusFilter]);

  const openCreate = () => {
    setEditingClient(null);
    setName('');
    setCompany('');
    setEmail('');
    setPhone('');
    setAddress('');
    setCurrency(org.defaultCurrency);
    setTimezone(org.timezone);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (c: Client) => {
    setEditingClient(c);
    setName(c.name);
    setCompany(c.company);
    setEmail(c.email);
    setPhone(c.phone || '');
    setAddress(c.address || '');
    setCurrency(c.currency);
    setTimezone(c.timezone);
    setNotes(c.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !company.trim() || !email.trim()) {
      setFeedback({ tone: 'error', message: 'Name, company, and email are required.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (editingClient) {
        await updateClientRecord(org, user, editingClient.id, {
          name,
          company,
          email,
          phone,
          address,
          currency,
          timezone,
          status: editingClient.status,
          notes,
        });
        setFeedback({ tone: 'success', message: `Updated ${name}.` });
      } else {
        await createClient(org, user, {
          name,
          company,
          email,
          phone,
          address,
          currency,
          timezone,
          notes,
        });
        setFeedback({ tone: 'success', message: `Added client ${name} (${company}).` });
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to save client.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleArchive = async () => {
    if (!archiveTarget) return;
    setBusy(true);
    try {
      const nextStatus = archiveTarget.status === 'active' ? 'archived' : 'active';
      await updateClientRecord(org, user, archiveTarget.id, {
        name: archiveTarget.name,
        company: archiveTarget.company,
        email: archiveTarget.email,
        phone: archiveTarget.phone,
        address: archiveTarget.address,
        currency: archiveTarget.currency,
        timezone: archiveTarget.timezone,
        status: nextStatus,
        notes: archiveTarget.notes,
      });
      setFeedback({
        tone: 'success',
        message: `${archiveTarget.name} marked as ${nextStatus}.`,
      });
      setArchiveTarget(null);
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not update client status.',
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

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, email..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg w-64 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['active', 'archived', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  statusFilter === tab ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Client</span>
        </button>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No clients match this filter"
          description="Add a client record to create projects, agreements, and track invoices."
          actionLabel="Add Client"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Client & Company</th>
                <th className="py-3 px-5">Email & Region</th>
                <th className="py-3 px-5 text-right">Projects</th>
                <th className="py-3 px-5">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((client) => {
                const prjCount = data.projects.filter((p) => p.clientId === client.id).length;
                return (
                  <tr key={client.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900">{client.name}</p>
                      <p className="text-xs text-slate-500">{client.company}</p>
                    </td>
                    <td className="py-3.5 px-5">
                      <p className="text-slate-700">{client.email}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {client.currency} · {client.timezone}
                      </p>
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-700">
                      {prjCount}
                    </td>
                    <td className="py-3.5 px-5">
                      <StatusText status={client.status} />
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setHistoryClient(client)}
                          title="View client history"
                          className="p-2 text-slate-600 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(client)}
                          title="Edit client"
                          className="p-2 text-slate-600 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setArchiveTarget(client)}
                          title={client.status === 'active' ? 'Archive client' : 'Restore client'}
                          className="p-2 text-slate-600 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          {client.status === 'active' ? (
                            <Archive className="w-4 h-4" />
                          ) : (
                            <RotateCcw className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      <ModalDialog
        open={modalOpen}
        title={editingClient ? `Edit ${editingClient.name}` : 'Add New Client'}
        description="Client email controls authorised access to the ProofLoop Client Approval Portal."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Company *</label>
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Client Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Billing Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Time Zone</label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Billing Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Internal Notes</label>
            <textarea
              rows={3}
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
              {busy ? 'Saving...' : editingClient ? 'Save Changes' : 'Create Client'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Client History Modal */}
      <ModalDialog
        open={Boolean(historyClient)}
        title={historyClient ? `${historyClient.name} · ${historyClient.company}` : ''}
        description="Connected projects, agreements, and invoice history."
        onClose={() => setHistoryClient(null)}
      >
        {historyClient && (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <p className="text-slate-700">{historyClient.email}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {historyClient.currency} · {historyClient.timezone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setHistoryClient(null);
                  onNavigate('projects');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Create Project</span>
              </button>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">Projects</h4>
              {data.projects.filter((p) => p.clientId === historyClient.id).length === 0 ? (
                <p className="text-xs text-slate-500">No projects created yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.projects
                    .filter((p) => p.clientId === historyClient.id)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="p-3 border border-slate-200 rounded-lg flex items-center justify-between"
                      >
                        <div>
                          <p className="font-medium text-slate-900">{p.title}</p>
                          <p className="text-xs text-slate-500 font-mono">
                            Due {p.deadline} · {formatMoney(p.budgetCents, p.currency)}
                          </p>
                        </div>
                        <StatusText status={p.status} />
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">Invoices</h4>
              {data.invoices.filter((i) => i.clientId === historyClient.id).length === 0 ? (
                <p className="text-xs text-slate-500">No invoices issued yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.invoices
                    .filter((i) => i.clientId === historyClient.id)
                    .map((inv) => (
                      <div
                        key={inv.id}
                        className="p-3 border border-slate-200 rounded-lg flex items-center justify-between"
                      >
                        <div>
                          <p className="font-mono font-medium text-slate-900">{inv.invoiceNumber}</p>
                          <p className="text-xs text-slate-500 font-mono">
                            Total {formatMoney(inv.totalCents, inv.currency)} · Balance{' '}
                            {formatMoney(inv.balanceCents, inv.currency)}
                          </p>
                        </div>
                        <StatusText status={inv.status} />
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.status === 'active' ? 'Archive client?' : 'Restore client?'}
        message={
          archiveTarget?.status === 'active'
            ? `Archiving ${archiveTarget?.name} hides them from active lists while preserving all agreements, deliverables, and payment history.`
            : `Restore ${archiveTarget?.name} to your active client roster.`
        }
        confirmLabel={archiveTarget?.status === 'active' ? 'Archive' : 'Restore'}
        busy={busy}
        onConfirm={handleToggleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
