import { getDb, saveDb } from './db';
import { pushComplaintUpdateEvent, pushNotificationEvent } from './events';
import type { NotificationItem } from '../src/types';

export function runEscalationCheck(): { escalatedIds: string[] } {
  const db = getDb();
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  db.systemSettings.lastEscalationCheckAt = nowIso;

  if (!db.systemSettings.autoEscalationEnabled) {
    saveDb(db);
    return { escalatedIds: [] };
  }

  const terminalStatuses = new Set(['Resolved', 'Closed', 'Rejected']);
  const escalatedIds: string[] = [];
  const admins = db.users.filter((u) => u.role === 'admin' && u.active);

  for (const complaint of db.complaints) {
    if (terminalStatuses.has(complaint.status)) {
      if (complaint.isOverdue) {
        complaint.isOverdue = false;
      }
      continue;
    }

    const deadlineMs = new Date(complaint.deadlineAt).getTime();
    if (!Number.isNaN(deadlineMs) && nowMs > deadlineMs && !complaint.isOverdue) {
      complaint.isOverdue = true;
      complaint.escalatedAt = nowIso;
      complaint.updatedAt = nowIso;
      escalatedIds.push(complaint.id);

      db.complaintHistory.unshift({
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        complaintId: complaint.id,
        action: 'SLA Escalation Triggered',
        fromStatus: complaint.status,
        toStatus: complaint.status,
        actorId: 'system',
        actorName: 'Deadline Escalation Scheduler',
        actorRole: 'system',
        note: `Exceeded ${complaint.priority} priority deadline (${new Date(complaint.deadlineAt).toLocaleString()}). Marked overdue and escalated.`,
        timestamp: nowIso,
      });

      db.auditLogs.unshift({
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        actorId: 'system',
        actorName: 'Deadline Escalation Scheduler',
        actorRole: 'system',
        action: 'AUTO_ESCALATE_OVERDUE',
        targetType: 'complaint',
        targetId: complaint.id,
        details: `Complaint ${complaint.id} marked overdue after exceeding ${complaint.priority} SLA deadline.`,
        timestamp: nowIso,
      });

      for (const admin of admins) {
        const notif: NotificationItem = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          userId: admin.id,
          complaintId: complaint.id,
          title: `Overdue Escalation: ${complaint.id}`,
          message: `${complaint.priority} priority issue "${complaint.title}" in ${complaint.buildingName} exceeded its deadline.`,
          type: 'escalation',
          read: false,
          createdAt: nowIso,
        };
        db.notifications.unshift(notif);
        pushNotificationEvent(notif);
      }

      pushComplaintUpdateEvent(complaint.id, 'escalated');
    }
  }

  saveDb(db);
  return { escalatedIds };
}

let schedulerHandle: ReturnType<typeof setInterval> | null = null;

export function startEscalationScheduler(): void {
  if (schedulerHandle) return;
  runEscalationCheck();
  schedulerHandle = setInterval(() => {
    try {
      runEscalationCheck();
    } catch (err) {
      console.error('Escalation scheduler error:', err);
    }
  }, 30_000);
}
