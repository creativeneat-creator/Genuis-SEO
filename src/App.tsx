import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bot,
  Compass,
  Database,
  GitCompare,
  Globe,
  HardDrive,
  Home,
  LayoutDashboard,
  Link2,
  Menu,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  User,
  X,
} from 'lucide-react';
import type { Lang } from '../shared/types';
import { api, type BootstrapPayload } from './lib/api';
import { getDict, type ViewId } from './lib/i18n';
import { getSupabaseBrowserClient, setInMemoryAccessToken } from './lib/supabaseClient';
import { AuthModal, type AuthSessionUser } from './components/AuthModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { CommandPalette } from './components/CommandPalette';
import { LandingPage } from './components/LandingPage';
import { PublicWordPressPage } from './components/PublicWordPressPage';
import { OverviewView } from './components/views/OverviewView';
import { AuditView } from './components/views/AuditView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { SearchControlView } from './components/views/SearchControlView';
import { ComparatorView } from './components/views/ComparatorView';
import { InnovationsView } from './components/views/InnovationsView';
import { SearchKeywordsView } from './components/views/SearchKeywordsView';
import { MediaContentView } from './components/views/MediaContentView';
import { IntelligenceHubView } from './components/views/IntelligenceHubView';
import { SpecialtyAgencyView } from './components/views/SpecialtyAgencyView';
import { IntegrationsView } from './components/views/IntegrationsView';
import { AdminInfraView } from './components/views/AdminInfraView';

type AppSurface = 'landing' | 'wordpress' | 'workspace';

const VALID_VIEWS: ViewId[] = [
  'overview',
  'analytics',
  'searchControl',
  'comparator',
  'innovations',
  'audit',
  'keywords',
  'media',
  'intelligence',
  'specialty',
  'integrations',
  'admin',
];

export default function App() {
  const [lang, setLang] = useState<Lang>('fr');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [surface, setSurface] = useState<AppSurface>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('page') === 'wordpress') return 'wordpress';
    if (params.get('site') || params.get('tab') || params.get('sso') || params.get('app') === '1') {
      return 'workspace';
    }
    return 'landing';
  });
  const [view, setView] = useState<ViewId>('overview');
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [activeSiteId, setActiveSiteId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [auditing, setAuditing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);

  const t = getDict(lang);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const supabase = await getSupabaseBrowserClient();
      if (!supabase || !mounted) return;
      const { data: sess } = await supabase.auth.getSession();
      if (sess.session?.access_token && mounted) {
        setInMemoryAccessToken(sess.session.access_token);
        const res = await fetch('/api/auth/status', {
          headers: { Authorization: `Bearer ${sess.session.access_token}` },
        }).catch(() => null);
        if (res && res.ok) {
          const json = (await res.json()) as { authenticated?: boolean; actor?: AuthSessionUser };
          if (json.authenticated && json.actor && mounted) {
            setAuthUser(json.actor);
          }
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((cur) => !cur);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3800);
  }, []);

  const loadBootstrap = useCallback(async (siteId?: string) => {
    try {
      setError('');
      const payload = await api.bootstrap(siteId);
      setData(payload);
      setActiveSiteId(payload.activeSiteId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const deepSite = params.get('site') || undefined;
    const rawTab = params.get('tab');
    const tabMap: Record<string, ViewId> = {
      ai: 'intelligence',
      search_console: 'searchControl',
      war_room: 'audit',
      setup: 'integrations',
      comparator: 'comparator',
      innovations: 'innovations',
    };
    const mappedTab = rawTab ? tabMap[rawTab] || rawTab : null;
    const sso = params.get('sso');
    if (mappedTab && VALID_VIEWS.includes(mappedTab as ViewId)) {
      setView(mappedTab as ViewId);
    }
    if (sso === 'geniis') {
      showToast('Connexion SSO Geniis réussie (jeton à usage unique consommé).');
    }
    loadBootstrap(deepSite);
  }, [loadBootstrap, showToast]);

  const handleEnterWorkspace = (initialTab?: ViewId) => {
    if (initialTab) {
      setView(initialTab);
    }
    setSurface('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSite = async (siteId: string) => {
    setActiveSiteId(siteId);
    setMoreSheetOpen(false);
    await loadBootstrap(siteId);
  };

  const handleRunAudit = async () => {
    if (!activeSiteId || auditing) return;
    setAuditing(true);
    try {
      const res = await api.runAudit(activeSiteId, 'express');
      showToast(
        lang === 'fr'
          ? `Audit terminé : ${res.report.seoScore}/100 (${res.report.criticalCount} critique(s)).`
          : `Audit complete: ${res.report.seoScore}/100 (${res.report.criticalCount} critical).`
      );
      await loadBootstrap(activeSiteId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Audit impossible');
    } finally {
      setAuditing(false);
    }
  };

  const handleCreateSite = async (payload: {
    siteName: string;
    siteUrl: string;
    assetKind: 'website' | 'local_store' | 'landing_page' | 'domain';
    countryCode: string;
    city?: string;
  }) => {
    const res = await api.createSite(payload);
    showToast(lang === 'fr' ? `Site « ${res.site.siteName} » ajouté.` : `Site "${res.site.siteName}" added.`);
    await loadBootstrap(res.site.id);
  };

  const handleArchiveSite = async (siteId: string) => {
    const res = await api.archiveSite(siteId);
    showToast(lang === 'fr' ? `Site « ${res.site.siteName} » archivé.` : `Site "${res.site.siteName}" archived.`);
    const nextSite = data?.sites.find((s) => s.id !== siteId);
    await loadBootstrap(nextSite?.id);
  };

  const handlePruneStorage = async () => {
    try {
      const res = await api.pruneStorage();
      showToast(
        lang === 'fr'
          ? `Purge terminée : ${res.removedEvents} événement(s) et ${res.removedExpiredTokens} jeton(s) supprimés.`
          : `Prune complete: ${res.removedEvents} event(s) and ${res.removedExpiredTokens} token(s) removed.`
      );
      await loadBootstrap(activeSiteId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Purge impossible');
    }
  };

  if (surface === 'landing') {
    return (
      <>
        <LandingPage
          lang={lang}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          onToggleLang={() => setLang(lang === 'fr' ? 'en' : 'fr')}
          onEnterWorkspace={handleEnterWorkspace}
          onOpenWordPressPage={() => {
            setSurface('wordpress');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (surface === 'wordpress') {
    return (
      <>
        <PublicWordPressPage
          lang={lang}
          onBackHome={() => {
            setSurface('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onEnterWorkspace={() => handleEnterWorkspace('integrations')}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  const navGroups: Array<{
    label: string;
    items: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }>;
  }> = [
    {
      label: t.groups.pilotage,
      items: [
        { id: 'overview', label: t.nav.overview, icon: LayoutDashboard },
        { id: 'analytics', label: t.nav.analytics, icon: BarChart3 },
        { id: 'searchControl', label: t.nav.searchControl, icon: Compass },
        { id: 'comparator', label: t.nav.comparator, icon: GitCompare },
      ],
    },
    {
      label: t.groups.moteurs,
      items: [
        { id: 'innovations', label: t.nav.innovations, icon: Sparkles },
        { id: 'audit', label: t.nav.audit, icon: ShieldCheck },
        { id: 'keywords', label: t.nav.keywords, icon: Search },
      ],
    },
    {
      label: t.groups.studio,
      items: [
        { id: 'media', label: t.nav.media, icon: HardDrive },
        { id: 'intelligence', label: t.nav.intelligence, icon: Bot },
      ],
    },
    {
      label: t.groups.ecosystem,
      items: [
        { id: 'specialty', label: t.nav.specialty, icon: Store },
        { id: 'integrations', label: t.nav.integrations, icon: Link2 },
        { id: 'admin', label: t.nav.admin, icon: Database },
      ],
    },
  ];

  const activeSite = data?.sites.find((s) => s.id === activeSiteId) || data?.sites[0];
  const activeProject = data?.projects.find((p) => p.id === activeSite?.projectId) || data?.projects[0];

  const go = (next: ViewId) => {
    setView(next);
    setMoreSheetOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090D16] p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600/15 border border-teal-500/30 mx-auto flex items-center justify-center">
            <RefreshCw className="w-5 h-5 text-teal-500 animate-spin" />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">Chargement de Genuis SEO…</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    const isAuthBlocked = /auth_required|invalid_token|401/i.test(error);
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090D16] p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 text-center space-y-4">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isAuthBlocked
              ? lang === 'fr'
                ? 'Authentification requise'
                : 'Authentication required'
              : lang === 'fr'
                ? 'Connexion API interrompue'
                : 'API connection interrupted'}
          </h1>
          <p className="text-sm text-slate-500">
            {isAuthBlocked
              ? lang === 'fr'
                ? 'Connectez-vous avec votre compte Supabase Auth pour accéder à votre organisation.'
                : 'Sign in with your Supabase Auth account to access your organization.'
              : error || 'Réponse serveur invalide.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              onClick={() => setAuthOpen(true)}
              className="min-h-[44px] px-5 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700"
            >
              {lang === 'fr' ? 'Connexion Supabase Auth' : 'Supabase Sign In'}
            </button>
            <button
              onClick={() => loadBootstrap(activeSiteId)}
              className="min-h-[44px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Réessayer' : 'Retry'}
            </button>
            <button
              onClick={() => setSurface('landing')}
              className="min-h-[44px] px-4 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white text-sm font-medium"
            >
              {lang === 'fr' ? 'Accueil public' : 'Public Home'}
            </button>
          </div>
        </div>
        <AuthModal
          open={authOpen}
          lang={lang}
          user={authUser}
          authConfigured={true}
          onClose={() => setAuthOpen(false)}
          onAuthChanged={(nextUser) => {
            setAuthUser(nextUser);
            loadBootstrap(activeSiteId);
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] z-30">
        <div className="h-16 px-5 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/icon.svg" alt="Genuis SEO" className="w-7 h-7 rounded-lg shrink-0" />
            <span className="font-display font-bold tracking-tight text-base text-slate-900 dark:text-white whitespace-nowrap truncate">
              {t.brand}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSurface('landing')}
            title={lang === 'fr' ? 'Accueil public' : 'Public Home'}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => go(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[40px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-teal-600/12 text-teal-700 dark:text-teal-300'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
          <button
            onClick={() => setAuthOpen(true)}
            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F1623] hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left transition-colors"
          >
            <User className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
              {authUser ? authUser.email : lang === 'fr' ? 'Connexion Supabase' : 'Supabase Sign In'}
            </span>
          </button>
          <PWAInstallButton lang={lang} />
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Supabase</span>
              <span className="font-mono tabular-nums">{data.infrastructure.supabase.estimatedDiskMb} / 500 Mo</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-teal-500 rounded-full"
                style={{ width: `${Math.max(2, Math.min(100, data.infrastructure.supabase.diskUsagePct))}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Clair' : 'Sombre'}</span>
            </button>
            <button
              onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang.toUpperCase()}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-30 h-[52px] lg:h-16 pt-safe px-4 lg:px-8 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#090D16]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/icon.svg" alt="Genuis SEO" className="w-6 h-6 rounded-md lg:hidden shrink-0" />
            <span className="font-display font-semibold text-sm lg:text-base text-slate-900 dark:text-white truncate">
              {t.nav[view]}
            </span>
            <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
            <select
              aria-label="Site actif"
              value={activeSite?.id || ''}
              onChange={(e) => handleSelectSite(e.target.value)}
              className="hidden md:block max-w-[230px] bg-transparent text-sm text-slate-600 dark:text-slate-300 focus:outline-none truncate cursor-pointer"
            >
              {data.sites.map((s) => (
                <option key={s.id} value={s.id} className="bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white">
                  {s.siteName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCmdOpen(true)}
              aria-label={t.common.searchCommand}
              className="inline-flex items-center justify-center gap-2 min-h-[38px] lg:min-h-[40px] px-2.5 lg:px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F1623] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{lang === 'fr' ? 'Accès rapide' : 'Quick jump'}</span>
              <kbd className="hidden lg:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                ⌘K
              </kbd>
            </button>
            <button
              onClick={handleRunAudit}
              disabled={!activeSite || auditing}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] lg:min-h-[40px] px-3.5 lg:px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{auditing ? t.auditing : t.runAudit}</span>
              <span className="sm:hidden">{auditing ? '…' : 'Audit'}</span>
            </button>
          </div>
        </header>

        <div className="px-4 lg:px-8 pt-4 max-w-7xl w-full mx-auto flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {data.infrastructure.storageMode === 'supabase_live' ? t.liveNotice : t.demoNotice}
            {' · '}
            {data.organization.creditsBalance} {t.common.credits.toLowerCase()}
          </p>
          <div className="flex items-center gap-3 text-[11px]">
            <button
              type="button"
              onClick={() => setSurface('wordpress')}
              className="text-teal-700 dark:text-teal-400 hover:underline"
            >
              {lang === 'fr' ? 'Page WordPress v4.1 (.ZIP)' : 'WordPress Page v4.1 (.ZIP)'}
            </button>
            <button
              type="button"
              onClick={() => setSurface('landing')}
              className="lg:hidden text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              {lang === 'fr' ? 'Accueil public' : 'Public Home'}
            </button>
          </div>
        </div>

        <main className="flex-1 px-4 lg:px-8 py-4 pb-24 lg:pb-12 max-w-7xl w-full mx-auto">
          {view === 'overview' && (
            <OverviewView
              lang={lang}
              sites={data.sites}
              activeSite={activeSite}
              rollups={data.rollups}
              latestAudit={data.audits[0]}
              infra={data.infrastructure}
              auditing={auditing}
              onSelectSite={handleSelectSite}
              onRunAudit={handleRunAudit}
              onNavigate={go}
              onCreateSite={handleCreateSite}
              onArchiveSite={handleArchiveSite}
            />
          )}
          {view === 'analytics' && (
            <AnalyticsView
              lang={lang}
              site={activeSite}
              rollups={data.rollups}
              eventsBuffer={data.eventsBuffer}
              botHits={data.botHits || []}
              zeroPartyIntent={data.zeroPartyIntent || []}
              appUrl={data.appUrl}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'searchControl' && (
            <SearchControlView
              lang={lang}
              site={activeSite}
              audits={data.audits}
              crawlJobs={data.crawlJobs}
              keywords={data.keywords}
              serpObservations={data.serpObservations}
              botHits={data.botHits || []}
              incidents={data.recoveryIncidents}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'comparator' && (
            <ComparatorView
              lang={lang}
              site={activeSite}
              rollups={data.rollups}
              eventsBuffer={data.eventsBuffer}
              keywords={data.keywords}
              serpObservations={data.serpObservations}
            />
          )}
          {view === 'innovations' && (
            <InnovationsView
              lang={lang}
              site={activeSite}
              organization={data.organization}
              geoMentions={data.geoMentions || []}
              proofOfIndex={data.proofOfIndex || []}
              zeroPartyIntent={data.zeroPartyIntent || []}
              seoDiffGuards={data.seoDiffGuards || []}
              botHits={data.botHits || []}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'audit' && (
            <AuditView
              lang={lang}
              site={activeSite}
              project={activeProject}
              audits={data.audits}
              crawlJobs={data.crawlJobs}
              autopilotRuns={data.autopilotRuns}
              auditing={auditing}
              onRunAudit={handleRunAudit}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'keywords' && (
            <SearchKeywordsView
              lang={lang}
              site={activeSite}
              keywords={data.keywords}
              serpObservations={data.serpObservations}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'media' && (
            <MediaContentView
              lang={lang}
              site={activeSite}
              assets={data.b2Assets}
              drafts={data.contentDrafts}
              ideaAnalyses={data.ideaAnalyses}
              infra={data.infrastructure}
              creditsBalance={data.organization.creditsBalance}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'intelligence' && (
            <IntelligenceHubView
              lang={lang}
              site={activeSite}
              organization={data.organization}
              agents={data.agentPermissions}
              aiTasks={data.aiTasks}
              competitors={data.competitors}
              incidents={data.recoveryIncidents}
              rollups={data.rollups}
              creditsBalance={data.organization.creditsBalance}
              geminiConfigured={data.infrastructure.gemini.configured}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'specialty' && (
            <SpecialtyAgencyView
              lang={lang}
              site={activeSite}
              agencyClients={data.agencyClients}
              spotifyConfigured={data.infrastructure.bridges.spotifyConfigured}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'integrations' && (
            <IntegrationsView
              lang={lang}
              site={activeSite}
              latestIssueId={data.audits[0]?.issues[0]?.id}
              outbox={data.outbox}
              dlq={data.dlq}
              auditLogs={data.auditLogs}
              geniisExposedTools={data.geniisExposedTools}
              whatsadsOAuthSpecs={data.whatsadsOAuthSpecs}
              infra={data.infrastructure}
              appUrl={data.appUrl}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
          {view === 'admin' && (
            <AdminInfraView
              lang={lang}
              site={activeSite}
              organization={data.organization}
              infra={data.infrastructure}
              plans={data.plans}
              featureFlags={data.featureFlags}
              creditTransactions={data.creditTransactions}
              paymentTransactions={data.paymentTransactions || []}
              adminAuditLogs={data.adminAuditLogs}
              adaptersStatus={data.adaptersStatus}
              onRefresh={() => loadBootstrap(activeSiteId)}
            />
          )}
        </main>
      </div>

      {/* Native-like Fixed Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B101B]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px]">
          {([
            { id: 'overview' as const, label: t.mobileNav.overview, icon: LayoutDashboard },
            { id: 'analytics' as const, label: t.mobileNav.analytics, icon: BarChart3 },
            { id: 'searchControl' as const, label: t.mobileNav.searchControl, icon: Compass },
            { id: 'innovations' as const, label: t.mobileNav.innovations, icon: Sparkles },
          ]).map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id && !moreSheetOpen;
            return (
              <button
                key={tab.id}
                onClick={() => go(tab.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-0.5 tracking-tight">{tab.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => setMoreSheetOpen(true)}
            className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
              moreSheetOpen ||
              ['comparator', 'audit', 'keywords', 'media', 'intelligence', 'specialty', 'integrations', 'admin'].includes(view)
                ? 'text-teal-600 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5 tracking-tight">{t.mobileNav.more}</span>
          </button>
        </div>
      </nav>

      {/* Mobile Native Slide-Up Bottom Sheet */}
      {moreSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm">
          <div className="flex-1" onClick={() => setMoreSheetOpen(false)} />
          <div className="rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 pb-safe max-h-[82vh] overflow-y-auto space-y-5">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <span className="font-display font-semibold text-base text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Tous les modules & réglages' : 'All modules & settings'}
              </span>
              <button
                onClick={() => setMoreSheetOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1.5">Site actif</label>
              <select
                value={activeSite?.id || ''}
                onChange={(e) => handleSelectSite(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                {data.sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.siteName} ({s.seoScore}/100)
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => {
                setMoreSheetOpen(false);
                setCmdOpen(true);
              }}
              className="w-full flex items-center gap-2.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-500 dark:text-slate-400"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.common.searchCommand}</span>
            </button>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {([
                { id: 'comparator' as const, label: t.nav.comparator, icon: GitCompare },
                { id: 'audit' as const, label: t.nav.audit, icon: ShieldCheck },
                { id: 'keywords' as const, label: t.nav.keywords, icon: Search },
                { id: 'media' as const, label: t.nav.media, icon: HardDrive },
                { id: 'intelligence' as const, label: t.nav.intelligence, icon: Bot },
                { id: 'specialty' as const, label: t.nav.specialty, icon: Store },
                { id: 'integrations' as const, label: t.nav.integrations, icon: Link2 },
                { id: 'admin' as const, label: t.nav.admin, icon: Database },
              ]).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => go(item.id)}
                    className="w-full flex items-center gap-3 py-3.5 min-h-[48px] text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    <Icon className="w-4 h-4 text-teal-500" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => {
                setMoreSheetOpen(false);
                setSurface('landing');
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              <Home className="w-4 h-4 text-teal-500 shrink-0" />
              <span>{lang === 'fr' ? 'Page d’accueil publique' : 'Public Homepage'}</span>
            </button>

            <button
              onClick={() => {
                setMoreSheetOpen(false);
                setAuthOpen(true);
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              <User className="w-4 h-4 text-teal-500 shrink-0" />
              <span className="truncate">
                {authUser ? `${authUser.email} (${authUser.role})` : lang === 'fr' ? 'Connexion Supabase Auth' : 'Supabase Sign In'}
              </span>
            </button>

            <PWAInstallButton lang={lang} />

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{theme === 'dark' ? 'Mode clair' : 'Mode sombre'}</span>
              </button>
              <button
                onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <Globe className="w-4 h-4" />
                <span>{lang === 'fr' ? 'English' : 'Français'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        open={cmdOpen}
        lang={lang}
        sites={data.sites}
        onClose={() => setCmdOpen(false)}
        onNavigate={go}
        onSelectSite={handleSelectSite}
        onRunAudit={handleRunAudit}
        onPruneStorage={handlePruneStorage}
      />

      <AuthModal
        open={authOpen}
        lang={lang}
        user={authUser}
        authConfigured={data.infrastructure.supabase.authConfigured}
        onClose={() => setAuthOpen(false)}
        onAuthChanged={(nextUser) => {
          setAuthUser(nextUser);
          showToast(
            nextUser
              ? lang === 'fr'
                ? `Connecté en tant que ${nextUser.email} (${nextUser.role}).`
                : `Signed in as ${nextUser.email} (${nextUser.role}).`
              : lang === 'fr'
                ? 'Déconnecté.'
                : 'Signed out.'
          );
          loadBootstrap(activeSiteId);
        }}
      />

      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto z-50 max-w-sm rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}

      <OfflineIndicator lang={lang} />
    </div>
  );
}
