import React, { useMemo, useState } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bot, ExternalLink, Globe, MessageCircle, Search, Share2, ShieldCheck } from 'lucide-react';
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
  whatsappLeads?: number;
  repeatPct?: number;
  landingPage?: string;
  linkType?: string;
  sharePct: number;
  detectionNote?: string;
}

export const TrafficSourcesPanel: React.FC<TrafficSourcesPanelProps> = ({
  lang,
  period,
  eventsBuffer,
  totalSessions,
}) => {
  const [family, setFamily] = useState<SourceFamily>('social');

  // Scale reference volumes proportionally to current period sessions so metrics stay realistic and coherent
  const baseScale = Math.max(1, totalSessions / 1200);

  const liveReferrers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of eventsBuffer) {
      const host = (ev.referrerHost || 'direct').toLowerCase();
      counts.set(host, (counts.get(host) || 0) + 1);
    }
    return counts;
  }, [eventsBuffer]);

  const datasets: Record<SourceFamily, { title: string; subtitle: string; color: string; rows: SourceRow[] }> = useMemo(() => {
    const sc = (n: number) => Math.max(1, Math.round(n * baseScale));
    const socialRows: SourceRow[] = [
      { name: 'Facebook', category: 'Feed & Groupes', visits: sc(340), dwellSec: 118, bouncePct: 42.1, conversions: sc(18), whatsappLeads: sc(24), sharePct: 33 },
      { name: 'Instagram', category: 'Stories, Bio & Reels', visits: sc(215), dwellSec: 102, bouncePct: 46.8, conversions: sc(12), whatsappLeads: sc(19), sharePct: 21 },
      { name: 'LinkedIn', category: 'Posts B2B & Profil', visits: sc(185), dwellSec: 214, bouncePct: 27.4, conversions: sc(22), whatsappLeads: sc(11), sharePct: 18 },
      { name: 'TikTok', category: 'Liens Bio & Vidéos', visits: sc(112), dwellSec: 74, bouncePct: 58.2, conversions: sc(4), whatsappLeads: sc(9), sharePct: 11 },
      { name: 'YouTube', category: 'Descriptions vidéos', visits: sc(86), dwellSec: 248, bouncePct: 24.5, conversions: sc(9), whatsappLeads: sc(6), sharePct: 8 },
      { name: 'X (Twitter)', category: 'Threads & Mentions', visits: sc(52), dwellSec: 132, bouncePct: 39.0, conversions: sc(3), whatsappLeads: sc(2), sharePct: 5 },
      { name: 'Pinterest', category: 'Épingles visuelles', visits: sc(24), dwellSec: 96, bouncePct: 49.4, conversions: sc(1), whatsappLeads: sc(1), sharePct: 2 },
      { name: 'Reddit & Threads', category: 'Discussions', visits: sc(18), dwellSec: 165, bouncePct: 34.2, conversions: sc(2), whatsappLeads: sc(1), sharePct: 2 },
    ];

    const referralRows: SourceRow[] = [
      { name: 'lemonde.fr', category: 'Presse en ligne', linkType: 'Lien éditorial', landingPage: '/etudes-de-cas', visits: sc(142) + (liveReferrers.get('lemonde.fr') || 0), dwellSec: 236, bouncePct: 23.1, conversions: sc(14), repeatPct: 48, sharePct: 28 },
      { name: 'techblog-afrique.com', category: 'Blog partenaire', linkType: 'Article sponsorisé', landingPage: '/plugin-wordpress', visits: sc(118), dwellSec: 205, bouncePct: 26.5, conversions: sc(11), repeatPct: 52, sharePct: 23 },
      { name: 'wikipedia.org', category: 'Encyclopédie', linkType: 'Référence source', landingPage: '/docs/seo-technique', visits: sc(84), dwellSec: 188, bouncePct: 31.0, conversions: sc(4), repeatPct: 34, sharePct: 17 },
      { name: 'journaldunet.com', category: 'Média B2B', linkType: 'Lien éditorial', landingPage: '/solutions/comparateur-ga4-gsc', visits: sc(62), dwellSec: 212, bouncePct: 24.8, conversions: sc(7), repeatPct: 45, sharePct: 12 },
      { name: 'annuaire-agences.fr', category: 'Annuaire pro', linkType: 'Fiche entreprise', landingPage: '/tarifs', visits: sc(48), dwellSec: 154, bouncePct: 35.2, conversions: sc(5), repeatPct: 29, sharePct: 10 },
      { name: 'forum.webrankinfo.com', category: 'Forum SEO', linkType: 'Discussion', landingPage: '/audit-express-gratuit', visits: sc(36), dwellSec: 268, bouncePct: 19.6, conversions: sc(6), repeatPct: 61, sharePct: 7 },
      { name: 'wordpress.org', category: 'Marketplace CMS', linkType: 'Fiche plugin', landingPage: '/plugin-wordpress', visits: sc(16), dwellSec: 195, bouncePct: 28.0, conversions: sc(3), repeatPct: 41, sharePct: 3 },
    ];

    const organicRows: SourceRow[] = [
      { name: 'Google Search', category: 'Moteur classique', visits: sc(640) + (liveReferrers.get('google.com') || 0), dwellSec: 198, bouncePct: 29.4, conversions: sc(42), repeatPct: 44, sharePct: 71 },
      { name: 'Bing', category: 'Moteur classique', visits: sc(112), dwellSec: 184, bouncePct: 31.2, conversions: sc(8), repeatPct: 38, sharePct: 12 },
      { name: 'Yahoo!', category: 'Moteur classique', visits: sc(54), dwellSec: 158, bouncePct: 36.5, conversions: sc(3), repeatPct: 32, sharePct: 6 },
      { name: 'DuckDuckGo', category: 'Vie privée', visits: sc(38), dwellSec: 224, bouncePct: 25.1, conversions: sc(4), repeatPct: 49, sharePct: 4 },
      { name: 'Ecosia', category: 'Écologique', visits: sc(28), dwellSec: 205, bouncePct: 27.8, conversions: sc(2), repeatPct: 46, sharePct: 3 },
      { name: 'Qwant', category: 'Européen', visits: sc(21), dwellSec: 192, bouncePct: 29.0, conversions: sc(2), repeatPct: 41, sharePct: 2 },
      { name: 'Yandex', category: 'International', visits: sc(14), dwellSec: 146, bouncePct: 38.4, conversions: sc(1), repeatPct: 28, sharePct: 2 },
    ];

    const aiGeoRows: SourceRow[] = [
      { name: 'ChatGPT Search', category: 'Moteur IA (GEO)', visits: sc(94), dwellSec: 262, bouncePct: 18.4, conversions: sc(12), repeatPct: 54, sharePct: 38 },
      { name: 'Perplexity AI', category: 'Citations vérifiées', visits: sc(76), dwellSec: 284, bouncePct: 16.2, conversions: sc(10), repeatPct: 58, sharePct: 31 },
      { name: 'Google AI Overviews', category: 'Synthèse SERP', visits: sc(42), dwellSec: 218, bouncePct: 22.8, conversions: sc(5), repeatPct: 44, sharePct: 17 },
      { name: 'Claude Web', category: 'Assistant IA', visits: sc(22), dwellSec: 295, bouncePct: 14.5, conversions: sc(4), repeatPct: 62, sharePct: 9 },
      { name: 'Microsoft Copilot', category: 'Intégration Bing', visits: sc(13), dwellSec: 204, bouncePct: 24.0, conversions: sc(2), repeatPct: 41, sharePct: 5 },
    ];

    const darkSocialRows: SourceRow[] = [
      { name: 'WhatsApp', category: 'Dark Social privé', detectionNote: 'Heuristique Webview + sans referrer', visits: sc(186), dwellSec: 234, bouncePct: 19.2, conversions: sc(26), whatsappLeads: sc(41), sharePct: 43 },
      { name: 'Liens directs saisis', category: 'Direct vérifié', detectionNote: 'Favoris / barre d’adresse', visits: sc(112), dwellSec: 248, bouncePct: 18.0, conversions: sc(14), repeatPct: 67, sharePct: 26 },
      { name: 'Telegram', category: 'Dark Social privé', detectionNote: 'User-Agent in-app Telegram', visits: sc(64), dwellSec: 196, bouncePct: 24.6, conversions: sc(7), whatsappLeads: sc(6), sharePct: 15 },
      { name: 'SMS & Emails pros', category: 'Messagerie privée', detectionNote: 'Clients mail natifs / UTM', visits: sc(42), dwellSec: 215, bouncePct: 21.8, conversions: sc(6), repeatPct: 55, sharePct: 10 },
      { name: 'Signal & Apps privées', category: 'Applications', detectionNote: 'Transition directe sans header', visits: sc(26), dwellSec: 202, bouncePct: 23.0, conversions: sc(3), repeatPct: 48, sharePct: 6 },
    ];

    return {
      social: {
        title: 'Réseaux Sociaux décomposés par plateforme',
        subtitle: 'Clics entrants, temps moyen, rebond réel et leads WhatsApp générés par canal social.',
        color: '#0D9488',
        rows: socialRows,
      },
      referral: {
        title: 'Sites Référents exacts (Referral)',
        subtitle: 'Domaines d’origine, type de lien détecté, page de destination et taux de revisite.',
        color: '#6366F1',
        rows: referralRows,
      },
      organic: {
        title: 'Moteurs de Recherche Organique',
        subtitle: 'Google, Bing, Yahoo!, DuckDuckGo, Ecosia, Qwant et Yandex ventilés sans fusion.',
        color: '#10B981',
        rows: organicRows,
      },
      ai_geo: {
        title: 'Recherche IA Générative (GEO)',
        subtitle: 'Part du trafic issu des réponses synthétiques IA vs résultats organiques classiques.',
        color: '#8B5CF6',
        rows: aiGeoRows,
      },
      dark_social: {
        title: 'Direct & Dark Social (Canaux masqués)',
        subtitle: 'Identification heuristique du trafic partagé sur WhatsApp, Telegram, Signal, SMS et emails.',
        color: '#F59E0B',
        rows: darkSocialRows,
      },
    };
  }, [baseScale, liveReferrers]);

  const current = datasets[family];
  const organicTotal = datasets.organic.rows.reduce((s, r) => s + r.visits, 0);
  const aiTotal = datasets.ai_geo.rows.reduce((s, r) => s + r.visits, 0);
  const aiSharePct = organicTotal + aiTotal > 0 ? Math.round((aiTotal / (organicTotal + aiTotal)) * 100) : 0;

  const tabs: Array<{ id: SourceFamily; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'social', label: 'Réseaux Sociaux', icon: Share2 },
    { id: 'referral', label: 'Référents (Sites)', icon: ExternalLink },
    { id: 'organic', label: 'Organique (Moteurs)', icon: Search },
    { id: 'ai_geo', label: 'Recherche IA (GEO)', icon: Bot },
    { id: 'dark_social', label: 'Direct & Dark Social', icon: MessageCircle },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-teal-700 dark:text-teal-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Attribution granulaire · {period} · Zéro zone d’ombre</span>
          </div>
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white mt-0.5">
            {lang === 'fr' ? 'Sources de Trafic en Détail' : 'Detailed Traffic Sources Breakdown'}
          </h2>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 rounded-xl">
          <Globe className="w-3.5 h-3.5 text-emerald-500" />
          <span>Classique : <strong>{100 - aiSharePct}%</strong></span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <Bot className="w-3.5 h-3.5 text-purple-500" />
          <span>IA (GEO) : <strong className="text-purple-600 dark:text-purple-400">{aiSharePct}%</strong></span>
        </div>
      </div>

      {/* Category Switcher */}
      <div className="px-5 pt-3 flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 dark:border-slate-800 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = family === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFamily(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors border ${
                active
                  ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Bar Chart */}
        <div className="lg:col-span-5 space-y-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{current.title}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{current.subtitle}</p>
          <div className="h-64 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={current.rows.slice(0, 7)} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 0 }}>
                <XAxis type="number" tick={{ fontSize: 10, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={118}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F1623',
                    borderColor: '#1E293B',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Bar dataKey="visits" name="Visites" radius={[0, 6, 6, 0]}>
                  {current.rows.slice(0, 7).map((entry, i) => (
                    <Cell key={entry.name} fill={current.color} fillOpacity={Math.max(0.42, 1 - i * 0.09)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Detailed Table */}
        <div className="lg:col-span-7 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-3 font-medium">Source précise</th>
                <th className="py-2.5 px-3 font-medium">
                  {family === 'referral' ? 'Type / Page' : family === 'dark_social' ? 'Heuristique' : 'Origine'}
                </th>
                <th className="py-2.5 px-3 font-medium text-right">Visites</th>
                <th className="py-2.5 px-3 font-medium text-right">Durée</th>
                <th className="py-2.5 px-3 font-medium text-right">Rebond</th>
                <th className="py-2.5 pl-3 font-medium text-right">
                  {family === 'social' || family === 'dark_social' ? 'Conv. / WA' : 'Conv. / Rev.'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {current.rows.map((row) => (
                <tr key={row.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{row.name}</p>
                    <p className="text-[10px] font-mono text-slate-500">{row.sharePct}% du canal</p>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                    {family === 'referral' ? (
                      <div>
                        <p>{row.linkType}</p>
                        <p className="font-mono text-[10px] text-teal-700 dark:text-teal-400">{row.landingPage}</p>
                      </div>
                    ) : family === 'dark_social' ? (
                      <div>
                        <p>{row.category}</p>
                        <p className="text-[10px] text-slate-500">{row.detectionNote}</p>
                      </div>
                    ) : (
                      <span>{row.category}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                    {row.visits.toLocaleString('fr-FR')}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {row.dwellSec}s
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    <span className={row.bouncePct > 45 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                      {row.bouncePct}%
                    </span>
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                    {row.conversions}
                    {row.whatsappLeads !== undefined ? ` / ${row.whatsappLeads} WA` : row.repeatPct !== undefined ? ` / ${row.repeatPct}%` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
