import type {
  AdminAuditEntry,
  AdminServersVaultStatus,
  AgencyClient,
  AgencyCopilotConfig,
  AgencyDocumentLine,
  AgencyInvoiceRecord,
  AgencyPayoutRecord,
  AgencyProfileConfig,
  AgencyQuoteRecord,
  AgencyTeamMember,
  AgentPermission,
  SecurityPolicyConfig,
  TestAccountsAvailability,
  AiTaskLog,
  AuditReport,
  CopilotBriefingPayload,
  CopilotLang,
  CopilotMessage,
  CopilotPendingAction,
  CopilotPermissionSettings,
  CopilotSession,
  CopilotSessionSummary,
  CopilotTone,
  AutopilotMode,
  AutopilotRun,
  B2MediaAsset,
  BotHitRecord,
  CompetitorRecord,
  ContentDraft,
  CrawlJob,
  CreditTransaction,
  DailyRollup,
  DataNetworkBenchmarkSummary,
  DlqItem,
  DynamicPricingMatrixConfig,
  GeniisEmbedContext,
  GeniisEmbedSessionResponse,
  GeniisEmbedTab,
  GeniisFullLaunchResponse,
  GeoMentionRecord,
  IdeaAnalysis,
  SignupRoleChoice,
  ImageAuditReport,
  InfrastructureMetrics,
  InjectionPlacement,
  IntegrationAuditLog,
  IntegrationOutboxItem,
  KeywordRecord,
  Lang,
  LifecycleAnalyticsPayload,
  LifecycleEventType,
  LifecycleProduct,
  LinkProspectRecord,
  LocalBranchRecord,
  LocalCitationRecord,
  LocalPageRecord,
  LocalReviewRecord,
  MediaCompressionPreset,
  MembershipRecord,
  Organization,
  OwnershipVerification,
  PageSpeedStrategyResult,
  PaymentProvider,
  PaymentStatus,
  PaymentTransactionRecord,
  PlanCode,
  CreditPackConfig,
  PaidServiceConfig,
  PlanConfig,
  ProjectRecord,
  ProofOfIndexRow,
  RecoveryIncident,
  ScheduledAuditFrequency,
  ScheduledAuditKind,
  ScheduledAuditRecord,
  SearchSitemapRecord,
  SemanticSurveillanceOpportunity,
  SeoDiffGuardRecord,
  SerpObservation,
  SiteRecord,
  SocialChannelRecord,
  SocialCommentInsight,
  SocialPlatform,
  SmartLinkPlatform,
  SmartLinkRecord,
  SmartLinksPayload,
  GeneralSettingsConfig,
  ManagedUserRecord,
  ManagedUserRole,
  ManagedUserStatus,
  PublicPageRecord,
  PublicPageSlug,
  PublicSiteConfigPayload,
  SiteIdentityConfig,
  TrackingEventBuffer,
  UserModulePermissions,
  WordPressPackageInfo,
  ZeroPartyIntentSignal,
  ExpertMissionRecord,
  ExpertMissionScope,
  ExpertMissionStatus,
  FixDeployPlatform,
  FixEngineStatePayload,
  FixItemRecord,
  GoogleGuidelineRef,
  RegressionAlert,
  SiteHealthReport,
  SiteLeadRecord,
  SiteSeoBaseline,
  SiteToolkitConfig,
  PlatformFaqCategory,
  PlatformFaqItem,
  PlatformGa4Snapshot,
  PlatformSeoConfig,
  PlatformWarRoomAuditSnapshot,
  PlatformWarRoomCompetitor,
  PlatformWarRoomDecision,
  PlatformWarRoomKeyword,
  PlatformWarRoomState,
  PlanFeatureAllocation,
  PlanFeatureBadge,
  PlanFeatureCatalogItem,
  PlanFeatureCategory,
  PlanFeatureEntitlement,
  PlanFeatureType,
  UserNotificationPrefs,
  UserProfileViewPayload,
  AppNotificationCategory,
  AppNotificationListResponse,
  AppNotificationRecord,
  AppNotificationScope,
  AppNotificationTone,
  SiteToolkitLinks,
  SiteUxTelemetrySummary,
  TitleExperimentRecord,
  UniversalDeployPack,
  YouTubeAuditResult,
  WhatsAdsAutopilotProposal,
  WhatsAdsCampaignDraft,
  WhatsAdsCampaignRecord,
  WhatsAdsCockpitStatus,
  WhatsAdsContextPrefill,
  WhatsAdsStudioMediaVariant,
  WhatsAdsWalletInfo,
  WhatsAdsWorthPrediction,
} from '../../shared/types';
import type {
  ExplorerAddress,
  ExplorerAlert,
  ExplorerAlertCategory,
  ExplorerAlertChannel,
  ExplorerAlertFrequency,
  ExplorerAlertPreference,
  ExplorerAvailability,
  ExplorerConnectorHealth,
  ExplorerDeliveryZone,
  ExplorerDemand,
  ExplorerDemandInsightsSummary,
  ExplorerModerationCase,
  ExplorerOutboxItem,
  ExplorerOwnerInsights,
  ExplorerProductVariant,
  ExplorerResource,
  ExplorerResourceType,
  ExplorerReview,
  ExplorerSearchRequest,
  ExplorerSearchResponse,
  ExplorerSellerLink,
  ExplorerStockDisplayMode,
  ExplorerStockMovement,
  ExplorerStockMovementType,
  ExplorerVisibility,
  ExplorerWatchlistItem,
  ProfileClaim,
  SponsoredCampaignEvent,
} from '../../shared/explorerContracts';
import { getInMemoryAccessToken } from './supabaseClient';

export interface BootstrapPayload {
  organization: Organization;
  actorCreditsBalance?: number;
  projects: ProjectRecord[];
  sites: SiteRecord[];
  activeSiteId?: string;
  rollups: DailyRollup[];
  eventsBuffer: TrackingEventBuffer[];
  botHits: BotHitRecord[];
  audits: AuditReport[];
  allAuditsCount: number;
  crawlJobs: CrawlJob[];
  keywords: KeywordRecord[];
  serpObservations: SerpObservation[];
  b2Assets: B2MediaAsset[];
  allB2AssetsCount: number;
  ideaAnalyses: IdeaAnalysis[];
  competitors: CompetitorRecord[];
  semanticOpportunities: SemanticSurveillanceOpportunity[];
  socialChannels: SocialChannelRecord[];
  socialComments: SocialCommentInsight[];
  recoveryIncidents: RecoveryIncident[];
  agencyClients: AgencyClient[];
  agencyProfile?: AgencyProfileConfig;
  agencyQuotes?: AgencyQuoteRecord[];
  agencyInvoices?: AgencyInvoiceRecord[];
  agencyTeam?: AgencyTeamMember[];
  agencyPayouts?: AgencyPayoutRecord[];
  agencyKeywords?: KeywordRecord[];
  agencyAudits?: AuditReport[];
  agencyPortalTokens?: Record<string, string>;
  scheduledAudits?: ScheduledAuditRecord[];
  agentPermissions: AgentPermission[];
  aiTasks: AiTaskLog[];
  autopilotRuns: AutopilotRun[];
  outbox: IntegrationOutboxItem[];
  dlq: DlqItem[];
  auditLogs: IntegrationAuditLog[];
  adminAuditLogs: AdminAuditEntry[];
  creditTransactions: CreditTransaction[];
  contentDrafts: ContentDraft[];
  geoMentions: GeoMentionRecord[];
  proofOfIndex: ProofOfIndexRow[];
  zeroPartyIntent: ZeroPartyIntentSignal[];
  seoDiffGuards: SeoDiffGuardRecord[];
  paymentTransactions: PaymentTransactionRecord[];
  wordpressPackage: WordPressPackageInfo | null;
  featureFlags: Record<string, boolean>;
  plans: PlanConfig[];
  planFeatureCatalog?: PlanFeatureCatalogItem[];
  entitlements?: PlanFeatureEntitlement[];
  creditPacks?: CreditPackConfig[];
  paidServices?: PaidServiceConfig[];
  pricingMatrix?: DynamicPricingMatrixConfig;
  siteIdentity?: SiteIdentityConfig;
  generalSettings?: GeneralSettingsConfig;
  publicPages?: PublicPageRecord[];
  managedUsers?: ManagedUserRecord[];
  infrastructure: InfrastructureMetrics;
  geniisExposedTools: string[];
  whatsadsOAuthSpecs: {
    clientId: string;
    authorizeEndpoint: string;
    tokenEndpoint: string;
    revokeEndpoint?: string;
    pkceRequired: boolean;
    codeChallengeMethod?: string;
    scopes: string[];
  };
  adaptersStatus: {
    identity: string;
    whatsads: boolean;
    geniis: boolean;
    planSitesQuota: { allowed: boolean; limit: number };
    analyticsSources: Array<{ id: string; label: string; connected: boolean }>;
  };
  actor?: {
    authenticated: boolean;
    userId: string;
    email: string;
    role: string;
    orgId?: string;
    authSource?: string;
    source?: string;
    testAccountType?: 'user' | 'agency' | 'admin';
  };
  actorLocale?: {
    countryCode?: string;
    continent?: string;
    preferredCurrency?: string;
    preferredLanguage?: string;
  } | null;
  actorPermissions?: Partial<UserModulePermissions> | null;
  testAccounts?: TestAccountsAvailability;
  appUrl: string;
}

const bootstrapEtagCache = new Map<string, { etag: string; payload: BootstrapPayload }>();

export function clearBootstrapCache() {
  bootstrapEtagCache.clear();
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getInMemoryAccessToken();
  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(url, {
    cache: init?.cache ?? 'no-store',
    credentials: init?.credentials ?? 'same-origin',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'fetch',
      ...authHeaders,
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errPayload = data as { error?: string; message?: string };
    if (res.status === 403 && errPayload.error === 'test_account_disabled' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gseo:test-account-disabled', { detail: data }));
    }
    throw new Error(errPayload.message || errPayload.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export interface ServerEnvOverviewResponse {
  ok: boolean;
  effectiveAppUrl: string;
  devOrigin: string;
  sharedOrigin: string;
  nodeEnv: string;
  region: string;
  whatsadsConnectedFlag: boolean;
  whatsadsWorkspaceEmbedEnabled: boolean;
  whatsadsSsoTicketEnabled: boolean;
  geniisConfigured: boolean;
  publicEndpoints: {
    whatsadsWebUrl: string;
    whatsadsApiUrl: string;
    oauthAuthorize: string;
    oauthToken: string;
    oauthRevoke: string;
    oauthCallback: string;
    whatsadsWebhookUrl: string;
    wpEmbedEndpoint: string;
    geniisEmbedEndpoint?: string;
    geniisWpEmbedEndpoint?: string;
    scopes: string[];
  };
  whatsadsRemoteVars: Array<{
    name: string;
    required: boolean;
    isSecret: boolean;
    valueToCopy?: string;
    mirrorOf?: string;
    hintFr: string;
    hintEn: string;
  }>;
  geniisRemoteVars?: Array<{
    name: string;
    required: boolean;
    isSecret: boolean;
    valueToCopy?: string;
    mirrorOf?: string;
    hintFr: string;
    hintEn: string;
  }>;
  geniisEmbedContract?: Record<string, unknown>;
  envGroups: Array<{
    id: string;
    titleFr: string;
    titleEn: string;
    descriptionFr?: string;
    descriptionEn?: string;
    vars: Array<{
      name: string;
      required: boolean;
      isSecret: boolean;
      configured: boolean;
      mirrorOf?: string;
      hintFr: string;
      hintEn: string;
    }>;
  }>;
  envBlockTemplate: string;
}

export interface AdminSecurityPolicyResponse {
  ok: boolean;
  policy: SecurityPolicyConfig;
  blockedEmailDomains: string[];
  emailProvider: {
    configured: boolean;
    provider: 'resend' | 'brevo' | 'smtp' | 'none';
    fromAddress: string;
    sandboxAllowed: boolean;
  };
  secretsHealth: {
    otpMasterSecretConfigured: boolean;
    sessionSecretConfigured: boolean;
    envPasscodeConfigured: boolean;
    vaultPasscodeConfigured: boolean;
    nodeEnv: string;
  };
  vaultStatus: AdminServersVaultStatus;
  testAccounts?: TestAccountsAvailability;
}

let inMemoryAdminVaultToken: string | null = null;
export function setInMemoryAdminVaultToken(token: string | null) {
  inMemoryAdminVaultToken = token;
}
export function getInMemoryAdminVaultToken(): string | null {
  return inMemoryAdminVaultToken;
}

function getVaultHeaders(overrideToken?: string | null): Record<string, string> {
  const tok = overrideToken !== undefined ? overrideToken : inMemoryAdminVaultToken;
  return tok ? { 'X-Admin-Vault-Token': tok } : {};
}

export const api = {
  getPublicPlans: () =>
    apiJson<{
      ok: boolean;
      plans: PlanConfig[];
      featureCatalog?: PlanFeatureCatalogItem[];
      creditPacks?: CreditPackConfig[];
      paidServices?: PaidServiceConfig[];
    }>('/api/public/plans'),

  getPublicSiteConfig: () => apiJson<{ ok: boolean } & PublicSiteConfigPayload>('/api/public/site-config'),

  detectPublicLocale: (tz?: string) => {
    const qs = tz ? `?tz=${encodeURIComponent(tz)}` : '';
    return apiJson<{ ok: boolean; countryCode: string; language: string; currency: string; source: string }>(
      `/api/public/locale-detect${qs}`
    );
  },

  loginTestAccount: (accountType: 'user' | 'agency', password?: string) =>
    apiJson<{
      ok: boolean;
      token: string;
      actor: { userId: string; email: string; role: string; testAccountType?: 'user' | 'agency' };
    }>('/api/auth/test-login', {
      method: 'POST',
      body: JSON.stringify({ accountType, ...(password ? { password } : {}) }),
    }),

  getAuthConfig: () =>
    apiJson<{
      ok: boolean;
      configured: boolean;
      supabaseUrl: string;
      supabaseAnonKey: string;
      emailDeliveryConfigured: boolean;
      emailProvider: string;
      oauthProviders: { google: boolean; twitter: boolean; facebook: boolean };
      testAccounts?: TestAccountsAvailability;
      otpPolicy?: {
        otpLength: number;
        otpTtlMinutes: number;
        otpMaxAttempts: number;
        minPasswordLength: number;
        minPasswordClasses: number;
      };
    }>('/api/auth/config'),

  logout: () =>
    apiJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  checkEmailSecurity: (email: string) =>
    apiJson<{
      ok: boolean;
      valid: boolean;
      code: string;
      messageFr: string;
      messageEn: string;
      suggestedEmail?: string;
      domain: string;
      mxValid: boolean;
      riskScore: number;
    }>('/api/auth/email-check', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  requestSignupOtp: (payload: {
    email: string;
    password: string;
    fullName: string;
    countryCode?: string;
    requestedRole?: SignupRoleChoice;
    businessActivity?: string;
    firstSiteUrl?: string;
    agencyName?: string;
    agencyClientRange?: string;
    agencyWebsite?: string;
    preferredCurrency?: string;
    lang: Lang;
  }) =>
    fetch('/api/auth/signup/request-otp', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      challengeId?: string;
      expiresInSec?: number;
      resendCooldownSec?: number;
      otpLength?: number;
      maxAttempts?: number;
      maskedEmail?: string;
      provider?: string;
      sandboxCode?: string;
      error?: string;
      message?: string;
      suggestedEmail?: string;
    }>,

  verifySignupOtp: (payload: { challengeId: string; code: string; lang: Lang }) =>
    fetch('/api/auth/signup/verify-otp', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      token?: string;
      actor?: { userId: string; email: string; role: string };
      actorLocale?: {
        countryCode?: string;
        continent?: string;
        preferredCurrency?: string;
        preferredLanguage?: string;
      } | null;
      error?: string;
      message?: string;
      remainingAttempts?: number;
    }>,

  resendOtp: (payload: { challengeId: string; lang: Lang }) =>
    fetch('/api/auth/otp/resend', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      expiresInSec?: number;
      resendCooldownSec?: number;
      otpLength?: number;
      sandboxCode?: string;
      error?: string;
      message?: string;
      retryAfterSec?: number;
    }>,

  loginWithPassword: (payload: { email: string; password: string; lang: Lang }) =>
    fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      token?: string;
      actor?: { userId: string; email: string; role: string };
      actorLocale?: {
        countryCode?: string;
        continent?: string;
        preferredCurrency?: string;
        preferredLanguage?: string;
      } | null;
      error?: string;
      message?: string;
    }>,

  requestPasswordResetOtp: (payload: { email: string; lang: Lang }) =>
    fetch('/api/auth/password-reset/request-otp', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      challengeId?: string;
      expiresInSec?: number;
      resendCooldownSec?: number;
      otpLength?: number;
      maxAttempts?: number;
      maskedEmail?: string;
      sandboxCode?: string;
      error?: string;
      message?: string;
    }>,

  confirmPasswordResetOtp: (payload: { challengeId: string; code: string; newPassword: string; lang: Lang }) =>
    fetch('/api/auth/password-reset/confirm', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      error?: string;
      message?: string;
    }>,

  syncOAuthSession: (
    token: string,
    provider: 'google' | 'twitter' | 'facebook',
    fullName?: string,
    options?: {
      requestedRole?: SignupRoleChoice;
      agencyName?: string;
      countryCode?: string;
      preferredCurrency?: string;
    }
  ) =>
    fetch('/api/auth/oauth/sync', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ provider, fullName, ...(options || {}) }),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      token?: string;
      isNewAccount?: boolean;
      needsAgencySetup?: boolean;
      actor?: { userId: string; email: string; role: string };
      actorLocale?: {
        countryCode?: string;
        continent?: string;
        preferredCurrency?: string;
        preferredLanguage?: string;
      } | null;
      error?: string;
      message?: string;
    }>,

  completeOAuthAgencySetup: (payload: {
    agencyName: string;
    defaultCurrency?: string;
    agencyClientRange?: string;
    agencyWebsite?: string;
  }) =>
    apiJson<{
      ok: boolean;
      actorLocale?: {
        countryCode?: string;
        continent?: string;
        preferredCurrency?: string;
        preferredLanguage?: string;
      } | null;
    }>('/api/auth/oauth/complete-agency', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMyLocale: (payload: {
    countryCode?: string;
    preferredCurrency?: string;
    preferredLanguage?: string;
  }) =>
    apiJson<{
      ok: boolean;
      actorLocale?: {
        countryCode?: string;
        continent?: string;
        preferredCurrency?: string;
        preferredLanguage?: string;
      } | null;
    }>('/api/me/locale', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getPricingMatrix: () =>
    apiJson<{ ok: boolean; pricingMatrix: DynamicPricingMatrixConfig }>('/api/admin/pricing-matrix'),

  updatePricingMatrix: (patch: Partial<DynamicPricingMatrixConfig>) =>
    apiJson<{ ok: boolean; pricingMatrix: DynamicPricingMatrixConfig; syncWarning?: string }>(
      '/api/admin/pricing-matrix',
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  updateSiteIdentity: (patch: Partial<SiteIdentityConfig>) =>
    apiJson<{ ok: boolean; identity: SiteIdentityConfig; syncWarning?: string }>('/api/admin/identity', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  listB2BrandingObjects: () =>
    apiJson<{
      ok: boolean;
      configured: boolean;
      bucket: string;
      objects: Array<{
        bucket: string;
        key: string;
        filename: string;
        sizeBytes: number;
        lastModified?: string;
        suggestedField: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl';
        mimeType: string;
        publicUrl?: string;
      }>;
      error?: string;
    }>('/api/admin/storage/b2/branding-objects'),

  reattachB2Branding: (payload: {
    objectKey: string;
    bucket?: string;
    field: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl';
    mimeType?: string;
    sizeBytes?: number;
  }) =>
    apiJson<{ ok: boolean; identity: SiteIdentityConfig; publicUrl: string; syncWarning?: string }>(
      '/api/admin/storage/b2/reattach-branding',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateGeneralSettings: (patch: Partial<GeneralSettingsConfig>) =>
    apiJson<{ ok: boolean; settings: GeneralSettingsConfig; syncWarning?: string }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  updatePublicPage: (slug: PublicPageSlug, patch: Partial<PublicPageRecord>) =>
    apiJson<{ ok: boolean; page: PublicPageRecord; syncWarning?: string }>(`/api/admin/pages/${encodeURIComponent(slug)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  resetPublicPage: (slug?: PublicPageSlug) =>
    apiJson<{ ok: boolean; pages: PublicPageRecord[]; syncWarning?: string }>('/api/admin/pages/reset', {
      method: 'POST',
      body: JSON.stringify(slug ? { slug } : {}),
    }),

  getManagedUsers: () => apiJson<{ ok: boolean; users: ManagedUserRecord[] }>('/api/admin/users'),

  createManagedUser: (
    payload: Partial<ManagedUserRecord> & {
      fullName: string;
      email: string;
      role: ManagedUserRole;
      status?: ManagedUserStatus;
      planCode?: PlanCode;
    }
  ) =>
    apiJson<{ ok: boolean; user: ManagedUserRecord; syncWarning?: string }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateManagedUser: (id: string, patch: Partial<ManagedUserRecord>) =>
    apiJson<{ ok: boolean; user: ManagedUserRecord; syncWarning?: string }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  bulkUpdateManagedUsers: (
    ids: string[],
    patch: { status?: ManagedUserStatus; planCode?: PlanCode; role?: ManagedUserRole }
  ) =>
    apiJson<{ ok: boolean; updatedCount: number; users: ManagedUserRecord[]; syncWarning?: string }>('/api/admin/users/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids, ...patch }),
    }),

  duplicateManagedUser: (id: string) =>
    apiJson<{ ok: boolean; user: ManagedUserRecord; syncWarning?: string }>(`/api/admin/users/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
    }),

  deleteManagedUser: (id: string) =>
    apiJson<{ ok: boolean; syncWarning?: string }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getPublicWordPressInfo: () =>
    apiJson<{ ok: boolean; downloadUrl: string } & WordPressPackageInfo>('/api/public/wordpress-info'),

  publicExpressAudit: (url: string, opts?: { countryCode?: string; language?: string }) =>
    apiJson<{
      ok: boolean;
      kind?: 'web' | 'youtube';
      report?: AuditReport;
      youtubeReport?: YouTubeAuditResult;
      readOnlyNotice: string;
      dataSource: string;
    }>('/api/public/express-audit', {
      method: 'POST',
      body: JSON.stringify({ url, ...(opts || {}) }),
    }),

  bootstrap: async (siteId?: string): Promise<BootstrapPayload> => {
    const url = siteId ? `/api/bootstrap?siteId=${encodeURIComponent(siteId)}` : '/api/bootstrap';
    const token = getInMemoryAccessToken();
    const cacheKey = `${token ? token.slice(-12) : 'anon'}|${url}`;
    const cached = bootstrapEtagCache.get(cacheKey);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'fetch',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (cached?.etag) headers['If-None-Match'] = cached.etag;
    const res = await fetch(url, { cache: 'no-cache', credentials: 'same-origin', headers });
    if (res.status === 304 && cached?.payload) {
      return cached.payload;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errPayload = data as { error?: string; message?: string };
      throw new Error(errPayload.message || errPayload.error || `HTTP ${res.status}`);
    }
    const payload = data as BootstrapPayload;
    const etag = res.headers.get('ETag');
    if (etag) {
      while (bootstrapEtagCache.size >= 12 && !bootstrapEtagCache.has(cacheKey)) {
        const oldestKey = bootstrapEtagCache.keys().next().value;
        if (oldestKey === undefined) break;
        bootstrapEtagCache.delete(oldestKey);
      }
      bootstrapEtagCache.delete(cacheKey);
      bootstrapEtagCache.set(cacheKey, { etag, payload });
    }
    return payload;
  },

  createSite: (payload: {
    siteName: string;
    siteUrl: string;
    assetKind: 'website' | 'local_store' | 'landing_page' | 'domain';
    provider?: string;
    countryCode: string;
    city?: string;
  }) =>
    apiJson<{
      ok: boolean;
      site: SiteRecord;
      trackingKey?: string;
      trackingSnippet?: string;
      gdaScore?: number;
      competitorsDetectedCount?: number;
      toolkit?: SiteToolkitConfig;
      toolkitLinks?: SiteToolkitLinks;
    }>('/api/sites', { method: 'POST', body: JSON.stringify(payload) }),

  verifySiteTracking: (siteId: string) => {
    const token = getInMemoryAccessToken();
    return fetch(`/api/sites/${encodeURIComponent(siteId)}/verify-tracking`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }).then(async (r) => ({
      status: r.status,
      ...(await r.json().catch(() => ({}))),
    })) as Promise<{
      status: number;
      ok: boolean;
      verified?: boolean;
      method?: string;
      message?: string;
      reason?: string;
      details?: string;
      error?: string;
      site?: SiteRecord;
    }>;
  },

  createOwnershipChallenge: (siteId: string, method: OwnershipVerification['method']) =>
    apiJson<{ ok: boolean; challenge: OwnershipVerification }>(`/api/sites/${encodeURIComponent(siteId)}/ownership-challenge`, {
      method: 'POST',
      body: JSON.stringify({ method }),
    }),

  verifyOwnership: (siteId: string, method: OwnershipVerification['method']) => {
    const token = getInMemoryAccessToken();
    return fetch(`/api/sites/${encodeURIComponent(siteId)}/verify-ownership`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ method }),
    }).then(async (r) => ({
      status: r.status,
      ...(await r.json().catch(() => ({}))),
    })) as Promise<{
      status: number;
      ok: boolean;
      verified?: boolean;
      reason?: string;
      details?: string;
      error?: string;
      site?: SiteRecord;
    }>;
  },

  archiveSite: (siteId: string) =>
    apiJson<{ ok: boolean; site: SiteRecord }>(`/api/sites/${encodeURIComponent(siteId)}`, {
      method: 'DELETE',
    }),

  setProjectAutopilotMode: (projectId: string, mode: AutopilotMode) =>
    apiJson<{ ok: boolean; project: ProjectRecord }>(`/api/projects/${encodeURIComponent(projectId)}/autopilot-mode`, {
      method: 'PATCH',
      body: JSON.stringify({ mode }),
    }),

  runAudit: (siteId: string, auditType: 'express' | 'deep' = 'express') =>
    apiJson<{ ok: boolean; report: AuditReport; site: SiteRecord }>('/api/audit/run', {
      method: 'POST',
      body: JSON.stringify({ siteId, auditType }),
    }),

  runCrawl: (siteId: string, maxUrls = 6) =>
    apiJson<{ ok: boolean; job: CrawlJob }>('/api/crawl/run', {
      method: 'POST',
      body: JSON.stringify({ siteId, maxUrls }),
    }),

  updateIssueStatus: (issueId: string, status: 'detected' | 'previewed' | 'pending_approval' | 'applied' | 'rolled_back') =>
    apiJson<{ ok: boolean }>(`/api/issues/${encodeURIComponent(issueId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  sendTestTrackingEvent: (siteKey: string, eventName = 'page_view', path = '/') =>
    apiJson<{ ok: boolean; trackingStatus: string }>('/api/tracking/collect', {
      method: 'POST',
      body: JSON.stringify({
        siteKey,
        eventName,
        path,
        referrerHost: 'google.com',
        deviceType: 'mobile',
        deduplicationKey: `test_${siteKey}_${Date.now()}`,
      }),
    }),

  addKeyword: (payload: {
    siteId: string;
    term: string;
    intent: KeywordRecord['intent'];
    cluster: string;
    targetUrl: string;
  }) => apiJson<{ ok: boolean; keyword: KeywordRecord }>('/api/keywords', { method: 'POST', body: JSON.stringify(payload) }),

  importKeywordsCsv: (payload: { siteId: string; csvText: string }) =>
    apiJson<{ ok: boolean; addedCount: number; skippedDuplicates: number; added: KeywordRecord[] }>(
      '/api/keywords/import',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  observeSerp: (payload: {
    siteId: string;
    term: string;
    engine: 'google' | 'bing' | 'yandex';
    countryCode: string;
    language: string;
    device: 'desktop' | 'mobile';
    position: number | null;
  }) => apiJson<{ ok: boolean; observation: SerpObservation }>('/api/serp/observe', { method: 'POST', body: JSON.stringify(payload) }),

  presignB2Upload: (payload: {
    siteId?: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    sha256Hash?: string;
    altText?: string;
    dimensions?: string;
    classification?: B2MediaAsset['classification'];
    protectedWooCommerce?: boolean;
    webpAvailable?: boolean;
  }) =>
    apiJson<{
      ok: boolean;
      deduplicated?: boolean;
      configured: boolean;
      uploadUrl: string | null;
      objectKey: string;
      note: string;
      asset: B2MediaAsset;
    }>('/api/storage/b2/presign-upload', { method: 'POST', body: JSON.stringify(payload) }),

  compressAndUploadB2Media: async (
    file: File,
    opts?: {
      siteId?: string;
      preset?: MediaCompressionPreset;
      purpose?: 'standard' | 'logo_light' | 'logo_dark' | 'favicon';
      classification?: B2MediaAsset['classification'];
      protectOriginal?: boolean;
      isPublic?: boolean;
      originalSizeBytes?: number;
    }
  ) => {
    const params = new URLSearchParams();
    if (opts?.siteId) params.set('siteId', opts.siteId);
    params.set('preset', opts?.preset || 'balanced');
    params.set('purpose', opts?.purpose || 'standard');
    if (opts?.classification) params.set('classification', opts.classification);
    if (typeof opts?.isPublic === 'boolean') params.set('isPublic', String(opts.isPublic));
    params.set('protectOriginal', String(Boolean(opts?.protectOriginal)));
    params.set('filename', file.name);

    const token = getInMemoryAccessToken();
    const res = await fetch(`/api/storage/b2/compress-and-upload?${params.toString()}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'X-Requested-With': 'fetch',
        'x-media-mime': file.type || 'application/octet-stream',
        'x-media-filename': encodeURIComponent(file.name),
        'x-original-size': String(opts?.originalSizeBytes ?? file.size),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { message?: string; error?: string }).message || (data as { error?: string }).error || `HTTP ${res.status}`);
    }
    return data as {
      ok: boolean;
      deduplicated: boolean;
      configured: boolean;
      storedIn?: string;
      b2Error?: string;
      publicUrl: string;
      asset: B2MediaAsset;
      compression: {
        originalBytes: number;
        compressedBytes: number;
        savedBytes: number;
        savedPct: number;
        method: string;
      };
      note: string;
    };
  },

  checkB2Health: () =>
    apiJson<{
      ok: boolean;
      configured: boolean;
      bucket: string;
      endpoint?: string;
      region?: string;
      availableBuckets?: string[];
      cdnActive?: boolean;
      error?: string;
      requiredEnvVars?: string[];
      corsTemplate?: unknown[];
    }>('/api/storage/b2/health'),

  getB2DownloadUrl: (assetId: string) =>
    apiJson<{ ok: boolean; configured: boolean; downloadUrl: string | null; viaCdn: boolean }>(
      `/api/storage/b2/download/${encodeURIComponent(assetId)}`
    ),

  fetchAssetPreviewUrl: async (asset: { id: string; publicUrl?: string; isPublic?: boolean }) => {
    const proxyUrl = `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
    const isDirectRemote = Boolean(asset.publicUrl && /^https?:\/\//i.test(asset.publicUrl));
    if (isDirectRemote && asset.publicUrl) {
      return { url: asset.publicUrl, revoke: false };
    }
    if (asset.isPublic === true) {
      return { url: asset.publicUrl || proxyUrl, revoke: false };
    }
    try {
      const info = await api.getB2DownloadUrl(asset.id);
      if (info.downloadUrl && /^https?:\/\//i.test(info.downloadUrl)) {
        return { url: info.downloadUrl, revoke: false };
      }
    } catch {
      // Fallback to authenticated proxy fetch below
    }
    const token = getInMemoryAccessToken();
    const res = await fetch(proxyUrl, {
      cache: 'no-store',
      headers: {
        'X-Requested-With': 'fetch',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const blob = await res.blob();
    return { url: URL.createObjectURL(blob), revoke: true };
  },

  downloadAssetFile: async (asset: { id: string; filename?: string; publicUrl?: string; isPublic?: boolean }) => {
    const proxyDownloadUrl = `/api/storage/b2/public/${encodeURIComponent(asset.id)}?download=1`;
    const token = getInMemoryAccessToken();
    const info = await api.getB2DownloadUrl(asset.id).catch(() => null);
    const targetUrl = info?.downloadUrl && /^https?:\/\//i.test(info.downloadUrl) ? info.downloadUrl : proxyDownloadUrl;
    const isSameOrigin = targetUrl.startsWith('/');
    const res = await fetch(targetUrl, {
      cache: 'no-store',
      headers: isSameOrigin
        ? {
            'X-Requested-With': 'fetch',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          }
        : undefined,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = asset.filename || 'media';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
  },

  deleteB2Asset: (assetId: string) =>
    apiJson<{ ok: boolean; deletedId: string; deletedRemote: boolean; reason?: string }>(
      `/api/storage/b2/${encodeURIComponent(assetId)}`,
      { method: 'DELETE' }
    ),

  updateB2Alt: (assetId: string, altText: string) =>
    apiJson<{ ok: boolean; asset: B2MediaAsset }>(`/api/storage/b2/${encodeURIComponent(assetId)}/alt`, {
      method: 'PATCH',
      body: JSON.stringify({ altText }),
    }),

  updateB2MediaMeta: (
    assetId: string,
    payload: {
      classification?: B2MediaAsset['classification'];
      dimensions?: string;
      protectedWooCommerce?: boolean;
      webpAvailable?: boolean;
      transcriptStatus?: 'none' | 'authorized' | 'completed';
      schemaJsonLd?: string;
    }
  ) =>
    apiJson<{ ok: boolean; asset: B2MediaAsset }>(`/api/storage/b2/${encodeURIComponent(assetId)}/media-meta`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateB2Visibility: (assetId: string, isPublic: boolean) =>
    apiJson<{ ok: boolean; asset: B2MediaAsset; publicUrl: string }>(
      `/api/storage/b2/${encodeURIComponent(assetId)}/visibility`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isPublic }),
      }
    ),

  getConnectorsStatus: () =>
    apiJson<{
      ok: boolean;
      redirectUri: string;
      googleOAuthConfigured: boolean;
      requiredGoogleEnvVars: string[];
      ga4: { configured: boolean; connected: boolean; lastPropertyId: string | null; lastSyncAt: string | null; status: string };
      gsc: { configured: boolean; connected: boolean; lastSiteUrl: string | null; lastSyncAt: string | null; status: string };
      bing: { configured: boolean; status: string };
      yandex: { configured: boolean; status: string };
    }>('/api/connectors/status'),

  getGoogleAuthorizeUrl: (service: 'ga4' | 'gsc') => {
    const token = getInMemoryAccessToken();
    return fetch(`/api/connectors/google/${service}/authorize`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then(async (r) => ({
      status: r.status,
      ...(await r.json().catch(() => ({}))),
    })) as Promise<{
      status: number;
      ok: boolean;
      configured: boolean;
      redirectUri: string;
      authUrl?: string;
      requiredEnvVars?: string[];
      error?: string;
    }>;
  },

  disconnectGoogle: (service: 'ga4' | 'gsc') =>
    apiJson<{ ok: boolean }>(`/api/connectors/google/${service}/disconnect`, { method: 'POST' }),

  fetchGa4Report: (propertyId: string, siteId?: string) =>
    apiJson<{
      ok: boolean;
      source: 'ga4';
      dataStatus: 'official';
      propertyId: string;
      period: string;
      fetchedAt: string;
      metrics: { activeUsers: number; sessions: number; screenPageViews: number; conversions: number };
    }>('/api/connectors/ga4/report', { method: 'POST', body: JSON.stringify({ propertyId, ...(siteId ? { siteId } : {}) }) }),

  fetchGscReport: (siteUrl: string, siteId?: string) =>
    apiJson<{
      ok: boolean;
      source: 'gsc';
      dataStatus: 'official';
      siteUrl: string;
      period: string;
      fetchedAt: string;
      queries: Array<{ query: string; clicks: number; impressions: number; ctrPct: number; position: number }>;
    }>('/api/connectors/gsc/report', { method: 'POST', body: JSON.stringify({ siteUrl, ...(siteId ? { siteId } : {}) }) }),

  fetchBingReport: (siteUrl: string, siteId?: string) =>
    apiJson<{
      ok: boolean;
      source: 'bing';
      dataStatus: 'official';
      queries: Array<{ query: string; clicks: number; impressions: number; position: number }>;
    }>('/api/connectors/bing/report', { method: 'POST', body: JSON.stringify({ siteUrl, ...(siteId ? { siteId } : {}) }) }),

  fetchYandexHosts: () =>
    apiJson<{
      ok: boolean;
      source: 'yandex';
      dataStatus: 'official';
      hosts: Array<{ hostId: string; url: string; verified: boolean }>;
    }>('/api/connectors/yandex/hosts'),

  searchSpotify: (q: string) => {
    const token = getInMemoryAccessToken();
    return fetch(`/api/connectors/spotify/search?q=${encodeURIComponent(q)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then(async (r) => ({
      status: r.status,
      ...(await r.json().catch(() => ({}))),
    })) as Promise<{
      status: number;
      ok: boolean;
      error?: string;
      requiredEnvVars?: string[];
      source?: 'spotify_web_api';
      dataStatus?: 'official';
      note?: string;
      fetchedAt?: string;
      artists?: Array<{ id: string; name: string; followers: number | null; genres: string[]; url: string }>;
      shows?: Array<{ id: string; name: string; publisher: string; totalEpisodes: number | null; url: string }>;
    }>;
  },

  aiChat: (siteId: string, question: string, lang: 'fr' | 'en') =>
    apiJson<{ ok: boolean; answer: string; model: string; creditsBalance: number }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ siteId, question, lang }),
    }),

  aiContentBrief: (payload: {
    siteId: string;
    targetKeyword: string;
    kind: ContentDraft['kind'];
    lang: 'fr' | 'en';
  }) =>
    apiJson<{ ok: boolean; draft: ContentDraft; searchIntent: string; outline: string[]; creditsBalance: number }>(
      '/api/ai/content-brief',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  analyzeIdea: (payload: {
    siteId: string;
    inputKind: IdeaAnalysis['inputKind'];
    content: string;
    lang: 'fr' | 'en';
  }) =>
    apiJson<{ ok: boolean; idea: IdeaAnalysis; creditsBalance: number }>('/api/ai/idea-analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  approveDraft: (draftId: string) =>
    apiJson<{ ok: boolean; draft: ContentDraft }>(`/api/content/${encodeURIComponent(draftId)}/approve`, {
      method: 'POST',
    }),

  addCompetitor: (siteId: string, domain: string, extra?: { displayName?: string; country?: string; category?: string }) =>
    apiJson<{ ok: boolean; competitor: CompetitorRecord }>('/api/competitors', {
      method: 'POST',
      body: JSON.stringify({ siteId, domain, ...(extra || {}) }),
    }),

  autoDetectCompetitors: (siteId: string) =>
    apiJson<{ ok: boolean; count: number; competitors: CompetitorRecord[] }>('/api/competitors/auto-detect', {
      method: 'POST',
      body: JSON.stringify({ siteId }),
    }),

  applySemanticInjection: (params: {
    siteId: string;
    opportunityId: string;
    mode?: 'manual' | 'auto_safe';
    placement?: InjectionPlacement;
    targetUrl: string;
    injectedContent: { h2: string; paragraph: string; faqJsonLd?: string };
  }) =>
    apiJson<{ ok: boolean; appliedAt: string; notice: string; diffGuardId?: string; mode?: string; placement?: InjectionPlacement }>(
      '/api/semantic-injection/apply',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),

  addSocialChannel: (payload: {
    siteId: string;
    platform: SocialPlatform;
    ownerKind: 'own' | 'competitor';
    name: string;
    url: string;
    handle?: string;
    topKeywords?: string[];
  }) =>
    apiJson<{ ok: boolean; channel: SocialChannelRecord }>('/api/social/channels', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteSocialChannel: (channelId: string) =>
    apiJson<{ ok: boolean }>(`/api/social/channels/${encodeURIComponent(channelId)}`, {
      method: 'DELETE',
    }),

  getSmartLinks: (params?: { siteId?: string; lang?: 'fr' | 'en' }) => {
    const qs = new URLSearchParams();
    if (params?.siteId) qs.set('siteId', params.siteId);
    if (params?.lang) qs.set('lang', params.lang);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiJson<{ ok: boolean } & SmartLinksPayload>(`/api/smart-links${suffix}`);
  },

  createSmartLink: (payload: {
    siteId?: string;
    platform: SmartLinkPlatform;
    title: string;
    originalInput: string;
    slug?: string;
    prefillMessage?: string;
    channelLabel?: string;
    revenueCurrency?: string;
    linkedStorefrontId?: string;
    linkedStorefrontUrl?: string;
  }) =>
    apiJson<{ ok: boolean; link: SmartLinkRecord & { shortUrl: string; qrShortUrl: string } }>(
      '/api/smart-links',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  trackSmartLinkWhatsAdsClick: (linkId?: string) =>
    apiJson<{ ok: boolean; total: number }>('/api/smart-links/whatsads-click', {
      method: 'POST',
      body: JSON.stringify(linkId ? { linkId } : {}),
    }),

  adminGetSmartLinksOverview: () =>
    apiJson<{ ok: boolean } & import('../../shared/types').SmartLinksAdminOverviewPayload>(
      '/api/admin/smart-links/overview'
    ),

  adminUpdateSmartLinksConfig: (patch: Partial<import('../../shared/types').SmartLinksAdminConfig>) =>
    apiJson<{ ok: boolean; config: import('../../shared/types').SmartLinksAdminConfig }>(
      '/api/admin/smart-links/config',
      { method: 'PUT', body: JSON.stringify(patch) }
    ),

  adminModerateSmartLink: (
    id: string,
    action: 'pause' | 'suspend' | 'restore' | 'clear_flag',
    reason?: string
  ) =>
    apiJson<{ ok: boolean; link: SmartLinkRecord }>(
      `/api/admin/smart-links/${encodeURIComponent(id)}/moderate`,
      { method: 'POST', body: JSON.stringify({ action, reason }) }
    ),

  adminSyncWhatsAdsSmartLinks: () =>
    apiJson<{ ok: boolean; remotePulled: number; remoteMode: string; synced: number }>(
      '/api/admin/smart-links/sync-whatsads',
      { method: 'POST' }
    ),

  adminCleanupSmartLinkClicks: (retentionDays?: number) =>
    apiJson<{ ok: boolean; removed: number; remaining: number }>(
      '/api/admin/smart-links/cleanup-clicks',
      { method: 'POST', body: JSON.stringify(retentionDays ? { retentionDays } : {}) }
    ),

  checkLocalPageDuplicates: (payload: {
    siteId: string;
    city: string;
    district?: string;
    targetKeyword: string;
    title?: string;
    bodyParagraph?: string;
    excludePageId?: string;
  }) =>
    apiJson<{ ok: boolean } & import('../../shared/types').DuplicateCheckResult>(
      '/api/duplicates/check-local-page',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  checkSmartLinkDuplicates: (payload: {
    platform: string;
    originalInput: string;
    title?: string;
    channelLabel?: string;
    excludeLinkId?: string;
  }) =>
    apiJson<{ ok: boolean } & import('../../shared/types').DuplicateCheckResult>(
      '/api/duplicates/check-smart-link',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  generateTwoVoices: (payload: {
    siteId?: string;
    businessName?: string;
    city: string;
    district?: string;
    targetKeyword: string;
    phone?: string;
    baseText?: string;
  }) =>
    apiJson<{ ok: boolean } & import('../../shared/types').TwoVoiceRewriteResult>(
      '/api/duplicates/two-voices',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  runDuplicateScan: (payload: { siteId: string; includeLiveFetch?: boolean }) =>
    apiJson<{ ok: boolean } & import('../../shared/types').DuplicateScanReport>(
      '/api/duplicates/scan',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  setCanonicalPrimary: (payload: {
    siteId?: string;
    pairKey: string;
    primaryKind: import('../../shared/types').DuplicateEntityKind;
    primaryId: string;
    primaryLabel: string;
    primaryUrl?: string;
    secondaryKind: import('../../shared/types').DuplicateEntityKind;
    secondaryId: string;
    secondaryLabel: string;
    secondaryUrl?: string;
  }) =>
    apiJson<{ ok: boolean; decision: import('../../shared/types').DuplicateCanonicalDecision }>(
      '/api/duplicates/canonical',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  adminGetDuplicateRadar: () =>
    apiJson<{ ok: boolean } & import('../../shared/types').AdminDuplicateRadarPayload>(
      '/api/admin/duplicates/radar'
    ),

  updateSmartLink: (
    id: string,
    patch: {
      title?: string;
      platform?: SmartLinkPlatform;
      originalInput?: string;
      prefillMessage?: string;
      channelLabel?: string;
      status?: 'active' | 'paused';
      revenueCurrency?: string;
    }
  ) =>
    apiJson<{ ok: boolean; link: SmartLinkRecord }>(
      `/api/smart-links/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    ),

  deleteSmartLink: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/smart-links/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  recordSmartLinkConversion: (
    id: string,
    payload: { count?: number; revenueAmount?: number; revenueCurrency?: string }
  ) =>
    apiJson<{ ok: boolean; link: SmartLinkRecord }>(
      `/api/smart-links/${encodeURIComponent(id)}/conversion`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  checkSmartLinkHealth: (id: string) =>
    apiJson<{ ok: boolean; link: SmartLinkRecord; error?: string }>(
      `/api/smart-links/${encodeURIComponent(id)}/health-check`,
      { method: 'POST' }
    ),

  analyzeSocialComment: (payload: {
    siteId: string;
    channelId?: string;
    platform: SocialPlatform;
    channelName: string;
    sourceTitle: string;
    authorLabel?: string;
    commentText: string;
  }) =>
    apiJson<{ ok: boolean; comment: SocialCommentInsight }>('/api/social/comments/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  convertSocialCommentToOpportunity: (commentId: string) =>
    apiJson<{ ok: boolean; opportunity: SemanticSurveillanceOpportunity }>(
      `/api/social/comments/${encodeURIComponent(commentId)}/convert-opportunity`,
      { method: 'POST' }
    ),

  refreshSurveillance: (siteId: string) =>
    apiJson<{ ok: boolean; count: number; opportunities: SemanticSurveillanceOpportunity[] }>(
      '/api/surveillance/refresh',
      {
        method: 'POST',
        body: JSON.stringify({ siteId }),
      }
    ),

  dismissSurveillance: (opportunityId: string) =>
    apiJson<{ ok: boolean; opportunity: SemanticSurveillanceOpportunity }>(
      `/api/surveillance/${encodeURIComponent(opportunityId)}/dismiss`,
      {
        method: 'POST',
      }
    ),

  checkCompetitor: (competitorId: string) =>
    apiJson<{ ok: boolean; competitor: CompetitorRecord }>(`/api/competitors/${encodeURIComponent(competitorId)}/check`, {
      method: 'POST',
    }),

  scanRecovery: (siteId: string) =>
    apiJson<{
      ok: boolean;
      status: 'incident_detected' | 'healthy' | 'insufficient_history';
      deltaPct: number;
      recentAvgVisitors: number;
      previousAvgVisitors: number;
      incident?: RecoveryIncident;
    }>('/api/recovery/scan', {
      method: 'POST',
      body: JSON.stringify({ siteId }),
    }),

  updateRecoveryIncident: (
    incidentId: string,
    payload: { causalityStatus?: RecoveryIncident['causalityStatus']; status?: RecoveryIncident['status']; probableCause?: string }
  ) =>
    apiJson<{ ok: boolean; incident: RecoveryIncident }>(`/api/recovery/${encodeURIComponent(incidentId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  addAgencyClient: (payload: {
    clientName: string;
    contactEmail: string;
    sitesQuota: number;
    creditsQuota: number;
    whiteLabelEnabled: boolean;
  }) => apiJson<{ ok: boolean; client: AgencyClient }>('/api/agency/clients', { method: 'POST', body: JSON.stringify(payload) }),

  executeGeniisTool: (
    toolName: string,
    payload: { siteId?: string; humanApproved?: boolean; payload?: Record<string, unknown> }
  ) =>
    apiJson<Record<string, unknown>>(`/api/integrations/geniis/tools/${encodeURIComponent(toolName)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  geniisSandboxTest: (action: string) =>
    apiJson<{
      ok: boolean;
      timestamp: string;
      signaturePreview: string;
      antiReplayWindowSeconds: number;
      usingConfiguredEnvSecret: boolean;
      sampleResponse: Record<string, unknown>;
    }>('/api/integrations/geniis/sandbox-test', { method: 'POST', body: JSON.stringify({ action }) }),

  whatsadsPull: () =>
    apiJson<{ ok: boolean; pulled: number; mode: string }>('/api/v1/integrations/whatsads/pull', { method: 'POST' }),

  whatsadsDispatchEvent: (siteId: string) =>
    apiJson<{ ok: boolean; queued: boolean; sent: boolean; reason?: string }>(
      '/api/v1/integrations/whatsads/dispatch-event',
      { method: 'POST', body: JSON.stringify({ siteId }) }
    ),

  replayDlqItem: (dlqId: string) =>
    apiJson<{ ok: boolean; item: DlqItem }>(`/api/integrations/dlq/${encodeURIComponent(dlqId)}/replay`, {
      method: 'POST',
    }),

  toggleAgent: (id: string) =>
    apiJson<{ ok: boolean; agent: AgentPermission }>(`/api/agents/${encodeURIComponent(id)}/toggle`, { method: 'PATCH' }),

  updateDataNetworkConsent: (optIn: boolean, scopes: string[]) =>
    apiJson<{ ok: boolean; organization: Organization }>('/api/data-network/consent', {
      method: 'POST',
      body: JSON.stringify({ optIn, scopes }),
    }),

  getDataNetworkBenchmarks: () =>
    apiJson<{ ok: boolean } & DataNetworkBenchmarkSummary>('/api/data-network/benchmarks'),

  toggleFeatureFlag: (flag: string) =>
    apiJson<{ ok: boolean; featureFlags: Record<string, boolean>; syncWarning?: string }>(
      `/api/admin/feature-flags/${encodeURIComponent(flag)}`,
      { method: 'PATCH' }
    ),

  pruneStorage: () =>
    apiJson<{ ok: boolean; removedEvents: number; removedExpiredTokens: number; infrastructure: InfrastructureMetrics; syncWarning?: string }>(
      '/api/admin/prune',
      { method: 'POST' }
    ),

  runSupabaseMigrations: () =>
    apiJson<{
      ok: boolean;
      migration: { ok: boolean; dbConfigured: boolean; newlyApplied: number; error?: string };
      sync?: { synced: boolean; error?: string };
      error?: string;
    }>('/api/admin/supabase-migrations/run', { method: 'POST' }),

  getSupabaseManagementStatus: () =>
    apiJson<{
      ok: boolean;
      status: {
        configured: boolean;
        synced: boolean;
        projectRef: string;
        databaseUrlConfigured: boolean;
        mismatchDiagnostic: string | null;
        lastSyncAt: string | null;
        lastSyncError: string | null;
        lastMigrationError: string | null;
        tables: Array<{ table: string; exists: boolean; rowsCount?: number; error?: string }>;
        missingTablesCount: number;
        localInventory: {
          sites: number;
          users: number;
          plans: number;
          creditPacks: number;
          paidServices: number;
          publicPages: number;
          keywords: number;
          audits: number;
          agencyClients: number;
          localBranches: number;
          paymentTransactions: number;
          b2MediaAssetsExcluded: number;
          base64BlockedCount: number;
          approxPayloadBytes: number;
        };
      };
      sqlScript: string;
    }>('/api/admin/supabase/status'),

  adminGetServerEnvOverview: (vaultToken?: string | null) =>
    apiJson<ServerEnvOverviewResponse>('/api/admin/server-env-overview', {
      headers: getVaultHeaders(vaultToken),
    }),

  adminGetSecurityPolicy: () =>
    apiJson<AdminSecurityPolicyResponse>('/api/admin/security-policy', {
      headers: getVaultHeaders(),
    }),

  adminUpdateSecurityPolicy: (patch: Partial<SecurityPolicyConfig>) =>
    apiJson<{
      ok: boolean;
      policy: SecurityPolicyConfig;
      vaultStatus: AdminServersVaultStatus;
      testAccounts?: TestAccountsAvailability;
      syncWarning?: string;
    }>('/api/admin/security-policy', {
      method: 'PATCH',
      headers: getVaultHeaders(),
      body: JSON.stringify(patch),
    }),

  adminAddBlockedEmailDomain: (domain: string) =>
    apiJson<{ ok: boolean; blockedEmailDomains: string[] }>('/api/admin/security-policy/blocked-domains', {
      method: 'POST',
      body: JSON.stringify({ domain }),
    }),

  adminRemoveBlockedEmailDomain: (domain: string) =>
    apiJson<{ ok: boolean; blockedEmailDomains: string[] }>(
      `/api/admin/security-policy/blocked-domains/${encodeURIComponent(domain)}`,
      { method: 'DELETE' }
    ),

  adminSendTestOtp: (payload: { email?: string; lang: Lang }) =>
    apiJson<{
      ok: boolean;
      challengeId: string;
      otpLength: number;
      expiresInSec: number;
      maskedEmail: string;
      provider: string;
      sandboxCode?: string;
    }>('/api/admin/security-policy/test-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminGetServersVaultStatus: (vaultToken?: string | null) =>
    apiJson<{ ok: boolean; status: AdminServersVaultStatus }>('/api/admin/servers-vault/status', {
      headers: getVaultHeaders(vaultToken),
    }),

  adminClaimServersVaultPassword: (newPassword: string) =>
    apiJson<{ ok: boolean; status: AdminServersVaultStatus }>('/api/admin/servers-vault/claim-password', {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),

  adminChangeServersVaultPassword: (payload: { currentPassword?: string; newPassword: string }) =>
    apiJson<{ ok: boolean; status: AdminServersVaultStatus }>('/api/admin/servers-vault/change-password', {
      method: 'POST',
      headers: getVaultHeaders(),
      body: JSON.stringify(payload),
    }),

  adminRequestServersVaultUnlock: (payload: { password?: string; lang: Lang }) =>
    apiJson<{
      ok: boolean;
      step: 'unlocked' | 'otp_required';
      token?: string;
      expiresAtIso?: string;
      challengeId?: string;
      otpLength?: number;
      expiresInSec?: number;
      resendCooldownSec?: number;
      maskedEmail?: string;
      provider?: string;
      sandboxCode?: string;
    }>('/api/admin/servers-vault/request-unlock', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminResendServersVaultOtp: (payload: { challengeId: string; lang: Lang }) =>
    apiJson<{
      ok: boolean;
      expiresInSec: number;
      resendCooldownSec: number;
      otpLength: number;
      sandboxCode?: string;
    }>('/api/admin/servers-vault/resend-unlock-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminVerifyServersVaultOtp: (payload: { challengeId: string; code: string; lang: Lang }) =>
    apiJson<{ ok: boolean; token: string; expiresAtIso: string }>('/api/admin/servers-vault/verify-unlock', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminLockServersVault: () =>
    apiJson<{ ok: boolean; status: AdminServersVaultStatus }>('/api/admin/servers-vault/lock', {
      method: 'POST',
    }),

  syncAllToSupabase: (opts?: { excludeMedia?: boolean; runMigrations?: boolean }) =>
    apiJson<{
      ok: boolean;
      migration?: { ok: boolean; dbConfigured: boolean; newlyApplied: number; error?: string };
      sync: {
        ok: boolean;
        synced: boolean;
        payloadBytes: number;
        base64BlockedTotal?: number;
        base64BlockedThisRun?: number;
        excludedMediaCount: number;
        error?: string;
      };
      status: {
        configured: boolean;
        synced: boolean;
        projectRef: string;
        databaseUrlConfigured: boolean;
        mismatchDiagnostic: string | null;
        lastSyncAt: string | null;
        lastSyncError: string | null;
        lastMigrationError: string | null;
        tables: Array<{ table: string; exists: boolean; rowsCount?: number; error?: string }>;
        missingTablesCount: number;
        localInventory: {
          sites: number;
          users: number;
          plans: number;
          creditPacks: number;
          paidServices: number;
          publicPages: number;
          keywords: number;
          audits: number;
          agencyClients: number;
          localBranches: number;
          paymentTransactions: number;
          b2MediaAssetsExcluded: number;
          base64BlockedCount: number;
          approxPayloadBytes: number;
        };
      };
    }>('/api/admin/supabase/sync-all', {
      method: 'POST',
      body: JSON.stringify(opts || { excludeMedia: true, runMigrations: true }),
    }),

  updatePlanConfig: (
    code: PlanCode,
    patch: Partial<
      Pick<
        PlanConfig,
        | 'name'
        | 'audience'
        | 'priceMonthlyLabel'
        | 'priceAnnualLabel'
        | 'annualDiscountPercent'
        | 'annualBillingEnabled'
        | 'highlighted'
        | 'features'
        | 'sitesLimit'
        | 'crawlUrlsPerMonth'
        | 'eventsPerMonth'
        | 'keywordsLimit'
        | 'storageB2Gb'
        | 'creditsIncluded'
        | 'competitiveWatchEnabled'
        | 'competitorsLimit'
        | 'manualSemanticInjectionEnabled'
        | 'autoSemanticInjectionEnabled'
        | 'autoInjectionMonthlyLimit'
      >
    >
  ) =>
    apiJson<{ ok: boolean; plan: PlanConfig; plans: PlanConfig[]; syncWarning?: string }>(`/api/admin/plans/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getBillingEntitlements: () =>
    apiJson<{
      ok: boolean;
      planCode: PlanCode;
      entitlements: PlanFeatureEntitlement[];
      featureCatalog: PlanFeatureCatalogItem[];
    }>('/api/billing/entitlements'),

  getAdminPlanFeatures: () =>
    apiJson<{
      ok: boolean;
      featureCatalog: PlanFeatureCatalogItem[];
      plans: PlanConfig[];
      featureFlags: Record<string, boolean>;
    }>('/api/admin/plan-features'),

  saveAdminPlanFeature: (payload: {
    id?: string;
    key?: string;
    category: PlanFeatureCategory;
    type: PlanFeatureType;
    labelFr: string;
    labelEn?: string;
    descriptionFr?: string;
    descriptionEn?: string;
    unitFr?: string;
    unitEn?: string;
    tierOptionsFr?: string[];
    tierOptionsEn?: string[];
    badge?: PlanFeatureBadge;
    linkedFlagKey?: string;
    estimatedUnitCostUsd?: number;
    promoStartsAt?: string;
    promoEndsAt?: string;
    promoLabelFr?: string;
    promoLabelEn?: string;
    grandfatherExisting?: boolean;
    showOnCard?: boolean;
    showInComparison?: boolean;
    archived?: boolean;
    order?: number;
    allocations?: Partial<Record<PlanCode, Partial<PlanFeatureAllocation>>>;
  }) =>
    apiJson<{
      ok: boolean;
      item: PlanFeatureCatalogItem;
      featureCatalog: PlanFeatureCatalogItem[];
      plans: PlanConfig[];
      syncWarning?: string;
    }>(payload.id ? `/api/admin/plan-features/${encodeURIComponent(payload.id)}` : '/api/admin/plan-features', {
      method: payload.id ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    }),

  bulkUpdatePlanFeatureMatrix: (payload: {
    packId?: string;
    updates?: Array<{
      id: string;
      order?: number;
      badge?: PlanFeatureBadge;
      showOnCard?: boolean;
      showInComparison?: boolean;
      archived?: boolean;
      allocations?: Partial<Record<PlanCode, PlanFeatureAllocation>>;
    }>;
  }) =>
    apiJson<{
      ok: boolean;
      featureCatalog: PlanFeatureCatalogItem[];
      plans: PlanConfig[];
      syncWarning?: string;
    }>('/api/admin/plan-features/matrix/bulk', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAdminPlanFeature: (id: string) =>
    apiJson<{
      ok: boolean;
      featureCatalog: PlanFeatureCatalogItem[];
      plans: PlanConfig[];
      syncWarning?: string;
    }>(`/api/admin/plan-features/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  importAdminPlanFeaturePresets: (keys?: string[]) =>
    apiJson<{
      ok: boolean;
      importedCount: number;
      featureCatalog: PlanFeatureCatalogItem[];
      plans: PlanConfig[];
      syncWarning?: string;
    }>('/api/admin/plan-features/import-presets', {
      method: 'POST',
      body: JSON.stringify({ keys }),
    }),

  cloneAdminPlanFeatures: (sourcePlan: PlanCode, targetPlan: PlanCode) =>
    apiJson<{
      ok: boolean;
      featureCatalog: PlanFeatureCatalogItem[];
      plans: PlanConfig[];
      syncWarning?: string;
    }>('/api/admin/plan-features/clone-plan', {
      method: 'POST',
      body: JSON.stringify({ sourcePlan, targetPlan }),
    }),

  updateCreditPacks: (packs: CreditPackConfig[]) =>
    apiJson<{ ok: boolean; creditPacks: CreditPackConfig[]; syncWarning?: string }>('/api/admin/billing/packs', {
      method: 'PATCH',
      body: JSON.stringify({ packs }),
    }),

  updatePaidService: (
    id: string,
    patch: Partial<
      Pick<
        PaidServiceConfig,
        'labelFr' | 'labelEn' | 'descriptionFr' | 'descriptionEn' | 'billingMode' | 'priceUsd' | 'creditsCost' | 'enabled'
      >
    >
  ) =>
    apiJson<{ ok: boolean; service: PaidServiceConfig; paidServices: PaidServiceConfig[]; syncWarning?: string }>(
      `/api/admin/billing/services/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  setOrganizationPlan: (planCode: PlanCode) =>
    apiJson<{ ok: boolean; organization: Organization; syncWarning?: string }>('/api/admin/organization/plan', {
      method: 'PATCH',
      body: JSON.stringify({ planCode }),
    }),

  adjustCredits: (delta: number, reason: string) =>
    apiJson<{ ok: boolean; organization: Organization; tx: CreditTransaction; syncWarning?: string }>('/api/admin/credits/adjust', {
      method: 'POST',
      body: JSON.stringify({ delta, reason }),
    }),

  getMemberships: () =>
    apiJson<{ ok: boolean; source: string; memberships: MembershipRecord[] }>('/api/admin/memberships'),

  updateMembershipRole: (id: string, role: MembershipRecord['role']) =>
    apiJson<{ ok: boolean; error?: string }>(`/api/admin/memberships/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  disassociateSiteLinks: (siteId: string) =>
    apiJson<{ ok: boolean; site: SiteRecord; syncWarning?: string }>('/api/admin/account-links/disassociate', {
      method: 'POST',
      body: JSON.stringify({ siteId }),
    }),

  queryAnalyticsAi: (siteId: string, question: string, lang: 'fr' | 'en') =>
    apiJson<{ ok: boolean; answer: string; sqlSummary: string; dataSource: 'observed_tracker'; model: string }>(
      '/api/ai/analytics-query',
      { method: 'POST', body: JSON.stringify({ siteId, question, lang }) }
    ),

  addGeoMention: (payload: {
    siteId: string;
    engine: GeoMentionRecord['engine'];
    query: string;
    brandMentioned: boolean;
    citedUrl?: string;
    citationPosition?: number;
    sentiment?: GeoMentionRecord['sentiment'];
  }) => apiJson<{ ok: boolean; mention: GeoMentionRecord }>('/api/innovations/geo', { method: 'POST', body: JSON.stringify(payload) }),

  rollbackDiffGuard: (guardId: string) =>
    apiJson<{ ok: boolean; guard: SeoDiffGuardRecord }>(`/api/innovations/diff-guard/${encodeURIComponent(guardId)}/rollback`, {
      method: 'POST',
    }),

  getFeexPayConfig: () =>
    apiJson<{
      ok: boolean;
      configured: boolean;
      mode: 'sandbox' | 'live';
      apiKeyConfigured: boolean;
      shopIdConfigured: boolean;
      webhookSecretConfigured: boolean;
      fxRateXof?: number;
      fxRateXaf?: number;
      requiredEnvVars: string[];
      countries: Array<{
        code: 'BJ' | 'TG' | 'CI' | 'SN' | 'BF' | 'CG' | 'INTL';
        flag: string;
        labelFr: string;
        labelEn: string;
        dialPrefix: string;
        currency: 'XOF' | 'XAF';
      }>;
      operators: Array<{
        id: string;
        country: 'BJ' | 'TG' | 'CI' | 'SN' | 'BF' | 'CG' | 'INTL';
        name: string;
        shortName: string;
        endpointSlug: string;
        currency: 'XOF' | 'XAF';
        flow: 'push_ussd' | 'redirect_url';
        dialPrefix: string;
        phoneHint: string;
        minAmount: number;
        maxAmount: number;
        accentHex: string;
        instructionFr: string;
        instructionEn: string;
      }>;
    }>('/api/payments/feexpay/config'),

  initiateFeexPayPayment: (payload: {
    kind: 'subscription' | 'credits_pack' | 'expert_mission' | 'service_purchase' | 'addon_purchase';
    planCode?: PlanCode;
    billingCycle?: 'monthly' | 'annual';
    creditsAmount?: number;
    missionId?: string;
    serviceId?: string;
    addonFeatureId?: string;
    operatorId: string;
    phoneNumber?: string;
    idempotencyKey?: string;
    firstName?: string;
    lastName?: string;
    customerName?: string;
    customerEmail?: string;
    otp?: string;
    company?: string;
  }) =>
    apiJson<{
      ok: boolean;
      duplicate?: boolean;
      configured: boolean;
      mode: 'sandbox' | 'live';
      reference?: string;
      paymentUrl?: string;
      remoteStatus?: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'CANCELLED';
      amountXof?: number;
      amountUsd?: number;
      transaction?: PaymentTransactionRecord;
      message?: string;
      error?: string;
    }>('/api/payments/feexpay/initiate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkFeexPayPaymentStatus: (txId: string) =>
    apiJson<{
      ok: boolean;
      remoteStatus: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'CANCELLED' | 'UNKNOWN';
      reason?: string;
      transaction: PaymentTransactionRecord;
    }>(`/api/payments/feexpay/status/${encodeURIComponent(txId)}`),

  createPaymentCheckout: (payload: {
    provider: PaymentProvider;
    kind?: 'subscription' | 'credits_pack' | 'service_purchase' | 'addon_purchase';
    planCode?: PlanCode;
    billingCycle?: 'monthly' | 'annual';
    serviceId?: string;
    addonFeatureId?: string;
    creditsAmount?: number;
    amountUsd: number;
    currency?: PaymentTransactionRecord['currency'];
    idempotencyKey: string;
    walletAddress?: string;
    txHash?: string;
    bankProofNote?: string;
  }) =>
    apiJson<{ ok: boolean; duplicate: boolean; transaction: PaymentTransactionRecord }>('/api/payments/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminPaymentAction: (txId: string, status: PaymentStatus) =>
    apiJson<{ ok: boolean; duplicate: boolean; transaction: PaymentTransactionRecord }>(
      `/api/admin/payments/${encodeURIComponent(txId)}/action`,
      { method: 'POST', body: JSON.stringify({ status }) }
    ),

  downloadProtectedFile: async (url: string, fallbackFilename: string): Promise<void> => {
    const token = getInMemoryAccessToken();
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error((errData as { error?: string }).error || `HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fallbackFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  },

  // --- Official Google PageSpeed v5 + Deep Image Audit + Scheduled Audits ---
  runPageSpeedAudit: (payload: { siteId?: string; url?: string; strategy?: 'mobile' | 'desktop' | 'both' }) =>
    apiJson<{ ok: boolean; url: string; mobile: PageSpeedStrategyResult | null; desktop: PageSpeedStrategyResult | null }>(
      '/api/audit/pagespeed',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  runImageAudit: (payload: { siteId?: string; url?: string }) =>
    apiJson<{ ok: boolean; report: ImageAuditReport }>('/api/audit/images', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getScheduledAudits: (siteId?: string) =>
    apiJson<{ ok: boolean; scheduledAudits: ScheduledAuditRecord[] }>(
      siteId ? `/api/audits/scheduled?siteId=${encodeURIComponent(siteId)}` : '/api/audits/scheduled'
    ),

  createScheduledAudit: (payload: {
    siteId: string;
    label: string;
    kind: ScheduledAuditKind;
    strategy: 'mobile' | 'desktop' | 'both';
    frequency: ScheduledAuditFrequency;
    scheduledAt: string;
    timezone: string;
    alertDropThresholdPts: number;
  }) =>
    apiJson<{ ok: boolean; scheduledAudit: ScheduledAuditRecord }>('/api/audits/scheduled', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateScheduledAudit: (id: string, patch: Partial<ScheduledAuditRecord>) =>
    apiJson<{ ok: boolean; scheduledAudit: ScheduledAuditRecord }>(`/api/audits/scheduled/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteScheduledAudit: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/audits/scheduled/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  runScheduledAuditNow: (id: string) =>
    apiJson<{ ok: boolean; scheduledAudit: ScheduledAuditRecord }>(
      `/api/audits/scheduled/${encodeURIComponent(id)}/run-now`,
      { method: 'POST' }
    ),

  // --- Agency Pro White-Label Suite ---
  getAgencyProfile: () => apiJson<{ ok: boolean; profile: AgencyProfileConfig }>('/api/agency/profile'),

  updateAgencyProfile: (patch: Partial<AgencyProfileConfig>) =>
    apiJson<{ ok: boolean; profile: AgencyProfileConfig }>('/api/agency/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  createAgencyClient: (payload: Partial<AgencyClient>) =>
    apiJson<{ ok: boolean; client: AgencyClient }>('/api/agency/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAgencyClient: (id: string, patch: Partial<AgencyClient>) =>
    apiJson<{ ok: boolean; client: AgencyClient }>(`/api/agency/clients/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteAgencyClient: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/agency/clients/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getAgencyClientPortalLink: (id: string) =>
    apiJson<{ ok: boolean; clientId: string; token: string; path: string }>(
      `/api/agency/clients/${encodeURIComponent(id)}/portal-link`
    ),

  getAgencyQuotes: () => apiJson<{ ok: boolean; quotes: AgencyQuoteRecord[] }>('/api/agency/quotes'),

  createAgencyQuote: (payload: {
    clientId: string;
    currency: string;
    validUntil: string;
    lines: AgencyDocumentLine[];
    clauses?: string;
    notes?: string;
  }) =>
    apiJson<{ ok: boolean; quote: AgencyQuoteRecord }>('/api/agency/quotes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAgencyQuote: (id: string, patch: Partial<AgencyQuoteRecord>) =>
    apiJson<{ ok: boolean; quote: AgencyQuoteRecord }>(`/api/agency/quotes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteAgencyQuote: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/agency/quotes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  convertQuoteToInvoice: (id: string) =>
    apiJson<{ ok: boolean; invoice: AgencyInvoiceRecord }>(`/api/agency/quotes/${encodeURIComponent(id)}/convert`, {
      method: 'POST',
    }),

  getAgencyInvoices: () => apiJson<{ ok: boolean; invoices: AgencyInvoiceRecord[] }>('/api/agency/invoices'),

  createAgencyInvoice: (payload: {
    clientId: string;
    currency: string;
    dueDate: string;
    lines: AgencyDocumentLine[];
    clauses?: string;
    notes?: string;
  }) =>
    apiJson<{ ok: boolean; invoice: AgencyInvoiceRecord }>('/api/agency/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAgencyInvoice: (id: string, patch: Partial<AgencyInvoiceRecord>) =>
    apiJson<{ ok: boolean; invoice: AgencyInvoiceRecord }>(`/api/agency/invoices/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteAgencyInvoice: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/agency/invoices/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getAgencyTeam: () => apiJson<{ ok: boolean; team: AgencyTeamMember[] }>('/api/agency/team'),

  createAgencyTeamMember: (payload: {
    fullName: string;
    email: string;
    role: AgencyTeamMember['role'];
    assignedClientIds: string[];
    salaryMonthlyUsd?: number;
    commissionRatePct?: number;
    payoutMethod?: string;
  }) =>
    apiJson<{ ok: boolean; member: AgencyTeamMember }>('/api/agency/team', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAgencyTeamMember: (id: string, patch: Partial<AgencyTeamMember>) =>
    apiJson<{ ok: boolean; member: AgencyTeamMember }>(`/api/agency/team/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteAgencyTeamMember: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/agency/team/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getAgencyPayouts: () => apiJson<{ ok: boolean; payouts: AgencyPayoutRecord[] }>('/api/agency/payouts'),

  createAgencyPayout: (payload: {
    memberId: string;
    periodLabel: string;
    baseSalaryUsd?: number;
    commissionUsd?: number;
    bonusUsd?: number;
    currency?: string;
    status?: 'scheduled' | 'paid' | 'cancelled';
    notes?: string;
  }) =>
    apiJson<{ ok: boolean; payout: AgencyPayoutRecord }>('/api/agency/payouts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAgencyPayoutStatus: (id: string, status: 'scheduled' | 'paid' | 'cancelled') =>
    apiJson<{ ok: boolean; payout: AgencyPayoutRecord }>(`/api/agency/payouts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteAgencyPayout: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/agency/payouts/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // --- Autonomous Local SEO Suite (Zero Google Business Dependency) ---
  getLocalSuite: (siteId: string) =>
    apiJson<{
      ok: boolean;
      siteId: string;
      branches: LocalBranchRecord[];
      pages: LocalPageRecord[];
      reviews: LocalReviewRecord[];
      citations: LocalCitationRecord[];
      gridRanks?: Record<string, number | null>;
    }>(`/api/local/suite?siteId=${encodeURIComponent(siteId)}`),

  saveLocalGridRanks: (siteId: string, gridRanks: Record<string, number | null>) =>
    apiJson<{ ok: boolean; siteId: string; gridRanks: Record<string, number | null> }>('/api/local/grid', {
      method: 'PUT',
      body: JSON.stringify({ siteId, gridRanks }),
    }),

  createLocalBranch: (payload: Partial<LocalBranchRecord> & { siteId: string; name: string; city: string }) =>
    apiJson<{ ok: boolean; branch: LocalBranchRecord }>('/api/local/branches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLocalBranch: (id: string, patch: Partial<LocalBranchRecord>) =>
    apiJson<{ ok: boolean; branch: LocalBranchRecord }>(`/api/local/branches/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteLocalBranch: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/local/branches/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createLocalPage: (payload: Partial<LocalPageRecord> & { siteId: string; city: string; targetKeyword: string }) =>
    apiJson<{ ok: boolean; page: LocalPageRecord }>('/api/local/pages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLocalPage: (id: string, patch: Partial<LocalPageRecord>) =>
    apiJson<{ ok: boolean; page: LocalPageRecord }>(`/api/local/pages/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteLocalPage: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/local/pages/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createLocalReview: (payload: {
    siteId: string;
    branchId: string;
    authorName: string;
    rating: number;
    source: LocalReviewRecord['source'];
    comment: string;
  }) =>
    apiJson<{ ok: boolean; review: LocalReviewRecord }>('/api/local/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replyLocalReview: (id: string, reply: string) =>
    apiJson<{ ok: boolean; review: LocalReviewRecord }>(`/api/local/reviews/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply }),
    }),

  deleteLocalReview: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/local/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createLocalCitation: (payload: Partial<LocalCitationRecord> & { siteId: string; directoryName: string }) =>
    apiJson<{ ok: boolean; citation: LocalCitationRecord }>('/api/local/citations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLocalCitation: (id: string, patch: Partial<LocalCitationRecord>) =>
    apiJson<{ ok: boolean; citation: LocalCitationRecord }>(`/api/local/citations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteLocalCitation: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/local/citations/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // --- Genuis Fix Engine (3 Tiers + Anti-Regression + A/B + Experts + Universal Deploy) ---
  getFixEngineGuidelines: () =>
    apiJson<{ ok: boolean; guidelines: GoogleGuidelineRef[] }>('/api/fix-engine/guidelines'),

  getFixEngineState: (siteId?: string, allMissions = false) => {
    const params = new URLSearchParams();
    if (siteId) params.set('siteId', siteId);
    if (allMissions) params.set('allMissions', 'true');
    const qs = params.toString();
    return apiJson<{ ok: boolean } & FixEngineStatePayload>(`/api/fix-engine/state${qs ? `?${qs}` : ''}`);
  },

  ensureIssueFix: (siteId: string, issueId: string) =>
    apiJson<{ ok: boolean; item: FixItemRecord }>('/api/fix-engine/ensure-issue-fix', {
      method: 'POST',
      body: JSON.stringify({ siteId, issueId }),
    }),

  generateStandardFixes: (siteId: string) =>
    apiJson<{ ok: boolean; generatedCount: number; items: FixItemRecord[] }>('/api/fix-engine/generate-standard', {
      method: 'POST',
      body: JSON.stringify({ siteId }),
    }),

  generateStudioFix: (payload: { itemId: string; includeVisual?: boolean; lang?: Lang }) =>
    apiJson<{ ok: boolean; item: FixItemRecord; creditsCharged: number; creditsBalance: number }>(
      '/api/fix-engine/generate-studio',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  batchGenerateAiFixes: (payload: { siteId: string; itemIds: string[]; includeVisual?: boolean; lang?: Lang }) =>
    apiJson<{
      ok: boolean;
      processedCount: number;
      items: FixItemRecord[];
      creditsCharged: number;
      creditsBalance: number;
    }>('/api/fix-engine/batch-ai', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyFixLive: (itemId: string, lang: Lang = 'fr') =>
    apiJson<{
      ok: boolean;
      item: FixItemRecord;
      verification: NonNullable<FixItemRecord['liveVerification']>;
    }>('/api/fix-engine/verify-live', {
      method: 'POST',
      body: JSON.stringify({ itemId, lang }),
    }),

  selectFixVariant: (itemId: string, variantId: string) =>
    apiJson<{ ok: boolean; item: FixItemRecord }>(`/api/fix-engine/items/${encodeURIComponent(itemId)}/select-variant`, {
      method: 'POST',
      body: JSON.stringify({ variantId }),
    }),

  applyFixItem: (itemId: string, customAfterValue?: string, lang: Lang = 'fr') =>
    apiJson<{ ok: boolean; item: FixItemRecord }>(`/api/fix-engine/items/${encodeURIComponent(itemId)}/apply`, {
      method: 'POST',
      body: JSON.stringify(customAfterValue ? { customAfterValue, lang } : { lang }),
    }),

  rollbackFixItem: (itemId: string) =>
    apiJson<{ ok: boolean; item: FixItemRecord }>(`/api/fix-engine/items/${encodeURIComponent(itemId)}/rollback`, {
      method: 'POST',
    }),

  batchApplyFixes: (siteId: string, itemIds: string[]) =>
    apiJson<{ ok: boolean; appliedCount: number; appliedIds: string[] }>('/api/fix-engine/batch-apply', {
      method: 'POST',
      body: JSON.stringify({ siteId, itemIds }),
    }),

  lockFixBaseline: (siteId: string) =>
    apiJson<{ ok: boolean; baseline: SiteSeoBaseline; regressions: RegressionAlert[] }>('/api/fix-engine/baseline', {
      method: 'POST',
      body: JSON.stringify({ siteId }),
    }),

  createTitleExperiment: (payload: {
    siteId: string;
    targetUrl: string;
    variantA: string;
    variantB: string;
    durationDays?: number;
  }) =>
    apiJson<{ ok: boolean; experiment: TitleExperimentRecord }>('/api/fix-engine/experiments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTitleExperiment: (
    id: string,
    payload: Partial<Pick<TitleExperimentRecord, 'status' | 'clicksA' | 'impressionsA' | 'clicksB' | 'impressionsB'>>
  ) =>
    apiJson<{ ok: boolean; experiment: TitleExperimentRecord }>(`/api/fix-engine/experiments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createExpertMission: (payload: {
    siteId: string;
    scope: ExpertMissionScope;
    issueIds?: string[];
    fixIds?: string[];
    note?: string;
    accessVault?: {
      channels: string[];
      loginUrl?: string;
      username?: string;
      secret?: string;
      extraNotes?: string;
      tempAccountConfirmed?: boolean;
    };
  }) =>
    apiJson<{ ok: boolean; mission: ExpertMissionRecord }>('/api/fix-engine/expert-missions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revealMissionVault: (missionId: string) =>
    apiJson<{
      ok: boolean;
      vault: {
        channels?: string[];
        loginUrl?: string;
        username?: string;
        secret?: string;
        extraNotes?: string;
      };
    }>(`/api/fix-engine/expert-missions/${encodeURIComponent(missionId)}/reveal-vault`, {
      method: 'POST',
    }),

  purgeMissionVault: (missionId: string) =>
    apiJson<{ ok: boolean; mission: ExpertMissionRecord }>(`/api/fix-engine/expert-missions/${encodeURIComponent(missionId)}/purge-vault`, {
      method: 'POST',
    }),

  updateExpertMission: (
    id: string,
    payload: {
      clientNote?: string;
      status?: ExpertMissionStatus;
      assignedExpertName?: string;
      videoSummaryUrl?: string;
      verifyJ30?: boolean;
    }
  ) =>
    apiJson<{ ok: boolean; mission: ExpertMissionRecord }>(`/api/fix-engine/expert-missions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getDeployPack: (siteId: string, platform: FixDeployPlatform) =>
    apiJson<{ ok: boolean; pack: UniversalDeployPack }>(
      `/api/fix-engine/deploy-pack?siteId=${encodeURIComponent(siteId)}&platform=${encodeURIComponent(platform)}`
    ),

  // --- Real Search Control Endpoints (SSRF-safe) ---
  inspectSearchUrl: (siteId: string, url: string) =>
    apiJson<{
      ok: boolean;
      result: {
        url: string;
        checkedAt: string;
        responseTimeMs: number;
        httpResponseCode: number;
        title: string;
        robotsMeta: string;
        canonicalUrl: string;
        canonicalStatus: 'declared_and_matched' | 'missing_canonical';
        mobileUsability: 'usable_mobile' | 'mobile_issues';
        indexStatus: 'indexed_and_live' | 'noindex_detected' | 'error_404';
        structuredData: Array<{ type: string; valid: boolean; itemsFound: number; errorsCount: number }>;
        actionSuggested: string;
      };
    }>('/api/search-control/inspect-url', {
      method: 'POST',
      body: JSON.stringify({ siteId, url }),
    }),

  testRobotsTxt: (siteId: string, path: string) =>
    apiJson<{
      ok: boolean;
      robotsUrl: string;
      found: boolean;
      httpStatus: number;
      allowed: boolean;
      rule: string;
      sitemaps: string[];
    }>('/api/search-control/test-robots', {
      method: 'POST',
      body: JSON.stringify({ siteId, path }),
    }),

  getSearchSitemaps: (siteId: string) =>
    apiJson<{ ok: boolean; sitemaps: SearchSitemapRecord[] }>(
      `/api/search-control/sitemaps?siteId=${encodeURIComponent(siteId)}`
    ),

  addSearchSitemap: (siteId: string, url: string) =>
    apiJson<{ ok: boolean; sitemap: SearchSitemapRecord; sitemaps: SearchSitemapRecord[] }>(
      '/api/search-control/sitemaps',
      {
        method: 'POST',
        body: JSON.stringify({ siteId, url }),
      }
    ),

  deleteSearchSitemap: (id: string, siteId: string) =>
    apiJson<{ ok: boolean; sitemaps: SearchSitemapRecord[] }>(
      `/api/search-control/sitemaps/${encodeURIComponent(id)}?siteId=${encodeURIComponent(siteId)}`,
      { method: 'DELETE' }
    ),

  getAnalyticsFunnel: (siteId: string) =>
    apiJson<{ ok: boolean; siteId: string; steps: string[] }>(
      `/api/analytics/funnel?siteId=${encodeURIComponent(siteId)}`
    ),

  saveAnalyticsFunnel: (siteId: string, steps: string[]) =>
    apiJson<{ ok: boolean; siteId: string; steps: string[] }>('/api/analytics/funnel', {
      method: 'PUT',
      body: JSON.stringify({ siteId, steps }),
    }),

  rotateWordPressCredentials: (siteId: string) =>
    apiJson<{
      ok: boolean;
      siteId: string;
      siteKey: string;
      keyId: string;
      secret: string;
      updatedAt: string;
      notice: string;
    }>(`/api/sites/${encodeURIComponent(siteId)}/wordpress-credentials`, {
      method: 'POST',
    }),

  revokeWordPressCredentials: (siteId: string) =>
    apiJson<{ ok: boolean; siteId: string; revoked: boolean }>(
      `/api/sites/${encodeURIComponent(siteId)}/wordpress-credentials`,
      { method: 'DELETE' }
    ),

  getWordPressLiveStatus: (opts?: { siteId?: string; days?: number }) => {
    const qs = new URLSearchParams();
    if (opts?.siteId) qs.set('siteId', opts.siteId);
    if (opts?.days) qs.set('days', String(opts.days));
    const q = qs.toString();
    return apiJson<{ ok: boolean } & import('../../shared/types').WordPressLiveStatusPayload>(
      `/api/integrations/wordpress/live${q ? `?${q}` : ''}`
    );
  },

  pingWordPressLive: (siteId: string) =>
    apiJson<{
      ok: boolean;
      siteId: string;
      httpStatus: number | null;
      snippetDetected: boolean;
      wpJsonDetected: boolean;
      probeNote: string;
      event: import('../../shared/types').LifecycleEventRecord;
    }>('/api/integrations/wordpress/live-ping', {
      method: 'POST',
      body: JSON.stringify({ siteId }),
    }),

  fetchAuditScreenshots: (url: string, options?: { forceRefresh?: boolean; siteId?: string }) =>
    apiJson<{
      ok: boolean;
      source: 'cloud_browser' | 'extension_dom' | 'pagespeed_live' | 'unavailable';
      provider?: 'browserless' | 'cloudflare' | 'custom_endpoint' | 'pagespeed_fallback';
      desktopScreenshotUrl?: string;
      mobileScreenshotUrl?: string;
      desktopScreenshotDataUrl?: string;
      mobileScreenshotDataUrl?: string;
      desktopViewport?: { width: number; height: number };
      mobileViewport?: { width: number; height: number };
      annotations?: import('../../shared/types').VisualXrayAnnotation[];
      engineStatus?: import('../../shared/types').VisualXrayEngineStatus;
    }>('/api/audit/screenshot', {
      method: 'POST',
      body: JSON.stringify({ url, forceRefresh: options?.forceRefresh, siteId: options?.siteId }),
    }),

  getVisualXrayStatus: () =>
    apiJson<{ ok: boolean; status: import('../../shared/types').VisualXrayEngineStatus }>(
      '/api/audit/visual-xray/status'
    ),

  getAudienceSurveys: (siteId: string) =>
    apiJson<{ ok: boolean; responses: import('../../shared/types').AudienceSurveyResponse[] }>(
      `/api/analytics/surveys?siteId=${encodeURIComponent(siteId)}`
    ),

  auditYouTube: (url: string) =>
    apiJson<{ ok: boolean; youtubeReport: YouTubeAuditResult }>('/api/audit/youtube', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  getLinkProspects: (siteId: string) =>
    apiJson<{ ok: boolean; prospects: LinkProspectRecord[] }>(
      `/api/link-prospects?siteId=${encodeURIComponent(siteId)}`
    ),

  createLinkProspect: (input: {
    siteId: string;
    domain: string;
    pageUrl?: string;
    contactName?: string;
    contactEmail?: string;
    anchorPlanned?: string;
    status?: LinkProspectRecord['status'];
    source?: LinkProspectRecord['source'];
    notes?: string;
  }) =>
    apiJson<{ ok: boolean; prospect: LinkProspectRecord; prospects: LinkProspectRecord[] }>(
      '/api/link-prospects',
      { method: 'POST', body: JSON.stringify(input) }
    ),

  updateLinkProspect: (
    id: string,
    patch: {
      siteId: string;
      status?: LinkProspectRecord['status'];
      anchorPlanned?: string;
      contactName?: string;
      contactEmail?: string;
      notes?: string;
    }
  ) =>
    apiJson<{ ok: boolean; prospect: LinkProspectRecord; prospects: LinkProspectRecord[] }>(
      `/api/link-prospects/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    ),

  deleteLinkProspect: (id: string, siteId: string) =>
    apiJson<{ ok: boolean; prospects: LinkProspectRecord[] }>(
      `/api/link-prospects/${encodeURIComponent(id)}?siteId=${encodeURIComponent(siteId)}`,
      { method: 'DELETE' }
    ),

  getExtensionInfo: () =>
    apiJson<{
      ok: boolean;
      version: string;
      releasedAt: string;
      browsers: string[];
      chromium: { filename: string; sizeBytes: number; sha256: string; downloadUrl: string };
      firefox: { filename: string; sizeBytes: number; sha256: string; downloadUrl: string };
      features: string[];
    }>('/api/public/extension-info'),

  submitLifecycleFeedback: (payload: {
    product: LifecycleProduct;
    eventType: LifecycleEventType;
    instanceId: string;
    userEmail?: string;
    siteKey?: string;
    siteDomain?: string;
    browser?: string;
    pluginVersion?: string;
    actionName?: string;
    reasonPhase?: 'activate' | 'deactivate' | 'uninstall';
    reasonCode?: string;
    reasonText?: string;
    source?: 'server_download' | 'wp_plugin' | 'browser_ext' | 'feedback_page';
  }) =>
    apiJson<{ ok: boolean; id: string }>('/api/telemetry/lifecycle', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminLifecycleAnalytics: (
    product: LifecycleProduct,
    opts?: { days?: number; status?: string; eventType?: string; version?: string; browser?: string; search?: string }
  ) => {
    const qs = new URLSearchParams();
    if (opts?.days) qs.set('days', String(opts.days));
    if (opts?.status) qs.set('status', opts.status);
    if (opts?.eventType) qs.set('eventType', opts.eventType);
    if (opts?.version) qs.set('version', opts.version);
    if (opts?.browser) qs.set('browser', opts.browser);
    if (opts?.search) qs.set('search', opts.search);
    return apiJson<{ ok: boolean } & LifecycleAnalyticsPayload>(
      `/api/admin/lifecycle/${encodeURIComponent(product)}?${qs.toString()}`
    );
  },

  exportAdminLifecycleCsv: async (product: LifecycleProduct, days = 365): Promise<Blob> => {
    const token = getInMemoryAccessToken();
    const res = await fetch(
      `/api/admin/lifecycle/${encodeURIComponent(product)}/export?days=${encodeURIComponent(String(days))}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} }
    );
    if (!res.ok) throw new Error('Export CSV impossible');
    return res.blob();
  },

  downloadVerifiedZip: async (url: string, filename: string): Promise<{ bytes: number }> => {
    const token = getInMemoryAccessToken();
    const res = await fetch(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'fetch',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) {
      let msg = `Téléchargement impossible (HTTP ${res.status}).`;
      try {
        const errJson = (await res.json()) as { error?: string; message?: string };
        if (errJson?.message || errJson?.error) msg = errJson.message || errJson.error || msg;
      } catch {
        // non-JSON response
      }
      throw new Error(msg);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const ab = await res.arrayBuffer();
    const view = new Uint8Array(ab);
    const isZipMagic =
      view.byteLength > 22 &&
      view[0] === 0x50 &&
      view[1] === 0x4b &&
      view[2] === 0x03 &&
      view[3] === 0x04;
    if (!isZipMagic) {
      throw new Error(
        `Le serveur n’a pas renvoyé une archive ZIP valide (${contentType || 'format inconnu'}, ${view.byteLength} octets). Réessayez ou vérifiez la connexion.`
      );
    }
    const blob = new Blob([ab], { type: 'application/zip' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    return { bytes: view.byteLength };
  },

  // --- Sovereign Internal Copilot ---
  getCopilotState: async (etag?: string, lite = false): Promise<{
    ok: boolean;
    notModified?: boolean;
    etag?: string;
    brandName?: string;
    mode?: 'full' | 'lite';
    sessions?: CopilotSession[];
    sessionSummaries?: CopilotSessionSummary[];
    permissions?: CopilotPermissionSettings;
    alertsCount?: number;
    criticalCount?: number;
  }> => {
    const token = getInMemoryAccessToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (etag) headers['If-None-Match'] = etag;
    const url = lite ? '/api/copilot/state?lite=1' : '/api/copilot/state';
    const res = await fetch(url, { headers });
    if (res.status === 304) {
      return { ok: true, notModified: true, etag };
    }
    const json = (await res.json().catch(() => null)) as {
      ok: boolean;
      brandName?: string;
      mode?: 'full' | 'lite';
      sessions?: CopilotSession[];
      sessionSummaries?: CopilotSessionSummary[];
      permissions?: CopilotPermissionSettings;
      alertsCount?: number;
      criticalCount?: number;
      etag?: string;
    } | null;
    if (!res.ok || !json?.ok) {
      return { ok: false };
    }
    return {
      ...json,
      etag: res.headers.get('ETag') || json.etag,
    };
  },

  getCopilotSessionMessages: async (
    sessionId: string,
    since?: string,
    etag?: string
  ): Promise<{
    ok: boolean;
    notModified?: boolean;
    etag?: string;
    session?: CopilotSession;
    totalMessages?: number;
    isDelta?: boolean;
  }> => {
    const token = getInMemoryAccessToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (etag) headers['If-None-Match'] = etag;
    const qs = since ? `?since=${encodeURIComponent(since)}` : '';
    const res = await fetch(`/api/copilot/sessions/${encodeURIComponent(sessionId)}${qs}`, { headers });
    if (res.status === 304) {
      return { ok: true, notModified: true, etag };
    }
    const json = (await res.json().catch(() => null)) as {
      ok: boolean;
      session?: CopilotSession;
      totalMessages?: number;
      isDelta?: boolean;
      etag?: string;
    } | null;
    if (!res.ok || !json?.ok) return { ok: false };
    return {
      ...json,
      etag: res.headers.get('ETag') || json.etag,
    };
  },

  subscribeCopilotEvents: (
    onEvent: (ev: { kind: string; siteId?: string; ownerKey?: string; at?: number }) => void
  ): (() => void) => {
    let aborted = false;
    let activeController: AbortController | null = null;
    let retryTimer: number | null = null;

    let retryAttempt = 0;

    const scheduleReconnect = () => {
      const base = Math.min(60_000, 10_000 * Math.pow(2, Math.min(retryAttempt, 3)));
      const jitter = Math.floor(Math.random() * 2_500);
      retryAttempt += 1;
      retryTimer = window.setTimeout(connect, base + jitter);
    };

    const connect = async () => {
      if (aborted || typeof window === 'undefined') return;
      if (typeof document !== 'undefined' && document.hidden) {
        retryTimer = window.setTimeout(connect, 15_000);
        return;
      }
      const controller = new AbortController();
      activeController = controller;
      try {
        const token = getInMemoryAccessToken();
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/copilot/events', { headers, signal: controller.signal });
        if (res.status === 401 || res.status === 403) {
          return; // stop retrying on auth failure
        }
        if (res.status === 429) {
          retryAttempt = Math.max(retryAttempt, 5);
          throw new Error('sse_rate_limited');
        }
        if (!res.ok || !res.body) {
          throw new Error(`sse_status_${res.status}`);
        }
        const connectedAt = Date.now();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          if (Date.now() - connectedAt > 15_000) retryAttempt = 0;
          buffer += decoder.decode(value, { stream: true });
          let nl = buffer.indexOf('\n');
          while (nl !== -1) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            nl = buffer.indexOf('\n');
            if (line.startsWith('data:')) {
              const raw = line.slice(5).trim();
              if (raw) {
                try {
                  const parsed = JSON.parse(raw) as {
                    kind: string;
                    siteId?: string;
                    ownerKey?: string;
                    at?: number;
                  };
                  onEvent(parsed);
                } catch {
                  // ignore malformed frame
                }
              }
            }
          }
        }
      } catch {
        // reconnect gracefully unless aborted
      }
      if (!aborted) {
        scheduleReconnect();
      }
    };

    void connect();

    return () => {
      aborted = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      activeController?.abort();
    };
  },

  getCopilotCacheStats: () =>
    apiJson<{
      ok: boolean;
      cache: {
        briefingsCached: number;
        briefingsHitRatePct: number;
        snapshotsCached: number;
        snapshotsHitRatePct: number;
        repliesCached?: number;
        repliesHitRatePct?: number;
        etagsCached: number;
        etagsHitRatePct: number;
        idempotencyCached: number;
        totalHits: number;
        totalMisses: number;
        hitRatePct: number;
        totalSessions: number;
        uniqueOwners: number;
        maxSessionsPerUser: number;
        retentionDays: number;
        splitStorageMode?: string;
        ndjsonAppends?: number;
        ndjsonCompactions?: number;
        supabaseOwnerRowsSynced?: number;
        bytesSavedEstimate?: number;
      };
    }>('/api/copilot/cache-stats'),

  updateCopilotPermissions: (patch: Partial<CopilotPermissionSettings>) =>
    apiJson<{ ok: boolean; permissions: CopilotPermissionSettings }>('/api/copilot/permissions', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  getCopilotBriefing: async (
    siteId?: string,
    lang: Lang | CopilotLang = 'fr',
    etag?: string
  ): Promise<{
    ok: boolean;
    notModified?: boolean;
    etag?: string;
    briefing?: CopilotBriefingPayload;
  }> => {
    const token = getInMemoryAccessToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (etag) headers['If-None-Match'] = etag;
    const qs = new URLSearchParams({ lang });
    if (siteId) qs.set('siteId', siteId);
    const res = await fetch(`/api/copilot/briefing?${qs.toString()}`, { headers });
    if (res.status === 304) {
      return { ok: true, notModified: true, etag };
    }
    const json = (await res.json().catch(() => null)) as {
      ok: boolean;
      briefing?: CopilotBriefingPayload;
      etag?: string;
    } | null;
    if (!res.ok || !json?.ok) return { ok: false };
    return {
      ...json,
      etag: res.headers.get('ETag') || json.etag,
    };
  },

  sendCopilotMessage: (payload: {
    sessionId?: string;
    siteId?: string;
    activeView?: string;
    message: string;
    lang: Lang | CopilotLang;
    lockedLang?: CopilotLang | 'auto';
    clientMsgId?: string;
    tone: CopilotTone;
    inputKind?: 'text' | 'voice';
    currency?: string;
  }) =>
    apiJson<{
      ok: boolean;
      deduplicated?: boolean;
      session: CopilotSession;
      userMessage: CopilotMessage;
      assistantMessage: CopilotMessage;
      action?: CopilotPendingAction;
      navigation?: { view: string; siteId?: string; label: string };
      autoNavigate?: boolean;
      autoResolved?: 'executed' | 'cancelled' | 'failed';
      error?: string;
    }>('/api/copilot/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmCopilotAction: (actionId: string, lang: Lang | CopilotLang = 'fr') =>
    apiJson<{
      ok: boolean;
      alreadyResolved?: boolean;
      action: CopilotPendingAction;
      resultMessage?: CopilotMessage;
      session: CopilotSession;
      navigation?: { view: string; siteId?: string; label: string };
      autoNavigate?: boolean;
      error?: string;
    }>(`/api/copilot/actions/${encodeURIComponent(actionId)}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ lang }),
    }),

  cancelCopilotAction: (actionId: string, lang: Lang | CopilotLang = 'fr') =>
    apiJson<{ ok: boolean; action: CopilotPendingAction; session: CopilotSession }>(
      `/api/copilot/actions/${encodeURIComponent(actionId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ lang }),
      }
    ),

  deleteCopilotSession: (sessionId: string) =>
    apiJson<{ ok: boolean }>(`/api/copilot/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),

  getAgencyCopilotConfig: () =>
    apiJson<{ ok: boolean; config: AgencyCopilotConfig }>('/api/agency/copilot-config'),

  updateAgencyCopilotConfig: (patch: Partial<AgencyCopilotConfig>) =>
    apiJson<{ ok: boolean; config: AgencyCopilotConfig }>('/api/agency/copilot-config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  sendPortalCopilotMessage: (payload: {
    clientId: string;
    token?: string;
    siteId?: string;
    message: string;
    lang: Lang | CopilotLang;
    previousLang?: CopilotLang;
    lastTopic?: string;
    clientMsgId?: string;
  }) =>
    apiJson<{ ok: boolean; assistantMessage: CopilotMessage; detectedTopic?: string; brandName: string }>(
      `/api/portal/${encodeURIComponent(payload.clientId)}/copilot/chat`,
      {
        method: 'POST',
        body: JSON.stringify({
          token: payload.token,
          siteId: payload.siteId,
          message: payload.message,
          lang: payload.lang,
          previousLang: payload.previousLang,
          lastTopic: payload.lastTopic,
          clientMsgId: payload.clientMsgId,
        }),
      }
    ),

  getSiteToolkit: (siteId: string) =>
    apiJson<{
      ok: boolean;
      site: SiteRecord;
      toolkit: SiteToolkitConfig;
      links: SiteToolkitLinks;
      robotsTxtPreview: string;
      health: SiteHealthReport | null;
      leads: SiteLeadRecord[];
      ux: SiteUxTelemetrySummary;
      trackingSnippet: string;
      wpAutoPages: Array<{ slug: string; title: string; content: string }>;
    }>(`/api/sites/${encodeURIComponent(siteId)}/toolkit`),

  updateSiteToolkit: (
    siteId: string,
    patch: Partial<SiteToolkitConfig> & { widgets?: Partial<SiteToolkitConfig['widgets']>; siteUrl?: string }
  ) =>
    apiJson<{
      ok: boolean;
      toolkit: SiteToolkitConfig;
      links: SiteToolkitLinks;
      robotsTxtPreview: string;
      wpAutoPages: Array<{ slug: string; title: string; content: string }>;
    }>(`/api/sites/${encodeURIComponent(siteId)}/toolkit`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  runSiteHealthCheck: (siteId: string) =>
    apiJson<{ ok: boolean; report: SiteHealthReport; toolkit?: SiteToolkitConfig }>(
      `/api/sites/${encodeURIComponent(siteId)}/health-check`,
      { method: 'POST' }
    ),

  updateSiteLeadStatus: (siteId: string, leadId: string, status: 'new' | 'replied' | 'archived') =>
    apiJson<{ ok: boolean; lead: SiteLeadRecord; leads: SiteLeadRecord[] }>(
      `/api/sites/${encodeURIComponent(siteId)}/leads/${encodeURIComponent(leadId)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    ),

  pushWordPressAutoPages: (siteId: string) =>
    apiJson<{
      ok: boolean;
      syncStatus: 'delivered' | 'not_configured' | 'failed';
      detail: string;
      createdPages: Array<{ slug: string; url: string; status: string }>;
      pages: Array<{ slug: string; title: string; content: string }>;
      links: SiteToolkitLinks;
    }>(`/api/sites/${encodeURIComponent(siteId)}/wordpress/auto-pages`, {
      method: 'POST',
    }),

  updateSiteTrafficShield: (
    siteId: string,
    patch: {
      botThresholdScore: number;
      blockAutomatedBots: boolean;
      quarantineSpamReferrers: boolean;
      whitelistedPaths: string[];
    }
  ) =>
    apiJson<{ ok: boolean; trafficShield: NonNullable<SiteRecord['trafficShield']> }>(
      `/api/sites/${encodeURIComponent(siteId)}/traffic-shield`,
      { method: 'PUT', body: JSON.stringify(patch) }
    ),

  // --- Platform Self-SEO Configuration, Dynamic FAQs & War Room (100% Real) ---
  getAdminPlatformSeo: () =>
    apiJson<{
      ok: boolean;
      appUrl: string;
      seoConfig: PlatformSeoConfig;
      robotsValidation: { valid: boolean; warnings: string[]; hasSitemap: boolean; blocksRootAll: boolean };
      faqs: PlatformFaqItem[];
      connectors: {
        redirectUri: string;
        googleOAuthConfigured: boolean;
        ga4: { configured: boolean; connected: boolean; lastPropertyId: string | null; lastSyncAt: string | null; status: string };
        gsc: { configured: boolean; connected: boolean; lastSiteUrl: string | null; lastSyncAt: string | null; status: string };
      };
      smtpStatus?: { configured?: boolean; provider?: string; fromEmail?: string };
      geminiConfigured: boolean;
    }>('/api/admin/platform-seo'),

  updateAdminPlatformSeo: (patch: Partial<PlatformSeoConfig>) =>
    apiJson<{
      ok: boolean;
      seoConfig: PlatformSeoConfig;
      robotsValidation: { valid: boolean; warnings: string[]; hasSitemap: boolean; blocksRootAll: boolean };
      syncWarning?: string;
    }>('/api/admin/platform-seo', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  createAdminFaq: (payload: {
    category: PlatformFaqCategory;
    questionFr: string;
    questionEn?: string;
    answerFr: string;
    answerEn?: string;
    published?: boolean;
  }) =>
    apiJson<{ ok: boolean; faq: PlatformFaqItem; faqs: PlatformFaqItem[]; syncWarning?: string }>('/api/admin/faqs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminFaq: (id: string, patch: Partial<PlatformFaqItem>) =>
    apiJson<{ ok: boolean; faq: PlatformFaqItem; faqs: PlatformFaqItem[]; syncWarning?: string }>(
      `/api/admin/faqs/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) }
    ),

  deleteAdminFaq: (id: string) =>
    apiJson<{ ok: boolean; faqs: PlatformFaqItem[]; syncWarning?: string }>(
      `/api/admin/faqs/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  getAdminWarRoom: (opts?: { includeAdmin?: boolean; days?: number }) => {
    const q = new URLSearchParams();
    if (opts?.includeAdmin) q.set('includeAdmin', '1');
    if (opts?.days) q.set('days', String(opts.days));
    const qs = q.toString();
    return apiJson<{
      ok: boolean;
      appUrl: string;
      seoConfig: PlatformSeoConfig;
      warRoom: PlatformWarRoomState;
      faqsCount: number;
      connectors: {
        googleOAuthConfigured: boolean;
        ga4: { configured: boolean; connected: boolean; lastPropertyId: string | null; lastSyncAt: string | null };
        gsc: { configured: boolean; connected: boolean; lastSiteUrl: string | null; lastSyncAt: string | null };
      };
      decisions: PlatformWarRoomDecision[];
      telemetrySummary: {
        days: number;
        includeAdmin: boolean;
        impressions: number;
        uniqueVisitors: number;
        newVisitors: number;
        returningVisitors: number;
        avgDurationSec: number;
        topPages: Array<{ path: string; views: number; durationSec: number; maxScrollPct: number }>;
        topActions: Array<{ kind: string; label: string; count: number }>;
        topCountries: Array<{ code: string; count: number }>;
      };
      geminiConfigured: boolean;
    }>(`/api/admin/war-room${qs ? `?${qs}` : ''}`);
  },

  runWarRoomAudit: () =>
    apiJson<{ ok: boolean; report: PlatformWarRoomAuditSnapshot; syncWarning?: string }>('/api/admin/war-room/audit', {
      method: 'POST',
    }),

  runWarRoomPageSpeed: (strategy: 'mobile' | 'desktop', url?: string) =>
    apiJson<{ ok: boolean; result: PageSpeedStrategyResult }>('/api/admin/war-room/pagespeed', {
      method: 'POST',
      body: JSON.stringify({ strategy, url }),
    }),

  runWarRoomImages: (url?: string) =>
    apiJson<{ ok: boolean; report: ImageAuditReport }>('/api/admin/war-room/images', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  pingWarRoomIndexNow: () =>
    apiJson<{ ok: boolean; status?: number; statusText?: string; message?: string; error?: string }>(
      '/api/admin/war-room/indexnow',
      { method: 'POST' }
    ),

  importWarRoomGa4: (
    payload:
      | { mode: 'oauth'; propertyId?: string }
      | { mode: 'manual'; periodDays: number; sessions: number; users: number; pageviews: number; conversions: number; bounceRatePct: number }
  ) =>
    apiJson<{ ok: boolean; snapshot?: PlatformGa4Snapshot; error?: string }>('/api/admin/war-room/ga4-import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncWarRoomGsc: (siteUrl?: string) =>
    apiJson<{ ok: boolean; importedCount?: number; keywords?: PlatformWarRoomKeyword[]; period?: string; error?: string }>(
      '/api/admin/war-room/gsc-sync',
      { method: 'POST', body: JSON.stringify({ siteUrl }) }
    ),

  discoverWarRoomKeywords: (seed: string, countryCode: string, channel: PlatformWarRoomKeyword['channel']) =>
    apiJson<{ ok: boolean; discoveredCount: number; keywords: PlatformWarRoomKeyword[] }>(
      '/api/admin/war-room/keywords/discover',
      { method: 'POST', body: JSON.stringify({ seed, countryCode, channel }) }
    ),

  importWarRoomKeywordsCsv: (csv: string, countryCode = 'FR') =>
    apiJson<{ ok: boolean; importedCount: number; keywords: PlatformWarRoomKeyword[] }>(
      '/api/admin/war-room/keywords/import-csv',
      { method: 'POST', body: JSON.stringify({ csv, countryCode }) }
    ),

  convertWarRoomKeywordToFaq: (id: string, payload?: { questionFr?: string; answerFr?: string; published?: boolean }) =>
    apiJson<{ ok: boolean; faq: PlatformFaqItem; keywords: PlatformWarRoomKeyword[] }>(
      `/api/admin/war-room/keywords/${encodeURIComponent(id)}/to-faq`,
      { method: 'POST', body: JSON.stringify(payload || {}) }
    ),

  updateWarRoomKeywordStatus: (id: string, status: PlatformWarRoomKeyword['status']) =>
    apiJson<{ ok: boolean; keyword: PlatformWarRoomKeyword }>(
      `/api/admin/war-room/keywords/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    ),

  addWarRoomCompetitor: (url: string, name: string, countryCode: string) =>
    apiJson<{ ok: boolean; competitor: PlatformWarRoomCompetitor; competitors: PlatformWarRoomCompetitor[] }>(
      '/api/admin/war-room/competitors',
      { method: 'POST', body: JSON.stringify({ url, name, countryCode }) }
    ),

  deleteWarRoomCompetitor: (id: string) =>
    apiJson<{ ok: boolean; competitors: PlatformWarRoomCompetitor[] }>(
      `/api/admin/war-room/competitors/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  analyzeWarRoomVisitor: (id: string) =>
    apiJson<{ ok: boolean; summary?: string; model?: string; error?: string }>(
      `/api/admin/war-room/visitors/${encodeURIComponent(id)}/analyze`,
      { method: 'POST' }
    ),

  // --- Self-Profile (User, Agency, Admin) ---
  getMyProfile: () =>
    apiJson<{ ok: boolean; profile: UserProfileViewPayload }>('/api/profile/me'),

  updateMyProfile: (patch: Partial<UserProfileViewPayload> & { notifications?: UserNotificationPrefs }) =>
    apiJson<{ ok: boolean; profile: ManagedUserRecord; syncWarning?: string }>('/api/profile/me', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  requestProfilePasswordOtp: (payload?: { destinationEmail?: string; lang?: Lang }) =>
    apiJson<{
      ok: boolean;
      challengeId: string;
      otpLength: number;
      maxAttempts: number;
      expiresInSec: number;
      resendCooldownSec: number;
      maskedEmail: string;
      provider: string;
      sandboxCode?: string;
    }>('/api/profile/me/password/request-otp', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  resendProfilePasswordOtp: (payload: { challengeId: string; lang?: Lang }) =>
    apiJson<{
      ok: boolean;
      expiresInSec: number;
      resendCooldownSec: number;
      otpLength: number;
      sandboxCode?: string;
    }>('/api/profile/me/password/resend-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMyPassword: (payload: {
    currentPassword?: string;
    newPassword: string;
    otpChallengeId: string;
    otpCode: string;
    lang?: Lang;
  }) =>
    apiJson<{
      ok: boolean;
      token?: string;
      hasPasswordAuth?: boolean;
      testAccounts?: TestAccountsAvailability;
      message?: string;
      error?: string;
      syncWarning?: string;
    }>('/api/profile/me/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  applyProfileToToolkits: () =>
    apiJson<{ ok: boolean; updatedCount: number }>('/api/profile/me/apply-to-toolkits', {
      method: 'POST',
    }),

  // --- WhatsAds Campaign Cockpit (OAuth PKCE S256 + REST Bridge + Studio Créa + Checkout) ---
  whatsadsCockpit: {
    _headers: (wpEmbedToken?: string): Record<string, string> =>
      wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : {},

    getEmbedBootstrap: (wpEmbedToken?: string) =>
      apiJson<{
        ok: boolean;
        organization: { id: string; name: string; planCode: string };
        site: { id: string; siteName: string; siteUrl: string; seoScore: number; countryCode: string } | null;
        prefill: WhatsAdsContextPrefill;
        status: WhatsAdsCockpitStatus;
      }>('/api/whatsads/embed-bootstrap', {
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
      }),

    getStatus: (wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; status: WhatsAdsCockpitStatus }>('/api/whatsads/status', {
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
      }),

    startOAuth: (promptConsent = false, wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; authorizeUrl: string; state: string; whatsadsOrigin: string; redirectUri: string }>(
        '/api/whatsads/oauth/start',
        {
          method: 'POST',
          headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
          body: JSON.stringify({ promptConsent }),
        }
      ),

    revokeOAuth: (wpEmbedToken?: string) =>
      apiJson<{ ok: boolean }>('/api/whatsads/oauth/revoke', {
        method: 'POST',
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
      }),

    getWallet: (wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; wallet: WhatsAdsWalletInfo }>('/api/whatsads/wallet', {
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
      }),

    listCampaigns: (wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; campaigns: WhatsAdsCampaignRecord[] }>('/api/whatsads/campaigns', {
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
      }),

    getCampaignStats: (campaignId: string, wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; stats: Record<string, unknown> }>(
        `/api/whatsads/campaigns/${encodeURIComponent(campaignId)}/stats`,
        { headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined }
      ),

    predictWorth: (
      payload: {
        sources: string[];
        objective: string;
        budgetAmount: number;
        budgetCurrency: string;
        durationDays: number;
        targetCountries?: string;
      },
      wpEmbedToken?: string
    ) =>
      apiJson<{ ok: boolean; prediction: WhatsAdsWorthPrediction }>('/api/whatsads/predict-worth', {
        method: 'POST',
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
        body: JSON.stringify(payload),
      }),

    generateStudioMedia: (
      payload: {
        prompt: string;
        aspectRatio: '1:1' | '4:5' | '9:16' | '16:9';
        style?: string;
        title?: string;
        destinationUrl?: string;
        focusKeyword?: string;
        productPrice?: string;
        variantsCount?: number;
      },
      wpEmbedToken?: string
    ) =>
      apiJson<{ ok: boolean; variants: WhatsAdsStudioMediaVariant[] }>('/api/whatsads/studio/generate', {
        method: 'POST',
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
        body: JSON.stringify(payload),
      }),

    uploadMedia: async (file: File, wpEmbedToken?: string) => {
      const token = getInMemoryAccessToken();
      const headers: Record<string, string> = {
        'Content-Type': file.type || 'application/octet-stream',
        'X-Media-Mime': file.type || 'application/octet-stream',
        'X-Media-Filename': encodeURIComponent(file.name || 'whatsads-creative'),
        'X-Requested-With': 'fetch',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : {}),
      };
      const res = await fetch('/api/whatsads/media/upload', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        publicUrl?: string;
        configured?: boolean;
        storedIn?: string;
        savedPct?: number;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.publicUrl) {
        throw new Error(data.message || data.error || `HTTP ${res.status}`);
      }
      return data as {
        ok: true;
        publicUrl: string;
        configured?: boolean;
        storedIn?: string;
        savedPct?: number;
      };
    },

    prepareCampaign: (
      payload: {
        intentType?: 'campaign' | 'storefront';
        title: string;
        destinationUrl: string;
        sources: string[];
        objective: string;
        hookText?: string;
        ctaLabel?: string;
        targetCountries?: string;
        targetInterests?: string;
        targetLanguage?: string;
        budgetAmount: number;
        budgetCurrency: string;
        durationDays: number;
        mediaAssets?: Array<{ slot: string; url: string }>;
      },
      wpEmbedToken?: string
    ) =>
      apiJson<{
        ok: boolean;
        intentId: string;
        kind: 'checkout' | 'storefront';
        checkoutUrl: string;
        whatsadsOrigin: string;
        summary?: Record<string, unknown> | null;
      }>('/api/whatsads/prepare-campaign', {
        method: 'POST',
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
        body: JSON.stringify(payload),
      }),

    retargetFromSeo: (payload: Record<string, unknown>, wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; suggestion: Record<string, unknown> }>('/api/whatsads/retarget-from-seo', {
        method: 'POST',
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
        body: JSON.stringify(payload),
      }),

    listAutopilotProposals: (wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; proposals: WhatsAdsAutopilotProposal[] }>('/api/whatsads/autopilot/proposals', {
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
      }),

    decideAutopilotProposal: (
      proposalId: string,
      decision: 'approve' | 'reject',
      note?: string,
      wpEmbedToken?: string
    ) =>
      apiJson<{ ok: boolean; result: Record<string, unknown> }>(
        `/api/whatsads/autopilot/proposals/${encodeURIComponent(proposalId)}/decide`,
        {
          method: 'POST',
          headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
          body: JSON.stringify({ decision, ...(note ? { note } : {}) }),
        }
      ),

    runAutopilotCheck: (campaignId?: string, wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; result: Record<string, unknown> }>('/api/whatsads/autopilot-check', {
        method: 'POST',
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
        body: JSON.stringify(campaignId ? { campaignId } : {}),
      }),

    createSsoTicket: (targetPath = '/dashboard', wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; mode: 'sso_ticket' | 'fallback'; url: string }>('/api/whatsads/sso-ticket', {
        method: 'POST',
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
        body: JSON.stringify({ targetPath }),
      }),

    getWorkspaceUrl: (context?: WhatsAdsContextPrefill, wpEmbedToken?: string) => {
      const qs = new URLSearchParams();
      if (context?.sourceUrl) qs.set('sourceUrl', context.sourceUrl);
      if (context?.title) qs.set('title', context.title);
      if (context?.focusKeyword) qs.set('focusKeyword', context.focusKeyword);
      if (context?.productPrice) qs.set('productPrice', context.productPrice);
      if (typeof context?.seoScore === 'number') qs.set('seoScore', String(context.seoScore));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return apiJson<{ ok: boolean; active: boolean; workspaceUrl?: string; whatsadsOrigin: string }>(
        `/api/whatsads/workspace-url${suffix}`,
        { headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined }
      );
    },

    getDraft: (contextKey: string, wpEmbedToken?: string) =>
      apiJson<{ ok: boolean; draft: WhatsAdsCampaignDraft | null }>(
        `/api/whatsads/draft?contextKey=${encodeURIComponent(contextKey)}`,
        { headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined }
      ),

    saveDraft: (draft: WhatsAdsCampaignDraft, wpEmbedToken?: string) =>
      apiJson<{ ok: boolean }>('/api/whatsads/draft', {
        method: 'PUT',
        headers: wpEmbedToken ? { 'X-Genuis-Wp-Embed': wpEmbedToken } : undefined,
        body: JSON.stringify(draft),
      }),
  },

  geniisEmbedSession: (payload: {
    siteId?: string;
    targetTab?: GeniisEmbedTab;
    parentOrigin: string;
    context?: GeniisEmbedContext;
  }) =>
    apiJson<GeniisEmbedSessionResponse>('/api/geniis/embed-session', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  geniisFullLaunchUrl: (payload: {
    siteId?: string;
    targetTab?: GeniisEmbedTab;
    context?: GeniisEmbedContext;
  }) =>
    apiJson<GeniisFullLaunchResponse>('/api/geniis/full-launch-url', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getNotifications: (opts?: { limit?: number; since?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.limit) qs.set('limit', String(opts.limit));
    if (opts?.since) qs.set('since', opts.since);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiJson<AppNotificationListResponse>(`/api/notifications${suffix}`);
  },

  createNotification: (payload: {
    title: string;
    message: string;
    tone: AppNotificationTone;
    category: AppNotificationCategory;
    scope?: AppNotificationScope;
    sourceAction?: string;
    siteId?: string;
    dedupeKey?: string;
  }) =>
    apiJson<{ ok: boolean; notification: AppNotificationRecord; created: boolean }>('/api/notifications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markNotificationRead: (id: string) =>
    apiJson<{ ok: boolean; notification: AppNotificationRecord }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' }
    ),

  markAllNotificationsRead: () =>
    apiJson<{ ok: boolean; updatedCount: number }>('/api/notifications/read-all', {
      method: 'POST',
    }),

  deleteNotification: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  clearNotifications: () =>
    apiJson<{ ok: boolean; clearedCount: number }>('/api/notifications', {
      method: 'DELETE',
    }),

  subscribeNotifications: (
    onEvent: (event: {
      type:
        | 'notification:created'
        | 'notification:read'
        | 'notification:all_read'
        | 'notification:deleted'
        | 'notification:cleared';
      notification?: AppNotificationRecord;
      id?: string;
      ownerKey?: string;
      ts?: number;
    }) => void
  ): (() => void) => {
    let aborted = false;
    let retryTimer: number | null = null;
    let activeController: AbortController | null = null;
    let retryAttempt = 0;

    const scheduleReconnect = () => {
      if (aborted) return;
      const base = Math.min(30_000, 1_500 * Math.pow(1.8, retryAttempt));
      const jitter = Math.floor(Math.random() * 500);
      retryAttempt += 1;
      retryTimer = window.setTimeout(connect, base + jitter);
    };

    const connect = async () => {
      if (aborted || typeof window === 'undefined') return;
      if (typeof document !== 'undefined' && document.hidden) {
        retryTimer = window.setTimeout(connect, 10_000);
        return;
      }
      const controller = new AbortController();
      activeController = controller;
      try {
        const token = getInMemoryAccessToken();
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/notifications/events', {
          headers,
          credentials: 'same-origin',
          signal: controller.signal,
        });
        if (res.status === 401 || res.status === 403) return;
        if (res.status === 429) {
          retryAttempt = Math.max(retryAttempt, 5);
          throw new Error('sse_rate_limited');
        }
        if (!res.ok || !res.body) throw new Error(`sse_status_${res.status}`);
        const connectedAt = Date.now();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          if (Date.now() - connectedAt > 15_000) retryAttempt = 0;
          buffer += decoder.decode(value, { stream: true });
          let nl = buffer.indexOf('\n');
          while (nl !== -1) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            nl = buffer.indexOf('\n');
            if (line.startsWith('data:')) {
              const raw = line.slice(5).trim();
              if (raw) {
                try {
                  onEvent(JSON.parse(raw));
                } catch {
                  // ignore malformed frame
                }
              }
            }
          }
        }
      } catch {
        // graceful reconnect
      }
      if (!aborted) scheduleReconnect();
    };

    void connect();

    return () => {
      aborted = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      activeController?.abort();
    };
  },

  // ============================================================================
  // GENIUS EXPLORER API Client (Contrats partagés v1.0 — /api/v1/explorer/*)
  // ============================================================================
  explorerSearch: (payload: Partial<ExplorerSearchRequest>) =>
    apiJson<ExplorerSearchResponse>('/api/v1/explorer/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getExplorerProfile: (explorerId: string) =>
    apiJson<{
      ok: boolean;
      resource: ExplorerResource;
      reviews: ExplorerReview[];
      confidentLinks: ExplorerResource['linkedSources'];
      canManage: boolean;
    }>(`/api/v1/explorer/profiles/${encodeURIComponent(explorerId)}`),

  getExplorerProfileReviews: (explorerId: string) =>
    apiJson<{ ok: boolean; reviews: ExplorerReview[] }>(
      `/api/v1/explorer/profiles/${encodeURIComponent(explorerId)}/reviews`
    ),

  getMyExplorerProfiles: () =>
    apiJson<{
      ok: boolean;
      contractVersion: string;
      profiles: Array<{
        resource: ExplorerResource;
        activationPrompts: Array<{ id: string; titleFr: string; titleEn: string; ctaFr: string; ctaEn: string }>;
        popularUnpromoted?: boolean;
        confidentLinks: ExplorerResource['linkedSources'];
        uncertainDuplicates: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }>;
      }>;
      eligibleSites: Array<{
        id: string;
        siteName: string;
        siteUrl: string;
        normalizedDomain?: string;
        assetKind: string;
        countryCode?: string;
        city: string;
        ownershipVerified: boolean;
        tagline: string;
      }>;
      watchlistCount: number;
      connectorHealth: ExplorerConnectorHealth;
    }>('/api/v1/explorer/my-profiles'),

  publishExplorerSite: (payload: {
    siteId: string;
    explicitConsent: true;
    resourceType?: ExplorerResourceType;
    category?: string;
    title?: string;
    shortDescription?: string;
    fullDescription?: string;
    visibility?: ExplorerVisibility;
    availability?: ExplorerAvailability;
    price?: number | null;
    currency?: string;
    address?: ExplorerAddress;
    deliveryZones?: ExplorerDeliveryZone[];
    images?: string[];
    services?: string[];
    publicEmail?: string;
    publicPhone?: string;
    publicWhatsapp?: string;
  }) =>
    apiJson<{
      ok: boolean;
      resource: ExplorerResource;
      sync: { status: string; eventId: string; remoteDispatched: boolean; lastError?: string };
      uncertainDuplicates: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }>;
    }>('/api/v1/explorer/profiles/publish', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateExplorerProfile: (explorerId: string, patch: Record<string, unknown>) =>
    apiJson<{
      ok: boolean;
      resource: ExplorerResource;
      addressWarnings: string[];
      activationPrompts: Array<{ id: string; titleFr: string; titleEn: string; ctaFr: string; ctaEn: string }>;
      sync: { status: string; eventId: string; remoteDispatched: boolean };
    }>(`/api/v1/explorer/profiles/${encodeURIComponent(explorerId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  setExplorerVisibility: (explorerId: string, visibility: ExplorerVisibility, indexAuthorized?: boolean) =>
    apiJson<{ ok: boolean; resource: ExplorerResource }>(
      `/api/v1/explorer/profiles/${encodeURIComponent(explorerId)}/visibility`,
      {
        method: 'POST',
        body: JSON.stringify({ visibility, indexAuthorized }),
      }
    ),

  deleteExplorerProfile: (explorerId: string, mode: 'unpublish' | 'archive' | 'delete' = 'unpublish') =>
    apiJson<{ ok: boolean; mode: string; resource?: ExplorerResource }>(
      `/api/v1/explorer/profiles/${encodeURIComponent(explorerId)}?mode=${encodeURIComponent(mode)}`,
      { method: 'DELETE' }
    ),

  dismissExplorerPrompt: (explorerId: string, promptId: string, disableAll?: boolean) =>
    apiJson<{ ok: boolean }>(`/api/v1/explorer/profiles/${encodeURIComponent(explorerId)}/activation-dismiss`, {
      method: 'POST',
      body: JSON.stringify({ promptId, disableAll }),
    }),

  claimExplorerProfile: (
    explorerId: string,
    payload: {
      verificationMethod: 'domain_dns_meta' | 'tracking_key_verified' | 'business_email_otp' | 'admin_review';
      evidenceNote: string;
    }
  ) =>
    apiJson<{ ok: boolean; claim: ProfileClaim; resource: ExplorerResource; note?: string }>(
      `/api/v1/explorer/profiles/${encodeURIComponent(explorerId)}/claim`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  createExplorerReview: (payload: {
    explorerId: string;
    rating: number;
    criteriaScores: Record<string, number>;
    comment: string;
    photos?: string[];
  }) =>
    apiJson<{ ok: boolean; review: ExplorerReview; resource?: ExplorerResource }>('/api/v1/explorer/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replyExplorerReview: (reviewId: string, text: string) =>
    apiJson<{ ok: boolean; review: ExplorerReview }>(`/api/v1/explorer/reviews/${encodeURIComponent(reviewId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  reportExplorerReview: (reviewId: string, notes: string) =>
    apiJson<{ ok: boolean; review: ExplorerReview; moderationCaseId: string }>(
      `/api/v1/explorer/reviews/${encodeURIComponent(reviewId)}/report`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    ),

  appealExplorerModeration: (caseId: string, note: string) =>
    apiJson<{ ok: boolean; moderationCase: ExplorerModerationCase }>(
      `/api/v1/explorer/moderation/${encodeURIComponent(caseId)}/appeal`,
      {
        method: 'POST',
        body: JSON.stringify({ note }),
      }
    ),

  listExplorerWatchlist: () => apiJson<{ ok: boolean; items: ExplorerWatchlistItem[] }>('/api/v1/explorer/watchlist'),

  addExplorerWatchlist: (payload: {
    kind: 'resource' | 'category' | 'region' | 'query';
    targetExplorerId?: string;
    targetTitle: string;
    priceWatchEnabled?: boolean;
    targetMaxPrice?: number | null;
    currency?: string;
  }) =>
    apiJson<{ ok: boolean; item: ExplorerWatchlistItem }>('/api/v1/explorer/watchlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeExplorerWatchlist: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/v1/explorer/watchlist/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  enableExplorerDemandAlert: (demandId: string) =>
    apiJson<{ ok: boolean; demand: ExplorerDemand }>(`/api/v1/explorer/demands/${encodeURIComponent(demandId)}/alert`, {
      method: 'POST',
    }),

  trackExplorerSponsoredEvent: (
    payload: Omit<SponsoredCampaignEvent, 'contractVersion' | 'occurredAt'> & { occurredAt?: string }
  ) =>
    apiJson<{ ok: boolean; recorded: { duplicate: boolean } }>('/api/v1/explorer/sponsored/event', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getExplorerDemandInsights: () =>
    apiJson<{ ok: boolean; insights: ExplorerDemandInsightsSummary }>('/api/v1/explorer/demand-insights'),

  getExplorerConnectorStatus: () =>
    apiJson<{ ok: boolean; health: ExplorerConnectorHealth }>('/api/v1/explorer/connector/status'),

  reconcileExplorerOutbox: () =>
    apiJson<{ ok: boolean; processed: number; succeeded: number; remaining: number; health: ExplorerConnectorHealth }>(
      '/api/v1/explorer/connector/reconcile',
      { method: 'POST' }
    ),

  getExplorerAdminOverview: () =>
    apiJson<{
      ok: boolean;
      health: ExplorerConnectorHealth;
      claims: ProfileClaim[];
      moderationCases: ExplorerModerationCase[];
      demands: ExplorerDemand[];
      outbox: ExplorerOutboxItem[];
      dlq: ExplorerOutboxItem[];
      duplicateCandidates: Array<{
        primaryExplorerId: string;
        primaryTitle: string;
        uncertainMatches: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }>;
      }>;
      insights: ExplorerDemandInsightsSummary;
      sponsoredEventsCount: number;
    }>('/api/v1/explorer/admin/overview'),

  decideExplorerClaim: (claimId: string, decision: 'approved' | 'rejected', reason?: string) =>
    apiJson<{ ok: boolean; claim: ProfileClaim }>(`/api/v1/explorer/admin/claims/${encodeURIComponent(claimId)}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason }),
    }),

  // --- Addendum Officiel : Management Center API ---
  recordExplorerMetric: (explorerId: string, eventType: 'click' | 'contact_click' | 'view', channel?: string) =>
    apiJson<{ ok: boolean }>(`/api/v1/explorer/profiles/${encodeURIComponent(explorerId)}/metric`, {
      method: 'POST',
      body: JSON.stringify({ eventType, channel }),
    }),

  createExplorerProduct: (payload: {
    title: string;
    shortDescription: string;
    fullDescription?: string;
    category: string;
    subcategory?: string;
    brand?: string;
    skuRef?: string;
    barcodeOrQr?: string;
    price?: number | null;
    promoPrice?: number | null;
    wholesalePrice?: number | null;
    minOrderQty?: number;
    currency?: string;
    initialStock: number;
    minStockThreshold?: number;
    stockDisplayMode?: ExplorerStockDisplayMode;
    condition?: 'new' | 'used' | 'refurbished' | 'digital';
    deliveryAvailable?: boolean;
    deliveryConditions?: string;
    warranty?: string;
    variantItems?: ExplorerProductVariant[];
    images?: string[];
    publicPhone?: string;
    publicWhatsapp?: string;
    publicEmail?: string;
    visibility?: ExplorerVisibility;
    address?: ExplorerAddress;
    deliveryZones?: ExplorerDeliveryZone[];
  }) =>
    apiJson<{
      ok: boolean;
      resource: ExplorerResource;
      uncertainDuplicates: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }>;
    }>('/api/v1/explorer/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getExplorerStockMovements: (explorerId: string) =>
    apiJson<{
      ok: boolean;
      movements: ExplorerStockMovement[];
      stockCount: number;
      variantItems: ExplorerProductVariant[];
    }>(`/api/v1/explorer/products/${encodeURIComponent(explorerId)}/stock-movements`),

  recordExplorerStockMovement: (
    explorerId: string,
    payload: {
      variantId?: string;
      type: ExplorerStockMovementType;
      quantity: number;
      reference?: string;
      note?: string;
      reversesMovementId?: string;
    }
  ) =>
    apiJson<{
      ok: boolean;
      movement: ExplorerStockMovement;
      resource: ExplorerResource;
      alertCreated?: ExplorerAlert;
    }>(`/api/v1/explorer/products/${encodeURIComponent(explorerId)}/stock-movement`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  bulkUpdateExplorerStock: (
    items: Array<{
      explorerId: string;
      variantId?: string;
      type: ExplorerStockMovementType;
      quantity: number;
      note?: string;
    }>
  ) =>
    apiJson<{
      ok: boolean;
      results: Array<{ explorerId: string; ok: boolean; error?: string; newStock?: number }>;
    }>('/api/v1/explorer/products/bulk-stock', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  searchClaimableExplorerProfiles: (q: string) =>
    apiJson<{ ok: boolean; resources: ExplorerResource[] }>(
      `/api/v1/explorer/claims/search?q=${encodeURIComponent(q)}`
    ),

  getMyExplorerClaims: () =>
    apiJson<{
      ok: boolean;
      claims: Array<ProfileClaim & { resourceTitle: string; resourceType: ExplorerResourceType }>;
    }>('/api/v1/explorer/claims/mine'),

  requestExplorerClaimOtp: (claimId: string) =>
    apiJson<{ ok: boolean; expiresAt: string; deliveryNote: string }>(
      `/api/v1/explorer/claims/${encodeURIComponent(claimId)}/request-otp`,
      { method: 'POST' }
    ),

  verifyExplorerClaimOtp: (claimId: string, code: string) =>
    apiJson<{ ok: boolean; claim: ProfileClaim }>(
      `/api/v1/explorer/claims/${encodeURIComponent(claimId)}/verify-otp`,
      { method: 'POST', body: JSON.stringify({ code }) }
    ),

  appealExplorerClaim: (claimId: string, appealNote: string) =>
    apiJson<{ ok: boolean; claim: ProfileClaim }>(
      `/api/v1/explorer/claims/${encodeURIComponent(claimId)}/appeal`,
      { method: 'POST', body: JSON.stringify({ appealNote }) }
    ),

  getExplorerAlerts: () =>
    apiJson<{
      ok: boolean;
      alerts: ExplorerAlert[];
      unreadCount: number;
      preferences: ExplorerAlertPreference;
    }>('/api/v1/explorer/alerts'),

  markExplorerAlertRead: (alertId: string) =>
    apiJson<{ ok: boolean }>(`/api/v1/explorer/alerts/${encodeURIComponent(alertId)}/read`, {
      method: 'POST',
    }),

  markAllExplorerAlertsRead: () =>
    apiJson<{ ok: boolean; updated: number }>('/api/v1/explorer/alerts/read-all', { method: 'POST' }),

  saveExplorerAlertPreferences: (payload: {
    categories?: Partial<Record<ExplorerAlertCategory, boolean>>;
    channels?: Partial<Record<ExplorerAlertChannel, boolean>>;
    frequency?: ExplorerAlertFrequency;
    paused?: boolean;
  }) =>
    apiJson<{ ok: boolean; preferences: ExplorerAlertPreference }>('/api/v1/explorer/alerts/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getMyExplorerDemands: () =>
    apiJson<{ ok: boolean; demands: ExplorerDemand[] }>('/api/v1/explorer/demands/mine'),

  respondToExplorerDemand: (demandId: string, message: string, explorerId?: string) =>
    apiJson<{ ok: boolean; demand: ExplorerDemand }>(
      `/api/v1/explorer/demands/${encodeURIComponent(demandId)}/respond`,
      { method: 'POST', body: JSON.stringify({ message, explorerId }) }
    ),

  getExplorerOwnerInsights: () =>
    apiJson<{ ok: boolean; insights: ExplorerOwnerInsights }>('/api/v1/explorer/insights/owner'),

  getMyExplorerSellerLink: () =>
    apiJson<{
      ok: boolean;
      sellerLink: ExplorerSellerLink | null;
      shareUrl: string | null;
      qrDataUrl: string | null;
    }>('/api/v1/explorer/seller-link/mine'),

  saveMyExplorerSellerLink: (payload: {
    slug: string;
    displayName: string;
    tagline?: string;
    publicPhone?: string;
    publicWhatsapp?: string;
    publicEmail?: string;
    publicLocationLabel?: string;
    websiteUrl?: string;
    active?: boolean;
  }) =>
    apiJson<{
      ok: boolean;
      sellerLink: ExplorerSellerLink;
      shareUrl: string;
      qrDataUrl: string | null;
    }>('/api/v1/explorer/seller-link/mine', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getPublicSellerShowcase: (slug: string) =>
    apiJson<{
      ok: boolean;
      seller: {
        slug: string;
        displayName: string;
        tagline?: string;
        publicPhone?: string;
        publicWhatsapp?: string;
        publicEmail?: string;
        publicLocationLabel?: string;
        websiteUrl?: string;
      };
      resources: Array<
        ExplorerResource & {
          publicStockDisplay?: {
            label: string;
            tone: 'emerald' | 'amber' | 'rose' | 'slate';
            lastUpdated?: string;
            manualNote: string;
          } | null;
        }
      >;
      reviews: ExplorerReview[];
      shareUrl: string;
      qrDataUrl: string | null;
    }>(`/api/v1/explorer/public/seller/${encodeURIComponent(slug)}`),

  moderateExplorerResource: (
    explorerId: string,
    payload: { action: 'approve' | 'suspend' | 'restore'; note?: string; caseId?: string }
  ) =>
    apiJson<{ ok: boolean; resource: ExplorerResource }>(
      `/api/v1/explorer/admin/moderation/${encodeURIComponent(explorerId)}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
