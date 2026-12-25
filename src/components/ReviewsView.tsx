import React, { useMemo, useState } from 'react';
import { MessageSquarePlus, Search, Star, ThumbsUp, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  deleteReviewFeedback,
  markReviewHelpful,
  submitReviewFeedback,
  updateReviewTriage,
  type WorkspaceSnapshot,
} from '../lib/dataService';
import { formatTimestamp } from '../lib/money';
import {
  FIELD_LIMITS,
  type Organisation,
  type ReviewCategory,
  type ReviewFeedback,
  type ReviewStatus,
} from '../types/proofloop';
import { AlertBanner, ConfirmDialog, EmptyState, ModalDialog, StatusText } from './UiPrimitives';

export const REVIEW_CATEGORY_LABELS: Record<ReviewCategory, string> = {
  workflow: 'Core Workflow',
  agreements: 'Agreements & Scope',
  scope_changes: 'Scope Changes',
  client_portal: 'Client Portal',
  invoicing: 'Invoicing & Payments',
  general: 'General Suggestion',
};

const REVIEW_CATEGORIES: ReviewCategory[] = [
  'workflow',
  'agreements',
  'scope_changes',
  'client_portal',
  'invoicing',
  'general',
];

const REVIEW_STATUS_TABS: Array<{ id: 'all' | ReviewStatus; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'under_review', label: 'Under Review' },
  { id: 'planned', label: 'Planned' },
  { id: 'addressed', label: 'Addressed' },
];

const RATING_LABELS: Record<number, string> = {
  1: 'Needs major work',
  2: 'Below expectations',
  3: 'Solid foundation',
  4: 'Very good',
  5: 'Excellent',
};

interface ReviewsViewProps {
  org: Organisation;
  user: User;
  data: WorkspaceSnapshot;
  timezone: string;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function ReviewsView({
  org,
  user,
  data,
  timezone,
  isAdmin,
  onRefresh,
}: ReviewsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ReviewCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReviewStatus>('all');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Compose modal state
  const [composeOpen, setComposeOpen] = useState(false);
  const [rating, setRating] = useState<number>(5);
  const [category, setCategory] = useState<ReviewCategory>('workflow');
  const [title, setTitle] = useState('');
  const [suggestion, setSuggestion] = useState('');

  // Triage modal state (admin)
  const [triageTarget, setTriageTarget] = useState<ReviewFeedback | null>(null);
  const [triageStatus, setTriageStatus] = useState<ReviewStatus>('under_review');
  const [triageNote, setTriageNote] = useState('');

  // Delete confirmation & helpful state
  const [deleteTarget, setDeleteTarget] = useState<ReviewFeedback | null>(null);
  const [helpfulBusyId, setHelpfulBusyId] = useState<string | null>(null);
  const [helpfulClickedIds, setHelpfulClickedIds] = useState<Record<string, boolean>>({});

  const metrics = useMemo(() => {
    const total = data.reviews.length;
    const sumRating = data.reviews.reduce((acc, r) => acc + r.rating, 0);
    const avg = total > 0 ? sumRating / total : 0;
    const openCount = data.reviews.filter((r) => r.status === 'open').length;
    const actionedCount = data.reviews.filter(
      (r) => r.status === 'planned' || r.status === 'addressed',
    ).length;
    return { total, avg, openCount, actionedCount };
  }, [data.reviews]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.reviews.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.suggestion.toLowerCase().includes(q) ||
        r.authorName.toLowerCase().includes(q) ||
        (r.responseNote || '').toLowerCase().includes(q)
      );
    });
  }, [data.reviews, search, categoryFilter, statusFilter]);

  const openCompose = () => {
    setRating(5);
    setCategory('workflow');
    setTitle('');
    setSuggestion('');
    setComposeOpen(true);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !suggestion.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await submitReviewFeedback(org.id, org.ownerId, user, {
        authorRole: 'studio',
        category,
        rating,
        title,
        suggestion,
      });
      setComposeOpen(false);
      setFeedback({
        tone: 'success',
        message: 'Thank you — your review and suggestion has been saved.',
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to submit review.',
      });
    } finally {
      setBusy(false);
    }
  };

  const openTriage = (review: ReviewFeedback) => {
    setTriageTarget(review);
    setTriageStatus(review.status);
    setTriageNote(review.responseNote || '');
  };

  const handleSaveTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!triageTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      await updateReviewTriage(org, user, triageTarget, triageStatus, triageNote);
      setTriageTarget(null);
      setFeedback({
        tone: 'success',
        message: `Updated feedback status to "${triageStatus.replace('_', ' ')}".`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to update review triage status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleHelpful = async (review: ReviewFeedback) => {
    if (helpfulClickedIds[review.id] || helpfulBusyId === review.id) return;
    setHelpfulBusyId(review.id);
    setFeedback(null);
    try {
      await markReviewHelpful(org.id, review);
      setHelpfulClickedIds((prev) => ({ ...prev, [review.id]: true }));
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to record helpful vote.',
      });
    } finally {
      setHelpfulBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      await deleteReviewFeedback(org.id, deleteTarget.id);
      setDeleteTarget(null);
      setFeedback({ tone: 'success', message: 'Review removed.' });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete this review.',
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

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Average Rating</p>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl font-bold text-slate-950 font-mono tabular-nums">
              {metrics.total > 0 ? metrics.avg.toFixed(1) : '—'}
            </span>
            <span className="text-xs font-mono text-slate-400">/ 5.0</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Reviews</p>
          <p className="text-2xl font-bold text-slate-950 font-mono tabular-nums mt-2">
            {metrics.total}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Open Suggestions</p>
          <p className="text-2xl font-bold text-slate-950 font-mono tabular-nums mt-2">
            {metrics.openCount}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Planned & Addressed</p>
          <p className="text-2xl font-bold text-teal-700 font-mono tabular-nums mt-2">
            {metrics.actionedCount}
          </p>
        </div>
      </div>

      {/* Filter Bar & CTA */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reviews or suggestions..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | ReviewCategory)}
            aria-label="Filter by category"
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">All Categories</option>
            {REVIEW_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {REVIEW_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCompose}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>Write Review & Suggestion</span>
        </button>
      </div>

      {/* Segmented Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg w-fit">
        {REVIEW_STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Reviews List */}
      {filtered.length === 0 ? (
        <EmptyState
          title={data.reviews.length === 0 ? 'No reviews or suggestions yet' : 'No matching feedback'}
          description={
            data.reviews.length === 0
              ? 'Collect structured ratings, workflow feedback, and feature suggestions from both your studio team and authorised clients.'
              : 'Try clearing the search query or switching category and status filters.'
          }
          actionLabel={data.reviews.length === 0 ? 'Write First Review' : undefined}
          onAction={data.reviews.length === 0 ? openCompose : undefined}
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((rev) => {
            const isAuthor = rev.authorUid === user.uid;
            const voted = Boolean(helpfulClickedIds[rev.id]);
            return (
              <article
                key={rev.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div
                        className="inline-flex items-center gap-0.5"
                        aria-label={`Rated ${rev.rating} out of 5 stars`}
                      >
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-4 h-4 ${
                              star <= rev.rating
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-600">
                        {rev.rating.toFixed(1)}
                      </span>
                      <h3 className="text-base font-semibold text-slate-950">{rev.title}</h3>
                    </div>

                    <p className="text-xs text-slate-500">
                      {rev.authorName} · {rev.authorRole === 'client' ? 'Client Portal' : 'Studio Team'} ·{' '}
                      {REVIEW_CATEGORY_LABELS[rev.category]} · {formatTimestamp(rev.createdAt, timezone)}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <StatusText status={rev.status} />
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {rev.suggestion}
                </p>

                {rev.responseNote && rev.responseNote.trim().length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-slate-800">Workspace Response</p>
                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                      {rev.responseNote}
                    </p>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={voted || helpfulBusyId === rev.id}
                    onClick={() => handleHelpful(rev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      voted
                        ? 'bg-teal-50 border-teal-200 text-teal-800'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">
                      Helpful ({rev.helpfulCount})
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openTriage(rev)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                      >
                        Triage & Respond
                      </button>
                    )}
                    {isAuthor && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rev)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Compose Review & Suggestion Modal */}
      <ModalDialog
        open={composeOpen}
        title="Write a Review & Suggestion"
        description={`Share feedback or improvement ideas for ${org.name}`}
        onClose={() => setComposeOpen(false)}
      >
        <form onSubmit={handleSubmitReview} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Overall Rating *
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className={`w-11 h-11 inline-flex items-center justify-center rounded-lg border transition-colors ${
                    star <= rating
                      ? 'bg-amber-50 border-amber-300 text-amber-500'
                      : 'bg-white border-slate-200 text-slate-300 hover:text-slate-400'
                  }`}
                >
                  <Star
                    className={`w-5 h-5 ${star <= rating ? 'fill-amber-400 text-amber-500' : ''}`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-medium text-slate-600">
                {rating}/5 · {RATING_LABELS[rating]}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Area / Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ReviewCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {REVIEW_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {REVIEW_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Summary Title *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Add milestone reminders 48h before due date"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Review & Detailed Suggestion *
            </label>
            <textarea
              rows={4}
              required
              maxLength={FIELD_LIMITS.NOTES_MAX}
              value={suggestion}
              onChange={(e) => setSuggestion(e.target.value)}
              placeholder="Share what worked well and what we should improve next..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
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

      {/* Admin Triage Modal */}
      <ModalDialog
        open={Boolean(triageTarget)}
        title="Triage Review & Post Response"
        description={triageTarget?.title}
        onClose={() => setTriageTarget(null)}
      >
        <form onSubmit={handleSaveTriage} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Suggestion Status *
            </label>
            <select
              value={triageStatus}
              onChange={(e) => setTriageStatus(e.target.value as ReviewStatus)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="open">Open</option>
              <option value="under_review">Under Review</option>
              <option value="planned">Planned</option>
              <option value="addressed">Addressed</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Official Response Note (Optional)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={triageNote}
              onChange={(e) => setTriageNote(e.target.value)}
              placeholder="Explain planned timeline or how this suggestion was resolved..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTriageTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-60"
            >
              {busy ? 'Saving...' : 'Save Triage Update'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Author Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Review"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Review"
        danger
        busy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
