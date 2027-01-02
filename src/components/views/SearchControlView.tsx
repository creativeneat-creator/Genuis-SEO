import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  Compass,
  Eye,
  FileCode,
  Globe,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  MousePointerClick,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AuditReport,
  BotHitRecord,
  CrawlJob,
  KeywordRecord,
  Lang,
  RecoveryIncident,
  SearchSitemapRecord,
  SerpObservation,
  SiteRecord,
  TrackingEventBuffer,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { isSiteTrackingAuthorized } from '../SiteActivationModal';
import { DateRangeSelector, getDefaultPeriod, type SelectedPeriod } from '../DateRangeSelector';

interface SearchControlViewProps {
  lang: Lang;
  site?: SiteRecord;
  audits: AuditReport[];
  crawlJobs: CrawlJob[];
  keywords: KeywordRecord[];
  serpObservations: SerpObservation[];
  botHits: BotHitRecord[];
  eventsBuffer?: TrackingEventBuffer[];
  incidents: RecoveryIncident[];
  onRefresh: () => void;
  onOpenScriptModal?: () => void;
}

type ConnectorsStatus = Awaited<ReturnType<typeof api.getConnectorsStatus>>;
type GscReport = Awaited<ReturnType<typeof api.fetchGscReport>>;
type BingReport = Awaited<ReturnType<typeof api.fetchBingReport>>;
type LiveInspectionResult = Awaited<ReturnType<typeof api.inspectSearchUrl>>['result'];
type RobotsTestResult = Awaited<ReturnType<typeof api.testRobotsTxt>>;

type SearchSection =
  | 'performance'
  | 'url_inspector'
  | 'indexing_coverage'
  | 'sitemaps_robots'
  | 'crawl_stats'
  | 'multi_sources';

interface DerivedCoverageBucket {
  category: string;
  label: string;
  count: number;
  severity: 'good' | 'warning' | 'critical' | 'info';
  explanation: string;
  remediation: string;
  urls: Array<{ url: string; status: number; detail: string }>;
}

const isSearchEngineReferrer = (host?: string) => {
  const r = (host || '').toLowerCase();
  return r.includes('google') || r.includes('bing') || r.includes('yandex') || r.includes('yahoo') || r.includes('duckduckgo');
};

export const SearchControlView: React.FC<SearchControlViewProps> = ({
  lang,
  site,
  audits,
  crawlJobs,
  keywords,
  serpObservations,
  botHits,
  eventsBuffer = [],
  onRefresh,
  onOpenScriptModal,
}) => {
  const fr = lang === 'fr';
  const isAuthorized = isSiteTrackingAuthorized(site);

  const [section, setSection] = useState<SearchSection>('performance');
  const [connectors, setConnectors] = useState<ConnectorsStatus | null>(null);
  const [gscSiteUrl, setGscSiteUrl] = useState(site?.siteUrl || '');
  const [gscBusy, setGscBusy] = useState(false);
  const [gscMsg, setGscMsg] = useState('');
  const [gscError, setGscError] = useState('');
  const [gscReport, setGscReport] = useState<GscReport | null>(null);
  const [bingBusy, setBingBusy] = useState(false);
  const [bingError, setBingError] = useState('');
  const [bingReport, setBingReport] = useState<BingReport | null>(null);
  const [yandexBusy, setYandexBusy] = useState(false);
  const [yandexError, setYandexError] = useState('');
  const [yandexHostsCount, setYandexHostsCount] = useState<number | null>(null);
  const [crawling, setCrawling] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<SelectedPeriod>(() => getDefaultPeriod(lang));

  // Performance query filter
  const [perfQueryFilter, setPerfQueryFilter] = useState<'all' | 'top3' | 'quickwin' | 'risk'>('all');

  // Real Live URL Inspector state (SSRF-safe backend)
  const [inspectUrl, setInspectUrl] = useState(site?.siteUrl || '');
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState('');
  const [inspectionResult, setInspectionResult] = useState<LiveInspectionResult | null>(null);

  // Coverage accordion
  const [selectedCoverageCat, setSelectedCoverageCat] = useState<string>('');

  // Persisted Sitemaps & real robots.txt tester state
  const [sitemaps, setSitemaps] = useState<SearchSitemapRecord[]>([]);
  const [sitemapsLoading, setSitemapsLoading] = useState(false);
  const [newSitemapPath, setNewSitemapPath] = useState('/sitemap.xml');
  const [sitemapBusy, setSitemapBusy] = useState(false);
  const [sitemapMsg, setSitemapMsg] = useState('');
  const [sitemapErr, setSitemapErr] = useState('');

  const [robotsTestUrl, setRobotsTestUrl] = useState('/');
  const [robotsBusy, setRobotsBusy] = useState(false);
  const [robotsErr, setRobotsErr] = useState('');
  const [robotsResult, setRobotsResult] = useState<RobotsTestResult | null>(null);

  const latestAudit = audits[0];
  const latestCrawl = crawlJobs[0];

  useEffect(() => {
    if (site?.siteUrl) {
      setGscSiteUrl(site.siteUrl);
      setInspectUrl(site.siteUrl);
    }
    setInspectionResult(null);
    setRobotsResult(null);
    setInspectError('');
    setRobotsErr('');
  }, [site?.id, site?.siteUrl]);

  const loadConnectors = useCallback(async () => {
    try {
      const status = await api.getConnectorsStatus();
      setConnectors(status);
      if (status.gsc.lastSiteUrl) setGscSiteUrl((prev) => prev || status.gsc.lastSiteUrl || '');
    } catch {
      // Keep honest UI when connectors endpoint is unavailable
    }
  }, []);

  const loadSitemaps = useCallback(async () => {
    if (!site?.id) {
      setSitemaps([]);
      return;
    }
    setSitemapsLoading(true);
    try {
      const res = await api.getSearchSitemaps(site.id);
      setSitemaps(res.sitemaps || []);
    } catch {
      setSitemaps([]);
    } finally {
      setSitemapsLoading(false);
    }
  }, [site?.id]);

  useEffect(() => {
    void loadConnectors();
  }, [loadConnectors]);

  useEffect(() => {
    if (isAuthorized && site?.id) {
      void loadSitemaps();
    }
  }, [isAuthorized, site?.id, loadSitemaps]);

  const handleConnectGsc = async () => {
    setGscBusy(true);
    setGscError('');
    try {
      const res = await api.getGoogleAuthorizeUrl('gsc');
      if (res.configured && res.authUrl) {
        window.location.assign(res.authUrl);
        return;
      }
      setGscError(
        res.error ||
          (fr
            ? 'La connexion Google Search Console doit être activée par votre administrateur.'
            : 'Google Search Console connection must be enabled by your administrator.')
      );
      await loadConnectors();
    } catch (err) {
      setGscError(err instanceof Error ? err.message : 'Erreur OAuth GSC');
    } finally {
      setGscBusy(false);
    }
  };

  const handleSyncGsc = async () => {
    if (!gscSiteUrl.trim()) return;
    setGscBusy(true);
    setGscError('');
    try {
      const report = await api.fetchGscReport(gscSiteUrl.trim(), site?.id);
      setGscReport(report);
      setGscMsg(`${report.queries.length} requêtes officielles chargées (${report.period}).`);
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
      setGscMsg(fr ? 'Search Console déconnecté.' : 'Search Console disconnected.');
      await loadConnectors();
    } catch (err) {
      setGscError(err instanceof Error ? err.message : fr ? 'Action réservée aux administrateurs.' : 'Admin required.');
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
      setBingReport(await api.fetchBingReport(targetUrl, site?.id));
    } catch (err) {
      setBingError(err instanceof Error ? err.message : fr ? 'Bing Webmaster non configuré.' : 'Bing not configured.');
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
      setYandexError(err instanceof Error ? err.message : fr ? 'Yandex Webmaster non configuré.' : 'Yandex not configured.');
    } finally {
      setYandexBusy(false);
    }
  };

  const handleVerifyCrawl = async () => {
    if (!site || crawling) return;
    setCrawling(true);
    try {
      await api.runCrawl(site.id, 6);
      onRefresh();
    } finally {
      setCrawling(false);
    }
  };

  const handleInspectUrl = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!site?.id || !inspectUrl.trim() || inspecting) return;
    setInspecting(true);
    setInspectError('');
    try {
      const res = await api.inspectSearchUrl(site.id, inspectUrl.trim());
      setInspectionResult(res.result);
    } catch (err) {
      setInspectionResult(null);
      setInspectError(err instanceof Error ? err.message : fr ? 'Inspection impossible.' : 'Inspection failed.');
    } finally {
      setInspecting(false);
    }
  };

  const handleTestRobots = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!site?.id || robotsBusy) return;
    setRobotsBusy(true);
    setRobotsErr('');
    try {
      const res = await api.testRobotsTxt(site.id, robotsTestUrl.trim() || '/');
      setRobotsResult(res);
    } catch (err) {
      setRobotsResult(null);
      setRobotsErr(err instanceof Error ? err.message : fr ? 'Lecture robots.txt impossible.' : 'Failed to fetch robots.txt.');
    } finally {
      setRobotsBusy(false);
    }
  };

  const handleAddSitemap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site?.id || !newSitemapPath.trim() || sitemapBusy) return;
    setSitemapBusy(true);
    setSitemapErr('');
    setSitemapMsg('');
    try {
      const res = await api.addSearchSitemap(site.id, newSitemapPath.trim());
      setSitemaps(res.sitemaps || []);
      setSitemapMsg(
        res.sitemap.status === 'ok'
          ? fr
            ? `Sitemap validé (${res.sitemap.urlsDiscovered} URL trouvées).`
            : `Sitemap validated (${res.sitemap.urlsDiscovered} URLs found).`
          : fr
            ? `Sitemap enregistré avec avertissement (${res.sitemap.status}${res.sitemap.httpStatus ? `, HTTP ${res.sitemap.httpStatus}` : ''}).`
            : `Sitemap saved with warning (${res.sitemap.status}).`
      );
      setNewSitemapPath('');
    } catch (err) {
      setSitemapErr(err instanceof Error ? err.message : fr ? 'Ajout sitemap refusé.' : 'Failed to add sitemap.');
    } finally {
      setSitemapBusy(false);
    }
  };

  const handleDeleteSitemap = async (id: string) => {
    if (!site?.id) return;
    try {
      const res = await api.deleteSearchSitemap(id, site.id);
      setSitemaps(res.sitemaps || []);
    } catch (err) {
      setSitemapErr(err instanceof Error ? err.message : fr ? 'Suppression impossible.' : 'Delete failed.');
    }
  };

  // Real organic visits from eventsBuffer
  const organicEvents = useMemo(
    () => eventsBuffer.filter((ev) => isSearchEngineReferrer(ev.referrerHost)),
    [eventsBuffer]
  );

  // Real queries: official GSC only (zero invented click/impression math)
  const officialQueries = useMemo(() => {
    if (!gscReport?.queries?.length) return [];
    return gscReport.queries.map((q) => ({
      term: q.query,
      clicks: q.clicks,
      impressions: q.impressions,
      ctr: q.ctrPct,
      position: q.position,
      category:
        q.position <= 3
          ? ('top3' as const)
          : q.position <= 15
            ? ('quickwin' as const)
            : ('risk' as const),
    }));
  }, [gscReport]);

  const filteredOfficialQueries = useMemo(() => {
    if (perfQueryFilter === 'all') return officialQueries;
    return officialQueries.filter((q) => q.category === perfQueryFilter);
  }, [officialQueries, perfQueryFilter]);

  const gscTotals = useMemo(() => {
    if (officialQueries.length === 0) return null;
    const totals = officialQueries.reduce(
      (acc, q) => ({
        clicks: acc.clicks + q.clicks,
        impressions: acc.impressions + q.impressions,
        weightedPos: acc.weightedPos + q.position * q.impressions,
      }),
      { clicks: 0, impressions: 0, weightedPos: 0 }
    );
    return {
      clicks: totals.clicks,
      impressions: totals.impressions,
      ctr: totals.impressions > 0 ? Number(((totals.clicks / totals.impressions) * 100).toFixed(2)) : 0,
      avgPosition: totals.impressions > 0 ? Number((totals.weightedPos / totals.impressions).toFixed(1)) : 0,
    };
  }, [officialQueries]);

  // Real organic traffic series from eventsBuffer grouped by day
  const organicTrendSeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of organicEvents) {
      const day = (ev.occurredAt || '').slice(0, 10);
      if (!day) continue;
      map.set(day, (map.get(day) || 0) + 1);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-28)
      .map(([day, visits]) => ({ day: day.slice(5), visits }));
  }, [organicEvents]);

  // Real Coverage buckets derived exclusively from latestCrawl + latestAudit
  const coverageSummary = useMemo(() => {
    const pages = latestCrawl?.pages || [];
    const okPages = pages.filter((p) => p.httpStatus >= 200 && p.httpStatus < 300);
    const redirectPages = pages.filter((p) => p.httpStatus >= 300 && p.httpStatus < 400);
    const errorPages = pages.filter((p) => p.httpStatus >= 400 || p.httpStatus === 0);
    const noCanonicalIssues = (latestAudit?.issues || []).filter((i) => /canonical/i.test(i.category + ' ' + i.title));
    const indexingIssues = (latestAudit?.issues || []).filter((i) => /noindex|robots|sitemap|index/i.test(i.category + ' ' + i.title));

    const buckets: DerivedCoverageBucket[] = [];
    if (okPages.length > 0) {
      buckets.push({
        category: 'http_200',
        label: fr ? 'Pages accessibles (HTTP 2xx)' : 'Accessible pages (HTTP 2xx)',
        count: okPages.length,
        severity: 'good',
        explanation: fr
          ? 'Ces URL ont répondu normalement lors du dernier crawl SSRF-safe.'
          : 'These URLs returned a healthy 2xx status during the latest crawl.',
        remediation: fr
          ? 'Maintenir le contenu à jour et vérifier le maillage interne.'
          : 'Keep content fresh and maintain internal links.',
        urls: okPages.map((p) => ({
          url: p.url,
          status: p.httpStatus,
          detail: `${p.wordCount} ${fr ? 'mots' : 'words'} · ${p.loadMs} ms`,
        })),
      });
    }
    if (redirectPages.length > 0) {
      buckets.push({
        category: 'redirects',
        label: fr ? 'Redirections détectées (3xx)' : 'Redirects detected (3xx)',
        count: redirectPages.length,
        severity: 'info',
        explanation: fr
          ? 'URL redirigées lors du dernier crawl. Vérifiez qu’il n’existe pas de chaîne de redirections.'
          : 'URLs redirected during the latest crawl.',
        remediation: fr
          ? 'Pointer les liens internes directement vers l’URL finale.'
          : 'Point internal links directly to the final destination.',
        urls: redirectPages.map((p) => ({
          url: p.url,
          status: p.httpStatus,
          detail: fr ? `Redirection (${p.loadMs} ms)` : `Redirect (${p.loadMs} ms)`,
        })),
      });
    }
    if (errorPages.length > 0) {
      buckets.push({
        category: 'errors_http',
        label: fr ? 'Erreurs HTTP (4xx / 5xx)' : 'HTTP errors (4xx / 5xx)',
        count: errorPages.length,
        severity: 'critical',
        explanation: fr
          ? 'Ces pages ont renvoyé une erreur HTTP ou n’ont pas répondu.'
          : 'These pages returned an error or failed to respond.',
        remediation: fr
          ? 'Corriger la page ou déployer une redirection 301 propre.'
          : 'Fix the target page or deploy a 301 redirect.',
        urls: errorPages.map((p) => ({
          url: p.url,
          status: p.httpStatus,
          detail: fr ? `Erreur HTTP ${p.httpStatus}` : `HTTP Error ${p.httpStatus}`,
        })),
      });
    }
    if (noCanonicalIssues.length > 0) {
      buckets.push({
        category: 'canonical_issues',
        label: fr ? 'Anomalies de balise canonique' : 'Canonical tag issues',
        count: noCanonicalIssues.length,
        severity: 'warning',
        explanation: fr
          ? 'Détectées lors du dernier audit technique sur votre site.'
          : 'Detected during the latest technical audit.',
        remediation: fr
          ? 'Utilisez le Centre de Réparations (Palier 1) pour générer la balise canonique conforme Google.'
          : 'Use Fix Center (Tier 1) to generate Google-compliant canonical tags.',
        urls: noCanonicalIssues.map((i) => ({ url: i.targetUrl || site?.siteUrl || '/', status: 200, detail: i.title })),
      });
    }
    if (indexingIssues.length > 0) {
      buckets.push({
        category: 'indexing_directives',
        label: fr ? 'Directives d’indexation / robots / sitemap' : 'Indexing directives / robots / sitemap',
        count: indexingIssues.length,
        severity: 'warning',
        explanation: fr
          ? 'Points d’indexabilité relevés par le dernier audit technique.'
          : 'Indexability findings reported by the latest technical audit.',
        remediation: fr
          ? 'Vérifiez robots.txt et vos fichiers sitemaps XML dans l’onglet dédié.'
          : 'Review robots.txt and XML sitemaps in the Sitemaps tab.',
        urls: indexingIssues.map((i) => ({ url: i.targetUrl || site?.siteUrl || '/', status: 200, detail: i.title })),
      });
    }

    const totalCrawled = pages.length;
    const healthRate = totalCrawled > 0 ? Number(((okPages.length / totalCrawled) * 100).toFixed(1)) : null;

    return {
      indexedOrOk: okPages.length,
      excludedOrError: redirectPages.length + errorPages.length,
      totalCrawled,
      healthRate,
      buckets,
    };
  }, [latestCrawl, latestAudit, site?.siteUrl, fr]);

  // Real Bot Hit stats
  const botStats = useMemo(() => {
    const total = botHits.length;
    const errorCount = botHits.filter((b) => b.statusCode >= 400).length;
    const familyCounts = new Map<string, number>();
    for (const b of botHits) {
      const fam = b.botFamily || 'Bot';
      familyCounts.set(fam, (familyCounts.get(fam) || 0) + 1);
    }
    const topFamily = [...familyCounts.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    return { total, errorCount, topFamily };
  }, [botHits]);

  const securityFindings = useMemo(
    () =>
      (latestAudit?.issues || []).filter(
        (i) => i.severity === 'critical' && /https|ssl|hsts|csp|x-frame|sécurité|security|malware/i.test(i.category + ' ' + i.title)
      ),
    [latestAudit]
  );

  const gscConnected = Boolean(connectors?.gsc.connected);
  const gscConfigured = Boolean(connectors?.gsc.configured);
  const bingConfigured = Boolean(connectors?.bing.configured);
  const yandexConfigured = Boolean(connectors?.yandex.configured);

  const subTabs: Array<{ id: SearchSection; label: string; icon: React.ReactNode }> = [
    { id: 'performance', label: fr ? '1. Performance & Requêtes' : '1. Performance', icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { id: 'url_inspector', label: fr ? '2. Inspection d’URL en Direct' : '2. Live URL Inspector', icon: <Search className="w-3.5 h-3.5" /> },
    { id: 'indexing_coverage', label: fr ? '3. Couverture & Crawl' : '3. Coverage & Crawl', icon: <Globe className="w-3.5 h-3.5" /> },
    { id: 'sitemaps_robots', label: fr ? '4. Sitemaps & robots.txt' : '4. Sitemaps & robots.txt', icon: <FileCode className="w-3.5 h-3.5" /> },
    { id: 'crawl_stats', label: fr ? '5. Activité Robots' : '5. Bot Logs', icon: <Bot className="w-3.5 h-3.5" /> },
    { id: 'multi_sources', label: fr ? '6. Sources & Sécurité' : '6. Sources & Security', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[10.5px] sm:text-xs font-mono text-teal-700 dark:text-teal-400">
            <span className="hidden sm:inline">gsc_api · bing_api · crawler_ssrf_safe ·</span>
            <span className="text-slate-500 font-sans">
              {fr ? 'Données réelles uniquement — zéro estimation fictive' : 'Real telemetry only — zero simulated data'}
            </span>
          </div>
          <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-950 dark:text-white mt-0.5 flex items-center gap-2">
            <Search className="w-5 h-5 sm:w-6 sm:h-6 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>{fr ? 'Genuis Search Control' : 'Genuis Search Control'}</span>
          </h1>
          <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
            {fr
              ? 'Inspection d’URL temps réel, testeur robots.txt en direct, sitemaps persistés et synchronisation Google Search Console / Bing / Yandex.'
              : 'Live URL inspection, real robots.txt tester, persisted sitemaps, and official Search Console / Bing / Yandex sync.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-nowrap w-full lg:w-auto overflow-x-auto gseo-no-scrollbar">
          <div className="shrink-0">
            <DateRangeSelector lang={lang} value={selectedPeriod} onChange={setSelectedPeriod} />
          </div>
          <button
            type="button"
            onClick={handleVerifyCrawl}
            disabled={!site || crawling}
            className="flex-1 sm:flex-initial min-h-[38px] sm:min-h-[40px] px-3 sm:px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11.5px] sm:text-xs font-medium inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap disabled:opacity-60 transition-colors shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${crawling ? 'animate-spin' : ''}`} />
            <span className="sm:hidden">{crawling ? (fr ? 'Crawl…' : 'Crawling…') : fr ? 'Crawl réel' : 'Live crawl'}</span>
            <span className="hidden sm:inline">{crawling ? (fr ? 'Crawl en cours…' : 'Crawling…') : fr ? 'Lancer un crawl réel' : 'Run live crawl'}</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 overflow-x-auto gseo-no-scrollbar border-b border-slate-200 dark:border-slate-800 pb-px -mx-1 px-1">
        {subTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSection(t.id)}
            className={`px-3 sm:px-3.5 py-2 sm:py-2.5 text-[11.5px] sm:text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              section === t.id
                ? 'border-teal-600 text-teal-700 dark:text-teal-400 dark:border-teal-400 font-semibold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Authorization Gate */}
      {!isAuthorized ? (
        <div className="rounded-2xl border border-dashed border-amber-400/70 dark:border-amber-600/50 bg-amber-50/70 dark:bg-amber-950/20 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center shrink-0">
              <Lock className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-amber-700 dark:text-amber-300" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                {fr ? 'Genuis Search Control en attente du script unique' : 'Genuis Search Control awaiting unique script'}
              </h2>
              <p className="text-[11.5px] sm:text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                {fr
                  ? 'Installez et validez le script unique sur votre site pour débloquer le suivi organique réel, le journal des robots et l’inspection Search Control.'
                  : 'Install and verify the unique script on your site to unlock real organic tracking, bot logs, and Search Control inspection.'}
              </p>
            </div>
          </div>
          {onOpenScriptModal && (
            <button
              type="button"
              onClick={onOpenScriptModal}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              <span>{fr ? 'Voir mon script & valider' : 'View script & verify'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{fr ? 'Données réelles alimentées par votre suivi autorisé' : 'Real telemetry from authorized tracking'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 font-mono text-[10.5px] sm:text-[11px] tabular-nums">
            <span>{organicEvents.length} {fr ? 'entrées' : 'hits'}</span>
            <span>·</span>
            <span>{botHits.length} {fr ? 'robots' : 'bots'}</span>
            <span>·</span>
            <span>{site?.loadSpeedMs ? `${site.loadSpeedMs} ms` : '—'}</span>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 1 : PERFORMANCE & QUERIES (100% real GSC / observed tracker)
      ========================================================================= */}
      {isAuthorized && section === 'performance' && (
        <div className="space-y-4 sm:space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3 sm:p-4">
              <span className="text-[11px] sm:text-xs text-slate-500 flex items-center gap-1 truncate">
                <MousePointerClick className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span className="truncate">{gscTotals ? (fr ? 'Clics GSC' : 'GSC clicks') : (fr ? 'Entrées moteurs' : 'Search visits')}</span>
              </span>
              <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-1">
                {gscTotals ? gscTotals.clicks.toLocaleString() : organicEvents.length.toLocaleString()}
              </div>
              <p className="text-[10.5px] sm:text-[11px] text-slate-500 mt-1 truncate">
                {gscTotals ? (fr ? 'API Google Search Console' : 'GSC API') : (fr ? 'Tracker Genuis réel' : 'Genuis tracker')}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3 sm:p-4">
              <span className="text-[11px] sm:text-xs text-slate-500 flex items-center gap-1 truncate">
                <Eye className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate">{fr ? 'Impressions GSC' : 'GSC Impressions'}</span>
              </span>
              <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-1">
                {gscTotals ? gscTotals.impressions.toLocaleString() : '—'}
              </div>
              <p className="text-[10.5px] sm:text-[11px] text-slate-500 mt-1 truncate">
                {gscTotals ? (fr ? 'Requêtes synchronisées' : 'Synced queries') : (fr ? 'Connectez Search Console' : 'Connect GSC')}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3 sm:p-4">
              <span className="text-[11px] sm:text-xs text-slate-500 flex items-center gap-1 truncate">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">{fr ? 'CTR moyen GSC' : 'Avg GSC CTR'}</span>
              </span>
              <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                {gscTotals ? `${gscTotals.ctr}%` : '—'}
              </div>
              <p className="text-[10.5px] sm:text-[11px] text-slate-500 mt-1 truncate">
                {gscTotals ? (fr ? 'Ratio clics / impressions' : 'Clicks / impressions') : (fr ? 'Requis : API GSC' : 'Requires GSC API')}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3 sm:p-4">
              <span className="text-[11px] sm:text-xs text-slate-500 flex items-center gap-1 truncate">
                <Compass className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span className="truncate">{fr ? 'Position GSC' : 'GSC Position'}</span>
              </span>
              <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-purple-700 dark:text-purple-300 mt-1">
                {gscTotals ? `#${gscTotals.avgPosition}` : '—'}
              </div>
              <p className="text-[10.5px] sm:text-[11px] text-slate-500 mt-1 truncate">
                {keywords.length} {fr ? 'mot(s)-clé(s) suivi(s)' : 'tracked keyword(s)'}
              </p>
            </div>
          </div>

          {/* Organic Visits Trend (Real eventsBuffer only) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {fr ? 'Visites organiques mesurées par le tracker Genuis' : 'Measured Organic Visits (Genuis Tracker)'}
                </h2>
                <span className="text-xs text-slate-500 font-mono">
                  {fr ? 'Source : referrerHost ∈ {google, bing, yandex, yahoo, duckduckgo}' : 'Source: real search referrers'}
                </span>
              </div>
              {!gscConnected && (
                <button
                  type="button"
                  onClick={() => setSection('multi_sources')}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline self-start sm:self-auto"
                >
                  {fr ? 'Connecter Google Search Console →' : 'Connect Google Search Console →'}
                </button>
              )}
            </div>

            {organicTrendSeries.length === 0 ? (
              <div className="h-44 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-center px-4">
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                  {fr
                    ? 'Aucune visite provenant d’un moteur de recherche n’a encore été enregistrée par le script de suivi. Dès les premières visites organiques, la courbe s’affichera automatiquement.'
                    : 'No organic search visits have been recorded by the tracker yet.'}
                </p>
              </div>
            ) : (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={organicTrendSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="organicVisitsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0D9488" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#0D9488" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F1623', borderColor: '#1E293B', borderRadius: '12px', color: '#F8FAFC' }} />
                    <Area
                      type="monotone"
                      dataKey="visits"
                      stroke="#0D9488"
                      strokeWidth={2}
                      fill="url(#organicVisitsGrad)"
                      name={fr ? 'Visites organiques' : 'Organic visits'}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Official Queries Table or Honest Tracked Keywords List */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {officialQueries.length > 0
                    ? fr ? 'Requêtes officielles Google Search Console' : 'Official Google Search Console Queries'
                    : fr ? 'Mots-clés suivis (connectez GSC pour les clics/impressions)' : 'Tracked Keywords (connect GSC for clicks/impressions)'}
                </h3>
              </div>
              {officialQueries.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl">
                  {[
                    { id: 'all', label: fr ? 'Toutes' : 'All' },
                    { id: 'top3', label: 'Top 3' },
                    { id: 'quickwin', label: 'Pos. 4–15' },
                    { id: 'risk', label: fr ? 'À renforcer' : 'Needs lift' },
                  ].map((flt) => (
                    <button
                      key={flt.id}
                      type="button"
                      onClick={() => setPerfQueryFilter(flt.id as typeof perfQueryFilter)}
                      className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors ${
                        perfQueryFilter === flt.id
                          ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-400 font-semibold'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {flt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {officialQueries.length > 0 ? (
              <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">{fr ? 'Requête' : 'Query'}</th>
                      <th className="py-2.5 px-4 font-medium text-right">{fr ? 'Clics' : 'Clicks'}</th>
                      <th className="py-2.5 px-4 font-medium text-right">{fr ? 'Impressions' : 'Impressions'}</th>
                      <th className="py-2.5 px-4 font-medium text-right">CTR</th>
                      <th className="py-2.5 px-5 font-medium text-right">{fr ? 'Position' : 'Position'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredOfficialQueries.map((q) => (
                      <tr key={q.term} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                        <td className="py-3 px-5 font-medium text-slate-900 dark:text-white">{q.term}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{q.clicks.toLocaleString()}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{q.impressions.toLocaleString()}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">{q.ctr}%</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums font-bold text-teal-700 dark:text-teal-400">#{q.position}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : keywords.length > 0 ? (
              <div className="overflow-x-auto gseo-scroll max-h-[360px]">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">{fr ? 'Mot-clé suivi' : 'Keyword'}</th>
                      <th className="py-2.5 px-4 font-medium">{fr ? 'Intention' : 'Intent'}</th>
                      <th className="py-2.5 px-4 font-medium text-right">{fr ? 'Position observée' : 'Observed pos.'}</th>
                      <th className="py-2.5 px-5 font-medium">{fr ? 'URL cible' : 'Target URL'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {keywords.map((k) => (
                      <tr key={k.id}>
                        <td className="py-2.5 px-5 font-medium text-slate-900 dark:text-white">{k.term}</td>
                        <td className="py-2.5 px-4 text-slate-500">{k.intent}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                          {k.positionObserved ? `#${k.positionObserved}` : '—'}
                        </td>
                        <td className="py-2.5 px-5 font-mono text-slate-500 truncate max-w-[260px]">{k.targetUrl || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {fr
                  ? 'Aucune requête officielle synchronisée pour le moment. Connectez Google Search Console dans l’onglet « Sources & Sécurité » ou ajoutez vos mots-clés dans le module Mots-clés.'
                  : 'No official queries synced yet. Connect Google Search Console in Sources & Security or add tracked keywords.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2 : REAL LIVE URL INSPECTOR (SSRF-safe backend)
      ========================================================================= */}
      {isAuthorized && section === 'url_inspector' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Search className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <span>{fr ? 'Inspection d’URL en direct (requête HTTP réelle)' : 'Live URL Inspector (real HTTP fetch)'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {fr
                ? 'Analyse SSRF-safe en temps réel du code HTTP, de la balise title, canonical, viewport mobile, directives robots et JSON-LD réellement présents dans le HTML.'
                : 'SSRF-safe live inspection of HTTP status, title, canonical, viewport, robots meta, and JSON-LD blocks.'}
            </p>

            <form onSubmit={handleInspectUrl} className="mt-4 flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Globe className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={inspectUrl}
                  onChange={(e) => setInspectUrl(e.target.value)}
                  placeholder={site?.siteUrl || 'https://exemple.com/ma-page'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <button
                type="submit"
                disabled={inspecting || !site?.id}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${inspecting ? 'animate-spin' : ''}`} />
                <span>{inspecting ? (fr ? 'Inspection en cours…' : 'Inspecting…') : fr ? 'Inspecter l’URL' : 'Inspect URL'}</span>
              </button>
            </form>

            {inspectError && (
              <p className="mt-3 text-xs text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{inspectError}</span>
              </p>
            )}
          </div>

          {!inspectionResult ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
              {fr
                ? 'Saisissez une URL publique de votre site puis cliquez sur « Inspecter l’URL » pour obtenir le diagnostic HTML en direct.'
                : 'Enter a public URL and click "Inspect URL" to run a real-time check.'}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-start gap-3 min-w-0">
                  {inspectionResult.indexStatus === 'indexed_and_live' ? (
                    <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 shrink-0">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 shrink-0">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="text-xs font-mono text-slate-500">
                      {new Date(inspectionResult.checkedAt).toLocaleString(fr ? 'fr-FR' : 'en-US')} · {inspectionResult.responseTimeMs} ms
                    </span>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {inspectionResult.indexStatus === 'indexed_and_live'
                        ? fr ? 'Accessible en direct sans blocage noindex' : 'Live & indexable (no blocking noindex)'
                        : inspectionResult.indexStatus === 'noindex_detected'
                          ? fr ? 'Directive noindex détectée' : 'noindex directive detected'
                          : fr ? `Erreur HTTP ${inspectionResult.httpResponseCode}` : `HTTP Error ${inspectionResult.httpResponseCode}`}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 font-mono mt-0.5 break-all">
                      {inspectionResult.url}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                  {fr
                    ? 'Note : pour soumettre une demande d’indexation manuelle à Google, utilisez l’interface officielle Google Search Console.'
                    : 'Note: manual Google index requests must be submitted inside Google Search Console.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
                  <span className="text-slate-500">{fr ? 'Code HTTP & Temps' : 'HTTP & Latency'}</span>
                  <p className={`font-semibold font-mono tabular-nums mt-1 ${inspectionResult.httpResponseCode < 400 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    HTTP {inspectionResult.httpResponseCode} · {inspectionResult.responseTimeMs} ms
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
                  <span className="text-slate-500">{fr ? 'Balise Canonique' : 'Canonical Tag'}</span>
                  <p className="font-semibold text-slate-900 dark:text-white mt-1 break-all font-mono text-[11px]">
                    {inspectionResult.canonicalUrl || (fr ? 'Absente' : 'Missing')}
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
                  <span className="text-slate-500">{fr ? 'Directives robots' : 'Robots Meta'}</span>
                  <p className="font-semibold text-slate-900 dark:text-white mt-1 font-mono text-[11px]">
                    {inspectionResult.robotsMeta}
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5" /> {fr ? 'Balise Viewport Mobile' : 'Mobile Viewport'}
                  </span>
                  <p className={`font-semibold mt-1 ${inspectionResult.mobileUsability === 'usable_mobile' ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {inspectionResult.mobileUsability === 'usable_mobile' ? (fr ? 'Présente' : 'Present') : (fr ? 'Absente' : 'Missing')}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 text-xs space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">{fr ? 'Titre HTML détecté' : 'Detected HTML Title'}</p>
                <p className="text-slate-700 dark:text-slate-300">{inspectionResult.title || (fr ? 'Aucune balise <title> trouvée' : 'No <title> found')}</p>
                <p className="text-teal-700 dark:text-teal-400 pt-1">{inspectionResult.actionSuggested}</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <span>{fr ? 'Données Structurées JSON-LD réellement détectées' : 'Detected JSON-LD Structured Data'}</span>
                </span>
                {inspectionResult.structuredData.length === 0 ? (
                  <p className="text-xs text-slate-500">{fr ? 'Aucun bloc JSON-LD trouvé sur cette URL.' : 'No JSON-LD blocks detected on this URL.'}</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {inspectionResult.structuredData.map((sd, i) => (
                      <div key={i} className="py-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-slate-800 dark:text-slate-200">{sd.type}</span>
                        <span className={`font-mono text-[11px] flex items-center gap-1 ${sd.valid ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {sd.valid ? <Check className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                          {sd.valid ? (fr ? 'JSON valide' : 'Valid JSON') : (fr ? 'Syntaxe invalide' : 'Invalid JSON')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 3 : COVERAGE & INDEXATION (Derived exclusively from real crawl + audit)
      ========================================================================= */}
      {isAuthorized && section === 'indexing_coverage' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/20 p-5">
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                {fr ? 'Pages HTTP 2xx (dernier crawl)' : 'HTTP 2xx pages (latest crawl)'}
              </span>
              <div className="text-3xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {coverageSummary.totalCrawled > 0 ? coverageSummary.indexedOrOk : '—'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {site?.indexedPages ? `${site.indexedPages} ${fr ? 'page(s) indexée(s) déclarée(s)' : 'indexed reported'}` : fr ? 'Résultat du crawler réel' : 'Real crawler output'}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-500/30 bg-amber-50/20 dark:bg-amber-950/20 p-5">
              <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                {fr ? 'Redirections & Erreurs HTTP' : 'Redirects & HTTP errors'}
              </span>
              <div className="text-3xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {coverageSummary.totalCrawled > 0 ? coverageSummary.excludedOrError : '—'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {fr ? 'À vérifier ou rediriger (301)' : 'To inspect or redirect (301)'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <span className="text-xs text-slate-500 font-medium">
                {fr ? 'Taux d’accessibilité crawlée' : 'Crawled accessibility rate'}
              </span>
              <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {coverageSummary.healthRate !== null ? `${coverageSummary.healthRate}%` : '—'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {coverageSummary.totalCrawled > 0
                  ? `${coverageSummary.totalCrawled} ${fr ? 'URL explorée(s)' : 'URL(s) crawled'}`
                  : fr ? 'Lancez un crawl réel ci-dessus' : 'Run a live crawl above'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {fr ? 'Détail des statuts observés (Crawl & Audit)' : 'Observed Status Breakdown (Crawl & Audit)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {fr
                    ? 'Basé uniquement sur les URL réellement explorées et les anomalies du dernier audit.'
                    : 'Derived strictly from crawled URLs and the latest technical audit.'}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500">source: crawler + audit</span>
            </div>

            {coverageSummary.buckets.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-3">
                <p>
                  {fr
                    ? 'Aucun crawl ni audit n’a encore été exécuté sur ce site.'
                    : 'No crawl or audit has been executed on this site yet.'}
                </p>
                <button
                  type="button"
                  onClick={handleVerifyCrawl}
                  disabled={!site || crawling}
                  className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${crawling ? 'animate-spin' : ''}`} />
                  <span>{fr ? 'Lancer un crawl réel' : 'Run live crawl'}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {coverageSummary.buckets.map((cat) => (
                  <div key={cat.category} className="p-5">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                          <span>{cat.label}</span>
                          <span
                            className={`text-xs font-mono tabular-nums ${
                              cat.severity === 'good'
                                ? 'text-emerald-600'
                                : cat.severity === 'critical'
                                  ? 'text-rose-600'
                                  : cat.severity === 'warning'
                                    ? 'text-amber-600'
                                    : 'text-slate-500'
                            }`}
                          >
                            · {cat.count} URL
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{cat.explanation}</p>
                        <p className="text-xs text-teal-700 dark:text-teal-400">{cat.remediation}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCoverageCat(selectedCoverageCat === cat.category ? '' : cat.category)}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0 self-start md:self-auto"
                      >
                        {selectedCoverageCat === cat.category ? (fr ? 'Masquer' : 'Hide') : fr ? `Voir (${cat.urls.length})` : `View (${cat.urls.length})`}
                      </button>
                    </div>
                    {selectedCoverageCat === cat.category && (
                      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                        {cat.urls.map((aff, i) => (
                          <div
                            key={i}
                            className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-mono text-slate-900 dark:text-white break-all">{aff.url}</span>
                              <span className="text-slate-500 ml-2">{aff.detail}</span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono text-[11px] text-slate-500">HTTP {aff.status}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectUrl(aff.url);
                                  setSection('url_inspector');
                                }}
                                className="text-teal-600 hover:underline font-medium inline-flex items-center gap-1"
                              >
                                {fr ? 'Inspecter' : 'Inspect'} <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 4 : PERSISTED SITEMAPS XML & LIVE ROBOTS.TXT TESTER
      ========================================================================= */}
      {isAuthorized && section === 'sitemaps_robots' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-teal-600" />
                  <span>{fr ? 'Gestionnaire de Sitemaps XML (vérifiés & persistés)' : 'XML Sitemaps Manager (verified & persisted)'}</span>
                </h2>
                <p className="text-xs text-slate-500">
                  {fr
                    ? 'Chaque sitemap est récupéré côté serveur (SSRF-safe), analysé et sauvegardé durablement.'
                    : 'Every sitemap is fetched server-side (SSRF-safe), parsed for <loc> URLs, and persisted.'}
                </p>
              </div>
              <form onSubmit={handleAddSitemap} className="flex gap-2">
                <input
                  type="text"
                  placeholder="/sitemap.xml"
                  value={newSitemapPath}
                  onChange={(e) => setNewSitemapPath(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono w-48"
                />
                <button
                  type="submit"
                  disabled={sitemapBusy || !site?.id}
                  className="px-3.5 py-1.5 text-xs rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-medium whitespace-nowrap"
                >
                  {sitemapBusy ? (fr ? 'Vérif…' : 'Checking…') : fr ? 'Vérifier & Ajouter' : 'Check & Add'}
                </button>
              </form>
            </div>

            {sitemapMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400 font-mono">{sitemapMsg}</p>}
            {sitemapErr && <p className="text-xs text-rose-700 dark:text-rose-400 font-mono">{sitemapErr}</p>}

            {sitemapsLoading ? (
              <p className="text-xs text-slate-500 py-4">{fr ? 'Chargement des sitemaps…' : 'Loading sitemaps…'}</p>
            ) : sitemaps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                {fr
                  ? 'Aucun sitemap enregistré pour ce site. Ajoutez /sitemap.xml ci-dessus pour le vérifier en direct.'
                  : 'No sitemaps saved for this site yet. Add /sitemap.xml above to verify it live.'}
              </div>
            ) : (
              <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">{fr ? 'Fichier Sitemap' : 'Sitemap URL'}</th>
                      <th className="py-2.5 px-4 font-medium">Type</th>
                      <th className="py-2.5 px-4 font-medium">{fr ? 'Dernière vérif.' : 'Last checked'}</th>
                      <th className="py-2.5 px-4 font-medium text-right">{fr ? 'URL trouvées' : 'URLs found'}</th>
                      <th className="py-2.5 px-4 font-medium text-right">{fr ? 'Statut' : 'Status'}</th>
                      <th className="py-2.5 px-3 font-medium text-right" aria-label={fr ? 'Supprimer' : 'Delete'} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sitemaps.map((sm) => (
                      <tr key={sm.id} className="font-mono">
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white break-all">{sm.url}</td>
                        <td className="py-3 px-4 font-sans text-slate-600 dark:text-slate-300">{sm.type}</td>
                        <td className="py-3 px-4 text-slate-400">{new Date(sm.lastCheckedAt).toLocaleDateString(fr ? 'fr-FR' : 'en-US')}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{sm.urlsDiscovered}</td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`font-sans text-xs font-semibold ${
                              sm.status === 'ok'
                                ? 'text-emerald-600'
                                : sm.status === 'invalid_xml'
                                  ? 'text-amber-600'
                                  : 'text-rose-600'
                            }`}
                          >
                            {sm.status === 'ok'
                              ? `HTTP ${sm.httpStatus ?? 200} OK`
                              : sm.status === 'invalid_xml'
                                ? fr ? 'XML invalide' : 'Invalid XML'
                                : fr ? `Inaccessible${sm.httpStatus ? ` (${sm.httpStatus})` : ''}` : 'Unreachable'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDeleteSitemap(sm.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10"
                            aria-label={fr ? 'Supprimer le sitemap' : 'Delete sitemap'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-purple-600" />
                <span>{fr ? 'Testeur en direct de robots.txt' : 'Live robots.txt Tester'}</span>
              </h2>
              <p className="text-xs text-slate-500">
                {fr
                  ? 'Lit le vrai fichier /robots.txt de votre domaine et évalue les règles Googlebot / User-agent: *.'
                  : 'Fetches the live /robots.txt from your domain and evaluates Googlebot / wildcard rules.'}
              </p>
            </div>

            <form onSubmit={handleTestRobots} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={robotsTestUrl}
                onChange={(e) => setRobotsTestUrl(e.target.value)}
                placeholder="/admin/page"
                className="flex-1 px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <button
                type="submit"
                disabled={robotsBusy || !site?.id}
                className="px-4 py-2 text-xs font-medium rounded-xl bg-slate-900 dark:bg-teal-600 text-white disabled:opacity-50 whitespace-nowrap"
              >
                {robotsBusy ? (fr ? 'Analyse…' : 'Testing…') : fr ? 'Tester le vrai robots.txt' : 'Test live robots.txt'}
              </button>
            </form>

            {robotsErr && <p className="text-xs text-rose-700 dark:text-rose-400">{robotsErr}</p>}

            {robotsResult && (
              <div className="space-y-2">
                <div
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono ${
                    robotsResult.allowed
                      ? 'border-emerald-500/30 bg-emerald-50/20 text-emerald-800 dark:text-emerald-300'
                      : 'border-rose-500/30 bg-rose-50/20 text-rose-800 dark:text-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {robotsResult.allowed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span className="font-sans">
                      {robotsResult.allowed
                        ? fr ? 'AUTORISÉE par le fichier robots.txt en ligne.' : 'ALLOWED by live robots.txt.'
                        : fr ? 'BLOQUÉE par le fichier robots.txt en ligne.' : 'BLOCKED by live robots.txt.'}
                    </span>
                  </div>
                  <span className="font-bold">{robotsResult.rule}</span>
                </div>
                {robotsResult.sitemaps.length > 0 && (
                  <p className="text-[11px] text-slate-500 font-mono">
                    Sitemaps déclarés : {robotsResult.sitemaps.join(' · ')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 5 : REAL BOT LOGS (Zero fabricated daily counts)
      ========================================================================= */}
      {isAuthorized && section === 'crawl_stats' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <span className="text-xs text-slate-500">{fr ? 'Passages robots capturés' : 'Captured bot hits'}</span>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {botStats.total.toLocaleString()}
              </div>
              <span className="text-[11px] font-mono text-slate-400">via /v1/collect/bot</span>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <span className="text-xs text-slate-500">{fr ? 'Erreurs HTTP (bots)' : 'Bot HTTP errors'}</span>
              <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${botStats.errorCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {botStats.errorCount}
              </div>
              <span className="text-[11px] font-mono text-slate-400">HTTP ≥ 400</span>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <span className="text-xs text-slate-500">{fr ? 'Temps de réponse mesuré' : 'Measured load speed'}</span>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-1">
                {site?.loadSpeedMs ? `${site.loadSpeedMs} ms` : '—'}
              </div>
              <span className="text-[11px] font-mono text-slate-400">{fr ? 'Dernier audit réel' : 'Latest real audit'}</span>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <span className="text-xs text-slate-500">{fr ? 'Robot principal détecté' : 'Top detected bot'}</span>
              <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-2">
                {botStats.topFamily ? `${botStats.topFamily[0]} (${botStats.topFamily[1]})` : '—'}
              </div>
              <span className="text-[11px] text-slate-400 font-mono">{fr ? 'Échantillon capturé' : 'Captured sample'}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-teal-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {fr ? 'Journal en direct des passages robots' : 'Live Bot Hits Log'}
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500">/v1/collect/bot</span>
            </div>

            {botHits.length === 0 ? (
              <p className="text-xs text-slate-500">
                {fr
                  ? 'Aucun passage robot n’a encore été transmis via le connecteur serveur ou le plugin WordPress.'
                  : 'No bot hits received yet from the server connector or WordPress plugin.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono gseo-scroll max-h-[380px] pr-1">
                {botHits.slice(0, 20).map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        {b.botFamily}
                      </span>
                      <span className="text-slate-900 dark:text-white truncate">{b.path}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className={b.statusCode >= 400 ? 'text-rose-600' : 'text-emerald-600'}>
                        HTTP {b.statusCode}
                      </span>
                      <span className="text-slate-400">{new Date(b.observedAt).toLocaleTimeString(fr ? 'fr-FR' : 'en-US')}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 6 : OFFICIAL SOURCES & REAL SECURITY AUDIT STATUS
      ========================================================================= */}
      {isAuthorized && section === 'multi_sources' && (
        <div className="space-y-6">
          <div
            className={`rounded-2xl border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              securityFindings.length > 0
                ? 'border-rose-500/30 bg-rose-50/20 dark:bg-rose-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623]'
            }`}
          >
            <div className="flex items-start gap-3">
              {securityFindings.length > 0 ? (
                <AlertTriangle className="w-7 h-7 text-rose-600 shrink-0" />
              ) : (
                <ShieldCheck className="w-7 h-7 text-emerald-600 shrink-0" />
              )}
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {securityFindings.length > 0
                    ? fr
                      ? `${securityFindings.length} alerte(s) sécurité critique(s) détectée(s) lors du dernier audit`
                      : `${securityFindings.length} critical security finding(s) in latest audit`
                    : latestAudit
                      ? fr
                        ? 'Aucune alerte sécurité critique lors du dernier audit technique'
                        : 'No critical security issues in the latest technical audit'
                      : fr
                        ? 'Audit sécurité non encore exécuté'
                        : 'Security audit not yet run'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {fr
                    ? 'Ce contrôle reflète les en-têtes HTTPS/sécurité audités par Genuis SEO. Les actions manuelles Google officielles ne sont consultables que dans Google Search Console.'
                    : 'Reflects technical headers audited by Genuis SEO. Official manual actions are only available inside Google Search Console.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* GSC */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">1. Google Search Console</p>
                  <span className={`text-[11px] font-mono ${gscConnected ? 'text-emerald-600' : gscConfigured ? 'text-teal-600' : 'text-amber-600'}`}>
                    {gscConnected ? 'connecté' : gscConfigured ? 'prêt' : 'non activé'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{fr ? 'Données officielles OAuth 2.0.' : 'Official OAuth 2.0 data.'}</p>
              </div>
              <div className="space-y-2">
                <input
                  value={gscSiteUrl}
                  onChange={(e) => setGscSiteUrl(e.target.value)}
                  placeholder="https://exemple.com/"
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs font-mono"
                />
                {!gscConnected ? (
                  <button type="button" onClick={handleConnectGsc} disabled={gscBusy} className="w-full min-h-[34px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{fr ? 'Connecter GSC' : 'Connect GSC'}</span>
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" onClick={handleSyncGsc} disabled={gscBusy} className="flex-1 min-h-[34px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium">
                      {gscBusy ? 'Synchro…' : fr ? 'Synchroniser' : 'Sync'}
                    </button>
                    <button type="button" onClick={handleDisconnectGsc} disabled={gscBusy} className="min-h-[34px] px-2.5 rounded-lg border border-rose-300 text-xs text-rose-600" aria-label={fr ? 'Déconnecter' : 'Disconnect'}>
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {gscMsg && <p className="text-[11px] text-teal-600">{gscMsg}</p>}
                {gscError && <p className="text-[11px] text-rose-600">{gscError}</p>}
              </div>
            </div>

            {/* Bing */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">2. Bing Webmaster</p>
                  <span className={`text-[11px] font-mono ${bingConfigured ? 'text-teal-600' : 'text-amber-600'}`}>
                    {bingConfigured ? 'actif' : 'clé requise'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{fr ? 'Requêtes & couverture Bing / Edge.' : 'Bing / Edge search queries.'}</p>
              </div>
              <div className="space-y-2">
                <button type="button" onClick={handleSyncBing} disabled={bingBusy} className="w-full min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">
                  {bingBusy ? 'Synchro…' : fr ? 'Synchroniser Bing' : 'Sync Bing'}
                </button>
                {bingReport && (
                  <p className="text-[11px] font-mono text-emerald-600">{bingReport.queries.length} {fr ? 'requête(s) reçue(s)' : 'query(ies)'}</p>
                )}
                {bingError && <p className="text-[11px] text-rose-600">{bingError}</p>}
              </div>
            </div>

            {/* Yandex */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">3. Yandex Webmaster</p>
                  <span className={`text-[11px] font-mono ${yandexConfigured ? 'text-teal-600' : 'text-slate-500'}`}>
                    {yandexConfigured ? 'actif' : 'optionnel'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{fr ? 'Hôtes et visibilité internationale.' : 'International hosts & reach.'}</p>
              </div>
              <div className="space-y-2">
                <button type="button" onClick={handleCheckYandex} disabled={yandexBusy} className="w-full min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">
                  {yandexBusy ? 'Vérif…' : fr ? 'Vérifier hôtes' : 'Check hosts'}
                </button>
                {yandexHostsCount !== null && (
                  <p className="text-[11px] font-mono text-emerald-600">{yandexHostsCount} {fr ? 'hôte(s) vérifié(s)' : 'host(s)'}</p>
                )}
                {yandexError && <p className="text-[11px] text-rose-600">{yandexError}</p>}
              </div>
            </div>

            {/* Genuis Autonomous */}
            <div className="rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">4. Genuis Intelligence</p>
                  <span className="text-[11px] font-mono text-teal-700 dark:text-teal-400">autonome</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{fr ? 'Crawler SSRF-safe & observations SERP.' : 'SSRF-safe crawler & SERP logs.'}</p>
              </div>
              <div className="text-xs font-mono space-y-1">
                <p className="flex justify-between">
                  <span className="text-slate-500">{fr ? 'URL crawlées :' : 'Crawled URLs:'}</span>
                  <span className="tabular-nums font-bold text-slate-900 dark:text-white">{coverageSummary.totalCrawled}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-500">SERP Tracker :</span>
                  <span className="tabular-nums font-bold text-slate-900 dark:text-white">{serpObservations.length}</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
