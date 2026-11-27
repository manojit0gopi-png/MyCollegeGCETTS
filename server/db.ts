import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import type {
  AuditLogEntry,
  CampusLocation,
  Complaint,
  ComplaintHistoryEntry,
  Department,
  NotificationItem,
  QRCodeRecord,
  SystemSettings,
  UserProfile,
  UserRole,
} from '../src/types';

export interface StoredUser extends UserProfile {
  passwordHash: string;
}

export interface SensitiveReporterVaultEntry {
  complaintId: string;
  reporterUserId: string;
  reporterCampusId: string;
  reporterName: string;
  reporterRole: UserRole;
  createdAt: string;
}

export interface AssignmentRecord {
  id: string;
  complaintId: string;
  departmentId: string;
  workerId: string;
  assignedBy: string;
  assignedAt: string;
  notes?: string;
}

export interface DatabaseSchema {
  users: StoredUser[];
  complaints: Complaint[];
  sensitiveReporterVault: SensitiveReporterVaultEntry[];
  complaintHistory: ComplaintHistoryEntry[];
  notifications: NotificationItem[];
  departments: Department[];
  locations: CampusLocation[];
  assignments: AssignmentRecord[];
  qrCodes: QRCodeRecord[];
  systemSettings: SystemSettings;
  auditLogs: AuditLogEntry[];
  complaintSequence: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'campuscare.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function createInitialDatabase(): DatabaseSchema {
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600_000).toISOString();

  const defaultPassHash = bcrypt.hashSync('CampusCare@2026', 10);

  const departments: Department[] = [
    {
      id: 'dept-elec',
      name: 'Electrical & HVAC Services',
      code: 'ELEC',
      leadName: 'R. Subramanian',
      categoriesHandled: ['Electrical'],
    },
    {
      id: 'dept-plumb',
      name: 'Plumbing & Water Supply',
      code: 'PLMB',
      leadName: 'K. Deshmukh',
      categoriesHandled: ['Plumbing', 'Washroom'],
    },
    {
      id: 'dept-infra',
      name: 'Civil & Campus Infrastructure',
      code: 'INFR',
      leadName: 'M. Fernandez',
      categoriesHandled: ['Infrastructure', 'Other'],
    },
    {
      id: 'dept-it',
      name: 'Campus IT & Networking',
      code: 'ITNS',
      leadName: 'S. Kulkarni',
      categoriesHandled: ['Internet and IT', 'Laboratory Equipment'],
    },
    {
      id: 'dept-sanitation',
      name: 'Housekeeping & Sanitation',
      code: 'SANI',
      leadName: 'P. Nair',
      categoriesHandled: ['Cleanliness', 'Washroom'],
    },
    {
      id: 'dept-safety',
      name: 'Campus Safety & Proctor Cell',
      code: 'SAFE',
      leadName: 'Dr. A. Menon',
      categoriesHandled: ['Ragging and Harassment', 'Safety'],
    },
  ];

  const users: StoredUser[] = [
    {
      id: 'usr-admin-1',
      campusId: 'ADM-001',
      email: 'admin@campuscare.edu',
      name: 'Dr. Ananya Menon',
      passwordHash: defaultPassHash,
      role: 'admin',
      departmentId: 'dept-safety',
      departmentName: 'Campus Administration',
      phone: '+1-555-0101',
      active: true,
      createdAt: hoursAgo(720),
    },
    {
      id: 'usr-student-1',
      campusId: 'STU-2026-101',
      email: 'aarav.sharma@campuscare.edu',
      name: 'Aarav Sharma',
      passwordHash: defaultPassHash,
      role: 'student',
      departmentName: 'B.Tech Computer Science',
      phone: '+1-555-0142',
      active: true,
      createdAt: hoursAgo(600),
    },
    {
      id: 'usr-teacher-1',
      campusId: 'FAC-204',
      email: 'priya.iyer@campuscare.edu',
      name: 'Prof. Priya Iyer',
      passwordHash: defaultPassHash,
      role: 'teacher',
      departmentName: 'Electronics & Robotics',
      phone: '+1-555-0155',
      active: true,
      createdAt: hoursAgo(650),
    },
    {
      id: 'usr-staff-1',
      campusId: 'STF-109',
      email: 'vikram.joshi@campuscare.edu',
      name: 'Vikram Joshi',
      passwordHash: defaultPassHash,
      role: 'staff',
      departmentName: 'Central Library Office',
      phone: '+1-555-0168',
      active: true,
      createdAt: hoursAgo(500),
    },
    {
      id: 'usr-worker-1',
      campusId: 'WRK-012',
      email: 'ramesh.verma@campuscare.edu',
      name: 'Ramesh Verma',
      passwordHash: defaultPassHash,
      role: 'worker',
      departmentId: 'dept-elec',
      departmentName: 'Electrical & HVAC Services',
      phone: '+1-555-0181',
      active: true,
      createdAt: hoursAgo(680),
    },
    {
      id: 'usr-worker-2',
      campusId: 'WRK-018',
      email: 'deepak.patel@campuscare.edu',
      name: 'Deepak Patel',
      passwordHash: defaultPassHash,
      role: 'worker',
      departmentId: 'dept-it',
      departmentName: 'Campus IT & Networking',
      phone: '+1-555-0189',
      active: true,
      createdAt: hoursAgo(680),
    },
    {
      id: 'usr-worker-3',
      campusId: 'WRK-025',
      email: 'sunita.rao@campuscare.edu',
      name: 'Sunita Rao',
      passwordHash: defaultPassHash,
      role: 'worker',
      departmentId: 'dept-plumb',
      departmentName: 'Plumbing & Water Supply',
      phone: '+1-555-0194',
      active: true,
      createdAt: hoursAgo(680),
    },
  ];

  const locations: CampusLocation[] = [
    {
      id: 'loc-block-a-204',
      name: 'Academic Block A · Lecture Hall 204',
      type: 'Classroom',
      buildingName: 'Academic Block A',
      floor: 'Floor 2',
      roomCode: 'Room 204',
      mapX: 22,
      mapY: 36,
      description: 'Main undergraduate computer science lecture theater',
      qrCodeId: 'qr-block-a-204',
    },
    {
      id: 'loc-eng-lab-301',
      name: 'Engineering Wing · Embedded Systems Lab 301',
      type: 'Laboratory',
      buildingName: 'Science & Engineering Wing',
      floor: 'Floor 3',
      roomCode: 'Lab 301',
      mapX: 46,
      mapY: 28,
      description: 'Hardware workstations, oscilloscopes, and embedded boards',
      qrCodeId: 'qr-eng-lab-301',
    },
    {
      id: 'loc-library-1',
      name: 'Central Library · Reading Hall West',
      type: 'Library',
      buildingName: 'Central Library',
      floor: 'Floor 1',
      roomCode: 'West Wing',
      mapX: 74,
      mapY: 35,
      description: 'Quiet study hall and digital catalog kiosks',
      qrCodeId: 'qr-library-1',
    },
    {
      id: 'loc-canteen-main',
      name: 'Student Union & Canteen · Dining Court',
      type: 'Canteen',
      buildingName: 'Student Union & Canteen',
      floor: 'Ground Floor',
      roomCode: 'Dining Hall',
      mapX: 77,
      mapY: 62,
      description: 'Main campus cafeteria and drinking water dispensers',
      qrCodeId: 'qr-canteen-main',
    },
    {
      id: 'loc-hostel-north-w2',
      name: 'North Hostel · Floor 2 Washroom Wing',
      type: 'Washroom',
      buildingName: 'North Hostel',
      floor: 'Floor 2',
      roomCode: 'Washroom B',
      mapX: 28,
      mapY: 74,
      description: 'Student residential block washroom and shower facility',
      qrCodeId: 'qr-hostel-north-w2',
    },
    {
      id: 'loc-admin-gate',
      name: 'Administration Block · Main Courtyard',
      type: 'Building',
      buildingName: 'Administration Block',
      floor: 'Ground Floor',
      roomCode: 'East Entrance',
      mapX: 52,
      mapY: 64,
      description: 'Campus security checkpoint and student helpdesk',
      qrCodeId: 'qr-admin-gate',
    },
  ];

  const qrCodes: QRCodeRecord[] = locations.map((loc) => ({
    id: loc.qrCodeId || `qr-${loc.id}`,
    code: `CC-QR-${loc.roomCode.replace(/\s+/g, '').toUpperCase()}`,
    locationId: loc.id,
    locationLabel: loc.name,
    buildingName: loc.buildingName,
    floor: loc.floor,
    roomCode: loc.roomCode,
    payloadUrl: `?reportLocation=${encodeURIComponent(loc.id)}`,
    scanCount: Math.floor(Math.random() * 8) + 2,
    createdAt: hoursAgo(400),
  }));

  const complaints: Complaint[] = [];
  const sensitiveReporterVault: SensitiveReporterVaultEntry[] = [];
  const complaintHistory: ComplaintHistoryEntry[] = [];
  const notifications: NotificationItem[] = [];
  const assignments: AssignmentRecord[] = [];
  const auditLogs: AuditLogEntry[] = [];

  return {
    users,
    complaints,
    sensitiveReporterVault,
    complaintHistory,
    notifications,
    departments,
    locations,
    assignments,
    qrCodes,
    systemSettings: {
      deadlines: {
        High: 24,
        Medium: 72,
        Low: 168,
      },
      autoEscalationEnabled: true,
      lastEscalationCheckAt: now.toISOString(),
      campusImages: {
        heroImageUrl: '/assets/aistudio/image_7a991933.png',
        facilityImageUrl: '/assets/aistudio/image_1cc27d78.png',
      },
    },
    auditLogs,
    complaintSequence: 0,
  };
}

export const DEFAULT_CAMPUS_IMAGES = {
  heroImageUrl: '/assets/aistudio/image_7a991933.png',
  facilityImageUrl: '/assets/aistudio/image_1cc27d78.png',
};

let cachedDb: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  ensureDirectories();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      cachedDb = JSON.parse(raw) as DatabaseSchema;
      if (
        !cachedDb.systemSettings.campusImages ||
        cachedDb.systemSettings.campusImages.heroImageUrl ===
          '/src/assets/images/hero_campus_quad_1795193760581.jpg'
      ) {
        cachedDb.systemSettings.campusImages = { ...DEFAULT_CAMPUS_IMAGES };
        saveDb(cachedDb);
      }
      return cachedDb;
    } catch {
      cachedDb = createInitialDatabase();
      saveDb(cachedDb);
      return cachedDb;
    }
  }
  cachedDb = createInitialDatabase();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: DatabaseSchema): void {
  ensureDirectories();
  cachedDb = db;
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function sanitizeUser(u: StoredUser): UserProfile {
  const { passwordHash: _ignored, ...profile } = u;
  return profile;
}

export function nextComplaintId(db: DatabaseSchema): string {
  db.complaintSequence += 1;
  const year = new Date().getFullYear();
  return `CC-${year}-${String(db.complaintSequence).padStart(4, '0')}`;
}
