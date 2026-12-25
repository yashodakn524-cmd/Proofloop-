import React from 'react';
import { ArrowRight, CalendarClock, CheckCircle2, Clock, FolderKanban, Sparkles } from 'lucide-react';
import type { WorkspaceSnapshot } from '../lib/dataService';
import { daysBetweenDates, formatMoney, formatTimestamp, toDateOnlyString } from '../lib/money';
import type { AppPage, Organisation } from '../types/proofloop';
import { EmptyState, StatusText } from './UiPrimitives';

interface DashboardViewProps {
  org: Organisation;
  data: WorkspaceSnapshot;
  timezone: string;
  seeding: boolean;
  onSeedSample: () => void;
  onNavigate: (page: AppPage) => void;
}

export function DashboardView({
  org,
  data,
  timezone,
  seeding,
  onSeedSample,
  onNavigate,
}: DashboardViewProps) {
  const today = toDateOnlyString();
  const activeProjects = data.projects.filter((p) => p.status === 'active');
  const completedProjects = data.projects.filter((p) => p.status === 'completed');
  const delayedProjects = data.projects.filter(
    (p) => p.status === 'delayed' || (p.status !== 'completed' && p.deadline < today),
  );
  const upcomingDeadlines = data.projects
    .filter((p) => p.status !== 'completed' && p.deadline >= today && daysBetweenDates(today, p.deadline) <= 14)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));

  const pendingApprovalsCount =
    data.agreements.filter((a) => a.status === 'sent').length +
    data.scopeChanges.filter((s) => s.clientApproval === 'pending').length +
    data.deliverables.filter((d) => d.status === 'submitted').length;

  const isEmpty = data.clients.length === 0 && data.projects.length === 0;

  return (
    <div className="space-y-8">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">Active Projects</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-950 mt-2">
            {activeProjects.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">{data.clients.length} total clients</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">Completed Projects</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-2">
            {completedProjects.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Closed & archived</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">Delayed Projects</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-2">
            {delayedProjects.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Past deadline or flagged</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('evidence')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500">Pending Client Approvals</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-2">
            {pendingApprovalsCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Agreements, scope & evidence</p>
        </button>
      </div>

      {isEmpty ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold text-slate-950 mb-2">
              Welcome to {org.name}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Start by adding your first client and project, or load an 8-record sample engagement (using your own
              signed-in email as the client) so you can immediately test the Agreement → Scope Change → Evidence →
              Client Portal → Invoice → Payment workflow.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onSeedSample}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{seeding ? 'Loading Sample Workflow...' : 'Load Sample Workflow'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('clients')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <span>Add First Client</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Upcoming Deadlines & Delayed Watchlist */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-teal-600" />
                  <h2 className="text-sm font-semibold text-slate-900">Upcoming Deadlines (Next 14 Days)</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  All projects
                </button>
              </div>
              {upcomingDeadlines.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">
                  No project deadlines scheduled within the next 14 days.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {upcomingDeadlines.map((prj) => {
                    const daysLeft = daysBetweenDates(today, prj.deadline);
                    return (
                      <div key={prj.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{prj.title}</p>
                          <p className="text-xs text-slate-500 truncate">{prj.clientName}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-mono tabular-nums text-slate-800">{prj.deadline}</p>
                          <p className="text-xs text-amber-700 font-medium">
                            {daysLeft === 0 ? 'Due today' : `${daysLeft}d remaining`}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-slate-700" />
                  <h2 className="text-sm font-semibold text-slate-900">Pending Approvals & Actions</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('portal')}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  Open Portal
                </button>
              </div>
              {pendingApprovalsCount === 0 ? (
                <div className="p-6 flex items-center gap-2 text-sm text-slate-500">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>All client agreements, scope changes, and deliverables are resolved.</span>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.agreements
                    .filter((a) => a.status === 'sent')
                    .map((a) => (
                      <div key={a.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{a.title}</p>
                          <p className="text-xs text-slate-500">
                            Agreement v{a.version} · {a.clientName}
                          </p>
                        </div>
                        <StatusText status="sent" label="Awaiting acknowledgement" />
                      </div>
                    ))}
                  {data.scopeChanges
                    .filter((s) => s.clientApproval === 'pending')
                    .map((s) => (
                      <div key={s.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{s.title}</p>
                          <p className="text-xs text-slate-500">
                            Scope change · {formatMoney(s.priceDeltaCents, s.currency)}
                          </p>
                        </div>
                        <StatusText status="pending" label="Client approval pending" />
                      </div>
                    ))}
                  {data.deliverables
                    .filter((d) => d.status === 'submitted')
                    .map((d) => (
                      <div key={d.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{d.title}</p>
                          <p className="text-xs text-slate-500">Deliverable · {d.projectTitle}</p>
                        </div>
                        <StatusText status="submitted" label="Awaiting review" />
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Activity Audit Feed */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-700" />
                  <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('notifications')}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  Full log
                </button>
              </div>
              {data.auditLogs.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No activity recorded yet"
                    description="Actions across clients, agreements, deliverables, and invoices appear here."
                  />
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                  {data.auditLogs.slice(0, 12).map((log) => (
                    <div key={log.id} className="px-6 py-3.5">
                      <p className="text-sm text-slate-800">{log.summary}</p>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                        <span>{log.actorEmail}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatTimestamp(log.createdAt, timezone)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
