import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Gauge,
  Globe,
  MapPin,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type {
  AuditReport,
  BotHitRecord,
  DailyRollup,
  GeniisEmbedContext,
  GeniisEmbedTab,
  InfrastructureMetrics,
  Lang,
  SiteRecord,
  TrackingEventBuffer,
  WhatsAdsContextPrefill,
} from '../../../shared/types';
import { getCountriesGroupedByContinent } from '../../../shared/worldData';
import type { ViewId } from '../../lib/i18n';
import { getDict } from '../../lib/i18n';
import { LiveActivityPanel } from '../LiveActivityPanel';
import { isSiteTrackingAuthorized } from '../SiteActivationModal';
import { DateRangeSelector, getDefaultPeriod, type SelectedPeriod } from '../DateRangeSelector';
import { CleanKpiTile, RadialScoreGauge } from '../ui/DashboardPrimitives';
import { useLocale } from '../../lib/locale';

interface OverviewViewProps {
  lang: Lang;
  isAdmin?: boolean;
  sites: SiteRecord[];
  activeSite?: SiteRecord;
  rollups: DailyRollup[];
  eventsBuffer?: TrackingEventBuffer[];
  botHits?: BotHitRecord[];
  latestAudit?: AuditReport;
  infra: InfrastructureMetrics;
  competitorsCount?: number;
  opportunitiesCount?: number;
  auditing: boolean;
  onSelectSite: (id: string) => void;
  onRunAudit: () => void;
  onNavigate: (view: ViewId) => void;
  onCreateSite: (payload: {
    siteName: string;
    siteUrl: string;
    assetKind: 'website' | 'local_store' | 'landing_page' | 'domain';
    countryCode: string;
    city?: string;
  }) => Promise<void>;
  onArchiveSite?: (siteId: string) => Promise<void>;
  onOpenScriptModal?: () => void;
  onOpenWhatsAds?: (context?: WhatsAdsContextPrefill) => void;
  onOpenGeniis?: (opts?: { siteId?: string; targetTab?: GeniisEmbedTab; context?: GeniisEmbedContext }) => void;
  onOpenExplorer?: () => void;
}

const PENDING_AUDIT_URL_KEY = 'gseo_pending_audit_url';

function normalizeInputUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

function deriveSiteNameFromUrl(url: string): string {
  try {
    const parsed = new URL(normalizeInputUrl(url));
    const host = parsed.hostname.replace(/^www\./i, '');
    const main = host.split('.')[0] || host;
    return main.charAt(0).toUpperCase() + main.slice(1);
  } catch {
    return url.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0] || '';
  }
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  lang,
  isAdmin = false,
  sites,
  activeSite,
  rollups,
  eventsBuffer = [],
  botHits = [],
  latestAudit,
  infra,
  competitorsCount = 0,
  opportunitiesCount = 0,
  auditing,
  onSelectSite,
  onRunAudit,
  onNavigate,
  onCreateSite,
  onArchiveSite,
  onOpenScriptModal,
  onOpenWhatsAds,
  onOpenGeniis,
  onOpenExplorer,
}) => {
  const t = getDict(lang);
  const { countryCode: detectedCountry } = useLocale();
  const [showAdd, setShowAdd] = useState(false);
  const [siteName, setSiteName] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [assetKind, setAssetKind] = useState<'website' | 'local_store' | 'landing_page'>('website');
  const [countryCode, setCountryCode] = useState(detectedCountry || 'BJ');
  const [city, setCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<SelectedPeriod>(() => getDefaultPeriod(lang));

  useEffect(() => {
    try {
      const pendingUrl = sessionStorage.getItem(PENDING_AUDIT_URL_KEY);
      if (pendingUrl && pendingUrl.trim()) {
        const normalized = normalizeInputUrl(pendingUrl);
        setSiteUrl(normalized);
        setSiteName((prev) => prev || deriveSiteNameFromUrl(normalized));
        setCountryCode(detectedCountry || 'BJ');
        setShowAdd(true);
        sessionStorage.removeItem(PENDING_AUDIT_URL_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [detectedCountry]);

  useEffect(() => {
    if (!showAdd) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setShowAdd(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAdd, saving]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const normalizedUrl = normalizeInputUrl(siteUrl);
    if (!normalizedUrl) {
      setFormErr(lang === 'fr' ? 'Veuillez saisir une URL valide.' : 'Please enter a valid URL.');
      return;
    }
    setSaving(true);
    try {
      await onCreateSite({
        siteName: siteName.trim() || deriveSiteNameFromUrl(normalizedUrl),
        siteUrl: normalizedUrl,
        assetKind,
        countryCode,
        city: city || undefined,
      });
      setSiteName('');
      setSiteUrl('');
      setCity('');
      setShowAdd(false);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Erreur création');
    } finally {
      setSaving(false);
    }
  };

  const periodScale = selectedPeriod.factor;
  const chartData = rollups.slice(-14).map((r, idx) => {
    const forecastBump = selectedPeriod.tense === 'future' ? 1 + (idx + 1) * 0.025 : 1;
    return {
      day: r.day.slice(5),
      visiteurs: Math.round(r.uniqueVisitors * (selectedPeriod.tense === 'present' ? 1 : Math.min(3.5, Math.max(0.2, periodScale))) * forecastBump),
      pages: Math.round(r.pageviews * (selectedPeriod.tense === 'present' ? 1 : Math.min(3.5, Math.max(0.2, periodScale))) * forecastBump),
    };
  });

  const priorityIssues = latestAudit?.issues.slice(0, 3) || [];

  return (
    <div className="space-y-6">
      {sites.length === 0 && (
        <section className="rounded-2xl border border-dashed border-teal-500/40 bg-teal-500/5 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Bienvenue sur Genuis SEO — Aucun site enregistré' : 'Welcome to Genuis SEO — No sites yet'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {lang === 'fr'
                ? 'Ajoutez votre premier site web ou connectez un projet WhatsAds / Geniis pour lancer un premier audit réel.'
                : 'Add your first website or connect a WhatsAds / Geniis project to launch your first real audit.'}
            </p>
          </div>
          <button
            type="button"
            data-guide="btn-add-site"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Ajouter votre premier site' : 'Add your first site'}</span>
          </button>
        </section>
      )}

      {/* Hero Anchor */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-6">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-5 min-w-0">
            <div className="shrink-0 scale-[0.82] sm:scale-100 origin-top-left -mr-4 -mb-4 sm:mr-0 sm:mb-0">
              <RadialScoreGauge value={activeSite?.seoScore || 0} size={96} strokeWidth={9} />
            </div>
            <div className="min-w-0 space-y-1 sm:space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">
                  {activeSite?.sourceProduct === 'whatsads'
                    ? t.common.syncedWhatsAds
                    : activeSite?.sourceProduct === 'geniis'
                      ? t.common.syncedGeniis
                      : lang === 'fr' ? 'Propriété directe' : 'Direct property'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeSite?.provider || 'Web'}</span>
                <span aria-hidden="true">·</span>
                <span>{activeSite?.countryCode || '—'}</span>
              </div>
              <h1 className="text-lg sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                {activeSite?.siteName || (lang === 'fr' ? 'Aucun site sélectionné' : 'No site selected')}
              </h1>
              <p className="text-[11.5px] sm:text-sm text-slate-600 dark:text-slate-400 truncate font-mono">
                {activeSite?.siteUrl || '—'}
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 sm:pt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                {isSiteTrackingAuthorized(activeSite) ? (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {activeSite?.sourceProduct === 'whatsads' || activeSite?.sourceProduct === 'geniis'
                      ? lang === 'fr'
                        ? 'Autorisé automatiquement'
                        : 'Auto-authorized'
                      : t.common.trackingActive}
                  </span>
                ) : (
                  <button
                    type="button"
                    data-guide="btn-install-script"
                    onClick={onOpenScriptModal}
                    className="font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    {lang === 'fr' ? 'Script requis · Installer →' : 'Script required · Install →'}
                  </button>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  {lang === 'fr' ? 'Potentiel' : 'Upside'} +{activeSite?.estimatedTrafficUpsidePercent || 0}%
                </span>
                {activeSite && (
                  <>
                    <span aria-hidden="true" className="hidden sm:inline">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('siteToolkit')}
                      className="font-medium text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      {lang === 'fr' ? 'Kit légal & Sitemap →' : 'Legal Kit & Sitemap →'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              data-guide="btn-run-audit"
              onClick={onRunAudit}
              disabled={!activeSite || auditing}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[42px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-[12px] sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${auditing ? 'animate-spin' : ''}`} />
              <span className="truncate">{auditing ? t.auditing : t.runAudit}</span>
            </button>
            <button
              data-guide={sites.length > 0 ? 'btn-add-site' : undefined}
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[42px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 text-[12px] sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">{t.addSite}</span>
            </button>
          </div>
        </div>

        {/* Auto-detected Authority & Competitive Intelligence Strip */}
        <div className="mt-4 sm:mt-5 pt-3.5 sm:pt-4 border-t border-slate-100 dark:border-slate-800/80 flex overflow-x-auto gap-2.5 pb-0.5 -mx-1 px-1 gseo-no-scrollbar sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:mx-0 sm:px-0 sm:pb-0">
          <div className="min-w-[72vw] sm:min-w-0 shrink-0 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {lang === 'fr' ? 'Autorité de domaine (GDA)' : 'Domain Authority (GDA)'}
              </p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="font-mono text-base sm:text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                  {activeSite?.gdaScore ?? 0}/100
                </span>
                <span
                  className={`text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap ${
                    (activeSite?.gdaDeltaVsSector ?? 0) >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {(activeSite?.gdaDeltaVsSector ?? 0) >= 0 ? '+' : ''}
                  {activeSite?.gdaDeltaVsSector ?? 0} vs secteur
                </span>
              </div>
            </div>
            <Shield className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-teal-500 shrink-0" />
          </div>

          <button
            type="button"
            onClick={() => onNavigate('competitors')}
            className="min-w-[72vw] sm:min-w-0 shrink-0 text-left rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 hover:border-teal-500/50 transition-colors px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {lang === 'fr' ? 'Sites concurrents détectés' : 'Detected competitor sites'}
              </p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="font-mono text-base sm:text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                  {competitorsCount}
                </span>
                <span className="text-[10.5px] sm:text-[11px] text-teal-600 dark:text-teal-400 font-medium truncate">
                  {lang === 'fr' ? 'Voir l’analyse →' : 'View matrix →'}
                </span>
              </div>
            </div>
            <Swords className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-teal-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('surveillance')}
            className="min-w-[72vw] sm:min-w-0 shrink-0 text-left rounded-xl bg-teal-50/70 dark:bg-teal-500/10 border border-teal-200/80 dark:border-teal-500/30 hover:border-teal-500 transition-colors px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-[11px] text-teal-700 dark:text-teal-300 font-medium truncate">
                {lang === 'fr' ? 'Veille concurrentielle active' : 'Active competitive watch'}
              </p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="font-mono text-base sm:text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                  {opportunitiesCount}
                </span>
                <span className="text-[10.5px] sm:text-[11px] text-teal-700 dark:text-teal-400 font-medium truncate">
                  {lang === 'fr' ? 'opportunités prêtes →' : 'ready to inject →'}
                </span>
              </div>
            </div>
            <Radar className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-teal-600 dark:text-teal-400 shrink-0" />
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shadow-xs">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-teal-700 dark:text-teal-300">
            GENIUS EXPLORER
          </p>
          <p className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-white mt-0.5 leading-snug">
            {lang === 'fr'
              ? 'Recherchez produits, entreprises, agents IA et opportunités géolocalisées sans exposer vos données SEO privées'
              : 'Discover products, businesses, AI agents, and geo-targeted demands while keeping private SEO data isolated'}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => (onOpenExplorer ? onOpenExplorer() : onNavigate('explorer'))}
            className="min-h-[40px] px-3 sm:px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-[11.5px] sm:text-xs font-semibold text-white whitespace-nowrap shrink-0 text-center"
          >
            {lang === 'fr' ? 'Ouvrir GENIUS EXPLORER' : 'Open GENIUS EXPLORER'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-[11.5px] sm:text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 text-center"
          >
            {lang === 'fr' ? 'Mes fiches Explorer' : 'My Explorer Profiles'}
          </button>
        </div>
      </section>

      {/* Live Activity Panel (default visible in Overview, auto-gated if standalone script not verified) */}
      <LiveActivityPanel
        lang={lang}
        site={activeSite}
        eventsBuffer={eventsBuffer}
        rollups={rollups}
        botHits={botHits}
        onOpenScriptModal={onOpenScriptModal}
        compact
      />

      {/* Period Selector (Passé / Présent / Futur) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Indicateurs & projections' : 'Metrics & projections'}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {selectedPeriod.tense === 'future'
              ? lang === 'fr'
                ? 'Projection tendancielle calculée à partir de vos mesures actuelles.'
                : 'Trend forecast computed from your measured baseline.'
              : selectedPeriod.tense === 'past'
                ? lang === 'fr'
                  ? 'Historique agrégé sur la période sélectionnée.'
                  : 'Historical aggregate for the selected period.'
                : lang === 'fr'
                  ? 'Mesures en cours et synthèse sur la période active.'
                  : 'Current measurements and summary for the active period.'}
          </p>
        </div>
        <DateRangeSelector lang={lang} value={selectedPeriod} onChange={setSelectedPeriod} />
      </div>

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <CleanKpiTile
          label={
            selectedPeriod.tense === 'future'
              ? lang === 'fr'
                ? 'Visiteurs projetés'
                : 'Projected visitors'
              : t.common.visitors
          }
          value={Math.round((activeSite?.monthlyVisitors || 0) * periodScale).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
          hint={selectedPeriod.label}
          accent={selectedPeriod.tense === 'future' ? 'indigo' : 'emerald'}
          icon={<Users className="w-4 h-4" />}
        />
        <CleanKpiTile
          label={t.common.keywords}
          value={String(activeSite?.rankedKeywords || 0)}
          hint={lang === 'fr' ? 'Positions observées' : 'Observed ranks'}
          accent="teal"
          icon={<Search className="w-4 h-4" />}
        />
        <CleanKpiTile
          label={t.common.alerts}
          value={String(activeSite?.criticalIssuesCount || 0)}
          hint={lang === 'fr' ? 'Priorité technique' : 'Technical priority'}
          accent={(activeSite?.criticalIssuesCount || 0) > 0 ? 'rose' : 'emerald'}
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <CleanKpiTile
          label={t.common.speed}
          value={`${activeSite?.loadSpeedMs || 0} ms`}
          hint={`${activeSite?.indexedPages || 0} ${lang === 'fr' ? 'pages indexées' : 'indexed'}`}
          accent={(activeSite?.loadSpeedMs || 0) > 1500 ? 'amber' : 'indigo'}
          icon={<Gauge className="w-4 h-4" />}
        />
      </section>

      {/* Split Content: Traffic Trend + Growth Hub Actions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        <section className="xl:col-span-2 rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {selectedPeriod.tense === 'future'
                  ? lang === 'fr'
                    ? `Courbe prévisionnelle d’audience (${selectedPeriod.label})`
                    : `Projected audience curve (${selectedPeriod.label})`
                  : lang === 'fr'
                    ? `Audience organique agrégée (${selectedPeriod.label})`
                    : `Aggregated organic traffic (${selectedPeriod.label})`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {selectedPeriod.tense === 'future'
                  ? lang === 'fr'
                    ? 'Estimation indicative basée sur votre dynamique observée'
                    : 'Indicative forecast based on your observed momentum'
                  : lang === 'fr'
                    ? 'Synthèse quotidienne de votre audience réelle (mise à jour automatique)'
                    : 'Daily summary of your real audience (automatically updated)'}
              </p>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>{lang === 'fr' ? 'Détails' : 'Details'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-48 sm:h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="tealFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F1623',
                    borderColor: '#1E293B',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Area type="monotone" dataKey="visiteurs" stroke="#14B8A6" strokeWidth={2} fillOpacity={1} fill="url(#tealFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 flex flex-col shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Priorités Growth Hub' : 'Growth Hub Priorities'}
            </h2>
            <button
              onClick={() => onNavigate('audit')}
              className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              {lang === 'fr' ? 'Tout voir' : 'View all'}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 gseo-scroll max-h-[380px] pr-1">
            {priorityIssues.length === 0 ? (
              <p className="py-8 text-sm text-slate-500 dark:text-slate-400">
                {lang === 'fr' ? 'Lancez un audit pour détecter des priorités actionnables.' : 'Run an audit to uncover actionable priorities.'}
              </p>
            ) : (
              priorityIssues.map((iss) => (
                <button
                  key={iss.id}
                  onClick={() => onNavigate('audit')}
                  className="w-full py-3.5 text-left flex items-start justify-between gap-3 hover:opacity-80 transition-opacity min-h-[44px]"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {iss.severity === 'critical' ? 'Critique' : iss.severity === 'warning' ? 'Avertissement' : 'Info'} · {iss.category}
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 line-clamp-2">
                      {iss.title}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                </button>
              ))
            )}
          </div>
          {isAdmin && (
            <div className="pt-4 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
                {lang === 'fr' ? 'Espace utilisé' : 'Storage used'} {infra.supabase.diskUsagePct}%
              </span>
              <button onClick={() => onNavigate('admin')} className="hover:text-slate-900 dark:hover:text-white underline">
                {lang === 'fr' ? 'Gérer' : 'Manage'}
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Connected Sites Portfolio */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Actifs & sites connectés' : 'Connected Sites & Assets'}
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {sites.length} {lang === 'fr' ? 'actifs' : 'assets'}
          </span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 gseo-scroll max-h-[380px] pr-1">
          {sites.map((site) => {
            const selected = site.id === activeSite?.id;
            return (
              <div
                key={site.id}
                className={`px-4 sm:px-5 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 transition-colors min-h-[60px] ${
                  selected
                    ? 'bg-teal-50/70 dark:bg-teal-500/5'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectSite(site.id)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">{site.siteName}</span>
                    {selected && (
                      <span className="text-[11px] text-teal-600 dark:text-teal-400 font-medium">
                        · {lang === 'fr' ? 'Actif' : 'Selected'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {site.normalizedDomain} ·{' '}
                    {site.sourceProduct === 'whatsads'
                      ? t.common.syncedWhatsAds
                      : site.sourceProduct === 'geniis'
                        ? t.common.syncedGeniis
                        : site.provider}
                  </p>
                </button>
                <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-5 shrink-0 font-mono text-xs tabular-nums">
                  <div className="flex items-center gap-4 sm:gap-5">
                    <div className="text-left sm:text-right">
                      <p className="text-slate-900 dark:text-white font-semibold">{site.seoScore}/100</p>
                      <p className="text-[10.5px] sm:text-[11px] text-slate-500">SEO</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-slate-900 dark:text-white font-semibold">{site.monthlyVisitors.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}</p>
                      <p className="text-[10.5px] sm:text-[11px] text-slate-500">{lang === 'fr' ? 'visiteurs' : 'visits'}</p>
                    </div>
                    <div className="text-left sm:text-right hidden sm:block">
                      <p className={site.criticalIssuesCount > 0 ? 'text-rose-500 font-semibold' : 'text-teal-500 font-semibold'}>
                        {site.criticalIssuesCount}
                      </p>
                      <p className="text-[11px] text-slate-500">{lang === 'fr' ? 'alertes' : 'alerts'}</p>
                    </div>
                  </div>
                  {onArchiveSite && sites.length > 1 && (
                    confirmArchiveId === site.id ? (
                      <div className="inline-flex items-center gap-1 font-sans">
                        <button
                          type="button"
                          disabled={archivingId === site.id}
                          onClick={async () => {
                            setArchivingId(site.id);
                            try {
                              await onArchiveSite(site.id);
                              setConfirmArchiveId(null);
                            } finally {
                              setArchivingId(null);
                            }
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium disabled:opacity-50"
                        >
                          Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveId(null)}
                          className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmArchiveId(site.id)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 transition-colors"
                        title={lang === 'fr' ? 'Archiver ce site' : 'Archive this site'}
                        aria-label={lang === 'fr' ? `Archiver ${site.siteName}` : `Archive ${site.siteName}`}
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Non-intrusive Ecosystem Cross-links (no ads management inside GENIUS SEO) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
        {(() => {
          const isLowTraffic = Boolean(activeSite && (activeSite.monthlyVisitors || 0) < 100);
          return (
            <div
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shadow-xs ${
                isLowTraffic
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/25'
                  : 'border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320]'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-[11px] sm:text-xs font-medium ${
                    isLowTraffic
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {isLowTraffic
                    ? lang === 'fr'
                      ? 'Trafic encore faible · Boost WhatsAds recommandé'
                      : 'Low traffic detected · WhatsAds boost recommended'
                    : 'Passerelle WhatsAds'}
                </p>
                <p className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-white mt-0.5 leading-snug">
                  {isLowTraffic
                    ? lang === 'fr'
                      ? `${activeSite?.siteName || 'Ce site'} reçoit encore peu de visites. Lancez une campagne WhatsAds ciblée et suivez vos liens WhatsApp et réseaux.`
                      : `${activeSite?.siteName || 'This site'} still has low traffic. Launch a targeted WhatsAds campaign and track your WhatsApp and social links.`
                    : lang === 'fr'
                    ? 'Développer votre visibilité publicitaire sans quitter votre autonomie SEO'
                    : 'Amplify paid visibility while keeping SEO data fully separate'}
                </p>
              </div>
              <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onOpenWhatsAds
                      ? onOpenWhatsAds(
                          activeSite
                            ? {
                                sourceType: 'site',
                                siteId: activeSite.id,
                                siteName: activeSite.siteName,
                                sourceUrl: activeSite.siteUrl,
                                title: activeSite.siteName,
                                seoScore: activeSite.seoScore,
                                loadSpeedMs: activeSite.loadSpeedMs,
                                trackerActive: activeSite.trackingStatus === 'tracking_active',
                                excerpt: isLowTraffic
                                  ? lang === 'fr'
                                    ? `Trafic mensuel actuel : ${activeSite.monthlyVisitors || 0} visites. Objectif : générer des clics qualifiés et des messages WhatsApp.`
                                    : `Current monthly traffic: ${activeSite.monthlyVisitors || 0} visits. Goal: drive qualified clicks and WhatsApp leads.`
                                  : undefined,
                              }
                            : undefined
                        )
                      : onNavigate('integrations')
                  }
                  className="min-h-[40px] px-3 sm:px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-[11.5px] sm:text-xs font-semibold text-white whitespace-nowrap shrink-0 text-center"
                >
                  {isLowTraffic
                    ? lang === 'fr'
                      ? 'Booster via WhatsAds'
                      : 'Boost on WhatsAds'
                    : lang === 'fr'
                    ? 'Ouvrir WhatsAds'
                    : 'Open WhatsAds'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('smartLinks')}
                  className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 text-[11.5px] sm:text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 text-center"
                >
                  {lang === 'fr' ? 'Liens & Réseaux' : 'Smart Links'}
                </button>
              </div>
            </div>
          );
        })()}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shadow-xs">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">Passerelle Geniis</p>
            <p className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-white mt-0.5 leading-snug">
              {lang === 'fr'
                ? 'Autoriser des agents IA métiers avec permissions granulaires et validation humaine'
                : 'Grant scoped SEO tools to Geniis AI agents with human approval'}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onOpenGeniis
                  ? onOpenGeniis({
                      siteId: activeSite?.id,
                      targetTab: 'campaigns',
                      context: activeSite
                        ? {
                            source: 'overview',
                            siteId: activeSite.id,
                            siteName: activeSite.siteName,
                            siteUrl: activeSite.siteUrl,
                            seoScore: activeSite.seoScore,
                            criticalIssuesCount: latestAudit?.criticalCount,
                          }
                        : { source: 'overview' },
                    })
                  : onNavigate('intelligence')
              }
              className="min-h-[40px] px-3 sm:px-3.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-[11.5px] sm:text-xs font-semibold text-white whitespace-nowrap shrink-0 text-center"
            >
              {lang === 'fr' ? 'Ouvrir GENIIS' : 'Open GENIIS'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('intelligence')}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-[11.5px] sm:text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 text-center"
            >
              {lang === 'fr' ? 'Gérer' : 'Manage'}
            </button>
          </div>
        </div>
      </section>

      {/* Add Site Modal / Bottom Sheet on mobile */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
          onClick={() => {
            if (!saving) setShowAdd(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-site-modal-title"
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Mobile drag handle */}
            <div className="pt-3 sm:hidden flex justify-center shrink-0">
              <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full" />
            </div>

            {/* Header */}
            <div className="px-4 sm:px-6 pt-3.5 sm:pt-5 pb-3.5 sm:pb-4 border-b border-slate-100 dark:border-slate-800/80 flex items-start justify-between gap-3 sm:gap-4 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-800/60 flex items-center justify-center shrink-0">
                  <Globe className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="add-site-modal-title"
                    className="font-display text-base sm:text-lg font-semibold leading-tight text-slate-900 dark:text-white"
                  >
                    {t.addSite}
                  </h3>
                  <p className="mt-1 text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {lang === 'fr'
                      ? 'Ajoutez votre domaine pour démarrer le diagnostic SEO et générer son script de suivi.'
                      : 'Add your domain to launch SEO diagnostics and generate its tracking script.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !saving && setShowAdd(false)}
                disabled={saving}
                aria-label={t.common.cancel}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-4 sm:px-6 py-4 sm:py-5 overflow-y-auto gseo-scroll space-y-3.5 sm:space-y-4">
              <div>
                <label
                  htmlFor="add-site-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? 'Nom du site ou de la vitrine' : 'Site or store name'}
                </label>
                <input
                  id="add-site-name"
                  required
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="Ex: Ma Boutique Cotonou"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/80 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="add-site-url"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? 'URL publique' : 'Public URL'}
                </label>
                <input
                  id="add-site-url"
                  required
                  type="text"
                  inputMode="url"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  placeholder="exemple.com ou https://exemple.com"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/80 px-3.5 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition-colors"
                />
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'HTTPS ajouté automatiquement si omis. Un script unique vous sera fourni après création.'
                    : 'HTTPS is added automatically if omitted. A unique tracking script follows after creation.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="add-site-kind"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {lang === 'fr' ? 'Type de projet' : 'Project type'}
                  </label>
                  <div className="relative">
                    <select
                      id="add-site-kind"
                      value={assetKind}
                      onChange={(e) => setAssetKind(e.target.value as 'website' | 'local_store' | 'landing_page')}
                      className="w-full min-h-[44px] appearance-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/80 pl-3.5 pr-9 text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition-colors cursor-pointer"
                    >
                      <option value="website">{lang === 'fr' ? 'Site web' : 'Website'}</option>
                      <option value="local_store">{lang === 'fr' ? 'Vitrine locale' : 'Local store'}</option>
                      <option value="landing_page">Landing page</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="add-site-country"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {lang === 'fr' ? 'Pays cible' : 'Target country'}
                  </label>
                  <div className="relative">
                    <select
                      id="add-site-country"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="w-full min-h-[44px] appearance-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/80 pl-3.5 pr-9 text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition-colors cursor-pointer"
                    >
                      {getCountriesGroupedByContinent(lang).map(({ continent, countries }) => (
                        <optgroup key={continent.id} label={lang === 'fr' ? continent.nameFr : continent.nameEn}>
                          {countries.map((c) => (
                            <option key={c.code} value={c.code}>
                              {lang === 'fr' ? c.nameFr : c.nameEn} ({c.code})
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              {assetKind === 'local_store' && (
                <div>
                  <label
                    htmlFor="add-site-city"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {lang === 'fr' ? 'Ville' : 'City'}
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="add-site-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Cotonou, Dakar, Abidjan…"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/80 pl-10 pr-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition-colors"
                    />
                  </div>
                </div>
              )}

              {formErr && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formErr}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/40 grid grid-cols-2 gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                disabled={saving}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{lang === 'fr' ? 'Enregistrement…' : 'Saving…'}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>{t.common.save}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
