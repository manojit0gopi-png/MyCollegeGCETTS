import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest, uploadFiles } from '../api/client';
import { COMPLAINT_PRIORITIES, COMPLAINT_STATUSES } from '../constants';
import type {
  AttachmentItem,
  Complaint,
  ComplaintHistoryEntry,
  ComplaintPriority,
  ComplaintStatus,
  Department,
  UserProfile,
} from '../types';
import {
  PriorityTag,
  StatusTag,
  formatDeadlineCountdown,
  formatRelativeDate,
} from './StatusBadge';

interface ComplaintDetailModalProps {
  complaintId: string | null;
  currentUser: UserProfile;
  departments?: Department[];
  workers?: UserProfile[];
  onClose: () => void;
  onUpdated: () => void;
}

export function ComplaintDetailModal({
  complaintId,
  currentUser,
  departments = [],
  workers = [],
  onClose,
  onUpdated,
}: ComplaintDetailModalProps) {
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [history, setHistory] = useState<ComplaintHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Reporter actions
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);

  // Worker actions
  const [workerStatus, setWorkerStatus] = useState<'In Progress' | 'Resolved'>('In Progress');
  const [workerRemarks, setWorkerRemarks] = useState('');
  const [completionPhotos, setCompletionPhotos] = useState<AttachmentItem[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Admin actions
  const [adminStatus, setAdminStatus] = useState<ComplaintStatus>('Submitted');
  const [adminPriority, setAdminPriority] = useState<ComplaintPriority>('Medium');
  const [adminDeptId, setAdminDeptId] = useState('');
  const [adminWorkerId, setAdminWorkerId] = useState('');
  const [adminRemarks, setAdminRemarks] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [adminDeadline, setAdminDeadline] = useState('');
  const [adminCompletionPhotos, setAdminCompletionPhotos] = useState<AttachmentItem[]>([]);

  // Restricted identity reveal
  const [vaultJustification, setVaultJustification] = useState('');
  const [revealedIdentity, setRevealedIdentity] = useState<{
    reporterCampusId: string;
    reporterName: string;
    reporterRole: string;
  } | null>(null);

  const loadDetail = async () => {
    if (!complaintId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        complaint: Complaint;
        history: ComplaintHistoryEntry[];
      }>(`/api/complaints/${complaintId}`);
      setComplaint(res.complaint);
      setHistory(res.history);

      setWorkerStatus(
        res.complaint.status === 'Resolved' ? 'Resolved' : 'In Progress'
      );
      setWorkerRemarks(res.complaint.workerRemarks || '');
      setAdminStatus(res.complaint.status);
      setAdminPriority(res.complaint.priority);
      setAdminDeptId(res.complaint.assignedDepartmentId || '');
      setAdminWorkerId(res.complaint.assignedWorkerId || '');
      setAdminRemarks(res.complaint.adminRemarks || '');
      setRejectionReason(res.complaint.rejectionReason || '');
      setAdminDeadline(res.complaint.deadlineAt.slice(0, 16));
      setRevealedIdentity(null);
      setShowReopenBox(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaint details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (complaintId) {
      loadDetail();
    }
  }, [complaintId]);

  if (!complaintId) return null;

  const handleConfirmResolution = async () => {
    if (!complaint) return;
    setBusy(true);
    setActionMsg(null);
    setError(null);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/confirm-resolution`, {
        method: 'POST',
      });
      setActionMsg('Resolution confirmed and complaint closed.');
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm resolution.');
    } finally {
      setBusy(false);
    }
  };

  const handleReopen = async () => {
    if (!complaint) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ reason: reopenReason }),
      });
      setActionMsg('Complaint reopened and escalated to administrators.');
      setReopenReason('');
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reopen complaint.');
    } finally {
      setBusy(false);
    }
  };

  const handleWorkerPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const res = await uploadFiles(files);
      setCompletionPhotos((prev) => [...prev, ...res.attachments]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleAdminPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const res = await uploadFiles(files);
      setAdminCompletionPhotos((prev) => [...prev, ...res.attachments]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleWorkerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setBusy(true);
    setError(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/worker-update`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: workerStatus,
          workerRemarks,
          completionPhotos,
        }),
      });
      setCompletionPhotos([]);
      setActionMsg(
        workerStatus === 'Resolved'
          ? 'Submitted resolution for administrator verification.'
          : 'Work progress updated.'
      );
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Worker update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setBusy(true);
    setError(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/admin-manage`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: adminStatus,
          priority: adminPriority,
          assignedDepartmentId: adminDeptId || null,
          assignedWorkerId: adminWorkerId || null,
          adminRemarks,
          rejectionReason: adminStatus === 'Rejected' ? rejectionReason : undefined,
          deadlineAt: adminDeadline ? new Date(adminDeadline).toISOString() : undefined,
          markAiReviewed: true,
          completionPhotos: adminCompletionPhotos,
        }),
      });
      setAdminCompletionPhotos([]);
      setActionMsg('Complaint updated and notifications sent.');
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminAIAnalyze = async () => {
    if (!complaint) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/complaints/${complaint.id}/ai-analyze`, {
        method: 'POST',
      });
      setActionMsg('Gemini AI triage completed.');
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevealIdentity = async () => {
    if (!complaint) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{
        restrictedIdentity: {
          reporterCampusId: string;
          reporterName: string;
          reporterRole: string;
        };
      }>(`/api/complaints/${complaint.id}/restricted-identity`, {
        method: 'POST',
        body: JSON.stringify({ justification: vaultJustification }),
      });
      setRevealedIdentity(res.restrictedIdentity);
      setVaultJustification('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Identity vault access denied.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-6">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="font-mono text-sm font-bold text-blue-700 tabular-nums">
              {complaintId}
            </span>
            {complaint && <StatusTag status={complaint.status} />}
            {complaint && (
              <PriorityTag
                priority={complaint.priority}
                isOverdue={complaint.isOverdue}
              />
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close complaint details"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {loading && (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading complaint record...
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {actionMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {actionMsg}
            </div>
          )}

          {complaint && !loading && (
            <>
              {/* Title & Metadata */}
              <div>
                <h2 className="text-xl font-bold text-slate-900 leading-snug">
                  {complaint.title}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-2">
                  <span>{complaint.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {complaint.buildingName} ({complaint.floor}, {complaint.room})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Reporter: {complaint.reporterPublicLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Logged {formatRelativeDate(complaint.createdAt)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-mono tabular-nums ${
                      complaint.isOverdue ? 'text-red-600 font-semibold' : ''
                    }`}
                  >
                    SLA: {formatDeadlineCountdown(complaint.deadlineAt, complaint.status)}
                  </span>
                </div>
                <p className="mt-4 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {complaint.description}
                </p>

                {complaint.rejectionReason && (
                  <div className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                    <strong>Rejection Reason:</strong> {complaint.rejectionReason}
                  </div>
                )}

                {complaint.adminRemarks && (
                  <div className="mt-3 p-3.5 rounded-lg bg-blue-50/70 border border-blue-200 text-xs text-blue-900">
                    <strong>Administrator Remarks:</strong> {complaint.adminRemarks}
                  </div>
                )}

                {complaint.workerRemarks && (
                  <div className="mt-3 p-3.5 rounded-lg bg-purple-50/70 border border-purple-200 text-xs text-purple-900">
                    <strong>Maintenance Worker Remarks:</strong> {complaint.workerRemarks}
                  </div>
                )}
              </div>

              {/* Evidence & Completion Photos */}
              {(complaint.attachments.length > 0 ||
                complaint.completionPhotos.length > 0 ||
                (complaint.isMine &&
                  !['Closed', 'Rejected'].includes(complaint.status)) ||
                currentUser.role === 'admin') && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-xs font-semibold text-slate-700">
                        Submitted Evidence ({complaint.attachments.length}/5)
                      </h3>
                      {(complaint.isMine || currentUser.role === 'admin') &&
                        !['Closed', 'Rejected'].includes(complaint.status) &&
                        complaint.attachments.length < 5 && (
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>Add Photo</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={async (e) => {
                                const files = Array.from(e.target.files || []);
                                if (files.length === 0) return;
                                setBusy(true);
                                setError(null);
                                try {
                                  const up = await uploadFiles(files);
                                  const next = [
                                    ...complaint.attachments,
                                    ...up.attachments,
                                  ].slice(0, 5);
                                  await apiRequest(
                                    `/api/complaints/${complaint.id}/attachments`,
                                    {
                                      method: 'PATCH',
                                      body: JSON.stringify({ attachments: next }),
                                    }
                                  );
                                  await loadDetail();
                                  onUpdated();
                                } catch (err) {
                                  setError(
                                    err instanceof Error ? err.message : 'Upload failed.'
                                  );
                                } finally {
                                  setBusy(false);
                                  e.target.value = '';
                                }
                              }}
                            />
                          </label>
                        )}
                    </div>

                    {complaint.attachments.length === 0 ? (
                      <div className="text-xs text-slate-400 py-3">
                        No evidence photos attached.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {complaint.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="relative group border border-slate-200 rounded-lg overflow-hidden bg-slate-50"
                          >
                            {att.kind === 'image' ? (
                              <a href={att.url} target="_blank" rel="noreferrer">
                                <img
                                  src={att.url}
                                  alt={att.originalName}
                                  className="w-full h-28 object-cover"
                                />
                              </a>
                            ) : (
                              <video
                                src={att.url}
                                controls
                                className="w-full h-28 bg-black"
                              />
                            )}
                            {(complaint.isMine || currentUser.role === 'admin') &&
                              !['Closed', 'Rejected'].includes(complaint.status) && (
                                <button
                                  type="button"
                                  aria-label={`Remove ${att.originalName}`}
                                  onClick={async () => {
                                    const next = complaint.attachments.filter(
                                      (x) => x.id !== att.id
                                    );
                                    await apiRequest(
                                      `/api/complaints/${complaint.id}/attachments`,
                                      {
                                        method: 'PATCH',
                                        body: JSON.stringify({ attachments: next }),
                                      }
                                    );
                                    await loadDetail();
                                    onUpdated();
                                  }}
                                  className="absolute top-1.5 right-1.5 p-1 rounded bg-white/90 text-slate-700 hover:text-red-600 shadow-xs"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {complaint.completionPhotos.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-emerald-800 mb-2">
                        Maintenance Completion Photos ({complaint.completionPhotos.length})
                      </h3>
                      <div className="grid grid-cols-2 gap-2">
                        {complaint.completionPhotos.map((att) => (
                          <div
                            key={att.id}
                            className="relative border border-emerald-200 rounded-lg overflow-hidden bg-emerald-50"
                          >
                            <a href={att.url} target="_blank" rel="noreferrer">
                              <img
                                src={att.url}
                                alt={att.originalName}
                                className="w-full h-28 object-cover"
                              />
                            </a>
                            {((currentUser.role === 'worker' &&
                              complaint.assignedWorkerId === currentUser.id) ||
                              currentUser.role === 'admin') && (
                              <button
                                type="button"
                                aria-label={`Remove ${att.originalName}`}
                                onClick={async () => {
                                  const next = complaint.completionPhotos.filter(
                                    (x) => x.id !== att.id
                                  );
                                  await apiRequest(
                                    `/api/complaints/${complaint.id}/attachments`,
                                    {
                                      method: 'PATCH',
                                      body: JSON.stringify({ completionPhotos: next }),
                                    }
                                  );
                                  await loadDetail();
                                  onUpdated();
                                }}
                                className="absolute top-1.5 right-1.5 p-1 rounded bg-white/90 text-slate-700 hover:text-red-600 shadow-xs"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Reporter Resolution Confirmation / Reopen */}
              {complaint.isMine &&
                ['Resolved', 'Closed'].includes(complaint.status) && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="text-xs font-semibold text-slate-900">
                      Reporter Verification
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {complaint.status === 'Resolved' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleConfirmResolution}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Confirm Issue Resolved & Close</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowReopenBox((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Request Reopen</span>
                      </button>
                    </div>

                    {showReopenBox && (
                      <div className="space-y-2 pt-2">
                        <textarea
                          rows={2}
                          value={reopenReason}
                          onChange={(e) => setReopenReason(e.target.value)}
                          placeholder="Explain why the problem persists..."
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                        <button
                          type="button"
                          disabled={busy || reopenReason.trim().length < 5}
                          onClick={handleReopen}
                          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50"
                        >
                          Submit Reopen Request
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {/* Maintenance Worker Action Panel */}
              {currentUser.role === 'worker' &&
                complaint.assignedWorkerId === currentUser.id && (
                  <form
                    onSubmit={handleWorkerSubmit}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <UserCheck className="w-4 h-4 text-blue-700" />
                      <span>Maintenance Worker Progress Update</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Work Status
                        </label>
                        <select
                          value={workerStatus}
                          onChange={(e) =>
                            setWorkerStatus(e.target.value as 'In Progress' | 'Resolved')
                          }
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="In Progress">In Progress</option>
                          <option value="Resolved">
                            Resolved (Submit for Admin Verification)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Upload Completion Photo
                        </label>
                        <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {uploadingPhoto
                              ? 'Uploading...'
                              : `Attach Photos (${completionPhotos.length} queued)`}
                          </span>
                          <input
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleWorkerPhotoUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Work Remarks
                      </label>
                      <textarea
                        rows={2}
                        value={workerRemarks}
                        onChange={(e) => setWorkerRemarks(e.target.value)}
                        placeholder="Describe parts replaced, diagnostic findings, or completion notes..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy || uploadingPhoto}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60"
                    >
                      Save Work Update
                    </button>
                  </form>
                )}

              {/* Administrator Management Panel */}
              {currentUser.role === 'admin' && (
                <div className="space-y-4 pt-2 border-t border-slate-200">
                  {/* AI Triage Box */}
                  <div className="p-4 rounded-xl bg-violet-50/70 border border-violet-200 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-violet-900">
                        <Sparkles className="w-4 h-4 text-violet-700" />
                        <span>Gemini AI Triage & Duplicate Assist</span>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleAdminAIAnalyze}
                        className="px-3 py-1 text-xs font-medium rounded-md bg-violet-700 text-white hover:bg-violet-800 disabled:opacity-50"
                      >
                        {complaint.aiAnalysis ? 'Re-run AI Analysis' : 'Run AI Triage'}
                      </button>
                    </div>
                    {complaint.aiAnalysis ? (
                      <div className="text-xs text-slate-700 space-y-1">
                        <div>
                          <strong>Recommendation:</strong> {complaint.aiAnalysis.suggestedCategory} ·{' '}
                          {complaint.aiAnalysis.suggestedPriority} priority ·{' '}
                          {complaint.aiAnalysis.suggestedDepartment}
                        </div>
                        <div>
                          <strong>Summary:</strong> {complaint.aiAnalysis.summary}
                        </div>
                        {complaint.aiAnalysis.safetyFlag && (
                          <div className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>
                              Safety Flag: {complaint.aiAnalysis.safetyNote || 'Requires human review; never auto-reject.'}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600">
                        Run Gemini AI analysis to generate an administrative summary, department recommendation, and duplicate scan.
                      </p>
                    )}
                  </div>

                  {/* Admin Assignment & Status Form */}
                  <form
                    onSubmit={handleAdminUpdate}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
                  >
                    <div className="text-sm font-semibold text-slate-900">
                      Administrative Assignment & Status Control
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Status
                        </label>
                        <select
                          value={adminStatus}
                          onChange={(e) => setAdminStatus(e.target.value as ComplaintStatus)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {COMPLAINT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Priority
                        </label>
                        <select
                          value={adminPriority}
                          onChange={(e) =>
                            setAdminPriority(e.target.value as ComplaintPriority)
                          }
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {COMPLAINT_PRIORITIES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Resolution Deadline
                        </label>
                        <input
                          type="datetime-local"
                          value={adminDeadline}
                          onChange={(e) => setAdminDeadline(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Assign Department
                        </label>
                        <select
                          value={adminDeptId}
                          onChange={(e) => setAdminDeptId(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="">Unassigned</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Assign Maintenance Worker
                        </label>
                        <select
                          value={adminWorkerId}
                          onChange={(e) => setAdminWorkerId(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="">Unassigned</option>
                          {workers.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.campusId}) · {w.departmentName || 'General'}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {adminStatus === 'Rejected' && (
                      <div>
                        <label className="block text-xs font-medium text-red-700 mb-1">
                          Mandatory Rejection Reason
                        </label>
                        <input
                          type="text"
                          required
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder="State clear reason for rejecting this complaint..."
                          className="w-full px-3 py-2 text-sm border border-red-300 rounded-lg bg-white"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Upload Fix / Completion Photo
                      </label>
                      <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingPhoto
                            ? 'Uploading...'
                            : `Attach Fix Photos (${adminCompletionPhotos.length} queued)`}
                        </span>
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleAdminPhotoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Administrator Remarks
                      </label>
                      <textarea
                        rows={2}
                        value={adminRemarks}
                        onChange={(e) => setAdminRemarks(e.target.value)}
                        placeholder="Describe repair actions taken, verification notes, or instructions..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy || uploadingPhoto}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60"
                    >
                      Save Administrative Changes
                    </button>
                  </form>

                  {/* Protected Reporter Identity Vault Access (Audit Logged) */}
                  {(complaint.isAnonymous || complaint.isSensitive) && (
                    <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                        <Lock className="w-4 h-4 text-amber-700" />
                        <span>Protected Reporter Identity Vault (Audit-Logged)</span>
                      </div>
                      {revealedIdentity ? (
                        <div className="text-xs text-slate-800 bg-white p-3 rounded-lg border border-amber-200">
                          <strong>Reporter:</strong> {revealedIdentity.reporterName} (
                          <span className="font-mono">{revealedIdentity.reporterCampusId}</span>) · Role:{' '}
                          {revealedIdentity.reporterRole}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={vaultJustification}
                            onChange={(e) => setVaultJustification(e.target.value)}
                            placeholder="Enter written safety investigation justification (8+ chars)..."
                            className="flex-1 min-w-[220px] px-3 py-1.5 text-xs border border-amber-300 rounded-lg bg-white"
                          />
                          <button
                            type="button"
                            disabled={busy || vaultJustification.trim().length < 8}
                            onClick={handleRevealIdentity}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-700 text-white hover:bg-amber-800 disabled:opacity-50"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Reveal Identity (Logged)</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Timeline / Complaint History */}
              <div className="pt-2 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  Progress Timeline & Audit History
                </h3>
                <div className="space-y-3">
                  {history.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 bg-white"
                    >
                      <Clock className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {entry.action}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {formatRelativeDate(entry.timestamp)}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          By {entry.actorName} ({entry.actorRole})
                        </div>
                        {entry.note && (
                          <div className="text-xs text-slate-700 mt-1 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                            {entry.note}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
