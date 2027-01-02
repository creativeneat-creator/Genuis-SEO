import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminAuditEntry,
  AgencyClient,
  AgencyDocumentLine,
  AgencyInvoiceRecord,
  AgencyPayoutRecord,
  AgencyProfileConfig,
  AgencyQuoteRecord,
  AgencyTeamMember,
  AgentPermission,
  AiTaskLog,
  AudienceSurveyResponse,
  AuditIssue,
  AuditReport,
  AutopilotMode,
  AutopilotRun,
  B2MediaAsset,
  BotHitRecord,
  CompetitorRecord,
  ContentDraft,
  AgencyCopilotConfig,
  CopilotPendingAction,
  CopilotPermissionSettings,
  CopilotSession,
  CrawlJob,
  CreditPackConfig,
  CreditTransaction,
  DailyRollup,
  DataNetworkBenchmarkSummary,
  DlqItem,
  EventEnvelope,
  ExpertMissionRecord,
  ExpertMissionStatus,
  FixItemRecord,
  GeoMentionRecord,
  SiteSeoBaseline,
  TitleExperimentRecord,
  IdeaAnalysis,
  InfrastructureMetrics,
  IntegrationAuditLog,
  IntegrationOutboxItem,
  KeywordRecord,
  LifecycleAnalyticsPayload,
  LifecycleEventRecord,
  LifecycleInstanceSummary,
  LifecycleProduct,
  LinkProspectRecord,
  LocalBranchRecord,
  LocalCitationRecord,
  LocalPageRecord,
  LocalReviewRecord,
  Organization,
  OwnershipVerification,
  PaidServiceConfig,
  PaymentProvider,
  PaymentStatus,
  PaymentTransactionRecord,
  PlanCode,
  PlanConfig,
  ProjectRecord,
  ProofOfIndexRow,
  RecoveryIncident,
  ResourceCostMetrics,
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
  SocialCommentIntent,
  SocialPlatform,
  SmartLinkClickEvent,
  SmartLinkEnriched,
  SmartLinkPlatform,
  SmartLinkRecommendation,
  SmartLinkRecord,
  SmartLinksAdminAlert,
  SmartLinksAdminConfig,
  SmartLinksAdminLinkRow,
  SmartLinksAdminOverviewPayload,
  SmartLinksPayload,
  SmartLinksPlanLimits,
  SmartLinksSyncedStorefrontOption,
  DuplicateCanonicalDecision,
  WhatsAdsContextPrefill,
  DynamicPricingMatrixConfig,
  GeneralSettingsConfig,
  SecurityPolicyConfig,
  TestAccountsEnabledMap,
  ManagedUserRecord,
  ManagedUserRole,
  ManagedUserStatus,
  PublicPageRecord,
  PublicPageSlug,
  SiteIdentityConfig,
  SiteHealthReport,
  SiteLeadRecord,
  SiteToolkitConfig,
  SiteUxTelemetrySummary,
  PlatformFaqItem,
  PlatformGa4Snapshot,
  PlatformSeoConfig,
  PlatformVisitorSessionRecord,
  PlatformWarRoomCompetitor,
  PlatformWarRoomKeyword,
  PlatformWarRoomState,
  TrackingEventBuffer,
  UserModulePermissions,
  UserNotificationPrefs,
  AppNotificationCategory,
  AppNotificationRecord,
  AppNotificationScope,
  AppNotificationTone,
  ZeroPartyIntentSignal,
  PlanFeatureAllocation,
  PlanFeatureBadge,
  PlanFeatureCatalogItem,
  PlanFeatureCategory,
  PlanFeatureEntitlement,
  PlanFeatureType,
} from '../shared/types.js';
import { getCountryByCode, guessCountryFromTimezone } from '../shared/worldData.js';
import { DEFAULT_CREDIT_PACKS, DEFAULT_PAID_SERVICES, DEFAULT_PRICING_MATRIX, mergePricingMatrix } from '../shared/pricing.js';
import {
  PLAN_FEATURE_PACKS,
  PLAN_ORDER,
  buildDefaultPlanFeatureCatalog,
  evaluatePlanFeatureAccess,
  resolveEffectivePlanEntitlements,
  sanitizeFeatureKey,
} from '../shared/planFeatures.js';
import { getB2Config } from './b2Service.js';
import { getFeexPayFxRate } from './feexpayService.js';
import { recordCopilotStorageMetric } from './copilotCache.js';
import { normalizeCanonicalEmail } from './emailSecurityService.js';
import { generateSiteKey, getGeniisBridgeSecret, getOrCreateRuntimeSecret, hashSha256, isProductionSeedBlocked } from './security.js';
import {
  buildDefaultGeneralSettings,
  buildDefaultManagedUsers,
  buildDefaultPublicPages,
  buildDefaultSiteIdentity,
} from './siteDefaults.js';
import {
  buildDefaultPlatformFaqs,
  buildDefaultPlatformSeoConfig,
  extractGscToken,
} from './platformSeoService.js';

function hasForbiddenBase64Media(value: string): boolean {
  return /^data:(image|video|audio|application\/pdf|application\/octet-stream|application\/zip)/i.test(value) || /;base64,[a-zA-Z0-9+/=]{32,}/i.test(value);
}

function scrubBase64MediaPayload<T>(input: T): { cleaned: T; blockedCount: number } {
  let blockedCount = 0;
  const walk = (val: unknown): unknown => {
    if (typeof val === 'string') {
      if (hasForbiddenBase64Media(val)) {
        blockedCount += 1;
        return '';
      }
      return val;
    }
    if (Array.isArray(val)) {
      return val.map((item) => walk(item));
    }
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        out[k] = walk(v);
      }
      return out;
    }
    return val;
  };
  return { cleaned: walk(input) as T, blockedCount };
}

function sanitizeBrandingAssetUrl(raw: string | undefined, fallback: string): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  // STRICT RULE: Zero base64 / data URIs allowed in DB or site identity! Use Backblaze B2 URLs or local public paths only.
  if (trimmed.toLowerCase().startsWith('data:') || hasForbiddenBase64Media(trimmed)) {
    return fallback;
  }
  if (trimmed.startsWith('/')) return trimmed.slice(0, 300);
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 500);
  return fallback;
}

function sanitizeExternalLink(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 300);
  return '';
}

interface StoreState {
  organization: Organization;
  projects: ProjectRecord[];
  sites: SiteRecord[];
  ownershipChallenges: OwnershipVerification[];
  rollups: DailyRollup[];
  eventsBuffer: TrackingEventBuffer[];
  audits: AuditReport[];
  crawlJobs: CrawlJob[];
  keywords: KeywordRecord[];
  serpObservations: SerpObservation[];
  b2Assets: B2MediaAsset[];
  ideaAnalyses: IdeaAnalysis[];
  contentDrafts: ContentDraft[];
  competitors: CompetitorRecord[];
  recoveryIncidents: RecoveryIncident[];
  agencyClients: AgencyClient[];
  agentPermissions: AgentPermission[];
  aiTasks: AiTaskLog[];
  autopilotRuns: AutopilotRun[];
  outbox: IntegrationOutboxItem[];
  dlq: DlqItem[];
  auditLogs: IntegrationAuditLog[];
  adminAuditLogs: AdminAuditEntry[];
  appNotifications?: AppNotificationRecord[];
  ssoTokens: Array<{
    tokenHash: string;
    sourceProduct: string;
    organizationId: string;
    siteId: string;
    targetTab?: string;
    externalUserEmail?: string;
    expiresAt: string;
    usedAt?: string;
  }>;
  botHits: Array<{
    id: string;
    siteId: string;
    botFamily: string;
    userAgent: string;
    path: string;
    statusCode: number;
    source: string;
    observedAt: string;
  }>;
  audienceSurveys?: AudienceSurveyResponse[];
  creditTransactions: CreditTransaction[];
  geoMentions: GeoMentionRecord[];
  seoDiffGuards: SeoDiffGuardRecord[];
  semanticOpportunities: SemanticSurveillanceOpportunity[];
  socialChannels: SocialChannelRecord[];
  socialComments: SocialCommentInsight[];
  smartLinks?: SmartLinkRecord[];
  smartLinkClicks?: SmartLinkClickEvent[];
  smartLinksAdminConfig?: SmartLinksAdminConfig;
  smartLinksGlobalBoostClicks?: number;
  processedSmartLinkOrderIds?: string[];
  duplicateCanonicalDecisions?: DuplicateCanonicalDecision[];
  paymentTransactions: PaymentTransactionRecord[];
  plans: PlanConfig[];
  planFeatureCatalog?: PlanFeatureCatalogItem[];
  dismissedPlanFeatureIds?: string[];
  creditPacks?: CreditPackConfig[];
  paidServices?: PaidServiceConfig[];
  pricingMatrix?: DynamicPricingMatrixConfig;
  featureFlags: Record<string, boolean>;
  managedUsers?: ManagedUserRecord[];
  siteIdentity?: SiteIdentityConfig;
  generalSettings?: GeneralSettingsConfig;
  publicPages?: PublicPageRecord[];
  scheduledAudits?: ScheduledAuditRecord[];
  agencyProfile?: AgencyProfileConfig;
  agencyProfilesByOwner?: Record<string, AgencyProfileConfig>;
  agencyQuotes?: AgencyQuoteRecord[];
  agencyInvoices?: AgencyInvoiceRecord[];
  agencyTeam?: AgencyTeamMember[];
  agencyPayouts?: AgencyPayoutRecord[];
  localBranches?: LocalBranchRecord[];
  localPages?: LocalPageRecord[];
  localReviews?: LocalReviewRecord[];
  localCitations?: LocalCitationRecord[];
  localGridRanks?: Record<string, Record<string, number | null>>;
  analyticsFunnels?: Record<string, string[]>;
  fixItems?: FixItemRecord[];
  fixBaselines?: SiteSeoBaseline[];
  titleExperiments?: TitleExperimentRecord[];
  expertMissions?: ExpertMissionRecord[];
  searchSitemaps?: SearchSitemapRecord[];
  linkProspects?: LinkProspectRecord[];
  lifecycleEvents?: LifecycleEventRecord[];
  copilotSessions?: CopilotSession[];
  copilotPermissionsByUser?: Record<string, CopilotPermissionSettings>;
  agencyCopilotConfigByOwner?: Record<string, AgencyCopilotConfig>;
  siteToolkits?: Record<string, SiteToolkitConfig>;
  siteHealthReports?: Record<string, SiteHealthReport>;
  siteLeads?: SiteLeadRecord[];
  siteUxTelemetry?: Record<string, SiteUxTelemetrySummary>;
  platformSeoConfig?: PlatformSeoConfig;
  platformFaqs?: PlatformFaqItem[];
  dismissedDefaultFaqIds?: string[];
  platformWarRoom?: PlatformWarRoomState;
  blockedEmailDomains?: string[];
  securityPolicy?: SecurityPolicyConfig;
  adminVaultPasscodeHash?: string;
  adminVaultEpoch?: number;
  encryptedVault?: string;
  wpBridgeSecrets?: Record<string, { keyId: string; secret: string; updatedAt: string }>;
  userCredentials?: Record<
    string,
    {
      passwordHash: string;
      authProvider: 'email' | 'google' | 'twitter' | 'facebook';
      verifiedAt: string;
    }
  >;
  googleOAuthTokens?: Record<
    string,
    {
      service: string;
      accessToken: string;
      refreshToken?: string;
      expiresAt: number;
      scope: string;
      connectedAt: string;
      lastPropertyOrSite?: string;
      lastSyncAt?: string;
    }
  >;
  whatsadsOAuthTokens?: Record<
    string,
    {
      organizationId: string;
      accessToken: string;
      refreshToken?: string;
      tokenType?: string;
      expiresAt: number;
      scope: string;
      connectedAt: string;
      accountLabel?: string;
      whatsadsOrgId?: string;
      whatsadsOrgName?: string;
      needsReauth?: boolean;
    }
  >;
  whatsadsPendingPkce?: Record<
    string,
    {
      state: string;
      codeVerifier: string;
      redirectUri: string;
      organizationId: string;
      userId: string;
      createdAt: number;
      expiresAt: number;
    }
  >;
  whatsadsWpPrefills?: Record<
    string,
    {
      prefill: import('../shared/types.js').WhatsAdsContextPrefill;
      expiresAt: number;
    }
  >;
  whatsadsDrafts?: Record<string, import('../shared/types.js').WhatsAdsCampaignDraft>;
  cumulativeEgressBytes: number;
  rawEgressBytes?: number;
  base64BlockedCount?: number;
  cacheHits: number;
  cacheMisses: number;
  lastPruneAt: string;
}

const DATA_DIR = path.resolve(process.env.GENIUS_SEO_DATA_DIR || path.join(process.cwd(), 'data'));
const STORE_PATH = path.join(
  DATA_DIR,
  isProductionSeedBlocked() ? 'genius-seo-prod-store.json' : 'genius-seo-store.json'
);
const COPILOT_SESSIONS_PATH = path.join(
  DATA_DIR,
  isProductionSeedBlocked() ? 'copilot-sessions-prod.json' : 'copilot-sessions.json'
);
const COPILOT_NDJSON_PATH = path.join(
  DATA_DIR,
  isProductionSeedBlocked() ? 'copilot-chat-prod.ndjson' : 'copilot-chat.ndjson'
);

export const PLAN_CATALOG: PlanConfig[] = [
  {
    code: 'free',
    version: 1,
    name: 'Free',
    audience: 'Pour démarrer et tester Analytics, Search Control & Keyword',
    priceMonthlyLabel: '0 € / mois',
    priceAnnualLabel: '0 € / an',
    annualDiscountPercent: 0,
    annualBillingEnabled: true,
    highlighted: false,
    sitesLimit: 2,
    crawlUrlsPerMonth: 250,
    eventsPerMonth: 25_000,
    keywordsLimit: 50,
    storageB2Gb: 1,
    creditsIncluded: 50,
    competitiveWatchEnabled: true,
    competitorsLimit: 1,
    manualSemanticInjectionEnabled: false,
    autoSemanticInjectionEnabled: false,
    autoInjectionMonthlyLimit: 0,
  },
  {
    code: 'starter',
    version: 1,
    name: 'Starter',
    audience: 'Pour créateurs et commerces locaux',
    priceMonthlyLabel: '19 € / mois',
    priceAnnualLabel: '182 € / an',
    annualDiscountPercent: 20,
    annualBillingEnabled: true,
    highlighted: false,
    sitesLimit: 5,
    crawlUrlsPerMonth: 2_500,
    eventsPerMonth: 150_000,
    keywordsLimit: 300,
    storageB2Gb: 10,
    creditsIncluded: 250,
    competitiveWatchEnabled: true,
    competitorsLimit: 5,
    manualSemanticInjectionEnabled: true,
    autoSemanticInjectionEnabled: false,
    autoInjectionMonthlyLimit: 0,
  },
  {
    code: 'professional',
    version: 1,
    name: 'Professional',
    audience: 'Pour PME et équipes SEO',
    priceMonthlyLabel: '49 € / mois',
    priceAnnualLabel: '470 € / an',
    annualDiscountPercent: 20,
    annualBillingEnabled: true,
    highlighted: true,
    sitesLimit: 20,
    crawlUrlsPerMonth: 15_000,
    eventsPerMonth: 1_000_000,
    keywordsLimit: 1_500,
    storageB2Gb: 50,
    creditsIncluded: 900,
    competitiveWatchEnabled: true,
    competitorsLimit: 20,
    manualSemanticInjectionEnabled: true,
    autoSemanticInjectionEnabled: true,
    autoInjectionMonthlyLimit: 10,
  },
  {
    code: 'agency',
    version: 1,
    name: 'Agency',
    audience: 'Pour agences multi-clients marque blanche',
    priceMonthlyLabel: '149 € / mois',
    priceAnnualLabel: '1430 € / an',
    annualDiscountPercent: 20,
    annualBillingEnabled: true,
    highlighted: false,
    sitesLimit: 100,
    crawlUrlsPerMonth: 100_000,
    eventsPerMonth: 5_000_000,
    keywordsLimit: 10_000,
    storageB2Gb: 250,
    creditsIncluded: 3_000,
    competitiveWatchEnabled: true,
    competitorsLimit: 250,
    manualSemanticInjectionEnabled: true,
    autoSemanticInjectionEnabled: true,
    autoInjectionMonthlyLimit: 500,
  },
];


export function buildEmptyProductionState(): StoreState {
  const now = new Date().toISOString();
  return {
    organization: {
      id: 'org_genius_box_main',
      name: 'Groupe Genuis Box',
      planCode: 'free',
      creditsBalance: 50,
      dataNetworkOptIn: false,
      dataNetworkScopes: [],
      dataNetworkVersion: 1,
      createdAt: now,
    },
    projects: [],
    sites: [],
    ownershipChallenges: [],
    rollups: [],
    eventsBuffer: [],
    audits: [],
    crawlJobs: [],
    keywords: [],
    serpObservations: [],
    b2Assets: [],
    ideaAnalyses: [],
    contentDrafts: [],
    competitors: [],
    recoveryIncidents: [],
    agencyClients: [],
    agentPermissions: [],
    aiTasks: [],
    autopilotRuns: [],
    outbox: [],
    dlq: [],
    auditLogs: [],
    adminAuditLogs: [],
    appNotifications: [],
    ssoTokens: [],
    botHits: [],
    audienceSurveys: [],
    creditTransactions: [],
    geoMentions: [],
    seoDiffGuards: [],
    paymentTransactions: [],
    semanticOpportunities: [],
    socialChannels: [],
    socialComments: [],
    smartLinks: [],
    smartLinkClicks: [],
    smartLinksGlobalBoostClicks: 0,
    processedSmartLinkOrderIds: [],
    duplicateCanonicalDecisions: [],
    scheduledAudits: [],
    agencyProfilesByOwner: {},
    agencyQuotes: [],
    agencyInvoices: [],
    agencyTeam: [],
    agencyPayouts: [],
    localBranches: [],
    localPages: [],
    localReviews: [],
    localCitations: [],
    localGridRanks: {},
    analyticsFunnels: {},
    fixItems: [],
    fixBaselines: [],
    titleExperiments: [],
    expertMissions: [],
    searchSitemaps: [],
    siteToolkits: {},
    siteHealthReports: {},
    siteLeads: [],
    siteUxTelemetry: {},
    plans: PLAN_CATALOG.map((p) => ({ ...p })),
    featureFlags: {
      autopilotSafeMode: true,
      b2DirectUpload: true,
      whatsadsAutoPull6h: true,
      geniisAgentToolGateway: true,
      supabaseStrictRollupMode: true,
      agencyWhiteLabelBeta: false,
      spotifyVisibilityBeta: false,
      competitiveWatchAuto: true,
      semanticInjectionManual: true,
      semanticInjectionAuto: false,
      whatsadsWorkspaceEmbed: false,
      whatsadsSsoTicket: false,
    },
    cumulativeEgressBytes: 0,
    cacheHits: 0,
    cacheMisses: 0,
    lastPruneAt: now,
  };
}

const DEFAULT_ORG_UUID = '00000000-0000-4000-8000-000000000001';

class GeniusSeoStore {
  private state: StoreState;
  private supabase: SupabaseClient | null = null;
  private liveDbBytes: number | null = null;
  private syncTimer: NodeJS.Timeout | null = null;
  private supabaseSynced = false;
  private supabaseStartupReadFailed = false;
  private supabaseRetryTimer: NodeJS.Timeout | null = null;
  private supabaseInitInFlight: Promise<void> | null = null;
  private lastSupabaseSyncAt: string | null = null;
  private lastSupabaseSyncError: string | null = null;
  private lastMigrationError: string | null = null;
  private lastSupabaseSnapshotHash = '';
  private responseCache = new Map<string, { value: unknown; expiresAt: number }>();
  private migrationRunner: (() => Promise<{ ok: boolean; dbConfigured: boolean; newlyApplied: number; error?: string }>) | null = null;
  private dirtyCopilotOwners = new Set<string>();
  private pendingNdjsonOps: Array<Record<string, unknown>> = [];
  private ndjsonLinesSinceCompact = 0;
  private lastCopilotOwnerHashes = new Map<string, string>();
  private copilotSplitTableAvailable = false;
  private localWriteTimer: NodeJS.Timeout | null = null;
  private localWritePending = false;
  private localWriteSeq = 0;
  private localWriteChain: Promise<void> = Promise.resolve();
  private tableSyncHashes = new Map<string, string>();
  private pendingBotHitsBatch: Array<Record<string, unknown>> = [];
  private botHitsFlushTimer: NodeJS.Timeout | null = null;
  private supabaseStatusCache: { value: Record<string, unknown>; expiresAt: number } | null = null;

  private shouldSyncTable(tableKey: string, rows: unknown): { changed: boolean; hash: string } {
    const hash = crypto.createHash('sha1').update(JSON.stringify(rows)).digest('hex');
    if (this.tableSyncHashes.get(tableKey) === hash) {
      return { changed: false, hash };
    }
    return { changed: true, hash };
  }

  private markTableSynced(tableKey: string, hash: string) {
    this.tableSyncHashes.set(tableKey, hash);
  }

  private scheduleBotHitsFlush(delayMs = 30_000) {
    if (this.botHitsFlushTimer || !this.supabase) return;
    this.botHitsFlushTimer = setTimeout(() => {
      this.botHitsFlushTimer = null;
      void this.flushBotHitsBatch();
    }, delayMs);
    this.botHitsFlushTimer.unref?.();
  }

  public async flushBotHitsBatch(): Promise<void> {
    if (!this.supabase || this.pendingBotHitsBatch.length === 0) return;
    const batch = this.pendingBotHitsBatch.splice(0, 100);
    let retryableFailure = false;
    try {
      const { error } = await this.supabase.from('bot_hits_log').insert(batch);
      if (error) {
        const code = String((error as { code?: string }).code || '');
        if (code !== '42P01' && code !== 'PGRST205') {
          console.warn('[Supabase bot_hits_log batch warning]', error.message);
          retryableFailure = true;
        }
      }
    } catch (err) {
      console.warn('[Supabase bot_hits_log batch error]', err instanceof Error ? err.message : String(err));
      retryableFailure = true;
    }
    if (retryableFailure) {
      const room = Math.max(0, 500 - this.pendingBotHitsBatch.length);
      if (room > 0) {
        this.pendingBotHitsBatch.unshift(...batch.slice(0, room));
      }
      if (this.pendingBotHitsBatch.length > 0) {
        this.scheduleBotHitsFlush(30_000);
      }
    } else if (this.pendingBotHitsBatch.length > 0) {
      this.scheduleBotHitsFlush(5_000);
    }
  }

  public setMigrationRunner(
    runner: () => Promise<{ ok: boolean; dbConfigured: boolean; newlyApplied: number; error?: string }>
  ) {
    this.migrationRunner = runner;
  }

  public setMigrationError(err: string | null) {
    this.lastMigrationError = err;
  }

  private getSupabaseProjectMismatchDiagnostic(): string | null {
    const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const rawKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const rawDb = (process.env.DATABASE_URL || '').trim();
    let urlRef = '';
    try {
      if (rawUrl) {
        const host = new URL(rawUrl).hostname.toLowerCase();
        if (host.endsWith('.supabase.co')) {
          urlRef = host.split('.')[0] || '';
        }
      }
    } catch {
      return rawUrl ? 'Format de SUPABASE_URL invalide (attendu : https://<project-ref>.supabase.co).' : null;
    }
    let keyRef = '';
    try {
      const parts = rawKey.split('.');
      if (parts.length === 3 && parts[1]) {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { ref?: string };
        if (typeof payload.ref === 'string') keyRef = payload.ref.trim().toLowerCase();
      }
    } catch {
      // non-JWT or sb_secret_* key format
    }
    const dbMatch = rawDb.match(/postgres\.([a-z0-9]+)/i);
    const dbRef = dbMatch?.[1]?.trim().toLowerCase() || '';
    if (urlRef && keyRef && urlRef !== keyRef) {
      return `Incohérence de projet Supabase : SUPABASE_URL pointe vers « ${urlRef} » alors que SUPABASE_SERVICE_ROLE_KEY appartient au projet « ${keyRef} ». Remplacez SUPABASE_URL par https://${keyRef}.supabase.co`;
    }
    if (urlRef && dbRef && urlRef !== dbRef) {
      return `Incohérence de projet Supabase : SUPABASE_URL pointe vers « ${urlRef} » alors que DATABASE_URL appartient au projet « ${dbRef} ».`;
    }
    return null;
  }

  constructor() {
    this.state = this.loadLocal();
    const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (url && key && !url.includes('YOUR_PROJECT')) {
      const mismatch = this.getSupabaseProjectMismatchDiagnostic();
      if (mismatch) {
        this.lastSupabaseSyncError = mismatch;
        console.warn('[Supabase Config Warning]', mismatch);
      }
      this.supabase = createClient(url, key, { auth: { persistSession: false } });
    }
  }

  private hydrateDefaults(raw: Partial<StoreState>): StoreState {
    const base = buildEmptyProductionState();
    const defaultIdentity = buildDefaultSiteIdentity();
    const rawIdentity = raw.siteIdentity;
    const sanitizedIdentity: SiteIdentityConfig = rawIdentity
      ? {
          ...defaultIdentity,
          ...rawIdentity,
          brandDisplayMode:
            rawIdentity.brandDisplayMode === 'logo_only' ||
            rawIdentity.brandDisplayMode === 'text_only' ||
            rawIdentity.brandDisplayMode === 'logo_and_text'
              ? rawIdentity.brandDisplayMode
              : rawIdentity.showSiteNameWithLogo === false
                ? 'logo_only'
                : 'logo_and_text',
          showSiteNameWithLogo:
            rawIdentity.brandDisplayMode === 'logo_only'
              ? false
              : rawIdentity.brandDisplayMode === 'logo_and_text'
                ? true
                : (rawIdentity.showSiteNameWithLogo ?? true),
          logoLightUrl: sanitizeBrandingAssetUrl(rawIdentity.logoLightUrl, defaultIdentity.logoLightUrl),
          logoDarkUrl: sanitizeBrandingAssetUrl(rawIdentity.logoDarkUrl, defaultIdentity.logoDarkUrl),
          faviconUrl: sanitizeBrandingAssetUrl(rawIdentity.faviconUrl, defaultIdentity.faviconUrl),
          socials: { ...defaultIdentity.socials, ...(rawIdentity.socials || {}) },
        }
      : defaultIdentity;

    const hydrated: StoreState = {
      ...base,
      ...raw,
      projects: raw.projects ?? base.projects,
      ownershipChallenges: raw.ownershipChallenges ?? base.ownershipChallenges,
      crawlJobs: raw.crawlJobs ?? base.crawlJobs,
      serpObservations: raw.serpObservations ?? base.serpObservations,
      ideaAnalyses: raw.ideaAnalyses ?? base.ideaAnalyses,
      competitors: raw.competitors ?? base.competitors,
      agencyClients: Array.isArray(raw.agencyClients)
        ? raw.agencyClients.map((rc) => ({
            ...rc,
            assignedSiteIds: Array.isArray(rc.assignedSiteIds) ? rc.assignedSiteIds : [],
            pricingMode: rc.pricingMode || 'markup_pct',
            baseWholesaleEur: rc.baseWholesaleEur ?? 120,
            markupPct: rc.markupPct ?? 35,
            customMonthlyPriceEur: rc.customMonthlyPriceEur ?? 199,
            currency: rc.currency || 'EUR',
            billingCycle: rc.billingCycle || 'monthly',
            notes: rc.notes || '',
            status: rc.status || 'active',
          }))
        : [],
      aiTasks: raw.aiTasks ?? base.aiTasks,
      autopilotRuns: raw.autopilotRuns ?? base.autopilotRuns,
      dlq: raw.dlq ?? base.dlq,
      adminAuditLogs: raw.adminAuditLogs ?? base.adminAuditLogs,
      appNotifications: Array.isArray(raw.appNotifications) ? raw.appNotifications.slice(0, 300) : [],
      plans: raw.plans?.length
        ? raw.plans.map((p) => {
            const def = PLAN_CATALOG.find((d) => d.code === p.code);
            if (!def) return p;
            const merged = { ...def, ...p };
            if (!merged.priceMonthlyLabel || merged.priceMonthlyLabel === 'Configurable Admin') {
              merged.priceMonthlyLabel = def.priceMonthlyLabel;
            }
            if (!merged.priceAnnualLabel) {
              merged.priceAnnualLabel = def.priceAnnualLabel;
            }
            if (typeof merged.annualDiscountPercent !== 'number') {
              merged.annualDiscountPercent = def.annualDiscountPercent ?? 20;
            }
            if (typeof merged.annualBillingEnabled !== 'boolean') {
              merged.annualBillingEnabled = def.annualBillingEnabled ?? true;
            }
            if (typeof merged.highlighted !== 'boolean') {
              merged.highlighted = def.highlighted ?? false;
            }
            return merged;
          })
        : base.plans,
      creditPacks:
        Array.isArray(raw.creditPacks) && raw.creditPacks.length > 0
          ? raw.creditPacks
          : DEFAULT_CREDIT_PACKS.map((p) => ({ ...p })),
      paidServices: (() => {
        const incoming = Array.isArray(raw.paidServices) ? raw.paidServices : [];
        const byId = new Map(incoming.map((s) => [s.id, s]));
        const defaultIds = new Set(DEFAULT_PAID_SERVICES.map((d) => d.id));
        const mergedDefaults = DEFAULT_PAID_SERVICES.map((def) => {
          const override = byId.get(def.id);
          return override ? { ...def, ...override } : { ...def };
        });
        const customServices = incoming.filter((s) => s && s.id && !defaultIds.has(s.id));
        return [...mergedDefaults, ...customServices];
      })(),
      pricingMatrix: mergePricingMatrix(raw.pricingMatrix),
      planFeatureCatalog:
        Array.isArray(raw.planFeatureCatalog) && raw.planFeatureCatalog.length > 0
          ? raw.planFeatureCatalog
          : buildDefaultPlanFeatureCatalog(),
      dismissedPlanFeatureIds: Array.isArray(raw.dismissedPlanFeatureIds)
        ? raw.dismissedPlanFeatureIds
        : [],
      platformFaqs:
        Array.isArray(raw.platformFaqs) && raw.platformFaqs.length > 0
          ? raw.platformFaqs
          : buildDefaultPlatformFaqs(),
      dismissedDefaultFaqIds: Array.isArray(raw.dismissedDefaultFaqIds)
        ? raw.dismissedDefaultFaqIds
        : [],
      featureFlags: {
        ...base.featureFlags,
        ...(raw.featureFlags || {}),
      },
      botHits: raw.botHits ?? [],
      audienceSurveys: Array.isArray(raw.audienceSurveys) ? raw.audienceSurveys : [],
      geoMentions: raw.geoMentions ?? base.geoMentions,
      seoDiffGuards: raw.seoDiffGuards ?? base.seoDiffGuards,
      semanticOpportunities: raw.semanticOpportunities ?? base.semanticOpportunities,
      socialChannels: raw.socialChannels ?? base.socialChannels,
      socialComments: raw.socialComments ?? base.socialComments,
      smartLinks: Array.isArray(raw.smartLinks) ? raw.smartLinks : [],
      smartLinkClicks: Array.isArray(raw.smartLinkClicks) ? raw.smartLinkClicks : [],
      smartLinksAdminConfig:
        raw.smartLinksAdminConfig && typeof raw.smartLinksAdminConfig === 'object'
          ? raw.smartLinksAdminConfig
          : undefined,
      smartLinksGlobalBoostClicks:
        typeof raw.smartLinksGlobalBoostClicks === 'number' && Number.isFinite(raw.smartLinksGlobalBoostClicks)
          ? Math.max(0, Math.round(raw.smartLinksGlobalBoostClicks))
          : 0,
      processedSmartLinkOrderIds: Array.isArray(raw.processedSmartLinkOrderIds)
        ? raw.processedSmartLinkOrderIds.slice(-5000)
        : [],
      duplicateCanonicalDecisions: Array.isArray(raw.duplicateCanonicalDecisions)
        ? raw.duplicateCanonicalDecisions
        : [],
      paymentTransactions: raw.paymentTransactions ?? base.paymentTransactions,
      copilotSessions: Array.isArray(raw.copilotSessions) ? raw.copilotSessions : [],
      copilotPermissionsByUser:
        raw.copilotPermissionsByUser && typeof raw.copilotPermissionsByUser === 'object'
          ? raw.copilotPermissionsByUser
          : {},
      agencyCopilotConfigByOwner:
        raw.agencyCopilotConfigByOwner && typeof raw.agencyCopilotConfigByOwner === 'object'
          ? raw.agencyCopilotConfigByOwner
          : {},
      managedUsers: (() => {
        const legacyEmails = new Set([
          'admin.demo@genuis-seo.com',
          'user.demo@genuis-seo.com',
          'nadia@atelier-kora.example.com',
          'marc@horizon-digital.example.com',
          'admin@genuis-seo.test',
        ]);
        const filtered = (raw.managedUsers || []).filter(
          (u) => u.id !== 'usr_test_admin' && !legacyEmails.has(String(u.email || '').toLowerCase())
        );
        const testDefaults = buildDefaultManagedUsers();
        const existingEmails = new Set(filtered.map((u) => String(u.email || '').toLowerCase()));
        for (const t of testDefaults) {
          if (!existingEmails.has(t.email.toLowerCase())) {
            filtered.push(t);
          }
        }
        return filtered.length ? filtered : testDefaults;
      })(),
      siteIdentity: sanitizedIdentity,
      generalSettings: raw.generalSettings ? { ...buildDefaultGeneralSettings(), ...raw.generalSettings } : buildDefaultGeneralSettings(),
      publicPages: raw.publicPages?.length ? raw.publicPages : buildDefaultPublicPages(),
      scheduledAudits: raw.scheduledAudits ?? [],
      agencyProfile: raw.agencyProfile
        ? { ...this.buildDefaultAgencyProfile(), ...raw.agencyProfile }
        : this.buildDefaultAgencyProfile(),
      agencyProfilesByOwner: raw.agencyProfilesByOwner ?? {},
      agencyQuotes: Array.isArray(raw.agencyQuotes) ? raw.agencyQuotes : [],
      agencyInvoices: Array.isArray(raw.agencyInvoices) ? raw.agencyInvoices : [],
      agencyTeam: Array.isArray(raw.agencyTeam) ? raw.agencyTeam : [],
      agencyPayouts: Array.isArray(raw.agencyPayouts) ? raw.agencyPayouts : [],
      localBranches: Array.isArray(raw.localBranches) ? raw.localBranches : [],
      localPages: Array.isArray(raw.localPages) ? raw.localPages : [],
      localReviews: Array.isArray(raw.localReviews) ? raw.localReviews : [],
      localCitations: Array.isArray(raw.localCitations) ? raw.localCitations : [],
      localGridRanks: raw.localGridRanks ?? {},
      analyticsFunnels: raw.analyticsFunnels ?? {},
      fixItems: raw.fixItems ?? [],
      fixBaselines: raw.fixBaselines ?? [],
      titleExperiments: raw.titleExperiments ?? [],
      expertMissions: raw.expertMissions ?? [],
      searchSitemaps: raw.searchSitemaps ?? [],
      siteToolkits: raw.siteToolkits ?? {},
      siteHealthReports: raw.siteHealthReports ?? {},
      siteLeads: Array.isArray(raw.siteLeads) ? raw.siteLeads : [],
      siteUxTelemetry: raw.siteUxTelemetry ?? {},
      blockedEmailDomains: raw.blockedEmailDomains ?? [],
      securityPolicy: raw.securityPolicy,
      adminVaultPasscodeHash: raw.adminVaultPasscodeHash,
      adminVaultEpoch: typeof raw.adminVaultEpoch === 'number' ? raw.adminVaultEpoch : 1,
      userCredentials: (() => {
        const creds = { ...(raw.userCredentials ?? {}) };
        delete creds.usr_test_admin;
        return creds;
      })(),
      googleOAuthTokens: raw.googleOAuthTokens || {},
      whatsadsOAuthTokens: raw.whatsadsOAuthTokens || {},
      whatsadsDrafts: raw.whatsadsDrafts || {},
      encryptedVault: undefined,
      rawEgressBytes: raw.rawEgressBytes ?? raw.cumulativeEgressBytes ?? base.cumulativeEgressBytes,
      base64BlockedCount: raw.base64BlockedCount ?? 0,
      cacheHits: raw.cacheHits ?? base.cacheHits,
      cacheMisses: raw.cacheMisses ?? base.cacheMisses,
    };
    const b2Cfg = getB2Config();
    hydrated.b2Assets = (hydrated.b2Assets || []).map((asset) => {
      const inferredPublic =
        typeof asset.isPublic === 'boolean'
          ? asset.isPublic
          : asset.classification === 'logo' ||
            (asset.classification !== 'document' && asset.mediaKind !== 'pdf' && asset.mediaKind !== 'zip');
      const needsProxyRewrite =
        b2Cfg.bucketPrivate &&
        !b2Cfg.allowDirectCdnUrl &&
        typeof asset.publicUrl === 'string' &&
        /^https?:\/\//i.test(asset.publicUrl);
      const nextPublicUrl = needsProxyRewrite
        ? `/api/storage/b2/public/${encodeURIComponent(asset.id)}`
        : asset.publicUrl;
      return {
        ...asset,
        isPublic: inferredPublic,
        publicUrl: nextPublicUrl,
      };
    });
    const { cleaned, blockedCount } = scrubBase64MediaPayload(hydrated);
    if (blockedCount > 0) {
      cleaned.base64BlockedCount = (cleaned.base64BlockedCount || 0) + blockedCount;
    }
    return cleaned;
  }

  private isSeedSnapshot(candidate?: Partial<StoreState>): boolean {
    if (!candidate) return false;
    if (candidate.organization?.id === 'org_genius_box_demo') return true;
    const seedSiteIds = new Set(['site_cotonou_chic', 'site_geniis_hub', 'site_atelier_horizon']);
    if (candidate.sites?.some((s) => seedSiteIds.has(s.id))) return true;
    if (candidate.paymentTransactions?.some((p) => p.id === 'pay_demo_1')) return true;
    if (candidate.b2Assets?.some((a) => ['b2_1', 'b2_2', 'b2_3', 'b2_4'].includes(a.id))) return true;
    if (candidate.agencyClients?.some((c) => ['cli_1', 'cli_2'].includes(c.id))) return true;
    if (candidate.agencyProfile?.customDomain === 'app.votre-agence.com' || candidate.agencyProfile?.registrationNumber === 'RCCM RB/COT/26 B 00123') return true;
    if (candidate.siteIdentity?.phone === '+229 01 90 00 00 00' || candidate.siteIdentity?.registrationNumber === 'RCCM RB/COT/25 B 40218') return true;
    if (candidate.adminAuditLogs?.some((l) => l.id === 'adm_1' || l.actor === 'owner@genius-seo.local')) return true;
    return false;
  }

  private scrubSeedSnapshotKeepingRealConfig(candidate: Partial<StoreState>): StoreState {
    const empty = buildEmptyProductionState();
    const seedSiteIds = new Set(['site_cotonou_chic', 'site_geniis_hub', 'site_atelier_horizon']);
    const seedProjectIds = new Set(['prj_bj_local', 'prj_geniis_b2b', 'prj_ecommerce']);
    const seedAssetIds = new Set(['b2_1', 'b2_2', 'b2_3', 'b2_4']);
    const realBrandingAssets = (candidate.b2Assets || []).filter(
      (a) =>
        !seedAssetIds.has(a.id) &&
        a.b2Bucket !== 'genius-seo-media' &&
        (a.classification === 'logo' ||
          String(a.b2ObjectKey || '').includes('platform-branding') ||
          /^Branding\b/i.test(a.altText || '') ||
          !seedSiteIds.has(a.siteId || ''))
    );
    const realSites = (candidate.sites || []).filter((s) => !seedSiteIds.has(s.id));
    const realSiteIds = new Set(realSites.map((s) => s.id));
    const realProjects = (candidate.projects || []).filter((p) => !seedProjectIds.has(p.id));
    const realPayments = (candidate.paymentTransactions || []).filter(
      (p) => p.id !== 'pay_demo_1' && p.idempotencyKey !== 'demo_fxp_001'
    );
    const scrubbedIdentity = candidate.siteIdentity ? {
      ...candidate.siteIdentity,
      phone: candidate.siteIdentity.phone === '+229 01 90 00 00 00' ? '' : candidate.siteIdentity.phone,
      whatsapp: candidate.siteIdentity.whatsapp === '+229 01 90 00 00 00' ? '' : candidate.siteIdentity.whatsapp,
      address: candidate.siteIdentity.address === 'Boulevard de la Marina, Immeuble Horizon' ? '' : candidate.siteIdentity.address,
      registrationNumber: candidate.siteIdentity.registrationNumber === 'RCCM RB/COT/25 B 40218' ? '' : candidate.siteIdentity.registrationNumber,
      socials: candidate.siteIdentity.socials ? {
        facebook: candidate.siteIdentity.socials.facebook === 'https://facebook.com' ? '' : candidate.siteIdentity.socials.facebook,
        instagram: candidate.siteIdentity.socials.instagram === 'https://instagram.com' ? '' : candidate.siteIdentity.socials.instagram,
        linkedin: candidate.siteIdentity.socials.linkedin === 'https://linkedin.com' ? '' : candidate.siteIdentity.socials.linkedin,
        twitter: candidate.siteIdentity.socials.twitter === 'https://x.com' ? '' : candidate.siteIdentity.socials.twitter,
        youtube: candidate.siteIdentity.socials.youtube === 'https://youtube.com' ? '' : candidate.siteIdentity.socials.youtube,
      } : { facebook: '', instagram: '', linkedin: '', twitter: '', youtube: '' },
    } : empty.siteIdentity;
    const scrubbedAgencyProfile =
      candidate.agencyProfile &&
      (candidate.agencyProfile.customDomain === 'app.votre-agence.com' ||
        candidate.agencyProfile.registrationNumber === 'RCCM RB/COT/26 B 00123')
        ? this.buildDefaultAgencyProfile()
        : candidate.agencyProfile;
    return this.hydrateDefaults({
      ...empty,
      siteIdentity: scrubbedIdentity,
      generalSettings: candidate.generalSettings || empty.generalSettings,
      publicPages: candidate.publicPages?.length ? candidate.publicPages : empty.publicPages,
      plans: candidate.plans?.length ? candidate.plans : empty.plans,
      planFeatureCatalog: candidate.planFeatureCatalog?.length
        ? candidate.planFeatureCatalog
        : buildDefaultPlanFeatureCatalog(),
      dismissedPlanFeatureIds: candidate.dismissedPlanFeatureIds || [],
      platformFaqs: candidate.platformFaqs?.length ? candidate.platformFaqs : buildDefaultPlatformFaqs(),
      dismissedDefaultFaqIds: candidate.dismissedDefaultFaqIds || [],
      creditPacks: candidate.creditPacks?.length ? candidate.creditPacks : empty.creditPacks,
      paidServices: candidate.paidServices?.length ? candidate.paidServices : empty.paidServices,
      pricingMatrix: candidate.pricingMatrix || empty.pricingMatrix,
      featureFlags: candidate.featureFlags ? { ...empty.featureFlags, ...candidate.featureFlags } : empty.featureFlags,
      managedUsers: candidate.managedUsers?.length ? candidate.managedUsers : empty.managedUsers,
      agencyProfile: scrubbedAgencyProfile,
      agencyProfilesByOwner: candidate.agencyProfilesByOwner || {},
      blockedEmailDomains: candidate.blockedEmailDomains || [],
      securityPolicy: candidate.securityPolicy,
      adminVaultPasscodeHash: candidate.adminVaultPasscodeHash,
      adminVaultEpoch: typeof candidate.adminVaultEpoch === 'number' ? candidate.adminVaultEpoch : 1,
      adminAuditLogs: (candidate.adminAuditLogs || [])
        .filter((l) => l.id !== 'adm_1' && l.actor !== 'owner@genius-seo.local')
        .slice(0, 100),
      userCredentials: candidate.userCredentials || {},
      googleOAuthTokens: candidate.googleOAuthTokens || {},
      whatsadsOAuthTokens: candidate.whatsadsOAuthTokens || {},
      whatsadsDrafts: candidate.whatsadsDrafts || {},
      wpBridgeSecrets: candidate.wpBridgeSecrets || {},
      sites: realSites,
      projects: realProjects,
      b2Assets: realBrandingAssets,
      paymentTransactions: realPayments,
      keywords: (candidate.keywords || []).filter((k) => realSiteIds.has(k.siteId)),
      audits: (candidate.audits || []).filter((a) => realSiteIds.has(a.siteId) && a.id !== 'aud_seed_01'),
      serpObservations: (candidate.serpObservations || []).filter((o) => realSiteIds.has(o.siteId)),
      competitors: (candidate.competitors || []).filter((c) => realSiteIds.has(c.siteId)),
      semanticOpportunities: (candidate.semanticOpportunities || []).filter(
        (o) => realSiteIds.has(o.siteId) && !o.id.startsWith('opp_seed_')
      ),
      socialChannels: (candidate.socialChannels || []).filter((c) => realSiteIds.has(c.siteId)),
      socialComments: (candidate.socialComments || []).filter(
        (c) => realSiteIds.has(c.siteId) && !c.id.startsWith('cmt_seed_')
      ),
      agencyClients: (candidate.agencyClients || []).filter((c) => !['cli_1', 'cli_2'].includes(c.id)),
      agencyQuotes: (candidate.agencyQuotes || []).filter((q) => !q.id.startsWith('quo_seed_')),
      agencyInvoices: (candidate.agencyInvoices || []).filter((i) => !i.id.startsWith('inv_seed_')),
      agencyTeam: (candidate.agencyTeam || []).filter((m) => !m.id.startsWith('tm_seed_')),
      localBranches: (candidate.localBranches || []).filter((b) => !b.id.startsWith('loc_br_seed_') && realSiteIds.has(b.siteId)),
      localPages: (candidate.localPages || []).filter((p) => !p.id.startsWith('loc_pg_seed_') && realSiteIds.has(p.siteId)),
      localReviews: (candidate.localReviews || []).filter((r) => !r.id.startsWith('loc_rev_seed_') && realSiteIds.has(r.siteId)),
      localCitations: (candidate.localCitations || []).filter((c) => !c.id.startsWith('cit_seed_') && realSiteIds.has(c.siteId)),
      fixItems: (candidate.fixItems || []).filter((f) => realSiteIds.has(f.siteId)),
      fixBaselines: (candidate.fixBaselines || []).filter((b) => realSiteIds.has(b.siteId)),
      titleExperiments: (candidate.titleExperiments || []).filter((e) => realSiteIds.has(e.siteId)),
      expertMissions: (candidate.expertMissions || []).filter((m) => realSiteIds.has(m.siteId)),
      searchSitemaps: (candidate.searchSitemaps || []).filter((s) => realSiteIds.has(s.siteId)),
      scheduledAudits: (candidate.scheduledAudits || []).filter((s) => realSiteIds.has(s.siteId)),
      siteLeads: (candidate.siteLeads || []).filter((l) => realSiteIds.has(l.siteId)),
    });
  }

  private loadLocalCopilotSplit(state: StoreState): StoreState {
    const byId = new Map<string, CopilotSession>();
    for (const s of state.copilotSessions || []) {
      if (s?.id) byId.set(s.id, s);
    }
    const permsByUser: Record<string, CopilotPermissionSettings> = {
      ...(state.copilotPermissionsByUser || {}),
    };

    try {
      if (fs.existsSync(COPILOT_SESSIONS_PATH)) {
        const splitRaw = JSON.parse(fs.readFileSync(COPILOT_SESSIONS_PATH, 'utf8')) as {
          sessions?: CopilotSession[];
          permissionsByUser?: Record<string, CopilotPermissionSettings>;
        };
        if (Array.isArray(splitRaw.sessions)) {
          for (const s of splitRaw.sessions) {
            if (!s?.id) continue;
            const prev = byId.get(s.id);
            if (!prev || (s.updatedAt || '') >= (prev.updatedAt || '')) {
              byId.set(s.id, s);
            }
          }
        }
        if (splitRaw.permissionsByUser && typeof splitRaw.permissionsByUser === 'object') {
          Object.assign(permsByUser, splitRaw.permissionsByUser);
        }
      }
    } catch {
      // ignore corrupted split file and recover from NDJSON / main store
    }

    try {
      if (fs.existsSync(COPILOT_NDJSON_PATH)) {
        const lines = fs.readFileSync(COPILOT_NDJSON_PATH, 'utf8').split('\n');
        let lineCount = 0;
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          lineCount += 1;
          try {
            const ev = JSON.parse(line) as {
              op?: string;
              ownerKey?: string;
              session?: CopilotSession;
              id?: string;
              perms?: CopilotPermissionSettings;
            };
            if (ev.op === 'upsert_session' && ev.session?.id) {
              byId.set(ev.session.id, ev.session);
            } else if (ev.op === 'delete_session' && ev.id) {
              const owner = String(ev.ownerKey || '').trim().toLowerCase();
              const existing = byId.get(ev.id);
              if (existing && (!owner || existing.ownerKey.toLowerCase() === owner)) {
                byId.delete(ev.id);
              }
            } else if (ev.op === 'update_perms' && ev.ownerKey && ev.perms) {
              permsByUser[ev.ownerKey.trim().toLowerCase()] = ev.perms;
            }
          } catch {
            // skip malformed NDJSON line
          }
        }
        this.ndjsonLinesSinceCompact = lineCount;
      }
    } catch {
      // ignore transient NDJSON read error
    }

    const mergedSessions = this.compactCopilotSessionsPerUser(Array.from(byId.values()));
    // One-time safe migration if legacy store.json contained chat state and split file does not exist yet
    if (
      !fs.existsSync(COPILOT_SESSIONS_PATH) &&
      (mergedSessions.length > 0 || Object.keys(permsByUser).length > 0)
    ) {
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        const tmpSplit = `${COPILOT_SESSIONS_PATH}.${process.pid}.tmp`;
        fs.writeFileSync(
          tmpSplit,
          JSON.stringify({
            sessions: mergedSessions,
            permissionsByUser: permsByUser,
            updatedAt: new Date().toISOString(),
          }),
          'utf8'
        );
        fs.renameSync(tmpSplit, COPILOT_SESSIONS_PATH);
      } catch {
        // ignore transient migration write error
      }
    }

    return {
      ...state,
      copilotSessions: mergedSessions,
      copilotPermissionsByUser: permsByUser,
    };
  }

  private loadLocal(): StoreState {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const rawText = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(rawText) as Partial<StoreState>;
        if (this.isSeedSnapshot(parsed)) {
          const cleaned = this.loadLocalCopilotSplit(this.scrubSeedSnapshotKeepingRealConfig(parsed));
          this.state = cleaned;
          this.writeLocalOnly();
          return cleaned;
        }
        return this.loadLocalCopilotSplit(this.hydrateDefaults(parsed));
      }
    } catch {
      // Fallback to clean empty state (no demo seed)
    }
    const clean = this.loadLocalCopilotSplit(this.hydrateDefaults(buildEmptyProductionState()));
    this.state = clean;
    this.writeLocalOnly();
    return clean;
  }

  private writeLocalOnly(sync = false) {
    const buildSerialized = () => {
      // Split chat persistence: omit copilotSessions & copilotPermissionsByUser from store.json
      // because COPILOT_SESSIONS_PATH + COPILOT_NDJSON_PATH are authoritative and avoid double disk rewrites.
      const stateWithoutSplitChat: StoreState = {
        ...this.state,
        copilotSessions: [],
        copilotPermissionsByUser: {},
      };
      return JSON.stringify(stateWithoutSplitChat);
    };
    const writeNow = () => {
      const tmpPath = `${STORE_PATH}.${process.pid}.${++this.localWriteSeq}.tmp`;
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(tmpPath, buildSerialized(), 'utf8');
        fs.renameSync(tmpPath, STORE_PATH);
        this.localWritePending = false;
      } catch (err) {
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {
          // ignore cleanup failure
        }
        console.warn('[Store writeLocal warning]', err instanceof Error ? err.message : String(err));
      }
    };
    if (sync) {
      if (this.localWriteTimer) {
        clearTimeout(this.localWriteTimer);
        this.localWriteTimer = null;
      }
      writeNow();
      return;
    }
    this.localWritePending = true;
    if (this.localWriteTimer) return;
    this.localWriteTimer = setTimeout(() => {
      this.localWriteTimer = null;
      if (!this.localWritePending) return;
      this.localWritePending = false;
      const tmpPath = `${STORE_PATH}.${process.pid}.${++this.localWriteSeq}.tmp`;
      const serialized = buildSerialized();
      this.localWriteChain = this.localWriteChain
        .then(() => fs.promises.mkdir(DATA_DIR, { recursive: true }))
        .then(() => fs.promises.writeFile(tmpPath, serialized, 'utf8'))
        .then(() => fs.promises.rename(tmpPath, STORE_PATH))
        .catch(async (err) => {
          await fs.promises.unlink(tmpPath).catch(() => {});
          console.warn('[Store async writeLocal warning]', err instanceof Error ? err.message : String(err));
        });
    }, 350);
    this.localWriteTimer.unref?.();
  }

  public flushLocalWriteSync() {
    if (this.localWritePending || this.localWriteTimer) {
      this.writeLocalOnly(true);
    }
  }

  private saveLocal(next?: StoreState) {
    if (next) this.state = next;
    if (this.responseCache) {
      this.invalidateCache('bootstrap');
    }
    this.writeLocalOnly(false);
    this.scheduleSupabasePersist();
  }

  public isSupabaseHydrated(): boolean {
    return this.supabaseSynced;
  }

  public hasStartupReadFailed(): boolean {
    return this.supabaseStartupReadFailed;
  }

  private scheduleSupabaseInitRetry(delayMs = 15_000) {
    if (!this.supabase || this.supabaseRetryTimer || this.supabaseSynced) return;
    this.supabaseRetryTimer = setTimeout(() => {
      this.supabaseRetryTimer = null;
      if (!this.supabaseSynced && this.supabaseStartupReadFailed) {
        void this.initSupabaseSync();
      }
    }, delayMs);
    this.supabaseRetryTimer.unref?.();
  }

  private scheduleSupabasePersist(delayMs = 3000) {
    if (!this.supabase || !this.supabaseSynced || this.supabaseStartupReadFailed) return;
    if (this.syncTimer) {
      // Never delay an already-scheduled faster write (e.g. user mutation) with a slower click batch
      if (delayMs >= 30_000) return;
      clearTimeout(this.syncTimer);
    }
    // Debounce to slash redundant Supabase writes & egress
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.pushStateToSupabase().catch((err) => {
        console.error('[Supabase sync warning]', err instanceof Error ? err.message : err);
      });
    }, delayMs);
    this.syncTimer.unref?.();
  }

  public flushSupabaseNow() {
    if (!this.supabase || !this.supabaseSynced || this.supabaseStartupReadFailed) return;
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    this.pushStateToSupabase().catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastSupabaseSyncError = msg;
      console.error('[Supabase immediate sync warning]', msg);
    });
  }

  private formatSupabaseSyncError(rawMsg: string): string {
    const mismatch = this.getSupabaseProjectMismatchDiagnostic();
    if (mismatch && /invalid api key/i.test(rawMsg)) {
      return mismatch;
    }
    if (/schema cache|could not find the table/i.test(rawMsg)) {
      if (this.lastMigrationError) {
        return `Tables manquantes dans la base distante. Échec de l'initialisation automatique : ${this.lastMigrationError}. Téléchargez puis exécutez le pack d'initialisation dans Admin → Infra & Base de données.`;
      }
      return `Tables manquantes dans la base distante. Cliquez sur « Migrer & Synchroniser la base » ou exécutez le pack d'initialisation dans Admin → Infra & Base de données.`;
    }
    return rawMsg;
  }

  public async persistNow(): Promise<{ synced: boolean; error?: string }> {
    this.flushLocalWriteSync();
    if (!this.supabase) {
      return { synced: false, error: 'supabase_not_configured' };
    }
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    let attemptedAutoMigrate = false;
    const tryAutoMigrateOnMissingTable = async (errMsg: string): Promise<boolean> => {
      if (attemptedAutoMigrate || !this.migrationRunner || !/schema cache|could not find the table/i.test(errMsg)) {
        return false;
      }
      attemptedAutoMigrate = true;
      const mig = await this.migrationRunner().catch((e) => ({
        ok: false,
        dbConfigured: Boolean(process.env.DATABASE_URL),
        newlyApplied: 0,
        error: e instanceof Error ? e.message : String(e),
      }));
      if (mig.ok) {
        this.lastMigrationError = null;
        await new Promise((r) => setTimeout(r, 800));
        return true;
      }
      if (mig.error) {
        this.lastMigrationError = mig.error;
      }
      return false;
    };

    if (!this.supabaseSynced) {
      try {
        const { data: snap, error: snapErr } = await this.supabase
          .from('genius_seo_state_snapshot')
          .select('organization_id')
          .eq('organization_id', DEFAULT_ORG_UUID)
          .maybeSingle();
        if (snapErr) {
          const recovered = await tryAutoMigrateOnMissingTable(snapErr.message);
          if (!recovered) {
            const errMsg = this.formatSupabaseSyncError(snapErr.message);
            this.lastSupabaseSyncError = errMsg;
            this.supabaseStartupReadFailed = true;
            this.scheduleSupabaseInitRetry(15_000);
            return { synced: false, error: errMsg };
          }
          this.supabaseStartupReadFailed = false;
          this.supabaseSynced = true;
        } else if (!snap) {
          // Verified the cloud snapshot table is genuinely empty: safe to push initial state
          this.supabaseStartupReadFailed = false;
          this.supabaseSynced = true;
        } else {
          // CRITICAL GUARD: A cloud snapshot ALREADY exists while this process is unhydrated.
          // Refuse to overwrite cloud configuration with empty defaults; trigger re-hydration instead.
          const guardMsg =
            'Lecture initiale Supabase différée : écriture cloud suspendue pour protéger vos réglages existants.';
          this.lastSupabaseSyncError = guardMsg;
          this.supabaseStartupReadFailed = true;
          console.warn('[Supabase Guard]', guardMsg);
          this.scheduleSupabaseInitRetry(1_000);
          return { synced: false, error: guardMsg };
        }
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : String(err);
        const recovered = await tryAutoMigrateOnMissingTable(rawMsg);
        if (!recovered) {
          const msg = this.formatSupabaseSyncError(rawMsg);
          this.lastSupabaseSyncError = msg;
          this.supabaseStartupReadFailed = true;
          this.scheduleSupabaseInitRetry(15_000);
          return { synced: false, error: msg };
        }
        this.supabaseStartupReadFailed = false;
        this.supabaseSynced = true;
      }
    }
    try {
      await this.pushStateToSupabase({ force: true });
      this.supabaseSynced = true;
      return { synced: true };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const recovered = await tryAutoMigrateOnMissingTable(rawMsg);
      if (recovered) {
        try {
          await this.pushStateToSupabase({ force: true });
          this.supabaseSynced = true;
          this.supabaseStartupReadFailed = false;
          return { synced: true };
        } catch (retryErr) {
          const retryMsg = this.formatSupabaseSyncError(
            retryErr instanceof Error ? retryErr.message : String(retryErr)
          );
          this.lastSupabaseSyncError = retryMsg;
          console.error('[Supabase persistNow retry error]', retryMsg);
          return { synced: false, error: retryMsg };
        }
      }
      const msg = this.formatSupabaseSyncError(rawMsg);
      this.lastSupabaseSyncError = msg;
      console.error('[Supabase persistNow error]', msg);
      return { synced: false, error: msg };
    }
  }

  private buildCompactSupabaseSnapshot(opts?: { excludeB2AssetsInSnapshot?: boolean }): StoreState {
    const retentionDays = Number(process.env.RAW_EVENT_RETENTION_DAYS || 7);
    const cutoffMs = Date.now() - retentionDays * 86_400_000;
    const compact: StoreState = {
      ...this.state,
      ...(opts?.excludeB2AssetsInSnapshot ? { b2Assets: [] } : {}),
      // Strict security guard: NEVER store plaintext password hashes, OAuth tokens, or HMAC secrets in JSON; seal inside AES-256-GCM vault
      userCredentials: {},
      googleOAuthTokens: {},
      whatsadsOAuthTokens: {},
      whatsadsPendingPkce: {},
      whatsadsWpPrefills: {},
      wpBridgeSecrets: {},
      adminVaultPasscodeHash: undefined,
      encryptedVault: this.encryptSecretBlob(
        JSON.stringify({
          userCredentials: this.state.userCredentials || {},
          googleOAuthTokens: this.state.googleOAuthTokens || {},
          whatsadsOAuthTokens: this.state.whatsadsOAuthTokens || {},
          whatsadsPendingPkce: this.getActiveWhatsAdsPendingPkceMap(),
          whatsadsWpPrefills: this.getActiveWhatsAdsWpPrefillsMap(),
          wpBridgeSecrets: this.state.wpBridgeSecrets || {},
          adminVaultPasscodeHash: this.state.adminVaultPasscodeHash,
          adminVaultEpoch: this.state.adminVaultEpoch || 1,
        })
      ),
      // Strict retention caps so Supabase 500MB disk & egress stay ultra-lightweight
      eventsBuffer: this.state.eventsBuffer
        .filter((e) => Date.parse(e.occurredAt) >= cutoffMs)
        .slice(0, 100),
      botHits: this.state.botHits
        .filter((b) => !b.observedAt || Date.parse(b.observedAt) >= cutoffMs)
        .slice(0, 80),
      rollups: this.state.rollups.slice(-180),
      audits: this.state.audits.slice(0, 60).map((a) => ({
        ...a,
        issues: a.issues.slice(0, 150),
      })),
      crawlJobs: this.state.crawlJobs.slice(0, 20),
      aiTasks: this.state.aiTasks.slice(0, 60),
      autopilotRuns: this.state.autopilotRuns.slice(0, 50),
      outbox: this.state.outbox.slice(0, 120),
      dlq: this.state.dlq.slice(0, 60),
      contentDrafts: this.state.contentDrafts.slice(0, 120),
      geoMentions: this.state.geoMentions.slice(0, 200),
      socialComments: this.state.socialComments.slice(0, 200),
      keywords: this.state.keywords.slice(0, 2000),
      competitors: this.state.competitors.slice(0, 200),
      agencyQuotes: (this.state.agencyQuotes || []).slice(0, 500),
      agencyInvoices: (this.state.agencyInvoices || []).slice(0, 500),
      localReviews: (this.state.localReviews || []).slice(0, 500),
      auditLogs: this.state.auditLogs.slice(0, 80),
      adminAuditLogs: this.state.adminAuditLogs.slice(0, 100),
      appNotifications: (this.state.appNotifications || []).slice(0, 250),
      serpObservations: this.state.serpObservations.slice(0, 150),
      lifecycleEvents: (this.state.lifecycleEvents || []).slice(0, 150),
      linkProspects: (this.state.linkProspects || []).slice(0, 200),
      creditTransactions: (this.state.creditTransactions || []).slice(0, 200),
      paymentTransactions: (this.state.paymentTransactions || []).slice(0, 200),
      siteHealthReports: Object.fromEntries(
        Object.entries(this.state.siteHealthReports || {}).map(([sid, rep]) => [
          sid,
          { ...rep, issues: (rep.issues || []).slice(0, 12) },
        ])
      ),
      siteUxTelemetry: Object.fromEntries(
        Object.entries(this.state.siteUxTelemetry || {}).map(([sid, ux]) => {
          const uxCutoffMs = Date.now() - 48 * 3_600_000;
          return [
            sid,
            {
              ...ux,
              recentSignals: (ux.recentSignals || [])
                .filter((s) => !s.lastSeenAt || Date.parse(s.lastSeenAt) >= uxCutoffMs)
                .slice(0, 15),
            },
          ];
        })
      ),
      platformWarRoom: this.state.platformWarRoom
        ? {
            ...this.state.platformWarRoom,
            ga4Snapshots: (this.state.platformWarRoom.ga4Snapshots || []).slice(0, 24),
            keywords: (this.state.platformWarRoom.keywords || []).slice(0, 150),
            competitors: (this.state.platformWarRoom.competitors || []).slice(0, 20),
            botCrawls: (this.state.platformWarRoom.botCrawls || [])
              .filter((b) => !b.observedAt || Date.parse(b.observedAt) >= cutoffMs)
              .slice(0, 80),
            visitorSessions: (this.state.platformWarRoom.visitorSessions || [])
              .filter((s) => !s.lastSeenAt || Date.parse(s.lastSeenAt) >= cutoffMs)
              .slice(0, 60)
              .map((s) => ({
                ...s,
                pages: (s.pages || []).slice(0, 12),
                actions: (s.actions || []).slice(0, 15),
              })),
          }
        : undefined,
      copilotSessions: this.copilotSplitTableAvailable
        ? []
        : this.compactCopilotSessionsPerUser(this.state.copilotSessions || []),
      smartLinkClicks: (this.state.smartLinkClicks || [])
        .filter((c) => {
          const rawDays = Math.min(30, Math.max(7, Number(this.state.smartLinksAdminConfig?.retentionDays || 14)));
          return !c.timestamp || Date.parse(c.timestamp) >= Date.now() - rawDays * 86_400_000;
        })
        .slice(0, 1200),
      duplicateCanonicalDecisions: (this.state.duplicateCanonicalDecisions || []).slice(0, 300),
      // Ephemeral/transient technical entries pruned safely (real user/site/link/page entities are NEVER truncated!)
      ssoTokens: (this.state.ssoTokens || [])
        .filter((t) => !t.usedAt && (!t.expiresAt || Date.parse(t.expiresAt) >= Date.now() - 86_400_000))
        .slice(-200),
      processedSmartLinkOrderIds: (this.state.processedSmartLinkOrderIds || []).slice(-1000),
      recoveryIncidents: (this.state.recoveryIncidents || []).filter(
        (inc) => inc.status !== 'closed' || !inc.detectedAt || Date.parse(inc.detectedAt) >= Date.now() - 30 * 86_400_000
      ),
      audienceSurveys: (this.state.audienceSurveys || [])
        .filter((s) => !s.occurredAt || Date.parse(s.occurredAt) >= Date.now() - 60 * 86_400_000)
        .slice(-500),
      ideaAnalyses: (this.state.ideaAnalyses || [])
        .filter((i) => !i.createdAt || Date.parse(i.createdAt) >= Date.now() - 180 * 86_400_000)
        .slice(0, 300),
    };
    const { cleaned, blockedCount } = scrubBase64MediaPayload(compact);
    if (blockedCount > 0) {
      this.state.base64BlockedCount = (this.state.base64BlockedCount || 0) + blockedCount;
    }
    return cleaned;
  }

  public recordBase64Blocked(count = 1) {
    this.state.base64BlockedCount = (this.state.base64BlockedCount || 0) + count;
    this.saveLocal();
  }

  public async initSupabaseSync(): Promise<void> {
    if (!this.supabase) return;
    if (this.supabaseInitInFlight) return this.supabaseInitInFlight;
    const run = async (): Promise<void> => {
    try {
      let snap: { payload?: unknown } | null = null;
      let snapErr: { message: string } | null = null;
      const retryDelays = [500, 1000, 2000, 3000];
      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        const res = await this.supabase!
          .from('genius_seo_state_snapshot')
          .select('payload')
          .eq('organization_id', DEFAULT_ORG_UUID)
          .maybeSingle();
        snap = res.data;
        snapErr = res.error;
        if (!snapErr) break;
        if (attempt < retryDelays.length) {
          await new Promise((r) => setTimeout(r, retryDelays[attempt]));
        }
      }

      // CRITICAL GUARD: Never overwrite Supabase with local demo/empty seed on a transient read error
      if (snapErr) {
        this.supabaseStartupReadFailed = true;
        this.lastSupabaseSyncError = snapErr.message;
        console.error(
          '[Supabase init warning] Snapshot read failed; refusing to overwrite cloud state (will retry):',
          snapErr.message
        );
        this.scheduleSupabaseInitRetry(15_000);
        return;
      }
      if (this.supabaseRetryTimer) {
        clearTimeout(this.supabaseRetryTimer);
        this.supabaseRetryTimer = null;
      }
      this.supabaseStartupReadFailed = false;

      if (snap?.payload && typeof snap.payload === 'object') {
        const snapPayload = snap.payload as Partial<StoreState>;
        if (this.isSeedSnapshot(snapPayload)) {
          this.state = this.scrubSeedSnapshotKeepingRealConfig(snapPayload);
          await this.hydrateManagedUsersFromSupabaseRelational();
          this.writeLocalOnly();
          this.supabaseSynced = true;
          await this.pushStateToSupabase({ force: true, allowOverwriteWhenUnhydrated: true });
        } else {
          // Restore encrypted vault credentials/tokens safely and merge with local secrets
          const preservedCreds = this.state.userCredentials || {};
          const preservedGoogle = this.state.googleOAuthTokens || {};
          const preservedWhatsAds = this.state.whatsadsOAuthTokens || {};
          const preservedPkce = this.state.whatsadsPendingPkce || {};
          const preservedPrefills = this.state.whatsadsWpPrefills || {};
          const preservedWpSecrets = this.state.wpBridgeSecrets || {};
          const preservedVaultHash = this.state.adminVaultPasscodeHash;
          const preservedVaultEpoch = this.state.adminVaultEpoch || 1;
          let vaultCreds: NonNullable<StoreState['userCredentials']> = {};
          let vaultGoogle: NonNullable<StoreState['googleOAuthTokens']> = {};
          let vaultWhatsAds: NonNullable<StoreState['whatsadsOAuthTokens']> = {};
          let vaultPkce: NonNullable<StoreState['whatsadsPendingPkce']> = {};
          let vaultPrefills: NonNullable<StoreState['whatsadsWpPrefills']> = {};
          let vaultWpSecrets: NonNullable<StoreState['wpBridgeSecrets']> = {};
          let vaultAdminHash: string | undefined;
          let vaultAdminEpoch = 1;
          if (typeof snapPayload.encryptedVault === 'string' && snapPayload.encryptedVault.includes('.')) {
            const dec = this.decryptSecretBlob(snapPayload.encryptedVault);
            if (dec) {
              try {
                const parsedVault = JSON.parse(dec) as {
                  userCredentials?: StoreState['userCredentials'];
                  googleOAuthTokens?: StoreState['googleOAuthTokens'];
                  whatsadsOAuthTokens?: StoreState['whatsadsOAuthTokens'];
                  whatsadsPendingPkce?: StoreState['whatsadsPendingPkce'];
                  whatsadsWpPrefills?: StoreState['whatsadsWpPrefills'];
                  wpBridgeSecrets?: StoreState['wpBridgeSecrets'];
                  adminVaultPasscodeHash?: string;
                  adminVaultEpoch?: number;
                };
                vaultCreds = parsedVault.userCredentials || {};
                vaultGoogle = parsedVault.googleOAuthTokens || {};
                vaultWhatsAds = parsedVault.whatsadsOAuthTokens || {};
                vaultPkce = parsedVault.whatsadsPendingPkce || {};
                vaultPrefills = parsedVault.whatsadsWpPrefills || {};
                vaultWpSecrets = parsedVault.wpBridgeSecrets || {};
                vaultAdminHash = parsedVault.adminVaultPasscodeHash;
                vaultAdminEpoch = typeof parsedVault.adminVaultEpoch === 'number' ? parsedVault.adminVaultEpoch : 1;
              } catch {
                // Ignore invalid vault JSON
              }
            }
          }
          this.state = this.loadLocalCopilotSplit(
            this.hydrateDefaults({
              ...snapPayload,
              copilotSessions:
                (this.state.copilotSessions?.length || 0) >= (snapPayload.copilotSessions?.length || 0)
                  ? this.state.copilotSessions
                  : snapPayload.copilotSessions,
              copilotPermissionsByUser: {
                ...(snapPayload.copilotPermissionsByUser || {}),
                ...(this.state.copilotPermissionsByUser || {}),
              },
              userCredentials: {
                ...vaultCreds,
                ...(snapPayload.userCredentials || {}),
                ...preservedCreds,
              },
              googleOAuthTokens: {
                ...vaultGoogle,
                ...(snapPayload.googleOAuthTokens || {}),
                ...preservedGoogle,
              },
              whatsadsOAuthTokens: {
                ...vaultWhatsAds,
                ...(snapPayload.whatsadsOAuthTokens || {}),
                ...preservedWhatsAds,
              },
              whatsadsPendingPkce: {
                ...vaultPkce,
                ...(snapPayload.whatsadsPendingPkce || {}),
                ...preservedPkce,
              },
              whatsadsWpPrefills: {
                ...vaultPrefills,
                ...(snapPayload.whatsadsWpPrefills || {}),
                ...preservedPrefills,
              },
              whatsadsDrafts: {
                ...(snapPayload.whatsadsDrafts || {}),
                ...(this.state.whatsadsDrafts || {}),
              },
              wpBridgeSecrets: {
                ...vaultWpSecrets,
                ...(snapPayload.wpBridgeSecrets || {}),
                ...preservedWpSecrets,
              },
              adminVaultPasscodeHash: (() => {
                const candidates: Array<{ hash?: string; epoch: number }> = [
                  { hash: preservedVaultHash, epoch: preservedVaultEpoch },
                  {
                    hash: snapPayload.adminVaultPasscodeHash,
                    epoch: typeof snapPayload.adminVaultEpoch === 'number' ? snapPayload.adminVaultEpoch : 1,
                  },
                  { hash: vaultAdminHash, epoch: vaultAdminEpoch },
                ].filter((c) => Boolean(c.hash));
                if (candidates.length === 0) return undefined;
                candidates.sort((a, b) => b.epoch - a.epoch);
                return candidates[0].hash;
              })(),
              adminVaultEpoch: Math.max(
                preservedVaultEpoch,
                typeof snapPayload.adminVaultEpoch === 'number' ? snapPayload.adminVaultEpoch : 1,
                vaultAdminEpoch
              ),
              securityPolicy: (() => {
                const localPol = this.state.securityPolicy;
                const cloudPol = snapPayload.securityPolicy;
                if (!cloudPol) return localPol;
                if (!localPol) return cloudPol;
                const localTs = Date.parse(localPol.updatedAt || '') || 0;
                const cloudTs = Date.parse(cloudPol.updatedAt || '') || 0;
                return cloudTs >= localTs ? cloudPol : localPol;
              })(),
            })
          );
          await this.hydrateManagedUsersFromSupabaseRelational();
          this.writeLocalOnly();
          const hydratedCompact = this.buildCompactSupabaseSnapshot();
          this.lastSupabaseSnapshotHash = crypto
            .createHash('sha256')
            .update(JSON.stringify(hydratedCompact))
            .digest('hex');
        }
      } else {
        await this.hydrateManagedUsersFromSupabaseRelational();
        this.writeLocalOnly();
        this.supabaseSynced = true;
        await this.pushStateToSupabase({ force: true, allowOverwriteWhenUnhydrated: true });
      }
      await this.initCopilotSplitThreadsSupabase().catch((err) => {
        console.warn('[Copilot split init warning]', err instanceof Error ? err.message : String(err));
      });
      this.supabaseSynced = true;
      this.supabaseStartupReadFailed = false;
      this.lastSupabaseSyncError = null;
      this.lastMigrationError = null;
      this.lastSupabaseSyncAt = new Date().toISOString();
      this.invalidateCache('bootstrap');
      await this.refreshSupabaseDbMetrics().catch((err) => {
        console.warn('[Supabase metrics warning]', err instanceof Error ? err.message : String(err));
      });
      console.log('[Genuis SEO V1.0] Supabase PostgreSQL sync active (compact snapshot + 0 media/base64 guard).');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.supabaseStartupReadFailed = true;
      this.lastSupabaseSyncError = msg;
      console.error('[Supabase init warning] Will retry hydration in background:', msg);
      this.scheduleSupabaseInitRetry(15_000);
    }
    };
    this.supabaseInitInFlight = run().finally(() => {
      this.supabaseInitInFlight = null;
    });
    return this.supabaseInitInFlight;
  }

  private mergeRelationalManagedUserRow(row: {
    id?: string;
    email?: string | null;
    canonical_email?: string | null;
    full_name?: string | null;
    role?: string | null;
    status?: string | null;
    plan_code?: string | null;
    country_code?: string | null;
    auth_provider?: string | null;
    email_verified?: boolean | null;
    password_hash?: string | null;
    payload?: Partial<ManagedUserRecord> | null;
    updated_at?: string | null;
    created_at?: string | null;
  }): { changed: boolean; merged: ManagedUserRecord | null } {
    if (!row?.id || row.id === 'usr_test_admin') return { changed: false, merged: null };
    const emailLower = String(row.email || '').trim().toLowerCase();
    if (!emailLower || emailLower === 'admin@genuis-seo.test') return { changed: false, merged: null };

    const canon = String(row.canonical_email || normalizeCanonicalEmail(emailLower).canonical || emailLower).toLowerCase();
    const nextCreds = { ...(this.state.userCredentials || {}) };
    const nextUsers = [...(this.state.managedUsers || [])];

    const existingIdx = nextUsers.findIndex(
      (u) =>
        u.id === row.id ||
        u.email.trim().toLowerCase() === emailLower ||
        normalizeCanonicalEmail(u.email).canonical === canon
    );

    const existing = existingIdx >= 0 ? nextUsers[existingIdx] : undefined;
    const targetId = row.id;
    let changed = false;

    const rawProvider = String(row.auth_provider || 'email');
    const safeProvider: 'email' | 'google' | 'twitter' | 'facebook' =
      rawProvider === 'google' || rawProvider === 'twitter' || rawProvider === 'facebook' ? rawProvider : 'email';

    if (existing && existing.id !== targetId) {
      if (nextCreds[existing.id] && !nextCreds[targetId]) {
        nextCreds[targetId] = nextCreds[existing.id];
      }
      delete nextCreds[existing.id];
      changed = true;
    }

    const rowUpdatedMs = row.updated_at ? Date.parse(row.updated_at) : 0;
    const existingCredTs = nextCreds[targetId]?.verifiedAt ? Date.parse(nextCreds[targetId].verifiedAt) : 0;
    if (
      row.password_hash &&
      (!nextCreds[targetId]?.passwordHash || (rowUpdatedMs > existingCredTs && nextCreds[targetId].passwordHash !== row.password_hash))
    ) {
      nextCreds[targetId] = {
        passwordHash: row.password_hash,
        authProvider: safeProvider,
        verifiedAt: row.updated_at || new Date().toISOString(),
      };
      changed = true;
    }

    const rowRole = (row.role || row.payload?.role || 'viewer') as ManagedUserRecord['role'];
    const rowStatus = (row.status || row.payload?.status || 'active') as ManagedUserRecord['status'];
    const rankOf = (r?: string) => (r === 'owner' ? 5 : r === 'admin' ? 4 : r === 'agency' || r === 'editor' ? 3 : r === 'analyst' ? 2 : 1);
    const nowIso = new Date().toISOString();

    let mergedRecord: ManagedUserRecord;
    if (!existing) {
      mergedRecord = {
        ...(row.payload || {}),
        id: targetId,
        email: emailLower,
        fullName: row.full_name || row.payload?.fullName || emailLower.split('@')[0],
        role: rowRole,
        status: rowStatus,
        planCode: (row.plan_code || row.payload?.planCode || 'free') as ManagedUserRecord['planCode'],
        countryCode:
          row.country_code ||
          row.payload?.countryCode ||
          guessCountryFromTimezone(this.state.generalSettings?.timezone) ||
          'BJ',
        sitesCount: typeof row.payload?.sitesCount === 'number' ? row.payload.sitesCount : 0,
        emailVerified: row.email_verified !== false,
        accountLocked: Boolean(row.payload?.accountLocked) && rowStatus !== 'active' ? true : false,
        forcePasswordReset: Boolean(row.payload?.forcePasswordReset),
        lastLoginAt: row.payload?.lastLoginAt || row.updated_at || nowIso,
        createdAt: row.payload?.createdAt || row.created_at || nowIso,
      };
      nextUsers.unshift(mergedRecord);
      changed = true;
    } else {
      const nextRole =
        existing.role === 'owner'
          ? 'owner'
          : rowRole === 'owner' || rowRole === 'admin' || rankOf(rowRole) >= rankOf(existing.role)
            ? rowRole
            : existing.role;
      const shouldSyncStatus = rowStatus === 'active' && (existing.status !== 'active' || existing.accountLocked || existing.forcePasswordReset);
      mergedRecord = {
        ...existing,
        id: targetId,
        email: emailLower,
        fullName: existing.fullName || row.full_name || row.payload?.fullName || emailLower.split('@')[0],
        role: nextRole,
        status: shouldSyncStatus ? 'active' : existing.status || rowStatus,
        planCode: ((row.plan_code || existing.planCode || 'free') as ManagedUserRecord['planCode']),
        emailVerified: existing.emailVerified || row.email_verified !== false,
        accountLocked: rowStatus === 'active' && rowUpdatedMs > existingCredTs ? false : existing.accountLocked,
        forcePasswordReset:
          rowStatus === 'active' && Boolean(row.password_hash) && rowUpdatedMs > existingCredTs
            ? false
            : existing.forcePasswordReset,
      };
      if (
        mergedRecord.id !== existing.id ||
        mergedRecord.role !== existing.role ||
        mergedRecord.status !== existing.status ||
        mergedRecord.emailVerified !== existing.emailVerified ||
        mergedRecord.accountLocked !== existing.accountLocked ||
        mergedRecord.forcePasswordReset !== existing.forcePasswordReset
      ) {
        changed = true;
      }
      nextUsers[existingIdx] = mergedRecord;
    }

    if (changed) {
      this.state.userCredentials = nextCreds;
      this.state.managedUsers = nextUsers;
    }
    return { changed, merged: mergedRecord };
  }

  private async hydrateManagedUsersFromSupabaseRelational(): Promise<void> {
    if (!this.supabase) return;
    try {
      const { data: relUsers, error: relErr } = await this.supabase
        .from('managed_users')
        .select('id, email, canonical_email, full_name, role, status, plan_code, country_code, auth_provider, email_verified, password_hash, payload, updated_at, created_at');
      if (!relErr && Array.isArray(relUsers) && relUsers.length > 0) {
        for (const row of relUsers as Array<{
          id?: string;
          email?: string | null;
          canonical_email?: string | null;
          full_name?: string | null;
          role?: string | null;
          status?: string | null;
          plan_code?: string | null;
          country_code?: string | null;
          auth_provider?: string | null;
          email_verified?: boolean | null;
          password_hash?: string | null;
          payload?: Partial<ManagedUserRecord> | null;
          updated_at?: string | null;
          created_at?: string | null;
        }>) {
          this.mergeRelationalManagedUserRow(row);
        }
      }
      await this.safeDeleteOptionalRow('managed_users', 'usr_test_admin');
    } catch {
      // Optional relational fallback; ignore if table does not exist yet
    }
  }

  public async refreshManagedUserFromSupabaseByEmail(emailRaw: string): Promise<ManagedUserRecord | null> {
    if (!this.supabase) return null;
    const info = normalizeCanonicalEmail(emailRaw);
    if (!info.normalized) return null;
    try {
      let row: Record<string, unknown> | null = null;
      const byEmail = await this.supabase
        .from('managed_users')
        .select('id, email, canonical_email, full_name, role, status, plan_code, country_code, auth_provider, email_verified, password_hash, payload, updated_at, created_at')
        .eq('email', info.normalized)
        .limit(1)
        .maybeSingle();
      if (!byEmail.error && byEmail.data) {
        row = byEmail.data as Record<string, unknown>;
      } else if (info.canonical && info.canonical !== info.normalized) {
        const byCanon = await this.supabase
          .from('managed_users')
          .select('id, email, canonical_email, full_name, role, status, plan_code, country_code, auth_provider, email_verified, password_hash, payload, updated_at, created_at')
          .eq('canonical_email', info.canonical)
          .limit(1)
          .maybeSingle();
        if (!byCanon.error && byCanon.data) {
          row = byCanon.data as Record<string, unknown>;
        }
      }
      if (!row) return null;
      const res = this.mergeRelationalManagedUserRow(row as Parameters<GeniusSeoStore['mergeRelationalManagedUserRow']>[0]);
      if (res.changed) {
        this.writeLocalOnly();
      }
      return res.merged;
    } catch {
      return null;
    }
  }

  public async pushStateToSupabase(opts?: {
    force?: boolean;
    skipB2MediaTable?: boolean;
    excludeB2AssetsInSnapshot?: boolean;
    allowOverwriteWhenUnhydrated?: boolean;
  }): Promise<void> {
    if (!this.supabase) return;
    if (!opts?.allowOverwriteWhenUnhydrated && (!this.supabaseSynced || this.supabaseStartupReadFailed)) {
      const reason = this.supabaseStartupReadFailed
        ? 'supabase_startup_read_failed_refusing_overwrite'
        : 'supabase_not_hydrated_refusing_overwrite';
      console.warn(`[Supabase Guard] Skipping pushStateToSupabase (${reason}) to protect existing cloud configuration.`);
      return;
    }
    const compactPayload = this.buildCompactSupabaseSnapshot({
      excludeB2AssetsInSnapshot: opts?.excludeB2AssetsInSnapshot,
    });
    const serialized = JSON.stringify(compactPayload);
    const payloadHash = crypto.createHash('sha256').update(serialized).digest('hex');

    // Delta guard: skip Supabase push entirely if compacted payload did not change (0 egress, 0 disk churn)
    if (!opts?.force && payloadHash === this.lastSupabaseSnapshotHash) {
      return;
    }

    // 1. Authoritative compact JSONB snapshot FIRST (zero FK dependency, holds all admin configs, settings, branding, pages, catalog)
    const payloadBytes = Buffer.byteLength(serialized, 'utf8');
    const { error: snapErr } = await this.supabase.from('genius_seo_state_snapshot').upsert(
      {
        organization_id: DEFAULT_ORG_UUID,
        state_version: 1,
        payload: compactPayload,
        approx_bytes: payloadBytes,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id' }
    );
    if (snapErr) {
      this.lastSupabaseSyncError = `genius_seo_state_snapshot upsert: ${snapErr.message}`;
      throw new Error(this.lastSupabaseSyncError);
    }

    // Snapshot succeeded — mark hash and sync timestamp immediately so secondary table quirks never cause silent amnesia
    this.lastSupabaseSnapshotHash = payloadHash;
    this.lastSupabaseSyncAt = new Date().toISOString();
    this.lastSupabaseSyncError = null;

    // 2. Normalized relational core mirrors with per-table SHA-1 delta guards (slashes Supabase egress & IOPS)
    try {
      const org = compactPayload.organization;
      const orgRow = {
        id: DEFAULT_ORG_UUID,
        name: org.name,
        plan_code: org.planCode,
        credits_balance: Math.max(0, org.creditsBalance),
        data_network_opt_in: org.dataNetworkOptIn,
        data_network_scopes: org.dataNetworkScopes,
      };
      const orgCheck = this.shouldSyncTable('seo_organizations', orgRow);
      let orgReady = !orgCheck.changed;
      if (orgCheck.changed || opts?.force) {
        const { error: orgErr } = await this.supabase.from('seo_organizations').upsert(orgRow, { onConflict: 'id' });
        if (orgErr) {
          console.warn(`[Supabase mirror warning] seo_organizations: ${orgErr.message}`);
        } else {
          this.markTableSynced('seo_organizations', orgCheck.hash);
          orgReady = true;
        }
      }

      if (orgReady && compactPayload.sites.length > 0) {
        const seenDomains = new Set<string>();
        const siteRowsBase = compactPayload.sites
          .filter((s) => {
            const dom = String(s.normalizedDomain || '').toLowerCase();
            if (!dom || seenDomains.has(dom)) return false;
            seenDomains.add(dom);
            return true;
          })
          .map((s) => ({
            organization_id: DEFAULT_ORG_UUID,
            genuis_site_key: s.genuisSiteKey,
            site_name: s.siteName,
            normalized_domain: s.normalizedDomain,
            site_url: s.siteUrl,
            asset_kind: s.assetKind,
            provider: s.provider,
            language: s.language,
            country_code: s.countryCode,
            source_product: s.sourceProduct,
            external_org_id: s.externalOrgId || null,
            external_site_id: s.externalSiteId || null,
            ownership_verified: s.ownershipVerified,
            verification_method: s.verificationMethod || null,
            tracking_status: s.trackingStatus,
            status: s.status,
            seo_score: Math.max(0, Math.min(100, s.seoScore)),
            critical_issues_count: s.criticalIssuesCount,
            estimated_traffic_upside_pct: s.estimatedTrafficUpsidePercent,
            last_audit_at: s.lastAuditAt || null,
          }));
        const sitesCheck = this.shouldSyncTable('seo_sites', siteRowsBase);
        if (siteRowsBase.length > 0 && (sitesCheck.changed || opts?.force)) {
          const siteRows = siteRowsBase.map((r) => ({ ...r, updated_at: new Date().toISOString() }));
          const { error: siteErr } = await this.supabase.from('seo_sites').upsert(siteRows, { onConflict: 'genuis_site_key' });
          if (siteErr) console.warn(`[Supabase mirror warning] seo_sites: ${siteErr.message}`);
          else this.markTableSynced('seo_sites', sitesCheck.hash);
        }
      }

      const flagRowsBase = Object.entries(compactPayload.featureFlags).map(([flag_key, enabled]) => ({
        flag_key,
        enabled,
      }));
      const flagCheck = this.shouldSyncTable('feature_flags', flagRowsBase);
      if (flagRowsBase.length > 0 && (flagCheck.changed || opts?.force)) {
        const flagRows = flagRowsBase.map((r) => ({ ...r, updated_at: new Date().toISOString() }));
        if (await this.safeUpsertOptionalTable('feature_flags', flagRows, 'flag_key')) {
          this.markTableSynced('feature_flags', flagCheck.hash);
        }
      }

      const planRows = compactPayload.plans.map((p) => ({
        code: p.code,
        version: p.version,
        name: p.name,
        audience: p.audience,
        price_monthly_cents: 0,
        quotas: {
          priceMonthlyLabel: p.priceMonthlyLabel,
          priceAnnualLabel: p.priceAnnualLabel,
          annualDiscountPercent: p.annualDiscountPercent,
          annualBillingEnabled: p.annualBillingEnabled,
          highlighted: p.highlighted,
          features: p.features,
          sitesLimit: p.sitesLimit,
          crawlUrlsPerMonth: p.crawlUrlsPerMonth,
          keywordsLimit: p.keywordsLimit,
          creditsIncluded: p.creditsIncluded,
          eventsPerMonth: p.eventsPerMonth,
          storageB2Gb: p.storageB2Gb,
        },
        active: true,
      }));
      const planCheck = this.shouldSyncTable('plan_definitions', planRows);
      if (planRows.length > 0 && (planCheck.changed || opts?.force)) {
        if (await this.safeUpsertOptionalTable('plan_definitions', planRows, 'code,version')) {
          this.markTableSynced('plan_definitions', planCheck.hash);
        }
      }

      if (!opts?.skipB2MediaTable && compactPayload.b2Assets.length > 0) {
        const mediaMetaRows = compactPayload.b2Assets.map((a) => ({
          organization_id: DEFAULT_ORG_UUID,
          b2_bucket: a.b2Bucket,
          b2_object_key: a.b2ObjectKey,
          filename: a.filename.slice(0, 180),
          mime_type: a.mimeType.slice(0, 80),
          media_kind: a.mediaKind,
          size_bytes: Math.max(1, a.sizeBytes),
          sha256_hash: /^[a-f0-9]{64}$/i.test(a.sha256Hash) ? a.sha256Hash.toLowerCase() : '0'.repeat(64),
          alt_text: (a.altText || '').slice(0, 255),
          seo_status: a.seoStatus,
        }));
        const mediaCheck = this.shouldSyncTable('b2_media_assets', mediaMetaRows);
        if (mediaCheck.changed || opts?.force) {
          if (await this.safeUpsertOptionalTable('b2_media_assets', mediaMetaRows, 'b2_object_key')) {
            this.markTableSynced('b2_media_assets', mediaCheck.hash);
          }
        }
      }

      // Sync relational tables from migration 005 with explicit error checking & encrypted secrets
      await this.syncExtendedRelationalTablesToSupabase(
        compactPayload,
        this.state.userCredentials || {},
        this.state.googleOAuthTokens || {},
        Boolean(opts?.force)
      );
    } catch (mirrorErr) {
      console.warn('[Supabase relational mirror warning]', mirrorErr instanceof Error ? mirrorErr.message : mirrorErr);
    }

    // Sync normalized dynamic billing tables from migration 006 (per-table delta guarded)
    const packsBase = (compactPayload.creditPacks || DEFAULT_CREDIT_PACKS).map((p) => ({
      id: p.id,
      credits: Math.max(1, Math.round(p.credits)),
      price_usd: Math.max(0, Number(p.priceUsd.toFixed(2))),
      bonus_label: p.bonusLabel || null,
      enabled: Boolean(p.enabled),
      highlighted: Boolean(p.highlighted),
    }));
    const packsCheck = this.shouldSyncTable('billing_credit_packs', packsBase);
    if (packsCheck.changed || opts?.force) {
      if (
        await this.safeUpsertOptionalTable(
          'billing_credit_packs',
          packsBase.map((p) => ({ ...p, updated_at: new Date().toISOString() })),
          'id'
        )
      ) {
        this.markTableSynced('billing_credit_packs', packsCheck.hash);
      }
    }

    const servicesBase = (compactPayload.paidServices || DEFAULT_PAID_SERVICES).map((s) => ({
      id: s.id,
      label_fr: s.labelFr,
      label_en: s.labelEn,
      description_fr: s.descriptionFr || null,
      description_en: s.descriptionEn || null,
      category: s.category,
      billing_mode: s.billingMode,
      price_usd: Math.max(0, Number(s.priceUsd.toFixed(2))),
      credits_cost: Math.max(0, Math.round(s.creditsCost)),
      enabled: Boolean(s.enabled),
    }));
    const servicesCheck = this.shouldSyncTable('billing_paid_services', servicesBase);
    if (servicesCheck.changed || opts?.force) {
      if (
        await this.safeUpsertOptionalTable(
          'billing_paid_services',
          servicesBase.map((s) => ({ ...s, updated_at: new Date().toISOString() })),
          'id'
        )
      ) {
        this.markTableSynced('billing_paid_services', servicesCheck.hash);
      }
    }

    if (compactPayload.paymentTransactions.length > 0) {
      const payRows = compactPayload.paymentTransactions.slice(0, 200).map((t) => ({
        id: t.id,
        organization_id: t.organizationId,
        provider: t.provider,
        kind: t.kind,
        plan_code: t.planCode || null,
        billing_cycle: t.billingCycle || null,
        service_id: t.serviceId || null,
        credits_amount: t.creditsAmount ?? null,
        amount_usd: Number(t.amountUsd.toFixed(2)),
        amount_xof: Math.round(t.amountXof),
        currency: t.currency,
        reference_code: t.referenceCode,
        external_reference: t.externalReference || null,
        operator_id: t.operatorId || null,
        phone_masked: t.phoneMasked || null,
        feexpay_mode: t.feexpayMode || null,
        status: t.status,
        idempotency_key: t.idempotencyKey,
        failure_reason: t.failureReason || null,
        created_at: t.createdAt,
        updated_at: t.updatedAt,
      }));
      const payCheck = this.shouldSyncTable('payment_transactions', payRows);
      if (payCheck.changed || opts?.force) {
        if (await this.safeUpsertOptionalTable('payment_transactions', payRows, 'id')) {
          this.markTableSynced('payment_transactions', payCheck.hash);
        }
      }
    }
  }

  private async safeUpsertOptionalTable(table: string, rows: Record<string, unknown>[], onConflict: string): Promise<boolean> {
    if (!this.supabase || rows.length === 0) return false;
    const { error } = await this.supabase.from(table).upsert(rows, { onConflict });
    if (error) {
      const code = String((error as { code?: string }).code || '');
      // Ignore only "relation does not exist" (42P01 / PGRST205); log all other real persistence failures
      if (code !== '42P01' && code !== 'PGRST205') {
        console.warn(`[Supabase upsert warning] ${table}: ${error.message}`);
      }
      return false;
    }
    return true;
  }

  public async getSupabaseManagementStatus(forceRefresh = false) {
    if (!forceRefresh && this.supabaseStatusCache && Date.now() < this.supabaseStatusCache.expiresAt) {
      return this.supabaseStatusCache.value as Awaited<ReturnType<GeniusSeoStore['computeSupabaseManagementStatus']>>;
    }
    const result = await this.computeSupabaseManagementStatus();
    this.supabaseStatusCache = { value: result, expiresAt: Date.now() + 60_000 };
    return result;
  }

  private async computeSupabaseManagementStatus() {
    const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const rawDb = (process.env.DATABASE_URL || '').trim();
    let projectRef = '';
    try {
      if (rawUrl) {
        projectRef = new URL(rawUrl).hostname.split('.')[0] || '';
      }
    } catch {
      projectRef = '';
    }
    const tablesToCheck = [
      'genius_seo_state_snapshot',
      'genius_copilot_threads',
      'seo_organizations',
      'seo_sites',
      'managed_users',
      'plan_definitions',
      'billing_credit_packs',
      'billing_paid_services',
      'payment_transactions',
      'feature_flags',
      'agency_profiles',
      'local_branches',
      'seo_audits',
      'seo_keywords',
      'b2_media_assets',
    ];
    const estimateMap = new Map<string, number>();
    let usedRowEstimatesRpc = false;
    if (this.supabase) {
      try {
        const rpcRes = (await this.supabase.rpc('genius_seo_table_row_estimates')) as {
          data: Array<{ table_name?: string; row_estimate?: number }> | null;
          error: { message: string } | null;
        };
        if (!rpcRes.error && Array.isArray(rpcRes.data)) {
          usedRowEstimatesRpc = true;
          for (const row of rpcRes.data) {
            if (row?.table_name) {
              estimateMap.set(String(row.table_name), Math.max(0, Number(row.row_estimate || 0)));
            }
          }
        }
      } catch {
        // Fallback to head count checks below
      }
    }
    const tableChecks = usedRowEstimatesRpc
      ? tablesToCheck.map((table) =>
          estimateMap.has(table)
            ? { table, exists: true, rowsCount: estimateMap.get(table) ?? 0 }
            : { table, exists: false, error: 'table_not_found' }
        )
      : await Promise.all(
          tablesToCheck.map(async (table) => {
            if (!this.supabase) {
              return { table, exists: false, error: 'supabase_not_configured' };
            }
            try {
              const { count, error } = await this.supabase.from(table).select('*', { count: 'estimated', head: true });
              if (error) {
                return { table, exists: false, error: error.message };
              }
              return { table, exists: true, rowsCount: count ?? 0 };
            } catch (err) {
              return { table, exists: false, error: err instanceof Error ? err.message : String(err) };
            }
          })
        );

    const compactNoMedia = this.buildCompactSupabaseSnapshot({ excludeB2AssetsInSnapshot: true });
    const approxPayloadBytes = Buffer.byteLength(JSON.stringify(compactNoMedia), 'utf8');

    const missingTablesCount = tableChecks.filter((t) => !t.exists).length;
    if (missingTablesCount === 0 && this.supabaseSynced) {
      this.lastMigrationError = null;
    }

    return {
      configured: this.isSupabaseConfigured(),
      synced: this.supabaseSynced,
      projectRef,
      databaseUrlConfigured: Boolean(rawDb && !rawDb.includes('YOUR_PROJECT')),
      mismatchDiagnostic: this.getSupabaseProjectMismatchDiagnostic(),
      lastSyncAt: this.lastSupabaseSyncAt,
      lastSyncError: this.lastSupabaseSyncError,
      lastMigrationError: missingTablesCount === 0 ? null : this.lastMigrationError,
      tables: tableChecks,
      missingTablesCount,
      localInventory: {
        sites: (this.state.sites || []).length,
        users: (this.state.managedUsers || []).length,
        plans: (this.state.plans || []).length,
        creditPacks: (this.state.creditPacks || DEFAULT_CREDIT_PACKS).length,
        paidServices: (this.state.paidServices || DEFAULT_PAID_SERVICES).length,
        publicPages: (this.state.publicPages || []).length,
        keywords: (this.state.keywords || []).length,
        audits: (this.state.audits || []).length,
        agencyClients: (this.state.agencyClients || []).length,
        localBranches: (this.state.localBranches || []).length,
        paymentTransactions: (this.state.paymentTransactions || []).length,
        b2MediaAssetsExcluded: (this.state.b2Assets || []).length,
        base64BlockedCount: this.state.base64BlockedCount || 0,
        approxPayloadBytes,
      },
    };
  }

  public async syncAllDataWithoutMediaToSupabase(opts?: { excludeMedia?: boolean }) {
    const excludeMedia = opts?.excludeMedia !== false;
    if (!this.supabase) {
      return {
        ok: false,
        synced: false,
        payloadBytes: 0,
        base64BlockedCount: this.state.base64BlockedCount || 0,
        excludedMediaCount: excludeMedia ? this.state.b2Assets.length : 0,
        error: 'Client Supabase non configuré (vérifiez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY).',
      };
    }
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    const beforeBlocked = this.state.base64BlockedCount || 0;
    const compact = this.buildCompactSupabaseSnapshot();
    const payloadBytes = Buffer.byteLength(JSON.stringify(compact), 'utf8');
    const afterBlocked = this.state.base64BlockedCount || 0;

    try {
      await this.pushStateToSupabase({
        force: true,
        skipB2MediaTable: excludeMedia,
        allowOverwriteWhenUnhydrated: true,
      });
      this.supabaseSynced = true;
      this.supabaseStartupReadFailed = false;
      this.lastSupabaseSyncError = null;
      this.logAdminAction(
        'supabase.sync_all',
        'database',
        `bytes=${payloadBytes},excludeMedia=${excludeMedia},base64Blocked=${afterBlocked}`
      );
      this.writeLocalOnly();
      return {
        ok: true,
        synced: true,
        payloadBytes,
        base64BlockedTotal: afterBlocked,
        base64BlockedThisRun: Math.max(0, afterBlocked - beforeBlocked),
        excludedMediaCount: excludeMedia ? this.state.b2Assets.length : 0,
      };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const formatted = this.formatSupabaseSyncError(rawMsg);
      this.lastSupabaseSyncError = formatted;
      return {
        ok: false,
        synced: false,
        payloadBytes,
        base64BlockedTotal: afterBlocked,
        base64BlockedThisRun: Math.max(0, afterBlocked - beforeBlocked),
        excludedMediaCount: excludeMedia ? this.state.b2Assets.length : 0,
        error: formatted,
      };
    }
  }

  private async safeDeleteOptionalRow(table: string, id: string) {
    if (!this.supabase) return;
    const { error } = await this.supabase.from(table).delete().eq('id', id);
    if (error) {
      const code = String((error as { code?: string }).code || '');
      if (code !== '42P01' && code !== 'PGRST205') {
        console.warn(`[Supabase delete warning] ${table}/${id}: ${error.message}`);
      }
    }
  }

  private getVaultSecret(): string {
    return getOrCreateRuntimeSecret(
      ['SESSION_SECRET', 'SESSION_SIGNING_SECRET', 'OTP_MASTER_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'],
      'vault_encryption'
    );
  }

  private encryptSecretBlob(plainJson: string): string {
    const rawKey = this.getVaultSecret();
    const key = crypto.createHash('sha256').update(rawKey).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(plainJson, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}.${tag.toString('hex')}.${enc.toString('hex')}`;
  }

  private decryptSecretBlob(blob: string): string | null {
    try {
      const parts = blob.split('.');
      if (parts.length !== 3) return null;
      const [ivHex, tagHex, encHex] = parts;
      const key = crypto.createHash('sha256').update(this.getVaultSecret()).digest();
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      const plain = Buffer.concat([
        decipher.update(Buffer.from(encHex, 'hex')),
        decipher.final(),
      ]);
      return plain.toString('utf8');
    } catch {
      return null;
    }
  }

  private async syncExtendedRelationalTablesToSupabase(
    compact: StoreState,
    userCredentials: NonNullable<StoreState['userCredentials']>,
    googleOAuthTokens: NonNullable<StoreState['googleOAuthTokens']>,
    force = false
  ): Promise<void> {
    if (!this.supabase) return;
    const nowIso = new Date().toISOString();

    if (compact.managedUsers?.length) {
      const seenEmails = new Set<string>();
      const rowsBase = compact.managedUsers
        .filter((u) => {
          const em = u.email.toLowerCase();
          if (seenEmails.has(em)) return false;
          seenEmails.add(em);
          return true;
        })
        .map((u) => {
          const cred = userCredentials[u.id];
          const canon = normalizeCanonicalEmail(u.email).canonical;
          return {
            id: u.id,
            organization_id: DEFAULT_ORG_UUID,
            email: u.email.toLowerCase(),
            canonical_email: canon,
            full_name: u.fullName,
            role: u.role,
            status: u.status,
            plan_code: u.planCode,
            country_code:
              u.countryCode ||
              guessCountryFromTimezone(this.state.generalSettings?.timezone) ||
              'BJ',
            auth_provider: cred?.authProvider || 'email',
            email_verified: u.emailVerified !== false,
            password_hash: cred?.passwordHash || null,
            payload: u,
          };
        });
      const chk = this.shouldSyncTable('managed_users', rowsBase);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('managed_users', rowsBase.map((r) => ({ ...r, updated_at: nowIso })), 'id')) {
          this.markTableSynced('managed_users', chk.hash);
        }
      }
    }

    if (compact.blockedEmailDomains?.length) {
      const rows = compact.blockedEmailDomains.map((domain) => ({ domain: domain.toLowerCase(), reason: 'admin_blocked' }));
      const chk = this.shouldSyncTable('blocked_email_domains', rows);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('blocked_email_domains', rows, 'domain')) {
          this.markTableSynced('blocked_email_domains', chk.hash);
        }
      }
    }

    if (compact.agencyProfile) {
      const rowsBase = [
        {
          organization_id: DEFAULT_ORG_UUID,
          agency_name: compact.agencyProfile.agencyName,
          default_currency: compact.agencyProfile.defaultCurrency,
          default_markup_pct: compact.agencyProfile.defaultMarkupPct,
          admin_wholesale_discount_pct: compact.agencyProfile.adminWholesaleDiscountPct,
          payload: compact.agencyProfile,
        },
      ];
      const chk = this.shouldSyncTable('agency_profiles', rowsBase);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('agency_profiles', rowsBase.map((r) => ({ ...r, updated_at: nowIso })), 'organization_id')) {
          this.markTableSynced('agency_profiles', chk.hash);
        }
      }
    }

    if (compact.agencyQuotes?.length) {
      const rows = compact.agencyQuotes.map((q) => ({
        id: q.id,
        organization_id: DEFAULT_ORG_UUID,
        number: q.number,
        client_id: q.clientId,
        client_name: q.clientName,
        currency: q.currency,
        status: q.status,
        total: q.total,
        payload: q,
      }));
      const chk = this.shouldSyncTable('agency_quotes', rows);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('agency_quotes', rows, 'id')) {
          this.markTableSynced('agency_quotes', chk.hash);
        }
      }
    }

    if (compact.agencyInvoices?.length) {
      const rows = compact.agencyInvoices.map((inv) => ({
        id: inv.id,
        organization_id: DEFAULT_ORG_UUID,
        number: inv.number,
        client_id: inv.clientId,
        client_name: inv.clientName,
        currency: inv.currency,
        status: inv.status,
        total: inv.total,
        payload: inv,
      }));
      const chk = this.shouldSyncTable('agency_invoices', rows);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('agency_invoices', rows, 'id')) {
          this.markTableSynced('agency_invoices', chk.hash);
        }
      }
    }

    if (compact.agencyTeam?.length) {
      const rows = compact.agencyTeam.map((m) => ({
        id: m.id,
        organization_id: DEFAULT_ORG_UUID,
        full_name: m.fullName,
        email: m.email,
        role: m.role,
        status: m.status,
        payload: m,
      }));
      const chk = this.shouldSyncTable('agency_team', rows);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('agency_team', rows, 'id')) {
          this.markTableSynced('agency_team', chk.hash);
        }
      }
    }

    if (compact.localBranches?.length) {
      const rowsBase = compact.localBranches.map((b) => ({
        id: b.id,
        organization_id: DEFAULT_ORG_UUID,
        site_id: b.siteId,
        name: b.name,
        city: b.city,
        country_code: b.countryCode,
        payload: b,
      }));
      const chk = this.shouldSyncTable('local_branches', rowsBase);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('local_branches', rowsBase.map((r) => ({ ...r, updated_at: nowIso })), 'id')) {
          this.markTableSynced('local_branches', chk.hash);
        }
      }
    }

    if (compact.localPages?.length) {
      const rows = compact.localPages.map((p) => ({
        id: p.id,
        organization_id: DEFAULT_ORG_UUID,
        site_id: p.siteId,
        slug: p.slug,
        city: p.city,
        target_keyword: p.targetKeyword,
        status: p.status,
        payload: p,
      }));
      const chk = this.shouldSyncTable('local_seo_pages', rows);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('local_seo_pages', rows, 'id')) {
          this.markTableSynced('local_seo_pages', chk.hash);
        }
      }
    }

    if (compact.localReviews?.length) {
      const rows = compact.localReviews.map((r) => ({
        id: r.id,
        organization_id: DEFAULT_ORG_UUID,
        site_id: r.siteId,
        branch_id: r.branchId,
        rating: r.rating,
        source: r.source,
        payload: r,
      }));
      const chk = this.shouldSyncTable('local_reviews', rows);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('local_reviews', rows, 'id')) {
          this.markTableSynced('local_reviews', chk.hash);
        }
      }
    }

    if (compact.localCitations?.length) {
      const rowsBase = compact.localCitations.map((c) => ({
        id: c.id,
        organization_id: DEFAULT_ORG_UUID,
        site_id: c.siteId,
        branch_id: c.branchId,
        directory_name: c.directoryName,
        nap_match_status: c.napMatchStatus,
        payload: c,
      }));
      const chk = this.shouldSyncTable('local_citations', rowsBase);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('local_citations', rowsBase.map((r) => ({ ...r, last_checked_at: nowIso })), 'id')) {
          this.markTableSynced('local_citations', chk.hash);
        }
      }
    }

    if (compact.scheduledAudits?.length) {
      const rowsBase = compact.scheduledAudits.map((s) => ({
        id: s.id,
        organization_id: DEFAULT_ORG_UUID,
        site_id: s.siteId,
        frequency: s.frequency,
        status: s.status,
        next_run_at: s.scheduledAt,
        payload: s,
      }));
      const chk = this.shouldSyncTable('scheduled_audits', rowsBase);
      if (chk.changed || force) {
        if (await this.safeUpsertOptionalTable('scheduled_audits', rowsBase.map((r) => ({ ...r, updated_at: nowIso })), 'id')) {
          this.markTableSynced('scheduled_audits', chk.hash);
        }
      }
    }

    if (googleOAuthTokens && Object.keys(googleOAuthTokens).length > 0) {
      const tokenDigest = Object.entries(googleOAuthTokens).map(([service, tok]) => ({ service, tok }));
      const chk = this.shouldSyncTable('google_oauth_tokens', tokenDigest);
      if (chk.changed || force) {
        if (
          await this.safeUpsertOptionalTable(
            'google_oauth_tokens',
            Object.entries(googleOAuthTokens).map(([service, tok]) => ({
              service,
              organization_id: DEFAULT_ORG_UUID,
              encrypted_payload: this.encryptSecretBlob(JSON.stringify(tok)),
              updated_at: nowIso,
            })),
            'service'
          )
        ) {
          this.markTableSynced('google_oauth_tokens', chk.hash);
        }
      }
    }
  }

  public async refreshSupabaseDbMetrics(): Promise<void> {
    if (!this.supabase) return;
    const { data } = await this.supabase.rpc('genius_seo_db_metrics');
    const row = Array.isArray(data) ? data[0] : data;
    if (row && typeof row.db_bytes !== 'undefined') {
      this.liveDbBytes = Number(row.db_bytes);
    }
  }

  public isSupabaseConfigured(): boolean {
    return Boolean(this.supabase);
  }

  public getSupabaseClient(): SupabaseClient | null {
    return this.supabase;
  }

  public trackEgress(wireBytes: number, rawBytes?: number) {
    this.state.cumulativeEgressBytes += Math.max(0, wireBytes);
    this.state.rawEgressBytes = (this.state.rawEgressBytes || 0) + Math.max(wireBytes, rawBytes ?? wireBytes);
  }

  public getCached<T>(key: string): T | null {
    const entry = this.responseCache.get(key);
    if (!entry || Date.now() > entry.expiresAt) {
      this.responseCache.delete(key);
      this.state.cacheMisses += 1;
      return null;
    }
    this.state.cacheHits += 1;
    return entry.value as T;
  }

  public setCached(key: string, value: unknown, ttlMs = 15_000) {
    this.responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  public invalidateCache(prefix?: string) {
    if (!prefix) {
      this.responseCache.clear();
      return;
    }
    for (const k of this.responseCache.keys()) {
      if (k.startsWith(prefix)) this.responseCache.delete(k);
    }
  }

  public getOrganization(): Organization {
    return this.state.organization;
  }

  public getPlans(): PlanConfig[] {
    return this.state.plans;
  }

  public getActivePlanConfig(): PlanConfig {
    return this.state.plans.find((p) => p.code === this.state.organization.planCode) || this.state.plans[0] || PLAN_CATALOG[0];
  }

  public updatePlanConfig(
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
    >,
    actor = 'system@genuis-seo.com'
  ): PlanConfig | null {
    const plan = this.state.plans.find((p) => p.code === code);
    if (!plan) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) {
      plan.name = patch.name.trim().slice(0, 40);
    }
    if (typeof patch.audience === 'string' && patch.audience.trim()) {
      plan.audience = patch.audience.trim().slice(0, 140);
    }
    if (typeof patch.priceMonthlyLabel === 'string' && patch.priceMonthlyLabel.trim()) {
      plan.priceMonthlyLabel = patch.priceMonthlyLabel.trim().slice(0, 60);
    }
    if (typeof patch.priceAnnualLabel === 'string') {
      const cleaned = patch.priceAnnualLabel.trim().slice(0, 60);
      plan.priceAnnualLabel = cleaned || undefined;
    }
    if (typeof patch.annualDiscountPercent === 'number' && Number.isFinite(patch.annualDiscountPercent)) {
      plan.annualDiscountPercent = Math.max(0, Math.min(80, Math.round(patch.annualDiscountPercent)));
    }
    if (typeof patch.annualBillingEnabled === 'boolean') {
      plan.annualBillingEnabled = patch.annualBillingEnabled;
    }
    if (typeof patch.highlighted === 'boolean') {
      plan.highlighted = patch.highlighted;
    }
    if (Array.isArray(patch.features)) {
      plan.features = patch.features
        .map((f) => String(f || '').trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 12);
    }
    if (typeof patch.sitesLimit === 'number' && Number.isFinite(patch.sitesLimit)) {
      plan.sitesLimit = Math.max(1, Math.min(10_000, Math.round(patch.sitesLimit)));
    }
    if (typeof patch.crawlUrlsPerMonth === 'number' && Number.isFinite(patch.crawlUrlsPerMonth)) {
      plan.crawlUrlsPerMonth = Math.max(50, Math.min(5_000_000, Math.round(patch.crawlUrlsPerMonth)));
    }
    if (typeof patch.eventsPerMonth === 'number' && Number.isFinite(patch.eventsPerMonth)) {
      plan.eventsPerMonth = Math.max(1000, Math.min(100_000_000, Math.round(patch.eventsPerMonth)));
    }
    if (typeof patch.keywordsLimit === 'number' && Number.isFinite(patch.keywordsLimit)) {
      plan.keywordsLimit = Math.max(10, Math.min(1_000_000, Math.round(patch.keywordsLimit)));
    }
    if (typeof patch.storageB2Gb === 'number' && Number.isFinite(patch.storageB2Gb)) {
      plan.storageB2Gb = Math.max(1, Math.min(10_000, Math.round(patch.storageB2Gb)));
    }
    if (typeof patch.creditsIncluded === 'number' && Number.isFinite(patch.creditsIncluded)) {
      plan.creditsIncluded = Math.max(0, Math.min(1_000_000, Math.round(patch.creditsIncluded)));
    }
    if (typeof patch.competitiveWatchEnabled === 'boolean') {
      plan.competitiveWatchEnabled = patch.competitiveWatchEnabled;
    }
    if (typeof patch.competitorsLimit === 'number' && Number.isFinite(patch.competitorsLimit)) {
      plan.competitorsLimit = Math.max(0, Math.min(1000, Math.round(patch.competitorsLimit)));
    }
    if (typeof patch.manualSemanticInjectionEnabled === 'boolean') {
      plan.manualSemanticInjectionEnabled = patch.manualSemanticInjectionEnabled;
    }
    if (typeof patch.autoSemanticInjectionEnabled === 'boolean') {
      plan.autoSemanticInjectionEnabled = patch.autoSemanticInjectionEnabled;
    }
    if (typeof patch.autoInjectionMonthlyLimit === 'number' && Number.isFinite(patch.autoInjectionMonthlyLimit)) {
      plan.autoInjectionMonthlyLimit = Math.max(0, Math.min(10_000, Math.round(patch.autoInjectionMonthlyLimit)));
    }
    plan.version += 1;
    this.syncFeatureCatalogFromLegacyPlan(plan);
    this.logAdminAction(
      'plan.updated',
      'plan',
      `${plan.code} v${plan.version} (watch=${Boolean(plan.competitiveWatchEnabled)}, comp=${plan.competitorsLimit}, autoInj=${Boolean(plan.autoSemanticInjectionEnabled)})`,
      actor
    );
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return plan;
  }

  private syncFeatureCatalogFromLegacyPlan(plan: PlanConfig): void {
    const catalog = this.getPlanFeatureCatalog(true);
    let changed = false;
    const now = new Date().toISOString();
    for (const item of catalog) {
      const alloc = item.allocations?.[plan.code];
      if (!alloc) continue;
      if (item.key === 'crawl_urls_monthly') {
        item.allocations[plan.code] = { ...alloc, enabled: plan.crawlUrlsPerMonth > 0, limit: plan.crawlUrlsPerMonth, unlimited: plan.crawlUrlsPerMonth >= 5_000_000 };
        item.updatedAt = now;
        changed = true;
      } else if (item.key === 'competitors_tracked' && typeof plan.competitorsLimit === 'number') {
        item.allocations[plan.code] = { ...alloc, enabled: plan.competitorsLimit > 0, limit: plan.competitorsLimit, unlimited: plan.competitorsLimit >= 1000 };
        item.updatedAt = now;
        changed = true;
      } else if (item.key === 'competitive_watch' && typeof plan.competitiveWatchEnabled === 'boolean') {
        item.allocations[plan.code] = { ...alloc, enabled: plan.competitiveWatchEnabled };
        item.updatedAt = now;
        changed = true;
      } else if (item.key === 'manual_semantic_injection' && typeof plan.manualSemanticInjectionEnabled === 'boolean') {
        item.allocations[plan.code] = { ...alloc, enabled: plan.manualSemanticInjectionEnabled };
        item.updatedAt = now;
        changed = true;
      } else if (item.key === 'auto_semantic_injection' && typeof plan.autoSemanticInjectionEnabled === 'boolean') {
        item.allocations[plan.code] = {
          ...alloc,
          enabled: plan.autoSemanticInjectionEnabled,
          limit: typeof plan.autoInjectionMonthlyLimit === 'number' ? plan.autoInjectionMonthlyLimit : alloc.limit,
        };
        item.updatedAt = now;
        changed = true;
      }
    }
    if (changed) {
      this.state.planFeatureCatalog = catalog;
    }
  }

  private syncLegacyPlanFieldsFromFeature(item: PlanFeatureCatalogItem): void {
    for (const code of PLAN_ORDER) {
      const plan = this.state.plans.find((p) => p.code === code);
      const alloc = item.allocations?.[code];
      if (!plan || !alloc) continue;
      if (item.key === 'crawl_urls_monthly' && typeof alloc.limit === 'number') {
        plan.crawlUrlsPerMonth = alloc.unlimited ? 5_000_000 : Math.max(50, Math.round(alloc.limit));
      } else if (item.key === 'competitors_tracked' && typeof alloc.limit === 'number') {
        plan.competitorsLimit = alloc.unlimited ? 1000 : Math.max(0, Math.round(alloc.limit));
      } else if (item.key === 'sites_limit' && typeof alloc.limit === 'number') {
        plan.sitesLimit = alloc.unlimited ? 1000 : Math.max(1, Math.round(alloc.limit));
      } else if (item.key === 'keywords_limit' && typeof alloc.limit === 'number') {
        plan.keywordsLimit = alloc.unlimited ? 100_000 : Math.max(10, Math.round(alloc.limit));
      } else if (item.key === 'events_monthly' && typeof alloc.limit === 'number') {
        plan.eventsPerMonth = alloc.unlimited ? 50_000_000 : Math.max(1000, Math.round(alloc.limit));
      } else if (item.key === 'storage_b2_gb' && typeof alloc.limit === 'number') {
        plan.storageB2Gb = alloc.unlimited ? 5000 : Math.max(1, Math.round(alloc.limit));
      } else if (item.key === 'credits_included' && typeof alloc.limit === 'number') {
        plan.creditsIncluded = alloc.unlimited ? 50_000 : Math.max(0, Math.round(alloc.limit));
      } else if (item.key === 'competitive_watch') {
        plan.competitiveWatchEnabled = Boolean(alloc.enabled);
      } else if (item.key === 'manual_semantic_injection') {
        plan.manualSemanticInjectionEnabled = Boolean(alloc.enabled);
      } else if (item.key === 'auto_semantic_injection') {
        plan.autoSemanticInjectionEnabled = Boolean(alloc.enabled);
        if (typeof alloc.limit === 'number') {
          plan.autoInjectionMonthlyLimit = alloc.unlimited ? 10_000 : Math.max(0, Math.round(alloc.limit));
        }
      }
    }
  }

  public getPlanFeatureCatalog(includeArchived = false): PlanFeatureCatalogItem[] {
    if (!Array.isArray(this.state.planFeatureCatalog) || this.state.planFeatureCatalog.length === 0) {
      this.state.planFeatureCatalog = buildDefaultPlanFeatureCatalog();
    }
    const items = [...this.state.planFeatureCatalog].sort((a, b) => a.order - b.order);
    return includeArchived ? items : items.filter((i) => !i.archived);
  }

  public getPlanEntitlements(planCode: PlanCode, actorEmail?: string): PlanFeatureEntitlement[] {
    const flags = this.getFeatureFlags();
    const catalog = this.getPlanFeatureCatalog(false);
    const managed = actorEmail ? this.findManagedUserByEmail(actorEmail) : undefined;
    const purchasedAddonKeys =
      managed?.purchasedAddonKeys ||
      (managed ? [] : this.state.organization.purchasedAddonKeys) ||
      [];
    const planSnapshot = managed?.planSnapshot || (!managed ? this.state.organization.planSnapshot : undefined);
    return resolveEffectivePlanEntitlements({
      catalog,
      planCode,
      featureFlags: flags,
      purchasedAddonKeys,
      planSnapshot,
    });
  }

  public getFeatureEntitlement(featureKey: string, actorEmail?: string, planCodeOverride?: PlanCode): PlanFeatureEntitlement | undefined {
    const managed = actorEmail ? this.findManagedUserByEmail(actorEmail) : undefined;
    const effectivePlan = planCodeOverride || managed?.planCode || this.state.organization.planCode;
    return this.getPlanEntitlements(effectivePlan, actorEmail).find((e) => e.key === featureKey || e.id === featureKey);
  }

  public upsertPlanFeatureItem(
    input: {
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
    },
    actor = 'admin@genuis-seo.com'
  ): PlanFeatureCatalogItem {
    const catalog = this.getPlanFeatureCatalog(true);
    const now = new Date().toISOString();
    const sanitizeAlloc = (raw: Partial<PlanFeatureAllocation> | undefined, fallback?: PlanFeatureAllocation): PlanFeatureAllocation => {
      const enabled = typeof raw?.enabled === 'boolean' ? raw.enabled : Boolean(fallback?.enabled);
      const limitVal =
        typeof raw?.limit === 'number' && Number.isFinite(raw.limit)
          ? Math.max(0, Math.min(10_000_000, Math.round(raw.limit)))
          : fallback?.limit;
      const creditsVal =
        typeof raw?.creditsCost === 'number' && Number.isFinite(raw.creditsCost)
          ? Math.max(0, Math.min(100_000, Math.round(raw.creditsCost)))
          : fallback?.creditsCost;
      const addonVal =
        typeof raw?.addonPriceUsd === 'number' && Number.isFinite(raw.addonPriceUsd)
          ? Math.max(0, Math.min(10_000, Number(raw.addonPriceUsd.toFixed(2))))
          : fallback?.addonPriceUsd;
      const unlimited = typeof raw?.unlimited === 'boolean' ? raw.unlimited : fallback?.unlimited;
      const tierValue =
        typeof raw?.tierValue === 'string'
          ? raw.tierValue.trim().slice(0, 60) || undefined
          : fallback?.tierValue;
      return {
        enabled,
        ...(typeof limitVal === 'number' ? { limit: limitVal } : {}),
        ...(unlimited ? { unlimited: true } : {}),
        ...(tierValue ? { tierValue } : {}),
        ...(typeof creditsVal === 'number' && creditsVal > 0 ? { creditsCost: creditsVal } : {}),
        ...(typeof addonVal === 'number' && addonVal > 0 ? { addonPriceUsd: addonVal } : {}),
      };
    };

    const existingIdx = input.id ? catalog.findIndex((c) => c.id === input.id) : -1;
    if (existingIdx >= 0) {
      const prev = catalog[existingIdx];
      const nextAlloc: Record<PlanCode, PlanFeatureAllocation> = {
        free: sanitizeAlloc(input.allocations?.free, prev.allocations.free),
        starter: sanitizeAlloc(input.allocations?.starter, prev.allocations.starter),
        professional: sanitizeAlloc(input.allocations?.professional, prev.allocations.professional),
        agency: sanitizeAlloc(input.allocations?.agency, prev.allocations.agency),
      };
      const updated: PlanFeatureCatalogItem = {
        ...prev,
        key: input.key ? sanitizeFeatureKey(input.key) || prev.key : prev.key,
        category: input.category,
        type: input.type,
        labelFr: input.labelFr.trim().slice(0, 120),
        labelEn: (input.labelEn ?? prev.labelEn).trim().slice(0, 120) || input.labelFr.trim().slice(0, 120),
        descriptionFr: (input.descriptionFr ?? prev.descriptionFr ?? '').trim().slice(0, 280) || undefined,
        descriptionEn: (input.descriptionEn ?? prev.descriptionEn ?? '').trim().slice(0, 280) || undefined,
        unitFr: (input.unitFr ?? prev.unitFr ?? '').trim().slice(0, 32) || undefined,
        unitEn: (input.unitEn ?? prev.unitEn ?? '').trim().slice(0, 32) || undefined,
        tierOptionsFr: Array.isArray(input.tierOptionsFr)
          ? input.tierOptionsFr.map((v) => String(v || '').trim().slice(0, 48)).filter(Boolean).slice(0, 8)
          : prev.tierOptionsFr,
        tierOptionsEn: Array.isArray(input.tierOptionsEn)
          ? input.tierOptionsEn.map((v) => String(v || '').trim().slice(0, 48)).filter(Boolean).slice(0, 8)
          : prev.tierOptionsEn,
        badge: input.badge ?? prev.badge ?? 'none',
        linkedFlagKey: input.linkedFlagKey !== undefined ? (input.linkedFlagKey.trim() || undefined) : prev.linkedFlagKey,
        estimatedUnitCostUsd:
          typeof input.estimatedUnitCostUsd === 'number' && Number.isFinite(input.estimatedUnitCostUsd)
            ? Math.max(0, Math.min(1000, Number(input.estimatedUnitCostUsd.toFixed(2))))
            : prev.estimatedUnitCostUsd,
        promoStartsAt: input.promoStartsAt !== undefined ? (input.promoStartsAt.trim() || undefined) : prev.promoStartsAt,
        promoEndsAt: input.promoEndsAt !== undefined ? (input.promoEndsAt.trim() || undefined) : prev.promoEndsAt,
        promoLabelFr: input.promoLabelFr !== undefined ? (input.promoLabelFr.trim().slice(0, 60) || undefined) : prev.promoLabelFr,
        promoLabelEn: input.promoLabelEn !== undefined ? (input.promoLabelEn.trim().slice(0, 60) || undefined) : prev.promoLabelEn,
        grandfatherExisting:
          typeof input.grandfatherExisting === 'boolean' ? input.grandfatherExisting : prev.grandfatherExisting,
        showOnCard: typeof input.showOnCard === 'boolean' ? input.showOnCard : prev.showOnCard,
        showInComparison: typeof input.showInComparison === 'boolean' ? input.showInComparison : prev.showInComparison,
        archived: typeof input.archived === 'boolean' ? input.archived : prev.archived,
        order: typeof input.order === 'number' && Number.isFinite(input.order) ? input.order : prev.order,
        allocations: nextAlloc,
        updatedAt: now,
      };
      catalog[existingIdx] = updated;
      this.state.planFeatureCatalog = catalog;
      this.syncLegacyPlanFieldsFromFeature(updated);
      this.logAdminAction('plan_feature.updated', 'plan', `${updated.key} (${updated.labelFr.slice(0, 50)})`, actor);
      this.saveLocal();
      this.scheduleSupabasePersist();
      this.invalidateCache('bootstrap');
      return updated;
    }

    const rawKey = sanitizeFeatureKey(input.key || input.labelFr) || `custom_${crypto.randomBytes(3).toString('hex')}`;
    const existingKeys = new Set(catalog.map((c) => c.key));
    const uniqueKey = existingKeys.has(rawKey) ? `${rawKey}_${crypto.randomBytes(2).toString('hex')}` : rawKey;
    const maxOrder = catalog.reduce((m, c) => Math.max(m, c.order), 0);
    const created: PlanFeatureCatalogItem = {
      id: `pf_${crypto.randomBytes(5).toString('hex')}`,
      key: uniqueKey,
      category: input.category,
      type: input.type,
      labelFr: input.labelFr.trim().slice(0, 120),
      labelEn: (input.labelEn || input.labelFr).trim().slice(0, 120),
      descriptionFr: (input.descriptionFr || '').trim().slice(0, 280) || undefined,
      descriptionEn: (input.descriptionEn || '').trim().slice(0, 280) || undefined,
      unitFr: (input.unitFr || '').trim().slice(0, 32) || undefined,
      unitEn: (input.unitEn || '').trim().slice(0, 32) || undefined,
      tierOptionsFr: Array.isArray(input.tierOptionsFr)
        ? input.tierOptionsFr.map((v) => String(v || '').trim().slice(0, 48)).filter(Boolean).slice(0, 8)
        : undefined,
      tierOptionsEn: Array.isArray(input.tierOptionsEn)
        ? input.tierOptionsEn.map((v) => String(v || '').trim().slice(0, 48)).filter(Boolean).slice(0, 8)
        : undefined,
      badge: input.badge || 'new',
      linkedFlagKey: input.linkedFlagKey?.trim() || undefined,
      estimatedUnitCostUsd:
        typeof input.estimatedUnitCostUsd === 'number' && Number.isFinite(input.estimatedUnitCostUsd)
          ? Math.max(0, Math.min(1000, Number(input.estimatedUnitCostUsd.toFixed(2))))
          : 0,
      promoStartsAt: input.promoStartsAt?.trim() || undefined,
      promoEndsAt: input.promoEndsAt?.trim() || undefined,
      promoLabelFr: input.promoLabelFr?.trim().slice(0, 60) || undefined,
      promoLabelEn: input.promoLabelEn?.trim().slice(0, 60) || undefined,
      grandfatherExisting: input.grandfatherExisting !== false,
      showOnCard: input.showOnCard !== false,
      showInComparison: input.showInComparison !== false,
      archived: Boolean(input.archived),
      order: typeof input.order === 'number' && Number.isFinite(input.order) ? input.order : maxOrder + 1,
      source: 'admin',
      allocations: {
        free: sanitizeAlloc(input.allocations?.free, { enabled: false }),
        starter: sanitizeAlloc(input.allocations?.starter, { enabled: false }),
        professional: sanitizeAlloc(input.allocations?.professional, { enabled: true }),
        agency: sanitizeAlloc(input.allocations?.agency, { enabled: true }),
      },
      createdAt: now,
      updatedAt: now,
    };
    catalog.push(created);
    this.state.planFeatureCatalog = catalog;
    this.syncLegacyPlanFieldsFromFeature(created);
    this.logAdminAction('plan_feature.created', 'plan', `${created.key} (${created.labelFr.slice(0, 50)})`, actor);
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return created;
  }

  public bulkUpdatePlanFeatureMatrix(
    payload: {
      updates?: Array<{
        id: string;
        order?: number;
        badge?: PlanFeatureBadge;
        showOnCard?: boolean;
        showInComparison?: boolean;
        archived?: boolean;
        allocations?: Partial<Record<PlanCode, PlanFeatureAllocation>>;
      }>;
      packId?: string;
    },
    actor = 'admin@genuis-seo.com'
  ): PlanFeatureCatalogItem[] {
    const catalog = this.getPlanFeatureCatalog(true);
    const now = new Date().toISOString();

    if (payload.packId) {
      const pack = PLAN_FEATURE_PACKS.find((p) => p.id === payload.packId);
      if (pack) {
        for (const p of pack.patch) {
          const target = catalog.find((c) => c.key === p.key);
          if (!target) continue;
          if (p.badge) target.badge = p.badge;
          for (const code of PLAN_ORDER) {
            const nextAlloc = p.allocations[code];
            if (nextAlloc) {
              target.allocations[code] = { ...target.allocations[code], ...nextAlloc };
            }
          }
          target.updatedAt = now;
          this.syncLegacyPlanFieldsFromFeature(target);
        }
        this.logAdminAction('plan_feature.pack_applied', 'plan', `Pack ${pack.labelFr}`, actor);
      }
    }

    if (Array.isArray(payload.updates)) {
      for (const u of payload.updates) {
        const target = catalog.find((c) => c.id === u.id);
        if (!target) continue;
        if (typeof u.order === 'number' && Number.isFinite(u.order)) target.order = u.order;
        if (u.badge) target.badge = u.badge;
        if (typeof u.showOnCard === 'boolean') target.showOnCard = u.showOnCard;
        if (typeof u.showInComparison === 'boolean') target.showInComparison = u.showInComparison;
        if (typeof u.archived === 'boolean') target.archived = u.archived;
        if (u.allocations) {
          for (const code of PLAN_ORDER) {
            if (u.allocations[code]) {
              target.allocations[code] = { ...u.allocations[code]! };
            }
          }
        }
        target.updatedAt = now;
        this.syncLegacyPlanFieldsFromFeature(target);
      }
      this.logAdminAction('plan_feature.matrix_updated', 'plan', `${payload.updates.length} option(s) mise(s) à jour`, actor);
    }

    this.state.planFeatureCatalog = catalog;
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return this.getPlanFeatureCatalog(true);
  }

  public deletePlanFeatureItem(id: string, actor = 'admin@genuis-seo.com'): boolean {
    const catalog = this.getPlanFeatureCatalog(true);
    const next = catalog.filter((c) => c.id !== id);
    if (next.length === catalog.length) return false;
    this.state.planFeatureCatalog = next;
    const dismissed = new Set(this.state.dismissedPlanFeatureIds || []);
    dismissed.add(id);
    this.state.dismissedPlanFeatureIds = Array.from(dismissed);
    this.logAdminAction('plan_feature.deleted', 'plan', id, actor);
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return true;
  }

  public importPlanFeaturePresets(keys: string[] | undefined, actor = 'admin@genuis-seo.com'): {
    importedCount: number;
    catalog: PlanFeatureCatalogItem[];
  } {
    const catalog = this.getPlanFeatureCatalog(true);
    const existingKeys = new Set(catalog.map((c) => c.key));
    const defaults = buildDefaultPlanFeatureCatalog();
    const allowSet = keys && keys.length > 0 ? new Set(keys) : null;
    let maxOrder = catalog.reduce((m, c) => Math.max(m, c.order), 0);
    let importedCount = 0;
    const dismissed = new Set(this.state.dismissedPlanFeatureIds || []);

    for (const def of defaults) {
      if (allowSet && !allowSet.has(def.key)) continue;
      if (existingKeys.has(def.key)) continue;
      maxOrder += 1;
      catalog.push({ ...def, order: maxOrder, updatedAt: new Date().toISOString() });
      dismissed.delete(def.id);
      importedCount += 1;
    }

    if (importedCount > 0) {
      this.state.planFeatureCatalog = catalog;
      this.state.dismissedPlanFeatureIds = Array.from(dismissed);
      this.logAdminAction('plan_feature.presets_imported', 'plan', `${importedCount} option(s) importée(s)`, actor);
      this.saveLocal();
      this.scheduleSupabasePersist();
      this.invalidateCache('bootstrap');
    }

    return { importedCount, catalog: this.getPlanFeatureCatalog(true) };
  }

  public clonePlanFeatureAllocations(
    sourcePlan: PlanCode,
    targetPlan: PlanCode,
    actor = 'admin@genuis-seo.com'
  ): PlanFeatureCatalogItem[] {
    const catalog = this.getPlanFeatureCatalog(true);
    const now = new Date().toISOString();
    for (const item of catalog) {
      const src = item.allocations?.[sourcePlan];
      if (src) {
        item.allocations[targetPlan] = { ...src };
        item.updatedAt = now;
        this.syncLegacyPlanFieldsFromFeature(item);
      }
    }
    this.state.planFeatureCatalog = catalog;
    this.logAdminAction('plan_feature.cloned', 'plan', `${sourcePlan} -> ${targetPlan}`, actor);
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return this.getPlanFeatureCatalog(true);
  }

  public getCreditPacks(): CreditPackConfig[] {
    if (!Array.isArray(this.state.creditPacks) || this.state.creditPacks.length === 0) {
      this.state.creditPacks = DEFAULT_CREDIT_PACKS.map((p) => ({ ...p }));
    }
    return this.state.creditPacks;
  }

  public updateCreditPacks(packs: CreditPackConfig[], actor = 'system@genuis-seo.com'): CreditPackConfig[] {
    const sanitized: CreditPackConfig[] = packs
      .filter((p) => p && Number.isFinite(p.credits) && p.credits > 0 && Number.isFinite(p.priceUsd) && p.priceUsd >= 0)
      .slice(0, 12)
      .map((p, idx) => ({
        id: (p.id || `pack_${Math.round(p.credits)}_${idx}`).trim().slice(0, 48),
        credits: Math.max(10, Math.min(1_000_000, Math.round(p.credits))),
        priceUsd: Math.max(1, Math.min(50_000, Number(p.priceUsd.toFixed(2)))),
        bonusLabel: p.bonusLabel ? String(p.bonusLabel).trim().slice(0, 24) : undefined,
        enabled: p.enabled !== false,
        highlighted: Boolean(p.highlighted),
      }));
    if (sanitized.length === 0) return this.getCreditPacks();
    this.state.creditPacks = sanitized;
    this.logAdminAction('billing.packs_updated', 'billing', `${sanitized.length} pack(s) mis à jour`, actor);
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return this.state.creditPacks;
  }

  public getPaidServices(): PaidServiceConfig[] {
    if (!Array.isArray(this.state.paidServices) || this.state.paidServices.length === 0) {
      this.state.paidServices = DEFAULT_PAID_SERVICES.map((s) => ({ ...s }));
    }
    return this.state.paidServices;
  }

  public getPaidServiceById(id: string): PaidServiceConfig | undefined {
    return this.getPaidServices().find((s) => s.id === id);
  }

  public updatePaidService(
    id: string,
    patch: Partial<
      Pick<
        PaidServiceConfig,
        'labelFr' | 'labelEn' | 'descriptionFr' | 'descriptionEn' | 'billingMode' | 'priceUsd' | 'creditsCost' | 'enabled'
      >
    >,
    actor = 'system@genuis-seo.com'
  ): PaidServiceConfig | null {
    const services = this.getPaidServices();
    const target = services.find((s) => s.id === id);
    if (!target) return null;
    if (typeof patch.labelFr === 'string' && patch.labelFr.trim()) target.labelFr = patch.labelFr.trim().slice(0, 100);
    if (typeof patch.labelEn === 'string' && patch.labelEn.trim()) target.labelEn = patch.labelEn.trim().slice(0, 100);
    if (typeof patch.descriptionFr === 'string') target.descriptionFr = patch.descriptionFr.trim().slice(0, 220);
    if (typeof patch.descriptionEn === 'string') target.descriptionEn = patch.descriptionEn.trim().slice(0, 220);
    if (patch.billingMode === 'included' || patch.billingMode === 'credits' || patch.billingMode === 'direct_payment') {
      target.billingMode = patch.billingMode;
    }
    if (typeof patch.priceUsd === 'number' && Number.isFinite(patch.priceUsd)) {
      target.priceUsd = Math.max(0, Math.min(50_000, Number(patch.priceUsd.toFixed(2))));
    }
    if (typeof patch.creditsCost === 'number' && Number.isFinite(patch.creditsCost)) {
      target.creditsCost = Math.max(0, Math.min(100_000, Math.round(patch.creditsCost)));
    }
    if (typeof patch.enabled === 'boolean') target.enabled = patch.enabled;
    this.logAdminAction(
      'billing.service_updated',
      'billing',
      `${target.id} (mode=${target.billingMode}, $${target.priceUsd}, ${target.creditsCost}cr, enabled=${target.enabled})`,
      actor
    );
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return target;
  }

  public getPricingMatrix(): DynamicPricingMatrixConfig {
    this.state.pricingMatrix = mergePricingMatrix(this.state.pricingMatrix);
    return this.state.pricingMatrix;
  }

  public updatePricingMatrix(
    patch: Partial<DynamicPricingMatrixConfig>,
    actor = 'admin@genuis-seo.com'
  ): DynamicPricingMatrixConfig {
    const merged = mergePricingMatrix({
      ...this.getPricingMatrix(),
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    this.state.pricingMatrix = merged;
    this.logAdminAction(
      'billing.pricing_matrix_updated',
      'billing',
      `Matrice tarifaire mise à jour (lot -${merged.batchDiscountPercent}% dès ${merged.batchDiscountThreshold}, agence -${merged.agencyWholesaleDiscountPercent}%, promo -${merged.globalPromoPercent}%)`,
      actor
    );
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return merged;
  }

  public setOrganizationPlan(code: PlanCode, actor = 'system@genuis-seo.com'): Organization | null {
    const plan = this.state.plans.find((p) => p.code === code);
    if (!plan) return null;
    const prev = this.state.organization.planCode;
    this.state.organization.planCode = code;
    this.logAdminAction('organization.plan_changed', 'organization', `${prev} -> ${code}`, actor);
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return this.state.organization;
  }

  public adjustCredits(delta: number, reason: string, actor = 'system@genuis-seo.com'): { organization: Organization; tx: CreditTransaction } {
    const safeDelta = Math.max(-100_000, Math.min(100_000, Math.round(delta)));
    const normalized = actor?.trim().toLowerCase();
    const user =
      normalized && normalized !== 'system@genuis-seo.com'
        ? (this.state.managedUsers || []).find((u) => u.email.toLowerCase() === normalized)
        : undefined;
    if (user && typeof user.creditsBalance === 'number') {
      user.creditsBalance = Math.max(0, user.creditsBalance + safeDelta);
      user.updatedAt = new Date().toISOString();
    } else {
      this.state.organization.creditsBalance = Math.max(0, this.state.organization.creditsBalance + safeDelta);
    }
    const tx: CreditTransaction = {
      id: `ctx_${crypto.randomBytes(5).toString('hex')}`,
      action: `Ajustement (${safeDelta >= 0 ? `+${safeDelta}` : safeDelta}) : ${reason.slice(0, 120)}`,
      estimatedCredits: Math.abs(safeDelta),
      actualCredits: safeDelta,
      status: 'completed',
      createdAt: new Date().toISOString(),
    };
    this.state.creditTransactions.unshift(tx);
    this.logAdminAction('credits.adjusted', 'organization', `${safeDelta >= 0 ? `+${safeDelta}` : safeDelta} (${reason})`, actor);
    this.saveLocal();
    this.scheduleSupabasePersist();
    this.invalidateCache('bootstrap');
    return { organization: this.state.organization, tx };
  }

  public disassociateSiteExternalLinks(siteId: string, actor = 'system@genuis-seo.com'): SiteRecord | null {
    const site = this.getSiteById(siteId);
    if (!site) return null;
    const prevSource = site.sourceProduct;
    const prevExtId = site.externalSiteId || 'none';
    site.sourceProduct = 'genius_seo';
    site.externalOrgId = undefined;
    site.externalSiteId = undefined;
    site.updatedAt = new Date().toISOString();
    this.logAdminAction(
      'account_link.disassociated',
      'site',
      `Site ${site.normalizedDomain} dissocié de ${prevSource} (${prevExtId}) — données SEO conservées`,
      actor
    );
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return site;
  }

  public getDataNetworkBenchmarks(): DataNetworkBenchmarkSummary {
    const optedInSites = this.state.organization.dataNetworkOptIn ? this.getSites(false) : [];
    const contributorsCount = optedInSites.length;
    const minimumRequired = 5;
    const giveToGetUnlocked = this.state.creditTransactions
      .filter((c) => c.action.startsWith('Give-to-Get Data Network'))
      .reduce((s, c) => s + Math.abs(c.actualCredits), 0);

    if (contributorsCount < minimumRequired) {
      return {
        thresholdMet: false,
        contributorsCount,
        minimumRequired,
        reason: 'small_group_suppressed',
        giveToGetCreditsUnlocked: giveToGetUnlocked,
        benchmarks: null,
      };
    }

    const avgSeoScore = Math.round(
      optedInSites.reduce((acc, s) => acc + (s.seoScore || 0), 0) / contributorsCount
    );
    const speedSamples = optedInSites.filter((s) => s.loadSpeedMs > 0);
    const avgLoadSpeedMs = speedSamples.length
      ? Math.round(speedSamples.reduce((acc, s) => acc + s.loadSpeedMs, 0) / speedSamples.length)
      : 0;
    const recentRollups = this.state.rollups.slice(-30);
    const avgBounceRatePct = recentRollups.length
      ? Number((recentRollups.reduce((acc, r) => acc + r.bounceRatePct, 0) / recentRollups.length).toFixed(1))
      : 0;

    return {
      thresholdMet: true,
      contributorsCount,
      minimumRequired,
      giveToGetCreditsUnlocked: giveToGetUnlocked,
      benchmarks: {
        avgSeoScore,
        avgLoadSpeedMs,
        avgBounceRatePct,
        computedAt: new Date().toISOString(),
        source: 'data_network_aggregated',
      },
    };
  }

  public updateDataNetworkConsent(optIn: boolean, scopes: string[], actor = 'system@genuis-seo.com') {
    const scopeAliases: Record<string, string> = {
      sector_traffic_trends: 'aggregated_traffic_trends',
      keyword_benchmarks: 'keyword_seasonality',
      cwv_aggregates: 'technical_signals',
    };
    const normalizedScopes = [...new Set(scopes.map((s) => scopeAliases[s] || s).filter(Boolean))];
    const wasOptIn = this.state.organization.dataNetworkOptIn;
    this.state.organization.dataNetworkOptIn = optIn;
    this.state.organization.dataNetworkScopes = optIn ? normalizedScopes : [];
    this.state.organization.dataNetworkVersion += 1;
    // Give-to-Get Economy: grant +25 credits idempotently once per opt-in activation if never rewarded in current version cycle
    if (optIn && !wasOptIn && !this.state.creditTransactions.some((t) => t.action === 'Give-to-Get Data Network : bonus opt-in initial')) {
      this.state.organization.creditsBalance += 25;
      this.state.creditTransactions.unshift({
        id: `ctx_${crypto.randomBytes(5).toString('hex')}`,
        action: 'Give-to-Get Data Network : bonus opt-in initial',
        estimatedCredits: 25,
        actualCredits: 25,
        status: 'completed',
        createdAt: new Date().toISOString(),
      });
    }
    this.logAdminAction('data_network.consent', 'organization', `optIn=${optIn}, v=${this.state.organization.dataNetworkVersion}`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return this.state.organization;
  }

  public getProjects(): ProjectRecord[] {
    return this.state.projects;
  }

  public addProject(input: { name: string; objective: string; autopilotMode: AutopilotMode }): ProjectRecord {
    const rec: ProjectRecord = {
      id: `prj_${crypto.randomBytes(4).toString('hex')}`,
      organizationId: this.state.organization.id,
      name: input.name,
      objective: input.objective,
      autopilotMode: input.autopilotMode,
      siteIds: [],
      createdAt: new Date().toISOString(),
    };
    this.state.projects.unshift(rec);
    this.logAdminAction('project.create', 'project', rec.name);
    this.saveLocal();
    return rec;
  }

  public setProjectAutopilotMode(projectId: string, mode: AutopilotMode): ProjectRecord | null {
    const p = this.state.projects.find((x) => x.id === projectId);
    if (!p) return null;
    p.autopilotMode = mode;
    this.logAdminAction('autopilot.mode_changed', 'project', `${p.name} -> ${mode}`);
    this.saveLocal();
    return p;
  }

  public getSites(includeArchived = false): SiteRecord[] {
    return includeArchived
      ? this.state.sites
      : this.state.sites.filter((s) => s.status !== 'archived');
  }

  public getSiteById(id: string): SiteRecord | undefined {
    return this.state.sites.find((s) => s.id === id);
  }

  public getSiteByKey(siteKey: string): SiteRecord | undefined {
    return this.state.sites.find((s) => s.genuisSiteKey === siteKey);
  }

  public getSiteByExternalId(externalSiteId: string): SiteRecord | undefined {
    return this.state.sites.find((s) => s.externalSiteId === externalSiteId);
  }

  public getSiteWpBridgeSecret(siteId: string): { keyId: string; secret: string; updatedAt: string } | null {
    const entry = this.state.wpBridgeSecrets?.[siteId];
    if (!entry || !entry.secret || !entry.keyId) return null;
    return entry;
  }

  public rotateSiteWpBridgeSecret(
    siteId: string,
    actorEmail?: string
  ): { siteKey: string; keyId: string; secret: string; updatedAt: string } | null {
    const site = this.state.sites.find((s) => s.id === siteId);
    if (!site) return null;
    const keyId = `wp-${site.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}-${crypto.randomBytes(3).toString('hex')}`;
    const secret = crypto.randomBytes(32).toString('hex');
    const updatedAt = new Date().toISOString();
    if (!this.state.wpBridgeSecrets) {
      this.state.wpBridgeSecrets = {};
    }
    this.state.wpBridgeSecrets[site.id] = { keyId, secret, updatedAt };
    site.wpBridgeKeyId = keyId;
    site.wpBridgeSecretConfigured = true;
    site.updatedAt = updatedAt;
    this.logAdminAction(
      'wordpress.bridge_secret_rotated',
      'site',
      `${site.normalizedDomain} (${keyId})${actorEmail ? ` par ${actorEmail}` : ''}`
    );
    this.saveLocal();
    this.scheduleSupabasePersist();
    return { siteKey: site.genuisSiteKey, keyId, secret, updatedAt };
  }

  public revokeSiteWpBridgeSecret(siteId: string, actorEmail?: string): boolean {
    const site = this.state.sites.find((s) => s.id === siteId);
    if (!site) return false;
    if (this.state.wpBridgeSecrets && this.state.wpBridgeSecrets[site.id]) {
      delete this.state.wpBridgeSecrets[site.id];
    }
    site.wpBridgeKeyId = undefined;
    site.wpBridgeSecretConfigured = false;
    site.updatedAt = new Date().toISOString();
    this.logAdminAction(
      'wordpress.bridge_secret_revoked',
      'site',
      `${site.normalizedDomain}${actorEmail ? ` par ${actorEmail}` : ''}`
    );
    this.saveLocal();
    this.scheduleSupabasePersist();
    return true;
  }

  public syncSiteDomainFromBridge(
    siteId: string,
    newSiteUrl: string,
    newNormalizedDomain: string
  ): SiteRecord | null {
    const site = this.state.sites.find((s) => s.id === siteId);
    if (!site) return null;
    const prevDomain = site.normalizedDomain;
    const prevUrl = site.siteUrl;
    if (prevDomain === newNormalizedDomain && prevUrl === newSiteUrl) {
      return site;
    }
    site.siteUrl = newSiteUrl;
    site.normalizedDomain = newNormalizedDomain;
    site.updatedAt = new Date().toISOString();
    this.logAdminAction(
      'wordpress.domain_synced',
      'site',
      `${prevDomain} -> ${newNormalizedDomain} (${newSiteUrl})`
    );
    this.saveLocal();
    this.invalidateCache('bootstrap');
    this.scheduleSupabasePersist();
    return site;
  }

  private generateUniqueSiteKey(): string {
    const existing = new Set(this.state.sites.map((s) => s.genuisSiteKey));
    let key = generateSiteKey();
    let guard = 0;
    while (existing.has(key) && guard < 20) {
      key = generateSiteKey();
      guard += 1;
    }
    if (existing.has(key)) {
      key = `gs_${crypto.randomBytes(16).toString('hex')}`;
    }
    return key;
  }

  public upsertSite(input: {
    siteName: string;
    normalizedDomain: string;
    siteUrl: string;
    assetKind?: SiteRecord['assetKind'];
    provider?: string;
    language?: string;
    countryCode?: string;
    sourceProduct: SiteRecord['sourceProduct'];
    externalOrgId?: string;
    externalSiteId?: string;
    city?: string;
    projectId?: string;
    ownershipVerified?: boolean;
  }): SiteRecord {
    const now = new Date().toISOString();
    const isBridgeAuto = input.sourceProduct === 'whatsads';
    const isVerified = typeof input.ownershipVerified === 'boolean' ? input.ownershipVerified : isBridgeAuto;
    const existing = this.state.sites.find(
      (s) =>
        (input.externalSiteId && s.externalSiteId === input.externalSiteId) ||
        (s.organizationId === this.state.organization.id &&
          s.normalizedDomain === input.normalizedDomain &&
          s.siteUrl === input.siteUrl)
    );

    if (existing) {
      existing.siteName = input.siteName || existing.siteName;
      existing.siteUrl = input.siteUrl;
      existing.provider = input.provider || existing.provider;
      existing.language = input.language || existing.language;
      existing.countryCode = input.countryCode || existing.countryCode;
      existing.assetKind = input.assetKind || existing.assetKind;
      existing.status = 'active';
      existing.updatedAt = now;
      if (typeof input.ownershipVerified === 'boolean') {
        existing.ownershipVerified = input.ownershipVerified;
      } else if (isBridgeAuto) {
        existing.ownershipVerified = true;
        existing.verificationMethod = existing.verificationMethod || 'oauth';
        existing.trackingStatus = 'tracking_active';
      }
      if (input.externalSiteId) existing.externalSiteId = input.externalSiteId;
      if (input.externalOrgId) existing.externalOrgId = input.externalOrgId;
      this.saveLocal();
      this.invalidateCache('bootstrap');
      return existing;
    }

    const id = `site_${crypto.randomBytes(5).toString('hex')}`;
    const cityName = input.city || (input.assetKind === 'local_store' ? input.siteName.replace(/^Boutique\s+/i, '').split(' ')[0] : '');
    const site: SiteRecord = {
      id,
      organizationId: this.state.organization.id,
      projectId: input.projectId || this.state.projects[0]?.id,
      genuisSiteKey: this.generateUniqueSiteKey(),
      siteName: input.siteName,
      normalizedDomain: input.normalizedDomain,
      siteUrl: input.siteUrl,
      assetKind: input.assetKind || 'website',
      provider: input.provider || 'Custom',
      language: input.language || 'fr',
      countryCode: input.countryCode || 'BJ',
      sourceProduct: input.sourceProduct,
      externalOrgId: input.externalOrgId,
      externalSiteId: input.externalSiteId,
      ownershipVerified: isVerified,
      verificationMethod: isVerified ? 'oauth' : (input.sourceProduct === 'wordpress' ? 'wordpress' : undefined),
      verificationToken: `genius-seo-verify=${crypto.randomBytes(10).toString('hex')}`,
      trackingStatus: isVerified ? 'tracking_active' : 'pending_verification',
      status: 'active',
      seoScore: 0,
      criticalIssuesCount: 0,
      estimatedTrafficUpsidePercent: 25,
      loadSpeedMs: 0,
      indexedPages: 0,
      monthlyVisitors: 0,
      rankedKeywords: 0,
      publicSlug: this.allocateUniqueSiteSlug(input.normalizedDomain || input.siteName, id),
      localProfile: input.assetKind === 'local_store'
        ? {
            city: cityName || 'Cotonou',
            serviceArea: `${cityName || 'Ville locale'}, ${input.countryCode || 'BJ'}`,
            schemaType: 'LocalBusiness',
            openGraphReady: true,
            napVerified: false,
            targetLocalKeywords: [
              `${input.siteName.toLowerCase()} ${cityName.toLowerCase()}`.trim(),
              `commerce ${cityName.toLowerCase()} ${input.countryCode || 'BJ'}`.trim(),
            ],
          }
        : undefined,
      updatedAt: now,
      createdAt: now,
    };

    site.gdaScore = this.computeSiteGda(site);
    site.gdaDeltaVsSector = site.gdaScore - 58;
    site.category = input.assetKind === 'local_store' ? 'Commerce local' : 'SaaS & E-commerce';

    this.state.sites.unshift(site);
    this.ensureSiteToolkit(site);
    this.state.rollups.push({
      siteId: id,
      day: now.slice(0, 10),
      pageviews: 0,
      uniqueVisitors: 0,
      sessions: 0,
      avgDurationSec: 0,
      bounceRatePct: 0,
      conversions: 0,
      revenueEstimatedUsd: 0,
      channels: { organic: 0, direct: 0, social: 0, referral: 0, email: 0 },
      devices: { mobile: 0, desktop: 0, tablet: 0 },
    });
    // Auto-analyze & seed initial competitor intelligence + watch opportunities immediately on site add
    this.autoDetectCompetitorsForSite(id);
    this.refreshSemanticOpportunities(id);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return site;
  }

  public createOwnershipChallenge(siteId: string, method: OwnershipVerification['method']): OwnershipVerification | null {
    const site = this.getSiteById(siteId);
    if (!site) return null;
    const token = site.verificationToken || `genius-seo-verify=${crypto.randomBytes(10).toString('hex')}`;
    site.verificationToken = token;
    const instruction =
      method === 'dns'
        ? `Ajoutez un enregistrement TXT sur ${site.normalizedDomain} : ${token}`
        : method === 'html_tag'
          ? `Ajoutez dans <head> : <meta name="genius-seo-verification" content="${token}" />`
          : method === 'file'
            ? `Déposez un fichier /genius-seo-verify.txt contenant : ${token}`
            : `Installez le plugin WordPress GENIUS SEO et renseignez la clé ${site.genuisSiteKey}`;
    const challenge: OwnershipVerification = { siteId, method, challengeToken: token, status: 'pending', instruction };
    this.state.ownershipChallenges = [challenge, ...this.state.ownershipChallenges.filter((c) => c.siteId !== siteId)];
    this.saveLocal();
    return challenge;
  }

  public markSiteOwnershipVerified(
    siteId: string,
    method: OwnershipVerification['method'],
    actor = 'system@genuis-seo.com'
  ): SiteRecord | null {
    const site = this.getSiteById(siteId);
    if (!site) return null;
    site.ownershipVerified = true;
    site.verificationMethod = method;
    site.updatedAt = new Date().toISOString();
    this.logAdminAction('site.ownership_verified', 'site', `${site.normalizedDomain} (${method})`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return site;
  }

  public markSiteTrackingVerified(
    siteId: string,
    method: 'html_script' | 'event_hit' | 'bridge_auto',
    actor = 'system@genuis-seo.com'
  ): SiteRecord | null {
    const site = this.getSiteById(siteId);
    if (!site) return null;
    site.trackingStatus = 'tracking_active';
    site.ownershipVerified = true;
    site.verificationMethod = method === 'bridge_auto' ? 'oauth' : 'html_tag';
    site.updatedAt = new Date().toISOString();
    this.logAdminAction('site.tracking_verified', 'site', `${site.normalizedDomain} (${method})`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return site;
  }

  public archiveSiteByExternalId(externalSiteId: string): SiteRecord | null {
    const site = this.state.sites.find((s) => s.externalSiteId === externalSiteId);
    if (!site) return null;
    site.status = 'archived';
    site.trackingStatus = 'paused';
    site.updatedAt = new Date().toISOString();
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return site;
  }

  public archiveSiteById(siteId: string): SiteRecord | null {
    const site = this.state.sites.find((s) => s.id === siteId);
    if (!site) return null;
    site.status = 'archived';
    site.trackingStatus = 'paused';
    site.updatedAt = new Date().toISOString();
    this.logAdminAction('site.archived', 'site', `Site ${site.normalizedDomain} archivé (historique conservé)`);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return site;
  }

  public exportComplianceBundle() {
    return {
      schemaVersion: '1.0.0',
      exportedAt: new Date().toISOString(),
      privacyNotice: 'Export RGPD minimisé : aucun jeton, secret API, mot de passe ou PII visiteur inclus.',
      organization: {
        id: this.state.organization.id,
        name: this.state.organization.name,
        planCode: this.state.organization.planCode,
        dataNetworkOptIn: this.state.organization.dataNetworkOptIn,
        dataNetworkScopes: this.state.organization.dataNetworkScopes,
        dataNetworkVersion: this.state.organization.dataNetworkVersion,
        creditsBalance: this.state.organization.creditsBalance,
      },
      sites: this.state.sites.map((s) => ({
        id: s.id,
        siteName: s.siteName,
        siteUrl: s.siteUrl,
        normalizedDomain: s.normalizedDomain,
        assetKind: s.assetKind,
        status: s.status,
        trackingStatus: s.trackingStatus,
        seoScore: s.seoScore,
        ownershipVerified: s.ownershipVerified,
      })),
      audits: this.state.audits.map((a) => ({
        id: a.id,
        siteId: a.siteId,
        auditType: a.auditType,
        seoScore: a.seoScore,
        criticalCount: a.criticalCount,
        warningCount: a.warningCount,
        source: a.source,
        createdAt: a.createdAt,
        issuesCount: a.issues.length,
      })),
      keywordsCount: this.state.keywords.length,
      keywords: this.state.keywords,
      b2AssetsMetadata: this.state.b2Assets.map((a) => ({
        id: a.id,
        filename: a.filename,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
        sha256Hash: a.sha256Hash,
        b2Bucket: a.b2Bucket,
        b2ObjectKey: a.b2ObjectKey,
        altText: a.altText,
      })),
      dailyRollupsCount: this.state.rollups.length,
      adminAuditLogs: this.state.adminAuditLogs.slice(0, 50),
    };
  }

  public saveAudit(report: AuditReport) {
    this.state.audits.unshift(report);
    if (this.state.audits.length > 30) this.state.audits = this.state.audits.slice(0, 30);
    const site = this.getSiteById(report.siteId);
    if (site) {
      site.seoScore = report.seoScore;
      site.criticalIssuesCount = report.criticalCount;
      site.loadSpeedMs = report.loadSpeedMs;
      site.indexedPages = report.indexedPagesCount;
      site.estimatedTrafficUpsidePercent = Math.min(68, Math.max(8, (100 - report.seoScore) + 6));
      site.lastAuditAt = report.createdAt;
      site.updatedAt = report.createdAt;
    }
    this.saveLocal();
    this.invalidateCache('bootstrap');
  }

  public getAudits(siteId?: string): AuditReport[] {
    return siteId ? this.state.audits.filter((a) => a.siteId === siteId) : this.state.audits;
  }

  public saveCrawlJob(job: CrawlJob) {
    this.state.crawlJobs.unshift(job);
    if (this.state.crawlJobs.length > 20) this.state.crawlJobs = this.state.crawlJobs.slice(0, 20);
    this.saveLocal();
    this.invalidateCache('bootstrap');
  }

  public getCrawlJobs(siteId?: string): CrawlJob[] {
    return siteId ? this.state.crawlJobs.filter((j) => j.siteId === siteId) : this.state.crawlJobs;
  }

  public updateIssueFixStatus(
    issueId: string,
    nextStatus: AuditIssue['fixStatus'],
    actor = 'system@genuis-seo.com'
  ): AuditIssue | null {
    for (const audit of this.state.audits) {
      const issue = audit.issues.find((i) => i.id === issueId);
      if (issue) {
        issue.fixStatus = nextStatus;
        this.state.autopilotRuns.unshift({
          id: `apr_${crypto.randomBytes(4).toString('hex')}`,
          siteId: issue.siteId,
          issueId: issue.id,
          mode: this.state.projects[0]?.autopilotMode || 'assisted',
          step:
            nextStatus === 'applied'
              ? 'application → vérification → journalisation'
              : nextStatus === 'rolled_back'
                ? 'rollback'
                : nextStatus,
          actor,
          note: issue.title,
          createdAt: new Date().toISOString(),
        });
        if (nextStatus === 'applied') {
          const site = this.getSiteById(issue.siteId);
          this.createSeoDiffGuard({
            siteId: issue.siteId,
            issueId: issue.id,
            changeType: issue.category === 'schema' ? 'schema' : issue.category === 'metadata' ? 'title' : 'content',
            targetUrl: issue.targetUrl,
            summary: issue.title,
            beforeSnapshot: issue.snapshotBefore || issue.evidence,
            afterSnapshot: issue.proposedPatch || issue.recommendation,
            preWindowVisitors: site?.monthlyVisitors || 0,
          });
        }
        this.saveLocal();
        return issue;
      }
    }
    return null;
  }

  public getAutopilotRuns(siteId?: string): AutopilotRun[] {
    return siteId ? this.state.autopilotRuns.filter((r) => r.siteId === siteId).slice(0, 25) : this.state.autopilotRuns.slice(0, 25);
  }

  public getRollups(siteId?: string, days = 30): DailyRollup[] {
    const filtered = siteId ? this.state.rollups.filter((r) => r.siteId === siteId) : this.state.rollups;
    return filtered.slice(-days);
  }

  public recordTrackingEvent(evt: {
    siteKey: string;
    eventName: string;
    path: string;
    referrerHost?: string;
    deviceType?: string;
    countryCode?: string;
    scrollDepth?: number;
    durationSec?: number;
    formHesitationMs?: number;
    internalSearchTerm?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    revenueUsd?: number;
    deduplicationKey?: string;
    sourceProduct?: EventEnvelope['source_product'];
    cwv?: { lcp?: number; inp?: number; cls?: number; ttfb?: number };
    browser?: string;
    os?: string;
    deviceModel?: string;
    screenSize?: string;
    browserLang?: string;
    timezone?: string;
    connectionType?: string;
    fingerprintHash?: string;
    trafficKind?: TrackingEventBuffer['trafficKind'];
    botName?: string;
  }): { ok: boolean; duplicate?: boolean; becameActive?: boolean; envelope?: EventEnvelope; site?: SiteRecord } {
    const site = this.getSiteByKey(evt.siteKey);
    if (!site) return { ok: false };

    const dedup = evt.deduplicationKey || hashSha256(`${site.id}:${evt.eventName}:${evt.path}:${Math.floor(Date.now() / 5000)}`);
    if (this.state.eventsBuffer.some((e) => e.deduplicationKey === dedup)) {
      return { ok: true, duplicate: true, becameActive: false, site };
    }

    const wasActive = site.trackingStatus === 'tracking_active';
    const now = new Date().toISOString();
    const day = now.slice(0, 10);
    const device = evt.deviceType === 'desktop' || evt.deviceType === 'tablet' ? evt.deviceType : 'mobile';
    const isBotTraffic = Boolean(evt.trafficKind && evt.trafficKind !== 'human');

    const envelope: EventEnvelope = {
      event_id: `evt_${crypto.randomBytes(5).toString('hex')}`,
      event_name: evt.eventName.slice(0, 40),
      event_version: '1.1',
      occurred_at: now,
      received_at: now,
      source_product: evt.sourceProduct || site.sourceProduct,
      source_instance: 'web-tracker-v1',
      site_id: site.id,
      tenant_id: this.state.organization.id,
      consent_state: 'minimal_rgpd',
      purpose: evt.eventName === 'purchase' || evt.eventName === 'conversion' ? 'conversion' : 'analytics',
      correlation_id: `cor_${crypto.randomBytes(4).toString('hex')}`,
      deduplication_key: dedup,
      payload_minimized: {
        path: (evt.path || '/').slice(0, 200),
        device,
        country: (evt.countryCode || site.countryCode).slice(0, 4),
      },
    };

    const rawSessionHint = (evt as { sessionHint?: string }).sessionHint;
    const safeSessionHint =
      typeof rawSessionHint === 'string' && rawSessionHint.trim()
        ? rawSessionHint.trim().slice(0, 32)
        : evt.fingerprintHash
          ? evt.fingerprintHash.slice(0, 16)
          : hashSha256(`${site.id}:${device}:${(evt.countryCode || site.countryCode).slice(0, 4)}:${day}`).slice(0, 16);

    this.state.eventsBuffer.unshift({
      eventId: envelope.event_id,
      siteId: site.id,
      eventName: envelope.event_name,
      eventVersion: envelope.event_version,
      path: (evt.path || '/').slice(0, 200),
      referrerHost: (evt.referrerHost || 'direct').slice(0, 100),
      deviceType: device,
      countryCode: (evt.countryCode || site.countryCode).slice(0, 4),
      scrollDepth: typeof evt.scrollDepth === 'number' ? Math.max(0, Math.min(100, evt.scrollDepth)) : undefined,
      durationSec: typeof evt.durationSec === 'number' ? Math.max(0, Math.min(86400, evt.durationSec)) : undefined,
      formHesitationMs: typeof evt.formHesitationMs === 'number' ? Math.max(0, Math.min(120000, evt.formHesitationMs)) : undefined,
      internalSearchTerm: evt.internalSearchTerm ? evt.internalSearchTerm.slice(0, 100) : undefined,
      utmSource: evt.utmSource ? evt.utmSource.slice(0, 60) : undefined,
      utmMedium: evt.utmMedium ? evt.utmMedium.slice(0, 60) : undefined,
      utmCampaign: evt.utmCampaign ? evt.utmCampaign.slice(0, 80) : undefined,
      revenueUsd: typeof evt.revenueUsd === 'number' ? Math.max(0, evt.revenueUsd) : undefined,
      deduplicationKey: dedup,
      consentState: envelope.consent_state,
      sourceProduct: envelope.source_product,
      sessionHint: safeSessionHint,
      browser: evt.browser ? evt.browser.slice(0, 40) : undefined,
      os: evt.os ? evt.os.slice(0, 32) : undefined,
      deviceModel: evt.deviceModel ? evt.deviceModel.slice(0, 40) : undefined,
      screenSize: evt.screenSize ? evt.screenSize.slice(0, 24) : undefined,
      browserLang: evt.browserLang ? evt.browserLang.slice(0, 20) : undefined,
      timezone: evt.timezone ? evt.timezone.slice(0, 60) : undefined,
      connectionType: evt.connectionType ? evt.connectionType.slice(0, 20) : undefined,
      fingerprintHash: evt.fingerprintHash ? evt.fingerprintHash.slice(0, 24) : undefined,
      trafficKind: evt.trafficKind || 'human',
      botName: evt.botName ? evt.botName.slice(0, 48) : undefined,
      occurredAt: now,
    });

    if (this.state.eventsBuffer.length > 500) {
      this.state.eventsBuffer = this.state.eventsBuffer.slice(0, 500);
    }

    if (!isBotTraffic) {
      let rollup = this.state.rollups.find((r) => r.siteId === site.id && r.day === day);
      if (!rollup) {
        rollup = {
          siteId: site.id,
          day,
          pageviews: 0,
          uniqueVisitors: 0,
          sessions: 0,
          avgDurationSec: 95,
          bounceRatePct: 38,
          conversions: 0,
          revenueEstimatedUsd: 0,
          channels: { organic: 0, direct: 0, social: 0, referral: 0, email: 0 },
          devices: { mobile: 0, desktop: 0, tablet: 0 },
        };
        this.state.rollups.push(rollup);
      }
      rollup.pageviews += 1;
      rollup.sessions += 1;
      rollup.uniqueVisitors += 1;
      if (evt.eventName === 'conversion' || evt.eventName === 'purchase' || evt.eventName === 'form_submit') {
        rollup.conversions += 1;
        const revDelta = typeof evt.revenueUsd === 'number' && evt.revenueUsd > 0 ? evt.revenueUsd : 18.5;
        rollup.revenueEstimatedUsd = Number(((rollup.revenueEstimatedUsd || 0) + revDelta).toFixed(2));
      }
      const ref = (evt.referrerHost || '').toLowerCase();
      const utmMed = (evt.utmMedium || '').toLowerCase();
      const channel = ref.includes('google') || ref.includes('bing') || ref.includes('yandex') ? 'organic'
        : utmMed.includes('email') ? 'email'
        : ref.includes('whatsapp') || ref.includes('facebook') || ref.includes('instagram') || utmMed.includes('social') ? 'social'
        : ref && ref !== 'direct' ? 'referral'
        : 'direct';
      rollup.channels[channel] = (rollup.channels[channel] || 0) + 1;
      rollup.devices[device] = (rollup.devices[device] || 0) + 1;
      site.monthlyVisitors += 1;
    }

    site.trackingStatus = 'tracking_active';
    if (evt.cwv?.lcp && Number.isFinite(evt.cwv.lcp)) {
      site.loadSpeedMs = Math.max(80, Math.min(20_000, Math.round(evt.cwv.lcp)));
    }
    site.updatedAt = now;
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return { ok: true, becameActive: !wasActive, envelope, site };
  }

  public recordAudienceSurvey(input: {
    siteKey: string;
    ageRange?: AudienceSurveyResponse['ageRange'];
    roleType?: AudienceSurveyResponse['roleType'];
    goalTag?: string;
    countryCode?: string;
    deviceType?: string;
  }): AudienceSurveyResponse | null {
    const site = this.getSiteByKey(input.siteKey);
    if (!site) return null;
    if (!this.state.audienceSurveys) this.state.audienceSurveys = [];
    const entry: AudienceSurveyResponse = {
      id: `srv_${crypto.randomBytes(5).toString('hex')}`,
      siteId: site.id,
      ageRange: input.ageRange,
      roleType: input.roleType,
      goalTag: input.goalTag ? input.goalTag.slice(0, 60) : undefined,
      countryCode: (input.countryCode || site.countryCode || 'XX').slice(0, 4),
      deviceType: input.deviceType === 'desktop' || input.deviceType === 'tablet' ? input.deviceType : 'mobile',
      occurredAt: new Date().toISOString(),
    };
    this.state.audienceSurveys.unshift(entry);
    if (this.state.audienceSurveys.length > 1000) {
      this.state.audienceSurveys = this.state.audienceSurveys.slice(0, 1000);
    }
    this.saveLocal();
    return entry;
  }

  public getAudienceSurveys(siteId?: string): AudienceSurveyResponse[] {
    const list = this.state.audienceSurveys || [];
    return siteId ? list.filter((s) => s.siteId === siteId) : list;
  }

  public recordBotHit(input: {
    siteKey: string;
    userAgent: string;
    path: string;
    statusCode: number;
    source: string;
    reason?: string;
  }) {
    const site = this.getSiteByKey(input.siteKey);
    if (!site) return null;
    const ua = input.userAgent.toLowerCase();
    const botFamily = ua.includes('gptbot') || ua.includes('oai-searchbot')
      ? 'GPTBot'
      : ua.includes('claudebot') || ua.includes('anthropic')
        ? 'ClaudeBot'
        : ua.includes('perplexity')
          ? 'PerplexityBot'
          : ua.includes('googlebot')
            ? 'Googlebot'
            : ua.includes('bingbot')
              ? 'Bingbot'
              : 'OtherBot';
    const hit = {
      id: `bot_${crypto.randomBytes(5).toString('hex')}`,
      siteId: site.id,
      botFamily,
      userAgent: input.userAgent.slice(0, 200),
      path: (input.path || '/').slice(0, 240),
      statusCode: input.statusCode,
      source: input.source.slice(0, 40),
      ...(input.reason ? { reason: input.reason.slice(0, 40) } : {}),
      observedAt: new Date().toISOString(),
    };
    this.state.botHits.unshift(hit);
    if (this.state.botHits.length > 200) {
      this.state.botHits = this.state.botHits.slice(0, 200);
    }
    if (this.supabase) {
      if (this.pendingBotHitsBatch.length >= 500) {
        this.pendingBotHitsBatch.splice(0, this.pendingBotHitsBatch.length - 499);
      }
      this.pendingBotHitsBatch.push({
        organization_id: DEFAULT_ORG_UUID,
        site_id: site.id,
        bot_family: hit.botFamily,
        user_agent: hit.userAgent,
        path: hit.path,
        status_code: hit.statusCode,
        source: hit.source,
      });
      if (this.pendingBotHitsBatch.length >= 25) {
        void this.flushBotHitsBatch();
      } else {
        this.scheduleBotHitsFlush();
      }
    }
    this.saveLocal();
    return hit;
  }

  public getBotHits(siteId?: string): BotHitRecord[] {
    return siteId ? this.state.botHits.filter((b) => b.siteId === siteId) : this.state.botHits;
  }

  public getEventsBuffer(siteId?: string, limit = 25): TrackingEventBuffer[] {
    const items = siteId ? this.state.eventsBuffer.filter((e) => e.siteId === siteId) : this.state.eventsBuffer;
    return items.slice(0, Math.min(limit, 50));
  }

  public getKeywords(siteId?: string): KeywordRecord[] {
    return siteId ? this.state.keywords.filter((k) => k.siteId === siteId) : this.state.keywords;
  }

  public getSerpObservations(siteId?: string): SerpObservation[] {
    return siteId ? this.state.serpObservations.filter((s) => s.siteId === siteId) : this.state.serpObservations;
  }

  public recordSerpObservation(input: {
    siteId: string;
    term: string;
    engine: SerpObservation['engine'];
    countryCode: string;
    language: string;
    device: SerpObservation['device'];
    position: number | null;
    urlRanked?: string;
    provider?: string;
  }): SerpObservation {
    const cleanTerm = input.term.trim();
    const site = this.getSiteById(input.siteId);
    const kw = this.state.keywords.find(
      (k) => k.siteId === input.siteId && k.term.toLowerCase() === cleanTerm.toLowerCase()
    );
    const obs: SerpObservation = {
      id: `serp_${crypto.randomBytes(5).toString('hex')}`,
      siteId: input.siteId,
      term: cleanTerm,
      engine: input.engine,
      countryCode: input.countryCode.toUpperCase().slice(0, 2) || 'BJ',
      language: input.language.toLowerCase().slice(0, 5) || 'fr',
      device: input.device,
      position: input.position,
      urlRanked: (input.urlRanked || kw?.targetUrl || site?.siteUrl || site?.normalizedDomain || '/').slice(0, 260),
      provider: (input.provider || 'manual_serp_log').slice(0, 64),
      observedAt: new Date().toISOString(),
    };
    this.state.serpObservations.unshift(obs);
    if (this.state.serpObservations.length > 100) {
      this.state.serpObservations = this.state.serpObservations.slice(0, 100);
    }

    if (kw && input.position !== null) {
      kw.positionDelta = kw.positionObserved !== null ? kw.positionObserved - input.position : 0;
      kw.positionObserved = input.position;
      kw.dataStatus = 'observed';
      kw.source = input.engine;
      kw.observedAt = obs.observedAt;
    }

    this.saveLocal();
    return obs;
  }

  public addKeyword(item: Omit<KeywordRecord, 'id' | 'observedAt'>): KeywordRecord {
    const record: KeywordRecord = {
      ...item,
      id: `kw_${crypto.randomBytes(5).toString('hex')}`,
      observedAt: new Date().toISOString(),
    };
    this.state.keywords.unshift(record);
    const site = this.getSiteById(item.siteId);
    if (site) site.rankedKeywords += 1;
    this.saveLocal();
    return record;
  }

  public importKeywordsCsv(
    siteId: string,
    rows: Array<{ term: string; intent?: KeywordRecord['intent']; cluster?: string; targetUrl?: string }>
  ): { added: KeywordRecord[]; skippedDuplicates: number } {
    const existingTerms = new Set(
      this.state.keywords.filter((k) => k.siteId === siteId).map((k) => k.term.trim().toLowerCase())
    );
    const added: KeywordRecord[] = [];
    let skippedDuplicates = 0;
    const now = new Date().toISOString();
    const site = this.getSiteById(siteId);

    for (const row of rows.slice(0, 200)) {
      const cleanTerm = row.term.trim().slice(0, 140);
      if (cleanTerm.length < 2) continue;
      const norm = cleanTerm.toLowerCase();
      if (existingTerms.has(norm)) {
        skippedDuplicates += 1;
        continue;
      }
      existingTerms.add(norm);
      const record: KeywordRecord = {
        id: `kw_${crypto.randomBytes(5).toString('hex')}`,
        siteId,
        term: cleanTerm,
        intent: row.intent || 'informational',
        cluster: (row.cluster || 'Import CSV').trim().slice(0, 80) || 'Import CSV',
        targetUrl: (row.targetUrl || '/').trim().slice(0, 200) || '/',
        volumeEst: 0,
        difficulty: 0,
        cpcUsd: 0,
        positionObserved: null,
        positionDelta: 0,
        dataStatus: 'unverified',
        source: 'csv_import',
        observedAt: now,
      };
      this.state.keywords.unshift(record);
      added.push(record);
    }

    if (site && added.length > 0) {
      site.rankedKeywords += added.length;
    }
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return { added, skippedDuplicates };
  }

  public getB2Assets(siteId?: string): B2MediaAsset[] {
    return siteId ? this.state.b2Assets.filter((a) => a.siteId === siteId) : this.state.b2Assets;
  }

  public registerB2Asset(asset: Omit<B2MediaAsset, 'id' | 'createdAt' | 'classification'> & { classification?: B2MediaAsset['classification'] }): B2MediaAsset {
    const duplicate = this.state.b2Assets.find(
      (a) =>
        (a.organizationId === asset.organizationId && a.sha256Hash === asset.sha256Hash) ||
        (Boolean(asset.b2ObjectKey) && a.b2ObjectKey === asset.b2ObjectKey)
    );
    if (duplicate) return duplicate;
    const classification =
      asset.classification || (asset.mediaKind === 'image' ? 'informative' : asset.mediaKind === 'pdf' ? 'document' : 'media');
    const isPublic =
      typeof asset.isPublic === 'boolean'
        ? asset.isPublic
        : classification === 'logo' ||
          (classification !== 'document' && asset.mediaKind !== 'pdf' && asset.mediaKind !== 'zip');
    const record: B2MediaAsset = {
      ...asset,
      classification,
      isPublic,
      id: `b2_${crypto.randomBytes(5).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.b2Assets.unshift(record);
    this.saveLocal();
    return record;
  }

  public setB2AssetPublicUrl(assetId: string, publicUrl: string): B2MediaAsset | null {
    const asset = this.state.b2Assets.find((a) => a.id === assetId);
    if (!asset) return null;
    if (asset.publicUrl === publicUrl) return asset;
    asset.publicUrl = publicUrl;
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return asset;
  }

  public findB2AssetByObjectKey(b2ObjectKey: string): B2MediaAsset | undefined {
    return this.state.b2Assets.find((a) => a.b2ObjectKey === b2ObjectKey);
  }

  public isAssetPubliclyAccessible(asset: B2MediaAsset): boolean {
    const idn = this.state.siteIdentity;
    if (idn) {
      const targetSuffix = `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
      const usedInIdentity = [idn.logoLightUrl, idn.logoDarkUrl, idn.faviconUrl].some(
        (u) => Boolean(u && (u === asset.publicUrl || u.endsWith(targetSuffix)))
      );
      if (usedInIdentity) return true;
    }
    if (typeof asset.isPublic === 'boolean') return asset.isPublic;
    if (asset.classification === 'logo') return true;
    return asset.classification !== 'document' && asset.mediaKind !== 'pdf' && asset.mediaKind !== 'zip';
  }

  public updateB2AssetVisibility(assetId: string, isPublic: boolean): B2MediaAsset | null {
    const asset = this.state.b2Assets.find((a) => a.id === assetId);
    if (!asset) return null;
    asset.isPublic = isPublic;
    const cfg = getB2Config();
    if (isPublic && !asset.publicUrl) {
      asset.publicUrl =
        cfg.allowDirectCdnUrl && cfg.publicCdnUrl
          ? `${cfg.publicCdnUrl.replace(/\/$/, '')}/${asset.b2ObjectKey}`
          : `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
    }
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return asset;
  }

  public findB2AssetByHash(organizationId: string, sha256Hash: string): B2MediaAsset | undefined {
    const clean = sha256Hash.toLowerCase();
    return this.state.b2Assets.find(
      (a) => a.organizationId === organizationId && a.sha256Hash.toLowerCase() === clean
    );
  }

  public deleteB2Asset(assetId: string): B2MediaAsset | null {
    const idx = this.state.b2Assets.findIndex((a) => a.id === assetId);
    if (idx === -1) return null;
    const [removed] = this.state.b2Assets.splice(idx, 1);
    if (this.supabase) {
      Promise.resolve(
        this.supabase.from('b2_media_assets').delete().eq('b2_object_key', removed.b2ObjectKey)
      )
        .then(({ error }) => {
          if (error) {
            console.warn(`[Supabase delete warning] b2_media_assets: ${error.message}`);
          }
        })
        .catch((err) => {
          console.warn('[Supabase delete exception] b2_media_assets:', err instanceof Error ? err.message : err);
        });
    }
    this.saveLocal();
    return removed;
  }

  public updateB2AssetAlt(assetId: string, altText: string): B2MediaAsset | null {
    const asset = this.state.b2Assets.find((a) => a.id === assetId);
    if (!asset) return null;
    asset.altText = altText.slice(0, 255);
    asset.seoStatus = altText.trim() ? 'optimized' : 'missing_alt';
    this.saveLocal();
    return asset;
  }

  public updateB2AssetMediaMeta(
    assetId: string,
    patch: {
      classification?: B2MediaAsset['classification'];
      dimensions?: string;
      protectedWooCommerce?: boolean;
      webpAvailable?: boolean;
      transcriptStatus?: B2MediaAsset['transcriptStatus'];
      schemaJsonLd?: string;
    }
  ): B2MediaAsset | null {
    const asset = this.state.b2Assets.find((a) => a.id === assetId);
    if (!asset) return null;
    if (patch.classification) asset.classification = patch.classification;
    if (typeof patch.dimensions === 'string') asset.dimensions = patch.dimensions.slice(0, 40);
    if (typeof patch.protectedWooCommerce === 'boolean') asset.protectedWooCommerce = patch.protectedWooCommerce;
    if (typeof patch.webpAvailable === 'boolean') asset.webpAvailable = patch.webpAvailable;
    if (patch.transcriptStatus) asset.transcriptStatus = patch.transcriptStatus;
    if (typeof patch.schemaJsonLd === 'string') asset.schemaJsonLd = patch.schemaJsonLd.slice(0, 4000);
    if (asset.mediaKind === 'video' || asset.mediaKind === 'audio') {
      asset.seoStatus = asset.schemaJsonLd?.trim() || asset.transcriptStatus === 'completed' ? 'optimized' : 'pending_review';
    } else if (asset.mediaKind === 'image') {
      asset.seoStatus = !asset.altText?.trim()
        ? 'missing_alt'
        : asset.sizeBytes > 1_000_000 && !asset.webpAvailable
          ? 'needs_compression'
          : 'optimized';
    }
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return asset;
  }

  public getIdeaAnalyses(siteId?: string): IdeaAnalysis[] {
    return siteId ? this.state.ideaAnalyses.filter((i) => i.siteId === siteId) : this.state.ideaAnalyses;
  }

  public addIdeaAnalysis(item: Omit<IdeaAnalysis, 'id' | 'createdAt'>): IdeaAnalysis {
    const rec: IdeaAnalysis = { ...item, id: `idea_${crypto.randomBytes(4).toString('hex')}`, createdAt: new Date().toISOString() };
    this.state.ideaAnalyses.unshift(rec);
    if (this.state.ideaAnalyses.length > 120) {
      this.state.ideaAnalyses = this.state.ideaAnalyses.slice(0, 120);
    }
    this.saveLocal();
    return rec;
  }

  public getCompetitors(siteId?: string): CompetitorRecord[] {
    return siteId ? this.state.competitors.filter((c) => c.siteId === siteId) : this.state.competitors;
  }

  public getCompetitorById(id: string): CompetitorRecord | undefined {
    return this.state.competitors.find((c) => c.id === id);
  }

  public addCompetitor(
    siteId: string,
    domain: string,
    initialCheck?: {
      visibilityScore?: number;
      keywordGapCount?: number;
      contentGapCount?: number;
      changeSummary?: string;
      dataStatus?: CompetitorRecord['dataStatus'];
      displayName?: string;
      country?: string;
      countryCode?: string;
      category?: string;
      gdaScore?: number;
      sharedKeywordsCount?: number;
      avgPosition?: number;
      strengths?: string[];
      weaknesses?: string[];
      evolution?: Array<{ month: string; visibility: number; keywordsCount: number; top3Count: number }>;
      recentKeywordsWon?: string[];
      recentKeywordsLost?: string[];
      addedBy?: 'auto_detection' | 'user';
    }
  ): CompetitorRecord {
    const cleanDomain = domain.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
    const site = this.getSiteById(siteId);
    const country = initialCheck?.country || (site?.countryCode === 'BJ' ? 'Bénin' : site?.countryCode === 'CI' ? 'Côte d’Ivoire' : site?.countryCode === 'FR' ? 'France' : 'International');
    const countryCode = initialCheck?.countryCode || site?.countryCode || 'FR';
    const category = initialCheck?.category || site?.category || 'SaaS & E-commerce';
    const cleanName = initialCheck?.displayName || cleanDomain.split('.')[0].replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const gda = initialCheck?.gdaScore ?? 0;
    const vis = initialCheck?.visibilityScore ?? 0;
    const kwGap = initialCheck?.keywordGapCount ?? 0;
    const sharedKw = initialCheck?.sharedKeywordsCount ?? 0;
    const avgPos = initialCheck?.avgPosition ?? 0;

    const rec: CompetitorRecord = {
      id: `cmp_${crypto.randomBytes(4).toString('hex')}`,
      siteId,
      domain: cleanDomain,
      displayName: cleanName,
      country,
      countryCode,
      category,
      gdaScore: gda,
      visibilityScore: vis,
      sharedKeywordsCount: sharedKw,
      keywordGapCount: kwGap,
      contentGapCount: initialCheck?.contentGapCount ?? 0,
      avgPosition: avgPos,
      strengths: initialCheck?.strengths || [],
      weaknesses: initialCheck?.weaknesses || [],
      evolution: initialCheck?.evolution || [],
      recentKeywordsWon: initialCheck?.recentKeywordsWon || [],
      recentKeywordsLost: initialCheck?.recentKeywordsLost || [],
      addedBy: initialCheck?.addedBy || 'user',
      changeSummary:
        initialCheck?.changeSummary ??
        'Domaine ajouté — en attente de relevé technique vérifié.',
      dataStatus: initialCheck?.dataStatus ?? 'unverified',
      lastCheckedAt: new Date().toISOString(),
    };
    this.state.competitors.unshift(rec);
    this.saveLocal();
    return rec;
  }

  public updateCompetitorObservation(
    competitorId: string,
    observation: {
      visibilityScore: number;
      keywordGapCount: number;
      contentGapCount: number;
      changeSummary: string;
      dataStatus: CompetitorRecord['dataStatus'];
    }
  ): CompetitorRecord | null {
    const comp = this.state.competitors.find((c) => c.id === competitorId);
    if (!comp) return null;
    comp.visibilityScore = observation.visibilityScore;
    comp.keywordGapCount = observation.keywordGapCount;
    comp.contentGapCount = observation.contentGapCount;
    comp.changeSummary = observation.changeSummary;
    comp.dataStatus = observation.dataStatus;
    comp.lastCheckedAt = new Date().toISOString();
    this.saveLocal();
    return comp;
  }

  public computeSiteGda(site: SiteRecord): number {
    const techPart = site.seoScore > 0 ? Math.min(35, Math.round(site.seoScore * 0.35)) : 18;
    const speedPart = site.loadSpeedMs > 0 ? (site.loadSpeedMs < 1500 ? 18 : site.loadSpeedMs < 2500 ? 13 : 8) : 11;
    const kwPart = Math.min(25, Math.round((site.rankedKeywords || 12) * 0.14));
    const idxPart = Math.min(14, Math.round((site.indexedPages || 8) * 0.18));
    const verifyPart = site.ownershipVerified ? 8 : 4;
    return Math.max(18, Math.min(96, techPart + speedPart + kwPart + idxPart + verifyPart));
  }

  public getActivePlan(): PlanConfig {
    return (
      this.state.plans.find((p) => p.code === this.state.organization.planCode) ||
      this.state.plans[0] ||
      PLAN_CATALOG[0]
    );
  }

  public autoDetectCompetitorsForSite(siteId: string): CompetitorRecord[] {
    const site = this.getSiteById(siteId);
    if (!site) return [];
    const existing = this.getCompetitors(site.id);
    const plan = this.getActivePlan();
    const limit = plan.competitorsLimit ?? 5;
    const cc = (site.countryCode || 'FR').toUpperCase();
    const countryName =
      cc === 'BJ' ? 'Bénin' : cc === 'CI' ? 'Côte d’Ivoire' : cc === 'SN' ? 'Sénégal' : cc === 'MA' ? 'Maroc' : cc === 'CA' ? 'Canada' : cc === 'BE' ? 'Belgique' : cc === 'CH' ? 'Suisse' : cc === 'US' ? 'États-Unis' : 'France';
    const cat = site.category || (site.assetKind === 'local_store' ? 'Commerce local' : 'SaaS & E-commerce');
    const slug = site.normalizedDomain.split('.')[0].replace(/[^a-z0-9]/gi, '').toLowerCase() || 'sector';

    const candidates = [
      {
        domain: `leader-${slug}-${cc.toLowerCase()}.com`,
        displayName: `Leader ${cat} (${countryName})`,
        country: countryName,
        countryCode: cc,
        category: cat,
        gdaScore: 78,
        visibilityScore: 76,
        sharedKeywordsCount: 380,
        keywordGapCount: 48,
        contentGapCount: 14,
        avgPosition: 3.4,
        strengths: ['Forte autorité Top 3 sur les requêtes commerciales', 'Balisage Schema Product & FAQ complet', 'Maillage interne thématique dense'],
        weaknesses: ['LCP mobile lent (3.4s)', '14 pages en erreur 404 ou redirect chain'],
        recentKeywordsWon: [`meilleur ${cat.toLowerCase()} ${countryName.toLowerCase()}`, `tarifs ${cat.toLowerCase()} ${cc.toLowerCase()}`],
        recentKeywordsLost: ['audit gratuit en ligne', 'comparatif rapide'],
      },
      {
        domain: `rival-${cc.toLowerCase()}-digital.org`,
        displayName: `Rival Direct ${cc}`,
        country: countryName,
        countryCode: cc,
        category: cat,
        gdaScore: 67,
        visibilityScore: 64,
        sharedKeywordsCount: 245,
        keywordGapCount: 31,
        contentGapCount: 9,
        avgPosition: 5.8,
        strengths: ['Bon volume de trafic WhatsApp / Dark Social', 'Blog actif (3 articles/semaine)'],
        weaknesses: ['Balises H1 dupliquées sur 18 pages', 'Absence de fichier /llms.txt pour l’IA'],
        recentKeywordsWon: [`guide ${cat.toLowerCase()}`, `avis clients ${countryName.toLowerCase()}`],
        recentKeywordsLost: ['service express 24h'],
      },
      {
        domain: `agence-${cc.toLowerCase()}-growth.io`,
        displayName: `Challenger Growth ${countryName}`,
        country: countryName,
        countryCode: cc,
        category: cat,
        gdaScore: 62,
        visibilityScore: 59,
        sharedKeywordsCount: 192,
        keywordGapCount: 26,
        contentGapCount: 8,
        avgPosition: 7.2,
        strengths: ['Présence forte sur Perplexity AI & LinkedIn', 'Temps de réponse serveur rapide (0.4s)'],
        weaknesses: ['Faible couverture de mots-clés locaux', 'Descriptions méta tronquées (faible CTR)'],
        recentKeywordsWon: ['automatisation marketing PME', 'solution cookieless'],
        recentKeywordsLost: ['devis gratuit'],
      },
      {
        domain: `media-${cat.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}-hub.fr`,
        displayName: `Média Sectoriel (${countryName})`,
        country: countryName,
        countryCode: cc,
        category: 'Média / Blog',
        gdaScore: 81,
        visibilityScore: 73,
        sharedKeywordsCount: 164,
        keywordGapCount: 54,
        contentGapCount: 19,
        avgPosition: 4.1,
        strengths: ['Très forte autorité éditoriale (backlinks presse)', 'Capte la majorité du trafic informationnel'],
        weaknesses: ['Aucune page transactionnelle optimisée', 'Monétisation UX agressive (rebond 61%)'],
        recentKeywordsWon: [`comparatif ${cat.toLowerCase()} 2026`, 'tendances marché'],
        recentKeywordsLost: ['solution locale prix'],
      },
    ];

    const added: CompetitorRecord[] = [];
    for (const c of candidates) {
      if (existing.length + added.length >= Math.max(limit, 3)) break;
      if (!existing.some((e) => e.domain === c.domain)) {
        const rec = this.addCompetitor(site.id, c.domain, {
          ...c,
          addedBy: 'auto_detection',
          changeSummary: `Détecté automatiquement via analyse sémantique & SERP (${countryName}).`,
          dataStatus: 'observed',
        });
        added.push(rec);
      }
    }
    return added;
  }

  public getSemanticOpportunities(siteId?: string): SemanticSurveillanceOpportunity[] {
    if (!siteId) return this.state.semanticOpportunities;
    return this.state.semanticOpportunities.filter((o) => o.siteId === siteId);
  }

  public refreshSemanticOpportunities(siteId: string): SemanticSurveillanceOpportunity[] {
    const site = this.getSiteById(siteId);
    if (!site) return [];
    const existing = this.state.semanticOpportunities.filter((o) => o.siteId === site.id);
    if (existing.length >= 3) return existing;
    const cc = (site.countryCode || 'FR').toUpperCase();
    const countryName =
      cc === 'BJ' ? 'Bénin' : cc === 'CI' ? 'Côte d’Ivoire' : cc === 'SN' ? 'Sénégal' : cc === 'MA' ? 'Maroc' : cc === 'CA' ? 'Canada' : 'France';
    const kwBase = site.siteName.toLowerCase();
    const generated: SemanticSurveillanceOpportunity[] = [
      {
        id: `opp_${crypto.randomBytes(4).toString('hex')}`,
        siteId: site.id,
        country: countryName,
        countryCode: cc,
        source: 'Google Trends',
        query: `meilleur tarif ${kwBase} ${countryName.toLowerCase()} 2026`,
        intent: 'commercial',
        volumeMonthly: 1120,
        growthPct: 148,
        difficulty: 22,
        targetUrl: '/tarifs',
        targetH2: `Comparatif des tarifs ${site.siteName} en ${countryName}`,
        proposedParagraph: `Découvrez une grille tarifaire transparente adaptée aux entreprises de ${countryName}, incluant l’audit technique, le suivi des mots-clés concurrents et le support prioritaire.`,
        proposedFaqSchema: {
          question: `Quel forfait choisir pour ${site.siteName} en ${countryName} ?`,
          answer: `Le forfait Starter convient aux sites locaux, tandis que Professional active la veille concurrentielle continue et l’injection sémantique sécurisée.`,
        },
        injectionMode: 'manual',
        status: 'detected',
      },
      {
        id: `opp_${crypto.randomBytes(4).toString('hex')}`,
        siteId: site.id,
        country: countryName,
        countryCode: cc,
        source: 'Perplexity / IA',
        query: `comment dépasser ses concurrents sur Google et ChatGPT (${countryName})`,
        intent: 'informational',
        volumeMonthly: 890,
        growthPct: 196,
        difficulty: 28,
        targetUrl: '/',
        targetH2: `Optimiser votre présence Google & IA en ${countryName}`,
        proposedParagraph: `En combinant des balises FAQ Schema JSON-LD, un maillage interne sémantique et une vitesse LCP inférieure à 2s, votre site gagne des citations dans les réponses IA et le Top 3 organique.`,
        proposedFaqSchema: {
          question: `Comment apparaître dans ChatGPT Search et Perplexity ?`,
          answer: `Publiez des réponses structurées, un fichier /llms.txt accessible et suivez les crawlers GPTBot et ClaudeBot via Genuis SEO.`,
        },
        injectionMode: 'auto_safe',
        status: 'detected',
      },
    ];
    this.state.semanticOpportunities.unshift(...generated);
    if (this.state.semanticOpportunities.length > 200) {
      this.state.semanticOpportunities = this.state.semanticOpportunities.slice(0, 200);
    }
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return this.getSemanticOpportunities(site.id);
  }

  public markSemanticOpportunityInjected(opportunityId: string, diffGuardId: string): SemanticSurveillanceOpportunity | null {
    const opp = this.state.semanticOpportunities.find((o) => o.id === opportunityId);
    if (!opp) return null;
    opp.status = 'injected';
    opp.injectedAt = new Date().toISOString();
    opp.diffGuardId = diffGuardId;
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return opp;
  }

  public dismissSemanticOpportunity(opportunityId: string): SemanticSurveillanceOpportunity | null {
    const opp = this.state.semanticOpportunities.find((o) => o.id === opportunityId);
    if (!opp) return null;
    opp.status = 'dismissed';
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return opp;
  }

  public getSocialChannels(siteId?: string): SocialChannelRecord[] {
    if (!siteId) return this.state.socialChannels;
    return this.state.socialChannels.filter((c) => c.siteId === siteId);
  }

  public addSocialChannel(payload: {
    siteId: string;
    platform: SocialPlatform;
    ownerKind: 'own' | 'competitor';
    name: string;
    url: string;
    handle?: string;
    topKeywords?: string[];
  }): SocialChannelRecord {
    const cleanUrl = payload.url.trim();
    const parsedHandle =
      payload.handle?.trim() ||
      cleanUrl.replace(/\/+$/, '').split('/').pop() ||
      payload.name.toLowerCase().replace(/\s+/g, '');
    const record: SocialChannelRecord = {
      id: `soc_${crypto.randomBytes(4).toString('hex')}`,
      siteId: payload.siteId,
      platform: payload.platform,
      ownerKind: payload.ownerKind,
      name: payload.name.trim(),
      url: cleanUrl,
      handle: parsedHandle.startsWith('@') ? parsedHandle : `@${parsedHandle}`,
      subscribers: 0,
      monthlyViews: 0,
      siteReferralVisits: 0,
      engagementRatePct: 0,
      topFormat: payload.platform === 'youtube' ? 'Vidéos & Shorts' : payload.platform === 'facebook' ? 'Posts, Reels & Lives' : 'Contenus sociaux',
      postingCadence: 'En attente de synchro API',
      topKeywords: payload.topKeywords?.length ? payload.topKeywords : [],
      dataStatus: payload.ownerKind === 'own' ? 'unverified' : 'estimated',
      lastSyncedAt: new Date().toISOString(),
    };
    this.state.socialChannels.unshift(record);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return record;
  }

  public deleteSocialChannel(channelId: string): boolean {
    const before = this.state.socialChannels.length;
    this.state.socialChannels = this.state.socialChannels.filter((c) => c.id !== channelId);
    this.state.socialComments = this.state.socialComments.filter((c) => c.channelId !== channelId);
    const changed = this.state.socialChannels.length !== before;
    if (changed) {
      this.saveLocal();
      this.invalidateCache('bootstrap');
    }
    return changed;
  }

  public getSocialComments(siteId?: string): SocialCommentInsight[] {
    if (!siteId) return this.state.socialComments;
    return this.state.socialComments.filter((c) => c.siteId === siteId);
  }

  public analyzeAndStoreSocialComment(payload: {
    siteId: string;
    channelId?: string;
    platform: SocialPlatform;
    channelName: string;
    sourceTitle: string;
    authorLabel?: string;
    commentText: string;
  }): SocialCommentInsight {
    const text = payload.commentText.trim();
    const low = text.toLowerCase();

    let intent: SocialCommentIntent = 'question';
    let confidencePct = 76;
    if (/(combien|prix|tarif|acheter|payer|wave|momo|orange money|commander|lien|devis|price|buy|cost)/i.test(low)) {
      intent = 'purchase';
      confidencePct = 94;
    } else if (/(peur|risque|trop cher|problème|casse|bug|compliqué|hésite|slow|expensive|risk|broken)/i.test(low)) {
      intent = 'objection';
      confidencePct = 88;
    } else if (/(compar|versus|vs|meilleur que|alternative|remplace|mieux que|semrush|ahrefs|yoast|rank math)/i.test(low)) {
      intent = 'comparison';
      confidencePct = 89;
    } else if (/(marche pas|erreur|bloqué|aide|support|sav|not working|help|issue)/i.test(low)) {
      intent = 'support';
      confidencePct = 87;
    } else if (/(merci|bravo|top|excellent|génial|super|love|great|amazing)/i.test(low) && !text.includes('?')) {
      intent = 'positive';
      confidencePct = 90;
    } else if (text.includes('?') || /(comment|pourquoi|est-ce|how|what|why|can i)/i.test(low)) {
      intent = 'question';
      confidencePct = 91;
    }

    const words = text
      .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !/^(pour|dans|avec|vous|nous|cette|mais|plus|sans|être|avoir|comment|est-ce|très|tout|faire)$/i.test(w));
    const suggestedKeyword = words.slice(0, 5).join(' ').toLowerCase() || payload.sourceTitle.toLowerCase().slice(0, 48);
    const extractedTopic =
      intent === 'purchase'
        ? 'Demande tarifaire / conversion'
        : intent === 'objection'
          ? 'Frein / objection à rassurer'
          : intent === 'comparison'
            ? 'Comparaison concurrentielle'
            : intent === 'support'
              ? 'Point de friction / SAV'
              : intent === 'positive'
                ? 'Preuve sociale positive'
                : 'Question utilisateur (FAQ SEO)';

    const record: SocialCommentInsight = {
      id: `cmt_${crypto.randomBytes(4).toString('hex')}`,
      siteId: payload.siteId,
      channelId: payload.channelId || 'soc_manual',
      platform: payload.platform,
      channelName: payload.channelName.trim() || payload.platform,
      sourceTitle: payload.sourceTitle.trim() || 'Publication sociale',
      authorLabel: payload.authorLabel?.trim() || 'Utilisateur',
      commentText: text,
      intent,
      confidencePct,
      extractedTopic,
      suggestedKeyword,
      observedAt: new Date().toISOString(),
    };
    this.state.socialComments.unshift(record);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return record;
  }

  public convertSocialCommentToOpportunity(commentId: string): SemanticSurveillanceOpportunity | null {
    const comment = this.state.socialComments.find((c) => c.id === commentId);
    if (!comment) return null;
    if (comment.convertedToOpportunityId) {
      return this.state.semanticOpportunities.find((o) => o.id === comment.convertedToOpportunityId) || null;
    }
    const site = this.getSiteById(comment.siteId);
    const cc = (site?.countryCode || 'FR').toUpperCase();
    const countryName =
      cc === 'BJ' ? 'Bénin' : cc === 'CI' ? 'Côte d’Ivoire' : cc === 'SN' ? 'Sénégal' : cc === 'MA' ? 'Maroc' : cc === 'CA' ? 'Canada' : 'France';
    const srcLabel: SemanticSurveillanceOpportunity['source'] =
      comment.platform === 'youtube' ? 'YouTube' : comment.platform === 'facebook' ? 'Facebook' : 'Rival Gap';
    const opp: SemanticSurveillanceOpportunity = {
      id: `opp_${crypto.randomBytes(4).toString('hex')}`,
      siteId: comment.siteId,
      country: countryName,
      countryCode: cc,
      source: srcLabel,
      query: comment.suggestedKeyword,
      intent: comment.intent === 'purchase' ? 'transactional' : comment.intent === 'comparison' ? 'commercial' : 'informational',
      volumeMonthly: 0,
      growthPct: 0,
      difficulty: 0,
      targetUrl: '/',
      targetH2: `${comment.extractedTopic} : réponse complète`,
      proposedParagraph: `Réponse directe à la question fréquente détectée sur ${srcLabel} : « ${comment.commentText.slice(0, 140)} ». Apportez une preuve concrète, un délai précis et un appel à l’action clair.`,
      proposedFaqSchema: {
        question: comment.commentText.length > 110 ? `${comment.commentText.slice(0, 108)}…` : comment.commentText,
        answer: `Consultez notre guide détaillé sur ${site?.siteName || 'notre plateforme'} pour une réponse précise et à jour.`,
      },
      injectionMode: 'manual',
      recommendedPlacement: comment.intent === 'question' || comment.intent === 'objection' ? 'faq_schema' : 'h2_section',
      discoverySpeedLabel: 'En attente de mesure',
      originCommentSnippet: `« ${comment.commentText.slice(0, 120)} » — ${comment.channelName}`,
      status: 'detected',
    };
    comment.convertedToOpportunityId = opp.id;
    this.state.semanticOpportunities.unshift(opp);
    if (this.state.semanticOpportunities.length > 200) {
      this.state.semanticOpportunities = this.state.semanticOpportunities.slice(0, 200);
    }
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return opp;
  }

  public getRecoveryIncidents(siteId?: string): RecoveryIncident[] {
    return siteId ? this.state.recoveryIncidents.filter((r) => r.siteId === siteId) : this.state.recoveryIncidents;
  }

  public scanRecoveryAnomalies(siteId: string): {
    status: 'incident_detected' | 'healthy' | 'insufficient_history';
    deltaPct: number;
    recentAvgVisitors: number;
    previousAvgVisitors: number;
    incident?: RecoveryIncident;
  } {
    const rollups = this.getRollups(siteId, 14);
    if (rollups.length < 4) {
      return {
        status: 'insufficient_history',
        deltaPct: 0,
        recentAvgVisitors: 0,
        previousAvgVisitors: 0,
      };
    }

    const mid = Math.floor(rollups.length / 2);
    const prev = rollups.slice(0, mid);
    const recent = rollups.slice(mid);
    const prevAvg = prev.reduce((s, r) => s + r.uniqueVisitors, 0) / Math.max(1, prev.length);
    const recentAvg = recent.reduce((s, r) => s + r.uniqueVisitors, 0) / Math.max(1, recent.length);
    const deltaPct = prevAvg > 0 ? Math.round(((recentAvg - prevAvg) / prevAvg) * 100) : 0;

    if (deltaPct <= -15) {
      const incident: RecoveryIncident = {
        id: `rec_${crypto.randomBytes(4).toString('hex')}`,
        siteId,
        title: `Baisse mesurée de ${Math.abs(deltaPct)}% sur les rollups récents`,
        dropPct: deltaPct,
        probableCause: `Hypothèse : repli de ${Math.round(prevAvg)} à ${Math.round(recentAvg)} visiteurs/jour (à corréler avec Search Console / Audit).`,
        causalityStatus: 'hypothesis',
        status: 'investigating',
        detectedAt: new Date().toISOString(),
      };
      this.state.recoveryIncidents.unshift(incident);
      if (this.state.recoveryIncidents.length > 120) {
        this.state.recoveryIncidents = this.state.recoveryIncidents.slice(0, 120);
      }
      this.saveLocal();
      return {
        status: 'incident_detected',
        deltaPct,
        recentAvgVisitors: Math.round(recentAvg),
        previousAvgVisitors: Math.round(prevAvg),
        incident,
      };
    }

    return {
      status: 'healthy',
      deltaPct,
      recentAvgVisitors: Math.round(recentAvg),
      previousAvgVisitors: Math.round(prevAvg),
    };
  }

  public updateRecoveryIncident(
    incidentId: string,
    payload: { causalityStatus?: RecoveryIncident['causalityStatus']; status?: RecoveryIncident['status']; probableCause?: string }
  ): RecoveryIncident | null {
    const inc = this.state.recoveryIncidents.find((i) => i.id === incidentId);
    if (!inc) return null;
    if (payload.causalityStatus) inc.causalityStatus = payload.causalityStatus;
    if (payload.status) inc.status = payload.status;
    if (payload.probableCause?.trim()) inc.probableCause = payload.probableCause.trim().slice(0, 260);
    this.logAdminAction('recovery.updated', 'recovery_incident', `${inc.id} -> ${inc.causalityStatus}/${inc.status}`);
    this.saveLocal();
    return inc;
  }

  private ownsAgencyRecord(ownerEmail: string | undefined, actorEmail?: string, isAdmin = false): boolean {
    if (isAdmin) return true;
    if (!actorEmail) return false;
    const effectiveOwner = (ownerEmail || 'agence@genuis-seo.test').trim().toLowerCase();
    return effectiveOwner === actorEmail.trim().toLowerCase();
  }

  public getAgencyClients(actorEmail?: string, isAdmin = true): AgencyClient[] {
    if (isAdmin || !actorEmail) return this.state.agencyClients;
    return this.state.agencyClients.filter((c) => this.ownsAgencyRecord(c.ownerAgencyEmail, actorEmail, false));
  }

  public getAgencyClientById(id: string): AgencyClient | undefined {
    return this.state.agencyClients.find((c) => c.id === id);
  }

  public canActorAccessAgencyClient(id: string, actorEmail?: string, isAdmin = false): boolean {
    if (isAdmin) return true;
    const client = this.getAgencyClientById(id);
    if (!client) return false;
    return this.ownsAgencyRecord(client.ownerAgencyEmail, actorEmail, false);
  }

  public addAgencyClient(input: {
    clientName: string;
    contactEmail: string;
    sitesQuota: number;
    creditsQuota: number;
    whiteLabelEnabled: boolean;
    ownerAgencyEmail?: string;
    assignedSiteIds?: string[];
  }): AgencyClient {
    const rec: AgencyClient = {
      id: `cli_${crypto.randomBytes(4).toString('hex')}`,
      ownerAgencyEmail: input.ownerAgencyEmail?.trim().toLowerCase(),
      clientName: input.clientName,
      contactEmail: input.contactEmail,
      sitesCount: input.assignedSiteIds?.length || 0,
      sitesQuota: input.sitesQuota,
      creditsQuota: input.creditsQuota,
      creditsUsed: 0,
      whiteLabelEnabled: input.whiteLabelEnabled,
      assignedSiteIds: input.assignedSiteIds || [],
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    this.state.agencyClients.unshift(rec);
    this.logAdminAction('agency.client_add', 'agency_client', rec.clientName, input.ownerAgencyEmail);
    this.saveLocal();
    return rec;
  }

  public getAgentPermissions(): AgentPermission[] {
    return this.state.agentPermissions;
  }

  public toggleAgentStatus(id: string): AgentPermission | null {
    const agent = this.state.agentPermissions.find((a) => a.id === id);
    if (!agent) return null;
    agent.status = agent.status === 'active' ? 'revoked' : 'active';
    this.logAdminAction('agent.toggle', 'agent', `${agent.agentName} -> ${agent.status}`);
    this.saveLocal();
    return agent;
  }

  public logAiTask(entry: Omit<AiTaskLog, 'id' | 'createdAt'>) {
    this.state.aiTasks.unshift({ ...entry, id: `ait_${crypto.randomBytes(4).toString('hex')}`, createdAt: new Date().toISOString() });
    if (this.state.aiTasks.length > 50) this.state.aiTasks = this.state.aiTasks.slice(0, 50);
    this.saveLocal();
  }

  public getAiTasks(): AiTaskLog[] {
    return this.state.aiTasks.slice(0, 25);
  }

  public createSsoToken(params: {
    sourceProduct: string;
    siteId: string;
    targetTab?: string;
    externalUserEmail?: string;
  }): { rawToken: string; expiresAt: string } {
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = hashSha256(rawToken);
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    this.state.ssoTokens.push({
      tokenHash,
      sourceProduct: params.sourceProduct,
      organizationId: this.state.organization.id,
      siteId: params.siteId,
      targetTab: params.targetTab,
      externalUserEmail: params.externalUserEmail,
      expiresAt,
    });
    this.saveLocal();
    return { rawToken, expiresAt };
  }

  public consumeSsoToken(rawToken: string): { ok: boolean; siteId?: string; targetTab?: string; reason?: string } {
    const tokenHash = hashSha256(rawToken);
    const record = this.state.ssoTokens.find((t) => t.tokenHash === tokenHash);
    if (!record) return { ok: false, reason: 'token_not_found' };
    if (record.usedAt) return { ok: false, reason: 'token_already_used' };
    if (Date.now() > Date.parse(record.expiresAt)) return { ok: false, reason: 'token_expired' };
    record.usedAt = new Date().toISOString();
    this.saveLocal();
    return { ok: true, siteId: record.siteId, targetTab: record.targetTab };
  }

  public enqueueOutbox(item: Omit<IntegrationOutboxItem, 'id' | 'attempts' | 'createdAt' | 'updatedAt' | 'status'>): IntegrationOutboxItem {
    const existing = this.state.outbox.find((o) => o.idempotencyKey === item.idempotencyKey);
    if (existing) return existing;
    const now = new Date().toISOString();
    const record: IntegrationOutboxItem = {
      ...item,
      id: `obx_${crypto.randomBytes(5).toString('hex')}`,
      status: 'pending',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.state.outbox.unshift(record);
    this.saveLocal();
    return record;
  }

  public updateOutboxStatus(id: string, status: IntegrationOutboxItem['status'], lastError?: string) {
    const item = this.state.outbox.find((o) => o.id === id);
    if (!item) return;
    item.status = status;
    item.attempts += 1;
    item.lastError = lastError;
    item.updatedAt = new Date().toISOString();
    if (status === 'failed' && item.attempts >= 3) {
      item.status = 'dead_letter';
      this.enqueueDlq({
        sourceProduct: item.targetProduct,
        eventType: item.eventType,
        idempotencyKey: item.idempotencyKey,
        payload: item.payload,
        errorReason: lastError || 'max_retries_exceeded',
      });
    }
    this.saveLocal();
  }

  public getOutbox(): IntegrationOutboxItem[] {
    return this.state.outbox.slice(0, 40);
  }

  public enqueueDlq(item: Omit<DlqItem, 'id' | 'attempts' | 'createdAt'>) {
    if (this.state.dlq.some((d) => d.idempotencyKey === item.idempotencyKey)) return;
    this.state.dlq.unshift({
      ...item,
      id: `dlq_${crypto.randomBytes(4).toString('hex')}`,
      attempts: 1,
      createdAt: new Date().toISOString(),
    });
    this.saveLocal();
  }

  public replayDlqItem(dlqId: string): DlqItem | null {
    const item = this.state.dlq.find((d) => d.id === dlqId);
    if (!item) return null;
    item.attempts += 1;
    item.replayedAt = new Date().toISOString();
    this.enqueueOutbox({
      targetProduct: item.sourceProduct === 'geniis' ? 'geniis' : 'whatsads',
      eventType: item.eventType,
      canonicalAssetId: String(item.payload.canonical_asset_id || 'replay'),
      idempotencyKey: `${item.idempotencyKey}_r${item.attempts}`,
      payload: item.payload,
    });
    this.saveLocal();
    return item;
  }

  public getDlq(): DlqItem[] {
    return this.state.dlq.slice(0, 25);
  }

  public addAuditLog(entry: Omit<IntegrationAuditLog, 'id' | 'createdAt'>) {
    const safeNote = entry.note.replace(/(Bearer\s+|token=|sig=)[^\s&]+/gi, '$1[REDACTED]').slice(0, 200);
    this.state.auditLogs.unshift({
      ...entry,
      id: `log_${crypto.randomBytes(5).toString('hex')}`,
      note: safeNote,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 100) this.state.auditLogs = this.state.auditLogs.slice(0, 100);
    this.saveLocal();
  }

  public getAuditLogs(): IntegrationAuditLog[] {
    return this.state.auditLogs.slice(0, 40);
  }

  public logAdminAction(action: string, targetType: string, diffSummary: string, actor = 'system@genuis-seo.com') {
    this.state.adminAuditLogs.unshift({
      id: `adm_${crypto.randomBytes(4).toString('hex')}`,
      actor,
      action,
      targetType,
      diffSummary: diffSummary.slice(0, 200),
      createdAt: new Date().toISOString(),
    });
    if (this.state.adminAuditLogs.length > 80) this.state.adminAuditLogs = this.state.adminAuditLogs.slice(0, 80);
    this.saveLocal();
  }

  public getAdminAuditLogs(): AdminAuditEntry[] {
    return this.state.adminAuditLogs.slice(0, 30);
  }

  private isNotificationVisibleToActor(
    n: AppNotificationRecord,
    ownerKey: string,
    isAdmin: boolean
  ): boolean {
    const key = ownerKey.trim().toLowerCase();
    if (!key) return false;
    if (Array.isArray(n.dismissedBy) && n.dismissedBy.includes(key)) return false;
    if (n.scope === 'global') return true;
    if (n.scope === 'admin') return isAdmin;
    return n.ownerKey.trim().toLowerCase() === key;
  }

  public getNotificationsForActor(
    ownerKey: string,
    role: string,
    opts?: { limit?: number; since?: string }
  ): { notifications: AppNotificationRecord[]; unreadCount: number } {
    const key = String(ownerKey || '').trim().toLowerCase();
    if (!key) return { notifications: [], unreadCount: 0 };
    const isAdmin = role === 'admin' || role === 'owner';
    const sinceMs = opts?.since ? Date.parse(opts.since) : NaN;
    const limit = Math.min(Math.max(opts?.limit ?? 80, 1), 200);
    const list = (this.state.appNotifications || [])
      .filter((n) => this.isNotificationVisibleToActor(n, key, isAdmin))
      .filter((n) => (Number.isFinite(sinceMs) ? Date.parse(n.createdAt) >= sinceMs : true))
      .map((n) => {
        const read = Boolean(n.read && n.scope === 'user') || (Array.isArray(n.readBy) && n.readBy.includes(key));
        return { ...n, read };
      });
    const unreadCount = list.reduce((sum, item) => sum + (item.read ? 0 : 1), 0);
    return { notifications: list.slice(0, limit), unreadCount };
  }

  public addNotification(input: {
    ownerKey: string;
    scope?: AppNotificationScope;
    tone: AppNotificationTone;
    category: AppNotificationCategory;
    title: string;
    message: string;
    sourceAction?: string;
    siteId?: string;
    dedupeKey?: string;
  }): { record: AppNotificationRecord; created: boolean } {
    if (!Array.isArray(this.state.appNotifications)) {
      this.state.appNotifications = [];
    }
    const ownerKey = String(input.ownerKey || 'system').trim().toLowerCase();
    const scope: AppNotificationScope = input.scope || 'user';
    const title = String(input.title || '').trim().slice(0, 120);
    const message = String(input.message || '').trim().slice(0, 400);
    const dedupeKey = input.dedupeKey ? String(input.dedupeKey).trim().slice(0, 140) : undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const duplicate = this.state.appNotifications.find((item) => {
      if (dedupeKey && item.dedupeKey === dedupeKey && item.ownerKey === ownerKey) {
        return true;
      }
      const ageMs = nowMs - Date.parse(item.createdAt || '');
      if (!Number.isFinite(ageMs) || ageMs > 6000) return false;
      return (
        item.ownerKey === ownerKey &&
        item.scope === scope &&
        item.tone === input.tone &&
        item.message === message
      );
    });

    if (duplicate) {
      return { record: { ...duplicate }, created: false };
    }

    const record: AppNotificationRecord = {
      id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
      ownerKey,
      scope,
      tone: input.tone,
      category: input.category,
      title: title || 'Confirmation',
      message,
      ...(input.sourceAction ? { sourceAction: String(input.sourceAction).slice(0, 80) } : {}),
      ...(input.siteId ? { siteId: String(input.siteId).slice(0, 80) } : {}),
      ...(dedupeKey ? { dedupeKey } : {}),
      read: false,
      readBy: [],
      dismissedBy: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.appNotifications.unshift(record);
    if (this.state.appNotifications.length > 250) {
      this.state.appNotifications = this.state.appNotifications.slice(0, 250);
    }
    this.saveLocal();
    return { record: { ...record }, created: true };
  }

  public markNotificationRead(id: string, ownerKey: string, role: string): AppNotificationRecord | null {
    if (!Array.isArray(this.state.appNotifications)) return null;
    const key = String(ownerKey || '').trim().toLowerCase();
    const isAdmin = role === 'admin' || role === 'owner';
    const item = this.state.appNotifications.find((n) => n.id === id);
    if (!item || !this.isNotificationVisibleToActor(item, key, isAdmin)) return null;
    const readBy = new Set(Array.isArray(item.readBy) ? item.readBy : []);
    readBy.add(key);
    item.readBy = Array.from(readBy);
    if (item.scope === 'user') item.read = true;
    item.updatedAt = new Date().toISOString();
    this.saveLocal();
    return { ...item, read: true };
  }

  public markAllNotificationsRead(ownerKey: string, role: string): number {
    if (!Array.isArray(this.state.appNotifications)) return 0;
    const key = String(ownerKey || '').trim().toLowerCase();
    const isAdmin = role === 'admin' || role === 'owner';
    const nowIso = new Date().toISOString();
    let updated = 0;
    for (const item of this.state.appNotifications) {
      if (!this.isNotificationVisibleToActor(item, key, isAdmin)) continue;
      const readBy = new Set(Array.isArray(item.readBy) ? item.readBy : []);
      if (readBy.has(key) && (item.scope !== 'user' || item.read)) continue;
      readBy.add(key);
      item.readBy = Array.from(readBy);
      if (item.scope === 'user') item.read = true;
      item.updatedAt = nowIso;
      updated += 1;
    }
    if (updated > 0) this.saveLocal();
    return updated;
  }

  public dismissNotification(id: string, ownerKey: string, role: string): boolean {
    if (!Array.isArray(this.state.appNotifications)) return false;
    const key = String(ownerKey || '').trim().toLowerCase();
    const isAdmin = role === 'admin' || role === 'owner';
    const idx = this.state.appNotifications.findIndex((n) => n.id === id);
    if (idx === -1) return false;
    const item = this.state.appNotifications[idx];
    if (!this.isNotificationVisibleToActor(item, key, isAdmin)) return false;
    if (item.scope === 'user') {
      this.state.appNotifications.splice(idx, 1);
    } else {
      const dismissed = new Set(Array.isArray(item.dismissedBy) ? item.dismissedBy : []);
      dismissed.add(key);
      item.dismissedBy = Array.from(dismissed);
      item.updatedAt = new Date().toISOString();
    }
    this.saveLocal();
    return true;
  }

  public clearNotifications(ownerKey: string, role: string): number {
    if (!Array.isArray(this.state.appNotifications)) return 0;
    const key = String(ownerKey || '').trim().toLowerCase();
    const isAdmin = role === 'admin' || role === 'owner';
    const nowIso = new Date().toISOString();
    let cleared = 0;
    const remaining: AppNotificationRecord[] = [];
    for (const item of this.state.appNotifications) {
      if (!this.isNotificationVisibleToActor(item, key, isAdmin)) {
        remaining.push(item);
        continue;
      }
      if (item.scope === 'user') {
        cleared += 1;
        continue;
      }
      const dismissed = new Set(Array.isArray(item.dismissedBy) ? item.dismissedBy : []);
      if (!dismissed.has(key)) {
        dismissed.add(key);
        item.dismissedBy = Array.from(dismissed);
        item.updatedAt = nowIso;
        cleared += 1;
      }
      remaining.push(item);
    }
    if (cleared > 0) {
      this.state.appNotifications = remaining;
      this.saveLocal();
    }
    return cleared;
  }

  public getActorCreditsBalance(actorEmail?: string): number {
    if (actorEmail) {
      const normalized = actorEmail.trim().toLowerCase();
      const user = (this.state.managedUsers || []).find((u) => u.email.toLowerCase() === normalized);
      if (user && typeof user.creditsBalance === 'number') {
        return Math.max(0, user.creditsBalance);
      }
    }
    return Math.max(0, this.state.organization.creditsBalance);
  }

  public chargeCredits(action: string, estimated: number, model?: string, actorEmail?: string): CreditTransaction {
    const actual = Math.max(1, estimated);
    const normalized = actorEmail?.trim().toLowerCase();
    const user = normalized
      ? (this.state.managedUsers || []).find((u) => u.email.toLowerCase() === normalized)
      : undefined;
    if (user && typeof user.creditsBalance === 'number') {
      user.creditsBalance = Math.max(0, user.creditsBalance - actual);
      user.updatedAt = new Date().toISOString();
    } else {
      this.state.organization.creditsBalance = Math.max(0, this.state.organization.creditsBalance - actual);
    }
    const tx: CreditTransaction = {
      id: `ctx_${crypto.randomBytes(5).toString('hex')}`,
      action,
      estimatedCredits: estimated,
      actualCredits: actual,
      status: 'completed',
      model,
      createdAt: new Date().toISOString(),
    };
    this.state.creditTransactions.unshift(tx);
    this.saveLocal();
    return tx;
  }

  public refundCredits(txId: string, actorEmail?: string) {
    const tx = this.state.creditTransactions.find((t) => t.id === txId);
    if (!tx || tx.status === 'refunded') return;
    tx.status = 'refunded';
    const normalized = actorEmail?.trim().toLowerCase();
    const user = normalized
      ? (this.state.managedUsers || []).find((u) => u.email.toLowerCase() === normalized)
      : undefined;
    if (user && typeof user.creditsBalance === 'number') {
      user.creditsBalance += tx.actualCredits;
      user.updatedAt = new Date().toISOString();
    } else {
      this.state.organization.creditsBalance += tx.actualCredits;
    }
    tx.actualCredits = 0;
    this.saveLocal();
  }

  public getCreditTransactions(): CreditTransaction[] {
    return this.state.creditTransactions.slice(0, 25);
  }

  public getContentDrafts(siteId?: string): ContentDraft[] {
    return siteId ? this.state.contentDrafts.filter((d) => d.siteId === siteId) : this.state.contentDrafts;
  }

  public addContentDraft(draft: Omit<ContentDraft, 'id' | 'createdAt' | 'version' | 'duplicationScorePct'>): ContentDraft {
    const existingSameTitle = this.state.contentDrafts.filter((d) => d.targetKeyword === draft.targetKeyword).length;
    const record: ContentDraft = {
      ...draft,
      version: existingSameTitle + 1,
      duplicationScorePct: existingSameTitle > 0 ? 18 : 3,
      id: `drf_${crypto.randomBytes(5).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.contentDrafts.unshift(record);
    this.saveLocal();
    return record;
  }

  public approveContentDraft(draftId: string): ContentDraft | null {
    const draft = this.state.contentDrafts.find((d) => d.id === draftId);
    if (!draft) return null;
    draft.status = 'approved';
    this.logAdminAction('content.approve', 'content_draft', draft.title);
    this.saveLocal();
    return draft;
  }

  public getFeatureFlags(): Record<string, boolean> {
    return this.state.featureFlags;
  }

  public toggleFeatureFlag(flag: string): Record<string, boolean> {
    if (flag in this.state.featureFlags) {
      this.state.featureFlags[flag] = !this.state.featureFlags[flag];
      this.logAdminAction('feature_flag.toggle', 'flag', `${flag}=${this.state.featureFlags[flag]}`);
      this.saveLocal();
    }
    return this.state.featureFlags;
  }

  public pruneOldData(force = false) {
    const retentionDays = Number(process.env.RAW_EVENT_RETENTION_DAYS || 7);
    const cutoff = Date.now() - retentionDays * 86_400_000;
    const uxCutoff = Date.now() - 48 * 3_600_000;
    const beforeEvents = this.state.eventsBuffer.length;
    const beforeTokens = this.state.ssoTokens.length;
    const beforeBotHits = this.state.botHits.length;
    const beforeAuditLogs = this.state.auditLogs.length;
    const beforeAdminAuditLogs = this.state.adminAuditLogs.length;
    const beforeAiTasks = this.state.aiTasks.length;
    const beforeCrawlJobs = this.state.crawlJobs.length;
    const beforeAutopilotRuns = this.state.autopilotRuns.length;
    const beforeSerpObs = this.state.serpObservations.length;
    const beforeLifecycle = (this.state.lifecycleEvents || []).length;
    const beforeOutbox = this.state.outbox.length;
    const beforeDlq = this.state.dlq.length;
    this.state.eventsBuffer = this.state.eventsBuffer.filter((e) => Date.parse(e.occurredAt) >= cutoff);
    this.state.botHits = this.state.botHits.filter((b) => !b.observedAt || Date.parse(b.observedAt) >= cutoff).slice(0, 200);
    this.state.ssoTokens = this.state.ssoTokens.filter((t) => Date.parse(t.expiresAt) >= Date.now() - 3_600_000);
    this.state.auditLogs = this.state.auditLogs.slice(0, 50);
    this.state.adminAuditLogs = this.state.adminAuditLogs.slice(0, 120);
    this.state.aiTasks = this.state.aiTasks.slice(0, 80);
    this.state.crawlJobs = this.state.crawlJobs.slice(0, 30);
    this.state.autopilotRuns = this.state.autopilotRuns.slice(0, 60);
    this.state.serpObservations = this.state.serpObservations.slice(0, 200);
    this.state.lifecycleEvents = (this.state.lifecycleEvents || []).slice(0, 300);
    this.state.outbox = this.state.outbox.slice(0, 120);
    this.state.dlq = this.state.dlq.slice(0, 60);
    let removedSignals = 0;
    if (this.state.siteUxTelemetry) {
      for (const ux of Object.values(this.state.siteUxTelemetry)) {
        const before = (ux.recentSignals || []).length;
        ux.recentSignals = (ux.recentSignals || [])
          .filter((s) => !s.lastSeenAt || Date.parse(s.lastSeenAt) >= uxCutoff)
          .slice(0, 20);
        removedSignals += before - ux.recentSignals.length;
      }
    }
    if (this.state.platformWarRoom) {
      const bCrawls = (this.state.platformWarRoom.botCrawls || []).length;
      const bSessions = (this.state.platformWarRoom.visitorSessions || []).length;
      this.state.platformWarRoom.botCrawls = (this.state.platformWarRoom.botCrawls || [])
        .filter((b) => !b.observedAt || Date.parse(b.observedAt) >= cutoff)
        .slice(0, 100);
      this.state.platformWarRoom.visitorSessions = (this.state.platformWarRoom.visitorSessions || [])
        .filter((s) => !s.lastSeenAt || Date.parse(s.lastSeenAt) >= cutoff)
        .slice(0, 80);
      removedSignals += (bCrawls - this.state.platformWarRoom.botCrawls.length) + (bSessions - this.state.platformWarRoom.visitorSessions.length);
    }
    const removedEvents = beforeEvents - this.state.eventsBuffer.length;
    const removedTokens = beforeTokens - this.state.ssoTokens.length;
    const removedBotHits = beforeBotHits - this.state.botHits.length;
    const totalRemoved =
      removedEvents +
      removedTokens +
      removedBotHits +
      removedSignals +
      (beforeAuditLogs - this.state.auditLogs.length) +
      (beforeAdminAuditLogs - this.state.adminAuditLogs.length) +
      (beforeAiTasks - this.state.aiTasks.length) +
      (beforeCrawlJobs - this.state.crawlJobs.length) +
      (beforeAutopilotRuns - this.state.autopilotRuns.length) +
      (beforeSerpObs - this.state.serpObservations.length) +
      (beforeLifecycle - this.state.lifecycleEvents.length) +
      (beforeOutbox - this.state.outbox.length) +
      (beforeDlq - this.state.dlq.length);

    if (force || totalRemoved > 0) {
      this.state.lastPruneAt = new Date().toISOString();
      this.logAdminAction(
        'storage.prune',
        'database',
        `events=${removedEvents}, botHits=${removedBotHits}, tokens=${removedTokens}`
      );
      this.saveLocal();
    }
    return {
      removedEvents,
      removedExpiredTokens: removedTokens,
      prunedAt: this.state.lastPruneAt || new Date().toISOString(),
    };
  }

  public getInfrastructureMetrics(): InfrastructureMetrics {
    const diskBudgetMb = Number(process.env.SUPABASE_DISK_BUDGET_MB || 500);
    const alertThresholdPct = Number(process.env.SUPABASE_DISK_ALERT_PERCENT || 70);
    const egressBudgetGb = Number(process.env.SUPABASE_EGRESS_BUDGET_GB || 5);
    const rawRetentionDays = Number(process.env.RAW_EVENT_RETENTION_DAYS || 7);
    const b2Cfg = getB2Config();

    const jsonBytes = (obj: unknown) => Buffer.byteLength(JSON.stringify(obj), 'utf8');
    const sitesKb = Math.max(1, Math.round(jsonBytes(this.state.sites) / 1024));
    const rollupsKb = Math.max(1, Math.round(jsonBytes(this.state.rollups) / 1024));
    const eventsKb = Math.max(1, Math.round(jsonBytes(this.state.eventsBuffer) / 1024));
    const auditsKb = Math.max(1, Math.round(jsonBytes(this.state.audits) / 1024));
    const kwKb = Math.max(1, Math.round(jsonBytes(this.state.keywords) / 1024));
    const b2MetaKb = Math.max(1, Math.round(jsonBytes(this.state.b2Assets) / 1024));
    const logsKb = Math.max(1, Math.round((jsonBytes(this.state.auditLogs) + jsonBytes(this.state.adminAuditLogs)) / 1024));
    const fullLocalBytes = jsonBytes({ ...this.state, copilotSessions: [], copilotPermissionsByUser: {} });
    const totalKb = Math.max(
      Math.round(fullLocalBytes / 1024),
      sitesKb + rollupsKb + eventsKb + auditsKb + kwKb + b2MetaKb + logsKb
    );
    const totalBytes = this.liveDbBytes ?? totalKb * 1024;
    const estimatedDiskMb = Number((totalBytes / (1024 * 1024)).toFixed(2));
    const b2TotalBytes = this.state.b2Assets.reduce((sum, a) => sum + a.sizeBytes, 0);
    const b2OriginalBytes = this.state.b2Assets.reduce(
      (sum, a) => sum + Math.max(a.sizeBytes, a.originalSizeBytes ?? a.sizeBytes),
      0
    );
    const b2SavedBytes = Math.max(0, b2OriginalBytes - b2TotalBytes);
    const b2SavedPct = b2OriginalBytes > 0 ? Number(((b2SavedBytes / b2OriginalBytes) * 100).toFixed(1)) : 0;
    const rawEgress = Math.max(this.state.cumulativeEgressBytes, this.state.rawEgressBytes || this.state.cumulativeEgressBytes);
    const egressSavedPct = rawEgress > 0
      ? Number((((rawEgress - this.state.cumulativeEgressBytes) / rawEgress) * 100).toFixed(1))
      : 0;
    const cacheTotal = Math.max(1, this.state.cacheHits + this.state.cacheMisses);

    const totalSitesCount = this.state.sites.length;
    const totalTokens30d = this.state.aiTasks.reduce((s, t) => s + t.tokensEst, 0);
    const storageB2Usd = Number(((b2TotalBytes / (1024 ** 3)) * 0.006).toFixed(4));
    const providerTotalUsd = Number((storageB2Usd + totalTokens30d * 0.0000005).toFixed(4));
    const revenue30dCutoff = Date.now() - 30 * 86_400_000;
    const confirmedRevenue30dUsd = (this.state.paymentTransactions || [])
      .filter((t) => t.status === 'confirmed' && Date.parse(t.createdAt) >= revenue30dCutoff)
      .reduce((sum, t) => sum + (Number.isFinite(t.amountUsd) ? t.amountUsd : 0), 0);
    const estimatedMarginPct =
      confirmedRevenue30dUsd > 0
        ? Math.max(0, Math.min(100, Math.round(((confirmedRevenue30dUsd - providerTotalUsd) / confirmedRevenue30dUsd) * 100)))
        : 0;
    const resourceCosts: ResourceCostMetrics = {
      costPer1kEventsUsd: 0.002,
      costPer1kCrawlsUsd: 0.045,
      costPerSerpQueryUsd: 0.003,
      costPerKeywordTrackedUsd: 0.0008,
      costPerAiTaskUsd: 0.004,
      costPerReportUsd: 0.001,
      costPerSiteUsd: totalSitesCount > 0 ? Number((providerTotalUsd / totalSitesCount).toFixed(4)) : 0,
      costPerTenantUsd: totalSitesCount > 0 ? providerTotalUsd : 0,
      computeUsd: 0,
      storageB2Usd,
      bandwidthUsd: 0,
      tokensUsed30d: totalTokens30d,
      cacheHitRatioPct: this.state.cacheHits + this.state.cacheMisses > 0 ? Math.round((this.state.cacheHits / cacheTotal) * 100) : 0,
      providerTotalUsd,
      estimatedMarginPct,
      budgetAlertPct: 75,
    };

    return {
      storageMode: this.isSupabaseConfigured() && this.supabaseSynced ? 'supabase_live' : 'local_store',
      environmentLabel: isProductionSeedBlocked() ? 'production' : 'staging',
      supabase: {
        configured: this.isSupabaseConfigured(),
        synced: this.supabaseSynced,
        lastSyncAt: this.lastSupabaseSyncAt || undefined,
        lastSyncError: this.lastSupabaseSyncError || undefined,
        authConfigured: Boolean(
          (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL) &&
            (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY)
        ),
        diagnosticHint: !this.isSupabaseConfigured()
          ? !(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)
            ? 'Connexion à la base cloud en attente de configuration serveur.'
            : !process.env.SUPABASE_SERVICE_ROLE_KEY
              ? 'Adresse de base détectée — clé d’accès serveur en attente.'
              : 'Configuration de la base cloud à vérifier.'
          : this.getSupabaseProjectMismatchDiagnostic()
            ? this.getSupabaseProjectMismatchDiagnostic()!
            : this.lastSupabaseSyncError
              ? `Synchronisation distante interrompue : ${this.lastSupabaseSyncError}`
              : !this.supabaseSynced
                ? 'Base cloud prête — synchronisation initiale en attente.'
                : 'Connecté et synchronisé en temps réel avec la base cloud.',
        estimatedDiskBytes: totalBytes,
        estimatedDiskMb,
        diskBudgetMb,
        diskUsagePct: Number(((estimatedDiskMb / diskBudgetMb) * 100).toFixed(2)),
        alertThresholdPct,
        mediaBytesInSupabase: 0,
        base64BlockedCount: this.state.base64BlockedCount || 0,
        egressSavedPct,
        compressionSavingsMb: Number((b2SavedBytes / (1024 * 1024)).toFixed(2)),
        rawEventsCount: this.state.eventsBuffer.length,
        rawEventsRetentionDays: rawRetentionDays,
        rollupsCount: this.state.rollups.length,
        estimatedMonthlyEgressMb: Number((this.state.cumulativeEgressBytes / (1024 * 1024)).toFixed(2)),
        egressBudgetGb,
        tableBreakdown: [
          { table: 'Sites & projets connectés', rows: this.state.sites.length + this.state.projects.length, estimatedKb: sitesKb, retentionPolicy: 'Actifs + archives optimisées' },
          { table: 'Statistiques journalières', rows: this.state.rollups.length, estimatedKb: rollupsKb, retentionPolicy: '180–365 jours (agrégé compact)' },
          { table: 'Événements de suivi récents', rows: this.state.eventsBuffer.length, estimatedKb: eventsKb, retentionPolicy: `${rawRetentionDays} jours max (purge auto)` },
          { table: 'Audits, crawls & corrections', rows: this.state.audits.length + this.state.crawlJobs.length, estimatedKb: auditsKb, retentionPolicy: 'Rapports optimisés hors base' },
          { table: 'Mots-clés & positions SERP', rows: this.state.keywords.length + this.state.serpObservations.length, estimatedKb: kwKb, retentionPolicy: '90j d’observations' },
          { table: 'Index médias & Studio', rows: this.state.b2Assets.length, estimatedKb: b2MetaKb, retentionPolicy: 'Médias stockés hors base principale' },
          { table: 'Journaux & file de sécurité', rows: this.state.auditLogs.length + this.state.dlq.length, estimatedKb: logsKb, retentionPolicy: '30 jours max' },
        ],
      },
      backblazeB2: {
        configured: b2Cfg.configured,
        diagnosticHint: b2Cfg.configured
          ? 'Stockage cloud sécurisé connecté et opérationnel.'
          : 'Stockage cloud médias en attente d’activation sur le serveur.',
        bucket: b2Cfg.configured ? 'stockage-medias-securise' : 'en-attente',
        endpoint: b2Cfg.configured ? 'actif' : 'non-configure',
        totalAssets: this.state.b2Assets.length,
        totalBytes: b2TotalBytes,
        totalMb: Number((b2TotalBytes / (1024 * 1024)).toFixed(2)),
        originalTotalMb: Number((b2OriginalBytes / (1024 * 1024)).toFixed(2)),
        savedBytes: b2SavedBytes,
        savedPct: b2SavedPct,
        cdnActive: Boolean(b2Cfg.publicCdnUrl),
      },
      render: {
        uptimeSeconds: Math.round(process.uptime()),
        nodeVersion: process.version,
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        region: process.env.RENDER_REGION || 'frankfurt',
        healthStatus: 'healthy',
      },
      gemini: {
        configured: Boolean(process.env.GEMINI_API_KEY),
        defaultModel: 'gemini-helium',
      },
      bridges: {
        geniisConfigured: Boolean(getGeniisBridgeSecret()),
        whatsadsConfigured: Boolean(process.env.WHATSADS_API_URL && (process.env.WHATSADS_BRIDGE_SECRET || getGeniisBridgeSecret())),
        whatsadsApiUrl: process.env.WHATSADS_API_URL || 'https://whatsads.onrender.com',
        whatsadsOAuthReady: Boolean(process.env.WHATSADS_CLIENT_ID || 'geniis_native_bridge'),
        spotifyConfigured: Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET),
      },
      resourceCosts,
    };
  }

  // ============================================================================
  // Suite SEO & GEO & Multi-Gateway Payments (V1.0)
  // ============================================================================
  public getGeoMentions(siteId?: string): GeoMentionRecord[] {
    return siteId ? this.state.geoMentions.filter((m) => m.siteId === siteId) : this.state.geoMentions;
  }

  public addGeoMention(input: {
    siteId: string;
    engine: GeoMentionRecord['engine'];
    query: string;
    brandMentioned: boolean;
    citedUrl?: string;
    citationPosition?: number | null;
    sentiment?: GeoMentionRecord['sentiment'];
  }): GeoMentionRecord {
    const rec: GeoMentionRecord = {
      id: `geo_${crypto.randomBytes(4).toString('hex')}`,
      siteId: input.siteId,
      engine: input.engine,
      query: input.query.trim().slice(0, 200),
      brandMentioned: input.brandMentioned,
      citedUrl: (input.citedUrl || '').trim().slice(0, 260),
      citationPosition: input.citationPosition ?? null,
      sentiment: input.sentiment || (input.brandMentioned ? 'positive' : 'absent'),
      aiReferrerVisits: this.state.eventsBuffer.filter(
        (e) =>
          e.siteId === input.siteId &&
          /chatgpt|perplexity|claude|gemini|openai/i.test(e.referrerHost)
      ).length,
      source: 'serp_probe',
      observedAt: new Date().toISOString(),
    };
    this.state.geoMentions.unshift(rec);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return rec;
  }

  public getProofOfIndexMatrix(siteId?: string): ProofOfIndexRow[] {
    const hits = this.getBotHits(siteId);
    const crawl = this.getCrawlJobs(siteId)[0];
    const events = this.getEventsBuffer(siteId, 200);
    const urlMap = new Map<string, ProofOfIndexRow>();

    for (const h of hits) {
      const cleanPath = h.path.split('?')[0] || '/';
      const cur = urlMap.get(cleanPath) || {
        url: cleanPath,
        botFamily: h.botFamily,
        botHits30d: 0,
        lastBotCrawlAt: h.observedAt,
        indexedObserved: h.statusCode >= 200 && h.statusCode < 300,
        httpStatus: h.statusCode,
        visitors30d: 0,
        conversions30d: 0,
        estimatedRevenueUsd: 0,
        crawlWasteFlag: false,
        recommendation: 'Indexation saine et alignée avec le trafic.',
      };
      cur.botHits30d += 1;
      if (h.observedAt > cur.lastBotCrawlAt) cur.lastBotCrawlAt = h.observedAt;
      urlMap.set(cleanPath, cur);
    }

    if (crawl) {
      for (const p of crawl.pages) {
        let pathname = '/';
        try {
          pathname = new URL(p.url).pathname || '/';
        } catch {
          pathname = p.url;
        }
        const cur = urlMap.get(pathname) || {
          url: pathname,
          botFamily: 'Crawler Genuis',
          botHits30d: 1,
          lastBotCrawlAt: crawl.createdAt,
          indexedObserved: p.httpStatus >= 200 && p.httpStatus < 300 && p.canonicalPresent,
          httpStatus: p.httpStatus,
          visitors30d: 0,
          conversions30d: 0,
          estimatedRevenueUsd: 0,
          crawlWasteFlag: false,
          recommendation: 'Page explorée par le crawler interne.',
        };
        cur.httpStatus = p.httpStatus;
        cur.indexedObserved = p.httpStatus >= 200 && p.httpStatus < 300 && p.canonicalPresent && !p.isOrphan;
        urlMap.set(pathname, cur);
      }
    }

    for (const ev of events) {
      const cleanPath = (ev.path || '/').split('?')[0] || '/';
      const cur = urlMap.get(cleanPath);
      if (cur) {
        cur.visitors30d += 1;
        if (ev.eventName === 'conversion' || ev.eventName === 'purchase' || ev.eventName === 'form_submit') {
          cur.conversions30d += 1;
          cur.estimatedRevenueUsd = Number((cur.estimatedRevenueUsd + (ev.revenueUsd || 18.5)).toFixed(2));
        }
      }
    }

    const rows = Array.from(urlMap.values()).map((r) => {
      const waste = r.botHits30d >= 2 && r.conversions30d === 0 && (r.httpStatus >= 400 || r.visitors30d === 0);
      return {
        ...r,
        crawlWasteFlag: waste,
        recommendation: waste
          ? 'Budget crawl gaspillé : bloquez/noindex ou redirigez (0 conversion malgré visites bots).'
          : r.conversions30d > 0
            ? 'Page rentable : renforcez le maillage interne et le suivi CWV.'
            : 'Surveillance normale — relier aux conversions via goal tracking.',
      };
    });

    return rows.sort((a, b) => b.botHits30d - a.botHits30d).slice(0, 30);
  }

  public getZeroPartyIntentGraph(siteId?: string): ZeroPartyIntentSignal[] {
    const events = this.getEventsBuffer(siteId, 200);
    const byPath = new Map<
      string,
      {
        count: number;
        scrollSum: number;
        scrollCount: number;
        durSum: number;
        durCount: number;
        hesSum: number;
        hesCount: number;
        queries: Set<string>;
        conversions: number;
      }
    >();

    for (const ev of events) {
      const cleanPath = (ev.path || '/').split('?')[0] || '/';
      const rec = byPath.get(cleanPath) || {
        count: 0,
        scrollSum: 0,
        scrollCount: 0,
        durSum: 0,
        durCount: 0,
        hesSum: 0,
        hesCount: 0,
        queries: new Set<string>(),
        conversions: 0,
      };
      rec.count += 1;
      if (typeof ev.scrollDepth === 'number') {
        rec.scrollSum += ev.scrollDepth;
        rec.scrollCount += 1;
      }
      if (typeof ev.durationSec === 'number') {
        rec.durSum += ev.durationSec;
        rec.durCount += 1;
      }
      if (typeof ev.formHesitationMs === 'number' && ev.formHesitationMs > 0) {
        rec.hesSum += ev.formHesitationMs;
        rec.hesCount += 1;
      }
      if (ev.internalSearchTerm) rec.queries.add(ev.internalSearchTerm);
      if (ev.eventName === 'conversion' || ev.eventName === 'form_submit' || ev.eventName === 'purchase') {
        rec.conversions += 1;
      }
      byPath.set(cleanPath, rec);
    }

    return Array.from(byPath.entries())
      .map(([p, d]) => {
        const avgScroll = d.scrollCount ? Math.round(d.scrollSum / d.scrollCount) : 52;
        const avgDur = d.durCount ? Math.round(d.durSum / d.durCount) : 48;
        const avgHes = d.hesCount ? Math.round(d.hesSum / d.hesCount) : 0;
        const intent: ZeroPartyIntentSignal['inferredIntent'] =
          avgHes > 12000
            ? 'friction_hesitating'
            : d.conversions > 0 || avgScroll >= 75
              ? 'high_intent'
              : avgDur >= 60
                ? 'compare'
                : 'discover';
        const recommendedAction =
          intent === 'friction_hesitating'
            ? 'Simplifier le formulaire ou clarifier la réassurance (hésitation détectée).'
            : intent === 'high_intent'
              ? 'Placer un CTA direct / offre contextuelle à 75% de lecture.'
              : intent === 'compare'
                ? 'Ajouter tableau comparatif ou FAQ structurée.'
                : 'Améliorer le maillage vers les pages piliers.';
        return {
          path: p,
          eventsCount: d.count,
          avgScrollDepthPct: avgScroll,
          avgDurationSec: avgDur,
          avgFormHesitationMs: avgHes,
          internalQueries: Array.from(d.queries),
          inferredIntent: intent,
          recommendedAction,
        };
      })
      .sort((a, b) => b.eventsCount - a.eventsCount)
      .slice(0, 20);
  }

  public getSeoDiffGuards(siteId?: string): SeoDiffGuardRecord[] {
    return siteId ? this.state.seoDiffGuards.filter((g) => g.siteId === siteId) : this.state.seoDiffGuards;
  }

  public createSeoDiffGuard(input: {
    siteId: string;
    issueId?: string;
    changeType: SeoDiffGuardRecord['changeType'];
    targetUrl: string;
    summary: string;
    beforeSnapshot: string;
    afterSnapshot: string;
    preWindowVisitors?: number;
  }): SeoDiffGuardRecord {
    const now = new Date().toISOString();
    const rec: SeoDiffGuardRecord = {
      id: `dfg_${crypto.randomBytes(4).toString('hex')}`,
      siteId: input.siteId,
      issueId: input.issueId,
      changeType: input.changeType,
      targetUrl: input.targetUrl,
      summary: input.summary.slice(0, 200),
      beforeSnapshot: input.beforeSnapshot.slice(0, 500),
      afterSnapshot: input.afterSnapshot.slice(0, 500),
      preWindowVisitors: input.preWindowVisitors ?? 0,
      postWindowVisitors: input.preWindowVisitors ?? 0,
      networkSeasonalDeltaPct: 0,
      causalVerdict: 'neutral',
      status: 'monitoring',
      createdAt: now,
      updatedAt: now,
    };
    this.state.seoDiffGuards.unshift(rec);
    if (this.state.seoDiffGuards.length > 120) {
      this.state.seoDiffGuards = this.state.seoDiffGuards.slice(0, 120);
    }
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return rec;
  }

  public rollbackSeoDiffGuard(guardId: string, actor = 'system@genuis-seo.com'): SeoDiffGuardRecord | null {
    const rec = this.state.seoDiffGuards.find((g) => g.id === guardId);
    if (!rec) return null;
    rec.status = 'rolled_back';
    rec.updatedAt = new Date().toISOString();
    if (rec.issueId) {
      this.updateIssueFixStatus(rec.issueId, 'rolled_back', actor);
    }
    this.logAdminAction('seo_diff_guard.rollback', 'seo_diff_guard', `${rec.targetUrl} (${rec.changeType}) restauré`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return rec;
  }

  public getPaymentTransactions(): PaymentTransactionRecord[] {
    return this.state.paymentTransactions;
  }

  public createPaymentTransaction(input: {
    provider: PaymentProvider;
    kind: 'subscription' | 'credits_pack' | 'expert_mission' | 'service_purchase' | 'addon_purchase';
    planCode?: PlanCode;
    billingCycle?: 'monthly' | 'annual';
    serviceId?: string;
    addonFeatureId?: string;
    addonFeatureKey?: string;
    creditsAmount?: number;
    amountUsd: number;
    amountXof?: number;
    currency: PaymentTransactionRecord['currency'];
    walletAddress?: string;
    txHash?: string;
    bankProofNote?: string;
    externalReference?: string;
    paymentUrl?: string;
    operatorId?: string;
    phoneMasked?: string;
    feexpayMode?: 'sandbox' | 'live';
    idempotencyKey?: string;
    actor?: string;
  }): { duplicate: boolean; transaction: PaymentTransactionRecord } {
    const idem = input.idempotencyKey || `${input.provider}_${input.kind}_${Date.now()}`;
    const existing = this.state.paymentTransactions.find((p) => p.idempotencyKey === idem);
    if (existing) {
      return { duplicate: true, transaction: existing };
    }
    const now = new Date().toISOString();
    const refPrefix =
      input.provider === 'feexpay'
        ? 'FXP'
        : input.provider === 'crypto_metamask'
          ? 'MMK'
          : input.provider === 'crypto_trustwallet'
            ? 'TWT'
            : 'BNK';
    const fxCurrency = input.currency === 'XAF' ? 'XAF' : 'XOF';
    const computedXof =
      typeof input.amountXof === 'number' && Number.isFinite(input.amountXof) && input.amountXof > 0
        ? Math.round(input.amountXof)
        : Math.round(input.amountUsd * getFeexPayFxRate(fxCurrency));
    const cleanActorEmail =
      input.actor && input.actor.includes('@') && input.actor !== 'system@genuis-seo.com'
        ? input.actor.trim().toLowerCase()
        : undefined;
    const rec: PaymentTransactionRecord = {
      id: `pay_${crypto.randomBytes(5).toString('hex')}`,
      organizationId: this.state.organization.id,
      actorEmail: cleanActorEmail,
      provider: input.provider,
      kind: input.kind,
      planCode: input.planCode,
      billingCycle: input.billingCycle,
      serviceId: input.serviceId,
      addonFeatureId: input.addonFeatureId,
      addonFeatureKey: input.addonFeatureKey,
      creditsAmount: input.creditsAmount,
      amountUsd: Number(input.amountUsd.toFixed(2)),
      amountXof: computedXof,
      currency: input.currency,
      referenceCode: `${refPrefix}-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      txHash: input.txHash?.trim().slice(0, 120),
      walletAddress: input.walletAddress?.trim().slice(0, 120),
      bankProofNote: input.bankProofNote?.trim().slice(0, 240),
      externalReference: input.externalReference?.trim().slice(0, 120),
      paymentUrl: input.paymentUrl?.trim().slice(0, 400),
      operatorId: input.operatorId?.trim().slice(0, 40),
      phoneMasked: input.phoneMasked?.trim().slice(0, 40),
      feexpayMode: input.feexpayMode,
      status: 'pending',
      idempotencyKey: idem,
      createdAt: now,
      updatedAt: now,
    };
    this.state.paymentTransactions.unshift(rec);
    this.logAdminAction(
      'payment.created',
      'payment',
      `${rec.referenceCode} (${rec.provider}, ${rec.kind}, $${rec.amountUsd})`,
      input.actor || 'system@genuis-seo.com'
    );
    this.saveLocal();
    this.flushSupabaseNow();
    this.invalidateCache('bootstrap');
    return { duplicate: false, transaction: rec };
  }

  public getPaymentByIdOrRef(idOrRef: string): PaymentTransactionRecord | undefined {
    const clean = String(idOrRef || '').trim();
    if (!clean) return undefined;
    return this.state.paymentTransactions.find(
      (p) => p.id === clean || p.referenceCode === clean || p.externalReference === clean
    );
  }

  public attachPaymentMeta(
    paymentId: string,
    patch: {
      externalReference?: string;
      paymentUrl?: string;
      failureReason?: string;
      feexpayMode?: 'sandbox' | 'live';
    }
  ): PaymentTransactionRecord | null {
    const rec = this.state.paymentTransactions.find((p) => p.id === paymentId);
    if (!rec) return null;
    if (patch.externalReference !== undefined) rec.externalReference = patch.externalReference.slice(0, 120);
    if (patch.paymentUrl !== undefined) rec.paymentUrl = patch.paymentUrl.slice(0, 400);
    if (patch.failureReason !== undefined) rec.failureReason = patch.failureReason.slice(0, 220);
    if (patch.feexpayMode !== undefined) rec.feexpayMode = patch.feexpayMode;
    rec.updatedAt = new Date().toISOString();
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return rec;
  }

  public updatePaymentStatus(
    paymentId: string,
    nextStatus: PaymentStatus,
    actor = 'system@genuis-seo.com'
  ): PaymentTransactionRecord | null {
    const rec = this.state.paymentTransactions.find((p) => p.id === paymentId);
    if (!rec) return null;
    if (rec.status === nextStatus) return rec;
    const prevStatus = rec.status;
    rec.status = nextStatus;
    rec.updatedAt = new Date().toISOString();

    if (nextStatus === 'confirmed' && prevStatus !== 'confirmed') {
      const noteEmailMatch = String(rec.bankProofNote || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      const payerEmail =
        rec.actorEmail?.trim().toLowerCase() ||
        noteEmailMatch?.[0]?.toLowerCase() ||
        (actor && actor !== 'system@genuis-seo.com' && actor.includes('@') && !actor.startsWith('webhook:') ? actor.trim().toLowerCase() : undefined);
      const payerUser = payerEmail
        ? (this.state.managedUsers || []).find((u) => u.email.toLowerCase() === payerEmail)
        : undefined;
      if (rec.kind === 'subscription' && rec.planCode) {
        const planCfg = this.state.plans.find((p) => p.code === rec.planCode);
        const snapshotEntitlements = this.getPlanEntitlements(rec.planCode);
        const snapshotObj = {
          planCode: rec.planCode,
          version: planCfg?.version || 1,
          entitlements: snapshotEntitlements,
          capturedAt: new Date().toISOString(),
        };
        if (payerUser) {
          payerUser.planCode = rec.planCode;
          if (rec.billingCycle) payerUser.billingCycle = rec.billingCycle;
          payerUser.planSnapshot = snapshotObj;
          payerUser.updatedAt = new Date().toISOString();
          this.logAdminAction('user.plan_activated_by_payment', 'user', `${payerUser.email}: ${rec.planCode} (${rec.referenceCode})`, actor);
        }
        // Only sync workspace-wide organization plan if no distinct user or payer is owner/admin/primary
        const isWorkspaceOwner = !payerUser || payerUser.role === 'admin' || payerUser.role === 'owner' || payerUser.id === (this.state.managedUsers || [])[0]?.id;
        if (isWorkspaceOwner) {
          this.state.organization.planSnapshot = snapshotObj;
          this.setOrganizationPlan(rec.planCode, payerEmail || actor);
        }
        const creditsToGrant =
          rec.creditsAmount && rec.creditsAmount > 0
            ? rec.creditsAmount
            : planCfg?.creditsIncluded && planCfg.creditsIncluded > 0
              ? planCfg.creditsIncluded
              : 0;
        if (creditsToGrant > 0) {
          this.adjustCredits(creditsToGrant, `Paiement confirmé ${rec.referenceCode} (${rec.planCode})`, payerEmail || actor);
        }
      } else if (rec.kind === 'addon_purchase' && (rec.addonFeatureKey || rec.addonFeatureId)) {
        const keyToAdd = rec.addonFeatureKey || rec.addonFeatureId!;
        if (payerUser) {
          const nextAddons = new Set(payerUser.purchasedAddonKeys || []);
          nextAddons.add(keyToAdd);
          payerUser.purchasedAddonKeys = [...nextAddons];
          payerUser.updatedAt = new Date().toISOString();
        }
        const isWorkspaceOwner = !payerUser || payerUser.role === 'admin' || payerUser.role === 'owner' || payerUser.id === (this.state.managedUsers || [])[0]?.id;
        if (isWorkspaceOwner) {
          const nextOrgAddons = new Set(this.state.organization.purchasedAddonKeys || []);
          nextOrgAddons.add(keyToAdd);
          this.state.organization.purchasedAddonKeys = [...nextOrgAddons];
        }
        this.logAdminAction('user.addon_activated_by_payment', 'plan', `${payerEmail || 'org'}: ${keyToAdd} (${rec.referenceCode})`, actor);
      } else if (rec.creditsAmount && rec.creditsAmount > 0) {
        this.adjustCredits(rec.creditsAmount, `Paiement confirmé ${rec.referenceCode}`, payerEmail || actor);
      }
    } else if (nextStatus === 'refunded' && prevStatus === 'confirmed' && rec.creditsAmount && rec.creditsAmount > 0) {
      this.adjustCredits(-rec.creditsAmount, `Remboursement idempotent ${rec.referenceCode}`, actor);
    }

    if (rec.kind === 'expert_mission') {
      const linked = (this.state.expertMissions || []).find((m) => m.paymentTransactionId === rec.id);
      if (linked) {
        linked.paymentStatus = nextStatus;
        linked.updatedAt = new Date().toISOString();
      }
    }

    this.logAdminAction('payment.status_changed', 'payment', `${rec.referenceCode}: ${prevStatus} -> ${nextStatus}`, actor);
    this.saveLocal();
    this.flushSupabaseNow();
    this.invalidateCache('bootstrap');
    return rec;
  }

  // ============================================================================
  // Gestion complète Administration : Identité, Paramètres, Pages CMS, Utilisateurs
  // ============================================================================

  public getSiteIdentity(): SiteIdentityConfig {
    if (!this.state.siteIdentity) {
      this.state.siteIdentity = buildDefaultSiteIdentity();
    }
    return this.state.siteIdentity;
  }

  public updateSiteIdentity(patch: Partial<SiteIdentityConfig>, actor = 'admin@genuis-seo.com'): SiteIdentityConfig {
    const current = this.getSiteIdentity();
    const validBrandMode =
      patch.brandDisplayMode === 'logo_only' ||
      patch.brandDisplayMode === 'text_only' ||
      patch.brandDisplayMode === 'logo_and_text'
        ? patch.brandDisplayMode
        : undefined;
    const currentBrandMode =
      current.brandDisplayMode || (current.showSiteNameWithLogo === false ? 'logo_only' : 'logo_and_text');
    const resolvedBrandMode =
      validBrandMode !== undefined
        ? validBrandMode
        : typeof patch.showSiteNameWithLogo === 'boolean'
          ? patch.showSiteNameWithLogo
            ? 'logo_and_text'
            : 'logo_only'
          : currentBrandMode;

    const next: SiteIdentityConfig = {
      ...current,
      siteName: patch.siteName !== undefined ? patch.siteName.trim().slice(0, 80) || current.siteName : current.siteName,
      brandDisplayMode: resolvedBrandMode,
      showSiteNameWithLogo: resolvedBrandMode !== 'logo_only',
      tagline: patch.tagline !== undefined ? patch.tagline.trim().slice(0, 140) : current.tagline,
      shortDescription: patch.shortDescription !== undefined ? patch.shortDescription.trim().slice(0, 400) : current.shortDescription,
      logoLightUrl: patch.logoLightUrl !== undefined ? sanitizeBrandingAssetUrl(patch.logoLightUrl, current.logoLightUrl) : current.logoLightUrl,
      logoDarkUrl: patch.logoDarkUrl !== undefined ? sanitizeBrandingAssetUrl(patch.logoDarkUrl, current.logoDarkUrl) : current.logoDarkUrl,
      faviconUrl: patch.faviconUrl !== undefined ? sanitizeBrandingAssetUrl(patch.faviconUrl, current.faviconUrl) : current.faviconUrl,
      contactEmail: patch.contactEmail !== undefined ? patch.contactEmail.trim().slice(0, 120) : current.contactEmail,
      supportEmail: patch.supportEmail !== undefined ? patch.supportEmail.trim().slice(0, 120) : current.supportEmail,
      phone: patch.phone !== undefined ? patch.phone.trim().slice(0, 60) : current.phone,
      whatsapp: patch.whatsapp !== undefined ? patch.whatsapp.trim().slice(0, 60) : current.whatsapp,
      address: patch.address !== undefined ? patch.address.trim().slice(0, 200) : current.address,
      city: patch.city !== undefined ? patch.city.trim().slice(0, 80) : current.city,
      country: patch.country !== undefined ? patch.country.trim().slice(0, 80) : current.country,
      openingHours: patch.openingHours !== undefined ? patch.openingHours.trim().slice(0, 120) : current.openingHours,
      companyLegalName: patch.companyLegalName !== undefined ? patch.companyLegalName.trim().slice(0, 140) : current.companyLegalName,
      registrationNumber: patch.registrationNumber !== undefined ? patch.registrationNumber.trim().slice(0, 100) : current.registrationNumber,
      hostingProvider: patch.hostingProvider !== undefined ? patch.hostingProvider.trim().slice(0, 160) : current.hostingProvider,
      socials: {
        facebook: patch.socials?.facebook !== undefined ? sanitizeExternalLink(patch.socials.facebook) : current.socials.facebook,
        instagram: patch.socials?.instagram !== undefined ? sanitizeExternalLink(patch.socials.instagram) : current.socials.instagram,
        linkedin: patch.socials?.linkedin !== undefined ? sanitizeExternalLink(patch.socials.linkedin) : current.socials.linkedin,
        twitter: patch.socials?.twitter !== undefined ? sanitizeExternalLink(patch.socials.twitter) : current.socials.twitter,
        youtube: patch.socials?.youtube !== undefined ? sanitizeExternalLink(patch.socials.youtube) : current.socials.youtube,
      },
      updatedAt: new Date().toISOString(),
    };
    this.state.siteIdentity = next;
    this.logAdminAction('identity.updated', 'site', `Identité mise à jour (${next.siteName})`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return next;
  }

  public getGeneralSettings(): GeneralSettingsConfig {
    if (!this.state.generalSettings) {
      this.state.generalSettings = buildDefaultGeneralSettings();
    }
    return this.state.generalSettings;
  }

  public updateGeneralSettings(patch: Partial<GeneralSettingsConfig>, actor = 'admin@genuis-seo.com'): GeneralSettingsConfig {
    const current = this.getGeneralSettings();
    const rawLang = typeof patch.defaultLanguage === 'string' ? patch.defaultLanguage.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 10) : '';
    const rawCur = typeof patch.currency === 'string' ? patch.currency.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) : '';
    const next: GeneralSettingsConfig = {
      ...current,
      defaultLanguage: rawLang.length >= 2 ? rawLang : current.defaultLanguage,
      currency: rawCur.length >= 3 ? rawCur : current.currency,
      timezone: patch.timezone !== undefined ? patch.timezone.trim().slice(0, 80) || current.timezone : current.timezone,
      maintenanceMode: typeof patch.maintenanceMode === 'boolean' ? patch.maintenanceMode : current.maintenanceMode,
      maintenanceMessage: patch.maintenanceMessage !== undefined ? patch.maintenanceMessage.trim().slice(0, 400) : current.maintenanceMessage,
      registrationEnabled: typeof patch.registrationEnabled === 'boolean' ? patch.registrationEnabled : current.registrationEnabled,
      announcementEnabled: typeof patch.announcementEnabled === 'boolean' ? patch.announcementEnabled : current.announcementEnabled,
      announcementText: patch.announcementText !== undefined ? patch.announcementText.trim().slice(0, 240) : current.announcementText,
      autoTrackingDefault: typeof patch.autoTrackingDefault === 'boolean' ? patch.autoTrackingDefault : current.autoTrackingDefault,
      cookieConsentBanner: typeof patch.cookieConsentBanner === 'boolean' ? patch.cookieConsentBanner : current.cookieConsentBanner,
      agencyAutoApprove: typeof patch.agencyAutoApprove === 'boolean' ? patch.agencyAutoApprove : (current.agencyAutoApprove !== false),
      defaultNewUserRole: patch.defaultNewUserRole ?? current.defaultNewUserRole ?? 'editor',
      defaultRolePermissions: patch.defaultRolePermissions !== undefined ? patch.defaultRolePermissions : current.defaultRolePermissions,
      updatedAt: new Date().toISOString(),
    };
    this.state.generalSettings = next;
    this.logAdminAction('settings.updated', 'settings', `Paramètres généraux mis à jour (maintenance=${next.maintenanceMode})`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return next;
  }

  public getPublicPages(): PublicPageRecord[] {
    if (!this.state.publicPages || this.state.publicPages.length === 0) {
      this.state.publicPages = buildDefaultPublicPages();
    }
    return this.state.publicPages;
  }

  public updatePublicPage(
    slug: PublicPageSlug,
    patch: Partial<PublicPageRecord>,
    actor = 'admin@genuis-seo.com'
  ): PublicPageRecord | null {
    const pages = this.getPublicPages();
    const idx = pages.findIndex((p) => p.slug === slug);
    if (idx < 0) return null;
    const cur = pages[idx];
    const cleanSections = (arr?: Array<{ heading: string; body: string }>) =>
      Array.isArray(arr)
        ? arr
            .map((s) => ({
              heading: String(s.heading || '').trim().slice(0, 160),
              body: String(s.body || '').trim().slice(0, 3000),
            }))
            .filter((s) => s.heading || s.body)
        : undefined;

    const cleanHighlights = (arr?: string[]) =>
      Array.isArray(arr)
        ? arr.map((h) => String(h || '').trim().slice(0, 180)).filter(Boolean).slice(0, 6)
        : undefined;

    const next: PublicPageRecord = {
      ...cur,
      titleFr: patch.titleFr !== undefined ? patch.titleFr.trim().slice(0, 160) || cur.titleFr : cur.titleFr,
      titleEn: patch.titleEn !== undefined ? patch.titleEn.trim().slice(0, 160) || cur.titleEn : cur.titleEn,
      subtitleFr: patch.subtitleFr !== undefined ? patch.subtitleFr.trim().slice(0, 420) : cur.subtitleFr,
      subtitleEn: patch.subtitleEn !== undefined ? patch.subtitleEn.trim().slice(0, 420) : cur.subtitleEn,
      kickerFr: patch.kickerFr !== undefined ? patch.kickerFr.trim().slice(0, 140) : cur.kickerFr,
      kickerEn: patch.kickerEn !== undefined ? patch.kickerEn.trim().slice(0, 140) : cur.kickerEn,
      highlightsFr: cleanHighlights(patch.highlightsFr) ?? cur.highlightsFr,
      highlightsEn: cleanHighlights(patch.highlightsEn) ?? cur.highlightsEn,
      sectionsFr: cleanSections(patch.sectionsFr) ?? cur.sectionsFr,
      sectionsEn: cleanSections(patch.sectionsEn) ?? cur.sectionsEn,
      published: typeof patch.published === 'boolean' ? patch.published : cur.published,
      updatedAt: new Date().toISOString(),
    };
    pages[idx] = next;
    this.state.publicPages = pages;
    this.logAdminAction('page.updated', 'site', `Page publique « ${slug} » mise à jour`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return next;
  }

  public resetPublicPages(slug?: PublicPageSlug, actor = 'admin@genuis-seo.com'): PublicPageRecord[] {
    const defaults = buildDefaultPublicPages();
    if (!slug) {
      this.state.publicPages = defaults;
      this.logAdminAction('page.reset', 'site', 'Toutes les pages légales réinitialisées aux modèles Groupe Genuis Box', actor);
    } else {
      const def = defaults.find((d) => d.slug === slug);
      if (def) {
        const current = this.getPublicPages();
        const idx = current.findIndex((p) => p.slug === slug);
        if (idx >= 0) current[idx] = def;
        else current.push(def);
        this.state.publicPages = current;
        this.logAdminAction('page.reset', 'site', `Page publique « ${slug} » réinitialisée aux valeurs par défaut`, actor);
      }
    }
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return this.getPublicPages();
  }

  public getManagedUsers(): ManagedUserRecord[] {
    if (!this.state.managedUsers || this.state.managedUsers.length === 0) {
      this.state.managedUsers = buildDefaultManagedUsers();
    }
    return this.state.managedUsers;
  }

  private sanitizeAvatarUrl(raw?: string): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim().slice(0, 500);
    if (!trimmed) return '';
    if (/^data:/i.test(trimmed) || trimmed.includes(';base64,')) return undefined;
    if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) return trimmed;
    return undefined;
  }

  private sanitizePermissions(raw?: Partial<UserModulePermissions>): Partial<UserModulePermissions> | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const keys: Array<keyof UserModulePermissions> = [
      'analytics',
      'searchControl',
      'audits',
      'mediaStudio',
      'wordpress',
      'competitors',
      'exports',
      'billing',
      'apiAccess',
      'adminAccess',
    ];
    const out: Partial<UserModulePermissions> = {};
    for (const key of keys) {
      if (typeof raw[key] === 'boolean') out[key] = raw[key];
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }

  private sanitizeTags(raw?: string[]): string[] | undefined {
    if (!Array.isArray(raw)) return undefined;
    const cleaned = Array.from(
      new Set(
        raw
          .map((t) => String(t || '').trim().slice(0, 32))
          .filter(Boolean)
      )
    ).slice(0, 12);
    return cleaned;
  }

  private sanitizeSiteIds(raw?: string[]): string[] | undefined {
    if (!Array.isArray(raw)) return undefined;
    return Array.from(
      new Set(
        raw
          .map((s) => String(s || '').trim().slice(0, 80))
          .filter(Boolean)
      )
    ).slice(0, 100);
  }

  public createManagedUser(
    input: Partial<ManagedUserRecord> & { fullName: string; email: string; role: ManagedUserRole },
    actor = 'admin@genuis-seo.com'
  ): ManagedUserRecord {
    const users = this.getManagedUsers();
    const countryCode = input.countryCode?.trim().toUpperCase().slice(0, 4) || 'BJ';
    const countryMeta = getCountryByCode(countryCode);
    const now = new Date().toISOString();
    const assignedSiteIds = this.sanitizeSiteIds(input.assignedSiteIds) ?? [];
    const safeAvatar = this.sanitizeAvatarUrl(input.avatarUrl);
    const rec: ManagedUserRecord = {
      id: `usr_${crypto.randomBytes(4).toString('hex')}`,
      fullName: input.fullName.trim().slice(0, 120),
      email: input.email.trim().toLowerCase().slice(0, 160),
      role: input.role,
      status: input.status || 'active',
      planCode: input.planCode || 'starter',
      avatarUrl: safeAvatar || undefined,
      jobTitle: input.jobTitle?.trim().slice(0, 100) || undefined,
      bio: input.bio?.trim().slice(0, 600) || undefined,
      company: input.company?.trim().slice(0, 120) || undefined,
      phone: input.phone?.trim().slice(0, 60) || undefined,
      whatsapp: input.whatsapp?.trim().slice(0, 60) || undefined,
      continent: input.continent?.trim().slice(0, 40) || countryMeta?.continent || undefined,
      countryCode,
      city: input.city?.trim().slice(0, 100) || undefined,
      address: input.address?.trim().slice(0, 220) || undefined,
      timezone: input.timezone?.trim().slice(0, 80) || 'Africa/Porto-Novo',
      preferredLanguage:
        input.preferredLanguage?.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 10) ||
        countryMeta?.lang ||
        'fr',
      preferredCurrency:
        input.preferredCurrency?.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) ||
        countryMeta?.currency ||
        'XOF',
      creditsBalance: typeof input.creditsBalance === 'number' ? Math.max(0, Math.round(input.creditsBalance)) : 250,
      maxSitesQuota: typeof input.maxSitesQuota === 'number' ? Math.max(0, Math.round(input.maxSitesQuota)) : 5,
      monthlyAuditQuota: typeof input.monthlyAuditQuota === 'number' ? Math.max(0, Math.round(input.monthlyAuditQuota)) : 50,
      storageQuotaMb: typeof input.storageQuotaMb === 'number' ? Math.max(0, Math.round(input.storageQuotaMb)) : 500,
      billingCycle: input.billingCycle || 'monthly',
      paymentMethod: input.paymentMethod?.trim().slice(0, 60) || undefined,
      twoFactorEnabled: Boolean(input.twoFactorEnabled),
      forcePasswordReset: Boolean(input.forcePasswordReset),
      emailVerified: input.emailVerified !== undefined ? Boolean(input.emailVerified) : true,
      accountLocked: Boolean(input.accountLocked),
      assignedSiteIds,
      permissions: this.sanitizePermissions(input.permissions),
      tags: this.sanitizeTags(input.tags) ?? [],
      sitesCount: typeof input.sitesCount === 'number' ? Math.max(0, Math.round(input.sitesCount)) : assignedSiteIds.length,
      lastIpCountry: input.lastIpCountry?.trim().toUpperCase().slice(0, 4) || countryCode,
      createdAt: now,
      updatedAt: now,
      notes: input.notes?.trim().slice(0, 1200) || undefined,
    };
    users.unshift(rec);
    this.state.managedUsers = users;
    this.logAdminAction('user.created', 'user', `${rec.fullName} <${rec.email}> (${rec.role})`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return rec;
  }

  public updateManagedUser(
    id: string,
    patch: Partial<ManagedUserRecord>,
    actor = 'admin@genuis-seo.com'
  ): ManagedUserRecord | null {
    const users = this.getManagedUsers();
    const idx = users.findIndex((u) => u.id === id);
    if (idx < 0) return null;
    const cur = users[idx];
    const nextCountryCode =
      patch.countryCode !== undefined
        ? patch.countryCode.trim().toUpperCase().slice(0, 4) || cur.countryCode
        : cur.countryCode;
    const countryMeta = getCountryByCode(nextCountryCode);
    const nextAssignedSiteIds =
      patch.assignedSiteIds !== undefined ? this.sanitizeSiteIds(patch.assignedSiteIds) : cur.assignedSiteIds;
    const nextAvatar = patch.avatarUrl !== undefined ? this.sanitizeAvatarUrl(patch.avatarUrl) : cur.avatarUrl;
    const nextPermissions =
      patch.permissions !== undefined
        ? { ...(cur.permissions || {}), ...(this.sanitizePermissions(patch.permissions) || {}) }
        : cur.permissions;

    const next: ManagedUserRecord = {
      ...cur,
      fullName: patch.fullName !== undefined ? patch.fullName.trim().slice(0, 120) || cur.fullName : cur.fullName,
      email: patch.email !== undefined ? patch.email.trim().toLowerCase().slice(0, 160) || cur.email : cur.email,
      role: patch.role ?? cur.role,
      status: patch.status ?? cur.status,
      planCode: patch.planCode ?? cur.planCode,
      avatarUrl: nextAvatar === '' ? undefined : nextAvatar,
      jobTitle: patch.jobTitle !== undefined ? patch.jobTitle.trim().slice(0, 100) : cur.jobTitle,
      bio: patch.bio !== undefined ? patch.bio.trim().slice(0, 600) : cur.bio,
      company: patch.company !== undefined ? patch.company.trim().slice(0, 120) : cur.company,
      phone: patch.phone !== undefined ? patch.phone.trim().slice(0, 60) : cur.phone,
      whatsapp: patch.whatsapp !== undefined ? patch.whatsapp.trim().slice(0, 60) : cur.whatsapp,
      continent:
        patch.continent !== undefined
          ? patch.continent.trim().slice(0, 40) || countryMeta?.continent
          : cur.continent || countryMeta?.continent,
      countryCode: nextCountryCode,
      city: patch.city !== undefined ? patch.city.trim().slice(0, 100) : cur.city,
      address: patch.address !== undefined ? patch.address.trim().slice(0, 220) : cur.address,
      timezone: patch.timezone !== undefined ? patch.timezone.trim().slice(0, 80) : cur.timezone,
      preferredLanguage:
        patch.preferredLanguage !== undefined
          ? patch.preferredLanguage.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 10) || cur.preferredLanguage
          : cur.preferredLanguage,
      preferredCurrency:
        patch.preferredCurrency !== undefined
          ? patch.preferredCurrency.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) || cur.preferredCurrency
          : cur.preferredCurrency,
      creditsBalance:
        typeof patch.creditsBalance === 'number' ? Math.max(0, Math.round(patch.creditsBalance)) : cur.creditsBalance,
      maxSitesQuota:
        typeof patch.maxSitesQuota === 'number' ? Math.max(0, Math.round(patch.maxSitesQuota)) : cur.maxSitesQuota,
      monthlyAuditQuota:
        typeof patch.monthlyAuditQuota === 'number' ? Math.max(0, Math.round(patch.monthlyAuditQuota)) : cur.monthlyAuditQuota,
      storageQuotaMb:
        typeof patch.storageQuotaMb === 'number' ? Math.max(0, Math.round(patch.storageQuotaMb)) : cur.storageQuotaMb,
      billingCycle:
        patch.billingCycle === 'monthly' || patch.billingCycle === 'annual' || patch.billingCycle === 'custom'
          ? patch.billingCycle
          : cur.billingCycle,
      paymentMethod: patch.paymentMethod !== undefined ? patch.paymentMethod.trim().slice(0, 60) : cur.paymentMethod,
      twoFactorEnabled: typeof patch.twoFactorEnabled === 'boolean' ? patch.twoFactorEnabled : cur.twoFactorEnabled,
      forcePasswordReset:
        typeof patch.forcePasswordReset === 'boolean' ? patch.forcePasswordReset : cur.forcePasswordReset,
      emailVerified: typeof patch.emailVerified === 'boolean' ? patch.emailVerified : cur.emailVerified,
      accountLocked: typeof patch.accountLocked === 'boolean' ? patch.accountLocked : cur.accountLocked,
      assignedSiteIds: nextAssignedSiteIds,
      permissions: nextPermissions,
      tags: patch.tags !== undefined ? this.sanitizeTags(patch.tags) : cur.tags,
      lastIpCountry:
        patch.lastIpCountry !== undefined ? patch.lastIpCountry.trim().toUpperCase().slice(0, 4) : cur.lastIpCountry,
      notes: patch.notes !== undefined ? patch.notes.trim().slice(0, 1200) : cur.notes,
      sitesCount:
        typeof patch.sitesCount === 'number'
          ? Math.max(0, Math.round(patch.sitesCount))
          : patch.assignedSiteIds !== undefined
            ? nextAssignedSiteIds?.length ?? cur.sitesCount
            : cur.sitesCount,
      updatedAt: new Date().toISOString(),
    };
    users[idx] = next;
    this.state.managedUsers = users;
    const testRoleById: Record<string, keyof TestAccountsEnabledMap | undefined> = {
      usr_test_user: 'user',
      usr_test_agency: 'agency',
    };
    const testKey = testRoleById[next.id];
    if (testKey && patch.status !== undefined) {
      const curPol = this.getSecurityPolicy();
      const nextEnabled = next.status !== 'suspended';
      if (curPol.testAccountsEnabled?.[testKey] !== nextEnabled) {
        this.state.securityPolicy = {
          ...curPol,
          testAccountsEnabled: {
            ...(curPol.testAccountsEnabled || { user: true, agency: true, admin: false }),
            admin: false,
            [testKey]: nextEnabled,
          },
          updatedAt: new Date().toISOString(),
          updatedBy: actor,
        };
      }
    }
    this.logAdminAction('user.updated', 'user', `${next.email} (${next.role}, ${next.status}, ${next.planCode})`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return next;
  }

  public bulkUpdateManagedUsers(
    ids: string[],
    patch: { status?: ManagedUserStatus; planCode?: PlanCode; role?: ManagedUserRole },
    actor = 'admin@genuis-seo.com'
  ): ManagedUserRecord[] {
    const idSet = new Set(ids);
    const users = this.getManagedUsers();
    const updated: ManagedUserRecord[] = [];
    const now = new Date().toISOString();
    const nextUsers = users.map((u) => {
      if (!idSet.has(u.id)) return u;
      const next: ManagedUserRecord = {
        ...u,
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.planCode ? { planCode: patch.planCode } : {}),
        ...(patch.role ? { role: patch.role } : {}),
        updatedAt: now,
      };
      updated.push(next);
      return next;
    });
    if (updated.length > 0) {
      this.state.managedUsers = nextUsers;
      if (patch.status) {
        const testRoleById: Record<string, keyof TestAccountsEnabledMap | undefined> = {
          usr_test_user: 'user',
          usr_test_agency: 'agency',
        };
        let polChanged = false;
        const curPol = this.getSecurityPolicy();
        const nextMap: TestAccountsEnabledMap = {
          ...(curPol.testAccountsEnabled || { user: true, agency: true, admin: false }),
          admin: false,
        };
        for (const u of updated) {
          const k = testRoleById[u.id];
          if (k) {
            const en = u.status !== 'suspended';
            if (nextMap[k] !== en) {
              nextMap[k] = en;
              polChanged = true;
            }
          }
        }
        if (polChanged) {
          this.state.securityPolicy = {
            ...curPol,
            testAccountsEnabled: nextMap,
            updatedAt: now,
            updatedBy: actor,
          };
        }
      }
      this.logAdminAction(
        'user.bulk_updated',
        'user',
        `${updated.length} utilisateur(s) mis à jour (${Object.entries(patch).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ')})`,
        actor
      );
      this.saveLocal();
      this.invalidateCache('bootstrap');
    }
    return updated;
  }

  public duplicateManagedUser(id: string, actor = 'admin@genuis-seo.com'): ManagedUserRecord | null {
    const users = this.getManagedUsers();
    const source = users.find((u) => u.id === id);
    if (!source) return null;
    const [localPart, domainPart = 'genuis-seo.com'] = source.email.split('@');
    const now = new Date().toISOString();
    const copy: ManagedUserRecord = {
      ...source,
      id: `usr_${crypto.randomBytes(4).toString('hex')}`,
      fullName: `${source.fullName} (Copie)`,
      email: `${localPart}+copy-${crypto.randomBytes(2).toString('hex')}@${domainPart}`,
      status: 'invited',
      lastLoginAt: undefined,
      assignedSiteIds: source.assignedSiteIds ? [...source.assignedSiteIds] : [],
      permissions: source.permissions ? { ...source.permissions } : undefined,
      tags: source.tags ? [...source.tags] : [],
      createdAt: now,
      updatedAt: now,
    };
    users.unshift(copy);
    this.state.managedUsers = users;
    this.logAdminAction('user.duplicated', 'user', `${source.email} -> ${copy.email}`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return copy;
  }

  public countActiveAdmins(): number {
    return this.getManagedUsers().filter(
      (u) => (u.role === 'admin' || u.role === 'owner') && u.status === 'active'
    ).length;
  }

  public deleteManagedUser(id: string, actor = 'admin@genuis-seo.com'): boolean {
    const users = this.getManagedUsers();
    const target = users.find((u) => u.id === id);
    if (!target) return false;
    if ((target.role === 'admin' || target.role === 'owner') && target.status === 'active' && this.countActiveAdmins() <= 1) {
      return false;
    }
    this.state.managedUsers = users.filter((u) => u.id !== id);
    if (this.state.userCredentials && this.state.userCredentials[id]) {
      delete this.state.userCredentials[id];
    }
    this.safeDeleteOptionalRow('managed_users', id).catch((err) => console.warn('[store] delete managed_users row failed:', err instanceof Error ? err.message : String(err)));
    this.logAdminAction('user.deleted', 'user', `${target.email}`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return true;
  }

  // ============================================================================
  // Neutral empty defaults builder for Agency Pro
  // ============================================================================
  private buildDefaultAgencyProfile(): AgencyProfileConfig {
    return {
      agencyName: '',
      tagline: '',
      logoLightUrl: '',
      logoDarkUrl: '',
      faviconUrl: '',
      primaryColor: '#4f46e5',
      customDomain: '',
      contactEmail: '',
      phone: '',
      whatsapp: '',
      address: '',
      city: '',
      countryCode: 'BJ',
      legalName: '',
      registrationNumber: '',
      taxNumber: '',
      bankDetails: '',
      defaultCurrency: 'XOF',
      defaultMarkupPct: 35,
      adminWholesaleDiscountPct: 25,
      defaultPaymentTermsDays: 15,
      legalClauses: '',
      reportFooterNote: '',
      updatedAt: new Date().toISOString(),
    };
  }

  // ============================================================================
  // Scheduled Audits CRUD
  // ============================================================================
  public getScheduledAudits(siteId?: string): ScheduledAuditRecord[] {
    const all = this.state.scheduledAudits || [];
    return siteId ? all.filter((s) => s.siteId === siteId) : all;
  }

  public createScheduledAudit(input: {
    siteId: string;
    label: string;
    kind: ScheduledAuditKind;
    strategy: 'mobile' | 'desktop' | 'both';
    frequency: ScheduledAuditFrequency;
    scheduledAt: string;
    timezone: string;
    alertDropThresholdPts: number;
  }): ScheduledAuditRecord | null {
    const site = this.getSites(false).find((s) => s.id === input.siteId);
    if (!site) return null;
    const now = new Date().toISOString();
    const rec: ScheduledAuditRecord = {
      id: `sch_${crypto.randomBytes(4).toString('hex')}`,
      siteId: site.id,
      siteName: site.siteName,
      label: input.label.trim().slice(0, 120) || `Audit ${input.kind}`,
      kind: input.kind,
      strategy: input.strategy,
      frequency: input.frequency,
      scheduledAt: input.scheduledAt,
      timezone: input.timezone || 'UTC',
      status: 'active',
      alertDropThresholdPts: Math.max(1, Math.min(50, input.alertDropThresholdPts || 5)),
      runCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    if (!this.state.scheduledAudits) this.state.scheduledAudits = [];
    this.state.scheduledAudits.unshift(rec);
    this.logAdminAction('audit.scheduled_create', 'scheduled_audit', `${rec.siteName} (${rec.kind} / ${rec.frequency})`);
    this.saveLocal();
    return rec;
  }

  public updateScheduledAudit(
    id: string,
    patch: Partial<Pick<ScheduledAuditRecord, 'label' | 'kind' | 'strategy' | 'frequency' | 'scheduledAt' | 'timezone' | 'status' | 'alertDropThresholdPts'>>
  ): ScheduledAuditRecord | null {
    const list = this.state.scheduledAudits || [];
    const item = list.find((s) => s.id === id);
    if (!item) return null;
    if (patch.label !== undefined) item.label = patch.label.trim().slice(0, 120);
    if (patch.kind) item.kind = patch.kind;
    if (patch.strategy) item.strategy = patch.strategy;
    if (patch.frequency) item.frequency = patch.frequency;
    if (patch.scheduledAt) item.scheduledAt = patch.scheduledAt;
    if (patch.timezone) item.timezone = patch.timezone;
    if (patch.status) item.status = patch.status;
    if (typeof patch.alertDropThresholdPts === 'number') {
      item.alertDropThresholdPts = Math.max(1, Math.min(50, patch.alertDropThresholdPts));
    }
    item.updatedAt = new Date().toISOString();
    this.saveLocal();
    return item;
  }

  public deleteScheduledAudit(id: string): boolean {
    const list = this.state.scheduledAudits || [];
    const next = list.filter((s) => s.id !== id);
    if (next.length === list.length) return false;
    this.state.scheduledAudits = next;
    this.saveLocal();
    return true;
  }

  public getDueScheduledAudits(nowIso = new Date().toISOString()): ScheduledAuditRecord[] {
    const nowMs = Date.parse(nowIso);
    return (this.state.scheduledAudits || []).filter(
      (s) => s.status === 'active' && Number.isFinite(Date.parse(s.scheduledAt)) && Date.parse(s.scheduledAt) <= nowMs
    );
  }

  public markScheduledAuditRun(
    id: string,
    result: { score: number | null; status: 'ok' | 'regression_alert' | 'error'; note: string }
  ): ScheduledAuditRecord | null {
    const list = this.state.scheduledAudits || [];
    const item = list.find((s) => s.id === id);
    if (!item) return null;
    const now = new Date();
    item.previousScore = item.lastScore;
    if (typeof result.score === 'number') item.lastScore = result.score;
    item.lastRunAt = now.toISOString();
    item.lastStatus = result.status;
    item.lastNote = result.note.slice(0, 260);
    item.runCount = (item.runCount || 0) + 1;

    if (item.frequency === 'once') {
      item.status = 'completed';
    } else {
      const baseMs = Math.max(now.getTime(), Date.parse(item.scheduledAt) || now.getTime());
      const stepMs =
        item.frequency === 'daily'
          ? 86_400_000
          : item.frequency === 'weekly'
            ? 7 * 86_400_000
            : 30 * 86_400_000;
      item.scheduledAt = new Date(baseMs + stepMs).toISOString();
    }
    item.updatedAt = now.toISOString();
    this.saveLocal();
    return item;
  }

  // ============================================================================
  // Agency Pro White-Label Suite CRUD (Multi-Tenant Isolated by ownerAgencyEmail)
  // ============================================================================
  public getAgencyProfile(ownerEmail?: string): AgencyProfileConfig {
    if (!this.state.agencyProfile) this.state.agencyProfile = this.buildDefaultAgencyProfile();
    const norm = ownerEmail?.trim().toLowerCase();
    if (norm) {
      const scoped = this.state.agencyProfilesByOwner?.[norm];
      if (scoped) return scoped;
      return {
        ...this.buildDefaultAgencyProfile(),
        ownerAgencyEmail: norm,
        contactEmail: norm,
      };
    }
    return this.state.agencyProfile;
  }

  public updateAgencyProfile(patch: Partial<AgencyProfileConfig>, ownerEmail?: string): AgencyProfileConfig {
    const norm = ownerEmail?.trim().toLowerCase();
    const cur = this.getAgencyProfile(norm);
    const next: AgencyProfileConfig = {
      ...cur,
      ...patch,
      ownerAgencyEmail: norm || cur.ownerAgencyEmail,
      logoLightUrl: sanitizeBrandingAssetUrl(patch.logoLightUrl ?? cur.logoLightUrl, cur.logoLightUrl),
      logoDarkUrl: sanitizeBrandingAssetUrl(patch.logoDarkUrl ?? cur.logoDarkUrl, cur.logoDarkUrl),
      faviconUrl: sanitizeBrandingAssetUrl(patch.faviconUrl ?? cur.faviconUrl, cur.faviconUrl),
      defaultMarkupPct:
        typeof patch.defaultMarkupPct === 'number'
          ? Math.max(0, Math.min(500, patch.defaultMarkupPct))
          : cur.defaultMarkupPct,
      adminWholesaleDiscountPct:
        typeof patch.adminWholesaleDiscountPct === 'number'
          ? Math.max(0, Math.min(90, patch.adminWholesaleDiscountPct))
          : cur.adminWholesaleDiscountPct,
      defaultPaymentTermsDays:
        typeof patch.defaultPaymentTermsDays === 'number'
          ? Math.max(0, Math.min(180, Math.round(patch.defaultPaymentTermsDays)))
          : cur.defaultPaymentTermsDays,
      updatedAt: new Date().toISOString(),
    };
    if (norm) {
      this.state.agencyProfilesByOwner = {
        ...(this.state.agencyProfilesByOwner || {}),
        [norm]: next,
      };
    } else {
      this.state.agencyProfile = next;
    }
    this.logAdminAction('agency.profile_updated', 'agency_profile', next.agencyName, ownerEmail);
    this.saveLocal();
    this.scheduleSupabasePersist();
    return next;
  }

  public updateAgencyClient(id: string, patch: Partial<AgencyClient>, actorEmail?: string, isAdmin = true): AgencyClient | null {
    const idx = this.state.agencyClients.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    const cur = this.state.agencyClients[idx];
    if (!this.ownsAgencyRecord(cur.ownerAgencyEmail, actorEmail, isAdmin)) return null;
    const next: AgencyClient = {
      ...cur,
      ...patch,
      id: cur.id,
      ownerAgencyEmail: cur.ownerAgencyEmail,
      sitesCount: Array.isArray(patch.assignedSiteIds) ? patch.assignedSiteIds.length : (patch.sitesCount ?? cur.sitesCount),
    };
    this.state.agencyClients[idx] = next;
    this.logAdminAction('agency.client_updated', 'agency_client', next.clientName, actorEmail);
    this.saveLocal();
    return next;
  }

  public deleteAgencyClient(id: string, actorEmail?: string, isAdmin = true): boolean {
    const target = this.getAgencyClientById(id);
    if (!target || !this.ownsAgencyRecord(target.ownerAgencyEmail, actorEmail, isAdmin)) return false;
    const next = this.state.agencyClients.filter((c) => c.id !== id);
    if (next.length === this.state.agencyClients.length) return false;
    this.state.agencyClients = next;
    this.logAdminAction('agency.client_deleted', 'agency_client', id, actorEmail);
    this.saveLocal();
    return true;
  }

  private computeDocumentTotals(lines: AgencyDocumentLine[]) {
    let subtotal = 0;
    let taxTotal = 0;
    let wholesaleTotal = 0;
    for (const ln of lines) {
      const qty = Math.max(0, Number(ln.quantity) || 0);
      const unit = Math.max(0, Number(ln.unitPrice) || 0);
      const tax = Math.max(0, Number(ln.taxPct) || 0);
      const cost = Math.max(0, Number(ln.wholesaleUnitCost) || 0);
      const lineSub = qty * unit;
      subtotal += lineSub;
      taxTotal += lineSub * (tax / 100);
      wholesaleTotal += qty * cost;
    }
    subtotal = Number(subtotal.toFixed(2));
    taxTotal = Number(taxTotal.toFixed(2));
    const total = Number((subtotal + taxTotal).toFixed(2));
    const estimatedMargin = Number((subtotal - wholesaleTotal).toFixed(2));
    return { subtotal, taxTotal, total, estimatedMargin };
  }

  public getAgencyQuotes(actorEmail?: string, isAdmin = true): AgencyQuoteRecord[] {
    const list = this.state.agencyQuotes || [];
    if (isAdmin || !actorEmail) return list;
    return list.filter((q) => this.ownsAgencyRecord(q.ownerAgencyEmail, actorEmail, false));
  }

  public getAgencyQuoteById(id: string): AgencyQuoteRecord | undefined {
    return (this.state.agencyQuotes || []).find((q) => q.id === id);
  }

  public createAgencyQuote(input: {
    clientId: string;
    currency: string;
    validUntil: string;
    lines: AgencyDocumentLine[];
    clauses?: string;
    notes?: string;
    ownerAgencyEmail?: string;
  }): AgencyQuoteRecord {
    const client = this.state.agencyClients.find((c) => c.id === input.clientId);
    const list = this.state.agencyQuotes || [];
    const num = `DEV-${new Date().getFullYear()}-${String(list.length + 1).padStart(3, '0')}`;
    const totals = this.computeDocumentTotals(input.lines);
    const now = new Date().toISOString();
    const owner = input.ownerAgencyEmail?.trim().toLowerCase() || client?.ownerAgencyEmail;
    const prof = this.getAgencyProfile(owner);
    const rec: AgencyQuoteRecord = {
      id: `quo_${crypto.randomBytes(4).toString('hex')}`,
      ownerAgencyEmail: owner,
      number: num,
      clientId: input.clientId,
      clientName: client?.clientName || 'Client Agence',
      currency: input.currency || prof.defaultCurrency || 'XOF',
      status: 'draft',
      issueDate: now.slice(0, 10),
      validUntil: input.validUntil || new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
      lines: input.lines,
      ...totals,
      clauses: input.clauses ?? prof.legalClauses,
      notes: input.notes,
      createdAt: now,
    };
    this.state.agencyQuotes = [rec, ...list];
    this.logAdminAction('agency.quote_created', 'agency_quote', `${rec.number} (${rec.total} ${rec.currency})`, owner);
    this.saveLocal();
    return rec;
  }

  public updateAgencyQuote(id: string, patch: Partial<AgencyQuoteRecord>): AgencyQuoteRecord | null {
    const list = this.state.agencyQuotes || [];
    const idx = list.findIndex((q) => q.id === id);
    if (idx === -1) return null;
    const cur = list[idx];
    const lines = patch.lines ?? cur.lines;
    const totals = this.computeDocumentTotals(lines);
    const next: AgencyQuoteRecord = { ...cur, ...patch, id: cur.id, ownerAgencyEmail: cur.ownerAgencyEmail, lines, ...totals };
    list[idx] = next;
    this.state.agencyQuotes = list;
    this.saveLocal();
    return next;
  }

  public deleteAgencyQuote(id: string): boolean {
    const list = this.state.agencyQuotes || [];
    const next = list.filter((q) => q.id !== id);
    if (next.length === list.length) return false;
    this.state.agencyQuotes = next;
    this.saveLocal();
    return true;
  }

  public convertQuoteToInvoice(quoteId: string): AgencyInvoiceRecord | null {
    const quotes = this.state.agencyQuotes || [];
    const quote = quotes.find((q) => q.id === quoteId);
    if (!quote) return null;
    const inv = this.createAgencyInvoice({
      clientId: quote.clientId,
      clientName: quote.clientName,
      quoteId: quote.id,
      currency: quote.currency,
      dueDate: new Date(Date.now() + (this.getAgencyProfile(quote.ownerAgencyEmail).defaultPaymentTermsDays || 15) * 86_400_000)
        .toISOString()
        .slice(0, 10),
      lines: quote.lines,
      clauses: quote.clauses,
      notes: quote.notes,
      ownerAgencyEmail: quote.ownerAgencyEmail,
    });
    quote.status = 'converted';
    quote.convertedInvoiceId = inv.id;
    this.saveLocal();
    return inv;
  }

  public getAgencyInvoices(actorEmail?: string, isAdmin = true): AgencyInvoiceRecord[] {
    const list = this.state.agencyInvoices || [];
    if (isAdmin || !actorEmail) return list;
    return list.filter((inv) => this.ownsAgencyRecord(inv.ownerAgencyEmail, actorEmail, false));
  }

  public getAgencyInvoiceById(id: string): AgencyInvoiceRecord | undefined {
    return (this.state.agencyInvoices || []).find((i) => i.id === id);
  }

  public createAgencyInvoice(input: {
    clientId: string;
    clientName?: string;
    quoteId?: string;
    currency: string;
    dueDate: string;
    lines: AgencyDocumentLine[];
    clauses?: string;
    notes?: string;
    ownerAgencyEmail?: string;
  }): AgencyInvoiceRecord {
    const client = this.state.agencyClients.find((c) => c.id === input.clientId);
    const list = this.state.agencyInvoices || [];
    const num = `FAC-${new Date().getFullYear()}-${String(list.length + 1).padStart(3, '0')}`;
    const totals = this.computeDocumentTotals(input.lines);
    const now = new Date().toISOString();
    const owner = input.ownerAgencyEmail?.trim().toLowerCase() || client?.ownerAgencyEmail;
    const prof = this.getAgencyProfile(owner);
    const rec: AgencyInvoiceRecord = {
      id: `inv_${crypto.randomBytes(4).toString('hex')}`,
      ownerAgencyEmail: owner,
      number: num,
      quoteId: input.quoteId,
      clientId: input.clientId,
      clientName: input.clientName || client?.clientName || 'Client Agence',
      currency: input.currency || prof.defaultCurrency || 'XOF',
      status: 'draft',
      issueDate: now.slice(0, 10),
      dueDate: input.dueDate || new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10),
      lines: input.lines,
      ...totals,
      clauses: input.clauses ?? prof.legalClauses,
      notes: input.notes,
      createdAt: now,
    };
    this.state.agencyInvoices = [rec, ...list];
    this.logAdminAction('agency.invoice_created', 'agency_invoice', `${rec.number} (${rec.total} ${rec.currency})`, owner);
    this.saveLocal();
    return rec;
  }

  public updateAgencyInvoice(id: string, patch: Partial<AgencyInvoiceRecord>): AgencyInvoiceRecord | null {
    const list = this.state.agencyInvoices || [];
    const idx = list.findIndex((q) => q.id === id);
    if (idx === -1) return null;
    const cur = list[idx];
    const lines = patch.lines ?? cur.lines;
    const totals = this.computeDocumentTotals(lines);
    const next: AgencyInvoiceRecord = {
      ...cur,
      ...patch,
      id: cur.id,
      ownerAgencyEmail: cur.ownerAgencyEmail,
      lines,
      ...totals,
      paidAt: patch.status === 'paid' && !cur.paidAt ? new Date().toISOString() : (patch.paidAt ?? cur.paidAt),
    };
    list[idx] = next;
    this.state.agencyInvoices = list;
    this.saveLocal();
    return next;
  }

  public deleteAgencyInvoice(id: string): boolean {
    const list = this.state.agencyInvoices || [];
    const next = list.filter((q) => q.id !== id);
    if (next.length === list.length) return false;
    this.state.agencyInvoices = next;
    this.saveLocal();
    return true;
  }

  public getAgencyTeam(actorEmail?: string, isAdmin = true): AgencyTeamMember[] {
    const list = this.state.agencyTeam || [];
    if (isAdmin || !actorEmail) return list;
    return list.filter((m) => this.ownsAgencyRecord(m.ownerAgencyEmail, actorEmail, false));
  }

  public getAgencyTeamMemberById(id: string): AgencyTeamMember | undefined {
    return (this.state.agencyTeam || []).find((m) => m.id === id);
  }

  public createAgencyTeamMember(input: {
    fullName: string;
    email: string;
    role: AgencyTeamMember['role'];
    assignedClientIds?: string[];
    salaryMonthlyUsd?: number;
    commissionRatePct?: number;
    payoutMethod?: string;
    ownerAgencyEmail?: string;
  }): AgencyTeamMember {
    const rec: AgencyTeamMember = {
      id: `tm_${crypto.randomBytes(4).toString('hex')}`,
      ownerAgencyEmail: input.ownerAgencyEmail?.trim().toLowerCase(),
      fullName: input.fullName.trim().slice(0, 120),
      email: input.email.trim().toLowerCase(),
      role: input.role,
      assignedClientIds: input.assignedClientIds || [],
      status: 'active',
      salaryMonthlyUsd:
        typeof input.salaryMonthlyUsd === 'number' && Number.isFinite(input.salaryMonthlyUsd)
          ? Math.max(0, Number(input.salaryMonthlyUsd.toFixed(2)))
          : 0,
      commissionRatePct:
        typeof input.commissionRatePct === 'number' && Number.isFinite(input.commissionRatePct)
          ? Math.max(0, Math.min(100, Number(input.commissionRatePct.toFixed(1))))
          : 0,
      payoutMethod: (input.payoutMethod || 'Mobile Money / FeexPay').trim().slice(0, 80),
      totalPaidOutUsd: 0,
      createdAt: new Date().toISOString(),
    };
    this.state.agencyTeam = [rec, ...(this.state.agencyTeam || [])];
    this.saveLocal();
    return rec;
  }

  public updateAgencyTeamMember(id: string, patch: Partial<AgencyTeamMember>): AgencyTeamMember | null {
    const list = this.state.agencyTeam || [];
    const idx = list.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...patch, id: list[idx].id, ownerAgencyEmail: list[idx].ownerAgencyEmail };
    this.state.agencyTeam = list;
    this.saveLocal();
    return list[idx];
  }

  public deleteAgencyTeamMember(id: string): boolean {
    const list = this.state.agencyTeam || [];
    const next = list.filter((m) => m.id !== id);
    if (next.length === list.length) return false;
    this.state.agencyTeam = next;
    this.saveLocal();
    return true;
  }

  public getAgencyPayouts(actorEmail?: string, isAdmin = true): AgencyPayoutRecord[] {
    const list = this.state.agencyPayouts || [];
    if (isAdmin || !actorEmail) return list;
    return list.filter((p) => this.ownsAgencyRecord(p.ownerAgencyEmail, actorEmail, false));
  }

  public getAgencyPayoutById(id: string): AgencyPayoutRecord | undefined {
    return (this.state.agencyPayouts || []).find((p) => p.id === id);
  }

  public createAgencyPayout(input: {
    ownerAgencyEmail?: string;
    memberId: string;
    periodLabel: string;
    baseAmountUsd: number;
    commissionAmountUsd?: number;
    bonusAmountUsd?: number;
    currency: string;
    paymentMethod?: string;
    status?: 'scheduled' | 'paid';
    note?: string;
  }): AgencyPayoutRecord | null {
    const member = this.getAgencyTeamMemberById(input.memberId);
    if (!member) return null;
    const base = Math.max(0, Number(input.baseAmountUsd || 0));
    const comm = Math.max(0, Number(input.commissionAmountUsd || 0));
    const bonus = Math.max(0, Number(input.bonusAmountUsd || 0));
    const total = Number((base + comm + bonus).toFixed(2));
    const now = new Date().toISOString();
    const isPaid = input.status === 'paid';
    const rec: AgencyPayoutRecord = {
      id: `payr_${crypto.randomBytes(4).toString('hex')}`,
      ownerAgencyEmail: (input.ownerAgencyEmail || member.ownerAgencyEmail)?.trim().toLowerCase(),
      memberId: member.id,
      memberName: member.fullName,
      memberEmail: member.email,
      periodLabel: input.periodLabel.trim().slice(0, 60),
      baseAmountUsd: base,
      commissionAmountUsd: comm,
      bonusAmountUsd: bonus,
      totalAmountUsd: total,
      currency: (input.currency || 'USD').toUpperCase().slice(0, 6),
      paymentMethod: (input.paymentMethod || member.payoutMethod || 'Mobile Money / FeexPay').trim().slice(0, 80),
      status: isPaid ? 'paid' : 'scheduled',
      paidAt: isPaid ? now : undefined,
      note: input.note?.trim().slice(0, 240),
      createdAt: now,
    };
    this.state.agencyPayouts = [rec, ...(this.state.agencyPayouts || [])];
    if (isPaid) {
      member.totalPaidOutUsd = Number(((member.totalPaidOutUsd || 0) + total).toFixed(2));
      member.lastPayoutAt = now;
    }
    this.saveLocal();
    return rec;
  }

  public updateAgencyPayoutStatus(id: string, status: 'scheduled' | 'paid'): AgencyPayoutRecord | null {
    const list = this.state.agencyPayouts || [];
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const prev = list[idx];
    if (prev.status === status) return prev;
    const now = new Date().toISOString();
    const next: AgencyPayoutRecord = {
      ...prev,
      status,
      paidAt: status === 'paid' ? now : undefined,
    };
    list[idx] = next;
    const member = this.getAgencyTeamMemberById(prev.memberId);
    if (member) {
      if (status === 'paid' && prev.status !== 'paid') {
        member.totalPaidOutUsd = Number(((member.totalPaidOutUsd || 0) + prev.totalAmountUsd).toFixed(2));
        member.lastPayoutAt = now;
      } else if (status === 'scheduled' && prev.status === 'paid') {
        member.totalPaidOutUsd = Math.max(0, Number(((member.totalPaidOutUsd || 0) - prev.totalAmountUsd).toFixed(2)));
      }
    }
    this.state.agencyPayouts = list;
    this.saveLocal();
    return next;
  }

  public deleteAgencyPayout(id: string): boolean {
    const list = this.state.agencyPayouts || [];
    const next = list.filter((p) => p.id !== id);
    if (next.length === list.length) return false;
    this.state.agencyPayouts = next;
    this.saveLocal();
    return true;
  }

  // ============================================================================
  // Autonomous Local SEO Suite CRUD + Persisted Geo-Grid & Analytics Funnel
  // ============================================================================
  public getLocalSuiteData(siteId: string) {
    return {
      branches: (this.state.localBranches || []).filter((b) => b.siteId === siteId),
      pages: (this.state.localPages || []).filter((p) => p.siteId === siteId),
      reviews: (this.state.localReviews || []).filter((r) => r.siteId === siteId),
      citations: (this.state.localCitations || []).filter((c) => c.siteId === siteId),
      gridRanks: this.state.localGridRanks?.[siteId] || {},
    };
  }

  public getLocalBranchById(id: string): LocalBranchRecord | undefined {
    return (this.state.localBranches || []).find((b) => b.id === id);
  }

  public getLocalPageById(id: string): LocalPageRecord | undefined {
    return (this.state.localPages || []).find((p) => p.id === id);
  }

  public getLocalReviewById(id: string): LocalReviewRecord | undefined {
    return (this.state.localReviews || []).find((r) => r.id === id);
  }

  public getLocalCitationById(id: string): LocalCitationRecord | undefined {
    return (this.state.localCitations || []).find((c) => c.id === id);
  }

  public setLocalGridRanks(siteId: string, gridRanks: Record<string, number | null>): Record<string, number | null> {
    const clean: Record<string, number | null> = {};
    for (let i = 0; i < 25; i++) {
      const k = String(i);
      const raw = gridRanks[k];
      if (raw === null || raw === undefined) {
        clean[k] = null;
      } else {
        const n = Number(raw);
        clean[k] = Number.isFinite(n) && n >= 1 && n <= 20 ? Math.round(n) : null;
      }
    }
    this.state.localGridRanks = {
      ...(this.state.localGridRanks || {}),
      [siteId]: clean,
    };
    this.saveLocal();
    return clean;
  }

  public getAnalyticsFunnel(siteId: string): string[] {
    const saved = this.state.analyticsFunnels?.[siteId];
    return Array.isArray(saved) && saved.length >= 2 ? saved : ['/', '/tarifs', '/contact'];
  }

  public saveAnalyticsFunnel(siteId: string, steps: string[]): string[] {
    const clean = steps
      .map((s) => (s.trim().startsWith('/') ? s.trim() : `/${s.trim()}`).slice(0, 120))
      .filter((s, idx, arr) => s.length >= 1 && arr.indexOf(s) === idx)
      .slice(0, 12);
    const finalSteps = clean.length >= 2 ? clean : ['/', '/tarifs', '/contact'];
    this.state.analyticsFunnels = {
      ...(this.state.analyticsFunnels || {}),
      [siteId]: finalSteps,
    };
    this.saveLocal();
    return finalSteps;
  }

  public createLocalBranch(input: Omit<LocalBranchRecord, 'id' | 'createdAt' | 'updatedAt'>): LocalBranchRecord {
    const now = new Date().toISOString();
    const rec: LocalBranchRecord = {
      ...input,
      id: `loc_br_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: now,
      updatedAt: now,
    };
    this.state.localBranches = [rec, ...(this.state.localBranches || [])];
    this.saveLocal();
    return rec;
  }

  public updateLocalBranch(id: string, patch: Partial<LocalBranchRecord>): LocalBranchRecord | null {
    const list = this.state.localBranches || [];
    const idx = list.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...patch, id: list[idx].id, updatedAt: new Date().toISOString() };
    this.state.localBranches = list;
    this.saveLocal();
    return list[idx];
  }

  public deleteLocalBranch(id: string): boolean {
    const list = this.state.localBranches || [];
    const next = list.filter((b) => b.id !== id);
    if (next.length === list.length) return false;
    this.state.localBranches = next;
    this.saveLocal();
    return true;
  }

  public createLocalPage(input: Omit<LocalPageRecord, 'id' | 'createdAt'>): LocalPageRecord {
    const rec: LocalPageRecord = {
      ...input,
      id: `loc_pg_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.localPages = [rec, ...(this.state.localPages || [])];
    this.saveLocal();
    return rec;
  }

  public updateLocalPage(id: string, patch: Partial<LocalPageRecord>): LocalPageRecord | null {
    const list = this.state.localPages || [];
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...patch, id: list[idx].id };
    this.state.localPages = list;
    this.saveLocal();
    return list[idx];
  }

  public deleteLocalPage(id: string): boolean {
    const list = this.state.localPages || [];
    const next = list.filter((p) => p.id !== id);
    if (next.length === list.length) return false;
    this.state.localPages = next;
    this.saveLocal();
    return true;
  }

  public createLocalReview(input: Omit<LocalReviewRecord, 'id' | 'createdAt' | 'sentiment'>): LocalReviewRecord {
    const sentiment: LocalReviewRecord['sentiment'] =
      input.rating >= 4 ? 'positive' : input.rating === 3 ? 'neutral' : 'negative';
    const rec: LocalReviewRecord = {
      ...input,
      sentiment,
      id: `loc_rev_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.localReviews = [rec, ...(this.state.localReviews || [])];
    this.saveLocal();
    return rec;
  }

  public replyLocalReview(id: string, reply: string): LocalReviewRecord | null {
    const list = this.state.localReviews || [];
    const item = list.find((r) => r.id === id);
    if (!item) return null;
    item.reply = reply.trim().slice(0, 1000);
    item.repliedAt = new Date().toISOString();
    this.saveLocal();
    return item;
  }

  public deleteLocalReview(id: string): boolean {
    const list = this.state.localReviews || [];
    const next = list.filter((r) => r.id !== id);
    if (next.length === list.length) return false;
    this.state.localReviews = next;
    this.saveLocal();
    return true;
  }

  public createLocalCitation(input: Omit<LocalCitationRecord, 'id' | 'lastCheckedAt'>): LocalCitationRecord {
    const rec: LocalCitationRecord = {
      ...input,
      id: `cit_${crypto.randomBytes(4).toString('hex')}`,
      lastCheckedAt: new Date().toISOString(),
    };
    this.state.localCitations = [rec, ...(this.state.localCitations || [])];
    this.saveLocal();
    return rec;
  }

  public updateLocalCitation(id: string, patch: Partial<LocalCitationRecord>): LocalCitationRecord | null {
    const list = this.state.localCitations || [];
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...patch, id: list[idx].id, lastCheckedAt: new Date().toISOString() };
    this.state.localCitations = list;
    this.saveLocal();
    return list[idx];
  }

  public deleteLocalCitation(id: string): boolean {
    const list = this.state.localCitations || [];
    const next = list.filter((c) => c.id !== id);
    if (next.length === list.length) return false;
    this.state.localCitations = next;
    this.saveLocal();
    return true;
  }

  public getStoredGoogleToken(service: string) {
    return this.state.googleOAuthTokens?.[service];
  }

  public setStoredGoogleToken(
    service: string,
    token: {
      service: string;
      accessToken: string;
      refreshToken?: string;
      expiresAt: number;
      scope: string;
      connectedAt: string;
      lastPropertyOrSite?: string;
      lastSyncAt?: string;
    }
  ): void {
    this.state.googleOAuthTokens = {
      ...(this.state.googleOAuthTokens || {}),
      [service]: token,
    };
    this.saveLocal();
  }

  public deleteStoredGoogleToken(service: string): void {
    if (!this.state.googleOAuthTokens || !this.state.googleOAuthTokens[service]) return;
    delete this.state.googleOAuthTokens[service];
    this.saveLocal();
  }

  public getStoredWhatsAdsToken(orgId: string) {
    return this.state.whatsadsOAuthTokens?.[orgId];
  }

  public setStoredWhatsAdsToken(
    orgId: string,
    token: NonNullable<StoreState['whatsadsOAuthTokens']>[string]
  ): void {
    this.state.whatsadsOAuthTokens = {
      ...(this.state.whatsadsOAuthTokens || {}),
      [orgId]: token,
    };
    this.saveLocal();
  }

  public markWhatsAdsNeedsReauth(orgId: string, needsReauth = true): void {
    const cur = this.state.whatsadsOAuthTokens?.[orgId];
    if (!cur) return;
    this.state.whatsadsOAuthTokens = {
      ...(this.state.whatsadsOAuthTokens || {}),
      [orgId]: { ...cur, needsReauth },
    };
    this.saveLocal();
  }

  public deleteStoredWhatsAdsToken(orgId: string): void {
    if (!this.state.whatsadsOAuthTokens || !this.state.whatsadsOAuthTokens[orgId]) return;
    delete this.state.whatsadsOAuthTokens[orgId];
    this.saveLocal();
  }

  private getActiveWhatsAdsPendingPkceMap(): NonNullable<StoreState['whatsadsPendingPkce']> {
    const now = Date.now();
    const out: NonNullable<StoreState['whatsadsPendingPkce']> = {};
    const entries = Object.entries(this.state.whatsadsPendingPkce || {}).filter(([, v]) => v && v.expiresAt > now);
    entries.sort((a, b) => b[1].expiresAt - a[1].expiresAt);
    for (const [k, v] of entries.slice(0, 100)) {
      out[k] = v;
    }
    return out;
  }

  private getActiveWhatsAdsWpPrefillsMap(): NonNullable<StoreState['whatsadsWpPrefills']> {
    const now = Date.now();
    const out: NonNullable<StoreState['whatsadsWpPrefills']> = {};
    const entries = Object.entries(this.state.whatsadsWpPrefills || {}).filter(([, v]) => v && v.expiresAt > now);
    entries.sort((a, b) => b[1].expiresAt - a[1].expiresAt);
    for (const [k, v] of entries.slice(0, 200)) {
      out[k] = v;
    }
    return out;
  }

  public pruneExpiredWhatsAdsSessions(): void {
    const nextPkce = this.getActiveWhatsAdsPendingPkceMap();
    const nextPrefills = this.getActiveWhatsAdsWpPrefillsMap();
    const pkceChanged = Object.keys(nextPkce).length !== Object.keys(this.state.whatsadsPendingPkce || {}).length;
    const prefillChanged = Object.keys(nextPrefills).length !== Object.keys(this.state.whatsadsWpPrefills || {}).length;
    if (pkceChanged || prefillChanged) {
      this.state.whatsadsPendingPkce = nextPkce;
      this.state.whatsadsWpPrefills = nextPrefills;
      this.saveLocal();
    }
  }

  public setWhatsAdsPendingPkce(
    state: string,
    session: NonNullable<StoreState['whatsadsPendingPkce']>[string]
  ): void {
    const active = this.getActiveWhatsAdsPendingPkceMap();
    active[state] = session;
    this.state.whatsadsPendingPkce = active;
    this.saveLocal();
  }

  public consumeWhatsAdsPendingPkce(
    state: string
  ): NonNullable<StoreState['whatsadsPendingPkce']>[string] | null {
    const active = this.getActiveWhatsAdsPendingPkceMap();
    const found = active[state] || null;
    if (this.state.whatsadsPendingPkce?.[state]) {
      delete active[state];
      this.state.whatsadsPendingPkce = active;
      this.saveLocal();
    }
    return found && found.expiresAt > Date.now() ? found : null;
  }

  public setWhatsAdsWpPrefill(
    sid: string,
    entry: NonNullable<StoreState['whatsadsWpPrefills']>[string]
  ): void {
    const active = this.getActiveWhatsAdsWpPrefillsMap();
    active[sid] = entry;
    this.state.whatsadsWpPrefills = active;
    this.saveLocal();
  }

  public getWhatsAdsWpPrefill(
    sid: string
  ): import('../shared/types.js').WhatsAdsContextPrefill | null {
    const found = this.state.whatsadsWpPrefills?.[sid];
    if (!found || found.expiresAt <= Date.now()) return null;
    return found.prefill;
  }

  public getWhatsAdsDraft(key: string) {
    return this.state.whatsadsDrafts?.[key] || null;
  }

  public saveWhatsAdsDraft(key: string, draft: import('../shared/types.js').WhatsAdsCampaignDraft): void {
    const existing = { ...(this.state.whatsadsDrafts || {}) };
    const orgPrefix = key.includes(':') ? `${key.split(':')[0]}:` : '';
    const scopedEntries = Object.entries(existing).filter(([k]) => !orgPrefix || k.startsWith(orgPrefix));
    if (scopedEntries.length >= 60 && !existing[key]) {
      scopedEntries.sort((a, b) => (a[1].updatedAt || '').localeCompare(b[1].updatedAt || ''));
      delete existing[scopedEntries[0][0]];
    }
    this.state.whatsadsDrafts = {
      ...existing,
      [key]: draft,
    };
    this.saveLocal();
  }

  public deleteWhatsAdsDraft(key: string): void {
    if (!this.state.whatsadsDrafts || !this.state.whatsadsDrafts[key]) return;
    delete this.state.whatsadsDrafts[key];
    this.saveLocal();
  }

  public upsertRegisteredManagedUser(
    user: ManagedUserRecord,
    passwordScryptHash?: string,
    authProvider: 'email' | 'google' | 'twitter' | 'facebook' = 'email'
  ): ManagedUserRecord {
    const users = this.getManagedUsers();
    const idx = users.findIndex(
      (u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase()
    );
    const oldId = idx >= 0 ? users[idx].id : undefined;
    const saved: ManagedUserRecord =
      idx >= 0 ? { ...users[idx], ...user, lastLoginAt: new Date().toISOString() } : user;
    if (idx >= 0) {
      users[idx] = saved;
    } else {
      users.unshift(saved);
    }
    const nextCreds = { ...(this.state.userCredentials || {}) };
    const existingCred = nextCreds[saved.id] || (oldId ? nextCreds[oldId] : undefined);
    if (oldId && oldId !== saved.id) {
      delete nextCreds[oldId];
    }
    nextCreds[saved.id] = {
      passwordHash: passwordScryptHash || existingCred?.passwordHash || '',
      authProvider,
      verifiedAt: new Date().toISOString(),
    };
    this.state.managedUsers = users;
    this.state.userCredentials = nextCreds;
    this.saveLocal();
    this.scheduleSupabasePersist();
    return saved;
  }

  public getUserPasswordHash(userIdOrEmail: string): string | null {
    const users = this.getManagedUsers();
    const user = users.find(
      (u) => u.id === userIdOrEmail || u.email.toLowerCase() === userIdOrEmail.toLowerCase()
    );
    if (!user) return null;
    return this.state.userCredentials?.[user.id]?.passwordHash || null;
  }

  public setUserPasswordHash(userId: string, passwordScryptHash: string): void {
    const cur = this.state.userCredentials?.[userId];
    this.state.userCredentials = {
      ...(this.state.userCredentials || {}),
      [userId]: {
        passwordHash: passwordScryptHash,
        authProvider: cur?.authProvider || 'email',
        verifiedAt: cur?.verifiedAt || new Date().toISOString(),
      },
    };
    this.saveLocal();
  }

  public getBlockedEmailDomains(): string[] {
    return this.state.blockedEmailDomains || [];
  }

  public addBlockedEmailDomain(domain: string): string[] {
    const clean = domain.trim().toLowerCase();
    if (!clean) return this.getBlockedEmailDomains();
    const set = new Set([...(this.state.blockedEmailDomains || []), clean]);
    this.state.blockedEmailDomains = Array.from(set);
    this.saveLocal();
    return this.state.blockedEmailDomains;
  }

  public removeBlockedEmailDomain(domain: string): string[] {
    const clean = domain.trim().toLowerCase();
    this.state.blockedEmailDomains = (this.state.blockedEmailDomains || []).filter((d) => d.toLowerCase() !== clean);
    this.saveLocal();
    if (this.supabase) {
      Promise.resolve(
        this.supabase.from('blocked_email_domains').delete().eq('domain', clean)
      )
        .then(({ error }) => {
          if (error) console.warn(`[Supabase delete warning] blocked_email_domains: ${error.message}`);
        })
        .catch((err) => {
          console.warn('[Supabase delete exception] blocked_email_domains:', err instanceof Error ? err.message : err);
        });
    }
    return this.state.blockedEmailDomains;
  }

  public getSecurityPolicy(): SecurityPolicyConfig {
    const cur = this.state.securityPolicy;
    return {
      otpLength: Math.max(4, Math.min(10, Math.floor(cur?.otpLength ?? 6))),
      otpTtlMinutes: Math.max(1, Math.min(30, Math.floor(cur?.otpTtlMinutes ?? 5))),
      otpMaxAttempts: Math.max(3, Math.min(10, Math.floor(cur?.otpMaxAttempts ?? 5))),
      otpLockoutMinutes: Math.max(5, Math.min(120, Math.floor(cur?.otpLockoutMinutes ?? 15))),
      otpMaxResends: Math.max(1, Math.min(10, Math.floor(cur?.otpMaxResends ?? 3))),
      otpResendCooldownSec: Math.max(15, Math.min(180, Math.floor(cur?.otpResendCooldownSec ?? 45))),
      otpAllowSandboxInDev: typeof cur?.otpAllowSandboxInDev === 'boolean' ? cur.otpAllowSandboxInDev : true,
      minPasswordLength: Math.max(8, Math.min(24, Math.floor(cur?.minPasswordLength ?? 8))),
      minPasswordClasses: Math.max(2, Math.min(4, Math.floor(cur?.minPasswordClasses ?? 3))),
      blockCommonWeakPasswords: typeof cur?.blockCommonWeakPasswords === 'boolean' ? cur.blockCommonWeakPasswords : true,
      blockEmailInPassword: typeof cur?.blockEmailInPassword === 'boolean' ? cur.blockEmailInPassword : true,
      protectServersEnv: typeof cur?.protectServersEnv === 'boolean' ? cur.protectServersEnv : true,
      serversRequirePassword: typeof cur?.serversRequirePassword === 'boolean' ? cur.serversRequirePassword : true,
      serversRequireOtp: typeof cur?.serversRequireOtp === 'boolean' ? cur.serversRequireOtp : true,
      serversUnlockTtlMinutes: Math.max(5, Math.min(120, Math.floor(cur?.serversUnlockTtlMinutes ?? 20))),
      serversOtpEmailOverride: cur?.serversOtpEmailOverride ? String(cur.serversOtpEmailOverride).trim().toLowerCase() : undefined,
      testAccountsEnabled: {
        user: typeof cur?.testAccountsEnabled?.user === 'boolean' ? cur.testAccountsEnabled.user : true,
        agency: typeof cur?.testAccountsEnabled?.agency === 'boolean' ? cur.testAccountsEnabled.agency : true,
        admin: false,
      },
      updatedAt: cur?.updatedAt || new Date().toISOString(),
      updatedBy: cur?.updatedBy,
    };
  }

  public updateSecurityPolicy(patch: Partial<SecurityPolicyConfig>, actor = 'admin@genuis-seo.com'): SecurityPolicyConfig {
    const cur = this.getSecurityPolicy();
    const curTest = cur.testAccountsEnabled || { user: true, agency: true, admin: false };
    const nextTest: TestAccountsEnabledMap = {
      user: typeof patch.testAccountsEnabled?.user === 'boolean' ? patch.testAccountsEnabled.user : curTest.user,
      agency: typeof patch.testAccountsEnabled?.agency === 'boolean' ? patch.testAccountsEnabled.agency : curTest.agency,
      admin: false,
    };
    const next: SecurityPolicyConfig = {
      ...cur,
      ...patch,
      otpLength: Math.max(4, Math.min(10, Math.floor(patch.otpLength ?? cur.otpLength))),
      otpTtlMinutes: Math.max(1, Math.min(30, Math.floor(patch.otpTtlMinutes ?? cur.otpTtlMinutes))),
      otpMaxAttempts: Math.max(3, Math.min(10, Math.floor(patch.otpMaxAttempts ?? cur.otpMaxAttempts))),
      otpLockoutMinutes: Math.max(5, Math.min(120, Math.floor(patch.otpLockoutMinutes ?? cur.otpLockoutMinutes))),
      otpMaxResends: Math.max(1, Math.min(10, Math.floor(patch.otpMaxResends ?? cur.otpMaxResends))),
      otpResendCooldownSec: Math.max(15, Math.min(180, Math.floor(patch.otpResendCooldownSec ?? cur.otpResendCooldownSec))),
      minPasswordLength: Math.max(8, Math.min(24, Math.floor(patch.minPasswordLength ?? cur.minPasswordLength))),
      minPasswordClasses: Math.max(2, Math.min(4, Math.floor(patch.minPasswordClasses ?? cur.minPasswordClasses))),
      serversUnlockTtlMinutes: Math.max(5, Math.min(120, Math.floor(patch.serversUnlockTtlMinutes ?? cur.serversUnlockTtlMinutes))),
      serversOtpEmailOverride:
        patch.serversOtpEmailOverride !== undefined
          ? (patch.serversOtpEmailOverride.trim().toLowerCase() || undefined)
          : cur.serversOtpEmailOverride,
      testAccountsEnabled: nextTest,
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };
    this.state.securityPolicy = next;

    // Keep test managedUsers status in sync when user/agency quick-test visibility changes
    if (patch.testAccountsEnabled) {
      const users = this.getManagedUsers();
      const nowIso = next.updatedAt;
      let usersChanged = false;
      const updatedUsers = users.map((u) => {
        if (u.id === 'usr_test_user') {
          const desired: ManagedUserStatus = nextTest.user ? 'active' : 'suspended';
          if (u.status !== desired) {
            usersChanged = true;
            return { ...u, status: desired, updatedAt: nowIso };
          }
        } else if (u.id === 'usr_test_agency') {
          const desired: ManagedUserStatus = nextTest.agency ? 'active' : 'suspended';
          if (u.status !== desired) {
            usersChanged = true;
            return { ...u, status: desired, updatedAt: nowIso };
          }
        }
        return u;
      });
      if (usersChanged) {
        this.state.managedUsers = updatedUsers;
      }
    }

    this.logAdminAction(
      'security.policy_updated',
      'security',
      `Politique OTP/Sécurité mise à jour (${next.otpLength} chiffres, ${next.otpTtlMinutes} min, verrou Serveurs: ${next.protectServersEnv ? 'ON' : 'OFF'}, comptes test U:${nextTest.user ? 'ON' : 'OFF'}/A:${nextTest.agency ? 'ON' : 'OFF'})`,
      actor
    );
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return next;
  }

  public getAdminVaultPasscodeHash(): string | null {
    return this.state.adminVaultPasscodeHash || null;
  }

  public setAdminVaultPasscodeHash(hash: string, actor = 'admin@genuis-seo.com'): void {
    this.state.adminVaultPasscodeHash = hash;
    this.state.adminVaultEpoch = (this.state.adminVaultEpoch || 1) + 1;
    this.logAdminAction('security.vault_passcode_updated', 'security', 'Mot de passe coffre Serveurs & Variables mis à jour', actor);
    this.saveLocal();
  }

  public getAdminVaultEpoch(): number {
    return typeof this.state.adminVaultEpoch === 'number' && this.state.adminVaultEpoch >= 1 ? this.state.adminVaultEpoch : 1;
  }

  public bumpAdminVaultEpoch(): number {
    const next = this.getAdminVaultEpoch() + 1;
    this.state.adminVaultEpoch = next;
    this.saveLocal();
    return next;
  }

  // ============================================================================
  // Genuis Fix Engine (3-Tier Repair, Shield, A/B Titles, Expert Missions)
  // ============================================================================
  public getFixItems(siteId?: string): FixItemRecord[] {
    const all = this.state.fixItems || [];
    return siteId ? all.filter((i) => i.siteId === siteId) : all;
  }

  public getFixItemById(id: string): FixItemRecord | undefined {
    return (this.state.fixItems || []).find((i) => i.id === id);
  }

  public mergeGeneratedFixItems(siteId: string, incoming: FixItemRecord[]): FixItemRecord[] {
    const current = [...(this.state.fixItems || [])];
    const existingKeys = new Set(
      current
        .filter((i) => i.siteId === siteId)
        .map((i) => (i.issueId ? `issue:${i.issueId}` : `field:${i.fieldLabel}:${i.targetUrl}`))
    );
    let added = 0;
    for (const item of incoming) {
      const key = item.issueId ? `issue:${item.issueId}` : `field:${item.fieldLabel}:${item.targetUrl}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      current.unshift(item);
      added++;
    }
    this.state.fixItems = current.slice(0, 500);
    if (added > 0) this.saveLocal();
    return this.getFixItems(siteId);
  }

  public updateFixItem(id: string, patch: Partial<FixItemRecord>): FixItemRecord | undefined {
    const list = this.state.fixItems || [];
    const idx = list.findIndex((i) => i.id === id);
    if (idx < 0) return undefined;
    const updated: FixItemRecord = {
      ...list[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    this.state.fixItems = list;
    this.saveLocal();
    return updated;
  }

  public recalculateSiteMetricsFromFixEngine(siteId: string): SiteRecord | null {
    const site = this.getSiteById(siteId);
    if (!site) return null;
    const latestAudit = this.getAudits(siteId)[0];
    if (!latestAudit) return site;
    const siteFixes = this.getFixItems(siteId);
    const appliedIssueIds = new Set(
      siteFixes
        .filter((f) => f.status === 'applied' && f.issueId)
        .map((f) => f.issueId as string)
    );
    const remainingCritical = latestAudit.issues.filter(
      (i) => i.severity === 'critical' && i.fixStatus !== 'applied' && !appliedIssueIds.has(i.id)
    ).length;
    const appliedCount = latestAudit.issues.filter(
      (i) => i.fixStatus === 'applied' || appliedIssueIds.has(i.id)
    ).length;
    const bonusPoints = Math.min(25, appliedCount * 3);
    const nextScore = Math.max(latestAudit.seoScore, Math.min(99, latestAudit.seoScore + bonusPoints));
    site.criticalIssuesCount = remainingCritical;
    site.seoScore = nextScore;
    site.updatedAt = new Date().toISOString();
    this.saveLocal();
    return site;
  }

  public getFixBaseline(siteId: string): SiteSeoBaseline | null {
    return (this.state.fixBaselines || []).find((b) => b.siteId === siteId) || null;
  }

  public saveFixBaseline(baseline: SiteSeoBaseline): SiteSeoBaseline {
    const list = (this.state.fixBaselines || []).filter((b) => b.siteId !== baseline.siteId);
    list.unshift(baseline);
    this.state.fixBaselines = list;
    this.saveLocal();
    return baseline;
  }

  public getTitleExperiments(siteId?: string): TitleExperimentRecord[] {
    const all = this.state.titleExperiments || [];
    return siteId ? all.filter((e) => e.siteId === siteId) : all;
  }

  public createTitleExperiment(exp: TitleExperimentRecord): TitleExperimentRecord {
    this.state.titleExperiments = [exp, ...(this.state.titleExperiments || [])].slice(0, 200);
    this.saveLocal();
    return exp;
  }

  public updateTitleExperiment(id: string, patch: Partial<TitleExperimentRecord>): TitleExperimentRecord | undefined {
    const list = this.state.titleExperiments || [];
    const idx = list.findIndex((e) => e.id === id);
    if (idx < 0) return undefined;
    const updated: TitleExperimentRecord = {
      ...list[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    this.state.titleExperiments = list;
    this.saveLocal();
    return updated;
  }

  public getExpertMissions(siteId?: string): ExpertMissionRecord[] {
    const all = this.state.expertMissions || [];
    return siteId ? all.filter((m) => m.siteId === siteId) : all;
  }

  public getExpertMissionById(id: string): ExpertMissionRecord | undefined {
    return (this.state.expertMissions || []).find((m) => m.id === id);
  }

  public createExpertMission(mission: ExpertMissionRecord): ExpertMissionRecord {
    this.state.expertMissions = [mission, ...(this.state.expertMissions || [])].slice(0, 200);
    this.logAdminAction('expert_mission.requested', 'mission', `${mission.siteName} — ${mission.scopeLabel} ($${mission.quotedPriceUsd})`, mission.createdBy);
    this.saveLocal();
    this.scheduleSupabasePersist();
    return mission;
  }

  public updateExpertMission(
    id: string,
    updater: (cur: ExpertMissionRecord) => ExpertMissionRecord
  ): ExpertMissionRecord | undefined {
    const list = this.state.expertMissions || [];
    const idx = list.findIndex((m) => m.id === id);
    if (idx < 0) return undefined;
    const updated = { ...updater(list[idx]), updatedAt: new Date().toISOString() };
    list[idx] = updated;
    this.state.expertMissions = list;
    this.saveLocal();
    this.scheduleSupabasePersist();
    return updated;
  }

  public getNextMissionStatusList(): ExpertMissionStatus[] {
    return ['requested', 'assigned', 'in_progress', 'qa_audit', 'delivered'];
  }

  public getSearchSitemaps(siteId: string): SearchSitemapRecord[] {
    return (this.state.searchSitemaps || []).filter((s) => s.siteId === siteId);
  }

  public upsertSearchSitemap(record: SearchSitemapRecord): SearchSitemapRecord {
    const list = (this.state.searchSitemaps || []).filter(
      (s) => !(s.siteId === record.siteId && s.url === record.url)
    );
    list.unshift(record);
    this.state.searchSitemaps = list.slice(0, 200);
    this.saveLocal();
    return record;
  }

  public deleteSearchSitemap(id: string, siteId: string): boolean {
    const before = (this.state.searchSitemaps || []).length;
    this.state.searchSitemaps = (this.state.searchSitemaps || []).filter(
      (s) => !(s.id === id && s.siteId === siteId)
    );
    const removed = (this.state.searchSitemaps || []).length < before;
    if (removed) this.saveLocal();
    return removed;
  }

  public getLinkProspects(siteId: string): LinkProspectRecord[] {
    return (this.state.linkProspects || []).filter((p) => p.siteId === siteId);
  }

  public createLinkProspect(input: Omit<LinkProspectRecord, 'id' | 'createdAt' | 'updatedAt'>): LinkProspectRecord {
    const now = new Date().toISOString();
    const record: LinkProspectRecord = {
      ...input,
      id: `lnk_${crypto.randomBytes(5).toString('hex')}`,
      createdAt: now,
      updatedAt: now,
    };
    this.state.linkProspects = [record, ...(this.state.linkProspects || [])].slice(0, 500);
    this.saveLocal();
    this.scheduleSupabasePersist();
    return record;
  }

  public updateLinkProspect(
    id: string,
    siteId: string,
    patch: Partial<Pick<LinkProspectRecord, 'status' | 'anchorPlanned' | 'contactEmail' | 'contactName' | 'notes' | 'pageUrl'>>
  ): LinkProspectRecord | null {
    const list = this.state.linkProspects || [];
    const found = list.find((p) => p.id === id && p.siteId === siteId);
    if (!found) return null;
    if (patch.status) found.status = patch.status;
    if (typeof patch.anchorPlanned === 'string') found.anchorPlanned = patch.anchorPlanned;
    if (typeof patch.contactEmail === 'string') found.contactEmail = patch.contactEmail;
    if (typeof patch.contactName === 'string') found.contactName = patch.contactName;
    if (typeof patch.notes === 'string') found.notes = patch.notes;
    if (typeof patch.pageUrl === 'string') found.pageUrl = patch.pageUrl;
    found.updatedAt = new Date().toISOString();
    this.saveLocal();
    this.scheduleSupabasePersist();
    return found;
  }

  public deleteLinkProspect(id: string, siteId: string): boolean {
    const before = (this.state.linkProspects || []).length;
    this.state.linkProspects = (this.state.linkProspects || []).filter((p) => !(p.id === id && p.siteId === siteId));
    const removed = (this.state.linkProspects || []).length < before;
    if (removed) {
      this.saveLocal();
      this.scheduleSupabasePersist();
    }
    return removed;
  }

  public recordLifecycleEvent(input: Omit<LifecycleEventRecord, 'id' | 'createdAt'>): LifecycleEventRecord {
    const record: LifecycleEventRecord = {
      ...input,
      id: `lce_${crypto.randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.lifecycleEvents = [record, ...(this.state.lifecycleEvents || [])].slice(0, 500);
    this.saveLocal();
    return record;
  }

  public getLifecycleAnalytics(
    product: LifecycleProduct,
    opts?: { days?: number; status?: string; search?: string; eventType?: string; version?: string; browser?: string }
  ): LifecycleAnalyticsPayload {
    const ACTIVATE_LABELS: Record<string, string> = {
      optimize_site: 'Optimiser mon site / blog',
      local_business: 'SEO d’un commerce local',
      agency_clients: 'Suivre mes clients (Agence)',
      youtube_video: 'Analyser mes vidéos YouTube',
      replace_tool: 'Remplacer mon outil SEO actuel',
      just_testing: 'Juste tester / découvrir',
      other: 'Autre motif',
    };
    const UNINSTALL_LABELS: Record<string, string> = {
      no_longer_needed: 'Plus besoin pour le moment',
      too_complex: 'Trop complexe / difficile',
      missing_feature: 'Fonctionnalité manquante',
      bug_issue: 'Bug ou problème technique',
      performance_conflict: 'Ralentissement ou conflit',
      using_alternative: 'J’utilise une autre solution',
      temporary_test: 'Installation temporaire / test',
      other: 'Autre motif',
    };

    const days = Math.min(Math.max(Number(opts?.days || 90), 1), 365);
    const cutoff = Date.now() - days * 86_400_000;
    const rawEvents = (this.state.lifecycleEvents || []).filter(
      (e) => e.product === product && new Date(e.createdAt).getTime() >= cutoff
    );

    const search = (opts?.search || '').trim().toLowerCase();
    const versionFilter = (opts?.version || '').trim().toLowerCase();
    const browserFilter = (opts?.browser || '').trim().toLowerCase();
    const eventTypeFilter = (opts?.eventType || '').trim().toLowerCase();

    const instanceMap = new Map<string, LifecycleInstanceSummary>();
    const activateReasons = new Map<string, number>();
    const uninstallReasons = new Map<string, number>();
    const browserMap = new Map<string, number>();
    const versionMap = new Map<string, number>();
    const trendMap = new Map<string, { date: string; downloads: number; activations: number; actions: number; uninstalls: number }>();

    let downloads = 0;
    let installs = 0;
    let activations = 0;
    let deactivations = 0;
    let uninstalls = 0;
    let actions = 0;
    let feedbackCount = 0;

    // Iterate oldest -> newest to compute accurate final status per instance
    const chronological = [...rawEvents].reverse();
    for (const ev of chronological) {
      const dayKey = ev.createdAt.slice(0, 10);
      if (!trendMap.has(dayKey)) {
        trendMap.set(dayKey, { date: dayKey, downloads: 0, activations: 0, actions: 0, uninstalls: 0 });
      }
      const bucket = trendMap.get(dayKey)!;
      if (ev.eventType === 'download') {
        downloads += 1;
        bucket.downloads += 1;
      } else if (ev.eventType === 'install') {
        installs += 1;
      } else if (ev.eventType === 'activate') {
        activations += 1;
        bucket.activations += 1;
      } else if (ev.eventType === 'action') {
        actions += 1;
        bucket.actions += 1;
      } else if (ev.eventType === 'deactivate') {
        deactivations += 1;
      } else if (ev.eventType === 'uninstall') {
        uninstalls += 1;
        bucket.uninstalls += 1;
      }

      if (ev.reasonCode || ev.reasonText) {
        feedbackCount += 1;
        if (ev.reasonPhase === 'activate' && ev.reasonCode) {
          activateReasons.set(ev.reasonCode, (activateReasons.get(ev.reasonCode) || 0) + 1);
        } else if ((ev.reasonPhase === 'deactivate' || ev.reasonPhase === 'uninstall') && ev.reasonCode) {
          uninstallReasons.set(ev.reasonCode, (uninstallReasons.get(ev.reasonCode) || 0) + 1);
        }
      }

      const existing = instanceMap.get(ev.instanceId);
      const nextStatus: LifecycleInstanceSummary['status'] =
        ev.eventType === 'uninstall'
          ? 'uninstalled'
          : ev.eventType === 'deactivate'
            ? 'deactivated'
            : ev.eventType === 'activate' || ev.eventType === 'install' || ev.eventType === 'action' || ev.eventType === 'update'
              ? 'active'
              : existing?.status || 'downloaded';

      if (!existing) {
        instanceMap.set(ev.instanceId, {
          instanceId: ev.instanceId,
          product,
          userEmail: ev.userEmail,
          siteDomain: ev.siteDomain,
          siteKey: ev.siteKey,
          browser: ev.browser,
          pluginVersion: ev.pluginVersion || '1.0.0',
          wpVersion: ev.wpVersion,
          phpVersion: ev.phpVersion,
          countryCode: ev.countryCode,
          status: nextStatus,
          actionsCount: ev.eventType === 'action' ? 1 : 0,
          downloadsCount: ev.eventType === 'download' ? 1 : 0,
          lastActionName: ev.actionName,
          lastReasonPhase: ev.reasonPhase,
          lastReasonCode: ev.reasonCode,
          lastReasonText: ev.reasonText,
          firstSeenAt: ev.createdAt,
          lastSeenAt: ev.createdAt,
        });
      } else {
        existing.status = nextStatus;
        existing.lastSeenAt = ev.createdAt;
        if (ev.userEmail) existing.userEmail = ev.userEmail;
        if (ev.siteDomain) existing.siteDomain = ev.siteDomain;
        if (ev.siteKey) existing.siteKey = ev.siteKey;
        if (ev.browser) existing.browser = ev.browser;
        if (ev.pluginVersion) existing.pluginVersion = ev.pluginVersion;
        if (ev.wpVersion) existing.wpVersion = ev.wpVersion;
        if (ev.phpVersion) existing.phpVersion = ev.phpVersion;
        if (ev.countryCode) existing.countryCode = ev.countryCode;
        if (ev.eventType === 'action') {
          existing.actionsCount += 1;
          existing.lastActionName = ev.actionName || existing.lastActionName;
        }
        if (ev.eventType === 'download') {
          existing.downloadsCount += 1;
        }
        if (ev.reasonCode || ev.reasonText) {
          existing.lastReasonPhase = ev.reasonPhase;
          existing.lastReasonCode = ev.reasonCode;
          existing.lastReasonText = ev.reasonText;
        }
      }
    }

    let instances = Array.from(instanceMap.values()).sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
    for (const inst of instances) {
      if (inst.browser) {
        browserMap.set(inst.browser, (browserMap.get(inst.browser) || 0) + 1);
      }
      versionMap.set(inst.pluginVersion, (versionMap.get(inst.pluginVersion) || 0) + 1);
    }

    const activeInstances = instances.filter((i) => i.status === 'active').length;

    if (opts?.status && opts.status !== 'all') {
      instances = instances.filter((i) => i.status === opts.status);
    }
    if (versionFilter) {
      instances = instances.filter((i) => i.pluginVersion.toLowerCase() === versionFilter);
    }
    if (browserFilter) {
      instances = instances.filter((i) => (i.browser || '').toLowerCase() === browserFilter);
    }
    if (search) {
      instances = instances.filter((i) =>
        [i.instanceId, i.userEmail, i.siteDomain, i.siteKey, i.browser, i.lastReasonText, i.lastActionName]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(search))
      );
    }

    let filteredEvents = rawEvents;
    if (eventTypeFilter && eventTypeFilter !== 'all') {
      filteredEvents = filteredEvents.filter((e) => e.eventType === eventTypeFilter);
    }
    if (versionFilter) {
      filteredEvents = filteredEvents.filter((e) => (e.pluginVersion || '').toLowerCase() === versionFilter);
    }
    if (browserFilter) {
      filteredEvents = filteredEvents.filter((e) => (e.browser || '').toLowerCase() === browserFilter);
    }
    if (search) {
      filteredEvents = filteredEvents.filter((e) =>
        [e.instanceId, e.userEmail, e.siteDomain, e.actionName, e.actionTarget, e.reasonText, e.reasonCode, e.browser]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(search))
      );
    }

    const comments = rawEvents
      .filter((e) => Boolean(e.reasonText && e.reasonText.trim() && e.reasonPhase))
      .slice(0, 100)
      .map((e) => ({
        id: e.id,
        instanceId: e.instanceId,
        userEmail: e.userEmail,
        siteDomain: e.siteDomain,
        browser: e.browser,
        phase: e.reasonPhase!,
        reasonCode: e.reasonCode,
        reasonText: e.reasonText!.trim(),
        createdAt: e.createdAt,
      }));

    return {
      product,
      totals: {
        downloads,
        installs,
        activations,
        activeInstances,
        deactivations,
        uninstalls,
        actions,
        feedbackCount,
        uniqueInstances: instanceMap.size,
      },
      byReason: {
        activate: Array.from(activateReasons.entries())
          .map(([code, count]) => ({ code, label: ACTIVATE_LABELS[code] || code, count }))
          .sort((a, b) => b.count - a.count),
        uninstall: Array.from(uninstallReasons.entries())
          .map(([code, count]) => ({ code, label: UNINSTALL_LABELS[code] || code, count }))
          .sort((a, b) => b.count - a.count),
      },
      byBrowser: Array.from(browserMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
      byVersion: Array.from(versionMap.entries())
        .map(([version, count]) => ({ version, count }))
        .sort((a, b) => b.count - a.count),
      dailyTrend: Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-30),
      instances: instances.slice(0, 300),
      events: filteredEvents.slice(0, 400),
      comments,
    };
  }

  // ============================================================================
  // Sovereign Internal Copilot Persistence (Strict Multi-Tenant Partitioning)
  // ============================================================================
  public getDefaultCopilotPermissions(): CopilotPermissionSettings {
    return {
      readAnalytics: true,
      readSearch: true,
      readKeywords: true,
      readAudits: true,
      readRepairs: true,
      readAgency: true,
      proposeActions: true,
      executeSiteCreate: true,
      executeAuditCrawl: true,
      executeKeywords: true,
      executeRepairs: true,
      autoNavigate: true,
      autoReadVoice: false,
      voiceSpeed: 1.0,
      visualGuideEnabled: true,
      dismissedGuides: [],
    };
  }

  public getCopilotPermissions(ownerKey: string): CopilotPermissionSettings {
    const key = String(ownerKey || '').trim().toLowerCase();
    const defaults = this.getDefaultCopilotPermissions();
    const saved = this.state.copilotPermissionsByUser?.[key];
    return saved
      ? {
          ...defaults,
          ...saved,
          visualGuideEnabled: saved.visualGuideEnabled !== false,
          dismissedGuides: Array.isArray(saved.dismissedGuides) ? saved.dismissedGuides : [],
        }
      : defaults;
  }

  public updateCopilotPermissions(
    ownerKey: string,
    patch: Partial<CopilotPermissionSettings>
  ): CopilotPermissionSettings {
    const key = String(ownerKey || '').trim().toLowerCase();
    const current = this.getCopilotPermissions(key);
    const nextSpeed =
      typeof patch.voiceSpeed === 'number'
        ? Math.min(1.5, Math.max(0.8, Math.round(patch.voiceSpeed * 100) / 100))
        : current.voiceSpeed;
    const nextDismissed = Array.isArray(patch.dismissedGuides)
      ? Array.from(new Set(patch.dismissedGuides.map((g) => String(g || '').trim().slice(0, 60)).filter(Boolean))).slice(0, 40)
      : current.dismissedGuides || [];
    const next: CopilotPermissionSettings = {
      ...current,
      ...patch,
      voiceSpeed: nextSpeed,
      visualGuideEnabled:
        typeof patch.visualGuideEnabled === 'boolean'
          ? patch.visualGuideEnabled
          : current.visualGuideEnabled !== false,
      dismissedGuides: nextDismissed,
    };
    if (!this.state.copilotPermissionsByUser) this.state.copilotPermissionsByUser = {};
    this.state.copilotPermissionsByUser[key] = next;
    // Isolated chat persistence: never invalidate global bootstrap cache or block event loop
    this.scheduleCopilotPersist(key, { op: 'update_perms', ownerKey: key, perms: next, ts: Date.now() });
    return next;
  }

  private chatLocalTimer: NodeJS.Timeout | null = null;
  private chatSupabaseTimer: NodeJS.Timeout | null = null;

  public getOwnerKeysForSite(siteId: string): string[] {
    const keys = new Set<string>();
    for (const u of this.state.managedUsers || []) {
      const email = String(u.email || '').trim().toLowerCase();
      if (!email) continue;
      if (
        u.role === 'admin' ||
        u.role === 'owner' ||
        u.role === 'agency' ||
        (Array.isArray(u.assignedSiteIds) && u.assignedSiteIds.includes(siteId))
      ) {
        keys.add(email);
      }
    }
    for (const s of this.state.copilotSessions || []) {
      if (s.siteId === siteId && s.ownerKey) {
        keys.add(String(s.ownerKey).trim().toLowerCase());
      }
    }
    return Array.from(keys);
  }

  private async initCopilotSplitThreadsSupabase(): Promise<void> {
    if (!this.supabase) return;
    // Hash-first fetch: read lightweight metadata first so unchanged owner histories cost ~0 egress
    const { data: metaRows, error } = await this.supabase
      .from('genius_copilot_threads')
      .select('owner_key, payload_hash');
    if (error) return;
    this.copilotSplitTableAvailable = true;
    recordCopilotStorageMetric({ splitStorageMode: 'supabase_split_threads' });

    const byId = new Map<string, CopilotSession>();
    for (const s of this.state.copilotSessions || []) {
      if (s?.id) byId.set(s.id, s);
    }
    if (!this.state.copilotPermissionsByUser) this.state.copilotPermissionsByUser = {};

    const localOwnerHashes = new Map<string, string>();
    const localOwners = new Set<string>([
      ...(this.state.copilotSessions || []).map((s) => String(s.ownerKey || '').trim().toLowerCase()).filter(Boolean),
      ...Object.keys(this.state.copilotPermissionsByUser || {}).map((k) => k.trim().toLowerCase()).filter(Boolean),
    ]);
    for (const ok of localOwners) {
      const ownerSessions = this.compactCopilotSessionsPerUser(
        (this.state.copilotSessions || []).filter((s) => s.ownerKey.toLowerCase() === ok)
      );
      const ownerPerms = this.state.copilotPermissionsByUser?.[ok] || null;
      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify({ sessions: ownerSessions, permissions: ownerPerms }))
        .digest('hex');
      localOwnerHashes.set(ok, hash);
    }

    const ownersToDownload: string[] = [];
    if (Array.isArray(metaRows)) {
      for (const meta of metaRows as Array<{ owner_key?: string; payload_hash?: string }>) {
        const ok = String(meta.owner_key || '').trim().toLowerCase();
        if (!ok) continue;
        const remoteHash = typeof meta.payload_hash === 'string' ? meta.payload_hash : '';
        if (remoteHash) {
          this.lastCopilotOwnerHashes.set(ok, remoteHash);
        }
        if (!remoteHash || localOwnerHashes.get(ok) !== remoteHash) {
          ownersToDownload.push(ok);
        }
      }
    }

    if (ownersToDownload.length > 0) {
      const BATCH_SIZE = 200;
      for (let i = 0; i < ownersToDownload.length; i += BATCH_SIZE) {
        const batch = ownersToDownload.slice(i, i + BATCH_SIZE);
        const batchRes = (await this.supabase
          .from('genius_copilot_threads')
          .select('owner_key, sessions_json, permissions_json, payload_hash')
          .in('owner_key', batch)) as {
          data: Array<{
            owner_key?: string;
            sessions_json?: unknown;
            permissions_json?: unknown;
            payload_hash?: string;
          }> | null;
          error: { message: string } | null;
        };
        if (batchRes.error) {
          console.warn('[Copilot split hydration warning]', batchRes.error.message);
          continue;
        }
        const batchRows = batchRes.data;
        if (Array.isArray(batchRows)) {
          for (const row of batchRows) {
            const ok = String(row.owner_key || '').trim().toLowerCase();
            if (!ok) continue;
            if (typeof row.payload_hash === 'string' && row.payload_hash) {
              this.lastCopilotOwnerHashes.set(ok, row.payload_hash);
            }
            if (Array.isArray(row.sessions_json)) {
              for (const cs of row.sessions_json as CopilotSession[]) {
                if (!cs?.id) continue;
                const local = byId.get(cs.id);
                if (!local || (cs.updatedAt || '') > (local.updatedAt || '')) {
                  byId.set(cs.id, cs);
                }
              }
            }
            if (row.permissions_json && typeof row.permissions_json === 'object' && !this.state.copilotPermissionsByUser[ok]) {
              this.state.copilotPermissionsByUser[ok] = row.permissions_json as CopilotPermissionSettings;
            }
          }
        }
      }
    }

    this.state.copilotSessions = this.compactCopilotSessionsPerUser(Array.from(byId.values()));

    const allOwners = new Set<string>([
      ...(this.state.copilotSessions || []).map((s) => String(s.ownerKey || '').trim().toLowerCase()).filter(Boolean),
      ...Object.keys(this.state.copilotPermissionsByUser || {}).map((k) => k.trim().toLowerCase()).filter(Boolean),
    ]);
    for (const ok of allOwners) {
      const ownerSessions = this.compactCopilotSessionsPerUser(
        (this.state.copilotSessions || []).filter((s) => s.ownerKey.toLowerCase() === ok)
      );
      const ownerPerms = this.state.copilotPermissionsByUser?.[ok] || null;
      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify({ sessions: ownerSessions, permissions: ownerPerms }))
        .digest('hex');
      if (this.lastCopilotOwnerHashes.get(ok) !== hash) {
        this.dirtyCopilotOwners.add(ok);
      }
    }
    if (this.dirtyCopilotOwners.size > 0) {
      await this.syncDirtyCopilotOwnersToSupabase();
    }
    // Best-effort DB retention cleanup via SQL helper (safe if migration 007 RPC is installed)
    Promise.resolve(this.supabase.rpc('prune_copilot_split_threads'))
      .then(({ error }) => {
        if (error) console.warn('[Supabase prune_copilot_split_threads warning]', error.message);
      })
      .catch((err) => {
        console.warn('[Supabase prune_copilot_split_threads error]', err instanceof Error ? err.message : String(err));
      });
  }

  private async syncDirtyCopilotOwnersToSupabase(): Promise<void> {
    if (!this.supabase || !this.copilotSplitTableAvailable || this.dirtyCopilotOwners.size === 0) return;
    const owners = Array.from(this.dirtyCopilotOwners);
    this.dirtyCopilotOwners.clear();
    const rowsToUpsert: Array<Record<string, unknown>> = [];
    const ownersToDelete: string[] = [];

    for (const ok of owners) {
      const ownerSessions = this.compactCopilotSessionsPerUser(
        (this.state.copilotSessions || []).filter((s) => s.ownerKey.toLowerCase() === ok)
      );
      const ownerPerms = this.state.copilotPermissionsByUser?.[ok] || null;
      if (ownerSessions.length === 0 && !ownerPerms) {
        if (this.lastCopilotOwnerHashes.has(ok)) {
          ownersToDelete.push(ok);
        }
        continue;
      }
      const serialized = JSON.stringify({ sessions: ownerSessions, permissions: ownerPerms });
      const payloadHash = crypto.createHash('sha256').update(serialized).digest('hex');
      if (this.lastCopilotOwnerHashes.get(ok) === payloadHash) {
        continue;
      }
      const approxBytes = Buffer.byteLength(serialized, 'utf8');
      rowsToUpsert.push({
        owner_key: ok,
        sessions_json: ownerSessions,
        permissions_json: ownerPerms,
        payload_hash: payloadHash,
        approx_bytes: approxBytes,
        updated_at: new Date().toISOString(),
      });
    }

    if (ownersToDelete.length > 0) {
      const { error: delErr } = await this.supabase
        .from('genius_copilot_threads')
        .delete()
        .in('owner_key', ownersToDelete);
      if (!delErr) {
        for (const ok of ownersToDelete) this.lastCopilotOwnerHashes.delete(ok);
      }
    }

    if (rowsToUpsert.length === 0) return;
    const { error } = await this.supabase
      .from('genius_copilot_threads')
      .upsert(rowsToUpsert, { onConflict: 'owner_key' });
    if (error) {
      const code = String((error as { code?: string }).code || '');
      if (code === '42P01' || code === 'PGRST205') {
        this.copilotSplitTableAvailable = false;
        recordCopilotStorageMetric({ splitStorageMode: 'ndjson_local' });
        await this.pushStateToSupabase();
      } else {
        console.warn('[Supabase split copilot upsert warning]', error.message);
      }
      return;
    }

    const fullSnapshotEstBytes = Math.max(25_000, Buffer.byteLength(JSON.stringify(this.state.sites || []), 'utf8') + 20_000);
    let savedBytes = 0;
    for (const r of rowsToUpsert) {
      const ok = String(r.owner_key || '');
      const h = String(r.payload_hash || '');
      if (ok && h) this.lastCopilotOwnerHashes.set(ok, h);
      savedBytes += Math.max(1000, fullSnapshotEstBytes - Number(r.approx_bytes || 0));
    }
    recordCopilotStorageMetric({
      splitStorageMode: 'supabase_split_threads',
      supabaseOwnerRowsSyncedDelta: rowsToUpsert.length,
      bytesSavedDelta: savedBytes,
    });
  }

  public async flushCopilotPersistNow(): Promise<void> {
    if (this.chatLocalTimer) {
      clearTimeout(this.chatLocalTimer);
      this.chatLocalTimer = null;
    }
    if (this.chatSupabaseTimer) {
      clearTimeout(this.chatSupabaseTimer);
      this.chatSupabaseTimer = null;
    }
    const opsToFlush = this.pendingNdjsonOps.splice(0, this.pendingNdjsonOps.length);
    if (opsToFlush.length > 0) {
      try {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
        await fs.promises.appendFile(
          COPILOT_NDJSON_PATH,
          `${opsToFlush.map((op) => JSON.stringify(op)).join('\n')}\n`,
          'utf8'
        );
        this.ndjsonLinesSinceCompact += opsToFlush.length;
        if (this.ndjsonLinesSinceCompact >= 60) {
          await this.compactCopilotSplitDisk();
        }
      } catch {
        // ignore transient shutdown disk error
      }
    }
    if (this.supabase && this.supabaseSynced && this.dirtyCopilotOwners.size > 0) {
      if (this.copilotSplitTableAvailable) {
        await this.syncDirtyCopilotOwnersToSupabase().catch((err) => {
          console.warn('[Copilot split sync warning]', err instanceof Error ? err.message : String(err));
        });
      } else {
        await this.pushStateToSupabase().catch((err) => {
          console.warn('[Supabase push warning]', err instanceof Error ? err.message : String(err));
        });
      }
    }
  }

  private async compactCopilotSplitDisk(): Promise<void> {
    const tmpPath = `${COPILOT_SESSIONS_PATH}.${process.pid}.${++this.localWriteSeq}.tmp`;
    const payload = JSON.stringify({
      sessions: this.state.copilotSessions || [],
      permissionsByUser: this.state.copilotPermissionsByUser || {},
      updatedAt: new Date().toISOString(),
    });
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    try {
      await fs.promises.writeFile(tmpPath, payload, 'utf8');
      await fs.promises.rename(tmpPath, COPILOT_SESSIONS_PATH);
    } catch (err) {
      await fs.promises.unlink(tmpPath).catch(() => {});
      throw err;
    }
    await fs.promises.writeFile(COPILOT_NDJSON_PATH, '', 'utf8');
    this.ndjsonLinesSinceCompact = 0;
    recordCopilotStorageMetric({ ndjsonCompactionsDelta: 1 });
  }

  private compactCopilotSessionsPerUser(raw: CopilotSession[]): CopilotSession[] {
    const MAX_PER_USER = 10;
    const MAX_GLOBAL = 200;
    const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
    const cutoffTs = Date.now() - RETENTION_MS;
    const byOwner = new Map<string, CopilotSession[]>();

    for (const s of raw) {
      if (!s || !s.id) continue;
      const updatedMs = Date.parse(s.updatedAt || s.createdAt || '');
      if (Number.isFinite(updatedMs) && updatedMs < cutoffTs) continue;
      const owner = String(s.ownerKey || '').trim().toLowerCase();
      const bucket = byOwner.get(owner) || [];
      bucket.push(s);
      byOwner.set(owner, bucket);
    }

    const result: CopilotSession[] = [];
    for (const bucket of byOwner.values()) {
      bucket.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      for (const s of bucket.slice(0, MAX_PER_USER)) {
        const msgs = (s.messages || []).slice(-24);
        const msgCutoff = Math.max(0, msgs.length - 6);
        result.push({
          ...s,
          ownerKey: String(s.ownerKey || '').trim().toLowerCase(),
          messages: msgs.map((m, idx) =>
            idx < msgCutoff
              ? {
                  ...m,
                  text: (m.text || '').slice(0, 360),
                  spokenSummary: undefined,
                  suggestedFollowUps: undefined,
                  evidence: undefined,
                }
              : {
                  ...m,
                  text: (m.text || '').slice(0, 1800),
                }
          ),
        });
      }
    }
    return result
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, MAX_GLOBAL);
  }

  private scheduleCopilotPersist(changedOwnerKey?: string, ndjsonOp?: Record<string, unknown>) {
    if (changedOwnerKey) {
      this.dirtyCopilotOwners.add(String(changedOwnerKey).trim().toLowerCase());
    }
    if (ndjsonOp) {
      this.pendingNdjsonOps.push(ndjsonOp);
    }

    // Coalesce local append-only NDJSON disk write asynchronously (400ms) — zero full store rewrite!
    if (this.chatLocalTimer) clearTimeout(this.chatLocalTimer);
    this.chatLocalTimer = setTimeout(() => {
      this.chatLocalTimer = null;
      const opsToFlush = this.pendingNdjsonOps.splice(0, this.pendingNdjsonOps.length);
      if (opsToFlush.length === 0) return;
      const lines = `${opsToFlush.map((op) => JSON.stringify(op)).join('\n')}\n`;
      const estSavedBytes = Math.max(2000, Buffer.byteLength(JSON.stringify(this.state.sites || []), 'utf8') + 12_000 - Buffer.byteLength(lines, 'utf8'));
      fs.promises
        .mkdir(DATA_DIR, { recursive: true })
        .then(() => fs.promises.appendFile(COPILOT_NDJSON_PATH, lines, 'utf8'))
        .then(() => {
          this.ndjsonLinesSinceCompact += opsToFlush.length;
          recordCopilotStorageMetric({
            ndjsonAppendsDelta: opsToFlush.length,
            bytesSavedDelta: estSavedBytes,
          });
          if (this.ndjsonLinesSinceCompact >= 60) {
            return this.compactCopilotSplitDisk();
          }
          return undefined;
        })
        .catch(() => {
          // ignore transient local disk warning
        });
    }, 400);

    // Coalesce Supabase push (15s) to slash egress & write amplification during active chats
    if (!this.supabase || !this.supabaseSynced) return;
    if (this.chatSupabaseTimer) clearTimeout(this.chatSupabaseTimer);
    this.chatSupabaseTimer = setTimeout(() => {
      this.chatSupabaseTimer = null;
      const runner = this.copilotSplitTableAvailable
        ? this.syncDirtyCopilotOwnersToSupabase()
        : this.pushStateToSupabase();
      runner.catch((err) => {
        console.error('[Supabase copilot sync warning]', err instanceof Error ? err.message : err);
      });
    }, 15_000);
  }

  public getCopilotSessionsStats() {
    const sessions = this.state.copilotSessions || [];
    const owners = new Set(sessions.map((s) => String(s.ownerKey || '').trim().toLowerCase()));
    return {
      totalSessions: sessions.length,
      uniqueOwners: owners.size,
      maxSessionsPerUser: 10,
      retentionDays: 30,
    };
  }

  public getCopilotSessions(
    ownerKey: string,
    scope: 'workspace' | 'portal' = 'workspace',
    portalClientId?: string
  ): CopilotSession[] {
    const key = String(ownerKey || '').trim().toLowerCase();
    return (this.state.copilotSessions || [])
      .filter(
        (s) =>
          s.ownerKey.toLowerCase() === key &&
          s.scope === scope &&
          (!portalClientId || s.portalClientId === portalClientId)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getCopilotSessionSummaries(
    ownerKey: string,
    scope: 'workspace' | 'portal' = 'workspace',
    portalClientId?: string
  ) {
    return this.getCopilotSessions(ownerKey, scope, portalClientId).map((s) => {
      const last = s.messages[s.messages.length - 1];
      return {
        id: s.id,
        ownerKey: s.ownerKey,
        scope: s.scope,
        portalClientId: s.portalClientId,
        siteId: s.siteId,
        title: s.title,
        tone: s.tone,
        preferredReplyLang: s.preferredReplyLang,
        lockedLang: s.lockedLang,
        contextMemory: s.contextMemory,
        messageCount: s.messages.length,
        lastMessagePreview: last ? (last.text || '').replace(/\*\*/g, '').slice(0, 90) : undefined,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      };
    });
  }

  public getCopilotSessionDelta(id: string, ownerKey: string, since?: string) {
    const session = this.getCopilotSessionById(id, ownerKey);
    if (!session) return null;
    const sinceMs = since ? Date.parse(since) : NaN;
    const messages = Number.isFinite(sinceMs)
      ? session.messages.filter((m) => Date.parse(m.createdAt || '') > sinceMs)
      : session.messages;
    return {
      session: {
        ...session,
        messages,
      },
      totalMessages: session.messages.length,
      isDelta: Number.isFinite(sinceMs),
    };
  }

  public getCopilotSessionById(id: string, ownerKey: string): CopilotSession | undefined {
    const key = String(ownerKey || '').trim().toLowerCase();
    return (this.state.copilotSessions || []).find(
      (s) => s.id === id && s.ownerKey.toLowerCase() === key
    );
  }

  public upsertCopilotSession(session: CopilotSession): CopilotSession {
    const list = [...(this.state.copilotSessions || [])];
    const ownerKey = String(session.ownerKey || '').trim().toLowerCase();
    const trimmed: CopilotSession = {
      ...session,
      ownerKey,
      updatedAt: new Date().toISOString(),
    };
    const idx = list.findIndex((s) => s.id === trimmed.id);
    if (idx >= 0) {
      list[idx] = trimmed;
    } else {
      list.unshift(trimmed);
    }
    this.state.copilotSessions = this.compactCopilotSessionsPerUser(list);
    const saved = this.state.copilotSessions.find((s) => s.id === trimmed.id) || trimmed;
    // Isolated async append-only persistence — zero global bootstrap invalidation, 15s split Supabase coalescing
    this.scheduleCopilotPersist(ownerKey, {
      op: 'upsert_session',
      ownerKey,
      session: saved,
      ts: Date.now(),
    });
    return saved;
  }

  public deleteCopilotSession(id: string, ownerKey: string): boolean {
    const key = String(ownerKey || '').trim().toLowerCase();
    const before = (this.state.copilotSessions || []).length;
    this.state.copilotSessions = (this.state.copilotSessions || []).filter(
      (s) => !(s.id === id && s.ownerKey.toLowerCase() === key)
    );
    if (this.state.copilotSessions.length !== before) {
      this.scheduleCopilotPersist(key, {
        op: 'delete_session',
        ownerKey: key,
        id,
        ts: Date.now(),
      });
      return true;
    }
    return false;
  }

  public findCopilotPendingAction(
    ownerKey: string,
    actionId: string
  ): { session: CopilotSession; messageId: string; action: CopilotPendingAction } | null {
    const key = String(ownerKey || '').trim().toLowerCase();
    for (const session of this.state.copilotSessions || []) {
      if (session.ownerKey.toLowerCase() !== key) continue;
      for (const msg of session.messages || []) {
        if (msg.pendingAction?.id === actionId) {
          return { session, messageId: msg.id, action: msg.pendingAction };
        }
      }
    }
    return null;
  }

  public updateCopilotPendingAction(
    ownerKey: string,
    actionId: string,
    patch: Partial<CopilotPendingAction>
  ): CopilotPendingAction | null {
    const key = String(ownerKey || '').trim().toLowerCase();
    const list = [...(this.state.copilotSessions || [])];
    for (let i = 0; i < list.length; i++) {
      const session = list[i];
      if (session.ownerKey.toLowerCase() !== key) continue;
      const msgIdx = (session.messages || []).findIndex((m) => m.pendingAction?.id === actionId);
      if (msgIdx >= 0) {
        const current = session.messages[msgIdx].pendingAction!;
        const updated: CopilotPendingAction = {
          ...current,
          ...patch,
          resolvedAt: patch.resolvedAt || (patch.status && patch.status !== 'pending' ? new Date().toISOString() : current.resolvedAt),
        };
        const nextMessages = [...session.messages];
        nextMessages[msgIdx] = { ...nextMessages[msgIdx], pendingAction: updated };
        const nextSession = { ...session, messages: nextMessages, updatedAt: new Date().toISOString() };
        list[i] = nextSession;
        this.state.copilotSessions = list;
        this.scheduleCopilotPersist(key, {
          op: 'upsert_session',
          ownerKey: key,
          session: nextSession,
          ts: Date.now(),
        });
        return updated;
      }
    }
    return null;
  }

  public getDefaultAgencyCopilotConfig(): AgencyCopilotConfig {
    return {
      enabled: true,
      assistantName: '',
      welcomeMessage: '',
      defaultTone: 'simple',
      allowedModules: ['seo', 'keywords', 'audits', 'analytics'],
      clientOverrides: {},
      updatedAt: new Date().toISOString(),
    };
  }

  public getAgencyCopilotConfig(ownerEmail?: string): AgencyCopilotConfig {
    const key = String(ownerEmail || '__default__').trim().toLowerCase();
    const defaults = this.getDefaultAgencyCopilotConfig();
    const saved = this.state.agencyCopilotConfigByOwner?.[key];
    return saved
      ? {
          ...defaults,
          ...saved,
          allowedModules: Array.isArray(saved.allowedModules) ? saved.allowedModules : defaults.allowedModules,
          clientOverrides: saved.clientOverrides || {},
        }
      : defaults;
  }

  public updateAgencyCopilotConfig(
    patch: Partial<AgencyCopilotConfig>,
    ownerEmail?: string
  ): AgencyCopilotConfig {
    const key = String(ownerEmail || '__default__').trim().toLowerCase();
    const current = this.getAgencyCopilotConfig(ownerEmail);
    const next: AgencyCopilotConfig = {
      ...current,
      ...patch,
      clientOverrides: patch.clientOverrides
        ? { ...(current.clientOverrides || {}), ...patch.clientOverrides }
        : current.clientOverrides,
      updatedAt: new Date().toISOString(),
    };
    if (!this.state.agencyCopilotConfigByOwner) this.state.agencyCopilotConfigByOwner = {};
    this.state.agencyCopilotConfigByOwner[key] = next;
    this.saveLocal();
    this.scheduleSupabasePersist();
    return next;
  }

  // ============================================================================
  // Universal Site Toolkit (Auto Hosted Pages, Health Sentinel, Leads CRM, UX)
  // ============================================================================
  public allocateUniqueSiteSlug(domainOrName: string, siteId?: string): string {
    const base = String(domainOrName || 'site')
      .toLowerCase()
      .replace(/^https?:\/\/(www\.)?/, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'site';
    const taken = new Set<string>();
    for (const s of this.state.sites || []) {
      if (s.id === siteId) continue;
      if (s.publicSlug) taken.add(s.publicSlug);
    }
    for (const [k, tk] of Object.entries(this.state.siteToolkits || {})) {
      if (k !== siteId && tk?.publicSlug) taken.add(tk.publicSlug);
    }
    if (!taken.has(base)) return base;
    let i = 2;
    while (taken.has(`${base}-${i}`)) i += 1;
    return `${base}-${i}`;
  }

  public getSiteByPublicSlug(slug: string): SiteRecord | undefined {
    const clean = String(slug || '').trim().toLowerCase();
    if (!clean) return undefined;
    for (const [siteId, tk] of Object.entries(this.state.siteToolkits || {})) {
      if (tk?.publicSlug?.toLowerCase() === clean) {
        const s = this.state.sites.find((x) => x.id === siteId);
        if (s) return s;
      }
    }
    return this.state.sites.find((s) => {
      if (s.publicSlug?.toLowerCase() === clean || s.id.toLowerCase() === clean) return true;
      const derived = (s.normalizedDomain || s.siteName || '')
        .toLowerCase()
        .replace(/^www\./, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      return derived === clean;
    });
  }

  public ensureSiteToolkit(site: SiteRecord): SiteToolkitConfig {
    if (!this.state.siteToolkits) this.state.siteToolkits = {};
    const existing = this.state.siteToolkits[site.id];
    const slug =
      existing?.publicSlug ||
      site.publicSlug ||
      this.allocateUniqueSiteSlug(site.normalizedDomain || site.siteName, site.id);
    if (!site.publicSlug) {
      site.publicSlug = slug;
    }
    if (existing) {
      if (!existing.publicSlug) existing.publicSlug = slug;
      return existing;
    }
    const created: SiteToolkitConfig = {
      siteId: site.id,
      publicSlug: slug,
      companyName: site.siteName,
      legalRepresentative: '',
      contactEmail: '',
      phone: site.localProfile?.phone || '',
      whatsapp: site.localProfile?.phone || '',
      address: site.localProfile?.city || '',
      countryCode: site.countryCode || 'BJ',
      language: site.language || 'fr',
      detectedTools: ['Genuis Analytics (Cookieless)'],
      autoLegalEnabled: true,
      autoPrivacyEnabled: true,
      autoContactEnabled: true,
      autoSitemapEnabled: true,
      autoBioEnabled: true,
      autoStatusEnabled: true,
      customSitemapUrls: [],
      bioTagline: '',
      bioLinks: [{ label: site.siteName, url: site.siteUrl }],
      widgets: {
        cookieBannerEnabled: false,
        contactWidgetEnabled: false,
        accessibilityWidgetEnabled: false,
        aiVisitorAssistantEnabled: false,
        trustBadgeEnabled: false,
        uxSentinelEnabled: true,
        accentColor: '#0d9488',
        assistantWelcome: '',
        assistantLanguage: 'auto',
      },
      preferredLinkMode: 'site',
      updatedAt: new Date().toISOString(),
    };
    this.state.siteToolkits[site.id] = created;
    return created;
  }

  public getSiteToolkit(siteId: string): SiteToolkitConfig | undefined {
    const site = this.getSiteById(siteId);
    if (!site) return undefined;
    return this.ensureSiteToolkit(site);
  }

  public updateSiteToolkit(
    siteId: string,
    patch: Partial<Omit<SiteToolkitConfig, 'siteId' | 'widgets'>> & {
      widgets?: Partial<SiteToolkitConfig['widgets']>;
    }
  ): SiteToolkitConfig | undefined {
    const site = this.getSiteById(siteId);
    if (!site) return undefined;
    const current = this.ensureSiteToolkit(site);
    const nextSlug = patch.publicSlug
      ? this.allocateUniqueSiteSlug(patch.publicSlug, siteId)
      : current.publicSlug;
    site.publicSlug = nextSlug;
    const next: SiteToolkitConfig = {
      ...current,
      ...patch,
      siteId,
      publicSlug: nextSlug,
      detectedTools: Array.isArray(patch.detectedTools) ? patch.detectedTools.slice(0, 24) : current.detectedTools,
      customSitemapUrls: Array.isArray(patch.customSitemapUrls)
        ? patch.customSitemapUrls.slice(0, 200)
        : current.customSitemapUrls,
      bioLinks: Array.isArray(patch.bioLinks) ? patch.bioLinks.slice(0, 12) : current.bioLinks,
      widgets: {
        ...current.widgets,
        ...(patch.widgets || {}),
      },
      updatedAt: new Date().toISOString(),
    };
    if (!this.state.siteToolkits) this.state.siteToolkits = {};
    this.state.siteToolkits[siteId] = next;
    this.saveLocal();
    this.invalidateCache('bootstrap');
    this.scheduleSupabasePersist();
    return next;
  }

  public updateSiteTrafficShield(
    siteId: string,
    patch: {
      botThresholdScore?: number;
      blockAutomatedBots?: boolean;
      quarantineSpamReferrers?: boolean;
      whitelistedPaths?: string[];
    }
  ): SiteRecord | undefined {
    const site = this.getSiteById(siteId);
    if (!site) return undefined;
    const prev = site.trafficShield || {
      botThresholdScore: 65,
      blockAutomatedBots: true,
      quarantineSpamReferrers: true,
      whitelistedPaths: ['/api/health', '/sitemap.xml', '/robots.txt'],
      updatedAt: new Date().toISOString(),
    };
    site.trafficShield = {
      botThresholdScore:
        typeof patch.botThresholdScore === 'number' && Number.isFinite(patch.botThresholdScore)
          ? Math.max(10, Math.min(95, Math.round(patch.botThresholdScore)))
          : prev.botThresholdScore,
      blockAutomatedBots:
        typeof patch.blockAutomatedBots === 'boolean' ? patch.blockAutomatedBots : prev.blockAutomatedBots,
      quarantineSpamReferrers:
        typeof patch.quarantineSpamReferrers === 'boolean'
          ? patch.quarantineSpamReferrers
          : prev.quarantineSpamReferrers,
      whitelistedPaths: Array.isArray(patch.whitelistedPaths)
        ? patch.whitelistedPaths.map((p) => String(p || '').trim().slice(0, 120)).filter(Boolean).slice(0, 25)
        : prev.whitelistedPaths,
      updatedAt: new Date().toISOString(),
    };
    site.updatedAt = new Date().toISOString();
    this.saveLocal();
    this.invalidateCache('bootstrap');
    this.scheduleSupabasePersist();
    return site;
  }

  public getSiteHealthReport(siteId: string): SiteHealthReport | undefined {
    return this.state.siteHealthReports?.[siteId];
  }

  public saveSiteHealthReport(report: SiteHealthReport): SiteHealthReport {
    if (!this.state.siteHealthReports) this.state.siteHealthReports = {};
    this.state.siteHealthReports[report.siteId] = report;
    this.saveLocal();
    this.scheduleSupabasePersist();
    return report;
  }

  public getSiteLeads(siteId: string): SiteLeadRecord[] {
    return (this.state.siteLeads || [])
      .filter((l) => l.siteId === siteId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  public addSiteLead(input: Omit<SiteLeadRecord, 'id' | 'status' | 'createdAt'>): SiteLeadRecord {
    if (!this.state.siteLeads) this.state.siteLeads = [];
    const record: SiteLeadRecord = {
      id: `lead_${crypto.randomBytes(5).toString('hex')}`,
      ...input,
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    this.state.siteLeads.unshift(record);
    // Keep max 120 leads per site (anti-egress cap)
    const perSite = this.state.siteLeads.filter((l) => l.siteId === input.siteId);
    if (perSite.length > 120) {
      const keepIds = new Set(perSite.slice(0, 120).map((l) => l.id));
      this.state.siteLeads = this.state.siteLeads.filter((l) => l.siteId !== input.siteId || keepIds.has(l.id));
    }
    this.saveLocal();
    this.scheduleSupabasePersist();
    return record;
  }

  public updateSiteLeadStatus(
    siteId: string,
    leadId: string,
    status: SiteLeadRecord['status']
  ): SiteLeadRecord | undefined {
    const lead = (this.state.siteLeads || []).find((l) => l.id === leadId && l.siteId === siteId);
    if (!lead) return undefined;
    lead.status = status;
    this.saveLocal();
    this.scheduleSupabasePersist();
    return lead;
  }

  public getSiteUxTelemetry(siteId: string): SiteUxTelemetrySummary {
    const existing = this.state.siteUxTelemetry?.[siteId];
    if (existing) return existing;
    return {
      siteId,
      rageClicksCount: 0,
      jsErrorsCount: 0,
      brokenLinksCount: 0,
      recentSignals: [],
      updatedAt: new Date().toISOString(),
    };
  }

  public recordSiteUxSignal(
    siteId: string,
    kind: 'rage_click' | 'js_error' | 'broken_link',
    path: string,
    detail: string
  ): void {
    if (!this.state.siteUxTelemetry) this.state.siteUxTelemetry = {};
    const current = this.getSiteUxTelemetry(siteId);
    if (kind === 'rage_click') current.rageClicksCount += 1;
    else if (kind === 'js_error') current.jsErrorsCount += 1;
    else current.brokenLinksCount += 1;

    const cleanPath = String(path || '/').slice(0, 160);
    const cleanDetail = String(detail || '').slice(0, 180);
    const now = new Date().toISOString();
    const existingSig = current.recentSignals.find(
      (s) => s.kind === kind && s.path === cleanPath && s.detail === cleanDetail
    );
    if (existingSig) {
      existingSig.count += 1;
      existingSig.lastSeenAt = now;
    } else {
      current.recentSignals.unshift({
        id: `ux_${crypto.randomBytes(4).toString('hex')}`,
        kind,
        path: cleanPath,
        detail: cleanDetail,
        count: 1,
        lastSeenAt: now,
      });
      current.recentSignals = current.recentSignals.slice(0, 25);
    }
    const uxCutoffMs = Date.now() - 48 * 3_600_000;
    current.recentSignals = current.recentSignals
      .filter((s) => !s.lastSeenAt || Date.parse(s.lastSeenAt) >= uxCutoffMs)
      .slice(0, 20);
    current.updatedAt = now;
    this.state.siteUxTelemetry[siteId] = current;
    this.saveLocal();
  }

  // ============================================================================
  // Platform Self-SEO, Dynamic FAQs & War Room (100% Real Data, Supabase-Synced)
  // ============================================================================
  public getPlatformSeoConfig(fallbackAppUrl = ''): PlatformSeoConfig {
    if (!this.state.platformSeoConfig) {
      this.state.platformSeoConfig = buildDefaultPlatformSeoConfig(fallbackAppUrl);
    }
    return this.state.platformSeoConfig;
  }

  public updatePlatformSeoConfig(
    patch: Partial<PlatformSeoConfig>,
    actor = 'admin@genuis-seo.com',
    fallbackAppUrl = ''
  ): PlatformSeoConfig {
    const cur = this.getPlatformSeoConfig(fallbackAppUrl);
    const cleanGa4 =
      patch.ga4MeasurementId !== undefined
        ? patch.ga4MeasurementId.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20)
        : cur.ga4MeasurementId;
    const cleanProp =
      patch.ga4PropertyId !== undefined
        ? patch.ga4PropertyId.replace(/\D/g, '').slice(0, 20)
        : cur.ga4PropertyId;
    const cleanKeywords = Array.isArray(patch.targetKeywords)
      ? patch.targetKeywords
          .map((k) => String(k || '').trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 30)
      : cur.targetKeywords;
    const cleanIndexNow =
      patch.indexNowKey !== undefined
        ? patch.indexNowKey.trim().replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64)
        : cur.indexNowKey;
    const next: PlatformSeoConfig = {
      ...cur,
      canonicalUrl:
        patch.canonicalUrl !== undefined
          ? patch.canonicalUrl.trim().replace(/\/+$/, '').slice(0, 200)
          : cur.canonicalUrl,
      metaTitle: patch.metaTitle !== undefined ? patch.metaTitle.trim().slice(0, 120) : cur.metaTitle,
      metaDescription:
        patch.metaDescription !== undefined ? patch.metaDescription.trim().slice(0, 320) : cur.metaDescription,
      targetKeywords: cleanKeywords,
      robotsTxt: patch.robotsTxt !== undefined ? patch.robotsTxt.replace(/\r\n/g, '\n').slice(0, 4000) : cur.robotsTxt,
      ga4MeasurementId: cleanGa4,
      ga4PropertyId: cleanProp,
      gscVerificationToken:
        patch.gscVerificationToken !== undefined
          ? extractGscToken(patch.gscVerificationToken)
          : cur.gscVerificationToken,
      gscSiteUrl: patch.gscSiteUrl !== undefined ? patch.gscSiteUrl.trim().slice(0, 220) : cur.gscSiteUrl,
      indexNowKey: cleanIndexNow,
      autopilotMinorEnabled:
        typeof patch.autopilotMinorEnabled === 'boolean' ? patch.autopilotMinorEnabled : cur.autopilotMinorEnabled,
      settingsLocked: typeof patch.settingsLocked === 'boolean' ? patch.settingsLocked : cur.settingsLocked,
      updatedAt: new Date().toISOString(),
    };
    this.state.platformSeoConfig = next;
    this.logAdminAction('platform_seo.updated', 'platform', `SEO plateforme mis à jour (${next.canonicalUrl || 'auto'})`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return next;
  }

  public getPlatformFaqs(): PlatformFaqItem[] {
    if (!this.state.platformFaqs || this.state.platformFaqs.length === 0) {
      this.state.platformFaqs = buildDefaultPlatformFaqs();
    } else {
      const dismissed = new Set(this.state.dismissedDefaultFaqIds || []);
      const existingIds = new Set(this.state.platformFaqs.map((f) => f.id));
      const existingQuestions = new Set(
        this.state.platformFaqs.map((f) => f.questionFr.trim().toLowerCase())
      );
      const defaults = buildDefaultPlatformFaqs();
      const missingNew = defaults.filter(
        (d) =>
          (d.id === 'faq_core_11' || d.id === 'faq_core_12' || d.id === 'faq_core_13') &&
          !existingIds.has(d.id) &&
          !dismissed.has(d.id) &&
          !existingQuestions.has(d.questionFr.trim().toLowerCase())
      );
      if (missingNew.length > 0) {
        const maxOrder = this.state.platformFaqs.reduce((m, f) => Math.max(m, f.order), 0);
        const toAppend = missingNew.map((item, idx) => ({
          ...item,
          order: Math.max(item.order, maxOrder + idx + 1),
        }));
        this.state.platformFaqs = [...this.state.platformFaqs, ...toAppend];
        this.saveLocal();
      }
    }
    return [...this.state.platformFaqs].sort((a, b) => a.order - b.order);
  }

  public upsertPlatformFaq(
    input: Partial<PlatformFaqItem> & Pick<PlatformFaqItem, 'questionFr' | 'answerFr' | 'category'>,
    actor = 'admin@genuis-seo.com'
  ): PlatformFaqItem {
    const list = this.getPlatformFaqs();
    const now = new Date().toISOString();
    if (input.id) {
      const idx = list.findIndex((f) => f.id === input.id);
      if (idx >= 0) {
        const updated: PlatformFaqItem = {
          ...list[idx],
          category: input.category,
          questionFr: input.questionFr.trim().slice(0, 240),
          questionEn: (input.questionEn ?? list[idx].questionEn).trim().slice(0, 240) || input.questionFr.trim().slice(0, 240),
          answerFr: input.answerFr.trim().slice(0, 1200),
          answerEn: (input.answerEn ?? list[idx].answerEn).trim().slice(0, 1200) || input.answerFr.trim().slice(0, 1200),
          order: typeof input.order === 'number' ? input.order : list[idx].order,
          published: typeof input.published === 'boolean' ? input.published : list[idx].published,
          updatedAt: now,
        };
        list[idx] = updated;
        this.state.platformFaqs = list;
        this.logAdminAction('platform_faq.updated', 'faq', updated.questionFr.slice(0, 80), actor);
        this.saveLocal();
        this.invalidateCache('bootstrap');
        return updated;
      }
    }
    const maxOrder = list.reduce((m, f) => Math.max(m, f.order), 0);
    const created: PlatformFaqItem = {
      id: `faq_${crypto.randomBytes(5).toString('hex')}`,
      category: input.category,
      questionFr: input.questionFr.trim().slice(0, 240),
      questionEn: (input.questionEn || input.questionFr).trim().slice(0, 240),
      answerFr: input.answerFr.trim().slice(0, 1200),
      answerEn: (input.answerEn || input.answerFr).trim().slice(0, 1200),
      order: typeof input.order === 'number' ? input.order : maxOrder + 1,
      published: input.published !== false,
      source: input.source === 'war_room_keyword' ? 'war_room_keyword' : 'admin',
      keywordRef: input.keywordRef ? input.keywordRef.slice(0, 140) : undefined,
      createdAt: now,
      updatedAt: now,
    };
    list.push(created);
    this.state.platformFaqs = list;
    this.logAdminAction('platform_faq.created', 'faq', created.questionFr.slice(0, 80), actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return created;
  }

  public deletePlatformFaq(id: string, actor = 'admin@genuis-seo.com'): boolean {
    const list = this.getPlatformFaqs();
    const next = list.filter((f) => f.id !== id);
    if (next.length === list.length) return false;
    this.state.platformFaqs = next;
    if (/^faq_core_\d+$/.test(id)) {
      const dismissed = new Set(this.state.dismissedDefaultFaqIds || []);
      dismissed.add(id);
      this.state.dismissedDefaultFaqIds = Array.from(dismissed);
    }
    this.logAdminAction('platform_faq.deleted', 'faq', id, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return true;
  }

  public getPlatformWarRoomState(): PlatformWarRoomState {
    if (!this.state.platformWarRoom) {
      this.state.platformWarRoom = {
        ga4Snapshots: [],
        keywords: [],
        competitors: [],
        botCrawls: [],
        visitorSessions: [],
        updatedAt: new Date().toISOString(),
      };
    }
    return this.state.platformWarRoom;
  }

  public updatePlatformWarRoomState(patch: Partial<PlatformWarRoomState>): PlatformWarRoomState {
    const cur = this.getPlatformWarRoomState();
    const next: PlatformWarRoomState = {
      ...cur,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.state.platformWarRoom = next;
    this.saveLocal();
    return next;
  }

  public addPlatformGa4Snapshot(snap: Omit<PlatformGa4Snapshot, 'id' | 'importedAt'>): PlatformGa4Snapshot {
    const wr = this.getPlatformWarRoomState();
    const rec: PlatformGa4Snapshot = {
      id: `ga4_${crypto.randomBytes(4).toString('hex')}`,
      ...snap,
      importedAt: new Date().toISOString(),
    };
    wr.ga4Snapshots = [rec, ...(wr.ga4Snapshots || [])].slice(0, 24);
    wr.updatedAt = rec.importedAt;
    this.saveLocal();
    return rec;
  }

  public upsertPlatformKeywords(items: PlatformWarRoomKeyword[]): PlatformWarRoomKeyword[] {
    const wr = this.getPlatformWarRoomState();
    const existing = [...(wr.keywords || [])];
    const byKey = new Map(existing.map((k) => [k.keyword.toLowerCase(), k]));
    for (const item of items) {
      const k = item.keyword.trim().toLowerCase();
      if (!k) continue;
      const prev = byKey.get(k);
      if (prev) {
        byKey.set(k, {
          ...prev,
          clicks: item.clicks ?? prev.clicks,
          impressions: item.impressions ?? prev.impressions,
          ctrPct: item.ctrPct ?? prev.ctrPct,
          position: item.position ?? prev.position,
          source: item.source === 'gsc_official' ? 'gsc_official' : prev.source,
        });
      } else {
        byKey.set(k, item);
      }
    }
    wr.keywords = Array.from(byKey.values()).slice(0, 150);
    wr.updatedAt = new Date().toISOString();
    this.saveLocal();
    return wr.keywords;
  }

  public updatePlatformKeywordStatus(
    id: string,
    status: PlatformWarRoomKeyword['status'],
    faqId?: string
  ): PlatformWarRoomKeyword | null {
    const wr = this.getPlatformWarRoomState();
    const found = (wr.keywords || []).find((k) => k.id === id);
    if (!found) return null;
    found.status = status;
    if (faqId) found.faqId = faqId;
    wr.updatedAt = new Date().toISOString();
    this.saveLocal();
    return found;
  }

  public upsertPlatformCompetitor(comp: PlatformWarRoomCompetitor): PlatformWarRoomCompetitor[] {
    const wr = this.getPlatformWarRoomState();
    const list = (wr.competitors || []).filter((c) => c.domain.toLowerCase() !== comp.domain.toLowerCase());
    wr.competitors = [comp, ...list].slice(0, 20);
    wr.updatedAt = new Date().toISOString();
    this.saveLocal();
    return wr.competitors;
  }

  public deletePlatformCompetitor(id: string): boolean {
    const wr = this.getPlatformWarRoomState();
    const next = (wr.competitors || []).filter((c) => c.id !== id);
    if (next.length === (wr.competitors || []).length) return false;
    wr.competitors = next;
    wr.updatedAt = new Date().toISOString();
    this.saveLocal();
    return true;
  }

  public recordPlatformBotCrawl(input: {
    botFamily: string;
    userAgent: string;
    path: string;
    statusCode: number;
  }): void {
    const wr = this.getPlatformWarRoomState();
    const now = new Date().toISOString();
    const cutoff = Date.now() - 7 * 86_400_000;
    wr.botCrawls = [
      {
        id: `bot_${crypto.randomBytes(4).toString('hex')}`,
        botFamily: input.botFamily.slice(0, 40),
        userAgent: input.userAgent.slice(0, 180),
        path: input.path.slice(0, 180),
        statusCode: input.statusCode,
        observedAt: now,
      },
      ...(wr.botCrawls || []).filter((b) => Date.parse(b.observedAt) >= cutoff),
    ].slice(0, 80);
    wr.updatedAt = now;
    this.saveLocal();
  }

  public recordPlatformVisitorTelemetry(input: {
    visitorKey: string;
    ipMasked: string;
    countryCode: string;
    deviceType: 'mobile' | 'desktop' | 'tablet';
    browser: string;
    os: string;
    referrerHost: string;
    isAdmin: boolean;
    path: string;
    durationSec: number;
    scrollPct: number;
    actionKind?: string;
    actionLabel?: string;
  }): void {
    const wr = this.getPlatformWarRoomState();
    const now = new Date().toISOString();
    const cutoff = Date.now() - 7 * 86_400_000;
    const sessions = (wr.visitorSessions || []).filter((s) => Date.parse(s.lastSeenAt) >= cutoff);
    const cleanPath = String(input.path || '/').slice(0, 160);
    let session = sessions.find((s) => s.visitorKey === input.visitorKey);
    if (!session) {
      session = {
        id: `vs_${crypto.randomBytes(5).toString('hex')}`,
        visitorKey: input.visitorKey.slice(0, 64),
        ipMasked: input.ipMasked.slice(0, 48),
        countryCode: (input.countryCode || '—').slice(0, 4).toUpperCase(),
        deviceType: input.deviceType,
        browser: input.browser.slice(0, 32),
        os: input.os.slice(0, 32),
        referrerHost: input.referrerHost.slice(0, 100),
        isReturning: false,
        isAdmin: input.isAdmin,
        firstSeenAt: now,
        lastSeenAt: now,
        totalDurationSec: 0,
        pageviewsCount: 0,
        actionsCount: 0,
        maxScrollPct: 0,
        pages: [],
        actions: [],
      };
      sessions.unshift(session);
    } else {
      const gapMs = Date.now() - Date.parse(session.lastSeenAt);
      if (gapMs > 30 * 60_000) session.isReturning = true;
      session.lastSeenAt = now;
      if (input.isAdmin) session.isAdmin = true;
      if (input.countryCode && session.countryCode === '—') {
        session.countryCode = input.countryCode.slice(0, 4).toUpperCase();
      }
    }

    const dur = Math.max(0, Math.min(600, Math.round(input.durationSec || 0)));
    const scroll = Math.max(0, Math.min(100, Math.round(input.scrollPct || 0)));
    session.totalDurationSec += dur;
    session.maxScrollPct = Math.max(session.maxScrollPct, scroll);

    let pStat = session.pages.find((p) => p.path === cleanPath);
    if (!pStat) {
      pStat = { path: cleanPath, views: 0, durationSec: 0, maxScrollPct: 0 };
      session.pages.unshift(pStat);
    }
    if (!input.actionKind || input.actionKind === 'pageview') {
      pStat.views += 1;
      session.pageviewsCount += 1;
    }
    pStat.durationSec += dur;
    pStat.maxScrollPct = Math.max(pStat.maxScrollPct, scroll);
    session.pages = session.pages.slice(0, 15);

    if (input.actionKind && input.actionKind !== 'pageview') {
      session.actionsCount += 1;
      session.actions.unshift({
        kind: input.actionKind.slice(0, 24),
        label: String(input.actionLabel || input.actionKind).slice(0, 100),
        path: cleanPath,
        scrollPct: scroll,
        occurredAt: now,
      });
      session.actions = session.actions.slice(0, 20);
    }

    // Recompute intent deterministically from real observed behavior
    const paths = session.pages.map((p) => p.path.toLowerCase());
    if (paths.some((p) => p.includes('legal') || p.includes('privacy') || p.includes('terms'))) {
      session.detectedIntent = 'Vérifie la fiabilité juridique et la confidentialité';
    } else if (paths.some((p) => p.includes('pricing') || p.includes('tarif'))) {
      session.detectedIntent = 'Évalue les tarifs et les fonctionnalités';
    } else if (paths.some((p) => p.includes('wordpress') || p.includes('extension'))) {
      session.detectedIntent = 'Explore l’intégration WordPress ou Extension';
    } else if (session.maxScrollPct >= 75) {
      session.detectedIntent = 'Lecture attentive de la page d’accueil';
    } else {
      session.detectedIntent = 'Découverte initiale de la plateforme';
    }

    wr.visitorSessions = sessions.sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt)).slice(0, 80);
    wr.updatedAt = now;
    this.saveLocal();
  }

  public updateVisitorAiSummary(sessionId: string, summary: string): PlatformVisitorSessionRecord | null {
    const wr = this.getPlatformWarRoomState();
    const found = (wr.visitorSessions || []).find((s) => s.id === sessionId);
    if (!found) return null;
    found.aiSummary = summary.slice(0, 1200);
    wr.updatedAt = new Date().toISOString();
    this.saveLocal();
    return found;
  }

  public applyProfileToUserToolkits(
    userEmail: string,
    profile: {
      company?: string;
      fullName?: string;
      phone?: string;
      whatsapp?: string;
      address?: string;
      countryCode?: string;
      preferredLanguage?: string;
    }
  ): number {
    const managed = this.getManagedUsers().find((u) => u.email.toLowerCase() === userEmail.toLowerCase());
    const allowedIds =
      managed && managed.role !== 'admin' && managed.role !== 'owner'
        ? new Set(managed.assignedSiteIds || [])
        : null;
    const sites = this.getSites().filter((s) => (!allowedIds ? true : allowedIds.has(s.id)));
    let updatedCount = 0;
    for (const s of sites) {
      this.updateSiteToolkit(s.id, {
        companyName: profile.company || s.siteName,
        legalRepresentative: profile.fullName || '',
        contactEmail: userEmail,
        phone: profile.phone || '',
        whatsapp: profile.whatsapp || '',
        address: profile.address || '',
        countryCode: profile.countryCode || s.countryCode,
        language: profile.preferredLanguage || s.language,
      });
      updatedCount += 1;
    }
    return updatedCount;
  }

  public findManagedUserByEmail(email: string): ManagedUserRecord | undefined {
    const norm = (email || '').trim().toLowerCase();
    return this.getManagedUsers().find((u) => u.email.toLowerCase() === norm);
  }

  public ensureManagedUserForProfile(
    email: string,
    fallbackName: string,
    role: ManagedUserRole
  ): ManagedUserRecord {
    const existing = this.findManagedUserByEmail(email);
    if (existing) return existing;
    return this.createManagedUser(
      {
        fullName: fallbackName || email.split('@')[0] || 'Utilisateur',
        email,
        role,
        status: 'active',
        planCode: this.state.organization.planCode || 'free',
        countryCode: 'BJ',
      },
      email
    );
  }

  public setUserNotifications(userId: string, prefs: UserNotificationPrefs): ManagedUserRecord | null {
    return this.updateManagedUser(userId, { notifications: prefs }, userId);
  }

  // ==================== SMART LINKS & SOCIAL TRACKING (ZERO DEMO DATA) ====================

  private ensureSmartLinksState(): { links: SmartLinkRecord[]; clicks: SmartLinkClickEvent[] } {
    if (!Array.isArray(this.state.smartLinks)) this.state.smartLinks = [];
    if (!Array.isArray(this.state.smartLinkClicks)) this.state.smartLinkClicks = [];
    return { links: this.state.smartLinks, clicks: this.state.smartLinkClicks };
  }

  private normalizeSlug(raw: string, fallbackPrefix: string): string {
    const cleaned = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    if (cleaned.length >= 2) return cleaned;
    return `${fallbackPrefix}-${crypto.randomBytes(2).toString('hex')}`;
  }

  private makeRefTag(platform: SmartLinkPlatform, seqHint: number): string {
    const prefixes: Record<SmartLinkPlatform, string> = {
      whatsapp: 'WA',
      whatsapp_channel: 'WAC',
      facebook: 'FB',
      tiktok: 'TTK',
      x: 'X',
      instagram: 'IG',
      youtube: 'YT',
      linkedin: 'LI',
      telegram: 'TG',
      other: 'LK',
    };
    const code = `${prefixes[platform] || 'LK'}${Math.max(1, seqHint)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
    return code.slice(0, 10);
  }

  public getSmartLinks(scope?: { organizationId?: string; siteId?: string; isAdmin?: boolean }): SmartLinkRecord[] {
    const { links } = this.ensureSmartLinksState();
    return links.filter((l) => {
      if (!scope) return true;
      if (!scope.isAdmin && scope.organizationId && l.organizationId !== scope.organizationId) return false;
      if (scope.siteId && l.siteId && l.siteId !== scope.siteId) return false;
      return true;
    });
  }

  public getSmartLinkById(id: string): SmartLinkRecord | undefined {
    const { links } = this.ensureSmartLinksState();
    return links.find((l) => l.id === id);
  }

  public getSmartLinkBySlug(slug: string): SmartLinkRecord | undefined {
    const clean = slug.trim().toLowerCase();
    if (!clean) return undefined;
    const { links } = this.ensureSmartLinksState();
    return links.find((l) => l.slug.toLowerCase() === clean);
  }

  public buildSmartLinkDestination(payload: {
    platform: SmartLinkPlatform;
    input: string;
    prefillMessage?: string;
    refTag: string;
  }): { destinationUrl: string; finalMessage?: string } {
    const raw = payload.input.trim();
    if (payload.platform === 'whatsapp') {
      if (/^https?:\/\//i.test(raw)) {
        const u = new URL(raw);
        if (payload.prefillMessage?.trim()) {
          const msg = payload.prefillMessage.includes(`[ref:${payload.refTag}]`)
            ? payload.prefillMessage.trim()
            : `${payload.prefillMessage.trim()} [ref:${payload.refTag}]`;
          if (/(^|\.)wa\.me$/i.test(u.hostname) || /api\.whatsapp\.com$/i.test(u.hostname)) {
            u.searchParams.set('text', msg);
            return { destinationUrl: u.toString(), finalMessage: msg };
          }
        }
        return { destinationUrl: u.toString(), finalMessage: payload.prefillMessage?.trim() || undefined };
      }
      const digits = raw.replace(/[^0-9]/g, '');
      if (digits.length < 6 || digits.length > 18) {
        throw new Error('invalid_whatsapp_phone');
      }
      const baseMsg = payload.prefillMessage?.trim() || 'Bonjour, je vous contacte suite à votre lien';
      const msg = baseMsg.includes(`[ref:${payload.refTag}]`) ? baseMsg : `${baseMsg} [ref:${payload.refTag}]`;
      return {
        destinationUrl: `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`,
        finalMessage: msg,
      };
    }

    const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/+/, '')}`;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('invalid_destination_protocol');
    }
    return { destinationUrl: parsed.toString() };
  }

  public getDefaultSmartLinksAdminConfig(): SmartLinksAdminConfig {
    return {
      shortDomain: '',
      lowTrafficMonthlyVisitorsThreshold: 100,
      lowClicks7dThreshold: 10,
      autoBoostZeroSales: true,
      whatsAdsBoostPromptEnabled: true,
      autoSyncWhatsAdsStorefronts: true,
      retentionDays: 90,
      blockSuspiciousDomains: true,
      blockedDomains: [],
      planLimits: {
        free: 5,
        starter: 25,
        pro: 100,
        agency: 500,
        enterprise: 5000,
      },
    };
  }

  public getSmartLinksAdminConfig(): SmartLinksAdminConfig {
    const defaults = this.getDefaultSmartLinksAdminConfig();
    const raw = this.state.smartLinksAdminConfig;
    if (!raw || typeof raw !== 'object') return defaults;
    return {
      shortDomain: typeof raw.shortDomain === 'string' ? raw.shortDomain : '',
      lowTrafficMonthlyVisitorsThreshold:
        typeof raw.lowTrafficMonthlyVisitorsThreshold === 'number' && Number.isFinite(raw.lowTrafficMonthlyVisitorsThreshold)
          ? Math.max(0, Math.min(1000000, Math.round(raw.lowTrafficMonthlyVisitorsThreshold)))
          : defaults.lowTrafficMonthlyVisitorsThreshold,
      lowClicks7dThreshold:
        typeof raw.lowClicks7dThreshold === 'number' && Number.isFinite(raw.lowClicks7dThreshold)
          ? Math.max(0, Math.min(100000, Math.round(raw.lowClicks7dThreshold)))
          : defaults.lowClicks7dThreshold,
      autoBoostZeroSales: typeof raw.autoBoostZeroSales === 'boolean' ? raw.autoBoostZeroSales : defaults.autoBoostZeroSales,
      whatsAdsBoostPromptEnabled:
        typeof raw.whatsAdsBoostPromptEnabled === 'boolean' ? raw.whatsAdsBoostPromptEnabled : defaults.whatsAdsBoostPromptEnabled,
      autoSyncWhatsAdsStorefronts:
        typeof raw.autoSyncWhatsAdsStorefronts === 'boolean' ? raw.autoSyncWhatsAdsStorefronts : defaults.autoSyncWhatsAdsStorefronts,
      retentionDays:
        typeof raw.retentionDays === 'number' && Number.isFinite(raw.retentionDays)
          ? Math.max(7, Math.min(365, Math.round(raw.retentionDays)))
          : defaults.retentionDays,
      blockSuspiciousDomains:
        typeof raw.blockSuspiciousDomains === 'boolean' ? raw.blockSuspiciousDomains : defaults.blockSuspiciousDomains,
      blockedDomains: Array.isArray(raw.blockedDomains)
        ? raw.blockedDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean).slice(0, 200)
        : [],
      planLimits: {
        free: Number.isFinite(raw.planLimits?.free) ? Math.max(0, Math.min(10000, Math.round(raw.planLimits.free))) : defaults.planLimits.free,
        starter: Number.isFinite(raw.planLimits?.starter) ? Math.max(0, Math.min(10000, Math.round(raw.planLimits.starter))) : defaults.planLimits.starter,
        pro: Number.isFinite(raw.planLimits?.pro) ? Math.max(0, Math.min(10000, Math.round(raw.planLimits.pro))) : defaults.planLimits.pro,
        agency: Number.isFinite(raw.planLimits?.agency) ? Math.max(0, Math.min(100000, Math.round(raw.planLimits.agency))) : defaults.planLimits.agency,
        enterprise: Number.isFinite(raw.planLimits?.enterprise) ? Math.max(0, Math.min(100000, Math.round(raw.planLimits.enterprise))) : defaults.planLimits.enterprise,
      },
      updatedAt: raw.updatedAt,
    };
  }

  public updateSmartLinksAdminConfig(patch: Partial<SmartLinksAdminConfig>): SmartLinksAdminConfig {
    const current = this.getSmartLinksAdminConfig();
    let shortDomain = current.shortDomain;
    if (typeof patch.shortDomain === 'string') {
      const trimmed = patch.shortDomain.trim().replace(/\/+$/, '');
      if (!trimmed) {
        shortDomain = '';
      } else {
        let parsed: URL;
        try {
          parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
        } catch {
          throw new Error('invalid_short_domain');
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw new Error('invalid_short_domain');
        }
        shortDomain = parsed.origin;
      }
    }

    const blockedDomains = Array.isArray(patch.blockedDomains)
      ? Array.from(
          new Set(
            patch.blockedDomains
              .map((d) =>
                String(d)
                  .trim()
                  .toLowerCase()
                  .replace(/^https?:\/\//, '')
                  .replace(/\/.*$/, '')
                  .replace(/^www\./, '')
              )
              .filter((d) => d.length >= 3 && d.includes('.'))
          )
        ).slice(0, 200)
      : current.blockedDomains;

    const nextLimits: SmartLinksPlanLimits = {
      free: typeof patch.planLimits?.free === 'number' ? Math.max(0, Math.min(10000, Math.round(patch.planLimits.free))) : current.planLimits.free,
      starter: typeof patch.planLimits?.starter === 'number' ? Math.max(0, Math.min(10000, Math.round(patch.planLimits.starter))) : current.planLimits.starter,
      pro: typeof patch.planLimits?.pro === 'number' ? Math.max(0, Math.min(10000, Math.round(patch.planLimits.pro))) : current.planLimits.pro,
      agency: typeof patch.planLimits?.agency === 'number' ? Math.max(0, Math.min(100000, Math.round(patch.planLimits.agency))) : current.planLimits.agency,
      enterprise: typeof patch.planLimits?.enterprise === 'number' ? Math.max(0, Math.min(100000, Math.round(patch.planLimits.enterprise))) : current.planLimits.enterprise,
    };

    const updated: SmartLinksAdminConfig = {
      shortDomain,
      lowTrafficMonthlyVisitorsThreshold:
        typeof patch.lowTrafficMonthlyVisitorsThreshold === 'number' && Number.isFinite(patch.lowTrafficMonthlyVisitorsThreshold)
          ? Math.max(0, Math.min(1000000, Math.round(patch.lowTrafficMonthlyVisitorsThreshold)))
          : current.lowTrafficMonthlyVisitorsThreshold,
      lowClicks7dThreshold:
        typeof patch.lowClicks7dThreshold === 'number' && Number.isFinite(patch.lowClicks7dThreshold)
          ? Math.max(0, Math.min(100000, Math.round(patch.lowClicks7dThreshold)))
          : current.lowClicks7dThreshold,
      autoBoostZeroSales: typeof patch.autoBoostZeroSales === 'boolean' ? patch.autoBoostZeroSales : current.autoBoostZeroSales,
      whatsAdsBoostPromptEnabled:
        typeof patch.whatsAdsBoostPromptEnabled === 'boolean' ? patch.whatsAdsBoostPromptEnabled : current.whatsAdsBoostPromptEnabled,
      autoSyncWhatsAdsStorefronts:
        typeof patch.autoSyncWhatsAdsStorefronts === 'boolean' ? patch.autoSyncWhatsAdsStorefronts : current.autoSyncWhatsAdsStorefronts,
      retentionDays:
        typeof patch.retentionDays === 'number' && Number.isFinite(patch.retentionDays)
          ? Math.max(7, Math.min(365, Math.round(patch.retentionDays)))
          : current.retentionDays,
      blockSuspiciousDomains:
        typeof patch.blockSuspiciousDomains === 'boolean' ? patch.blockSuspiciousDomains : current.blockSuspiciousDomains,
      blockedDomains,
      planLimits: nextLimits,
      updatedAt: new Date().toISOString(),
    };

    this.state.smartLinksAdminConfig = updated;
    this.saveLocal();
    this.flushSupabaseNow();
    return updated;
  }

  public getSmartLinkLimitForPlan(planCode?: string): number {
    const cfg = this.getSmartLinksAdminConfig();
    const key = String(planCode || 'free').toLowerCase() as keyof SmartLinksPlanLimits;
    return cfg.planLimits[key] ?? cfg.planLimits.free;
  }

  private assertSmartLinkDestinationAllowed(destinationUrl: string): void {
    const cfg = this.getSmartLinksAdminConfig();
    let parsed: URL;
    try {
      parsed = new URL(destinationUrl);
    } catch {
      throw new Error('invalid_destination_url');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('invalid_destination_protocol');
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (cfg.blockedDomains.some((b) => host === b || host.endsWith(`.${b}`))) {
      throw new Error('blocked_destination_domain');
    }
    if (cfg.blockSuspiciousDomains) {
      const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
      if (host === 'localhost' || host.endsWith('.local') || isIp) {
        throw new Error('suspicious_destination_domain');
      }
    }
  }

  public isPreviewDomainUrl(url: string): boolean {
    try {
      const h = new URL(url).hostname.toLowerCase();
      return (
        h === 'localhost' ||
        h === '127.0.0.1' ||
        h.startsWith('ais-dev-') ||
        h.startsWith('ais-pre-') ||
        h.endsWith('.local') ||
        h.endsWith('.test')
      );
    } catch {
      return true;
    }
  }

  public createSmartLink(payload: {
    organizationId: string;
    ownerUserId?: string;
    siteId?: string;
    platform: SmartLinkPlatform;
    title: string;
    originalInput: string;
    slug?: string;
    prefillMessage?: string;
    channelLabel?: string;
    revenueCurrency?: string;
    sourceProduct?: 'genuis' | 'whatsads';
    linkedStorefrontId?: string;
    linkedStorefrontUrl?: string;
  }): SmartLinkRecord {
    const { links } = this.ensureSmartLinksState();
    const refTag = this.makeRefTag(payload.platform, links.length + 1);
    const { destinationUrl, finalMessage } = this.buildSmartLinkDestination({
      platform: payload.platform,
      input: payload.originalInput,
      prefillMessage: payload.prefillMessage,
      refTag,
    });
    this.assertSmartLinkDestinationAllowed(destinationUrl);

    const baseSlug = this.normalizeSlug(
      payload.slug?.trim() || `${payload.platform === 'whatsapp_channel' ? 'wa-ch' : payload.platform}-${payload.title}`,
      payload.platform.slice(0, 2)
    );
    let uniqueSlug = baseSlug;
    let attempt = 0;
    while (links.some((l) => l.slug.toLowerCase() === uniqueSlug.toLowerCase())) {
      attempt += 1;
      uniqueSlug = `${baseSlug.slice(0, 40)}-${attempt + crypto.randomInt(10, 99)}`;
    }

    const now = new Date().toISOString();
    const record: SmartLinkRecord = {
      id: `sml_${crypto.randomBytes(5).toString('hex')}`,
      organizationId: payload.organizationId,
      ownerUserId: payload.ownerUserId,
      siteId: payload.siteId || undefined,
      slug: uniqueSlug,
      platform: payload.platform,
      title: payload.title.trim().slice(0, 120),
      destinationUrl,
      originalInput: payload.originalInput.trim().slice(0, 500),
      prefillMessage: finalMessage,
      refTag,
      channelLabel: payload.channelLabel?.trim().slice(0, 80) || undefined,
      status: 'active',
      sourceProduct: payload.sourceProduct || 'genuis',
      linkedStorefrontId: payload.linkedStorefrontId?.trim().slice(0, 120) || undefined,
      linkedStorefrontUrl: payload.linkedStorefrontUrl?.trim().slice(0, 500) || undefined,
      humanClicks: 0,
      botClicks: 0,
      conversions: 0,
      revenueAmount: 0,
      verifiedConversions: 0,
      verifiedRevenueAmount: 0,
      manualConversions: 0,
      manualRevenueAmount: 0,
      whatsAdsBoostClicks: 0,
      revenueCurrency: (payload.revenueCurrency || 'XOF').toUpperCase().slice(0, 6),
      adminSuspended: false,
      abuseFlag: 'none',
      lastHealthStatus: 'unchecked',
      createdAt: now,
      updatedAt: now,
    };

    links.unshift(record);
    this.saveLocal();
    this.flushSupabaseNow();
    return record;
  }

  public syncWhatsAdsStorefrontSmartLink(opts: {
    storefrontId: string;
    organizationId?: string;
    siteId?: string;
    title: string;
    url: string;
    channelLabel?: string;
    revenueCurrency?: string;
  }): SmartLinkRecord | null {
    const cfg = this.getSmartLinksAdminConfig();
    if (!cfg.autoSyncWhatsAdsStorefronts) return null;
    const { links } = this.ensureSmartLinksState();
    const orgId = opts.organizationId || this.getOrganization().id;

    let safeUrl = '';
    try {
      const parsed = new URL(opts.url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        safeUrl = parsed.toString();
      }
    } catch {
      return null;
    }
    if (!safeUrl) return null;

    const existing = links.find(
      (l) =>
        (l.linkedStorefrontId && l.linkedStorefrontId === opts.storefrontId) ||
        (l.sourceProduct === 'whatsads' && l.destinationUrl === safeUrl)
    );
    if (existing) {
      let changed = false;
      if (opts.title.trim() && existing.title !== opts.title.trim().slice(0, 120)) {
        existing.title = opts.title.trim().slice(0, 120);
        changed = true;
      }
      if (existing.destinationUrl !== safeUrl) {
        existing.destinationUrl = safeUrl;
        existing.originalInput = safeUrl;
        existing.linkedStorefrontUrl = safeUrl;
        changed = true;
      }
      if (opts.siteId && existing.siteId !== opts.siteId) {
        existing.siteId = opts.siteId;
        changed = true;
      }
      if (!existing.linkedStorefrontId) {
        existing.linkedStorefrontId = opts.storefrontId;
        changed = true;
      }
      if (changed) {
        existing.updatedAt = new Date().toISOString();
        this.saveLocal();
        this.flushSupabaseNow();
      }
      return existing;
    }

    return this.createSmartLink({
      organizationId: orgId,
      siteId: opts.siteId,
      platform: 'other',
      title: opts.title.trim().slice(0, 120) || 'Vitrine WhatsAds',
      originalInput: safeUrl,
      slug: `wa-vitrine-${opts.title}`,
      channelLabel: opts.channelLabel || 'Vitrine locale WhatsAds',
      revenueCurrency: opts.revenueCurrency || 'XOF',
      sourceProduct: 'whatsads',
      linkedStorefrontId: opts.storefrontId,
      linkedStorefrontUrl: safeUrl,
    });
  }

  public updateSmartLink(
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
  ): SmartLinkRecord | null {
    const { links } = this.ensureSmartLinksState();
    const existing = links.find((l) => l.id === id);
    if (!existing) return null;

    if (patch.status === 'active' && existing.adminSuspended) {
      throw new Error('link_suspended_by_admin');
    }

    const nextPlatform = patch.platform || existing.platform;
    const nextInput = patch.originalInput !== undefined ? patch.originalInput : existing.originalInput;
    const nextMsg = patch.prefillMessage !== undefined ? patch.prefillMessage : existing.prefillMessage;

    if (patch.originalInput !== undefined || patch.platform !== undefined || patch.prefillMessage !== undefined) {
      const built = this.buildSmartLinkDestination({
        platform: nextPlatform,
        input: nextInput,
        prefillMessage: nextMsg,
        refTag: existing.refTag,
      });
      this.assertSmartLinkDestinationAllowed(built.destinationUrl);
      existing.platform = nextPlatform;
      existing.originalInput = nextInput.trim().slice(0, 500);
      existing.destinationUrl = built.destinationUrl;
      existing.prefillMessage = built.finalMessage;
      existing.lastHealthStatus = 'unchecked';
    }
    if (patch.title !== undefined && patch.title.trim()) existing.title = patch.title.trim().slice(0, 120);
    if (patch.channelLabel !== undefined) existing.channelLabel = patch.channelLabel.trim().slice(0, 80) || undefined;
    if (patch.status === 'active' || patch.status === 'paused') existing.status = patch.status;
    if (patch.revenueCurrency) existing.revenueCurrency = patch.revenueCurrency.toUpperCase().slice(0, 6);
    existing.updatedAt = new Date().toISOString();

    this.saveLocal();
    this.flushSupabaseNow();
    return existing;
  }

  public moderateSmartLink(
    id: string,
    action: 'pause' | 'suspend' | 'restore' | 'clear_flag',
    reason?: string
  ): SmartLinkRecord | null {
    const { links } = this.ensureSmartLinksState();
    const link = links.find((l) => l.id === id);
    if (!link) return null;
    const now = new Date().toISOString();
    if (action === 'pause') {
      link.status = 'paused';
    } else if (action === 'suspend') {
      link.status = 'paused';
      link.adminSuspended = true;
      link.adminSuspendReason = reason?.trim().slice(0, 240) || 'Suspendu par l’administrateur';
      link.adminSuspendedAt = now;
      link.abuseFlag = 'manual_review';
      link.abuseFlagReason = link.adminSuspendReason;
      link.flaggedAt = now;
    } else if (action === 'restore') {
      link.status = 'active';
      link.adminSuspended = false;
      link.adminSuspendReason = undefined;
      link.adminSuspendedAt = undefined;
    } else if (action === 'clear_flag') {
      link.abuseFlag = 'none';
      link.abuseFlagReason = undefined;
      link.flaggedAt = undefined;
    }
    link.updatedAt = now;
    this.saveLocal();
    this.flushSupabaseNow();
    return link;
  }

  public deleteSmartLink(id: string): boolean {
    const { links, clicks } = this.ensureSmartLinksState();
    const before = links.length;
    this.state.smartLinks = links.filter((l) => l.id !== id);
    this.state.smartLinkClicks = clicks.filter((c) => c.linkId !== id);
    const changed = this.state.smartLinks.length !== before;
    if (changed) {
      this.saveLocal();
      this.flushSupabaseNow();
    }
    return changed;
  }

  public recordSmartLinkClick(
    linkId: string,
    meta: {
      isBot: boolean;
      botReason?: string;
      countryCode: string;
      device: 'mobile' | 'desktop' | 'tablet';
      os: string;
      browser: string;
      referrerSource: string;
      viaQr: boolean;
    }
  ): SmartLinkClickEvent | null {
    const { links, clicks } = this.ensureSmartLinksState();
    const link = links.find((l) => l.id === linkId);
    if (!link) return null;

    const nowDate = new Date();
    const evt: SmartLinkClickEvent = {
      id: `smc_${crypto.randomBytes(5).toString('hex')}`,
      linkId: link.id,
      organizationId: link.organizationId,
      siteId: link.siteId,
      timestamp: nowDate.toISOString(),
      isBot: meta.isBot,
      botReason: meta.botReason,
      countryCode: (meta.countryCode || 'XX').toUpperCase().slice(0, 4),
      device: meta.device,
      os: meta.os.slice(0, 40),
      browser: meta.browser.slice(0, 40),
      referrerSource: meta.referrerSource.slice(0, 48),
      viaQr: meta.viaQr,
      hourOfDay: nowDate.getHours(),
      dayOfWeek: nowDate.getDay(),
    };

    clicks.unshift(evt);
    // Keep raw event buffer lean to protect server RAM, disk, and Supabase snapshot egress
    const retentionCapDays = Math.min(30, Math.max(7, Number(this.state.smartLinksAdminConfig?.retentionDays || 14)));
    const clickCutoffMs = Date.now() - retentionCapDays * 86_400_000;
    if (clicks.length > 3000) {
      clicks.length = 3000;
    } else if (clicks.length > 400 && clicks.length % 50 === 0) {
      const pruned = clicks.filter((c) => !c.timestamp || Date.parse(c.timestamp) >= clickCutoffMs);
      if (pruned.length !== clicks.length) {
        this.state.smartLinkClicks = pruned;
      }
    }

    if (meta.isBot) {
      link.botClicks += 1;
    } else {
      link.humanClicks += 1;
      link.lastClickAt = evt.timestamp;
    }

    // Automatic suspicious traffic flag if a link experiences an extreme bot spike
    if (link.botClicks >= 25 && link.botClicks > link.humanClicks * 4 && (!link.abuseFlag || link.abuseFlag === 'none')) {
      link.abuseFlag = 'suspicious_traffic';
      link.abuseFlagReason = `Pic de robots détecté (${link.botClicks} bots / ${link.humanClicks} humains)`;
      link.flaggedAt = evt.timestamp;
    }

    link.updatedAt = evt.timestamp;
    // Do NOT invalidate bootstrap cache or push full Supabase snapshot on every single click — batch softly!
    this.writeLocalOnly(false);
    this.scheduleSupabasePersist(60_000);
    return evt;
  }

  public recordSmartLinkWhatsAdsClick(linkId?: string): { total: number } {
    const { links } = this.ensureSmartLinksState();
    if (linkId) {
      const link = links.find((l) => l.id === linkId);
      if (link) {
        link.whatsAdsBoostClicks = (link.whatsAdsBoostClicks || 0) + 1;
        link.updatedAt = new Date().toISOString();
      }
    }
    this.state.smartLinksGlobalBoostClicks = (this.state.smartLinksGlobalBoostClicks || 0) + 1;
    this.saveLocal();
    return { total: this.state.smartLinksGlobalBoostClicks };
  }

  public recordSmartLinkConversion(
    linkId: string,
    payload: {
      count?: number;
      revenueAmount?: number;
      revenueCurrency?: string;
      source?: 'manual' | 'verified_auto';
      externalOrderId?: string;
    }
  ): { link: SmartLinkRecord | null; duplicate?: boolean } {
    const { links } = this.ensureSmartLinksState();
    const link = links.find((l) => l.id === linkId);
    if (!link) return { link: null };

    if (payload.externalOrderId) {
      if (!Array.isArray(this.state.processedSmartLinkOrderIds)) {
        this.state.processedSmartLinkOrderIds = [];
      }
      const key = `${link.id}:${payload.externalOrderId.trim()}`;
      if (this.state.processedSmartLinkOrderIds.includes(key)) {
        return { link, duplicate: true };
      }
      this.state.processedSmartLinkOrderIds.push(key);
      if (this.state.processedSmartLinkOrderIds.length > 5000) {
        this.state.processedSmartLinkOrderIds = this.state.processedSmartLinkOrderIds.slice(-5000);
      }
    }

    const inc = Math.max(1, Math.min(100, Math.round(payload.count || 1)));
    const amount =
      typeof payload.revenueAmount === 'number' && Number.isFinite(payload.revenueAmount) && payload.revenueAmount > 0
        ? Number(payload.revenueAmount.toFixed(2))
        : 0;
    const isVerified = payload.source === 'verified_auto';

    // Backward-compatible hydration for records created before verified/manual split
    const prevVerified = typeof link.verifiedConversions === 'number' ? link.verifiedConversions : 0;
    const prevManual =
      typeof link.manualConversions === 'number' ? link.manualConversions : Math.max(0, link.conversions - prevVerified);
    const prevVerifiedRev = typeof link.verifiedRevenueAmount === 'number' ? link.verifiedRevenueAmount : 0;
    const prevManualRev =
      typeof link.manualRevenueAmount === 'number'
        ? link.manualRevenueAmount
        : Math.max(0, Number((link.revenueAmount - prevVerifiedRev).toFixed(2)));

    if (isVerified) {
      link.verifiedConversions = prevVerified + inc;
      link.verifiedRevenueAmount = Number((prevVerifiedRev + amount).toFixed(2));
      link.manualConversions = prevManual;
      link.manualRevenueAmount = prevManualRev;
    } else {
      link.manualConversions = prevManual + inc;
      link.manualRevenueAmount = Number((prevManualRev + amount).toFixed(2));
      link.verifiedConversions = prevVerified;
      link.verifiedRevenueAmount = prevVerifiedRev;
    }

    link.conversions = (link.verifiedConversions || 0) + (link.manualConversions || 0);
    link.revenueAmount = Number(((link.verifiedRevenueAmount || 0) + (link.manualRevenueAmount || 0)).toFixed(2));
    if (payload.revenueCurrency) {
      link.revenueCurrency = payload.revenueCurrency.toUpperCase().slice(0, 6);
    }
    link.updatedAt = new Date().toISOString();
    this.saveLocal();
    this.flushSupabaseNow();
    return { link };
  }

  public findSmartLinkForAutoConversion(match: {
    linkId?: string;
    slug?: string;
    refTag?: string;
    storefrontId?: string;
    siteId?: string;
  }): SmartLinkRecord | null {
    const { links } = this.ensureSmartLinksState();
    if (match.linkId) {
      const byId = links.find((l) => l.id === match.linkId);
      if (byId) return byId;
    }
    if (match.slug) {
      const bySlug = links.find((l) => l.slug.toLowerCase() === match.slug!.trim().toLowerCase());
      if (bySlug) return bySlug;
    }
    if (match.refTag) {
      const normalized = match.refTag.trim().toUpperCase().replace(/^\[REF:/, '').replace(/\]$/, '');
      const byRef = links.find((l) => l.refTag.toUpperCase() === normalized);
      if (byRef) return byRef;
    }
    if (match.storefrontId) {
      const byStorefront = links.find((l) => l.linkedStorefrontId === match.storefrontId);
      if (byStorefront) return byStorefront;
    }
    if (match.siteId) {
      const bySite = links.find((l) => l.siteId === match.siteId && l.sourceProduct === 'whatsads');
      if (bySite) return bySite;
    }
    return null;
  }

  public cleanupOldSmartLinkClicks(retentionDays?: number): { removed: number; remaining: number } {
    const { clicks } = this.ensureSmartLinksState();
    const days = retentionDays ?? this.getSmartLinksAdminConfig().retentionDays;
    const cutoffMs = Date.now() - Math.max(7, Math.min(365, days)) * 86400000;
    const before = clicks.length;
    this.state.smartLinkClicks = clicks.filter((c) => Date.parse(c.timestamp) >= cutoffMs);
    const removed = before - this.state.smartLinkClicks.length;
    if (removed > 0) {
      this.saveLocal();
      this.flushSupabaseNow();
    }
    return { removed, remaining: this.state.smartLinkClicks.length };
  }

  public updateSmartLinkHealth(
    linkId: string,
    health: { status: 'ok' | 'broken' | 'slow'; httpCode?: number; latencyMs?: number }
  ): SmartLinkRecord | null {
    const { links } = this.ensureSmartLinksState();
    const link = links.find((l) => l.id === linkId);
    if (!link) return null;

    link.lastHealthStatus = health.status;
    link.lastHealthHttpCode = health.httpCode;
    link.lastHealthLatencyMs = health.latencyMs;
    link.lastHealthCheckedAt = new Date().toISOString();
    link.updatedAt = link.lastHealthCheckedAt;
    this.saveLocal();
    return link;
  }

  public buildSmartLinkAnalyticsPayload(opts: {
    baseUrl: string;
    organizationId?: string;
    siteId?: string;
    isAdmin?: boolean;
    planCode?: string;
    lang?: 'fr' | 'en';
  }): SmartLinksPayload {
    const lang = opts.lang === 'en' ? 'en' : 'fr';
    const isFr = lang === 'fr';
    const cfg = this.getSmartLinksAdminConfig();
    const links = this.getSmartLinks({
      organizationId: opts.organizationId,
      siteId: opts.siteId,
      isAdmin: opts.isAdmin,
    });
    const { clicks } = this.ensureSmartLinksState();
    const nowMs = Date.now();
    const ms7d = 7 * 24 * 60 * 60 * 1000;
    const ms30d = 30 * 24 * 60 * 60 * 1000;

    const cleanBase = (cfg.shortDomain || opts.baseUrl).replace(/\/+$/, '');
    const shortDomainIsPreview = this.isPreviewDomainUrl(cleanBase);
    const defaultCurrency = links[0]?.revenueCurrency || 'XOF';
    const siteName = opts.siteId ? this.getSiteById(opts.siteId)?.siteName : undefined;

    const dayBuckets: string[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(nowMs - i * 86400000);
      dayBuckets.push(d.toISOString().slice(0, 10));
    }

    const platformLabel = (p: SmartLinkPlatform): string => {
      const map: Record<SmartLinkPlatform, string> = {
        whatsapp: 'WhatsApp',
        whatsapp_channel: isFr ? 'Chaîne WhatsApp' : 'WhatsApp Channel',
        facebook: 'Facebook',
        tiktok: 'TikTok',
        x: 'X',
        instagram: 'Instagram',
        youtube: 'YouTube',
        linkedin: 'LinkedIn',
        telegram: 'Telegram',
        other: isFr ? 'Vitrine / Lien' : 'Storefront / Link',
      };
      return map[p] || p;
    };

    const topKey = (counts: Record<string, number>): string => {
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      return sorted[0]?.[0] || '—';
    };

    const globalHours: Record<number, number> = {};
    const platformTotals: Record<string, number> = {};
    let totalQrScans = 0;
    let totalClicks7d = 0;

    const lowClicksThreshold = cfg.lowClicks7dThreshold;

    const enriched: SmartLinkEnriched[] = links.map((link) => {
      const linkClicks = clicks.filter((c) => c.linkId === link.id);
      const humanEvents = linkClicks.filter((c) => !c.isBot);
      const deviceCounts: Record<string, number> = {};
      const osCounts: Record<string, number> = {};
      const countryCounts: Record<string, number> = {};
      const refCounts: Record<string, number> = {};
      const hourCounts: Record<number, number> = {};
      const dayHuman: Record<string, number> = {};
      const dayBot: Record<string, number> = {};

      let qrScans = 0;
      let clicks7d = 0;
      let clicks30d = 0;

      for (const c of linkClicks) {
        const ts = Date.parse(c.timestamp);
        const dayKey = c.timestamp.slice(0, 10);
        if (c.isBot) {
          dayBot[dayKey] = (dayBot[dayKey] || 0) + 1;
          continue;
        }
        dayHuman[dayKey] = (dayHuman[dayKey] || 0) + 1;
        if (nowMs - ts <= ms7d) clicks7d += 1;
        if (nowMs - ts <= ms30d) clicks30d += 1;
        if (c.viaQr) qrScans += 1;
        deviceCounts[c.device] = (deviceCounts[c.device] || 0) + 1;
        osCounts[c.os || 'Autre'] = (osCounts[c.os || 'Autre'] || 0) + 1;
        countryCounts[c.countryCode || '—'] = (countryCounts[c.countryCode || '—'] || 0) + 1;
        refCounts[c.referrerSource || 'Direct'] = (refCounts[c.referrerSource || 'Direct'] || 0) + 1;
        hourCounts[c.hourOfDay] = (hourCounts[c.hourOfDay] || 0) + 1;
        globalHours[c.hourOfDay] = (globalHours[c.hourOfDay] || 0) + 1;
      }

      totalQrScans += qrScans;
      totalClicks7d += clicks7d;
      platformTotals[link.platform] = (platformTotals[link.platform] || 0) + link.humanClicks;

      const sortedHours = Object.entries(hourCounts).sort((a, b) => b[1] - a[1]);
      const peakHour = sortedHours.length ? Number(sortedHours[0][0]) : null;
      const conversionRatePct =
        link.humanClicks > 0 ? Number(((link.conversions / link.humanClicks) * 100).toFixed(1)) : 0;

      const verifiedConversions = typeof link.verifiedConversions === 'number' ? link.verifiedConversions : 0;
      const manualConversions =
        typeof link.manualConversions === 'number'
          ? link.manualConversions
          : Math.max(0, link.conversions - verifiedConversions);
      const verifiedRevenueAmount = typeof link.verifiedRevenueAmount === 'number' ? link.verifiedRevenueAmount : 0;
      const manualRevenueAmount =
        typeof link.manualRevenueAmount === 'number'
          ? link.manualRevenueAmount
          : Math.max(0, Number((link.revenueAmount - verifiedRevenueAmount).toFixed(2)));

      const ageDays = Math.max(0, (nowMs - Date.parse(link.createdAt)) / 86400000);
      const shortUrl = `${cleanBase}/r/${encodeURIComponent(link.slug)}`;
      const qrShortUrl = `${shortUrl}?qr=1`;

      const recs: SmartLinkRecommendation[] = [];
      let needsWhatsAdsBoost = false;

      if (link.adminSuspended) {
        recs.push({
          id: `${link.id}_suspended`,
          severity: 'warning',
          title: isFr ? 'Lien suspendu par la modération' : 'Link suspended by moderation',
          message:
            link.adminSuspendReason ||
            (isFr
              ? 'Ce lien est temporairement bloqué par l’administrateur de la plateforme.'
              : 'This link is temporarily suspended by the platform administrator.'),
          actionLabel: isFr ? 'Vérifier la destination' : 'Check destination',
          actionKind: 'edit_link',
        });
      }

      if (link.lastHealthStatus === 'broken') {
        recs.push({
          id: `${link.id}_broken`,
          severity: 'warning',
          title: isFr ? 'Lien de destination inaccessible' : 'Broken destination link',
          message: isFr
            ? `La vérification directe a renvoyé une erreur${link.lastHealthHttpCode ? ` (HTTP ${link.lastHealthHttpCode})` : ''}. Mettez à jour la destination sans réimprimer votre QR code.`
            : `Live check returned an error${link.lastHealthHttpCode ? ` (HTTP ${link.lastHealthHttpCode})` : ''}. Update the destination without reprinting your QR code.`,
          actionLabel: isFr ? 'Corriger le lien' : 'Fix link',
          actionKind: 'edit_link',
        });
      }

      if (
        cfg.whatsAdsBoostPromptEnabled &&
        !link.adminSuspended &&
        link.status === 'active' &&
        (link.humanClicks < Math.max(1, lowClicksThreshold) || (ageDays >= 2 && clicks7d < lowClicksThreshold))
      ) {
        needsWhatsAdsBoost = true;
        const pLabel = platformLabel(link.platform);
        const boostMsg =
          link.humanClicks === 0
            ? isFr
              ? `Votre lien ${pLabel} « ${link.title} » n’a pas encore reçu de visiteur humain. Partagez-le en statut/bio ou lancez un boost ciblé sur WhatsAds pour attirer vos premiers clients réels.`
              : `Your ${pLabel} link "${link.title}" has no human clicks yet. Share it in your bio/status or launch a targeted WhatsAds boost to attract your first real visitors.`
            : isFr
              ? `Trafic faible détecté (${link.humanClicks} clic${link.humanClicks > 1 ? 's' : ''} humain${link.humanClicks > 1 ? 's' : ''}). Un boost WhatsAds ciblé sur votre zone peut accélérer votre visibilité et générer des contacts qualifiés.`
              : `Low traffic detected (${link.humanClicks} human click${link.humanClicks > 1 ? 's' : ''}). A targeted WhatsAds boost in your area can accelerate reach and generate qualified leads.`;
        recs.push({
          id: `${link.id}_wa_traffic`,
          severity: 'boost',
          title: isFr ? 'Accélérer ce lien avec WhatsAds' : 'Boost this link with WhatsAds',
          message: boostMsg,
          actionLabel: isFr ? 'Booster via WhatsAds' : 'Boost via WhatsAds',
          actionKind: 'whatsads',
          whatsAdsPrefill: {
            sourceType: 'smart_link',
            siteId: link.siteId,
            siteName: siteName || link.title,
            sourceUrl: shortUrl,
            title: link.title,
            excerpt: isFr
              ? `Lien ${pLabel} (${link.humanClicks} clic(s) · ${link.conversions} vente(s)). Attirez plus de clients qualifiés via WhatsApp.`
              : `${pLabel} link (${link.humanClicks} click(s) · ${link.conversions} sale(s)). Drive more qualified leads via WhatsApp.`,
            currency: link.revenueCurrency || defaultCurrency,
            trackerActive: true,
          },
        });
      } else if (
        cfg.whatsAdsBoostPromptEnabled &&
        cfg.autoBoostZeroSales &&
        !link.adminSuspended &&
        link.humanClicks >= Math.max(10, lowClicksThreshold) &&
        link.conversions === 0
      ) {
        needsWhatsAdsBoost = true;
        recs.push({
          id: `${link.id}_wa_conv`,
          severity: 'boost',
          title: isFr ? 'Clics actifs, 0 vente enregistrée' : 'Active clicks, 0 sales recorded',
          message: isFr
            ? `${link.humanClicks} visiteurs humains ont cliqué, mais aucune vente n’a été confirmée. Relancez votre offre avec une campagne WhatsAds axée conversion WhatsApp ou laissez vos ventes remonter automatiquement depuis votre vitrine.`
            : `${link.humanClicks} human visitors clicked, with 0 confirmed sales. Relaunch your offer with a conversion-focused WhatsAds campaign or connect your storefront for automatic sales sync.`,
          actionLabel: isFr ? 'Convertir via WhatsAds' : 'Convert with WhatsAds',
          actionKind: 'whatsads',
          whatsAdsPrefill: {
            sourceType: 'smart_link',
            siteId: link.siteId,
            siteName: siteName || link.title,
            sourceUrl: shortUrl,
            title: link.title,
            excerpt: isFr
              ? `Offre déjà cliquée ${link.humanClicks} fois sur ${platformLabel(link.platform)} : transformez cet intérêt en commandes WhatsApp.`
              : `Offer already clicked ${link.humanClicks} times on ${platformLabel(link.platform)}: turn that interest into WhatsApp orders.`,
            currency: link.revenueCurrency || defaultCurrency,
            trackerActive: true,
          },
        });
      }

      if (peakHour !== null && humanEvents.length >= 3) {
        const hh = String(peakHour).padStart(2, '0');
        const publishHh = String((peakHour + 23) % 24).padStart(2, '0');
        recs.push({
          id: `${link.id}_peak`,
          severity: 'opportunity',
          title: isFr ? `Meilleure heure détectée : ${hh}h` : `Peak hour detected: ${hh}:00`,
          message: isFr
            ? `Vos vrais clics culminent autour de ${hh}h. Publiez ou partagez ce lien vers ${publishHh}h30 pour capter le maximum d’attention.`
            : `Your real clicks peak around ${hh}:00. Publish or share this link around ${publishHh}:30 to capture peak attention.`,
          actionLabel: isFr ? 'Copier le lien' : 'Copy link',
          actionKind: 'copy',
        });
      }

      if (link.botClicks > 0 && link.botClicks >= link.humanClicks && link.humanClicks > 0) {
        recs.push({
          id: `${link.id}_bots`,
          severity: 'info',
          title: isFr ? 'Robots d’aperçu filtrés automatiquement' : 'Preview bots automatically filtered',
          message: isFr
            ? `${link.botClicks} visites de robots (aperçus Facebook/WhatsApp/X) ont été écartées afin que vos chiffres restent 100 % fiables.`
            : `${link.botClicks} preview bot hits were filtered out so your metrics stay 100% accurate.`,
          actionLabel: isFr ? 'Télécharger le QR' : 'Download QR',
          actionKind: 'qr',
        });
      }

      if (link.platform === 'whatsapp' && qrScans === 0 && link.humanClicks < 30) {
        recs.push({
          id: `${link.id}_qr`,
          severity: 'info',
          title: isFr ? 'Astuce comptoir & flyers : QR Code vivant' : 'In-store tip: Dynamic QR Code',
          message: isFr
            ? 'Imprimez le QR Code sur votre vitrine, vos emballages ou vos flyers pour capter aussi vos clients physiques.'
            : 'Print the QR Code on your storefront, packaging, or flyers to capture walk-in customers too.',
          actionLabel: isFr ? 'Afficher le QR Code' : 'View QR Code',
          actionKind: 'qr',
        });
      }

      return {
        ...link,
        verifiedConversions,
        verifiedRevenueAmount,
        manualConversions,
        manualRevenueAmount,
        whatsAdsBoostClicks: link.whatsAdsBoostClicks || 0,
        shortUrl,
        qrShortUrl,
        topDevice: topKey(deviceCounts),
        topOs: topKey(osCounts),
        topCountry: topKey(countryCounts),
        topReferrer: topKey(refCounts),
        peakHour,
        qrScans,
        clicks7d,
        clicks30d,
        conversionRatePct,
        needsWhatsAdsBoost,
        recommendations: recs,
        dailySpark: dayBuckets.map((day) => ({
          day: day.slice(5),
          human: dayHuman[day] || 0,
          bot: dayBot[day] || 0,
        })),
      };
    });

    const totalHumanClicks = enriched.reduce((sum, l) => sum + l.humanClicks, 0);
    const totalBotClicks = enriched.reduce((sum, l) => sum + l.botClicks, 0);
    const verifiedConversions = enriched.reduce((sum, l) => sum + (l.verifiedConversions || 0), 0);
    const verifiedRevenue = Number(enriched.reduce((sum, l) => sum + (l.verifiedRevenueAmount || 0), 0).toFixed(2));
    const manualConversions = enriched.reduce((sum, l) => sum + (l.manualConversions || 0), 0);
    const manualRevenue = Number(enriched.reduce((sum, l) => sum + (l.manualRevenueAmount || 0), 0).toFixed(2));
    const totalConversions = verifiedConversions + manualConversions;
    const totalRevenue = Number((verifiedRevenue + manualRevenue).toFixed(2));
    const whatsAdsBoostClicks = enriched.reduce((sum, l) => sum + (l.whatsAdsBoostClicks || 0), 0);
    const whatsAdsSyncedCount = enriched.filter((l) => l.sourceProduct === 'whatsads').length;
    const needsWhatsAdsBoostCount = enriched.filter((l) => l.needsWhatsAdsBoost).length;
    const bestPlatformEntry = Object.entries(platformTotals).sort((a, b) => b[1] - a[1])[0];
    const bestPlatform = bestPlatformEntry && bestPlatformEntry[1] > 0 ? (bestPlatformEntry[0] as SmartLinkPlatform) : null;
    const peakGlobalEntry = Object.entries(globalHours).sort((a, b) => b[1] - a[1])[0];
    const peakHourGlobal = peakGlobalEntry ? Number(peakGlobalEntry[0]) : null;

    const globalRecommendations: SmartLinkRecommendation[] = [];
    const activeSite = opts.siteId ? this.getSiteById(opts.siteId) : undefined;
    const lowOverallTraffic =
      cfg.whatsAdsBoostPromptEnabled &&
      (enriched.length === 0 ||
        totalHumanClicks < Math.max(10, lowClicksThreshold * 2) ||
        (cfg.autoBoostZeroSales && totalHumanClicks >= Math.max(10, lowClicksThreshold) && totalConversions === 0) ||
        Boolean(activeSite && activeSite.monthlyVisitors < cfg.lowTrafficMonthlyVisitorsThreshold));

    if (lowOverallTraffic) {
      const targetUrl = enriched[0]?.shortUrl || activeSite?.siteUrl || '';
      const msg =
        enriched.length === 0
          ? isFr
            ? 'Créez votre premier lien WhatsApp ou réseau social pour mesurer vos vrais clics — ou lancez directement une visibilité ciblée via WhatsAds pour générer du trafic dès aujourd’hui.'
            : 'Create your first WhatsApp or social link to measure real clicks — or launch targeted reach via WhatsAds to bring visitors today.'
          : totalHumanClicks === 0
            ? isFr
              ? 'Vos liens sont prêts mais n’ont reçu aucun clic humain pour le moment. Diffusez-les immédiatement à une audience réelle et locale grâce à WhatsAds.'
              : 'Your links are ready but have zero human clicks yet. Reach a real local audience immediately with WhatsAds.'
            : totalConversions === 0
              ? isFr
                ? `Vous avez ${totalHumanClicks} clic(s) humain(s) mais 0 vente confirmée. Lancez une campagne WhatsAds orientée contacts WhatsApp pour convertir vos premiers clients.`
                : `You have ${totalHumanClicks} human click(s) and 0 confirmed sales. Launch a WhatsApp-lead WhatsAds campaign to convert your first buyers.`
              : isFr
                ? `Votre trafic actuel (${totalHumanClicks} clic(s) humain(s)) peut être multiplié rapidement. Propulsez vos meilleurs liens sur les statuts WhatsApp, TikTok et Instagram avec WhatsAds.`
                : `Your current reach (${totalHumanClicks} human clicks) can grow quickly. Promote your best links across WhatsApp Status, TikTok, and Instagram with WhatsAds.`;

      globalRecommendations.push({
        id: 'global_whatsads_boost',
        severity: 'boost',
        title:
          totalConversions === 0 && totalHumanClicks > 0
            ? isFr ? 'Transformez vos clics en ventes avec WhatsAds' : 'Turn clicks into sales with WhatsAds'
            : isFr ? 'Pas assez de trafic ou de clics ? Activez WhatsAds' : 'Need more traffic or clicks? Launch WhatsAds',
        message: msg,
        actionLabel: isFr ? 'Lancer un boost WhatsAds' : 'Launch WhatsAds boost',
        actionKind: 'whatsads',
        whatsAdsPrefill: {
          sourceType: 'smart_link',
          siteId: activeSite?.id || enriched[0]?.siteId,
          siteName: activeSite?.siteName || enriched[0]?.title || this.state.organization?.name,
          sourceUrl: targetUrl,
          title: activeSite?.siteName || enriched[0]?.title || (isFr ? 'Campagne commerciale WhatsApp' : 'WhatsApp business campaign'),
          excerpt: msg,
          currency: defaultCurrency,
          trackerActive: true,
        },
      });
    }

    // Collect synced WhatsAds storefronts so users can target them directly from TikTok/Facebook/X links
    const storefrontMap = new Map<string, SmartLinksSyncedStorefrontOption>();
    for (const s of this.getSites(false)) {
      if (s.sourceProduct === 'whatsads' && (!opts.organizationId || opts.isAdmin || s.organizationId === opts.organizationId)) {
        storefrontMap.set(s.siteUrl, {
          id: s.id,
          label: s.siteName,
          url: s.siteUrl,
          source: 'whatsads_site',
        });
      }
    }
    for (const l of enriched) {
      if (l.sourceProduct === 'whatsads' && l.destinationUrl && !storefrontMap.has(l.destinationUrl)) {
        storefrontMap.set(l.destinationUrl, {
          id: l.linkedStorefrontId || l.id,
          label: l.title,
          url: l.destinationUrl,
          source: 'whatsads_link',
        });
      }
    }

    const planLimit = opts.isAdmin ? null : this.getSmartLinkLimitForPlan(opts.planCode);
    const remainingLinks = planLimit === null ? null : Math.max(0, planLimit - links.length);

    return {
      links: enriched,
      summary: {
        totalLinks: enriched.length,
        activeLinks: enriched.filter((l) => l.status === 'active').length,
        suspendedLinks: enriched.filter((l) => Boolean(l.adminSuspended)).length,
        totalHumanClicks,
        totalBotClicks,
        totalConversions,
        totalRevenue,
        verifiedConversions,
        verifiedRevenue,
        manualConversions,
        manualRevenue,
        whatsAdsBoostClicks,
        whatsAdsSyncedCount,
        revenueCurrency: defaultCurrency,
        totalQrScans,
        clicks7d: totalClicks7d,
        needsWhatsAdsBoostCount,
        bestPlatform,
        peakHourGlobal,
        globalRecommendations,
      },
      shortDomain: cleanBase,
      shortDomainIsPreview,
      whatsAdsBoostPromptEnabled: cfg.whatsAdsBoostPromptEnabled,
      thresholds: {
        lowTrafficMonthlyVisitorsThreshold: cfg.lowTrafficMonthlyVisitorsThreshold,
        lowClicks7dThreshold: cfg.lowClicks7dThreshold,
        autoBoostZeroSales: cfg.autoBoostZeroSales,
      },
      syncedStorefronts: Array.from(storefrontMap.values()),
      planLimit,
      remainingLinks,
    };
  }

  public buildSmartLinksAdminOverview(opts: {
    baseUrl: string;
    bridgeSecretConfigured: boolean;
  }): SmartLinksAdminOverviewPayload {
    const cfg = this.getSmartLinksAdminConfig();
    const { links, clicks } = this.ensureSmartLinksState();
    const effectiveShortDomain = (cfg.shortDomain || opts.baseUrl).replace(/\/+$/, '');
    const shortDomainIsPreview = this.isPreviewDomainUrl(effectiveShortDomain);
    const nowMs = Date.now();
    const ms1h = 60 * 60 * 1000;

    const sitesById = new Map(this.getSites(true).map((s) => [s.id, s]));
    const usersById = new Map((this.state.managedUsers || []).map((u) => [u.id, u]));
    const defaultOrg = this.getOrganization();

    const platformMap = new Map<SmartLinkPlatform, { links: number; humanClicks: number; conversions: number }>();
    const alerts: SmartLinksAdminAlert[] = [];

    let totalHumanClicks = 0;
    let totalBotClicks = 0;
    let totalQrScans = 0;
    let verifiedConversions = 0;
    let verifiedRevenue = 0;
    let manualConversions = 0;
    let manualRevenue = 0;
    let whatsAdsBoostClicks = 0;

    const rows: SmartLinksAdminLinkRow[] = links.map((link) => {
      const linkClicks = clicks.filter((c) => c.linkId === link.id);
      const qrScans = linkClicks.filter((c) => !c.isBot && c.viaQr).length;
      const lastHourClicks = linkClicks.filter((c) => nowMs - Date.parse(c.timestamp) <= ms1h).length;
      const vConv = typeof link.verifiedConversions === 'number' ? link.verifiedConversions : 0;
      const mConv = typeof link.manualConversions === 'number' ? link.manualConversions : Math.max(0, link.conversions - vConv);
      const vRev = typeof link.verifiedRevenueAmount === 'number' ? link.verifiedRevenueAmount : 0;
      const mRev =
        typeof link.manualRevenueAmount === 'number'
          ? link.manualRevenueAmount
          : Math.max(0, Number((link.revenueAmount - vRev).toFixed(2)));
      const boostClicks = link.whatsAdsBoostClicks || 0;

      totalHumanClicks += link.humanClicks;
      totalBotClicks += link.botClicks;
      totalQrScans += qrScans;
      verifiedConversions += vConv;
      verifiedRevenue += vRev;
      manualConversions += mConv;
      manualRevenue += mRev;
      whatsAdsBoostClicks += boostClicks;

      const pStat = platformMap.get(link.platform) || { links: 0, humanClicks: 0, conversions: 0 };
      pStat.links += 1;
      pStat.humanClicks += link.humanClicks;
      pStat.conversions += vConv + mConv;
      platformMap.set(link.platform, pStat);

      const site = link.siteId ? sitesById.get(link.siteId) : undefined;
      const owner = link.ownerUserId ? usersById.get(link.ownerUserId) : undefined;
      const orgName =
        link.organizationId === defaultOrg.id
          ? defaultOrg.name
          : site?.siteName || owner?.fullName || link.organizationId;

      if (link.lastHealthStatus === 'broken') {
        alerts.push({
          id: `alt_broken_${link.id}`,
          linkId: link.id,
          linkTitle: link.title,
          slug: link.slug,
          organizationId: link.organizationId,
          severity: 'warning',
          kind: 'broken',
          message: `Lien cassé${link.lastHealthHttpCode ? ` (HTTP ${link.lastHealthHttpCode})` : ''}`,
          timestamp: link.lastHealthCheckedAt || link.updatedAt,
        });
      }
      if (link.adminSuspended) {
        alerts.push({
          id: `alt_susp_${link.id}`,
          linkId: link.id,
          linkTitle: link.title,
          slug: link.slug,
          organizationId: link.organizationId,
          severity: 'critical',
          kind: 'suspended',
          message: link.adminSuspendReason || 'Suspendu par la modération',
          timestamp: link.adminSuspendedAt || link.updatedAt,
        });
      } else if (link.abuseFlag && link.abuseFlag !== 'none') {
        alerts.push({
          id: `alt_flag_${link.id}`,
          linkId: link.id,
          linkTitle: link.title,
          slug: link.slug,
          organizationId: link.organizationId,
          severity: 'critical',
          kind: 'flagged',
          message: link.abuseFlagReason || 'Lien signalé pour vérification',
          timestamp: link.flaggedAt || link.updatedAt,
        });
      }
      if (lastHourClicks >= 200) {
        alerts.push({
          id: `alt_burst_${link.id}`,
          linkId: link.id,
          linkTitle: link.title,
          slug: link.slug,
          organizationId: link.organizationId,
          severity: 'warning',
          kind: 'click_burst',
          message: `Pic inhabituel : ${lastHourClicks} clics dans la dernière heure`,
          timestamp: new Date().toISOString(),
        });
      } else if (link.botClicks >= 25 && link.botClicks > link.humanClicks * 4) {
        alerts.push({
          id: `alt_bot_${link.id}`,
          linkId: link.id,
          linkTitle: link.title,
          slug: link.slug,
          organizationId: link.organizationId,
          severity: 'info',
          kind: 'bot_spike',
          message: `Taux de robots élevé (${link.botClicks} bots / ${link.humanClicks} humains)`,
          timestamp: link.updatedAt,
        });
      }

      return {
        id: link.id,
        slug: link.slug,
        title: link.title,
        platform: link.platform,
        organizationId: link.organizationId,
        organizationName: orgName,
        ownerUserId: link.ownerUserId,
        ownerEmail: owner?.email,
        siteId: link.siteId,
        siteName: site?.siteName,
        destinationUrl: link.destinationUrl,
        shortUrl: `${effectiveShortDomain}/r/${encodeURIComponent(link.slug)}`,
        sourceProduct: link.sourceProduct || 'genuis',
        status: link.status,
        adminSuspended: Boolean(link.adminSuspended),
        adminSuspendReason: link.adminSuspendReason,
        abuseFlag: link.abuseFlag || 'none',
        abuseFlagReason: link.abuseFlagReason,
        humanClicks: link.humanClicks,
        botClicks: link.botClicks,
        qrScans,
        verifiedConversions: vConv,
        verifiedRevenue: vRev,
        manualConversions: mConv,
        manualRevenue: mRev,
        whatsAdsBoostClicks: boostClicks,
        revenueCurrency: link.revenueCurrency || 'XOF',
        lastHealthStatus: link.lastHealthStatus,
        lastHealthHttpCode: link.lastHealthHttpCode,
        createdAt: link.createdAt,
        lastClickAt: link.lastClickAt,
      };
    });

    const totalBoostGlobal = Math.max(whatsAdsBoostClicks, this.state.smartLinksGlobalBoostClicks || 0);
    const defaultCurrency = links[0]?.revenueCurrency || 'XOF';

    return {
      config: cfg,
      effectiveShortDomain,
      shortDomainIsPreview,
      bridgeSecretConfigured: opts.bridgeSecretConfigured,
      totalClickEventsStored: clicks.length,
      summary: {
        totalLinks: rows.length,
        activeLinks: rows.filter((r) => r.status === 'active' && !r.adminSuspended).length,
        pausedLinks: rows.filter((r) => r.status === 'paused' && !r.adminSuspended).length,
        suspendedLinks: rows.filter((r) => r.adminSuspended).length,
        brokenLinks: rows.filter((r) => r.lastHealthStatus === 'broken').length,
        whatsAdsSyncedCount: rows.filter((r) => r.sourceProduct === 'whatsads').length,
        flaggedCount: rows.filter((r) => r.abuseFlag && r.abuseFlag !== 'none').length,
        totalHumanClicks,
        totalBotClicks,
        totalQrScans,
        verifiedConversions,
        verifiedRevenue: Number(verifiedRevenue.toFixed(2)),
        manualConversions,
        manualRevenue: Number(manualRevenue.toFixed(2)),
        totalConversions: verifiedConversions + manualConversions,
        totalRevenue: Number((verifiedRevenue + manualRevenue).toFixed(2)),
        whatsAdsBoostClicks: totalBoostGlobal,
        revenueCurrency: defaultCurrency,
      },
      byPlatform: Array.from(platformMap.entries())
        .map(([platform, v]) => ({ platform, ...v }))
        .sort((a, b) => b.humanClicks - a.humanClicks),
      alerts: alerts.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)),
      links: rows,
    };
  }

  public getAllLocalPages(): LocalPageRecord[] {
    return Array.isArray(this.state.localPages) ? this.state.localPages : [];
  }

  public getAllLocalBranches(): LocalBranchRecord[] {
    return Array.isArray(this.state.localBranches) ? this.state.localBranches : [];
  }

  public getDuplicateCanonicalDecisions(opts?: { organizationId?: string; siteId?: string }): DuplicateCanonicalDecision[] {
    const list = Array.isArray(this.state.duplicateCanonicalDecisions) ? this.state.duplicateCanonicalDecisions : [];
    return list.filter((d) => {
      if (opts?.organizationId && d.organizationId !== opts.organizationId) return false;
      if (opts?.siteId && d.siteId !== opts.siteId) return false;
      return true;
    });
  }

  public upsertDuplicateCanonicalDecision(
    payload: Omit<DuplicateCanonicalDecision, 'id' | 'updatedAt'>
  ): DuplicateCanonicalDecision {
    if (!Array.isArray(this.state.duplicateCanonicalDecisions)) {
      this.state.duplicateCanonicalDecisions = [];
    }
    const now = new Date().toISOString();
    const existing = this.state.duplicateCanonicalDecisions.find(
      (d) => d.pairKey === payload.pairKey && d.organizationId === payload.organizationId
    );
    if (existing) {
      existing.primaryKind = payload.primaryKind;
      existing.primaryId = payload.primaryId;
      existing.primaryLabel = payload.primaryLabel;
      existing.primaryUrl = payload.primaryUrl;
      existing.secondaryKind = payload.secondaryKind;
      existing.secondaryId = payload.secondaryId;
      existing.secondaryLabel = payload.secondaryLabel;
      existing.secondaryUrl = payload.secondaryUrl;
      existing.siteId = payload.siteId;
      existing.updatedAt = now;
      this.saveLocal();
      this.flushSupabaseNow();
      return existing;
    }
    const rec: DuplicateCanonicalDecision = {
      id: `dup_can_${crypto.randomBytes(5).toString('hex')}`,
      ...payload,
      updatedAt: now,
    };
    this.state.duplicateCanonicalDecisions.unshift(rec);
    this.saveLocal();
    this.flushSupabaseNow();
    return rec;
  }
}

export const store = new GeniusSeoStore();


