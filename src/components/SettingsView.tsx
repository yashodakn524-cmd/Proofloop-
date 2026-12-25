import React, { useState } from 'react';
import { Building2, LogOut, Plus, UserPlus } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  addMemberRole,
  createOrganisation,
  updateSettings,
  type WorkspaceSnapshot,
} from '../lib/dataService';
import { logOut } from '../lib/firebase';
import { COMMON_TIMEZONES, SUPPORTED_CURRENCIES } from '../lib/money';
import type { NotificationPrefs, Organisation, OrgRole, UserProfile } from '../types/proofloop';
import { AlertBanner, ModalDialog } from './UiPrimitives';

interface SettingsViewProps {
  user: User;
  profile: UserProfile;
  org: Organisation;
  organisations: Organisation[];
  data: WorkspaceSnapshot;
  onSelectOrg: (org: Organisation) => void;
  onRefresh: () => Promise<void>;
}

export function SettingsView({
  user,
  profile,
  org,
  organisations,
  data,
  onSelectOrg,
  onRefresh,
}: SettingsViewProps) {
  const [orgName, setOrgName] = useState(org.name);
  const [businessEmail, setBusinessEmail] = useState(org.businessEmail);
  const [businessAddress, setBusinessAddress] = useState(org.businessAddress || '');
  const [taxLabel, setTaxLabel] = useState(org.taxLabel || 'Tax');
  const [defaultTaxPct, setDefaultTaxPct] = useState(
    String(((org.defaultTaxRateBps || 0) / 100).toFixed(2)),
  );
  const [defaultCurrency, setDefaultCurrency] = useState(org.defaultCurrency);
  const [timezone, setTimezone] = useState(org.timezone);
  const [displayName, setDisplayName] = useState(profile.displayName);

  const initPrefs = profile.notificationPrefs || {
    pendingApprovals: true,
    upcomingDeadlines: true,
    overdueInvoices: true,
    upcomingPayments: true,
    leadDays: 5,
  };
  const [prefs, setPrefs] = useState<NotificationPrefs>(initPrefs);

  const [newOrgOpen, setNewOrgOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');

  const [memberOpen, setMemberOpen] = useState(false);
  const [memberUid, setMemberUid] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<OrgRole>('member');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const bps = Math.max(0, Math.min(5000, Math.round((Number(defaultTaxPct) || 0) * 100)));
      await updateSettings(org, user, {
        orgName,
        businessEmail,
        businessAddress,
        taxLabel,
        defaultTaxRateBps: bps,
        defaultCurrency,
        timezone,
        displayName,
        notificationPrefs: prefs,
      });
      await onRefresh();
      setFeedback({ tone: 'success', message: 'Organisation and account preferences saved.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not update settings.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setBusy(true);
    try {
      const created = await createOrganisation(user, newOrgName, defaultCurrency, timezone);
      setNewOrgOpen(false);
      setNewOrgName('');
      onSelectOrg(created);
      setFeedback({ tone: 'success', message: `Created workspace "${created.name}".` });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not create organisation.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await addMemberRole(org, user, memberUid, memberEmail, memberName, memberRole);
      setMemberOpen(false);
      setMemberUid('');
      setMemberEmail('');
      setMemberName('');
      await onRefresh();
      setFeedback({ tone: 'success', message: `Team member role assigned to ${memberEmail}.` });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to add team member.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {feedback && (
        <AlertBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      {/* Workspace Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Building2 className="w-5 h-5 text-teal-600 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Active Organisation</h2>
            <p className="text-xs text-slate-500">
              Each organisation maintains isolated clients, agreements, invoices, and audit logs.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={org.id}
            onChange={(e) => {
              const found = organisations.find((o) => o.id === e.target.value);
              if (found) onSelectOrg(found);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {organisations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.planTier})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setNewOrgOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Workspace</span>
          </button>
        </div>
      </div>

      {/* Main Preferences Form */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <h3 className="text-base font-semibold text-slate-950 border-b border-slate-200 pb-3">
          Business, Regional & Reminder Settings
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Your Display Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Organisation Name</label>
            <input
              type="text"
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Billing Email</label>
            <input
              type="email"
              required
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Address (shown on PDFs)</label>
            <input
              type="text"
              value={businessAddress}
              onChange={(e) => setBusinessAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Default Currency</label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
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
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Default Tax Label</label>
            <input
              type="text"
              value={taxLabel}
              onChange={(e) => setTaxLabel(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Default Tax (%)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="50"
              value={defaultTaxPct}
              onChange={(e) => setDefaultTaxPct(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {/* Notification Preferences */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900">Automated Reminder Preferences</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={prefs.pendingApprovals}
                onChange={(e) => setPrefs((p) => ({ ...p, pendingApprovals: e.target.checked }))}
              />
              <span>Pending client approvals</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={prefs.upcomingDeadlines}
                onChange={(e) => setPrefs((p) => ({ ...p, upcomingDeadlines: e.target.checked }))}
              />
              <span>Upcoming project deadlines</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={prefs.overdueInvoices}
                onChange={(e) => setPrefs((p) => ({ ...p, overdueInvoices: e.target.checked }))}
              />
              <span>Overdue invoices</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={prefs.upcomingPayments}
                onChange={(e) => setPrefs((p) => ({ ...p, upcomingPayments: e.target.checked }))}
              />
              <span>Upcoming invoice due dates</span>
            </label>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <label className="text-xs font-medium text-slate-700">Advance Lead Days:</label>
            <input
              type="number"
              min="1"
              max="30"
              value={prefs.leadDays}
              onChange={(e) => setPrefs((p) => ({ ...p, leadDays: Number(e.target.value) || 5 }))}
              className="w-20 px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-60"
          >
            {busy ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Team Members */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-950">Team & Role Permissions</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed-in User UID: <span className="font-mono">{user.uid}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMemberOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Member</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 text-sm">
          {data.members.map((m) => (
            <div key={m.uid} className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-slate-900">{m.displayName}</p>
                <p className="text-xs text-slate-500">{m.email}</p>
              </div>
              <span className="text-xs font-mono uppercase text-slate-600">
                {m.role} · {m.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Account Session */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Session Management</h3>
          <p className="text-xs text-slate-500 mt-0.5">Signed in as {user.email}</p>
        </div>
        <button
          type="button"
          onClick={() => logOut()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <ModalDialog
        open={newOrgOpen}
        title="Create New Organisation"
        onClose={() => setNewOrgOpen(false)}
      >
        <form onSubmit={handleCreateOrg} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Organisation Name *</label>
            <input
              type="text"
              required
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="e.g. Studio North Consulting"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setNewOrgOpen(false)}
              className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded-lg"
            >
              Create Workspace
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={memberOpen}
        title="Add Organisation Member"
        description="Assign an authenticated user's Firebase UID to grant workspace access."
        onClose={() => setMemberOpen(false)}
      >
        <form onSubmit={handleAddMember} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">User UID *</label>
            <input
              type="text"
              required
              value={memberUid}
              onChange={(e) => setMemberUid(e.target.value)}
              placeholder="User's Firebase UID"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
            <input
              type="email"
              required
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Name *</label>
              <input
                type="text"
                required
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as OrgRole)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setMemberOpen(false)}
              className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded-lg"
            >
              Add Member
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
