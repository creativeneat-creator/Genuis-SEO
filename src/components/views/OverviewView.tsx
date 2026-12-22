import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Archive,
  ArrowUpRight,
  ChevronRight,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AuditReport, DailyRollup, InfrastructureMetrics, Lang, SiteRecord } from '../../../shared/types';
import type { ViewId } from '../../lib/i18n';
import { getDict } from '../../lib/i18n';

interface OverviewViewProps {
  lang: Lang;
  sites: SiteRecord[];
  activeSite?: SiteRecord;
  rollups: DailyRollup[];
  latestAudit?: AuditReport;
  infra: InfrastructureMetrics;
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
}

const ScoreRing: React.FC<{ score: number }> = ({ score }) => {
  const clamped = Math.max(0, Math.min(100, score));
  const r = 42;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const color = clamped >= 80 ? '#14B8A6' : clamped >= 55 ? '#F59E0B' : '#EF4444';
  return (
    <div className="relative flex items-center justify-center w-24 h-24 shrink-0">
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-slate-200 dark:text-slate-800" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{clamped}</span>
        <span className="text-[10px] text-slate-500 dark:text-slate-400">/100</span>
      </div>
    </div>
  );
};

export const OverviewView: React.FC<OverviewViewProps> = ({
  lang,
  sites,
  activeSite,
  rollups,
  latestAudit,
  infra,
  auditing,
  onSelectSite,
  onRunAudit,
  onNavigate,
  onCreateSite,
  onArchiveSite,
}) => {
  const t = getDict(lang);
  const [showAdd, setShowAdd] = useState(false);
  const [siteName, setSiteName] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [assetKind, setAssetKind] = useState<'website' | 'local_store' | 'landing_page'>('website');
  const [countryCode, setCountryCode] = useState('BJ');
  const [city, setCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    setSaving(true);
    try {
      await onCreateSite({ siteName, siteUrl, assetKind, countryCode, city: city || undefined });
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

  const chartData = rollups.slice(-14).map((r) => ({
    day: r.day.slice(5),
    visiteurs: r.uniqueVisitors,
    pages: r.pageviews,
  }));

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
                ? 'Aucune donnée fictive n’est chargée en production. Ajoutez votre premier site web ou synchronisez une vitrine via le pont WhatsAds / Geniis pour démarrer un Audit Express.'
                : 'No mock data is seeded in production. Add your first website or sync an asset from WhatsAds / Geniis to run an Express Audit.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Ajouter votre premier site' : 'Add your first site'}</span>
          </button>
        </section>
      )}

      {/* Hero Anchor */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-5 min-w-0">
            <ScoreRing score={activeSite?.seoScore || 0} />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {activeSite?.sourceProduct === 'whatsads'
                    ? t.common.syncedWhatsAds
                    : activeSite?.sourceProduct === 'geniis'
                      ? t.common.syncedGeniis
                      : lang === 'fr' ? 'Propriété directe Genuis SEO' : 'Direct Genuis SEO property'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeSite?.provider || 'Web'}</span>
                <span aria-hidden="true">·</span>
                <span>{activeSite?.countryCode || '—'}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                {activeSite?.siteName || (lang === 'fr' ? 'Aucun site sélectionné' : 'No site selected')}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 truncate font-mono">
                {activeSite?.siteUrl || '—'}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-teal-600 dark:text-teal-400">
                  {activeSite?.trackingStatus === 'tracking_active' ? t.common.trackingActive : t.common.trackingPending}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {lang === 'fr' ? 'Potentiel estimé' : 'Estimated upside'} +{activeSite?.estimatedTrafficUpsidePercent || 0}%
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <button
              onClick={onRunAudit}
              disabled={!activeSite || auditing}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${auditing ? 'animate-spin' : ''}`} />
              <span>{auditing ? t.auditing : t.runAudit}</span>
            </button>
            <button
              onClick={() => setShowAdd(true)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addSite}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: t.common.visitors, value: (activeSite?.monthlyVisitors || 0).toLocaleString('fr-FR'), note: lang === 'fr' ? 'Rollups 30 jours' : '30-day rollups' },
          { label: t.common.keywords, value: String(activeSite?.rankedKeywords || 0), note: lang === 'fr' ? 'Positions observées' : 'Observed ranks' },
          { label: t.common.alerts, value: String(activeSite?.criticalIssuesCount || 0), note: lang === 'fr' ? 'Priorité technique' : 'Technical priority' },
          { label: t.common.speed, value: `${activeSite?.loadSpeedMs || 0} ms`, note: `${activeSite?.indexedPages || 0} ${lang === 'fr' ? 'pages indexées' : 'indexed'}` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {kpi.value}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{kpi.note}</p>
          </div>
        ))}
      </section>

      {/* Split Content: Traffic Trend + Growth Hub Actions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Audience organique agrégée (14 derniers jours)' : 'Aggregated organic traffic (last 14 days)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'fr'
                  ? 'Source : analytics_daily_rollups · 1 ligne/jour/site (anti-egress Supabase)'
                  : 'Source: analytics_daily_rollups · 1 row/day/site (Supabase egress guard)'}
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
          <div className="h-60 w-full">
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

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col">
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
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1">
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
          <div className="pt-4 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
              Supabase {infra.supabase.diskUsagePct}% / 500 Mo
            </span>
            <button onClick={() => onNavigate('admin')} className="hover:text-slate-900 dark:hover:text-white underline">
              {lang === 'fr' ? 'Gérer' : 'Manage'}
            </button>
          </div>
        </section>
      </div>

      {/* Connected Sites Portfolio */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Actifs & sites connectés' : 'Connected Sites & Assets'}
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {sites.length} {lang === 'fr' ? 'actifs' : 'assets'}
          </span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {sites.map((site) => {
            const selected = site.id === activeSite?.id;
            return (
              <div
                key={site.id}
                className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors min-h-[60px] ${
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
                <div className="flex items-center gap-5 shrink-0 font-mono text-xs tabular-nums">
                  <div className="text-right">
                    <p className="text-slate-900 dark:text-white font-semibold">{site.seoScore}/100</p>
                    <p className="text-[11px] text-slate-500">SEO</p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-900 dark:text-white font-semibold">{site.monthlyVisitors.toLocaleString('fr-FR')}</p>
                    <p className="text-[11px] text-slate-500">{lang === 'fr' ? 'visiteurs' : 'visits'}</p>
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className={site.criticalIssuesCount > 0 ? 'text-rose-500 font-semibold' : 'text-teal-500 font-semibold'}>
                      {site.criticalIssuesCount}
                    </p>
                    <p className="text-[11px] text-slate-500">{lang === 'fr' ? 'alertes' : 'alerts'}</p>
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
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Passerelle WhatsAds</p>
            <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5">
              {lang === 'fr'
                ? 'Développer votre visibilité publicitaire sans quitter votre autonomie SEO'
                : 'Amplify paid visibility while keeping SEO data fully separate'}
            </p>
          </div>
          <button
            onClick={() => onNavigate('integrations')}
            className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {lang === 'fr' ? 'Configurer' : 'Configure'}
          </button>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Passerelle Geniis</p>
            <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5">
              {lang === 'fr'
                ? 'Autoriser des agents IA métiers avec permissions granulaires et validation humaine'
                : 'Grant scoped SEO tools to Geniis AI agents with human approval'}
            </p>
          </div>
          <button
            onClick={() => onNavigate('intelligence')}
            className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {lang === 'fr' ? 'Gérer' : 'Manage'}
          </button>
        </div>
      </section>

      {/* Add Site Modal / Bottom Sheet on mobile */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 pb-safe"
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t.addSite}</h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'fr' ? 'Nom du site ou de la vitrine' : 'Site or store name'}
                </label>
                <input
                  required
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="Ex: Ma Boutique Cotonou"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  URL publique (HTTPS recommandé)
                </label>
                <input
                  required
                  type="url"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  placeholder="https://exemple.com"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Type</label>
                  <select
                    value={assetKind}
                    onChange={(e) => setAssetKind(e.target.value as 'website' | 'local_store' | 'landing_page')}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="website">Site web</option>
                    <option value="local_store">Vitrine locale</option>
                    <option value="landing_page">Landing page</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Pays</label>
                  <input
                    maxLength={2}
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm uppercase font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              {assetKind === 'local_store' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ville</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Cotonou, Dakar, Abidjan…"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}
              {formErr && <p className="text-xs text-rose-500">{formErr}</p>}
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-60"
              >
                {saving ? '…' : t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
