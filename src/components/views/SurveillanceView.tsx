import React, { useEffect, useMemo, useState } from 'react';
import { useNotifications } from '../../lib/notifications';
import {
  CheckCircle2,
  Eye,
  Lock,
  MapPin,
  MessageSquareText,
  Radar,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  InjectionPlacement,
  Lang,
  Organization,
  PlanConfig,
  SemanticSurveillanceOpportunity,
  SeoDiffGuardRecord,
  SiteRecord,
  SocialChannelRecord,
  SocialCommentInsight,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { InjectionPlacementModal, getPlacementMeta } from '../InjectionPlacementModal';
import { KeywordTelemetryStrip, buildOpportunitySeries } from '../ui/KeywordMiniCharts';
import { SocialWatchPanel } from './surveillance/SocialWatchPanel';

interface SurveillanceViewProps {
  lang: Lang;
  site?: SiteRecord;
  organization: Organization;
  plans: PlanConfig[];
  featureFlags: Record<string, boolean>;
  opportunities: SemanticSurveillanceOpportunity[];
  socialChannels: SocialChannelRecord[];
  socialComments: SocialCommentInsight[];
  seoDiffGuards: SeoDiffGuardRecord[];
  onRefresh: () => void;
  onOpenAdmin: () => void;
  isAdmin?: boolean;
}

export const SurveillanceView: React.FC<SurveillanceViewProps> = ({
  lang,
  site,
  organization,
  plans,
  featureFlags,
  opportunities,
  socialChannels,
  socialComments,
  seoDiffGuards,
  onRefresh,
  onOpenAdmin,
  isAdmin = false,
}) => {
  const [activeTab, setActiveTab] = useState<'opportunities' | 'social'>('opportunities');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [intentFilter, setIntentFilter] = useState<'ALL' | 'commercial' | 'informational' | 'transactional'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'detected' | 'injected' | 'dismissed'>('ALL');

  const [refreshing, setRefreshing] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [modalOpp, setModalOpp] = useState<SemanticSurveillanceOpportunity | null>(null);
  const { notifyOk } = useNotifications();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!feedback?.text) return;
    notifyOk(feedback.text, feedback.ok, { category: 'seo' });
  }, [feedback, notifyOk]);

  const activePlan = plans.find((p) => p.code === organization.planCode);
  const watchEnabled = (activePlan?.competitiveWatchEnabled ?? true) && (featureFlags.competitiveWatchAuto ?? true);
  const manualEnabled =
    (activePlan?.manualSemanticInjectionEnabled ?? true) && (featureFlags.semanticInjectionManual ?? true);
  const autoEnabled =
    (activePlan?.autoSemanticInjectionEnabled ?? false) && (featureFlags.semanticInjectionAuto ?? true);
  const autoLimit = activePlan?.autoInjectionMonthlyLimit ?? 0;

  const countries = useMemo(
    () => Array.from(new Set(opportunities.map((o) => o.countryCode || o.country))).sort(),
    [opportunities]
  );

  const sources = useMemo(() => {
    const base = ['Google', 'Google Trends', 'Bing', 'Yandex', 'YouTube', 'Facebook', 'Perplexity / IA', 'Rival Gap'];
    const actual = opportunities.map((o) => o.source || 'Rival Gap');
    return Array.from(new Set([...actual, ...base])).sort();
  }, [opportunities]);

  const filtered = useMemo(() => {
    return opportunities.filter((o) => {
      const c = o.countryCode || o.country;
      const src = o.source || 'Rival Gap';
      if (countryFilter !== 'ALL' && c !== countryFilter) return false;
      if (sourceFilter !== 'ALL' && src !== sourceFilter) return false;
      if (intentFilter !== 'ALL' && o.intent !== intentFilter) return false;
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      return true;
    });
  }, [opportunities, countryFilter, sourceFilter, intentFilter, statusFilter]);

  const injectedGuards = useMemo(
    () => seoDiffGuards.filter((g) => g.changeType === 'content' || g.changeType === 'schema').slice(0, 8),
    [seoDiffGuards]
  );

  const handleRefreshWatch = async () => {
    if (!site || refreshing) return;
    setRefreshing(true);
    setFeedback(null);
    try {
      const res = await api.refreshSurveillance(site.id);
      setFeedback({
        ok: true,
        text:
          lang === 'fr'
            ? `Veille actualisée : ${res.count ?? res.opportunities.length} opportunité(s) suivie(s) pour ${site.normalizedDomain}.`
            : `Watch refreshed: ${res.count ?? res.opportunities.length} opportunity(ies) tracked for ${site.normalizedDomain}.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Actualisation bloquée par le forfait' });
    } finally {
      setRefreshing(false);
    }
  };

  const handleApplyFromModal = async (
    opp: SemanticSurveillanceOpportunity,
    payload: {
      mode: 'manual' | 'auto_safe';
      placement: InjectionPlacement;
      targetUrl: string;
      h2: string;
      paragraph: string;
      faqQuestion: string;
      faqAnswer: string;
    }
  ) => {
    if (!site) return;
    setApplyingId(opp.id);
    setFeedback(null);
    try {
      const faqJsonLd = JSON.stringify(
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: payload.faqQuestion,
              acceptedAnswer: {
                '@type': 'Answer',
                text: payload.faqAnswer,
              },
            },
          ],
        },
        null,
        2
      );
      const res = await api.applySemanticInjection({
        siteId: site.id,
        opportunityId: opp.id,
        mode: payload.mode,
        placement: payload.placement,
        targetUrl: payload.targetUrl,
        injectedContent: {
          h2: payload.h2,
          paragraph: payload.paragraph,
          faqJsonLd,
        },
      });
      setModalOpp(null);
      setFeedback({
        ok: true,
        text:
          res.notice ||
          (lang === 'fr' ? 'Injection enregistrée avec Rollback Guard.' : 'Injection applied with Rollback Guard.'),
      });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Injection refusée' });
    } finally {
      setApplyingId(null);
    }
  };

  const handleDismiss = async (opp: SemanticSurveillanceOpportunity) => {
    try {
      await api.dismissSurveillance(opp.id);
      setFeedback({
        ok: true,
        text: lang === 'fr' ? `Opportunité « ${opp.query} » ignorée.` : `Opportunity "${opp.query}" dismissed.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Erreur' });
    }
  };

  const handleRollback = async (guardId: string) => {
    setRollingBackId(guardId);
    setFeedback(null);
    try {
      await api.rollbackDiffGuard(guardId);
      setFeedback({
        ok: true,
        text:
          lang === 'fr'
            ? 'Rollback Guard exécuté : la version précédente de la page a été restaurée.'
            : 'Rollback Guard executed: previous page snapshot restored.',
      });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Rollback impossible' });
    } finally {
      setRollingBackId(null);
    }
  };

  const detectedCount = opportunities.filter((o) => o.status === 'detected').length;
  const injectedCount = opportunities.filter((o) => o.status === 'injected').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            {lang === 'fr'
              ? 'Veille Concurrentielle Multi-Sources & Réseaux'
              : 'Multi-Source Competitive & Social Watch'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Google, Trends, Bing, Yandex, YouTube, Facebook & IA : détectez les opportunités et choisissez l’emplacement exact où injecter pour un crawl rapide.'
              : 'Google, Trends, Bing, Yandex, YouTube, Facebook & AI: spot opportunities and pick the exact injection zone for rapid crawler discovery.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefreshWatch}
          disabled={!site || refreshing || !watchEnabled}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>
            {refreshing
              ? lang === 'fr'
                ? 'Scan en cours…'
                : 'Scanning…'
              : lang === 'fr'
                ? 'Actualiser la veille'
                : 'Refresh watch'}
          </span>
        </button>
      </div>

      {/* Plan Entitlement Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
            <Radar className={`w-4 h-4 ${watchEnabled ? 'text-teal-500' : 'text-slate-400'}`} />
            {lang === 'fr' ? 'Veille auto :' : 'Auto watch:'}{' '}
            <strong className={watchEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
              {watchEnabled ? (lang === 'fr' ? 'Active' : 'Enabled') : lang === 'fr' ? 'Verrouillée' : 'Locked'}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            {manualEnabled ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-500" />
            )}
            {lang === 'fr' ? 'Injection manuelle :' : 'Manual injection:'}{' '}
            <strong>{manualEnabled ? (lang === 'fr' ? 'Autorisée' : 'Allowed') : lang === 'fr' ? 'Désactivée' : 'Disabled'}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            {autoEnabled ? <Zap className="w-3.5 h-3.5 text-teal-500" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
            {lang === 'fr' ? 'Auto-injection sécurisée :' : 'Safe auto-injection:'}{' '}
            <strong>
              {autoEnabled
                ? `${lang === 'fr' ? 'Active' : 'Enabled'} (${autoLimit}/mois)`
                : lang === 'fr'
                  ? 'Forfait supérieur requis'
                  : 'Higher plan required'}
            </strong>
          </span>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="text-teal-600 dark:text-teal-400 hover:underline font-medium shrink-0 text-left md:text-right"
          >
            {lang === 'fr' ? 'Configurer forfaits & réglages admin →' : 'Configure plans & admin settings →'}
          </button>
        )}
      </section>

      {/* Main Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('opportunities')}
          className={`inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'opportunities'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>
            {lang === 'fr'
              ? `Opportunités Multi-Sources (${opportunities.length})`
              : `Multi-Source Opportunities (${opportunities.length})`}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('social')}
          className={`inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'social'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <MessageSquareText className="w-4 h-4" />
          <span>
            {lang === 'fr'
              ? `Réseaux Sociaux & Commentaires (${socialChannels.length} · ${socialComments.length})`
              : `Social Channels & Comments (${socialChannels.length} · ${socialComments.length})`}
          </span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center justify-between gap-3 ${
            feedback.ok
              ? 'bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/30 text-teal-800 dark:text-teal-200'
              : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Fermer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'social' ? (
        <SocialWatchPanel
          lang={lang}
          site={site}
          channels={socialChannels}
          comments={socialComments}
          onRefresh={onRefresh}
          onOpportunityCreated={(q) => {
            setFeedback({
              ok: true,
              text:
                lang === 'fr'
                  ? `Opportunité « ${q} » ajoutée à la file d’injection guidée.`
                  : `Opportunity "${q}" added to the guided injection queue.`,
            });
          }}
        />
      ) : (
        <>
          {/* KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              {
                label: lang === 'fr' ? 'Opportunités actives' : 'Active opportunities',
                value: String(detectedCount),
                sub: lang === 'fr' ? 'Prêtes à injecter (zone guidée)' : 'Ready with guided zone',
              },
              {
                label: lang === 'fr' ? 'Injections déployées' : 'Deployed injections',
                value: String(injectedCount),
                sub: lang === 'fr' ? 'Sauvegardées via Rollback Guard' : 'Backed by Rollback Guard',
              },
              {
                label: lang === 'fr' ? 'Commentaires sociaux' : 'Social comments',
                value: String(socialComments.length),
                sub: lang === 'fr' ? 'YouTube, Facebook & réseaux' : 'YouTube, Facebook & social',
              },
              {
                label: lang === 'fr' ? 'Forfait actif' : 'Active plan',
                value: activePlan?.name || organization.planCode,
                sub: `v${activePlan?.version ?? 1}`,
              },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {k.value}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">{k.sub}</p>
              </div>
            ))}
          </section>

          {/* Filters */}
          <section className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filtrer par pays"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3"
            >
              <option value="ALL">{lang === 'fr' ? 'Tous pays' : 'All countries'}</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3"
            >
              <option value="ALL">{lang === 'fr' ? 'Toutes sources' : 'All sources'}</option>
              {sources.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par intention"
              value={intentFilter}
              onChange={(e) =>
                setIntentFilter(e.target.value as 'ALL' | 'commercial' | 'informational' | 'transactional')
              }
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3"
            >
              <option value="ALL">{lang === 'fr' ? 'Toutes intentions' : 'All intents'}</option>
              <option value="commercial">{lang === 'fr' ? 'Commerciale' : 'Commercial'}</option>
              <option value="transactional">{lang === 'fr' ? 'Transactionnelle' : 'Transactional'}</option>
              <option value="informational">{lang === 'fr' ? 'Informationnelle' : 'Informational'}</option>
            </select>

            <select
              aria-label="Filtrer par statut"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'detected' | 'injected' | 'dismissed')}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3"
            >
              <option value="ALL">{lang === 'fr' ? 'Tous statuts' : 'All statuses'}</option>
              <option value="detected">{lang === 'fr' ? 'Détectées' : 'Detected'}</option>
              <option value="injected">{lang === 'fr' ? 'Injectées' : 'Injected'}</option>
              <option value="dismissed">{lang === 'fr' ? 'Ignorées' : 'Dismissed'}</option>
            </select>
          </section>

          {/* Opportunity Cards */}
          {filtered.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] p-10 text-center space-y-2">
              <Sparkles className="w-7 h-7 text-teal-500 mx-auto" />
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Aucune opportunité pour ces filtres.' : 'No opportunities match these filters.'}
              </p>
            </section>
          ) : (
            <div className="space-y-4">
              {filtered.map((opp) => {
                const placeMeta = getPlacementMeta(opp.recommendedPlacement);
                const telemetry = buildOpportunitySeries(opp, lang);
                return (
                  <article
                    key={opp.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 min-w-0 flex-1">
                        <KeywordTelemetryStrip
                          points={telemetry.points}
                          bars={telemetry.bars}
                          tone={telemetry.tone}
                          badgeText={`+${opp.growthPct}%`}
                          caption={lang === 'fr' ? 'Évolution 30j' : '30d trend'}
                        />

                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-teal-600 dark:text-teal-400">
                              {opp.source || 'Rival Gap'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{opp.country}</span>
                            <span aria-hidden="true">·</span>
                            <span>{opp.intent}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                opp.status === 'injected'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : opp.status === 'dismissed'
                                    ? 'text-slate-400'
                                    : 'text-amber-600 dark:text-amber-400 font-medium'
                              }
                            >
                              {opp.status === 'injected'
                                ? lang === 'fr'
                                  ? 'Injectée'
                                  : 'Injected'
                                : opp.status === 'dismissed'
                                  ? lang === 'fr'
                                    ? 'Ignorée'
                                    : 'Dismissed'
                                  : lang === 'fr'
                                    ? 'Opportunité détectée'
                                    : 'Detected'}
                            </span>
                          </div>
                          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{opp.query}</h2>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            <span className="font-mono text-slate-500 truncate">
                              {lang === 'fr' ? 'Page cible : ' : 'Target URL: '}
                              {opp.targetUrl}
                            </span>
                            <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300 font-medium">
                              <MapPin className="w-3 h-3" />
                              <span>
                                {lang === 'fr' ? `Zone : ${placeMeta.labelFr}` : `Slot: ${placeMeta.labelEn}`} (
                                {opp.discoverySpeedLabel || (lang === 'fr' ? placeMeta.speedFr : placeMeta.speedEn)})
                              </span>
                            </span>
                          </div>
                          {opp.originCommentSnippet && (
                            <p className="text-[11px] italic text-slate-500 dark:text-slate-400">
                              {opp.originCommentSnippet}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-5 shrink-0 font-mono text-xs tabular-nums">
                        <div>
                          <p className="text-slate-500 text-[11px]">{lang === 'fr' ? 'Volume/mois' : 'Vol/mo'}</p>
                          <p className="text-base font-semibold text-slate-900 dark:text-white">
                            {opp.volumeMonthly.toLocaleString('fr-FR')}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-[11px]">{lang === 'fr' ? 'Croissance' : 'Growth'}</p>
                          <p className="text-base font-semibold text-emerald-600 dark:text-emerald-400">
                            +{opp.growthPct}%
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-[11px]">{lang === 'fr' ? 'Difficulté' : 'KD'}</p>
                          <p className="text-base font-semibold text-slate-700 dark:text-slate-300">
                            {opp.difficulty ?? 32}/100
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2 text-xs">
                      <p className="font-semibold text-slate-900 dark:text-white">H2 : {opp.targetH2}</p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{opp.proposedParagraph}</p>
                      <p className="text-[11px] text-teal-700 dark:text-teal-400 pt-1">
                        FAQ JSON-LD : « {opp.proposedFaqSchema.question} »
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setModalOpp(opp)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'fr'
                            ? 'Où injecter & Aperçu Avant/Après'
                            : 'Where to inject & Before/After'}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        {opp.status !== 'dismissed' && opp.status !== 'injected' && (
                          <button
                            type="button"
                            onClick={() => handleDismiss(opp)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{lang === 'fr' ? 'Ignorer' : 'Dismiss'}</span>
                          </button>
                        )}

                        {opp.status !== 'injected' && (
                          <button
                            type="button"
                            disabled={applyingId === opp.id}
                            onClick={() => setModalOpp(opp)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>
                              {applyingId === opp.id
                                ? '…'
                                : lang === 'fr'
                                  ? 'Choisir zone & Injecter'
                                  : 'Choose zone & Inject'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Rollback Guard History */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-500" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr'
                    ? 'Historique Rollback Guard (restauration 1 seconde)'
                    : 'Rollback Guard History (1-second restore)'}
                </h2>
              </div>
              <span className="font-mono text-xs text-slate-500">{injectedGuards.length} snapshot(s)</span>
            </div>

            {injectedGuards.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">
                {lang === 'fr'
                  ? 'Aucune injection sémantique sauvegardée pour ce site.'
                  : 'No semantic injection snapshots saved for this site yet.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70 gseo-scroll max-h-[380px] pr-1">
                {injectedGuards.map((g) => (
                  <div
                    key={g.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-slate-900 dark:text-white truncate">{g.summary}</p>
                      <p className="font-mono text-[11px] text-slate-500 truncate">
                        {g.targetUrl} · {g.status} · {new Date(g.createdAt).toLocaleString('fr-FR')}
                      </p>
                    </div>
                    {g.status !== 'rolled_back' ? (
                      <button
                        type="button"
                        disabled={rollingBackId === g.id}
                        onClick={() => handleRollback(g.id)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>
                          {rollingBackId === g.id ? '…' : lang === 'fr' ? 'Restaurer (Rollback)' : 'Rollback'}
                        </span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {lang === 'fr' ? 'Restauré' : 'Rolled back'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Guided Injection Placement Modal */}
      {modalOpp && (
        <InjectionPlacementModal
          open={Boolean(modalOpp)}
          lang={lang}
          query={modalOpp.query}
          targetUrl={modalOpp.targetUrl}
          initialH2={modalOpp.targetH2}
          initialParagraph={modalOpp.proposedParagraph}
          initialFaqQuestion={modalOpp.proposedFaqSchema.question}
          initialFaqAnswer={modalOpp.proposedFaqSchema.answer}
          recommendedPlacement={modalOpp.recommendedPlacement}
          originCommentSnippet={modalOpp.originCommentSnippet}
          manualEnabled={manualEnabled}
          autoEnabled={autoEnabled}
          busy={applyingId === modalOpp.id}
          onClose={() => setModalOpp(null)}
          onApply={(payload) => handleApplyFromModal(modalOpp, payload)}
        />
      )}
    </div>
  );
};
