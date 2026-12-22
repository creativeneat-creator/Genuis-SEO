import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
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
  observed_tracker: { label: 'observed_tracker', desc: 'Mesuré directement par le script /t.js sans cookie tiers.' },
  gsc_api: { label: 'gsc_api', desc: 'API officielle Google Search Console (OAuth PKCE).' },
  bing_api: { label: 'bing_api', desc: 'API officielle Bing Webmaster Tools.' },
  yandex_api: { label: 'yandex_api', desc: 'API officielle Yandex Webmaster.' },
  crawler: { label: 'crawler', desc: 'Crawler technique serveur SSRF-safe + logs bots.' },
  serp_probe: { label: 'serp_probe', desc: 'Observation SERP datée par moteur / pays / appareil.' },
  network_agg: { label: 'network_agg', desc: 'Agrégat anonyme Genuis Data Network (seuil k ≥ 5).' },
  model_est: { label: 'model_est', desc: 'Estimation calculée par modèle (non garantie).' },
  unverified: { label: 'unverified', desc: 'Donnée déclarée sans source externe encore connectée.' },
};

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

  const handleLoadComparison = async () => {
    setBusy(true);
    setMsg('');
    try {
      if (mode === 'analytics') {
        if (!connectors?.ga4.connected || !ga4PropertyId.trim()) {
          setMsg('Connectez GA4 dans Genuis Analytics et renseignez un Property ID pour charger les chiffres officiels.');
          return;
        }
        setGa4Report(await api.fetchGa4Report(ga4PropertyId.trim()));
      } else {
        const target = connectors?.gsc.lastSiteUrl || site?.siteUrl || '';
        if (connectors?.gsc.connected && target) {
          setGscReport(await api.fetchGscReport(target));
        }
        if (connectors?.bing.configured && target) {
          setBingReport(await api.fetchBingReport(target));
        }
        if (connectors?.yandex.configured) {
          const y = await api.fetchYandexHosts();
          setYandexCount(y.hosts.length);
        }
        if (!connectors?.gsc.connected && !connectors?.bing.configured && !connectors?.yandex.configured) {
          setMsg('Connectez au moins GSC, Bing ou Yandex pour afficher la comparaison multi-sources en direct.');
        }
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erreur chargement comparateur');
    } finally {
      setBusy(false);
    }
  };

  // Genuis Analytics 30d totals
  const genTotals = rollups.slice(-30).reduce(
    (acc, r) => ({
      visitors: acc.visitors + r.uniqueVisitors,
      sessions: acc.sessions + r.sessions,
      pageviews: acc.pageviews + r.pageviews,
      conversions: acc.conversions + r.conversions,
    }),
    { visitors: 0, sessions: 0, pageviews: 0, conversions: 0 }
  );

  // Delta calculations only when GA4 real data is loaded
  const adblockDeltaPct =
    ga4Report && ga4Report.metrics.sessions > 0
      ? Number((((genTotals.sessions - ga4Report.metrics.sessions) / ga4Report.metrics.sessions) * 100).toFixed(1))
      : null;

  const avgGscPos =
    gscReport && gscReport.queries.length > 0
      ? Number((gscReport.queries.reduce((s, q) => s + q.position, 0) / gscReport.queries.length).toFixed(1))
      : null;

  const googleSerps = serpObservations.filter((s) => s.engine === 'google' && s.position !== null);
  const bingSerps = serpObservations.filter((s) => s.engine === 'bing' && s.position !== null);
  const yandexSerps = serpObservations.filter((s) => s.engine === 'yandex' && s.position !== null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-teal-700 dark:text-teal-400">
            <GitCompare className="w-3.5 h-3.5" />
            <span>Zero Silent Merge · Data Lineage vérifié</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white mt-0.5">
            {lang === 'fr' ? 'Comparateur Multi-Sources' : 'Multi-Source Comparator'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Comparez côte à côte Genuis Analytics vs GA4, et Google Search Console vs Bing vs Yandex vs Genuis SERP Tracker sans jamais fusionner les sources.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit shrink-0">
          <button
            type="button"
            onClick={() => setMode('analytics')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap ${
              mode === 'analytics' ? 'bg-white dark:bg-[#0F1623] text-slate-950 dark:text-white shadow-sm' : 'text-slate-500'
            }`}
          >
            Genuis Analytics vs GA4
          </button>
          <button
            type="button"
            onClick={() => setMode('search')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap ${
              mode === 'search' ? 'bg-white dark:bg-[#0F1623] text-slate-950 dark:text-white shadow-sm' : 'text-slate-500'
            }`}
          >
            GSC vs Bing vs Yandex vs Genuis
          </button>
        </div>
      </div>

      {/* Sync Trigger Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {mode === 'analytics' ? (
          <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              value={ga4PropertyId}
              onChange={(e) => setGa4PropertyId(e.target.value)}
              placeholder="Property ID GA4 (ex: 123456789)"
              className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono sm:w-64"
            />
            <span className="text-xs font-mono text-slate-500">
              Statut GA4 : {connectors?.ga4.connected ? 'connecté OAuth' : 'non connecté'}
            </span>
          </div>
        ) : (
          <div className="text-xs font-mono text-slate-500 flex flex-wrap items-center gap-3">
            <span>GSC : {connectors?.gsc.connected ? 'connecté' : 'non connecté'}</span>
            <span>·</span>
            <span>Bing : {connectors?.bing.configured ? 'clé OK' : 'non configuré'}</span>
            <span>·</span>
            <span>Yandex : {connectors?.yandex.configured ? 'jeton OK' : 'optionnel'}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleLoadComparison}
          disabled={busy}
          className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>{busy ? 'Synchronisation…' : 'Actualiser la comparaison en direct'}</span>
        </button>
      </div>

      {msg && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* ANALYTICS SIDE-BY-SIDE MATRIX */}
      {mode === 'analytics' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Genuis Analytics Column */}
            <div className="rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">Genuis Analytics</h2>
                <button
                  type="button"
                  onClick={() => setSelectedLineage('observed_tracker')}
                  className="text-[11px] font-mono text-teal-700 dark:text-teal-400 hover:underline"
                >
                  observed_tracker
                </button>
              </div>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Visiteurs uniques (30j)</dt>
                  <dd className="font-mono font-semibold tabular-nums">{genTotals.visitors.toLocaleString('fr-FR')}</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Sessions cookieless</dt>
                  <dd className="font-mono font-semibold tabular-nums">{genTotals.sessions.toLocaleString('fr-FR')}</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Pages vues brutes</dt>
                  <dd className="font-mono font-semibold tabular-nums">{genTotals.pageviews.toLocaleString('fr-FR')}</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Conversions suivies</dt>
                  <dd className="font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">{genTotals.conversions.toLocaleString('fr-FR')}</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Événements buffer</dt>
                  <dd className="font-mono tabular-nums">{eventsBuffer.length}</dd>
                </div>
              </dl>
            </div>

            {/* GA4 Official Column */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">Google Analytics 4</h2>
                <button
                  type="button"
                  onClick={() => setSelectedLineage('gsc_api')}
                  className="text-[11px] font-mono text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  ga4_api · officiel
                </button>
              </div>
              {ga4Report ? (
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Utilisateurs actifs (30j)</dt>
                    <dd className="font-mono font-semibold tabular-nums">{ga4Report.metrics.activeUsers.toLocaleString('fr-FR')}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Sessions GA4</dt>
                    <dd className="font-mono font-semibold tabular-nums">{ga4Report.metrics.sessions.toLocaleString('fr-FR')}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Vues d’écran / page</dt>
                    <dd className="font-mono font-semibold tabular-nums">{ga4Report.metrics.screenPageViews.toLocaleString('fr-FR')}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Conversions GA4</dt>
                    <dd className="font-mono font-semibold tabular-nums">{ga4Report.metrics.conversions.toLocaleString('fr-FR')}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Propriété interrogée</dt>
                    <dd className="font-mono">{ga4Report.propertyId}</dd>
                  </div>
                </dl>
              ) : (
                <div className="py-10 text-center text-xs text-slate-500 space-y-2">
                  <p>Aucune mesure GA4 chargée pour cette session.</p>
                  <p className="font-mono text-[11px]">Aucune valeur estimée ou simulée substituée.</p>
                </div>
              )}
            </div>

            {/* Methodological Diagnostic */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-600" />
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">Diagnostic des écarts</h2>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-3 leading-relaxed">
                {adblockDeltaPct !== null ? (
                  <p>
                    Écart sessions Genuis vs GA4 :{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {adblockDeltaPct > 0 ? `+${adblockDeltaPct}%` : `${adblockDeltaPct}%`}
                    </span>
                    . Un écart positif reflète généralement la récupération des visiteurs équipés de bloqueurs de cookies tiers.
                  </p>
                ) : (
                  <p>
                    Chargez votre propriété GA4 pour calculer l’écart exact (<span className="font-mono">ga4_discrepancy_delta</span>) lié au consentement et aux adblockers.
                  </p>
                )}
                <p>
                  <strong className="text-slate-900 dark:text-white">Règle V3.0 :</strong> Les conversions Genuis (<span className="font-mono">observed_tracker</span>) et GA4 (<span className="font-mono">ga4_api</span>) restent toujours séparées pour éviter tout double comptage.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* SEARCH CONSOLE VS BING VS YANDEX VS GENUIS MATRIX */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Matrice Comparative Search : Google Search Console · Bing · Yandex · Genuis SERP
            </h2>
            <span className="text-xs font-mono text-slate-500">multi-moteurs explicite</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-5 font-medium">Source</th>
                  <th className="py-3 px-4 font-medium">Provenance</th>
                  <th className="py-3 px-4 font-medium">Statut API</th>
                  <th className="py-3 px-4 font-medium text-right">Requêtes / Obs.</th>
                  <th className="py-3 px-5 font-medium text-right">Position moyenne observée</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                <tr>
                  <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">Google Search Console</td>
                  <td className="py-3 px-4 font-mono text-teal-700 dark:text-teal-400">gsc_api</td>
                  <td className="py-3 px-4 font-mono">{connectors?.gsc.connected ? 'Connecté (officiel)' : 'Non connecté'}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{gscReport ? gscReport.queries.length : '—'}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">{avgGscPos ?? '—'}</td>
                </tr>
                <tr>
                  <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">Bing Webmaster Tools</td>
                  <td className="py-3 px-4 font-mono text-teal-700 dark:text-teal-400">bing_api</td>
                  <td className="py-3 px-4 font-mono">{connectors?.bing.configured ? 'Configuré (officiel)' : 'Clé requise'}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{bingReport ? bingReport.queries.length : '—'}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">
                    {bingReport && bingReport.queries.length > 0
                      ? (bingReport.queries.reduce((s, q) => s + q.position, 0) / bingReport.queries.length).toFixed(1)
                      : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">Yandex Webmaster</td>
                  <td className="py-3 px-4 font-mono text-indigo-700 dark:text-indigo-400">yandex_api</td>
                  <td className="py-3 px-4 font-mono">{connectors?.yandex.configured ? 'Configuré (officiel)' : 'Optionnel'}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{yandexCount !== null ? `${yandexCount} hôtes` : '—'}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">
                    {yandexSerps.length ? `#${(yandexSerps.reduce((s, o) => s + (o.position || 0), 0) / yandexSerps.length).toFixed(1)}` : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">Genuis SERP Tracker (Google & Bing)</td>
                  <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">serp_probe</td>
                  <td className="py-3 px-4 font-mono text-emerald-600">Actif autonome</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{keywords.length} mots-clés · {serpObservations.length} obs.</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">
                    {googleSerps.length
                      ? `G #${(googleSerps.reduce((s, o) => s + (o.position || 0), 0) / googleSerps.length).toFixed(1)}`
                      : bingSerps.length
                        ? `B #${(bingSerps.reduce((s, o) => s + (o.position || 0), 0) / bingSerps.length).toFixed(1)}`
                        : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mandatory Data Lineage Glossary Drawer */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-teal-600" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Référentiel Data Lineage obligatoire (Provenance des métriques)
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(DATA_LINEAGE_DESC) as DataSourceTag[]).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedLineage(tag)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition-colors ${
                selectedLineage === tag
                  ? 'border-teal-600 bg-teal-600/10 text-teal-700 dark:text-teal-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
          <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
          <span>
            <strong className="font-mono">{DATA_LINEAGE_DESC[selectedLineage].label}</strong> — {DATA_LINEAGE_DESC[selectedLineage].desc}
          </span>
        </div>
      </div>
    </div>
  );
};
