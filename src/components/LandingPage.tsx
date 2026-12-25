import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  Globe,
  Layers,
  Lock,
  Menu,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type {
  AuditReport,
  GeneralSettingsConfig,
  Lang,
  PlanConfig,
  PublicPageSlug,
  SiteIdentityConfig,
} from '../../shared/types';
import { api } from '../lib/api';
import { getBrandDisplayFlags, resolveBrandAssetUrl } from '../lib/branding';
import type { ViewId } from '../lib/i18n';
import { useLocale } from '../lib/locale';
import { LocaleSwitcher } from './LocaleSwitcher';
import heroWorkspaceImg from '../assets/images/hero_seo_workspace_1797967466519.jpg';
import analyticsTeamImg from '../assets/images/analytics_editorial_team_1797967465965.jpg';
import crawlerArchImg from '../assets/images/search_crawler_architecture_1797967466108.jpg';
import geoVisibilityImg from '../assets/images/ai_geo_visibility_1797967466210.jpg';
import wpEcosystemImg from '../assets/images/wordpress_plugin_ecosystem_1797967468851.jpg';

interface LandingPageProps {
  lang: Lang;
  theme: 'light' | 'dark';
  identity?: SiteIdentityConfig;
  settings?: GeneralSettingsConfig;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onEnterWorkspace: (initialTab?: ViewId) => void;
  onOpenWordPressPage: () => void;
  onOpenPublicPage?: (slug: PublicPageSlug) => void;
  onOpenAuth?: (mode?: 'login' | 'signup') => void;
  onDemoLogin?: (mode: 'user' | 'agency' | 'admin') => void;
  isAuthenticated?: boolean;
  testAccountsEnabled?: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  lang,
  theme,
  identity,
  settings,
  onToggleTheme,
  onToggleLang,
  onEnterWorkspace,
  onOpenWordPressPage,
  onOpenPublicPage,
  onOpenAuth,
  onDemoLogin,
  isAuthenticated = false,
  testAccountsEnabled = false,
}) => {
  const { formatPlanPriceLabel, t: lt } = useLocale();
  const brandName = identity?.siteName || 'Genuis SEO';
  const { showLogo, showText } = getBrandDisplayFlags(identity);
  const activeLogo = resolveBrandAssetUrl(
    theme === 'dark'
      ? identity?.logoDarkUrl || identity?.logoLightUrl || '/icon.svg'
      : identity?.logoLightUrl || identity?.logoDarkUrl || '/icon.svg',
    identity?.updatedAt
  );
  const [plans, setPlans] = useState<PlanConfig[]>([]);
  const [auditUrl, setAuditUrl] = useState('https://example.com');
  const [auditing, setAuditing] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [auditResult, setAuditResult] = useState<{ report: AuditReport; readOnlyNotice: string } | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    api
      .getPublicPlans()
      .then((res) => setPlans(res.plans || []))
      .catch(() => {});
  }, []);

  const handleExpressAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditUrl.trim() || auditing) return;
    setAuditing(true);
    setAuditError('');
    try {
      const res = await api.publicExpressAudit(auditUrl.trim());
      setAuditResult({ report: res.report, readOnlyNotice: res.readOnlyNotice });
    } catch (err) {
      setAuditError(
        err instanceof Error
          ? err.message
          : lang === 'fr'
            ? 'Audit express impossible sur cette URL.'
            : 'Express audit failed on this URL.'
      );
    } finally {
      setAuditing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100">
      {/* Optional Global Announcement Banner from Admin */}
      {settings?.announcementEnabled && settings.announcementText && (
        <div className="bg-teal-600 text-white text-xs font-medium text-center px-4 py-2">
          {settings.announcementText}
        </div>
      )}

      {/* Strict Single-Row Editorial Top Navigation */}
      <header className="sticky top-0 z-40 h-28 border-b border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 shrink-0">
            {showLogo && (
              <img
                key={`hdr-${activeLogo}`}
                src={activeLogo}
                alt={brandName}
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith('/icon.svg')) e.currentTarget.src = '/icon.svg';
                }}
                className={`${showText ? 'h-20 sm:h-24 max-w-[340px]' : 'h-24 sm:h-[104px] max-w-[400px]'} w-auto rounded-lg object-contain shrink-0`}
              />
            )}
            {showText && (
              <span className="font-display font-bold text-lg sm:text-xl tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                {brandName}
              </span>
            )}
          </div>

          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#analytics-search" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Analytics & Search' : 'Analytics & Search'}
            </a>
            <a href="#innovations" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Suite SEO & GEO' : 'SEO & GEO Suite'}
            </a>
            <button
              type="button"
              onClick={onOpenWordPressPage}
              className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors"
            >
              Plugin WordPress
            </button>
            <a href="#pricing" className="hover:text-teal-600 dark:hover:text-teal-400 whitespace-nowrap shrink-0 transition-colors">
              {lang === 'fr' ? 'Offres & Crédits' : 'Plans & Credits'}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <LocaleSwitcher compact />
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onEnterWorkspace('overview')}
                className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <span>{lang === 'fr' ? 'Ouvrir la plateforme' : lt.getStarted}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{lang === 'fr' ? 'Connexion' : 'Sign in'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => (onOpenAuth ? onOpenAuth('signup') : onEnterWorkspace('overview'))}
                  className="hidden sm:inline-flex min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-medium items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>{lang === 'fr' ? 'Créer un compte' : 'Create account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-expanded={mobileNavOpen}
              aria-label={lang === 'fr' ? 'Menu mobile' : 'Mobile menu'}
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <nav
            aria-label={lang === 'fr' ? 'Navigation mobile' : 'Mobile navigation'}
            className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F19] px-4 py-3 space-y-1 shadow-lg"
          >
            <a
              href="#analytics-search"
              onClick={() => setMobileNavOpen(false)}
              className="block py-2.5 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Analytics & Search' : 'Analytics & Search'}
            </a>
            <a
              href="#innovations"
              onClick={() => setMobileNavOpen(false)}
              className="block py-2.5 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Suite SEO & GEO' : 'SEO & GEO Suite'}
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                onOpenWordPressPage();
              }}
              className="w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Plugin WordPress
            </button>
            <a
              href="#pricing"
              onClick={() => setMobileNavOpen(false)}
              className="block py-2.5 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Offres & Crédits' : 'Plans & Credits'}
            </a>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  if (onOpenAuth) onOpenAuth('signup');
                  else onEnterWorkspace('overview');
                }}
                className="w-full mt-2 min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium flex items-center justify-center gap-2"
              >
                <span>{lang === 'fr' ? 'Créer un compte' : 'Create account'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </nav>
        )}
      </header>

      {/* Hero Editorial Section with Real Express Audit */}
      <section className="max-w-7xl mx-auto px-4 lg:px-8 pt-10 pb-14 lg:pt-14 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-mono uppercase tracking-wider text-teal-700 dark:text-teal-400">
              {lang === 'fr'
                ? 'Groupe Genuis Box · SaaS SEO, Analytics & Search Control'
                : 'Genuis Box Group · SaaS SEO, Analytics & Search Control'}
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.08]">
              {lang === 'fr'
                ? 'Télémétrie SEO, Genuis Analytics et Search Control réunis.'
                : 'SEO Telemetry, Genuis Analytics, and Search Control unified.'}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {lang === 'fr'
                ? 'Dépassez les mesures fragmentées de GA4 et Search Console. Analysez votre trafic réel sans cookie tiers, croisez Google, Bing, Yandex et vos logs bots, et exécutez des corrections SEO traçables.'
                : 'Move beyond fragmented GA4 and Search Console views. Measure cookieless traffic, cross-check Google, Bing, Yandex, and bot logs, and ship verifiable SEO fixes.'}
            </p>

            {/* Auth + 3 Test Accounts: User, Agence, Admin */}
            <div className="flex flex-wrap items-center gap-2.5">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('overview')}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shadow-xs"
                >
                  <span>{lang === 'fr' ? 'Ouvrir la plateforme' : 'Open platform'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                onOpenAuth && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="min-h-[42px] px-4 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shadow-xs"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Créer un compte' : 'Create account'}</span>
                  </button>
                )
              )}
              {testAccountsEnabled && (
                <>
                  <button
                    type="button"
                    onClick={() => (onDemoLogin ? onDemoLogin('user') : onEnterWorkspace('overview'))}
                    className="min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shadow-xs"
                  >
                    <span>{lang === 'fr' ? 'Test User' : 'Test User'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => (onDemoLogin ? onDemoLogin('agency') : onEnterWorkspace('specialty'))}
                    className="min-h-[42px] px-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/40 hover:border-amber-500 text-amber-800 dark:text-amber-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Test Agence' : 'Test Agency'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => (onDemoLogin ? onDemoLogin('admin') : onEnterWorkspace('admin'))}
                    className="min-h-[42px] px-4 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/80 dark:bg-indigo-950/40 hover:border-indigo-500 text-indigo-800 dark:text-indigo-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Test Admin' : 'Test Admin'}</span>
                  </button>
                </>
              )}
            </div>

            {/* Free Instant Public Express Audit */}
            <form
              onSubmit={handleExpressAudit}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 shadow-sm space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Audit Express gratuit immédiat (sans inscription)' : 'Instant Free Express Audit (No Sign-Up)'}
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  Recommandation seulement — écriture absente
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  required
                  value={auditUrl}
                  onChange={(e) => setAuditUrl(e.target.value)}
                  placeholder="https://votre-site.com"
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
                <button
                  type="submit"
                  disabled={auditing}
                  className="min-h-[44px] px-5 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {auditing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span>{auditing ? (lang === 'fr' ? 'Audit en cours…' : 'Auditing…') : (lang === 'fr' ? 'Lancer un audit' : 'Run Audit')}</span>
                </button>
              </div>
              {auditError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{auditError}</p>
              )}
            </form>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <button
                type="button"
                onClick={() => onEnterWorkspace('comparator')}
                className="inline-flex items-center gap-1.5 font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Comparer GA4 vs Genuis Analytics' : 'Compare GA4 vs Genuis Analytics'}</span>
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenWordPressPage}
                className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 hover:underline whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Télécharger le plugin WordPress V1.0' : 'Download WordPress Plugin V1.0'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden shadow-md">
              <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
                <img
                  src={heroWorkspaceImg}
                  alt="Poste d'analyse SEO Genuis Analytics en plein jour"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 sm:p-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Genuis Unified Data Layer
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Data Lineage explicite : <span className="font-mono">observed_tracker</span> · <span className="font-mono">gsc_api</span> · <span className="font-mono">crawler</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('analytics')}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {lang === 'fr' ? 'Explorer les tableaux' : 'Explore Dashboards'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Public Express Audit Results Drawer */}
        {auditResult && (
          <div className="mt-8 rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0F1623] p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                  {auditResult.readOnlyNotice} · source: crawler
                </p>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  Résultat d’audit réel — {auditResult.report.summary.title || auditUrl}
                </h2>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-[11px] text-slate-500">Score technique</p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {auditResult.report.seoScore}/100
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-slate-500">TTFB mesuré</p>
                  <p className="font-mono text-lg font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {auditResult.report.loadSpeedMs} ms
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {auditResult.report.issues.slice(0, 6).map((issue) => (
                <div key={issue.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{issue.title}</span>
                    <span className={`font-mono uppercase text-[10px] ${issue.severity === 'critical' ? 'text-rose-600 dark:text-rose-400' : issue.severity === 'warning' ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'}`}>
                      {issue.severity}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">Constat : {issue.evidence}</p>
                  <p className="text-teal-700 dark:text-teal-400">Action : {issue.recommendation}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-500">
                Aucune écriture n’a été effectuée sur ce site. Pour appliquer ou automatiser les correctifs avec snapshot et rollback :
              </p>
              <button
                type="button"
                onClick={() => onEnterWorkspace('audit')}
                className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium whitespace-nowrap"
              >
                Ouvrir le War Room SEO
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Editorial Showcase: Analytics + Search Control + GEO */}
      <section id="analytics-search" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0D1320] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 space-y-12">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Architecture multi-moteurs
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
              Plus détaillé que GA4, plus exhaustif que Google Search Console.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Chaque tableau distingue strictement la télémétrie propriétaire sans cookie (<span className="font-mono text-xs">observed_tracker</span>) et les API officielles (<span className="font-mono text-xs">gsc_api</span>, <span className="font-mono text-xs">bing_api</span>, <span className="font-mono text-xs">yandex_api</span>).
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src={analyticsTeamImg}
                  alt="Équipe analysant les entonnoirs Genuis Analytics"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
                    <BarChart3 className="w-4 h-4" />
                    <span>Genuis Analytics</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Visitor Journey, Funnel Builder & AI Analytics
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Script <span className="font-mono">/t.js</span> &lt; 2 Ko gzippé, temps réel, cohortes/rétention, UTM, pages d’entrée/sortie, Traffic Quality et interrogations en langage naturel sur vos données SQL réelles.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('analytics')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 hover:underline"
                >
                  <span>Ouvrir Genuis Analytics</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src={crawlerArchImg}
                  alt="Architecture d'indexation et logs crawlers Search Control"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
                    <Search className="w-4 h-4" />
                    <span>Genuis Search Control</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    4 sources distinctes & Recovery Center
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Performance, Requêtes, Pages pos. 5–20 (Search Opportunities), Indexing Intelligence, Cannibalization Monitor, Sitemaps, CWV et comparateur côte à côte sans fusion silencieuse.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('searchControl')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5 hover:underline"
                >
                  <span>Ouvrir Search Control</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623] overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src={geoVisibilityImg}
                  alt="Télémétrie GEO et citations dans les réponses IA"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400 text-xs font-semibold">
                    <Bot className="w-4 h-4" />
                    <span>GEO Telemetry & /llms.txt</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Visibilité LLM & Bots IA en temps réel
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Suivez les citations dans ChatGPT, Perplexity, Claude et AI Overviews, croisez les hits GPTBot/ClaudeBot et pilotez votre fichier <span className="font-mono">/llms.txt</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('innovations')}
                  className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 inline-flex items-center gap-1.5 hover:underline"
                >
                  <span>{lang === 'fr' ? 'Explorer la Suite SEO & GEO' : 'Explore SEO & GEO Suite'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* The 5 Never-Assembled Innovations */}
      <section id="innovations" className="max-w-7xl mx-auto px-4 lg:px-8 py-14 lg:py-20 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              Suite SEO &amp; GEO
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
              {lang === 'fr' ? '5 capacités avancées réunies dans une seule plateforme.' : '5 advanced capabilities unified in one platform.'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onEnterWorkspace('innovations')}
            className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap self-start md:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            <span>Voir le laboratoire complet</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              title: '1. GEO & AI Answer Telemetry',
              desc: 'Citations ChatGPT/Perplexity/Claude + hits serveur GPTBot/ClaudeBot + trafic référent issu des assistants IA.',
              tag: 'serp_probe · crawler',
            },
            {
              title: '2. Proof-of-Index & Log-to-Revenue Matrix',
              desc: 'Croise les logs bots, l’indexation réelle et les conversions Analytics pour chiffrer le budget crawl gaspillé.',
              tag: 'crawler · observed_tracker',
            },
            {
              title: '3. Zero-Party Intent Graph',
              desc: 'Profondeur de scroll, hésitation formulaire (ms), recherche interne et parcours sans cookie tiers.',
              tag: 'observed_tracker · cookieless',
            },
            {
              title: '4. Économie Give-to-Get (Data Network v2)',
              desc: 'Partage opt-in k-anonymity (seuil ≥ 5 domaines) débloquant +25 crédits crawl/SERP et benchmarks sectoriels.',
              tag: 'network_agg · k ≥ 5',
            },
            {
              title: '5. Autonomous SEO Diff & Rollback Guard',
              desc: 'Fenêtre avant/après normalisée sur la saisonnalité après chaque modif (title, schema, canonical) avec rollback 1 clic.',
              tag: 'measured · rollback 1-clic',
            },
          ].map((item) => (
            <div key={item.title} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">{item.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
              <p className="text-[11px] font-mono text-slate-500">{item.tag}</p>
            </div>
          ))}

          {/* WordPress Distribution Feature Card */}
          <div className="rounded-2xl border border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/20 p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <img
                src={wpEcosystemImg}
                alt="Plugin WordPress Genuis SEO"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-800"
              />
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Plugin WordPress V1.0 libre
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  ZIP public sans compte, SEO local actif hors ligne, coexistence Yoast / Rank Math.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="/api/wordpress/download"
                download="genuis-seo-connector-1.0.0.zip"
                className="min-h-[36px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Télécharger ZIP</span>
              </a>
              <button
                type="button"
                onClick={onOpenWordPressPage}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
              >
                Fiche & SHA-256
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Pricing & Genuis Credits */}
      <section id="pricing" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0D1320] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-wider text-teal-700 dark:text-teal-400">
                Plans configurables & Genuis Credits
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
                Généreux sur les fondamentaux gratuits, transparent sur les coûts.
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Tarifs pilotés dynamiquement depuis l’administration centrale. Zéro BYOK obligatoire — paiements via FeexPay, Crypto (MetaMask / Trust Wallet) et virement bancaire.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {plans.map((p) => (
              <div
                key={p.code}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-5 ${
                  p.code === 'professional'
                    ? 'border-teal-500/50 bg-[#F8FAFC] dark:bg-[#0F1623] shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F1623]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">{p.name}</h3>
                    <span className="font-mono text-xs text-teal-700 dark:text-teal-400 uppercase">{p.code}</span>
                  </div>
                  <p className="font-display text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
                    {formatPlanPriceLabel(p.priceMonthlyLabel)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lt.pricingSubtitle}
                  </p>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span className="tabular-nums">{p.sitesLimit} site(s) géré(s)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span className="tabular-nums">{p.eventsPerMonth.toLocaleString('fr-FR')} événements / mois</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span className="tabular-nums">{p.crawlUrlsPerMonth.toLocaleString('fr-FR')} URL crawlées / mois</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span className="tabular-nums">{p.creditsIncluded} Genuis Credits inclus</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>
                        Autopilot :{' '}
                        {p.code === 'free'
                          ? 'Assisté limité'
                          : p.code === 'starter'
                            ? 'Assisté'
                            : p.code === 'professional'
                              ? 'Sécurisé / Avancé'
                              : 'Avancé + Marque blanche'}
                      </span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    !isAuthenticated && onOpenAuth
                      ? onOpenAuth('signup')
                      : onEnterWorkspace(p.code === 'free' ? 'overview' : 'integrations')
                  }
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-900 hover:text-white dark:hover:bg-white dark:hover:text-slate-950 text-xs font-medium text-slate-900 dark:text-white transition-colors"
                >
                  {p.code === 'free' ? 'Démarrer gratuitement' : 'Configurer / Souscrire'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Editorial Footer with Live Identity, Contacts & Legal Pages */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-10 px-4 lg:px-8 max-w-7xl mx-auto text-xs text-slate-500 dark:text-slate-400 space-y-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3.5 flex-wrap">
              {showLogo && (
                <img
                  key={`ftr-${activeLogo}`}
                  src={activeLogo}
                  alt={brandName}
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith('/icon.svg')) e.currentTarget.src = '/icon.svg';
                  }}
                  className={`${showText ? 'h-20 sm:h-24 max-w-[340px]' : 'h-24 sm:h-28 max-w-[420px]'} w-auto rounded-lg object-contain shrink-0`}
                />
              )}
              {showText ? (
                <p className="font-semibold text-base text-slate-900 dark:text-white">
                  {brandName} — {identity?.companyLegalName || 'Groupe Genuis Box'}
                </p>
              ) : (
                identity?.companyLegalName && (
                  <p className="font-medium text-xs text-slate-600 dark:text-slate-300">
                    {identity.companyLegalName}
                  </p>
                )
              )}
            </div>
            <p className="max-w-lg text-slate-500 dark:text-slate-400">
              {identity?.shortDescription ||
                'Plateforme tout-en-un de mesure d’audience, d’audit technique et de croissance organique.'}
            </p>
            {(identity?.contactEmail || identity?.phone) && (
              <p className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                {identity?.contactEmail && <span>{identity.contactEmail}</span>}
                {identity?.phone && <span>· {identity.phone}</span>}
                {identity?.city && <span>· {identity.city}{identity.country ? `, ${identity.country}` : ''}</span>}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            {onOpenPublicPage && (
              <>
                <button type="button" onClick={() => onOpenPublicPage('about')} className="hover:text-teal-600 dark:hover:text-teal-400">
                  {lang === 'fr' ? 'À propos' : 'About'}
                </button>
                <button type="button" onClick={() => onOpenPublicPage('privacy')} className="hover:text-teal-600 dark:hover:text-teal-400">
                  {lang === 'fr' ? 'Confidentialité' : 'Privacy Policy'}
                </button>
                <button type="button" onClick={() => onOpenPublicPage('legal')} className="hover:text-teal-600 dark:hover:text-teal-400">
                  {lang === 'fr' ? 'Mentions légales' : 'Legal Notice'}
                </button>
                <button type="button" onClick={() => onOpenPublicPage('terms')} className="hover:text-teal-600 dark:hover:text-teal-400">
                  {lang === 'fr' ? 'Conditions d’utilisation' : 'Terms of Use'}
                </button>
              </>
            )}
            <button type="button" onClick={onOpenWordPressPage} className="hover:text-slate-900 dark:hover:text-white">
              WordPress V1.0
            </button>
          </div>
        </div>
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>© {new Date().getFullYear()} {identity?.companyLegalName || brandName}. Tous droits réservés.</span>
          {testAccountsEnabled && (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => (onDemoLogin ? onDemoLogin('user') : onEnterWorkspace('overview'))}
                className="text-teal-700 dark:text-teal-400 font-medium hover:underline"
              >
                Test User
              </button>
              <button
                type="button"
                onClick={() => (onDemoLogin ? onDemoLogin('agency') : onEnterWorkspace('specialty'))}
                className="text-amber-700 dark:text-amber-400 font-medium hover:underline"
              >
                {lang === 'fr' ? 'Test Agence' : 'Test Agency'}
              </button>
              <button
                type="button"
                onClick={() => (onDemoLogin ? onDemoLogin('admin') : onEnterWorkspace('admin'))}
                className="text-indigo-700 dark:text-indigo-400 font-medium hover:underline"
              >
                Test Admin
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
