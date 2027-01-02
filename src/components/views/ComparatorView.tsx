import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Database,
  GitCompare,
  Layers,
  RefreshCw,
} from 'lucide-react';
import type {
  DailyRollup,
  DataSourceTag,
  KeywordRecord,
  Lang,
  SerpObservation,
  SiteRecord,
  TrackingEventBuffer,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { DateRangeSelector, getDefaultPeriod, type SelectedPeriod } from '../DateRangeSelector';

interface ComparatorViewProps {
  lang: Lang;
  site?: SiteRecord;
  rollups: DailyRollup[];
  eventsBuffer: TrackingEventBuffer[];
  keywords: KeywordRecord[];
  serpObservations: SerpObservation[];
}

type Ga4Report = Awaited<ReturnType<typeof api.fetchGa4Report>>;
type GscReport = Awaited<ReturnType<typeof api.fetchGscReport>>;
type BingReport = Awaited<ReturnType<typeof api.fetchBingReport>>;

const DATA_LINEAGE_DESC: Record<DataSourceTag, { label: string; desc: string }> = {
  observed_tracker: { label: 'Mesure directe', desc: 'Mesuré directement par le script léger Genuis sans cookie tiers.' },
  gsc_api: { label: 'Search Console', desc: 'Données officielles issues de Google Search Console.' },
  bing_api: { label: 'Bing Webmaster', desc: 'Données officielles issues de Bing Webmaster Tools.' },
  yandex_api: { label: 'Yandex Webmaster', desc: 'Données officielles issues de Yandex Webmaster.' },
  crawler: { label: 'Explorateur site', desc: 'Exploration technique sécurisée et relevé des robots.' },
  serp_probe: { label: 'Observation résultats', desc: 'Position observée à une date donnée selon le moteur et le pays.' },
  network_agg: { label: 'Réseau anonyme', desc: 'Tendance agrégée et anonymisée sur un groupe de sites comparables.' },
  model_est: { label: 'Estimation', desc: 'Estimation calculée par modèle (indicative, non garantie).' },
  unverified: { label: 'Déclaré', desc: 'Donnée déclarée sans source externe encore reliée.' },
};

function pctDiff(a: number, b: number | null): number | null {
  if (b === null || b === 0) return null;
  return Number((((a - b) / b) * 100).toFixed(1));
}

function fmtDelta(v: number | null): string {
  if (v === null) return '—';
  return v > 0 ? `+${v}%` : `${v}%`;
}

export const ComparatorView: React.FC<ComparatorViewProps> = ({
  lang,
  site,
  rollups,
  eventsBuffer,
  keywords,
  serpObservations,
}) => {
  const [mode, setMode] = useState<'analytics' | 'search'>('analytics');
  const [ga4PropertyId, setGa4PropertyId] = useState('');
  const [ga4Report, setGa4Report] = useState<Ga4Report | null>(null);
  const [gscReport, setGscReport] = useState<GscReport | null>(null);
  const [bingReport, setBingReport] = useState<BingReport | null>(null);
  const [yandexCount, setYandexCount] = useState<number | null>(null);
  const [connectors, setConnectors] = useState<Awaited<ReturnType<typeof api.getConnectorsStatus>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [selectedLineage, setSelectedLineage] = useState<DataSourceTag>('observed_tracker');
  const [selectedPeriod, setSelectedPeriod] = useState<SelectedPeriod>(() => getDefaultPeriod(lang));

  const loadStatus = useCallback(async () => {
    try {
      const s = await api.getConnectorsStatus();
      setConnectors(s);
      if (s.ga4.lastPropertyId) setGa4PropertyId((prev) => prev || s.ga4.lastPropertyId || '');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    setGa4Report(null);
    setGscReport(null);
    setBingReport(null);
    setYandexCount(null);
    setMsg('');
  }, [site?.id]);

  const handleLoadComparison = async () => {
    setBusy(true);
    setMsg('');
    try {
      if (mode === 'analytics') {
        if (!connectors?.ga4.connected || !ga4PropertyId.trim()) {
          setMsg(
            lang === 'fr'
              ? 'Reliez Google Analytics 4 dans Genuis Analytics et renseignez votre identifiant de propriété pour charger les chiffres officiels.'
              : 'Connect Google Analytics 4 in Genuis Analytics and enter your property ID to load official metrics.'
          );
          return;
        }
        setGa4Report(await api.fetchGa4Report(ga4PropertyId.trim(), site?.id));
      } else {
        const target = connectors?.gsc.lastSiteUrl || site?.siteUrl || '';
        if (connectors?.gsc.connected && target) {
          setGscReport(await api.fetchGscReport(target, site?.id));
        }
        if (connectors?.bing.configured && target) {
          setBingReport(await api.fetchBingReport(target, site?.id));
        }
        if (connectors?.yandex.configured) {
          const y = await api.fetchYandexHosts();
          setYandexCount(y.hosts.length);
        }
        if (!connectors?.gsc.connected && !connectors?.bing.configured && !connectors?.yandex.configured) {
          setMsg(
            lang === 'fr'
              ? 'Reliez au moins Google Search Console, Bing ou Yandex pour superposer leurs statistiques en direct.'
              : 'Connect at least Google Search Console, Bing, or Yandex to overlay live stats.'
          );
        }
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erreur chargement comparateur');
    } finally {
      setBusy(false);
    }
  };

  // --- ANALYTICS CALCULATIONS (strict 30d rolling alignment with GA4 API) ---
  const last30 = useMemo(() => rollups.slice(-30), [rollups]);
  const last14 = useMemo(() => rollups.slice(-14), [rollups]);

  const genTotals = useMemo(() => {
    return last30.reduce(
      (acc, r) => ({
        visitors: acc.visitors + r.uniqueVisitors,
        sessions: acc.sessions + r.sessions,
        pageviews: acc.pageviews + r.pageviews,
        conversions: acc.conversions + r.conversions,
      }),
      { visitors: 0, sessions: 0, pageviews: 0, conversions: 0 }
    );
  }, [last30]);

  const visitorsDeltaPct = ga4Report ? pctDiff(genTotals.visitors, ga4Report.metrics.activeUsers) : null;
  const sessionsDeltaPct = ga4Report ? pctDiff(genTotals.sessions, ga4Report.metrics.sessions) : null;
  const pageviewsDeltaPct = ga4Report ? pctDiff(genTotals.pageviews, ga4Report.metrics.screenPageViews) : null;
  const conversionsDeltaPct = ga4Report ? pctDiff(genTotals.conversions, ga4Report.metrics.conversions) : null;

  const concordancePct = useMemo(() => {
    if (!ga4Report) return null;
    const diffs = [visitorsDeltaPct, sessionsDeltaPct, pageviewsDeltaPct].filter((x): x is number => x !== null);
    if (diffs.length === 0) return null;
    const avgAbs = diffs.reduce((s, x) => s + Math.min(100, Math.abs(x)), 0) / diffs.length;
    return Math.max(0, Math.round(100 - avgAbs));
  }, [ga4Report, visitorsDeltaPct, sessionsDeltaPct, pageviewsDeltaPct]);

  const analyticsBarData = useMemo(
    () => [
      {
        metric: lang === 'fr' ? 'Visiteurs' : 'Visitors',
        genuis: genTotals.visitors,
        ga4: ga4Report ? ga4Report.metrics.activeUsers : null,
      },
      {
        metric: 'Sessions',
        genuis: genTotals.sessions,
        ga4: ga4Report ? ga4Report.metrics.sessions : null,
      },
      {
        metric: lang === 'fr' ? 'Pages vues' : 'Pageviews',
        genuis: genTotals.pageviews,
        ga4: ga4Report ? ga4Report.metrics.screenPageViews : null,
      },
      {
        metric: 'Conversions',
        genuis: genTotals.conversions,
        ga4: ga4Report ? ga4Report.metrics.conversions : null,
      },
    ],
    [genTotals, ga4Report, lang]
  );

  const analyticsTrendData = useMemo(() => {
    const ga4DailyAvgSessions = ga4Report ? Math.round(ga4Report.metrics.sessions / 30) : null;
    return last14.map((r) => ({
      day: (r.day || '').slice(5),
      genuisVisiteurs: r.uniqueVisitors,
      genuisSessions: r.sessions,
      ga4MoyJour: ga4DailyAvgSessions,
    }));
  }, [last14, ga4Report]);

  const analyticsDetailRows = useMemo(
    () => [
      {
        label: lang === 'fr' ? 'Visiteurs uniques (30j)' : 'Unique visitors (30d)',
        gen: genTotals.visitors,
        ext: ga4Report ? ga4Report.metrics.activeUsers : null,
        deltaPct: visitorsDeltaPct,
      },
      {
        label: lang === 'fr' ? 'Sessions (30j)' : 'Sessions (30d)',
        gen: genTotals.sessions,
        ext: ga4Report ? ga4Report.metrics.sessions : null,
        deltaPct: sessionsDeltaPct,
      },
      {
        label: lang === 'fr' ? 'Pages vues (30j)' : 'Pageviews (30d)',
        gen: genTotals.pageviews,
        ext: ga4Report ? ga4Report.metrics.screenPageViews : null,
        deltaPct: pageviewsDeltaPct,
      },
      {
        label: lang === 'fr' ? 'Conversions suivies (30j)' : 'Tracked conversions (30d)',
        gen: genTotals.conversions,
        ext: ga4Report ? ga4Report.metrics.conversions : null,
        deltaPct: conversionsDeltaPct,
      },
    ],
    [genTotals, ga4Report, visitorsDeltaPct, sessionsDeltaPct, pageviewsDeltaPct, conversionsDeltaPct, lang]
  );

  // --- SEARCH CALCULATIONS ---
  const avgGscPos =
    gscReport && gscReport.queries.length > 0
      ? Number((gscReport.queries.reduce((s, q) => s + q.position, 0) / gscReport.queries.length).toFixed(1))
      : null;

  const avgBingApiPos =
    bingReport && bingReport.queries.length > 0
      ? Number((bingReport.queries.reduce((s, q) => s + q.position, 0) / bingReport.queries.length).toFixed(1))
      : null;

  const googleSerps = serpObservations.filter((s) => s.engine === 'google' && s.position !== null);
  const bingSerps = serpObservations.filter((s) => s.engine === 'bing' && s.position !== null);
  const yandexSerps = serpObservations.filter((s) => s.engine === 'yandex' && s.position !== null);

  const avgGenuisGooglePos = googleSerps.length
    ? Number((googleSerps.reduce((s, o) => s + (o.position || 0), 0) / googleSerps.length).toFixed(1))
    : null;
  const avgGenuisBingPos = bingSerps.length
    ? Number((bingSerps.reduce((s, o) => s + (o.position || 0), 0) / bingSerps.length).toFixed(1))
    : null;
  const avgGenuisYandexPos = yandexSerps.length
    ? Number((yandexSerps.reduce((s, o) => s + (o.position || 0), 0) / yandexSerps.length).toFixed(1))
    : null;

  const searchPositionChartData = useMemo(
    () =>
      [
        {
          source: 'Google (Genuis)',
          position: avgGenuisGooglePos,
          officiel: avgGscPos,
        },
        {
          source: 'Bing (Genuis)',
          position: avgGenuisBingPos,
          officiel: avgBingApiPos,
        },
        {
          source: 'Yandex (Genuis)',
          position: avgGenuisYandexPos,
          officiel: null,
        },
      ].filter((d) => d.position !== null || d.officiel !== null),
    [avgGenuisGooglePos, avgGscPos, avgGenuisBingPos, avgBingApiPos, avgGenuisYandexPos]
  );

  const searchVolumeChartData = useMemo(
    () => [
      { source: 'Genuis SEO', requetes: keywords.length, observations: serpObservations.length },
      { source: 'Search Console', requetes: gscReport ? gscReport.queries.length : 0, observations: gscReport ? gscReport.queries.length : 0 },
      { source: 'Bing Webmaster', requetes: bingReport ? bingReport.queries.length : 0, observations: bingReport ? bingReport.queries.length : 0 },
      { source: 'Yandex', requetes: 0, observations: yandexSerps.length },
    ],
    [keywords.length, serpObservations.length, gscReport, bingReport, yandexSerps.length]
  );

  const searchTopKeywords = useMemo(() => keywords.slice(0, 8), [keywords]);
  const kwPosDelta = avgGenuisGooglePos !== null && avgGscPos !== null ? Number((avgGenuisGooglePos - avgGscPos).toFixed(1)) : null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
        <div>
          <div className="flex items-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-xs font-mono text-teal-700 dark:text-teal-400">
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{lang === 'fr' ? 'Comparaison transparente · Zéro fusion silencieuse' : 'Transparent comparison · Zero silent merge'}</span>
          </div>
          <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-950 dark:text-white mt-0.5">
            {lang === 'fr' ? 'Comparateur Multi-Sources' : 'Multi-Source Comparator'}
          </h1>
          <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
            {lang === 'fr'
              ? 'Comparez côte à côte les statistiques et graphiques de vos deux sources : Genuis Analytics vs GA4, et Genuis SEO vs Search Console, Bing et Yandex.'
              : 'Compare stats and charts side-by-side: Genuis Analytics vs GA4, and Genuis SEO vs Search Console, Bing, and Yandex.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto shrink-0">
          <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setMode('analytics')}
              className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 text-[11.5px] sm:text-xs font-medium rounded-lg whitespace-nowrap text-center truncate ${
                mode === 'analytics' ? 'bg-white dark:bg-[#0F1623] text-slate-950 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              <span className="sm:hidden">Analytics vs GA4</span>
              <span className="hidden sm:inline">Genuis Analytics vs GA4</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('search')}
              className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 text-[11.5px] sm:text-xs font-medium rounded-lg whitespace-nowrap text-center truncate ${
                mode === 'search' ? 'bg-white dark:bg-[#0F1623] text-slate-950 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              <span className="sm:hidden">Search vs Genuis</span>
              <span className="hidden sm:inline">GSC vs Bing vs Yandex vs Genuis</span>
            </button>
          </div>
          <div className="shrink-0">
            <DateRangeSelector lang={lang} value={selectedPeriod} onChange={setSelectedPeriod} />
          </div>
        </div>
      </div>

      {selectedPeriod.id !== 'present_30d' && mode === 'analytics' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-teal-600 shrink-0" />
          <span>
            {lang === 'fr'
              ? 'Comparaison GA4 verrouillée sur la fenêtre fixe des 30 derniers jours pour correspondre exactement au rapport GA4 officiel sans extrapolation.'
              : 'GA4 comparison stays locked to the exact 30-day rolling window to match official GA4 reports without extrapolation.'}
          </span>
        </div>
      )}

      {/* Sync Trigger Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {mode === 'analytics' ? (
          <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              value={ga4PropertyId}
              onChange={(e) => setGa4PropertyId(e.target.value)}
              placeholder="Identifiant propriété GA4 (ex: 123456789)"
              className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono sm:w-72"
            />
            <span className="text-xs text-slate-500">
              Statut GA4 :{' '}
              <strong className={connectors?.ga4.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}>
                {connectors?.ga4.connected ? 'connecté' : 'non connecté'}
              </strong>
            </span>
          </div>
        ) : (
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
            <span>Search Console : <strong className={connectors?.gsc.connected ? 'text-emerald-600' : ''}>{connectors?.gsc.connected ? 'connecté' : 'non connecté'}</strong></span>
            <span>·</span>
            <span>Bing : <strong className={connectors?.bing.configured ? 'text-emerald-600' : ''}>{connectors?.bing.configured ? 'actif' : 'non activé'}</strong></span>
            <span>·</span>
            <span>Yandex : <strong className={connectors?.yandex.configured ? 'text-emerald-600' : ''}>{connectors?.yandex.configured ? 'actif' : 'optionnel'}</strong></span>
          </div>
        )}

        <button
          type="button"
          onClick={handleLoadComparison}
          disabled={busy}
          className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>{busy ? 'Synchronisation…' : 'Actualiser la comparaison'}</span>
        </button>
      </div>

      {msg && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* ==================== MODE 1: ANALYTICS ==================== */}
      {mode === 'analytics' ? (
        <div className="space-y-6">
          {/* 4 Comparison Stat KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Écart Visiteurs (30j)</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {fmtDelta(visitorsDeltaPct)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {ga4Report ? `${genTotals.visitors - ga4Report.metrics.activeUsers >= 0 ? '+' : ''}${(genTotals.visitors - ga4Report.metrics.activeUsers).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')} vs GA4` : 'Genuis : ' + genTotals.visitors.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Écart Sessions (30j)</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-teal-600 dark:text-teal-400">
                {fmtDelta(sessionsDeltaPct)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {ga4Report ? `${genTotals.sessions - ga4Report.metrics.sessions >= 0 ? '+' : ''}${(genTotals.sessions - ga4Report.metrics.sessions).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')} vs GA4` : 'Genuis : ' + genTotals.sessions.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Écart Pages vues (30j)</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                {fmtDelta(pageviewsDeltaPct)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {ga4Report ? `${genTotals.pageviews - ga4Report.metrics.screenPageViews >= 0 ? '+' : ''}${(genTotals.pageviews - ga4Report.metrics.screenPageViews).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')} vs GA4` : 'Genuis : ' + genTotals.pageviews.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Concordance des 2 sources</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {concordancePct !== null ? `${concordancePct}%` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {concordancePct !== null ? 'Alignement global observé' : 'En attente des données GA4'}
              </p>
            </div>
          </div>

          {/* 2 Side-by-Side Comparison Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-teal-600" />
                    <span>Comparaison directe des volumes (30j)</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {ga4Report
                      ? 'Genuis Analytics (teal) face à Google Analytics 4 (indigo)'
                      : 'Valeurs réelles Genuis affichées · Reliez GA4 pour superposer la 2e barre'}
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analyticsBarData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                    <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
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
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="genuis" name="Genuis Analytics" fill="#0D9488" radius={[6, 6, 0, 0]} />
                    {ga4Report && <Bar dataKey="ga4" name="Google Analytics 4" fill="#6366F1" radius={[6, 6, 0, 0]} />}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Évolution quotidienne (14 derniers jours)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {ga4Report
                    ? 'Courbes Genuis face à la moyenne journalière officielle GA4'
                    : 'Tendance mesurée par Genuis Analytics (visiteurs & sessions)'}
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={analyticsTrendData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="compTealFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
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
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area
                      type="monotone"
                      dataKey="genuisSessions"
                      name="Sessions Genuis"
                      stroke="#0D9488"
                      strokeWidth={2}
                      fill="url(#compTealFill)"
                    />
                    <Line
                      type="monotone"
                      dataKey="genuisVisiteurs"
                      name="Visiteurs Genuis"
                      stroke="#0284C7"
                      strokeWidth={2}
                      dot={false}
                    />
                    {ga4Report && (
                      <Line
                        type="monotone"
                        dataKey="ga4MoyJour"
                        name="Moy. jour GA4"
                        stroke="#6366F1"
                        strokeWidth={2}
                        strokeDasharray="5 5"
                        dot={false}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Side-by-Side Detail Table + Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tableau détaillé des écarts Genuis vs GA4
                </h2>
                <span className="text-[11px] font-mono text-slate-500">{eventsBuffer.length} événements récents</span>
              </div>
              <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">Indicateur</th>
                      <th className="py-2.5 px-3 font-medium text-right text-teal-700 dark:text-teal-400">Genuis</th>
                      <th className="py-2.5 px-3 font-medium text-right text-indigo-700 dark:text-indigo-400">GA4</th>
                      <th className="py-2.5 px-3 font-medium text-right">Différence</th>
                      <th className="py-2.5 px-5 font-medium text-right">Écart %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {analyticsDetailRows.map((row) => {
                      const absDiff = row.ext !== null ? row.gen - row.ext : null;
                      return (
                        <tr key={row.label}>
                          <td className="py-3 px-5 font-medium text-slate-900 dark:text-white">{row.label}</td>
                          <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                            {row.gen.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {row.ext !== null ? row.ext.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US') : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {absDiff !== null ? `${absDiff >= 0 ? '+' : ''}${absDiff.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}` : '—'}
                          </td>
                          <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums">
                            <span
                              className={
                                row.deltaPct === null
                                  ? 'text-slate-400'
                                  : Math.abs(row.deltaPct) <= 10
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {fmtDelta(row.deltaPct)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-600" />
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">Diagnostic des écarts</h2>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-3 leading-relaxed">
                {sessionsDeltaPct !== null ? (
                  <p>
                    Écart sessions Genuis vs GA4 :{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">{fmtDelta(sessionsDeltaPct)}</span>.
                    Un écart positif reflète généralement la récupération des visiteurs équipés de bloqueurs de cookies tiers.
                  </p>
                ) : (
                  <p>
                    Reliez votre propriété Google Analytics 4 pour calculer automatiquement l’écart réel lié aux bandeaux cookies et aux bloqueurs.
                  </p>
                )}
                <p>
                  <strong className="text-slate-900 dark:text-white">Règle V1.0 :</strong> Les mesures Genuis et GA4 restent toujours séparées pour garantir une transparence totale et éviter tout double comptage.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== MODE 2: SEARCH MULTI-MOTEURS ==================== */
        <div className="space-y-6">
          {/* 4 Search KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Mots-clés suivis (Genuis)</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{keywords.length}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{serpObservations.length} observations datées</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Position moy. Genuis (Google)</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-teal-600 dark:text-teal-400">
                {avgGenuisGooglePos !== null ? `#${avgGenuisGooglePos}` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">{googleSerps.length} mesures observées</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Position moy. Search Console</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                {avgGscPos !== null ? `#${avgGscPos}` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {gscReport ? `${gscReport.queries.length} requêtes officielles` : 'Non connecté'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Écart Google vs Officiel</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {kwPosDelta !== null ? `${kwPosDelta > 0 ? '+' : ''}${kwPosDelta}` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Différence de rang moyen</p>
            </div>
          </div>

          {/* 2 Search Comparison Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Position moyenne par moteur (plus bas = mieux)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Observations Genuis (teal) comparées aux API officielles quand elles sont reliées (indigo)
                </p>
              </div>
              <div className="h-64 w-full">
                {searchPositionChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Aucune observation de position enregistrée pour le moment.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={searchPositionChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                      <XAxis dataKey="source" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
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
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="position" name="Genuis observé" fill="#0D9488" radius={[6, 6, 0, 0]} />
                      {(avgGscPos !== null || avgBingApiPos !== null) && (
                        <Bar dataKey="officiel" name="Source officielle" fill="#6366F1" radius={[6, 6, 0, 0]} />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Couverture des requêtes &amp; observations par source
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Volume de mots-clés et relevés disponibles pour chaque moteur connecté
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={searchVolumeChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                    <XAxis dataKey="source" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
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
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="requetes" name="Requêtes suivies" fill="#0D9488" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="observations" name="Observations" fill="#6366F1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Search Matrix Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Matrice comparative multi-moteurs
              </h2>
              <span className="text-xs text-slate-500">Sources séparées</span>
            </div>
            <div className="overflow-x-auto gseo-scroll max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-5 font-medium">Source</th>
                    <th className="py-3 px-4 font-medium">Statut</th>
                    <th className="py-3 px-4 font-medium text-right">Requêtes / Obs.</th>
                    <th className="py-3 px-4 font-medium text-right">Position moyenne</th>
                    <th className="py-3 px-5 font-medium text-right">Écart vs Genuis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  <tr>
                    <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">Google Search Console</td>
                    <td className="py-3 px-4">{connectors?.gsc.connected ? 'Connecté (officiel)' : 'Non connecté'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{gscReport ? gscReport.queries.length : '—'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{avgGscPos !== null ? `#${avgGscPos}` : '—'}</td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">
                      {kwPosDelta !== null ? `${kwPosDelta > 0 ? '+' : ''}${kwPosDelta}` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">Bing Webmaster Tools</td>
                    <td className="py-3 px-4">{connectors?.bing.configured ? 'Actif (officiel)' : 'Non activé'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{bingReport ? bingReport.queries.length : '—'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{avgBingApiPos !== null ? `#${avgBingApiPos}` : '—'}</td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">
                      {avgBingApiPos !== null && avgGenuisBingPos !== null
                        ? `${(avgGenuisBingPos - avgBingApiPos).toFixed(1)}`
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">Yandex Webmaster</td>
                    <td className="py-3 px-4">{connectors?.yandex.configured ? 'Actif (officiel)' : 'Optionnel'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{yandexCount !== null ? `${yandexCount} sites` : '—'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {avgGenuisYandexPos !== null ? `#${avgGenuisYandexPos}` : '—'}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">—</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">Genuis SERP Tracker</td>
                    <td className="py-3 px-4 text-emerald-600 font-medium">Actif autonome</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{keywords.length} mots-clés · {serpObservations.length} obs.</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {avgGenuisGooglePos !== null ? `G #${avgGenuisGooglePos}` : avgGenuisBingPos !== null ? `B #${avgGenuisBingPos}` : '—'}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-teal-600 dark:text-teal-400">Référence</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Keyword Snapshot Strip */}
          {searchTopKeywords.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Aperçu rapide des positions Genuis vs Search Console
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {searchTopKeywords.map((kw) => {
                  const gscMatch = gscReport?.queries.find(
                    (q) => q.query.toLowerCase() === kw.term.toLowerCase()
                  );
                  return (
                    <div
                      key={kw.id}
                      className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-1"
                    >
                      <p className="font-medium text-slate-900 dark:text-white truncate">{kw.term}</p>
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-teal-700 dark:text-teal-400">
                          Genuis : {kw.positionObserved !== null ? `#${kw.positionObserved}` : '—'}
                        </span>
                        <span className="text-indigo-700 dark:text-indigo-400">
                          GSC : {gscMatch ? `#${gscMatch.position.toFixed(1)}` : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Provenance Glossary Drawer */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-teal-600" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Origine des données (transparence des sources)
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(DATA_LINEAGE_DESC) as DataSourceTag[]).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedLineage(tag)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                selectedLineage === tag
                  ? 'border-teal-600 bg-teal-600/10 text-teal-700 dark:text-teal-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              {DATA_LINEAGE_DESC[tag].label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
          <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
          <span>
            <strong>{DATA_LINEAGE_DESC[selectedLineage].label}</strong> — {DATA_LINEAGE_DESC[selectedLineage].desc}
          </span>
        </div>
      </div>
    </div>
  );
};
