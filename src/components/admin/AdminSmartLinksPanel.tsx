import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Globe,
  Link2,
  Megaphone,
  Pause,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AdminDuplicateRadarPayload,
  DuplicateKind,
  Lang,
  SmartLinkPlatform,
  SmartLinksAdminConfig,
  SmartLinksAdminLinkRow,
  SmartLinksAdminOverviewPayload,
} from '../../../shared/types';
import { api } from '../../lib/api';

interface AdminSmartLinksPanelProps {
  lang: Lang;
  onNotify?: (msg: string, isError?: boolean) => void;
}

type AdminTab = 'overview' | 'links' | 'radar' | 'config';
type LinkFilter = 'all' | 'active' | 'whatsads' | 'flagged' | 'suspended' | 'broken';
type RadarFilter = 'all' | 'duplicate' | 'similar' | 'resolved';

const DUP_KIND_LABELS: Record<DuplicateKind, { fr: string; en: string }> = {
  text_overlap: { fr: 'Texte proche', en: 'Text overlap' },
  local_cannibalization: { fr: 'Cannibalisation locale', en: 'Local cannibalization' },
  link_duplicate: { fr: 'Lien / Tél en double', en: 'Duplicate link/phone' },
  nap_duplicate: { fr: 'Fiche NAP en double', en: 'Duplicate NAP' },
  cross_site_storefront: { fr: 'Site ↔ Vitrine WhatsAds', en: 'Site ↔ Storefront' },
};

const PLATFORM_LABELS: Record<SmartLinkPlatform, string> = {
  whatsapp: 'WhatsApp',
  whatsapp_channel: 'Chaîne WA',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  x: 'X',
  instagram: 'Instagram',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  telegram: 'Telegram',
  other: 'Vitrine / Lien',
};

function fmtNum(n: number): string {
  return new Intl.NumberFormat('fr-FR').format(Math.round(n || 0));
}

export const AdminSmartLinksPanel: React.FC<AdminSmartLinksPanelProps> = ({ lang, onNotify }) => {
  const isFr = lang === 'fr';
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SmartLinksAdminOverviewPayload | null>(null);
  const [draft, setDraft] = useState<SmartLinksAdminConfig | null>(null);
  const [blockedText, setBlockedText] = useState('');
  const [filter, setFilter] = useState<LinkFilter>('all');
  const [query, setQuery] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<SmartLinksAdminLinkRow | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [radarData, setRadarData] = useState<AdminDuplicateRadarPayload | null>(null);
  const [radarLoading, setRadarLoading] = useState(false);
  const [radarFilter, setRadarFilter] = useState<RadarFilter>('all');

  const notify = useCallback(
    (msg: string, isError?: boolean) => {
      if (onNotify) onNotify(msg, isError);
    },
    [onNotify]
  );

  const loadRadar = useCallback(async () => {
    setRadarLoading(true);
    try {
      const res = await api.adminGetDuplicateRadar();
      setRadarData({ summary: res.summary, byKind: res.byKind, items: res.items });
    } catch {
      notify(isFr ? 'Impossible de charger le Radar anti-doublons.' : 'Failed to load duplicate radar.', true);
    } finally {
      setRadarLoading(false);
    }
  }, [isFr, notify]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.adminGetSmartLinksOverview();
      setData(res);
      setDraft(res.config);
      setBlockedText((res.config.blockedDomains || []).join('\n'));
    } catch (err) {
      setError(err instanceof Error ? err.message : isFr ? 'Erreur de chargement' : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [isFr]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (tab === 'radar' && !radarData && !radarLoading) {
      void loadRadar();
    }
  }, [tab, radarData, radarLoading, loadRadar]);

  const handleSaveConfig = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const blockedDomains = blockedText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.adminUpdateSmartLinksConfig({ ...draft, blockedDomains });
      setDraft(res.config);
      setBlockedText((res.config.blockedDomains || []).join('\n'));
      notify(isFr ? 'Configuration Liens & Réseaux enregistrée.' : 'Smart Links configuration saved.');
      await load();
    } catch (err) {
      notify(
        err instanceof Error && err.message === 'invalid_short_domain'
          ? isFr
            ? 'Domaine court invalide (ex: https://go.votredomaine.com).'
            : 'Invalid short domain (e.g. https://go.yourdomain.com).'
          : isFr
          ? 'Impossible d’enregistrer la configuration.'
          : 'Could not save configuration.',
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSyncWhatsAds = async () => {
    setSyncing(true);
    try {
      const res = await api.adminSyncWhatsAdsSmartLinks();
      notify(
        isFr
          ? `Synchronisation terminée : ${res.synced} vitrine(s) reflétée(s).`
          : `Sync completed: ${res.synced} storefront(s) mirrored.`
      );
      await load();
    } catch {
      notify(isFr ? 'Échec de la synchronisation WhatsAds.' : 'WhatsAds sync failed.', true);
    } finally {
      setSyncing(false);
    }
  };

  const handleCleanupClicks = async () => {
    setCleaning(true);
    try {
      const res = await api.adminCleanupSmartLinkClicks(draft?.retentionDays);
      notify(
        isFr
          ? `Nettoyage terminé : ${res.removed} ancien(s) événement(s) supprimé(s).`
          : `Cleanup done: ${res.removed} old click event(s) removed.`
      );
      await load();
    } catch {
      notify(isFr ? 'Échec du nettoyage.' : 'Cleanup failed.', true);
    } finally {
      setCleaning(false);
    }
  };

  const handleModerate = async (
    linkId: string,
    action: 'pause' | 'suspend' | 'restore' | 'clear_flag',
    reason?: string
  ) => {
    setModeratingId(linkId);
    try {
      await api.adminModerateSmartLink(linkId, action, reason);
      notify(isFr ? 'Modération appliquée.' : 'Moderation updated.');
      setSuspendTarget(null);
      setSuspendReason('');
      await load();
    } catch {
      notify(isFr ? 'Action de modération impossible.' : 'Moderation failed.', true);
    } finally {
      setModeratingId(null);
    }
  };

  const filteredLinks = useMemo(() => {
    const list = data?.links || [];
    const q = query.trim().toLowerCase();
    return list.filter((l) => {
      if (filter === 'active' && (l.status !== 'active' || l.adminSuspended)) return false;
      if (filter === 'whatsads' && l.sourceProduct !== 'whatsads') return false;
      if (filter === 'flagged' && (!l.abuseFlag || l.abuseFlag === 'none')) return false;
      if (filter === 'suspended' && !l.adminSuspended) return false;
      if (filter === 'broken' && l.lastHealthStatus !== 'broken') return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.slug.toLowerCase().includes(q) ||
        l.organizationName.toLowerCase().includes(q) ||
        (l.ownerEmail || '').toLowerCase().includes(q) ||
        l.destinationUrl.toLowerCase().includes(q)
      );
    });
  }, [data, filter, query]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 dark:text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin mr-2" />
        <span className="text-sm">{isFr ? 'Chargement de la supervision…' : 'Loading overview…'}</span>
      </div>
    );
  }

  if (error || !data || !draft) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-5 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
        <span>{error || (isFr ? 'Données indisponibles.' : 'Unavailable.')}</span>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[38px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold shrink-0"
        >
          {isFr ? 'Réessayer' : 'Retry'}
        </button>
      </div>
    );
  }

  const s = data.summary;

  return (
    <div className="space-y-4 sm:space-y-5 pb-8">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60">
              <ShieldCheck className="w-3.5 h-3.5" />
              {isFr ? 'Supervision Admin' : 'Admin Oversight'}
            </span>
            {data.shortDomainIsPreview && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60">
                <AlertTriangle className="w-3 h-3" />
                {isFr ? 'Domaine temporaire' : 'Preview domain'}
              </span>
            )}
          </div>
          <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white mt-2">
            {isFr ? 'Liens courts, QR & Réseaux — Pilotage global' : 'Smart Links, QR & Social — Admin Control'}
          </h1>
          <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            {isFr ? 'Domaine court actif :' : 'Active short domain:'}{' '}
            <span className="font-mono text-slate-800 dark:text-slate-200">{data.effectiveShortDomain}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto gseo-no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => void handleSyncWhatsAds()}
            disabled={syncing}
            className="min-h-[38px] px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {isFr ? 'Synchro WhatsAds' : 'Sync WhatsAds'}
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isFr ? 'Actualiser' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Horizontal single-row tab strip */}
      <div className="flex items-center gap-2 overflow-x-auto gseo-no-scrollbar">
        {([
          { id: 'overview', label: isFr ? 'Vue globale & Alertes' : 'Overview & Alerts' },
          { id: 'links', label: isFr ? `Tous les liens (${s.totalLinks})` : `All links (${s.totalLinks})` },
          {
            id: 'radar',
            label: isFr
              ? `Radar Anti-Doublons${radarData ? ` (${radarData.summary.totalMatches})` : ''}`
              : `Duplicate Radar${radarData ? ` (${radarData.summary.totalMatches})` : ''}`,
          },
          { id: 'config', label: isFr ? 'Configuration & Limites' : 'Config & Limits' },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
              tab === item.id
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                : 'bg-white text-slate-700 border-slate-200 dark:bg-[#0D1320] dark:text-slate-300 dark:border-slate-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & ALERTS */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isFr ? 'Liens créés' : 'Total links'}
              </p>
              <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">{fmtNum(s.totalLinks)}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {s.activeLinks} {isFr ? 'actifs' : 'active'} · {s.whatsAdsSyncedCount} WhatsAds · {s.suspendedLinks}{' '}
                {isFr ? 'suspendus' : 'suspended'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isFr ? 'Clics humains réels' : 'Human clicks'}
              </p>
              <p className="text-2xl font-semibold text-teal-600 dark:text-teal-400 mt-1 tabular-nums">
                {fmtNum(s.totalHumanClicks)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {fmtNum(s.totalBotClicks)} {isFr ? 'robots filtrés' : 'bots filtered'} · {fmtNum(s.totalQrScans)} QR
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isFr ? 'Ventes (auto vs manuel)' : 'Sales (auto vs manual)'}
              </p>
              <p className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {fmtNum(s.totalConversions)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {fmtNum(s.verifiedConversions)} {isFr ? 'vérifiées auto' : 'verified'} · {fmtNum(s.manualConversions)}{' '}
                {isFr ? 'manuelles' : 'manual'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isFr ? 'Clics Boost WhatsAds' : 'WhatsAds boost clicks'}
              </p>
              <p className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {fmtNum(s.whatsAdsBoostClicks)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {data.bridgeSecretConfigured
                  ? isFr
                    ? 'Passerelle HMAC active'
                    : 'HMAC bridge ready'
                  : isFr
                  ? 'Secret HMAC à configurer'
                  : 'HMAC secret missing'}
              </p>
            </div>
          </div>

          {/* Alerts */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                {isFr ? `Alertes & modération (${data.alerts.length})` : `Alerts & moderation (${data.alerts.length})`}
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {fmtNum(data.totalClickEventsStored)} {isFr ? 'événements stockés' : 'stored events'}
              </span>
            </div>

            {data.alerts.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/50 p-3.5 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {isFr
                  ? 'Aucune alerte détectée pour le moment (pas de lien cassé, suspendu ou suspect).'
                  : 'No active alerts (no broken, suspended, or suspicious links).'}
              </div>
            ) : (
              <div className="space-y-2">
                {data.alerts.slice(0, 12).map((alert) => (
                  <div
                    key={alert.id}
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      alert.severity === 'critical'
                        ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/25'
                        : alert.severity === 'warning'
                        ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/25'
                        : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {alert.linkTitle}{' '}
                        <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                          /r/{alert.slug}
                        </span>
                      </p>
                      <p className="text-[11.5px] text-slate-700 dark:text-slate-300 mt-0.5">{alert.message}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {alert.kind === 'suspended' ? (
                        <button
                          type="button"
                          onClick={() => void handleModerate(alert.linkId, 'restore')}
                          disabled={moderatingId === alert.linkId}
                          className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                        >
                          {isFr ? 'Restaurer' : 'Restore'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleModerate(alert.linkId, 'clear_flag')}
                          disabled={moderatingId === alert.linkId}
                          className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                        >
                          {isFr ? 'Acquitter' : 'Dismiss'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Platform breakdown */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isFr ? 'Répartition réelle par réseau' : 'Real breakdown by platform'}
            </h2>
            {data.byPlatform.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isFr ? 'Aucun lien créé pour le moment.' : 'No links created yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {data.byPlatform.map((row) => (
                  <div
                    key={row.platform}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3"
                  >
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {PLATFORM_LABELS[row.platform] || row.platform}
                    </p>
                    <p className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {fmtNum(row.humanClicks)}
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {row.links} {isFr ? 'lien(s)' : 'link(s)'} · {row.conversions} {isFr ? 'vente(s)' : 'sale(s)'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ALL LINKS & MODERATION */}
      {tab === 'links' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isFr ? 'Rechercher lien, slug, organisation, email…' : 'Search link, slug, org, email…'}
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto gseo-no-scrollbar">
              {([
                { id: 'all', label: isFr ? 'Tous' : 'All' },
                { id: 'active', label: isFr ? 'Actifs' : 'Active' },
                { id: 'whatsads', label: 'WhatsAds' },
                { id: 'flagged', label: isFr ? 'Signalés' : 'Flagged' },
                { id: 'suspended', label: isFr ? 'Suspendus' : 'Suspended' },
                { id: 'broken', label: isFr ? 'Cassés' : 'Broken' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`min-h-[36px] px-3 rounded-xl text-[11.5px] font-semibold whitespace-nowrap shrink-0 border ${
                    filter === f.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-white dark:bg-[#0D1320] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredLinks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {isFr ? 'Aucun lien ne correspond à ce filtre.' : 'No links match this filter.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredLinks.map((link) => (
                <div
                  key={link.id}
                  className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {PLATFORM_LABELS[link.platform] || link.platform}
                        </span>
                        {link.sourceProduct === 'whatsads' && (
                          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60">
                            {isFr ? 'Synchro WhatsAds' : 'WhatsAds synced'}
                          </span>
                        )}
                        {link.adminSuspended && (
                          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60">
                            {isFr ? 'Suspendu' : 'Suspended'}
                          </span>
                        )}
                        {link.lastHealthStatus === 'broken' && (
                          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60">
                            {isFr ? 'Cassé' : 'Broken'}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5">{link.title}</p>
                      <p className="text-[11px] font-mono text-teal-700 dark:text-teal-400 break-all">{link.shortUrl}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {link.organizationName}
                        {link.ownerEmail ? ` · ${link.ownerEmail}` : ''}
                        {link.siteName ? ` · ${link.siteName}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto gseo-no-scrollbar shrink-0">
                      {link.adminSuspended ? (
                        <button
                          type="button"
                          onClick={() => void handleModerate(link.id, 'restore')}
                          disabled={moderatingId === link.id}
                          className="min-h-[34px] px-3 rounded-xl bg-emerald-600 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {isFr ? 'Restaurer' : 'Restore'}
                        </button>
                      ) : (
                        <>
                          {link.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleModerate(link.id, 'pause')}
                              disabled={moderatingId === link.id}
                              className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <Pause className="w-3.5 h-3.5" />
                              {isFr ? 'Pause' : 'Pause'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSuspendTarget(link);
                              setSuspendReason('');
                            }}
                            className="min-h-[34px] px-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-[11.5px] font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            {isFr ? 'Suspendre' : 'Suspend'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center bg-slate-50/80 dark:bg-slate-900/50 rounded-xl p-2.5">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        {fmtNum(link.humanClicks)}
                      </p>
                      <p className="text-[10px] text-slate-500">{isFr ? 'Humains' : 'Humans'}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                        {fmtNum(link.botClicks)}
                      </p>
                      <p className="text-[10px] text-slate-500">{isFr ? 'Robots' : 'Bots'}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {fmtNum(link.verifiedConversions)}
                      </p>
                      <p className="text-[10px] text-slate-500">{isFr ? 'Ventes auto' : 'Auto sales'}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                        {fmtNum(link.manualConversions)}
                      </p>
                      <p className="text-[10px] text-slate-500">{isFr ? 'Manuelles' : 'Manual'}</p>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        {fmtNum(link.whatsAdsBoostClicks)}
                      </p>
                      <p className="text-[10px] text-slate-500">{isFr ? 'Clics boost' : 'Boost clicks'}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DUPLICATE RADAR */}
      {tab === 'radar' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-teal-600" />
                {isFr ? 'Radar Anti-Doublons multi-plateformes' : 'Cross-platform Duplicate Radar'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isFr
                  ? 'Détection réelle des doublons entre Pages locales, Liens sociaux, Établissements et Vitrines WhatsAds.'
                  : 'Real duplicate detection across local pages, social links, branches, and WhatsAds storefronts.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadRadar()}
              disabled={radarLoading}
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${radarLoading ? 'animate-spin' : ''}`} />
              {isFr ? 'Relancer le scan' : 'Rescan'}
            </button>
          </div>

          {radarLoading && !radarData ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <RefreshCw className="w-4 h-4 animate-spin" />
              {isFr ? 'Analyse réelle en cours…' : 'Scanning real records…'}
            </div>
          ) : radarData ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
                  <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Unicité moyenne' : 'Avg uniqueness'}</p>
                  <p className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                    {radarData.summary.avgUniqueScorePct}%
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {radarData.summary.totalSites} {isFr ? 'site(s)' : 'site(s)'} · {radarData.summary.totalLocalPages}{' '}
                    {isFr ? 'page(s)' : 'page(s)'}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
                  <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Doublons forts' : 'Strong duplicates'}</p>
                  <p className="text-2xl font-semibold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                    {fmtNum(radarData.summary.duplicatesCount)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">{isFr ? 'Risque SEO élevé' : 'High SEO risk'}</p>
                </div>
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
                  <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Contenus proches' : 'Similar items'}</p>
                  <p className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                    {fmtNum(radarData.summary.similarCount)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">{isFr ? 'À différencier' : 'Needs variation'}</p>
                </div>
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4">
                  <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Résolus Chef SEO' : 'Resolved primary'}</p>
                  <p className="text-2xl font-semibold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
                    {fmtNum(radarData.summary.canonicalResolvedCount)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">{isFr ? 'Arbitrages actifs' : 'Active decisions'}</p>
                </div>
              </div>

              {/* Breakdown by kind */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {(Object.keys(DUP_KIND_LABELS) as DuplicateKind[]).map((k) => (
                  <div
                    key={k}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-3"
                  >
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {isFr ? DUP_KIND_LABELS[k].fr : DUP_KIND_LABELS[k].en}
                    </p>
                    <p className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {fmtNum(radarData.byKind[k] || 0)}
                    </p>
                  </div>
                ))}
              </div>

              {/* Filter strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto gseo-no-scrollbar">
                {([
                  { id: 'all', label: isFr ? 'Tous' : 'All' },
                  { id: 'duplicate', label: isFr ? 'Doublons forts' : 'Duplicates' },
                  { id: 'similar', label: isFr ? 'Proches' : 'Similar' },
                  { id: 'resolved', label: isFr ? 'Résolus Chef SEO' : 'Resolved' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRadarFilter(f.id)}
                    className={`min-h-[34px] px-3 rounded-xl text-[11.5px] font-semibold whitespace-nowrap shrink-0 border ${
                      radarFilter === f.id
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white dark:bg-[#0D1320] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Conflicts list */}
              {(() => {
                const items = radarData.items.filter((item) => {
                  if (radarFilter === 'duplicate') return item.severity === 'duplicate';
                  if (radarFilter === 'similar') return item.severity === 'similar';
                  if (radarFilter === 'resolved') return Boolean(item.resolvedCanonicalId);
                  return true;
                });
                if (items.length === 0) {
                  return (
                    <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-6 text-center text-xs text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="w-5 h-5 mx-auto mb-1.5" />
                      {isFr
                        ? 'Aucun conflit détecté pour ce filtre sur l’ensemble des comptes.'
                        : 'No conflicts detected for this filter across accounts.'}
                    </div>
                  );
                }
                return (
                  <div className="space-y-2.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                item.severity === 'duplicate'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {item.scorePct}%
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-[10.5px] font-semibold">
                              {isFr ? DUP_KIND_LABELS[item.kind].fr : DUP_KIND_LABELS[item.kind].en}
                            </span>
                            {item.resolvedCanonicalId && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-semibold">
                                {isFr ? 'Chef SEO défini' : 'Primary set'}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 truncate">
                            {item.organizationName}
                            {item.siteName ? ` · ${item.siteName}` : ''}
                          </span>
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {item.sourceLabel} <span className="text-slate-400">↔</span> {item.targetLabel}
                        </p>
                        <p className="text-[11.5px] text-slate-600 dark:text-slate-300">{item.reason}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.recommendation}</p>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </>
          ) : null}
        </div>
      )}

      {/* TAB 4: CONFIGURATION & LIMITS */}
      {tab === 'config' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-600" />
              {isFr ? 'Domaine court officiel & Synchronisation' : 'Official short domain & Sync'}
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isFr
                  ? 'Domaine court dédié (laisser vide = domaine automatique de l’app)'
                  : 'Custom short domain (empty = automatic app URL)'}
              </label>
              <input
                type="url"
                value={draft.shortDomain}
                onChange={(e) => setDraft({ ...draft, shortDomain: e.target.value })}
                placeholder="https://go.votredomaine.com"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {isFr
                  ? 'Dès qu’il est défini, tous les nouveaux QR codes et liens affichés basculent automatiquement dessus.'
                  : 'Once set, all displayed links and newly generated QR codes automatically switch to it.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoSyncWhatsAdsStorefronts}
                  onChange={(e) => setDraft({ ...draft, autoSyncWhatsAdsStorefronts: e.target.checked })}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  <strong className="block text-slate-900 dark:text-white">
                    {isFr ? 'Auto-synchro des vitrines WhatsAds' : 'Auto-sync WhatsAds storefronts'}
                  </strong>
                  {isFr
                    ? 'Affiche automatiquement les vitrines locales WhatsAds dans Liens & Réseaux.'
                    : 'Automatically mirror WhatsAds storefronts into Smart Links.'}
                </span>
              </label>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.whatsAdsBoostPromptEnabled}
                  onChange={(e) => setDraft({ ...draft, whatsAdsBoostPromptEnabled: e.target.checked })}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  <strong className="block text-slate-900 dark:text-white">
                    {isFr ? 'Suggestions WhatsAds automatiques' : 'Automatic WhatsAds suggestions'}
                  </strong>
                  {isFr
                    ? 'Propose automatiquement WhatsAds en cas de faible trafic ou 0 vente.'
                    : 'Automatically recommend WhatsAds when traffic or sales are low.'}
                </span>
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-500" />
              {isFr ? 'Seuils de recommandation WhatsAds' : 'WhatsAds trigger thresholds'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isFr ? 'Visites mensuelles (site)' : 'Monthly site visits'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.lowTrafficMonthlyVisitorsThreshold}
                  onChange={(e) =>
                    setDraft({ ...draft, lowTrafficMonthlyVisitorsThreshold: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isFr ? 'Clics humains / 7 jours (lien)' : 'Human clicks / 7d (link)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.lowClicks7dThreshold}
                  onChange={(e) => setDraft({ ...draft, lowClicks7dThreshold: Number(e.target.value) || 0 })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 px-3 min-h-[40px] self-end cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoBoostZeroSales}
                  onChange={(e) => setDraft({ ...draft, autoBoostZeroSales: e.target.checked })}
                  className="rounded border-slate-300 text-teal-600"
                />
                <span className="text-xs text-slate-800 dark:text-slate-200">
                  {isFr ? 'Relancer si 0 vente' : 'Prompt on 0 sales'}
                </span>
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              {isFr ? 'Limites de liens par forfait' : 'Link quotas by plan'}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {(['free', 'starter', 'pro', 'agency', 'enterprise'] as const).map((tier) => (
                <div key={tier}>
                  <label className="block text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400 mb-1">
                    {tier}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.planLimits[tier]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        planLimits: { ...draft.planLimits, [tier]: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-rose-500" />
              {isFr ? 'Sécurité, liste noire & rétention' : 'Safety, blocklist & retention'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isFr ? 'Rétention des événements de clics (jours)' : 'Click event retention (days)'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={draft.retentionDays}
                    onChange={(e) => setDraft({ ...draft, retentionDays: Number(e.target.value) || 90 })}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCleanupClicks()}
                    disabled={cleaning}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isFr ? 'Purger' : 'Purge'}
                  </button>
                </div>
              </div>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 px-3 min-h-[40px] self-end cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.blockSuspiciousDomains}
                  onChange={(e) => setDraft({ ...draft, blockSuspiciousDomains: e.target.checked })}
                  className="rounded border-slate-300 text-teal-600"
                />
                <span className="text-xs text-slate-800 dark:text-slate-200">
                  {isFr ? 'Bloquer IPs locales / hôtes suspects' : 'Block local IPs / suspicious hosts'}
                </span>
              </label>
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isFr ? 'Domaines interdits (un par ligne)' : 'Blocked domains (one per line)'}
              </label>
              <textarea
                rows={3}
                value={blockedText}
                onChange={(e) => setBlockedText(e.target.value)}
                placeholder="exemple-spam.com"
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                {isFr ? 'Webhooks automatiques WhatsAds (signature HMAC)' : 'Automatic WhatsAds webhooks (HMAC signed)'}
              </p>
              <p className="font-mono break-all">POST /api/bridge/smart-links/conversion</p>
              <p className="font-mono break-all">POST /api/bridge/smart-links/sync-storefront</p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleSaveConfig()}
                disabled={saving}
                className="min-h-[42px] px-5 rounded-xl bg-slate-900 dark:bg-teal-600 hover:opacity-95 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? (isFr ? 'Enregistrement…' : 'Saving…') : isFr ? 'Enregistrer la configuration' : 'Save configuration'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspend modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0D1320] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Suspendre ce lien' : 'Suspend this link'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {suspendTarget.title} · /r/{suspendTarget.slug}
              </p>
            </div>
            <textarea
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder={isFr ? 'Motif de suspension affiché au propriétaire…' : 'Reason shown to the owner…'}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                {isFr ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleModerate(suspendTarget.id, 'suspend', suspendReason)}
                disabled={moderatingId === suspendTarget.id}
                className="min-h-[42px] rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                {isFr ? 'Confirmer la suspension' : 'Confirm suspension'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
