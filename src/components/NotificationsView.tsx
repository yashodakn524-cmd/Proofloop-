import React, { useState } from 'react';
import { BellRing, Check, RefreshCw, Shield, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  syncAutomatedReminders,
  updateNotificationStatus,
  type WorkspaceSnapshot,
} from '../lib/dataService';
import { formatTimestamp } from '../lib/money';
import type { AppPage, NotificationPrefs, Organisation } from '../types/proofloop';
import { AlertBanner, EmptyState } from './UiPrimitives';

interface NotificationsViewProps {
  org: Organisation;
  user: User;
  prefs: NotificationPrefs;
  data: WorkspaceSnapshot;
  timezone: string;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function NotificationsView({
  org,
  user,
  prefs,
  data,
  timezone,
  onRefresh,
  onNavigate,
}: NotificationsViewProps) {
  const [tab, setTab] = useState<'reminders' | 'audit'>('reminders');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const handleSync = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const created = await syncAutomatedReminders(org, user, prefs, data);
      await onRefresh();
      setFeedback({
        tone: 'success',
        message:
          created > 0
            ? `Generated ${created} new deduplicated reminder(s) based on your rules.`
            : 'All active deadlines, pending approvals, and overdue invoices already have reminders logged.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to run reminder scan.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (id: string, status: 'read' | 'dismissed') => {
    try {
      await updateNotificationStatus(org.id, id, status);
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not update notification.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <AlertBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('reminders')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'reminders' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Reminders ({data.notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'audit' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Activity & Audit Log ({data.auditLogs.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Configure Preferences
          </button>
          <button
            type="button"
            onClick={handleSync}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>{busy ? 'Scanning...' : 'Check & Generate Reminders'}</span>
          </button>
        </div>
      </div>

      {tab === 'reminders' ? (
        data.notifications.length === 0 ? (
          <EmptyState
            title="No active reminders"
            description="Run a reminder scan to check for pending client approvals, upcoming project deadlines, overdue invoices, and upcoming payment dates. Duplicate alerts are automatically prevented."
            actionLabel="Scan Workspace Now"
            onAction={handleSync}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.notifications.map((ntf) => (
              <div key={ntf.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <BellRing
                    className={`w-4 h-4 shrink-0 mt-1 ${
                      ntf.type === 'overdue_invoice'
                        ? 'text-red-600'
                        : ntf.type === 'pending_approval'
                          ? 'text-amber-600'
                          : 'text-teal-600'
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <p className={`text-sm font-semibold ${ntf.status === 'unread' ? 'text-slate-950' : 'text-slate-600'}`}>
                        {ntf.title}
                      </p>
                      <span className="text-xs text-slate-400">
                        {ntf.status === 'unread' ? 'Unread' : 'Read'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 mt-0.5">{ntf.message}</p>
                    <p className="text-xs font-mono text-slate-400 mt-1">
                      {ntf.type.replace('_', ' ')} · {formatTimestamp(ntf.createdAt, timezone)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {ntf.status === 'unread' && (
                    <button
                      type="button"
                      onClick={() => handleAction(ntf.id, 'read')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Read</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleAction(ntf.id, 'dismissed')}
                    aria-label="Dismiss reminder"
                    className="p-2 text-slate-400 hover:text-red-600 rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : data.auditLogs.length === 0 ? (
        <EmptyState
          title="No audit events recorded"
          description="Every client, project, agreement, scope, deliverable, invoice, and payment action writes an immutable entry here."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Timestamp</th>
                <th className="py-3 px-5">Actor</th>
                <th className="py-3 px-5">Action</th>
                <th className="py-3 px-5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-3 px-5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatTimestamp(log.createdAt, timezone)}
                  </td>
                  <td className="py-3 px-5 text-slate-700">{log.actorEmail}</td>
                  <td className="py-3 px-5 font-mono text-slate-700">
                    <span className="inline-flex items-center gap-1">
                      <Shield className="w-3 h-3 text-teal-600" />
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-slate-800">{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
