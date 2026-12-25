import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ensureUserAndOrg,
  loadOrgWorkspace,
  seedSampleWorkflow,
  type WorkspaceSnapshot,
} from './lib/dataService';
import { auth, logOut, testConnection } from './lib/firebase';
import type { AppPage, Organisation, UserProfile } from './types/proofloop';
import { AgreementsView } from './components/AgreementsView';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthViews } from './components/AuthViews';
import { ClientsView } from './components/ClientsView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EvidenceView } from './components/EvidenceView';
import { InvoicesView } from './components/InvoicesView';
import { LandingView } from './components/LandingView';
import { NotificationsView } from './components/NotificationsView';
import { PaymentsView } from './components/PaymentsView';
import { PortalView } from './components/PortalView';
import { ProjectsView } from './components/ProjectsView';
import { ReviewsView } from './components/ReviewsView';
import { ScopeChangesView } from './components/ScopeChangesView';
import { SettingsView } from './components/SettingsView';
import { AlertBanner, TableSkeleton } from './components/UiPrimitives';

const EMPTY_SNAPSHOT: WorkspaceSnapshot = {
  members: [],
  clients: [],
  projects: [],
  agreements: [],
  agreementVersions: [],
  scopeChanges: [],
  deliverables: [],
  approvals: [],
  invoices: [],
  payments: [],
  notifications: [],
  auditLogs: [],
  reviews: [],
};

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'agreements', label: 'Agreements', icon: FileText },
  { id: 'scope-changes', label: 'Scope Changes', icon: GitBranch },
  { id: 'evidence', label: 'Delivery Evidence', icon: FileCheck2 },
  { id: 'portal', label: 'Client Portal', icon: ShieldCheck },
  { id: 'invoices', label: 'Invoices', icon: FileSpreadsheet },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'reviews', label: 'Reviews & Suggestions', icon: MessageSquarePlus },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const PAGE_TITLES: Record<AppPage, string> = {
  landing: 'ProofLoop',
  signup: 'Create Workspace',
  login: 'Sign In',
  dashboard: 'Dashboard',
  clients: 'Client Management',
  projects: 'Project Management',
  agreements: 'Agreement Management',
  'scope-changes': 'Scope Changes',
  evidence: 'Delivery Evidence',
  portal: 'Client Approval Portal',
  invoices: 'Invoice Management',
  payments: 'Payment Tracking',
  notifications: 'Notifications & Audit Log',
  analytics: 'Analytics',
  reviews: 'Reviews & Suggestions',
  settings: 'Account & Organisation Settings',
};

function ProofLoopApp() {
  const [page, setPage] = useState<AppPage>('landing');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [activeOrg, setActiveOrg] = useState<Organisation | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(EMPTY_SNAPSHOT);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setOrganisations([]);
        setActiveOrg(null);
        setWorkspace(EMPTY_SNAPSHOT);
      }
    });
    return unsub;
  }, []);

  const hydrateOrg = useCallback(async (org: Organisation) => {
    setLoadingWorkspace(true);
    setBannerError(null);
    try {
      const snap = await loadOrgWorkspace(org.id);
      setWorkspace(snap);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    (async () => {
      setLoadingWorkspace(true);
      try {
        const res = await ensureUserAndOrg(user);
        if (!active) return;
        setProfile(res.profile);
        setOrganisations(res.organisations);
        setActiveOrg(res.activeOrg);
        const snap = await loadOrgWorkspace(res.activeOrg.id);
        if (!active) return;
        setWorkspace(snap);
      } catch (err) {
        if (active) {
          setBannerError(err instanceof Error ? err.message : 'Failed to initialize workspace.');
        }
      } finally {
        if (active) setLoadingWorkspace(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  const refreshActiveOrg = async () => {
    if (!activeOrg || !user) return;
    const res = await ensureUserAndOrg(user);
    setProfile(res.profile);
    setOrganisations(res.organisations);
    const updatedOrg = res.organisations.find((o) => o.id === activeOrg.id) || res.activeOrg;
    setActiveOrg(updatedOrg);
    await hydrateOrg(updatedOrg);
  };

  const handleSeedSample = async () => {
    if (!activeOrg || !user) return;
    setSeeding(true);
    try {
      await seedSampleWorkflow(activeOrg, user);
      await hydrateOrg(activeOrg);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to load sample workflow.');
    } finally {
      setSeeding(false);
    }
  };

  const navigate = (target: AppPage) => {
    setMobileMenuOpen(false);
    if (!user && target !== 'landing' && target !== 'signup' && target !== 'login') {
      setPage('login');
      return;
    }
    setPage(target);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <TableSkeleton rows={3} />
        </div>
      </div>
    );
  }

  if (page === 'landing') {
    return <LandingView onNavigate={navigate} isSignedIn={Boolean(user)} />;
  }

  if (page === 'signup' || page === 'login') {
    if (user) {
      // Signed-in users hitting auth routes enter the dashboard directly
      return (
        <LandingView onNavigate={navigate} isSignedIn />
      );
    }
    return (
      <AuthViews
        mode={page}
        onNavigate={navigate}
        onSuccessRedirect={(target) => setPage(target)}
      />
    );
  }

  if (!user) {
    return (
      <AuthViews
        mode="login"
        onNavigate={navigate}
        onSuccessRedirect={(target) => setPage(target)}
      />
    );
  }

  const unreadCount = workspace.notifications.filter((n) => n.status === 'unread').length;
  const tz = activeOrg?.timezone || profile?.timezone || 'UTC';
  const currentMemberRole = workspace.members.find((m) => m.uid === user.uid)?.role;
  const isOrgAdminUser =
    Boolean(activeOrg && activeOrg.ownerId === user.uid) ||
    currentMemberRole === 'owner' ||
    currentMemberRole === 'admin';
  const prefs = profile?.notificationPrefs || {
    pendingApprovals: true,
    upcomingDeadlines: true,
    overdueInvoices: true,
    upcomingPayments: true,
    leadDays: 5,
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-slate-950 text-slate-200 border-r border-slate-800">
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setPage('landing')}
            className="text-lg font-bold tracking-tight text-white font-display"
          >
            ProofLoop
          </button>
        </div>

        {activeOrg && (
          <div className="px-6 py-3.5 border-b border-slate-800/80">
            <p className="text-xs text-slate-400 truncate">Workspace</p>
            <p className="text-sm font-medium text-white truncate mt-0.5">{activeOrg.name}</p>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-teal-300 ml-2">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">{profile?.displayName || user.email}</p>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => logOut()}
            title="Sign out"
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-900 shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-950 text-slate-200 flex flex-col h-full z-10">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <span className="text-lg font-bold text-white font-display">ProofLoop</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-2 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-3 text-sm font-medium rounded-lg transition-colors ${
                      active ? 'bg-teal-600 text-white' : 'text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'notifications' && unreadCount > 0 && (
                      <span className="text-xs font-mono">{unreadCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">
                {activeOrg?.name || 'ProofLoop'} / {PAGE_TITLES[page]}
              </p>
              <h1 className="text-lg font-bold text-slate-950 truncate">{PAGE_TITLES[page]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs font-mono text-slate-500">
              {activeOrg?.defaultCurrency} · {tz}
            </span>
            <button
              type="button"
              onClick={() => navigate(page === 'portal' ? 'dashboard' : 'portal')}
              className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {page === 'portal' ? 'Business View' : 'Client Portal'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {bannerError && (
            <AlertBanner tone="error" message={bannerError} onDismiss={() => setBannerError(null)} />
          )}

          {loadingWorkspace || !activeOrg || !profile ? (
            <TableSkeleton rows={5} />
          ) : (
            <>
              {page === 'dashboard' && (
                <DashboardView
                  org={activeOrg}
                  data={workspace}
                  timezone={tz}
                  seeding={seeding}
                  onSeedSample={handleSeedSample}
                  onNavigate={navigate}
                />
              )}
              {page === 'clients' && (
                <ClientsView
                  org={activeOrg}
                  user={user}
                  data={workspace}
                  onRefresh={refreshActiveOrg}
                  onNavigate={navigate}
                />
              )}
              {page === 'projects' && (
                <ProjectsView
                  org={activeOrg}
                  user={user}
                  data={workspace}
                  onRefresh={refreshActiveOrg}
                  onNavigate={navigate}
                />
              )}
              {page === 'agreements' && (
                <AgreementsView
                  org={activeOrg}
                  user={user}
                  data={workspace}
                  timezone={tz}
                  onRefresh={refreshActiveOrg}
                  onNavigate={navigate}
                />
              )}
              {page === 'scope-changes' && (
                <ScopeChangesView
                  org={activeOrg}
                  user={user}
                  data={workspace}
                  onRefresh={refreshActiveOrg}
                  onNavigate={navigate}
                />
              )}
              {page === 'evidence' && (
                <EvidenceView
                  org={activeOrg}
                  user={user}
                  data={workspace}
                  timezone={tz}
                  onRefresh={refreshActiveOrg}
                  onNavigate={navigate}
                />
              )}
              {page === 'portal' && (
                <PortalView
                  user={user}
                  activeOrg={activeOrg}
                  workspaceData={workspace}
                  timezone={tz}
                  onRefreshWorkspace={refreshActiveOrg}
                />
              )}
              {page === 'invoices' && (
                <InvoicesView
                  org={activeOrg}
                  user={user}
                  data={workspace}
                  onRefresh={refreshActiveOrg}
                  onNavigate={navigate}
                />
              )}
              {page === 'payments' && (
                <PaymentsView
                  org={activeOrg}
                  user={user}
                  data={workspace}
                  onRefresh={refreshActiveOrg}
                  onNavigate={navigate}
                />
              )}
              {page === 'notifications' && (
                <NotificationsView
                  org={activeOrg}
                  user={user}
                  prefs={prefs}
                  data={workspace}
                  timezone={tz}
                  onRefresh={refreshActiveOrg}
                  onNavigate={navigate}
                />
              )}
              {page === 'analytics' && <AnalyticsView org={activeOrg} data={workspace} />}
              {page === 'reviews' && (
                <ReviewsView
                  org={activeOrg}
                  user={user}
                  data={workspace}
                  timezone={tz}
                  isAdmin={isOrgAdminUser}
                  onRefresh={refreshActiveOrg}
                />
              )}
              {page === 'settings' && (
                <SettingsView
                  user={user}
                  profile={profile}
                  org={activeOrg}
                  organisations={organisations}
                  data={workspace}
                  onSelectOrg={async (selected) => {
                    setActiveOrg(selected);
                    await hydrateOrg(selected);
                  }}
                  onRefresh={refreshActiveOrg}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ProofLoopApp />
    </ErrorBoundary>
  );
}
