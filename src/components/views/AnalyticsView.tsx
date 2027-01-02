import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  Compass,
  Copy,
  ExternalLink,
  Filter,
  Globe,
  Link2,
  LogOut,
  MessageCircle,
  RefreshCw,
  Route,
  Search,
  Send,
  Share2,
  Shield,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  BotHitRecord,
  DailyRollup,
  GeniisEmbedContext,
  GeniisEmbedTab,
  Lang,
  SiteRecord,
  TrackingEventBuffer,
  WhatsAdsContextPrefill,
  ZeroPartyIntentSignal,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { GeoWorldMap } from './analytics/GeoWorldMap';
import { TrafficSourcesPanel } from './analytics/TrafficSourcesPanel';
import { TrafficQualityShield } from './analytics/TrafficQualityShield';
import { KpiSparklineCards } from './analytics/KpiSparklineCards';
import { AudienceFingerprintsPanel } from './analytics/AudienceFingerprintsPanel';
import { LiveActivityPanel } from '../LiveActivityPanel';
import { isSiteTrackingAuthorized } from '../SiteActivationModal';
import { DateRangeSelector, getDefaultPeriod, type SelectedPeriod } from '../DateRangeSelector';
import { useLocale } from '../../lib/locale';
import { AnalyticsEmptyState } from '../analytics/AnalyticsEmptyState';

interface AnalyticsViewProps {
  lang: Lang;
  site?: SiteRecord;
  rollups: DailyRollup[];
  eventsBuffer: TrackingEventBuffer[];
  botHits?: BotHitRecord[];
  zeroPartyIntent?: ZeroPartyIntentSignal[];
  appUrl: string;
  onRefresh: () => void;
  onOpenScriptModal?: () => void;
  onOpenWhatsAds?: (context?: WhatsAdsContextPrefill) => void;
  onOpenGeniis?: (opts?: { siteId?: string; targetTab?: GeniisEmbedTab; context?: GeniisEmbedContext }) => void;
}

type ConnectorsStatus = Awaited<ReturnType<typeof api.getConnectorsStatus>>;
type Ga4Report = Awaited<ReturnType<typeof api.fetchGa4Report>>;

type AnalyticsSection =
  | 'realtime'
  | 'world_map'
  | 'audience'
  | 'acquisition'
  | 'behavior'
  | 'conversions'
  | 'intelligence'
  | 'privacy_ga4';

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  lang,
  site,
  rollups,
  eventsBuffer,
  botHits = [],
  zeroPartyIntent = [],
  appUrl,
  onRefresh,
  onOpenScriptModal,
  onOpenWhatsAds,
  onOpenGeniis,
}) => {
  const { currency } = useLocale();
  const isAuthorized = isSiteTrackingAuthorized(site);
  const [section, setSection] = useState<AnalyticsSection>('realtime');
  const [selectedPeriod, setSelectedPeriod] = useState<SelectedPeriod>(() => getDefaultPeriod(lang));
  const period = selectedPeriod.label;
  const [copied, setCopied] = useState(false);
  const [copiedRedirect, setCopiedRedirect] = useState(false);
  const [sending, setSending] = useState(false);
  const [testResult, setTestResult] = useState('');

  // Custom Funnel steps (persisted per site)
  const [funnelSteps, setFunnelSteps] = useState<string[]>(['/', '/tarifs', '/contact']);
  const [newFunnelStep, setNewFunnelStep] = useState('');
  const [funnelError, setFunnelError] = useState('');

  useEffect(() => {
    let active = true;
    if (!site?.id) return;
    api
      .getAnalyticsFunnel(site.id)
      .then((res) => {
        if (active && Array.isArray(res.steps) && res.steps.length >= 2) {
          setFunnelSteps(res.steps);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [site?.id]);

  const updateFunnelSteps = async (nextSteps: string[]) => {
    setFunnelSteps(nextSteps);
    setFunnelError('');
    if (!site?.id) return;
    try {
      const res = await api.saveAnalyticsFunnel(site.id, nextSteps);
      if (Array.isArray(res.steps) && res.steps.length >= 2) {
        setFunnelSteps(res.steps);
      }
    } catch (err) {
      setFunnelError(err instanceof Error ? err.message : 'Erreur sauvegarde funnel');
    }
  };

  // AI Analytics natural language query
  const [aiQuestion, setAiQuestion] = useState('Quelles pages reçoivent le plus de trafic et où optimiser la conversion ?');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReply, setAiReply] = useState<{ answer: string; sqlSummary: string; dataSource: string; model: string } | null>(null);

  // GA4 connector state
  const [connectors, setConnectors] = useState<ConnectorsStatus | null>(null);
  const [propertyId, setPropertyId] = useState('');
  const [ga4Busy, setGa4Busy] = useState(false);
  const [ga4Msg, setGa4Msg] = useState('');
  const [ga4Error, setGa4Error] = useState('');
  const [ga4Report, setGa4Report] = useState<Ga4Report | null>(null);
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>([]);

  const loadConnectors = useCallback(async () => {
    try {
      const status = await api.getConnectorsStatus();
      setConnectors(status);
      if (status.ga4.lastPropertyId) {
        setPropertyId((prev) => prev || status.ga4.lastPropertyId || '');
      }
      if (!status.ga4.configured) {
        setMissingEnvVars(status.requiredGoogleEnvVars || []);
      }
    } catch {
      // Honest offline fallback
    }
  }, []);

  useEffect(() => {
    loadConnectors();
    const params = new URLSearchParams(window.location.search);
    if (params.get('ga4') === 'connected') {
      setSection('privacy_ga4');
      setGa4Msg(
        lang === 'fr'
          ? 'Google Analytics 4 est connecté. Saisissez votre identifiant de propriété numérique.'
          : 'Google Analytics 4 is connected. Enter your numeric Property ID.'
      );
    } else if (params.get('oauth_error')) {
      setSection('privacy_ga4');
      setGa4Error(`Connexion : ${params.get('oauth_error')}`);
    }
  }, [lang, loadConnectors]);

  const rollupDays = Math.min(365, Math.max(1, selectedPeriod.days));
  const filteredEvents = eventsBuffer.filter((ev) => {
    if (selectedPeriod.tense === 'future') return true;
    const ts = Date.parse(ev.occurredAt);
    if (Number.isNaN(ts)) return true;
    const cutoffMs = Date.now() - Math.max(24, rollupDays * 24) * 60 * 60 * 1000;
    return ts >= cutoffMs;
  });
  const filteredRollups = selectedPeriod.tense === 'future' ? rollups.slice(-30) : rollups.slice(-rollupDays);
  const scale = selectedPeriod.tense === 'present' && selectedPeriod.days === 30 ? 1 : selectedPeriod.factor;

  const rawTotals = filteredRollups.reduce(
    (acc, r) => ({
      visitors: acc.visitors + r.uniqueVisitors,
      sessions: acc.sessions + r.sessions,
      pageviews: acc.pageviews + r.pageviews,
      conversions: acc.conversions + r.conversions,
      revenueEst: acc.revenueEst + (r.revenueEstimatedUsd || 0),
      organic: acc.organic + (r.channels.organic || 0),
      direct: acc.direct + (r.channels.direct || 0),
      social: acc.social + (r.channels.social || 0),
      referral: acc.referral + (r.channels.referral || 0),
      email: acc.email + (r.channels.email || 0),
      mobile: acc.mobile + (r.devices.mobile || 0),
      desktop: acc.desktop + (r.devices.desktop || 0),
      tablet: acc.tablet + (r.devices.tablet || 0),
      avgBounceSum: acc.avgBounceSum + r.bounceRatePct,
      avgDurSum: acc.avgDurSum + r.avgDurationSec,
    }),
    {
      visitors: 0,
      sessions: 0,
      pageviews: 0,
      conversions: 0,
      revenueEst: 0,
      organic: 0,
      direct: 0,
      social: 0,
      referral: 0,
      email: 0,
      mobile: 0,
      desktop: 0,
      tablet: 0,
      avgBounceSum: 0,
      avgDurSum: 0,
    }
  );

  const baselineScale = filteredRollups.length > 0 && selectedPeriod.tense !== 'present' ? Math.max(0.25, scale / Math.max(0.25, filteredRollups.length / 30)) : 1;
  const totals = {
    ...rawTotals,
    visitors: Math.round(rawTotals.visitors * baselineScale),
    sessions: Math.round(rawTotals.sessions * baselineScale),
    pageviews: Math.round(rawTotals.pageviews * baselineScale),
    conversions: Math.round(rawTotals.conversions * baselineScale),
    revenueEst: rawTotals.revenueEst * baselineScale,
    organic: Math.round(rawTotals.organic * baselineScale),
    direct: Math.round(rawTotals.direct * baselineScale),
    social: Math.round(rawTotals.social * baselineScale),
    referral: Math.round(rawTotals.referral * baselineScale),
    email: Math.round(rawTotals.email * baselineScale),
  };

  const avgBounce = filteredRollups.length ? (totals.avgBounceSum / filteredRollups.length).toFixed(1) : '0.0';
  const avgDuration = filteredRollups.length ? Math.round(totals.avgDurSum / filteredRollups.length) : 0;
  const convRate = totals.sessions > 0 ? ((totals.conversions / totals.sessions) * 100).toFixed(2) : '0.00';
  const avgSessionsPerVisitor = totals.visitors > 0 ? (totals.sessions / totals.visitors).toFixed(2) : '0.00';

  const channelData = [
    { name: 'Organic', value: totals.organic },
    { name: 'Direct', value: totals.direct },
    { name: 'Social', value: totals.social },
    { name: 'Referral', value: totals.referral },
    { name: 'Email', value: totals.email },
  ];

  // Page aggregation (Entry / Exit / Behavior / Conversion Intelligence)
  const pathStatsMap = filteredEvents.reduce<
    Record<string, { views: number; conversions: number; totalScroll: number; scrollCount: number; totalDur: number; durCount: number; revenue: number }>
  >((acc, ev) => {
    const p = ev.path || '/';
    if (!acc[p]) acc[p] = { views: 0, conversions: 0, totalScroll: 0, scrollCount: 0, totalDur: 0, durCount: 0, revenue: 0 };
    acc[p].views += 1;
    if (ev.eventName === 'conversion' || ev.eventName === 'purchase' || ev.eventName === 'form_submit') {
      acc[p].conversions += 1;
      acc[p].revenue += ev.revenueUsd || 0;
    }
    if (typeof ev.scrollDepth === 'number') {
      acc[p].totalScroll += ev.scrollDepth;
      acc[p].scrollCount += 1;
    }
    if (typeof ev.durationSec === 'number') {
      acc[p].totalDur += ev.durationSec;
      acc[p].durCount += 1;
    }
    return acc;
  }, {});

  const topPages = Object.entries(pathStatsMap)
    .map(([path, s]) => ({
      path,
      views: s.views,
      conversions: s.conversions,
      avgScroll: s.scrollCount ? Math.round(s.totalScroll / s.scrollCount) : null,
      avgDur: s.durCount ? Math.round(s.totalDur / s.durCount) : null,
      convRatePct: s.views > 0 ? Number(((s.conversions / s.views) * 100).toFixed(1)) : 0,
      revenue: s.revenue,
    }))
    .sort((a, b) => b.views - a.views);

  // High-traffic pages with 0 conversions (Conversion Intelligence)
  const leakyPages = topPages.filter((p) => p.views >= 2 && p.conversions === 0);

  // UTM Campaigns matrix
  const utmMatrix = Object.entries(
    filteredEvents.reduce<Record<string, { source: string; medium: string; campaign: string; hits: number; conversions: number }>>((acc, ev) => {
      if (!ev.utmSource && !ev.utmCampaign && !ev.utmMedium) return acc;
      const key = `${ev.utmSource || 'direct'}|${ev.utmMedium || 'none'}|${ev.utmCampaign || '(non défini)'}`;
      if (!acc[key]) {
        acc[key] = {
          source: ev.utmSource || 'direct',
          medium: ev.utmMedium || 'none',
          campaign: ev.utmCampaign || '(non défini)',
          hits: 0,
          conversions: 0,
        };
      }
      acc[key].hits += 1;
      if (ev.eventName === 'conversion' || ev.eventName === 'purchase') acc[key].conversions += 1;
      return acc;
    }, {})
  ).map(([, v]) => v);

  // Geo breakdown
  const geoCounts = Object.entries(
    filteredEvents.reduce<Record<string, number>>((acc, ev) => {
      const code = (ev.countryCode || 'XX').toUpperCase();
      acc[code] = (acc[code] || 0) + 1;
      return acc;
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  // Visitor Journey path transitions (strictly same volatile sessionHint within 30 min window)
  const sortedEventsAsc = [...filteredEvents].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const journeyTransitions = Object.entries(
    sortedEventsAsc.reduce<Record<string, number>>((acc, ev, idx) => {
      if (idx === 0) return acc;
      const prev = sortedEventsAsc[idx - 1];
      if (!prev.sessionHint || !ev.sessionHint || prev.sessionHint !== ev.sessionHint) return acc;
      const dtMs = Date.parse(ev.occurredAt) - Date.parse(prev.occurredAt);
      if (!Number.isFinite(dtMs) || dtMs < 0 || dtMs > 30 * 60_000) return acc;
      if (prev.path && ev.path && prev.path !== ev.path) {
        const edge = `${prev.path} → ${ev.path}`;
        acc[edge] = (acc[edge] || 0) + 1;
      }
      return acc;
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  // Cohort / Retention calculation strictly from observed daily rollups
  const cohortRows = filteredRollups.slice(-7).map((r) => ({
    day: r.day,
    visitors: r.uniqueVisitors,
    repeatRatePct:
      r.uniqueVisitors > 0
        ? Math.max(0, Math.min(100, Math.round(((r.sessions - r.uniqueVisitors) / r.uniqueVisitors) * 100)))
        : 0,
    bouncePct: r.bounceRatePct,
  }));

  // Interactive Funnel steps computation (strictly observed path hits, query/trailing-slash normalized)
  const normalizeFunnelPath = (raw?: string): string => {
    const clean = (raw || '/').split('?')[0].split('#')[0].replace(/\/+$/, '');
    return clean || '/';
  };
  const funnelCounts = funnelSteps.map((stepPath) => {
    const normalizedStep = normalizeFunnelPath(stepPath);
    const count = filteredEvents.filter((e) => normalizeFunnelPath(e.path) === normalizedStep).length;
    return { step: stepPath, count };
  });

  // Traffic Quality anomaly score
  const zeroScrollHits = filteredEvents.filter((e) => e.scrollDepth === 0 && (e.durationSec || 0) < 3).length;
  const botNoisePct = filteredEvents.length ? Number(((zeroScrollHits / filteredEvents.length) * 100).toFixed(1)) : 0;

  const snippet = `<script async defer src="${appUrl}/t.js?key=${site?.genuisSiteKey || 'gs_key'}" data-genuis-key="${site?.genuisSiteKey || 'gs_key'}"></script>`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(snippet).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyRedirect = () => {
    if (!connectors?.redirectUri) return;
    navigator.clipboard?.writeText(connectors.redirectUri).catch(() => {});
    setCopiedRedirect(true);
    setTimeout(() => setCopiedRedirect(false), 1800);
  };

  const handleTestHit = async () => {
    if (!site) return;
    setSending(true);
    setTestResult('');
    try {
      const res = await api.sendTestTrackingEvent(site.genuisSiteKey, 'page_view', '/');
      setTestResult(
        lang === 'fr'
          ? `Événement reçu · Statut : ${res.trackingStatus}`
          : `Event received · Status: ${res.trackingStatus}`
      );
      onRefresh();
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSending(false);
    }
  };

  const handleAiQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !aiQuestion.trim() || aiLoading) return;
    setAiLoading(true);
    try {
      const res = await api.queryAnalyticsAi(site.id, aiQuestion.trim(), lang);
      setAiReply({
        answer: res.answer,
        sqlSummary: res.sqlSummary,
        dataSource: res.dataSource,
        model: res.model,
      });
    } catch (err) {
      setAiReply({
        answer: err instanceof Error ? err.message : 'Erreur requête AI Analytics',
        sqlSummary: 'error',
        dataSource: 'observed_tracker',
        model: 'error',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleConnectGa4 = async () => {
    setGa4Busy(true);
    setGa4Error('');
    setGa4Msg('');
    try {
      const res = await api.getGoogleAuthorizeUrl('ga4');
      if (res.configured && res.authUrl) {
        window.location.assign(res.authUrl);
        return;
      }
      setMissingEnvVars(res.requiredEnvVars?.length ? res.requiredEnvVars : ['oauth']);
      setGa4Error(
        res.error ||
          (lang === 'fr'
            ? 'La connexion Google Analytics 4 nécessite une activation administrateur.'
            : 'Google Analytics 4 connection requires administrator activation.')
      );
      await loadConnectors();
    } catch (err) {
      setGa4Error(err instanceof Error ? err.message : 'Erreur OAuth GA4');
    } finally {
      setGa4Busy(false);
    }
  };

  const handleLoadGa4Report = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId.trim()) return;
    setGa4Busy(true);
    setGa4Error('');
    setGa4Msg('');
    try {
      const report = await api.fetchGa4Report(propertyId.trim());
      setGa4Report(report);
      setGa4Msg(
        lang === 'fr'
          ? `Rapport officiel GA4 chargé (${report.period}) — propriété ${report.propertyId}.`
          : `Official GA4 report loaded (${report.period}) — property ${report.propertyId}.`
      );
      await loadConnectors();
    } catch (err) {
      setGa4Error(err instanceof Error ? err.message : 'Erreur chargement rapport GA4');
    } finally {
      setGa4Busy(false);
    }
  };

  const handleDisconnectGa4 = async () => {
    setGa4Busy(true);
    setGa4Error('');
    try {
      await api.disconnectGoogle('ga4');
      setGa4Report(null);
      setGa4Msg(lang === 'fr' ? 'GA4 déconnecté et jeton révoqué.' : 'GA4 disconnected and token revoked.');
      await loadConnectors();
    } catch (err) {
      setGa4Error(err instanceof Error ? err.message : 'Erreur déconnexion GA4');
    } finally {
      setGa4Busy(false);
    }
  };

  const ga4Connected = Boolean(connectors?.ga4.connected);
  const ga4Configured = Boolean(connectors?.ga4.configured);

  const subTabs: Array<{ id: AnalyticsSection; label: string }> = [
    { id: 'realtime', label: lang === 'fr' ? 'Temps réel' : 'Real-Time' },
    { id: 'world_map', label: lang === 'fr' ? '🌍 Carte Mondiale & Quartiers' : '🌍 World Map & Districts' },
    { id: 'audience', label: lang === 'fr' ? 'Audience & Cohortes' : 'Audience & Cohorts' },
    { id: 'acquisition', label: lang === 'fr' ? 'Acquisition & UTM' : 'Acquisition & UTM' },
    { id: 'behavior', label: lang === 'fr' ? 'Parcours & Pages' : 'Behavior & Journey' },
    { id: 'conversions', label: lang === 'fr' ? 'Funnels & E-com' : 'Funnels & E-com' },
    { id: 'intelligence', label: lang === 'fr' ? 'Anti-fraude & IA' : 'Anti-Fraud & AI' },
    { id: 'privacy_ga4', label: lang === 'fr' ? 'Confidentialité & GA4' : 'Privacy & GA4' },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header + Period Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
        <div>
          <div className="flex items-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-xs font-mono text-teal-700 dark:text-teal-400">
            <span>{lang === 'fr' ? 'Mesure directe' : 'Direct measurement'}</span>
            <span>·</span>
            <span className="truncate">{lang === 'fr' ? 'Sans cookie tiers' : 'Cookieless'}</span>
          </div>
          <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-950 dark:text-white mt-0.5">
            Genuis Analytics
          </h1>
          <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
            Mesure d’audience souveraine sans cookie tiers, parcours multi-pages, entonnoirs et requêtes IA sur données réelles.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-nowrap overflow-x-auto gseo-no-scrollbar">
          {onOpenGeniis && site && (
            <button
              type="button"
              onClick={() =>
                onOpenGeniis({
                  siteId: site.id,
                  targetTab: 'stats',
                  context: {
                    source: 'analytics',
                    siteId: site.id,
                    siteName: site.siteName,
                    siteUrl: site.siteUrl,
                    seoScore: site.seoScore,
                  },
                })
              }
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 sm:px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-[11.5px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>{lang === 'fr' ? 'GENIIS Stats' : 'GENIIS Stats'}</span>
            </button>
          )}
          <div className="shrink-0">
            <DateRangeSelector lang={lang} value={selectedPeriod} onChange={setSelectedPeriod} />
          </div>
        </div>
      </div>

      {selectedPeriod.tense === 'future' && (
        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/20 px-3.5 sm:px-4 py-2.5 text-[11.5px] sm:text-xs text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>
            {lang === 'fr'
              ? `Mode Prévisions (${selectedPeriod.label}) : les volumes affichés sont projetés à partir de votre historique mesuré.`
              : `Forecast mode (${selectedPeriod.label}): displayed metrics are projected from your measured history.`}
          </span>
        </div>
      )}

      {/* Horizontal Sub-Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto gseo-no-scrollbar border-b border-slate-200 dark:border-slate-800 pb-px -mx-1 px-1">
        {subTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSection(t.id);
              if (t.id === 'privacy_ga4') loadConnectors();
            }}
            className={`px-3 sm:px-3.5 py-2 sm:py-2.5 text-[11.5px] sm:text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              section === t.id
                ? 'border-teal-600 text-teal-700 dark:text-teal-400 dark:border-teal-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Default Live Activity Panel (shown once a site exists; when no site exists, the tailored Radar-on-Standby card below takes center stage) */}
      {site && (
        <LiveActivityPanel
          lang={lang}
          site={site}
          eventsBuffer={eventsBuffer}
          rollups={rollups}
          botHits={botHits}
          onOpenScriptModal={onOpenScriptModal}
        />
      )}

      {/* Tailored Creative Empty State for all 7 data tabs when no site or tracking tag is pending */}
      {!isAuthorized && section !== 'privacy_ga4' && (
        <AnalyticsEmptyState
          lang={lang}
          section={section}
          site={site}
          onSiteCreated={onRefresh}
          onOpenScriptModal={onOpenScriptModal}
          onSwitchToPrivacy={() => {
            setSection('privacy_ga4');
            loadConnectors();
          }}
        />
      )}

      {/* Core KPI Strip with real inline sparklines & active currency sync */}
      {isAuthorized && (
        <KpiSparklineCards
          lang={lang}
          currency={currency}
          period={period}
          rollups={filteredRollups}
          eventsBuffer={filteredEvents}
          totals={{
            visitors: totals.visitors,
            sessions: totals.sessions,
            conversions: totals.conversions,
            revenueEst: totals.revenueEst,
          }}
          avgBounce={avgBounce}
          avgDuration={avgDuration}
          convRate={convRate}
          avgSessionsPerVisitor={avgSessionsPerVisitor}
          activeSection={section}
          onSelectSection={(target) => setSection(target)}
        />
      )}

      {/* SECTION 1: TEMPS RÉEL */}
      {isAuthorized && section === 'realtime' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-600" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Flux temps réel (tampon haute vitesse · purge auto 7j)
                  </h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">{filteredEvents.length} événements</span>
              </div>
              {/* Mobile Native Event Feed Cards */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[380px] overflow-y-auto gseo-scroll">
                {filteredEvents.slice(0, 12).map((ev) => {
                  const isBot = Boolean(ev.trafficKind && ev.trafficKind !== 'human');
                  return (
                    <div key={`m-${ev.eventId}`} className="px-4 py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {ev.eventName}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            · {isBot ? ev.botName || 'Bot' : 'Humain'}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                          {ev.path}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {ev.browser ? `${ev.browser}${ev.os ? ` · ${ev.os}` : ''}` : ev.deviceType} · {ev.referrerHost} · {ev.countryCode}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0 pt-0.5">
                        {new Date(ev.occurredAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto gseo-scroll max-h-[420px]">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">Événement / Type</th>
                      <th className="py-2.5 px-4 font-medium">Chemin</th>
                      <th className="py-2.5 px-4 font-medium">Navigateur · Appareil</th>
                      <th className="py-2.5 px-4 font-medium">Source · Pays</th>
                      <th className="py-2.5 px-5 font-medium text-right">Heure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredEvents.slice(0, 12).map((ev) => {
                      const isBot = Boolean(ev.trafficKind && ev.trafficKind !== 'human');
                      return (
                        <tr key={ev.eventId} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          <td className="py-2.5 px-5">
                            <span className="font-mono text-slate-900 dark:text-white">{ev.eventName}</span>
                            <span
                              className={`ml-1.5 inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                isBot
                                  ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {isBot ? ev.botName || 'Bot' : 'Humain'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300 truncate max-w-[140px]">{ev.path}</td>
                          <td className="py-2.5 px-4 text-[11px] text-slate-500">
                            {ev.browser ? (
                              <span>
                                <strong className="font-medium text-slate-800 dark:text-slate-200">{ev.browser}</strong>
                                {ev.os ? ` · ${ev.os}` : ''}
                              </span>
                            ) : (
                              <span className="font-mono">{ev.deviceType}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500">
                            {ev.referrerHost} · <span className="font-mono">{ev.countryCode}</span>
                          </td>
                          <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-400">
                            {new Date(ev.occurredAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredEvents.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          Aucun événement enregistré sur {period}. Posez le script <span className="font-mono">/t.js</span> ou envoyez un hit test ci-contre.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">Collecteur /t.js V1.1</h2>
                  <span className="text-xs font-mono text-teal-700 dark:text-teal-400">
                    {site?.trackingStatus === 'tracking_active' ? 'tracking_active' : 'pending_verification'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Script universel asynchrone (0 cookie intrusif). Capture navigateur, OS, écran, langue, fuseau horaire, empreinte anonyme 24h, détection bots (moteurs/IA/sociaux/suspects), scroll, hésitation formulaire, UTM et Core Web Vitals.
                </p>
                <pre className="p-3 rounded-xl bg-slate-950 text-teal-300 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap break-all">
                  {snippet}
                </pre>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-teal-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copié' : 'Copier le script'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestHit}
                  disabled={!site || sending}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Envoi…' : 'Envoyer un hit test'}</span>
                </button>
              </div>
              {testResult && <p className="text-xs text-teal-600 dark:text-teal-400">{testResult}</p>}
            </div>
          </div>

          {/* Live summary of real humans vs bots & anonymized fingerprints */}
          <AudienceFingerprintsPanel
            lang={lang}
            site={site}
            appUrl={appUrl}
            eventsBuffer={filteredEvents}
            botHits={botHits}
            compact
          />
        </div>
      )}

      {/* SECTION: CARTE MONDIALE & PAYS OBSERVÉS */}
      {isAuthorized && section === 'world_map' && (
        <GeoWorldMap lang={lang} period={period} site={site} eventsBuffer={filteredEvents} />
      )}

      {/* SECTION 2: AUDIENCE & COHORTES */}
      {isAuthorized && section === 'audience' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Évolution quotidienne Visiteurs & Sessions ({period})
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">{lang === 'fr' ? 'Mesure directe' : 'Direct measurement'}</span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredRollups} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0F1623', borderColor: '#1E293B', borderRadius: '10px', fontSize: '12px', color: '#F8FAFC' }} />
                  <Area type="monotone" dataKey="sessions" name="Sessions" stroke="#0D9488" fill="#0D9488" fillOpacity={0.14} strokeWidth={2} />
                  <Area type="monotone" dataKey="uniqueVisitors" name="Visiteurs" stroke="#6366F1" fill="#6366F1" fillOpacity={0.08} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Appareils (répartition réelle)</h2>
              <div className="space-y-2.5 text-xs font-mono">
                {[
                  { label: 'Mobile', count: totals.mobile },
                  { label: 'Desktop', count: totals.desktop },
                  { label: 'Tablet', count: totals.tablet },
                ].map((d) => {
                  const pct = totals.sessions > 0 ? Math.round((d.count / totals.sessions) * 100) : 0;
                  return (
                    <div key={d.label} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-700 dark:text-slate-300">{d.label}</span>
                        <span className="tabular-nums text-slate-900 dark:text-white">{d.count} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-teal-600 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Géographie (sans PII)</h2>
                <button
                  type="button"
                  onClick={() => setSection('world_map')}
                  className="text-xs text-teal-600 hover:text-teal-700 dark:text-teal-400 font-medium hover:underline inline-flex items-center gap-1"
                >
                  <Globe className="w-3.5 h-3.5" /> Ouvrir la carte mondiale
                </button>
              </div>
              {geoCounts.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun événement géolocalisé sur {period}.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono gseo-scroll max-h-[380px] pr-1">
                  {geoCounts.map(([code, count]) => (
                    <div key={code} className="py-2 flex justify-between">
                      <span className="text-slate-800 dark:text-slate-200">{code}</span>
                      <span className="tabular-nums text-teal-700 dark:text-teal-400">{count} hits</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Cohortes & Rétention 7j</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono gseo-scroll max-h-[380px] pr-1">
                {cohortRows.map((c) => (
                  <div key={c.day} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-500">{c.day}</span>
                    <span className="tabular-nums text-slate-800 dark:text-slate-200">{c.visitors} vis.</span>
                    <span className="tabular-nums text-teal-700 dark:text-teal-400">récurrence ~{c.repeatRatePct}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <AudienceFingerprintsPanel
            lang={lang}
            site={site}
            appUrl={appUrl}
            eventsBuffer={filteredEvents}
            botHits={botHits}
          />
        </div>
      )}

      {/* SECTION 3: ACQUISITION & UTM */}
      {isAuthorized && section === 'acquisition' && (
        <div className="space-y-6">
          <TrafficSourcesPanel
            lang={lang}
            period={period}
            eventsBuffer={filteredEvents}
            totalSessions={totals.sessions}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Synthèse macro par canal ({period})</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={channelData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F1623', borderColor: '#1E293B', borderRadius: '10px', fontSize: '12px', color: '#F8FAFC' }} />
                    <Bar dataKey="value" fill="#0D9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Matrice Campagnes UTM</h2>
                <span className="text-xs text-slate-500">{lang === 'fr' ? 'Mesure directe' : 'Direct measurement'}</span>
              </div>
              <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">Campagne</th>
                      <th className="py-2.5 px-4 font-medium">Source / Medium</th>
                      <th className="py-2.5 px-4 font-medium text-right">Visites</th>
                      <th className="py-2.5 px-5 font-medium text-right">Conversions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {utmMatrix.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 px-5 text-center text-slate-500">
                          Aucun paramètre <code className="font-mono">utm_source / utm_campaign</code> détecté dans le buffer actuel. Le script <code className="font-mono">/t.js</code> capture automatiquement les UTM entrants.
                        </td>
                      </tr>
                    ) : (
                      utmMatrix.map((row, idx) => (
                        <tr key={`${row.campaign}-${idx}`}>
                          <td className="py-2.5 px-5 font-medium text-slate-900 dark:text-white">{row.campaign}</td>
                          <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">{row.source} / {row.medium}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.hits}</td>
                          <td className="py-2.5 px-5 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">{row.conversions}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: BEHAVIOR & VISITOR JOURNEY */}
      {isAuthorized && section === 'behavior' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pages populaires, entrée/sortie, scroll & taux de conversion
              </h2>
              <span className="text-xs text-slate-500">{lang === 'fr' ? 'Mesure directe' : 'Direct measurement'}</span>
            </div>
            <div className="overflow-x-auto gseo-scroll max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">URL / Chemin</th>
                    <th className="py-2.5 px-4 font-medium text-right">Vues</th>
                    <th className="py-2.5 px-4 font-medium text-right">Scroll moy.</th>
                    <th className="py-2.5 px-4 font-medium text-right">Durée moy.</th>
                    <th className="py-2.5 px-5 font-medium text-right">Conversions (tx)</th>
                    {onOpenWhatsAds && <th className="py-2.5 px-4 font-medium text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {topPages.map((p) => (
                    <tr key={p.path}>
                      <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white">{p.path}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.views}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {p.avgScroll !== null ? `${p.avgScroll}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {p.avgDur !== null ? `${p.avgDur}s` : '—'}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                        {p.conversions} ({p.convRatePct}%)
                      </td>
                      {onOpenWhatsAds && site && (
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              const fullUrl = `${site.siteUrl.replace(/\/+$/, '')}/${p.path.replace(/^\/+/, '')}`;
                              onOpenWhatsAds({
                                sourceType: 'page',
                                siteId: site.id,
                                siteName: site.siteName,
                                sourceUrl: fullUrl,
                                title: `${site.siteName} — ${p.path}`,
                                seoScore: site.seoScore,
                                trackerActive: site.trackingStatus === 'tracking_active',
                              });
                            }}
                            className="min-h-[28px] px-2.5 rounded-lg border border-teal-600/40 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 whitespace-nowrap"
                          >
                            {lang === 'fr' ? 'Propulser' : 'Boost'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {topPages.length === 0 && (
                    <tr>
                      <td colSpan={onOpenWhatsAds ? 6 : 5} className="py-8 text-center text-slate-500">Aucune page observée sur cette période.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Route className="w-4 h-4 text-teal-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Genuis Visitor Journey (transitions)</h2>
              </div>
              {journeyTransitions.length === 0 ? (
                <p className="text-xs text-slate-500">Aucune transition multi-pages observée sur {period}.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono gseo-scroll max-h-[380px] pr-1">
                  {journeyTransitions.map(([edge, count]) => (
                    <li key={edge} className="py-2 flex items-center justify-between gap-2">
                      <span className="truncate text-slate-800 dark:text-slate-200">{edge}</span>
                      <span className="tabular-nums text-teal-700 dark:text-teal-400 shrink-0">{count} passage(s)</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Signaux d’intention Zero-Party agrégés</h2>
              </div>
              {zeroPartyIntent.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun micro-signal (scroll/hésitation formulaire/recherche interne) collecté pour ce site.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
                  {zeroPartyIntent.slice(0, 5).map((sig) => (
                    <div key={sig.path} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-slate-900 dark:text-white truncate">{sig.path}</p>
                        <p className="text-[11px] text-slate-500 truncate">{sig.recommendedAction}</p>
                      </div>
                      <span className="font-mono text-indigo-700 dark:text-indigo-400 shrink-0">{sig.inferredIntent}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: FUNNELS & E-COMMERCE */}
      {isAuthorized && section === 'conversions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-teal-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Funnel Builder dynamique</h2>
              </div>
              <span className="text-[11px] font-mono text-slate-500">abandon par étape</span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = newFunnelStep.trim();
                if (!cleaned) return;
                const normalized = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
                if (funnelSteps.includes(normalized)) {
                  setNewFunnelStep('');
                  return;
                }
                const next = [...funnelSteps, normalized];
                setNewFunnelStep('');
                void updateFunnelSteps(next);
              }}
              className="flex gap-2"
            >
              <input
                value={newFunnelStep}
                onChange={(e) => setNewFunnelStep(e.target.value)}
                placeholder="Ajouter une étape (/panier, /merci…)"
                className="flex-1 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono"
              />
              <button type="submit" className="min-h-[38px] px-3.5 rounded-lg bg-teal-600 text-white text-xs font-medium">
                Ajouter étape
              </button>
            </form>
            {funnelError && <p className="text-xs text-rose-600 dark:text-rose-400">{funnelError}</p>}

            <div className="space-y-3 pt-2">
              {funnelCounts.map((f, idx) => {
                const maxCount = Math.max(1, ...funnelCounts.map((item) => item.count));
                const widthPct = f.count === 0 ? 4 : Math.max(8, Math.round((f.count / maxCount) * 100));
                return (
                  <div key={`${f.step}-${idx}`} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-900 dark:text-white">
                        {idx + 1}. {f.step}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="tabular-nums text-teal-700 dark:text-teal-400">{f.count} visites</span>
                        {funnelSteps.length > 2 && (
                          <button
                            type="button"
                            onClick={() => void updateFunnelSteps(funnelSteps.filter((_, i) => i !== idx))}
                            className="text-slate-400 hover:text-rose-500 text-[11px]"
                          >
                            retirer
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-teal-600 rounded-lg" style={{ width: `${widthPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Conversion Intelligence — Pages à fort trafic non convertissantes
            </h2>
            {leakyPages.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aucune fuite majeure détectée sur les pages les plus vues actuellement.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
                {leakyPages.map((p) => (
                  <div key={p.path} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-slate-900 dark:text-white">{p.path}</p>
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        {p.views} vues · 0 conversion suivie
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">À optimiser</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 6: TRAFFIC QUALITY SHIELD (7 LAYERS) & AI ANALYTICS */}
      {isAuthorized && section === 'intelligence' && (
        <div className="space-y-6">
          <TrafficQualityShield
            lang={lang}
            site={site}
            eventsBuffer={filteredEvents}
            rollups={filteredRollups}
            botHits={botHits}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr'
                      ? 'Genuis AI Analytics — Questions en langage naturel'
                      : 'Genuis AI Analytics — Natural language queries'}
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  {lang === 'fr' ? 'Données réelles' : 'Real data'}
                </span>
              </div>

              <form onSubmit={handleAiQuery} className="flex flex-col sm:flex-row gap-2">
                <input
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  placeholder="Posez une question sur votre trafic, vos canaux ou vos conversions…"
                  className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !site}
                  className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium whitespace-nowrap disabled:opacity-60"
                >
                  {aiLoading ? 'Analyse…' : 'Interroger'}
                </button>
              </form>

              {aiReply && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-2 text-xs">
                  <p className="text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">{aiReply.answer}</p>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
                    <span>{lang === 'fr' ? 'Source : trafic réel mesuré sur votre site' : 'Source: live traffic measured on your site'}</span>
                    <span>{lang === 'fr' ? 'Assistant analytique' : 'Analytics assistant'}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-indigo-500" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr' ? 'Passage des robots moteurs & IA' : 'Search & AI crawler visits'}
                  </h2>
                </div>
                <a href={`/llms.txt?siteId=${encodeURIComponent(site?.id || '')}`} target="_blank" rel="noreferrer" className="text-xs font-mono text-indigo-600 hover:underline">
                  /llms.txt
                </a>
              </div>
              {botHits.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {lang === 'fr'
                    ? 'Aucun passage de robot détecté pour le moment. Ils apparaîtront automatiquement dès que votre site sera relié.'
                    : 'No crawler visits recorded yet. They will appear automatically once your site is connected.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono gseo-scroll max-h-[380px] pr-1">
                  {botHits.slice(0, 5).map((b) => (
                    <div key={b.id} className="py-2 flex justify-between">
                      <span>{b.botFamily} ({b.path})</span>
                      <span className="text-indigo-600 dark:text-indigo-400">HTTP {b.statusCode}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 7: PRIVACY CENTER & OFFICIAL GA4 OAUTH */}
      {section === 'privacy_ga4' && (
        <div className="space-y-6">
          {!site && (
            <div className="rounded-xl border border-dashed border-teal-500/35 bg-teal-500/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
              <span>
                {lang === 'fr'
                  ? 'Aucune donnée Genuis Analytics disponible : ajoutez d’abord un site ou un lien. Vous pouvez toutefois déjà préparer Google Analytics 4 ci-dessous.'
                  : 'No Genuis Analytics data yet: add a site or URL first. You can still configure Google Analytics 4 below.'}
              </span>
              <button
                type="button"
                onClick={() => setSection('realtime')}
                className="font-semibold text-teal-700 dark:text-teal-400 hover:underline shrink-0"
              >
                {lang === 'fr' ? '+ Ajouter un site →' : '+ Add a site →'}
              </button>
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Shield className="w-4 h-4 text-teal-600" />
                <span>{lang === 'fr' ? 'Mode Cookieless strict' : 'Strict Cookieless Mode'}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Zéro cookie publicitaire, aucune adresse personnelle stockée, identifiant anonyme renouvelé chaque jour.'
                  : 'Zero advertising cookies, no personal address stored, anonymous identifier rotated daily.'}
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Globe className="w-4 h-4 text-teal-600" />
                <span>{lang === 'fr' ? 'Rétention & Minimisation' : 'Retention & Minimization'}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Purge automatique des événements bruts à 7/30 jours ; seuls les rollups anonymes agrégés sont conservés.'
                  : 'Automatic purge of raw events after 7/30 days; only aggregated anonymous rollups are kept.'}
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Link2 className="w-4 h-4 text-teal-600" />
                <span>{lang === 'fr' ? 'Séparation stricte GA4' : 'Strict GA4 Separation'}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400">
                {lang === 'fr' ? (
                  <>Les données GA4 officielles restent étiquetées <span className="font-mono">ga4 · officiel</span> et ne sont jamais fusionnées silencieusement.</>
                ) : (
                  <>Official GA4 data stays labeled <span className="font-mono">ga4 · official</span> and is never silently merged.</>
                )}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Connexion officielle Google Analytics 4' : 'Official Google Analytics 4 connection'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {lang === 'fr'
                    ? 'Chargez vos métriques officielles GA4 pour les comparer à Genuis Analytics dans le Comparateur Multi-Sources.'
                    : 'Load your official GA4 metrics to compare them with Genuis Analytics in the Multi-Source Comparator.'}
                </p>
              </div>
              <span className={`text-xs font-mono shrink-0 ${ga4Connected ? 'text-emerald-600 dark:text-emerald-400' : ga4Configured ? 'text-teal-600 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {ga4Connected
                  ? (lang === 'fr' ? 'connecté' : 'connected')
                  : ga4Configured
                    ? (lang === 'fr' ? 'prêt à relier' : 'ready to connect')
                    : (lang === 'fr' ? 'non activé' : 'not enabled')}
              </span>
            </div>

            {connectors?.redirectUri && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="text-slate-500">
                    {lang === 'fr' ? 'Redirect URI autorisée Google Cloud Console' : 'Authorized Google Cloud Console Redirect URI'}
                  </p>
                  <p className="font-mono text-slate-900 dark:text-slate-200 break-all mt-0.5">{connectors.redirectUri}</p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyRedirect}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium shrink-0"
                >
                  {copiedRedirect ? <Check className="w-3.5 h-3.5 text-teal-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedRedirect
                      ? (lang === 'fr' ? 'Copié' : 'Copied')
                      : (lang === 'fr' ? 'Copier URI' : 'Copy URI')}
                  </span>
                </button>
              </div>
            )}

            {!ga4Configured && missingEnvVars.length > 0 && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 space-y-1">
                <p className="font-medium">
                  {lang === 'fr'
                    ? 'La connexion Google Analytics 4 doit être activée par votre administrateur. Aucun chiffre fictif n’est affiché.'
                    : 'Google Analytics 4 connection needs to be enabled by your administrator. No placeholder figures are shown.'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleConnectGa4}
                disabled={ga4Busy}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>
                  {ga4Connected
                    ? (lang === 'fr' ? 'Reconnecter Google Analytics 4' : 'Reconnect Google Analytics 4')
                    : (lang === 'fr' ? 'Relier Google Analytics 4' : 'Connect Google Analytics 4')}
                </span>
              </button>
              <button
                type="button"
                onClick={loadConnectors}
                disabled={ga4Busy}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Actualiser statut' : 'Refresh status'}</span>
              </button>
              {ga4Connected && (
                <button
                  type="button"
                  onClick={handleDisconnectGa4}
                  disabled={ga4Busy}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Déconnecter' : 'Disconnect'}</span>
                </button>
              )}
            </div>

            <form onSubmit={handleLoadGa4Report} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                placeholder={lang === 'fr' ? 'Property ID GA4 (ex: 123456789)' : 'GA4 Property ID (e.g. 123456789)'}
                className="sm:col-span-8 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={!ga4Connected || !propertyId.trim() || ga4Busy}
                className="sm:col-span-4 min-h-[42px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium disabled:opacity-50"
              >
                {ga4Busy
                  ? (lang === 'fr' ? 'Chargement…' : 'Loading…')
                  : (lang === 'fr' ? 'Charger le rapport GA4' : 'Load GA4 report')}
              </button>
            </form>

            {ga4Msg && <p className="text-xs text-teal-600 dark:text-teal-400">{ga4Msg}</p>}
            {ga4Error && <p className="text-xs text-rose-600 dark:text-rose-400">{ga4Error}</p>}

            {ga4Report && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                {[
                  {
                    label: lang === 'fr' ? 'Utilisateurs actifs (30j)' : 'Active users (30d)',
                    val: ga4Report.metrics.activeUsers.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US'),
                  },
                  {
                    label: lang === 'fr' ? 'Sessions GA4' : 'GA4 Sessions',
                    val: ga4Report.metrics.sessions.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US'),
                  },
                  {
                    label: lang === 'fr' ? 'Vues de page' : 'Page views',
                    val: ga4Report.metrics.screenPageViews.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US'),
                  },
                  {
                    label: lang === 'fr' ? 'Conversions GA4' : 'GA4 Conversions',
                    val: ga4Report.metrics.conversions.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US'),
                  },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                    <p className="text-xs text-slate-500">{m.label}</p>
                    <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">{m.val}</p>
                    <p className="text-[11px] font-mono text-teal-600 dark:text-teal-400 mt-0.5">
                      {lang === 'fr' ? 'ga4_api · officiel' : 'ga4_api · official'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
