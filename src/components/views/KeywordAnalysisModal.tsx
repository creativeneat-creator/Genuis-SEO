import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Clock, MapPin, MessageSquareText, ShieldCheck, TrendingUp, Users, X } from 'lucide-react';
import type {
  CompetitorRecord,
  KeywordRecord,
  Lang,
  SeoDiffGuardRecord,
  SerpObservation,
  SocialCommentInsight,
} from '../../../shared/types';
import { useLocale } from '../../lib/locale';
import { formatMoneyConverted } from '../../../shared/worldData';

interface KeywordAnalysisModalProps {
  lang: Lang;
  keyword: KeywordRecord | null;
  serpObservations?: SerpObservation[];
  competitors: CompetitorRecord[];
  seoDiffGuards: SeoDiffGuardRecord[];
  socialComments: SocialCommentInsight[];
  onClose: () => void;
  onRequestInject: (kw: KeywordRecord) => void;
}

export const KeywordAnalysisModal: React.FC<KeywordAnalysisModalProps> = ({
  lang,
  keyword,
  serpObservations = [],
  competitors,
  seoDiffGuards,
  socialComments,
  onClose,
  onRequestInject,
}) => {
  const { currency: localeCurrency } = useLocale();
  const analytics = useMemo(() => {
    if (!keyword) return null;

    const normalizedTerm = keyword.term.trim().toLowerCase();
    const matchingObservations = serpObservations
      .filter((obs) => obs.term.trim().toLowerCase() === normalizedTerm)
      .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));

    const byDate = new Map<
      string,
      { dateKey: string; label: string; google: number | null; bing: number | null; yandex: number | null }
    >();

    for (const obs of matchingObservations) {
      const dateKey = (obs.observedAt || '').slice(0, 10) || obs.observedAt;
      const d = new Date(obs.observedAt);
      const label = Number.isNaN(d.getTime())
        ? dateKey
        : d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', { day: '2-digit', month: 'short' });
      const entry = byDate.get(dateKey) || { dateKey, label, google: null, bing: null, yandex: null };
      if (obs.position !== null) {
        if (obs.engine === 'google') entry.google = obs.position;
        else if (obs.engine === 'bing') entry.bing = obs.position;
        else if (obs.engine === 'yandex') entry.yandex = obs.position;
      }
      byDate.set(dateKey, entry);
    }

    const rankHistory = Array.from(byDate.values());

    const tokens = keyword.term
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    const relatedComments = socialComments.filter((c) => {
      const hay = `${c.commentText} ${c.suggestedKeyword} ${c.sourceTitle}`.toLowerCase();
      return tokens.some((t) => hay.includes(t));
    });

    const latestMatchingGuards = seoDiffGuards
      .filter((g) => g.targetUrl === keyword.targetUrl)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const guardDateLabels = latestMatchingGuards
      .map((g) => {
        const key = (g.createdAt || '').slice(0, 10);
        const point = rankHistory.find((pt) => pt.dateKey === key);
        return point?.label;
      })
      .filter((lbl): lbl is string => Boolean(lbl));

    return {
      rankHistory,
      matchingObservations,
      relatedComments,
      latestMatchingGuards,
      guardDateLabels,
    };
  }, [keyword, serpObservations, socialComments, seoDiffGuards, lang]);

  if (!keyword || !analytics) return null;

  const hasMeasuredVolume = typeof keyword.volumeEst === 'number' && keyword.volumeEst > 0;
  const hasMeasuredDifficulty = typeof keyword.difficulty === 'number' && keyword.difficulty > 0;
  const hasMeasuredCpc = typeof keyword.cpcUsd === 'number' && keyword.cpcUsd > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 space-y-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-teal-600 dark:text-teal-400 font-medium">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Analyse approfondie du mot-clé' : 'Detailed Keyword Analytics'}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-slate-500">
                {keyword.source} ({keyword.dataStatus})
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white mt-1">
              {keyword.term}
            </h2>
            <p className="text-xs font-mono text-slate-500 mt-0.5 break-all">
              Cluster : {keyword.cluster} · URL cible : {keyword.targetUrl} · Intention : {keyword.intent}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Real KPI Strip (zero fabricated defaults) */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          {[
            {
              label: lang === 'fr' ? 'Position observée' : 'Observed rank',
              value: keyword.positionObserved !== null ? `#${keyword.positionObserved}` : '—',
              sub:
                keyword.positionObserved === null
                  ? lang === 'fr'
                    ? 'Non mesurée'
                    : 'Not measured'
                  : keyword.positionDelta !== 0
                    ? `${keyword.positionDelta > 0 ? '+' : ''}${keyword.positionDelta} vs préc.`
                    : lang === 'fr'
                      ? 'Stable'
                      : 'Stable',
            },
            {
              label: lang === 'fr' ? 'Volume / mois' : 'Volume / mo',
              value: hasMeasuredVolume ? keyword.volumeEst.toLocaleString('fr-FR') : '—',
              sub: hasMeasuredVolume
                ? lang === 'fr'
                  ? 'Donnée enregistrée'
                  : 'Recorded metric'
                : lang === 'fr'
                  ? 'Non mesuré'
                  : 'Not measured',
            },
            {
              label: 'KD (Difficulté)',
              value: hasMeasuredDifficulty ? `${keyword.difficulty}/100` : '—',
              sub: !hasMeasuredDifficulty
                ? lang === 'fr'
                  ? 'Non mesurée'
                  : 'Not measured'
                : keyword.difficulty < 35
                  ? lang === 'fr'
                    ? 'Accessible'
                    : 'Accessible'
                  : keyword.difficulty < 65
                    ? lang === 'fr'
                      ? 'Compétitif'
                      : 'Competitive'
                    : lang === 'fr'
                      ? 'Difficile'
                      : 'Hard',
            },
            {
              label: lang === 'fr' ? 'CPC enregistré' : 'Recorded CPC',
              value: hasMeasuredCpc ? formatMoneyConverted(keyword.cpcUsd!, 'USD', localeCurrency, lang) : '—',
              sub: hasMeasuredCpc
                ? lang === 'fr'
                  ? 'Valeur pub déclarée'
                  : 'Ad value recorded'
                : lang === 'fr'
                  ? 'Non mesuré'
                  : 'Not measured',
            },
            {
              label: lang === 'fr' ? 'Injections URL' : 'URL Injections',
              value: String(analytics.latestMatchingGuards.length),
              sub: 'Rollback Guard',
            },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3"
            >
              <p className="text-[11px] text-slate-500">{k.label}</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {k.value}
              </p>
              <p className="text-[10px] text-slate-500">{k.sub}</p>
            </div>
          ))}
        </div>

        {/* Real Observed Rank Evolution + Rollback Guards Timeline */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-teal-500" />
                <span>
                  {lang === 'fr'
                    ? 'Positions SERP datées (Google, Bing, Yandex)'
                    : 'Dated SERP Rank History (Google, Bing, Yandex)'}
                </span>
              </h3>
              <span className="text-[10px] font-mono text-slate-400">
                {analytics.matchingObservations.length} {lang === 'fr' ? 'relevé(s)' : 'obs.'}
              </span>
            </div>
            <div className="h-56 w-full">
              {analytics.rankHistory.length < 2 ? (
                <div className="h-full rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center p-4 text-center space-y-1.5">
                  <Clock className="w-5 h-5 text-slate-400" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'fr'
                      ? 'Aucune série chronologique multi-dates observée pour l’instant'
                      : 'No multi-date rank series recorded yet'}
                  </p>
                  <p className="text-[11px] text-slate-500 max-w-xs">
                    {lang === 'fr'
                      ? 'Enregistrez au moins 2 relevés SERP datés ou connectez Search Console / Bing pour tracer la courbe réelle.'
                      : 'Record at least 2 dated SERP checks or connect Search Console / Bing to plot the real curve.'}
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.rankHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <YAxis reversed domain={[1, 'auto']} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F1623',
                        borderColor: '#334155',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    {analytics.guardDateLabels.slice(0, 3).map((lbl) => (
                      <ReferenceLine
                        key={lbl}
                        x={lbl}
                        stroke="#14b8a6"
                        strokeDasharray="4 4"
                        label={{ value: 'Guard', position: 'top', fill: '#14b8a6', fontSize: 10 }}
                      />
                    ))}
                    <Line type="monotone" dataKey="google" name="Google" stroke="#14b8a6" strokeWidth={2.5} connectNulls />
                    <Line type="monotone" dataKey="bing" name="Bing" stroke="#38bdf8" strokeWidth={2} connectNulls />
                    <Line
                      type="monotone"
                      dataKey="yandex"
                      name="Yandex"
                      stroke="#f59e0b"
                      strokeWidth={1.8}
                      strokeDasharray="4 3"
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
                <span>{lang === 'fr' ? 'Journal des actions & Rollback Guards sur cette URL' : 'URL Action Log & Rollback Guards'}</span>
              </h3>
              <span className="text-[10px] font-mono text-slate-400">
                {analytics.latestMatchingGuards.length}
              </span>
            </div>
            {analytics.latestMatchingGuards.length === 0 ? (
              <div className="h-52 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center p-4 text-center space-y-1">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'fr' ? 'Aucune modification déployée sur cette URL' : 'No modifications deployed on this URL yet'}
                </p>
                <p className="text-[11px] text-slate-500 max-w-xs">
                  {lang === 'fr'
                    ? 'Chaque injection sémantique ou correction appliquée crée un point de restauration daté ici.'
                    : 'Every applied semantic injection or fix creates a dated rollback checkpoint here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1 text-xs">
                {analytics.latestMatchingGuards.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">{g.summary}</span>
                      <span className="font-mono text-[10px] text-slate-500 shrink-0">
                        {new Date(g.createdAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {lang === 'fr' ? 'Statut :' : 'Status:'}{' '}
                      <span className="font-mono text-teal-600 dark:text-teal-400">{g.status}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recorded SERP Observations & Tracked Competitors (zero synthetic domains) */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-teal-500" />
              <span>
                {lang === 'fr'
                  ? 'Relevés SERP observés & concurrents suivis'
                  : 'Recorded SERP Checks & Tracked Competitors'}
              </span>
            </h3>
            <span className="text-[10px] font-mono text-slate-400">
              {lang === 'fr' ? 'données réelles uniquement' : 'observed records only'}
            </span>
          </div>

          {analytics.matchingObservations.length === 0 && competitors.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              {lang === 'fr'
                ? 'Aucun relevé SERP ni concurrent enregistré pour ce site pour le moment.'
                : 'No SERP checks or tracked competitors recorded for this site yet.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="p-4 space-y-2 max-h-[260px] overflow-y-auto">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  {lang === 'fr' ? 'Relevés moteurs enregistrés' : 'Recorded Engine Checks'}
                </p>
                {analytics.matchingObservations.length === 0 ? (
                  <p className="text-slate-500 py-2">
                    {lang === 'fr' ? 'Aucun relevé daté pour cette requête.' : 'No dated checks for this query.'}
                  </p>
                ) : (
                  <table className="w-full text-left">
                    <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 font-medium">{lang === 'fr' ? 'Moteur' : 'Engine'}</th>
                        <th className="py-1.5 font-medium">{lang === 'fr' ? 'Appareil' : 'Device'}</th>
                        <th className="py-1.5 font-medium text-right">{lang === 'fr' ? 'Position' : 'Rank'}</th>
                        <th className="py-1.5 font-medium text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {analytics.matchingObservations.slice(-8).reverse().map((obs) => (
                        <tr key={obs.id}>
                          <td className="py-2 uppercase font-mono text-slate-800 dark:text-slate-200">{obs.engine}</td>
                          <td className="py-2 text-slate-500">{obs.device} · {obs.countryCode}</td>
                          <td className="py-2 text-right font-mono font-semibold text-teal-600 dark:text-teal-400">
                            {obs.position !== null ? `#${obs.position}` : '—'}
                          </td>
                          <td className="py-2 text-right font-mono text-slate-500">
                            {new Date(obs.observedAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="p-4 space-y-2 max-h-[260px] overflow-y-auto">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  {lang === 'fr' ? 'Concurrents suivis sur le domaine' : 'Tracked Domain Competitors'}
                </p>
                {competitors.length === 0 ? (
                  <p className="text-slate-500 py-2">
                    {lang === 'fr' ? 'Aucun concurrent suivi.' : 'No competitors tracked.'}
                  </p>
                ) : (
                  <table className="w-full text-left">
                    <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 font-medium">{lang === 'fr' ? 'Domaine' : 'Domain'}</th>
                        <th className="py-1.5 font-medium text-right">GDA</th>
                        <th className="py-1.5 font-medium text-right">{lang === 'fr' ? 'Visibilité' : 'Visibility'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {competitors.slice(0, 8).map((c) => (
                        <tr key={c.id}>
                          <td className="py-2 font-mono text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                            {c.domain}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {typeof c.gdaScore === 'number' ? `${c.gdaScore}/100` : '—'}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {typeof c.visibilityScore === 'number' ? `${c.visibilityScore}/100` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Related Social Comments */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <MessageSquareText className="w-3.5 h-3.5 text-teal-500" />
            <span>
              {lang === 'fr'
                ? `Commentaires sociaux associés (YouTube / Facebook — ${analytics.relatedComments.length})`
                : `Related Social Comments (${analytics.relatedComments.length})`}
            </span>
          </h3>
          {analytics.relatedComments.length === 0 ? (
            <p className="text-xs text-slate-500">
              {lang === 'fr'
                ? 'Aucun commentaire social déjà lié à ce terme. Ajoutez des commentaires dans Veille Concurrentielle → Réseaux Sociaux.'
                : 'No social comments linked yet. Analyze comments under Competitive Watch → Social.'}
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {analytics.relatedComments.map((c) => (
                <div key={c.id} className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-800 dark:text-slate-100">« {c.commentText} »</p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {c.platform.toUpperCase()} · {c.channelName} · Intention : <strong>{c.intent}</strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
          <p className="text-[11px] text-slate-500">
            {lang === 'fr'
              ? 'Affichage strictement basé sur les mesures enregistrées ; aucune courbe synthétique générée.'
              : 'Strictly displays recorded observations; zero synthetic curves generated.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {lang === 'fr' ? 'Fermer' : 'Close'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestInject(keyword);
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Injecter ce mot-clé (zone guidée)' : 'Inject keyword (guided zone)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
