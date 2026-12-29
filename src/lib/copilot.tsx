import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CopilotBriefingPayload,
  CopilotLang,
  CopilotMessage,
  CopilotPermissionSettings,
  CopilotSession,
  CopilotSessionSummary,
  CopilotTone,
  Lang,
} from '../../shared/types';
import { COPILOT_UI_COPY, normalizeCopilotLang } from '../../shared/copilotLang';
import { api } from './api';

const LEGACY_CACHE_KEY = 'gseo_copilot_cache_v1';
const CACHE_PREFIX = 'gseo_copilot_cache_v2_';
const PREDICTIVE_REPLY_CACHE_PREFIX = 'gseo_copilot_pred_v1_';
const PREDICTIVE_REPLY_TTL_MS = 60_000;
const PREDICTIVE_REPLY_MAX = 30;
const COPILOT_BC_CHANNEL = 'gseo_copilot_sync_v1';
const CACHE_SOFT_TTL_MS = 30_000;
const MAX_LOCAL_SESSIONS = 10;

interface PredictiveReplyEntry {
  key: string;
  assistantMessage: CopilotMessage;
  cachedAt: number;
}

function predictiveKeyForOwner(ownerKey?: string): string {
  const clean = String(ownerKey || 'anon').trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  return `${PREDICTIVE_REPLY_CACHE_PREFIX}${clean || 'anon'}`;
}

function isPredictiveCacheEligible(clean: string, hasPendingAction: boolean, etag?: string): boolean {
  if (!etag || hasPendingAction) return false;
  if (clean.length < 3 || clean.length > 180) return false;
  if (/^\/|https?:\/\/|["'«»]|\b[a-z0-9-]+\.[a-z]{2,}\b/i.test(clean)) return false;
  if (
    /\b(audit|crawl|ajoute|ajout|add|cree|create|corrige|fix|apply|appliqu|scan|lance|run|guide|supprime|delete|efface|remove|oui|yes|ok|si|ja|non|no|nein|confirme|confirm|annule|cancel|ouvre|open|deploy|deploie|verifie|verify)\b/i.test(
      clean
    )
  ) {
    return false;
  }
  return true;
}

function buildPredictiveLookupKey(
  etag: string,
  siteId: string | undefined,
  replyLang: CopilotLang,
  clean: string
): string {
  return `${etag}|${siteId || 'none'}|${replyLang}|${clean.toLowerCase().replace(/\s+/g, ' ').slice(0, 120)}`;
}

function readPredictiveReply(ownerKey: string | undefined, lookupKey: string): CopilotMessage | null {
  try {
    const raw = window.sessionStorage.getItem(predictiveKeyForOwner(ownerKey));
    if (!raw) return null;
    const entries = JSON.parse(raw) as PredictiveReplyEntry[];
    if (!Array.isArray(entries)) return null;
    const now = Date.now();
    const match = entries.find((e) => e.key === lookupKey && now - e.cachedAt <= PREDICTIVE_REPLY_TTL_MS);
    return match?.assistantMessage || null;
  } catch {
    return null;
  }
}

function writePredictiveReply(
  ownerKey: string | undefined,
  lookupKey: string,
  assistantMessage: CopilotMessage
) {
  try {
    const storageKey = predictiveKeyForOwner(ownerKey);
    const raw = window.sessionStorage.getItem(storageKey);
    const existing = raw ? (JSON.parse(raw) as PredictiveReplyEntry[]) : [];
    const now = Date.now();
    const filtered = (Array.isArray(existing) ? existing : []).filter(
      (e) => e.key !== lookupKey && now - e.cachedAt <= PREDICTIVE_REPLY_TTL_MS
    );
    filtered.unshift({ key: lookupKey, assistantMessage, cachedAt: now });
    window.sessionStorage.setItem(storageKey, JSON.stringify(filtered.slice(0, PREDICTIVE_REPLY_MAX)));
  } catch {
    // ignore quota errors
  }
}

function clearPredictiveReplyCache(ownerKey?: string) {
  try {
    window.sessionStorage.removeItem(predictiveKeyForOwner(ownerKey));
  } catch {
    // ignore
  }
}

type CopilotSyncEvent = {
  senderId: string;
  ownerKey: string;
  kind: 'session_upsert' | 'session_delete' | 'perms_update' | 'locked_lang';
  session?: CopilotSession;
  sessionId?: string;
  permissions?: CopilotPermissionSettings;
  lockedLang?: CopilotLang | 'auto';
};

interface CopilotLocalCache {
  brandName: string;
  sessions: CopilotSession[];
  sessionSummaries: CopilotSessionSummary[];
  permissions: CopilotPermissionSettings;
  alertsCount: number;
  criticalCount: number;
  etag?: string;
  lockedLang?: CopilotLang | 'auto';
  fetchedAt: number;
}

function cacheKeyForOwner(ownerKey?: string): string {
  const clean = String(ownerKey || 'anon').trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  return `${CACHE_PREFIX}${clean || 'anon'}`;
}

function readLocalCache(ownerKey?: string): CopilotLocalCache | null {
  try {
    const raw = window.localStorage.getItem(cacheKeyForOwner(ownerKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CopilotLocalCache>;
    const sessions = Array.isArray(parsed.sessions) ? parsed.sessions.slice(0, MAX_LOCAL_SESSIONS) : [];
    const sessionSummaries = Array.isArray(parsed.sessionSummaries)
      ? parsed.sessionSummaries.slice(0, MAX_LOCAL_SESSIONS)
      : [];
    return {
      brandName: parsed.brandName || 'Genuis Copilot',
      sessions,
      sessionSummaries,
      permissions: { ...DEFAULT_PERMS, ...(parsed.permissions || {}) },
      alertsCount: Number(parsed.alertsCount || 0),
      criticalCount: Number(parsed.criticalCount || 0),
      etag: typeof parsed.etag === 'string' ? parsed.etag : undefined,
      lockedLang: parsed.lockedLang || 'auto',
      fetchedAt: Number(parsed.fetchedAt || 0),
    };
  } catch {
    return null;
  }
}

function writeLocalCache(ownerKey: string | undefined, data: CopilotLocalCache) {
  try {
    window.localStorage.setItem(
      cacheKeyForOwner(ownerKey),
      JSON.stringify({
        ...data,
        sessions: data.sessions.slice(0, MAX_LOCAL_SESSIONS).map((s) => ({
          ...s,
          messages: s.messages.slice(-24),
        })),
        sessionSummaries: data.sessionSummaries.slice(0, MAX_LOCAL_SESSIONS),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

function clearLocalCache(ownerKey?: string) {
  try {
    window.localStorage.removeItem(LEGACY_CACHE_KEY);
    if (ownerKey) {
      window.localStorage.removeItem(cacheKeyForOwner(ownerKey));
    }
  } catch {
    // ignore
  }
}

function toSummary(s: CopilotSession): CopilotSessionSummary {
  const last = s.messages[s.messages.length - 1];
  return {
    id: s.id,
    ownerKey: s.ownerKey,
    scope: s.scope,
    portalClientId: s.portalClientId,
    siteId: s.siteId,
    title: s.title,
    tone: s.tone,
    preferredReplyLang: s.preferredReplyLang,
    lockedLang: s.lockedLang,
    messageCount: s.messages.length,
    lastMessagePreview: last?.text ? last.text.slice(0, 120) : '',
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

const DEFAULT_PERMS: CopilotPermissionSettings = {
  readAnalytics: true,
  readSearch: true,
  readKeywords: true,
  readAudits: true,
  readRepairs: true,
  readAgency: true,
  proposeActions: true,
  executeSiteCreate: true,
  executeAuditCrawl: true,
  executeKeywords: true,
  executeRepairs: true,
  autoNavigate: true,
  autoReadVoice: false,
  voiceSpeed: 1.0,
  visualGuideEnabled: true,
  dismissedGuides: [],
};

export interface CopilotOnboardingState {
  sitesCount: number;
  trackingActive: boolean;
  hasAudit: boolean;
  keywordsCount: number;
}

interface CopilotContextValue {
  brandName: string;
  dockOpen: boolean;
  setDockOpen: (open: boolean) => void;
  toggleDock: () => void;
  sessions: CopilotSession[];
  sessionSummaries: CopilotSessionSummary[];
  activeSessionId: string | null;
  activeSession: CopilotSession | null;
  messages: CopilotMessage[];
  sessionLoading: boolean;
  permissions: CopilotPermissionSettings;
  tone: CopilotTone;
  setTone: (tone: CopilotTone) => void;
  lockedLang: CopilotLang | 'auto';
  setLockedLang: (lang: CopilotLang | 'auto') => void;
  activeReplyLang: CopilotLang;
  alertsCount: number;
  criticalCount: number;
  sending: boolean;
  actionBusyId: string | null;
  briefing: CopilotBriefingPayload | null;
  briefingLoading: boolean;
  error: string;
  lastSpokenCandidate: { id: string; text: string; lang?: CopilotLang } | null;
  activeView: string;
  activeGuideId: string | null;
  activeGuideStepIndex: number;
  guideCompleted: boolean;
  onboarding: CopilotOnboardingState;
  refreshState: (force?: boolean) => Promise<void>;
  loadSessionMessages: (sessionId: string, since?: string) => Promise<void>;
  selectSession: (id: string | null) => void;
  startNewSession: () => void;
  deleteSession: (id: string) => Promise<void>;
  sendMessage: (text: string, inputKind?: 'text' | 'voice') => Promise<void>;
  confirmAction: (actionId: string) => Promise<void>;
  cancelAction: (actionId: string) => Promise<void>;
  updatePermissions: (patch: Partial<CopilotPermissionSettings>) => Promise<void>;
  fetchBriefing: () => Promise<CopilotBriefingPayload | null>;
  navigateTo: (view: string, siteId?: string) => void;
  startGuide: (guideId: string, navigateView?: string) => void;
  nextGuideStep: (totalSteps?: number) => void;
  stopGuide: () => void;
  dismissGuide: (guideId: string) => Promise<void>;
  clearError: () => void;
}

const CopilotContext = createContext<CopilotContextValue | null>(null);

interface CopilotProviderProps {
  children: React.ReactNode;
  authenticated: boolean;
  ownerKey?: string;
  lang: Lang;
  currency?: string;
  activeView: string;
  activeSiteId?: string;
  activeSiteLanguage?: string;
  onboarding?: CopilotOnboardingState;
  onNavigate: (view: string, siteId?: string) => void;
  onDataChanged: () => void;
}

export function CopilotProvider({
  children,
  authenticated,
  ownerKey,
  lang,
  currency,
  activeView,
  activeSiteId,
  activeSiteLanguage,
  onboarding,
  onNavigate,
  onDataChanged,
}: CopilotProviderProps) {
  const [brandName, setBrandName] = useState('Genuis Copilot');
  const [dockOpen, setDockOpen] = useState(false);
  const [sessions, setSessions] = useState<CopilotSession[]>([]);
  const [sessionSummaries, setSessionSummaries] = useState<CopilotSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [permissions, setPermissions] = useState<CopilotPermissionSettings>(DEFAULT_PERMS);
  const [tone, setTone] = useState<CopilotTone>('simple');
  const [lockedLang, setLockedLangState] = useState<CopilotLang | 'auto'>('auto');
  const [alertsCount, setAlertsCount] = useState(0);
  const [criticalCount, setCriticalCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [briefing, setBriefing] = useState<CopilotBriefingPayload | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastSpokenCandidate, setLastSpokenCandidate] = useState<{
    id: string;
    text: string;
    lang?: CopilotLang;
  } | null>(null);
  const [activeGuideId, setActiveGuideId] = useState<string | null>(null);
  const [activeGuideStepIndex, setActiveGuideStepIndex] = useState(0);
  const [guideCompleted, setGuideCompleted] = useState(false);
  const guideCompleteTimerRef = useRef<number | null>(null);
  const etagRef = useRef<string | undefined>(undefined);
  const sessionEtagsRef = useRef<Record<string, string>>({});
  const briefingEtagRef = useRef<string | undefined>(undefined);
  const lastFetchedAtRef = useRef<number>(0);
  const loadedSessionIdsRef = useRef<Set<string>>(new Set());
  const prevOwnerRef = useRef<string | undefined>(ownerKey);
  const senderIdRef = useRef<string>(`tab_${Math.random().toString(36).slice(2, 10)}`);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);

  const safeOnboarding: CopilotOnboardingState = onboarding || {
    sitesCount: 0,
    trackingActive: false,
    hasAudit: false,
    keywordsCount: 0,
  };

  const broadcastSync = useCallback(
    (ev: Omit<CopilotSyncEvent, 'senderId' | 'ownerKey'>) => {
      try {
        broadcastChannelRef.current?.postMessage({
          ...ev,
          senderId: senderIdRef.current,
          ownerKey: String(ownerKey || 'anon').trim().toLowerCase() || 'anon',
        } satisfies CopilotSyncEvent);
      } catch {
        // ignore closed or unsupported BroadcastChannel
      }
    },
    [ownerKey]
  );

  const persistSnapshot = useCallback(
    (patch: Partial<CopilotLocalCache>) => {
      const next: CopilotLocalCache = {
        brandName: patch.brandName ?? brandName,
        sessions: patch.sessions ?? sessions,
        sessionSummaries: patch.sessionSummaries ?? sessionSummaries,
        permissions: patch.permissions ?? permissions,
        alertsCount: patch.alertsCount ?? alertsCount,
        criticalCount: patch.criticalCount ?? criticalCount,
        etag: patch.etag ?? etagRef.current,
        lockedLang: patch.lockedLang ?? lockedLang,
        fetchedAt: patch.fetchedAt ?? lastFetchedAtRef.current ?? Date.now(),
      };
      writeLocalCache(ownerKey, next);
    },
    [alertsCount, brandName, criticalCount, lockedLang, ownerKey, permissions, sessionSummaries, sessions]
  );

  const setLockedLang = useCallback(
    (nextLang: CopilotLang | 'auto') => {
      setLockedLangState(nextLang);
      briefingEtagRef.current = undefined;
      persistSnapshot({ lockedLang: nextLang });
      broadcastSync({ kind: 'locked_lang', lockedLang: nextLang });
    },
    [broadcastSync, persistSnapshot]
  );

  // Lazy-load full messages for one session (with optional delta ?since= timestamp and ETag 304)
  const loadSessionMessages = useCallback(
    async (sessionId: string, since?: string) => {
      if (!authenticated || !sessionId) return;
      setSessionLoading(true);
      try {
        const cachedEtag = since ? undefined : sessionEtagsRef.current[sessionId];
        const res = await api.getCopilotSessionMessages(sessionId, since, cachedEtag);
        if (res.ok && res.notModified) {
          loadedSessionIdsRef.current.add(sessionId);
          return;
        }
        if (res.ok && res.session) {
          const remoteSession = res.session;
          if (res.etag && !since) {
            sessionEtagsRef.current[sessionId] = res.etag;
          }
          loadedSessionIdsRef.current.add(sessionId);
          setSessions((prev) => {
            const existing = prev.find((s) => s.id === sessionId);
            let mergedSession: CopilotSession;
            if (res.isDelta && existing) {
              const knownIds = new Set(existing.messages.map((m) => m.id));
              const newMsgs = remoteSession.messages.filter((m) => !knownIds.has(m.id));
              mergedSession = {
                ...remoteSession,
                messages: [...existing.messages, ...newMsgs],
              };
            } else {
              mergedSession = remoteSession;
            }
            const others = prev.filter((s) => s.id !== sessionId);
            const nextList = [mergedSession, ...others].slice(0, MAX_LOCAL_SESSIONS);
            persistSnapshot({ sessions: nextList });
            return nextList;
          });
        }
      } catch {
        // silent fallback to cached session
      } finally {
        setSessionLoading(false);
      }
    },
    [authenticated, persistSnapshot]
  );

  const refreshState = useCallback(
    async (force = false) => {
      if (!authenticated) return;
      if (!force && lastFetchedAtRef.current > 0 && Date.now() - lastFetchedAtRef.current < CACHE_SOFT_TTL_MS) {
        return;
      }
      try {
        // Always boot/poll with lite=1 for minimal Supabase & server egress
        const res = await api.getCopilotState(etagRef.current, true);
        if (res.ok && res.notModified) {
          lastFetchedAtRef.current = Date.now();
          return;
        }
        if (res.ok) {
          const nextBrand = res.brandName || 'Genuis Copilot';
          const nextPerms = { ...DEFAULT_PERMS, ...(res.permissions || {}) };
          const nextAlerts = res.alertsCount || 0;
          const nextCrit = res.criticalCount || 0;
          const nextSummaries = Array.isArray(res.sessionSummaries)
            ? res.sessionSummaries
            : (res.sessions || []).map(toSummary);

          setBrandName(nextBrand);
          setPermissions(nextPerms);
          setAlertsCount(nextAlerts);
          setCriticalCount(nextCrit);
          setSessionSummaries(nextSummaries);
          etagRef.current = res.etag;
          lastFetchedAtRef.current = Date.now();

          setActiveSessionId((prev) => {
            if (prev && nextSummaries.some((s) => s.id === prev)) return prev;
            return nextSummaries[0]?.id || null;
          });

          // If lite endpoint returned no sessions array, keep cached full sessions that still exist
          const validIds = new Set(nextSummaries.map((s) => s.id));
          setSessions((prev) => {
            const nextSessions =
              res.sessions && res.sessions.length > 0
                ? res.sessions
                : prev.filter((s) => validIds.has(s.id));
            writeLocalCache(ownerKey, {
              brandName: nextBrand,
              sessions: nextSessions,
              sessionSummaries: nextSummaries,
              permissions: nextPerms,
              alertsCount: nextAlerts,
              criticalCount: nextCrit,
              etag: res.etag,
              lockedLang,
              fetchedAt: lastFetchedAtRef.current,
            });
            return nextSessions;
          });
        }
      } catch {
        // silent background refresh
      }
    },
    [authenticated, lockedLang, ownerKey]
  );

  // Clear old owner cache if user switches accounts or logs out
  useEffect(() => {
    if (prevOwnerRef.current && prevOwnerRef.current !== ownerKey) {
      clearLocalCache(prevOwnerRef.current);
      clearPredictiveReplyCache(prevOwnerRef.current);
      loadedSessionIdsRef.current.clear();
      etagRef.current = undefined;
      sessionEtagsRef.current = {};
      briefingEtagRef.current = undefined;
      lastFetchedAtRef.current = 0;
    }
    prevOwnerRef.current = ownerKey;
  }, [ownerKey]);

  // Reset briefing ETag when workspace site or display language changes
  useEffect(() => {
    briefingEtagRef.current = undefined;
  }, [activeSiteId, activeSiteLanguage, lang, lockedLang]);

  useEffect(() => {
    if (!authenticated) {
      setSessions([]);
      setSessionSummaries([]);
      setActiveSessionId(null);
      setBriefing(null);
      setAlertsCount(0);
      setCriticalCount(0);
      setLockedLangState('auto');
      etagRef.current = undefined;
      sessionEtagsRef.current = {};
      briefingEtagRef.current = undefined;
      lastFetchedAtRef.current = 0;
      loadedSessionIdsRef.current.clear();
      clearLocalCache(ownerKey);
      clearPredictiveReplyCache(ownerKey);
      return;
    }
    const cached = readLocalCache(ownerKey);
    if (cached) {
      setBrandName(cached.brandName);
      setSessions(cached.sessions);
      setSessionSummaries(
        cached.sessionSummaries.length > 0 ? cached.sessionSummaries : cached.sessions.map(toSummary)
      );
      setPermissions(cached.permissions);
      setAlertsCount(cached.alertsCount);
      setCriticalCount(cached.criticalCount);
      setLockedLangState(cached.lockedLang || 'auto');
      etagRef.current = cached.etag;
      lastFetchedAtRef.current = cached.fetchedAt;
      setActiveSessionId(
        (prev) => prev || cached.sessionSummaries[0]?.id || cached.sessions[0]?.id || null
      );
    }
    refreshState(Boolean(!cached));
  }, [authenticated, ownerKey, refreshState]);

  // Cross-tab instant cache synchronization via BroadcastChannel (zero extra HTTP/Supabase reads)
  useEffect(() => {
    if (!authenticated || typeof BroadcastChannel === 'undefined') return;
    const normalizedOwner = String(ownerKey || 'anon').trim().toLowerCase() || 'anon';
    const channel = new BroadcastChannel(COPILOT_BC_CHANNEL);
    broadcastChannelRef.current = channel;
    channel.onmessage = (event: MessageEvent<CopilotSyncEvent>) => {
      const ev = event.data;
      if (!ev || ev.senderId === senderIdRef.current || ev.ownerKey !== normalizedOwner) return;
      if (ev.kind === 'session_upsert' && ev.session) {
        const remote = ev.session;
        loadedSessionIdsRef.current.add(remote.id);
        delete sessionEtagsRef.current[remote.id];
        etagRef.current = undefined;
        setSessions((prev) => {
          const next = [remote, ...prev.filter((s) => s.id !== remote.id)].slice(0, MAX_LOCAL_SESSIONS);
          setSessionSummaries((prevSum) => {
            const nextSum = [toSummary(remote), ...prevSum.filter((s) => s.id !== remote.id)].slice(
              0,
              MAX_LOCAL_SESSIONS
            );
            persistSnapshot({ sessions: next, sessionSummaries: nextSum, fetchedAt: Date.now() });
            return nextSum;
          });
          return next;
        });
      } else if (ev.kind === 'session_delete' && ev.sessionId) {
        const removedId = ev.sessionId;
        loadedSessionIdsRef.current.delete(removedId);
        delete sessionEtagsRef.current[removedId];
        etagRef.current = undefined;
        setSessions((prev) => {
          const next = prev.filter((s) => s.id !== removedId);
          setSessionSummaries((prevSum) => {
            const nextSum = prevSum.filter((s) => s.id !== removedId);
            persistSnapshot({ sessions: next, sessionSummaries: nextSum, fetchedAt: Date.now() });
            return nextSum;
          });
          return next;
        });
        setActiveSessionId((prev) => (prev === removedId ? null : prev));
      } else if (ev.kind === 'perms_update' && ev.permissions) {
        const nextPerms = { ...DEFAULT_PERMS, ...ev.permissions };
        etagRef.current = undefined;
        setPermissions(nextPerms);
        persistSnapshot({ permissions: nextPerms });
      } else if (ev.kind === 'locked_lang' && ev.lockedLang) {
        briefingEtagRef.current = undefined;
        setLockedLangState(ev.lockedLang);
        persistSnapshot({ lockedLang: ev.lockedLang });
      }
    };
    return () => {
      if (broadcastChannelRef.current === channel) {
        broadcastChannelRef.current = null;
      }
      channel.close();
    };
  }, [authenticated, ownerKey, persistSnapshot]);

  // Smart visibility refresh guard: never poll hidden tabs; refresh softly when tab regains focus after TTL
  useEffect(() => {
    if (!authenticated || typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.hidden) return;
      if (Date.now() - lastFetchedAtRef.current > CACHE_SOFT_TTL_MS) {
        void refreshState(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [authenticated, refreshState]);

  // Authenticated SSE invalidation stream: instant state & cache invalidation without blind polling
  useEffect(() => {
    if (!authenticated) return;
    return api.subscribeCopilotEvents((ev) => {
      if (ev.kind === 'site_updated' || ev.kind === 'owner_updated') {
        etagRef.current = undefined;
        briefingEtagRef.current = undefined;
        clearPredictiveReplyCache(ownerKey);
        void refreshState(true);
      }
    });
  }, [authenticated, ownerKey, refreshState]);

  // Lazily fetch active session messages when dock opens or active session changes
  useEffect(() => {
    if (!authenticated || !dockOpen || !activeSessionId) return;
    if (loadedSessionIdsRef.current.has(activeSessionId)) return;
    const cached = sessions.find((s) => s.id === activeSessionId);
    const lastCreatedAt = cached?.messages[cached.messages.length - 1]?.createdAt;
    const summary = sessionSummaries.find((s) => s.id === activeSessionId);
    if (cached && summary && cached.messages.length >= summary.messageCount) {
      loadedSessionIdsRef.current.add(activeSessionId);
      return;
    }
    void loadSessionMessages(activeSessionId, cached && lastCreatedAt ? lastCreatedAt : undefined);
  }, [activeSessionId, authenticated, dockOpen, loadSessionMessages, sessionSummaries, sessions]);

  useEffect(() => {
    return () => {
      if (guideCompleteTimerRef.current) window.clearTimeout(guideCompleteTimerRef.current);
    };
  }, []);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || null,
    [sessions, activeSessionId]
  );

  const messages = activeSession?.messages || [];

  const siteBaselineLang: CopilotLang = useMemo(
    () =>
      activeSiteLanguage
        ? normalizeCopilotLang(activeSiteLanguage, lang)
        : normalizeCopilotLang(lang, 'fr'),
    [activeSiteLanguage, lang]
  );

  const activeReplyLang: CopilotLang = useMemo(() => {
    if (lockedLang !== 'auto') return lockedLang;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant' && messages[i].detectedLang) {
        return normalizeCopilotLang(messages[i].detectedLang, siteBaselineLang);
      }
    }
    if (activeSession?.preferredReplyLang) {
      return normalizeCopilotLang(activeSession.preferredReplyLang, siteBaselineLang);
    }
    return siteBaselineLang;
  }, [activeSession?.preferredReplyLang, lockedLang, messages, siteBaselineLang]);

  const upsertLocalSession = useCallback(
    (nextSession: CopilotSession) => {
      loadedSessionIdsRef.current.add(nextSession.id);
      delete sessionEtagsRef.current[nextSession.id];
      setSessions((prev) => {
        const others = prev.filter((s) => s.id !== nextSession.id);
        const merged = [nextSession, ...others].slice(0, MAX_LOCAL_SESSIONS);
        setSessionSummaries((prevSum) => {
          const otherSum = prevSum.filter((s) => s.id !== nextSession.id);
          const mergedSum = [toSummary(nextSession), ...otherSum].slice(0, MAX_LOCAL_SESSIONS);
          writeLocalCache(ownerKey, {
            brandName,
            sessions: merged,
            sessionSummaries: mergedSum,
            permissions,
            alertsCount,
            criticalCount,
            etag: etagRef.current,
            lockedLang,
            fetchedAt: Date.now(),
          });
          return mergedSum;
        });
        return merged;
      });
      setActiveSessionId(nextSession.id);
      broadcastSync({ kind: 'session_upsert', session: nextSession });
    },
    [alertsCount, brandName, broadcastSync, criticalCount, lockedLang, ownerKey, permissions]
  );

  const selectSession = useCallback(
    (id: string | null) => {
      setActiveSessionId(id);
      if (id && !loadedSessionIdsRef.current.has(id)) {
        void loadSessionMessages(id);
      }
    },
    [loadSessionMessages]
  );

  const startGuide = useCallback(
    (guideId: string, navigateView?: string) => {
      if (permissions.visualGuideEnabled === false) return;
      if (guideCompleteTimerRef.current) {
        window.clearTimeout(guideCompleteTimerRef.current);
        guideCompleteTimerRef.current = null;
      }
      setGuideCompleted(false);
      if (navigateView && navigateView !== activeView) {
        onNavigate(navigateView, activeSiteId);
      }
      setActiveGuideId(guideId);
      setActiveGuideStepIndex(0);
    },
    [activeSiteId, activeView, onNavigate, permissions.visualGuideEnabled]
  );

  const sendMessage = useCallback(
    async (text: string, inputKind: 'text' | 'voice' = 'text') => {
      const clean = text.trim();
      if (!clean || sending || !authenticated) return;

      // Client-side instant reflex (<1ms): launch GPS visual guide immediately on /guide commands
      if (
        /^(\/guide|guide[\s-]?moi|montre[\s-]?moi|guide\s+me|show\s+me|guiame|zeig\s+mir)\b/i.test(clean) &&
        permissions.visualGuideEnabled !== false
      ) {
        const knownGuideViews = [
          'onboarding',
          'overview',
          'analytics',
          'searchControl',
          'audit',
          'run_audit',
          'keywords',
          'pricing',
          'integrations',
          'innovations',
          'agencyHome',
        ];
        const targetGuide = knownGuideViews.includes(activeView) ? activeView : 'overview';
        startGuide(targetGuide);
      }

      // Client-side predictive read-only reply cache: 0 ms / 0 bytes Supabase & server egress
      const currentEtag = etagRef.current;
      const hasPendingAction = messages.some((m) => m.pendingAction?.status === 'pending');
      const cacheEligible = isPredictiveCacheEligible(clean, hasPendingAction, currentEtag);
      const predictiveLookupKey =
        cacheEligible && currentEtag
          ? buildPredictiveLookupKey(currentEtag, activeSiteId, activeReplyLang, clean)
          : '';
      if (predictiveLookupKey) {
        const cachedAssistant = readPredictiveReply(ownerKey, predictiveLookupKey);
        if (cachedAssistant) {
          const nowIso = new Date().toISOString();
          const localUserMsg: CopilotMessage = {
            id: `cm_cache_${Date.now()}`,
            role: 'user',
            text: clean,
            inputKind,
            tone,
            createdAt: nowIso,
          };
          const localAstMsg: CopilotMessage = {
            ...cachedAssistant,
            id: `ast_cache_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            createdAt: nowIso,
          };
          const targetSession: CopilotSession = activeSession
            ? {
                ...activeSession,
                messages: [...activeSession.messages, localUserMsg, localAstMsg],
                updatedAt: nowIso,
              }
            : {
                id: `tmp_cache_${Date.now()}`,
                ownerKey: ownerKey || 'local',
                scope: 'workspace',
                siteId: activeSiteId,
                title: clean.slice(0, 48),
                tone,
                preferredReplyLang: activeReplyLang,
                messages: [localUserMsg, localAstMsg],
                createdAt: nowIso,
                updatedAt: nowIso,
              };
          upsertLocalSession(targetSession);
          if (localAstMsg.spokenSummary) {
            setLastSpokenCandidate({
              id: localAstMsg.id,
              text: localAstMsg.spokenSummary,
              lang: localAstMsg.detectedLang,
            });
          }
          return;
        }
      }

      setSending(true);
      setError('');

      const clientMsgId = `cm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const optimisticMsg: CopilotMessage = {
        id: clientMsgId,
        role: 'user',
        text: clean,
        inputKind,
        tone,
        createdAt: new Date().toISOString(),
      };

      // Optimistic user bubble for instant perceived speed
      const tempSessionId = activeSessionId || `tmp_${clientMsgId}`;
      if (activeSessionId) {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSessionId ? { ...s, messages: [...s.messages, optimisticMsg] } : s
          )
        );
      } else {
        setSessions((prev) => [
          {
            id: tempSessionId,
            ownerKey: ownerKey || 'local',
            scope: 'workspace',
            title: clean.slice(0, 48),
            tone,
            messages: [optimisticMsg],
            createdAt: optimisticMsg.createdAt,
            updatedAt: optimisticMsg.createdAt,
          },
          ...prev,
        ]);
        setActiveSessionId(tempSessionId);
      }

      try {
        const res = await api.sendCopilotMessage({
          sessionId: activeSessionId && !activeSessionId.startsWith('tmp_') ? activeSessionId : undefined,
          siteId: activeSiteId,
          activeView,
          message: clean,
          lang: activeReplyLang || siteBaselineLang,
          lockedLang,
          clientMsgId,
          tone,
          inputKind,
          currency,
        });
        if (res.session) {
          // Drop temporary optimistic session if backend created real session id
          if (tempSessionId.startsWith('tmp_')) {
            setSessions((prev) => prev.filter((s) => s.id !== tempSessionId));
          }
          upsertLocalSession(res.session);
          etagRef.current = undefined;
          if (
            predictiveLookupKey &&
            res.assistantMessage &&
            !res.action &&
            !res.autoResolved &&
            !res.error
          ) {
            writePredictiveReply(ownerKey, predictiveLookupKey, res.assistantMessage);
          }
        }
        if (res.assistantMessage?.spokenSummary) {
          setLastSpokenCandidate({
            id: res.assistantMessage.id,
            text: res.assistantMessage.spokenSummary,
            lang: res.assistantMessage.detectedLang,
          });
        }
        if (res.autoResolved === 'executed') {
          clearPredictiveReplyCache(ownerKey);
          onDataChanged();
          refreshState(true);
          if (res.autoNavigate && res.navigation?.view) {
            onNavigate(res.navigation.view, res.navigation.siteId);
          }
        } else if (res.autoResolved === 'failed' && res.error) {
          setError(res.assistantMessage?.text || res.error);
        }
      } catch (err) {
        // Roll back optimistic bubble on failure
        setSessions((prev) =>
          prev
            .filter((s) => s.id !== tempSessionId || !tempSessionId.startsWith('tmp_'))
            .map((s) =>
              s.id === activeSessionId
                ? { ...s, messages: s.messages.filter((m) => m.id !== clientMsgId) }
                : s
            )
        );
        if (tempSessionId.startsWith('tmp_')) setActiveSessionId(null);
        const ui = COPILOT_UI_COPY[activeReplyLang] || COPILOT_UI_COPY.fr;
        setError(err instanceof Error ? err.message || ui.offlineError : ui.offlineError);
      } finally {
        setSending(false);
      }
    },
    [
      activeReplyLang,
      activeSession,
      activeSessionId,
      activeSiteId,
      activeView,
      authenticated,
      currency,
      lockedLang,
      messages,
      onDataChanged,
      onNavigate,
      ownerKey,
      permissions.visualGuideEnabled,
      refreshState,
      sending,
      siteBaselineLang,
      startGuide,
      tone,
      upsertLocalSession,
    ]
  );

  const confirmAction = useCallback(
    async (actionId: string) => {
      if (actionBusyId || !authenticated) return;
      setActionBusyId(actionId);
      setError('');
      try {
        const res = await api.confirmCopilotAction(actionId, activeReplyLang || lang);
        if (res.session) {
          upsertLocalSession(res.session);
          etagRef.current = undefined;
        }
        if (res.resultMessage?.spokenSummary) {
          setLastSpokenCandidate({
            id: res.resultMessage.id,
            text: res.resultMessage.spokenSummary,
            lang: res.resultMessage.detectedLang,
          });
        }
        if (res.ok) {
          clearPredictiveReplyCache(ownerKey);
          onDataChanged();
          refreshState(true);
          if (res.autoNavigate && res.navigation?.view) {
            onNavigate(res.navigation.view, res.navigation.siteId);
          }
        } else if (res.error) {
          setError(res.resultMessage?.text || res.error);
        }
      } catch (err) {
        const ui = COPILOT_UI_COPY[activeReplyLang] || COPILOT_UI_COPY.fr;
        setError(err instanceof Error ? err.message || ui.offlineError : ui.offlineError);
      } finally {
        setActionBusyId(null);
      }
    },
    [actionBusyId, activeReplyLang, authenticated, lang, onDataChanged, onNavigate, ownerKey, refreshState, upsertLocalSession]
  );

  const cancelAction = useCallback(
    async (actionId: string) => {
      if (actionBusyId || !authenticated) return;
      setActionBusyId(actionId);
      try {
        const res = await api.cancelCopilotAction(actionId, activeReplyLang || lang);
        if (res.session) {
          upsertLocalSession(res.session);
          etagRef.current = undefined;
        }
      } catch {
        // ignore
      } finally {
        setActionBusyId(null);
      }
    },
    [actionBusyId, activeReplyLang, authenticated, lang, upsertLocalSession]
  );

  const updatePermissions = useCallback(
    async (patch: Partial<CopilotPermissionSettings>) => {
      setPermissions((prev) => {
        const next = { ...prev, ...patch };
        persistSnapshot({ permissions: next });
        broadcastSync({ kind: 'perms_update', permissions: next });
        return next;
      });
      etagRef.current = undefined;
      if (!authenticated) return;
      try {
        const res = await api.updateCopilotPermissions(patch);
        if (res.ok && res.permissions) {
          setPermissions(res.permissions);
          persistSnapshot({ permissions: res.permissions });
          broadcastSync({ kind: 'perms_update', permissions: res.permissions });
        }
      } catch {
        // silent rollback on next refresh
      }
    },
    [authenticated, broadcastSync, persistSnapshot]
  );

  const fetchBriefing = useCallback(async () => {
    if (!authenticated) return null;
    setBriefingLoading(true);
    try {
      const targetLang = lockedLang !== 'auto' ? lockedLang : siteBaselineLang;
      const res = await api.getCopilotBriefing(activeSiteId, targetLang, briefingEtagRef.current);
      if (res.ok && res.notModified && briefing) {
        return briefing;
      }
      if (res.ok && res.briefing) {
        if (res.etag) briefingEtagRef.current = res.etag;
        setBriefing(res.briefing);
        setLastSpokenCandidate({
          id: `brief_${res.briefing.generatedAt}`,
          text: res.briefing.spokenScript,
          lang: targetLang,
        });
        return res.briefing;
      }
      return null;
    } catch {
      return null;
    } finally {
      setBriefingLoading(false);
    }
  }, [activeSiteId, authenticated, briefing, lockedLang, siteBaselineLang]);

  const deleteSession = useCallback(
    async (id: string) => {
      loadedSessionIdsRef.current.delete(id);
      delete sessionEtagsRef.current[id];
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        setSessionSummaries((prevSum) => {
          const nextSum = prevSum.filter((s) => s.id !== id);
          persistSnapshot({ sessions: next, sessionSummaries: nextSum });
          return nextSum;
        });
        return next;
      });
      etagRef.current = undefined;
      if (activeSessionId === id) setActiveSessionId(null);
      broadcastSync({ kind: 'session_delete', sessionId: id });
      if (!authenticated) return;
      await api.deleteCopilotSession(id).catch(() => {});
    },
    [activeSessionId, authenticated, broadcastSync, persistSnapshot]
  );

  const stopGuide = useCallback(() => {
    setActiveGuideId(null);
    setActiveGuideStepIndex(0);
  }, []);

  const triggerGuideCompleted = useCallback(() => {
    setActiveGuideId(null);
    setActiveGuideStepIndex(0);
    setGuideCompleted(true);
    if (guideCompleteTimerRef.current) window.clearTimeout(guideCompleteTimerRef.current);
    guideCompleteTimerRef.current = window.setTimeout(() => {
      setGuideCompleted(false);
      guideCompleteTimerRef.current = null;
    }, 2200);
  }, []);

  const nextGuideStep = useCallback(
    (totalSteps?: number) => {
      setActiveGuideStepIndex((prev) => {
        const next = prev + 1;
        if (typeof totalSteps === 'number' && totalSteps > 0 && next >= totalSteps) {
          window.setTimeout(triggerGuideCompleted, 0);
          return prev;
        }
        return next;
      });
    },
    [triggerGuideCompleted]
  );

  const dismissGuide = useCallback(
    async (guideId: string) => {
      stopGuide();
      const nextDismissed = Array.from(new Set([...(permissions.dismissedGuides || []), guideId]));
      await updatePermissions({ dismissedGuides: nextDismissed });
    },
    [permissions.dismissedGuides, stopGuide, updatePermissions]
  );

  const value: CopilotContextValue = {
    brandName,
    dockOpen,
    setDockOpen,
    toggleDock: () => setDockOpen((v) => !v),
    sessions,
    sessionSummaries,
    activeSessionId,
    activeSession,
    messages,
    sessionLoading,
    permissions,
    tone,
    setTone,
    lockedLang,
    setLockedLang,
    activeReplyLang,
    alertsCount,
    criticalCount,
    sending,
    actionBusyId,
    briefing,
    briefingLoading,
    error,
    lastSpokenCandidate,
    activeView,
    activeGuideId,
    activeGuideStepIndex,
    guideCompleted,
    onboarding: safeOnboarding,
    refreshState,
    loadSessionMessages,
    selectSession,
    startNewSession: () => setActiveSessionId(null),
    deleteSession,
    sendMessage,
    confirmAction,
    cancelAction,
    updatePermissions,
    fetchBriefing,
    navigateTo: onNavigate,
    startGuide,
    nextGuideStep,
    stopGuide,
    dismissGuide,
    clearError: () => setError(''),
  };

  return <CopilotContext.Provider value={value}>{children}</CopilotContext.Provider>;
}

export function useCopilot() {
  const ctx = useContext(CopilotContext);
  if (!ctx) throw new Error('useCopilot must be used inside CopilotProvider');
  return ctx;
}
