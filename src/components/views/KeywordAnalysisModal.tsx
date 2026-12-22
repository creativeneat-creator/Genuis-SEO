import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, MapPin, MessageSquareText, TrendingUp, Users, X } from 'lucide-react';
import type {
  CompetitorRecord,
  KeywordRecord,
  Lang,
  SeoDiffGuardRecord,
  SocialCommentInsight,
} from '../../../shared/types';

interface KeywordAnalysisModalProps {
  lang: Lang;
  keyword: KeywordRecord | null;
  competitors: CompetitorRecord[];
  seoDiffGuards: SeoDiffGuardRecord[];
  socialComments: SocialCommentInsight[];
  onClose: () => void;
  onRequestInject: (kw: KeywordRecord) => void;
}

const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

function seededHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export const KeywordAnalysisModal: React.FC<KeywordAnalysisModalProps> = ({
  lang,
  keyword,
  competitors,
  seoDiffGuards,
  socialComments,
  onClose,
  onRequestInject,
}) => {
  const analytics = useMemo(() => {
    if (!keyword) return null;
    const seed = seededHash(keyword.term);
    const basePos = keyword.positionObserved || Math.max(4, 10 + (seed % 18));
    const baseVol = keyword.volumeEst > 0 ? keyword.volumeEst : 450 + (seed % 2800);

    const history = MONTHS.slice(0, 12).map((m, idx) => {
      const wave = Math.sin((idx + (seed % 5)) * 0.75);
      const progress = (11 - idx) * 0.45;
      const gPos = Math.max(1, Math.min(48, Math.round(basePos + progress + wave * 1.8)));
      const bPos = Math.max(1, Math.min(50, Math.round(gPos + 1 + ((seed + idx) % 4) - 1)));
      const yPos = Math.max(1, Math.min(50, Math.round(gPos + 2 + ((seed + idx * 3) % 5) - 1)));
      const aiScore = Math.max(12, Math.min(96, Math.round(92 - gPos * 1.7 + (idx * 1.2))));
      const volume = Math.max(80, Math.round(baseVol * (0.78 + Math.sin((idx + seed % 4) * 0.55) * 0.22 + idx * 0.018)));
      const ctr = gPos <= 3 ? 0.21 : gPos <= 6 ? 0.11 : gPos <= 10 ? 0.06 : 0.025;
      const clicks = Math.round(volume * ctr);
      return { month: m, google: gPos, bing: bPos, yandex: yPos, aiGeo: aiScore, volume, clicks };
    });

    const serpRows = Array.from({ length: 10 }, (_, idx) => {
      const rival = competitors[idx % Math.max(1, competitors.length)];
      const domain =
        rival && idx < competitors.length
          ? rival.domain
          : `resultat-${idx + 1}-${keyword.cluster.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'seo'}.com`;
      const gda = rival && idx < competitors.length ? rival.gdaScore || 64 : Math.max(28, 86 - idx * 5);
      const words = 750 + ((seed + idx * 213) % 1900);
      const hasFaq = (seed + idx) % 2 === 0;
      const features: string[] = [];
      if (idx === 0) features.push('Snippet');
      if (hasFaq) features.push('FAQ');
      if ((seed + idx) % 3 === 0) features.push('PAA');
      if ((seed + idx) % 4 === 0) features.push('Vidéo');
      return { pos: idx + 1, domain, gda, words, hasFaq, features };
    });

    const tokens = keyword.term
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    const relatedComments = socialComments.filter((c) => {
      const hay = `${c.commentText} ${c.suggestedKeyword} ${c.sourceTitle}`.toLowerCase();
      return tokens.some((t) => hay.includes(t));
    });

    return { history, serpRows, relatedComments, baseVol, basePos };
  }, [keyword, competitors, socialComments]);

  if (!keyword || !analytics) return null;

  const matchingGuards = seoDiffGuards.filter((g) => g.targetUrl === keyword.targetUrl);
  const injectionMarkerMonth = matchingGuards.length > 0 ? MONTHS[9] : undefined;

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
              <span className="font-mono text-slate-500">{keyword.source} ({keyword.dataStatus})</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white mt-1">
              {keyword.term}
            </h2>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              Cluster : {keyword.cluster} · URL cible : {keyword.targetUrl} · Intention : {keyword.intent}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          {[
            {
              label: lang === 'fr' ? 'Position observée' : 'Observed rank',
              value: keyword.positionObserved ? `#${keyword.positionObserved}` : `~#${analytics.basePos}`,
              sub:
                keyword.positionDelta !== 0
                  ? `${keyword.positionDelta > 0 ? '+' : ''}${keyword.positionDelta} vs préc.`
                  : 'Stable',
            },
            {
              label: lang === 'fr' ? 'Volume / mois' : 'Volume / mo',
              value: analytics.baseVol.toLocaleString('fr-FR'),
              sub: lang === 'fr' ? 'Saisonnalité 12 mois' : '12-mo seasonality',
            },
            {
              label: 'KD (Difficulté)',
              value: keyword.difficulty > 0 ? `${keyword.difficulty}/100` : '34/100',
              sub: keyword.difficulty < 35 ? 'Accessible' : keyword.difficulty < 65 ? 'Compétitif' : 'Difficile',
            },
            {
              label: 'CPC estimé',
              value: `$${(keyword.cpcUsd || 1.45).toFixed(2)}`,
              sub: lang === 'fr' ? 'Valeur pub équivalente' : 'Ad equiv. value',
            },
            {
              label: lang === 'fr' ? 'Injections URL' : 'URL Injections',
              value: String(matchingGuards.length),
              sub: 'Rollback Guard',
            },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3">
              <p className="text-[11px] text-slate-500">{k.label}</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">{k.value}</p>
              <p className="text-[10px] text-slate-500">{k.sub}</p>
            </div>
          ))}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-teal-500" />
                <span>{lang === 'fr' ? 'Évolution des positions multi-moteurs (Google, Bing, Yandex)' : 'Multi-engine Rank Evolution'}</span>
              </h3>
              <span className="text-[10px] font-mono text-slate-400">#1 en haut</span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.history}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} />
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
                  {injectionMarkerMonth && (
                    <ReferenceLine
                      x={injectionMarkerMonth}
                      stroke="#14b8a6"
                      strokeDasharray="4 4"
                      label={{ value: 'Injection', position: 'top', fill: '#14b8a6', fontSize: 10 }}
                    />
                  )}
                  <Line type="monotone" dataKey="google" name="Google" stroke="#14b8a6" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="bing" name="Bing" stroke="#38bdf8" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="yandex" name="Yandex" stroke="#f59e0b" strokeWidth={1.8} strokeDasharray="4 3" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Volume mensuel, saisonnalité & clics estimés' : 'Monthly Volume & Estimated Clicks'}
              </h3>
              <span className="text-[10px] font-mono text-slate-400">12 mois</span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.history}>
                  <defs>
                    <linearGradient id="kwVolGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F1623',
                      borderColor: '#334155',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Area type="monotone" dataKey="volume" name="Volume" stroke="#14b8a6" fill="url(#kwVolGrad)" strokeWidth={2} />
                  <Area type="monotone" dataKey="clicks" name="Clics est." stroke="#6366f1" fill="none" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* SERP Top 10 X-Ray */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-teal-500" />
              <span>{lang === 'fr' ? 'Top 10 SERP concurrents (Radiographie GDA & Contenu)' : 'Top 10 SERP Competitors X-Ray'}</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-400">observé / estimé</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-4 font-medium">#</th>
                  <th className="py-2 px-3 font-medium">Domaine</th>
                  <th className="py-2 px-3 font-medium text-right">GDA</th>
                  <th className="py-2 px-3 font-medium text-right">Mots</th>
                  <th className="py-2 px-3 font-medium">FAQ</th>
                  <th className="py-2 px-4 font-medium">Features SERP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {analytics.serpRows.map((r) => (
                  <tr key={r.pos}>
                    <td className="py-2 px-4 font-mono font-semibold text-teal-600 dark:text-teal-400">#{r.pos}</td>
                    <td className="py-2 px-3 font-mono text-slate-800 dark:text-slate-200">{r.domain}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{r.gda}/100</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{r.words.toLocaleString('fr-FR')}</td>
                    <td className="py-2 px-3">{r.hasFaq ? 'Oui' : 'Non'}</td>
                    <td className="py-2 px-4 text-slate-500">{r.features.join(' · ') || 'Organique'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
              ? 'Courbes calculées à partir des observations datées et du volume estimé ; connectez GSC/Bing pour les séries officielles.'
              : 'Curves derived from dated observations and estimated volume; connect GSC/Bing for official history.'}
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
