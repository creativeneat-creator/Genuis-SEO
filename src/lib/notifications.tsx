import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AppNotificationCategory,
  AppNotificationRecord,
  AppNotificationScope,
  AppNotificationTone,
} from '../../shared/types';
import { api } from './api';

export interface NotifyOptions {
  title?: string;
  tone?: AppNotificationTone;
  category?: AppNotificationCategory;
  scope?: AppNotificationScope;
  sourceAction?: string;
  siteId?: string;
  dedupeKey?: string;
  durationMs?: number;
  /** Keep floating toast visible until dismissed manually */
  sticky?: boolean;
  /** Persist to notification history & backend sync (default: true) */
  persist?: boolean;
  /** Optional quick button rendered inside the toast */
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface ToastItem {
  toastId: string;
  notificationId?: string;
  title: string;
  message: string;
  tone: AppNotificationTone;
  category: AppNotificationCategory;
  createdAt: string;
  durationMs: number;
  sticky: boolean;
  synced: boolean;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export type NotificationSyncStatus = 'live' | 'syncing' | 'local' | 'offline';

interface AuthContextMeta {
  authenticated: boolean;
  ownerKey?: string;
  role?: string;
  lang?: 'fr' | 'en';
}

interface BroadcastMessage {
  senderId: string;
  type:
    | 'notification:created'
    | 'notification:read'
    | 'notification:all_read'
    | 'notification:deleted'
    | 'notification:cleared';
  notification?: AppNotificationRecord;
  id?: string;
  toast?: boolean;
}

interface NotificationContextValue {
  notifications: AppNotificationRecord[];
  toasts: ToastItem[];
  unreadCount: number;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  syncStatus: NotificationSyncStatus;
  storageMode: 'supabase_live' | 'local_store' | null;
  lastSyncedAt: string | null;
  lang: 'fr' | 'en';
  setAuthContext: (meta: AuthContextMeta) => void;
  notify: (message: string, optionsOrTone?: AppNotificationTone | NotifyOptions) => void;
  notifyLegacy: (message: string, isError?: boolean, opts?: Omit<NotifyOptions, 'tone'>) => void;
  notifyOk: (message: string, ok?: boolean, opts?: Omit<NotifyOptions, 'tone'>) => void;
  dismissToast: (toastId: string) => void;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
  clearAll: () => Promise<void>;
  refresh: () => Promise<void>;
  hasHeaderBell: boolean;
  registerHeaderBell: () => () => void;
}

const LOCAL_CACHE_KEY = 'gseo_notifications_cache_v1';
const BROADCAST_CHANNEL_NAME = 'genuis_seo_notifications_v1';
const MAX_LOCAL_ITEMS = 80;
const MAX_VISIBLE_TOASTS = 3;

const NotificationContext = createContext<NotificationContextValue | null>(null);

function makeLocalId(prefix = 'loc'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isLocalOnlyNotificationId(id: string): boolean {
  return id.startsWith('loc_') || id.startsWith('ntf_');
}

function readLocalCache(ownerKey?: string): AppNotificationRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const normalizedOwner = (ownerKey || 'guest').trim().toLowerCase();
    return parsed
      .filter(
        (item): item is AppNotificationRecord =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as AppNotificationRecord).id === 'string' &&
          typeof (item as AppNotificationRecord).message === 'string'
      )
      .filter((item) => {
        if (!ownerKey) return item.ownerKey === 'guest';
        return (
          item.scope === 'global' ||
          item.scope === 'admin' ||
          item.ownerKey === normalizedOwner ||
          item.ownerKey === 'guest'
        );
      })
      .slice(0, MAX_LOCAL_ITEMS);
  } catch {
    return [];
  }
}

function writeLocalCache(items: AppNotificationRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(items.slice(0, MAX_LOCAL_ITEMS)));
  } catch {
    // ignore storage quota errors
  }
}

export function inferNotificationTone(message: string): AppNotificationTone {
  const lower = message.toLowerCase();
  if (
    /\b(erreur|error|impossible|échec|echec|failed|refus[ée]|invalid|invalide|introuvable|bloqu[ée]|denied|unauthorized|forbidden|crash)\b/.test(
      lower
    )
  ) {
    return 'error';
  }
  if (
    /\b(attention|warning|avertissement|non connect[ée]|indisponible|unavailable|limite|quota|saisissez|entrez|veuillez|please|missing|manquant|expir[ée]|expired)\b/.test(
      lower
    )
  ) {
    return 'warning';
  }
  if (
    /\b(r[ée]ussi|enregistr[ée]|sauvegard[ée]|mis[e]? [àa] jour|cr[ée][ée]|supprim[ée]|archiv[ée]|publi[ée]|activ[ée]|d[ée]sactiv[ée]|copi[ée]|appliqu[ée]|restaur[ée]|synchronis[ée]|import[ée]|export[ée]|envoy[ée]|termin[ée]|valid[ée]|connect[ée]|d[ée]connect[ée]|bienvenue|saved|updated|created|deleted|archived|published|enabled|disabled|copied|applied|restored|synced|imported|exported|sent|completed|verified|connected|welcome|success|ok)\b/.test(
      lower
    )
  ) {
    return 'success';
  }
  return 'info';
}

export function inferNotificationCategory(message: string): AppNotificationCategory {
  const lower = message.toLowerCase();
  if (/\b(mot de passe|password|otp|2fa|sécurité|security|coffre|vault|connexion|déconnexion|signed out|sso|token|jeton|domaine bloqué)\b/.test(lower)) {
    return 'security';
  }
  if (/\b(supabase|sync|synchronis|backblaze|b2|sauvegarde|purge|cache|env|serveur|server)\b/.test(lower)) {
    return 'sync';
  }
  if (/\b(paiement|feexpay|facture|invoice|devis|quote|crédit|credit|plan|forfait|tarif|prix|billing|abonnement|pack|crypto)\b/.test(lower)) {
    return 'billing';
  }
  if (/\b(agence|agency|client|marque blanche|white.?label|portail|portal)\b/.test(lower)) {
    return 'agency';
  }
  if (/\b(audit|crawl|pagespeed|lighthouse|cwv|x-ray|score|rapport|report)\b/.test(lower)) {
    return 'audit';
  }
  if (/\b(mot-cl[ée]|keyword|concurrent|competitor|gsc|ga4|bing|yandex|sitemap|robots|schema|seo|faq|locale|local|indexation|diff|rollback)\b/.test(lower)) {
    return 'seo';
  }
  if (/\b(logo|favicon|identit[ée]|identity|page|param[èe]tre|setting|admin|utilisateur|user|r[ôo]le|role|flag|feature|extension|wordpress)\b/.test(lower)) {
    return 'admin';
  }
  if (/\b(profil|profile|compte|account|avatar|photo|email|bienvenue|welcome|langue|devise|currency)\b/.test(lower)) {
    return 'account';
  }
  if (/\b(site|domaine|domain|script|tracking|vérifi)\b/.test(lower)) {
    return 'site';
  }
  return 'system';
}

export function getDefaultNotificationTitle(
  tone: AppNotificationTone,
  category: AppNotificationCategory,
  lang: 'fr' | 'en'
): string {
  const byCategoryFr: Record<AppNotificationCategory, string> = {
    system: tone === 'success' ? 'Action confirmée' : tone === 'error' ? 'Échec de l’action' : tone === 'warning' ? 'Vérification requise' : 'Information',
    admin: tone === 'success' ? 'Configuration enregistrée' : tone === 'error' ? 'Erreur administration' : 'Administration',
    site: tone === 'success' ? 'Site mis à jour' : tone === 'error' ? 'Erreur site' : 'Gestion du site',
    audit: tone === 'success' ? 'Audit terminé' : tone === 'error' ? 'Audit interrompu' : 'Analyse & Audit',
    seo: tone === 'success' ? 'SEO mis à jour' : tone === 'error' ? 'Erreur SEO' : 'Optimisation SEO',
    billing: tone === 'success' ? 'Facturation confirmée' : tone === 'error' ? 'Erreur de paiement' : 'Facturation',
    agency: tone === 'success' ? 'Espace agence mis à jour' : tone === 'error' ? 'Erreur agence' : 'Agence Pro',
    account: tone === 'success' ? 'Compte mis à jour' : tone === 'error' ? 'Erreur compte' : 'Compte utilisateur',
    security: tone === 'success' ? 'Sécurité confirmée' : tone === 'error' ? 'Alerte sécurité' : 'Sécurité',
    sync: tone === 'success' ? 'Synchronisation réussie' : tone === 'error' ? 'Échec de synchronisation' : 'Synchronisation',
  };
  const byCategoryEn: Record<AppNotificationCategory, string> = {
    system: tone === 'success' ? 'Action confirmed' : tone === 'error' ? 'Action failed' : tone === 'warning' ? 'Attention required' : 'Information',
    admin: tone === 'success' ? 'Configuration saved' : tone === 'error' ? 'Admin error' : 'Administration',
    site: tone === 'success' ? 'Site updated' : tone === 'error' ? 'Site error' : 'Site management',
    audit: tone === 'success' ? 'Audit completed' : tone === 'error' ? 'Audit failed' : 'Audit & Analysis',
    seo: tone === 'success' ? 'SEO updated' : tone === 'error' ? 'SEO error' : 'SEO optimization',
    billing: tone === 'success' ? 'Billing confirmed' : tone === 'error' ? 'Payment error' : 'Billing',
    agency: tone === 'success' ? 'Agency updated' : tone === 'error' ? 'Agency error' : 'Agency Pro',
    account: tone === 'success' ? 'Account updated' : tone === 'error' ? 'Account error' : 'Account',
    security: tone === 'success' ? 'Security confirmed' : tone === 'error' ? 'Security alert' : 'Security',
    sync: tone === 'success' ? 'Sync complete' : tone === 'error' ? 'Sync failed' : 'Synchronization',
  };
  return lang === 'fr' ? byCategoryFr[category] : byCategoryEn[category];
}

function defaultDurationMs(tone: AppNotificationTone): number {
  switch (tone) {
    case 'error':
      return 7000;
    case 'warning':
      return 6000;
    case 'success':
      return 4800;
    default:
      return 4500;
  }
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authMeta, setAuthMeta] = useState<AuthContextMeta>({
    authenticated: false,
    lang: 'fr',
  });
  const [notifications, setNotifications] = useState<AppNotificationRecord[]>(() => readLocalCache());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<NotificationSyncStatus>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'local'
  );
  const [storageMode, setStorageMode] = useState<'supabase_live' | 'local_store' | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const senderIdRef = useRef<string>(makeLocalId('tab'));
  const bcRef = useRef<BroadcastChannel | null>(null);
  const seenKeysRef = useRef<Map<string, number>>(new Map());
  const clearEpochRef = useRef(0);
  const [headerBellCount, setHeaderBellCount] = useState(0);
  const authMetaRef = useRef<AuthContextMeta>(authMeta);
  authMetaRef.current = authMeta;

  const registerHeaderBell = useCallback(() => {
    setHeaderBellCount((c) => c + 1);
    return () => {
      setHeaderBellCount((c) => Math.max(0, c - 1));
    };
  }, []);

  const lang: 'fr' | 'en' = authMeta.lang === 'en' ? 'en' : 'fr';

  const setAuthContext = useCallback((next: AuthContextMeta) => {
    setAuthMeta((prev) => {
      if (
        prev.authenticated === next.authenticated &&
        prev.ownerKey === next.ownerKey &&
        prev.role === next.role &&
        prev.lang === next.lang
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const persistList = useCallback((updater: (prev: AppNotificationRecord[]) => AppNotificationRecord[]) => {
    setNotifications((prev) => {
      const next = updater(prev).slice(0, MAX_LOCAL_ITEMS);
      writeLocalCache(next);
      return next;
    });
  }, []);

  const pruneSeenKeys = useCallback(() => {
    const now = Date.now();
    for (const [k, ts] of seenKeysRef.current.entries()) {
      if (now - ts > 15_000) seenKeysRef.current.delete(k);
    }
  }, []);

  const pushToast = useCallback(
    (item: Omit<ToastItem, 'toastId'> & { toastId?: string; dedupeKey?: string }) => {
      pruneSeenKeys();
      const dedupeKey = item.dedupeKey || `${item.tone}:${item.message}`;
      const prevTs = seenKeysRef.current.get(dedupeKey);
      if (prevTs && Date.now() - prevTs < 2500) {
        return;
      }
      seenKeysRef.current.set(dedupeKey, Date.now());
      const toastId = item.toastId || makeLocalId('tst');
      const nextToast: ToastItem = {
        toastId,
        notificationId: item.notificationId,
        title: item.title,
        message: item.message,
        tone: item.tone,
        category: item.category,
        createdAt: item.createdAt,
        durationMs: item.durationMs,
        sticky: item.sticky,
        synced: item.synced,
        action: item.action,
      };
      setToasts((prev) => {
        const filtered = prev.filter(
          (t) => !(t.message === nextToast.message && t.tone === nextToast.tone)
        );
        return [nextToast, ...filtered].slice(0, MAX_VISIBLE_TOASTS);
      });
    },
    [pruneSeenKeys]
  );

  const dismissToast = useCallback((toastId: string) => {
    setToasts((prev) => prev.filter((t) => t.toastId !== toastId));
  }, []);

  const postBroadcast = useCallback((payload: Omit<BroadcastMessage, 'senderId'>) => {
    const msg: BroadcastMessage = { ...payload, senderId: senderIdRef.current };
    try {
      bcRef.current?.postMessage(msg);
    } catch {
      // ignore BroadcastChannel failures
    }
  }, []);

  const mergeRemoteNotification = useCallback(
    (incoming: AppNotificationRecord, opts?: { showToast?: boolean }) => {
      let wasNew = false;
      persistList((prev) => {
        const existingIdx = prev.findIndex(
          (n) =>
            n.id === incoming.id ||
            (incoming.dedupeKey && n.dedupeKey === incoming.dedupeKey)
        );
        if (existingIdx !== -1) {
          const clone = [...prev];
          clone[existingIdx] = { ...clone[existingIdx], ...incoming };
          return clone;
        }
        wasNew = true;
        return [incoming, ...prev].sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
        );
      });
      if (wasNew && opts?.showToast) {
        pushToast({
          notificationId: incoming.id,
          title: incoming.title,
          message: incoming.message,
          tone: incoming.tone,
          category: incoming.category,
          createdAt: incoming.createdAt,
          durationMs: defaultDurationMs(incoming.tone),
          sticky: incoming.tone === 'error',
          synced: true,
          dedupeKey: incoming.dedupeKey || `${incoming.tone}:${incoming.message}`,
        });
      }
    },
    [persistList, pushToast]
  );

  const refresh = useCallback(async () => {
    if (!authMetaRef.current.authenticated) {
      setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'local');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    try {
      setSyncStatus('syncing');
      const res = await api.getNotifications({ limit: 80 });
      if (res.ok && Array.isArray(res.notifications)) {
        persistList(() => res.notifications);
        setStorageMode(res.storageMode);
        setLastSyncedAt(res.syncedAt || new Date().toISOString());
        setSyncStatus('live');
      }
    } catch {
      setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'local');
    }
  }, [persistList]);

  // Listen to browser online/offline transitions
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      if (authMetaRef.current.authenticated) void refresh();
      else setSyncStatus('local');
    };
    const onOffline = () => setSyncStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refresh]);

  // Cross-tab instant BroadcastChannel synchronization
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    try {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bcRef.current = bc;
      bc.onmessage = (event: MessageEvent<BroadcastMessage>) => {
        const data = event.data;
        if (!data || data.senderId === senderIdRef.current) return;
        if (data.type === 'notification:created' && data.notification) {
          mergeRemoteNotification(data.notification, { showToast: Boolean(data.toast) });
        } else if (data.type === 'notification:read' && data.id) {
          persistList((prev) =>
            prev.map((n) => (n.id === data.id ? { ...n, read: true } : n))
          );
        } else if (data.type === 'notification:all_read') {
          persistList((prev) => prev.map((n) => ({ ...n, read: true })));
        } else if (data.type === 'notification:deleted' && data.id) {
          persistList((prev) => prev.filter((n) => n.id !== data.id));
        } else if (data.type === 'notification:cleared') {
          persistList(() => []);
        }
      };
      return () => {
        bc.close();
        bcRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, [mergeRemoteNotification, persistList]);

  // Authenticated server fetch + real-time SSE subscription + visibility re-sync
  useEffect(() => {
    if (!authMeta.authenticated) {
      setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'local');
      setNotifications(readLocalCache());
      return;
    }
    void refresh();
    const unsubscribe = api.subscribeNotifications((event) => {
      setSyncStatus('live');
      setLastSyncedAt(new Date().toISOString());
      if (event.type === 'notification:created' && event.notification) {
        mergeRemoteNotification(event.notification, { showToast: true });
      } else if (event.type === 'notification:read' && event.id) {
        persistList((prev) =>
          prev.map((n) => (n.id === event.id ? { ...n, read: true } : n))
        );
      } else if (event.type === 'notification:all_read') {
        persistList((prev) => prev.map((n) => ({ ...n, read: true })));
      } else if (event.type === 'notification:deleted' && event.id) {
        persistList((prev) => prev.filter((n) => n.id !== event.id));
      } else if (event.type === 'notification:cleared') {
        persistList(() => []);
      }
    });

    const onVisibility = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authMeta.authenticated, authMeta.ownerKey, mergeRemoteNotification, persistList, refresh]);

  const notify = useCallback(
    (rawMessage: string, optionsOrTone?: AppNotificationTone | NotifyOptions) => {
      const message = String(rawMessage || '').trim();
      if (!message) return;

      const opts: NotifyOptions =
        typeof optionsOrTone === 'string'
          ? { tone: optionsOrTone }
          : optionsOrTone || {};

      const currentLang: 'fr' | 'en' = authMetaRef.current.lang === 'en' ? 'en' : 'fr';
      const tone: AppNotificationTone = opts.tone || inferNotificationTone(message);
      const category: AppNotificationCategory = opts.category || inferNotificationCategory(message);
      const title = opts.title || getDefaultNotificationTitle(tone, category, currentLang);
      const persist = opts.persist !== false;
      const nowIso = new Date().toISOString();
      const dedupeKey =
        opts.dedupeKey || `act:${tone}:${category}:${Math.floor(Date.now() / 4000)}:${message.slice(0, 60)}`;
      const localId = makeLocalId('ntf');
      const isAuthed = authMetaRef.current.authenticated;
      const ownerKey = (authMetaRef.current.ownerKey || 'guest').trim().toLowerCase();
      const durationMs = opts.durationMs ?? defaultDurationMs(tone);
      const sticky = Boolean(opts.sticky);

      // Instant optimistic floating confirmation toast
      pushToast({
        toastId: makeLocalId('tst'),
        notificationId: persist ? localId : undefined,
        title,
        message,
        tone,
        category,
        createdAt: nowIso,
        durationMs,
        sticky,
        synced: isAuthed && typeof navigator !== 'undefined' && navigator.onLine,
        action: opts.action,
        dedupeKey,
      });

      if (!persist) return;

      const optimisticRecord: AppNotificationRecord = {
        id: localId,
        ownerKey,
        scope: opts.scope || 'user',
        tone,
        category,
        title,
        message,
        sourceAction: opts.sourceAction,
        siteId: opts.siteId,
        dedupeKey,
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      // Update local history & notify other tabs immediately
      persistList((prev) => {
        const dup = prev.find(
          (n) =>
            (n.dedupeKey && n.dedupeKey === dedupeKey) ||
            (n.message === message &&
              n.tone === tone &&
              Date.now() - Date.parse(n.createdAt) < 4000)
        );
        if (dup) return prev;
        return [optimisticRecord, ...prev];
      });
      postBroadcast({ type: 'notification:created', notification: optimisticRecord, toast: !isAuthed });

      // Persist & synchronize via server API when authenticated
      if (isAuthed) {
        const requestEpoch = clearEpochRef.current;
        api
          .createNotification({
            title,
            message,
            tone,
            category,
            scope: opts.scope,
            sourceAction: opts.sourceAction,
            siteId: opts.siteId,
            dedupeKey,
          })
          .then((res) => {
            if (requestEpoch !== clearEpochRef.current) return;
            if (res.ok && res.notification) {
              persistList((prev) => {
                const idx = prev.findIndex(
                  (n) => n.id === localId || (n.dedupeKey && n.dedupeKey === dedupeKey)
                );
                if (idx === -1) return [res.notification, ...prev];
                const clone = [...prev];
                clone[idx] = res.notification;
                return clone;
              });
              setToasts((prev) =>
                prev.map((t) =>
                  t.notificationId === localId
                    ? { ...t, notificationId: res.notification.id, synced: true }
                    : t
                )
              );
              setLastSyncedAt(new Date().toISOString());
              setSyncStatus('live');
            }
          })
          .catch(() => {
            setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'local');
            setToasts((prev) =>
              prev.map((t) => (t.notificationId === localId ? { ...t, synced: false } : t))
            );
          });
      }
    },
    [persistList, postBroadcast, pushToast]
  );

  const notifyLegacy = useCallback(
    (message: string, isError?: boolean, opts?: Omit<NotifyOptions, 'tone'>) => {
      notify(message, {
        ...opts,
        tone: isError ? 'error' : inferNotificationTone(message) === 'warning' ? 'warning' : 'success',
      });
    },
    [notify]
  );

  const notifyOk = useCallback(
    (message: string, ok?: boolean, opts?: Omit<NotifyOptions, 'tone'>) => {
      notify(message, {
        ...opts,
        tone: ok === false ? 'error' : inferNotificationTone(message) === 'warning' ? 'warning' : 'success',
      });
    },
    [notify]
  );

  const markRead = useCallback(
    async (id: string) => {
      persistList((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      postBroadcast({ type: 'notification:read', id });
      if (authMetaRef.current.authenticated && !isLocalOnlyNotificationId(id)) {
        try {
          await api.markNotificationRead(id);
          setLastSyncedAt(new Date().toISOString());
        } catch {
          // keep optimistic local state
        }
      }
    },
    [persistList, postBroadcast]
  );

  const markAllRead = useCallback(async () => {
    persistList((prev) => prev.map((n) => ({ ...n, read: true })));
    postBroadcast({ type: 'notification:all_read' });
    if (authMetaRef.current.authenticated) {
      try {
        await api.markAllNotificationsRead();
        setLastSyncedAt(new Date().toISOString());
      } catch {
        // keep optimistic local state
      }
    }
  }, [persistList, postBroadcast]);

  const removeNotification = useCallback(
    async (id: string) => {
      persistList((prev) => prev.filter((n) => n.id !== id));
      postBroadcast({ type: 'notification:deleted', id });
      if (authMetaRef.current.authenticated && !isLocalOnlyNotificationId(id)) {
        try {
          await api.deleteNotification(id);
          setLastSyncedAt(new Date().toISOString());
        } catch {
          // keep optimistic local state
        }
      }
    },
    [persistList, postBroadcast]
  );

  const clearAll = useCallback(async () => {
    clearEpochRef.current += 1;
    persistList(() => []);
    postBroadcast({ type: 'notification:cleared' });
    if (authMetaRef.current.authenticated) {
      try {
        await api.clearNotifications();
        setLastSyncedAt(new Date().toISOString());
      } catch {
        // keep optimistic local state
      }
    }
  }, [persistList, postBroadcast]);

  const unreadCount = useMemo(
    () => notifications.reduce((sum, item) => sum + (item.read ? 0 : 1), 0),
    [notifications]
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications,
      toasts,
      unreadCount,
      drawerOpen,
      setDrawerOpen,
      syncStatus,
      storageMode,
      lastSyncedAt,
      lang,
      setAuthContext,
      notify,
      notifyLegacy,
      notifyOk,
      dismissToast,
      markRead,
      markAllRead,
      removeNotification,
      clearAll,
      refresh,
      hasHeaderBell: headerBellCount > 0,
      registerHeaderBell,
    }),
    [
      notifications,
      toasts,
      unreadCount,
      drawerOpen,
      syncStatus,
      storageMode,
      lastSyncedAt,
      lang,
      setAuthContext,
      notify,
      notifyLegacy,
      notifyOk,
      dismissToast,
      markRead,
      markAllRead,
      removeNotification,
      clearAll,
      refresh,
      headerBellCount,
      registerHeaderBell,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider');
  }
  return ctx;
}
