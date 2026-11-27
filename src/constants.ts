import type {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  LocationType,
  UserRole,
} from './types';

export const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  'Electrical',
  'Plumbing',
  'Infrastructure',
  'Laboratory Equipment',
  'Internet and IT',
  'Cleanliness',
  'Washroom',
  'Ragging and Harassment',
  'Safety',
  'Other',
];

export const SENSITIVE_CATEGORIES: ComplaintCategory[] = [
  'Ragging and Harassment',
  'Safety',
];

export const COMPLAINT_PRIORITIES: ComplaintPriority[] = ['High', 'Medium', 'Low'];

export const COMPLAINT_STATUSES: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
  'Closed',
  'Reopened',
  'Rejected',
];

export const LOCATION_TYPES: LocationType[] = [
  'Building',
  'Floor',
  'Classroom',
  'Laboratory',
  'Library',
  'Canteen',
  'Hostel',
  'Washroom',
  'Other',
];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  student: 'Student',
  teacher: 'Teacher / Faculty',
  staff: 'College Staff',
  worker: 'Maintenance Worker',
  admin: 'Main Administrator',
};

export const STATUS_STYLES: Record<
  ComplaintStatus,
  { bg: string; text: string; border: string; label: string }
> = {
  Submitted: {
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    label: 'Submitted',
  },
  'Under Review': {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    label: 'Under Review',
  },
  Assigned: {
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    label: 'Assigned',
  },
  'In Progress': {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200',
    label: 'In Progress',
  },
  Resolved: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    label: 'Resolved',
  },
  Closed: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-300',
    label: 'Closed',
  },
  Reopened: {
    bg: 'bg-orange-50',
    text: 'text-orange-700',
    border: 'border-orange-200',
    label: 'Reopened',
  },
  Rejected: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
    label: 'Rejected',
  },
};

export const PRIORITY_STYLES: Record<
  ComplaintPriority,
  { bg: string; text: string; border: string }
> = {
  High: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
  },
  Medium: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
  },
  Low: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-200',
  },
};
