import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  Building2,
  ChevronDown,
  Compass,
  CreditCard,
  Database,
  FileText,
  GitCompare,
  Globe,
  HardDrive,
  Home,
  KeyRound,
  Layers,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Menu,
  Moon,
  Palette,
  Plug,
  Radar,
  RefreshCw,
  Search,
  Server,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  Swords,
  User,
  UserCog,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type {
  GeneralSettingsConfig,
  GeniisEmbedContext,
  GeniisEmbedTab,
  Lang,
  PlanCode,
  PublicPageRecord,
  PublicPageSlug,
  PublicSiteConfigPayload,
  SiteIdentityConfig,
  SiteRecord,
  TestAccountsAvailability,
  UserModulePermissions,
  WhatsAdsContextPrefill,
} from '../shared/types';
import type { BillingCycle } from '../shared/pricing';
import { WORLD_CURRENCIES } from '../shared/worldData';
import { api, clearBootstrapCache, setInMemoryAdminVaultToken, type BootstrapPayload } from './lib/api';
import { getBrandDisplayFlags, resolveBrandAssetUrl } from './lib/branding';
import { getDict, type ViewId } from './lib/i18n';
import { useLocale } from './lib/locale';
import { useNotifications } from './lib/notifications';
import { NotificationBellButton } from './components/NotificationCenter';
import { BrandLogo } from './components/BrandLogo';
import {
  getInMemoryAccessToken,
  getSupabaseBrowserClient,
  setInMemoryAccessToken,
  setInMemorySessionActive,
} from './lib/supabaseClient';
import { AuthModal, type AuthSessionUser } from './components/AuthModal';
import { AuthPage } from './components/AuthPage';
import { LocaleSwitcher } from './components/LocaleSwitcher';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { CommandPalette } from './components/CommandPalette';
import { LandingPage } from './components/LandingPage';
import { PublicWordPressPage } from './components/PublicWordPressPage';
import { PublicSellerLinkPage } from './components/PublicSellerLinkPage';
import { ExtensionFeedbackPage, PublicExtensionPage } from './components/PublicExtensionPage';
import { PublicInfoPage } from './components/PublicInfoPage';
import { SiteActivationModal, isSiteTrackingAuthorized } from './components/SiteActivationModal';
import { FeexPayModal } from './components/FeexPayModal';
import { WhatsAdsStudioModal } from './components/WhatsAdsStudioModal';
import { ExplorerModal } from './components/ExplorerModal';
import { ExplorerButton } from './components/ExplorerButton';
import { OverviewView } from './components/views/OverviewView';
import { AuditView } from './components/views/AuditView';
import { SearchControlView } from './components/views/SearchControlView';
import { InnovationsView } from './components/views/InnovationsView';
import { SearchKeywordsView } from './components/views/SearchKeywordsView';
import { MediaContentView } from './components/views/MediaContentView';
import { SpecialtyAgencyView } from './components/views/SpecialtyAgencyView';
import { IntegrationsView } from './components/views/IntegrationsView';
import { PricingView } from './components/views/PricingView';
import { AdminWarRoomView } from './components/views/AdminWarRoomView';
import { AdminConfigurationView, type AdminConfigTab } from './components/views/AdminConfigurationView';
import { ProfileView } from './components/views/ProfileView';
import { PublicClientPortal } from './components/views/PublicClientPortal';

const AnalyticsView = lazy(() =>
  import('./components/views/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const ComparatorView = lazy(() =>
  import('./components/views/ComparatorView').then((m) => ({ default: m.ComparatorView }))
);
const CompetitorsView = lazy(() =>
  import('./components/views/CompetitorsView').then((m) => ({ default: m.CompetitorsView }))
);
const SurveillanceView = lazy(() =>
  import('./components/views/SurveillanceView').then((m) => ({ default: m.SurveillanceView }))
);
const SmartLinksView = lazy(() =>
  import('./components/views/SmartLinksView').then((m) => ({ default: m.SmartLinksView }))
);
const AdminSmartLinksPanel = lazy(() =>
  import('./components/admin/AdminSmartLinksPanel').then((m) => ({ default: m.AdminSmartLinksPanel }))
);
const IntelligenceHubView = lazy(() =>
  import('./components/views/IntelligenceHubView').then((m) => ({ default: m.IntelligenceHubView }))
);
const SiteToolkitView = lazy(() =>
  import('./components/views/SiteToolkitView').then((m) => ({ default: m.SiteToolkitView }))
);
const AdminControlCenter = lazy(() =>
  import('./components/views/AdminControlCenter').then((m) => ({ default: m.AdminControlCenter }))
);
const AgencyStudioPanel = lazy(() =>
  import('./components/views/AgencyStudioPanel').then((m) => ({ default: m.AgencyStudioPanel }))
);
const ExplorerProfilesView = lazy(() =>
  import('./components/views/ExplorerProfilesView').then((m) => ({ default: m.ExplorerProfilesView }))
);
import { AgencyClientSwitcher } from './components/agency/AgencyClientSwitcher';
import { AgencyContextBanner } from './components/agency/AgencyContextBanner';
import { AgencyHomeView } from './components/agency/AgencyHomeView';
import { AgencyNoSiteState } from './components/agency/AgencyNoSiteState';
import { AdminAccountSwitcher } from './components/admin/AdminAccountSwitcher';
import { AdminContextBanner } from './components/admin/AdminContextBanner';
import { AdminHomeView } from './components/admin/AdminHomeView';
import { AdminNoSiteState } from './components/admin/AdminNoSiteState';
import { CopilotProvider } from './lib/copilot';
import { CopilotEdgeDock } from './components/copilot/CopilotEdgeDock';
import { CopilotVisualGuide } from './components/copilot/CopilotVisualGuide';

type AppSurface = 'landing' | 'wordpress' | 'extension' | 'extensionFeedback' | 'info' | 'auth' | 'portal' | 'seller' | 'workspace';

const VALID_VIEWS: ViewId[] = [
  'overview',
  'analytics',
  'searchControl',
  'comparator',
  'innovations',
  'competitors',
  'surveillance',
  'smartLinks',
  'audit',
  'keywords',
  'media',
  'intelligence',
  'specialty',
  'siteToolkit',
  'integrations',
  'explorer',
  'pricing',
  'admin',
  'adminHome',
  'adminUsers',
  'adminSites',
  'adminSmartLinks',
  'adminBilling',
  'adminIdentity',
  'adminPages',
  'adminExtensions',
  'adminSettings',
  'adminSupabase',
  'adminServers',
  'adminSecurity',
  'adminWarRoom',
  'adminConfig',
  'profile',
  'agencyHome',
  'agencyClients',
  'agencyBilling',
  'agencyTeam',
  'agencyBranding',
  'agencyProfile',
];

const AGENCY_GLOBAL_VIEWS: ViewId[] = [
  'agencyHome',
  'agencyClients',
  'agencyBilling',
  'agencyTeam',
  'agencyBranding',
  'agencyProfile',
];

const ADMIN_GLOBAL_VIEWS: ViewId[] = [
  'admin',
  'adminHome',
  'adminUsers',
  'adminSites',
  'adminSmartLinks',
  'adminBilling',
  'adminIdentity',
  'adminPages',
  'adminExtensions',
  'adminSettings',
  'adminSupabase',
  'adminServers',
  'adminSecurity',
  'adminWarRoom',
  'adminConfig',
];

export default function App() {
  const {
    baseLang: lang,
    currency: localeCurrency,
    setLanguage,
    setCurrency: setLocaleCurrency,
    hydrateFromAccount,
    t: lt,
  } = useLocale();
  const setLang = (next: Lang) => setLanguage(next);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [portalRoute, setPortalRoute] = useState<{ clientId: string; token?: string } | null>(() => {
    const pathMatch = window.location.pathname.match(/^\/portal\/([^/]+)\/?$/);
    const params = new URLSearchParams(window.location.search);
    const clientId = pathMatch?.[1] ? decodeURIComponent(pathMatch[1]) : params.get('portal') || '';
    if (!clientId) return null;
    return { clientId, token: params.get('t') || undefined };
  });
  const [sellerSlug, setSellerSlug] = useState<string>(() => {
    const sellerMatch = window.location.pathname.match(/^\/seller\/([^/]+)\/?$/);
    const params = new URLSearchParams(window.location.search);
    return sellerMatch?.[1] ? decodeURIComponent(sellerMatch[1]) : params.get('seller') || '';
  });
  const [surface, setSurface] = useState<AppSurface>(() => {
    const pathMatch = window.location.pathname.match(/^\/portal\/([^/]+)\/?$/);
    const sellerMatch = window.location.pathname.match(/^\/seller\/([^/]+)\/?$/);
    const params = new URLSearchParams(window.location.search);
    if (pathMatch?.[1] || params.get('portal')) return 'portal';
    if (sellerMatch?.[1] || params.get('seller')) return 'seller';
    const p = params.get('page');
    const hasOAuthCallback =
      Boolean(params.get('oauth_provider')) ||
      /access_token=|refresh_token=|error_description=/i.test(window.location.hash || '');
    if (p === 'auth' || hasOAuthCallback) return 'auth';
    if (p === 'wordpress') return 'wordpress';
    if (p === 'extension') return 'extension';
    if (p === 'extension-feedback') return 'extensionFeedback';
    if (p === 'about' || p === 'privacy' || p === 'legal' || p === 'terms') return 'info';
    if (p === 'workspace' || params.get('sso')) {
      return 'workspace';
    }
    return 'landing';
  });
  const [authHydrating, setAuthHydrating] = useState<boolean>(() => {
    const pathMatch = window.location.pathname.match(/^\/portal\/([^/]+)\/?$/);
    const sellerMatch = window.location.pathname.match(/^\/seller\/([^/]+)\/?$/);
    const params = new URLSearchParams(window.location.search);
    return !(pathMatch?.[1] || params.get('portal') || sellerMatch?.[1] || params.get('seller'));
  });
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>(() => {
    const m = new URLSearchParams(window.location.search).get('mode');
    return m === 'signup' ? 'signup' : 'login';
  });
  const [pendingViewAfterAuth, setPendingViewAfterAuth] = useState<ViewId | null>(null);
  const [activeInfoSlug, setActiveInfoSlug] = useState<PublicPageSlug>(() => {
    const p = new URLSearchParams(window.location.search).get('page');
    if (p === 'about' || p === 'privacy' || p === 'legal' || p === 'terms') return p;
    return 'about';
  });
  const [publicConfig, setPublicConfig] = useState<PublicSiteConfigPayload | null>(null);
  const [adminConfigTab, setAdminConfigTab] = useState<AdminConfigTab>('profile');
  const [view, setView] = useState<ViewId>(() => {
    const rawTab = new URLSearchParams(window.location.search).get('tab');
    const tabMap: Record<string, ViewId> = {
      ai: 'intelligence',
      search_console: 'searchControl',
      war_room: 'audit',
      setup: 'integrations',
      comparator: 'comparator',
      innovations: 'innovations',
      competitors: 'competitors',
      surveillance: 'surveillance',
      smart_links: 'smartLinks',
      links: 'smartLinks',
      smartLinks: 'smartLinks',
    };
    const mapped = rawTab ? tabMap[rawTab] || rawTab : null;
    return mapped && VALID_VIEWS.includes(mapped as ViewId) ? (mapped as ViewId) : 'overview';
  });
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [activeSiteId, setActiveSiteId] = useState<string | undefined>(undefined);
  const [selectedAgencyClientId, setSelectedAgencyClientId] = useState<string | null>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('client');
    return fromUrl ? fromUrl : null;
  });
  const [selectedAdminAccountId, setSelectedAdminAccountId] = useState<string | null>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('account');
    return fromUrl ? fromUrl : null;
  });
  const [agencyNewClientToken, setAgencyNewClientToken] = useState(0);
  const [agencyNewQuoteToken, setAgencyNewQuoteToken] = useState(0);
  const [adminNewAccountToken, setAdminNewAccountToken] = useState(0);
  const [loading, setLoading] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [error, setError] = useState('');
  const [incomingAuditUrl, setIncomingAuditUrl] = useState<string>(() => {
    const raw = new URLSearchParams(window.location.search).get('auditUrl');
    if (!raw) return '';
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        try {
          sessionStorage.setItem('gseo_pending_audit_url', parsed.href);
        } catch {
          // ignore storage errors
        }
        return parsed.href;
      }
    } catch {
      // ignore invalid auditUrl
    }
    return '';
  });
  const {
    notify,
    notifyLegacy,
    setAuthContext: setNotificationAuthContext,
  } = useNotifications();
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingTestPwdAccount, setPendingTestPwdAccount] = useState<'user' | 'agency' | null>(null);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [activationSite, setActivationSite] = useState<SiteRecord | null>(null);
  const [agencySetupModalOpen, setAgencySetupModalOpen] = useState(false);
  const [oauthAgencyName, setOauthAgencyName] = useState('');
  const [oauthAgencyCurrency, setOauthAgencyCurrency] = useState<string>(() => localeCurrency || 'EUR');
  const [oauthAgencyRange, setOauthAgencyRange] = useState('1-5');
  const [oauthAgencySaving, setOauthAgencySaving] = useState(false);
  const [feexPayModalOpen, setFeexPayModalOpen] = useState(false);
  const [whatsadsModalOpen, setWhatsadsModalOpen] = useState(false);
  const [whatsadsContext, setWhatsadsContext] = useState<WhatsAdsContextPrefill | null>(null);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [explorerInitialId, setExplorerInitialId] = useState<string | undefined>(undefined);
  const [explorerManageId, setExplorerManageId] = useState<string | null>(null);
  const [wpEmbedToken] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('embed') === 'whatsads') {
        const wt = params.get('wt') || '';
        return wt.trim() || null;
      }
    } catch {
      // ignore invalid URL
    }
    return null;
  });
  const [wpEmbedLang] = useState<Lang | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('embed') === 'whatsads') {
        const raw = (params.get('lang') || '').toLowerCase();
        if (raw.startsWith('fr')) return 'fr';
        if (raw.startsWith('en')) return 'en';
      }
    } catch {
      // ignore invalid URL
    }
    return null;
  });
  const openWhatsAdsModal = useCallback((ctx?: WhatsAdsContextPrefill) => {
    setWhatsadsContext(ctx || null);
    setWhatsadsModalOpen(true);
  }, []);
  const openExplorerModal = useCallback((explorerId?: string) => {
    setExplorerInitialId(explorerId);
    setExplorerOpen(true);
  }, []);
  const ensureGeniisEmbedLoaded = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    if (window.GeniisModal && typeof window.GeniisModal.open === 'function') {
      return true;
    }
    return new Promise<boolean>((resolve) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-geniis-sdk="1"], script[src*="/geniis-embed.js"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(Boolean(window.GeniisModal?.open)), { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
        window.setTimeout(() => resolve(Boolean(window.GeniisModal?.open)), 1200);
        return;
      }
      const script = document.createElement('script');
      script.src = '/geniis-embed.js';
      script.async = true;
      script.dataset.geniisSdk = '1';
      script.onload = () => resolve(Boolean(window.GeniisModal?.open));
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }, []);
  const openGeniisModal = useCallback(
    async (opts?: { siteId?: string; targetTab?: GeniisEmbedTab; context?: GeniisEmbedContext }) => {
      const targetSite =
        (opts?.siteId ? data?.sites.find((s) => s.id === opts.siteId) : undefined) ||
        data?.sites.find((s) => s.id === activeSiteId) ||
        data?.sites[0];
      const latestAuditForSite = targetSite
        ? data?.audits.find((a) => a.siteId === targetSite.id) || data?.audits[0]
        : data?.audits[0];
      const mergedContext: GeniisEmbedContext = {
        source: opts?.context?.source || 'dashboard',
        siteId: targetSite?.id || opts?.context?.siteId,
        siteName: opts?.context?.siteName || targetSite?.siteName,
        siteUrl: opts?.context?.siteUrl || targetSite?.siteUrl,
        seoScore: opts?.context?.seoScore ?? targetSite?.seoScore ?? latestAuditForSite?.seoScore,
        criticalIssuesCount: opts?.context?.criticalIssuesCount ?? latestAuditForSite?.criticalCount,
        topIssues:
          opts?.context?.topIssues ||
          (latestAuditForSite?.issues || []).slice(0, 5).map((issue) => ({
            title: issue.title,
            severity: issue.severity,
            pageUrl: issue.targetUrl,
          })),
        ...opts?.context,
      };
      const ready = await ensureGeniisEmbedLoaded();
      if (!ready || !window.GeniisModal?.open) {
        showToast(
          lang === 'fr'
            ? 'Module GENIIS indisponible pour le moment. Accédez aux intégrations.'
            : 'GENIIS embed module unavailable right now. Opening integrations.'
        );
        go('integrations');
        return;
      }
      window.GeniisModal.open({
        siteId: targetSite?.id || opts?.siteId,
        targetTab: opts?.targetTab || 'campaigns',
        lang,
        context: mergedContext,
        sessionProvider: (pl) =>
          api.geniisEmbedSession({
            siteId: typeof pl.siteId === 'string' && pl.siteId ? pl.siteId : targetSite?.id,
            targetTab: (pl.targetTab as GeniisEmbedTab) || 'campaigns',
            parentOrigin: window.location.origin,
            context: (pl.context as GeniisEmbedContext) || mergedContext,
          }),
        fullLaunchProvider: (pl) =>
          api.geniisFullLaunchUrl({
            siteId: typeof pl.siteId === 'string' && pl.siteId ? pl.siteId : targetSite?.id,
            targetTab: (pl.targetTab as GeniisEmbedTab) || 'stats',
            context: (pl.context as GeniisEmbedContext) || mergedContext,
          }),
        onConfigureBridge: () => {
          go('integrations');
        },
        onAction: () => {
          if (activeSiteId) {
            void loadBootstrap(activeSiteId, { silent: true });
          }
        },
        onInsertContent: (_payload) => {
          showToast(
            lang === 'fr'
              ? 'Contenu/Recommandation GENIIS reçu avec succès ✓'
              : 'GENIIS suggestion received successfully ✓'
          );
          if (activeSiteId) {
            void loadBootstrap(activeSiteId, { silent: true });
          }
          return true;
        },
      });
    },
    [activeSiteId, data?.audits, data?.sites, ensureGeniisEmbedLoaded, lang]
  );
  const [feexPayDefaults, setFeexPayDefaults] = useState<{
    kind: 'subscription' | 'credits_pack' | 'service_purchase' | 'expert_mission' | 'addon_purchase';
    planCode?: PlanCode;
    billingCycle?: BillingCycle;
    creditsAmount?: number;
    serviceId?: string;
    addonFeatureId?: string;
    mission?: { id: string; title: string; priceUsd: number };
  }>({ kind: 'credits_pack', creditsAmount: 1500 });
  const [selectedPricingPlan, setSelectedPricingPlan] = useState<PlanCode | null>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('plan');
    if (fromUrl === 'free' || fromUrl === 'starter' || fromUrl === 'professional' || fromUrl === 'agency') {
      return fromUrl;
    }
    try {
      const saved = window.sessionStorage.getItem('gseo_pending_plan');
      if (saved === 'free' || saved === 'starter' || saved === 'professional' || saved === 'agency') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [selectedPricingCycle, setSelectedPricingCycle] = useState<BillingCycle>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('cycle');
    if (fromUrl === 'annual' || fromUrl === 'monthly') return fromUrl;
    try {
      const saved = window.sessionStorage.getItem('gseo_pending_cycle');
      if (saved === 'annual' || saved === 'monthly') return saved;
    } catch {
      // ignore storage errors
    }
    return 'monthly';
  });
  const [testAccountsState, setTestAccountsState] = useState<TestAccountsAvailability>({
    enabled: false,
    accounts: { user: false, agency: false, admin: false },
    requirePasswords: { user: false, agency: false, admin: false },
  });

  const t = getDict(lang);
  const langRef = useRef(lang);
  langRef.current = lang;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const applyTestAccountsUpdate = useCallback((next: TestAccountsAvailability) => {
    setTestAccountsState(next);
    setData((prev) => (prev ? { ...prev, testAccounts: next } : prev));
  }, []);

  // Load public site identity, settings & editable legal/about pages on mount
  useEffect(() => {
    let active = true;
    api
      .getPublicSiteConfig()
      .then((cfg) => {
        if (active && cfg?.identity) {
          setPublicConfig(cfg);
        }
      })
      .catch(() => {
        // Fallback gracefully if offline
      });
    api
      .getAuthConfig()
      .then((cfg) => {
        if (active && cfg?.testAccounts) {
          applyTestAccountsUpdate(cfg.testAccounts);
        }
      })
      .catch(() => {
        // Leave test accounts hidden if config cannot be fetched
      });

    const onSyncEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ availability?: TestAccountsAvailability }>).detail;
      if (detail?.availability && active) {
        applyTestAccountsUpdate(detail.availability);
      }
    };
    const onDisabledEvent = (evt: Event) => {
      if (!active) return;
      const detail = (evt as CustomEvent<{ testAccounts?: TestAccountsAvailability }>).detail;
      if (detail?.testAccounts) {
        applyTestAccountsUpdate(detail.testAccounts);
      } else {
        api.getAuthConfig().then((cfg) => {
          if (active && cfg?.testAccounts) applyTestAccountsUpdate(cfg.testAccounts);
        }).catch(() => {});
      }
      setInMemoryAccessToken(null);
      setInMemoryAdminVaultToken(null);
      clearBootstrapCache();
      setAuthUser(null);
      setData(null);
      setAuthInitialMode('login');
      setSurface('auth');
      notify(
        langRef.current === 'fr'
          ? 'Ce compte test a été désactivé par l’administrateur.'
          : 'This test account has been disabled by an administrator.',
        { tone: 'warning', category: 'security' }
      );
    };
    window.addEventListener('gseo:test-accounts-sync', onSyncEvent as EventListener);
    window.addEventListener('gseo:test-account-disabled', onDisabledEvent as EventListener);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('genuis_seo_test_accounts');
        bc.onmessage = (msg) => {
          if (active && msg?.data?.availability) {
            clearBootstrapCache();
            applyTestAccountsUpdate(msg.data.availability);
          }
        };
      } catch {
        // ignore BroadcastChannel errors
      }
    }

    return () => {
      active = false;
      window.removeEventListener('gseo:test-accounts-sync', onSyncEvent as EventListener);
      window.removeEventListener('gseo:test-account-disabled', onDisabledEvent as EventListener);
      bc?.close();
    };
  }, [applyTestAccountsUpdate, notify]);

  const liveIdentity: SiteIdentityConfig | undefined = data?.siteIdentity || publicConfig?.identity;
  const liveSettings: GeneralSettingsConfig | undefined = data?.generalSettings || publicConfig?.settings;
  const livePages: PublicPageRecord[] = data?.publicPages || publicConfig?.pages || [];

  // Dynamically sync browser tab title & favicon from Admin Identity
  useEffect(() => {
    if (!liveIdentity) return;
    const nextTitle = liveIdentity.tagline
      ? `${liveIdentity.siteName} — ${liveIdentity.tagline}`
      : liveIdentity.siteName;
    if (nextTitle) document.title = nextTitle;
    if (liveIdentity.faviconUrl) {
      const rawFav = liveIdentity.faviconUrl;
      const favUrl = resolveBrandAssetUrl(rawFav, liveIdentity.updatedAt);
      const lowerFav = rawFav.toLowerCase().split('?')[0];
      const detectedType = lowerFav.endsWith('.svg')
        ? 'image/svg+xml'
        : lowerFav.endsWith('.ico')
          ? 'image/x-icon'
          : lowerFav.endsWith('.webp')
            ? 'image/webp'
            : lowerFav.endsWith('.jpg') || lowerFav.endsWith('.jpeg')
              ? 'image/jpeg'
              : 'image/png';

      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.type = detectedType;
      link.href = favUrl;

      let shortcut = document.querySelector<HTMLLinkElement>("link[rel='shortcut icon']");
      if (!shortcut) {
        shortcut = document.createElement('link');
        shortcut.rel = 'shortcut icon';
        document.head.appendChild(shortcut);
      }
      shortcut.type = detectedType;
      shortcut.href = favUrl;

      const apple = document.querySelector<HTMLLinkElement>("link[rel='apple-touch-icon']");
      if (apple && !lowerFav.endsWith('.ico')) {
        apple.href = favUrl;
      }
    }
  }, [liveIdentity]);

  const currentRole = authUser?.role || (data?.actor?.authenticated ? data.actor.role : undefined);
  const isAdminRole = currentRole === 'admin' || currentRole === 'owner';
  const isAgencyRole = currentRole === 'agency';
  const actorPermissions: Partial<UserModulePermissions> | null = data?.actorPermissions ?? null;
  const effectiveTestAccounts: TestAccountsAvailability = data?.testAccounts || testAccountsState;
  const effectiveTestAccountsEnabled = effectiveTestAccounts.enabled;
  const isTestSession = Boolean(
    data?.actor?.testAccountType ||
      data?.actor?.source === 'test_account' ||
      authUser?.userId?.startsWith('usr_test_')
  );

  const canViewModule = useCallback(
    (id: ViewId): boolean => {
      if (ADMIN_GLOBAL_VIEWS.includes(id)) return isAdminRole;
      if (AGENCY_GLOBAL_VIEWS.includes(id)) return isAgencyRole;
      if (isAdminRole) return true;
      if (!actorPermissions) return true;
      const map: Partial<Record<ViewId, keyof UserModulePermissions>> = {
        analytics: 'analytics',
        searchControl: 'searchControl',
        keywords: 'searchControl',
        audit: 'audits',
        competitors: 'competitors',
        surveillance: 'competitors',
        media: 'mediaStudio',
      };
      const key = map[id];
      if (!key) return true;
      return actorPermissions[key] !== false;
    },
    [isAdminRole, isAgencyRole, actorPermissions]
  );

  // Ensure restricted roles stay in their permitted views, and Admin/Agency land cleanly on their global overview
  useEffect(() => {
    if (!data) return;
    if (ADMIN_GLOBAL_VIEWS.includes(view) && !isAdminRole) {
      setView(isAgencyRole ? 'agencyHome' : 'overview');
    } else if (AGENCY_GLOBAL_VIEWS.includes(view) && !isAgencyRole) {
      setView(isAdminRole ? 'adminHome' : 'overview');
    } else if (!canViewModule(view)) {
      setView(isAdminRole ? 'adminHome' : isAgencyRole ? 'agencyHome' : 'overview');
    } else if (isAgencyRole && !selectedAgencyClientId && !AGENCY_GLOBAL_VIEWS.includes(view) && view !== 'pricing' && view !== 'profile' && view !== 'explorer') {
      setView('agencyHome');
    } else if (isAdminRole && !selectedAdminAccountId && !ADMIN_GLOBAL_VIEWS.includes(view) && view !== 'pricing' && view !== 'profile' && view !== 'explorer') {
      setView('adminHome');
    }
  }, [data, view, isAdminRole, isAgencyRole, selectedAgencyClientId, selectedAdminAccountId, canViewModule]);

  // Keep document <head> synced with persisted platform SEO config (title, description, GSC verification)
  useEffect(() => {
    const seoHead = publicConfig?.seoHead;
    if (!seoHead) return;
    if (seoHead.metaTitle) document.title = seoHead.metaTitle;
    const upsertMeta = (name: string, content: string) => {
      if (!content) return;
      let tag = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute('name', name);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };
    if (seoHead.metaDescription) upsertMeta('description', seoHead.metaDescription);
    if (seoHead.gscVerificationToken) upsertMeta('google-site-verification', seoHead.gscVerificationToken);
  }, [publicConfig?.seoHead]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const oauthProvider = params.get('oauth_provider') || '';
        const hasOAuthHash = /access_token=|refresh_token=/i.test(window.location.hash || '');
        const storedToken = getInMemoryAccessToken();

        const checkSessionStatus = async (token?: string | null) => {
          const res = await fetch('/api/auth/status', {
            cache: 'no-store',
            credentials: 'same-origin',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }).catch(() => null);
          if (res && res.ok) {
            const json = (await res.json()) as {
              authenticated?: boolean;
              actor?: AuthSessionUser;
              actorLocale?: {
                countryCode?: string;
                continent?: string;
                preferredCurrency?: string;
                preferredLanguage?: string;
              } | null;
            };
            if (json.authenticated && json.actor && mounted) {
              setInMemorySessionActive(true);
              setAuthUser(json.actor);
              if (json.actorLocale) {
                hydrateFromAccount({
                  countryCode: json.actorLocale.countryCode,
                  currency: json.actorLocale.preferredCurrency,
                  language: json.actorLocale.preferredLanguage,
                });
              }
              return json.actor;
            }
          }
          if (res && res.status === 401 && mounted && token) {
            setInMemoryAccessToken(null);
          }
          return null;
        };

        const supabase = await getSupabaseBrowserClient();
        if (!mounted) return;

        if (supabase) {
          const { data: sess } = await supabase.auth.getSession();
          if (sess.session?.access_token && mounted) {
            setInMemoryAccessToken(sess.session.access_token);
            if (oauthProvider || hasOAuthHash) {
              try {
                const fullNameMeta =
                  typeof sess.session.user?.user_metadata?.full_name === 'string'
                    ? sess.session.user.user_metadata.full_name
                    : typeof sess.session.user?.user_metadata?.name === 'string'
                      ? sess.session.user.user_metadata.name
                      : undefined;
                const normalizedProvider: 'google' | 'twitter' | 'facebook' =
                  oauthProvider === 'twitter' || oauthProvider === 'facebook' ? oauthProvider : 'google';
                const oauthRoleParam = params.get('oauth_role');
                let pendingOAuth: {
                  requestedRole?: 'user' | 'agency';
                  agencyName?: string;
                  countryCode?: string;
                  preferredCurrency?: string;
                } = {};
                try {
                  const rawPending = sessionStorage.getItem('gseo_pending_oauth_signup');
                  if (rawPending) pendingOAuth = JSON.parse(rawPending);
                  sessionStorage.removeItem('gseo_pending_oauth_signup');
                } catch {
                  // ignore storage errors
                }
                const effectiveRequestedRole: 'user' | 'agency' =
                  oauthRoleParam === 'agency' || pendingOAuth.requestedRole === 'agency' ? 'agency' : 'user';
                const syncRes = await api.syncOAuthSession(
                  sess.session.access_token,
                  normalizedProvider,
                  fullNameMeta,
                  {
                    requestedRole: effectiveRequestedRole,
                    agencyName: pendingOAuth.agencyName,
                    countryCode: pendingOAuth.countryCode,
                    preferredCurrency: pendingOAuth.preferredCurrency,
                  }
                );
                if (syncRes.ok && syncRes.actor && mounted) {
                  if (syncRes.token) {
                    setInMemoryAccessToken(syncRes.token);
                  }
                  setInMemorySessionActive(true);
                  setAuthUser(syncRes.actor);
                  if (syncRes.actorLocale) {
                    hydrateFromAccount({
                      countryCode: syncRes.actorLocale.countryCode,
                      currency: syncRes.actorLocale.preferredCurrency,
                      language: syncRes.actorLocale.preferredLanguage,
                    });
                  } else if (pendingOAuth.countryCode || pendingOAuth.preferredCurrency) {
                    hydrateFromAccount({
                      countryCode: pendingOAuth.countryCode,
                      currency: pendingOAuth.preferredCurrency,
                    });
                  }
                  const target =
                    syncRes.actor.role === 'admin' || syncRes.actor.role === 'owner'
                      ? 'adminHome'
                      : syncRes.actor.role === 'agency'
                        ? 'agencyHome'
                        : 'overview';
                  if (syncRes.actor.role === 'agency') setSelectedAgencyClientId(null);
                  if (syncRes.needsAgencySetup) {
                    setOauthAgencyCurrency(
                      syncRes.actorLocale?.preferredCurrency || pendingOAuth.preferredCurrency || localeCurrency || 'XOF'
                    );
                    setAgencySetupModalOpen(true);
                  }
                  setView(target);
                  setSurface('workspace');
                  window.history.replaceState({}, document.title, `/?page=workspace&tab=${encodeURIComponent(target)}`);
                  const refreshed = await api.bootstrap().catch(() => null);
                  if (refreshed && mounted) {
                    setData(refreshed);
                    setActiveSiteId(refreshed.activeSiteId);
                  }
                }
              } catch {
                // Fall through to status check
              }
              return;
            }

            const sbActor = await checkSessionStatus(sess.session.access_token);
            if (sbActor && mounted) {
              const p = params.get('page');
              if (p === 'workspace' || p === 'auth') {
                setSurface('workspace');
              }
              return;
            }
          }
        }

        // Verify in-memory Bearer token OR HttpOnly genuis_user_session / genuis_sso_session cookie
        const restoredActor = await checkSessionStatus(storedToken);
        if (restoredActor && mounted) {
          const p = params.get('page');
          if (p === 'workspace') {
            setSurface('workspace');
          } else if (p === 'auth') {
            const target =
              restoredActor.role === 'admin' || restoredActor.role === 'owner'
                ? 'adminHome'
                : restoredActor.role === 'agency'
                  ? 'agencyHome'
                  : 'overview';
            setView(target);
            setSurface('workspace');
          }
        } else if (mounted) {
          setInMemorySessionActive(false);
          const p = params.get('page');
          if (p === 'workspace' && !params.get('sso')) {
            setSurface('auth');
            setAuthInitialMode('login');
          }
        }
      } finally {
        if (mounted) {
          setAuthHydrating(false);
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
        if (e.shiftKey) {
          setCmdOpen((cur) => !cur);
        } else {
          setExplorerOpen((cur) => {
            if (cur) setExplorerInitialId(undefined);
            return !cur;
          });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setNotificationAuthContext({
      authenticated: Boolean(authUser),
      ownerKey: (authUser?.email || authUser?.userId || '').trim().toLowerCase() || undefined,
      role: authUser?.role,
      lang: lang === 'en' ? 'en' : 'fr',
    });
  }, [authUser, lang, setNotificationAuthContext]);

  const showToast = useCallback(
    (msg: string, tone?: 'success' | 'info' | 'warning' | 'error') => {
      notify(msg, tone ? { tone } : undefined);
    },
    [notify]
  );

  const loadBootstrap = useCallback(async (siteId?: string, opts?: { silent?: boolean }) => {
    try {
      if (!opts?.silent) {
        setLoading(true);
        setError('');
      }
      const payload = await api.bootstrap(siteId);
      setData(payload);
      if (payload.actorLocale) {
        hydrateFromAccount({
          countryCode: payload.actorLocale.countryCode,
          currency: payload.actorLocale.preferredCurrency,
          language: payload.actorLocale.preferredLanguage,
        });
      }
      if (payload.testAccounts) {
        setTestAccountsState(payload.testAccounts);
      }
      setActiveSiteId(payload.activeSiteId);
    } catch (err) {
      if (!opts?.silent) {
        setError(err instanceof Error ? err.message : 'Erreur de chargement API');
      }
    } finally {
      if (!opts?.silent) {
        setLoading(false);
      }
    }
  }, [hydrateFromAccount]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const deepSite = params.get('site') || undefined;
    const sso = params.get('sso');
    if (sso === 'geniis') {
      showToast('Connexion SSO Geniis réussie (jeton à usage unique consommé).');
      loadBootstrap(deepSite);
    }
  }, [loadBootstrap, showToast]);

  useEffect(() => {
    if (!incomingAuditUrl || !data?.actor?.authenticated) return;
    let host = '';
    try {
      host = new URL(incomingAuditUrl).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      setIncomingAuditUrl('');
      return;
    }
    const matched = (data.sites || []).find((s) => {
      try {
        return new URL(s.siteUrl).hostname.toLowerCase().replace(/^www\./, '') === host;
      } catch {
        return false;
      }
    });
    if (matched) {
      setActiveSiteId(matched.id);
      setView('audit');
      setSurface('workspace');
      showToast(
        lang === 'fr'
          ? `Site détecté pour l’audit : ${matched.siteName}`
          : `Matched site for audit: ${matched.siteName}`
      );
    } else {
      setView('audit');
      setSurface('workspace');
      showToast(
        lang === 'fr'
          ? `URL reçue depuis l’extension : ${incomingAuditUrl}`
          : `URL received from extension: ${incomingAuditUrl}`
      );
    }
    setIncomingAuditUrl('');
  }, [incomingAuditUrl, data, lang, showToast]);

  // Load workspace data when user enters workspace or restores an authenticated session
  useEffect(() => {
    if (authHydrating) return;
    if (surface === 'workspace' && !data && !loading && !error) {
      const deepSite = new URLSearchParams(window.location.search).get('site') || undefined;
      loadBootstrap(activeSiteId || deepSite);
    }
  }, [authHydrating, surface, data, loading, error, activeSiteId, loadBootstrap]);

  // Keep URL query synchronized with active surface & view for F5/back navigation
  useEffect(() => {
    if (authHydrating || surface === 'portal' || surface === 'seller') return;
    const params = new URLSearchParams(window.location.search);
    if (/access_token=|refresh_token=|error_description=/i.test(window.location.hash || '')) return;
    if (surface === 'landing') {
      if (window.location.search) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
      return;
    }
    if (surface === 'workspace') {
      params.set('page', 'workspace');
      params.set('tab', view);
      if (activeSiteId) params.set('site', activeSiteId);
      if (isAgencyRole && selectedAgencyClientId) {
        params.set('client', selectedAgencyClientId);
      } else {
        params.delete('client');
      }
      if (isAdminRole && selectedAdminAccountId) {
        params.set('account', selectedAdminAccountId);
      } else {
        params.delete('account');
      }
      window.history.replaceState({}, document.title, `${window.location.pathname}?${params.toString()}`);
      return;
    }
    if (surface === 'wordpress') {
      window.history.replaceState({}, document.title, `${window.location.pathname}?page=wordpress`);
      return;
    }
    if (surface === 'extension') {
      window.history.replaceState({}, document.title, `${window.location.pathname}?page=extension`);
      return;
    }
    if (surface === 'extensionFeedback') {
      return;
    }
    if (surface === 'info') {
      window.history.replaceState({}, document.title, `${window.location.pathname}?page=${encodeURIComponent(activeInfoSlug)}`);
      return;
    }
    if (surface === 'auth') {
      window.history.replaceState({}, document.title, `${window.location.pathname}?page=auth&mode=${encodeURIComponent(authInitialMode)}`);
    }
  }, [authHydrating, surface, view, activeSiteId, activeInfoSlug, authInitialMode, isAgencyRole, selectedAgencyClientId, isAdminRole, selectedAdminAccountId]);

  useEffect(() => {
    if (!data?.actor?.authenticated) return;
    const params = new URLSearchParams(window.location.search);
    const feexRef = params.get('feexpay_ref');
    if (!feexRef || feexRef.length > 120) return;

    params.delete('feexpay_ref');
    const cleanQs = params.toString();
    window.history.replaceState({}, document.title, cleanQs ? `${window.location.pathname}?${cleanQs}` : window.location.pathname);

    let active = true;
    api
      .checkFeexPayPaymentStatus(feexRef)
      .then((res) => {
        if (!active) return;
        if (res.transaction?.status === 'confirmed') {
          showToast(
            lang === 'fr'
              ? `Paiement FeexPay confirmé (${res.transaction.referenceCode}). Vos crédits sont disponibles.`
              : `FeexPay payment confirmed (${res.transaction.referenceCode}). Your credits are now available.`
          );
          loadBootstrap(activeSiteId, { silent: true });
        } else if (res.transaction?.status === 'failed') {
          showToast(
            lang === 'fr'
              ? `Paiement FeexPay non abouti (${res.reason || res.transaction.failureReason || 'échec'}).`
              : `FeexPay payment was not completed (${res.reason || res.transaction.failureReason || 'failed'}).`
          );
        } else {
          showToast(
            lang === 'fr'
              ? 'Paiement FeexPay en cours de validation par l’opérateur. Actualisation sous peu.'
              : 'FeexPay payment is still pending operator confirmation.'
          );
        }
      })
      .catch(() => {
        // Ignore transient verification errors on return
      });
    return () => {
      active = false;
    };
  }, [data?.actor?.authenticated]);

  const handleEnterWorkspace = (initialTab?: ViewId) => {
    if (!authUser && !data?.actor?.authenticated) {
      setPendingViewAfterAuth(initialTab || 'overview');
      setAuthInitialMode('login');
      setSurface('auth');
      showToast(
        lang === 'fr'
          ? 'Connectez-vous ou créez un compte pour accéder à la plateforme.'
          : 'Please sign in or create an account to open the platform.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (initialTab && (!ADMIN_GLOBAL_VIEWS.includes(initialTab) || isAdminRole)) {
      setView(initialTab === 'admin' ? 'adminHome' : initialTab);
    }
    setSurface('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenFeexPay = (opts: {
    kind: 'subscription' | 'credits_pack' | 'service_purchase' | 'expert_mission' | 'addon_purchase';
    planCode?: PlanCode;
    billingCycle?: BillingCycle;
    creditsAmount?: number;
    serviceId?: string;
    addonFeatureId?: string;
    mission?: { id: string; title: string; priceUsd: number };
  }) => {
    setFeexPayDefaults(opts);
    setFeexPayModalOpen(true);
  };

  const handleSelectPlanFromLanding = (planCode: PlanCode, billingCycle: BillingCycle) => {
    setSelectedPricingPlan(planCode);
    setSelectedPricingCycle(billingCycle);
    try {
      window.sessionStorage.setItem('gseo_pending_plan', planCode);
      window.sessionStorage.setItem('gseo_pending_cycle', billingCycle);
    } catch {
      // ignore storage errors
    }
    if (!authUser && !data?.actor?.authenticated) {
      setPendingViewAfterAuth('pricing');
      setAuthInitialMode('signup');
      setSurface('auth');
      showToast(
        lang === 'fr'
          ? `Connectez-vous ou créez un compte pour continuer avec l’offre ${planCode} (${billingCycle === 'annual' ? 'annuel' : 'mensuel'}).`
          : `Sign in or create an account to continue with the ${planCode} plan (${billingCycle}).`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setView('pricing');
    setSurface('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPublicPage = (slug: PublicPageSlug) => {
    setActiveInfoSlug(slug);
    setSurface('info');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAuth = (mode: 'login' | 'signup' = 'login') => {
    setAuthInitialMode(mode);
    setSurface('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDemoLogin = async (accountType: 'user' | 'agency') => {
    try {
      const res = await api.loginTestAccount(accountType);
      setInMemoryAccessToken(res.token);
      setInMemorySessionActive(true);
      setAuthUser({
        userId: res.actor.userId,
        email: res.actor.email,
        role: res.actor.role,
      });
      setSurface('workspace');
      if (accountType === 'agency') {
        setSelectedAgencyClientId(null);
        setSelectedAdminAccountId(null);
        setView('agencyHome');
      } else {
        setSelectedAdminAccountId(null);
        setSelectedAgencyClientId(null);
        setView('overview');
      }
      showToast(
        accountType === 'agency'
          ? lang === 'fr'
            ? 'Connecté : compte test Agence Pro (non-admin).'
            : 'Signed in: Agency Pro test account (non-admin).'
          : lang === 'fr'
            ? 'Connecté : compte test User.'
            : 'Signed in: User test account.'
      );
      await loadBootstrap(activeSiteId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Accès test indisponible';
      if (msg === 'password_required') {
        setPendingTestPwdAccount(accountType);
        setAuthOpen(true);
        showToast(lang === 'fr' ? 'Entrez le mot de passe du compte test.' : 'Enter the test account password.');
      } else if (msg === 'test_account_disabled' || msg.includes('désactivé')) {
        api.getAuthConfig().then((cfg) => {
          if (cfg?.testAccounts) applyTestAccountsUpdate(cfg.testAccounts);
        }).catch(() => {});
        showToast(lang === 'fr' ? 'Ce compte test a été désactivé par l’administrateur.' : 'This test account has been disabled by an administrator.');
      } else {
        showToast(msg);
      }
    }
  };

  const handleSelectSite = async (siteId: string) => {
    setActiveSiteId(siteId);
    setMoreSheetOpen(false);
    await loadBootstrap(siteId, { silent: Boolean(data) });
  };

  const handleRunAudit = async (auditType: 'express' | 'deep' = 'express') => {
    if (!activeSiteId || auditing) return;
    setAuditing(true);
    try {
      const res = await api.runAudit(activeSiteId, auditType);
      showToast(
        lang === 'fr'
          ? `Audit ${auditType === 'deep' ? 'complet & dynamique' : 'express'} terminé : ${res.report.seoScore}/100 (${res.report.criticalCount} critique(s)).`
          : `${auditType === 'deep' ? 'Deep' : 'Express'} audit complete: ${res.report.seoScore}/100 (${res.report.criticalCount} critical).`
      );
      await loadBootstrap(activeSiteId, { silent: true });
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
    // When creating a site inside an active agency client cockpit, automatically assign it to that client
    if (isAgencyRole && selectedAgencyClientId) {
      const targetClient = (data?.agencyClients || []).find((c) => c.id === selectedAgencyClientId);
      if (targetClient) {
        const currentIds = targetClient.assignedSiteIds || [];
        if (!currentIds.includes(res.site.id)) {
          await api
            .updateAgencyClient(targetClient.id, { assignedSiteIds: [...currentIds, res.site.id] })
            .catch(() => {});
        }
      }
    }
    // When creating a site inside an inspected Admin account cockpit, automatically assign it to that account
    if (isAdminRole && selectedAdminAccountId) {
      const targetUser = (data?.managedUsers || []).find((u) => u.id === selectedAdminAccountId);
      if (targetUser) {
        const currentIds = targetUser.assignedSiteIds || [];
        if (!currentIds.includes(res.site.id)) {
          const nextIds = [...currentIds, res.site.id];
          await api
            .updateManagedUser(targetUser.id, { assignedSiteIds: nextIds, sitesCount: nextIds.length })
            .catch(() => {});
        }
      }
    }
    const isBridgeAuto = res.site.sourceProduct === 'whatsads' || res.site.sourceProduct === 'geniis';
    const gdaNote =
      typeof res.gdaScore === 'number'
        ? ` · GDA ${res.gdaScore}/100 · ${res.competitorsDetectedCount ?? 0} ${
            lang === 'fr' ? 'concurrent(s) détecté(s)' : 'rival(s) detected'
          }`
        : '';
    showToast(
      lang === 'fr'
        ? `Site « ${res.site.siteName} » ajouté${gdaNote} · Pages Contact, Mentions légales & Sitemap XML prêts.${isBridgeAuto ? '' : ' Installez le script unique pour activer les mesures.'}`
        : `Site "${res.site.siteName}" added${gdaNote} · Auto Contact, Legal & XML Sitemap ready.${isBridgeAuto ? '' : ' Install the unique script to unlock metrics.'}`
    );
    await loadBootstrap(res.site.id, { silent: true });
    if (!isBridgeAuto) {
      setActivationSite(res.site);
    }
  };

  const handleSelectAgencyClient = async (clientId: string) => {
    const target = (data?.agencyClients || []).find((c) => c.id === clientId);
    setSelectedAgencyClientId(clientId);
    setMoreSheetOpen(false);
    setView('overview');
    const firstSiteId = target?.assignedSiteIds?.[0];
    if (firstSiteId) {
      setActiveSiteId(firstSiteId);
      await loadBootstrap(firstSiteId, { silent: true });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExitAgencyClient = () => {
    setSelectedAgencyClientId(null);
    setMoreSheetOpen(false);
    setView('agencyHome');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickNewAgencyClient = () => {
    setSelectedAgencyClientId(null);
    setView('agencyClients');
    setAgencyNewClientToken((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickNewAgencyQuote = () => {
    setSelectedAgencyClientId(null);
    setView('agencyBilling');
    setAgencyNewQuoteToken((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectAdminAccount = async (userId: string) => {
    const target = (data?.managedUsers || []).find((u) => u.id === userId);
    setSelectedAdminAccountId(userId);
    setMoreSheetOpen(false);
    setView('overview');
    const isPriv = target?.role === 'admin' || target?.role === 'owner';
    const firstSiteId = target?.assignedSiteIds?.[0] || (isPriv ? data?.sites?.[0]?.id : undefined);
    if (firstSiteId) {
      setActiveSiteId(firstSiteId);
      await loadBootstrap(firstSiteId, { silent: true });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExitAdminAccount = () => {
    setSelectedAdminAccountId(null);
    setMoreSheetOpen(false);
    setView('adminHome');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickNewAdminAccount = () => {
    setSelectedAdminAccountId(null);
    setView('adminUsers');
    setAdminNewAccountToken((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminInspectSite = async (siteId: string) => {
    const usersList = data?.managedUsers || [];
    const owner =
      usersList.find((u) => u.role !== 'admin' && u.role !== 'owner' && (u.assignedSiteIds || []).includes(siteId)) ||
      usersList.find((u) => (u.assignedSiteIds || []).includes(siteId)) ||
      usersList.find((u) => u.role === 'owner' || u.role === 'admin') ||
      null;
    if (owner) {
      setSelectedAdminAccountId(owner.id);
    }
    setActiveSiteId(siteId);
    setView('overview');
    await loadBootstrap(siteId, { silent: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = useCallback(async () => {
    await api.logout().catch(() => {});
    const supabase = await getSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut().catch(() => {});
    setInMemoryAccessToken(null);
    setInMemorySessionActive(false);
    setInMemoryAdminVaultToken(null);
    clearBootstrapCache();
    setAuthUser(null);
    setData(null);
    setActiveSiteId(undefined);
    setSelectedAgencyClientId(null);
    setSelectedAdminAccountId(null);
    setMoreSheetOpen(false);
    setSurface('landing');
    window.history.replaceState({}, document.title, '/');
    showToast(lang === 'fr' ? 'Déconnexion réussie.' : 'Signed out.');
  }, [lang, showToast]);

  const activeSiteForPolling = data?.sites.find((s) => s.id === activeSiteId) || data?.sites[0];
  const isPollingAuthorized = Boolean(data) && isSiteTrackingAuthorized(activeSiteForPolling);

  // Low-egress live activity polling (120s) when workspace is visible and active site is authorized
  useEffect(() => {
    if (surface !== 'workspace' || !activeSiteId || !isPollingAuthorized) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadBootstrap(activeSiteId, { silent: true });
      }
    }, 120_000);
    return () => window.clearInterval(timer);
  }, [surface, activeSiteId, isPollingAuthorized, loadBootstrap]);

  const handleArchiveSite = async (siteId: string) => {
    const res = await api.archiveSite(siteId);
    showToast(lang === 'fr' ? `Site « ${res.site.siteName} » archivé.` : `Site "${res.site.siteName}" archived.`);
    const nextSite = data?.sites.find((s) => s.id !== siteId);
    await loadBootstrap(nextSite?.id, { silent: true });
  };

  const handlePruneStorage = async () => {
    try {
      const res = await api.pruneStorage();
      showToast(
        lang === 'fr'
          ? `Purge terminée : ${res.removedEvents} événement(s) et ${res.removedExpiredTokens} jeton(s) supprimés.`
          : `Prune complete: ${res.removedEvents} event(s) and ${res.removedExpiredTokens} token(s) removed.`
      );
      await loadBootstrap(activeSiteId, { silent: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Purge impossible');
    }
  };

  const toastNode: React.ReactNode = null;

  if (wpEmbedToken) {
    return (
      <>
        <WhatsAdsStudioModal
          open
          embeddedMode
          lang={wpEmbedLang || lang}
          wpEmbedToken={wpEmbedToken}
          onClose={() => {
            if (window.parent && window.parent !== window) {
              let targetOrigin = '*';
              try {
                if (document.referrer) targetOrigin = new URL(document.referrer).origin;
              } catch {
                targetOrigin = '*';
              }
              window.parent.postMessage({ type: 'GSEO_WP_MODAL_CLOSE' }, targetOrigin);
            }
          }}
        />
        {toastNode}
      </>
    );
  }

  const explorerModalNode = (
    <ExplorerModal
      open={explorerOpen}
      lang={lang}
      initialExplorerId={explorerInitialId}
      onClose={() => {
        setExplorerOpen(false);
        setExplorerInitialId(undefined);
      }}
      onOpenMyProfiles={
        authUser
          ? (id) => {
              setExplorerManageId(id || null);
              go('explorer');
            }
          : undefined
      }
      onOpenWhatsAds={authUser ? openWhatsAdsModal : undefined}
    />
  );

  if (surface === 'seller' && sellerSlug) {
    return (
      <>
        <PublicSellerLinkPage
          slug={sellerSlug}
          onBackHome={() => {
            window.history.replaceState({}, document.title, '/');
            setSellerSlug('');
            setSurface('landing');
          }}
          onOpenExplorer={(id) => openExplorerModal(id)}
        />
        {explorerModalNode}
        {toastNode}
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (surface === 'landing') {
    return (
      <>
        <LandingPage
          lang={lang}
          theme={theme}
          identity={liveIdentity}
          settings={liveSettings}
          isAuthenticated={Boolean(authUser)}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          onToggleLang={() => setLang(lang === 'fr' ? 'en' : 'fr')}
          onEnterWorkspace={handleEnterWorkspace}
          onSelectPlan={handleSelectPlanFromLanding}
          onOpenWordPressPage={() => {
            setSurface('wordpress');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenExtensionPage={() => {
            setSurface('extension');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenPublicPage={handleOpenPublicPage}
          publicPages={livePages}
          onOpenAuth={handleOpenAuth}
          onOpenExplorer={() => openExplorerModal()}
          onDemoLogin={handleDemoLogin}
          testAccountsEnabled={effectiveTestAccountsEnabled}
          testAccounts={effectiveTestAccounts}
          faqs={publicConfig?.faqs || []}
          seoHead={publicConfig?.seoHead}
          initialAuditUrl={incomingAuditUrl}
        />
        <AuthModal
          open={authOpen}
          lang={lang}
          user={authUser}
          authConfigured={true}
          initialPasswordTarget={pendingTestPwdAccount}
          onClose={() => {
            setAuthOpen(false);
            setPendingTestPwdAccount(null);
          }}
          onOpenFullAuth={(mode) => {
            setAuthOpen(false);
            setPendingTestPwdAccount(null);
            handleOpenAuth(mode || 'login');
          }}
          onAuthChanged={(nextUser) => {
            setAuthUser(nextUser);
            setPendingTestPwdAccount(null);
            if (nextUser) {
              setSurface('workspace');
              if (nextUser.role === 'admin' || nextUser.role === 'owner') {
                setSelectedAdminAccountId(null);
                setSelectedAgencyClientId(null);
                setView('adminHome');
              } else if (nextUser.role === 'agency') {
                setSelectedAgencyClientId(null);
                setSelectedAdminAccountId(null);
                setView('agencyHome');
              } else {
                setSelectedAdminAccountId(null);
                setSelectedAgencyClientId(null);
                setView('overview');
              }
              loadBootstrap(activeSiteId);
            }
          }}
          testAccountsEnabled={effectiveTestAccountsEnabled}
          testAccounts={effectiveTestAccounts}
          onTestAccountsSync={applyTestAccountsUpdate}
        />
        {explorerModalNode}
        {toastNode}
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (surface === 'auth') {
    return (
      <>
        <AuthPage
          lang={lang}
          theme={theme}
          identity={liveIdentity}
          initialMode={authInitialMode}
          user={authUser}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          onOpenExplorer={() => openExplorerModal()}
          onBackHome={() => {
            setSurface('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onAuthSuccess={async (nextUser, redirectView) => {
            setInMemorySessionActive(true);
            setAuthUser(nextUser);
            const isAdminNext = nextUser.role === 'admin' || nextUser.role === 'owner';
            const targetView =
              pendingViewAfterAuth && (!ADMIN_GLOBAL_VIEWS.includes(pendingViewAfterAuth) || isAdminNext)
                ? pendingViewAfterAuth === 'admin'
                  ? 'adminHome'
                  : pendingViewAfterAuth
                : redirectView
                  ? redirectView === 'admin'
                    ? 'adminHome'
                    : redirectView
                  : isAdminNext
                    ? 'adminHome'
                    : nextUser.role === 'agency'
                      ? 'agencyHome'
                      : 'overview';
            setPendingViewAfterAuth(null);
            if (nextUser.role === 'agency') setSelectedAgencyClientId(null);
            if (isAdminNext) setSelectedAdminAccountId(null);
            setSurface('workspace');
            setView(targetView);
            showToast(
              lang === 'fr'
                ? `Bienvenue ${nextUser.email}.`
                : `Welcome ${nextUser.email}.`
            );
            await loadBootstrap(activeSiteId);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onQuickTestLogin={async (accountType, testPwd) => {
            const res = await api.loginTestAccount(accountType, testPwd);
            setInMemoryAccessToken(res.token);
            setAuthUser({
              userId: res.actor.userId,
              email: res.actor.email,
              role: res.actor.role,
            });
            setPendingViewAfterAuth(null);
            setSurface('workspace');
            if (accountType === 'agency') {
              setSelectedAgencyClientId(null);
              setSelectedAdminAccountId(null);
              setView('agencyHome');
            } else {
              setSelectedAdminAccountId(null);
              setSelectedAgencyClientId(null);
              setView('overview');
            }
            showToast(
              accountType === 'agency'
                ? lang === 'fr'
                  ? 'Connecté : compte test Agence Pro.'
                  : 'Signed in: Agency Pro test account.'
                : lang === 'fr'
                  ? 'Connecté : compte test User.'
                  : 'Signed in: User test account.'
            );
            await loadBootstrap(activeSiteId);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          testAccountsEnabled={effectiveTestAccountsEnabled}
          testAccounts={effectiveTestAccounts}
          onTestAccountsSync={applyTestAccountsUpdate}
        />
        {explorerModalNode}
        {toastNode}
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (surface === 'wordpress') {
    return (
      <>
        <PublicWordPressPage
          lang={lang}
          theme={theme}
          identity={liveIdentity}
          isAuthenticated={Boolean(authUser)}
          onBackHome={() => {
            setSurface('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onEnterWorkspace={() => handleEnterWorkspace('integrations')}
          onOpenWhatsAds={() => (authUser ? openWhatsAdsModal() : handleEnterWorkspace('integrations'))}
          onOpenGeniis={() =>
            authUser
              ? void openGeniisModal({ targetTab: 'campaigns', context: { source: 'public_wp' } })
              : handleEnterWorkspace('integrations')
          }
          onOpenExplorer={() => openExplorerModal()}
        />
        {explorerModalNode}
        {toastNode}
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (surface === 'extension') {
    return (
      <>
        <PublicExtensionPage
          lang={lang}
          identity={liveIdentity}
          userEmail={authUser?.email}
          onBackHome={() => {
            setSurface('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onEnterWorkspace={() => handleEnterWorkspace('audit')}
          onOpenExplorer={() => openExplorerModal()}
        />
        {explorerModalNode}
        {toastNode}
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (surface === 'extensionFeedback') {
    return (
      <>
        <ExtensionFeedbackPage
          onBackHome={() => {
            window.history.replaceState({}, document.title, '/');
            setSurface('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        {toastNode}
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (surface === 'portal' && portalRoute) {
    return (
      <>
        <PublicClientPortal
          clientId={portalRoute.clientId}
          shareToken={portalRoute.token}
          onExit={() => {
            setPortalRoute(null);
            window.history.replaceState({}, document.title, '/');
            setSurface(authUser ? 'workspace' : 'landing');
          }}
          onOpenLogin={() => {
            setPortalRoute(null);
            window.history.replaceState({}, document.title, '/?page=auth');
            setAuthInitialMode('login');
            setSurface('auth');
          }}
          onOpenExplorer={() => openExplorerModal()}
        />
        {explorerModalNode}
        {toastNode}
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (surface === 'info' && liveIdentity) {
    return (
      <>
        <PublicInfoPage
          slug={activeInfoSlug}
          lang={lang}
          theme={theme}
          identity={liveIdentity}
          pages={livePages}
          isAuthenticated={Boolean(authUser)}
          isAdmin={isAdminRole}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          onSelectPage={handleOpenPublicPage}
          onBackHome={() => {
            setSurface('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onEnterWorkspace={() => handleEnterWorkspace('overview')}
          onOpenExplorer={() => openExplorerModal()}
        />
        {explorerModalNode}
        {toastNode}
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  const rawNavGroups: Array<{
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
        { id: 'competitors', label: t.nav.competitors, icon: Swords },
        { id: 'surveillance', label: t.nav.surveillance, icon: Radar },
        { id: 'smartLinks', label: t.nav.smartLinks, icon: Share2 },
        { id: 'audit', label: t.nav.audit, icon: ShieldCheck },
        { id: 'keywords', label: t.nav.keywords, icon: Search },
      ],
    },
    {
      label: t.groups.studio,
      items: [
        { id: 'siteToolkit', label: t.nav.siteToolkit, icon: Wand2 },
        { id: 'media', label: t.nav.media, icon: HardDrive },
        { id: 'intelligence', label: t.nav.intelligence, icon: Bot },
      ],
    },
    {
      label: t.groups.ecosystem,
      items: [
        { id: 'specialty', label: t.nav.specialty, icon: Store },
        { id: 'integrations', label: t.nav.integrations, icon: Link2 },
        { id: 'explorer', label: t.nav.explorer, icon: Compass },
        { id: 'pricing', label: t.nav.pricing, icon: CreditCard },
        { id: 'profile', label: t.nav.profile, icon: User },
      ],
    },
  ];
  const navGroups = rawNavGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => canViewModule(item.id)) }))
    .filter((group) => group.items.length > 0);

  const activeAgencyClient =
    isAgencyRole && selectedAgencyClientId
      ? (data?.agencyClients || []).find((c) => c.id === selectedAgencyClientId) || null
      : null;
  const activeAdminAccount =
    isAdminRole && selectedAdminAccountId
      ? (data?.managedUsers || []).find((u) => u.id === selectedAdminAccountId) || null
      : null;
  const scopedSites = !data?.sites
    ? []
    : isAgencyRole && activeAgencyClient
      ? data.sites.filter((s) => (activeAgencyClient.assignedSiteIds || []).includes(s.id))
      : isAdminRole && activeAdminAccount
        ? (activeAdminAccount.assignedSiteIds || []).length > 0
          ? data.sites.filter((s) => (activeAdminAccount.assignedSiteIds || []).includes(s.id))
          : activeAdminAccount.role === 'admin' || activeAdminAccount.role === 'owner'
            ? data.sites
            : []
        : data.sites;
  const isAgencyGlobalView = isAgencyRole && AGENCY_GLOBAL_VIEWS.includes(view);
  const isAdminGlobalView = isAdminRole && ADMIN_GLOBAL_VIEWS.includes(view);
  const activeSite = scopedSites.find((s) => s.id === activeSiteId) || scopedSites[0];
  const activeProject = data?.projects.find((p) => p.id === activeSite?.projectId) || data?.projects[0];
  const agencyPortalUrl =
    activeAgencyClient && data?.appUrl
      ? `${data.appUrl.replace(/\/$/, '')}/portal/${encodeURIComponent(activeAgencyClient.id)}${
          data.agencyPortalTokens?.[activeAgencyClient.id]
            ? `?t=${encodeURIComponent(data.agencyPortalTokens[activeAgencyClient.id])}`
            : ''
        }`
      : undefined;

  const agencyTopNavItems: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'agencyHome', label: t.nav.agencyHome, icon: Building2 },
    { id: 'agencyClients', label: t.nav.agencyClients, icon: Users },
  ];
  const agencyBottomNavItems: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'agencyBilling', label: t.nav.agencyBilling, icon: FileText },
    { id: 'agencyTeam', label: t.nav.agencyTeam, icon: UserCog },
    { id: 'agencyBranding', label: t.nav.agencyBranding, icon: Palette },
    { id: 'agencyProfile', label: t.nav.agencyProfile, icon: User },
  ];

  const adminTopNavItems: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'adminHome', label: t.nav.adminHome, icon: ShieldCheck },
    { id: 'adminUsers', label: t.nav.adminUsers, icon: Users },
    { id: 'adminWarRoom', label: t.nav.adminWarRoom, icon: Sparkles },
  ];
  const adminBottomNavItems: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'adminSites', label: t.nav.adminSites, icon: Layers },
    { id: 'adminSmartLinks', label: t.nav.adminSmartLinks, icon: Share2 },
    { id: 'adminBilling', label: t.nav.adminBilling, icon: CreditCard },
    { id: 'adminIdentity', label: t.nav.adminIdentity, icon: Palette },
    { id: 'adminPages', label: t.nav.adminPages, icon: FileText },
    { id: 'adminExtensions', label: t.nav.adminExtensions, icon: Plug },
    { id: 'adminSupabase', label: t.nav.adminSupabase, icon: Database },
    { id: 'adminServers', label: t.nav.adminServers, icon: Server },
    { id: 'adminSecurity', label: t.nav.adminSecurity, icon: KeyRound },
    { id: 'profile', label: t.nav.profile, icon: User },
    { id: 'adminConfig', label: t.nav.adminConfig, icon: Settings },
    { id: 'adminSettings', label: t.nav.adminSettings, icon: Settings },
  ];

  const go = (next: ViewId) => {
    setView(next);
    setMoreSheetOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading && !data) {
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
                ? 'Connectez-vous à votre compte pour accéder à votre espace de travail.'
                : 'Sign in to your account to access your workspace.'
              : error || 'Réponse serveur invalide.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              onClick={() => setAuthOpen(true)}
              className="min-h-[44px] px-5 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700"
            >
              {lang === 'fr' ? 'Connexion à votre compte' : 'Sign In'}
            </button>
            {effectiveTestAccountsEnabled && (
              <>
                {effectiveTestAccounts.accounts.user && (
                  <button
                    onClick={() => handleDemoLogin('user')}
                    className="min-h-[44px] px-4 rounded-xl border border-teal-500/40 bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200 text-sm font-medium hover:bg-teal-100 inline-flex items-center gap-1.5"
                  >
                    <span>Test User</span>
                    {effectiveTestAccounts.requirePasswords.user && <Lock className="w-3.5 h-3.5 opacity-75" />}
                  </button>
                )}
                {effectiveTestAccounts.accounts.agency && (
                  <button
                    onClick={() => handleDemoLogin('agency')}
                    className="min-h-[44px] px-4 rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-sm font-medium hover:bg-amber-100 inline-flex items-center gap-1.5"
                  >
                    <span>{lang === 'fr' ? 'Test Agence' : 'Test Agency'}</span>
                    {effectiveTestAccounts.requirePasswords.agency && <Lock className="w-3.5 h-3.5 opacity-75" />}
                  </button>
                )}
              </>
            )}
            <button
              onClick={() => loadBootstrap(activeSiteId)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Réessayer' : 'Retry'}
            </button>
          </div>
        </div>
        <AuthModal
          open={authOpen}
          lang={lang}
          user={authUser}
          authConfigured={true}
          initialPasswordTarget={pendingTestPwdAccount}
          onClose={() => {
            setAuthOpen(false);
            setPendingTestPwdAccount(null);
          }}
          onOpenFullAuth={(mode) => {
            setAuthOpen(false);
            setPendingTestPwdAccount(null);
            handleOpenAuth(mode || 'login');
          }}
          onAuthChanged={(nextUser) => {
            setAuthUser(nextUser);
            setPendingTestPwdAccount(null);
            if (nextUser && (nextUser.role === 'admin' || nextUser.role === 'owner')) {
              setView('admin');
            }
            loadBootstrap(activeSiteId);
          }}
          testAccountsEnabled={effectiveTestAccountsEnabled}
          testAccounts={effectiveTestAccounts}
          onTestAccountsSync={applyTestAccountsUpdate}
        />
      </div>
    );
  }

  const activeLogo =
    theme === 'dark'
      ? liveIdentity?.logoDarkUrl || liveIdentity?.logoLightUrl || '/icon.svg'
      : liveIdentity?.logoLightUrl || liveIdentity?.logoDarkUrl || '/icon.svg';
  const versionedLogo = resolveBrandAssetUrl(activeLogo, liveIdentity?.updatedAt);
  const brandName = liveIdentity?.siteName || t.brand;
  const { showLogo, showText } = getBrandDisplayFlags(liveIdentity);

  return (
    <CopilotProvider
      authenticated={Boolean(authUser)}
      ownerKey={authUser?.email || ''}
      lang={lang}
      currency={localeCurrency || 'EUR'}
      activeView={view}
      activeSiteId={activeSiteId}
      activeSiteLanguage={activeSite?.language}
      onboarding={{
        sitesCount: scopedSites.length,
        trackingActive: Boolean(activeSite && isSiteTrackingAuthorized(activeSite)),
        hasAudit: Boolean(data?.audits?.length),
        keywordsCount: data?.keywords?.length || 0,
      }}
      onNavigate={(targetView, targetSiteId) => {
        if (targetSiteId && targetSiteId !== activeSiteId) {
          handleSelectSite(targetSiteId);
        }
        const normalizedView = targetView === 'comparateur' ? 'comparator' : targetView;
        const safeView = VALID_VIEWS.includes(normalizedView as ViewId) ? (normalizedView as ViewId) : 'overview';
        go(safeView);
      }}
      onDataChanged={() => {
        loadBootstrap(activeSiteId, { silent: true });
      }}
    >
    <div className="min-h-screen bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 rtl:lg:left-auto rtl:lg:right-0 border-r rtl:border-r-0 rtl:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] z-30">
        <div className="h-24 px-3 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800/80 shrink-0 overflow-hidden">
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            {showLogo && (
              <BrandLogo
                key={versionedLogo}
                src={versionedLogo}
                alt={brandName}
                className={`${showText ? 'h-12 max-w-[138px]' : 'h-[68px] max-w-[196px]'} w-auto rounded-md object-contain object-left shrink-0`}
              />
            )}
            {showText && (
              <span className="font-display font-bold tracking-tight text-sm text-slate-900 dark:text-white whitespace-nowrap truncate">
                {brandName}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSurface('landing')}
            title={lang === 'fr' ? 'Accueil public' : 'Public Home'}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        {/* Distinct Role Indicator & 3 Test Account Switcher */}
        <div className="px-3 pt-3 pb-1 space-y-2">
          <div
            className={`px-3 py-2 rounded-xl border text-[11px] font-medium flex items-center justify-between gap-2 ${
              isAdminRole
                ? 'border-indigo-300/60 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-200'
                : isAgencyRole
                  ? 'border-amber-300/60 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                  : 'border-teal-300/60 dark:border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200'
            }`}
          >
            <span>
              {isAdminRole
                ? lang === 'fr' ? 'Espace Admin' : 'Admin Workspace'
                : isAgencyRole
                  ? lang === 'fr' ? 'Espace Agence' : 'Agency Workspace'
                  : lang === 'fr' ? 'Espace User' : 'User Workspace'}
            </span>
            <span className="font-mono text-[10px] uppercase opacity-80">V1.0</span>
          </div>
          {effectiveTestAccountsEnabled && (!authUser || isTestSession) && (() => {
            const count = [
              effectiveTestAccounts.accounts.user,
              effectiveTestAccounts.accounts.agency,
            ].filter(Boolean).length;
            if (count === 0) return null;
            const gridCls = count === 2 ? 'grid-cols-2' : 'grid-cols-1';
            return (
              <div className={`grid ${gridCls} gap-1`}>
                {effectiveTestAccounts.accounts.user && (
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('user')}
                    className={`min-h-[30px] rounded-lg text-[10px] font-medium border transition-colors inline-flex items-center justify-center gap-1 ${
                      !isAdminRole && !isAgencyRole
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>User</span>
                    {effectiveTestAccounts.requirePasswords.user && <Lock className="w-2.5 h-2.5 opacity-75" />}
                  </button>
                )}
                {effectiveTestAccounts.accounts.agency && (
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('agency')}
                    className={`min-h-[30px] rounded-lg text-[10px] font-medium border transition-colors inline-flex items-center justify-center gap-1 ${
                      isAgencyRole
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{lang === 'fr' ? 'Agence' : 'Agency'}</span>
                    {effectiveTestAccounts.requirePasswords.agency && <Lock className="w-2.5 h-2.5 opacity-75" />}
                  </button>
                )}
              </div>
            );
          })()}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5 gseo-scroll">
          {isAdminRole ? (
            <>
              {/* 1. Admin Global Header Navigation */}
              <div className="space-y-1">
                <p className="px-3 mb-1.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {lang === 'fr' ? 'Supervision Plateforme' : 'Platform Oversight'}
                </p>
                {adminTopNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id || (item.id === 'adminHome' && view === 'admin');
                  return (
                    <button
                      key={item.id}
                      data-guide={`nav-${item.id}`}
                      onClick={() => go(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[40px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-indigo-600/15 text-indigo-800 dark:text-indigo-200'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 2. Quick Account Switcher directly in the sidebar */}
              <div className="-mx-3">
                <AdminAccountSwitcher
                  lang={lang}
                  accounts={data.managedUsers || []}
                  activeAccount={activeAdminAccount}
                  onSelectAccount={handleSelectAdminAccount}
                  onExitAccount={handleExitAdminAccount}
                  onNewAccount={handleQuickNewAdminAccount}
                />
              </div>

              {/* 3. Full User Modules scoped to the inspected account */}
              {activeAdminAccount ? (
                <div className="space-y-4 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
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
                              data-guide={`nav-${item.id}`}
                              onClick={() => go(item.id)}
                              className={`w-full flex items-center gap-3 px-3 py-2 min-h-[38px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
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
                </div>
              ) : (
                <div className="mx-1 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 text-center">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {lang === 'fr'
                      ? 'Sélectionnez un utilisateur ou une agence ci-dessus pour ouvrir son tableau de bord complet.'
                      : 'Pick a user or agency above to open their full workspace.'}
                  </p>
                </div>
              )}

              {/* 4. Pinned Bottom Platform Administration */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-0.5">
                <p className="px-3 mb-1.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {lang === 'fr' ? 'Administration Plateforme' : 'Platform Admin'}
                </p>
                {adminBottomNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      data-guide={`nav-${item.id}`}
                      onClick={() => go(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 min-h-[38px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-indigo-600/15 text-indigo-800 dark:text-indigo-200'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : isAgencyRole ? (
            <>
              {/* 1. Agency Global Header Navigation */}
              <div className="space-y-1">
                <p className="px-3 mb-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  {lang === 'fr' ? 'Pilotage Agence' : 'Agency Workspace'}
                </p>
                {agencyTopNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      data-guide={`nav-${item.id}`}
                      onClick={() => go(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[40px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 2. Quick Client Switcher directly in the sidebar */}
              <div className="-mx-3">
                <AgencyClientSwitcher
                  lang={lang}
                  clients={data.agencyClients || []}
                  activeClient={activeAgencyClient}
                  primaryColor={data.agencyProfile?.primaryColor}
                  onSelectClient={handleSelectAgencyClient}
                  onExitClient={handleExitAgencyClient}
                  onNewClient={handleQuickNewAgencyClient}
                />
              </div>

              {/* 3. Full User Modules scoped strictly to the selected client */}
              {activeAgencyClient ? (
                <div className="space-y-4 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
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
                              data-guide={`nav-${item.id}`}
                              onClick={() => go(item.id)}
                              className={`w-full flex items-center gap-3 px-3 py-2 min-h-[38px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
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
                </div>
              ) : (
                <div className="mx-1 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 text-center">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {lang === 'fr'
                      ? 'Sélectionnez un client ci-dessus pour ouvrir son tableau de bord complet.'
                      : 'Pick a client above to unlock their full dashboard.'}
                  </p>
                </div>
              )}

              {/* 4. Pinned Bottom Agency Management */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-0.5">
                <p className="px-3 mb-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  {lang === 'fr' ? 'Gestion de l’Agence' : 'Agency Management'}
                </p>
                {agencyBottomNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      data-guide={`nav-${item.id}`}
                      onClick={() => go(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 min-h-[38px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            navGroups.map((group) => (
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
                        data-guide={`nav-${item.id}`}
                        onClick={() => go(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[40px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                          active
                            ? item.id === 'admin'
                              ? 'bg-indigo-600/12 text-indigo-700 dark:text-indigo-300'
                              : 'bg-teal-600/12 text-teal-700 dark:text-teal-300'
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
            ))
          )}
        </nav>

        <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setAuthOpen(true)}
              className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F1623] hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-left transition-colors"
            >
              <User className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                {authUser ? authUser.email : lang === 'fr' ? 'Connexion' : 'Sign In'}
              </span>
            </button>
            {authUser && (
              <button
                type="button"
                onClick={handleLogout}
                title={lang === 'fr' ? 'Se déconnecter' : 'Sign out'}
                aria-label={lang === 'fr' ? 'Se déconnecter' : 'Sign out'}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-rose-200 dark:border-rose-900/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center shrink-0 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
          <PWAInstallButton lang={lang} />
          {isAdminRole && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>{lang === 'fr' ? 'Espace de données' : 'Data storage'}</span>
                <span className="font-mono tabular-nums">{data.infrastructure.supabase.estimatedDiskMb} / 500 Mo</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-500 rounded-full"
                  style={{ width: `${Math.max(2, Math.min(100, data.infrastructure.supabase.diskUsagePct))}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? lt.lightTheme : lt.darkTheme}</span>
            </button>
            <LocaleSwitcher compact className="flex-1 min-h-[38px]" />
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 rtl:lg:pl-0 rtl:lg:pr-64">
        <header className="sticky top-0 z-30 h-14 lg:h-20 pt-safe px-3 sm:px-4 lg:px-8 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#090D16]/95 backdrop-blur-md flex items-center justify-between gap-2 lg:gap-4 shrink-0">
          <div className="flex items-center gap-2 lg:gap-3 min-w-0 flex-1">
            {showLogo && (
              <BrandLogo
                key={`mob-${versionedLogo}`}
                src={versionedLogo}
                alt={brandName}
                className="h-8 sm:h-10 w-auto max-w-[108px] sm:max-w-[128px] rounded-md object-contain lg:hidden shrink-0"
              />
            )}
            <div className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-3">
              <span className="block font-display font-semibold text-[13.5px] sm:text-[15px] lg:text-base text-slate-900 dark:text-white truncate leading-tight">
                {view === 'admin'
                  ? t.nav.adminHome
                  : ADMIN_GLOBAL_VIEWS.includes(view)
                    ? t.nav[view]
                    : AGENCY_GLOBAL_VIEWS.includes(view)
                      ? t.nav[view]
                      : (lt.nav[view as keyof typeof lt.nav] || t.nav[view])}
              </span>
              {!isAdminGlobalView && !isAgencyGlobalView && activeSite && (
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(true)}
                  className="lg:hidden inline-flex items-center gap-0.5 max-w-full text-[10.5px] font-medium text-teal-700 dark:text-teal-400 truncate leading-tight mt-0.5 text-left"
                >
                  <span className="truncate">{activeSite.siteName}</span>
                  <span aria-hidden="true" className="text-[9px] shrink-0">▾</span>
                </button>
              )}
              {isAdminGlobalView ? (
                <>
                  <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
                  <span className="hidden md:inline text-sm font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                    {lt.globalPlatform}
                  </span>
                </>
              ) : isAgencyGlobalView ? (
                <>
                  <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
                  <span className="hidden md:inline text-sm font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    {data.agencyProfile?.agencyName || (lang === 'fr' ? 'Portefeuille Agence' : 'Agency Portfolio')}
                  </span>
                </>
              ) : (
                <>
                  <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
                  <select
                    aria-label="Site actif"
                    value={activeSite?.id || ''}
                    onChange={(e) => handleSelectSite(e.target.value)}
                    className="hidden md:block max-w-[230px] bg-transparent text-sm text-slate-600 dark:text-slate-300 focus:outline-none truncate cursor-pointer"
                  >
                    {scopedSites.map((s) => (
                      <option key={s.id} value={s.id} className="bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white">
                        {s.siteName}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 lg:gap-2 shrink-0">
            <ExplorerButton onClick={() => openExplorerModal()} />
            <button
              onClick={() => setCmdOpen(true)}
              aria-label={t.common.searchCommand}
              className="inline-flex items-center justify-center gap-2 min-h-[38px] min-w-[38px] lg:min-h-[40px] lg:px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F1623] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs transition-colors"
            >
              <Search className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
              <span className="hidden lg:inline">{lang === 'fr' ? 'Accès rapide' : 'Quick jump'}</span>
              <kbd className="hidden lg:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                ⌘⇧K
              </kbd>
            </button>
            <NotificationBellButton compact />
            {!isAdminGlobalView && !isAgencyGlobalView && activeSite && (
              <button
                onClick={() => handleRunAudit('express')}
                disabled={!activeSite || auditing}
                className="hidden lg:inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${auditing ? 'animate-spin' : ''}`} />
                <span>{auditing ? t.auditing : t.runAudit}</span>
              </button>
            )}
          </div>
        </header>

        {liveSettings?.announcementEnabled && liveSettings.announcementText && (
          <div className="bg-teal-600 text-white px-3 sm:px-4 lg:px-8 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium text-center">
            {liveSettings.announcementText}
          </div>
        )}

        <div className="px-3 sm:px-4 lg:px-8 pt-2 lg:pt-4 max-w-7xl w-full mx-auto flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-x-1.5 whitespace-nowrap shrink-0">
            <span className="hidden sm:inline">{data.infrastructure.storageMode === 'supabase_live' ? t.liveNotice : t.localNotice}</span>
            <span className="hidden sm:inline">·</span>
            <button
              type="button"
              onClick={() => handleOpenFeexPay({ kind: 'credits_pack', creditsAmount: 1500 })}
              className="inline-flex items-center gap-1.5 font-medium text-teal-700 dark:text-teal-400 hover:underline min-h-[30px]"
              title={lang === 'fr' ? 'Recharger via FeexPay (Mobile Money / Carte)' : 'Top up via FeexPay (Mobile Money / Card)'}
            >
              <span className="tabular-nums font-mono text-[11px] font-semibold">
                {data.actorCreditsBalance ?? data.organization.creditsBalance} {t.common.credits.toLowerCase()}
              </span>
              <span className="text-[10.5px] font-semibold">
                {lang === 'fr' ? '· + Recharger' : '· + Top up'}
              </span>
            </button>
          </p>
          <div className="flex items-center gap-3 text-[11px] whitespace-nowrap shrink-0">
            <button
              type="button"
              onClick={() => setSurface('wordpress')}
              className="text-teal-700 dark:text-teal-400 hover:underline min-h-[30px] text-[10.5px] sm:text-[11px] font-medium"
            >
              <span className="sm:hidden">Plugin WP</span>
              <span className="hidden sm:inline">{lang === 'fr' ? 'Plugin WordPress V1.0.0' : 'WordPress Plugin V1.0.0'}</span>
            </button>
            <div className="hidden sm:flex items-center gap-3">
              {(['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[])
                .filter((slug) => isAdminRole || livePages.find((p) => p.slug === slug)?.published !== false)
                .map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => handleOpenPublicPage(slug)}
                    className="text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    {slug === 'about'
                      ? lang === 'fr' ? 'À propos' : 'About'
                      : slug === 'privacy'
                        ? lang === 'fr' ? 'Confidentialité' : 'Privacy'
                        : slug === 'legal'
                          ? lang === 'fr' ? 'Mentions légales' : 'Legal'
                          : lang === 'fr' ? 'CGU' : 'Terms'}
                  </button>
                ))}
            </div>
          </div>
        </div>

        <main className="flex-1 px-3 sm:px-4 lg:px-8 py-3 sm:py-4 pb-24 lg:pb-12 max-w-7xl w-full mx-auto">
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-24 text-sm text-slate-500 dark:text-slate-400">
                {lang === 'fr' ? 'Chargement du module…' : 'Loading module…'}
              </div>
            }
          >
          {/* Persistent Admin Context Banner when Admin inspects a specific account */}
          {isAdminRole && activeAdminAccount && !isAdminGlobalView && (
            <AdminContextBanner
              lang={lang}
              account={activeAdminAccount}
              accountSites={scopedSites}
              activeSiteId={activeSite?.id}
              onSelectSite={handleSelectSite}
              onOpenUsersManager={() => {
                setSelectedAdminAccountId(null);
                setView('adminUsers');
              }}
              onExitToAdmin={handleExitAdminAccount}
            />
          )}

          {/* Persistent Client Context Banner when an Agency inspects a client's full dashboard */}
          {isAgencyRole && activeAgencyClient && !isAgencyGlobalView && (
            <AgencyContextBanner
              lang={lang}
              client={activeAgencyClient}
              clientSites={scopedSites}
              activeSiteId={activeSite?.id}
              portalUrl={agencyPortalUrl}
              primaryColor={data.agencyProfile?.primaryColor}
              onSelectSite={handleSelectSite}
              onOpenClients={() => {
                setSelectedAgencyClientId(null);
                setView('agencyClients');
              }}
              onExitToAgency={handleExitAgencyClient}
            />
          )}

          {/* Dedicated Admin Views */}
          {isAdminRole && (view === 'adminHome' || view === 'admin') && (
            <AdminHomeView
              lang={lang}
              identity={liveIdentity}
              users={data.managedUsers || []}
              sites={data.sites}
              paymentTransactions={data.paymentTransactions || []}
              publicPages={livePages}
              onOpenAccount={handleSelectAdminAccount}
              onNavigateSection={(section) => go(section)}
              onQuickNewAccount={handleQuickNewAdminAccount}
            />
          )}

          {isAdminRole && view === 'adminSmartLinks' && (
            <AdminSmartLinksPanel
              lang={lang}
              onNotify={(msg, isError) => notifyLegacy(msg, isError, { category: 'system' })}
            />
          )}

          {isAdminRole &&
            (view === 'adminUsers' ||
              view === 'adminSites' ||
              view === 'adminBilling' ||
              view === 'adminIdentity' ||
              view === 'adminPages' ||
              view === 'adminExtensions' ||
              view === 'adminSettings' ||
              view === 'adminSupabase' ||
              view === 'adminServers' ||
              view === 'adminSecurity') && (
              <AdminControlCenter
                lang={lang}
                sites={data.sites}
                activeSite={activeSite}
                organization={data.organization}
                infra={data.infrastructure}
                plans={data.plans}
                creditPacks={data.creditPacks}
                paidServices={data.paidServices}
                pricingMatrix={data.pricingMatrix}
                planFeatureCatalog={data.planFeatureCatalog}
                featureFlags={data.featureFlags}
                creditTransactions={data.creditTransactions}
                paymentTransactions={data.paymentTransactions || []}
                adminAuditLogs={data.adminAuditLogs}
                adaptersStatus={data.adaptersStatus}
                managedUsers={data.managedUsers || []}
                siteIdentity={liveIdentity}
                generalSettings={liveSettings}
                publicPages={livePages}
                controlledTab={
                  view === 'adminUsers'
                    ? 'users'
                    : view === 'adminSites'
                      ? 'sites'
                      : view === 'adminBilling'
                        ? 'billing'
                        : view === 'adminIdentity'
                          ? 'identity'
                          : view === 'adminPages'
                            ? 'pages'
                            : view === 'adminExtensions'
                              ? 'extensions'
                              : view === 'adminSupabase'
                                ? 'supabase'
                                : view === 'adminServers'
                                  ? 'servers'
                                  : view === 'adminSecurity'
                                    ? 'security'
                                    : 'settings'
                }
                autoOpenNewUserToken={adminNewAccountToken}
                onOpenAccountCockpit={handleSelectAdminAccount}
                onInspectSite={handleAdminInspectSite}
                onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
                onIdentityUpdated={(identity) => {
                  setData((prev) => (prev ? { ...prev, siteIdentity: identity } : prev));
                  setPublicConfig((prev) =>
                    prev
                      ? { ...prev, identity }
                      : liveSettings
                        ? { ok: true, identity, settings: liveSettings, pages: livePages }
                        : null
                  );
                }}
                onSettingsUpdated={(settings) => {
                  setData((prev) => (prev ? { ...prev, generalSettings: settings } : prev));
                  setPublicConfig((prev) => (prev ? { ...prev, settings } : prev));
                }}
                onPagesUpdated={(pages) => {
                  setData((prev) => (prev ? { ...prev, publicPages: pages } : prev));
                  setPublicConfig((prev) => (prev ? { ...prev, pages } : prev));
                }}
                onOpenPublicPage={handleOpenPublicPage}
                onOpenWordPressPage={() => setSurface('wordpress')}
                onOpenExtensionPage={() => setSurface('extension')}
                onArchiveSite={handleArchiveSite}
                currentActorEmail={authUser?.email || data.actor?.email}
                onTestAccountsUpdated={(availability) => {
                  if (availability) {
                    applyTestAccountsUpdate(availability);
                    const usingAdminTest =
                      (authUser?.email || data.actor?.email || '').toLowerCase() === 'admin@genuis-seo.test';
                    if (usingAdminTest && !availability.accounts.admin) {
                      setInMemoryAccessToken(null);
                      setInMemoryAdminVaultToken(null);
                      clearBootstrapCache();
                      setAuthUser(null);
                      setData(null);
                      setAuthInitialMode('login');
                      setSurface('auth');
                    }
                  }
                }}
              />
            )}

          {isAdminRole && view === 'adminWarRoom' && (
            <AdminWarRoomView
              lang={lang}
              onNotify={(msg, tone) => notify(msg, { tone: tone || undefined, category: 'seo' })}
              onNavigateConfig={(tab) => {
                setAdminConfigTab(tab || 'seo');
                go('adminConfig');
              }}
            />
          )}

          {isAdminRole && view === 'adminConfig' && (
            <AdminConfigurationView
              lang={lang}
              initialTab={adminConfigTab}
              onNotify={(msg, tone) => notify(msg, { tone: tone || undefined, category: 'admin' })}
              onOpenIdentity={() => go('adminIdentity')}
              onOpenPages={() => go('adminPages')}
              onOpenSettings={() => go('adminSettings')}
              onOpenWarRoom={() => go('adminWarRoom')}
              onConfigUpdated={() => {
                api
                  .getPublicSiteConfig()
                  .then((cfg) => setPublicConfig(cfg))
                  .catch(() => {});
              }}
            />
          )}

          {view === 'profile' && (
            <ProfileView lang={lang} onNotify={(msg, isError) => notifyLegacy(msg, isError, { category: 'account' })} />
          )}

          {/* Dedicated Agency Views */}
          {isAgencyRole && view === 'agencyHome' && (
            <AgencyHomeView
              lang={lang}
              profile={data.agencyProfile}
              clients={data.agencyClients || []}
              sites={data.sites}
              quotes={data.agencyQuotes || []}
              invoices={data.agencyInvoices || []}
              team={data.agencyTeam || []}
              portalTokens={data.agencyPortalTokens}
              appUrl={data.appUrl}
              onOpenClient={handleSelectAgencyClient}
              onNavigateSection={(section) => go(section)}
              onQuickNewClient={handleQuickNewAgencyClient}
              onQuickNewQuote={handleQuickNewAgencyQuote}
            />
          )}

          {isAgencyRole &&
            (view === 'agencyClients' ||
              view === 'agencyBilling' ||
              view === 'agencyTeam' ||
              view === 'agencyBranding') &&
            data.agencyProfile && (
              <AgencyStudioPanel
                lang={lang}
                profile={data.agencyProfile}
                clients={data.agencyClients || []}
                quotes={data.agencyQuotes || []}
                invoices={data.agencyInvoices || []}
                team={data.agencyTeam || []}
                payouts={data.agencyPayouts || []}
                sites={data.sites}
                keywords={data.agencyKeywords || data.keywords}
                audits={data.agencyAudits || data.audits}
                rollups={data.rollups}
                portalTokens={data.agencyPortalTokens}
                isAdmin={isAdminRole}
                controlledTab={
                  view === 'agencyClients'
                    ? 'clients'
                    : view === 'agencyBilling'
                      ? 'billing'
                      : view === 'agencyTeam'
                        ? 'team'
                        : 'branding'
                }
                autoOpenNewClientToken={agencyNewClientToken}
                autoOpenNewQuoteToken={agencyNewQuoteToken}
                onOpenClientCockpit={handleSelectAgencyClient}
                onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
                onNotify={(msg, isError) => notifyLegacy(msg, isError, { category: 'agency' })}
              />
            )}

          {isAgencyRole && view === 'agencyProfile' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 px-5 py-3.5">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {lang === 'fr'
                    ? 'Profil personnel Agence · Pour le logo et le domaine marque blanche, ouvrez « Marque blanche ».'
                    : 'Agency personal profile · For white-label logo and domain, open "White-label".'}
                </p>
                <button
                  type="button"
                  onClick={() => go('agencyBranding')}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {lang === 'fr' ? 'Ouvrir Marque blanche' : 'Open White-label'}
                </button>
              </div>
              <ProfileView lang={lang} onNotify={(msg, isError) => notifyLegacy(msg, isError, { category: 'account' })} />
            </div>
          )}

          {/* Empty State if Admin inspects an account with 0 assigned sites yet */}
          {isAdminRole && activeAdminAccount && !isAdminGlobalView && view !== 'pricing' && scopedSites.length === 0 ? (
            <AdminNoSiteState
              lang={lang}
              account={activeAdminAccount}
              onCreateSiteForAccount={async (payload) => {
                await handleCreateSite(payload);
              }}
              onOpenUsersManager={() => {
                setSelectedAdminAccountId(null);
                setView('adminUsers');
              }}
              onExitToAdmin={handleExitAdminAccount}
            />
          ) : isAgencyRole && activeAgencyClient && !isAgencyGlobalView && view !== 'pricing' && scopedSites.length === 0 ? (
            <AgencyNoSiteState
              lang={lang}
              client={activeAgencyClient}
              onCreateSiteForClient={async (payload) => {
                await handleCreateSite(payload);
              }}
              onOpenClientsManager={() => {
                setSelectedAgencyClientId(null);
                setView('agencyClients');
              }}
              onExitToAgency={handleExitAgencyClient}
            />
          ) : (() => {
            const VIEW_FEATURE_MAP: Partial<Record<ViewId, string>> = {
              analytics: 'analytics_cookieless',
              searchControl: 'search_control_multi',
              comparator: 'audience_comparator',
              siteToolkit: 'web_kit_auto',
              surveillance: 'competitive_watch',
            };
            const requiredFeatureKey = VIEW_FEATURE_MAP[view];
            const viewEntitlement =
              !isAdminRole && requiredFeatureKey && data.entitlements?.length
                ? data.entitlements.find((e) => e.key === requiredFeatureKey)
                : undefined;
            if (viewEntitlement && !viewEntitlement.allowed && viewEntitlement.reason !== 'credits_unlock') {
              const catalogItem = data.planFeatureCatalog?.find(
                (f) => f.id === viewEntitlement.id || f.key === viewEntitlement.key
              );
              const featTitle = catalogItem
                ? lang === 'fr'
                  ? catalogItem.labelFr
                  : catalogItem.labelEn || catalogItem.labelFr
                : viewEntitlement.key;
              return (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-[#0F1623] p-6 sm:p-8 max-w-2xl mx-auto my-6 text-center space-y-4">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 mx-auto">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">{featTitle}</h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {viewEntitlement.globallyPaused
                      ? lang === 'fr'
                        ? 'Cette fonctionnalité est temporairement suspendue par l’administrateur pour maintenance.'
                        : 'This feature is temporarily paused by the administrator for maintenance.'
                      : lang === 'fr'
                        ? 'Cette fonctionnalité n’est pas incluse dans votre forfait actuel. Passez à un forfait supérieur ou activez-la à la carte.'
                        : 'This feature is not included in your current plan. Upgrade your plan or activate it as an add-on.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    {!viewEntitlement.globallyPaused &&
                      viewEntitlement.addonPriceUsd &&
                      viewEntitlement.addonPriceUsd > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenFeexPay({
                              kind: 'addon_purchase',
                              addonFeatureId: viewEntitlement.id,
                            })
                          }
                          className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
                        >
                          {lang === 'fr' ? 'Activer l’option à la carte' : 'Activate add-on option'}
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => go('pricing')}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      {lang === 'fr' ? 'Voir les forfaits & options' : 'View plans & options'}
                    </button>
                  </div>
                </div>
              );
            }
            return (
            <>
          {view === 'overview' && (
            <OverviewView
              lang={lang}
              isAdmin={isAdminRole}
              sites={scopedSites}
              activeSite={activeSite}
              rollups={data.rollups}
              eventsBuffer={data.eventsBuffer}
              botHits={data.botHits || []}
              latestAudit={data.audits[0]}
              infra={data.infrastructure}
              competitorsCount={(data.competitors || []).length}
              opportunitiesCount={(data.semanticOpportunities || []).filter((o) => o.status === 'detected').length}
              auditing={auditing}
              onSelectSite={handleSelectSite}
              onRunAudit={handleRunAudit}
              onNavigate={go}
              onCreateSite={handleCreateSite}
              onArchiveSite={handleArchiveSite}
              onOpenScriptModal={() => activeSite && setActivationSite(activeSite)}
              onOpenWhatsAds={openWhatsAdsModal}
              onOpenGeniis={(opts) => void openGeniisModal(opts)}
              onOpenExplorer={() => openExplorerModal()}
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
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
              onOpenScriptModal={() => activeSite && setActivationSite(activeSite)}
              onOpenWhatsAds={openWhatsAdsModal}
              onOpenGeniis={(opts) => void openGeniisModal(opts)}
            />
          )}
          {view === 'explorer' && (
            <ExplorerProfilesView
              lang={lang}
              sites={scopedSites}
              activeSite={activeSite}
              isAdmin={isAdminRole}
              initialExplorerId={explorerManageId}
              onConsumeInitialExplorerId={() => setExplorerManageId(null)}
              onOpenExplorer={(id) => openExplorerModal(id)}
              onOpenWhatsAds={openWhatsAdsModal}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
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
              eventsBuffer={data.eventsBuffer}
              incidents={data.recoveryIncidents}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
              onOpenScriptModal={() => activeSite && setActivationSite(activeSite)}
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
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
            />
          )}
          {view === 'siteToolkit' && (
            <SiteToolkitView
              lang={lang}
              site={activeSite}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
            />
          )}
          {view === 'competitors' && (
            <CompetitorsView
              lang={lang}
              site={activeSite}
              organization={data.organization}
              plans={data.plans}
              competitors={data.competitors || []}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
              onOpenSurveillance={() => go('surveillance')}
            />
          )}
          {view === 'surveillance' && (
            <SurveillanceView
              lang={lang}
              isAdmin={isAdminRole}
              site={activeSite}
              organization={data.organization}
              plans={data.plans}
              featureFlags={data.featureFlags}
              opportunities={data.semanticOpportunities || []}
              socialChannels={data.socialChannels || []}
              socialComments={data.socialComments || []}
              seoDiffGuards={data.seoDiffGuards || []}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
              onOpenAdmin={() => go('admin')}
            />
          )}
          {view === 'smartLinks' && (
            <SmartLinksView
              lang={lang}
              site={activeSite}
              onOpenWhatsAds={openWhatsAdsModal}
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
              scheduledAudits={data.scheduledAudits || []}
              auditing={auditing}
              isAdmin={isAdminRole}
              onRunAudit={handleRunAudit}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
              onOpenFeexPay={handleOpenFeexPay}
              onOpenWhatsAds={openWhatsAdsModal}
              onOpenGeniis={(opts) => void openGeniisModal(opts)}
            />
          )}
          {view === 'keywords' && (
            <SearchKeywordsView
              lang={lang}
              site={activeSite}
              keywords={data.keywords}
              serpObservations={data.serpObservations}
              competitors={data.competitors || []}
              seoDiffGuards={data.seoDiffGuards || []}
              socialComments={data.socialComments || []}
              organization={data.organization}
              plans={data.plans}
              featureFlags={data.featureFlags}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
              onOpenWhatsAds={openWhatsAdsModal}
              onOpenGeniis={(opts) => void openGeniisModal(opts)}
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
              creditsBalance={data.actorCreditsBalance ?? data.organization.creditsBalance}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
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
              creditsBalance={data.actorCreditsBalance ?? data.organization.creditsBalance}
              geminiConfigured={data.infrastructure.gemini.configured}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
              onOpenGeniis={(opts) => void openGeniisModal(opts)}
            />
          )}
          {view === 'specialty' && (
            <SpecialtyAgencyView
              lang={lang}
              site={activeSite}
              sites={scopedSites}
              agencyClients={data.agencyClients}
              agencyProfile={data.agencyProfile}
              agencyQuotes={data.agencyQuotes || []}
              agencyInvoices={data.agencyInvoices || []}
              agencyTeam={data.agencyTeam || []}
              agencyPayouts={data.agencyPayouts || []}
              isAdmin={data.actor?.role === 'admin' || data.actor?.role === 'owner'}
              isAgency={isAgencyRole}
              spotifyConfigured={data.infrastructure.bridges.spotifyConfigured}
              socialChannels={data.socialChannels || []}
              socialComments={data.socialComments || []}
              assets={data.b2Assets}
              keywords={data.keywords}
              rollups={data.rollups}
              audits={data.audits}
              agencyKeywords={data.agencyKeywords}
              agencyAudits={data.agencyAudits}
              agencyPortalTokens={data.agencyPortalTokens}
              organization={data.organization}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
            />
          )}
          {view === 'integrations' && (
            <IntegrationsView
              lang={lang}
              site={activeSite}
              sites={scopedSites}
              actorRole={data.actor?.role}
              latestIssueId={data.audits[0]?.issues[0]?.id}
              outbox={data.outbox}
              dlq={data.dlq}
              auditLogs={data.auditLogs}
              geniisExposedTools={data.geniisExposedTools}
              whatsadsOAuthSpecs={data.whatsadsOAuthSpecs}
              infra={data.infrastructure}
              appUrl={data.appUrl}
              onRefresh={() => loadBootstrap(activeSiteId, { silent: true })}
              onOpenWhatsAds={openWhatsAdsModal}
              onOpenGeniis={(opts) => void openGeniisModal(opts)}
            />
          )}
          {view === 'pricing' && (
            <PricingView
              lang={lang}
              plans={data.plans || []}
              featureCatalog={data.planFeatureCatalog}
              entitlements={data.entitlements}
              featureFlags={data.featureFlags}
              creditPacks={data.creditPacks}
              paidServices={data.paidServices}
              organization={data.organization}
              creditsBalance={data.actorCreditsBalance ?? data.organization.creditsBalance}
              selectedPlanCode={selectedPricingPlan}
              selectedBillingCycle={selectedPricingCycle}
              onSelectPlanChange={(planCode, cycle) => {
                setSelectedPricingPlan(planCode);
                setSelectedPricingCycle(cycle);
                try {
                  window.sessionStorage.setItem('gseo_pending_plan', planCode);
                  window.sessionStorage.setItem('gseo_pending_cycle', cycle);
                } catch {
                  // ignore storage errors
                }
              }}
              onOpenFeexPay={handleOpenFeexPay}
            />
          )}
            </>
            );
          })()}
          </Suspense>
        </main>
      </div>

      {/* Native App Fixed Mobile Bottom Tab Bar with Primary Center Action */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B101B]/95 backdrop-blur-lg pb-safe shadow-[0_-4px_24px_rgba(15,23,42,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.4)]"
      >
        {isAdminRole && !activeAdminAccount ? (
          <div className="grid grid-cols-5 h-[58px] items-center">
            {[
              { id: 'adminHome' as const, label: 'Admin', icon: ShieldCheck },
              { id: 'adminUsers' as const, label: lang === 'fr' ? 'Comptes' : 'Accounts', icon: Users },
              { id: 'adminBilling' as const, label: lang === 'fr' ? 'Factures' : 'Billing', icon: CreditCard },
              { id: 'adminIdentity' as const, label: lang === 'fr' ? 'Identité' : 'Brand', icon: Palette },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = view === tab.id && !moreSheetOpen;
              return (
                <button
                  key={tab.id}
                  onClick={() => go(tab.id)}
                  className={`relative flex flex-col items-center justify-center min-h-[46px] px-0.5 transition-colors ${
                    active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {active && <span className="absolute top-0 w-6 h-[2.5px] rounded-full bg-indigo-600 dark:bg-indigo-400" />}
                  <Icon className="w-[19px] h-[19px] shrink-0" />
                  <span className="text-[9.5px] font-medium mt-1 tracking-tight truncate max-w-full">{tab.label}</span>
                </button>
              );
            })}
            <button
              onClick={() => setMoreSheetOpen(true)}
              className={`relative flex flex-col items-center justify-center min-h-[46px] px-0.5 transition-colors ${
                moreSheetOpen ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Layers className="w-[19px] h-[19px] shrink-0" />
              <span className="text-[9.5px] font-medium mt-1 tracking-tight truncate max-w-full">{t.mobileNav.more}</span>
            </button>
          </div>
        ) : isAgencyRole && !activeAgencyClient ? (
          <div className="grid grid-cols-5 h-[58px] items-center">
            {[
              { id: 'agencyHome' as const, label: lang === 'fr' ? 'Agence' : 'Agency', icon: Building2 },
              { id: 'agencyClients' as const, label: lang === 'fr' ? 'Clients' : 'Clients', icon: Users },
              { id: 'agencyBilling' as const, label: lang === 'fr' ? 'Factures' : 'Billing', icon: FileText },
              { id: 'agencyBranding' as const, label: lang === 'fr' ? 'Marque' : 'Brand', icon: Palette },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = view === tab.id && !moreSheetOpen;
              return (
                <button
                  key={tab.id}
                  onClick={() => go(tab.id)}
                  className={`relative flex flex-col items-center justify-center min-h-[46px] px-0.5 transition-colors ${
                    active ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {active && <span className="absolute top-0 w-6 h-[2.5px] rounded-full bg-amber-600 dark:bg-amber-400" />}
                  <Icon className="w-[19px] h-[19px] shrink-0" />
                  <span className="text-[9.5px] font-medium mt-1 tracking-tight truncate max-w-full">{tab.label}</span>
                </button>
              );
            })}
            <button
              onClick={() => setMoreSheetOpen(true)}
              className={`relative flex flex-col items-center justify-center min-h-[46px] px-0.5 transition-colors ${
                moreSheetOpen ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Layers className="w-[19px] h-[19px] shrink-0" />
              <span className="text-[9.5px] font-medium mt-1 tracking-tight truncate max-w-full">{t.mobileNav.more}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-5 h-[58px] items-center">
            {[
              { id: 'overview' as const, label: t.mobileNav.overview, icon: LayoutDashboard },
              { id: 'analytics' as const, label: t.mobileNav.analytics, icon: BarChart3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = view === tab.id && !moreSheetOpen;
              return (
                <button
                  key={tab.id}
                  onClick={() => go(tab.id)}
                  className={`relative flex flex-col items-center justify-center min-h-[46px] px-0.5 transition-colors ${
                    active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {active && <span className="absolute top-0 w-6 h-[2.5px] rounded-full bg-teal-600 dark:bg-teal-400" />}
                  <Icon className="w-[19px] h-[19px] shrink-0" />
                  <span className="text-[9.5px] font-medium mt-1 tracking-tight truncate max-w-full">{tab.label}</span>
                </button>
              );
            })}

            <div className="flex flex-col items-center justify-center">
              <button
                type="button"
                onClick={() => (activeSite ? handleRunAudit('express') : go('audit'))}
                disabled={auditing}
                aria-label={auditing ? t.auditing : t.runAudit}
                className="-mt-4 w-11 h-11 rounded-2xl bg-teal-600 hover:bg-teal-700 active:scale-95 text-white shadow-lg shadow-teal-600/30 flex items-center justify-center transition-transform disabled:opacity-60 ring-[3px] ring-white dark:ring-[#0B101B]"
              >
                <RefreshCw className={`w-[19px] h-[19px] ${auditing ? 'animate-spin' : ''}`} />
              </button>
              <span className="text-[9.5px] font-semibold text-teal-700 dark:text-teal-400 mt-0.5 tracking-tight">
                {auditing ? '…' : 'Audit'}
              </span>
            </div>

            <button
              onClick={() => go('searchControl')}
              className={`relative flex flex-col items-center justify-center min-h-[46px] px-0.5 transition-colors ${
                view === 'searchControl' && !moreSheetOpen
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {view === 'searchControl' && !moreSheetOpen && (
                <span className="absolute top-0 w-6 h-[2.5px] rounded-full bg-teal-600 dark:bg-teal-400" />
              )}
              <Compass className="w-[19px] h-[19px] shrink-0" />
              <span className="text-[9.5px] font-medium mt-1 tracking-tight truncate max-w-full">{t.mobileNav.searchControl}</span>
            </button>

            <button
              onClick={() => setMoreSheetOpen(true)}
              className={`relative flex flex-col items-center justify-center min-h-[46px] px-0.5 transition-colors ${
                moreSheetOpen ||
                ['innovations', 'comparator', 'competitors', 'surveillance', 'smartLinks', 'audit', 'keywords', 'siteToolkit', 'media', 'intelligence', 'specialty', 'integrations', 'explorer', 'admin', 'agencyTeam'].includes(view)
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Layers className="w-[19px] h-[19px] shrink-0" />
              <span className="text-[9.5px] font-medium mt-1 tracking-tight truncate max-w-full">{t.mobileNav.more}</span>
            </button>
          </div>
        )}
      </nav>

      {/* Mobile Native Home-Screen App Launcher Bottom Sheet */}
      {moreSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-[2px]">
          <div className="flex-1" onClick={() => setMoreSheetOpen(false)} />
          <div className="gseo-sheet-in rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 pt-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] max-h-[88dvh] overflow-y-auto gseo-scroll space-y-4">
            <div className="w-9 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-[15px] text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Menu & Modules' : 'Menu & Modules'}
              </span>
              <button
                onClick={() => setMoreSheetOpen(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Fermer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {isAdminRole ? (
              <div className="space-y-2">
                <AdminAccountSwitcher
                  lang={lang}
                  accounts={data.managedUsers || []}
                  activeAccount={activeAdminAccount}
                  onSelectAccount={handleSelectAdminAccount}
                  onExitAccount={handleExitAdminAccount}
                  onNewAccount={() => {
                    setMoreSheetOpen(false);
                    handleQuickNewAdminAccount();
                  }}
                />
              </div>
            ) : isAgencyRole ? (
              <div className="space-y-2">
                <AgencyClientSwitcher
                  lang={lang}
                  clients={data.agencyClients || []}
                  activeClient={activeAgencyClient}
                  primaryColor={data.agencyProfile?.primaryColor}
                  onSelectClient={handleSelectAgencyClient}
                  onExitClient={handleExitAgencyClient}
                  onNewClient={() => {
                    setMoreSheetOpen(false);
                    handleQuickNewAgencyClient();
                  }}
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'fr' ? 'Site actif' : 'Active site'}
                </label>
                <div className="relative flex items-center justify-between gap-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span className="text-[12.5px] font-medium text-slate-900 dark:text-white truncate">
                      {activeSite?.siteName || (lang === 'fr' ? 'Sélectionner un site' : 'Select a site')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeSite && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {activeSite.seoScore}/100
                      </span>
                    )}
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <select
                    aria-label={lang === 'fr' ? 'Site actif' : 'Active site'}
                    value={activeSite?.id || ''}
                    onChange={(e) => handleSelectSite(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  >
                    {scopedSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.siteName} ({s.seoScore}/100)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <button
              onClick={() => {
                setMoreSheetOpen(false);
                setCmdOpen(true);
              }}
              className="w-full flex items-center gap-2.5 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[12.5px] text-slate-500 dark:text-slate-400"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.common.searchCommand}</span>
            </button>

            <div className="space-y-3">
              {isAdminRole && (
                <div className="grid grid-cols-3 gap-2">
                  {[...adminTopNavItems, ...adminBottomNavItems].map((item) => {
                    const Icon = item.icon;
                    const isActive = view === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => go(item.id)}
                        className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl border text-center min-h-[76px] transition-all active:scale-95 ${
                          isActive
                            ? 'border-indigo-500/60 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isActive ? 'bg-indigo-600 text-white' : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-[10.5px] font-medium leading-tight line-clamp-2">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {isAgencyRole && (
                <div className="grid grid-cols-3 gap-2">
                  {[...agencyTopNavItems, ...agencyBottomNavItems].map((item) => {
                    const Icon = item.icon;
                    const isActive = view === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => go(item.id)}
                        className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl border text-center min-h-[76px] transition-all active:scale-95 ${
                          isActive
                            ? 'border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                            : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isActive ? 'bg-amber-600 text-white' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-[10.5px] font-medium leading-tight line-clamp-2">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {(!isAgencyRole || activeAgencyClient) && (!isAdminRole || activeAdminAccount) && (
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'overview' as const, label: t.nav.overview, icon: LayoutDashboard },
                    { id: 'analytics' as const, label: t.nav.analytics, icon: BarChart3 },
                    { id: 'searchControl' as const, label: t.nav.searchControl, icon: Compass },
                    { id: 'innovations' as const, label: t.nav.innovations, icon: Sparkles },
                    { id: 'audit' as const, label: t.nav.audit, icon: ShieldCheck },
                    { id: 'keywords' as const, label: t.nav.keywords, icon: Search },
                    { id: 'comparator' as const, label: t.nav.comparator, icon: GitCompare },
                    { id: 'competitors' as const, label: t.nav.competitors, icon: Swords },
                    { id: 'surveillance' as const, label: t.nav.surveillance, icon: Radar },
                    { id: 'smartLinks' as const, label: t.nav.smartLinks, icon: Share2 },
                    { id: 'siteToolkit' as const, label: t.nav.siteToolkit, icon: Wand2 },
                    { id: 'media' as const, label: t.nav.media, icon: HardDrive },
                    { id: 'intelligence' as const, label: t.nav.intelligence, icon: Bot },
                    { id: 'specialty' as const, label: t.nav.specialty, icon: Store },
                    { id: 'integrations' as const, label: t.nav.integrations, icon: Link2 },
                    { id: 'explorer' as const, label: t.nav.explorer, icon: Compass },
                    { id: 'pricing' as const, label: t.nav.pricing, icon: CreditCard },
                  ] as const).filter((item) => canViewModule(item.id)).map((item) => {
                    const Icon = item.icon;
                    const isActive = view === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => go(item.id)}
                        className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl border text-center min-h-[76px] transition-all active:scale-95 ${
                          isActive
                            ? 'border-teal-500/60 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                            : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isActive ? 'bg-teal-600 text-white' : 'bg-teal-500/10 text-teal-600 dark:text-teal-400'}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-[10.5px] font-medium leading-tight line-clamp-2">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Horizontal 2-Button Quick Links Row */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setMoreSheetOpen(false);
                  setSurface('landing');
                }}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 inline-flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                <span className="truncate">{lang === 'fr' ? 'Accueil public' : 'Public Home'}</span>
              </button>
              <button
                onClick={() => {
                  setMoreSheetOpen(false);
                  setSurface('wordpress');
                }}
                className="min-h-[42px] px-3 rounded-xl border border-teal-200/80 dark:border-teal-800/60 bg-teal-50/50 dark:bg-teal-950/25 inline-flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-teal-800 dark:text-teal-300 whitespace-nowrap"
              >
                <Plug className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{lang === 'fr' ? 'Plugin WordPress' : 'WP Plugin'}</span>
              </button>
            </div>

            {/* Account + Logout Single Horizontal Row */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setMoreSheetOpen(false);
                  setAuthOpen(true);
                }}
                className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center gap-2 text-[12px] font-medium text-slate-800 dark:text-slate-200"
              >
                <User className="w-4 h-4 text-teal-500 shrink-0" />
                <span className="truncate">
                  {authUser ? `${authUser.email}` : lang === 'fr' ? 'Connexion compte' : 'Sign in'}
                </span>
              </button>
              {authUser && (
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label={lang === 'fr' ? 'Se déconnecter' : 'Sign out'}
                  className="min-h-[42px] px-3 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center gap-1.5 text-[11.5px] font-medium shrink-0 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Quitter' : 'Log out'}</span>
                </button>
              )}
            </div>

            <PWAInstallButton lang={lang} />

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-[11.5px] font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{theme === 'dark' ? lt.lightTheme : lt.darkTheme}</span>
              </button>
              <LocaleSwitcher compact className="min-h-[42px] w-full" />
            </div>

            {/* Single-Line Centered Legal Footer Links */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-x-3 text-[10.5px] text-slate-500 whitespace-nowrap overflow-x-auto gseo-no-scrollbar">
              {(['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[])
                .filter((slug) => isAdminRole || livePages.find((p) => p.slug === slug)?.published !== false)
                .map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false);
                      handleOpenPublicPage(slug);
                    }}
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    {slug === 'about'
                      ? lang === 'fr' ? 'À propos' : 'About'
                      : slug === 'privacy'
                        ? lang === 'fr' ? 'Confidentialité' : 'Privacy'
                        : slug === 'legal'
                          ? lang === 'fr' ? 'Mentions' : 'Legal'
                          : lang === 'fr' ? 'CGU' : 'Terms'}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        open={cmdOpen}
        lang={lang}
        isAdmin={isAdminRole}
        isAgency={isAgencyRole}
        agencyClients={data.agencyClients || []}
        hasActiveAgencyClient={Boolean(activeAgencyClient)}
        managedUsers={data.managedUsers || []}
        hasActiveAdminAccount={Boolean(activeAdminAccount)}
        canViewModule={canViewModule}
        sites={scopedSites}
        onClose={() => setCmdOpen(false)}
        onNavigate={go}
        onSelectSite={handleSelectSite}
        onSelectAgencyClient={handleSelectAgencyClient}
        onSelectAdminAccount={handleSelectAdminAccount}
        onRunAudit={handleRunAudit}
        onPruneStorage={handlePruneStorage}
      />

      <AuthModal
        open={authOpen}
        lang={lang}
        user={authUser}
        authConfigured={data.infrastructure.supabase.authConfigured}
        initialPasswordTarget={pendingTestPwdAccount}
        onClose={() => {
          setAuthOpen(false);
          setPendingTestPwdAccount(null);
        }}
        onOpenFullAuth={(mode) => {
          setAuthOpen(false);
          setPendingTestPwdAccount(null);
          handleOpenAuth(mode || 'login');
        }}
        onAuthChanged={(nextUser) => {
          setAuthUser(nextUser);
          setPendingTestPwdAccount(null);
          if (!nextUser) {
            setSurface('landing');
            setSelectedAgencyClientId(null);
            setSelectedAdminAccountId(null);
          } else if (nextUser.role === 'admin' || nextUser.role === 'owner') {
            setSelectedAdminAccountId(null);
            setSelectedAgencyClientId(null);
            setView('adminHome');
          } else if (nextUser.role === 'agency') {
            setSelectedAgencyClientId(null);
            setSelectedAdminAccountId(null);
            setView('agencyHome');
          } else if (ADMIN_GLOBAL_VIEWS.includes(view) || AGENCY_GLOBAL_VIEWS.includes(view)) {
            setView('overview');
          }
          showToast(
            nextUser
              ? lang === 'fr'
                ? `Connecté en tant que ${nextUser.email}.`
                : `Signed in as ${nextUser.email}.`
              : lang === 'fr'
                ? 'Déconnecté.'
                : 'Signed out.'
          );
          loadBootstrap(activeSiteId, { silent: Boolean(data) });
        }}
        testAccountsEnabled={effectiveTestAccountsEnabled}
        testAccounts={effectiveTestAccounts}
        onTestAccountsSync={applyTestAccountsUpdate}
      />

      <SiteActivationModal
        open={Boolean(activationSite)}
        lang={lang}
        site={activationSite || undefined}
        appUrl={data.appUrl}
        onClose={() => setActivationSite(null)}
        onOpenToolkit={() => {
          setActivationSite(null);
          setView('siteToolkit');
        }}
        onVerified={(updatedSite) => {
          setActivationSite(updatedSite);
          showToast(
            lang === 'fr'
              ? `Site « ${updatedSite.siteName} » autorisé ! Les mesures en direct et Search Control sont actifs.`
              : `Site "${updatedSite.siteName}" authorized! Live metrics and Search Control are active.`
          );
          loadBootstrap(updatedSite.id, { silent: true });
        }}
      />

      <FeexPayModal
        open={feexPayModalOpen}
        onClose={() => setFeexPayModalOpen(false)}
        lang={lang}
        plans={data.plans || []}
        featureCatalog={data.planFeatureCatalog}
        creditPacks={data.creditPacks}
        paidServices={data.paidServices}
        defaultKind={feexPayDefaults.kind}
        defaultPlanCode={feexPayDefaults.planCode}
        defaultBillingCycle={feexPayDefaults.billingCycle}
        defaultCreditsAmount={feexPayDefaults.creditsAmount}
        defaultServiceId={feexPayDefaults.serviceId}
        defaultAddonFeatureId={feexPayDefaults.addonFeatureId}
        mission={feexPayDefaults.mission}
        customerEmail={authUser?.email}
        onSuccess={(tx) => {
          showToast(
            lang === 'fr'
              ? `Paiement FeexPay confirmé (${tx.referenceCode}). Vos crédits et droits sont à jour.`
              : `FeexPay payment confirmed (${tx.referenceCode}). Your credits and plan are updated.`
          );
          loadBootstrap(activeSiteId, { silent: true });
        }}
      />

      <WhatsAdsStudioModal
        open={whatsadsModalOpen}
        lang={lang}
        context={whatsadsContext}
        onClose={() => setWhatsadsModalOpen(false)}
        onOpenExplorer={() => {
          setWhatsadsModalOpen(false);
          openExplorerModal();
        }}
      />

      {explorerModalNode}

      {agencySetupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-[#0F1623] p-6 shadow-2xl space-y-4"
          >
            <div>
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                {lang === 'fr' ? 'Bienvenue dans votre Cockpit Agence' : 'Welcome to your Agency Cockpit'}
              </span>
              <h2 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Finalisez votre marque blanche (15 sec)' : 'Finish your white-label setup (15 sec)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'fr'
                  ? 'Ces informations personnalisent immédiatement vos rapports, devis et portails clients.'
                  : 'This instantly personalizes your reports, quotes, and client portals.'}
              </p>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'fr' ? 'Nom de votre agence *' : 'Agency name *'}
                </span>
                <input
                  value={oauthAgencyName}
                  onChange={(e) => setOauthAgencyName(e.target.value)}
                  placeholder="Ex. Studio Atlas Digital"
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'fr' ? 'Devise clients' : 'Client currency'}
                  </span>
                  <select
                    value={oauthAgencyCurrency}
                    onChange={(e) => setOauthAgencyCurrency(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                  >
                    {WORLD_CURRENCIES.map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code} ({cur.symbol}) — {cur.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'fr' ? 'Clients actifs' : 'Active clients'}
                  </span>
                  <select
                    value={oauthAgencyRange}
                    onChange={(e) => setOauthAgencyRange(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                  >
                    <option value="1-5">1–5</option>
                    <option value="6-20">6–20</option>
                    <option value="20+">20+</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAgencySetupModalOpen(false)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                {lang === 'fr' ? 'Plus tard' : 'Later'}
              </button>
              <button
                type="button"
                disabled={oauthAgencySaving || oauthAgencyName.trim().length < 2}
                onClick={async () => {
                  setOauthAgencySaving(true);
                  try {
                    await api.completeOAuthAgencySetup({
                      agencyName: oauthAgencyName.trim(),
                      defaultCurrency: oauthAgencyCurrency,
                      agencyClientRange: oauthAgencyRange,
                    });
                    setLocaleCurrency(oauthAgencyCurrency);
                    setAgencySetupModalOpen(false);
                    showToast(
                      lang === 'fr'
                        ? `Agence « ${oauthAgencyName.trim()} » configurée !`
                        : `Agency "${oauthAgencyName.trim()}" configured!`
                    );
                    await loadBootstrap(activeSiteId, { silent: true });
                  } finally {
                    setOauthAgencySaving(false);
                  }
                }}
                className="min-h-[38px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {oauthAgencySaving ? '…' : lang === 'fr' ? 'Ouvrir mon Cockpit Agence' : 'Open Agency Cockpit'}
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator lang={lang} />
      <CopilotEdgeDock lang={lang} />
      <CopilotVisualGuide lang={lang} />
    </div>
    </CopilotProvider>
  );
}
