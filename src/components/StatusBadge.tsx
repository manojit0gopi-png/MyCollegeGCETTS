import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  RotateCcw,
  Send,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { PRIORITY_STYLES, STATUS_STYLES } from '../constants';
import type { ComplaintPriority, ComplaintStatus } from '../types';

export function StatusTag({ status }: { status: ComplaintStatus }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.Submitted;
  const Icon = (() => {
    switch (status) {
      case 'Submitted':
        return Send;
      case 'Under Review':
        return Eye;
      case 'Assigned':
        return UserCheck;
      case 'In Progress':
        return Wrench;
      case 'Resolved':
        return CheckCircle2;
      case 'Closed':
        return Lock;
      case 'Reopened':
        return RotateCcw;
      case 'Rejected':
        return XCircle;
      default:
        return Clock;
    }
  })();

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${style.bg} ${style.text} ${style.border}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}

export function PriorityTag({
  priority,
  isOverdue,
}: {
  priority: ComplaintPriority;
  isOverdue?: boolean;
}) {
  const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES.Medium;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border ${style.bg} ${style.text} ${style.border}`}
      >
        {priority === 'High' && (
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
        )}
        <span>{priority}</span>
      </span>
      {isOverdue && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md border bg-red-600 text-white border-red-700">
          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Overdue</span>
        </span>
      )}
    </span>
  );
}

export function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDeadlineCountdown(deadlineIso: string, status: ComplaintStatus): string {
  if (['Resolved', 'Closed', 'Rejected'].includes(status)) {
    return 'Completed';
  }
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  const absHours = Math.abs(diffMs) / 3600_000;
  if (diffMs < 0) {
    if (absHours < 24) return `${Math.max(1, Math.round(absHours))}h overdue`;
    return `${Math.round(absHours / 24)}d overdue`;
  }
  if (absHours < 24) return `${Math.max(1, Math.round(absHours))}h left`;
  return `${Math.round(absHours / 24)}d left`;
}
