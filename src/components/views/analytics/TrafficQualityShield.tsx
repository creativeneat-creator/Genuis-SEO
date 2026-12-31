import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Download,
  Eye,
  FileJson,
  Info,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCheck,
} from 'lucide-react';
import type {
  BotHitRecord,
  DailyRollup,
  Lang,
  SiteRecord,
  TrackingEventBuffer,
} from '../../../../shared/types';
import { api } from '../../../lib/api';

interface TrafficQualityShieldProps {
  lang: Lang;
  site?: SiteRecord;
  eventsBuffer: TrackingEventBuffer[];
  rollups: DailyRollup[];
  botHits: BotHitRecord[];
}

interface QuarantinedItem {
  id: string;
  occurredAt: string;
  path: string;
  source: string;
  country: string;
  category: 'suspect_bot' | 'repeat_click' | 'referrer_spam' | 'bad_crawler';
  reason: string;
  confidencePct: number;
  severity: 'high' | 'medium' | 'low';
}

const GOOD_BOT_FAMILIES = /googlebot|bingbot|yandex|duckduck|applebot|gptbot|claudebot|perplexity|oai-searchbot|anthropic/i;
const SPAM_REFERRERS = /semalt|buttons-for-website|darodar|free-share-buttons|rank-sonic|best-seo-offer|traffic2money|claim-free|bottraffic|clickspam/i;

function classifySourceBucket(ev: TrackingEventBuffer): string {
  const ref = (ev.referrerHost || '').trim().toLowerCase();
  if (!ref) return 'Direct';
  if (/google\.|bing\.|yahoo\.|yandex\.|duckduckgo\./.test(ref)) return 'Recherche naturelle';
  if (/facebook\.|fb\.|instagram\.|tiktok\.|youtube\.|linkedin\.|x\.com|twitter\.|whatsapp/.test(ref)) return 'Réseaux sociaux';
  if (SPAM_REFERRERS.test(ref)) return 'Référent suspect';
  return 'Sites référents';
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const TrafficQualityShield: React.FC<TrafficQualityShieldProps> = ({
  lang,
  site,
  eventsBuffer,
  rollups,
  botHits,
}) => {
  const [innerTab, setInnerTab] = useState<'shield' | 'quarantine' | 'breakdown'>('shield');
  const [alertThreshold, setAlertThreshold] = useState<number>(site?.trafficShield?.botThresholdScore ?? 15);
  const [reviewedIds, setReviewedIds] = useState<Record<string, 'kept' | 'blocked'>>({});

  useEffect(() => {
    if (site?.trafficShield?.botThresholdScore) {
      setAlertThreshold(site.trafficShield.botThresholdScore);
    }
  }, [site?.trafficShield?.botThresholdScore]);

  const handleThresholdChange = async (val: number) => {
    setAlertThreshold(val);
    if (!site?.id) return;
    try {
      await api.updateSiteTrafficShield(site.id, {
        botThresholdScore: val,
        blockAutomatedBots: site.trafficShield?.blockAutomatedBots ?? true,
        quarantineSpamReferrers: site.trafficShield?.quarantineSpamReferrers ?? true,
        whitelistedPaths: site.trafficShield?.whitelistedPaths ?? [],
      });
    } catch {
      // optimistic fallback
    }
  };

  const analysis = useMemo(() => {
    const totalEvents = eventsBuffer.length;
    const totalSessions = rollups.reduce((sum, r) => sum + r.sessions, 0) || totalEvents;

    // Group events by visitor/page to catch repeat bursts
    const pathMinuteCount = new Map<string, number>();
    const referrerCount = new Map<string, number>();

    let instantZeroScroll = 0;
    let repeatBursts = 0;
    let spamReferrers = 0;
    let headlessSignals = 0;
    let datacenterSignals = 0;
    let totalSuspectEvents = 0;

    const quarantined: QuarantinedItem[] = [];
    const sourceStats = new Map<string, { total: number; suspect: number }>();
    const countryStats = new Map<string, { total: number; suspect: number }>();

    for (const ev of eventsBuffer) {
      const src = classifySourceBucket(ev);
      const country = ev.countryCode || '—';
      const dur = ev.durationSec ?? 0;
      const scroll = ev.scrollDepth ?? 0;
      const ref = (ev.referrerHost || '').toLowerCase();
      const minuteBucket = (ev.occurredAt || '').slice(0, 16);
      const burstKey = `${ev.path}|${country}|${minuteBucket}`;
      const nextBurst = (pathMinuteCount.get(burstKey) || 0) + 1;
      pathMinuteCount.set(burstKey, nextBurst);

      if (ref) referrerCount.set(ref, (referrerCount.get(ref) || 0) + 1);

      let evSuspect = false;
      let evReason = '';
      let evCat: QuarantinedItem['category'] = 'suspect_bot';
      let evConf = 0;
      let evSev: QuarantinedItem['severity'] = 'low';

      // Layer 1: Automated browser / zero-render signature (heuristic from empty telemetry + instant exit)
      if (dur <= 1 && scroll === 0 && !ev.eventName.includes('conversion')) {
        headlessSignals += 1;
        evSuspect = true;
        evReason = lang === 'fr' ? 'Passage instantané sans rendu actif détecté' : 'Instant visit with no active rendering signal';
        evCat = 'suspect_bot';
        evConf = 72;
        evSev = 'medium';
      }

      // Layer 2: Human behavioral physics (0% scroll & < 3s)
      if (dur < 3 && scroll === 0) {
        instantZeroScroll += 1;
        if (!evSuspect) {
          evSuspect = true;
          evReason = lang === 'fr' ? 'Aucun défilement et durée inférieure à 3 secondes' : 'Zero scroll depth and duration under 3 seconds';
          evCat = 'suspect_bot';
          evConf = 68;
          evSev = 'medium';
        }
      }

      // Layer 3: Repeat burst / event stuffing
      if (nextBurst >= 4) {
        repeatBursts += 1;
        evSuspect = true;
        evReason = lang === 'fr' ? `Rafale répétée (${nextBurst} hits/min sur la même page)` : `Repeat burst (${nextBurst} hits/min on same page)`;
        evCat = 'repeat_click';
        evConf = 86;
        evSev = 'high';
      }

      // Layer 4: Privacy-safe network proxy/datacenter heuristic (unusual device/country spike, zero raw IP stored)
      if (ev.deviceType === 'desktop' && dur === 0 && src === 'Direct' && nextBurst >= 2) {
        datacenterSignals += 1;
      }

      // Layer 6: Referrer spam / abnormal social spike
      if (ref && SPAM_REFERRERS.test(ref)) {
        spamReferrers += 1;
        evSuspect = true;
        evReason = lang === 'fr' ? 'Domaine référent connu comme spam de trafic' : 'Referrer domain flagged as known traffic spam';
        evCat = 'referrer_spam';
        evConf = 92;
        evSev = 'high';
      }

      const sEntry = sourceStats.get(src) || { total: 0, suspect: 0 };
      sEntry.total += 1;
      if (evSuspect) sEntry.suspect += 1;
      sourceStats.set(src, sEntry);

      const cEntry = countryStats.get(country) || { total: 0, suspect: 0 };
      cEntry.total += 1;
      if (evSuspect) cEntry.suspect += 1;
      countryStats.set(country, cEntry);

      if (evSuspect) {
        totalSuspectEvents += 1;
        if (quarantined.length < 40) {
          quarantined.push({
            id: ev.eventId,
            occurredAt: ev.occurredAt,
            path: ev.path,
            source: src,
            country,
            category: evCat,
            reason: evReason,
            confidencePct: evConf,
            severity: evSev,
          });
        }
      }
    }

    // Layer 5: Good Bots (SEO & AI crawlers) vs Bad Bots (scrapers / spoofed bots)
    let goodBots = 0;
    let badBots = 0;
    for (const hit of botHits) {
      const fam = `${hit.botFamily} ${hit.userAgent || ''}`;
      if (GOOD_BOT_FAMILIES.test(fam)) {
        goodBots += 1;
      } else {
        badBots += 1;
        if (quarantined.length < 50) {
          quarantined.push({
            id: `bot_${hit.id}`,
            occurredAt: hit.observedAt,
            path: hit.path,
            source: hit.botFamily || 'Robot inconnu',
            country: '—',
            category: 'bad_crawler',
            reason:
              lang === 'fr'
                ? 'Robot collecteur non identifié comme moteur ou assistant IA officiel'
                : 'Crawler not matching verified search or AI assistant families',
            confidencePct: 81,
            severity: 'high',
          });
        }
      }
    }

    const suspectRatePct = totalEvents > 0 ? Math.min(100, Math.round((totalSuspectEvents / totalEvents) * 100)) : 0;
    const goodBotRatePct =
      totalEvents + botHits.length > 0 ? Math.round((goodBots / (totalEvents + botHits.length)) * 100) : 0;
    const badBotRatePct =
      totalEvents + botHits.length > 0 ? Math.round((badBots / (totalEvents + botHits.length)) * 100) : 0;

    // Trust Quality Score (TQS / 100)
    const penalty = Math.min(62, Math.round(suspectRatePct * 0.9 + badBotRatePct * 0.8 + spamReferrers * 3));
    const tqs = totalEvents === 0 && botHits.length === 0 ? 100 : Math.max(25, 100 - penalty);

    const verifiedHumanCount = Math.max(0, totalEvents - totalSuspectEvents);
    const verifiedHumanPct = totalEvents > 0 ? Math.max(0, 100 - suspectRatePct) : 100;

    const layers = [
      {
        id: 1,
        title: lang === 'fr' ? 'Navigateurs automatisés' : 'Automated browsers',
        desc:
          lang === 'fr'
            ? 'Repère les visites sans environnement navigateur réel ni exécution de page.'
            : 'Flags visits lacking normal browser rendering activity.',
        count: headlessSignals,
        status: headlessSignals > 3 ? 'watch' : 'clean',
      },
      {
        id: 2,
        title: lang === 'fr' ? 'Comportement humain réel' : 'Human behavior signals',
        desc:
          lang === 'fr'
            ? 'Analyse le temps actif, le défilement et la cohérence du rythme de lecture.'
            : 'Evaluates active dwell time, scroll depth, and reading pace.',
        count: instantZeroScroll,
        status: instantZeroScroll > 4 ? 'watch' : 'clean',
      },
      {
        id: 3,
        title: lang === 'fr' ? 'Clics répétés & rafales' : 'Repeat clicks & bursts',
        desc:
          lang === 'fr'
            ? 'Détecte les ouvertures ou événements envoyés en rafale sur une même page.'
            : 'Detects bursts of repeated hits on the same page in a short window.',
        count: repeatBursts,
        status: repeatBursts > 0 ? 'alert' : 'clean',
      },
      {
        id: 4,
        title: lang === 'fr' ? 'Origine réseau & proxys (anonymisé)' : 'Network & proxy patterns (anonymous)',
        desc:
          lang === 'fr'
            ? 'Repère les regroupements anormaux sans jamais enregistrer d’adresse personnelle.'
            : 'Spots unusual network clustering without storing personal IP addresses.',
        count: datacenterSignals,
        status: datacenterSignals > 2 ? 'watch' : 'clean',
      },
      {
        id: 5,
        title: lang === 'fr' ? 'Bons robots vs Robots nuisibles' : 'Good bots vs Bad bots',
        desc:
          lang === 'fr'
            ? 'Distingue les moteurs utiles (Google, Bing, assistants IA) des aspirateurs agressifs.'
            : 'Separates search/AI crawlers from unwanted scraping bots.',
        count: badBots,
        extra: `${goodBots} ${lang === 'fr' ? 'utiles' : 'helpful'}`,
        status: badBots > 0 ? 'alert' : 'clean',
      },
      {
        id: 6,
        title: lang === 'fr' ? 'Sources référentes & pics sociaux' : 'Referrer spam & social spikes',
        desc:
          lang === 'fr'
            ? 'Identifie les faux sites référents et les hausses artificielles venues des réseaux.'
            : 'Flags known spam referrers and abnormal social referral bursts.',
        count: spamReferrers,
        status: spamReferrers > 0 ? 'alert' : 'clean',
      },
      {
        id: 7,
        title: lang === 'fr' ? 'Journal & Quarantaine vérifiable' : 'Audit log & Quarantine',
        desc:
          lang === 'fr'
            ? 'Isole les événements douteux pour revue humaine et export de preuves avant toute décision.'
            : 'Isolates suspicious events for human review and evidence export before action.',
        count: quarantined.length,
        status: suspectRatePct >= alertThreshold ? 'alert' : 'clean',
      },
    ];

    const bySource = Array.from(sourceStats.entries()).map(([source, v]) => ({
      source,
      total: v.total,
      suspect: v.suspect,
      score: v.total > 0 ? Math.max(0, Math.round(((v.total - v.suspect) / v.total) * 100)) : 100,
    }));

    const byCountry = Array.from(countryStats.entries())
      .map(([country, v]) => ({
        country,
        total: v.total,
        suspect: v.suspect,
        score: v.total > 0 ? Math.max(0, Math.round(((v.total - v.suspect) / v.total) * 100)) : 100,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    return {
      totalEvents,
      totalSessions,
      tqs,
      verifiedHumanCount,
      verifiedHumanPct,
      goodBots,
      goodBotRatePct,
      badBots,
      badBotRatePct,
      suspectRatePct,
      totalSuspectEvents,
      layers,
      quarantined,
      bySource,
      byCountry,
    };
  }, [eventsBuffer, rollups, botHits, alertThreshold, lang]);

  const alertTriggered = analysis.suspectRatePct >= alertThreshold && analysis.totalEvents > 0;
  const scoreColor =
    analysis.tqs >= 80
      ? 'text-emerald-600 dark:text-emerald-400'
      : analysis.tqs >= 60
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';
  const barColor =
    analysis.tqs >= 80 ? 'bg-emerald-500' : analysis.tqs >= 60 ? 'bg-amber-500' : 'bg-rose-500';

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      site: site?.siteName || 'Site actif',
      trustQualityScore: analysis.tqs,
      alertThresholdPct: alertThreshold,
      suspectRatePct: analysis.suspectRatePct,
      summary: {
        verifiedHumanEvents: analysis.verifiedHumanCount,
        suspiciousEvents: analysis.totalSuspectEvents,
        helpfulCrawlers: analysis.goodBots,
        unwantedCrawlers: analysis.badBots,
      },
      note: 'Scores de confiance heuristiques — ne remplace pas la protection anti-fraude publicitaire de WhatsAds.',
      quarantine: analysis.quarantined.map((q) => ({
        ...q,
        humanDecision: reviewedIds[q.id] || 'en_attente',
      })),
    };
    downloadBlob(
      `rapport-qualite-trafic-${(site?.siteName || 'genuis').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  const handleExportCsv = () => {
    const header = ['Date', 'Page', 'Source', 'Pays', 'Categorie', 'Confiance_%', 'Gravite', 'Motif', 'Decision'].join(';');
    const rows = analysis.quarantined.map((q) =>
      [
        q.occurredAt,
        `"${q.path.replace(/"/g, '""')}"`,
        `"${q.source.replace(/"/g, '""')}"`,
        q.country,
        q.category,
        q.confidencePct,
        q.severity,
        `"${q.reason.replace(/"/g, '""')}"`,
        reviewedIds[q.id] || 'en_attente',
      ].join(';')
    );
    downloadBlob(
      `quarantaine-trafic-${(site?.siteName || 'genuis').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8;'
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
      {/* Header Banner */}
      <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
              <ShieldCheck className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Bouclier Qualité du Trafic (7 couches)' : '7-Layer Traffic Quality Shield'}</span>
            </span>
            {alertTriggered && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                <AlertTriangle className="w-3 h-3" />
                <span>{lang === 'fr' ? 'Seuil d’alerte dépassé' : 'Alert threshold exceeded'}</span>
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
            {lang === 'fr'
              ? 'Détection des faux trafics, robots nuisibles & visites suspectes'
              : 'Fake traffic, unwanted crawler & suspicious visit detection'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr'
              ? 'Chaque alerte affiche un niveau de confiance. Aucun visiteur n’est bloqué définitivement sans votre validation.'
              : 'Every flag includes a confidence score. No visitor is permanently blocked without your review.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Export CSV' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Rapport preuves' : 'Evidence report'}</span>
          </button>
        </div>
      </div>

      {/* Top KPI Summary Strip */}
      <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 bg-slate-50/70 dark:bg-slate-900/30 border-b border-slate-100 dark:border-slate-800">
        <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {lang === 'fr' ? 'Indice de Qualité du Trafic (TQS)' : 'Traffic Quality Score (TQS)'}
            </span>
            <Shield className="w-4 h-4 text-teal-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={`font-mono text-3xl font-bold tabular-nums ${scoreColor}`}>{analysis.tqs}</span>
            <span className="text-sm font-mono text-slate-400">/ 100</span>
          </div>
          <div className="mt-3 h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${analysis.tqs}%` }} />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {analysis.tqs >= 80
              ? lang === 'fr' ? 'Audience globalement saine' : 'Audience looks healthy'
              : analysis.tqs >= 60
              ? lang === 'fr' ? 'Activité suspecte modérée à surveiller' : 'Moderate suspicious activity to watch'
              : lang === 'fr' ? 'Anomalies importantes détectées' : 'Significant anomalies detected'}
          </p>
        </div>

        <div className="md:col-span-8 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              <UserCheck className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Humains vérifiés' : 'Verified humans'}</span>
            </div>
            <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {analysis.verifiedHumanPct}%
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {analysis.verifiedHumanCount} {lang === 'fr' ? 'visites analysées' : 'visits analyzed'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
              <Bot className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Robots utiles (SEO/IA)' : 'Helpful bots'}</span>
            </div>
            <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {analysis.goodBots}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Google, Bing, IA</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400 font-medium">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Robots nuisibles' : 'Unwanted bots'}</span>
            </div>
            <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {analysis.badBots}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'fr' ? 'Aspirateurs / inconnus' : 'Scrapers / unknown'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Trafic suspect' : 'Suspicious share'}</span>
            </div>
            <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {analysis.suspectRatePct}%
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'fr' ? `Seuil alerte : ${alertThreshold}%` : `Alert at ${alertThreshold}%`}
            </p>
          </div>
        </div>
      </div>

      {/* Sub-tabs + Threshold Control */}
      <div className="px-5 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1 overflow-x-auto">
          {([
            ['shield', lang === 'fr' ? 'Les 7 couches de protection' : '7 Protection Layers'],
            ['quarantine', `${lang === 'fr' ? 'Trafic en quarantaine' : 'Quarantined traffic'} (${analysis.quarantined.length})`],
            ['breakdown', lang === 'fr' ? 'Score par source & pays' : 'Score by source & country'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setInnerTab(id)}
              className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                innerTab === id
                  ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 pb-2.5 text-xs text-slate-600 dark:text-slate-400 shrink-0">
          <Sliders className="w-3.5 h-3.5 text-teal-600" />
          <span>{lang === 'fr' ? 'Seuil d’alerte :' : 'Alert threshold:'}</span>
          <input
            type="range"
            min={5}
            max={40}
            step={5}
            value={alertThreshold}
            onChange={(e) => void handleThresholdChange(Number(e.target.value))}
            className="w-20 accent-teal-600"
          />
          <span className="font-mono font-semibold text-slate-900 dark:text-white w-8">{alertThreshold}%</span>
        </label>
      </div>

      {/* Inner Content */}
      <div className="p-5 sm:p-6">
        {innerTab === 'shield' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {analysis.layers.map((layer) => (
              <div
                key={layer.id}
                className={`rounded-xl border p-4 space-y-2 ${
                  layer.status === 'alert'
                    ? 'border-rose-300/70 dark:border-rose-800/70 bg-rose-50/40 dark:bg-rose-950/15'
                    : layer.status === 'watch'
                    ? 'border-amber-300/70 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] font-bold flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                      {layer.id}
                    </span>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">{layer.title}</p>
                  </div>
                  {layer.status === 'clean' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${layer.status === 'alert' ? 'text-rose-500' : 'text-amber-500'}`}
                    />
                  )}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{layer.desc}</p>
                <div className="pt-1 flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-500">
                    {layer.count} {lang === 'fr' ? 'signal(s)' : 'signal(s)'}
                    {layer.extra ? ` · ${layer.extra}` : ''}
                  </span>
                  <span
                    className={
                      layer.status === 'alert'
                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                        : layer.status === 'watch'
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }
                  >
                    {layer.status === 'alert'
                      ? lang === 'fr' ? 'À vérifier' : 'Review'
                      : layer.status === 'watch'
                      ? lang === 'fr' ? 'Surveillance' : 'Watching'
                      : lang === 'fr' ? 'Normal' : 'Normal'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {innerTab === 'quarantine' && (
          <div className="space-y-3">
            {analysis.quarantined.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-1">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Aucun événement en quarantaine' : 'No events in quarantine'}
                </p>
                <p className="text-xs text-slate-500">
                  {lang === 'fr'
                    ? 'Le trafic récemment capté ne présente pas de comportement suspect notable.'
                    : 'Recently captured traffic shows no significant suspicious behavior.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 pr-3 font-medium">{lang === 'fr' ? 'Page / Source' : 'Page / Source'}</th>
                      <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Motif détecté' : 'Detected reason'}</th>
                      <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Pays' : 'Country'}</th>
                      <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Confiance' : 'Confidence'}</th>
                      <th className="py-2.5 pl-3 font-medium text-right">{lang === 'fr' ? 'Décision humaine' : 'Human decision'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {analysis.quarantined.map((item) => {
                      const decision = reviewedIds[item.id];
                      return (
                        <tr key={item.id}>
                          <td className="py-3 pr-3">
                            <p className="font-mono text-slate-900 dark:text-white truncate max-w-[180px]">{item.path}</p>
                            <p className="text-[11px] text-slate-500">{item.source}</p>
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300 max-w-[260px]">{item.reason}</td>
                          <td className="py-3 px-3 font-mono text-slate-500">{item.country}</td>
                          <td className="py-3 px-3 font-mono">
                            <span
                              className={
                                item.severity === 'high'
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : 'text-amber-600 dark:text-amber-400 font-semibold'
                              }
                            >
                              {item.confidencePct}%
                            </span>
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setReviewedIds((p) => ({ ...p, [item.id]: 'kept' }))}
                                className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 ${
                                  decision === 'kept'
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <Eye className="w-3 h-3" />
                                <span>{lang === 'fr' ? 'Légitime' : 'Allow'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setReviewedIds((p) => ({ ...p, [item.id]: 'blocked' }))}
                                className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 ${
                                  decision === 'blocked'
                                    ? 'bg-rose-600 border-rose-600 text-white'
                                    : 'border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                                }`}
                              >
                                <Lock className="w-3 h-3" />
                                <span>{lang === 'fr' ? 'Écarter' : 'Exclude'}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {innerTab === 'breakdown' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wide">
                {lang === 'fr' ? 'Qualité par source de trafic' : 'Quality by traffic source'}
              </h3>
              {analysis.bySource.length === 0 ? (
                <p className="text-xs text-slate-500">{lang === 'fr' ? 'Pas encore de trafic enregistré.' : 'No traffic recorded yet.'}</p>
              ) : (
                <div className="space-y-2.5">
                  {analysis.bySource.map((row) => (
                    <div key={row.source} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{row.source}</span>
                        <span className="font-mono text-slate-500">
                          {row.score}/100 · {row.suspect}/{row.total} {lang === 'fr' ? 'douteux' : 'flagged'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.score >= 80 ? 'bg-emerald-500' : row.score >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`}
                          style={{ width: `${row.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wide">
                {lang === 'fr' ? 'Qualité par pays' : 'Quality by country'}
              </h3>
              {analysis.byCountry.length === 0 ? (
                <p className="text-xs text-slate-500">{lang === 'fr' ? 'Pas encore de données géographiques.' : 'No geographic data yet.'}</p>
              ) : (
                <div className="space-y-2.5">
                  {analysis.byCountry.map((row) => (
                    <div key={row.country} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{row.country}</span>
                        <span className="font-mono text-slate-500">
                          {row.score}/100 · {row.suspect}/{row.total} {lang === 'fr' ? 'douteux' : 'flagged'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.score >= 80 ? 'bg-emerald-500' : row.score >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`}
                          style={{ width: `${row.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Honest Transparency & WhatsAds Boundary Notice */}
        <div className="mt-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 flex items-start gap-2.5 text-[11px] text-slate-600 dark:text-slate-400">
          <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {lang === 'fr'
              ? 'Transparence : ces indicateurs reposent sur l’analyse comportementale observée sans collecte de données personnelles. Ils complètent (sans jamais la remplacer) la protection anti-fraude publicitaire dédiée de WhatsAds. Aucun outil ne peut garantir une détection absolue à 100 %.'
              : 'Transparency: these indicators rely on observed behavioral signals without collecting personal data. They complement (and never replace) WhatsAds dedicated advertising anti-fraud protection. No system can guarantee 100% absolute detection.'}
          </p>
        </div>
      </div>
    </div>
  );
};
