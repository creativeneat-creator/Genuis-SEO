export type Lang = 'fr' | 'en';
export type SourceProduct = 'genius_seo' | 'whatsads' | 'geniis' | 'wordpress';
export type AssetKind = 'website' | 'local_store' | 'landing_page' | 'domain';
export type TrackingStatus = 'pending_verification' | 'tracking_active' | 'paused';
export type SiteStatus = 'active' | 'archived' | 'revoked';
export type PlanCode = 'free' | 'starter' | 'professional' | 'agency';
export type DataStatus =
  | 'measured'
  | 'official'
  | 'observed'
  | 'calculated'
  | 'estimated'
  | 'predicted'
  | 'unverified'
  | 'unavailable';

export type AutopilotMode = 'assisted' | 'safe_auto' | 'advanced';

export interface Organization {
  id: string;
  name: string;
  planCode: PlanCode;
  creditsBalance: number;
  purchasedAddonKeys?: string[];
  planSnapshot?: {
    planCode: PlanCode;
    version: number;
    entitlements: PlanFeatureEntitlement[];
    capturedAt: string;
  };
  dataNetworkOptIn: boolean;
  dataNetworkScopes: string[];
  dataNetworkVersion: number;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  organizationId: string;
  name: string;
  objective: string;
  autopilotMode: AutopilotMode;
  siteIds: string[];
  createdAt: string;
}

export interface OwnershipVerification {
  siteId: string;
  method: 'dns' | 'html_tag' | 'file' | 'wordpress' | 'oauth';
  challengeToken: string;
  status: 'pending' | 'verified' | 'failed';
  instruction: string;
  verifiedAt?: string;
}

export interface SiteRecord {
  id: string;
  organizationId: string;
  projectId?: string;
  genuisSiteKey: string;
  siteName: string;
  normalizedDomain: string;
  siteUrl: string;
  assetKind: AssetKind;
  provider: string;
  language: string;
  countryCode: string;
  sourceProduct: SourceProduct;
  externalOrgId?: string;
  externalSiteId?: string;
  ownershipVerified: boolean;
  verificationMethod?: 'dns' | 'html_tag' | 'file' | 'wordpress' | 'oauth';
  verificationToken?: string;
  trackingStatus: TrackingStatus;
  status: SiteStatus;
  seoScore: number;
  criticalIssuesCount: number;
  estimatedTrafficUpsidePercent: number;
  loadSpeedMs: number;
  indexedPages: number;
  monthlyVisitors: number;
  rankedKeywords: number;
  gdaScore?: number;
  gdaDeltaVsSector?: number;
  category?: string;
  localProfile?: {
    city: string;
    serviceArea: string;
    schemaType: string;
    openGraphReady: boolean;
    napVerified: boolean;
    phone?: string;
    openingHours?: string;
    targetLocalKeywords: string[];
  };
  wpBridgeKeyId?: string;
  wpBridgeSecretConfigured?: boolean;
  publicSlug?: string;
  trafficShield?: {
    botThresholdScore: number;
    blockAutomatedBots: boolean;
    quarantineSpamReferrers: boolean;
    whitelistedPaths: string[];
    updatedAt: string;
  };
  lastAuditAt?: string;
  updatedAt: string;
  createdAt: string;
}

export interface DailyRollup {
  siteId: string;
  day: string;
  pageviews: number;
  uniqueVisitors: number;
  sessions: number;
  avgDurationSec: number;
  bounceRatePct: number;
  conversions: number;
  revenueEstimatedUsd?: number;
  channels: Record<string, number>;
  devices: Record<string, number>;
}

/** Exact 14-field event envelope from Cahier des charges §26.3 */
export interface EventEnvelope {
  event_id: string;
  event_name: string;
  event_version: string;
  occurred_at: string;
  received_at: string;
  source_product: SourceProduct;
  source_instance: string;
  site_id: string;
  tenant_id: string;
  consent_state: 'minimal_rgpd' | 'granted' | 'revoked';
  purpose: 'analytics' | 'conversion' | 'performance';
  correlation_id: string;
  deduplication_key: string;
  payload_minimized: Record<string, string | number | boolean>;
}

export type DataSourceTag =
  | 'observed_tracker'
  | 'gsc_api'
  | 'bing_api'
  | 'yandex_api'
  | 'crawler'
  | 'serp_probe'
  | 'network_agg'
  | 'model_est'
  | 'unverified';

export interface TrackingEventBuffer {
  eventId: string;
  siteId: string;
  eventName: string;
  eventVersion: string;
  path: string;
  referrerHost: string;
  deviceType: string;
  countryCode: string;
  deduplicationKey: string;
  consentState: string;
  sourceProduct: SourceProduct;
  scrollDepth?: number;
  durationSec?: number;
  formHesitationMs?: number;
  internalSearchTerm?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  revenueUsd?: number;
  sessionHint?: string;
  browser?: string;
  os?: string;
  deviceModel?: string;
  screenSize?: string;
  browserLang?: string;
  timezone?: string;
  connectionType?: string;
  fingerprintHash?: string;
  trafficKind?: 'human' | 'bot_search' | 'bot_ai' | 'bot_social' | 'bot_suspect';
  botName?: string;
  occurredAt: string;
}

export interface AudienceSurveyResponse {
  id: string;
  siteId: string;
  ageRange?: '18-24' | '25-34' | '35-44' | '45-54' | '55+';
  roleType?: 'individual' | 'merchant' | 'smb' | 'agency' | 'enterprise';
  goalTag?: string;
  countryCode: string;
  deviceType: string;
  occurredAt: string;
}

export interface AuditIssue {
  id: string;
  auditId: string;
  siteId: string;
  category: 'technical' | 'metadata' | 'structure' | 'media' | 'performance' | 'schema' | 'local' | 'ecommerce';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  targetUrl: string;
  evidence: string;
  consequence: string;
  recommendation: string;
  verificationMethod: string;
  fixStatus: 'detected' | 'previewed' | 'pending_approval' | 'applied' | 'rolled_back';
  requiresHumanApproval: boolean;
  pillar?: 'indexability' | 'architecture' | 'onpage' | 'schema_intl' | 'media_wcag' | 'security' | 'dynamic_js';
  impactScore?: number;
  effortLevel?: 'low' | 'medium' | 'high';
  snapshotBefore?: string;
  proposedPatch?: string;
  createdAt: string;
}

export interface AuditPillarScore {
  id: 'indexability' | 'architecture' | 'onpage' | 'schema_intl' | 'media_wcag' | 'security' | 'dynamic_js';
  label: string;
  score: number;
  passed: number;
  issues: number;
  weightPct: number;
}

export interface DynamicAuditMetrics {
  spaDetected: boolean;
  frameworkHints: string[];
  renderBlockingScripts: number;
  renderBlockingStyles: number;
  externalScriptsCount: number;
  inlineJsKb: number;
  htmlVsJsRisk: 'low' | 'medium' | 'high';
  noscriptFallback: boolean;
  estimatedLcpSec: number;
  estimatedCls: number;
  estimatedInpMs: number;
  cacheControlHeader: string;
  compressionEncoding: string;
  securityHeaders: Array<{ name: string; present: boolean; value: string; recommendation: string }>;
  headingJumps: number;
  modernImagePct: number;
  explicitImgDimensionsPct: number;
  docLang: string;
  mixedContentCount: number;
  sampledPages: Array<{
    url: string;
    httpStatus: number;
    loadMs: number;
    wordCount: number;
    titleLength: number;
    metaLength: number;
    h1Count: number;
    hasCanonical: boolean;
    hasJsonLd: boolean;
    imgMissingAlt: number;
  }>;
}

export interface AuditReport {
  id: string;
  siteId: string;
  auditType: 'express' | 'deep' | 'bridge';
  seoScore: number;
  loadSpeedMs: number;
  indexedPagesCount: number;
  criticalCount: number;
  warningCount: number;
  passedCount: number;
  source: 'crawler_live' | 'diagnostic_heuristic';
  summary: {
    title: string;
    metaDescription: string;
    hasCanonical: boolean;
    hasRobotsTxt: boolean;
    hasSitemapXml: boolean;
    hasSchemaJsonLd: boolean;
    hasViewport: boolean;
    hasOpenGraph: boolean;
    h1Count: number;
    imgCount: number;
    imgMissingAlt: number;
    internalLinks: number;
    externalLinks: number;
    htmlBytes: number;
    httpsEnabled: boolean;
    hreflangCount?: number;
    fetchNote?: string;
    titleWidthPxEst?: number;
    wordCount?: number;
    robotsDirectives?: string;
    sitemapUrlsCount?: number;
    schemaTypes?: string[];
  };
  pillars?: AuditPillarScore[];
  dynamicAudit?: DynamicAuditMetrics;
  entityKind?: AuditEntityKind;
  visualPreview?: SiteVisualPreview;
  languageProfile?: SiteLanguageProfile;
  quickChecklist?: QuickChecklistItem[];
  insightRadar?: InsightRadarAxis[];
  keywordProminence?: KeywordProminenceItem[];
  reportB2Key?: string;
  createdAt: string;
  issues: AuditIssue[];
}

export type AuditEntityKind =
  | 'website'
  | 'webapp_pwa'
  | 'youtube_video'
  | 'youtube_channel'
  | 'ecommerce_product'
  | 'local_business';

export type ReportLang = 'fr' | 'en' | 'es' | 'pt' | 'ar';

export type VisualXrayCategory = 'image' | 'tap_target' | 'heading' | 'link' | 'contrast' | 'font';
export type VisualXraySeverity = 'critical' | 'warning' | 'info';

export interface VisualXrayAnnotation {
  id: string;
  category: VisualXrayCategory;
  severity: VisualXraySeverity;
  viewport: 'desktop' | 'mobile';
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  selector: string;
  label: string;
  detail: string;
  fixHint: string;
  metric?: string;
  source: 'cloud_browser' | 'extension_dom';
}

export type AuditedImageIssueTag =
  | 'missing_alt'
  | 'empty_alt'
  | 'legacy_format'
  | 'missing_dimensions'
  | 'non_descriptive_name'
  | 'no_lazy';

export interface AuditedImageItem {
  url: string;
  alt: string;
  hasAlt: boolean;
  format: string;
  width?: number;
  height?: number;
  loading?: string;
  issueTags: AuditedImageIssueTag[];
}

export interface VisualXrayEngineStatus {
  cloudConfigured: boolean;
  provider: 'browserless' | 'cloudflare' | 'custom_endpoint' | 'pagespeed_fallback';
  b2Configured: boolean;
  extensionVersion: string;
}

export interface SiteVisualPreview {
  capturedUrl: string;
  finalUrl: string;
  entityKind: AuditEntityKind;
  title: string;
  description: string;
  siteName: string;
  logoUrl?: string;
  faviconUrl?: string;
  ogImageUrl?: string;
  twitterImageUrl?: string;
  themeColor?: string;
  desktopScreenshotDataUrl?: string;
  mobileScreenshotDataUrl?: string;
  desktopScreenshotUrl?: string;
  mobileScreenshotUrl?: string;
  desktopViewport?: { width: number; height: number };
  mobileViewport?: { width: number; height: number };
  xrayAnnotations?: VisualXrayAnnotation[];
  xraySource?: 'cloud_browser' | 'extension_dom' | 'pagespeed_only' | 'none';
  auditedImages?: AuditedImageItem[];
  screenshotSource:
    | 'cloud_browser_b2'
    | 'extension_capture'
    | 'pagespeed_live'
    | 'og_preview'
    | 'youtube_hd'
    | 'minimal_card';
  capturedAt: string;
}

export interface SiteLanguageProfile {
  detectedLang: string;
  languageLabel: string;
  confidence: 'high' | 'medium' | 'low';
  source: 'html_lang' | 'http_header' | 'og_locale' | 'hreflang' | 'tld' | 'text_heuristic';
  direction: 'ltr' | 'rtl';
  isCjk: boolean;
  htmlLangAttr?: string;
  ogLocale?: string;
  contentLangHeader?: string;
  hreflangs: Array<{ lang: string; url: string }>;
  mismatchWarning?: string;
}

export interface QuickChecklistItem {
  id: string;
  group: 'metadata' | 'structure' | 'keywords' | 'media' | 'technical' | 'multilingual';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  actionHint: string;
  codeSnippet?: string;
}

export interface InsightRadarAxis {
  id: 'technical' | 'content' | 'speed' | 'ux_a11y' | 'security' | 'ai_geo';
  label: string;
  score: number;
  weightPct: number;
  status: 'good' | 'warn' | 'critical';
}

export interface KeywordProminenceItem {
  term: string;
  count: number;
  densityPct: number;
  inTitle: boolean;
  inH1: boolean;
  inIntro: boolean;
}

export interface YouTubeAuditResult {
  kind: 'video' | 'channel';
  url: string;
  videoId?: string;
  channelHandle?: string;
  title: string;
  authorName: string;
  authorUrl: string;
  thumbnailUrl?: string;
  description: string;
  publishedAt?: string;
  duration?: string;
  viewCount?: number;
  likeCount?: number;
  commentCount?: number;
  subscriberCount?: number;
  viewsPerHour?: number;
  tags: string[];
  chapters: Array<{ time: string; label: string }>;
  score: number;
  checks: QuickChecklistItem[];
  apiEnriched: boolean;
  notice?: string;
  capturedAt: string;
}

export interface LinkProspectRecord {
  id: string;
  siteId: string;
  domain: string;
  pageUrl?: string;
  contactName?: string;
  contactEmail?: string;
  anchorPlanned?: string;
  status: 'to_contact' | 'contacted' | 'acquired' | 'lost';
  source: 'manual' | 'gsc_import' | 'crawler';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrawlPageSummary {
  url: string;
  httpStatus: number;
  contentHash: string;
  titleLength: number;
  metaLength: number;
  h1Count: number;
  wordCount: number;
  canonicalPresent: boolean;
  hreflangCount: number;
  isOrphan: boolean;
  loadMs: number;
}

export interface CrawlJob {
  id: string;
  siteId: string;
  status: 'completed' | 'failed';
  maxUrls: number;
  pagesCrawled: number;
  orphanCount: number;
  duplicateTitlesCount: number;
  thinContentCount: number;
  redirectChainsCount: number;
  robotsTxtOk: boolean;
  sitemapUrlsFound: number;
  pages: CrawlPageSummary[];
  reportB2Key: string;
  createdAt: string;
}

export interface KeywordRecord {
  id: string;
  siteId: string;
  term: string;
  intent: 'informational' | 'commercial' | 'transactional' | 'local' | 'navigational';
  cluster: string;
  targetUrl: string;
  volumeEst: number;
  difficulty: number;
  cpcUsd: number;
  positionObserved: number | null;
  positionDelta: number;
  dataStatus: DataStatus;
  source: string;
  observedAt: string;
}

export interface SerpObservation {
  id: string;
  siteId: string;
  term: string;
  engine: 'google' | 'bing' | 'yandex';
  countryCode: string;
  language: string;
  device: 'mobile' | 'desktop';
  position: number | null;
  urlRanked: string;
  provider: string;
  observedAt: string;
}

export type MediaCompressionPreset = 'max_economy' | 'balanced' | 'high_quality';

export interface B2MediaAsset {
  id: string;
  organizationId: string;
  siteId?: string;
  b2Bucket: string;
  b2ObjectKey: string;
  filename: string;
  mimeType: string;
  mediaKind: 'image' | 'video' | 'audio' | 'pdf' | 'zip' | 'other';
  classification: 'informative' | 'decorative' | 'logo' | 'product' | 'document' | 'media';
  sizeBytes: number;
  originalSizeBytes?: number;
  compressedSizeBytes?: number;
  compressionSavedPct?: number;
  compressionMethod?: string;
  publicUrl?: string;
  isPublic?: boolean;
  sha256Hash: string;
  altText: string;
  dimensions?: string;
  protectedWooCommerce?: boolean;
  webpAvailable?: boolean;
  transcriptStatus?: 'none' | 'authorized' | 'completed';
  schemaJsonLd?: string;
  seoStatus: 'optimized' | 'missing_alt' | 'needs_compression' | 'pending_review';
  createdAt: string;
}

export interface IdeaAnalysis {
  id: string;
  siteId: string;
  inputKind: 'text' | 'question' | 'topic' | 'url' | 'offer' | 'document' | 'image' | 'video';
  inputPreview: string;
  audience: string;
  searchIntent: string;
  differentiation: string;
  potentialLabel: string;
  cannibalizationRisk: 'low' | 'medium' | 'high';
  briefSummary: string;
  createdAt: string;
}

export interface CompetitorRecord {
  id: string;
  siteId: string;
  domain: string;
  displayName?: string;
  country?: string;
  countryCode?: string;
  category?: string;
  gdaScore?: number;
  visibilityScore: number;
  sharedKeywordsCount?: number;
  keywordGapCount: number;
  contentGapCount: number;
  avgPosition?: number;
  strengths?: string[];
  weaknesses?: string[];
  evolution?: Array<{ month: string; visibility: number; keywordsCount: number; top3Count: number }>;
  recentKeywordsWon?: string[];
  recentKeywordsLost?: string[];
  addedBy?: 'auto_detection' | 'user';
  changeSummary: string;
  dataStatus: DataStatus;
  lastCheckedAt: string;
}

export type InjectionPlacement =
  | 'above_the_fold'
  | 'h2_section'
  | 'faq_schema'
  | 'internal_link'
  | 'image_alt'
  | 'sitemap_indexnow';

export interface SemanticSurveillanceOpportunity {
  id: string;
  siteId: string;
  country: string;
  countryCode?: string;
  source?:
    | 'Google Trends'
    | 'Google'
    | 'Bing'
    | 'Yandex'
    | 'YouTube'
    | 'Facebook'
    | 'Genuis Data Network'
    | 'Search Console'
    | 'Rival Gap'
    | 'Perplexity / IA';
  query: string;
  intent: 'commercial' | 'informational' | 'transactional';
  volumeMonthly: number;
  growthPct: number;
  difficulty?: number;
  targetUrl: string;
  targetH2: string;
  proposedParagraph: string;
  proposedFaqSchema: { question: string; answer: string };
  injectionMode: 'manual' | 'auto_safe';
  recommendedPlacement?: InjectionPlacement;
  discoverySpeedLabel?: string;
  originCommentSnippet?: string;
  status: 'detected' | 'injected' | 'dismissed';
  injectedAt?: string;
  diffGuardId?: string;
}

export type SocialPlatform = 'whatsapp' | 'youtube' | 'facebook' | 'instagram' | 'linkedin' | 'tiktok' | 'x' | 'pinterest';
export type SocialCommentIntent = 'purchase' | 'question' | 'objection' | 'comparison' | 'support' | 'positive';

export interface SocialChannelRecord {
  id: string;
  siteId: string;
  platform: SocialPlatform;
  ownerKind: 'own' | 'competitor';
  name: string;
  url: string;
  handle: string;
  subscribers: number;
  monthlyViews: number;
  siteReferralVisits: number;
  engagementRatePct: number;
  topFormat: string;
  postingCadence: string;
  topKeywords: string[];
  dataStatus: DataStatus;
  lastSyncedAt: string;
}

export interface SocialCommentInsight {
  id: string;
  siteId: string;
  channelId: string;
  platform: SocialPlatform;
  channelName: string;
  sourceTitle: string;
  authorLabel: string;
  commentText: string;
  intent: SocialCommentIntent;
  confidencePct: number;
  extractedTopic: string;
  suggestedKeyword: string;
  convertedToOpportunityId?: string;
  observedAt: string;
}

export interface RecoveryIncident {
  id: string;
  siteId: string;
  title: string;
  dropPct: number;
  probableCause: string;
  causalityStatus: 'hypothesis' | 'verified';
  status: 'investigating' | 'mitigating' | 'verified' | 'closed';
  detectedAt: string;
}

export interface AgencyClient {
  id: string;
  ownerAgencyEmail?: string;
  clientName: string;
  contactEmail: string;
  contactPhone?: string;
  companyLegalName?: string;
  address?: string;
  countryCode?: string;
  city?: string;
  sitesCount: number;
  sitesQuota: number;
  creditsQuota: number;
  creditsUsed: number;
  whiteLabelEnabled: boolean;
  pricingMode?: 'markup_pct' | 'custom_price';
  baseWholesaleEur?: number;
  markupPct?: number;
  customMonthlyPriceEur?: number;
  currency?: string;
  billingCycle?: 'monthly' | 'annual';
  assignedSiteIds?: string[];
  notes?: string;
  status: 'active' | 'paused';
  createdAt?: string;
}

export interface AgentPermission {
  id: string;
  agentName: string;
  role: string;
  siteId: string;
  scopes: string[];
  humanApprovalRequired: string[];
  status: 'active' | 'revoked';
  lastRunAt?: string;
}

export interface AiTaskLog {
  id: string;
  siteId?: string;
  taskType: string;
  provider: string;
  model: string;
  tokensEst: number;
  creditsCharged: number;
  refunded: boolean;
  confidence: 'low' | 'medium' | 'high';
  createdAt: string;
}

export interface IntegrationOutboxItem {
  id: string;
  targetProduct: 'whatsads' | 'geniis';
  eventType: string;
  canonicalAssetId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'sent' | 'failed' | 'dead_letter';
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DlqItem {
  id: string;
  sourceProduct: 'whatsads' | 'geniis' | 'tracking';
  eventType: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  errorReason: string;
  attempts: number;
  replayedAt?: string;
  createdAt: string;
}

export interface IntegrationAuditLog {
  id: string;
  sourceProduct: string;
  endpoint: string;
  outcome: 'success' | 'rejected' | 'error' | 'rate_limited';
  statusCode: number;
  note: string;
  createdAt: string;
}

export interface AdminAuditEntry {
  id: string;
  actor: string;
  action: string;
  targetType: string;
  diffSummary: string;
  createdAt: string;
}

export interface AutopilotRun {
  id: string;
  siteId: string;
  issueId?: string;
  mode: AutopilotMode;
  step: string;
  actor: string;
  note: string;
  createdAt: string;
}

export interface ResourceCostMetrics {
  costPer1kEventsUsd: number;
  costPer1kCrawlsUsd: number;
  costPerSerpQueryUsd: number;
  costPerKeywordTrackedUsd: number;
  costPerAiTaskUsd: number;
  costPerReportUsd: number;
  costPerSiteUsd: number;
  costPerTenantUsd: number;
  computeUsd: number;
  storageB2Usd: number;
  bandwidthUsd: number;
  tokensUsed30d: number;
  cacheHitRatioPct: number;
  providerTotalUsd: number;
  estimatedMarginPct: number;
  budgetAlertPct: number;
}

export interface InfrastructureMetrics {
  storageMode: 'supabase_live' | 'local_store';
  environmentLabel: 'production' | 'staging';
  supabase: {
    configured: boolean;
    synced?: boolean;
    lastSyncAt?: string;
    lastSyncError?: string;
    authConfigured: boolean;
    diagnosticHint?: string;
    estimatedDiskBytes: number;
    estimatedDiskMb: number;
    diskBudgetMb: number;
    diskUsagePct: number;
    alertThresholdPct: number;
    mediaBytesInSupabase: number;
    base64BlockedCount?: number;
    egressSavedPct?: number;
    compressionSavingsMb?: number;
    rawEventsCount: number;
    rawEventsRetentionDays: number;
    rollupsCount: number;
    estimatedMonthlyEgressMb: number;
    egressBudgetGb: number;
    tableBreakdown: Array<{ table: string; rows: number; estimatedKb: number; retentionPolicy: string }>;
  };
  backblazeB2: {
    configured: boolean;
    diagnosticHint?: string;
    bucket: string;
    endpoint: string;
    totalAssets: number;
    totalBytes: number;
    totalMb: number;
    originalTotalMb?: number;
    savedBytes?: number;
    savedPct?: number;
    cdnActive: boolean;
  };
  render: {
    uptimeSeconds: number;
    nodeVersion: string;
    memoryMb: number;
    region: string;
    healthStatus: 'healthy';
  };
  gemini: {
    configured: boolean;
    defaultModel: string;
  };
  bridges: {
    geniisConfigured: boolean;
    whatsadsConfigured: boolean;
    whatsadsApiUrl: string;
    whatsadsOAuthReady: boolean;
    spotifyConfigured: boolean;
  };
  resourceCosts: ResourceCostMetrics;
}

export interface CreditTransaction {
  id: string;
  action: string;
  estimatedCredits: number;
  actualCredits: number;
  status: 'completed' | 'refunded';
  model?: string;
  createdAt: string;
}

export interface ContentDraft {
  id: string;
  siteId: string;
  title: string;
  kind: 'article' | 'landing' | 'product' | 'category' | 'service' | 'faq' | 'local_page' | 'multilingual';
  targetKeyword: string;
  version: number;
  status: 'draft' | 'pending_validation' | 'approved';
  duplicationScorePct: number;
  wordCount: number;
  body: string;
  metaDescription: string;
  createdAt: string;
}

export interface PlanConfig {
  code: PlanCode;
  version: number;
  name: string;
  audience: string;
  priceMonthlyLabel: string;
  priceAnnualLabel?: string;
  annualDiscountPercent?: number;
  annualBillingEnabled?: boolean;
  highlighted?: boolean;
  features?: string[];
  sitesLimit: number;
  crawlUrlsPerMonth: number;
  eventsPerMonth: number;
  keywordsLimit: number;
  storageB2Gb: number;
  creditsIncluded: number;
  competitiveWatchEnabled?: boolean;
  competitorsLimit?: number;
  manualSemanticInjectionEnabled?: boolean;
  autoSemanticInjectionEnabled?: boolean;
  autoInjectionMonthlyLimit?: number;
}

export type PlanFeatureCategory =
  | 'audit'
  | 'analytics'
  | 'content'
  | 'watch'
  | 'integrations'
  | 'agency'
  | 'ecosystem'
  | 'support';

export type PlanFeatureType = 'boolean' | 'quota' | 'tier' | 'credits' | 'teaser';

export type PlanFeatureBadge = 'none' | 'new' | 'popular' | 'exclusive' | 'beta' | 'partner' | 'soon';

export interface PlanFeatureAllocation {
  enabled: boolean;
  /** Numeric quota for 'quota' / 'teaser' or credit cost for 'credits'. */
  limit?: number;
  /** When true, displays 'Illimité' / 'Unlimited' for quota features. */
  unlimited?: boolean;
  /** Selected tier label for 'tier' features (e.g. 'Standard', 'Avancé', 'Dédié'). */
  tierValue?: string;
  /** Optional monthly credit unlock cost when enabled=false or type='credits'. */
  creditsCost?: number;
  /** Optional add-on monthly price in USD if sold separately. */
  addonPriceUsd?: number;
}

export interface PlanFeatureCatalogItem {
  id: string;
  key: string;
  category: PlanFeatureCategory;
  type: PlanFeatureType;
  labelFr: string;
  labelEn: string;
  descriptionFr?: string;
  descriptionEn?: string;
  unitFr?: string;
  unitEn?: string;
  tierOptionsFr?: string[];
  tierOptionsEn?: string[];
  badge?: PlanFeatureBadge;
  /** Optional link to an existing global featureFlag key. */
  linkedFlagKey?: string;
  /** Optional internal estimated monthly unit cost in USD (for admin margin simulator). */
  estimatedUnitCostUsd?: number;
  /** Optional promotional window (ISO date strings YYYY-MM-DD or full ISO). */
  promoStartsAt?: string;
  promoEndsAt?: string;
  promoLabelFr?: string;
  promoLabelEn?: string;
  /** Keep access for existing subscribers when toggled off on a plan. */
  grandfatherExisting?: boolean;
  showOnCard: boolean;
  showInComparison: boolean;
  archived?: boolean;
  order: number;
  source?: 'system' | 'admin';
  /** Optional overall add-on price in USD */
  addonPriceUsd?: number;
  allocations: Record<PlanCode, PlanFeatureAllocation>;
  createdAt: string;
  updatedAt: string;
}

export interface PlanFeatureEntitlement {
  id: string;
  key: string;
  category: PlanFeatureCategory;
  type: PlanFeatureType;
  allowed: boolean;
  globallyPaused: boolean;
  promoActive: boolean;
  canUnlockWithCredits?: boolean;
  reason?: 'included' | 'teaser' | 'credits_unlock' | 'addon' | 'plan_locked' | 'flag_paused';
  reasonFr?: string;
  limit?: number;
  unlimited?: boolean;
  tierValue?: string;
  creditsCost?: number;
  addonPriceUsd?: number;
  upgradePlanCode?: PlanCode;
}

export interface CreditPackConfig {
  id: string;
  credits: number;
  priceUsd: number;
  bonusLabel?: string;
  enabled: boolean;
  highlighted?: boolean;
}

export type PaidServiceBillingMode = 'included' | 'credits' | 'direct_payment';

export interface PaidServiceConfig {
  id: string;
  labelFr: string;
  labelEn: string;
  descriptionFr?: string;
  descriptionEn?: string;
  category: 'expert_mission' | 'studio_ai' | 'feature_addon';
  billingMode: PaidServiceBillingMode;
  priceUsd: number;
  creditsCost: number;
  enabled: boolean;
}

export type SignupRoleChoice = 'user' | 'agency';

export interface FixCategoryPriceRule {
  category: FixCategory;
  labelFr: string;
  labelEn: string;
  aiCreditsBase: number;
  aiVisualExtraCredits: number;
  expertUsdBase: number;
  enabled: boolean;
}

export interface ActionCreditCostItem {
  id: string;
  labelFr: string;
  labelEn: string;
  descriptionFr: string;
  creditsCost: number;
  freeIncluded: boolean;
  enabled: boolean;
}

export interface DynamicPricingMatrixConfig {
  fixCategories: FixCategoryPriceRule[];
  severityBonusAi: { critical: number; warning: number; info: number };
  severityBonusExpertUsd: { critical: number; warning: number; info: number };
  serverActionSurchargeUsd: number;
  batchDiscountThreshold: number;
  batchDiscountPercent: number;
  agencyWholesaleDiscountPercent: number;
  globalPromoPercent: number;
  globalPromoLabel: string;
  actionCosts: ActionCreditCostItem[];
  updatedAt: string;
}

export interface BotHitRecord {
  id: string;
  siteId: string;
  botFamily: string;
  userAgent: string;
  path: string;
  statusCode: number;
  source: string;
  observedAt: string;
}

export interface MembershipRecord {
  id: string;
  organizationId: string;
  userId: string;
  role: 'owner' | 'admin' | 'agency' | 'editor' | 'analyst' | 'viewer';
  createdAt?: string;
}

export interface DataNetworkBenchmarkSummary {
  thresholdMet: boolean;
  contributorsCount: number;
  minimumRequired: number;
  reason?: string;
  giveToGetCreditsUnlocked?: number;
  benchmarks: {
    avgSeoScore: number;
    avgLoadSpeedMs: number;
    avgBounceRatePct: number;
    computedAt: string;
    source: string;
  } | null;
}

export interface GeoMentionRecord {
  id: string;
  siteId: string;
  engine: 'ChatGPT' | 'Perplexity' | 'Claude' | 'Gemini' | 'Google AI Overview';
  query: string;
  brandMentioned: boolean;
  citedUrl: string;
  citationPosition: number | null;
  sentiment: 'positive' | 'neutral' | 'absent';
  aiReferrerVisits: number;
  source: DataSourceTag;
  observedAt: string;
}

export interface ProofOfIndexRow {
  url: string;
  botFamily: string;
  botHits30d: number;
  lastBotCrawlAt: string;
  indexedObserved: boolean;
  httpStatus: number;
  visitors30d: number;
  conversions30d: number;
  estimatedRevenueUsd: number;
  crawlWasteFlag: boolean;
  recommendation: string;
}

export interface ZeroPartyIntentSignal {
  path: string;
  eventsCount: number;
  avgScrollDepthPct: number;
  avgDurationSec: number;
  avgFormHesitationMs: number;
  internalQueries: string[];
  inferredIntent: 'discover' | 'compare' | 'high_intent' | 'friction_hesitating';
  recommendedAction: string;
}

export interface SeoDiffGuardRecord {
  id: string;
  siteId: string;
  issueId?: string;
  changeType: 'title' | 'canonical' | 'content' | 'internal_links' | 'robots' | 'schema';
  targetUrl: string;
  summary: string;
  beforeSnapshot: string;
  afterSnapshot: string;
  preWindowVisitors: number;
  postWindowVisitors: number;
  networkSeasonalDeltaPct: number;
  causalVerdict: 'positive' | 'neutral' | 'regression_alert';
  status: 'monitoring' | 'verified' | 'rolled_back';
  createdAt: string;
  updatedAt: string;
}

export type PaymentProvider = 'feexpay' | 'crypto_metamask' | 'crypto_trustwallet' | 'bank_transfer';
export type PaymentStatus = 'confirmed' | 'pending' | 'failed' | 'expired' | 'duplicate' | 'refunded';

export interface PaymentTransactionRecord {
  id: string;
  organizationId: string;
  actorEmail?: string;
  provider: PaymentProvider;
  kind: 'subscription' | 'credits_pack' | 'expert_mission' | 'service_purchase' | 'addon_purchase';
  planCode?: PlanCode;
  billingCycle?: 'monthly' | 'annual';
  serviceId?: string;
  addonFeatureId?: string;
  addonFeatureKey?: string;
  creditsAmount?: number;
  amountUsd: number;
  amountXof: number;
  currency: string;
  referenceCode: string;
  txHash?: string;
  walletAddress?: string;
  bankProofNote?: string;
  status: PaymentStatus;
  externalReference?: string;
  paymentUrl?: string;
  operatorId?: string;
  phoneMasked?: string;
  feexpayMode?: 'sandbox' | 'live';
  failureReason?: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface WordPressPackageInfo {
  version: string;
  releasedAt: string;
  filename: string;
  sizeBytes: number;
  sha256Checksum: string;
  compatibility: string[];
  changelog: Array<{ version: string; date: string; highlights: string[] }>;
  publicDownloadUrl: string;
}

export interface GeoDetailedTrafficNode {
  id: string;
  continent: 'Europe' | 'Afrique' | 'Amériques' | 'Asie' | 'Océanie';
  country: string;
  countryCode: string;
  city: string;
  district: string;
  lat: number;
  lng: number;
  impressionsCount: number;
  rawVisitsCount: number;
  realHumanVisitsCount: number;
  botsCount: number;
  blockedTrafficCount: number;
  repeatVisitorsCount: number;
  repeatRatePct: number;
  realBounceRatePct: number;
  avgDwellTimeSec: number;
  quickExitReasons: Array<{ reason: string; sharePct: number; count: number }>;
  demographics: {
    ageGroups: Array<{ range: '18-24' | '25-34' | '35-44' | '45-54' | '55+'; pct: number }>;
    topLanguages: string[];
    deviceBreakdown: { mobilePct: number; desktopPct: number; tabletPct: number };
  };
  goalsAchieved: {
    whatsappLeads: number;
    quoteRequests: number;
    ecommerceSales: number;
    totalValueUsd: number;
  };
  topVisitedPages: Array<{ path: string; visits: number; convRatePct: number }>;
}

export interface GscCoverageCategory {
  category:
    | 'indexed_valid'
    | 'crawled_not_indexed'
    | 'discovered_not_indexed'
    | 'redirect_page'
    | 'noindex_excluded'
    | 'robots_blocked'
    | 'error_404'
    | 'duplicate_no_canonical';
  label: string;
  count: number;
  trendPct: number;
  severity: 'good' | 'warning' | 'critical' | 'info';
  simpleExplanation: string;
  remediationAction: string;
  actionType: 'one_click_fix' | 'content_boost' | 'verify' | 'redirect_builder';
  affectedUrls: Array<{ url: string; lastCrawled: string; httpStatus: number; title: string }>;
}

export interface GscUrlInspectionResult {
  url: string;
  indexStatus:
    | 'indexed_and_live'
    | 'crawled_not_indexed'
    | 'discovered_not_indexed'
    | 'noindex_detected'
    | 'redirect_loop'
    | 'error_404';
  lastCrawlDate: string;
  crawlAgent: 'Googlebot Smartphone (Mobile-First)' | 'Googlebot Desktop';
  httpResponseCode: number;
  canonicalStatus: 'declared_and_matched' | 'google_selected_different' | 'missing';
  mobileUsability: 'usable_mobile' | 'clickable_elements_too_close' | 'content_wider_than_screen';
  coreWebVitals: {
    lcpSec: number;
    inpMs: number;
    cls: number;
    status: 'good' | 'needs_improvement' | 'poor';
  };
  structuredData: Array<{ type: string; valid: boolean; itemsFound: number; errorsCount: number }>;
  referringSitemap: string;
  actionSuggested: string;
}

export type ManagedUserRole = 'owner' | 'admin' | 'agency' | 'editor' | 'analyst' | 'viewer';
export type ManagedUserStatus = 'active' | 'invited' | 'suspended';

export interface UserModulePermissions {
  analytics: boolean;
  searchControl: boolean;
  audits: boolean;
  mediaStudio: boolean;
  wordpress: boolean;
  competitors: boolean;
  exports: boolean;
  billing: boolean;
  apiAccess: boolean;
  adminAccess: boolean;
}

export interface ManagedUserRecord {
  id: string;
  fullName: string;
  email: string;
  role: ManagedUserRole;
  status: ManagedUserStatus;
  planCode: PlanCode;
  avatarUrl?: string;
  jobTitle?: string;
  bio?: string;
  company?: string;
  phone?: string;
  whatsapp?: string;
  continent?: string;
  countryCode?: string;
  city?: string;
  address?: string;
  timezone?: string;
  preferredLanguage?: string;
  preferredCurrency?: string;
  localeExplicit?: boolean;
  creditsBalance?: number;
  purchasedAddonKeys?: string[];
  planSnapshot?: {
    planCode: PlanCode;
    version: number;
    entitlements: PlanFeatureEntitlement[];
    capturedAt: string;
  };
  maxSitesQuota?: number;
  monthlyAuditQuota?: number;
  storageQuotaMb?: number;
  billingCycle?: 'monthly' | 'annual' | 'custom';
  paymentMethod?: string;
  twoFactorEnabled?: boolean;
  forcePasswordReset?: boolean;
  emailVerified?: boolean;
  accountLocked?: boolean;
  assignedSiteIds?: string[];
  permissions?: Partial<UserModulePermissions>;
  tags?: string[];
  sitesCount: number;
  lastLoginAt?: string;
  lastIpCountry?: string;
  createdAt: string;
  updatedAt?: string;
  notes?: string;
  signupOriginRole?: SignupRoleChoice;
  businessActivity?: string;
  firstSiteUrl?: string;
  agencyName?: string;
  agencyClientRange?: string;
  agencyWebsite?: string;
  notifications?: UserNotificationPrefs;
}

export type BrandDisplayMode = 'logo_only' | 'text_only' | 'logo_and_text';

export interface SiteIdentityConfig {
  siteName: string;
  brandDisplayMode?: BrandDisplayMode;
  showSiteNameWithLogo?: boolean;
  tagline: string;
  shortDescription: string;
  logoLightUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  contactEmail: string;
  supportEmail: string;
  phone: string;
  whatsapp: string;
  address: string;
  city: string;
  country: string;
  openingHours: string;
  companyLegalName: string;
  registrationNumber: string;
  hostingProvider: string;
  socials: {
    facebook: string;
    instagram: string;
    linkedin: string;
    twitter: string;
    youtube: string;
  };
  updatedAt: string;
}

export interface GeneralSettingsConfig {
  defaultLanguage: string;
  currency: string;
  timezone: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationEnabled: boolean;
  announcementEnabled: boolean;
  announcementText: string;
  autoTrackingDefault: boolean;
  cookieConsentBanner: boolean;
  agencyAutoApprove?: boolean;
  defaultNewUserRole?: ManagedUserRole;
  defaultRolePermissions?: Partial<Record<ManagedUserRole, UserModulePermissions>>;
  updatedAt: string;
}

export interface TestAccountsEnabledMap {
  user: boolean;
  agency: boolean;
  admin: boolean;
}

export interface TestAccountsAvailability {
  enabled: boolean;
  accounts: TestAccountsEnabledMap;
  requirePasswords: TestAccountsEnabledMap;
}

export interface SecurityPolicyConfig {
  otpLength: number; // 4 to 10 digits
  otpTtlMinutes: number; // 1 to 30 minutes
  otpMaxAttempts: number; // 3 to 10 attempts
  otpLockoutMinutes: number; // 5 to 120 minutes
  otpMaxResends: number; // 1 to 10 resends
  otpResendCooldownSec: number; // 15 to 180 seconds (exponential base)
  otpAllowSandboxInDev: boolean; // strictly ignored when NODE_ENV === 'production'
  minPasswordLength: number; // 8 to 24 chars
  minPasswordClasses: number; // 2 to 4 classes (lower/upper/digit/symbol)
  blockCommonWeakPasswords: boolean;
  blockEmailInPassword: boolean;
  protectServersEnv: boolean;
  serversRequirePassword: boolean;
  serversRequireOtp: boolean;
  serversUnlockTtlMinutes: number; // 5 to 120 minutes
  serversOtpEmailOverride?: string;
  testAccountsEnabled?: TestAccountsEnabledMap;
  updatedAt: string;
  updatedBy?: string;
}

export interface AdminServersVaultStatus {
  protectionEnabled: boolean;
  requirePassword: boolean;
  requireOtp: boolean;
  unlockTtlMinutes: number;
  otpLength: number;
  otpTtlMinutes: number;
  passcodeConfigured: boolean;
  passcodeSource: 'env' | 'vault' | 'none';
  canClaimInitialPasscode: boolean;
  otpTargetMasked: string;
  emailProvider: {
    configured: boolean;
    provider: 'resend' | 'brevo' | 'smtp' | 'none';
    fromAddress: string;
    sandboxAllowed: boolean;
  };
  unlocked: boolean;
  unlockedUntil?: string;
}

export type PublicPageSlug = 'privacy' | 'legal' | 'about' | 'terms';

export interface PublicPageSection {
  heading: string;
  body: string;
}

export interface PublicPageRecord {
  slug: PublicPageSlug;
  titleFr: string;
  titleEn: string;
  subtitleFr: string;
  subtitleEn: string;
  kickerFr?: string;
  kickerEn?: string;
  highlightsFr?: string[];
  highlightsEn?: string[];
  sectionsFr: PublicPageSection[];
  sectionsEn: PublicPageSection[];
  published: boolean;
  updatedAt: string;
}

export interface PublicSiteConfigPayload {
  identity: SiteIdentityConfig;
  settings: GeneralSettingsConfig;
  pages: PublicPageRecord[];
  faqs?: PlatformFaqItem[];
  seoHead?: PlatformPublicSeoHead;
}

// ============================================================================
// Scheduled Audits
// ============================================================================
export type ScheduledAuditFrequency = 'once' | 'daily' | 'weekly' | 'monthly';
export type ScheduledAuditKind = 'express' | 'deep' | 'pagespeed' | 'images';

export interface ScheduledAuditRecord {
  id: string;
  siteId: string;
  siteName: string;
  label: string;
  kind: ScheduledAuditKind;
  strategy: 'mobile' | 'desktop' | 'both';
  frequency: ScheduledAuditFrequency;
  scheduledAt: string; // ISO datetime for next run
  timezone: string;
  status: 'active' | 'paused' | 'completed';
  alertDropThresholdPts: number;
  lastRunAt?: string;
  lastScore?: number;
  previousScore?: number;
  lastStatus?: 'ok' | 'regression_alert' | 'error';
  lastNote?: string;
  runCount: number;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// Official Google PageSpeed Insights v5 + Deep Image Audit
// ============================================================================
export interface PageSpeedAuditOpportunity {
  id: string;
  title: string;
  displayValue?: string;
  savingsMs?: number;
  savingsBytes?: number;
  score: number | null;
}

export interface PageSpeedStrategyResult {
  strategy: 'mobile' | 'desktop';
  source: 'google_psi_official' | 'heuristic_unavailable';
  fetchedAt: string;
  url: string;
  scores: {
    performance: number | null;
    accessibility: number | null;
    bestPractices: number | null;
    seo: number | null;
  };
  labMetrics: {
    lcpMs: number | null;
    cls: number | null;
    inpMs: number | null;
    fcpMs: number | null;
    ttfbMs: number | null;
    speedIndexMs: number | null;
    tbtMs: number | null;
  };
  fieldCrux?: {
    overallCategory?: string;
    lcpMs: number | null;
    inpMs: number | null;
    cls: number | null;
    fcpMs: number | null;
  } | null;
  opportunities: PageSpeedAuditOpportunity[];
  diagnosticsCount: number;
  notice?: string;
}

export interface ImageAuditItem {
  id: string;
  src: string;
  filename: string;
  format: string;
  alt: string;
  hasAlt: boolean;
  altDuplicate: boolean;
  hasDimensions: boolean;
  widthAttr?: string;
  heightAttr?: string;
  loadingAttr: string;
  fetchPriorityAttr: string;
  isAboveFoldCandidate: boolean;
  lazyLoadedHeroRisk: boolean;
  isModernFormat: boolean;
  isMixedContent: boolean;
  descriptiveFilename: boolean;
  httpStatus: number | null;
  contentLengthBytes: number | null;
  blockedByRobots: boolean;
  seoIssues: string[];
  estimatedSavingsKb: number;
  severity: 'good' | 'warning' | 'critical';
  recommendation: string;
}

export interface ImageAuditReport {
  siteId: string;
  url: string;
  scannedAt: string;
  totalImages: number;
  brokenCount: number;
  missingAltCount: number;
  heavyCount: number;
  nonModernCount: number;
  missingDimensionsCount: number;
  lazyHeroCount: number;
  totalBytesSampled: number;
  estimatedSavingsKb: number;
  hasOgImage: boolean;
  ogImageUrl: string;
  robotsDisallowsImages: boolean;
  healthScore: number;
  items: ImageAuditItem[];
}

// ============================================================================
// Agency Pro White-Label Suite (non-admin dedicated role)
// ============================================================================
export interface AgencyProfileConfig {
  ownerAgencyEmail?: string;
  agencyName: string;
  tagline: string;
  logoLightUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  primaryColor: string;
  customDomain: string;
  contactEmail: string;
  phone: string;
  whatsapp: string;
  address: string;
  city: string;
  countryCode: string;
  legalName: string;
  registrationNumber: string;
  taxNumber: string;
  bankDetails: string;
  defaultCurrency: string;
  defaultMarkupPct: number;
  adminWholesaleDiscountPct: number;
  defaultPaymentTermsDays: number;
  legalClauses: string;
  reportFooterNote: string;
  updatedAt: string;
}

export interface AgencyDocumentLine {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  wholesaleUnitCost?: number;
  taxPct?: number;
}

export interface AgencyQuoteRecord {
  id: string;
  ownerAgencyEmail?: string;
  number: string;
  clientId: string;
  clientName: string;
  currency: string;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted';
  issueDate: string;
  validUntil: string;
  lines: AgencyDocumentLine[];
  subtotal: number;
  taxTotal: number;
  total: number;
  estimatedMargin: number;
  clauses: string;
  notes?: string;
  convertedInvoiceId?: string;
  createdAt: string;
}

export interface AgencyInvoiceRecord {
  id: string;
  ownerAgencyEmail?: string;
  number: string;
  quoteId?: string;
  clientId: string;
  clientName: string;
  currency: string;
  status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';
  issueDate: string;
  dueDate: string;
  paidAt?: string;
  paymentMethod?: string;
  lines: AgencyDocumentLine[];
  subtotal: number;
  taxTotal: number;
  total: number;
  estimatedMargin: number;
  clauses: string;
  notes?: string;
  createdAt: string;
}

export interface AgencyTeamMember {
  id: string;
  ownerAgencyEmail?: string;
  fullName: string;
  email: string;
  role: 'manager' | 'seo_lead' | 'editor' | 'analyst' | 'viewer';
  assignedClientIds: string[];
  status: 'active' | 'invited' | 'suspended';
  salaryMonthlyUsd?: number;
  commissionRatePct?: number;
  payoutMethod?: string;
  totalPaidOutUsd?: number;
  lastPayoutAt?: string;
  createdAt: string;
}

export interface AgencyPayoutRecord {
  id: string;
  ownerAgencyEmail?: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  periodLabel: string;
  baseAmountUsd: number;
  commissionAmountUsd: number;
  bonusAmountUsd: number;
  totalAmountUsd: number;
  currency: string;
  paymentMethod: string;
  status: 'scheduled' | 'paid';
  paidAt?: string;
  note?: string;
  createdAt: string;
}

// ============================================================================
// Autonomous Local SEO Suite (Zero Google Business Dependency Required)
// ============================================================================
export interface LocalBranchRecord {
  id: string;
  siteId: string;
  name: string;
  category: string;
  address: string;
  district: string;
  city: string;
  postalCode?: string;
  countryCode: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  openingHours: string;
  serviceArea: string;
  lat?: number;
  lng?: number;
  websiteUrl?: string;
  napVerified: boolean;
  googleBusinessLinked: boolean;
  googleBusinessPlaceId?: string;
  bingPlacesLinked: boolean;
  schemaType: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocalPageRecord {
  id: string;
  siteId: string;
  branchId?: string;
  city: string;
  district: string;
  targetKeyword: string;
  slug: string;
  title: string;
  metaDescription: string;
  h1: string;
  bodyParagraph: string;
  faqQuestion: string;
  faqAnswer: string;
  status: 'draft' | 'ready' | 'injected';
  createdAt: string;
}

export interface LocalReviewRecord {
  id: string;
  siteId: string;
  branchId: string;
  authorName: string;
  rating: number; // 1..5
  source: 'direct_site' | 'whatsapp' | 'google_optional' | 'facebook' | 'directory';
  comment: string;
  reply?: string;
  repliedAt?: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  createdAt: string;
}

export interface LocalCitationRecord {
  id: string;
  siteId: string;
  branchId: string;
  directoryName: string;
  listingUrl?: string;
  napMatchStatus: 'consistent' | 'mismatch' | 'missing';
  mismatchNote?: string;
  lastCheckedAt: string;
}

// ============================================================================
// Genuis Fix Engine (3-Tier Google-Compliant Repair, Shield & Experts)
// ============================================================================
export type FixTier = 'standard_auto' | 'studio_advanced' | 'human_expert';
export type FixCategory =
  | 'title_meta'
  | 'canonical_index'
  | 'crawl_redirects'
  | 'structured_data'
  | 'images_media'
  | 'core_web_vitals'
  | 'security_headers'
  | 'content_links';
export type FixItemStatus = 'proposed' | 'approved' | 'applied' | 'rolled_back' | 'escalated';
export type FixDeployPlatform =
  | 'cloudflare_worker'
  | 'shopify'
  | 'webflow'
  | 'nextjs'
  | 'nginx'
  | 'apache'
  | 'html_gtm'
  | 'csv_json';

export interface GoogleGuidelineRef {
  code: string;
  domain: string;
  title: string;
  requirement: string;
  officialUrl: string;
  policyNote: string;
}

export interface FixVariant {
  id: string;
  label: string;
  title?: string;
  metaDescription?: string;
  contentSnippet?: string;
  altText?: string;
  rationale: string;
  googleCompliant: boolean;
}

export interface FixItemRecord {
  id: string;
  siteId: string;
  auditId?: string;
  issueId?: string;
  tier: FixTier;
  category: FixCategory;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  targetUrl: string;
  fieldLabel: string;
  beforeValue: string;
  afterValue: string;
  rollbackValue: string;
  estimatedScoreGainPts: number;
  creditCost: number;
  status: FixItemStatus;
  selectedVariantId?: string;
  variants?: FixVariant[];
  visualBrief?: {
    recommendedAlt: string;
    recommendedFilename: string;
    formatAdvice: string;
    dimensionsAdvice: string;
    compositionNote: string;
  };
  visualAssetId?: string;
  visualAssetUrl?: string;
  guideline: GoogleGuidelineRef;
  sourceLabel: string;
  feasibilityMode?: 'auto_console' | 'cms_manual';
  aiCreditsCost?: number;
  expertPriceUsd?: number;
  requiredAccessChannels?: string[];
  liveVerification?: {
    status: 'verified_live' | 'not_detected_yet' | 'unreachable';
    checkedAt: string;
    httpStatus?: number | null;
    detail: string;
    observedValue?: string;
  };
  appliedAt?: string;
  rolledBackAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SiteSeoBaseline {
  siteId: string;
  auditId: string;
  lockedAt: string;
  lockedBy: string;
  seoScore: number;
  httpsEnabled: boolean;
  hasCanonical: boolean;
  hasViewport: boolean;
  hasRobotsTxt: boolean;
  hasSitemapXml: boolean;
  h1Count: number;
  titleText: string;
  metaDescription: string;
  robotsDirectives: string;
  schemaTypes: string[];
}

export interface RegressionAlert {
  id: string;
  field: string;
  label: string;
  expected: string;
  observed: string;
  severity: 'critical' | 'warning';
  guideline: GoogleGuidelineRef;
}

export interface TitleExperimentRecord {
  id: string;
  siteId: string;
  targetUrl: string;
  variantA: string;
  variantB: string;
  durationDays: number;
  status: 'scheduled' | 'running_a' | 'running_b' | 'completed' | 'rolled_back';
  clicksA: number;
  impressionsA: number;
  clicksB: number;
  impressionsB: number;
  winner?: 'A' | 'B' | 'tie';
  startedAt: string;
  endsAt: string;
  updatedAt: string;
}

export type ExpertMissionScope =
  | 'technical_urgency'
  | 'editorial_refonte'
  | 'ecommerce_pack'
  | 'full_audit_remediation';
export type ExpertMissionStatus =
  | 'requested'
  | 'assigned'
  | 'in_progress'
  | 'qa_audit'
  | 'delivered';

export interface ExpertMissionMilestone {
  key: ExpertMissionStatus;
  label: string;
  completedAt?: string;
  note?: string;
}

export interface ExpertMissionNote {
  id: string;
  author: string;
  authorRole: 'client' | 'expert';
  body: string;
  createdAt: string;
}

export interface ExpertMissionRecord {
  id: string;
  siteId: string;
  siteName: string;
  scope: ExpertMissionScope;
  scopeLabel: string;
  status: ExpertMissionStatus;
  issueIds: string[];
  fixIds?: string[];
  issuesCount: number;
  criticalCount: number;
  quotedPriceUsd: number;
  estimatedDeliveryDays: number;
  paymentTransactionId?: string;
  paymentStatus?: PaymentStatus;
  assignedExpertName?: string;
  videoSummaryUrl?: string;
  followUpAuditDueAt?: string;
  j30VerifiedAt?: string;
  j30ScoreBefore?: number;
  j30ScoreAfter?: number;
  accessVaultEncrypted?: string;
  accessVaultSummary?: {
    channels: string[];
    loginUrlHost?: string;
    maskedUsername?: string;
    hasSecret: boolean;
    submittedAt: string;
    status: 'locked_encrypted' | 'viewed_by_expert' | 'purged';
  };
  milestones: ExpertMissionMilestone[];
  notes: ExpertMissionNote[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UniversalDeployPack {
  siteId: string;
  platform: FixDeployPlatform;
  platformLabel: string;
  filename: string;
  language: string;
  appliedItemsCount: number;
  previewOnly?: boolean;
  installSteps: string[];
  googleComplianceNote: string;
  code: string;
  generatedAt: string;
}

export interface SearchSitemapRecord {
  id: string;
  siteId: string;
  url: string;
  type: string;
  submittedAt: string;
  lastCheckedAt: string;
  httpStatus: number | null;
  status: 'ok' | 'unreachable' | 'invalid_xml';
  urlsDiscovered: number;
}

export interface FixEngineStatePayload {
  siteId: string;
  items: FixItemRecord[];
  baseline: SiteSeoBaseline | null;
  regressions: RegressionAlert[];
  experiments: TitleExperimentRecord[];
  expertMissions: ExpertMissionRecord[];
  studioAvailable: boolean;
  hasLiveConnector?: boolean;
  creditsBalance: number;
  pricing: {
    standardAuto: number;
    studioCopyCredits: number;
    studioVisualCredits: number;
    expertScopes: Array<{
      scope: ExpertMissionScope;
      label: string;
      description: string;
      baseUsd: number;
      perCriticalUsd: number;
      deliveryDays: number;
    }>;
  };
  guidelinesCount: number;
}

// ============================================================================
// Product Lifecycle Tracking (WordPress Plugin & Browser Extension)
// ============================================================================
export type LifecycleProduct = 'wordpress_plugin' | 'browser_extension';

export type LifecycleEventType =
  | 'download'
  | 'install'
  | 'activate'
  | 'action'
  | 'update'
  | 'deactivate'
  | 'uninstall'
  | 'feedback';

export interface LifecycleEventRecord {
  id: string;
  product: LifecycleProduct;
  eventType: LifecycleEventType;
  instanceId: string; // Anonymous install ID or siteKey
  userId?: string;
  userEmail?: string;
  siteKey?: string;
  siteDomain?: string;
  browser?: string; // chrome | edge | brave | opera | firefox | safari | other
  browserVersion?: string;
  pluginVersion: string;
  wpVersion?: string;
  phpVersion?: string;
  countryCode?: string;
  language?: string;
  actionName?: string; // e.g., 'audit_run', 'redirect_added', 'indexnow_ping', 'youtube_audit', 'sync_saas'
  actionTarget?: string; // sanitized domain/path only (no query tokens)
  reasonPhase?: 'activate' | 'deactivate' | 'uninstall';
  reasonCode?: string;
  reasonText?: string;
  source: 'server_download' | 'wp_plugin' | 'browser_ext' | 'feedback_page';
  meta?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface LifecycleInstanceSummary {
  instanceId: string;
  product: LifecycleProduct;
  userEmail?: string;
  siteDomain?: string;
  siteKey?: string;
  browser?: string;
  pluginVersion: string;
  wpVersion?: string;
  phpVersion?: string;
  countryCode?: string;
  status: 'downloaded' | 'active' | 'deactivated' | 'uninstalled';
  actionsCount: number;
  downloadsCount: number;
  lastActionName?: string;
  lastReasonPhase?: 'activate' | 'deactivate' | 'uninstall';
  lastReasonCode?: string;
  lastReasonText?: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface LifecycleAnalyticsPayload {
  product: LifecycleProduct;
  totals: {
    downloads: number;
    installs: number;
    activations: number;
    activeInstances: number;
    deactivations: number;
    uninstalls: number;
    actions: number;
    feedbackCount: number;
    uniqueInstances: number;
  };
  byReason: {
    activate: Array<{ code: string; label: string; count: number }>;
    uninstall: Array<{ code: string; label: string; count: number }>;
  };
  byBrowser: Array<{ name: string; count: number }>;
  byVersion: Array<{ version: string; count: number }>;
  dailyTrend: Array<{ date: string; downloads: number; activations: number; actions: number; uninstalls: number }>;
  instances: LifecycleInstanceSummary[];
  events: LifecycleEventRecord[];
  comments: Array<{
    id: string;
    instanceId: string;
    userEmail?: string;
    siteDomain?: string;
    browser?: string;
    phase: 'activate' | 'deactivate' | 'uninstall';
    reasonCode?: string;
    reasonText: string;
    createdAt: string;
  }>;
}

export interface WordPressLiveSiteStatus {
  siteId: string;
  siteName: string;
  normalizedDomain: string;
  siteUrl: string;
  genuisSiteKey: string;
  wpBridgeSecretConfigured: boolean;
  wpBridgeKeyId?: string;
  status: 'active' | 'deactivated' | 'uninstalled' | 'downloaded' | 'not_installed';
  isOnline: boolean;
  pluginVersion: string;
  wpVersion?: string;
  phpVersion?: string;
  actionsCount: number;
  downloadsCount: number;
  lastActionName?: string;
  lastEventType?: LifecycleEventType;
  lastSeenAt?: string;
  firstSeenAt?: string;
}

export interface WordPressLiveStatusPayload {
  totals: {
    totalSites: number;
    activeSites: number;
    onlineNow: number;
    totalActions: number;
    totalDownloads: number;
  };
  sites: WordPressLiveSiteStatus[];
  recentEvents: LifecycleEventRecord[];
  syncedAt: string;
}

// ============================================================================
// Sovereign Internal Copilot (Zero-Hallucination, Multi-Tenant, Voice & Actions)
// ============================================================================
export type CopilotLang = 'fr' | 'en' | 'es' | 'de' | 'pt' | 'it' | 'ar' | 'nl';
export type CopilotTone = 'simple' | 'expert';
export type CopilotVeracity = 'measured' | 'correlated' | 'not_measured';
export type CopilotModuleScope = 'seo' | 'keywords' | 'audits' | 'analytics';

export type CopilotActionType =
  | 'add_site'
  | 'run_audit'
  | 'run_crawl'
  | 'add_keyword'
  | 'scan_recovery'
  | 'auto_detect_competitors'
  | 'generate_standard_fixes'
  | 'apply_safe_fix'
  | 'verify_tracking'
  | 'switch_site'
  | 'start_guide'
  | 'open_view';

export interface CopilotEvidenceItem {
  label: string;
  value: string;
  source: string;
  veracity: CopilotVeracity;
  detail?: string;
}

export interface CopilotNavigationHint {
  view: string;
  siteId?: string;
  label: string;
}

export interface CopilotGuideHint {
  guideId: string;
  label: string;
  targetView: string;
}

export interface CopilotPendingAction {
  id: string;
  type: CopilotActionType;
  title: string;
  summary: string;
  targetView: string;
  targetSiteId?: string;
  targetUrl?: string;
  requiredPermission: keyof CopilotPermissionSettings;
  estimatedCredits: number;
  status: 'pending' | 'executed' | 'cancelled' | 'failed';
  params: Record<string, string | number | boolean | undefined>;
  resultSummary?: string;
  errorMessage?: string;
  directLinkLabel?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  spokenSummary?: string;
  veracity?: CopilotVeracity;
  tone?: CopilotTone;
  detectedLang?: CopilotLang;
  dir?: 'ltr' | 'rtl';
  evidence?: CopilotEvidenceItem[];
  pendingAction?: CopilotPendingAction;
  navigationHint?: CopilotNavigationHint;
  guideHint?: CopilotGuideHint;
  suggestedFollowUps?: string[];
  inputKind?: 'text' | 'voice';
  brandName?: string;
  createdAt: string;
}

export interface CopilotContextMemory {
  lastSiteId?: string;
  lastModule?: string;
  lastActionType?: string;
}

export interface CopilotSessionSummary {
  id: string;
  ownerKey: string;
  scope: 'workspace' | 'portal';
  portalClientId?: string;
  siteId?: string;
  title: string;
  tone: CopilotTone;
  preferredReplyLang?: CopilotLang;
  lockedLang?: CopilotLang | 'auto';
  contextMemory?: CopilotContextMemory;
  messageCount: number;
  lastMessagePreview?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CopilotSession {
  id: string;
  ownerKey: string;
  scope: 'workspace' | 'portal';
  portalClientId?: string;
  siteId?: string;
  title: string;
  tone: CopilotTone;
  preferredReplyLang?: CopilotLang;
  lockedLang?: CopilotLang | 'auto';
  contextMemory?: CopilotContextMemory;
  messages: CopilotMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface CopilotPermissionSettings {
  readAnalytics: boolean;
  readSearch: boolean;
  readKeywords: boolean;
  readAudits: boolean;
  readRepairs: boolean;
  readAgency: boolean;
  proposeActions: boolean;
  executeSiteCreate: boolean;
  executeAuditCrawl: boolean;
  executeKeywords: boolean;
  executeRepairs: boolean;
  autoNavigate: boolean;
  autoReadVoice: boolean;
  voiceSpeed: number;
  visualGuideEnabled?: boolean;
  dismissedGuides?: string[];
}

export interface AgencyCopilotClientOverride {
  enabled: boolean;
  welcomeMessage?: string;
  allowedModules?: CopilotModuleScope[];
}

export interface AgencyCopilotConfig {
  enabled: boolean;
  assistantName?: string;
  welcomeMessage?: string;
  defaultTone: CopilotTone;
  allowedModules: CopilotModuleScope[];
  clientOverrides?: Record<string, AgencyCopilotClientOverride>;
  updatedAt: string;
}

export interface CopilotBriefingPayload {
  generatedAt: string;
  brandName: string;
  siteId?: string;
  siteName?: string;
  writtenSummary: string;
  spokenScript: string;
  alertsCount: number;
  criticalCount: number;
  evidence: CopilotEvidenceItem[];
}

export interface SiteToolkitWidgetConfig {
  cookieBannerEnabled: boolean;
  contactWidgetEnabled: boolean;
  accessibilityWidgetEnabled: boolean;
  aiVisitorAssistantEnabled: boolean;
  trustBadgeEnabled: boolean;
  uxSentinelEnabled: boolean;
  accentColor: string;
  assistantWelcome: string;
  assistantLanguage: string;
}

export interface SiteToolkitBioLink {
  label: string;
  url: string;
}

export interface SiteToolkitConfig {
  siteId: string;
  publicSlug: string;
  companyName: string;
  legalRepresentative: string;
  contactEmail: string;
  phone: string;
  whatsapp: string;
  address: string;
  countryCode: string;
  language: string;
  detectedTools: string[];
  autoLegalEnabled: boolean;
  autoPrivacyEnabled: boolean;
  autoContactEnabled: boolean;
  autoSitemapEnabled: boolean;
  autoBioEnabled: boolean;
  autoStatusEnabled: boolean;
  customSitemapUrls: string[];
  bioTagline: string;
  bioLinks: SiteToolkitBioLink[];
  widgets: SiteToolkitWidgetConfig;
  preferredLinkMode?: 'site' | 'hosted';
  customDomain?: string;
  updatedAt: string;
}

export interface SiteToolkitLinks {
  legalUrl: string;
  privacyUrl: string;
  contactUrl: string;
  sitemapUrl: string;
  bioUrl: string;
  statusUrl: string;
  robotsUrl?: string;
  siteOrigin?: string;
  siteDomain?: string;
  preferredSource?: 'site' | 'hosted';
  siteUrls?: {
    contact: string;
    legal: string;
    privacy: string;
    sitemap: string;
    robots: string;
    bio: string;
  };
  hostedUrls?: {
    contact: string;
    legal: string;
    privacy: string;
    sitemap: string;
    robots: string;
    bio: string;
    status: string;
  };
}

export interface SiteHealthIssue {
  code: string;
  severity: 'critical' | 'warning' | 'ok';
  title: string;
  fixAdvice: string;
}

export interface SiteHealthReport {
  siteId: string;
  checkedAt: string;
  httpStatus: number | null;
  responseMs: number | null;
  isOnline: boolean;
  uptimeNote: string;
  sslValid: boolean;
  sslIssuer?: string;
  sslExpiresAt?: string;
  sslDaysRemaining?: number | null;
  dnsResolved: boolean;
  emailMxOk: boolean;
  emailSpfOk: boolean;
  emailDmarcOk: boolean;
  emailDmarcPolicy?: string;
  securityHeaders: {
    hsts: boolean;
    xFrame: boolean;
    xContentType: boolean;
    csp: boolean;
  };
  sitemapFound: boolean;
  robotsFound: boolean;
  issues: SiteHealthIssue[];
}

export interface SiteLeadRecord {
  id: string;
  siteId: string;
  source: 'hosted_contact' | 'widget_form' | 'widget_assistant' | 'bio_page';
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  pagePath?: string;
  status: 'new' | 'replied' | 'archived';
  createdAt: string;
}

export interface SiteUxSignalItem {
  id: string;
  kind: 'rage_click' | 'js_error' | 'broken_link';
  path: string;
  detail: string;
  count: number;
  lastSeenAt: string;
}

export interface SiteUxTelemetrySummary {
  siteId: string;
  rageClicksCount: number;
  jsErrorsCount: number;
  brokenLinksCount: number;
  recentSignals: SiteUxSignalItem[];
  updatedAt: string;
}

// ============================================================================
// Platform Self-SEO, Dynamic FAQs, War Room & User Profiles (100% Real Data)
// ============================================================================
export type PlatformFaqCategory = 'start' | 'seo' | 'wordpress' | 'pricing' | 'privacy';

export interface PlatformFaqItem {
  id: string;
  category: PlatformFaqCategory;
  questionFr: string;
  questionEn: string;
  answerFr: string;
  answerEn: string;
  order: number;
  published: boolean;
  source: 'admin' | 'war_room_keyword';
  keywordRef?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSeoConfig {
  canonicalUrl: string;
  metaTitle: string;
  metaDescription: string;
  targetKeywords: string[];
  robotsTxt: string;
  ga4MeasurementId: string;
  ga4PropertyId: string;
  gscVerificationToken: string;
  gscSiteUrl: string;
  indexNowKey: string;
  autopilotMinorEnabled: boolean;
  settingsLocked: boolean;
  updatedAt: string;
}

export interface PlatformPublicSeoHead {
  canonicalUrl: string;
  metaTitle: string;
  metaDescription: string;
  ga4MeasurementId: string;
  gscVerificationToken: string;
  robotsUrl: string;
  sitemapUrl: string;
}

export interface PlatformGa4Snapshot {
  id: string;
  periodDays: number;
  sessions: number;
  users: number;
  pageviews: number;
  conversions: number;
  bounceRatePct: number;
  source: 'ga4_oauth_official' | 'manual_import';
  importedAt: string;
}

export interface PlatformAuditCheck {
  id: string;
  guidelineCode: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  observedValue: string;
  recommendation: string;
  officialUrl: string;
}

export interface PlatformWarRoomAuditSnapshot {
  auditedAt: string;
  targetUrl: string;
  httpStatus: number | null;
  loadMs: number;
  ttfbMs: number;
  seoScore: number;
  technicalScore: number;
  speedScore: number;
  indexabilityScore: number;
  hasRobotsTxt: boolean;
  hasSitemapXml: boolean;
  hasSchemaJsonLd: boolean;
  hasCanonical: boolean;
  hasViewport: boolean;
  hasOpenGraph: boolean;
  titleText: string;
  metaDescription: string;
  h1Count: number;
  wordCount: number;
  imgCount: number;
  imgMissingAlt: number;
  httpsEnabled: boolean;
  checks: PlatformAuditCheck[];
  source: 'live_http_audit';
  notice?: string;
}

export interface PlatformWarRoomKeyword {
  id: string;
  keyword: string;
  countryCode: string;
  channel: 'google' | 'youtube' | 'local' | 'ai_search';
  source: 'google_suggest' | 'gsc_official' | 'csv_import';
  clicks: number | null;
  impressions: number | null;
  ctrPct: number | null;
  position: number | null;
  status: 'new' | 'faq_created' | 'meta_applied' | 'archived';
  faqId?: string;
  createdAt: string;
}

export interface PlatformWarRoomCompetitor {
  id: string;
  url: string;
  domain: string;
  name: string;
  countryCode: string;
  lastCheckedAt: string;
  httpStatus: number | null;
  ttfbMs: number | null;
  titleText: string;
  h1Text: string;
  metaDescription: string;
  httpsEnabled: boolean;
  hasSchemaJsonLd: boolean;
  wordCount: number;
  keywordOverlapPct: number;
  sharedTerms: string[];
  error?: string;
}

export interface PlatformVisitorSessionRecord {
  id: string;
  visitorKey: string;
  ipMasked: string;
  countryCode: string;
  deviceType: 'mobile' | 'desktop' | 'tablet';
  browser: string;
  os: string;
  referrerHost: string;
  isReturning: boolean;
  isAdmin: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  totalDurationSec: number;
  pageviewsCount: number;
  actionsCount: number;
  maxScrollPct: number;
  pages: Array<{ path: string; views: number; durationSec: number; maxScrollPct: number }>;
  actions: Array<{ kind: string; label: string; path: string; scrollPct: number; occurredAt: string }>;
  detectedIntent?: string;
  aiSummary?: string;
}

export interface PlatformBotCrawlRecord {
  id: string;
  botFamily: string;
  userAgent: string;
  path: string;
  statusCode: number;
  observedAt: string;
}

export interface PlatformWarRoomDecision {
  id: string;
  priority: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  guidelineCode: string;
  actionType: 'config_ga4' | 'config_gsc' | 'config_seo' | 'run_pagespeed' | 'run_images' | 'ping_indexnow' | 'open_faqs' | 'open_keywords';
  actionLabel: string;
}

export interface PlatformWarRoomState {
  lastAudit?: PlatformWarRoomAuditSnapshot;
  lastPageSpeedMobile?: PageSpeedStrategyResult;
  lastPageSpeedDesktop?: PageSpeedStrategyResult;
  lastImageAudit?: ImageAuditReport;
  lastIndexNowPingAt?: string;
  lastIndexNowStatus?: string;
  ga4Snapshots: PlatformGa4Snapshot[];
  keywords: PlatformWarRoomKeyword[];
  competitors: PlatformWarRoomCompetitor[];
  botCrawls: PlatformBotCrawlRecord[];
  visitorSessions: PlatformVisitorSessionRecord[];
  updatedAt: string;
}

export interface UserNotificationPrefs {
  emailAlerts: boolean;
  sslAlerts: boolean;
  leadAlerts: boolean;
  weeklyDigest: boolean;
}

export interface UserProfileViewPayload {
  id: string;
  fullName: string;
  email: string;
  role: ManagedUserRole;
  avatarUrl?: string;
  jobTitle?: string;
  bio?: string;
  company?: string;
  phone?: string;
  whatsapp?: string;
  countryCode?: string;
  city?: string;
  address?: string;
  timezone?: string;
  preferredLanguage?: string;
  preferredCurrency?: string;
  businessActivity?: string;
  firstSiteUrl?: string;
  agencyName?: string;
  agencyWebsite?: string;
  twoFactorEnabled?: boolean;
  emailVerified?: boolean;
  planCode: PlanCode;
  hasPasswordAuth: boolean;
  isTestAccount?: boolean;
  defaultOtpEmail?: string;
  notifications: UserNotificationPrefs;
  updatedAt?: string;
}

export type WhatsAdsCampaignSource =
  | 'whatsapp_status'
  | 'whatsapp_channel'
  | 'tiktok'
  | 'youtube'
  | 'facebook'
  | 'instagram'
  | 'telegram'
  | 'web';

export type WhatsAdsCampaignObjective =
  | 'traffic'
  | 'whatsapp_leads'
  | 'conversions'
  | 'awareness';

export interface WhatsAdsContextPrefill {
  sourceType?: 'site' | 'audit' | 'keyword' | 'page' | 'wp_post' | 'woo_product' | 'smart_link';
  siteId?: string;
  siteName?: string;
  sourceUrl?: string;
  title?: string;
  excerpt?: string;
  featuredImage?: string;
  productPrice?: string;
  currency?: string;
  seoScore?: number;
  focusKeyword?: string;
  postId?: number;
  postType?: string;
  loadSpeedMs?: number;
  hasOgImage?: boolean;
  trackerActive?: boolean;
}

export interface WhatsAdsWalletInfo {
  balance: number;
  currency: string;
  escrowBalance?: number;
  worthCredits?: number;
  organizationName?: string;
}

export interface WhatsAdsWorthPrediction {
  estimatedViews: number;
  estimatedVerifiedWorthViews: number;
  estimatedClicks: number;
  estimatedLeads: number;
  estimatedCostPerVerifiedView: number;
  confidenceScore: number;
  recommendedBudget?: number;
  currency?: string;
}

export interface WhatsAdsStudioMediaVariant {
  id: string;
  url: string;
  thumbnailUrl?: string;
  aspectRatio: '1:1' | '4:5' | '9:16' | '16:9';
  caption?: string;
  headline?: string;
  source?: string;
}

export interface WhatsAdsCampaignDraft {
  contextKey: string;
  title: string;
  destinationUrl: string;
  sources: WhatsAdsCampaignSource[];
  objective: WhatsAdsCampaignObjective;
  hookText: string;
  ctaLabel: string;
  targetCountries: string;
  targetInterests: string;
  targetLanguage: string;
  budgetAmount: number;
  budgetCurrency: string;
  durationDays: number;
  primaryMediaUrl: string;
  storyMediaUrl: string;
  bannerMediaUrl: string;
  updatedAt: string;
}

export interface WhatsAdsCampaignRecord {
  id: string;
  title: string;
  status: 'draft' | 'moderation' | 'active' | 'paused' | 'completed' | string;
  sources: WhatsAdsCampaignSource[];
  objective?: string;
  destinationUrl?: string;
  budgetAmount?: number;
  budgetCurrency?: string;
  spentAmount: number;
  impressions: number;
  worthVerifiedViews: number;
  clicks: number;
  leads: number;
  createdAt?: string;
  updatedAt?: string;
  timeline?: Array<{
    date: string;
    impressions: number;
    worthViews: number;
    clicks: number;
    leads: number;
    spend: number;
  }>;
}

export interface WhatsAdsAutopilotProposal {
  id: string;
  campaignId?: string;
  campaignTitle?: string;
  title: string;
  rationale: string;
  expectedImpact?: string;
  priority?: 'high' | 'medium' | 'low';
  status: 'pending' | 'approved' | 'rejected' | 'applied';
  createdAt?: string;
}

export interface WhatsAdsCockpitStatus {
  connected: boolean;
  needsReauth?: boolean;
  authMode: 'oauth_pkce' | 'not_connected';
  oauthConfigured: boolean;
  bridgeConfigured: boolean;
  hasClientSecret: boolean;
  whatsadsApiUrl: string;
  whatsadsWebUrl: string;
  whatsadsOrigin: string;
  clientId: string;
  accountLabel?: string;
  whatsadsOrganizationId?: string;
  whatsadsOrganizationName?: string;
  scopes: string[];
  expiresAt?: number;
  workspaceEmbedEnabled: boolean;
  ssoTicketEnabled: boolean;
  wallet?: WhatsAdsWalletInfo | null;
}

export type GeniisEmbedTab = 'campaigns' | 'agents' | 'chat' | 'stats';

export interface GeniisEmbedContext {
  source?: 'overview' | 'dashboard' | 'audit' | 'keyword' | 'analytics' | 'intelligence' | 'integrations' | 'public_wp' | 'wp_post' | 'woo_product' | 'site';
  siteId?: string;
  siteName?: string;
  siteUrl?: string;
  seoScore?: number;
  criticalIssuesCount?: number;
  topIssues?: Array<{ title: string; severity: string; pageUrl?: string }>;
  keyword?: string;
  targetUrl?: string;
  postId?: number;
  postType?: string;
  postTitle?: string;
  postExcerpt?: string;
  postUrl?: string;
  lang?: string;
}

export interface GeniisEmbedSessionResponse {
  ok: boolean;
  status?: 'ok' | 'unconfigured' | 'auth_required' | 'unreachable';
  embedUrl?: string;
  ticket?: string;
  allowedOrigin?: string;
  expiresAt?: string;
  expiresInSeconds?: number;
  launchUrl?: string;
  connectUrl?: string;
  missingVars?: string[];
  message?: string;
}

export interface GeniisFullLaunchResponse {
  ok: boolean;
  status?: 'ok' | 'unconfigured' | 'unreachable';
  launchUrl?: string;
  expiresInSeconds?: number;
  expiresAt?: string;
  message?: string;
}

export type AppNotificationTone = 'success' | 'info' | 'warning' | 'error';

export type AppNotificationCategory =
  | 'system'
  | 'admin'
  | 'site'
  | 'audit'
  | 'seo'
  | 'billing'
  | 'agency'
  | 'account'
  | 'security'
  | 'sync';

export type AppNotificationScope = 'user' | 'admin' | 'global';

export interface AppNotificationRecord {
  id: string;
  ownerKey: string;
  scope: AppNotificationScope;
  tone: AppNotificationTone;
  category: AppNotificationCategory;
  title: string;
  message: string;
  sourceAction?: string;
  siteId?: string;
  dedupeKey?: string;
  read: boolean;
  readBy?: string[];
  dismissedBy?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AppNotificationListResponse {
  ok: boolean;
  notifications: AppNotificationRecord[];
  unreadCount: number;
  syncedAt: string;
  storageMode: 'supabase_live' | 'local_store';
}

export type SmartLinkPlatform =
  | 'whatsapp'
  | 'whatsapp_channel'
  | 'facebook'
  | 'tiktok'
  | 'x'
  | 'instagram'
  | 'youtube'
  | 'linkedin'
  | 'telegram'
  | 'other';

export interface SmartLinkRecord {
  id: string;
  organizationId: string;
  ownerUserId?: string;
  siteId?: string;
  slug: string;
  platform: SmartLinkPlatform;
  title: string;
  destinationUrl: string;
  originalInput: string;
  prefillMessage?: string;
  refTag: string;
  channelLabel?: string;
  status: 'active' | 'paused';
  sourceProduct?: 'genuis' | 'whatsads';
  linkedStorefrontId?: string;
  linkedStorefrontUrl?: string;
  humanClicks: number;
  botClicks: number;
  conversions: number;
  revenueAmount: number;
  verifiedConversions?: number;
  verifiedRevenueAmount?: number;
  manualConversions?: number;
  manualRevenueAmount?: number;
  whatsAdsBoostClicks?: number;
  revenueCurrency: string;
  adminSuspended?: boolean;
  adminSuspendReason?: string;
  adminSuspendedAt?: string;
  abuseFlag?: 'none' | 'suspicious_traffic' | 'blocked_domain' | 'manual_review';
  abuseFlagReason?: string;
  flaggedAt?: string;
  lastHealthStatus?: 'ok' | 'broken' | 'slow' | 'unchecked';
  lastHealthHttpCode?: number;
  lastHealthLatencyMs?: number;
  lastHealthCheckedAt?: string;
  createdAt: string;
  updatedAt: string;
  lastClickAt?: string;
}

export interface SmartLinkClickEvent {
  id: string;
  linkId: string;
  organizationId: string;
  siteId?: string;
  timestamp: string;
  isBot: boolean;
  botReason?: string;
  countryCode: string;
  device: 'mobile' | 'desktop' | 'tablet';
  os: string;
  browser: string;
  referrerSource: string;
  viaQr: boolean;
  hourOfDay: number;
  dayOfWeek: number;
}

export interface SmartLinkRecommendation {
  id: string;
  severity: 'info' | 'warning' | 'opportunity' | 'boost';
  title: string;
  message: string;
  actionLabel: string;
  actionKind: 'whatsads' | 'edit_link' | 'qr' | 'health' | 'copy';
  whatsAdsPrefill?: WhatsAdsContextPrefill;
}

export interface SmartLinkEnriched extends SmartLinkRecord {
  shortUrl: string;
  qrShortUrl: string;
  topDevice: string;
  topOs: string;
  topCountry: string;
  topReferrer: string;
  peakHour: number | null;
  qrScans: number;
  clicks7d: number;
  clicks30d: number;
  conversionRatePct: number;
  needsWhatsAdsBoost: boolean;
  recommendations: SmartLinkRecommendation[];
  dailySpark: Array<{ day: string; human: number; bot: number }>;
}

export interface SmartLinksPlanLimits {
  free: number;
  starter: number;
  pro: number;
  agency: number;
  enterprise: number;
}

export interface SmartLinksAdminConfig {
  shortDomain: string;
  lowTrafficMonthlyVisitorsThreshold: number;
  lowClicks7dThreshold: number;
  autoBoostZeroSales: boolean;
  whatsAdsBoostPromptEnabled: boolean;
  autoSyncWhatsAdsStorefronts: boolean;
  retentionDays: number;
  blockSuspiciousDomains: boolean;
  blockedDomains: string[];
  planLimits: SmartLinksPlanLimits;
  updatedAt?: string;
}

export interface SmartLinksSyncedStorefrontOption {
  id: string;
  label: string;
  url: string;
  source: 'whatsads_site' | 'whatsads_link';
}

export interface SmartLinksSummary {
  totalLinks: number;
  activeLinks: number;
  suspendedLinks: number;
  totalHumanClicks: number;
  totalBotClicks: number;
  totalConversions: number;
  totalRevenue: number;
  verifiedConversions: number;
  verifiedRevenue: number;
  manualConversions: number;
  manualRevenue: number;
  whatsAdsBoostClicks: number;
  whatsAdsSyncedCount: number;
  revenueCurrency: string;
  totalQrScans: number;
  clicks7d: number;
  needsWhatsAdsBoostCount: number;
  bestPlatform: SmartLinkPlatform | null;
  peakHourGlobal: number | null;
  globalRecommendations: SmartLinkRecommendation[];
}

export interface SmartLinksPayload {
  links: SmartLinkEnriched[];
  summary: SmartLinksSummary;
  shortDomain: string;
  shortDomainIsPreview: boolean;
  whatsAdsBoostPromptEnabled: boolean;
  thresholds: {
    lowTrafficMonthlyVisitorsThreshold: number;
    lowClicks7dThreshold: number;
    autoBoostZeroSales: boolean;
  };
  syncedStorefronts: SmartLinksSyncedStorefrontOption[];
  planLimit: number | null;
  remainingLinks: number | null;
}

export interface SmartLinksAdminAlert {
  id: string;
  linkId: string;
  linkTitle: string;
  slug: string;
  organizationId: string;
  severity: 'critical' | 'warning' | 'info';
  kind: 'broken' | 'bot_spike' | 'click_burst' | 'flagged' | 'suspended';
  message: string;
  timestamp: string;
}

export interface SmartLinksAdminLinkRow {
  id: string;
  slug: string;
  title: string;
  platform: SmartLinkPlatform;
  organizationId: string;
  organizationName: string;
  ownerUserId?: string;
  ownerEmail?: string;
  siteId?: string;
  siteName?: string;
  destinationUrl: string;
  shortUrl: string;
  sourceProduct: 'genuis' | 'whatsads';
  status: 'active' | 'paused';
  adminSuspended: boolean;
  adminSuspendReason?: string;
  abuseFlag?: 'none' | 'suspicious_traffic' | 'blocked_domain' | 'manual_review';
  abuseFlagReason?: string;
  humanClicks: number;
  botClicks: number;
  qrScans: number;
  verifiedConversions: number;
  verifiedRevenue: number;
  manualConversions: number;
  manualRevenue: number;
  whatsAdsBoostClicks: number;
  revenueCurrency: string;
  lastHealthStatus?: 'ok' | 'broken' | 'slow' | 'unchecked';
  lastHealthHttpCode?: number;
  createdAt: string;
  lastClickAt?: string;
}

export interface SmartLinksAdminOverviewPayload {
  config: SmartLinksAdminConfig;
  effectiveShortDomain: string;
  shortDomainIsPreview: boolean;
  bridgeSecretConfigured: boolean;
  totalClickEventsStored: number;
  summary: {
    totalLinks: number;
    activeLinks: number;
    pausedLinks: number;
    suspendedLinks: number;
    brokenLinks: number;
    whatsAdsSyncedCount: number;
    flaggedCount: number;
    totalHumanClicks: number;
    totalBotClicks: number;
    totalQrScans: number;
    verifiedConversions: number;
    verifiedRevenue: number;
    manualConversions: number;
    manualRevenue: number;
    totalConversions: number;
    totalRevenue: number;
    whatsAdsBoostClicks: number;
    revenueCurrency: string;
  };
  byPlatform: Array<{ platform: SmartLinkPlatform; links: number; humanClicks: number; conversions: number }>;
  alerts: SmartLinksAdminAlert[];
  links: SmartLinksAdminLinkRow[];
}

export type DuplicateSeverity = 'unique' | 'similar' | 'duplicate';

export type DuplicateKind =
  | 'text_overlap'
  | 'local_cannibalization'
  | 'link_duplicate'
  | 'nap_duplicate'
  | 'cross_site_storefront';

export type DuplicateEntityKind = 'local_page' | 'smart_link' | 'branch' | 'site_url' | 'whatsads_storefront';

export interface DuplicateMatchItem {
  id: string;
  pairKey: string;
  kind: DuplicateKind;
  severity: DuplicateSeverity;
  scorePct: number;
  sourceKind: DuplicateEntityKind;
  sourceId: string;
  sourceLabel: string;
  sourceUrl?: string;
  targetKind: DuplicateEntityKind;
  targetId: string;
  targetLabel: string;
  targetUrl?: string;
  reason: string;
  recommendation: string;
  resolvedCanonicalId?: string;
}

export interface DuplicateCheckResult {
  status: DuplicateSeverity;
  scorePct: number;
  uniqueScorePct: number;
  matches: DuplicateMatchItem[];
}

export interface DuplicateCanonicalDecision {
  id: string;
  organizationId: string;
  siteId?: string;
  pairKey: string;
  primaryKind: DuplicateEntityKind;
  primaryId: string;
  primaryLabel: string;
  primaryUrl?: string;
  secondaryKind: DuplicateEntityKind;
  secondaryId: string;
  secondaryLabel: string;
  secondaryUrl?: string;
  updatedAt: string;
}

export interface TwoVoiceRewriteResult {
  similarityPct: number;
  googleVoice: {
    title: string;
    h1: string;
    metaDescription: string;
    bodyParagraph: string;
    faqQuestion: string;
    faqAnswer: string;
  };
  salesVoice: {
    headline: string;
    bodyParagraph: string;
    ctaLine: string;
    whatsappPrefill: string;
  };
}

export interface DuplicateScanReport {
  scannedAt: string;
  uniqueScorePct: number;
  totalChecked: number;
  livePagesScanned: number;
  duplicatesCount: number;
  similarCount: number;
  matches: DuplicateMatchItem[];
  canonicalDecisions: DuplicateCanonicalDecision[];
}

export interface AdminDuplicateRadarPayload {
  summary: {
    totalSites: number;
    totalLocalPages: number;
    totalLinks: number;
    totalMatches: number;
    duplicatesCount: number;
    similarCount: number;
    canonicalResolvedCount: number;
    avgUniqueScorePct: number;
  };
  byKind: Record<DuplicateKind, number>;
  items: Array<
    DuplicateMatchItem & {
      organizationId: string;
      organizationName: string;
      siteId?: string;
      siteName?: string;
    }
  >;
}




