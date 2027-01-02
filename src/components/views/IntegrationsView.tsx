import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  KeyRound,
  Play,
  Plug,
  Radio,
  RefreshCw,
  RotateCw,
  Send,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  DlqItem,
  GeniisEmbedContext,
  GeniisEmbedTab,
  InfrastructureMetrics,
  IntegrationAuditLog,
  IntegrationOutboxItem,
  Lang,
  SiteRecord,
  WhatsAdsContextPrefill,
  WordPressLiveStatusPayload,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { UniversalDeployPanel } from './UniversalDeployPanel';

interface IntegrationsViewProps {
  lang: Lang;
  site?: SiteRecord;
  sites?: SiteRecord[];
  actorRole?: string;
  latestIssueId?: string;
  outbox: IntegrationOutboxItem[];
  dlq: DlqItem[];
  auditLogs: IntegrationAuditLog[];
  geniisExposedTools: string[];
  whatsadsOAuthSpecs: {
    clientId: string;
    authorizeEndpoint: string;
    tokenEndpoint: string;
    revokeEndpoint?: string;
    pkceRequired: boolean;
    codeChallengeMethod?: string;
    scopes: string[];
  };
  infra: InfrastructureMetrics;
  appUrl: string;
  onRefresh: () => void;
  onOpenWhatsAds?: (context?: WhatsAdsContextPrefill) => void;
  onOpenGeniis?: (opts?: { siteId?: string; targetTab?: GeniisEmbedTab; context?: GeniisEmbedContext }) => void;
}

const WP_STATUS_META: Record<
  string,
  { labelFr: string; labelEn: string; dotCls: string; textCls: string }
> = {
  active: {
    labelFr: 'Actif',
    labelEn: 'Active',
    dotCls: 'bg-emerald-500',
    textCls: 'text-emerald-700 dark:text-emerald-400',
  },
  downloaded: {
    labelFr: 'ZIP téléchargé',
    labelEn: 'ZIP downloaded',
    dotCls: 'bg-amber-500',
    textCls: 'text-amber-700 dark:text-amber-400',
  },
  deactivated: {
    labelFr: 'Désactivé',
    labelEn: 'Deactivated',
    dotCls: 'bg-rose-500',
    textCls: 'text-rose-700 dark:text-rose-400',
  },
  uninstalled: {
    labelFr: 'Désinstallé',
    labelEn: 'Uninstalled',
    dotCls: 'bg-rose-600',
    textCls: 'text-rose-700 dark:text-rose-400',
  },
  not_installed: {
    labelFr: 'En attente d’installation',
    labelEn: 'Awaiting install',
    dotCls: 'bg-slate-400',
    textCls: 'text-slate-600 dark:text-slate-400',
  },
};

const WP_ACTION_LABELS: Record<string, string> = {
  plugin_activated: 'Plugin activé sur WordPress',
  plugin_deactivated: 'Plugin désactivé',
  wp_heartbeat: 'Signal de vie (Heartbeat WP)',
  wp_plugin_download: 'Téléchargement du plugin ZIP',
  hmac_test_ok: 'Test de connexion sécurisée réussi',
  live_ping_verified: 'Sonde directe : script & connecteur détectés',
  live_ping_checked: 'Sonde directe : site WordPress vérifié',
  activate_feedback: 'Motif d’activation enregistré',
  deactivate_feedback: 'Motif de désactivation enregistré',
};

function formatRelativeTime(iso?: string, lang: Lang = 'fr'): string {
  if (!iso) return lang === 'fr' ? 'Jamais reçu' : 'Never seen';
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (Number.isNaN(diffSec)) return iso;
  if (diffSec < 60) return lang === 'fr' ? `Il y a ${diffSec} s` : `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'fr' ? `Il y a ${diffMin} min` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'fr' ? `Il y a ${diffHr} h` : `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  lang,
  site,
  sites = [],
  actorRole,
  latestIssueId,
  outbox,
  dlq,
  auditLogs,
  geniisExposedTools,
  whatsadsOAuthSpecs,
  infra,
  appUrl,
  onRefresh,
  onOpenWhatsAds,
  onOpenGeniis,
}) => {
  const [sandboxOut, setSandboxOut] = useState<string>('');
  const [pullMsg, setPullMsg] = useState<string>('');
  const [busy, setBusy] = useState(false);

  // Live WordPress Plugin Monitor state
  const isAgencyOrAdmin = actorRole === 'agency' || actorRole === 'admin' || actorRole === 'owner';
  const [wpScope, setWpScope] = useState<'all' | 'active'>(isAgencyOrAdmin && sites.length > 1 ? 'all' : 'active');
  const [liveAutoRefresh, setLiveAutoRefresh] = useState(true);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveData, setLiveData] = useState<WordPressLiveStatusPayload | null>(null);
  const [liveError, setLiveError] = useState('');
  const [pingingSiteId, setPingingSiteId] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<{ siteId: string; ok: boolean; note: string } | null>(null);

  // 10 Geniis Tools interactive tester
  const [selectedTool, setSelectedTool] = useState<string>('get_seo_summary');
  const [humanApproved, setHumanApproved] = useState(false);
  const [toolOutput, setToolOutput] = useState<string>('');

  const loadWpLive = useCallback(
    async (silent = false) => {
      if (!silent) setLiveLoading(true);
      setLiveError('');
      try {
        const res = await api.getWordPressLiveStatus({
          siteId: wpScope === 'active' && site?.id ? site.id : undefined,
          days: 30,
        });
        setLiveData({
          totals: res.totals,
          sites: res.sites,
          recentEvents: res.recentEvents,
          syncedAt: res.syncedAt,
        });
      } catch (err) {
        if (!silent) {
          setLiveError(err instanceof Error ? err.message : 'Chargement du suivi WordPress impossible.');
        }
      } finally {
        setLiveLoading(false);
      }
    },
    [wpScope, site?.id]
  );

  useEffect(() => {
    loadWpLive(false);
  }, [loadWpLive]);

  useEffect(() => {
    if (!liveAutoRefresh) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadWpLive(true);
      }
    }, 35_000);
    return () => window.clearInterval(id);
  }, [liveAutoRefresh, loadWpLive]);

  const handleLivePing = async (targetSiteId: string) => {
    setPingingSiteId(targetSiteId);
    setPingResult(null);
    try {
      const res = await api.pingWordPressLive(targetSiteId);
      setPingResult({
        siteId: targetSiteId,
        ok: res.snippetDetected || res.wpJsonDetected,
        note: res.probeNote,
      });
      await loadWpLive(true);
    } catch (err) {
      setPingResult({
        siteId: targetSiteId,
        ok: false,
        note: err instanceof Error ? err.message : 'Impossible de pinger le site.',
      });
    } finally {
      setPingingSiteId(null);
    }
  };

  const runGeniisTest = async () => {
    setBusy(true);
    try {
      const res = await api.geniisSandboxTest('upsert');
      setSandboxOut(JSON.stringify(res, null, 2));
      onRefresh();
    } catch (err) {
      setSandboxOut(err instanceof Error ? err.message : 'Erreur lors du test de connexion sécurisée');
    } finally {
      setBusy(false);
    }
  };

  const runTool = async () => {
    setBusy(true);
    try {
      const res = await api.executeGeniisTool(selectedTool, {
        siteId: site?.id,
        humanApproved,
        payload: {
          targetKeyword: site?.siteName || 'seo local',
          ...(latestIssueId ? { issueId: latestIssueId } : {}),
        },
      });
      setToolOutput(JSON.stringify(res, null, 2));
      onRefresh();
    } catch (err) {
      setToolOutput(`BLOQUÉ / ERREUR : ${err instanceof Error ? err.message : 'refusé'}`);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const runWhatsAdsPull = async () => {
    setBusy(true);
    setPullMsg('');
    try {
      const res = await api.whatsadsPull();
      setPullMsg(`Synchronisation WhatsAds : ${res.pulled} actif(s) récupéré(s) (${res.mode}).`);
      onRefresh();
    } catch (err) {
      setPullMsg(err instanceof Error ? err.message : 'Erreur pull');
    } finally {
      setBusy(false);
    }
  };

  const sendWhatsAdsFeedback = async () => {
    if (!site) return;
    setBusy(true);
    try {
      const res = await api.whatsadsDispatchEvent(site.id);
      setPullMsg(
        res.sent
          ? 'Événement seo.audit.completed envoyé vers WhatsAds.'
          : `Événement mis en outbox transactionnelle (${res.reason || 'standby autonome'}).`
      );
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReplayDlq = async (id: string) => {
    try {
      await api.replayDlqItem(id);
      onRefresh();
    } catch {
      // ignore transient error
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg sm:text-2xl font-semibold text-slate-900 dark:text-white">
          {lang === 'fr' ? 'WordPress, Connecteurs Geniis & WhatsAds' : 'WordPress, Geniis & WhatsAds Connectors'}
        </h1>
        <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1 leading-snug">
          {lang === 'fr'
            ? 'Suivez l’état en direct de votre plugin WordPress, reliez vos sites clients et vérifiez la santé de vos connecteurs.'
            : 'Track live WordPress plugin status across your sites, manage client connectors, and monitor synchronization health.'}
        </p>
      </div>

      {/* Live WordPress Plugin Monitor (User & Agency) */}
      <section className="rounded-2xl border border-teal-500/30 dark:border-teal-500/25 bg-white dark:bg-[#0F1623] p-4 sm:p-5 space-y-3.5 sm:space-y-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                <Plug className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'fr' ? 'Suivi Plugin WordPress en direct' : 'Live WordPress Plugin Monitor'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                <span className={`w-1.5 h-1.5 rounded-full bg-emerald-500 ${liveAutoRefresh ? '' : 'opacity-40'}`} />
                {liveAutoRefresh ? (lang === 'fr' ? 'Direct · 12s' : 'Live · 12s') : lang === 'fr' ? 'En pause' : 'Paused'}
              </span>
              {isAgencyOrAdmin && (
                <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                  · {lang === 'fr' ? 'Vue Agence multi-sites' : 'Agency multi-site view'}
                </span>
              )}
            </div>
            <p className="text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
              {lang === 'fr'
                ? 'Signal en temps réel (Heartbeat WP, activations, actions SEO exécutées et sonde directe du domaine).'
                : 'Real-time heartbeat, plugin activations, SEO actions executed, and direct domain verification.'}
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto gseo-no-scrollbar flex-nowrap">
            {sites.length > 1 && (
              <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11.5px] sm:text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setWpScope('active')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                    wpScope === 'active'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {lang === 'fr' ? 'Site actif' : 'Active site'}
                </button>
                <button
                  type="button"
                  onClick={() => setWpScope('all')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                    wpScope === 'all'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {lang === 'fr' ? `Tous mes sites (${sites.length})` : `All sites (${sites.length})`}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setLiveAutoRefresh((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Radio className={`w-3.5 h-3.5 ${liveAutoRefresh ? 'text-emerald-500' : 'text-slate-400'}`} />
              <span>{liveAutoRefresh ? (lang === 'fr' ? 'Auto live ON' : 'Live ON') : lang === 'fr' ? 'Auto live OFF' : 'Live OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => loadWpLive(false)}
              disabled={liveLoading}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${liveLoading ? 'animate-spin' : ''}`} />
              <span>{lang === 'fr' ? 'Actualiser' : 'Refresh'}</span>
            </button>

            {site && (
              <button
                type="button"
                disabled={pingingSiteId === site.id}
                onClick={() => handleLivePing(site.id)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Activity className={`w-3.5 h-3.5 ${pingingSiteId === site.id ? 'animate-pulse' : ''}`} />
                <span>
                  {pingingSiteId === site.id
                    ? lang === 'fr'
                      ? 'Sonde…'
                      : 'Pinging…'
                    : lang === 'fr'
                      ? 'Pinger le plugin'
                      : 'Ping plugin'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Live KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            {
              label: lang === 'fr' ? 'Sites suivis' : 'Tracked sites',
              value: liveData?.totals.totalSites ?? (wpScope === 'active' && site ? 1 : sites.length || 1),
              tone: 'text-slate-900 dark:text-white',
            },
            {
              label: lang === 'fr' ? 'En ligne / Actifs' : 'Online / Active',
              value: liveData?.totals.onlineNow ?? 0,
              tone: 'text-emerald-600 dark:text-emerald-400',
            },
            {
              label: lang === 'fr' ? 'Actions plugin live' : 'Live plugin actions',
              value: liveData?.totals.totalActions ?? 0,
              tone: 'text-teal-600 dark:text-teal-400',
            },
            {
              label: lang === 'fr' ? 'Téléchargements ZIP' : 'ZIP downloads',
              value: liveData?.totals.totalDownloads ?? 0,
              tone: 'text-indigo-600 dark:text-indigo-400',
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5"
            >
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</p>
              <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${item.tone}`}>{item.value}</p>
            </div>
          ))}
        </div>

        {pingResult && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs font-medium border flex items-center justify-between gap-2 ${
              pingResult.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
            }`}
          >
            <span>{pingResult.note}</span>
            <button
              type="button"
              onClick={() => setPingResult(null)}
              className="text-[11px] underline shrink-0"
            >
              {lang === 'fr' ? 'Fermer' : 'Close'}
            </button>
          </div>
        )}

        {liveError && (
          <p className="text-xs text-rose-600 dark:text-rose-400">{liveError}</p>
        )}

        {/* Scoped Sites Live Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto gseo-scroll max-h-[320px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">{lang === 'fr' ? 'Site / Domaine' : 'Site / Domain'}</th>
                  <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Statut live' : 'Live status'}</th>
                  <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Version WP / PHP' : 'WP / PHP'}</th>
                  <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Dernière action' : 'Last action'}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{lang === 'fr' ? 'Actions' : 'Actions'}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{lang === 'fr' ? 'Dernier signal' : 'Last ping'}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{lang === 'fr' ? 'Test' : 'Check'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {(liveData?.sites || []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-4 text-center text-slate-500">
                      {liveLoading
                        ? lang === 'fr'
                          ? 'Chargement de l’état WordPress…'
                          : 'Loading WordPress status…'
                        : lang === 'fr'
                          ? 'Téléchargez et activez le plugin WordPress ci-dessous pour voir son activité en direct.'
                          : 'Download and activate the WordPress plugin below to monitor it live.'}
                    </td>
                  </tr>
                ) : (
                  (liveData?.sites || []).map((row) => {
                    const meta = WP_STATUS_META[row.status] || WP_STATUS_META.not_installed;
                    return (
                      <tr key={row.siteId} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2 min-w-0">
                            <Globe className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">{row.siteName}</p>
                              <p className="font-mono text-[11px] text-slate-500 truncate">{row.normalizedDomain}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-medium ${meta.textCls}`}>
                            <span className={`w-2 h-2 rounded-full ${meta.dotCls} ${row.isOnline ? 'animate-pulse' : ''}`} />
                            <span>{lang === 'fr' ? meta.labelFr : meta.labelEn}</span>
                          </span>
                          {row.wpBridgeSecretConfigured && (
                            <span className="ml-2 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                              Clé vérifiée ✓
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          v{row.pluginVersion}
                          {row.wpVersion ? ` · WP ${row.wpVersion}` : ''}
                          {row.phpVersion ? ` · PHP ${row.phpVersion}` : ''}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-[220px] truncate">
                          {row.lastActionName ? WP_ACTION_LABELS[row.lastActionName] || row.lastActionName : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {row.actionsCount}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[11px] text-slate-500 whitespace-nowrap">
                          {formatRelativeTime(row.lastSeenAt, lang)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={pingingSiteId === row.siteId}
                            onClick={() => handleLivePing(row.siteId)}
                            className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                          >
                            <Activity className="w-3 h-3 text-teal-500" />
                            <span>{pingingSiteId === row.siteId ? '…' : lang === 'fr' ? 'Sonder' : 'Ping'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live Events Feed */}
        {liveData && liveData.recentEvents.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>{lang === 'fr' ? 'Flux d’activité plugin en direct' : 'Live plugin event feed'}</span>
              <span className="font-mono text-slate-400">
                {lang === 'fr' ? `Sync ${formatRelativeTime(liveData.syncedAt, lang)}` : `Synced ${formatRelativeTime(liveData.syncedAt, lang)}`}
              </span>
            </div>
            <div className="divide-y divide-slate-200/60 dark:divide-slate-800/70 max-h-[210px] overflow-y-auto gseo-scroll text-xs">
              {liveData.recentEvents.slice(0, 12).map((ev) => (
                <div key={ev.id} className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0" />
                    <span className="font-mono text-[11px] text-slate-900 dark:text-white truncate">
                      {ev.siteDomain || ev.siteKey || ev.instanceId}
                    </span>
                    <span className="text-slate-500 truncate">
                      {WP_ACTION_LABELS[ev.actionName || ''] || ev.actionName || ev.eventType}
                    </span>
                    {ev.reasonText && (
                      <span className="italic text-slate-500 truncate max-w-[240px]">« {ev.reasonText} »</span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {formatRelativeTime(ev.createdAt, lang)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Geniis Bridge */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Connexion sécurisée Geniis (Synchronisation & accès direct)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Échanges signés et protégés contre la réutilisation ·{' '}
              {infra.bridges.geniisConfigured ? 'Liaison active et vérifiée' : 'Activation à finaliser par votre administrateur'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onOpenGeniis && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onOpenGeniis({
                      siteId: site?.id,
                      targetTab: 'campaigns',
                      context: site
                        ? {
                            source: 'integrations',
                            siteId: site.id,
                            siteName: site.siteName,
                            siteUrl: site.siteUrl,
                            seoScore: site.seoScore,
                          }
                        : { source: 'integrations' },
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Ouvrir le Modal GENIIS' : 'Open GENIIS Modal'}</span>
                </button>
                {(['agents', 'chat', 'stats'] as const).map((tabKey) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() =>
                      onOpenGeniis({
                        siteId: site?.id,
                        targetTab: tabKey,
                        context: site
                          ? {
                              source: 'integrations',
                              siteId: site.id,
                              siteName: site.siteName,
                              siteUrl: site.siteUrl,
                              seoScore: site.seoScore,
                            }
                          : { source: 'integrations' },
                      })
                    }
                    className="inline-flex items-center justify-center min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {tabKey === 'agents' ? 'Agents' : tabKey === 'chat' ? 'Chat' : lang === 'fr' ? 'Statistiques' : 'Stats'}
                  </button>
                ))}
              </>
            )}
            <a
              href="/api/bridge/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <span>Documentation technique</span>
            </a>
            <button
              onClick={runGeniisTest}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-teal-600/40 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-xs font-medium whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Tester la liaison sécurisée</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            { m: 'POST', p: '/api/geniis/embed-session', d: 'Ouverture SSO embarquée du Grand Modal GENIIS (Campagnes, Agents, Chat, Stats)' },
            { m: 'POST', p: '/api/geniis/full-launch-url', d: 'Lien SSO à usage unique (60s) « Ouvrir dans GENIIS ↗ » sans reconnexion' },
            { m: 'POST', p: '/api/integrations/wordpress/geniis-embed-session', d: 'Relais sécurisé pour l’espace Geniis intégré directement dans WordPress' },
            { m: 'POST', p: '/api/integrations/wordpress/geniis-full-launch', d: 'Lien SSO GENIIS complet 60s pour le plugin WordPress ↗' },
            { m: 'POST', p: '/api/bridge/v1/sync-site', d: 'Synchronisation idempotente upsert/disconnect + Audit Express asynchrone' },
            { m: 'POST', p: '/api/bridge/v1/launch-token', d: 'Code SSO 60s → GET /auth/geniis-sso?code=… (cookie HttpOnly signé)' },
            { m: 'GET', p: '/t.js · POST /v1/collect', d: 'Traceur universel < 4 Ko cookie-less + CWV + webhook tracking.verified' },
          ].map((ep) => (
            <div key={ep.p} className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <p className="font-mono text-teal-600 dark:text-teal-400 font-medium break-all">
                {ep.m} {ep.p}
              </p>
              <p className="text-slate-600 dark:text-slate-400 mt-1">{ep.d}</p>
            </div>
          ))}
        </div>

        {site && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5 text-xs space-y-1">
            <p className="font-medium text-slate-800 dark:text-slate-200">Traceur universel /t.js (site actif : {site.siteName})</p>
            <p className="font-mono text-[11px] text-teal-600 dark:text-teal-400 break-all">
              {`<script async defer src="${appUrl}/t.js?key=${site.genuisSiteKey}" data-genius-key="${site.genuisSiteKey}"></script>`}
            </p>
          </div>
        )}

        {sandboxOut && (
          <pre className="p-3.5 rounded-xl bg-slate-950 text-teal-300 text-[11px] font-mono overflow-x-auto">
            {sandboxOut}
          </pre>
        )}
      </section>

      {/* 10 Geniis Structured Agent Tools Gateway */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Wrench className="w-4 h-4 text-teal-500" />
            <span>Passerelle des 10 outils structurés Geniis AI</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Aucun accès DB direct accordé aux agents. L’outil <code className="font-mono">apply_approved_seo_fix</code> renvoie HTTP 403 sans validation humaine explicite.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <select
            value={selectedTool}
            onChange={(e) => setSelectedTool(e.target.value)}
            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono"
          >
            {geniisExposedTools.map((tool) => (
              <option key={tool} value={tool}>{tool}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 min-h-[44px] px-2 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={humanApproved}
              onChange={(e) => setHumanApproved(e.target.checked)}
              className="w-4 h-4 accent-teal-600"
            />
            <span>Validation humaine</span>
          </label>
          <button
            onClick={runTool}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium whitespace-nowrap"
          >
            Exécuter l’outil
          </button>
        </div>

        {toolOutput && (
          <pre className="p-3.5 rounded-xl bg-slate-950 text-teal-300 text-[11px] font-mono overflow-x-auto max-h-64">
            {toolOutput}
          </pre>
        )}
      </section>

      {/* WhatsAds Bridge + OAuth 2.0 PKCE Specs */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Liaison WhatsAds (vitrines locales & connexion sécurisée)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synchronisation automatique toutes les 6 h · Échanges chiffrés et autorisations validées par l’utilisateur
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onOpenWhatsAds && (
              <button
                type="button"
                onClick={() =>
                  onOpenWhatsAds(
                    site
                      ? {
                          sourceType: 'site',
                          siteId: site.id,
                          siteName: site.siteName,
                          sourceUrl: site.siteUrl,
                          title: site.siteName,
                          seoScore: site.seoScore,
                          loadSpeedMs: site.loadSpeedMs,
                          trackerActive: site.trackingStatus === 'tracking_active',
                        }
                      : undefined
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Ouvrir WhatsAds Campaign Cockpit' : 'Open WhatsAds Campaign Cockpit'}</span>
              </button>
            )}
            <button
              onClick={runWhatsAdsPull}
              disabled={busy}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Pull actifs</span>
            </button>
            <button
              onClick={sendWhatsAdsFeedback}
              disabled={busy || !site?.externalSiteId}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Envoyer score SEO</span>
            </button>
          </div>
        </div>

        <details className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5 text-xs">
          <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-300">
            {lang === 'fr' ? 'Paramètres techniques (réservés à votre équipe technique)' : 'Technical details (for developers)'}
          </summary>
          <div className="mt-2.5 space-y-1 font-mono text-[11px]">
            <p className="text-slate-500">Client ID : <span className="text-slate-900 dark:text-white">{whatsadsOAuthSpecs.clientId}</span></p>
            <p className="text-slate-500">Authorize : <span className="text-slate-900 dark:text-white break-all">{whatsadsOAuthSpecs.authorizeEndpoint}</span></p>
            <p className="text-slate-500">Token : <span className="text-slate-900 dark:text-white break-all">{whatsadsOAuthSpecs.tokenEndpoint}</span></p>
            <p className="text-slate-500">Autorisations : {whatsadsOAuthSpecs.scopes.join(', ')}</p>
          </div>
        </details>

        {pullMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{pullMsg}</p>}

        <div className="overflow-x-auto gseo-scroll max-h-[420px]">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-4 font-medium">Événement</th>
                <th className="py-2 px-3 font-medium">Actif</th>
                <th className="py-2 px-3 font-medium">Idempotency Key</th>
                <th className="py-2 pl-3 font-medium text-right">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {outbox.slice(0, 6).map((ob) => (
                <tr key={ob.id}>
                  <td className="py-2.5 pr-4 font-mono text-slate-900 dark:text-white">{ob.eventType}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500">{ob.canonicalAssetId}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500 truncate max-w-[180px]">{ob.idempotencyKey}</td>
                  <td className="py-2.5 pl-3 text-right text-slate-700 dark:text-slate-300">{ob.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Failed Sync Queue */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <span>{lang === 'fr' ? 'Synchronisations en attente de reprise' : 'Sync items awaiting retry'}</span>
          </h2>
          <span className="font-mono text-xs text-slate-500">{dlq.length}</span>
        </div>
        {dlq.length === 0 ? (
          <p className="text-xs text-slate-500">{lang === 'fr' ? 'Aucune synchronisation en échec actuellement.' : 'No failed sync items right now.'}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
            {dlq.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-slate-900 dark:text-white">{item.eventType} · {item.sourceProduct}</p>
                  <p className="text-slate-500 truncate">{item.errorReason}</p>
                </div>
                <button
                  onClick={() => handleReplayDlq(item.id)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 shrink-0"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rejouer</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* WordPress Plugin & Laravel/Composer SDK ZIP Downloads */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Plugin WordPress Genuis SEO (.ZIP)</h2>
              {site?.wpBridgeSecretConfigured && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Signature active
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Suite SEO complète : Sitemaps XML, <code className="font-mono">/llms.txt</code>, Score 0–100 & Anti-Cannibalisation, Schema Graph, Fil d’Ariane, OpenGraph, Redirections 301/404, IndexNow, WooCommerce, Rôles & multilingue. Traceur léger préconfiguré pour{' '}
              <span className="font-mono">{site?.genuisSiteKey || 'votre site'}</span>.
            </p>
            {site && (
              <WpBridgeCredentialsBox site={site} lang={lang} onRefresh={onRefresh} />
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              api
                .downloadVerifiedZip(
                  `/api/wordpress/download?siteKey=${encodeURIComponent(site?.genuisSiteKey || '')}`,
                  'genuis-seo-connector-1.1.0.zip'
                )
                .catch((err) => {
                  const box = document.getElementById('gseo-wp-int-err');
                  if (box) box.textContent = err instanceof Error ? err.message : 'Téléchargement impossible.';
                });
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium whitespace-nowrap w-fit"
          >
            <Download className="w-4 h-4" />
            <span>Télécharger WordPress (.ZIP)</span>
          </button>
          <span id="gseo-wp-int-err" className="text-xs text-rose-600 dark:text-rose-400" />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Package Laravel / Composer SDK V1.0 (.ZIP)</h2>
            <p className="text-xs text-slate-500 mt-1">
              Client PHP 8.1+ (<code className="font-mono">GeniusSeoClient</code>, connexion signée sécurisée et suivi des visites robots).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              api.downloadProtectedFile(
                `/api/sdk/laravel/download?siteKey=${encodeURIComponent(site?.genuisSiteKey || '')}`,
                'genius-seo-laravel-sdk-1.0.0.zip'
              )
            }
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border border-teal-500/40 text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 text-sm font-medium whitespace-nowrap w-fit"
          >
            <Download className="w-4 h-4" />
            <span>Télécharger SDK Laravel (.ZIP)</span>
          </button>
        </div>
      </section>

      {/* Universal Multi-Technology Deploy Hub (Cloudflare, Shopify, Webflow, Next.js, Nginx, Apache, HTML/GTM, JSON) */}
      <UniversalDeployPanel site={site} lang={lang} />

      {/* Sanitized Integration Audit Logs */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Journal d’audit des ponts (jetons & signatures jamais journalisés)
          </h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs gseo-scroll max-h-[380px] pr-1">
          {auditLogs.slice(0, 10).map((log) => (
            <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div className="min-w-0">
                <span className="font-mono text-slate-900 dark:text-white">{log.endpoint}</span>
                <span className="text-slate-400 mx-1.5">·</span>
                <span className="text-slate-600 dark:text-slate-400">{log.note}</span>
              </div>
              <span className="font-mono tabular-nums text-slate-500 shrink-0">
                HTTP {log.statusCode} · {log.outcome}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

const WpBridgeCredentialsBox: React.FC<{ site: SiteRecord; lang: Lang; onRefresh: () => void }> = ({
  site,
  lang,
  onRefresh,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ siteKey: string; keyId: string; secret: string } | null>(null);

  const handleCopy = (label: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleRotate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.rotateWordPressCredentials(site.id);
      setRevealed({ siteKey: res.siteKey, keyId: res.keyId, secret: res.secret });
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de génération.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.revokeWordPressCredentials(site.id);
      setRevealed(null);
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de révocation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-teal-600" />
          {lang === 'fr' ? 'Clés de connexion WordPress sécurisées (par site)' : 'Secure WordPress site credentials (per site)'}
        </span>
        {site.wpBridgeKeyId && (
          <span className="font-mono text-[11px] text-slate-500">Key ID : {site.wpBridgeKeyId}</span>
        )}
      </div>
      <p className="text-[11px] text-slate-600 dark:text-slate-400">
        {lang === 'fr'
          ? '1) Installez le ZIP dans WordPress · 2) Générez une clé secrète dédiée ici · 3) Collez Site Key, Key ID et Secret dans Genuis SEO → Réglages & Test connexion.'
          : '1) Upload ZIP to WordPress · 2) Generate a dedicated secret key here · 3) Paste Site Key, Key ID, and Secret in Genuis SEO → Settings & Connection Test.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={handleRotate}
          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold disabled:opacity-50"
        >
          <KeyRound className="w-3 h-3" />
          <span>{site.wpBridgeSecretConfigured ? 'Renouveler la clé secrète' : 'Générer une clé secrète'}</span>
        </button>
        {site.wpBridgeSecretConfigured && (
          <button
            type="button"
            disabled={busy}
            onClick={handleRevoke}
            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-[11px] font-semibold disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            <span>Révoquer</span>
          </button>
        )}
      </div>
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
      {revealed && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
          <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
            Copiez ces valeurs maintenant — la clé secrète ne sera plus réaffichée.
          </p>
          {[
            ['Site Key', revealed.siteKey],
            ['Key ID', revealed.keyId],
            ['Clé secrète', revealed.secret],
          ].map(([label, val]) => (
            <div key={label} className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-md px-2.5 py-1.5 border border-amber-200/70 dark:border-amber-800/50">
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">{label}</span>
                <code className="font-mono text-[11px] text-slate-900 dark:text-white break-all">{val}</code>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(label, val)}
                className="shrink-0 p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Copier"
              >
                {copiedKey === label ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
