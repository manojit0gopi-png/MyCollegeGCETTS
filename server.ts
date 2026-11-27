import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  LOCATION_TYPES,
  SENSITIVE_CATEGORIES,
} from './src/constants';
import type {
  AnalyticsSummary,
  AttachmentItem,
  CampusLocation,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  NotificationItem,
  UserRole,
} from './src/types';
import {
  DEFAULT_CAMPUS_IMAGES,
  getDb,
  nextComplaintId,
  sanitizeUser,
  saveDb,
  UPLOADS_DIR,
} from './server/db';
import {
  type AuthenticatedRequest,
  requireAuth,
  requireRole,
  signAuthToken,
} from './server/auth';
import { analyzeComplaintWithGemini } from './server/ai';
import {
  pushComplaintUpdateEvent,
  pushNotificationEvent,
  registerSSEClient,
} from './server/events';
import { runEscalationCheck, startEscalationScheduler } from './server/escalation';

const PORT = Number(process.env.PORT || 3000);

const app = express();
app.use(express.json({ limit: '2mb' }));

// Ensure uploads directory exists and serve uploaded files
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
app.use('/uploads', express.static(UPLOADS_DIR));

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.bin';
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    cb(null, `${Date.now()}-${safeBase}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20MB max ceiling; images strictly enforced <= 5MB below
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (
      ALLOWED_IMAGE_TYPES.has(file.mimetype) ||
      ALLOWED_VIDEO_TYPES.has(file.mimetype)
    ) {
      cb(null, true);
    } else {
      cb(
        new Error(
          'Unsupported file type. Allowed: JPEG, PNG, WebP images (<=5MB) and MP4, WebM videos (<=20MB).'
        )
      );
    }
  },
});

function createNotification(
  userId: string,
  complaintId: string,
  title: string,
  message: string,
  type: NotificationItem['type']
) {
  const db = getDb();
  const notif: NotificationItem = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId,
    complaintId,
    title,
    message,
    type,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notif);
  pushNotificationEvent(notif);
}

function projectComplaintForUser(
  complaint: Complaint,
  user: { id: string; role: UserRole },
  vaultMap: Map<string, { reporterUserId: string }>
): Complaint {
  const vaultEntry = vaultMap.get(complaint.id);
  const isMine = vaultEntry?.reporterUserId === user.id;

  // Strip any accidental identity fields if anonymous/confidential
  const projected: Complaint = {
    ...complaint,
    isMine,
    restrictedIdentity: null,
  };

  if (complaint.isAnonymous || complaint.isConfidential) {
    projected.reporterPublicLabel = isMine
      ? 'Anonymous Reporter (Your Submission)'
      : 'Anonymous Reporter (Protected)';
    delete projected.reporterRoleHint;
  }

  return projected;
}

function computeAnalytics(): AnalyticsSummary {
  const db = getDb();
  const complaints = db.complaints;
  const total = complaints.length;
  const newCount = complaints.filter((c) => c.status === 'Submitted').length;
  const pendingCount = complaints.filter((c) =>
    ['Submitted', 'Under Review', 'Assigned', 'Reopened'].includes(c.status)
  ).length;
  const inProgressCount = complaints.filter((c) => c.status === 'In Progress').length;
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;
  const closedCount = complaints.filter((c) => c.status === 'Closed').length;
  const overdueCount = complaints.filter((c) => c.isOverdue).length;
  const rejectedCount = complaints.filter((c) => c.status === 'Rejected').length;

  const resolvedWithTime = complaints.filter((c) => c.resolvedAt);
  const avgResolutionHours =
    resolvedWithTime.length > 0
      ? Number(
          (
            resolvedWithTime.reduce((sum, c) => {
              const diff =
                new Date(c.resolvedAt!).getTime() - new Date(c.createdAt).getTime();
              return sum + Math.max(0.5, diff / 3600_000);
            }, 0) / resolvedWithTime.length
          ).toFixed(1)
        )
      : 0;

  const byCategoryMap = new Map<string, number>();
  for (const cat of COMPLAINT_CATEGORIES) byCategoryMap.set(cat, 0);
  for (const c of complaints) {
    byCategoryMap.set(c.category, (byCategoryMap.get(c.category) || 0) + 1);
  }
  const byCategory = Array.from(byCategoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const byBuildingMap = new Map<string, { count: number; overdue: number }>();
  for (const c of complaints) {
    const cur = byBuildingMap.get(c.buildingName) || { count: 0, overdue: 0 };
    cur.count += 1;
    if (c.isOverdue) cur.overdue += 1;
    byBuildingMap.set(c.buildingName, cur);
  }
  const byBuilding = Array.from(byBuildingMap.entries())
    .map(([building, stats]) => ({ building, ...stats }))
    .sort((a, b) => b.count - a.count);

  const monthMap = new Map<string, { submitted: number; resolved: number }>();
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
    monthMap.set(key, { submitted: 0, resolved: 0 });
  }
  for (const c of complaints) {
    const createdKey = new Date(c.createdAt).toLocaleString('en-US', {
      month: 'short',
      year: '2-digit',
    });
    if (monthMap.has(createdKey)) {
      monthMap.get(createdKey)!.submitted += 1;
    }
    if (c.resolvedAt) {
      const resKey = new Date(c.resolvedAt).toLocaleString('en-US', {
        month: 'short',
        year: '2-digit',
      });
      if (monthMap.has(resKey)) {
        monthMap.get(resKey)!.resolved += 1;
      }
    }
  }
  const monthlyTrends = Array.from(monthMap.entries()).map(([month, v]) => ({
    month,
    ...v,
  }));

  const departmentPerformance = db.departments.map((dept) => {
    const deptComplaints = complaints.filter(
      (c) => c.assignedDepartmentId === dept.id
    );
    const resolved = deptComplaints.filter(
      (c) => c.status === 'Resolved' || c.status === 'Closed'
    );
    const avgHours =
      resolved.length > 0
        ? Number(
            (
              resolved.reduce((acc, c) => {
                const end = c.resolvedAt || c.updatedAt;
                return (
                  acc +
                  Math.max(
                    0.5,
                    (new Date(end).getTime() - new Date(c.createdAt).getTime()) /
                      3600_000
                  )
                );
              }, 0) / resolved.length
            ).toFixed(1)
          )
        : 0;
    return {
      department: dept.name,
      total: deptComplaints.length,
      resolved: resolved.length,
      avgHours,
    };
  });

  const locMap = new Map<string, { location: string; building: string; count: number }>();
  for (const c of complaints) {
    const key = `${c.buildingName} — ${c.room}`;
    const existing = locMap.get(key) || {
      location: `${c.floor}, ${c.room}`,
      building: c.buildingName,
      count: 0,
    };
    existing.count += 1;
    locMap.set(key, existing);
  }
  const topLocations = Array.from(locMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    total,
    newCount,
    pendingCount,
    inProgressCount,
    resolvedCount,
    closedCount,
    overdueCount,
    rejectedCount,
    avgResolutionHours,
    byCategory,
    byBuilding,
    monthlyTrends,
    departmentPerformance,
    topLocations,
  };
}

// ---------- Health & Mode Info ----------
app.get('/api/health', (_req, res) => {
  const geminiKey = process.env.GEMINI_API_KEY;
  res.json({
    ok: true,
    backendMode: 'local-express-dev-mode',
    firebaseConfigured: false,
    geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
    timestamp: new Date().toISOString(),
  });
});

// ---------- Authentication ----------
app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body || {};
  if (!identifier || !password) {
    res.status(400).json({ error: 'Campus ID/Email and password are required.' });
    return;
  }

  const normalized = String(identifier).trim().toLowerCase();
  const db = getDb();
  const user = db.users.find(
    (u) =>
      u.campusId.toLowerCase() === normalized || u.email.toLowerCase() === normalized
  );

  if (!user || !bcrypt.compareSync(String(password), user.passwordHash)) {
    res.status(401).json({ error: 'Invalid Campus ID/Email or password.' });
    return;
  }

  if (!user.active) {
    res.status(403).json({
      error: 'This account has been deactivated by Campus Administration.',
    });
    return;
  }

  const profile = sanitizeUser(user);
  const token = signAuthToken(profile);
  res.json({ token, user: profile });
});

app.post('/api/auth/register', (req, res) => {
  const {
    campusId,
    email,
    name,
    password,
    role,
    departmentId,
    departmentName,
    phone,
  } = req.body || {};
  if (!email || !name || !password) {
    res.status(400).json({
      error: 'Email, full name, and password are required.',
    });
    return;
  }
  if (String(password).length < 8) {
    res.status(400).json({
      error: 'Password must be at least 8 characters long.',
    });
    return;
  }

  const validRoles: UserRole[] = ['student', 'teacher', 'staff', 'worker', 'admin'];
  const targetRole: UserRole = role ? String(role).trim().toLowerCase() as UserRole : 'student';
  if (!validRoles.includes(targetRole)) {
    res.status(400).json({
      error: 'Invalid role selected. Allowed roles: student, teacher, staff, worker, admin.',
    });
    return;
  }

  const db = getDb();
  const rolePrefixes: Record<UserRole, string> = {
    student: `STU-${new Date().getFullYear()}`,
    teacher: 'FAC',
    staff: 'STF',
    worker: 'WRK',
    admin: 'ADM',
  };
  let normId = campusId ? String(campusId).trim().toUpperCase() : '';
  if (!normId) {
    const prefix = rolePrefixes[targetRole];
    let seq = db.users.filter((u) => u.role === targetRole).length + 101;
    do {
      normId = `${prefix}-${String(seq).padStart(3, '0')}`;
      seq += 1;
    } while (db.users.some((u) => u.campusId.toUpperCase() === normId));
  }
  const normEmail = String(email).trim().toLowerCase();

  if (
    db.users.some(
      (u) =>
        u.campusId.toUpperCase() === normId || u.email.toLowerCase() === normEmail
    )
  ) {
    res.status(409).json({
      error: 'An account with this Campus ID or Email already exists.',
    });
    return;
  }

  const dept = departmentId
    ? db.departments.find((d) => d.id === String(departmentId))
    : null;

  const defaultDeptByRole: Record<UserRole, string> = {
    student: 'General Studies',
    teacher: 'Academic Faculty',
    staff: 'Campus Operations',
    worker: 'General Maintenance',
    admin: 'Campus Administration',
  };

  const newUser = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    campusId: normId,
    email: normEmail,
    name: String(name).trim().slice(0, 80),
    passwordHash: bcrypt.hashSync(String(password), 10),
    role: targetRole,
    departmentId: dept?.id || null,
    departmentName:
      dept?.name ||
      (departmentName
        ? String(departmentName).trim().slice(0, 80)
        : defaultDeptByRole[targetRole]),
    phone: phone ? String(phone).trim().slice(0, 30) : undefined,
    active: true,
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId: newUser.id,
    actorName: newUser.name,
    actorRole: newUser.role,
    action: 'REGISTER_ACCOUNT',
    targetType: 'user',
    targetId: newUser.id,
    details: `Registered ${newUser.role} account ${newUser.campusId} (${newUser.name})`,
    timestamp: new Date().toISOString(),
  });
  saveDb(db);

  const profile = sanitizeUser(newUser);
  const token = signAuthToken(profile);
  res.status(201).json({ token, user: profile });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { campusId, email, newPassword } = req.body || {};
  if (!campusId || !email || !newPassword) {
    res.status(400).json({
      error: 'Campus ID, registered email, and new password are required.',
    });
    return;
  }
  if (String(newPassword).length < 8) {
    res.status(400).json({
      error: 'New password must be at least 8 characters.',
    });
    return;
  }

  const db = getDb();
  const user = db.users.find(
    (u) =>
      u.campusId.toLowerCase() === String(campusId).trim().toLowerCase() &&
      u.email.toLowerCase() === String(email).trim().toLowerCase()
  );
  if (!user) {
    res.status(404).json({
      error: 'No matching account found for that Campus ID and Email combination.',
    });
    return;
  }

  user.passwordHash = bcrypt.hashSync(String(newPassword), 10);
  saveDb(db);
  res.json({ message: 'Password has been reset successfully. You may now sign in.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// ---------- Public / Directory Endpoints ----------
app.get('/api/locations', (_req, res) => {
  const db = getDb();
  const activeCounts = new Map<string, number>();
  for (const c of db.complaints) {
    if (c.locationId && !['Closed', 'Rejected', 'Resolved'].includes(c.status)) {
      activeCounts.set(c.locationId, (activeCounts.get(c.locationId) || 0) + 1);
    }
  }
  res.json({
    locations: db.locations.map((loc) => ({
      ...loc,
      activeIssueCount: activeCounts.get(loc.id) || 0,
    })),
    departments: db.departments,
    qrCodes: db.qrCodes,
  });
});

// ---------- File Uploads ----------
app.post('/api/uploads', requireAuth, (req: AuthenticatedRequest, res) => {
  upload.array('files', 5)(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'File upload failed.' });
      return;
    }

    const uploadedFiles = (req.files as Express.Multer.File[]) || [];
    if (uploadedFiles.length === 0) {
      res.status(400).json({ error: 'No valid files uploaded.' });
      return;
    }

    const accepted: AttachmentItem[] = [];
    for (const file of uploadedFiles) {
      const isImage = ALLOWED_IMAGE_TYPES.has(file.mimetype);
      if (isImage && file.size > 5 * 1024 * 1024) {
        fs.unlinkSync(file.path);
        res.status(400).json({
          error: `Image "${file.originalname}" exceeds the 5MB per-image limit.`,
        });
        return;
      }

      accepted.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url: `/uploads/${file.filename}`,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        kind: isImage ? 'image' : 'video',
        uploadedAt: new Date().toISOString(),
      });
    }

    res.status(201).json({ attachments: accepted });
  });
});

// ---------- AI Complaint Triage ----------
app.post('/api/ai/analyze-complaint', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { title, description, buildingName, floor, room, category } = req.body || {};
    if (!title || !description) {
      res.status(400).json({ error: 'Title and description are required for AI analysis.' });
      return;
    }

    const db = getDb();
    const analysis = await analyzeComplaintWithGemini({
      title: String(title).slice(0, 200),
      description: String(description).slice(0, 2000),
      buildingName: String(buildingName || 'Campus'),
      floor: String(floor || 'Ground Floor'),
      room: String(room || 'General Area'),
      currentCategory: category ? String(category) : undefined,
      departments: db.departments,
      activePublicComplaints: db.complaints,
    });

    res.json({ analysis });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Gemini AI analysis failed.';
    res.status(502).json({ error: message });
  }
});

app.post(
  '/api/complaints/:id/ai-analyze',
  requireAuth,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const complaint = db.complaints.find((c) => c.id === req.params.id);
      if (!complaint) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }

      const analysis = await analyzeComplaintWithGemini({
        title: complaint.title,
        description: complaint.description,
        buildingName: complaint.buildingName,
        floor: complaint.floor,
        room: complaint.room,
        currentCategory: complaint.category,
        departments: db.departments,
        activePublicComplaints: db.complaints.filter((c) => c.id !== complaint.id),
      });

      complaint.aiAnalysis = analysis;
      complaint.updatedAt = new Date().toISOString();
      saveDb(db);
      res.json({ analysis });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gemini AI analysis failed.';
      res.status(502).json({ error: message });
    }
  }
);

// ---------- Complaints & Map-Free Issues CRUD & Workflow ----------
function listVisibleComplaintsForUser(user: { id: string; role: UserRole }) {
  const db = getDb();
  const vaultMap = new Map(
    db.sensitiveReporterVault.map((v) => [v.complaintId, v])
  );

  let visible: Complaint[] = [];
  if (user.role === 'admin') {
    visible = db.complaints;
  } else if (user.role === 'worker') {
    visible = db.complaints.filter(
      (c) =>
        vaultMap.get(c.id)?.reporterUserId === user.id ||
        c.assignedWorkerId === user.id
    );
  } else if (user.role === 'teacher') {
    visible = db.complaints.filter((c) => {
      const isMine = vaultMap.get(c.id)?.reporterUserId === user.id;
      const isPermittedPublic = !c.isSensitive && !c.isConfidential;
      return isMine || isPermittedPublic;
    });
  } else {
    // student & staff: only their own complaints
    visible = db.complaints.filter(
      (c) => vaultMap.get(c.id)?.reporterUserId === user.id
    );
  }

  return visible
    .map((c) => projectComplaintForUser(c, user, vaultMap))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function getComplaintDetailForUser(
  complaintId: string,
  user: { id: string; role: UserRole }
) {
  const db = getDb();
  const complaint = db.complaints.find((c) => c.id === complaintId);
  if (!complaint) {
    return { status: 404 as const, error: 'Complaint not found.' };
  }

  const vaultEntry = db.sensitiveReporterVault.find(
    (v) => v.complaintId === complaint.id
  );
  const isMine = vaultEntry?.reporterUserId === user.id;
  const isAssignedWorker =
    user.role === 'worker' && complaint.assignedWorkerId === user.id;
  const isPermittedTeacher =
    user.role === 'teacher' && !complaint.isSensitive && !complaint.isConfidential;

  if (user.role !== 'admin' && !isMine && !isAssignedWorker && !isPermittedTeacher) {
    return { status: 403 as const, error: 'You do not have permission to view this complaint.' };
  }

  const vaultMap = new Map(
    db.sensitiveReporterVault.map((v) => [v.complaintId, v])
  );
  const projected = projectComplaintForUser(complaint, user, vaultMap);
  const history = db.complaintHistory
    .filter((h) => h.complaintId === complaint.id)
    .map((h) => {
      if (
        (complaint.isAnonymous || complaint.isConfidential) &&
        h.actorId === vaultEntry?.reporterUserId &&
        user.role !== 'admin' &&
        !isMine
      ) {
        return { ...h, actorName: 'Anonymous Reporter', actorId: 'protected' };
      }
      if (
        (complaint.isAnonymous || complaint.isConfidential) &&
        h.actorId === vaultEntry?.reporterUserId &&
        user.role === 'admin'
      ) {
        return { ...h, actorName: 'Anonymous Reporter (Protected Vault)', actorId: 'protected' };
      }
      return h;
    })
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  return { status: 200 as const, complaint: projected, history };
}

function createIssueRecord(
  user: {
    id: string;
    campusId: string;
    name: string;
    role: UserRole;
  },
  body: Record<string, unknown>,
  options: { requireMapOrStructuredLocation: boolean }
):
  | { ok: true; complaint: Complaint }
  | { ok: false; status: number; error: string } {
  if (!['student', 'teacher', 'staff', 'worker', 'admin'].includes(user.role)) {
    return { ok: false, status: 403, error: 'You do not have permission to submit campus issues.' };
  }

  const {
    title,
    description,
    category,
    priority,
    location,
    buildingName,
    floor,
    room,
    locationId,
    isAnonymous,
    isConfidential,
    attachments,
    aiAnalysis,
  } = body;

  if (!title || String(title).trim().length < 5) {
    return { ok: false, status: 400, error: 'Issue title must be at least 5 characters.' };
  }
  if (!description || String(description).trim().length < 15) {
    return { ok: false, status: 400, error: 'Please provide a detailed description (at least 15 characters).' };
  }

  const resolvedCategory: ComplaintCategory = category
    ? (String(category) as ComplaintCategory)
    : 'Other';
  if (!COMPLAINT_CATEGORIES.includes(resolvedCategory)) {
    return { ok: false, status: 400, error: 'Invalid complaint category.' };
  }

  const resolvedPriority: ComplaintPriority = priority
    ? (String(priority) as ComplaintPriority)
    : 'Medium';
  if (!COMPLAINT_PRIORITIES.includes(resolvedPriority)) {
    return { ok: false, status: 400, error: 'Invalid complaint priority.' };
  }

  const locationText = location ? String(location).trim() : '';
  const resolvedBuilding = buildingName
    ? String(buildingName).trim()
    : locationText || (options.requireMapOrStructuredLocation ? '' : 'Campus (General)');
  const resolvedFloor = floor
    ? String(floor).trim()
    : options.requireMapOrStructuredLocation && !locationText
    ? ''
    : 'General';
  const resolvedRoom = room
    ? String(room).trim()
    : locationText || (options.requireMapOrStructuredLocation ? '' : 'General Area');

  if (options.requireMapOrStructuredLocation && (!resolvedBuilding || !resolvedFloor || !resolvedRoom)) {
    return { ok: false, status: 400, error: 'Building/location is required.' };
  }

  const db = getDb();
  const id = nextComplaintId(db);
  const now = new Date();
  const nowIso = now.toISOString();

  const deadlineHours = db.systemSettings.deadlines[resolvedPriority] || 72;
  const deadlineAt = new Date(now.getTime() + deadlineHours * 3600_000).toISOString();

  const sensitiveCategory = SENSITIVE_CATEGORIES.includes(resolvedCategory);
  const anonFlag = Boolean(isAnonymous);
  const confFlag = Boolean(isConfidential) || sensitiveCategory;
  const isSensitive = sensitiveCategory || confFlag;

  const newComplaint: Complaint = {
    id,
    title: String(title).trim().slice(0, 180),
    description: String(description).trim().slice(0, 3000),
    category: resolvedCategory,
    priority: resolvedPriority,
    status: 'Submitted',
    buildingId: resolvedBuilding,
    buildingName: resolvedBuilding,
    floor: resolvedFloor,
    room: resolvedRoom,
    locationId: options.requireMapOrStructuredLocation && locationId ? String(locationId) : null,
    isAnonymous: anonFlag,
    isConfidential: confFlag,
    isSensitive,
    reporterPublicLabel: anonFlag
      ? 'Anonymous Reporter (Protected)'
      : `${user.name} (${user.campusId})`,
    reporterRoleHint: anonFlag ? undefined : user.role,
    attachments: Array.isArray(attachments) ? (attachments as AttachmentItem[]).slice(0, 5) : [],
    completionPhotos: [],
    deadlineAt,
    isOverdue: false,
    escalatedAt: null,
    aiAnalysis: (aiAnalysis as Complaint['aiAnalysis']) || null,
    createdAt: nowIso,
    updatedAt: nowIso,
    resolvedAt: null,
    closedAt: null,
  };

  db.complaints.unshift(newComplaint);

  db.sensitiveReporterVault.unshift({
    complaintId: id,
    reporterUserId: user.id,
    reporterCampusId: user.campusId,
    reporterName: user.name,
    reporterRole: user.role,
    createdAt: nowIso,
  });

  db.complaintHistory.unshift({
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    complaintId: id,
    action: anonFlag ? 'Submitted Anonymously' : 'Complaint Submitted',
    fromStatus: null,
    toStatus: 'Submitted',
    actorId: anonFlag ? 'protected' : user.id,
    actorName: anonFlag ? 'Anonymous Reporter' : user.name,
    actorRole: user.role,
    note: isSensitive
      ? 'Marked with restricted access & privacy vault protection.'
      : `Priority: ${resolvedPriority} · SLA deadline: ${deadlineHours}h`,
    timestamp: nowIso,
  });

  createNotification(
    user.id,
    id,
    `Complaint Submitted: ${id}`,
    `Your report "${newComplaint.title}" has been logged and queued for review.`,
    'info'
  );

  const admins = db.users.filter((u) => u.role === 'admin' && u.active);
  for (const admin of admins) {
    createNotification(
      admin.id,
      id,
      isSensitive ? `Restricted Report Logged: ${id}` : `New Complaint: ${id}`,
      `${resolvedPriority} priority ${resolvedCategory} issue in ${newComplaint.buildingName} (${newComplaint.room}).`,
      isSensitive ? 'alert' : 'info'
    );
  }

  saveDb(db);
  pushComplaintUpdateEvent(id, 'created');

  return { ok: true, complaint: { ...newComplaint, isMine: true } };
}

// Dedicated Map-Free Issue Reporting API
app.get('/api/issues', requireAuth, (req: AuthenticatedRequest, res) => {
  const projected = listVisibleComplaintsForUser(req.user!);
  res.json({ issues: projected, complaints: projected });
});

app.get('/api/issues/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = getComplaintDetailForUser(String(req.params.id), req.user!);
  if (result.status !== 200) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ issue: result.complaint, complaint: result.complaint, history: result.history });
});

app.post('/api/issues', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = createIssueRecord(req.user!, (req.body || {}) as Record<string, unknown>, {
    requireMapOrStructuredLocation: false,
  });
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ issue: result.complaint, complaint: result.complaint });
});

// Standard Complaints API
app.get('/api/complaints', requireAuth, (req: AuthenticatedRequest, res) => {
  const projected = listVisibleComplaintsForUser(req.user!);
  res.json({ complaints: projected });
});

app.get('/api/complaints/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = getComplaintDetailForUser(String(req.params.id), req.user!);
  if (result.status !== 200) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ complaint: result.complaint, history: result.history });
});

app.post('/api/complaints', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = createIssueRecord(req.user!, (req.body || {}) as Record<string, unknown>, {
    requireMapOrStructuredLocation: true,
  });
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ complaint: result.complaint });
});

app.post('/api/complaints/:id/reopen', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { reason } = req.body || {};
  if (!reason || String(reason).trim().length < 5) {
    res.status(400).json({ error: 'Please explain why the issue needs to be reopened.' });
    return;
  }

  const db = getDb();
  const complaint = db.complaints.find((c) => c.id === req.params.id);
  if (!complaint) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }

  const vaultEntry = db.sensitiveReporterVault.find(
    (v) => v.complaintId === complaint.id
  );
  if (vaultEntry?.reporterUserId !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Only the original reporter or an administrator can reopen this complaint.' });
    return;
  }
  if (!['Resolved', 'Closed'].includes(complaint.status)) {
    res.status(400).json({ error: 'Only resolved or closed complaints can be reopened.' });
    return;
  }

  const prev = complaint.status;
  const nowIso = new Date().toISOString();
  complaint.status = 'Reopened';
  complaint.reopenReason = String(reason).trim().slice(0, 500);
  complaint.updatedAt = nowIso;
  complaint.resolvedAt = null;
  complaint.closedAt = null;

  db.complaintHistory.unshift({
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    complaintId: complaint.id,
    action: 'Complaint Reopened',
    fromStatus: prev,
    toStatus: 'Reopened',
    actorId: complaint.isAnonymous ? 'protected' : user.id,
    actorName: complaint.isAnonymous ? 'Anonymous Reporter' : user.name,
    actorRole: user.role,
    note: complaint.reopenReason,
    timestamp: nowIso,
  });

  const admins = db.users.filter((u) => u.role === 'admin' && u.active);
  for (const admin of admins) {
    createNotification(
      admin.id,
      complaint.id,
      `Reopened: ${complaint.id}`,
      `Issue "${complaint.title}" was reopened: ${complaint.reopenReason}`,
      'alert'
    );
  }
  if (complaint.assignedWorkerId) {
    createNotification(
      complaint.assignedWorkerId,
      complaint.id,
      `Task Reopened: ${complaint.id}`,
      `Reporter requested follow-up on "${complaint.title}".`,
      'alert'
    );
  }

  saveDb(db);
  pushComplaintUpdateEvent(complaint.id, 'reopened');
  res.json({ complaint });
});

app.post(
  '/api/complaints/:id/confirm-resolution',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const db = getDb();
    const complaint = db.complaints.find((c) => c.id === req.params.id);
    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const vaultEntry = db.sensitiveReporterVault.find(
      (v) => v.complaintId === complaint.id
    );
    if (vaultEntry?.reporterUserId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Only the reporter can confirm resolution.' });
      return;
    }
    if (complaint.status !== 'Resolved') {
      res.status(400).json({ error: 'Only complaints in Resolved state can be confirmed and closed.' });
      return;
    }

    const nowIso = new Date().toISOString();
    complaint.status = 'Closed';
    complaint.closedAt = nowIso;
    complaint.updatedAt = nowIso;
    complaint.isOverdue = false;

    db.complaintHistory.unshift({
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      complaintId: complaint.id,
      action: 'Resolution Confirmed & Closed',
      fromStatus: 'Resolved',
      toStatus: 'Closed',
      actorId: complaint.isAnonymous ? 'protected' : user.id,
      actorName: complaint.isAnonymous ? 'Anonymous Reporter' : user.name,
      actorRole: user.role,
      note: 'Reporter verified that the issue has been resolved satisfactorily.',
      timestamp: nowIso,
    });

    if (complaint.assignedWorkerId) {
      createNotification(
        complaint.assignedWorkerId,
        complaint.id,
        `Closed & Confirmed: ${complaint.id}`,
        `The reporter confirmed resolution for "${complaint.title}".`,
        'resolution'
      );
    }

    saveDb(db);
    pushComplaintUpdateEvent(complaint.id, 'closed');
    res.json({ complaint });
  }
);

// ---------- Maintenance Worker Progress Update ----------
app.patch(
  '/api/complaints/:id/worker-update',
  requireAuth,
  requireRole('worker'),
  (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { status, workerRemarks, completionPhotos } = req.body || {};

    const db = getDb();
    const complaint = db.complaints.find((c) => c.id === req.params.id);
    if (!complaint) {
      res.status(404).json({ error: 'Assigned complaint not found.' });
      return;
    }
    if (complaint.assignedWorkerId !== user.id) {
      res.status(403).json({ error: 'You are not assigned to this complaint.' });
      return;
    }

    const allowedWorkerTargets: ComplaintStatus[] = ['In Progress', 'Resolved'];
    if (status && !allowedWorkerTargets.includes(status)) {
      res.status(400).json({
        error: 'Maintenance workers can only update status to In Progress or Resolved (for admin verification).',
      });
      return;
    }

    const prevStatus = complaint.status;
    const nowIso = new Date().toISOString();
    if (status) {
      complaint.status = status;
      if (status === 'Resolved') {
        complaint.resolvedAt = nowIso;
        complaint.isOverdue = false;
      }
    }
    if (typeof workerRemarks === 'string') {
      complaint.workerRemarks = workerRemarks.trim().slice(0, 1000);
    }
    if (Array.isArray(completionPhotos) && completionPhotos.length > 0) {
      complaint.completionPhotos = [
        ...complaint.completionPhotos,
        ...completionPhotos,
      ].slice(0, 6);
    }
    complaint.updatedAt = nowIso;

    db.complaintHistory.unshift({
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      complaintId: complaint.id,
      action:
        status === 'Resolved'
          ? 'Work Completed — Pending Admin Verification'
          : 'Work Progress Updated',
      fromStatus: prevStatus,
      toStatus: complaint.status,
      actorId: user.id,
      actorName: user.name,
      actorRole: 'worker',
      note: complaint.workerRemarks || `Updated status to ${complaint.status}`,
      timestamp: nowIso,
    });

    const vaultEntry = db.sensitiveReporterVault.find(
      (v) => v.complaintId === complaint.id
    );
    if (vaultEntry) {
      createNotification(
        vaultEntry.reporterUserId,
        complaint.id,
        status === 'Resolved'
          ? `Work Completed: ${complaint.id}`
          : `Work Started: ${complaint.id}`,
        status === 'Resolved'
          ? `${user.name} completed work on "${complaint.title}".`
          : `${user.name} updated progress on "${complaint.title}".`,
        status === 'Resolved' ? 'resolution' : 'status'
      );
    }

    const admins = db.users.filter((u) => u.role === 'admin' && u.active);
    for (const admin of admins) {
      createNotification(
        admin.id,
        complaint.id,
        status === 'Resolved'
          ? `Verification Needed: ${complaint.id}`
          : `Worker Update: ${complaint.id}`,
        `${user.name} marked "${complaint.title}" as ${complaint.status}.`,
        status === 'Resolved' ? 'resolution' : 'status'
      );
    }

    saveDb(db);
    pushComplaintUpdateEvent(complaint.id, 'worker_update');
    res.json({ complaint });
  }
);

// ---------- Admin Complaint Management ----------
app.patch(
  '/api/complaints/:id/admin-manage',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const {
      status,
      priority,
      assignedDepartmentId,
      assignedWorkerId,
      adminRemarks,
      rejectionReason,
      deadlineAt,
      markAiReviewed,
      completionPhotos,
    } = req.body || {};

    const db = getDb();
    const complaint = db.complaints.find((c) => c.id === req.params.id);
    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    if (status && !COMPLAINT_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid complaint status.' });
      return;
    }
    if (status === 'Rejected' && (!rejectionReason || String(rejectionReason).trim().length < 5)) {
      res.status(400).json({ error: 'A clear rejection reason is mandatory when rejecting a complaint.' });
      return;
    }
    if (priority && !COMPLAINT_PRIORITIES.includes(priority)) {
      res.status(400).json({ error: 'Invalid complaint priority.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const prevStatus = complaint.status;
    const actions: string[] = [];

    if (assignedDepartmentId !== undefined) {
      if (assignedDepartmentId) {
        const dept = db.departments.find((d) => d.id === assignedDepartmentId);
        if (!dept) {
          res.status(400).json({ error: 'Selected department does not exist.' });
          return;
        }
        complaint.assignedDepartmentId = dept.id;
        complaint.assignedDepartmentName = dept.name;
        actions.push(`Department: ${dept.name}`);
      } else {
        complaint.assignedDepartmentId = null;
        complaint.assignedDepartmentName = null;
      }
    }

    if (assignedWorkerId !== undefined) {
      if (assignedWorkerId) {
        const worker = db.users.find(
          (u) => u.id === assignedWorkerId && u.role === 'worker' && u.active
        );
        if (!worker) {
          res.status(400).json({ error: 'Selected maintenance worker is invalid or inactive.' });
          return;
        }
        complaint.assignedWorkerId = worker.id;
        complaint.assignedWorkerName = worker.name;
        if (!status && ['Submitted', 'Under Review', 'Reopened'].includes(complaint.status)) {
          complaint.status = 'Assigned';
        }
        db.assignments.unshift({
          id: `asg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          complaintId: complaint.id,
          departmentId: complaint.assignedDepartmentId || worker.departmentId || '',
          workerId: worker.id,
          assignedBy: admin.id,
          assignedAt: nowIso,
          notes: adminRemarks ? String(adminRemarks).slice(0, 500) : undefined,
        });
        actions.push(`Assigned Worker: ${worker.name}`);

        createNotification(
          worker.id,
          complaint.id,
          `New Assignment: ${complaint.id}`,
          `You were assigned "${complaint.title}" at ${complaint.buildingName} (${complaint.room}).`,
          'assignment'
        );
      } else {
        complaint.assignedWorkerId = null;
        complaint.assignedWorkerName = null;
      }
    }

    if (status) {
      complaint.status = status;
      if (status === 'Resolved') {
        complaint.resolvedAt = complaint.resolvedAt || nowIso;
        complaint.isOverdue = false;
      }
      if (status === 'Closed') {
        complaint.closedAt = nowIso;
        complaint.isOverdue = false;
      }
      if (status === 'Rejected') {
        complaint.rejectionReason = String(rejectionReason).trim().slice(0, 500);
        complaint.isOverdue = false;
      }
      actions.push(`Status: ${status}`);
    }

    if (priority) {
      complaint.priority = priority;
      actions.push(`Priority: ${priority}`);
    }

    if (deadlineAt) {
      const parsedDate = new Date(deadlineAt);
      if (Number.isNaN(parsedDate.getTime())) {
        res.status(400).json({ error: 'Invalid deadline timestamp.' });
        return;
      }
      complaint.deadlineAt = parsedDate.toISOString();
      complaint.isOverdue =
        !['Resolved', 'Closed', 'Rejected'].includes(complaint.status) &&
        Date.now() > parsedDate.getTime();
      actions.push(`Deadline updated`);
    }

    if (typeof adminRemarks === 'string') {
      complaint.adminRemarks = adminRemarks.trim().slice(0, 1000);
    }

    if (Array.isArray(completionPhotos) && completionPhotos.length > 0) {
      complaint.completionPhotos = [
        ...complaint.completionPhotos,
        ...completionPhotos,
      ].slice(0, 6);
      actions.push('Uploaded fix photo(s)');
    }

    if (markAiReviewed && complaint.aiAnalysis) {
      complaint.aiAnalysis.reviewedByAdmin = true;
    }

    complaint.updatedAt = nowIso;

    const actionSummary = actions.length > 0 ? actions.join(' · ') : 'Administrative Update';
    db.complaintHistory.unshift({
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      complaintId: complaint.id,
      action: actionSummary,
      fromStatus: prevStatus,
      toStatus: complaint.status,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'admin',
      note:
        complaint.status === 'Rejected'
          ? `Rejection reason: ${complaint.rejectionReason}`
          : complaint.adminRemarks || undefined,
      timestamp: nowIso,
    });

    db.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'admin',
      action: 'ADMIN_MANAGE_COMPLAINT',
      targetType: 'complaint',
      targetId: complaint.id,
      details: actionSummary,
      timestamp: nowIso,
    });

    const vaultEntry = db.sensitiveReporterVault.find(
      (v) => v.complaintId === complaint.id
    );
    if (vaultEntry) {
      createNotification(
        vaultEntry.reporterUserId,
        complaint.id,
        `Update on ${complaint.id}: ${complaint.status}`,
        complaint.adminRemarks ||
          `An administrator updated your complaint status to ${complaint.status}.`,
        complaint.status === 'Resolved' ? 'resolution' : 'status'
      );
    }

    saveDb(db);
    pushComplaintUpdateEvent(complaint.id, 'admin_update');
    res.json({ complaint });
  }
);

app.post(
  '/api/complaints/:id/restricted-identity',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const { justification } = req.body || {};
    if (!justification || String(justification).trim().length < 8) {
      res.status(400).json({
        error: 'An audit justification (min 8 characters) is required to access protected reporter vault records.',
      });
      return;
    }

    const db = getDb();
    const vaultEntry = db.sensitiveReporterVault.find(
      (v) => v.complaintId === req.params.id
    );
    if (!vaultEntry) {
      res.status(404).json({ error: 'No protected reporter vault entry found for this complaint.' });
      return;
    }

    db.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'admin',
      action: 'ACCESS_SENSITIVE_IDENTITY_VAULT',
      targetType: 'complaint',
      targetId: req.params.id,
      details: `Accessed protected identity vault. Justification: ${String(justification).trim()}`,
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    res.json({
      restrictedIdentity: {
        reporterUserId: vaultEntry.reporterUserId,
        reporterCampusId: vaultEntry.reporterCampusId,
        reporterName: vaultEntry.reporterName,
        reporterRole: vaultEntry.reporterRole,
      },
    });
  }
);

// ---------- Notifications & Real-Time Stream ----------
app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const list = db.notifications
    .filter((n) => n.userId === req.user!.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 60);
  res.json({ notifications: list });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const item = db.notifications.find(
    (n) => n.id === req.params.id && n.userId === req.user!.id
  );
  if (!item) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  item.read = true;
  saveDb(db);
  res.json({ notification: item });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  for (const n of db.notifications) {
    if (n.userId === req.user!.id) {
      n.read = true;
    }
  }
  saveDb(db);
  res.json({ ok: true });
});

app.get('/api/notifications/stream', requireAuth, (req: AuthenticatedRequest, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  const unregister = registerSSEClient(req.user!.id, req.user!.role, res);
  const keepAlive = setInterval(() => {
    res.write(`: heartbeat\n\n`);
  }, 25_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unregister();
  });
});

// ---------- Admin User & Role Management ----------
app.get(
  '/api/users',
  requireAuth,
  requireRole('admin'),
  (_req: AuthenticatedRequest, res) => {
    const db = getDb();
    res.json({
      users: db.users.map(sanitizeUser),
      departments: db.departments,
    });
  }
);

app.post(
  '/api/users',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const { campusId, email, name, password, role, departmentId, departmentName, phone } =
      req.body || {};

    if (!campusId || !email || !name || !password || !role) {
      res.status(400).json({ error: 'Campus ID, email, name, password, and role are required.' });
      return;
    }
    const validRoles: UserRole[] = ['student', 'teacher', 'staff', 'worker', 'admin'];
    if (!validRoles.includes(role)) {
      res.status(400).json({ error: 'Invalid user role.' });
      return;
    }

    const db = getDb();
    const normId = String(campusId).trim().toUpperCase();
    const normEmail = String(email).trim().toLowerCase();
    if (
      db.users.some(
        (u) =>
          u.campusId.toUpperCase() === normId || u.email.toLowerCase() === normEmail
      )
    ) {
      res.status(409).json({ error: 'Campus ID or Email already exists.' });
      return;
    }

    const dept = departmentId
      ? db.departments.find((d) => d.id === departmentId)
      : null;

    const created = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      campusId: normId,
      email: normEmail,
      name: String(name).trim().slice(0, 80),
      passwordHash: bcrypt.hashSync(String(password), 10),
      role: role as UserRole,
      departmentId: dept?.id || null,
      departmentName: dept?.name || (departmentName ? String(departmentName).trim() : undefined),
      phone: phone ? String(phone).trim() : undefined,
      active: true,
      createdAt: new Date().toISOString(),
    };

    db.users.push(created);
    db.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'admin',
      action: 'PROVISION_USER_ACCOUNT',
      targetType: 'user',
      targetId: created.id,
      details: `Provisioned ${created.role} account ${created.campusId} (${created.name})`,
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    res.status(201).json({ user: sanitizeUser(created) });
  }
);

app.patch(
  '/api/users/:id',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const { role, departmentId, active, name } = req.body || {};
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (role) target.role = role;
    if (typeof active === 'boolean') target.active = active;
    if (name) target.name = String(name).trim();
    if (departmentId !== undefined) {
      const dept = db.departments.find((d) => d.id === departmentId);
      target.departmentId = dept?.id || null;
      if (dept) target.departmentName = dept.name;
    }

    db.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'admin',
      action: 'UPDATE_USER_ROLE_STATUS',
      targetType: 'user',
      targetId: target.id,
      details: `Updated ${target.campusId}: role=${target.role}, active=${target.active}`,
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ user: sanitizeUser(target) });
  }
);

// ---------- Admin Location & QR Management ----------
app.post(
  '/api/locations',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const { name, type, buildingName, floor, roomCode, mapX, mapY, description } =
      req.body || {};

    if (!name || !LOCATION_TYPES.includes(type) || !buildingName || !floor || !roomCode) {
      res.status(400).json({ error: 'Name, valid type, building, floor, and room code are required.' });
      return;
    }

    const db = getDb();
    const locId = `loc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const qrId = `qr-${locId}`;
    const newLoc: CampusLocation = {
      id: locId,
      name: String(name).trim(),
      type,
      buildingName: String(buildingName).trim(),
      floor: String(floor).trim(),
      roomCode: String(roomCode).trim(),
      mapX: Math.min(95, Math.max(5, Number(mapX) || 50)),
      mapY: Math.min(92, Math.max(8, Number(mapY) || 50)),
      description: description ? String(description).trim() : undefined,
      qrCodeId: qrId,
    };

    const qrRecord = {
      id: qrId,
      code: `CC-QR-${String(roomCode).replace(/\s+/g, '').toUpperCase().slice(0, 12)}-${String(Date.now()).slice(-4)}`,
      locationId: locId,
      locationLabel: newLoc.name,
      buildingName: newLoc.buildingName,
      floor: newLoc.floor,
      roomCode: newLoc.roomCode,
      payloadUrl: `?reportLocation=${encodeURIComponent(locId)}`,
      scanCount: 0,
      createdAt: new Date().toISOString(),
    };

    db.locations.push(newLoc);
    db.qrCodes.push(qrRecord);
    db.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'admin',
      action: 'CREATE_CAMPUS_LOCATION',
      targetType: 'location',
      targetId: locId,
      details: `Added ${newLoc.type}: ${newLoc.name}`,
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    res.status(201).json({ location: newLoc, qrCode: qrRecord });
  }
);

app.delete(
  '/api/locations/:id',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.locations.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Location not found.' });
      return;
    }
    const [removed] = db.locations.splice(idx, 1);
    db.qrCodes = db.qrCodes.filter((q) => q.locationId !== removed.id);
    saveDb(db);
    res.json({ ok: true });
  }
);

app.get('/api/qr/:locationId/image', async (req, res) => {
  const db = getDb();
  const loc = db.locations.find((l) => l.id === req.params.locationId);
  if (!loc) {
    res.status(404).json({ error: 'Location not found.' });
    return;
  }
  const baseUrl =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : `${req.protocol}://${req.get('host')}`;
  const qrPayload = `${baseUrl}/?reportLocation=${encodeURIComponent(loc.id)}`;

  try {
    const dataUrl = await QRCode.toDataURL(qrPayload, {
      width: 320,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    const svg = await QRCode.toString(qrPayload, { type: 'svg', margin: 2 });
    res.json({ location: loc, qrPayload, dataUrl, svg });
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

app.post('/api/qr/scan', (req, res) => {
  const { rawPayload } = req.body || {};
  if (!rawPayload) {
    res.status(400).json({ error: 'QR payload is required.' });
    return;
  }

  let locationId = String(rawPayload).trim();
  const match = locationId.match(/reportLocation=([^&]+)/);
  if (match) {
    locationId = decodeURIComponent(match[1]);
  }

  const db = getDb();
  const qr = db.qrCodes.find(
    (q) => q.locationId === locationId || q.code === locationId
  );
  const loc = db.locations.find(
    (l) => l.id === locationId || (qr && l.id === qr.locationId)
  );

  if (!loc) {
    res.status(404).json({ error: 'Unrecognized CampusCare location QR code.' });
    return;
  }

  if (qr) {
    qr.scanCount += 1;
    saveDb(db);
  }

  res.json({ location: loc, qrCode: qr || null });
});

// ---------- Admin Analytics, Settings, Escalation & Audit ----------
app.get(
  '/api/admin/analytics',
  requireAuth,
  requireRole('admin'),
  (_req, res) => {
    res.json({ analytics: computeAnalytics() });
  }
);

app.get(
  '/api/admin/settings',
  requireAuth,
  requireRole('admin'),
  (_req, res) => {
    const db = getDb();
    res.json({ settings: db.systemSettings });
  }
);

app.patch(
  '/api/admin/settings',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const { deadlines, autoEscalationEnabled } = req.body || {};
    const db = getDb();

    if (deadlines) {
      const high = Number(deadlines.High);
      const medium = Number(deadlines.Medium);
      const low = Number(deadlines.Low);
      if (
        Number.isNaN(high) ||
        Number.isNaN(medium) ||
        Number.isNaN(low) ||
        high < 1 ||
        medium < 1 ||
        low < 1
      ) {
        res.status(400).json({ error: 'Deadline hours must be positive numbers (>= 1).' });
        return;
      }
      db.systemSettings.deadlines = { High: high, Medium: medium, Low: low };
    }

    if (typeof autoEscalationEnabled === 'boolean') {
      db.systemSettings.autoEscalationEnabled = autoEscalationEnabled;
    }

    db.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'admin',
      action: 'UPDATE_SLA_SETTINGS',
      targetType: 'systemSettings',
      targetId: 'global',
      details: `Deadlines H/M/L = ${db.systemSettings.deadlines.High}h/${db.systemSettings.deadlines.Medium}h/${db.systemSettings.deadlines.Low}h, AutoEscalation=${db.systemSettings.autoEscalationEnabled}`,
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    const escalationResult = runEscalationCheck();
    res.json({ settings: db.systemSettings, escalationResult });
  }
);

app.post(
  '/api/admin/run-escalation',
  requireAuth,
  requireRole('admin'),
  (_req, res) => {
    const result = runEscalationCheck();
    const db = getDb();
    res.json({
      escalatedIds: result.escalatedIds,
      lastEscalationCheckAt: db.systemSettings.lastEscalationCheckAt,
    });
  }
);

app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole('admin'),
  (_req, res) => {
    const db = getDb();
    res.json({ auditLogs: db.auditLogs.slice(0, 120) });
  }
);

// ---------- Custom Pictures (Campus Showcase, Profile Avatar, Complaint Media) ----------
app.get('/api/campus-images', (_req, res) => {
  const db = getDb();
  res.json({
    campusImages: db.systemSettings.campusImages || DEFAULT_CAMPUS_IMAGES,
  });
});

app.patch(
  '/api/admin/campus-images',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res) => {
    const admin = req.user!;
    const { heroImageUrl, facilityImageUrl, resetToDefaults } = req.body || {};
    const db = getDb();

    if (resetToDefaults) {
      db.systemSettings.campusImages = { ...DEFAULT_CAMPUS_IMAGES };
    } else {
      const current = db.systemSettings.campusImages || { ...DEFAULT_CAMPUS_IMAGES };
      db.systemSettings.campusImages = {
        heroImageUrl:
          typeof heroImageUrl === 'string' && heroImageUrl.trim()
            ? heroImageUrl.trim()
            : current.heroImageUrl,
        facilityImageUrl:
          typeof facilityImageUrl === 'string' && facilityImageUrl.trim()
            ? facilityImageUrl.trim()
            : current.facilityImageUrl,
      };
    }

    db.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'admin',
      action: resetToDefaults ? 'RESET_CAMPUS_IMAGES' : 'UPDATE_CAMPUS_IMAGES',
      targetType: 'systemSettings',
      targetId: 'campusImages',
      details: resetToDefaults
        ? 'Restored default campus showcase pictures.'
        : 'Updated campus showcase pictures.',
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ campusImages: db.systemSettings.campusImages });
  }
);

app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const { avatarUrl, name, phone } = req.body || {};
  const db = getDb();
  const target = db.users.find((u) => u.id === req.user!.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (avatarUrl !== undefined) {
    target.avatarUrl = avatarUrl ? String(avatarUrl).trim() : null;
  }
  if (typeof name === 'string' && name.trim().length >= 2) {
    target.name = name.trim().slice(0, 80);
  }
  if (typeof phone === 'string') {
    target.phone = phone.trim().slice(0, 30);
  }
  saveDb(db);
  res.json({ user: sanitizeUser(target) });
});

app.patch(
  '/api/complaints/:id/attachments',
  requireAuth,
  (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { attachments, completionPhotos } = req.body || {};
    const db = getDb();
    const complaint = db.complaints.find((c) => c.id === req.params.id);
    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const vaultEntry = db.sensitiveReporterVault.find(
      (v) => v.complaintId === complaint.id
    );
    const isMine = vaultEntry?.reporterUserId === user.id;
    const isAssignedWorker =
      user.role === 'worker' && complaint.assignedWorkerId === user.id;

    if (Array.isArray(attachments)) {
      if (!isMine && user.role !== 'admin') {
        res.status(403).json({
          error: 'Only the complaint reporter or an administrator can edit complaint evidence.',
        });
        return;
      }
      if (['Closed', 'Rejected'].includes(complaint.status) && user.role !== 'admin') {
        res.status(400).json({ error: 'Cannot edit evidence on a closed or rejected complaint.' });
        return;
      }
      complaint.attachments = attachments.slice(0, 5);
    }

    if (Array.isArray(completionPhotos)) {
      if (!isAssignedWorker && user.role !== 'admin') {
        res.status(403).json({
          error: 'Only the assigned maintenance worker or an administrator can edit completion photos.',
        });
        return;
      }
      complaint.completionPhotos = completionPhotos.slice(0, 6);
    }

    complaint.updatedAt = new Date().toISOString();
    saveDb(db);
    pushComplaintUpdateEvent(complaint.id, 'media_update');
    res.json({ complaint });
  }
);

// ---------- Vite / Production Static Mounting ----------
async function startServer() {
  startEscalationScheduler();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusCare server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CampusCare server:', err);
  process.exit(1);
});
