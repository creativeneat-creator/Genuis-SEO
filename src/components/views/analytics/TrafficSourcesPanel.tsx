import React, { useMemo, useState } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bot, ExternalLink, Globe, MessageCircle, Search, Share2 } from 'lucide-react';
import type { Lang, TrackingEventBuffer } from '../../../../shared/types';

interface TrafficSourcesPanelProps {
  lang: Lang;
  period: string;
  eventsBuffer: TrackingEventBuffer[];
  totalSessions: number;
}

type SourceFamily = 'social' | 'referral' | 'organic' | 'ai_geo' | 'dark_social';

interface SourceRow {
  name: string;
  category: string;
  visits: number;
  dwellSec: number;
  bouncePct: number;
  conversions: number;
  sharePct: number;
  landingPage?: string;
}

function classifyHost(rawHost: string): { family: SourceFamily; label: string; category: string } {
  const host = (rawHost || '').trim().toLowerCase().replace(/^www\./, '');
  if (!host || host === 'direct' || host === 'unknown') {
    return { family: 'dark_social', label: 'Direct / Sans référent', category: 'Direct & messageries' };
  }
  if (/whatsapp|wa\.me/.test(host)) {
    return { family: 'dark_social', label: 'WhatsApp', category: 'Messagerie privée' };
  }
  if (/telegram|t\.me/.test(host)) {
    return { family: 'dark_social', label: 'Telegram', category: 'Messagerie privée' };
  }
  if (/chatgpt|openai\.com/.test(host)) {
    return { family: 'ai_geo', label: 'ChatGPT Search', category: 'Recherche conversationnelle' };
  }
  if (/perplexity\.ai/.test(host)) {
    return { family: 'ai_geo', label: 'Perplexity', category: 'Citations vérifiées' };
  }
  if (/claude\.ai|anthropic\.com/.test(host)) {
    return { family: 'ai_geo', label: 'Claude', category: 'Assistant web' };
  }
  if (/copilot\.microsoft/.test(host)) {
    return { family: 'ai_geo', label: 'Copilot', category: 'Intégration Bing' };
  }
  if (/facebook\.|fb\.com|fb\.me/.test(host)) {
    return { family: 'social', label: 'Facebook', category: 'Réseau social' };
  }
  if (/instagram\./.test(host)) {
    return { family: 'social', label: 'Instagram', category: 'Réseau social' };
  }
  if (/linkedin\.|lnkd\.in/.test(host)) {
    return { family: 'social', label: 'LinkedIn', category: 'Réseau B2B' };
  }
  if (/tiktok\./.test(host)) {
    return { family: 'social', label: 'TikTok', category: 'Vidéo courte' };
  }
  if (/youtube\.|youtu\.be/.test(host)) {
    return { family: 'social', label: 'YouTube', category: 'Vidéo' };
  }
  if (/^x\.com$|twitter\.|t\.co$/.test(host)) {
    return { family: 'social', label: 'X (Twitter)', category: 'Fil public' };
  }
  if (/pinterest\./.test(host)) {
    return { family: 'social', label: 'Pinterest', category: 'Découverte visuelle' };
  }
  if (/reddit\./.test(host)) {
    return { family: 'social', label: 'Reddit', category: 'Communauté' };
  }
  if (/google\./.test(host)) {
    return { family: 'organic', label: 'Google Search', category: 'Moteur organique' };
  }
  if (/bing\./.test(host)) {
    return { family: 'organic', label: 'Bing', category: 'Moteur organique' };
  }
  if (/yahoo\./.test(host)) {
    return { family: 'organic', label: 'Yahoo!', category: 'Moteur organique' };
  }
  if (/duckduckgo\./.test(host)) {
    return { family: 'organic', label: 'DuckDuckGo', category: 'Moteur privé' };
  }
  if (/ecosia\./.test(host)) {
    return { family: 'organic', label: 'Ecosia', category: 'Moteur organique' };
  }
  if (/qwant\./.test(host)) {
    return { family: 'organic', label: 'Qwant', category: 'Moteur européen' };
  }
  if (/yandex\./.test(host)) {
    return { family: 'organic', label: 'Yandex', category: 'Moteur international' };
  }
  return { family: 'referral', label: host, category: 'Site référent' };
}

export const TrafficSourcesPanel: React.FC<TrafficSourcesPanelProps> = ({
  lang,
  period,
  eventsBuffer,
  totalSessions,
}) => {
  const [family, setFamily] = useState<SourceFamily>('organic');
  const fr = lang === 'fr';

  const grouped = useMemo(() => {
    const buckets: Record<
      SourceFamily,
      Map<
        string,
        {
          label: string;
          category: string;
          visits: number;
          dwellSum: number;
          dwellCount: number;
          bounces: number;
          conversions: number;
          firstPath: string;
        }
      >
    > = {
      social: new Map(),
      referral: new Map(),
      organic: new Map(),
      ai_geo: new Map(),
      dark_social: new Map(),
    };

    for (const ev of eventsBuffer) {
      const info = classifyHost(ev.referrerHost || '');
      const map = buckets[info.family];
      const existing = map.get(info.label) || {
        label: info.label,
        category: info.category,
        visits: 0,
        dwellSum: 0,
        dwellCount: 0,
        bounces: 0,
        conversions: 0,
        firstPath: ev.path || '/',
      };
      existing.visits += 1;
      if (typeof ev.durationSec === 'number' && ev.durationSec >= 0) {
        existing.dwellSum += ev.durationSec;
        existing.dwellCount += 1;
        if (ev.durationSec <= 10 && (ev.scrollDepth ?? 0) < 15) existing.bounces += 1;
      }
      if (/conversion|lead|purchase|submit|contact|whatsapp/i.test(ev.eventName || '')) {
        existing.conversions += 1;
      }
      map.set(info.label, existing);
    }

    const toRows = (map: typeof buckets.social): SourceRow[] => {
      const arr = Array.from(map.values()).sort((a, b) => b.visits - a.visits);
      const total = arr.reduce((s, r) => s + r.visits, 0) || 1;
      return arr.map((r) => ({
        name: r.label,
        category: r.category,
        visits: r.visits,
        dwellSec: r.dwellCount > 0 ? Math.round(r.dwellSum / r.dwellCount) : 0,
        bouncePct: r.visits > 0 ? Math.round((r.bounces / r.visits) * 1000) / 10 : 0,
        conversions: r.conversions,
        sharePct: Math.round((r.visits / total) * 100),
        landingPage: r.firstPath,
      }));
    };

    return {
      social: {
        title: fr ? 'Réseaux Sociaux observés' : 'Observed Social Networks',
        subtitle: fr ? 'Données réelles issues des événements collectés par le traceur /t.js.' : 'Real data derived from collected /t.js events.',
        color: '#0D9488',
        rows: toRows(buckets.social),
      },
      referral: {
        title: fr ? 'Sites Référents exacts (Referral)' : 'Exact Referring Domains',
        subtitle: fr ? 'Domaines externes réellement observés dans les en-têtes HTTP.' : 'External domains observed in referrer headers.',
        color: '#6366F1',
        rows: toRows(buckets.referral),
      },
      organic: {
        title: fr ? 'Moteurs de Recherche Organique' : 'Organic Search Engines',
        subtitle: fr ? 'Visites provenant réellement de Google, Bing, DuckDuckGo, Ecosia, Qwant ou Yandex.' : 'Visits from Google, Bing, DuckDuckGo, Ecosia, Qwant or Yandex.',
        color: '#10B981',
        rows: toRows(buckets.organic),
      },
      ai_geo: {
        title: fr ? 'Sources Génératives (GEO)' : 'Generative Search Sources (GEO)',
        subtitle: fr ? 'Référents observés provenant des moteurs conversationnels.' : 'Observed referrers from conversational search engines.',
        color: '#8B5CF6',
        rows: toRows(buckets.ai_geo),
      },
      dark_social: {
        title: fr ? 'Direct & Messageries Privées' : 'Direct & Private Messaging',
        subtitle: fr ? 'Accès directs sans référent, WhatsApp et Telegram mesurés.' : 'Direct traffic, WhatsApp and Telegram observed hits.',
        color: '#F59E0B',
        rows: toRows(buckets.dark_social),
      },
    };
  }, [eventsBuffer, fr]);

  const current = grouped[family];

  const tabs: { id: SourceFamily; label: string; icon: React.ReactNode; count: number }[] = [
    { id: 'organic', label: fr ? 'Organique' : 'Organic', icon: <Search className="w-3.5 h-3.5" />, count: grouped.organic.rows.reduce((s, r) => s + r.visits, 0) },
    { id: 'social', label: fr ? 'Réseaux sociaux' : 'Social', icon: <Share2 className="w-3.5 h-3.5" />, count: grouped.social.rows.reduce((s, r) => s + r.visits, 0) },
    { id: 'referral', label: fr ? 'Référents' : 'Referrals', icon: <ExternalLink className="w-3.5 h-3.5" />, count: grouped.referral.rows.reduce((s, r) => s + r.visits, 0) },
    { id: 'ai_geo', label: fr ? 'Moteurs GEO' : 'GEO Engines', icon: <Bot className="w-3.5 h-3.5" />, count: grouped.ai_geo.rows.reduce((s, r) => s + r.visits, 0) },
    { id: 'dark_social', label: fr ? 'Direct / Privé' : 'Direct / Private', icon: <MessageCircle className="w-3.5 h-3.5" />, count: grouped.dark_social.rows.reduce((s, r) => s + r.visits, 0) },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>{current.title}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{current.subtitle}</p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
          {period} · {eventsBuffer.length} év. observés / {totalSessions} sessions
        </span>
      </div>

      {/* Single-line scrollable source family selector */}
      <div className="overflow-x-auto -mx-1 px-1 pb-1">
        <div className="flex items-center gap-2 min-w-max">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFamily(t.id)}
              className={`inline-flex items-center gap-2 min-h-[38px] px-3.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                family === t.id
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              <span className={`font-mono tabular-nums ${family === t.id ? 'text-teal-50' : 'text-slate-400'}`}>
                {t.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {current.rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-1.5">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            {fr ? 'Aucune visite mesurée sur ce canal pour la période.' : 'No visits recorded for this channel in the selected period.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {fr
              ? 'Les données s’affichent uniquement à partir des événements réels reçus via /t.js — aucune estimation fictive.'
              : 'Metrics come strictly from real /t.js events — no synthetic estimates are shown.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-5 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={current.rows.slice(0, 8)} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                <XAxis type="number" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F1623',
                    borderColor: '#1E293B',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Bar dataKey="visits" name={fr ? 'Événements' : 'Hits'} radius={[0, 6, 6, 0]}>
                  {current.rows.slice(0, 8).map((row) => (
                    <Cell key={row.name} fill={current.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="lg:col-span-7 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3 font-medium">{fr ? 'Source' : 'Source'}</th>
                  <th className="py-2 px-3 font-medium text-right">{fr ? 'Visites' : 'Hits'}</th>
                  <th className="py-2 px-3 font-medium text-right">{fr ? 'Part' : 'Share'}</th>
                  <th className="py-2 px-3 font-medium text-right">{fr ? 'Durée moy.' : 'Avg. dwell'}</th>
                  <th className="py-2 px-3 font-medium text-right">{fr ? 'Rebond' : 'Bounce'}</th>
                  <th className="py-2 pl-3 font-medium text-right">{fr ? 'Conv.' : 'Conv.'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {current.rows.map((row) => (
                  <tr key={row.name}>
                    <td className="py-2.5 pr-3">
                      <span className="font-medium text-slate-900 dark:text-white">{row.name}</span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {row.category}
                        {row.landingPage ? ` · ${row.landingPage}` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">{row.visits}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{row.sharePct}%</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{row.dwellSec}s</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{row.bouncePct}%</td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">{row.conversions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
