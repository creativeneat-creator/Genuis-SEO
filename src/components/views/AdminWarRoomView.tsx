import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Compass,
  ExternalLink,
  Eye,
  Gauge,
  Globe,
  Image as ImageIcon,
  MessageSquareQuote,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import type {
  Lang,
  PlatformSeoConfig,
  PlatformWarRoomDecision,
  PlatformWarRoomKeyword,
  PlatformWarRoomState,
} from '../../../shared/types';
import { api } from '../../lib/api';

interface AdminWarRoomViewProps {
  lang: Lang;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  onNavigateConfig: (tab?: 'profile' | 'seo' | 'analytics' | 'faqs' | 'identity' | 'system') => void;
}

type WarRoomTab = 'cockpit' | 'keywords' | 'visitors' | 'indexation';

const COUNTRIES = [
  { code: 'FR', label: 'France (FR)' },
  { code: 'BJ', label: 'Bénin (BJ)' },
  { code: 'CI', label: 'Côte d’Ivoire (CI)' },
  { code: 'SN', label: 'Sénégal (SN)' },
  { code: 'CM', label: 'Cameroun (CM)' },
  { code: 'TG', label: 'Togo (TG)' },
  { code: 'BF', label: 'Burkina Faso (BF)' },
  { code: 'MA', label: 'Maroc (MA)' },
  { code: 'BE', label: 'Belgique (BE)' },
  { code: 'CH', label: 'Suisse (CH)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'US', label: 'United States (US)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
];

const formatDuration = (sec: number): string => {
  const s = Math.max(0, Math.round(sec || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
};

const formatDateTime = (iso?: string, lang: Lang = 'fr'): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getScoreTone = (score?: number | null): string => {
  if (score === null || score === undefined) return 'text-slate-400';
  if (score >= 90) return 'text-emerald-400';
  if (score >= 70) return 'text-amber-400';
  return 'text-rose-400';
};

const getScoreToneLight = (score?: number | null): string => {
  if (score === null || score === undefined) return 'text-slate-400';
  if (score >= 90) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 70) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
};

const getMetricToneMs = (ms?: number | null, goodMax = 2500, warnMax = 4000): string => {
  if (ms === null || ms === undefined) return 'text-slate-400';
  if (ms <= goodMax) return 'text-emerald-400';
  if (ms <= warnMax) return 'text-amber-400';
  return 'text-rose-400';
};

export const AdminWarRoomView: React.FC<AdminWarRoomViewProps> = ({
  lang,
  onNotify,
  onNavigateConfig,
}) => {
  const isFr = lang === 'fr';
  const [activeTab, setActiveTab] = useState<WarRoomTab>('cockpit');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Server payload state
  const [appUrl, setAppUrl] = useState('');
  const [seoConfig, setSeoConfig] = useState<PlatformSeoConfig | null>(null);
  const [warRoom, setWarRoom] = useState<PlatformWarRoomState | null>(null);
  const [faqsCount, setFaqsCount] = useState(0);
  const [connectors, setConnectors] = useState<{
    googleOAuthConfigured: boolean;
    ga4: { configured: boolean; connected: boolean; lastPropertyId: string | null; lastSyncAt: string | null };
    gsc: { configured: boolean; connected: boolean; lastSiteUrl: string | null; lastSyncAt: string | null };
  } | null>(null);
  const [decisions, setDecisions] = useState<PlatformWarRoomDecision[]>([]);
  const [telemetry, setTelemetry] = useState<{
    days: number;
    includeAdmin: boolean;
    impressions: number;
    uniqueVisitors: number;
    newVisitors: number;
    returningVisitors: number;
    avgDurationSec: number;
    topPages: Array<{ path: string; views: number; durationSec: number; maxScrollPct: number }>;
    topActions: Array<{ kind: string; label: string; count: number }>;
    topCountries: Array<{ code: string; count: number }>;
  } | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  // Filters
  const [visitorDays, setVisitorDays] = useState<number>(30);
  const [includeAdmin, setIncludeAdmin] = useState<boolean>(true);
  const [visitorSubTab, setVisitorSubTab] = useState<'sessions' | 'pages' | 'actions'>('sessions');
  const [visitorSearch, setVisitorSearch] = useState('');
  const [selectedVisitorId, setSelectedVisitorId] = useState<string | null>(null);

  // Running actions
  const [runningAudit, setRunningAudit] = useState(false);
  const [runningImages, setRunningImages] = useState(false);
  const [runningIndexNow, setRunningIndexNow] = useState(false);
  const [psiStrategy, setPsiStrategy] = useState<'mobile' | 'desktop'>('mobile');
  const [psiUrl, setPsiUrl] = useState('');
  const [runningPsi, setRunningPsi] = useState(false);
  const [togglingAutopilot, setTogglingAutopilot] = useState(false);
  const [analyzingVisitorId, setAnalyzingVisitorId] = useState<string | null>(null);

  // GA4 manual import form
  const [ga4Period, setGa4Period] = useState(7);
  const [ga4Sessions, setGa4Sessions] = useState('');
  const [ga4Users, setGa4Users] = useState('');
  const [ga4Pageviews, setGa4Pageviews] = useState('');
  const [ga4Conversions, setGa4Conversions] = useState('');
  const [ga4Bounce, setGa4Bounce] = useState('');
  const [submittingGa4, setSubmittingGa4] = useState(false);
  const [syncingGa4OAuth, setSyncingGa4OAuth] = useState(false);

  // Keywords & GSC
  const [kwSeed, setKwSeed] = useState('');
  const [kwCountry, setKwCountry] = useState('FR');
  const [kwChannel, setKwChannel] = useState<PlatformWarRoomKeyword['channel']>('google');
  const [kwFilterText, setKwFilterText] = useState('');
  const [kwStatusFilter, setKwStatusFilter] = useState<'all' | PlatformWarRoomKeyword['status']>('new');
  const [discoveringKw, setDiscoveringKw] = useState(false);
  const [syncingGsc, setSyncingGsc] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [convertingKwId, setConvertingKwId] = useState<string | null>(null);
  const [faqDraftKw, setFaqDraftKw] = useState<PlatformWarRoomKeyword | null>(null);
  const [faqDraftQ, setFaqDraftQ] = useState('');
  const [faqDraftA, setFaqDraftA] = useState('');

  // Competitors
  const [compUrl, setCompUrl] = useState('');
  const [compName, setCompName] = useState('');
  const [compCountry, setCompCountry] = useState('FR');
  const [addingComp, setAddingComp] = useState(false);
  const [deletingCompId, setDeletingCompId] = useState<string | null>(null);

  const loadWarRoom = useCallback(async (opts?: { days?: number; includeAdmin?: boolean; silent?: boolean }) => {
    const days = opts?.days ?? visitorDays;
    const incAdmin = opts?.includeAdmin ?? includeAdmin;
    if (!opts?.silent) setLoading(true);
    setError('');
    try {
      const res = await api.getAdminWarRoom({ days, includeAdmin: incAdmin });
      setAppUrl(res.appUrl || '');
      setSeoConfig(res.seoConfig);
      setWarRoom(res.warRoom);
      setFaqsCount(res.faqsCount || 0);
      setConnectors(res.connectors);
      setDecisions(res.decisions || []);
      setTelemetry(res.telemetrySummary);
      setGeminiConfigured(Boolean(res.geminiConfigured));
      setPsiUrl((prev) => prev || res.seoConfig?.canonicalUrl || res.appUrl || '');
      if (res.warRoom?.visitorSessions?.length && !selectedVisitorId) {
        setSelectedVisitorId(res.warRoom.visitorSessions[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : isFr ? 'Impossible de charger la War Room.' : 'Failed to load War Room.');
    } finally {
      setLoading(false);
    }
  }, [visitorDays, includeAdmin, isFr, selectedVisitorId]);

  useEffect(() => {
    loadWarRoom();
  }, [visitorDays, includeAdmin]);

  const handleToggleAutopilot = async () => {
    if (!seoConfig || togglingAutopilot) return;
    setTogglingAutopilot(true);
    try {
      const next = !seoConfig.autopilotMinorEnabled;
      const res = await api.updateAdminPlatformSeo({ autopilotMinorEnabled: next });
      setSeoConfig(res.seoConfig);
      onNotify(
        next
          ? isFr ? 'Auto-pilote écarts mineurs activé.' : 'Minor drift autopilot enabled.'
          : isFr ? 'Auto-pilote désactivé.' : 'Autopilot disabled.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur', 'error');
    } finally {
      setTogglingAutopilot(false);
    }
  };

  const handleRunFullAudit = async () => {
    setRunningAudit(true);
    try {
      const res = await api.runWarRoomAudit();
      setWarRoom((prev) => (prev ? { ...prev, lastAudit: res.report } : prev));
      onNotify(
        isFr
          ? `Audit en direct terminé · Score ${res.report.seoScore}/100`
          : `Live audit complete · Score ${res.report.seoScore}/100`,
        'success'
      );
      loadWarRoom({ silent: true });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur d’audit', 'error');
    } finally {
      setRunningAudit(false);
    }
  };

  const handleRunImageAudit = async () => {
    setRunningImages(true);
    try {
      const res = await api.runWarRoomImages(seoConfig?.canonicalUrl || appUrl || undefined);
      setWarRoom((prev) => (prev ? { ...prev, lastImageAudit: res.report } : prev));
      onNotify(
        isFr
          ? `Audit médias terminé · ${res.report.totalImages} image(s) inspectée(s)`
          : `Media audit complete · ${res.report.totalImages} image(s) inspected`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur audit images', 'error');
    } finally {
      setRunningImages(false);
    }
  };

  const handlePingIndexNow = async () => {
    setRunningIndexNow(true);
    try {
      const res = await api.pingWarRoomIndexNow();
      onNotify(
        res.message || (res.ok ? (isFr ? 'Ping IndexNow transmis.' : 'IndexNow ping sent.') : res.error || 'Échec IndexNow'),
        res.ok ? 'success' : 'warning'
      );
      loadWarRoom({ silent: true });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur IndexNow', 'error');
    } finally {
      setRunningIndexNow(false);
    }
  };

  const handleRunPageSpeed = async () => {
    setRunningPsi(true);
    try {
      const res = await api.runWarRoomPageSpeed(psiStrategy, psiUrl.trim() || seoConfig?.canonicalUrl || undefined);
      setWarRoom((prev) => {
        if (!prev) return prev;
        return psiStrategy === 'mobile'
          ? { ...prev, lastPageSpeedMobile: res.result }
          : { ...prev, lastPageSpeedDesktop: res.result };
      });
      if (res.result.source === 'google_psi_official' && res.result.scores.performance !== null) {
        onNotify(
          `PageSpeed (${psiStrategy}) · Performance ${res.result.scores.performance}/100`,
          'success'
        );
      } else {
        onNotify(
          res.result.notice || (isFr ? 'Quota Google PageSpeed atteint ou URL non publique.' : 'PageSpeed quota reached or URL not public.'),
          'warning'
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur PageSpeed Insights', 'error');
    } finally {
      setRunningPsi(false);
    }
  };

  const handleManualGa4Import = async (e: React.FormEvent) => {
    e.preventDefault();
    const sessions = Number(ga4Sessions);
    const users = Number(ga4Users);
    const pageviews = Number(ga4Pageviews);
    if (!Number.isFinite(sessions) || sessions < 0 || !Number.isFinite(users) || !Number.isFinite(pageviews)) {
      onNotify(isFr ? 'Renseignez des valeurs numériques valides.' : 'Enter valid numeric values.', 'warning');
      return;
    }
    setSubmittingGa4(true);
    try {
      const res = await api.importWarRoomGa4({
        mode: 'manual',
        periodDays: ga4Period,
        sessions,
        users,
        pageviews,
        conversions: Number(ga4Conversions || 0),
        bounceRatePct: Number(ga4Bounce || 0),
      });
      if (res.ok && res.snapshot) {
        onNotify(isFr ? 'Relevé GA4 enregistré et croisé.' : 'GA4 snapshot imported.', 'success');
        setGa4Sessions('');
        setGa4Users('');
        setGa4Pageviews('');
        setGa4Conversions('');
        setGa4Bounce('');
        loadWarRoom({ silent: true });
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur import GA4', 'error');
    } finally {
      setSubmittingGa4(false);
    }
  };

  const handleOAuthGa4Sync = async () => {
    setSyncingGa4OAuth(true);
    try {
      const res = await api.importWarRoomGa4({
        mode: 'oauth',
        propertyId: seoConfig?.ga4PropertyId || connectors?.ga4?.lastPropertyId || undefined,
      });
      if (res.ok) {
        onNotify(isFr ? 'Données GA4 officielles synchronisées.' : 'Official GA4 data synced.', 'success');
        loadWarRoom({ silent: true });
      } else {
        onNotify(res.error || (isFr ? 'Synchronisation GA4 impossible.' : 'GA4 sync failed.'), 'warning');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur GA4 OAuth', 'error');
    } finally {
      setSyncingGa4OAuth(false);
    }
  };

  const handleSyncGsc = async () => {
    setSyncingGsc(true);
    try {
      const res = await api.syncWarRoomGsc(seoConfig?.gscSiteUrl || connectors?.gsc?.lastSiteUrl || undefined);
      if (res.ok) {
        onNotify(
          isFr
            ? `${res.importedCount || 0} requête(s) réelle(s) importée(s) depuis Search Console.`
            : `${res.importedCount || 0} real query(s) imported from Search Console.`,
          'success'
        );
        loadWarRoom({ silent: true });
      } else {
        onNotify(res.error || (isFr ? 'Google Search Console non connecté.' : 'Google Search Console not connected.'), 'warning');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur GSC', 'error');
    } finally {
      setSyncingGsc(false);
    }
  };

  const handleDiscoverKeywords = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kwSeed.trim()) {
      onNotify(isFr ? 'Saisissez un mot-clé de départ (ex: audit seo).' : 'Enter a seed keyword.', 'warning');
      return;
    }
    setDiscoveringKw(true);
    try {
      const res = await api.discoverWarRoomKeywords(kwSeed.trim(), kwCountry, kwChannel);
      setWarRoom((prev) => (prev ? { ...prev, keywords: res.keywords } : prev));
      onNotify(
        isFr
          ? `${res.discoveredCount} suggestion(s) Google réelle(s) découverte(s).`
          : `${res.discoveredCount} real Google suggestion(s) discovered.`,
        'success'
      );
      setKwSeed('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur découverte mots-clés', 'error');
    } finally {
      setDiscoveringKw(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;
    setImportingCsv(true);
    try {
      const res = await api.importWarRoomKeywordsCsv(csvText, kwCountry);
      setWarRoom((prev) => (prev ? { ...prev, keywords: res.keywords } : prev));
      setCsvText('');
      setShowCsvModal(false);
      onNotify(
        isFr ? `${res.importedCount} mot(s)-clé(s) importé(s).` : `${res.importedCount} keyword(s) imported.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur import CSV', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleUpdateKwStatus = async (id: string, status: PlatformWarRoomKeyword['status']) => {
    try {
      const res = await api.updateWarRoomKeywordStatus(id, status);
      setWarRoom((prev) =>
        prev ? { ...prev, keywords: prev.keywords.map((k) => (k.id === id ? res.keyword : k)) } : prev
      );
      onNotify(isFr ? 'Statut mis à jour.' : 'Status updated.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur', 'error');
    }
  };

  const openConvertKwToFaq = (kw: PlatformWarRoomKeyword) => {
    setFaqDraftKw(kw);
    const cleaned = kw.keyword.trim();
    setFaqDraftQ(cleaned.endsWith('?') ? cleaned : `Comment optimiser « ${cleaned} » avec Genuis SEO ?`);
    setFaqDraftA(
      `Genuis SEO analyse réellement votre site selon les recommandations officielles Google Search Central et vous guide étape par étape sur « ${cleaned} » sans aucune donnée fictive.`
    );
  };

  const handleConfirmKwToFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqDraftKw || !faqDraftQ.trim() || !faqDraftA.trim()) return;
    setConvertingKwId(faqDraftKw.id);
    try {
      const res = await api.convertWarRoomKeywordToFaq(faqDraftKw.id, {
        questionFr: faqDraftQ.trim(),
        answerFr: faqDraftA.trim(),
        published: true,
      });
      setWarRoom((prev) => (prev ? { ...prev, keywords: res.keywords } : prev));
      setFaqsCount((c) => c + 1);
      setFaqDraftKw(null);
      onNotify(isFr ? 'FAQ créée et publiée sur le site.' : 'FAQ created and published.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur création FAQ', 'error');
    } finally {
      setConvertingKwId(null);
    }
  };

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compUrl.trim()) return;
    setAddingComp(true);
    try {
      const res = await api.addWarRoomCompetitor(compUrl.trim(), compName.trim(), compCountry);
      setWarRoom((prev) => (prev ? { ...prev, competitors: res.competitors } : prev));
      setCompUrl('');
      setCompName('');
      onNotify(
        isFr ? `Concurrent analysé · ${res.competitor.domain}` : `Competitor analyzed · ${res.competitor.domain}`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Impossible d’analyser ce domaine.', 'error');
    } finally {
      setAddingComp(false);
    }
  };

  const handleDeleteCompetitor = async (id: string) => {
    setDeletingCompId(id);
    try {
      const res = await api.deleteWarRoomCompetitor(id);
      setWarRoom((prev) => (prev ? { ...prev, competitors: res.competitors } : prev));
      onNotify(isFr ? 'Concurrent retiré.' : 'Competitor removed.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur suppression', 'error');
    } finally {
      setDeletingCompId(null);
    }
  };

  const handleAnalyzeVisitor = async (id: string) => {
    setAnalyzingVisitorId(id);
    try {
      const res = await api.analyzeWarRoomVisitor(id);
      if (res.ok && res.summary) {
        setWarRoom((prev) =>
          prev
            ? {
                ...prev,
                visitorSessions: prev.visitorSessions.map((v) =>
                  v.id === id ? { ...v, aiSummary: res.summary } : v
                ),
              }
            : prev
        );
        onNotify(isFr ? 'Analyse comportementale IA générée.' : 'AI behavioral analysis generated.', 'success');
      } else {
        onNotify(res.error || (isFr ? 'Analyse IA indisponible.' : 'AI analysis unavailable.'), 'warning');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur analyse IA', 'error');
    } finally {
      setAnalyzingVisitorId(null);
    }
  };

  const handleDecisionAction = (d: PlatformWarRoomDecision) => {
    switch (d.actionType) {
      case 'config_ga4':
      case 'config_gsc':
        onNavigateConfig('analytics');
        break;
      case 'config_seo':
        onNavigateConfig('seo');
        break;
      case 'open_faqs':
        onNavigateConfig('faqs');
        break;
      case 'open_keywords':
        setActiveTab('keywords');
        break;
      case 'run_pagespeed':
        setActiveTab('cockpit');
        handleRunPageSpeed();
        break;
      case 'run_images':
        handleRunImageAudit();
        break;
      case 'ping_indexnow':
        handlePingIndexNow();
        break;
      default:
        break;
    }
  };

  // Derived data
  const lastAudit = warRoom?.lastAudit;
  const psiMobile = warRoom?.lastPageSpeedMobile;
  const psiDesktop = warRoom?.lastPageSpeedDesktop;
  const activePsi = psiStrategy === 'mobile' ? psiMobile : psiDesktop;
  const latestGa4 = warRoom?.ga4Snapshots?.[0] || null;

  const filteredKeywords = useMemo(() => {
    const all = warRoom?.keywords || [];
    return all.filter((k) => {
      if (kwStatusFilter !== 'all' && k.status !== kwStatusFilter) return false;
      if (kwFilterText.trim()) {
        const q = kwFilterText.trim().toLowerCase();
        return k.keyword.toLowerCase().includes(q) || k.countryCode.toLowerCase().includes(q);
      }
      return true;
    });
  }, [warRoom?.keywords, kwStatusFilter, kwFilterText]);

  const filteredVisitors = useMemo(() => {
    const all = warRoom?.visitorSessions || [];
    const cutoff = Date.now() - visitorDays * 24 * 60 * 60 * 1000;
    return all
      .filter((v) => {
        if (!includeAdmin && v.isAdmin) return false;
        const ts = new Date(v.lastSeenAt).getTime();
        if (!Number.isNaN(ts) && ts < cutoff) return false;
        if (visitorSearch.trim()) {
          const q = visitorSearch.trim().toLowerCase();
          return (
            v.ipMasked.toLowerCase().includes(q) ||
            v.countryCode.toLowerCase().includes(q) ||
            v.browser.toLowerCase().includes(q) ||
            (v.detectedIntent || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime());
  }, [warRoom?.visitorSessions, visitorDays, includeAdmin, visitorSearch]);

  const selectedVisitor =
    filteredVisitors.find((v) => v.id === selectedVisitorId) || filteredVisitors[0] || null;

  const canonicalDisplay = seoConfig?.canonicalUrl || appUrl || '—';

  if (loading && !warRoom) {
    return (
      <div className="space-y-4">
        <div className="h-52 rounded-2xl bg-slate-900/90 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
          <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top context strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-950 dark:bg-teal-500/20 text-teal-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {isFr ? 'Back-Office Administrateur · SEO Souverain de la plateforme' : 'Admin Back-Office · Platform Self-SEO'}
            </p>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-950 dark:text-white truncate">
              {isFr
                ? 'Genuis SEO War Room · Audit Réel, Mots-Clés, Concurrence & Croisement GA4'
                : 'Genuis SEO War Room · Real Audit, Keywords, Competitors & GA4'}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateConfig('seo')}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            {isFr ? 'Configuration SEO' : 'SEO Settings'}
          </button>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <span>sitemap.xml</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => loadWarRoom()} className="underline text-xs font-semibold">
            {isFr ? 'Réessayer' : 'Retry'}
          </button>
        </div>
      )}

      {/* Sovereign Dark Header Banner */}
      <section className="rounded-2xl bg-[#07111F] text-white border border-slate-800/90 p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-teal-400">
              <Sparkles className="w-4 h-4 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                {isFr
                  ? 'Genuis SEO War Room — Souveraineté, Audit Réel & Croisement GA4'
                  : 'Genuis SEO War Room — Sovereignty, Live Audit & GA4'}
              </h2>
            </div>
            <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-slate-300 font-mono">{canonicalDisplay}</span>
              <span aria-hidden="true">·</span>
              <span>{faqsCount} {isFr ? 'FAQ actives' : 'active FAQs'}</span>
              <span aria-hidden="true">·</span>
              <span>
                {seoConfig?.settingsLocked
                  ? isFr ? 'Réglages SEO verrouillés contre toute réinitialisation' : 'SEO settings locked against resets'
                  : isFr ? 'Verrouillage SEO désactivé' : 'SEO lock disabled'}
              </span>
              {lastAudit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{isFr ? `Dernier audit : ${formatDateTime(lastAudit.auditedAt, lang)}` : `Last audit: ${formatDateTime(lastAudit.auditedAt, lang)}`}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={togglingAutopilot}
              onClick={handleToggleAutopilot}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                seoConfig?.autopilotMinorEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${seoConfig?.autopilotMinorEnabled ? 'bg-emerald-400' : 'bg-slate-500'}`} />
              <span>{isFr ? 'Auto-pilote écarts mineurs' : 'Minor drift autopilot'}</span>
            </button>
            <button
              type="button"
              disabled={runningImages}
              onClick={handleRunImageAudit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold transition-colors disabled:opacity-60"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{runningImages ? (isFr ? 'Analyse...' : 'Scanning...') : isFr ? 'Images & LCP' : 'Images & LCP'}</span>
            </button>
            <button
              type="button"
              disabled={runningIndexNow}
              onClick={handlePingIndexNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-100 text-xs font-semibold transition-colors disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5 text-teal-400" />
              <span>{runningIndexNow ? (isFr ? 'Ping...' : 'Pinging...') : 'Ping IndexNow'}</span>
            </button>
            <button
              type="button"
              disabled={runningAudit}
              onClick={handleRunFullAudit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningAudit ? 'animate-spin' : ''}`} />
              <span>{runningAudit ? (isFr ? 'Audit en cours...' : 'Auditing...') : isFr ? 'Lancer audit complet' : 'Run full audit'}</span>
            </button>
          </div>
        </div>

        {/* 8 Real KPI Cards (strictly honest — never fake!) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            {
              label: isFr ? 'Score Global' : 'Global Score',
              value: lastAudit ? `${lastAudit.seoScore}/100` : '—',
              tone: getScoreTone(lastAudit?.seoScore),
            },
            {
              label: isFr ? 'Technique' : 'Technical',
              value: lastAudit ? `${lastAudit.technicalScore}/100` : '—',
              tone: lastAudit ? 'text-white' : 'text-slate-400',
            },
            {
              label: isFr ? 'Vitesse' : 'Speed',
              value: lastAudit ? `${lastAudit.speedScore}/100` : '—',
              tone: getScoreTone(lastAudit?.speedScore),
            },
            {
              label: isFr ? 'Indexabilité' : 'Indexability',
              value: lastAudit ? `${lastAudit.indexabilityScore}/100` : '—',
              tone: lastAudit ? 'text-white' : 'text-slate-400',
            },
            {
              label: 'LCP mobile (PSI)',
              value: (psiMobile?.fieldCrux?.lcpMs ?? psiMobile?.labMetrics?.lcpMs) != null ? `${Math.round((psiMobile?.fieldCrux?.lcpMs ?? psiMobile?.labMetrics?.lcpMs) as number)} ms` : '—',
              tone: getMetricToneMs(psiMobile?.fieldCrux?.lcpMs ?? psiMobile?.labMetrics?.lcpMs, 2500, 4000),
            },
            {
              label: 'INP mobile (PSI)',
              value: (psiMobile?.fieldCrux?.inpMs ?? psiMobile?.labMetrics?.inpMs) != null ? `${Math.round((psiMobile?.fieldCrux?.inpMs ?? psiMobile?.labMetrics?.inpMs) as number)} ms` : '—',
              tone: getMetricToneMs(psiMobile?.fieldCrux?.inpMs ?? psiMobile?.labMetrics?.inpMs, 200, 500),
            },
            {
              label: 'CLS mobile (PSI)',
              value: (psiMobile?.fieldCrux?.cls ?? psiMobile?.labMetrics?.cls) != null ? ((psiMobile?.fieldCrux?.cls ?? psiMobile?.labMetrics?.cls) as number).toFixed(3) : '—',
              tone:
                (psiMobile?.fieldCrux?.cls ?? psiMobile?.labMetrics?.cls) == null
                  ? 'text-slate-400'
                  : ((psiMobile?.fieldCrux?.cls ?? psiMobile?.labMetrics?.cls) as number) <= 0.1
                    ? 'text-emerald-400'
                    : ((psiMobile?.fieldCrux?.cls ?? psiMobile?.labMetrics?.cls) as number) <= 0.25
                      ? 'text-amber-400'
                      : 'text-rose-400',
            },
            {
              label: isFr ? 'Vitesse serveur' : 'Server response',
              value: lastAudit ? `${lastAudit.ttfbMs} ms` : '—',
              tone: getMetricToneMs(lastAudit?.ttfbMs, 800, 1800),
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl bg-slate-900/80 border border-slate-800 px-3.5 py-3 flex flex-col justify-between gap-1"
            >
              <span className="text-[11px] font-medium text-slate-400 truncate">{kpi.label}</span>
              <span className={`text-lg font-bold tracking-tight tabular-nums ${kpi.tone}`}>{kpi.value}</span>
            </div>
          ))}
        </div>

        {/* Sub-checks quick status strip from real audit */}
        {lastAudit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {lastAudit.checks.slice(0, 8).map((chk) => (
              <div
                key={chk.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-900/60 border border-slate-800/80 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-100 truncate">{chk.label}</p>
                  <p className="text-[11px] text-slate-400 truncate">{chk.observedValue}</p>
                </div>
                {chk.status === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : chk.status === 'warn' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Clean 4 Sub-Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-1.5">
        {(
          [
            { id: 'cockpit', label: isFr ? 'Cockpit & Décisions' : 'Cockpit & Decisions', icon: Gauge },
            { id: 'keywords', label: isFr ? 'Mots-Clés & Concurrence' : 'Keywords & Competitors', icon: Search },
            { id: 'visitors', label: isFr ? 'Visiteurs & Parcours' : 'Visitors & Journeys', icon: Users },
            { id: 'indexation', label: isFr ? 'Indexation & Robots' : 'Indexation & Robots', icon: Bot },
          ] as Array<{ id: WarRoomTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                active
                  ? 'bg-slate-950 dark:bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: COCKPIT & DÉCISIONS */}
      {activeTab === 'cockpit' && (
        <div className="space-y-6">
          {/* Official Google PageSpeed Insights v5 Tester */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>{isFr ? 'Vérificateur Google PageSpeed Insights (API officielle v5)' : 'Google PageSpeed Insights Verifier (Official v5)'}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isFr
                    ? 'Mesurez en direct vos 4 scores Google Lighthouse (Mobile & Desktop) ainsi que vos Core Web Vitals réels.'
                    : 'Measure your live Google Lighthouse scores (Mobile & Desktop) and real Core Web Vitals.'}
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
                {(['mobile', 'desktop'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPsiStrategy(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      psiStrategy === st
                        ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {st === 'mobile' ? 'Mobile' : 'Desktop'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={psiUrl}
                onChange={(e) => setPsiUrl(e.target.value)}
                placeholder="https://votre-domaine.com"
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
              <button
                type="button"
                disabled={runningPsi}
                onClick={handleRunPageSpeed}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${runningPsi ? 'animate-spin' : ''}`} />
                <span>{runningPsi ? (isFr ? 'Mesure Google...' : 'Measuring...') : isFr ? 'Tester Google PageSpeed' : 'Run PageSpeed'}</span>
              </button>
            </div>

            {activePsi && (
              <div className="pt-2 space-y-3">
                {activePsi.source !== 'google_psi_official' ? (
                  <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-4 py-3">
                    {activePsi.notice || (isFr ? 'Service Google PageSpeed temporairement indisponible.' : 'PageSpeed temporarily unavailable.')}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Performance', val: activePsi.scores.performance },
                      { label: isFr ? 'Accessibilité' : 'Accessibility', val: activePsi.scores.accessibility },
                      { label: isFr ? 'Bonnes pratiques' : 'Best Practices', val: activePsi.scores.bestPractices },
                      { label: 'SEO', val: activePsi.scores.seo },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-3.5 text-center"
                      >
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{s.label}</p>
                        <p className={`text-2xl font-extrabold tabular-nums mt-1 ${getScoreToneLight(s.val)}`}>
                          {s.val ?? '—'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Two-column: GA4 Comparator + Automatic Strategic Decisions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* GA4 <-> Genuis Comparator */}
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span>{isFr ? 'Comparateur Google Analytics ↔ Genuis' : 'Google Analytics ↔ Genuis Comparator'}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {seoConfig?.ga4MeasurementId
                      ? `ID GA4 actif : ${seoConfig.ga4MeasurementId}`
                      : isFr ? 'ID GA4 non renseigné — configurez-le dans Configuration.' : 'GA4 ID not configured yet.'}
                  </p>
                </div>
                {connectors?.ga4?.connected && (
                  <button
                    type="button"
                    disabled={syncingGa4OAuth}
                    onClick={handleOAuthGa4Sync}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold shrink-0 disabled:opacity-60"
                  >
                    {syncingGa4OAuth ? '...' : 'Sync OAuth'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isFr ? `Sessions Genuis (${telemetry?.days || visitorDays}j)` : `Genuis sessions (${telemetry?.days || visitorDays}d)`}
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums text-teal-600 dark:text-teal-400 mt-0.5">
                    {telemetry?.uniqueVisitors ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {telemetry?.impressions ?? 0} {isFr ? 'vues' : 'views'} · {formatDuration(telemetry?.avgDurationSec ?? 0)} {isFr ? 'moy.' : 'avg.'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isFr ? 'Dernier relevé GA4' : 'Latest GA4 snapshot'}
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {latestGa4 ? latestGa4.sessions : '—'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {latestGa4
                      ? `${latestGa4.pageviews} vues · ${latestGa4.source === 'ga4_oauth_official' ? 'API GA4' : isFr ? 'Import' : 'Import'}`
                      : isFr ? 'Aucun relevé importé' : 'No snapshot imported'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleManualGa4Import} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {isFr ? 'Importer un relevé réel Google Analytics' : 'Import real Google Analytics snapshot'}
                  </span>
                  <select
                    value={ga4Period}
                    onChange={(e) => setGa4Period(Number(e.target.value))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <option value={7}>{isFr ? '7 jours' : '7 days'}</option>
                    <option value={30}>{isFr ? '30 jours' : '30 days'}</option>
                    <option value={90}>{isFr ? '90 jours' : '90 days'}</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    required
                    value={ga4Sessions}
                    onChange={(e) => setGa4Sessions(e.target.value)}
                    placeholder="Sessions"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={ga4Users}
                    onChange={(e) => setGa4Users(e.target.value)}
                    placeholder={isFr ? 'Utilisateurs' : 'Users'}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={ga4Pageviews}
                    onChange={(e) => setGa4Pageviews(e.target.value)}
                    placeholder={isFr ? 'Pages vues' : 'Pageviews'}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={ga4Conversions}
                    onChange={(e) => setGa4Conversions(e.target.value)}
                    placeholder="Conversions"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={ga4Bounce}
                    onChange={(e) => setGa4Bounce(e.target.value)}
                    placeholder={isFr ? 'Rebond %' : 'Bounce %'}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={submittingGa4}
                    className="px-3 py-2 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 hover:opacity-90 text-xs font-semibold transition-opacity disabled:opacity-50"
                  >
                    {submittingGa4 ? '...' : isFr ? 'Croiser GA4' : 'Compare'}
                  </button>
                </div>
              </form>
            </section>

            {/* Automatic Strategic Decisions */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>
                    {isFr
                      ? `Décisions Stratégiques Automatiques (${decisions.length})`
                      : `Automatic Strategic Decisions (${decisions.length})`}
                  </span>
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isFr ? 'Générées en direct depuis GA4 + Genuis + Vitals' : 'Live from GA4 + Genuis + Vitals'}
                </span>
              </div>

              {decisions.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 p-6 text-center text-sm text-emerald-800 dark:text-emerald-200">
                  {isFr
                    ? 'Aucune alerte critique détectée. Lancez un audit complet ou PageSpeed pour actualiser les recommandations Google.'
                    : 'No critical alert detected. Run a full audit or PageSpeed check to refresh recommendations.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {decisions.map((d) => {
                    const priColor =
                      d.priority === 'high'
                        ? 'text-rose-600 dark:text-rose-400'
                        : d.priority === 'medium'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400';
                    return (
                      <div
                        key={d.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide">
                            <span className={priColor}>[{d.priority}]</span>
                            <span className="text-slate-400 font-mono">{d.guidelineCode}</span>
                          </div>
                          <p className="text-sm font-bold text-slate-950 dark:text-white">{d.title}</p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{d.detail}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDecisionAction(d)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950 dark:bg-teal-600 hover:opacity-90 text-white text-xs font-semibold shrink-0 transition-opacity"
                        >
                          <span>{d.actionLabel}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: MOTS-CLÉS & CONCURRENCE */}
      {activeTab === 'keywords' && (
        <div className="space-y-6">
          {/* Keyword Discovery Radar */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <Search className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>
                    {isFr
                      ? `Radar de Mots-Clés Réels (${warRoom?.keywords?.length || 0})`
                      : `Real Keyword Radar (${warRoom?.keywords?.length || 0})`}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isFr
                    ? 'Google Suggest en direct, import officiel Search Console et import CSV — aucune estimation inventée.'
                    : 'Live Google Suggest, official Search Console sync and CSV import — zero invented estimates.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncingGsc}
                  onClick={handleSyncGsc}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{syncingGsc ? 'Sync...' : 'Google Search Console'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCsvModal((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Importer CSV' : 'Import CSV'}</span>
                </button>
              </div>
            </div>

            {showCsvModal && (
              <form
                onSubmit={handleImportCsv}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 space-y-3"
              >
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isFr
                    ? 'Collez un export CSV Google Search Console (colonnes : mot-clé, clics, impressions, ctr, position).'
                    : 'Paste a Google Search Console CSV export (keyword, clicks, impressions, ctr, position).'}
                </p>
                <textarea
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="audit seo gratuit, 12, 340, 3.5%, 8.2"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCsvModal(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                  >
                    {isFr ? 'Annuler' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={importingCsv}
                    className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {importingCsv ? '...' : isFr ? 'Importer' : 'Import'}
                  </button>
                </div>
              </form>
            )}

            <form onSubmit={handleDiscoverKeywords} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <select
                value={kwCountry}
                onChange={(e) => setKwCountry(e.target.value)}
                className="sm:col-span-3 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
              <select
                value={kwChannel}
                onChange={(e) => setKwChannel(e.target.value as PlatformWarRoomKeyword['channel'])}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white"
              >
                <option value="google">Google</option>
                <option value="youtube">YouTube</option>
                <option value="local">Local</option>
                <option value="ai_search">IA Search</option>
              </select>
              <input
                type="text"
                value={kwSeed}
                onChange={(e) => setKwSeed(e.target.value)}
                placeholder={isFr ? 'Graine (ex : audit seo wordpress)' : 'Seed (e.g. wordpress seo audit)'}
                className="sm:col-span-5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={discoveringKw}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{discoveringKw ? '...' : isFr ? 'Découvrir' : 'Discover'}</span>
              </button>
            </form>

            {/* Filter strip */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="search"
                value={kwFilterText}
                onChange={(e) => setKwFilterText(e.target.value)}
                placeholder={isFr ? 'Filtrer mots-clés...' : 'Filter keywords...'}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
              />
              {(
                [
                  { id: 'new', label: isFr ? 'À traiter' : 'To process' },
                  { id: 'meta_applied', label: 'Meta SEO' },
                  { id: 'faq_created', label: 'FAQ' },
                  { id: 'archived', label: isFr ? 'Archivés' : 'Archived' },
                  { id: 'all', label: isFr ? 'Tous' : 'All' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setKwStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    kwStatusFilter === f.id
                      ? 'bg-slate-900 dark:bg-teal-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredKeywords.length === 0 ? (
              <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-8">
                {isFr
                  ? 'Aucun mot-clé dans cette vue. Lancez une découverte Google Suggest ou synchronisez Search Console.'
                  : 'No keywords in this view. Run Google Suggest discovery or sync Search Console.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-3 font-semibold">{isFr ? 'Mot-clé' : 'Keyword'}</th>
                      <th className="py-2.5 px-3 font-semibold">{isFr ? 'Pays · Canal' : 'Country · Channel'}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{isFr ? 'Impr. GSC' : 'GSC Impr.'}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{isFr ? 'Clics' : 'Clicks'}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{isFr ? 'Pos.' : 'Pos.'}</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">{isFr ? 'Actions' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredKeywords.map((kw) => (
                      <tr key={kw.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{kw.keyword}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {kw.source === 'gsc_official'
                              ? 'Search Console (officiel)'
                              : kw.source === 'csv_import'
                                ? 'Import CSV'
                                : 'Google Suggest (en direct)'}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 font-mono">
                          {kw.countryCode} · {kw.channel}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {kw.impressions ?? '—'}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {kw.clicks ?? '—'}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {kw.position != null ? kw.position.toFixed(1) : '—'}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openConvertKwToFaq(kw)}
                            className="px-2.5 py-1 rounded-lg bg-slate-950 dark:bg-teal-600 text-white font-semibold hover:opacity-90"
                          >
                            {isFr ? 'Créer FAQ' : 'To FAQ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateKwStatus(kw.id, 'meta_applied')}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                          >
                            Meta
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateKwStatus(kw.id, 'archived')}
                            className="px-2 py-1 rounded-lg text-slate-400 hover:text-rose-500"
                          >
                            {isFr ? 'Ignorer' : 'Ignore'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* SSRF-Safe Live Competitor Watch */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>
                  {isFr
                    ? `Veille Concurrentielle en Direct (${warRoom?.competitors?.length || 0})`
                    : `Live Competitor Watch (${warRoom?.competitors?.length || 0})`}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isFr
                  ? 'Surveille en direct les titres, sous-titres, données structurées, rapidité de réponse serveur et chevauchement de mots-clés.'
                  : 'Inspects live titles, headings, structured data, server response speed, and keyword overlap.'}
              </p>
            </div>

            <form onSubmit={handleAddCompetitor} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="url"
                required
                value={compUrl}
                onChange={(e) => setCompUrl(e.target.value)}
                placeholder="https://concurrent.com"
                className="sm:col-span-5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                placeholder={isFr ? 'Nom du concurrent' : 'Competitor name'}
                className="sm:col-span-3 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
              <select
                value={compCountry}
                onChange={(e) => setCompCountry(e.target.value)}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={addingComp}
                className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-slate-950 dark:bg-teal-600 hover:opacity-90 text-white text-xs sm:text-sm font-semibold transition-opacity disabled:opacity-60"
              >
                {addingComp ? '...' : isFr ? '+ Surveiller' : '+ Track'}
              </button>
            </form>

            {(!warRoom?.competitors || warRoom.competitors.length === 0) ? (
              <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-6">
                {isFr
                  ? 'Aucun concurrent ajouté pour le moment. Ajoutez un domaine public HTTPS pour lancer l’analyse réelle.'
                  : 'No competitors added yet. Add a public HTTPS domain to run live analysis.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-3 font-semibold">{isFr ? 'Concurrent' : 'Competitor'}</th>
                      <th className="py-2.5 px-3 font-semibold">{isFr ? 'Statut · Réponse' : 'Status · Speed'}</th>
                      <th className="py-2.5 px-3 font-semibold">Title / H1</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{isFr ? 'Mots' : 'Words'}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Schema</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{isFr ? 'Recoupement' : 'Overlap'}</th>
                      <th className="py-2.5 pl-3 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {warRoom.competitors.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{c.name || c.domain}</p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{c.domain} · {c.countryCode}</p>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {c.httpStatus ?? 'ERR'} · {c.ttfbMs != null ? `${c.ttfbMs} ms` : '—'}
                        </td>
                        <td className="py-3 px-3 max-w-xs">
                          <p className="truncate font-medium text-slate-800 dark:text-slate-200">{c.titleText || c.error || '—'}</p>
                          {c.h1Text && <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">H1 : {c.h1Text}</p>}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">{c.wordCount}</td>
                        <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                          {c.hasSchemaJsonLd ? (isFr ? 'Oui' : 'Yes') : (isFr ? 'Non' : 'No')}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold tabular-nums text-teal-600 dark:text-teal-400">
                          {c.keywordOverlapPct}%
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            disabled={deletingCompId === c.id}
                            onClick={() => handleDeleteCompetitor(c.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            aria-label="Supprimer"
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
          </section>

          {/* Inline FAQ draft modal */}
          {faqDraftKw && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
              <form
                onSubmit={handleConfirmKwToFaq}
                className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xl"
              >
                <div className="flex items-center gap-2 text-slate-950 dark:text-white">
                  <MessageSquareQuote className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                  <h4 className="font-bold text-base">
                    {isFr ? 'Publier ce mot-clé en FAQ SEO' : 'Publish keyword as SEO FAQ'}
                  </h4>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isFr ? 'Question (affichée publiquement + JSON-LD FAQPage)' : 'Question (public + FAQPage JSON-LD)'}
                  </label>
                  <input
                    required
                    value={faqDraftQ}
                    onChange={(e) => setFaqDraftQ(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isFr ? 'Réponse honnête et utile' : 'Helpful honest answer'}
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={faqDraftA}
                    onChange={(e) => setFaqDraftA(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setFaqDraftKw(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {isFr ? 'Annuler' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={convertingKwId === faqDraftKw.id}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold"
                  >
                    {convertingKwId === faqDraftKw.id ? '...' : isFr ? 'Publier la FAQ' : 'Publish FAQ'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: VISITEURS & PARCOURS */}
      {activeTab === 'visitors' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <Eye className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>
                    {isFr
                      ? 'Impressions, Visiteurs (IP masquée RGPD) & Analyse Comportementale'
                      : 'Impressions, Visitors (GDPR Masked IP) & Behavioral Analysis'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isFr
                    ? 'Télémétrie first-party 100% réelle sur fenêtre glissante 7j/30j/90j sans cookies tiers.'
                    : '100% real first-party telemetry on rolling 7d/30d/90d window with no third-party cookies.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setVisitorDays(d)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      visitorDays === d
                        ? 'bg-slate-950 dark:bg-teal-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {d}{isFr ? 'j' : 'd'}
                  </button>
                ))}
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAdmin}
                    onChange={(e) => setIncludeAdmin(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>{isFr ? 'Inclure sessions Admin' : 'Include Admin sessions'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => loadWarRoom({ silent: true })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Actualiser' : 'Refresh'}</span>
                </button>
              </div>
            </div>

            {/* 6 Real Telemetry KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Impressions', value: telemetry?.impressions ?? 0, tone: 'text-slate-950 dark:text-white' },
                { label: isFr ? 'Visiteurs uniques' : 'Unique visitors', value: telemetry?.uniqueVisitors ?? 0, tone: 'text-teal-600 dark:text-teal-400' },
                { label: isFr ? 'Nouveaux' : 'New', value: telemetry?.newVisitors ?? 0, tone: 'text-emerald-600 dark:text-emerald-400' },
                { label: isFr ? 'Revenus' : 'Returning', value: telemetry?.returningVisitors ?? 0, tone: 'text-amber-600 dark:text-amber-400' },
                { label: isFr ? 'Temps moyen' : 'Avg. time', value: formatDuration(telemetry?.avgDurationSec ?? 0), tone: 'text-slate-950 dark:text-white' },
                { label: isFr ? 'Pays actifs' : 'Active countries', value: telemetry?.topCountries?.length ?? 0, tone: 'text-indigo-600 dark:text-indigo-400' },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5"
                >
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{k.label}</p>
                  <p className={`text-xl font-extrabold tabular-nums mt-1 ${k.tone}`}>{k.value}</p>
                </div>
              ))}
            </div>

            {/* Sub-tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {[
                  { id: 'sessions' as const, label: `${isFr ? 'Sessions & IP masquée' : 'Sessions & Masked IP'} (${filteredVisitors.length})` },
                  { id: 'pages' as const, label: `${isFr ? 'Temps par page' : 'Time per page'} (${telemetry?.topPages?.length || 0})` },
                  { id: 'actions' as const, label: `${isFr ? 'Actions tracées' : 'Tracked actions'} (${telemetry?.topActions?.length || 0})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setVisitorSubTab(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      visitorSubTab === t.id
                        ? 'bg-slate-950 dark:bg-teal-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {visitorSubTab === 'sessions' && (
                <input
                  type="search"
                  value={visitorSearch}
                  onChange={(e) => setVisitorSearch(e.target.value)}
                  placeholder={isFr ? 'Filtrer IP, pays, navigateur...' : 'Filter IP, country, browser...'}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                />
              )}
            </div>

            {visitorSubTab === 'sessions' && (
              filteredVisitors.length === 0 ? (
                <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-10">
                  {isFr
                    ? 'Aucune session visiteur réelle enregistrée sur cette période. Les visites de la page d’accueil apparaîtront ici automatiquement.'
                    : 'No real visitor sessions recorded in this period yet. Landing page visits will appear here automatically.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 space-y-2 max-h-[520px] overflow-y-auto pr-1">
                    {filteredVisitors.map((v) => {
                      const active = selectedVisitor?.id === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVisitorId(v.id)}
                          className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                            active
                              ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">{v.ipMasked}</span>
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {v.isReturning ? (isFr ? 'Revenu' : 'Returning') : (isFr ? 'Nouveau' : 'New')}
                              {v.isAdmin ? ' · Admin' : ''}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {v.countryCode} · {v.deviceType} · {v.browser} · {formatDuration(v.totalDurationSec)}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 truncate">
                            {v.pageviewsCount} imp. · {v.actionsCount} act. · {v.maxScrollPct}% scroll
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {selectedVisitor && (
                    <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="font-mono text-sm font-bold text-slate-950 dark:text-white">
                            {selectedVisitor.ipMasked}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {selectedVisitor.countryCode} · {selectedVisitor.deviceType} · {selectedVisitor.os} · {selectedVisitor.browser}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {isFr ? '1re visite' : 'First seen'}: {formatDateTime(selectedVisitor.firstSeenAt, lang)} · {isFr ? 'Source' : 'Source'}: {selectedVisitor.referrerHost || 'direct'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={analyzingVisitorId === selectedVisitor.id || !geminiConfigured}
                          onClick={() => handleAnalyzeVisitor(selectedVisitor.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-50"
                          title={!geminiConfigured ? 'GEMINI_API_KEY requise' : undefined}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>
                            {analyzingVisitorId === selectedVisitor.id
                              ? (isFr ? 'Analyse...' : 'Analyzing...')
                              : isFr ? 'Analyse IA Gemini' : 'Gemini AI Analysis'}
                          </span>
                        </button>
                      </div>

                      {selectedVisitor.aiSummary && (
                        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed whitespace-pre-line">
                          {selectedVisitor.aiSummary}
                        </div>
                      )}

                      <div className="grid grid-cols-4 gap-2">
                        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 text-center">
                          <p className="text-[10px] text-slate-500">{isFr ? 'Durée' : 'Duration'}</p>
                          <p className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{formatDuration(selectedVisitor.totalDurationSec)}</p>
                        </div>
                        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 text-center">
                          <p className="text-[10px] text-slate-500">{isFr ? 'Vues' : 'Views'}</p>
                          <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{selectedVisitor.pageviewsCount}</p>
                        </div>
                        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 text-center">
                          <p className="text-[10px] text-slate-500">Actions</p>
                          <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{selectedVisitor.actionsCount}</p>
                        </div>
                        <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 text-center">
                          <p className="text-[10px] text-slate-500">Scroll max</p>
                          <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{selectedVisitor.maxScrollPct}%</p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {isFr ? `Pages parcourues (${selectedVisitor.pages.length})` : `Pages viewed (${selectedVisitor.pages.length})`}
                        </p>
                        <div className="space-y-1">
                          {selectedVisitor.pages.map((p) => (
                            <div
                              key={p.path}
                              className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
                            >
                              <span className="font-mono truncate text-slate-800 dark:text-slate-200">{p.path}</span>
                              <span className="tabular-nums text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                                {p.views} vues · {formatDuration(p.durationSec)} · {p.maxScrollPct}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            {visitorSubTab === 'pages' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Page</th>
                      <th className="py-2 px-3 font-semibold text-right">Impressions</th>
                      <th className="py-2 px-3 font-semibold text-right">{isFr ? 'Temps cumulé' : 'Total time'}</th>
                      <th className="py-2 pl-3 font-semibold text-right">Scroll max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {(telemetry?.topPages || []).map((p) => (
                      <tr key={p.path}>
                        <td className="py-2.5 pr-3 font-mono text-slate-800 dark:text-slate-200">{p.path}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{p.views}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">{formatDuration(p.durationSec)}</td>
                        <td className="py-2.5 pl-3 text-right tabular-nums">{p.maxScrollPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {visitorSubTab === 'actions' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">{isFr ? 'Type' : 'Kind'}</th>
                      <th className="py-2 px-3 font-semibold">{isFr ? 'Action' : 'Action'}</th>
                      <th className="py-2 pl-3 font-semibold text-right">{isFr ? 'Occurrences' : 'Count'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {(telemetry?.topActions || []).map((a) => (
                      <tr key={`${a.kind}-${a.label}`}>
                        <td className="py-2.5 pr-3 font-mono text-slate-500">{a.kind}</td>
                        <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200">{a.label}</td>
                        <td className="py-2.5 pl-3 text-right tabular-nums font-semibold">{a.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: INDEXATION & ROBOTS */}
      {activeTab === 'indexation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Google Search Central Checklist */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>{isFr ? 'Conformité Google Search Central' : 'Google Search Central Compliance'}</span>
              </h3>
              <button
                type="button"
                onClick={handleRunFullAudit}
                disabled={runningAudit}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                {runningAudit ? '...' : isFr ? 'Relancer le contrôle' : 'Re-run check'}
              </button>
            </div>

            {!lastAudit ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                {isFr
                  ? 'Cliquez sur « Lancer audit complet » pour inspecter votre site en direct selon les exigences officielles de Google.'
                  : 'Click "Run full audit" to inspect your live site against official Google requirements.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {lastAudit.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {chk.status === 'pass' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : chk.status === 'warn' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                        <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">{chk.label}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">{chk.guidelineCode}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 pl-6">{chk.observedValue}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{chk.recommendation}</span>
                      {chk.officialUrl && (
                        <a
                          href={chk.officialUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline shrink-0"
                        >
                          <span>Doc Google</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Real Bot Crawl Log + IndexNow */}
          <section className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>IndexNow &amp; Sitemap</span>
                </h3>
                <button
                  type="button"
                  disabled={runningIndexNow}
                  onClick={handlePingIndexNow}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 dark:bg-teal-600 text-white text-xs font-semibold"
                >
                  {runningIndexNow ? '...' : 'Ping'}
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {warRoom?.lastIndexNowPingAt
                  ? `${isFr ? 'Dernier ping' : 'Last ping'} : ${formatDateTime(warRoom.lastIndexNowPingAt, lang)} · ${warRoom.lastIndexNowStatus || ''}`
                  : isFr ? 'Aucun ping IndexNow effectué pour le moment.' : 'No IndexNow ping sent yet.'}
              </p>
              <div className="flex flex-wrap gap-3 text-xs font-semibold">
                <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1">
                  /robots.txt <ExternalLink className="w-3 h-3" />
                </a>
                <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1">
                  /sitemap.xml <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>
                  {isFr
                    ? `Passages réels de robots (${warRoom?.botCrawls?.length || 0})`
                    : `Real bot crawls (${warRoom?.botCrawls?.length || 0})`}
                </span>
              </h3>
              {(!warRoom?.botCrawls || warRoom.botCrawls.length === 0) ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                  {isFr
                    ? 'Aucun passage de robot (Googlebot, Bingbot, GPTBot...) enregistré sur les 7 derniers jours.'
                    : 'No bot crawl (Googlebot, Bingbot, GPTBot...) recorded in the last 7 days.'}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
                  {warRoom.botCrawls.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">{b.botFamily}</p>
                        <p className="font-mono text-[11px] text-slate-500 truncate">{b.path}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-emerald-600 dark:text-emerald-400">{b.statusCode}</p>
                        <p className="text-[10px] text-slate-400">{formatDateTime(b.observedAt, lang)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
