import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  FileCheck2,
  MessageSquarePlus,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  acknowledgeAgreement,
  decideScopeChangeClient,
  deleteReviewFeedback,
  loadClientPortalRecords,
  reviewDeliverable,
  submitReviewFeedback,
  type WorkspaceSnapshot,
} from '../lib/dataService';
import { formatMoney, formatTimestamp } from '../lib/money';
import { downloadAgreementPdf, downloadInvoicePdf } from '../lib/pdf';
import {
  FIELD_LIMITS,
  type Agreement,
  type Deliverable,
  type Invoice,
  type Organisation,
  type Payment,
  type PortalAccess,
  type Project,
  type ReviewCategory,
  type ReviewFeedback,
  type ScopeChange,
} from '../types/proofloop';
import { REVIEW_CATEGORY_LABELS } from './ReviewsView';
import {
  AlertBanner,
  ConfirmDialog,
  EmptyState,
  ModalDialog,
  StatusText,
  TableSkeleton,
} from './UiPrimitives';

interface PortalViewProps {
  user: User;
  activeOrg: Organisation;
  workspaceData: WorkspaceSnapshot;
  timezone: string;
  onRefreshWorkspace: () => Promise<void>;
}

export function PortalView({
  user,
  activeOrg,
  workspaceData,
  timezone,
  onRefreshWorkspace,
}: PortalViewProps) {
  const [mode, setMode] = useState<'authorised' | 'preview'>('authorised');
  const [previewClientId, setPreviewClientId] = useState<string>(workspaceData.clients[0]?.id || '');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [portalData, setPortalData] = useState<{
    accessList: PortalAccess[];
    projects: Project[];
    agreements: Agreement[];
    scopeChanges: ScopeChange[];
    deliverables: Deliverable[];
    invoices: Invoice[];
    payments: Payment[];
    reviews: ReviewFeedback[];
  }>({
    accessList: [],
    projects: [],
    agreements: [],
    scopeChanges: [],
    deliverables: [],
    invoices: [],
    payments: [],
    reviews: [],
  });

  // Review / acknowledgement modals
  const [ackTarget, setAckTarget] = useState<Agreement | null>(null);
  const [ackNote, setAckNote] = useState('');
  const [ackDisclaimer, setAckDisclaimer] = useState(false);

  const [revTarget, setRevTarget] = useState<{
    deliverable: Deliverable;
    decision: 'approved' | 'revision_requested';
  } | null>(null);
  const [revNote, setRevNote] = useState('');

  // Client feedback review modal
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewTargetOrgId, setReviewTargetOrgId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewCategory, setReviewCategory] = useState<ReviewCategory>('client_portal');
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewSuggestion, setReviewSuggestion] = useState('');
  const [deleteReviewTarget, setDeleteReviewTarget] = useState<ReviewFeedback | null>(null);

  const fetchAuthorised = async () => {
    if (!user.email) return;
    setLoading(true);
    try {
      const res = await loadClientPortalRecords(user.email);
      setPortalData(res);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to load authorised client records.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuthorised();
  }, [user.email]);

  const effectiveProjects =
    mode === 'authorised'
      ? portalData.projects
      : workspaceData.projects.filter((p) => !previewClientId || p.clientId === previewClientId);
  const effectiveAgreements =
    mode === 'authorised'
      ? portalData.agreements
      : workspaceData.agreements.filter((a) => !previewClientId || a.clientId === previewClientId);
  const effectiveScope =
    mode === 'authorised'
      ? portalData.scopeChanges
      : workspaceData.scopeChanges.filter((s) => !previewClientId || s.clientId === previewClientId);
  const effectiveDeliverables =
    mode === 'authorised'
      ? portalData.deliverables
      : workspaceData.deliverables.filter((d) => !previewClientId || d.clientId === previewClientId);
  const effectiveInvoices =
    mode === 'authorised'
      ? portalData.invoices
      : workspaceData.invoices.filter((i) => !previewClientId || i.clientId === previewClientId);
  const effectiveReviews =
    mode === 'authorised'
      ? portalData.reviews
      : workspaceData.reviews.filter(
          (r) => r.authorRole === 'client' && (!previewClientId || !r.clientId || r.clientId === previewClientId),
        );

  const portalOrgs =
    mode === 'authorised'
      ? portalData.accessList
      : workspaceData.clients.length > 0
        ? [
            {
              id: `${activeOrg.id}_${previewClientId || workspaceData.clients[0].id}`,
              orgId: activeOrg.id,
              orgName: activeOrg.name,
              clientId: previewClientId || workspaceData.clients[0].id,
              clientName: workspaceData.clients[0].name,
              clientEmail: workspaceData.clients[0].email,
              ownerId: activeOrg.ownerId,
            },
          ]
        : [];

  const handleAcknowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ackTarget || !ackDisclaimer) return;
    setBusy(true);
    try {
      await acknowledgeAgreement(ackTarget.orgId, user, ackTarget, ackNote);
      setAckTarget(null);
      setAckNote('');
      setAckDisclaimer(false);
      setFeedback({
        tone: 'success',
        message: `Agreement "${ackTarget.title}" electronically acknowledged.`,
      });
      await Promise.all([fetchAuthorised(), onRefreshWorkspace()]);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Only the authorised client email may acknowledge this agreement.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeliverableDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revTarget) return;
    setBusy(true);
    try {
      await reviewDeliverable(
        revTarget.deliverable.orgId,
        user,
        revTarget.deliverable,
        revTarget.decision,
        revNote,
      );
      setRevTarget(null);
      setRevNote('');
      setFeedback({
        tone: 'success',
        message: `Deliverable marked ${revTarget.decision.replace('_', ' ')}.`,
      });
      await Promise.all([fetchAuthorised(), onRefreshWorkspace()]);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Only the authorised client or org member may review.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleScopeDecision = async (sc: ScopeChange, decision: 'approved' | 'declined') => {
    setBusy(true);
    try {
      await decideScopeChangeClient(sc.orgId, user, sc, decision);
      setFeedback({
        tone: 'success',
        message: `Scope change "${sc.title}" ${decision}.`,
      });
      await Promise.all([fetchAuthorised(), onRefreshWorkspace()]);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Only the authorised client email may approve this scope change.',
      });
    } finally {
      setBusy(false);
    }
  };

  const openClientReviewModal = () => {
    const firstAccess = portalOrgs[0];
    setReviewTargetOrgId(firstAccess?.orgId || activeOrg.id);
    setReviewRating(5);
    setReviewCategory('client_portal');
    setReviewTitle('');
    setReviewSuggestion('');
    setReviewOpen(true);
  };

  const handleSubmitClientReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetAccess = portalOrgs.find((a) => a.orgId === reviewTargetOrgId) || portalOrgs[0];
    if (!targetAccess) return;
    setBusy(true);
    setFeedback(null);
    try {
      await submitReviewFeedback(targetAccess.orgId, targetAccess.ownerId, user, {
        authorRole: 'client',
        clientId: targetAccess.clientId,
        category: reviewCategory,
        rating: reviewRating,
        title: reviewTitle,
        suggestion: reviewSuggestion,
      });
      setReviewOpen(false);
      setFeedback({
        tone: 'success',
        message: 'Thank you — your review and suggestion has been shared with the studio.',
      });
      await Promise.all([fetchAuthorised(), onRefreshWorkspace()]);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to submit review.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClientReview = async () => {
    if (!deleteReviewTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      await deleteReviewFeedback(deleteReviewTarget.orgId, deleteReviewTarget.id);
      setDeleteReviewTarget(null);
      setFeedback({ tone: 'success', message: 'Your review has been deleted.' });
      await Promise.all([fetchAuthorised(), onRefreshWorkspace()]);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete review.',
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

      {/* Security & Mode Header */}
      <div className="bg-slate-950 text-slate-100 border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-white">
              Authorised Client Portal ({user.email})
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Database security rules restrict portal records strictly to the signed-in verified email address.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('authorised')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'authorised' ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              My Authorised Records
            </button>
            {workspaceData.clients.length > 0 && (
              <button
                type="button"
                onClick={() => setMode('preview')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'preview' ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Studio Client Preview
              </button>
            )}
          </div>

          {mode === 'preview' && workspaceData.clients.length > 0 && (
            <select
              value={previewClientId}
              onChange={(e) => setPreviewClientId(e.target.value)}
              className="px-3 py-1.5 text-xs bg-slate-900 text-white border border-slate-700 rounded-lg"
            >
              {workspaceData.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {loading && mode === 'authorised' ? (
        <TableSkeleton rows={4} />
      ) : effectiveProjects.length === 0 &&
        effectiveAgreements.length === 0 &&
        effectiveDeliverables.length === 0 &&
        effectiveInvoices.length === 0 &&
        portalOrgs.length === 0 ? (
        <EmptyState
          title="No client portal records assigned to your email"
          description={`Signed in as ${user.email}. When a business adds you as a client and shares an agreement, deliverable, or invoice, your authorised records appear here.`}
        />
      ) : (
        <div className="space-y-8">
          {/* Projects Summary */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Your Projects</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {effectiveProjects.map((prj) => (
                <div key={prj.id} className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900">{prj.title}</p>
                    <p className="text-xs text-slate-500 font-mono mt-1">
                      {prj.startDate} → {prj.deadline} · {formatMoney(prj.budgetCents, prj.currency)}
                    </p>
                  </div>
                  <StatusText status={prj.status} />
                </div>
              ))}
            </div>
          </section>

          {/* Agreements to Review */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Agreements</h3>
            {effectiveAgreements.length === 0 ? (
              <p className="text-xs text-slate-500">No agreements shared yet.</p>
            ) : (
              <div className="space-y-3">
                {effectiveAgreements.map((ag) => (
                  <div key={ag.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-slate-900">{ag.title}</span>
                        <span className="text-xs font-mono text-slate-500">v{ag.version}</span>
                        <StatusText status={ag.status} />
                      </div>
                      <p className="text-xs text-slate-600">{ag.scopeSummary}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {formatMoney(ag.priceCents, ag.currency)} · {ag.paymentTerms}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {ag.status === 'sent' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAckTarget(ag);
                            setAckNote('');
                            setAckDisclaimer(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Acknowledge Agreement</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadAgreementPdf(ag, activeOrg)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Scope Changes */}
          {effectiveScope.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Scope Changes</h3>
              <div className="space-y-3">
                {effectiveScope.map((sc) => (
                  <div key={sc.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-slate-900">{sc.title}</span>
                        <StatusText status={sc.clientApproval} />
                      </div>
                      <p className="text-xs text-slate-600">{sc.requestedChange}</p>
                      <p className="text-xs font-mono text-slate-500">
                        Price delta: {formatMoney(sc.priceDeltaCents, sc.currency)} · Deadline impact: +{sc.deadlineImpactDays} days
                      </p>
                    </div>
                    {sc.clientApproval === 'pending' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleScopeDecision(sc, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve Change</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleScopeDecision(sc, 'declined')}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg"
                        >
                          <span>Decline</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Deliverables for Approval */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Work Deliverables & Evidence</h3>
            {effectiveDeliverables.length === 0 ? (
              <p className="text-xs text-slate-500">No deliverables submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {effectiveDeliverables.map((del) => (
                  <div key={del.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-slate-900">{del.title}</span>
                          <StatusText status={del.status} />
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {del.projectTitle} · Submitted {formatTimestamp(del.submittedAt, timezone)}
                        </p>
                      </div>

                      {del.status === 'submitted' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRevTarget({ deliverable: del, decision: 'approved' });
                              setRevNote('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve Work</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRevTarget({ deliverable: del, decision: 'revision_requested' });
                              setRevNote('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Request Revision</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <p className="text-sm text-slate-700">{del.description}</p>
                    {del.evidenceItems.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {del.evidenceItems.map((item, idx) => (
                          <a
                            key={idx}
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100"
                          >
                            <span>{item.name}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Invoices */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Invoices</h3>
            {effectiveInvoices.length === 0 ? (
              <p className="text-xs text-slate-500">No invoices issued yet.</p>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-5">Invoice #</th>
                      <th className="py-3 px-5">Project</th>
                      <th className="py-3 px-5">Due Date</th>
                      <th className="py-3 px-5 text-right">Total</th>
                      <th className="py-3 px-5 text-right">Balance Due</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {effectiveInvoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-3.5 px-5 font-mono font-medium text-slate-900">{inv.invoiceNumber}</td>
                        <td className="py-3.5 px-5 text-slate-700">{inv.projectTitle}</td>
                        <td className="py-3.5 px-5 font-mono text-xs text-slate-600">{inv.dueDate}</td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-900">
                          {formatMoney(inv.totalCents, inv.currency)}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-slate-950">
                          {formatMoney(inv.balanceCents, inv.currency)}
                        </td>
                        <td className="py-3.5 px-5">
                          <StatusText status={inv.status} />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => downloadInvoicePdf(inv, activeOrg)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Client Reviews & Suggestions */}
          {portalOrgs.length > 0 && (
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Share Review & Suggestions</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Rate your collaboration experience and suggest improvements directly to the studio.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openClientReviewModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Write Review / Suggestion</span>
                </button>
              </div>

              {effectiveReviews.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
                  No reviews submitted yet. Use &ldquo;Write Review / Suggestion&rdquo; to share feedback on the workflow or deliverables.
                </div>
              ) : (
                <div className="space-y-3">
                  {effectiveReviews.map((rev) => (
                    <div key={rev.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-3.5 h-3.5 ${
                                  star <= rev.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-semibold text-sm text-slate-900">{rev.title}</span>
                          <span className="text-xs text-slate-500">
                            · {REVIEW_CATEGORY_LABELS[rev.category]} · {formatTimestamp(rev.createdAt, timezone)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <StatusText status={rev.status} />
                          {rev.authorUid === user.uid && (
                            <button
                              type="button"
                              onClick={() => setDeleteReviewTarget(rev)}
                              aria-label="Delete review"
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{rev.suggestion}</p>
                      {rev.responseNote && rev.responseNote.trim().length > 0 && (
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-0.5">
                          <p className="text-xs font-semibold text-slate-800">Studio Response</p>
                          <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">{rev.responseNote}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Agreement Acknowledgement Modal */}
      <ModalDialog
        open={Boolean(ackTarget)}
        title="Electronic Agreement Acknowledgement"
        description={ackTarget ? `${ackTarget.title} (v${ackTarget.version})` : ''}
        onClose={() => setAckTarget(null)}
      >
        <form onSubmit={handleAcknowledge} className="space-y-4">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 leading-relaxed">
            This electronic acknowledgement records your timestamped commercial acceptance of the agreed scope and payment
            terms inside ProofLoop. It is not represented as a statutory qualified digital signature.
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Optional Note</label>
            <textarea
              rows={2}
              value={ackNote}
              onChange={(e) => setAckNote(e.target.value)}
              placeholder="Any commencement notes..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700">
            <input
              type="checkbox"
              required
              checked={ackDisclaimer}
              onChange={(e) => setAckDisclaimer(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-teal-600"
            />
            <span>
              I confirm that I am authorised to acknowledge this project scope and understand this is a commercial
              workflow record rather than a regulated digital signature.
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAckTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !ackDisclaimer}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-60"
            >
              {busy ? 'Recording...' : 'Confirm Acknowledgement'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Deliverable Review Modal */}
      <ModalDialog
        open={Boolean(revTarget)}
        title={
          revTarget?.decision === 'approved' ? 'Approve Delivered Work' : 'Request Deliverable Revision'
        }
        description={revTarget?.deliverable.title}
        onClose={() => setRevTarget(null)}
      >
        <form onSubmit={handleDeliverableDecision} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {revTarget?.decision === 'approved' ? 'Approval Note (Optional)' : 'Revision Feedback *'}
            </label>
            <textarea
              rows={3}
              required={revTarget?.decision === 'revision_requested'}
              value={revNote}
              onChange={(e) => setRevNote(e.target.value)}
              placeholder={
                revTarget?.decision === 'approved'
                  ? 'Looks great — approved for invoicing.'
                  : 'Specify exact items requiring adjustment...'
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRevTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`px-4 py-2 text-sm font-medium text-white rounded-lg disabled:opacity-60 ${
                revTarget?.decision === 'approved'
                  ? 'bg-teal-600 hover:bg-teal-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {busy
                ? 'Recording...'
                : revTarget?.decision === 'approved'
                  ? 'Approve Deliverable'
                  : 'Submit Revision Request'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Client Review & Suggestion Modal */}
      <ModalDialog
        open={reviewOpen}
        title="Share Review & Suggestion"
        description="Your feedback helps improve delivery quality and the ProofLoop portal."
        onClose={() => setReviewOpen(false)}
      >
        <form onSubmit={handleSubmitClientReview} className="space-y-4">
          {portalOrgs.length > 1 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Studio Workspace *</label>
              <select
                value={reviewTargetOrgId}
                onChange={(e) => setReviewTargetOrgId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {portalOrgs.map((acc) => (
                  <option key={acc.id} value={acc.orgId}>
                    {acc.orgName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Rating *</label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className={`w-10 h-10 inline-flex items-center justify-center rounded-lg border transition-colors ${
                    star <= reviewRating
                      ? 'bg-amber-50 border-amber-300 text-amber-500'
                      : 'bg-white border-slate-200 text-slate-300 hover:text-slate-400'
                  }`}
                >
                  <Star className={`w-4 h-4 ${star <= reviewRating ? 'fill-amber-400 text-amber-500' : ''}`} />
                </button>
              ))}
              <span className="ml-2 text-xs font-mono text-slate-600">{reviewRating}/5</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Topic *</label>
            <select
              value={reviewCategory}
              onChange={(e) => setReviewCategory(e.target.value as ReviewCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {(Object.keys(REVIEW_CATEGORY_LABELS) as ReviewCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {REVIEW_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.TITLE_MAX}
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="e.g., Clear deliverable previews and easy invoice PDF download"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Review & Suggestion *</label>
            <textarea
              rows={4}
              required
              maxLength={FIELD_LIMITS.NOTES_MAX}
              value={reviewSuggestion}
              onChange={(e) => setReviewSuggestion(e.target.value)}
              placeholder="Tell us what worked well or suggest a workflow improvement..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setReviewOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-60"
            >
              {busy ? 'Submitting...' : 'Submit Review'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteReviewTarget)}
        title="Delete Review"
        message={`Delete your review "${deleteReviewTarget?.title}"?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={handleDeleteClientReview}
        onCancel={() => setDeleteReviewTarget(null)}
      />
    </div>
  );
}
