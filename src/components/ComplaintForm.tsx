import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileVideo,
  Image as ImageIcon,
  Info,
  Loader2,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, reportIssueWithoutMap, uploadFiles } from '../api/client';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  SENSITIVE_CATEGORIES,
} from '../constants';
import type {
  AIAnalysis,
  AttachmentItem,
  CampusLocation,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  QRCodeRecord,
} from '../types';
import type { MapLocationItem } from './CampusMap';
import { QRScannerModal } from './QRScannerModal';

interface ComplaintFormProps {
  locations: MapLocationItem[];
  qrCodes: QRCodeRecord[];
  initialLocationId?: string | null;
  onSubmitted: (complaint: Complaint) => void;
  onTrackComplaint?: (complaintId: string) => void;
}

export function ComplaintForm({
  locations,
  qrCodes,
  initialLocationId,
  onSubmitted,
  onTrackComplaint,
}: ComplaintFormProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('Electrical');
  const [priority, setPriority] = useState<ComplaintPriority>('Medium');

  const [buildingName, setBuildingName] = useState('');
  const [floor, setFloor] = useState('');
  const [room, setRoom] = useState('');
  const [locationId, setLocationId] = useState<string | null>(null);

  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isConfidential, setIsConfidential] = useState(false);

  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysis | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdComplaint, setCreatedComplaint] = useState<Complaint | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const buildings = useMemo(() => {
    const set = new Set(locations.map((l) => l.buildingName));
    return Array.from(set);
  }, [locations]);

  const floorsForBuilding = useMemo(() => {
    const set = new Set(
      locations
        .filter((l) => !buildingName || l.buildingName === buildingName)
        .map((l) => l.floor)
    );
    return Array.from(set);
  }, [locations, buildingName]);

  const roomsForSelection = useMemo(() => {
    return locations.filter(
      (l) =>
        (!buildingName || l.buildingName === buildingName) &&
        (!floor || l.floor === floor)
    );
  }, [locations, buildingName, floor]);

  const applyLocation = (loc: CampusLocation) => {
    setBuildingName(loc.buildingName);
    setFloor(loc.floor);
    setRoom(loc.roomCode);
    setLocationId(loc.id);
  };

  useEffect(() => {
    if (initialLocationId) {
      const match = locations.find((l) => l.id === initialLocationId);
      if (match) applyLocation(match);
    }
  }, [initialLocationId, locations]);

  const isSensitiveCat = SENSITIVE_CATEGORIES.includes(category);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    setUploadError(null);

    if (attachments.length + fileList.length > 5) {
      setUploadError('Maximum of 5 evidence files allowed per complaint.');
      return;
    }

    for (const f of fileList) {
      const isImg = ['image/jpeg', 'image/png', 'image/webp'].includes(f.type);
      const isVid = ['video/mp4', 'video/webm'].includes(f.type);
      if (!isImg && !isVid) {
        setUploadError(`"${f.name}" is unsupported. Use JPEG, PNG, WebP, MP4, or WebM.`);
        return;
      }
      if (isImg && f.size > 5 * 1024 * 1024) {
        setUploadError(`Image "${f.name}" exceeds the 5MB limit.`);
        return;
      }
      if (isVid && f.size > 20 * 1024 * 1024) {
        setUploadError(`Video "${f.name}" exceeds the 20MB limit.`);
        return;
      }
    }

    setUploading(true);
    try {
      const res = await uploadFiles(fileList);
      setAttachments((prev) => [...prev, ...res.attachments].slice(0, 5));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRunAI = async () => {
    if (title.trim().length < 5 || description.trim().length < 15) {
      setAiError('Enter a clear title (5+ chars) and description (15+ chars) before running AI Triage.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiRequest<{ analysis: AIAnalysis }>(
        '/api/ai/analyze-complaint',
        {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            buildingName: buildingName || 'Campus',
            floor: floor || 'Ground Floor',
            room: room || 'General Area',
            category,
          }),
        }
      );
      setAiAnalysis(res.analysis);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI analysis failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (title.trim().length < 5) {
      setSubmitError('Complaint title must be at least 5 characters.');
      return;
    }
    if (description.trim().length < 15) {
      setSubmitError('Please describe the issue in at least 15 characters.');
      return;
    }
    if (!buildingName.trim()) {
      setSubmitError('Please specify a Building or Campus Location.');
      return;
    }

    setSubmitting(true);
    try {
      const result = locationId
        ? await apiRequest<{ complaint: Complaint }>('/api/complaints', {
            method: 'POST',
            body: JSON.stringify({
              title: title.trim(),
              description: description.trim(),
              category,
              priority,
              buildingName: buildingName.trim(),
              floor: floor.trim() || 'General',
              room: room.trim() || buildingName.trim(),
              locationId,
              isAnonymous,
              isConfidential: isConfidential || isSensitiveCat,
              attachments,
              aiAnalysis,
            }),
          })
        : await reportIssueWithoutMap({
            title: title.trim(),
            description: description.trim(),
            category,
            priority,
            location: buildingName.trim(),
            buildingName: buildingName.trim(),
            floor: floor.trim() || 'General',
            room: room.trim() || buildingName.trim(),
            isAnonymous,
            isConfidential: isConfidential || isSensitiveCat,
            attachments,
            aiAnalysis,
          });
      setCreatedComplaint(result.complaint);
      onSubmitted(result.complaint);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCreatedComplaint(null);
    setTitle('');
    setDescription('');
    setCategory('Electrical');
    setPriority('Medium');
    setAttachments([]);
    setAiAnalysis(null);
    setAiError(null);
    setSubmitError(null);
  };

  if (createdComplaint) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-2xl mx-auto">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold text-slate-900">
              Complaint Logged Successfully
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Your issue has been recorded, assigned an SLA deadline, and routed to Campus Administration.
            </p>

            <div className="mt-5 p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  Assigned Complaint ID
                </div>
                <div className="text-2xl font-mono font-bold text-blue-700 tabular-nums mt-0.5">
                  {createdComplaint.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(createdComplaint.id);
                  setCopiedId(true);
                  setTimeout(() => setCopiedId(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedId ? 'Copied' : 'Copy ID'}</span>
              </button>
            </div>

            <div className="mt-4 text-xs text-slate-600 space-y-1">
              <div>
                <span className="font-medium text-slate-800">Location:</span>{' '}
                {createdComplaint.buildingName} · {createdComplaint.floor} ·{' '}
                {createdComplaint.room}
              </div>
              <div>
                <span className="font-medium text-slate-800">Category & Priority:</span>{' '}
                {createdComplaint.category} · {createdComplaint.priority}
              </div>
              <div>
                <span className="font-medium text-slate-800">Privacy Mode:</span>{' '}
                {createdComplaint.isAnonymous
                  ? 'Anonymous (Identity stored in protected vault; hidden from public/general views)'
                  : createdComplaint.isConfidential
                  ? 'Confidential (Restricted visibility)'
                  : 'Standard Campus Report'}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              {onTrackComplaint && (
                <button
                  type="button"
                  onClick={() => onTrackComplaint(createdComplaint.id)}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
                >
                  Track This Complaint
                </button>
              )}
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Submit Another Issue
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header + QR Quick Scan */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Report a Campus Problem</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Provide accurate location details and visual evidence so maintenance teams can resolve it promptly.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
        >
          <QrCode className="w-4 h-4" />
          <span>Scan Room QR Code</span>
        </button>
      </div>

      {submitError && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Core Details + AI Assistant */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Complaint Title <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Flickering overhead lights and broken ceiling fan in Room 204"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-sm font-medium text-slate-800">
                Detailed Description <span className="text-red-600">*</span>
              </label>
              <button
                type="button"
                onClick={handleRunAI}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100 disabled:opacity-60 transition-colors"
              >
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>AI Triage & Duplicate Check</span>
              </button>
            </div>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened, when it started, any safety risks, and exact fixture/equipment affected..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          {aiError && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              {aiError}
            </div>
          )}

          {aiAnalysis && (
            <div className="p-4 rounded-xl bg-violet-50/70 border border-violet-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-violet-900">
                  <Sparkles className="w-4 h-4 text-violet-700" />
                  <span>Gemini AI Triage Suggestions (Subject to Admin Review)</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCategory(aiAnalysis.suggestedCategory);
                    setPriority(aiAnalysis.suggestedPriority);
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded-md bg-violet-700 text-white hover:bg-violet-800"
                >
                  Apply Suggested Category & Priority
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 bg-white rounded-lg border border-violet-100">
                  <div className="text-slate-500">Suggested Category</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {aiAnalysis.suggestedCategory}
                  </div>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-violet-100">
                  <div className="text-slate-500">Suggested Priority</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {aiAnalysis.suggestedPriority}
                  </div>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-violet-100">
                  <div className="text-slate-500">Recommended Department</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {aiAnalysis.suggestedDepartment}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-700">
                <span className="font-semibold">Summary:</span> {aiAnalysis.summary}
              </p>
              {aiAnalysis.potentialDuplicates.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                  <div className="font-semibold">
                    Potential Existing Duplicate Reports Found:
                  </div>
                  {aiAnalysis.potentialDuplicates.map((dup) => (
                    <div key={dup.complaintId} className="flex flex-wrap gap-1.5">
                      <span className="font-mono font-semibold">{dup.complaintId}</span>
                      <span>· {dup.title}</span>
                      <span className="text-amber-700">({dup.reason})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Complaint Category <span className="text-red-600">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Priority Level <span className="text-red-600">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {COMPLAINT_PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                      priority === p
                        ? p === 'High'
                          ? 'bg-red-600 text-white border-red-700'
                          : p === 'Medium'
                          ? 'bg-amber-600 text-white border-amber-700'
                          : 'bg-blue-700 text-white border-blue-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Location Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Location Details <span className="text-red-600">*</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Select or enter the campus building, floor, and room or spot—or scan a room QR code.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Building / Campus Area <span className="text-red-600">*</span>
            </label>
            <input
              list="campus-buildings-list"
              required
              value={buildingName}
              onChange={(e) => {
                setBuildingName(e.target.value);
                setLocationId(null);
              }}
              placeholder="e.g., Main Block or Sports Ground"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
            <datalist id="campus-buildings-list">
              {buildings.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Floor (Optional)
            </label>
            <input
              list="campus-floors-list"
              value={floor}
              onChange={(e) => {
                setFloor(e.target.value);
                setLocationId(null);
              }}
              placeholder="e.g., Floor 2"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
            <datalist id="campus-floors-list">
              {floorsForBuilding.map((f) => (
                <option key={f} value={f} />
              ))}
              <option value="Ground Floor" />
              <option value="Floor 1" />
              <option value="Floor 2" />
              <option value="Floor 3" />
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Room or Spot (Optional)
            </label>
            <input
              list="campus-rooms-list"
              value={room}
              onChange={(e) => {
                const val = e.target.value;
                setRoom(val);
                const exact = roomsForSelection.find((r) => r.roomCode === val);
                setLocationId(exact ? exact.id : null);
              }}
              placeholder="e.g., Room 204 / West Wing"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
            <datalist id="campus-rooms-list">
              {roomsForSelection.map((r) => (
                <option key={r.id} value={r.roomCode} />
              ))}
            </datalist>
          </div>
        </div>

        {locationId && (
          <div className="flex items-center gap-2 text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>
              Linked to campus location record: <strong className="font-mono">{locationId}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Evidence Upload (Images & Videos) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Photo & Video Evidence (Optional)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Attach up to 5 files. JPEG, PNG, WebP images up to 5MB each; MP4 or WebM videos up to 20MB.
          </p>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 p-6 border border-dashed border-slate-300 rounded-xl bg-slate-50/70 hover:bg-slate-100/70 cursor-pointer transition-colors">
          {uploading ? (
            <Loader2 className="w-6 h-6 text-blue-700 animate-spin" />
          ) : (
            <Upload className="w-6 h-6 text-slate-500" />
          )}
          <span className="text-sm font-medium text-slate-700">
            {uploading ? 'Uploading files...' : 'Click to upload photos or video clips'}
          </span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            onChange={handleFileChange}
            disabled={uploading}
            className="hidden"
          />
        </label>

        {uploadError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {uploadError}
          </div>
        )}

        {attachments.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {att.kind === 'image' ? (
                    <ImageIcon className="w-4 h-4 text-blue-700 shrink-0" />
                  ) : (
                    <FileVideo className="w-4 h-4 text-purple-700 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-800 truncate">
                      {att.originalName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {(att.size / 1024).toFixed(0)} KB
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((prev) => prev.filter((x) => x.id !== att.id))
                  }
                  aria-label={`Remove ${att.originalName}`}
                  className="p-1.5 text-slate-500 hover:text-red-600 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Privacy: Anonymous vs Confidential Reporting */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Privacy & Reporting Controls
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Choose how your identity is protected. Available for all complaint categories.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="mt-1 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <div className="text-xs">
              <div className="font-semibold text-slate-900">
                Anonymous Public Display
              </div>
              <p className="text-slate-600 mt-1 leading-relaxed">
                Hides your name and Campus ID from general dashboards, maintenance workers, and ordinary administrative queues.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={isConfidential || isSensitiveCat}
              disabled={isSensitiveCat}
              onChange={(e) => setIsConfidential(e.target.checked)}
              className="mt-1 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <div className="text-xs">
              <div className="font-semibold text-slate-900">
                Confidential Restricted Access {isSensitiveCat && '(Auto-Enabled)'}
              </div>
              <p className="text-slate-600 mt-1 leading-relaxed">
                Restricts report visibility to authorized senior administrators only. Automatically enforced for Ragging, Harassment, and Safety reports.
              </p>
            </div>
          </label>
        </div>

        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
          <Info className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
          <p className="leading-relaxed">
            <strong>Transparency Notice (Anonymous vs. Confidential):</strong> Because MyCollegeGCETTS requires authenticated login to prevent abuse and send you status notifications, your internal account link is retained inside an isolated, audit-logged reporter vault—so this system provides <strong>protected confidentiality</strong> rather than absolute cryptographic anonymity. Administrators must record a written audit justification to view vault records during critical safety investigations.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={submitting || uploading}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{submitting ? 'Submitting Complaint...' : 'Submit Complaint'}</span>
        </button>
      </div>

      <QRScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onLocationScanned={(loc) => applyLocation(loc)}
        availableQRCodes={qrCodes}
      />
    </form>
  );
}
