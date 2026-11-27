export type UserRole = 'student' | 'teacher' | 'staff' | 'worker' | 'admin';

export type ComplaintCategory =
  | 'Electrical'
  | 'Plumbing'
  | 'Infrastructure'
  | 'Laboratory Equipment'
  | 'Internet and IT'
  | 'Cleanliness'
  | 'Washroom'
  | 'Ragging and Harassment'
  | 'Safety'
  | 'Other';

export type ComplaintPriority = 'High' | 'Medium' | 'Low';

export type ComplaintStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed'
  | 'Reopened'
  | 'Rejected';

export type LocationType =
  | 'Building'
  | 'Floor'
  | 'Classroom'
  | 'Laboratory'
  | 'Library'
  | 'Canteen'
  | 'Hostel'
  | 'Washroom'
  | 'Other';

export interface UserProfile {
  id: string;
  campusId: string;
  email: string;
  name: string;
  role: UserRole;
  departmentId?: string | null;
  departmentName?: string | null;
  phone?: string;
  avatarUrl?: string | null;
  active: boolean;
  createdAt: string;
}

export interface AttachmentItem {
  id: string;
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'video';
  uploadedAt: string;
}

export interface AIAnalysis {
  suggestedCategory: ComplaintCategory;
  suggestedPriority: ComplaintPriority;
  suggestedDepartment: string;
  summary: string;
  potentialDuplicates: Array<{
    complaintId: string;
    title: string;
    reason: string;
  }>;
  safetyFlag: boolean;
  safetyNote?: string;
  analyzedAt: string;
  reviewedByAdmin: boolean;
}

export interface Complaint {
  id: string; // e.g., CC-2026-0001
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  buildingId: string;
  buildingName: string;
  floor: string;
  room: string;
  locationId?: string | null;
  isAnonymous: boolean;
  isConfidential: boolean;
  isSensitive: boolean;
  reporterPublicLabel: string; // e.g. "Anonymous Reporter" or "Student (STU-2026-101)"
  reporterRoleHint?: UserRole; // only exposed for non-anonymous or owner
  attachments: AttachmentItem[];
  completionPhotos: AttachmentItem[];
  assignedDepartmentId?: string | null;
  assignedDepartmentName?: string | null;
  assignedWorkerId?: string | null;
  assignedWorkerName?: string | null;
  adminRemarks?: string;
  workerRemarks?: string;
  rejectionReason?: string;
  reopenReason?: string;
  deadlineAt: string;
  isOverdue: boolean;
  escalatedAt?: string | null;
  aiAnalysis?: AIAnalysis | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  closedAt?: string | null;
  // Optional restricted fields only hydrated for authorized views
  isMine?: boolean;
  restrictedIdentity?: {
    reporterUserId: string;
    reporterCampusId: string;
    reporterName: string;
    reporterRole: UserRole;
  } | null;
}

export interface ComplaintHistoryEntry {
  id: string;
  complaintId: string;
  action: string;
  fromStatus?: ComplaintStatus | null;
  toStatus?: ComplaintStatus | null;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  note?: string;
  timestamp: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  complaintId: string;
  title: string;
  message: string;
  type: 'info' | 'assignment' | 'status' | 'escalation' | 'resolution' | 'alert';
  read: boolean;
  createdAt: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  leadName: string;
  categoriesHandled: ComplaintCategory[];
}

export interface CampusLocation {
  id: string;
  name: string;
  type: LocationType;
  buildingName: string;
  floor: string;
  roomCode: string;
  mapX: number; // 0-100 percentage on campus map
  mapY: number; // 0-100 percentage on campus map
  description?: string;
  qrCodeId?: string | null;
}

export interface QRCodeRecord {
  id: string;
  code: string;
  locationId: string;
  locationLabel: string;
  buildingName: string;
  floor: string;
  roomCode: string;
  payloadUrl: string;
  scanCount: number;
  createdAt: string;
}

export interface SystemSettings {
  deadlines: {
    High: number; // hours
    Medium: number; // hours
    Low: number; // hours
  };
  autoEscalationEnabled: boolean;
  lastEscalationCheckAt: string;
  campusImages?: {
    heroImageUrl: string;
    facilityImageUrl: string;
  };
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  timestamp: string;
}

export interface AnalyticsSummary {
  total: number;
  newCount: number;
  pendingCount: number;
  inProgressCount: number;
  resolvedCount: number;
  closedCount: number;
  overdueCount: number;
  rejectedCount: number;
  avgResolutionHours: number;
  byCategory: Array<{ category: string; count: number }>;
  byBuilding: Array<{ building: string; count: number; overdue: number }>;
  monthlyTrends: Array<{ month: string; submitted: number; resolved: number }>;
  departmentPerformance: Array<{
    department: string;
    total: number;
    resolved: number;
    avgHours: number;
  }>;
  topLocations: Array<{ location: string; building: string; count: number }>;
}
