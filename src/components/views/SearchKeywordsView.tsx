import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Check, Compass, Copy, Download, Link2, LogOut, MapPin, Plus, RefreshCw, Search, Upload } from 'lucide-react';
import type {
  CompetitorRecord,
  DataStatus,
  GeniisEmbedContext,
  GeniisEmbedTab,
  InjectionPlacement,
  KeywordRecord,
  Lang,
  Organization,
  PlanConfig,
  SeoDiffGuardRecord,
  SerpObservation,
  SiteRecord,
  SocialCommentInsight,
  WhatsAdsContextPrefill,
} from '../../../shared/types';
import type { ExplorerDemandInsightsSummary } from '../../../shared/explorerContracts';
import { api } from '../../lib/api';
import { InjectionPlacementModal } from '../InjectionPlacementModal';
import { KeywordTelemetryStrip, buildKeywordSeries } from '../ui/KeywordMiniCharts';
import { KeywordAnalysisModal } from './KeywordAnalysisModal';

interface SearchKeywordsViewProps {
  lang: Lang;
  site?: SiteRecord;
  keywords: KeywordRecord[];
  serpObservations: SerpObservation[];
  competitors?: CompetitorRecord[];
  seoDiffGuards?: SeoDiffGuardRecord[];
  socialComments?: SocialCommentInsight[];
  organization?: Organization;
  plans?: PlanConfig[];
  featureFlags?: Record<string, boolean>;
  onRefresh: () => void;
  onOpenWhatsAds?: (context?: WhatsAdsContextPrefill) => void;
  onOpenGeniis?: (opts?: { siteId?: string; targetTab?: GeniisEmbedTab; context?: GeniisEmbedContext }) => void;
}

type ConnectorsStatus = Awaited<ReturnType<typeof api.getConnectorsStatus>>;
type GscReport = Awaited<ReturnType<typeof api.fetchGscReport>>;
type BingReport = Awaited<ReturnType<typeof api.fetchBingReport>>;

const DATA_STATUS_LABELS: Record<DataStatus, string> = {
  measured: 'Mesuré',
  official: 'Officiel',
  observed: 'Observé',
  calculated: 'Calculé',
  estimated: 'Estimé',
  predicted: 'Prédit',
  unverified: 'Non vérifié',
  unavailable: 'Indisponible',
};

export const SearchKeywordsView: React.FC<SearchKeywordsViewProps> = ({
  lang,
  site,
  keywords,
  serpObservations,
  competitors = [],
  seoDiffGuards = [],
  socialComments = [],
  organization,
  plans = [],
  featureFlags = {},
  onRefresh,
  onOpenWhatsAds,
  onOpenGeniis,
}) => {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [intent, setIntent] = useState<KeywordRecord['intent']>('commercial');
  const [cluster, setCluster] = useState('Acquisition locale');
  const [adding, setAdding] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvMsg, setCsvMsg] = useState('');
  const [analyzedKeyword, setAnalyzedKeyword] = useState<KeywordRecord | null>(null);
  const [injectKeyword, setInjectKeyword] = useState<KeywordRecord | null>(null);
  const [injectBusy, setInjectBusy] = useState(false);
  const [injectNotice, setInjectNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const activePlan = plans.find((p) => p.code === organization?.planCode);
  const manualEnabled =
    (activePlan?.manualSemanticInjectionEnabled ?? true) && (featureFlags.semanticInjectionManual ?? true);
  const autoEnabled =
    (activePlan?.autoSemanticInjectionEnabled ?? false) && (featureFlags.semanticInjectionAuto ?? true);

  // Official search connectors state
  const [connectors, setConnectors] = useState<ConnectorsStatus | null>(null);
  const [gscSiteUrl, setGscSiteUrl] = useState(site?.siteUrl || '');
  const [gscBusy, setGscBusy] = useState(false);
  const [gscMsg, setGscMsg] = useState('');
  const [gscError, setGscError] = useState('');
  const [gscReport, setGscReport] = useState<GscReport | null>(null);
  const [copiedRedirect, setCopiedRedirect] = useState(false);

  const [bingBusy, setBingBusy] = useState(false);
  const [bingError, setBingError] = useState('');
  const [bingReport, setBingReport] = useState<BingReport | null>(null);

  const [yandexBusy, setYandexBusy] = useState(false);
  const [yandexError, setYandexError] = useState('');
  const [yandexHostsCount, setYandexHostsCount] = useState<number | null>(null);

  const [serpTerm, setSerpTerm] = useState('');
  const [serpEngine, setSerpEngine] = useState<'google' | 'bing' | 'yandex'>('google');
  const [serpDevice, setSerpDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [serpPosition, setSerpPosition] = useState('');
  const [serpBusy, setSerpBusy] = useState(false);
  const [explorerInsights, setExplorerInsights] = useState<ExplorerDemandInsightsSummary | null>(null);
  const [addedDemandTerm, setAddedDemandTerm] = useState<string | null>(null);

  useEffect(() => {
    if (site?.siteUrl) {
      setGscSiteUrl(site.siteUrl);
    }
  }, [site?.siteUrl]);

  const loadConnectors = useCallback(async () => {
    try {
      const status = await api.getConnectorsStatus();
      setConnectors(status);
      if (status.gsc.lastSiteUrl) {
        setGscSiteUrl((prev) => prev || status.gsc.lastSiteUrl || '');
      }
    } catch {
      // Keep honest fallback UI
    }
  }, []);

  useEffect(() => {
    loadConnectors();
    const params = new URLSearchParams(window.location.search);
    if (params.get('gsc') === 'connected') {
      setGscMsg(
        lang === 'fr'
          ? 'Google Search Console est connecté. Cliquez sur « Synchroniser requêtes officielles ».'
          : 'Google Search Console is connected. Click "Sync official queries".'
      );
    } else if (params.get('oauth_error')) {
      setGscError(`Connexion : ${params.get('oauth_error')}`);
    }
    api
      .getExplorerDemandInsights()
      .then((res) => {
        if (res.ok) setExplorerInsights(res.insights);
      })
      .catch(() => {
        // Silent optional enrichment
      });
  }, [lang, loadConnectors]);

  const handleConnectGsc = async () => {
    setGscBusy(true);
    setGscError('');
    setGscMsg('');
    try {
      const res = await api.getGoogleAuthorizeUrl('gsc');
      if (res.configured && res.authUrl) {
        window.location.assign(res.authUrl);
        return;
      }
      setGscError(
        res.error ||
          (lang === 'fr'
            ? 'La connexion directe Google Search Console n’est pas encore activée par votre administrateur.'
            : 'Direct Google Search Console connection is not enabled by your administrator yet.')
      );
      await loadConnectors();
    } catch (err) {
      setGscError(err instanceof Error ? err.message : 'Erreur de connexion GSC');
    } finally {
      setGscBusy(false);
    }
  };

  const handleSyncGsc = async () => {
    if (!gscSiteUrl.trim()) return;
    setGscBusy(true);
    setGscError('');
    setGscMsg('');
    try {
      const report = await api.fetchGscReport(gscSiteUrl.trim());
      setGscReport(report);
      setGscMsg(
        lang === 'fr'
          ? `${report.queries.length} requêtes officielles GSC synchronisées (${report.period}).`
          : `${report.queries.length} official GSC queries synced (${report.period}).`
      );
      await loadConnectors();
    } catch (err) {
      setGscError(err instanceof Error ? err.message : 'Erreur synchro GSC');
    } finally {
      setGscBusy(false);
    }
  };

  const handleDisconnectGsc = async () => {
    setGscBusy(true);
    setGscError('');
    try {
      await api.disconnectGoogle('gsc');
      setGscReport(null);
      setGscMsg(lang === 'fr' ? 'Search Console déconnecté.' : 'Search Console disconnected.');
      await loadConnectors();
    } catch (err) {
      setGscError(err instanceof Error ? err.message : 'Erreur déconnexion GSC');
    } finally {
      setGscBusy(false);
    }
  };

  const handleSyncBing = async () => {
    const targetUrl = gscSiteUrl.trim() || site?.siteUrl || '';
    if (!targetUrl) return;
    setBingBusy(true);
    setBingError('');
    try {
      const report = await api.fetchBingReport(targetUrl);
      setBingReport(report);
    } catch (err) {
      setBingError(err instanceof Error ? err.message : 'Bing Webmaster non configuré');
    } finally {
      setBingBusy(false);
    }
  };

  const handleCheckYandex = async () => {
    setYandexBusy(true);
    setYandexError('');
    try {
      const res = await api.fetchYandexHosts();
      setYandexHostsCount(res.hosts.length);
    } catch (err) {
      setYandexError(err instanceof Error ? err.message : 'Yandex Webmaster non configuré');
    } finally {
      setYandexBusy(false);
    }
  };

  const handleCopyRedirect = () => {
    if (!connectors?.redirectUri) return;
    navigator.clipboard?.writeText(connectors.redirectUri).catch(() => {});
    setCopiedRedirect(true);
    setTimeout(() => setCopiedRedirect(false), 1800);
  };

  const filtered = keywords.filter((k) =>
    k.term.toLowerCase().includes(query.toLowerCase()) ||
    k.cluster.toLowerCase().includes(query.toLowerCase())
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !term.trim()) return;
    setAdding(true);
    try {
      await api.addKeyword({
        siteId: site.id,
        term: term.trim(),
        intent,
        cluster: cluster.trim() || 'Opportunités',
        targetUrl: '/',
      });
      setTerm('');
      onRefresh();
    } finally {
      setAdding(false);
    }
  };

  const handleObserveSerp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !serpTerm.trim() || serpBusy) return;
    setSerpBusy(true);
    try {
      const numPos = serpPosition.trim() ? Number(serpPosition.trim()) : null;
      const validPos = numPos && Number.isInteger(numPos) && numPos >= 1 && numPos <= 100 ? numPos : null;
      await api.observeSerp({
        siteId: site.id,
        term: serpTerm.trim(),
        engine: serpEngine,
        countryCode: site.countryCode || 'BJ',
        language: site.language || 'fr',
        device: serpDevice,
        position: validPos,
      });
      setSerpTerm('');
      setSerpPosition('');
      onRefresh();
    } finally {
      setSerpBusy(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !csvText.trim() || importingCsv) return;
    setImportingCsv(true);
    setCsvMsg('');
    try {
      const res = await api.importKeywordsCsv({ siteId: site.id, csvText: csvText.trim() });
      setCsvMsg(
        lang === 'fr'
          ? `${res.addedCount} mot(s)-clé(s) importé(s), ${res.skippedDuplicates} doublon(s) ignoré(s).`
          : `${res.addedCount} keyword(s) imported, ${res.skippedDuplicates} duplicate(s) skipped.`
      );
      setCsvText('');
      onRefresh();
    } catch (err) {
      setCsvMsg(err instanceof Error ? err.message : 'Erreur import CSV');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['term', 'intent', 'cluster', 'targetUrl', 'positionObserved', 'volumeEst', 'difficulty', 'dataStatus', 'source'].join(',');
    const rows = keywords.map((k) =>
      [k.term, k.intent, k.cluster, k.targetUrl, k.positionObserved ?? '', k.volumeEst, k.difficulty, k.dataStatus, k.source]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `keywords-${site?.normalizedDomain || 'genius-seo'}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleApplyKeywordInjection = async (
    kw: KeywordRecord,
    payload: {
      mode: 'manual' | 'auto_safe';
      placement: InjectionPlacement;
      targetUrl: string;
      h2: string;
      paragraph: string;
      faqQuestion: string;
      faqAnswer: string;
    }
  ) => {
    if (!site) return;
    setInjectBusy(true);
    setInjectNotice(null);
    try {
      const faqJsonLd = JSON.stringify(
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: payload.faqQuestion,
              acceptedAnswer: { '@type': 'Answer', text: payload.faqAnswer },
            },
          ],
        },
        null,
        2
      );
      const res = await api.applySemanticInjection({
        siteId: site.id,
        opportunityId: `kw_${kw.id}`,
        mode: payload.mode,
        placement: payload.placement,
        targetUrl: payload.targetUrl,
        injectedContent: {
          h2: payload.h2,
          paragraph: payload.paragraph,
          faqJsonLd,
        },
      });
      setInjectKeyword(null);
      setInjectNotice({
        ok: true,
        text: res.notice || (lang === 'fr' ? `Injection appliquée pour « ${kw.term} ».` : `Injection applied for "${kw.term}".`),
      });
      onRefresh();
    } catch (err) {
      setInjectNotice({ ok: false, text: err instanceof Error ? err.message : 'Injection impossible' });
    } finally {
      setInjectBusy(false);
    }
  };

  const cannibalizationGroups = Object.entries(
    keywords.reduce<Record<string, KeywordRecord[]>>((acc, kw) => {
      const url = kw.targetUrl || '/';
      if (!acc[url]) acc[url] = [];
      acc[url].push(kw);
      return acc;
    }, {})
  ).filter(([, list]) => list.length >= 2);

  const clusterGroups = Object.entries(
    keywords.reduce<Record<string, number>>((acc, kw) => {
      const key = kw.cluster || 'Général';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  const gscConnected = Boolean(connectors?.gsc.connected);
  const gscConfigured = Boolean(connectors?.gsc.configured);
  const bingConfigured = Boolean(connectors?.bing.configured);
  const yandexConfigured = Boolean(connectors?.yandex.configured);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-lg sm:text-2xl font-semibold text-slate-900 dark:text-white">
          {lang === 'fr' ? 'Search Control, Mots-clés & SERP Tracker' : 'Search Control, Keywords & SERP Tracker'}
        </h1>
        <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1 leading-snug">
          {lang === 'fr'
            ? 'Chaque métrique affiche explicitement sa source et son statut (officiel, observé ou estimé). Les positions sont des observations datées.'
            : 'Every metric declares its source and status (official, observed, or estimated). Rankings are dated observations.'}
        </p>
      </div>

      {/* Search Control official connectors */}
      <div className="flex overflow-x-auto gap-3 pb-1 -mx-1 px-1 gseo-no-scrollbar lg:grid lg:grid-cols-3 lg:gap-4 lg:overflow-visible lg:mx-0 lg:px-0 lg:pb-0">
        {/* Google Search Console */}
        <div className="min-w-[82vw] sm:min-w-[340px] lg:min-w-0 shrink-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3.5 sm:p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">Google Search Console</p>
              <span className={`text-[11px] font-mono shrink-0 ${gscConnected ? 'text-emerald-600 dark:text-emerald-400' : gscConfigured ? 'text-teal-600 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {gscConnected ? 'connecté' : gscConfigured ? 'prêt à relier' : 'non activé'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {lang === 'fr'
                ? 'Requêtes officielles, clics, impressions, taux de clic et position moyenne en connexion sécurisée.'
                : 'Official queries, clicks, impressions, click-through rate, and average ranking via secure connection.'}
            </p>
            {connectors?.redirectUri && !gscConfigured && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                <span className="font-mono truncate">{connectors.redirectUri}</span>
                <button type="button" onClick={handleCopyRedirect} className="shrink-0 p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800" title="Copier Redirect URI">
                  {copiedRedirect ? <Check className="w-3 h-3 text-teal-500" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <input
              value={gscSiteUrl}
              onChange={(e) => setGscSiteUrl(e.target.value)}
              placeholder="https://exemple.com/ ou sc-domain:exemple.com"
              className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs font-mono text-slate-900 dark:text-white"
            />
            {!gscConnected ? (
              <button
                type="button"
                onClick={handleConnectGsc}
                disabled={gscBusy}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60 whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'fr' ? 'Relier Search Console' : 'Connect Search Console'}</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSyncGsc}
                  disabled={gscBusy || !gscSiteUrl.trim()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${gscBusy ? 'animate-spin' : ''}`} />
                  <span className="truncate">{lang === 'fr' ? 'Synchroniser' : 'Sync'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectGsc}
                  disabled={gscBusy}
                  className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 rounded-lg border border-rose-300 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'fr' ? 'Déconnecter' : 'Disconnect'}</span>
                </button>
              </div>
            )}
            {gscMsg && <p className="text-[11px] text-teal-600 dark:text-teal-400">{gscMsg}</p>}
            {gscError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{gscError}</p>}
          </div>
        </div>

        {/* Bing Webmaster Tools */}
        <div className="min-w-[82vw] sm:min-w-[340px] lg:min-w-0 shrink-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3.5 sm:p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">Bing Webmaster Tools</p>
              <span className={`text-[11px] font-mono shrink-0 ${bingConfigured ? 'text-teal-600 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {bingConfigured ? 'configuré' : 'clé API requise'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Couverture IndexNow & statistiques officielles Bing Webmaster.
            </p>
            {!bingConfigured && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-2">
                {lang === 'fr' ? 'Clé d’accès Bing à activer côté administration.' : 'Bing access key to enable in administration.'}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleSyncBing}
              disabled={bingBusy || !(gscSiteUrl.trim() || site?.siteUrl)}
              className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${bingBusy ? 'animate-spin' : ''}`} />
              <span>Synchroniser Bing</span>
            </button>
            {bingReport && (
              <p className="text-[11px] text-teal-600 dark:text-teal-400">
                {bingReport.queries.length} requêtes officielles Bing chargées.
              </p>
            )}
            {bingError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{bingError}</p>}
          </div>
        </div>

        {/* Yandex Webmaster */}
        <div className="min-w-[82vw] sm:min-w-[340px] lg:min-w-0 shrink-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3.5 sm:p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">Yandex Webmaster</p>
              <span className={`text-[11px] font-mono shrink-0 ${yandexConfigured ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500'}`}>
                {yandexConfigured ? 'configuré' : 'optionnel'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Visibilité multilingue internationale (marchés russophones et Europe de l’Est).
            </p>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleCheckYandex}
              disabled={yandexBusy}
              className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${yandexBusy ? 'animate-spin' : ''}`} />
              <span>Vérifier hôtes Yandex</span>
            </button>
            <p className="text-[11px] text-slate-500">
              {yandexHostsCount !== null
                ? `${yandexHostsCount} site(s) vérifié(s) côté Yandex.`
                : yandexConfigured
                  ? (lang === 'fr' ? 'Accès Yandex actif.' : 'Yandex access active.')
                  : (lang === 'fr' ? 'Accès Yandex optionnel à configurer.' : 'Optional Yandex access not yet enabled.')}
            </p>
            {yandexError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{yandexError}</p>}
          </div>
        </div>
      </div>

      {/* Signaux de demande anonymisés issus de GENIUS EXPLORER */}
      {explorerInsights &&
        (explorerInsights.unmetDemands.length > 0 || explorerInsights.topCategories.length > 0) && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>
                    {lang === 'fr'
                      ? 'Opportunités issues de GENIUS EXPLORER (données agrégées anonymisées)'
                      : 'GENIUS EXPLORER Demand Signals (Anonymized Aggregates)'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Tendances et recherches sans résultat détectées dans l’écosystème, sans jamais exposer les coordonnées des demandeurs.'
                    : 'Zero-result searches and high-demand categories aggregated without exposing personal requester contact info.'}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                {explorerInsights.totalSearches} {lang === 'fr' ? 'recherche(s)' : 'search(es)'} · {explorerInsights.zeroResultSearches}{' '}
                {lang === 'fr' ? 'sans résultat' : 'zero-result'}
              </span>
            </div>

            {explorerInsights.unmetDemands.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-100 dark:border-slate-800">
                {explorerInsights.unmetDemands.slice(0, 6).map((item, idx) => {
                  const alreadyTracked = keywords.some(
                    (k) => k.term.toLowerCase() === item.topic.toLowerCase()
                  );
                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-white">{item.topic}</span>
                        <span className="text-slate-500 dark:text-slate-400 ml-2 font-mono tabular-nums">
                          {item.city ? `${item.city} · ` : ''}
                          {item.occurrencesCount} {lang === 'fr' ? 'requête(s)' : 'query(ies)'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!site || alreadyTracked}
                        onClick={async () => {
                          if (!site) return;
                          await api.addKeyword({
                            siteId: site.id,
                            term: item.topic,
                            intent: 'commercial',
                            cluster: 'GENIUS EXPLORER Demande',
                            targetUrl: '/',
                          });
                          setAddedDemandTerm(item.topic);
                          onRefresh();
                        }}
                        className="min-h-[32px] px-3 rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 font-medium whitespace-nowrap disabled:opacity-50"
                      >
                        {alreadyTracked || addedDemandTerm === item.topic
                          ? lang === 'fr'
                            ? 'Suivi actif'
                            : 'Tracked'
                          : lang === 'fr'
                          ? '+ Cibler en mot-clé'
                          : '+ Track Keyword'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      {/* Official GSC Queries Table */}
      {gscReport && (
        <div className="rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Requêtes officielles Google Search Console
              </h2>
              <p className="text-[11px] font-mono text-teal-600 dark:text-teal-400">
                gsc · officiel · {gscReport.siteUrl} · {gscReport.period}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">{gscReport.queries.length} requêtes</span>
          </div>
          <div className="overflow-x-auto gseo-scroll max-h-[420px]">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Requête</th>
                  <th className="py-2.5 px-4 font-medium text-right">Clics</th>
                  <th className="py-2.5 px-4 font-medium text-right">Impressions</th>
                  <th className="py-2.5 px-4 font-medium text-right">CTR</th>
                  <th className="py-2.5 px-4 font-medium text-right">Position</th>
                  <th className="py-2.5 px-5 font-medium text-right">Provenance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {gscReport.queries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-5 text-center text-slate-500">
                      Aucune requête retournée pour cette période par Google Search Console.
                    </td>
                  </tr>
                ) : (
                  gscReport.queries.map((q) => (
                    <tr key={q.query} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 px-5 font-medium text-slate-900 dark:text-white">{q.query}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">{q.clicks}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">{q.impressions}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">{q.ctrPct}%</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-teal-600 dark:text-teal-400">{q.position}</td>
                      <td className="py-2.5 px-5 text-right font-mono text-[11px] text-teal-600 dark:text-teal-400">gsc · officiel</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Official Bing Queries Table */}
      {bingReport && bingReport.queries.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Requêtes officielles Bing Webmaster
            </h2>
            <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400">bing · officiel</span>
          </div>
          <div className="overflow-x-auto gseo-scroll max-h-[420px]">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Requête</th>
                  <th className="py-2.5 px-4 font-medium text-right">Clics</th>
                  <th className="py-2.5 px-4 font-medium text-right">Impressions</th>
                  <th className="py-2.5 px-5 font-medium text-right">Position</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {bingReport.queries.map((q) => (
                  <tr key={q.query}>
                    <td className="py-2.5 px-5 font-medium text-slate-900 dark:text-white">{q.query}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{q.clicks}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{q.impressions}</td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums">{q.position}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add keyword form */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
      >
        <input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder={lang === 'fr' ? 'Nouveau mot-clé à suivre…' : 'New keyword to track…'}
          className="md:col-span-5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
        />
        <select
          value={intent}
          onChange={(e) => setIntent(e.target.value as KeywordRecord['intent'])}
          className="md:col-span-2 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
        >
          <option value="local">Local</option>
          <option value="transactional">Transactionnel</option>
          <option value="commercial">Commercial</option>
          <option value="informational">Informationnel</option>
        </select>
        <input
          value={cluster}
          onChange={(e) => setCluster(e.target.value)}
          placeholder="Cluster sémantique"
          className="md:col-span-3 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          disabled={!site || adding || !term.trim()}
          className="md:col-span-2 inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'fr' ? 'Ajouter' : 'Add'}</span>
        </button>
      </form>

      {/* Keywords Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {filtered.length} {lang === 'fr' ? 'mots-clés suivis' : 'tracked keywords'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCsvImport((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={keywords.length === 0}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'fr' ? 'Filtrer…' : 'Filter…'}
                className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {showCsvImport && (
          <form onSubmit={handleImportCsv} className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                Format CSV (séparateur <code className="font-mono">,</code> ou <code className="font-mono">;</code>) : <code className="font-mono">mot-clé, intention, cluster, url_cible</code>. Aucun volume inventé.
              </p>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (ev) => {
                  const f = ev.target.files?.[0];
                  if (f) setCsvText(await f.text());
                }}
                className="text-xs text-slate-500"
              />
            </div>
            <textarea
              rows={3}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'term,intent,cluster,targetUrl\nmot-cle-principal,local,Acquisition,/'}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs font-mono text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={!site || importingCsv || !csvText.trim()}
                className="min-h-[38px] px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
              >
                {importingCsv ? 'Import…' : 'Importer et dédupliquer'}
              </button>
              {csvMsg && <span className="text-xs text-teal-600 dark:text-teal-400">{csvMsg}</span>}
            </div>
          </form>
        )}

        {injectNotice && (
          <div
            className={`mx-5 my-3 rounded-xl px-4 py-2.5 text-xs font-medium border ${
              injectNotice.ok
                ? 'bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/30 text-teal-800 dark:text-teal-200'
                : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            {injectNotice.text}
          </div>
        )}

        <div className="overflow-x-auto gseo-scroll max-h-[420px]">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3 px-5 font-medium">Mot-clé & cluster</th>
                <th className="py-3 px-4 font-medium">Intention</th>
                <th className="py-3 px-4 font-medium text-right">Position</th>
                <th className="py-3 px-4 font-medium text-right">Vol.</th>
                <th className="py-3 px-4 font-medium text-right">KD</th>
                <th className="py-3 px-4 font-medium text-right">Source & statut</th>
                <th className="py-3 px-5 font-medium text-right">Actions SEO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filtered.map((kw) => {
                const telemetry = buildKeywordSeries(kw, serpObservations, lang);
                return (
                <tr key={kw.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-5">
                    <div className="flex items-center gap-3 min-w-[260px]">
                      <KeywordTelemetryStrip
                        compact
                        points={telemetry.points}
                        bars={telemetry.bars}
                        tone={telemetry.tone}
                        badgeText={telemetry.badgeText}
                        caption={telemetry.isRealSerp ? (lang === 'fr' ? 'SERP Live' : 'SERP Live') : (lang === 'fr' ? 'Courbe' : 'Trend')}
                        onClick={() => setAnalyzedKeyword(kw)}
                        title={lang === 'fr' ? 'Ouvrir l’analyse détaillée et l’historique SERP' : 'Open detailed SERP analysis'}
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white">{kw.term}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{kw.cluster} · {kw.targetUrl}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300 capitalize">{kw.intent}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {kw.positionObserved ? `#${kw.positionObserved}` : '—'}
                    </span>
                    {kw.positionDelta !== 0 && (
                      <span className={`ml-1.5 text-[11px] ${kw.positionDelta > 0 ? 'text-teal-500' : 'text-rose-500'}`}>
                        {kw.positionDelta > 0 ? `+${kw.positionDelta}` : kw.positionDelta}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {kw.volumeEst > 0 ? kw.volumeEst.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US') : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {kw.difficulty > 0 ? kw.difficulty : '—'}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-500">
                    {kw.source} · {DATA_STATUS_LABELS[kw.dataStatus] || kw.dataStatus}
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAnalyzedKeyword(kw)}
                        className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <BarChart3 className="w-3 h-3 text-teal-500" />
                        <span>{lang === 'fr' ? 'Analyser' : 'Analyze'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInjectKeyword(kw)}
                        className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-[11px] font-medium text-white"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>{lang === 'fr' ? 'Injecter' : 'Inject'}</span>
                      </button>
                      {onOpenWhatsAds && site && (
                        <button
                          type="button"
                          onClick={() => {
                            const rawTarget = kw.targetUrl || '/';
                            const fullUrl = /^https?:\/\//i.test(rawTarget)
                              ? rawTarget
                              : `${site.siteUrl.replace(/\/+$/, '')}/${rawTarget.replace(/^\/+/, '')}`;
                            onOpenWhatsAds({
                              sourceType: 'keyword',
                              siteId: site.id,
                              siteName: site.siteName,
                              sourceUrl: fullUrl,
                              title: kw.term,
                              focusKeyword: kw.term,
                              seoScore: site.seoScore,
                              trackerActive: site.trackingStatus === 'tracking_active',
                            });
                          }}
                          className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg border border-teal-600/40 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                        >
                          <span>WhatsAds</span>
                        </button>
                      )}
                      {onOpenGeniis && site && (
                        <button
                          type="button"
                          onClick={() => {
                            const rawTarget = kw.targetUrl || '/';
                            const fullUrl = /^https?:\/\//i.test(rawTarget)
                              ? rawTarget
                              : `${site.siteUrl.replace(/\/+$/, '')}/${rawTarget.replace(/^\/+/, '')}`;
                            onOpenGeniis({
                              siteId: site.id,
                              targetTab: 'campaigns',
                              context: {
                                source: 'keyword',
                                siteId: site.id,
                                siteName: site.siteName,
                                siteUrl: site.siteUrl,
                                keyword: kw.term,
                                targetUrl: fullUrl,
                                seoScore: site.seoScore,
                              },
                            });
                          }}
                          className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <span>GENIIS</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cannibalization & Semantic Clustering Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Détecteur de cannibalisation (mapping URL cible)
          </h2>
          {cannibalizationGroups.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune URL partagée par plusieurs mots-clés concurrents.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
              {cannibalizationGroups.map(([url, list]) => (
                <div key={url} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-amber-600 dark:text-amber-400">{url}</span>
                    <span className="font-mono text-slate-500">{list.length} requêtes</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 truncate">
                    {list.map((k) => k.term).join(', ')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Clusters sémantiques actifs
          </h2>
          {clusterGroups.length === 0 ? (
            <p className="text-xs text-slate-500">Ajoutez des mots-clés pour structurer vos clusters.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
              {clusterGroups.slice(0, 6).map(([name, count]) => (
                <div key={name} className="py-2 flex items-center justify-between">
                  <span className="text-slate-800 dark:text-slate-200">{name}</span>
                  <span className="font-mono tabular-nums text-teal-600 dark:text-teal-400">{count} mot(s)-clé(s)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SERP Tracker Dated Observations */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              SERP Tracker — Observations datées
            </h2>
            <p className="text-[11px] text-slate-500">
              Les positions sont des observations ponctuelles par moteur, pays et appareil — jamais des vérités permanentes.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500">{serpObservations.length}</span>
        </div>
        <form onSubmit={handleObserveSerp} className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            value={serpTerm}
            onChange={(e) => setSerpTerm(e.target.value)}
            placeholder={lang === 'fr' ? 'Requête observée…' : 'Observed query…'}
            className="sm:col-span-5 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
          />
          <select
            value={serpEngine}
            onChange={(e) => setSerpEngine(e.target.value as 'google' | 'bing' | 'yandex')}
            className="sm:col-span-2 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
          >
            <option value="google">Google</option>
            <option value="bing">Bing</option>
            <option value="yandex">Yandex</option>
          </select>
          <select
            value={serpDevice}
            onChange={(e) => setSerpDevice(e.target.value as 'mobile' | 'desktop')}
            className="sm:col-span-2 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
          >
            <option value="mobile">Mobile</option>
            <option value="desktop">Desktop</option>
          </select>
          <input
            type="number"
            min={1}
            max={100}
            value={serpPosition}
            onChange={(e) => setSerpPosition(e.target.value)}
            placeholder="Pos. (1-100)"
            className="sm:col-span-1 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-xs font-mono"
          />
          <button
            type="submit"
            disabled={!site || serpBusy || !serpTerm.trim()}
            className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
          >
            {serpBusy ? '…' : lang === 'fr' ? 'Noter obs.' : 'Log obs.'}
          </button>
        </form>
        <div className="overflow-x-auto gseo-scroll max-h-[420px]">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-5 font-medium">Requête</th>
                <th className="py-2.5 px-3 font-medium">Moteur</th>
                <th className="py-2.5 px-3 font-medium">Pays / Langue</th>
                <th className="py-2.5 px-3 font-medium">Appareil</th>
                <th className="py-2.5 px-3 font-medium text-right">Position</th>
                <th className="py-2.5 px-5 font-medium text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {serpObservations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-5 text-center text-slate-500">
                    Aucune observation SERP enregistrée pour ce site.
                  </td>
                </tr>
              ) : (
                serpObservations.map((obs) => (
                  <tr key={obs.id}>
                    <td className="py-2.5 px-5 font-medium text-slate-900 dark:text-white">{obs.term}</td>
                    <td className="py-2.5 px-3 capitalize text-slate-600 dark:text-slate-300">{obs.engine}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{obs.countryCode} / {obs.language}</td>
                    <td className="py-2.5 px-3 text-slate-500">{obs.device}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-teal-600 dark:text-teal-400">
                      {obs.position ? `#${obs.position}` : '—'}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono text-slate-400">
                      {new Date(obs.observedAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Keyword Detailed Analytics Modal */}
      <KeywordAnalysisModal
        lang={lang}
        keyword={analyzedKeyword}
        serpObservations={serpObservations}
        competitors={competitors}
        seoDiffGuards={seoDiffGuards}
        socialComments={socialComments}
        onClose={() => setAnalyzedKeyword(null)}
        onRequestInject={(kw) => setInjectKeyword(kw)}
      />

      {/* Guided Injection Modal for Keywords */}
      {injectKeyword && (
        <InjectionPlacementModal
          open={Boolean(injectKeyword)}
          lang={lang}
          query={injectKeyword.term}
          targetUrl={injectKeyword.targetUrl || '/'}
          initialH2={`${injectKeyword.term} : guide pratique & solutions`}
          initialParagraph={`Découvrez comment optimiser « ${injectKeyword.term} » grâce à une approche mesurable, adaptée au marché ${site?.countryCode || 'FR'}, avec preuves concrètes et appel à l’action direct.`}
          initialFaqQuestion={`Comment obtenir des résultats rapides sur « ${injectKeyword.term} » ?`}
          initialFaqAnswer={`Structurez une section H2 dédiée, enrichissez le maillage interne depuis votre page d’accueil et publiez une réponse FAQ JSON-LD claire sur ${injectKeyword.targetUrl || '/'}.`}
          recommendedPlacement={injectKeyword.intent === 'informational' ? 'faq_schema' : 'h2_section'}
          manualEnabled={manualEnabled}
          autoEnabled={autoEnabled}
          busy={injectBusy}
          onClose={() => setInjectKeyword(null)}
          onApply={(payload) => handleApplyKeywordInjection(injectKeyword, payload)}
        />
      )}
    </div>
  );
};
