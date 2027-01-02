import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Cloud,
  CloudOff,
  History,
  Info,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AppNotificationCategory, AppNotificationTone } from '../../shared/types';
import { useNotifications, type ToastItem } from '../lib/notifications';

const CATEGORY_LABELS: Record<AppNotificationCategory, { fr: string; en: string }> = {
  system: { fr: 'Système', en: 'System' },
  admin: { fr: 'Administration', en: 'Admin' },
  site: { fr: 'Site', en: 'Site' },
  audit: { fr: 'Audit', en: 'Audit' },
  seo: { fr: 'SEO', en: 'SEO' },
  billing: { fr: 'Facturation', en: 'Billing' },
  agency: { fr: 'Agence', en: 'Agency' },
  account: { fr: 'Compte', en: 'Account' },
  security: { fr: 'Sécurité', en: 'Security' },
  sync: { fr: 'Synchronisation', en: 'Sync' },
};

function getToneVisuals(tone: AppNotificationTone) {
  switch (tone) {
    case 'success':
      return {
        Icon: CheckCircle2,
        surface:
          'border-emerald-200/90 dark:border-emerald-800/70 bg-white/95 dark:bg-[#0F1623]/95',
        iconBox:
          'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400',
        bar: 'bg-emerald-500/80 dark:bg-emerald-400/80',
        labelFr: 'Confirmé',
        labelEn: 'Confirmed',
      };
    case 'error':
      return {
        Icon: AlertCircle,
        surface:
          'border-rose-200/90 dark:border-rose-800/70 bg-white/95 dark:bg-[#0F1623]/95',
        iconBox: 'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400',
        bar: 'bg-rose-500/80 dark:bg-rose-400/80',
        labelFr: 'Erreur',
        labelEn: 'Error',
      };
    case 'warning':
      return {
        Icon: AlertTriangle,
        surface:
          'border-amber-200/90 dark:border-amber-800/70 bg-white/95 dark:bg-[#0F1623]/95',
        iconBox:
          'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400',
        bar: 'bg-amber-500/80 dark:bg-amber-400/80',
        labelFr: 'Attention',
        labelEn: 'Warning',
      };
    default:
      return {
        Icon: Info,
        surface:
          'border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-[#0F1623]/95',
        iconBox: 'bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-400',
        bar: 'bg-teal-500/80 dark:bg-teal-400/80',
        labelFr: 'Information',
        labelEn: 'Info',
      };
  }
}

function formatRelativeTime(iso: string, lang: 'fr' | 'en'): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return lang === 'fr' ? 'À l’instant' : 'Just now';
  if (diffSec < 60) return lang === 'fr' ? `Il y a ${diffSec} s` : `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'fr' ? `Il y a ${diffMin} min` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'fr' ? `Il y a ${diffHr} h` : `${diffHr}h ago`;
  try {
    return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-US', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

const ToastCard: React.FC<{
  item: ToastItem;
  lang: 'fr' | 'en';
  onDismiss: (id: string) => void;
  onOpenHistory: () => void;
}> = ({ item, lang, onDismiss, onOpenHistory }) => {
  const [paused, setPaused] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const remainingRef = useRef(item.durationMs);
  const startedAtRef = useRef(Date.now());
  const visual = getToneVisuals(item.tone);
  const Icon = visual.Icon;
  const categoryLabel = CATEGORY_LABELS[item.category]?.[lang] || CATEGORY_LABELS.system[lang];

  useEffect(() => {
    if (item.sticky || paused) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(item.toastId);
    }, Math.max(400, remainingRef.current));
    return () => {
      window.clearTimeout(timer);
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - startedAtRef.current)
      );
    };
  }, [item.sticky, item.toastId, onDismiss, paused]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
    setPaused(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const t = e.touches[0];
    const start = touchStartRef.current;
    if (!t || !start) return;
    const dx = t.clientX - start.x;
    const dy = Math.min(0, t.clientY - start.y);
    setDragOffset({ x: dx, y: dy });
  };

  const handleTouchEnd = () => {
    const { x, y } = dragOffset;
    touchStartRef.current = null;
    if (Math.abs(x) > 72 || y < -42) {
      onDismiss(item.toastId);
      return;
    }
    setDragOffset({ x: 0, y: 0 });
    setPaused(false);
  };

  const dragOpacity = Math.max(
    0.25,
    1 - Math.max(Math.abs(dragOffset.x) / 180, Math.abs(dragOffset.y) / 90)
  );

  return (
    <div
      role={item.tone === 'error' ? 'alert' : 'status'}
      aria-live={item.tone === 'error' ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      style={
        dragOffset.x !== 0 || dragOffset.y !== 0
          ? {
              transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
              opacity: dragOpacity,
            }
          : undefined
      }
      className={`gseo-toast-in pointer-events-auto relative overflow-hidden rounded-2xl border shadow-xl shadow-slate-900/10 dark:shadow-black/40 backdrop-blur-md transition-transform ${visual.surface}`}
    >
      <div className="p-3.5 flex items-start gap-3">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${visual.iconBox}`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug truncate">
              {item.title}
            </p>
            <button
              type="button"
              onClick={() => onDismiss(item.toastId)}
              aria-label={lang === 'fr' ? 'Fermer la notification' : 'Dismiss notification'}
              className="p-1 -m-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
            {item.message}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-1.5">
              <span>{categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{item.synced ? (lang === 'fr' ? 'Synchronisé' : 'Synced') : (lang === 'fr' ? 'Enregistré localement' : 'Saved locally')}</span>
            </span>
            <div className="flex items-center gap-2">
              {item.action && (
                <button
                  type="button"
                  onClick={() => {
                    item.action?.onClick();
                    onDismiss(item.toastId);
                  }}
                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                >
                  {item.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onOpenHistory();
                  onDismiss(item.toastId);
                }}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white whitespace-nowrap"
              >
                {lang === 'fr' ? 'Historique' : 'History'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {!item.sticky && (
        <div className="h-[2px] w-full bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
          <div
            className={`gseo-toast-progress h-full origin-left ${visual.bar}`}
            style={{
              animationDuration: `${item.durationMs}ms`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </div>
  );
};

export const NotificationBellButton: React.FC<{
  className?: string;
  compact?: boolean;
}> = ({ className = '', compact = false }) => {
  const { unreadCount, setDrawerOpen, lang, registerHeaderBell } = useNotifications();
  useEffect(() => registerHeaderBell(), [registerHeaderBell]);
  const label =
    lang === 'fr'
      ? `Notifications${unreadCount > 0 ? ` (${unreadCount} non lues)` : ''}`
      : `Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`;

  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      aria-label={label}
      title={label}
      className={`relative inline-flex items-center justify-center gap-1.5 min-h-[38px] lg:min-h-[40px] ${
        compact ? 'w-[38px] lg:w-[40px] px-0' : 'px-2.5 lg:px-3'
      } rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F1623] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${className}`}
    >
      <Bell className="w-4 h-4 shrink-0" />
      {unreadCount > 0 && (
        <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-semibold tabular-nums leading-none">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
};

type FilterTab = 'all' | 'unread' | 'success' | 'alerts';

export const NotificationCenterDrawer: React.FC = () => {
  const {
    notifications,
    unreadCount,
    drawerOpen,
    setDrawerOpen,
    syncStatus,
    storageMode,
    lastSyncedAt,
    lang,
    markRead,
    markAllRead,
    removeNotification,
    clearAll,
    refresh,
  } = useNotifications();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, setDrawerOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifications.filter((n) => {
      if (filter === 'unread' && n.read) return false;
      if (filter === 'success' && n.tone !== 'success') return false;
      if (filter === 'alerts' && n.tone !== 'error' && n.tone !== 'warning') return false;
      if (q) {
        const hay = `${n.title} ${n.message} ${CATEGORY_LABELS[n.category]?.[lang] || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filter, lang, notifications, search]);

  if (!drawerOpen) return null;

  const syncLabel =
    syncStatus === 'live'
      ? storageMode === 'supabase_live'
        ? lang === 'fr'
          ? 'Synchronisé en temps réel (Cloud)'
          : 'Synced in real time (Cloud)'
        : lang === 'fr'
          ? 'Synchronisé en temps réel'
          : 'Synced in real time'
      : syncStatus === 'syncing'
        ? lang === 'fr'
          ? 'Synchronisation…'
          : 'Syncing…'
        : syncStatus === 'offline'
          ? lang === 'fr'
            ? 'Hors ligne · file locale'
            : 'Offline · local queue'
          : lang === 'fr'
            ? 'Persistant sur cet appareil'
            : 'Saved on this device';

  return (
    <div
      className="fixed inset-0 z-[75] flex flex-col justify-end lg:flex-row lg:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'fr' ? 'Centre de notifications' : 'Notification center'}
    >
      <div
        className="fixed inset-0 bg-slate-950/45 dark:bg-black/65 backdrop-blur-[2px]"
        onClick={() => setDrawerOpen(false)}
      />
      <aside className="gseo-drawer-in relative z-10 w-full lg:max-w-md h-[88dvh] lg:h-full rounded-t-3xl lg:rounded-none bg-white dark:bg-[#0B111D] border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col pb-safe lg:pb-0">
        <div className="lg:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        {/* Header */}
        <div className="px-5 py-3 lg:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate">
                {lang === 'fr' ? 'Notifications' : 'Notifications'}
              </span>
              {unreadCount > 0 && (
                <span className="text-xs font-mono font-medium text-teal-700 dark:text-teal-400 tabular-nums">
                  {unreadCount}
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              {syncStatus === 'offline' ? (
                <CloudOff className="w-3 h-3 shrink-0" />
              ) : (
                <Cloud className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate">{syncLabel}</span>
              {lastSyncedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums shrink-0">
                    {formatRelativeTime(lastSyncedAt, lang)}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void refresh()}
              aria-label={lang === 'fr' ? 'Actualiser' : 'Refresh'}
              className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
              className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Filter Controls */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/80 space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'fr' ? 'Filtrer les confirmations…' : 'Filter confirmations…'}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F1623] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900/90 overflow-x-auto">
              {(
                [
                  { id: 'all', fr: 'Toutes', en: 'All' },
                  { id: 'unread', fr: 'Non lues', en: 'Unread' },
                  { id: 'success', fr: 'Confirmées', en: 'Confirmed' },
                  { id: 'alerts', fr: 'Alertes', en: 'Alerts' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filter === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'fr' ? tab.fr : tab.en}
                </button>
              ))}
            </div>
          </div>

          {notifications.length > 0 && (
            <div className="flex items-center justify-between pt-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-40 disabled:no-underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {lang === 'fr' ? 'Tout marquer lu' : 'Mark all read'}
              </button>
              <button
                type="button"
                onClick={() => void clearAll()}
                className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {lang === 'fr' ? 'Vider' : 'Clear'}
              </button>
            </div>
          )}
        </div>

        {/* History List */}
        <div className="flex-1 overflow-y-auto gseo-scroll divide-y divide-slate-100 dark:divide-slate-800/80">
          {filtered.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <Bell className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {lang === 'fr' ? 'Aucune notification' : 'No notifications'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'fr'
                  ? 'Chaque action importante (sauvegarde, audit, paiement, sécurité) sera confirmée et archivée ici automatiquement.'
                  : 'Every important action (save, audit, payment, security) will be confirmed and archived here automatically.'}
              </p>
            </div>
          ) : (
            filtered.map((n) => {
              const visual = getToneVisuals(n.tone);
              const Icon = visual.Icon;
              const categoryLabel = CATEGORY_LABELS[n.category]?.[lang] || CATEGORY_LABELS.system[lang];
              return (
                <div
                  key={n.id}
                  className={`px-5 py-3.5 flex items-start gap-3 transition-colors ${
                    n.read
                      ? 'bg-transparent hover:bg-slate-50/70 dark:hover:bg-slate-900/40'
                      : 'bg-teal-50/40 dark:bg-teal-950/20 hover:bg-teal-50/70 dark:hover:bg-teal-950/35'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${visual.iconBox}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-xs leading-snug ${
                          n.read
                            ? 'font-medium text-slate-700 dark:text-slate-300'
                            : 'font-semibold text-slate-950 dark:text-white'
                        }`}
                      >
                        {n.title}
                      </p>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => void markRead(n.id)}
                            aria-label={lang === 'fr' ? 'Marquer lu' : 'Mark read'}
                            title={lang === 'fr' ? 'Marquer lu' : 'Mark read'}
                            className="p-1 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void removeNotification(n.id)}
                          aria-label={lang === 'fr' ? 'Supprimer' : 'Delete'}
                          title={lang === 'fr' ? 'Supprimer' : 'Delete'}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                      {n.message}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-500 tabular-nums flex flex-wrap items-center gap-1.5">
                      <span>{categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(n.createdAt, lang)}</span>
                      {!n.read && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-teal-700 dark:text-teal-400">
                            {lang === 'fr' ? 'Non lue' : 'Unread'}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};

export const NotificationHost: React.FC = () => {
  const {
    notifications,
    unreadCount,
    toasts,
    dismissToast,
    drawerOpen,
    setDrawerOpen,
    hasHeaderBell,
    lang,
  } = useNotifications();

  const showFloatingHistory =
    !hasHeaderBell && !drawerOpen && toasts.length === 0 && notifications.length > 0;

  return (
    <>
      {toasts.length > 0 && (
        <div
          aria-label={lang === 'fr' ? 'Confirmations récentes' : 'Recent confirmations'}
          className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] lg:top-auto lg:bottom-6 right-3 left-3 lg:left-auto lg:right-6 z-[80] flex flex-col gap-2 sm:mx-auto sm:max-w-[420px] lg:mx-0 lg:w-[376px] pointer-events-none"
        >
          {toasts.map((item) => (
            <ToastCard
              key={item.toastId}
              item={item}
              lang={lang}
              onDismiss={dismissToast}
              onOpenHistory={() => setDrawerOpen(true)}
            />
          ))}
        </div>
      )}
      {showFloatingHistory && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label={
            lang === 'fr'
              ? `Ouvrir l’historique des notifications${unreadCount > 0 ? ` (${unreadCount} non lues)` : ''}`
              : `Open notification history${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`
          }
          title={lang === 'fr' ? 'Historique des notifications' : 'Notification history'}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 right-4 z-[64] inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-full border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-[#0F1623]/95 text-slate-700 dark:text-slate-200 shadow-lg shadow-slate-900/10 dark:shadow-black/40 backdrop-blur-md hover:border-teal-400 dark:hover:border-teal-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <Bell className="w-4 h-4 shrink-0" />
          {unreadCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-semibold tabular-nums leading-none">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      )}
      <NotificationCenterDrawer />
    </>
  );
};
