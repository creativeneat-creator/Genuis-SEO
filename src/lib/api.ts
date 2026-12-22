import type {
  AdminAuditEntry,
  AgencyClient,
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
  InfrastructureMetrics,
  InjectionPlacement,
  IntegrationAuditLog,
  IntegrationOutboxItem,
  KeywordRecord,
  MediaCompressionPreset,
  MembershipRecord,
  Organization,
  OwnershipVerification,
  PaymentProvider,
  PaymentStatus,
  PaymentTransactionRecord,
  PlanCode,
  PlanConfig,
  ProjectRecord,
  ProofOfIndexRow,
  RecoveryIncident,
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
  WordPressPackageInfo,
  ZeroPartyIntentSignal,
} from '../../shared/types';
import { getInMemoryAccessToken } from './supabaseClient';

export interface BootstrapPayload {
  organization: Organization;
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
    demoMode?: 'user' | 'admin';
  };
  appUrl: string;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getInMemoryAccessToken();
  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...authHeaders, ...(init?.headers || {}) },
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

  createDemoSession: (mode: 'user' | 'admin') =>
    apiJson<{
      ok: boolean;
      token: string;
      actor: { userId: string; email: string; role: string; demoMode?: 'user' | 'admin' };
    }>('/api/auth/demo-session', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  updateSiteIdentity: (patch: Partial<SiteIdentityConfig>) =>
    apiJson<{ ok: boolean; identity: SiteIdentityConfig }>('/api/admin/identity', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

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

  getManagedUsers: () => apiJson<{ ok: boolean; users: ManagedUserRecord[] }>('/api/admin/users'),

  createManagedUser: (payload: {
    fullName: string;
    email: string;
    role: ManagedUserRole;
    status?: ManagedUserStatus;
    planCode?: PlanCode;
    company?: string;
    phone?: string;
    countryCode?: string;
    notes?: string;
  }) =>
    apiJson<{ ok: boolean; user: ManagedUserRecord }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateManagedUser: (id: string, patch: Partial<ManagedUserRecord>) =>
    apiJson<{ ok: boolean; user: ManagedUserRecord }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteManagedUser: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getPublicWordPressInfo: () =>
    apiJson<{ ok: boolean; downloadUrl: string } & WordPressPackageInfo>('/api/public/wordpress-info'),

  publicExpressAudit: (url: string) =>
    apiJson<{ ok: boolean; report: AuditReport; readOnlyNotice: string; dataSource: 'crawler' }>('/api/public/express-audit', {
      method: 'POST',
      body: JSON.stringify({ url }),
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
      originalSizeBytes?: number;
    }
  ) => {
    const params = new URLSearchParams();
    if (opts?.siteId) params.set('siteId', opts.siteId);
    params.set('preset', opts?.preset || 'balanced');
    params.set('purpose', opts?.purpose || 'standard');
    if (opts?.classification) params.set('classification', opts.classification);
    params.set('protectOriginal', String(Boolean(opts?.protectOriginal)));
    params.set('filename', file.name);

    const token = getInMemoryAccessToken();
    const res = await fetch(`/api/storage/b2/compress-and-upload?${params.toString()}`, {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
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

  fetchGa4Report: (propertyId: string) =>
    apiJson<{
      ok: boolean;
      source: 'ga4';
      dataStatus: 'official';
      propertyId: string;
      period: string;
      fetchedAt: string;
      metrics: { activeUsers: number; sessions: number; screenPageViews: number; conversions: number };
    }>('/api/connectors/ga4/report', { method: 'POST', body: JSON.stringify({ propertyId }) }),

  fetchGscReport: (siteUrl: string) =>
    apiJson<{
      ok: boolean;
      source: 'gsc';
      dataStatus: 'official';
      siteUrl: string;
      period: string;
      fetchedAt: string;
      queries: Array<{ query: string; clicks: number; impressions: number; ctrPct: number; position: number }>;
    }>('/api/connectors/gsc/report', { method: 'POST', body: JSON.stringify({ siteUrl }) }),

  fetchBingReport: (siteUrl: string) =>
    apiJson<{
      ok: boolean;
      source: 'bing';
      dataStatus: 'official';
      queries: Array<{ query: string; clicks: number; impressions: number; position: number }>;
    }>('/api/connectors/bing/report', { method: 'POST', body: JSON.stringify({ siteUrl }) }),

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
};
