import type { Response } from 'express';
import type { NotificationItem } from '../src/types';

interface SSEClient {
  userId: string;
  role: string;
  res: Response;
}

const clients = new Set<SSEClient>();

export function registerSSEClient(userId: string, role: string, res: Response): () => void {
  const client: SSEClient = { userId, role, res };
  clients.add(client);
  return () => {
    clients.delete(client);
  };
}

export function pushNotificationEvent(notification: NotificationItem): void {
  const payload = `event: notification\ndata: ${JSON.stringify(notification)}\n\n`;
  for (const client of clients) {
    if (client.userId === notification.userId) {
      client.res.write(payload);
    }
  }
}

export function pushComplaintUpdateEvent(complaintId: string, kind: string): void {
  const payload = `event: complaint_update\ndata: ${JSON.stringify({ complaintId, kind, timestamp: new Date().toISOString() })}\n\n`;
  for (const client of clients) {
    client.res.write(payload);
  }
}
