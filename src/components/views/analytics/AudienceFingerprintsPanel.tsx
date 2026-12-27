import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Clock,
  Copy,
  Fingerprint,
  Globe,
  Laptop,
  MessageSquare,
  Monitor,
  ShieldAlert,
  Smartphone,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type {
  AudienceSurveyResponse,
  BotHitRecord,
  Lang,
  SiteRecord,
  TrackingEventBuffer,
} from '../../../../shared/types';
import { api } from '../../../lib/api';

interface AudienceFingerprintsPanelProps {
  lang: Lang;
  site?: SiteRecord;
  appUrl: string;
  eventsBuffer: TrackingEventBuffer[];
  botHits: BotHitRecord[];
  compact?: boolean;
}

const AGE_BUCKETS: Array<'18-24' | '25-34' | '35-44' | '45-54' | '55+'> = [
  '18-24',
  '25-34',
  '35-44',
  '45-54',
  '55+',
];

function classifySegment(ev: TrackingEventBuffer, isFr: boolean): string {
  if (ev.trafficKind === 'bot_ai') return isFr ? 'Robot IA' : 'AI Bot';
  if (ev.trafficKind === 'bot_search') return isFr ? 'Robot Moteur' : 'Search Bot';
  if (ev.trafficKind === 'bot_social') return isFr ? 'Aperçu Réseau' : 'Social Preview';
  if (ev.trafficKind === 'bot_suspect') return isFr ? 'Script / Suspect' : 'Suspect / Script';

  const ref = (ev.referrerHost || '').toLowerCase();
  if (/whatsapp|facebook|instagram|tiktok|t\.co|x\.com|linkedin/.test(ref)) {
    return isFr ? 'Trafic social rapide' : 'Fast social traffic';
  }
  if ((ev.scrollDepth ?? 0) >= 65 && (ev.durationSec ?? 0) >= 45) {
    return isFr ? 'Lecteur engagé' : 'Deep reader';
  }
  if (ev.deviceType === 'desktop') {
    const h = new Date(ev.occurredAt).getHours();
    if (h >= 8 && h <= 18) return isFr ? 'Bureau / B2B (heures ouvrées)' : 'Desktop / B2B (work hours)';
    return isFr ? 'Utilisateur desktop' : 'Desktop visitor';
  }
  return isFr ? 'Mobile local' : 'Local mobile';
}

function trafficBadge(kind: TrackingEventBuffer['trafficKind'], isFr: boolean) {
  switch (kind) {
    case 'bot_ai':
      return { label: isFr ? 'Bot IA' : 'AI Bot', cls: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300' };
    case 'bot_search':
      return { label: isFr ? 'Bot Moteur' : 'Search Bot', cls: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300' };
    case 'bot_social':
      return { label: isFr ? 'Bot Social' : 'Social Bot', cls: 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300' };
    case 'bot_suspect':
      return { label: isFr ? 'Suspect' : 'Suspect', cls: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300' };
    default:
      return { label: isFr ? 'Humain' : 'Human', cls: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300' };
  }
}

export const AudienceFingerprintsPanel: React.FC<AudienceFingerprintsPanelProps> = ({
  lang,
  site,
  appUrl,
  eventsBuffer,
  botHits,
  compact = false,
}) => {
  const isFr = lang === 'fr';
  const [filterKind, setFilterKind] = useState<'all' | 'human' | 'bot'>('all');
  const [surveys, setSurveys] = useState<AudienceSurveyResponse[]>([]);
  const [copiedSurvey, setCopiedSurvey] = useState(false);

  useEffect(() => {
    let active = true;
    if (!site?.id) {
      setSurveys([]);
      return;
    }
    api
      .getAudienceSurveys(site.id)
      .then((res) => {
        if (active && Array.isArray(res.responses)) setSurveys(res.responses);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [site?.id]);

  const stats = useMemo(() => {
    const browsers = new Map<string, number>();
    const osMap = new Map<string, number>();
    const models = new Map<string, number>();
    const screens = new Map<string, number>();
    const langs = new Map<string, number>();
    const timezones = new Map<string, number>();
    const segments = new Map<string, number>();
    const dayparts = [
      { label: '00h–06h', count: 0 },
      { label: '06h–12h', count: 0 },
      { label: '12h–18h', count: 0 },
      { label: '18h–24h', count: 0 },
    ];
    const fpMap = new Map<
      string,
      {
        hash: string;
        kind: TrackingEventBuffer['trafficKind'];
        botName?: string;
        browser: string;
        os: string;
        device: string;
        deviceModel: string;
        screenSize: string;
        country: string;
        browserLang: string;
        timezone: string;
        segment: string;
        hits: number;
        lastSeen: string;
        lastPath: string;
      }
    >();

    let humans = 0;
    let botsSearch = 0;
    let botsAi = 0;
    let botsSocial = 0;
    let botsSuspect = 0;

    for (const ev of eventsBuffer) {
      const kind = ev.trafficKind || 'human';
      if (kind === 'human') humans += 1;
      else if (kind === 'bot_search') botsSearch += 1;
      else if (kind === 'bot_ai') botsAi += 1;
      else if (kind === 'bot_social') botsSocial += 1;
      else botsSuspect += 1;

      const br = ev.browser || (kind === 'human' ? (isFr ? 'Non renseigné (ancien hit)' : 'Legacy hit') : ev.botName || 'Bot');
      const os = ev.os || (isFr ? 'Non renseigné' : 'Unknown');
      const model = ev.deviceModel || (ev.deviceType === 'mobile' ? 'Smartphone' : ev.deviceType === 'tablet' ? 'Tablette' : 'Ordinateur');
      const sc = ev.screenSize || '—';
      const lg = (ev.browserLang || '').toUpperCase() || '—';
      const tz = ev.timezone || '—';
      const seg = classifySegment(ev, isFr);

      browsers.set(br, (browsers.get(br) || 0) + 1);
      osMap.set(os, (osMap.get(os) || 0) + 1);
      models.set(model, (models.get(model) || 0) + 1);
      if (sc !== '—') screens.set(sc, (screens.get(sc) || 0) + 1);
      if (lg !== '—') langs.set(lg, (langs.get(lg) || 0) + 1);
      if (tz !== '—') timezones.set(tz, (timezones.get(tz) || 0) + 1);
      segments.set(seg, (segments.get(seg) || 0) + 1);

      const d = new Date(ev.occurredAt);
      if (!Number.isNaN(d.getTime())) {
        const idx = Math.floor(d.getHours() / 6);
        if (dayparts[idx]) dayparts[idx].count += 1;
      }

      const fpKey = ev.fingerprintHash || ev.sessionHint || ev.eventId;
      const existing = fpMap.get(fpKey);
      if (existing) {
        existing.hits += 1;
        if (Date.parse(ev.occurredAt) > Date.parse(existing.lastSeen)) {
          existing.lastSeen = ev.occurredAt;
          existing.lastPath = ev.path;
        }
      } else {
        fpMap.set(fpKey, {
          hash: fpKey.slice(0, 12),
          kind,
          botName: ev.botName,
          browser: br,
          os,
          device: ev.deviceType,
          deviceModel: model,
          screenSize: sc,
          country: ev.countryCode || 'XX',
          browserLang: lg,
          timezone: tz,
          segment: seg,
          hits: 1,
          lastSeen: ev.occurredAt,
          lastPath: ev.path,
        });
      }
    }

    // Add server-level bot hits (Cloudflare / WP / AI bots without JS)
    for (const b of botHits) {
      const fam = (b.botFamily || '').toLowerCase();
      if (/gpt|claude|perplexity|anthropic|oai/.test(fam)) botsAi += 1;
      else if (/google|bing|yandex|duckduck|apple/.test(fam)) botsSearch += 1;
      else if (/whatsapp|facebook|meta|twitter|linkedin/.test(fam)) botsSocial += 1;
      else botsSuspect += 1;
    }

    const toSorted = (m: Map<string, number>, max = 6) =>
      Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, max);

    return {
      humans,
      botsSearch,
      botsAi,
      botsSocial,
      botsSuspect,
      uniqueFingerprints: fpMap.size,
      totalTracked: Math.max(1, eventsBuffer.length),
      browsers: toSorted(browsers, 6),
      osList: toSorted(osMap, 6),
      models: toSorted(models, 6),
      screens: toSorted(screens, 5),
      langs: toSorted(langs, 5),
      timezones: toSorted(timezones, 5),
      segments: toSorted(segments, 6),
      dayparts,
      fingerprints: Array.from(fpMap.values()).sort(
        (a, b) => Date.parse(b.lastSeen) - Date.parse(a.lastSeen)
      ),
    };
  }, [eventsBuffer, botHits, isFr]);

  const ageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const b of AGE_BUCKETS) map[b] = 0;
    for (const s of surveys) {
      if (s.ageRange && map[s.ageRange] !== undefined) map[s.ageRange] += 1;
    }
    return map;
  }, [surveys]);

  const visibleFingerprints = useMemo(() => {
    return stats.fingerprints
      .filter((f) => {
        if (filterKind === 'human') return !f.kind || f.kind === 'human';
        if (filterKind === 'bot') return Boolean(f.kind && f.kind !== 'human');
        return true;
      })
      .slice(0, compact ? 6 : 25);
  }, [stats.fingerprints, filterKind, compact]);

  const surveySnippet = `<script async defer src="${appUrl}/survey.js?key=${site?.genuisSiteKey || 'gs_key'}" data-genuis-key="${site?.genuisSiteKey || 'gs_key'}"></script>`;

  const handleCopySurvey = () => {
    navigator.clipboard?.writeText(surveySnippet).catch(() => {});
    setCopiedSurvey(true);
    setTimeout(() => setCopiedSurvey(false), 1800);
  };

  const renderBarList = (rows: Array<[string, number]>, colorClass: string, total: number) => {
    if (rows.length === 0) {
      return (
        <p className="text-xs text-slate-500">
          {isFr ? 'En attente de nouveaux événements /t.js V1.1.' : 'Awaiting new /t.js V1.1 events.'}
        </p>
      );
    }
    return (
      <div className="space-y-2.5 text-xs">
        {rows.map(([label, count]) => {
          const pct = Math.round((count / Math.max(1, total)) * 100);
          return (
            <div key={label} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-300 truncate">{label}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                  {count} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className={`h-full rounded-full ${colorClass}`} style={{ width: `${Math.max(4, pct)}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Humains vs Bots & Empreintes header cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: isFr ? 'Humains mesurés' : 'Human hits', val: stats.humans, icon: UserCheck, color: 'text-emerald-600 dark:text-emerald-400' },
          { label: isFr ? 'Empreintes 24h' : 'Daily hashes', val: stats.uniqueFingerprints, icon: Fingerprint, color: 'text-teal-600 dark:text-teal-400' },
          { label: isFr ? 'Bots moteurs' : 'Search bots', val: stats.botsSearch, icon: Globe, color: 'text-sky-600 dark:text-sky-400' },
          { label: isFr ? 'Bots IA' : 'AI crawlers', val: stats.botsAi, icon: Bot, color: 'text-indigo-600 dark:text-indigo-400' },
          { label: isFr ? 'Aperçus sociaux' : 'Social bots', val: stats.botsSocial, icon: Sparkles, color: 'text-purple-600 dark:text-purple-400' },
          { label: isFr ? 'Scripts / Suspects' : 'Suspect bots', val: stats.botsSuspect, icon: ShieldAlert, color: 'text-rose-600 dark:text-rose-400' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3.5">
              <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                <span className="truncate">{item.label}</span>
                <Icon className={`w-3.5 h-3.5 shrink-0 ${item.color}`} />
              </div>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-950 dark:text-white">
                {item.val.toLocaleString('fr-FR')}
              </p>
            </div>
          );
        })}
      </div>

      {/* Browsers / OS & Device Models / Passive Demographics */}
      {!compact && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Navigateurs détaillés' : 'Detailed browsers'}
              </h3>
            </div>
            {renderBarList(stats.browsers, 'bg-teal-600', stats.totalTracked)}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Systèmes & Appareils' : 'OS & Devices'}
              </h3>
            </div>
            {renderBarList(stats.osList, 'bg-indigo-600', stats.totalTracked)}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-[11px] font-medium text-slate-500">
                {isFr ? 'Familles matérielles & résolutions' : 'Hardware families & screens'}
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                {stats.models.slice(0, 4).map(([m, c]) => (
                  <span key={m} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {m} · {c}
                  </span>
                ))}
                {stats.screens.slice(0, 3).map(([sc, c]) => (
                  <span key={sc} className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">
                    {sc} ({c})
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Démographie passive (0 friction)' : 'Passive demographics'}
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {stats.dayparts.map((dp) => (
                <div key={dp.label} className="rounded-lg bg-slate-50 dark:bg-slate-900/60 px-2.5 py-2 flex items-center justify-between font-mono">
                  <span className="text-slate-500">{dp.label}</span>
                  <strong className="text-slate-900 dark:text-white">{dp.count}</strong>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between gap-2 text-slate-600 dark:text-slate-400">
                <span>{isFr ? 'Langues' : 'Languages'}</span>
                <span className="font-mono text-slate-900 dark:text-white truncate">
                  {stats.langs.length ? stats.langs.slice(0, 3).map(([l, c]) => `${l}(${c})`).join(' · ') : '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-slate-600 dark:text-slate-400">
                <span>{isFr ? 'Fuseaux' : 'Timezones'}</span>
                <span className="font-mono text-slate-900 dark:text-white truncate">
                  {stats.timezones.length ? stats.timezones.slice(0, 2).map(([t]) => t).join(', ') : '—'}
                </span>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 mb-1.5">
                {isFr ? 'Segments comportementaux réels' : 'Observed audience segments'}
              </p>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-medium">
                {stats.segments.map(([seg, c]) => (
                  <span key={seg} className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                    {seg} ({c})
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Anonymized real fingerprints table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Fingerprint className="w-4 h-4 text-teal-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isFr ? 'Empreintes réelles anonymisées (rotation 24h · 0 IP stockée)' : 'Anonymized daily fingerprints (24h rotation)'}
            </h3>
          </div>
          <div className="flex items-center gap-1 text-[11px]">
            {([
              ['all', isFr ? 'Tout' : 'All'],
              ['human', isFr ? 'Humains' : 'Humans'],
              ['bot', isFr ? 'Bots' : 'Bots'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterKind(key)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  filterKind === key
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto gseo-scroll max-h-[380px]">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-5 font-medium">{isFr ? 'Empreinte' : 'Hash'}</th>
                <th className="py-2.5 px-3 font-medium">{isFr ? 'Type' : 'Type'}</th>
                <th className="py-2.5 px-3 font-medium">{isFr ? 'Navigateur / OS' : 'Browser / OS'}</th>
                <th className="py-2.5 px-3 font-medium">{isFr ? 'Appareil / Écran' : 'Device / Screen'}</th>
                <th className="py-2.5 px-3 font-medium">{isFr ? 'Profil / Pays' : 'Segment / Country'}</th>
                <th className="py-2.5 px-5 font-medium text-right">{isFr ? 'Hits · Vu' : 'Hits · Seen'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {visibleFingerprints.map((fp) => {
                const badge = trafficBadge(fp.kind, isFr);
                return (
                  <tr key={fp.hash} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white">#{fp.hash}</td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                      <span className="font-medium">{fp.browser}</span>
                      <span className="text-slate-400"> · {fp.os}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        {fp.device === 'mobile' ? <Smartphone className="w-3 h-3" /> : <Laptop className="w-3 h-3" />}
                        <span>{fp.deviceModel}</span>
                        {fp.screenSize !== '—' && <span className="text-slate-400">({fp.screenSize})</span>}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                      <span>{fp.segment}</span>
                      <span className="font-mono text-slate-400"> · {fp.country}</span>
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      <span className="text-slate-900 dark:text-white font-semibold">{fp.hits}</span>
                      {' · '}
                      {new Date(fp.lastSeen).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                );
              })}
              {visibleFingerprints.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    {isFr
                      ? 'Aucune empreinte correspondant à ce filtre sur la période.'
                      : 'No fingerprints match this filter in the current period.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Optional 1-click audience micro-survey (replaces friction-heavy signup age fields) */}
      {!compact && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-teal-600" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {isFr ? 'Tranches d’âge volontaires (1 clic, sans formulaire)' : 'Voluntary age ranges (1-click poll)'}
                </h3>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                {surveys.length} {isFr ? 'réponse(s)' : 'response(s)'}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {AGE_BUCKETS.map((bucket) => {
                const count = ageCounts[bucket] || 0;
                const pct = surveys.length > 0 ? Math.round((count / surveys.length) * 100) : 0;
                return (
                  <div key={bucket} className="flex items-center gap-3">
                    <span className="font-mono w-12 text-slate-600 dark:text-slate-300 shrink-0">{bucket}</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-teal-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="font-mono w-16 text-right tabular-nums text-slate-900 dark:text-white shrink-0">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              {isFr
                ? 'Plutôt que de ralentir l’inscription sur WhatsAds, Geniis ou Genuis SEO, ce micro-sondage facultatif recueille des tranches d’âge anonymes uniquement quand le visiteur le souhaite. Les tranches de masse restent aussi importables via GA4 / Meta Ads / TikTok Ads.'
                : 'Instead of slowing down signups on WhatsAds, Geniis, or Genuis SEO, this optional 1-click poll gathers anonymous age ranges voluntarily. Large-scale demographics also sync via GA4 / Meta / TikTok Ads.'}
            </p>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {isFr
                ? 'Activer le micro-sondage facultatif sur une page (remerciement, contact…)'
                : 'Enable the optional 1-click poll on any page (thank-you, contact…)'}
            </p>
            <pre className="p-3 rounded-xl bg-slate-950 text-teal-300 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap break-all">
              {surveySnippet}
            </pre>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopySurvey}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {copiedSurvey ? <Check className="w-3.5 h-3.5 text-teal-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSurvey ? (isFr ? 'Copié' : 'Copied') : (isFr ? 'Copier /survey.js' : 'Copy /survey.js')}</span>
              </button>
              <span className="text-[11px] text-slate-500">
                {isFr ? '0 cookie · 100 % anonyme · désactivable en 1 clic' : 'Cookieless · 100% anonymous · dismissible'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
