import type { AppNotificationRecord } from '../shared/types.js';

export type NotificationStreamEvent =
  | {
      type: 'notification:created';
      notification: AppNotificationRecord;
      ts: number;
    }
  | {
      type: 'notification:read';
      id: string;
      ownerKey: string;
      ts: number;
    }
  | {
      type: 'notification:all_read';
      ownerKey: string;
      ts: number;
    }
  | {
      type: 'notification:deleted';
      id: string;
      ownerKey: string;
      ts: number;
    }
  | {
      type: 'notification:cleared';
      ownerKey: string;
      ts: number;
    };

interface NotificationSubscriber {
  ownerKey: string;
  isAdmin: boolean;
  send: (event: NotificationStreamEvent) => void;
}

const subscribers = new Set<NotificationSubscriber>();

function normalizeOwner(ownerKey?: string): string {
  return String(ownerKey || '').trim().toLowerCase();
}

export function subscribeNotifications(
  ownerKey: string,
  isAdmin: boolean,
  send: (event: NotificationStreamEvent) => void
): () => void {
  const entry: NotificationSubscriber = {
    ownerKey: normalizeOwner(ownerKey),
    isAdmin: Boolean(isAdmin),
    send,
  };
  subscribers.add(entry);
  return () => {
    subscribers.delete(entry);
  };
}

export function emitNotificationEvent(
  event: NotificationStreamEvent,
  target?: { ownerKey?: string; scope?: 'user' | 'admin' | 'global' }
): void {
  if (subscribers.size === 0) return;

  const targetOwner = normalizeOwner(
    target?.ownerKey ??
      (event.type === 'notification:created'
        ? event.notification.ownerKey
        : 'ownerKey' in event
          ? event.ownerKey
          : '')
  );
  const scope =
    target?.scope ??
    (event.type === 'notification:created' ? event.notification.scope : 'user');

  for (const sub of subscribers) {
    const shouldReceive =
      scope === 'global' ||
      (scope === 'admin' && sub.isAdmin) ||
      (targetOwner && sub.ownerKey === targetOwner) ||
      (event.type === 'notification:created' &&
        sub.isAdmin &&
        event.notification.scope === 'admin');

    if (!shouldReceive) continue;
    try {
      sub.send(event);
    } catch {
      // Ignore closed/broken SSE stream; req.on('close') removes entry
    }
  }
}

export function getActiveNotificationSubscribersCount(): number {
  return subscribers.size;
}
