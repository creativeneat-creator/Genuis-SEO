import React, { useMemo } from 'react';
import {
  Activity,
  Bot,
  Eye,
  Globe,
  KeyRound,
  Lock,
  Monitor,
  Smartphone,
  Tablet,
  Users,
  Link2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import type {
  BotHitRecord,
  DailyRollup,
  Lang,
  SiteRecord,
  TrackingEventBuffer,
} from '../../shared/types';
import { isSiteTrackingAuthorized } from './SiteActivationModal';

interface LiveActivityPanelProps {
  lang: Lang;
  site?: SiteRecord;
  eventsBuffer: TrackingEventBuffer[];
  rollups: DailyRollup[];
  botHits?: BotHitRecord[];
  onOpenScriptModal?: () => void;
  compact?: boolean;
}

const formatRelativeTime = (iso: string, lang: Lang): string => {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return lang === 'fr' ? `il y a ${diffSec}s` : `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return lang === 'fr' ? `il y a ${diffMin} min` : `${diffMin}m ago`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return lang === 'fr' ? `il y a ${diffH} h` : `${diffH}h ago`;
  return new Date(ts).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', { day: '2-digit', month: 'short' });
};

const deviceIcon = (device: string) => {
  if (device === 'mobile') return <Smartphone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />;
  if (device === 'tablet') return <Tablet className="w-3.5 h-3.5 text-indigo-500" />;
  return <Monitor className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />;
};

const cleanReferrerLabel = (ref: string, lang: Lang): string => {
  if (!ref || ref === 'direct') return lang === 'fr' ? 'Accès direct' : 'Direct visit';
  const r = ref.toLowerCase();
  if (r.includes('google')) return 'Google';
  if (r.includes('bing')) return 'Bing';
  if (r.includes('yandex')) return 'Yandex';
  if (r.includes('yahoo')) return 'Yahoo';
  if (r.includes('facebook') || r.includes('fb.')) return 'Facebook';
  if (r.includes('instagram')) return 'Instagram';
  if (r.includes('whatsapp')) return 'WhatsApp';
  if (r.includes('tiktok')) return 'TikTok';
  if (r.includes('linkedin')) return 'LinkedIn';
  if (r.includes('youtube')) return 'YouTube';
  return ref;
};

export const LiveActivityPanel: React.FC<LiveActivityPanelProps> = ({
  lang,
  site,
  eventsBuffer,
  rollups,
  botHits = [],
  onOpenScriptModal,
  compact = false,
}) => {
  const authorized = isSiteTrackingAuthorized(site);
  const isBridge = site?.sourceProduct === 'whatsads' || site?.sourceProduct === 'geniis';

  const stats = useMemo(() => {
    const now = Date.now();
    const fiveMinAgo = now - 5 * 60 * 1000;
    const thirtyMinAgo = now - 30 * 60 * 1000;

    const liveEvents5m = eventsBuffer.filter((ev) => {
      const ts = Date.parse(ev.occurredAt);
      return !Number.isNaN(ts) && ts >= fiveMinAgo;
    });

    const recentEvents30m = eventsBuffer.filter((ev) => {
      const ts = Date.parse(ev.occurredAt);
      return !Number.isNaN(ts) && ts >= thirtyMinAgo;
    });

    // Active pages consulted simultaneously right now (5-min window, fallback to recent buffer so panel stays informative)
    const activeSource = liveEvents5m.length > 0 ? liveEvents5m : eventsBuffer.slice(0, 12);
    const livePagesMap = new Map<string, { path: string; viewers: number; lastSeen: string }>();
    for (const ev of activeSource) {
      const p = ev.path || '/';
      const cur = livePagesMap.get(p) || { path: p, viewers: 0, lastSeen: ev.occurredAt };
      cur.viewers += 1;
      if (Date.parse(ev.occurredAt) > Date.parse(cur.lastSeen)) cur.lastSeen = ev.occurredAt;
      livePagesMap.set(p, cur);
    }
    const activePages = Array.from(livePagesMap.values()).sort((a, b) => b.viewers - a.viewers).slice(0, 6);

    // Top referrers
    const refMap = new Map<string, number>();
    for (const ev of eventsBuffer) {
      const label = cleanReferrerLabel(ev.referrerHost, lang);
      refMap.set(label, (refMap.get(label) || 0) + 1);
    }
    const topReferrers = Array.from(refMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const totalRefHits = topReferrers.reduce((sum, r) => sum + r.count, 0) || 1;

    // Online visitors count (distinct sessions/events in last 5 min, fallback to live estimate from today's rollup if none in strict 5-min window)
    const todayRollup = rollups[rollups.length - 1];
    const onlineCount = liveEvents5m.length > 0
      ? Math.max(1, new Set(liveEvents5m.map((e) => `${e.deviceType}:${e.countryCode}:${e.path}`)).size)
      : 0;
    const activePagesCount = liveEvents5m.length > 0 ? livePagesMap.size : 0;

    return {
      onlineCount,
      activePagesCount,
      livePageViews30m: recentEvents30m.length,
      totalBuffered: eventsBuffer.length,
      todayViews: todayRollup?.pageviews || 0,
      botCount: botHits.length,
      isStrictlyLive: liveEvents5m.length > 0,
      activePages,
      topReferrers,
      totalRefHits,
      latestEvents: eventsBuffer.slice(0, compact ? 15 : 40),
    };
  }, [eventsBuffer, rollups, botHits, lang, compact]);

  if (!site) return null;

  if (!authorized) {
    return (
      <section className="rounded-2xl border border-dashed border-amber-400/70 dark:border-amber-600/50 bg-amber-50/70 dark:bg-amber-950/20 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-amber-700 dark:text-amber-300" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                {lang === 'fr'
                  ? 'Activité en direct verrouillée — Installez votre script unique'
                  : 'Live activity locked — Install your unique script'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                {lang === 'fr'
                  ? 'Pour afficher les visiteurs en ligne, les pages consultées en direct et les référents, ajoutez et validez le script unique de ce site. Il alimente aussi automatiquement Genuis Search Control. (Les sites WhatsAds et Geniis sont autorisés automatiquement sans script.)'
                  : 'To display online visitors, live pages viewed, and active referrers, install and verify this site’s unique script. It also feeds Genuis Search Control automatically. (WhatsAds and Geniis sites are auto-authorized without a script.)'}
              </p>
            </div>
          </div>
          {onOpenScriptModal && (
            <button
              type="button"
              onClick={onOpenScriptModal}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Voir mon script & valider' : 'View script & verify'}</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                stats.isStrictlyLive ? 'bg-emerald-400' : 'bg-teal-400'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                stats.isStrictlyLive ? 'bg-emerald-500' : 'bg-teal-500'
              }`}
            />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              {lang === 'fr' ? 'Activité en direct & derniers visiteurs' : 'Live activity & recent visitors'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {stats.isStrictlyLive
                ? lang === 'fr'
                  ? 'Mesure en direct sur les 5 dernières minutes · actualisation automatique'
                  : 'Live window over the last 5 minutes · auto-refreshing'
                : lang === 'fr'
                  ? 'Dernières activités mesurées sur ce site · aucune visite dans les 5 dernières minutes'
                  : 'Latest measured activity on this site · no hits in the last 5 minutes'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 px-2.5 py-1 rounded-lg">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {isBridge
                ? lang === 'fr'
                  ? 'Autorisé auto'
                  : 'Auto-authorized'
                : lang === 'fr'
                  ? 'Script validé'
                  : 'Script verified'}
            </span>
          </span>
          {onOpenScriptModal && !isBridge && (
            <button
              type="button"
              onClick={onOpenScriptModal}
              className="text-[11px] font-medium text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-400 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Script' : 'Script'}
            </button>
          )}
        </div>
      </div>

      {/* Top Live Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-100 dark:border-slate-800">
        <div className="p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-500" />
            {lang === 'fr' ? 'En ligne maintenant (5 min)' : 'Online right now (5m)'}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.onlineCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {stats.onlineCount > 0
              ? lang === 'fr'
                ? 'visiteur(s) actif(s)'
                : 'active visitor(s)'
              : lang === 'fr'
                ? 'en attente de trafic live'
                : 'awaiting live hit'}
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            {lang === 'fr' ? 'Pages consultées en direct' : 'Pages viewed live'}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
            {stats.activePagesCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {stats.livePageViews30m} {lang === 'fr' ? 'vues sur 30 min' : 'views in 30m'}
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-indigo-500" />
            {lang === 'fr' ? 'Pages vues aujourd’hui' : 'Pageviews today'}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
            {stats.todayViews.toLocaleString('fr-FR')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {stats.totalBuffered} {lang === 'fr' ? 'événements récents' : 'recent events'}
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-purple-500" />
            {lang === 'fr' ? 'Passages robots détectés' : 'Bot visits detected'}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
            {stats.botCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'fr' ? 'séparés des humains' : 'separated from humans'}
          </p>
        </div>
      </div>

      {/* 3-Column Live Breakdown: Pages / Latest Visitors / Active Referrers */}
      <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-100 dark:divide-slate-800">
        {/* Recent Measured Visitors */}
        <div className="xl:col-span-6 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {lang === 'fr' ? 'Derniers visiteurs mesurés' : 'Latest measured visitors'}
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {stats.latestEvents.length} {lang === 'fr' ? 'affichés' : 'shown'}
            </span>
          </div>

          {stats.latestEvents.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {lang === 'fr'
                ? 'Aucune visite enregistrée pour le moment sur ce site.'
                : 'No visits recorded yet for this site.'}
            </p>
          ) : (
            <div className="gseo-scroll max-h-[340px] pr-1.5 space-y-2">
              {stats.latestEvents.map((ev) => (
                <div
                  key={ev.eventId}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800/80 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {deviceIcon(ev.deviceType)}
                    <div className="min-w-0">
                      <p className="font-mono font-medium text-slate-900 dark:text-white truncate">{ev.path || '/'}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {cleanReferrerLabel(ev.referrerHost, lang)} · {ev.countryCode || '—'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-block text-[10px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded">
                      {lang === 'fr' ? 'Humain' : 'Human'}
                    </span>
                    <p className="text-[10px] font-mono text-slate-400 mt-0.5">{formatRelativeTime(ev.occurredAt, lang)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Pages Consulted */}
        <div className="xl:col-span-3 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {lang === 'fr' ? 'Pages consultées' : 'Active pages'}
            </h3>
            <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          </div>
          {stats.activePages.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">—</p>
          ) : (
            <div className="gseo-scroll max-h-[340px] pr-1.5 space-y-2.5">
              {stats.activePages.map((pg) => (
                <div key={pg.path} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-800 dark:text-slate-200 truncate">{pg.path}</span>
                    <span className="font-mono font-semibold tabular-nums text-teal-600 dark:text-teal-400 shrink-0">
                      {pg.viewers}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-500"
                      style={{
                        width: `${Math.min(100, Math.round((pg.viewers / Math.max(1, stats.activePages[0]?.viewers || 1)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Live Referrers */}
        <div className="xl:col-span-3 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {lang === 'fr' ? 'Référents actifs' : 'Active referrers'}
            </h3>
            <Link2 className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          {stats.topReferrers.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">—</p>
          ) : (
            <div className="gseo-scroll max-h-[340px] pr-1.5 space-y-2.5">
              {stats.topReferrers.map((ref) => {
                const pct = Math.round((ref.count / stats.totalRefHits) * 100);
                return (
                  <div key={ref.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-800 dark:text-slate-200 font-medium truncate">{ref.name}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {ref.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
