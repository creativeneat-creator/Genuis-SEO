import type {
  AdminAuditEntry,
  AgencyClient,
  AgencyDocumentLine,
  AgencyInvoiceRecord,
  AgencyProfileConfig,
  AgencyQuoteRecord,
  AgencyTeamMember,
  AgentPermission,
  AiTaskLog,
  AuditReport,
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
  GeoMentionRecord,
  IdeaAnalysis,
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
  SiteSeoBaseline,
  TitleExperimentRecord,
  UniversalDeployPack,
  YouTubeAuditResult,
} from '../../shared/types';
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
    pkceRequired: boolean;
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
  actorPermissions?: Partial<UserModulePermissions> | null;
  testAccounts?: {
    enabled: boolean;
    requirePasswords: { user: boolean; agency: boolean; admin: boolean };
  };
  appUrl: string;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getInMemoryAccessToken();
  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'fetch',
      ...authHeaders,
      ...(init?.headers || {}),
    },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  getPublicPlans: () => apiJson<{ ok: boolean; plans: PlanConfig[] }>('/api/public/plans'),

  getPublicSiteConfig: () => apiJson<{ ok: boolean } & PublicSiteConfigPayload>('/api/public/site-config'),

  detectPublicLocale: () =>
    apiJson<{ ok: boolean; countryCode: string; language: string; currency: string; source: string }>(
      '/api/public/locale-detect'
    ),

  loginTestAccount: (accountType: 'user' | 'agency' | 'admin', password?: string) =>
    apiJson<{
      ok: boolean;
      token: string;
      actor: { userId: string; email: string; role: string; testAccountType?: 'user' | 'agency' | 'admin' };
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
      testAccounts?: {
        enabled: boolean;
        requirePasswords: { user: boolean; agency: boolean; admin: boolean };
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
    lang: Lang;
  }) =>
    fetch('/api/auth/signup/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      challengeId?: string;
      expiresInSec?: number;
      resendCooldownSec?: number;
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      token?: string;
      actor?: { userId: string; email: string; role: string };
      error?: string;
      message?: string;
      remainingAttempts?: number;
    }>,

  resendOtp: (payload: { challengeId: string; lang: Lang }) =>
    fetch('/api/auth/otp/resend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      expiresInSec?: number;
      resendCooldownSec?: number;
      sandboxCode?: string;
      error?: string;
      message?: string;
      retryAfterSec?: number;
    }>,

  loginWithPassword: (payload: { email: string; password: string; lang: Lang }) =>
    fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      token?: string;
      actor?: { userId: string; email: string; role: string };
      error?: string;
      message?: string;
    }>,

  requestPasswordResetOtp: (payload: { email: string; lang: Lang }) =>
    fetch('/api/auth/password-reset/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      challengeId?: string;
      expiresInSec?: number;
      resendCooldownSec?: number;
      maskedEmail?: string;
      sandboxCode?: string;
      error?: string;
      message?: string;
    }>,

  confirmPasswordResetOtp: (payload: { challengeId: string; code: string; newPassword: string; lang: Lang }) =>
    fetch('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      error?: string;
      message?: string;
    }>,

  syncOAuthSession: (token: string, provider: 'google' | 'twitter' | 'facebook', fullName?: string) =>
    fetch('/api/auth/oauth/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ provider, fullName }),
    }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })) as Promise<{
      status: number;
      ok: boolean;
      actor?: { userId: string; email: string; role: string };
      error?: string;
      message?: string;
    }>,

  updateSiteIdentity: (patch: Partial<SiteIdentityConfig>) =>
    apiJson<{ ok: boolean; identity: SiteIdentityConfig }>('/api/admin/identity', {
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
    apiJson<{ ok: boolean; identity: SiteIdentityConfig; publicUrl: string }>(
      '/api/admin/storage/b2/reattach-branding',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateGeneralSettings: (patch: Partial<GeneralSettingsConfig>) =>
    apiJson<{ ok: boolean; settings: GeneralSettingsConfig }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  updatePublicPage: (slug: PublicPageSlug, patch: Partial<PublicPageRecord>) =>
    apiJson<{ ok: boolean; page: PublicPageRecord }>(`/api/admin/pages/${encodeURIComponent(slug)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  resetPublicPage: (slug?: PublicPageSlug) =>
    apiJson<{ ok: boolean; pages: PublicPageRecord[] }>('/api/admin/pages/reset', {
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
    apiJson<{ ok: boolean; user: ManagedUserRecord }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateManagedUser: (id: string, patch: Partial<ManagedUserRecord>) =>
    apiJson<{ ok: boolean; user: ManagedUserRecord }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  bulkUpdateManagedUsers: (
    ids: string[],
    patch: { status?: ManagedUserStatus; planCode?: PlanCode; role?: ManagedUserRole }
  ) =>
    apiJson<{ ok: boolean; updatedCount: number; users: ManagedUserRecord[] }>('/api/admin/users/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids, ...patch }),
    }),

  duplicateManagedUser: (id: string) =>
    apiJson<{ ok: boolean; user: ManagedUserRecord }>(`/api/admin/users/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
    }),

  deleteManagedUser: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, {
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

  bootstrap: (siteId?: string) =>
    apiJson<BootstrapPayload>(siteId ? `/api/bootstrap?siteId=${encodeURIComponent(siteId)}` : '/api/bootstrap'),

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
    }>('/api/sites', { method: 'POST', body: JSON.stringify(payload) }),

  verifySiteTracking: (siteId: string) => {
    const token = getInMemoryAccessToken();
    return fetch(`/api/sites/${encodeURIComponent(siteId)}/verify-tracking`, {
      method: 'POST',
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
    apiJson<{ ok: boolean; featureFlags: Record<string, boolean> }>(
      `/api/admin/feature-flags/${encodeURIComponent(flag)}`,
      { method: 'PATCH' }
    ),

  pruneStorage: () =>
    apiJson<{ ok: boolean; removedEvents: number; removedExpiredTokens: number; infrastructure: InfrastructureMetrics }>(
      '/api/admin/prune',
      { method: 'POST' }
    ),

  updatePlanConfig: (
    code: PlanCode,
    patch: Partial<
      Pick<
        PlanConfig,
        | 'priceMonthlyLabel'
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
    apiJson<{ ok: boolean; plan: PlanConfig; plans: PlanConfig[] }>(`/api/admin/plans/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  setOrganizationPlan: (planCode: PlanCode) =>
    apiJson<{ ok: boolean; organization: Organization }>('/api/admin/organization/plan', {
      method: 'PATCH',
      body: JSON.stringify({ planCode }),
    }),

  adjustCredits: (delta: number, reason: string) =>
    apiJson<{ ok: boolean; organization: Organization; tx: CreditTransaction }>('/api/admin/credits/adjust', {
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
    apiJson<{ ok: boolean; site: SiteRecord }>('/api/admin/account-links/disassociate', {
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

  createPaymentCheckout: (payload: {
    provider: PaymentProvider;
    kind?: 'subscription' | 'credits_pack';
    planCode?: PlanCode;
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

  selectFixVariant: (itemId: string, variantId: string) =>
    apiJson<{ ok: boolean; item: FixItemRecord }>(`/api/fix-engine/items/${encodeURIComponent(itemId)}/select-variant`, {
      method: 'POST',
      body: JSON.stringify({ variantId }),
    }),

  applyFixItem: (itemId: string, customAfterValue?: string) =>
    apiJson<{ ok: boolean; item: FixItemRecord }>(`/api/fix-engine/items/${encodeURIComponent(itemId)}/apply`, {
      method: 'POST',
      body: JSON.stringify(customAfterValue ? { customAfterValue } : {}),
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
    note?: string;
  }) =>
    apiJson<{ ok: boolean; mission: ExpertMissionRecord }>('/api/fix-engine/expert-missions', {
      method: 'POST',
      body: JSON.stringify(payload),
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

  fetchAuditScreenshots: (url: string) =>
    apiJson<{
      ok: boolean;
      source: 'pagespeed_live' | 'unavailable';
      desktopScreenshotDataUrl?: string;
      mobileScreenshotDataUrl?: string;
    }>('/api/audit/screenshot', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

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
};
