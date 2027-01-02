import React, { useEffect, useMemo, useState } from 'react';
import { useNotifications } from '../../lib/notifications';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Filter,
  Globe,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { CompetitorRecord, Lang, Organization, PlanConfig, SiteRecord } from '../../../shared/types';
import { api } from '../../lib/api';

interface CompetitorsViewProps {
  lang: Lang;
  site?: SiteRecord;
  organization: Organization;
  plans: PlanConfig[];
  competitors: CompetitorRecord[];
  onRefresh: () => void;
  onOpenSurveillance: () => void;
}

export const CompetitorsView: React.FC<CompetitorsViewProps> = ({
  lang,
  site,
  organization,
  plans,
  competitors,
  onRefresh,
  onOpenSurveillance,
}) => {
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [originFilter, setOriginFilter] = useState<'ALL' | 'auto_detection' | 'user'>('ALL');
  const [threatFilter, setThreatFilter] = useState<'ALL' | 'high' | 'medium' | 'low'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [domainInput, setDomainInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [countryInput, setCountryInput] = useState(site?.countryCode || 'BJ');
  const [categoryInput, setCategoryInput] = useState(site?.category || 'E-commerce & Services');
  const [submitting, setSubmitting] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const { notifyOk } = useNotifications();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!feedback?.text) return;
    notifyOk(feedback.text, feedback.ok, { category: 'seo' });
  }, [feedback, notifyOk]);
  const [selectedCompetitor, setSelectedCompetitor] = useState<CompetitorRecord | null>(null);

  const activePlan = plans.find((p) => p.code === organization.planCode);
  const competitorsLimit = activePlan?.competitorsLimit ?? 20;

  const countries = useMemo(
    () => Array.from(new Set(competitors.map((c) => c.countryCode || c.country || 'N/A'))).sort(),
    [competitors]
  );

  const categories = useMemo(
    () => Array.from(new Set(competitors.map((c) => c.category || 'Général'))).sort(),
    [competitors]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return competitors.filter((c) => {
      const cCountry = c.countryCode || c.country || 'N/A';
      const cCat = c.category || 'Général';
      const gda = c.gdaScore ?? 50;
      if (countryFilter !== 'ALL' && cCountry !== countryFilter) return false;
      if (categoryFilter !== 'ALL' && cCat !== categoryFilter) return false;
      if (originFilter !== 'ALL' && (c.addedBy || 'auto_detection') !== originFilter) return false;
      if (threatFilter === 'high' && gda < 65) return false;
      if (threatFilter === 'medium' && (gda < 40 || gda >= 65)) return false;
      if (threatFilter === 'low' && gda >= 40) return false;
      if (q) {
        const hay = `${c.domain} ${c.displayName || ''} ${cCat} ${c.country || ''} ${(c.recentKeywordsWon || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [competitors, countryFilter, categoryFilter, originFilter, threatFilter, searchQuery]);

  const avgCompetitorGda = useMemo(() => {
    if (competitors.length === 0) return 0;
    return Math.round(competitors.reduce((s, c) => s + (c.gdaScore ?? 45), 0) / competitors.length);
  }, [competitors]);

  const totalKeywordGap = useMemo(
    () => competitors.reduce((s, c) => s + (c.keywordGapCount || 0), 0),
    [competitors]
  );

  const handleAutoDetect = async () => {
    if (!site || detecting) return;
    setDetecting(true);
    setFeedback(null);
    try {
      const res = await api.autoDetectCompetitors(site.id);
      setFeedback({
        ok: true,
        text:
          lang === 'fr'
            ? `${res.count} concurrent(s) détecté(s) et analysé(s) automatiquement pour ${site.normalizedDomain}.`
            : `${res.count} competitor(s) automatically detected and analyzed for ${site.normalizedDomain}.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Erreur auto-détection' });
    } finally {
      setDetecting(false);
    }
  };

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !domainInput.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.addCompetitor(site.id, domainInput.trim(), {
        displayName: displayNameInput.trim() || undefined,
        country: countryInput.trim().toUpperCase() || undefined,
        category: categoryInput.trim() || undefined,
      });
      setDomainInput('');
      setDisplayNameInput('');
      setShowAddModal(false);
      setFeedback({
        ok: true,
        text:
          lang === 'fr'
            ? `Concurrent « ${res.competitor.domain} » ajouté et analysé (GDA ${res.competitor.gdaScore ?? '—'}/100).`
            : `Competitor "${res.competitor.domain}" added and analyzed (GDA ${res.competitor.gdaScore ?? '—'}/100).`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Erreur ajout concurrent' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckCompetitor = async (comp: CompetitorRecord) => {
    setCheckingId(comp.id);
    try {
      const res = await api.checkCompetitor(comp.id);
      if (selectedCompetitor?.id === comp.id) {
        setSelectedCompetitor(res.competitor);
      }
      setFeedback({
        ok: true,
        text:
          lang === 'fr'
            ? `Relevé en direct terminé pour ${comp.domain}.`
            : `Live check completed for ${comp.domain}.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Vérification impossible' });
    } finally {
      setCheckingId(null);
    }
  };

  const siteGda = site?.gdaScore ?? 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            {lang === 'fr' ? 'Sites Concurrents & Benchmark GDA' : 'Competitor Sites & GDA Benchmark'}
          </h1>
          <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1 leading-snug">
            {lang === 'fr'
              ? 'Détection automatique par pays et catégorie, ajout manuel illimité selon le forfait, écarts de mots-clés et évolution historique.'
              : 'Automatic detection by country & category, manual tracking per plan quota, keyword gap matrix and historical visibility evolution.'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleAutoDetect}
            disabled={!site || detecting}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] sm:min-h-[42px] px-3 sm:px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11.5px] sm:text-xs font-medium disabled:opacity-60 whitespace-nowrap"
          >
            <Sparkles className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-500 shrink-0 ${detecting ? 'animate-spin' : ''}`} />
            <span className="sm:hidden truncate">
              {detecting ? (lang === 'fr' ? 'Analyse…' : 'Scanning…') : lang === 'fr' ? 'Détecter' : 'Auto-detect'}
            </span>
            <span className="hidden sm:inline">
              {detecting
                ? lang === 'fr'
                  ? 'Analyse en cours…'
                  : 'Scanning…'
                : lang === 'fr'
                  ? 'Détecter automatiquement'
                  : 'Auto-detect rivals'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCountryInput(site?.countryCode || 'BJ');
              setCategoryInput(site?.category || 'E-commerce & Services');
              setShowAddModal(true);
            }}
            disabled={!site}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] sm:min-h-[42px] px-3 sm:px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11.5px] sm:text-xs font-medium disabled:opacity-60 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="sm:hidden truncate">{lang === 'fr' ? 'Ajouter' : 'Add'}</span>
            <span className="hidden sm:inline">{lang === 'fr' ? 'Ajouter un concurrent' : 'Add competitor'}</span>
          </button>
        </div>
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

      {/* Top Benchmark KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3 sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              {lang === 'fr' ? 'Autorité (GDA)' : 'Authority (GDA)'}
            </p>
            <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-500 shrink-0" />
          </div>
          <p className="mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {siteGda}<span className="text-xs sm:text-sm text-slate-400">/100</span>
          </p>
          <p className={`mt-1 text-[10.5px] sm:text-[11px] font-medium truncate ${(site?.gdaDeltaVsSector ?? 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
            {(site?.gdaDeltaVsSector ?? 0) >= 0 ? '+' : ''}
            {site?.gdaDeltaVsSector ?? 0} {lang === 'fr' ? 'pts vs secteur' : 'pts vs sector'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {lang === 'fr' ? 'Concurrents suivis' : 'Tracked rivals'}
          </p>
          <p className="mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {competitors.length}
            <span className="text-xs sm:text-sm text-slate-400"> / {competitorsLimit}</span>
          </p>
          <p className="mt-1 text-[10.5px] sm:text-[11px] text-slate-500 truncate">
            {lang === 'fr' ? `Forfait ${activePlan?.name || organization.planCode}` : `Plan ${activePlan?.name || organization.planCode}`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'GDA moyen des rivaux' : 'Avg rival GDA'}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {avgCompetitorGda}<span className="text-sm text-slate-400">/100</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {siteGda >= avgCompetitorGda
              ? lang === 'fr' ? 'Avance d’autorité active' : 'Authority lead active'
              : lang === 'fr' ? 'Écart à combler' : 'Gap to close'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSurveillance}
          className="text-left rounded-2xl border border-teal-500/30 bg-teal-500/5 hover:bg-teal-500/10 transition-colors p-4 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs text-teal-700 dark:text-teal-300 font-medium">
              {lang === 'fr' ? 'Mots-clés manqués' : 'Keyword gap'}
            </p>
            <ArrowUpRight className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {totalKeywordGap.toLocaleString('fr-FR')}
          </p>
          <p className="mt-1 text-[11px] text-teal-700 dark:text-teal-400 font-medium">
            {lang === 'fr' ? 'Ouvrir la Veille & Injection →' : 'Open Watch & Injection →'}
          </p>
        </button>
      </section>

      {/* Filters Toolbar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'fr'
                ? 'Filtrer par domaine, catégorie, pays ou mot-clé…'
                : 'Filter by domain, category, country or keyword…'
            }
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
          <select
            aria-label="Filtrer par pays"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">{lang === 'fr' ? 'Tous pays' : 'All countries'}</option>
            {countries.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            aria-label="Filtrer par catégorie"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">{lang === 'fr' ? 'Toutes catégories' : 'All categories'}</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          <select
            aria-label="Filtrer par origine"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as 'ALL' | 'auto_detection' | 'user')}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">{lang === 'fr' ? 'Auto & Manuels' : 'Auto & Manual'}</option>
            <option value="auto_detection">{lang === 'fr' ? 'Auto-détectés' : 'Auto-detected'}</option>
            <option value="user">{lang === 'fr' ? 'Ajoutés manuellement' : 'Manually added'}</option>
          </select>

          <select
            aria-label="Filtrer par niveau de menace"
            value={threatFilter}
            onChange={(e) => setThreatFilter(e.target.value as 'ALL' | 'high' | 'medium' | 'low')}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">{lang === 'fr' ? 'Toutes menaces' : 'All threat levels'}</option>
            <option value="high">{lang === 'fr' ? 'Forte (GDA ≥ 65)' : 'High (GDA ≥ 65)'}</option>
            <option value="medium">{lang === 'fr' ? 'Moyenne (40–64)' : 'Medium (40–64)'}</option>
            <option value="low">{lang === 'fr' ? 'Faible (< 40)' : 'Low (< 40)'}</option>
          </select>
        </div>
      </section>

      {/* Competitor Cards / Matrix */}
      {filtered.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] p-10 text-center space-y-3">
          <Compass className="w-8 h-8 text-teal-500 mx-auto" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            {lang === 'fr'
              ? 'Aucun concurrent ne correspond aux filtres sélectionnés.'
              : 'No competitors match the current filters.'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {lang === 'fr'
              ? 'Lancez une détection automatique pour identifier les leaders SERP de votre marché, ou ajoutez un concurrent manuellement.'
              : 'Run auto-detection to discover SERP leaders in your niche, or manually track a competitor domain.'}
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {filtered.map((comp) => {
            const gda = comp.gdaScore ?? 50;
            const threatLevel =
              gda >= 65
                ? { label: lang === 'fr' ? 'Menace forte' : 'High threat', cls: 'text-rose-600 dark:text-rose-400' }
                : gda >= 40
                  ? { label: lang === 'fr' ? 'Menace modérée' : 'Moderate threat', cls: 'text-amber-600 dark:text-amber-400' }
                  : { label: lang === 'fr' ? 'Menace faible' : 'Low threat', cls: 'text-emerald-600 dark:text-emerald-400' };
            const isManual = comp.addedBy === 'user';
            const evo = comp.evolution || [];
            const firstVis = evo[0]?.visibility ?? comp.visibilityScore;
            const lastVis = evo[evo.length - 1]?.visibility ?? comp.visibilityScore;
            const visDelta = Math.round((lastVis - firstVis) * 10) / 10;

            return (
              <article
                key={comp.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <Globe className="w-4 h-4 text-teal-500 shrink-0" />
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                        {comp.displayName || comp.domain}
                      </h2>
                      <span className="font-mono text-xs text-slate-500">{comp.domain}</span>
                      <span className={`text-[11px] font-medium ${threatLevel.cls}`}>
                        · {threatLevel.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>{comp.country || comp.countryCode || '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{comp.category || 'Général'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {isManual
                          ? lang === 'fr' ? 'Ajout manuel' : 'Manual'
                          : lang === 'fr' ? 'Auto-détecté' : 'Auto-detected'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {lang === 'fr' ? 'Position moy.' : 'Avg pos.'} {comp.avgPosition ?? '—'}
                      </span>
                    </div>
                  </div>

                  {/* Numeric Metrics */}
                  <div className="flex flex-wrap items-center gap-5 shrink-0 font-mono text-xs tabular-nums">
                    <div>
                      <p className="text-slate-500 text-[11px]">GDA</p>
                      <p className="text-base font-semibold text-slate-900 dark:text-white">{gda}/100</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-[11px]">{lang === 'fr' ? 'Visibilité' : 'Visibility'}</p>
                      <p className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                        {comp.visibilityScore}%
                        <span className={`text-[11px] ${visDelta >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {visDelta >= 0 ? `+${visDelta}` : visDelta}
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-[11px]">{lang === 'fr' ? 'Gap mots-clés' : 'KW Gap'}</p>
                      <p className="text-base font-semibold text-teal-600 dark:text-teal-400">
                        {comp.keywordGapCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-[11px]">{lang === 'fr' ? 'Communs' : 'Shared'}</p>
                      <p className="text-base font-semibold text-slate-700 dark:text-slate-300">
                        {comp.sharedKeywordsCount ?? 0}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Strengths / Weaknesses */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                  <div className="space-y-1.5">
                    <p className="font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Points forts détectés' : 'Detected strengths'}</span>
                    </p>
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300 pl-5 list-disc">
                      {(comp.strengths && comp.strengths.length > 0
                        ? comp.strengths
                        : [lang === 'fr' ? 'Autorité de marque établie sur ses requêtes clés.' : 'Established brand authority on core queries.']
                      ).map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <p className="font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Faiblesses exploitables' : 'Exploitable weaknesses'}</span>
                    </p>
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300 pl-5 list-disc">
                      {(comp.weaknesses && comp.weaknesses.length > 0
                        ? comp.weaknesses
                        : [lang === 'fr' ? 'Opportunités longue traîne et données structurées FAQ à capter.' : 'Long-tail and FAQ schema opportunities available.']
                      ).map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Keywords snippet + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'fr' ? 'Derniers mots-clés : ' : 'Recent keywords: '}
                    </span>
                    {comp.recentKeywordsWon && comp.recentKeywordsWon.length > 0
                      ? comp.recentKeywordsWon.join(', ')
                      : comp.changeSummary}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCheckCompetitor(comp)}
                      disabled={checkingId === comp.id}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingId === comp.id ? 'animate-spin' : ''}`} />
                      <span>{lang === 'fr' ? 'Vérifier' : 'Check'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCompetitor(comp)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium whitespace-nowrap"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'fr' ? 'Voir l’évolution détaillée' : 'View detailed evolution'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Manual Add Competitor Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleAddCompetitor}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Ajouter un concurrent manuellement' : 'Manually add competitor'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'fr' ? 'Domaine du concurrent' : 'Competitor domain'}
                </label>
                <input
                  required
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder="ex: concurrent-leader.com"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'fr' ? 'Nom commercial (optionnel)' : 'Display name (optional)'}
                </label>
                <input
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  placeholder="Ex: Leader Local Pro"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'fr' ? 'Code pays' : 'Country code'}
                  </label>
                  <input
                    maxLength={2}
                    value={countryInput}
                    onChange={(e) => setCountryInput(e.target.value.toUpperCase())}
                    placeholder="BJ"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-mono uppercase text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'fr' ? 'Catégorie' : 'Category'}
                  </label>
                  <input
                    value={categoryInput}
                    onChange={(e) => setCategoryInput(e.target.value)}
                    placeholder="E-commerce"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                {lang === 'fr'
                  ? `Quota du forfait actuel : ${competitors.length}/${competitorsLimit} concurrents suivis.`
                  : `Current plan quota: ${competitors.length}/${competitorsLimit} competitors tracked.`}
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {lang === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
              >
                {submitting ? '…' : lang === 'fr' ? 'Ajouter & analyser' : 'Add & analyze'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Detailed Competitor Evolution Drawer / Modal */}
      {selectedCompetitor && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedCompetitor(null)}
        >
          <aside
            className="w-full max-w-2xl h-full overflow-y-auto bg-white dark:bg-[#0B101B] border-l border-slate-200 dark:border-slate-800 p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs text-teal-600 dark:text-teal-400 font-medium">
                  {lang === 'fr' ? 'Évolution détaillée du concurrent' : 'Detailed competitor evolution'}
                </p>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                  {selectedCompetitor.displayName || selectedCompetitor.domain}
                </h2>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  {selectedCompetitor.domain} · {selectedCompetitor.country || selectedCompetitor.countryCode || '—'} ·{' '}
                  {selectedCompetitor.category || 'Général'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCompetitor(null)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] font-sans text-slate-500">GDA</p>
                <p className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {selectedCompetitor.gdaScore ?? 50}/100
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] font-sans text-slate-500">{lang === 'fr' ? 'Position moy.' : 'Avg Pos.'}</p>
                <p className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {selectedCompetitor.avgPosition ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] font-sans text-slate-500">{lang === 'fr' ? 'Écart contenu' : 'Content gap'}</p>
                <p className="text-lg font-semibold text-teal-600 dark:text-teal-400 mt-0.5">
                  {selectedCompetitor.contentGapCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[11px] font-sans text-slate-500">{lang === 'fr' ? 'Rythme est.' : 'Est. cadence'}</p>
                <p className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {Math.max(2, Math.round((selectedCompetitor.contentGapCount || 8) / 2))}/m
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0F1623] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Courbe de visibilité SEO (évolution mensuelle)' : 'SEO visibility curve (monthly)'}
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={
                      selectedCompetitor.evolution && selectedCompetitor.evolution.length > 0
                        ? selectedCompetitor.evolution
                        : [{ month: 'Actuel', visibility: selectedCompetitor.visibilityScore, keywordsCount: selectedCompetitor.keywordGapCount, top3Count: 4 }]
                    }
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="compVisFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0D9488" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" strokeOpacity={0.2} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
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
                    <Area type="monotone" dataKey="visibility" name="Visibilité (%)" stroke="#14B8A6" strokeWidth={2} fill="url(#compVisFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0F1623] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Mots-clés classés & Top 3' : 'Ranked keywords & Top 3'}
              </h3>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={
                      selectedCompetitor.evolution && selectedCompetitor.evolution.length > 0
                        ? selectedCompetitor.evolution
                        : [{ month: 'Actuel', visibility: selectedCompetitor.visibilityScore, keywordsCount: selectedCompetitor.keywordGapCount, top3Count: 4 }]
                    }
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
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
                    <Area type="monotone" dataKey="keywordsCount" name="Mots-clés totaux" stroke="#6366F1" strokeWidth={2} fillOpacity={0.1} fill="#6366F1" />
                    <Area type="monotone" dataKey="top3Count" name="Positions Top 3" stroke="#10B981" strokeWidth={2} fillOpacity={0.12} fill="#10B981" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-2">
                <p className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Mots-clés gagnés récemment' : 'Recently won keywords'}</span>
                </p>
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {(selectedCompetitor.recentKeywordsWon || []).length > 0 ? (
                    selectedCompetitor.recentKeywordsWon!.map((k, i) => (
                      <li key={i} className="font-mono text-[11px]">• {k}</li>
                    ))
                  ) : (
                    <li className="text-slate-500">{lang === 'fr' ? 'En attente de relevé SERP.' : 'Waiting for SERP snapshot.'}</li>
                  )}
                </ul>
              </div>
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4 space-y-2">
                <p className="font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Mots-clés perdus (à cibler)' : 'Recently lost keywords (target)'}</span>
                </p>
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {(selectedCompetitor.recentKeywordsLost || []).length > 0 ? (
                    selectedCompetitor.recentKeywordsLost!.map((k, i) => (
                      <li key={i} className="font-mono text-[11px]">• {k}</li>
                    ))
                  ) : (
                    <li className="text-slate-500">{lang === 'fr' ? 'Aucune baisse majeure détectée.' : 'No major drop detected.'}</li>
                  )}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Synthèse d’activité & dernier relevé' : 'Activity summary & last check'}
              </p>
              <p>{selectedCompetitor.changeSummary}</p>
              <p className="font-mono text-[11px] text-slate-500 pt-1">
                {lang === 'fr' ? 'Mis à jour le : ' : 'Last checked: '}
                {new Date(selectedCompetitor.lastCheckedAt).toLocaleString('fr-FR')}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleCheckCompetitor(selectedCompetitor)}
                disabled={checkingId === selectedCompetitor.id}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingId === selectedCompetitor.id ? 'animate-spin' : ''}`} />
                <span>{lang === 'fr' ? 'Lancer un relevé en direct' : 'Run live check'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCompetitor(null);
                  onOpenSurveillance();
                }}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Sparkles className="w-3.5 h-3.5 text-teal-500" />
                <span>{lang === 'fr' ? 'Contre-attaquer via Veille Sémantique' : 'Counter via Semantic Watch'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
