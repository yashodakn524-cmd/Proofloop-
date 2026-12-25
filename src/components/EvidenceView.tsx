import React, { useState } from 'react';
import { ExternalLink, FileText, Link2, Plus, Upload } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  submitDeliverable,
  uploadEvidenceFile,
  type WorkspaceSnapshot,
} from '../lib/dataService';
import { formatTimestamp } from '../lib/money';
import type { AppPage, EvidenceItem, Organisation } from '../types/proofloop';
import { AlertBanner, EmptyState, ModalDialog, StatusText } from './UiPrimitives';

interface EvidenceViewProps {
  org: Organisation;
  user: User;
  data: WorkspaceSnapshot;
  timezone: string;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function EvidenceView({
  org,
  user,
  data,
  timezone,
  onRefresh,
  onNavigate,
}: EvidenceViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [projectId, setProjectId] = useState(data.projects[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [evidenceItems, setEvidenceItems] = useState<EvidenceItem[]>([]);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  const openModal = () => {
    setProjectId(data.projects[0]?.id || '');
    setTitle('');
    setDescription('');
    setCompletionNotes('');
    setEvidenceItems([]);
    setLinkLabel('');
    setLinkUrl('');
    setModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const uploaded = await uploadEvidenceFile(org.id, file);
      setEvidenceItems((prev) => [...prev, uploaded].slice(0, 10));
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'File upload rejected.',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setFeedback({ tone: 'error', message: 'Evidence links must start with https:// or http://.' });
        return;
      }
      setEvidenceItems((prev) =>
        [
          ...prev,
          {
            name: (linkLabel.trim() || parsed.hostname).slice(0, 120),
            url: parsed.toString(),
            mimeType: 'text/uri-list',
            sizeBytes: 0,
            storageType: 'external_link' as const,
          },
        ].slice(0, 10),
      );
      setLinkLabel('');
      setLinkUrl('');
    } catch {
      setFeedback({ tone: 'error', message: 'Please enter a valid URL.' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const project = data.projects.find((p) => p.id === projectId);
    if (!project) {
      setFeedback({ tone: 'error', message: 'Please select a project.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await submitDeliverable(org, user, project, {
        title,
        description,
        completionNotes,
        evidenceItems,
      });
      setModalOpen(false);
      setFeedback({
        tone: 'success',
        message: `Delivery evidence "${title}" submitted for client approval.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not submit deliverable.',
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
          Attach validated files (PNG, JPG, WEBP, PDF, TXT, CSV, ZIP up to 4 MB) or staging URLs alongside completion
          notes. Every submission is timestamped and preserved for client review.
        </p>
        <button
          type="button"
          onClick={data.projects.length > 0 ? openModal : () => onNavigate('projects')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{data.projects.length > 0 ? 'Submit Deliverable' : 'Create Project First'}</span>
        </button>
      </div>

      {data.deliverables.length === 0 ? (
        <EmptyState
          title="No delivery evidence submitted"
          description="Submit completed milestones with attached files and completion notes so clients can review and approve your work."
          actionLabel={data.projects.length > 0 ? 'Submit First Deliverable' : 'Create Project'}
          onAction={data.projects.length > 0 ? openModal : () => onNavigate('projects')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {data.deliverables.map((del) => (
            <div key={del.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-950">{del.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {del.projectTitle} · Submitted {formatTimestamp(del.submittedAt, timezone)}
                  </p>
                </div>
                <StatusText status={del.status} />
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{del.description}</p>
              {del.completionNotes && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">Completion Notes: </span>
                  {del.completionNotes}
                </div>
              )}

              {del.evidenceItems.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-600">Attached Evidence</p>
                  <div className="space-y-2">
                    {del.evidenceItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-3 p-2.5 border border-slate-200 rounded-lg text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                          <span className="truncate font-medium text-slate-800">{item.name}</span>
                          {item.sizeBytes > 0 && (
                            <span className="text-slate-400 font-mono shrink-0">
                              {(item.sizeBytes / 1024).toFixed(0)} KB
                            </span>
                          )}
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-teal-700 hover:underline shrink-0"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {del.reviewNote && (
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Client Review ({del.reviewedBy}): </span>
                  {del.reviewNote}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        title="Submit Delivery Evidence"
        description="Files are verified by signature and stored under strict organisation isolation."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Project *</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.clientName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Deliverable Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Phase 2 — Responsive Checkout Implementation"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Delivery Description *</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Completion Notes</label>
            <textarea
              rows={2}
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {/* Secure Upload */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Evidence Files & Links</span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload File (max 4 MB)'}</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv,.zip"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Label (e.g. Staging Build)"
                className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              />
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="sm:col-span-6 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {evidenceItems.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {evidenceItems.map((it, i) => (
                  <li key={i} className="flex items-center justify-between text-xs text-slate-700 bg-white px-2.5 py-1.5 border border-slate-200 rounded">
                    <span className="truncate">{it.name}</span>
                    <button
                      type="button"
                      onClick={() => setEvidenceItems((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-red-600 hover:underline ml-2"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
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
              disabled={busy || uploading}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-60"
            >
              {busy ? 'Submitting...' : 'Submit for Approval'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
