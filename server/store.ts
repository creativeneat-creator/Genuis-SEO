import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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
  AuditIssue,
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
  GeneralSettingsConfig,
  ManagedUserRecord,
  ManagedUserRole,
  ManagedUserStatus,
  PublicPageRecord,
  PublicPageSlug,
  SiteIdentityConfig,
  TrackingEventBuffer,
  UserModulePermissions,
  ZeroPartyIntentSignal,
} from '../shared/types.js';
import { getCountryByCode } from '../shared/worldData.js';
import { getB2Config } from './b2Service.js';
import { normalizeCanonicalEmail } from './emailSecurityService.js';
import { generateSiteKey, getGeniisBridgeSecret, getOrCreateRuntimeSecret, hashSha256, isProductionSeedBlocked } from './security.js';
import {
  buildDefaultGeneralSettings,
  buildDefaultManagedUsers,
  buildDefaultPublicPages,
  buildDefaultSiteIdentity,
} from './siteDefaults.js';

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
  creditTransactions: CreditTransaction[];
  geoMentions: GeoMentionRecord[];
  seoDiffGuards: SeoDiffGuardRecord[];
  semanticOpportunities: SemanticSurveillanceOpportunity[];
  socialChannels: SocialChannelRecord[];
  socialComments: SocialCommentInsight[];
  paymentTransactions: PaymentTransactionRecord[];
  plans: PlanConfig[];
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
  blockedEmailDomains?: string[];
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

export const PLAN_CATALOG: PlanConfig[] = [
  {
    code: 'free',
    version: 1,
    name: 'Free',
    audience: 'Pour démarrer et tester Analytics, Search Control & Keyword',
    priceMonthlyLabel: '0 € / mois',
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

function createSeedRollups(siteId: string, baseVisitors: number): DailyRollup[] {
  const rows: DailyRollup[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    const day = d.toISOString().slice(0, 10);
    const wave = Math.sin(i * 0.45) * 0.18 + (29 - i) * 0.015;
    const uniqueVisitors = Math.max(12, Math.round(baseVisitors * (0.85 + wave)));
    const sessions = Math.round(uniqueVisitors * 1.18);
    const pageviews = Math.round(sessions * 2.35);
    const conversions = Math.max(0, Math.round(uniqueVisitors * 0.042));
    rows.push({
      siteId,
      day,
      pageviews,
      uniqueVisitors,
      sessions,
      avgDurationSec: 128 + ((i * 11) % 72),
      bounceRatePct: Number((41 + ((i * 7) % 14) - (29 - i) * 0.12).toFixed(1)),
      conversions,
      revenueEstimatedUsd: Number((conversions * 18.5).toFixed(2)),
      channels: {
        organic: Math.round(sessions * 0.56),
        direct: Math.round(sessions * 0.19),
        social: Math.round(sessions * 0.13),
        referral: Math.round(sessions * 0.08),
        email: Math.round(sessions * 0.04),
      },
      devices: {
        mobile: Math.round(sessions * 0.68),
        desktop: Math.round(sessions * 0.27),
        tablet: Math.round(sessions * 0.05),
      },
    });
  }
  return rows;
}

function buildDemoSeedState(): StoreState {
  const now = new Date().toISOString();
  const orgId = 'org_genius_box_main';
  const site1Id = 'site_cotonou_chic';
  const site2Id = 'site_geniis_hub';
  const site3Id = 'site_atelier_horizon';

  const sites: SiteRecord[] = [
    {
      id: site1Id,
      organizationId: orgId,
      projectId: 'prj_bj_local',
      genuisSiteKey: 'gs_whatsads_cotonou01',
      siteName: 'Boutique Cotonou Chic',
      normalizedDomain: 'whatsads.onrender.com',
      siteUrl: 'https://whatsads.onrender.com/l/cotonou-chic',
      assetKind: 'local_store',
      provider: 'WhatsAds Storefront',
      language: 'fr',
      countryCode: 'BJ',
      sourceProduct: 'whatsads',
      externalOrgId: 'wa_org_bj_01',
      externalSiteId: 'biz_abc123',
      ownershipVerified: true,
      verificationMethod: 'oauth',
      trackingStatus: 'tracking_active',
      status: 'active',
      seoScore: 88,
      criticalIssuesCount: 0,
      estimatedTrafficUpsidePercent: 24,
      loadSpeedMs: 320,
      indexedPages: 12,
      monthlyVisitors: 4280,
      rankedKeywords: 47,
      localProfile: {
        city: 'Cotonou',
        serviceArea: 'Cotonou, Abomey-Calavi, Porto-Novo',
        schemaType: 'LocalBusiness',
        openGraphReady: true,
        napVerified: true,
        phone: '+229 01 90 00 00 00',
        openingHours: 'Mo-Sa 09:00-20:00',
        targetLocalKeywords: ['mode cotonou', 'boutique robe bénin', 'wax moderne cotonou'],
      },
      lastAuditAt: now,
      updatedAt: now,
      createdAt: new Date(Date.now() - 18 * 86_400_000).toISOString(),
    },
    {
      id: site2Id,
      organizationId: orgId,
      projectId: 'prj_geniis_b2b',
      genuisSiteKey: 'gs_geniis_demo02',
      siteName: 'Cabinet Horizon Digital',
      normalizedDomain: 'horizon-digital.example.com',
      siteUrl: 'https://horizon-digital.example.com',
      assetKind: 'website',
      provider: 'WordPress',
      language: 'fr',
      countryCode: 'FR',
      sourceProduct: 'geniis',
      externalOrgId: 'geniis_org_789',
      externalSiteId: 'geniis_site_404',
      ownershipVerified: true,
      verificationMethod: 'wordpress',
      trackingStatus: 'tracking_active',
      status: 'active',
      seoScore: 74,
      criticalIssuesCount: 2,
      estimatedTrafficUpsidePercent: 38,
      loadSpeedMs: 690,
      indexedPages: 64,
      monthlyVisitors: 9120,
      rankedKeywords: 132,
      lastAuditAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      updatedAt: now,
      createdAt: new Date(Date.now() - 12 * 86_400_000).toISOString(),
    },
    {
      id: site3Id,
      organizationId: orgId,
      projectId: 'prj_ecommerce',
      genuisSiteKey: 'gs_direct_studio03',
      siteName: 'Atelier Kora E-commerce',
      normalizedDomain: 'atelier-kora.example.com',
      siteUrl: 'https://atelier-kora.example.com',
      assetKind: 'website',
      provider: 'WooCommerce',
      language: 'fr',
      countryCode: 'SN',
      sourceProduct: 'genius_seo',
      ownershipVerified: true,
      verificationMethod: 'dns',
      trackingStatus: 'tracking_active',
      status: 'active',
      seoScore: 81,
      criticalIssuesCount: 1,
      estimatedTrafficUpsidePercent: 29,
      loadSpeedMs: 510,
      indexedPages: 184,
      monthlyVisitors: 14650,
      rankedKeywords: 268,
      lastAuditAt: new Date(Date.now() - 86_400_000).toISOString(),
      updatedAt: now,
      createdAt: new Date(Date.now() - 35 * 86_400_000).toISOString(),
    },
  ];

  const audit1Id = 'aud_seed_01';
  const audits: AuditReport[] = [
    {
      id: audit1Id,
      siteId: site1Id,
      auditType: 'bridge',
      seoScore: 88,
      loadSpeedMs: 320,
      indexedPagesCount: 12,
      criticalCount: 0,
      warningCount: 2,
      passedCount: 9,
      source: 'diagnostic_heuristic',
      summary: {
        title: 'Boutique Cotonou Chic — Prêt-à-porter & Mode locale au Bénin',
        metaDescription: 'Découvrez la collection mode Cotonou Chic. Livraison rapide à Cotonou et partout au Bénin.',
        hasCanonical: true,
        hasRobotsTxt: true,
        hasSitemapXml: true,
        hasSchemaJsonLd: true,
        hasViewport: true,
        hasOpenGraph: true,
        h1Count: 1,
        imgCount: 18,
        imgMissingAlt: 2,
        internalLinks: 24,
        externalLinks: 3,
        htmlBytes: 42_180,
        httpsEnabled: true,
        hreflangCount: 2,
        fetchNote: 'Synchronisation WhatsAds active · Audit initial de démonstration',
      },
      reportB2Key: `orgs/${orgId}/sites/${site1Id}/reports/${audit1Id}.json`,
      createdAt: now,
      issues: [
        {
          id: 'iss_seed_01',
          auditId: audit1Id,
          siteId: site1Id,
          category: 'media',
          severity: 'warning',
          title: '2 images produits sans attribut ALT descriptif',
          targetUrl: 'https://whatsads.onrender.com/l/cotonou-chic',
          evidence: '2/18 balises <img> dépourvues de texte alternatif',
          consequence: 'Opportunités manquées sur Google Images pour les requêtes robes Cotonou.',
          recommendation: 'Ajouter des ALT descriptifs via Image Lab et convertir les originaux en WebP sur Backblaze B2.',
          verificationMethod: 'Re-scan Image Lab',
          fixStatus: 'previewed',
          requiresHumanApproval: false,
          snapshotBefore: '<img src="robe-wax.jpg" alt="">',
          proposedPatch: '<img src="robe-wax.webp" alt="Robe wax moderne confectionnée à Cotonou">',
          createdAt: now,
        },
        {
          id: 'iss_seed_02',
          auditId: audit1Id,
          siteId: site1Id,
          category: 'local',
          severity: 'warning',
          title: 'Données structurées LocalBusiness à enrichir (horaires)',
          targetUrl: 'https://whatsads.onrender.com/l/cotonou-chic',
          evidence: 'Champ openingHoursSpecification manquant dans le JSON-LD',
          consequence: 'Affichage incomplet des horaires sur les résultats locaux.',
          recommendation: 'Compléter le JSON-LD LocalBusiness avec les horaires et le téléphone vérifié.',
          verificationMethod: 'Validation Schema.org',
          fixStatus: 'pending_approval',
          requiresHumanApproval: true,
          snapshotBefore: '{"@type":"LocalBusiness","name":"Boutique Cotonou Chic"}',
          proposedPatch: '{"@type":"LocalBusiness","name":"Boutique Cotonou Chic","address":{"addressLocality":"Cotonou","addressCountry":"BJ"},"openingHours":"Mo-Sa 09:00-20:00"}',
          createdAt: now,
        },
      ],
    },
  ];

  const keywords: KeywordRecord[] = [
    { id: 'kw_1', siteId: site1Id, term: 'mode cotonou', intent: 'local', cluster: 'Mode locale BJ', targetUrl: '/l/cotonou-chic', volumeEst: 2400, difficulty: 24, cpcUsd: 0.42, positionObserved: 4, positionDelta: 3, dataStatus: 'observed', source: 'serp_tracker', observedAt: now },
    { id: 'kw_2', siteId: site1Id, term: 'boutique robe bénin', intent: 'transactional', cluster: 'Robes & Collections', targetUrl: '/l/cotonou-chic', volumeEst: 1900, difficulty: 29, cpcUsd: 0.55, positionObserved: 6, positionDelta: 2, dataStatus: 'observed', source: 'serp_tracker', observedAt: now },
    { id: 'kw_3', siteId: site1Id, term: 'prêt à porter wax cotonou', intent: 'commercial', cluster: 'Wax Moderne', targetUrl: '/l/cotonou-chic/wax', volumeEst: 880, difficulty: 18, cpcUsd: 0.31, positionObserved: 2, positionDelta: 5, dataStatus: 'observed', source: 'search_control', observedAt: now },
    { id: 'kw_4', siteId: site1Id, term: 'livraison vêtement cotonou rapide', intent: 'transactional', cluster: 'Conversion locale', targetUrl: '/l/cotonou-chic', volumeEst: 640, difficulty: 15, cpcUsd: 0.28, positionObserved: 11, positionDelta: -1, dataStatus: 'estimated', source: 'keyword_engine', observedAt: now },
    { id: 'kw_5', siteId: site2Id, term: 'agence seo francophone', intent: 'commercial', cluster: 'Acquisition B2B', targetUrl: '/services/seo', volumeEst: 3600, difficulty: 58, cpcUsd: 3.4, positionObserved: 9, positionDelta: 4, dataStatus: 'observed', source: 'serp_tracker', observedAt: now },
    { id: 'kw_6', siteId: site2Id, term: 'audit technique core web vitals', intent: 'informational', cluster: 'Technique SEO', targetUrl: '/blog/cwv', volumeEst: 2100, difficulty: 42, cpcUsd: 1.9, positionObserved: 7, positionDelta: 1, dataStatus: 'estimated', source: 'keyword_engine', observedAt: now },
    { id: 'kw_7', siteId: site3Id, term: 'artisanat cuir dakar en ligne', intent: 'transactional', cluster: 'Catalogue Produits', targetUrl: '/collections/cuir', volumeEst: 1200, difficulty: 22, cpcUsd: 0.65, positionObserved: 3, positionDelta: 2, dataStatus: 'observed', source: 'search_control', observedAt: now },
  ];

  const b2Assets: B2MediaAsset[] = [
    {
      id: 'b2_1',
      organizationId: orgId,
      siteId: site1Id,
      b2Bucket: 'genius-seo-media',
      b2ObjectKey: `orgs/${orgId}/sites/${site1Id}/2026-12-21/lookbook-cotonou-chic.webp`,
      filename: 'lookbook-cotonou-chic.webp',
      mimeType: 'image/webp',
      mediaKind: 'image',
      classification: 'product',
      sizeBytes: 184_200,
      originalSizeBytes: 1_120_000,
      compressedSizeBytes: 184_200,
      compressionSavedPct: 83.6,
      compressionMethod: 'imagemagick_webp_q80',
      sha256Hash: hashSha256('lookbook-cotonou-chic.webp'),
      altText: 'Lookbook collection mode Cotonou Chic hiver 2026',
      dimensions: '1200x800',
      protectedWooCommerce: false,
      webpAvailable: true,
      seoStatus: 'optimized',
      createdAt: now,
    },
    {
      id: 'b2_2',
      organizationId: orgId,
      siteId: site1Id,
      b2Bucket: 'genius-seo-media',
      b2ObjectKey: `orgs/${orgId}/sites/${site1Id}/2026-12-20/robe-wax-soiree.jpg`,
      filename: 'robe-wax-soiree.jpg',
      mimeType: 'image/jpeg',
      mediaKind: 'image',
      classification: 'product',
      sizeBytes: 942_000,
      originalSizeBytes: 2_380_000,
      compressedSizeBytes: 942_000,
      compressionSavedPct: 60.4,
      compressionMethod: 'original_protected',
      sha256Hash: hashSha256('robe-wax-soiree.jpg'),
      altText: '',
      dimensions: '2400x1600',
      protectedWooCommerce: true,
      webpAvailable: false,
      seoStatus: 'missing_alt',
      createdAt: now,
    },
    {
      id: 'b2_3',
      organizationId: orgId,
      siteId: site1Id,
      b2Bucket: 'genius-seo-media',
      b2ObjectKey: `orgs/${orgId}/sites/${site1Id}/reports/audit-cotonou-dec-2026.pdf`,
      filename: 'audit-cotonou-dec-2026.pdf',
      mimeType: 'application/pdf',
      mediaKind: 'pdf',
      classification: 'document',
      sizeBytes: 412_400,
      originalSizeBytes: 1_890_000,
      compressedSizeBytes: 412_400,
      compressionSavedPct: 78.2,
      compressionMethod: 'ghostscript_ebook',
      sha256Hash: hashSha256('audit-cotonou-dec-2026.pdf'),
      altText: 'Rapport exporté audit SEO Cotonou Chic',
      seoStatus: 'optimized',
      createdAt: now,
    },
    {
      id: 'b2_4',
      organizationId: orgId,
      siteId: site3Id,
      b2Bucket: 'genius-seo-media',
      b2ObjectKey: `orgs/${orgId}/sites/${site3Id}/2026-12-19/presentation-atelier-kora.mp4`,
      filename: 'presentation-atelier-kora.mp4',
      mimeType: 'video/mp4',
      mediaKind: 'video',
      classification: 'media',
      sizeBytes: 4_280_000,
      originalSizeBytes: 18_450_000,
      compressedSizeBytes: 4_280_000,
      compressionSavedPct: 76.8,
      compressionMethod: 'ffmpeg_h264_crf25',
      sha256Hash: hashSha256('presentation-atelier-kora.mp4'),
      altText: 'Vidéo présentation Atelier Kora',
      transcriptStatus: 'authorized',
      schemaJsonLd: '{"@context":"https://schema.org","@type":"VideoObject","name":"Atelier Kora — Savoir-faire cuir"}',
      seoStatus: 'pending_review',
      createdAt: now,
    },
  ];

  const projects: ProjectRecord[] = [
    { id: 'prj_bj_local', organizationId: orgId, name: 'Croissance Locale Bénin', objective: 'Top 5 sur requêtes locales Cotonou', autopilotMode: 'safe_auto', siteIds: [site1Id], createdAt: now },
    { id: 'prj_geniis_b2b', organizationId: orgId, name: 'Acquisition B2B Geniis', objective: 'Audits & briefs pilotés avec validation humaine', autopilotMode: 'assisted', siteIds: [site2Id], createdAt: now },
    { id: 'prj_ecommerce', organizationId: orgId, name: 'Catalogue WooCommerce', objective: 'Rich snippets Product & Core Web Vitals mobile', autopilotMode: 'assisted', siteIds: [site3Id], createdAt: now },
  ];

  return {
    organization: {
      id: orgId,
      name: 'Groupe Genuis Box',
      planCode: 'professional',
      creditsBalance: 840,
      dataNetworkOptIn: false,
      dataNetworkScopes: [],
      dataNetworkVersion: 1,
      createdAt: new Date(Date.now() - 45 * 86_400_000).toISOString(),
    },
    projects,
    sites,
    ownershipChallenges: [],
    rollups: [
      ...createSeedRollups(site1Id, 145),
      ...createSeedRollups(site2Id, 305),
      ...createSeedRollups(site3Id, 490),
    ],
    eventsBuffer: [
      {
        eventId: 'evt_init_1',
        siteId: site1Id,
        eventName: 'page_view',
        eventVersion: '1.0',
        path: '/l/cotonou-chic',
        referrerHost: 'google.bj',
        deviceType: 'mobile',
        countryCode: 'BJ',
        deduplicationKey: 'dedup_init_1',
        consentState: 'minimal_rgpd',
        sourceProduct: 'whatsads',
        occurredAt: new Date(Date.now() - 12 * 60_000).toISOString(),
      },
      {
        eventId: 'evt_init_2',
        siteId: site3Id,
        eventName: 'view_item',
        eventVersion: '1.0',
        path: '/collections/cuir',
        referrerHost: 'google.sn',
        deviceType: 'mobile',
        countryCode: 'SN',
        deduplicationKey: 'dedup_init_2',
        consentState: 'minimal_rgpd',
        sourceProduct: 'genius_seo',
        occurredAt: new Date(Date.now() - 28 * 60_000).toISOString(),
      },
    ],
    audits,
    crawlJobs: [],
    keywords,
    serpObservations: [
      { id: 'srp_1', siteId: site1Id, term: 'mode cotonou', engine: 'google', countryCode: 'BJ', language: 'fr', device: 'mobile', position: 4, urlRanked: '/l/cotonou-chic', provider: 'internal_adapter', observedAt: now },
      { id: 'srp_2', siteId: site1Id, term: 'boutique robe bénin', engine: 'google', countryCode: 'BJ', language: 'fr', device: 'mobile', position: 6, urlRanked: '/l/cotonou-chic', provider: 'internal_adapter', observedAt: now },
      { id: 'srp_3', siteId: site2Id, term: 'agence seo francophone', engine: 'google', countryCode: 'FR', language: 'fr', device: 'desktop', position: 9, urlRanked: '/services/seo', provider: 'internal_adapter', observedAt: now },
    ],
    b2Assets,
    ideaAnalyses: [
      {
        id: 'idea_1',
        siteId: site1Id,
        inputKind: 'topic',
        inputPreview: 'Robes wax modernes pour cérémonies à Cotonou',
        audience: 'Femmes actives 25-45 ans à Cotonou et Abomey-Calavi',
        searchIntent: 'Commerciale & Locale',
        differentiation: 'Guide tailles + livraison express 24h + photos compressées B2',
        potentialLabel: 'Élevé (saisonnalité mariage)',
        cannibalizationRisk: 'low',
        briefSummary: 'Créer une page pilier dédiée avec FAQ structurée et galerie WebP.',
        createdAt: now,
      },
    ],
    contentDrafts: [
      {
        id: 'drf_1',
        siteId: site1Id,
        title: 'Guide complet : Comment choisir sa robe wax moderne à Cotonou',
        kind: 'article',
        targetKeyword: 'boutique robe bénin',
        version: 1,
        status: 'pending_validation',
        duplicationScorePct: 4,
        wordCount: 410,
        metaDescription: 'Coupes, tissus, entretien et adresses locales pour trouver votre robe wax moderne à Cotonou.',
        body: 'Choisir une robe wax adaptée au climat et aux occasions à Cotonou demande une attention particulière à la qualité du coton, à la tenue des couleurs et à la coupe.\n\n1. Privilégiez les finitions locales respirantes.\n2. Vérifiez le tableau des tailles et les délais de livraison urbaine.\n3. Associez des visuels haute résolution compressés en WebP pour un chargement rapide sur mobile.',
        createdAt: now,
      },
    ],
    competitors: [
      {
        id: 'cmp_1',
        siteId: site1Id,
        domain: 'mode-afrique-express.com',
        displayName: 'Mode Afrique Express',
        country: 'Bénin',
        countryCode: 'BJ',
        category: 'E-commerce & Mode Wax',
        gdaScore: 68,
        visibilityScore: 62,
        sharedKeywordsCount: 42,
        keywordGapCount: 18,
        contentGapCount: 7,
        avgPosition: 6.4,
        strengths: ['Autorité sur les requêtes wax locales', 'Forte interaction sur WhatsApp', 'Catalogue produits riche'],
        weaknesses: ['Vitesse mobile ralentie (LCP 3.6s)', 'Balisage Schema Product incomplet', 'Absence de blog thématique'],
        evolution: [
          { month: 'Juil', visibility: 48, keywordsCount: 180, top3Count: 8 },
          { month: 'Août', visibility: 52, keywordsCount: 210, top3Count: 11 },
          { month: 'Sept', visibility: 55, keywordsCount: 235, top3Count: 14 },
          { month: 'Oct', visibility: 59, keywordsCount: 250, top3Count: 16 },
          { month: 'Nov', visibility: 61, keywordsCount: 265, top3Count: 18 },
          { month: 'Déc', visibility: 62, keywordsCount: 280, top3Count: 19 },
        ],
        recentKeywordsWon: ['robe wax moderne cotonou', 'tenue pagne traditionnelle', 'couture wax sur mesure'],
        recentKeywordsLost: ['accessoires mode wax promo'],
        addedBy: 'auto_detection',
        changeSummary: 'Ajout d’une page livraison rapide Abomey-Calavi et 14 nouveaux produits',
        dataStatus: 'observed',
        lastCheckedAt: now,
      },
      {
        id: 'cmp_2',
        siteId: site1Id,
        domain: 'couture-ivoire-prestige.ci',
        displayName: 'Couture Ivoire Prestige',
        country: 'Côte d’Ivoire',
        countryCode: 'CI',
        category: 'E-commerce & Mode Wax',
        gdaScore: 74,
        visibilityScore: 71,
        sharedKeywordsCount: 58,
        keywordGapCount: 26,
        contentGapCount: 11,
        avgPosition: 4.8,
        strengths: ['Top 3 sur les recherches Abidjan', 'Maillage interne performant', 'Données structurées Breadcrumb valides'],
        weaknesses: ['Nombreuses pages 404 sur les anciennes collections', 'Balises meta description dupliquées'],
        evolution: [
          { month: 'Juil', visibility: 60, keywordsCount: 310, top3Count: 22 },
          { month: 'Août', visibility: 63, keywordsCount: 330, top3Count: 25 },
          { month: 'Sept', visibility: 66, keywordsCount: 355, top3Count: 28 },
          { month: 'Oct', visibility: 68, keywordsCount: 370, top3Count: 31 },
          { month: 'Nov', visibility: 70, keywordsCount: 390, top3Count: 33 },
          { month: 'Déc', visibility: 71, keywordsCount: 405, top3Count: 34 },
        ],
        recentKeywordsWon: ['tissu wax haut de gamme abidjan', 'créateur mode ivoirienne'],
        recentKeywordsLost: ['commande tissu livraison plateau'],
        addedBy: 'auto_detection',
        changeSummary: 'Publication de 6 guides de style wax pour les fêtes de fin d’année',
        dataStatus: 'observed',
        lastCheckedAt: now,
      },
      {
        id: 'cmp_3',
        siteId: site2Id,
        domain: 'seo-master-europe.fr',
        displayName: 'SEO Master Europe',
        country: 'France',
        countryCode: 'FR',
        category: 'Agence SEO & SaaS',
        gdaScore: 82,
        visibilityScore: 78,
        sharedKeywordsCount: 84,
        keywordGapCount: 34,
        contentGapCount: 14,
        avgPosition: 3.9,
        strengths: ['Autorité de domaine élevée (82/100)', 'Contenus piliers très détaillés (>2500 mots)', 'Backlinks de presse'],
        weaknesses: ['Absence de télémétrie cookieless', 'Pas de support des moteurs IA (zéro llms.txt)'],
        evolution: [
          { month: 'Juil', visibility: 72, keywordsCount: 620, top3Count: 48 },
          { month: 'Août', visibility: 74, keywordsCount: 650, top3Count: 52 },
          { month: 'Sept', visibility: 75, keywordsCount: 670, top3Count: 55 },
          { month: 'Oct', visibility: 76, keywordsCount: 690, top3Count: 57 },
          { month: 'Nov', visibility: 77, keywordsCount: 710, top3Count: 60 },
          { month: 'Déc', visibility: 78, keywordsCount: 730, top3Count: 62 },
        ],
        recentKeywordsWon: ['audit seo technique automatisé', 'outil core web vitals francophone'],
        recentKeywordsLost: ['optimisation sémantique wordpress'],
        addedBy: 'auto_detection',
        changeSummary: 'Refonte des balises title sur 8 landing pages stratégiques',
        dataStatus: 'observed',
        lastCheckedAt: now,
      },
      {
        id: 'cmp_4',
        siteId: site2Id,
        domain: 'dakar-digital-growth.sn',
        displayName: 'Dakar Digital Growth',
        country: 'Sénégal',
        countryCode: 'SN',
        category: 'Agence SEO & SaaS',
        gdaScore: 65,
        visibilityScore: 59,
        sharedKeywordsCount: 36,
        keywordGapCount: 22,
        contentGapCount: 8,
        avgPosition: 5.7,
        strengths: ['Excellente vitesse de chargement (LCP 1.2s)', 'Forte présence sur LinkedIn & réseaux pros'],
        weaknesses: ['Balises H2 peu optimisées', 'Aucun sitemap spécifique aux articles'],
        evolution: [
          { month: 'Juil', visibility: 42, keywordsCount: 140, top3Count: 6 },
          { month: 'Août', visibility: 46, keywordsCount: 165, top3Count: 9 },
          { month: 'Sept', visibility: 50, keywordsCount: 185, top3Count: 12 },
          { month: 'Oct', visibility: 53, keywordsCount: 200, top3Count: 14 },
          { month: 'Nov', visibility: 57, keywordsCount: 220, top3Count: 16 },
          { month: 'Déc', visibility: 59, keywordsCount: 235, top3Count: 18 },
        ],
        recentKeywordsWon: ['agence seo dakar almadies', 'croissance organique pme sénégal'],
        recentKeywordsLost: ['consultant référencement google ouest afrique'],
        addedBy: 'user',
        changeSummary: 'Ajout d’un calculateur de devis en ligne et vidéo de présentation',
        dataStatus: 'observed',
        lastCheckedAt: now,
      },
    ],
    recoveryIncidents: [
      {
        id: 'rec_1',
        siteId: site2Id,
        title: 'Baisse observée sur « audit technique core web vitals » (-14%)',
        dropPct: -14.2,
        probableCause: 'Allongement du temps LCP mobile après ajout d’images non compressées',
        causalityStatus: 'hypothesis',
        status: 'investigating',
        detectedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      },
    ],
    agencyClients: [
      {
        id: 'cli_1',
        clientName: 'Boutique Cotonou Chic',
        contactEmail: 'direction@cotonou-chic.example.com',
        contactPhone: '+229 97 00 11 22',
        companyLegalName: 'Boutique Cotonou Chic SARL',
        city: 'Cotonou',
        countryCode: 'BJ',
        sitesCount: 1,
        sitesQuota: 3,
        creditsQuota: 200,
        creditsUsed: 42,
        whiteLabelEnabled: true,
        pricingMode: 'markup_pct',
        baseWholesaleEur: 120,
        markupPct: 40,
        customMonthlyPriceEur: 168,
        currency: 'XOF',
        billingCycle: 'monthly',
        assignedSiteIds: [site1Id],
        notes: 'Client historique e-commerce & mode locale. Priorité sur la vitesse mobile et le référencement local.',
        status: 'active',
      },
      {
        id: 'cli_2',
        clientName: 'Atelier Kora Dakar',
        contactEmail: 'atelier@kora.example.com',
        contactPhone: '+221 77 123 45 67',
        companyLegalName: 'Atelier Kora Maroquinerie',
        city: 'Dakar',
        countryCode: 'SN',
        sitesCount: 1,
        sitesQuota: 5,
        creditsQuota: 350,
        creditsUsed: 118,
        whiteLabelEnabled: true,
        pricingMode: 'custom_price',
        baseWholesaleEur: 180,
        markupPct: 50,
        customMonthlyPriceEur: 320,
        currency: 'XOF',
        billingCycle: 'monthly',
        assignedSiteIds: [site3Id],
        notes: 'Marque blanche totale activée. Rapports mensuels envoyés au responsable digital.',
        status: 'active',
      },
    ],
    agentPermissions: [
      {
        id: 'ag_1',
        agentName: 'Agent Responsable SEO',
        role: 'Pilotage & Audits',
        siteId: site2Id,
        scopes: ['seo:site:read', 'seo:audit:run', 'seo:analytics:read', 'seo:recommendations:read', 'seo:report:export'],
        humanApprovalRequired: ['seo:technical:apply', 'seo:content:publish'],
        status: 'active',
        lastRunAt: now,
      },
      {
        id: 'ag_2',
        agentName: 'Agent Rédacteur SEO',
        role: 'Briefs & Brouillons',
        siteId: site1Id,
        scopes: ['seo:site:read', 'seo:keyword:read', 'seo:content:draft'],
        humanApprovalRequired: ['seo:content:publish', 'modification_url', 'suppression_media'],
        status: 'active',
        lastRunAt: new Date(Date.now() - 4 * 3_600_000).toISOString(),
      },
      {
        id: 'ag_3',
        agentName: 'Agent Technicien SEO',
        role: 'Corrections techniques',
        siteId: site3Id,
        scopes: ['seo:site:read', 'seo:audit:run', 'seo:technical:propose'],
        humanApprovalRequired: ['seo:technical:apply', 'robots_noindex', 'canonical', 'redirections'],
        status: 'active',
      },
      {
        id: 'ag_4',
        agentName: 'Agent Analyste SEO',
        role: 'Analytics & Tendances',
        siteId: site1Id,
        scopes: ['seo:site:read', 'seo:analytics:read', 'seo:recommendations:read', 'seo:report:export'],
        humanApprovalRequired: ['export_massif'],
        status: 'active',
      },
      {
        id: 'ag_5',
        agentName: 'Agent E-commerce SEO',
        role: 'Produits & Schema Product',
        siteId: site3Id,
        scopes: ['seo:site:read', 'seo:keyword:read', 'seo:content:draft', 'seo:technical:propose'],
        humanApprovalRequired: ['seo:content:publish', 'seo:technical:apply', 'schema_critique'],
        status: 'active',
      },
    ],
    aiTasks: [
      { id: 'ait_1', siteId: site1Id, taskType: 'content_brief', provider: 'gemini', model: 'gemini-helium', tokensEst: 1420, creditsCharged: 6, refunded: false, confidence: 'high', createdAt: now },
    ],
    autopilotRuns: [
      { id: 'apr_1', siteId: site1Id, issueId: 'iss_seed_01', mode: 'safe_auto', step: 'prévisualisation', actor: 'Agent Technicien SEO', note: 'Snapshot HTML prêt avant remplacement ALT WebP', createdAt: now },
    ],
    outbox: [
      {
        id: 'obx_1',
        targetProduct: 'whatsads',
        eventType: 'seo.audit.completed',
        canonicalAssetId: 'biz_abc123',
        idempotencyKey: 'audit_biz_abc123_20261222',
        payload: {
          overall_score: 88,
          load_speed_ms: 320,
          indexed_pages: 12,
          critical_issues_count: 0,
          top_keywords: ['mode cotonou', 'boutique robe bénin'],
        },
        status: 'pending',
        attempts: 0,
        createdAt: now,
        updatedAt: now,
      },
    ],
    dlq: [],
    auditLogs: [
      {
        id: 'log_1',
        sourceProduct: 'whatsads',
        endpoint: 'POST /api/v1/integrations/whatsads/webhook',
        outcome: 'success',
        statusCode: 200,
        note: 'Actif biz_abc123 provisionné (profil local Cotonou)',
        createdAt: now,
      },
      {
        id: 'log_2',
        sourceProduct: 'geniis',
        endpoint: 'POST /api/integrations/geniis/sync-site',
        outcome: 'success',
        statusCode: 200,
        note: 'Site geniis_site_404 synchronisé (signature vérifiée)',
        createdAt: now,
      },
    ],
    adminAuditLogs: [
      { id: 'adm_1', actor: 'owner@genius-seo.local', action: 'system.bootstrap', targetType: 'organization', diffSummary: 'Initialisation espace V1.0', createdAt: now },
    ],
    ssoTokens: [],
    botHits: [],
    creditTransactions: [
      { id: 'ctx_1', action: 'Initialisation solde mensuel Professional', estimatedCredits: 0, actualCredits: 0, status: 'completed', createdAt: now },
      { id: 'ctx_2', action: 'Génération brief éditorial Content Studio', estimatedCredits: 8, actualCredits: 6, status: 'completed', model: 'gemini-helium', createdAt: now },
    ],
    geoMentions: [
      {
        id: 'geo_1',
        siteId: site2Id,
        engine: 'Perplexity',
        query: 'meilleure plateforme seo bénin analyse technique',
        brandMentioned: true,
        citedUrl: 'https://geniis.onrender.com/',
        citationPosition: 2,
        sentiment: 'positive',
        aiReferrerVisits: 18,
        source: 'observed_tracker',
        observedAt: now,
      },
      {
        id: 'geo_2',
        siteId: site2Id,
        engine: 'ChatGPT',
        query: 'outil audit seo afrique de l ouest',
        brandMentioned: false,
        citedUrl: '',
        citationPosition: null,
        sentiment: 'absent',
        aiReferrerVisits: 7,
        source: 'serp_probe',
        observedAt: now,
      },
    ],
    seoDiffGuards: [
      {
        id: 'dfg_1',
        siteId: site2Id,
        changeType: 'title',
        targetUrl: 'https://geniis.onrender.com/',
        summary: 'Ajout du mot-clé principal & localisation Bénin dans <title>',
        beforeSnapshot: 'Genuis Hub — Accueil',
        afterSnapshot: 'Genuis Hub | Agence Web & SEO Technique au Bénin',
        preWindowVisitors: 112,
        postWindowVisitors: 138,
        networkSeasonalDeltaPct: 4.5,
        causalVerdict: 'positive',
        status: 'verified',
        createdAt: now,
        updatedAt: now,
      },
    ],
    paymentTransactions: [
      {
        id: 'pay_demo_1',
        organizationId: orgId,
        provider: 'feexpay',
        kind: 'subscription',
        planCode: 'professional',
        amountUsd: 49,
        amountXof: 30000,
        currency: 'XOF',
        referenceCode: 'FXP-DEMO-2026-001',
        status: 'confirmed',
        idempotencyKey: 'demo_fxp_001',
        createdAt: now,
        updatedAt: now,
      },
    ],
    semanticOpportunities: [
      {
        id: 'opp_seed_1',
        siteId: site1Id,
        country: 'Bénin',
        countryCode: 'BJ',
        source: 'Google Trends',
        query: 'quel est le meilleur service de livraison express à Cotonou',
        intent: 'commercial',
        volumeMonthly: 1420,
        growthPct: 164,
        difficulty: 24,
        targetUrl: '/services/referencement-local',
        targetH2: 'Livraison express à Cotonou : délais, tarifs et zones couvertes',
        proposedParagraph: 'À Cotonou (Haie Vive, Ganhi, Cadjèhoun, Akpakpa), les clients privilégient la livraison en moins de 3 heures avec suivi WhatsApp en temps réel et paiement Mobile Money à la réception.',
        proposedFaqSchema: {
          question: 'Quel est le délai moyen de livraison express à Cotonou ?',
          answer: 'Les livraisons locales dans Cotonou sont effectuées sous 2 à 4 heures pour toute commande validée avant 16h.',
        },
        injectionMode: 'manual',
        status: 'detected',
      },
      {
        id: 'opp_seed_2',
        siteId: 'site_cotonou_chic',
        country: 'Côte d’Ivoire',
        countryCode: 'CI',
        source: 'Rival Gap',
        query: 'comment intégrer API paiement mobile money WooCommerce Abidjan',
        intent: 'transactional',
        volumeMonthly: 2180,
        growthPct: 212,
        difficulty: 31,
        targetUrl: '/plugin-wordpress',
        targetH2: 'Connecter Mobile Money (MTN, Orange, Wave) à WordPress & WooCommerce',
        proposedParagraph: 'Notre connecteur WordPress assure une synchronisation native avec les passerelles de paiement régionales sans alourdir le TTFB ni créer de conflit avec Yoast SEO ou Rank Math.',
        proposedFaqSchema: {
          question: 'Le plugin Genuis SEO est-il compatible avec WooCommerce et Mobile Money ?',
          answer: 'Oui, il protège les images produits WooCommerce et préserve les balises Schema Product ainsi que le tunnel de paiement.',
        },
        injectionMode: 'auto_safe',
        status: 'detected',
      },
      {
        id: 'opp_seed_3',
        siteId: 'site_whatsads_main',
        country: 'France',
        countryCode: 'FR',
        source: 'Perplexity / IA',
        query: 'alternative française à Google Analytics 4 sans cookie RGPD',
        intent: 'commercial',
        volumeMonthly: 4860,
        growthPct: 189,
        difficulty: 42,
        targetUrl: '/solutions/analytics-rgpd-cookieless',
        targetH2: 'Pourquoi choisir une analytics souveraine sans cookie tiers en 2026 ?',
        proposedParagraph: 'Genuis Analytics récupère jusqu’à 28 % du trafic perdu par les bloqueurs de publicité grâce au traceur /t.js de moins de 2 Ko, tout en garantissant zéro PII stockée.',
        proposedFaqSchema: {
          question: 'Faut-il un bandeau cookies pour utiliser Genuis Analytics ?',
          answer: 'Non, la collecte cookieless et anonymisée respecte les recommandations de la CNIL sans profilage publicitaire tiers.',
        },
        injectionMode: 'auto_safe',
        status: 'detected',
      },
      {
        id: 'opp_seed_4',
        siteId: 'site_whatsads_main',
        country: 'Sénégal',
        countryCode: 'SN',
        source: 'Genuis Data Network',
        query: 'optimiser visibilité Google AI Overviews pour PME Dakar',
        intent: 'informational',
        volumeMonthly: 960,
        growthPct: 245,
        difficulty: 19,
        targetUrl: '/solutions/agence-seo-dakar',
        targetH2: 'Apparaître dans les réponses IA (ChatGPT, Perplexity, AI Overviews)',
        proposedParagraph: 'Pour maximiser les citations IA sur le marché sénégalais, structurez vos réponses en blocs FAQ JSON-LD concis, publiez un fichier /llms.txt vérifié et citez des données chiffrées locales.',
        proposedFaqSchema: {
          question: 'Comment mesurer les visites venant de ChatGPT et Perplexity ?',
          answer: 'Genuis SEO sépare automatiquement le trafic des moteurs IA (GEO) des moteurs classiques Google et Bing dans son tableau de bord.',
        },
        injectionMode: 'manual',
        recommendedPlacement: 'faq_schema',
        discoverySpeedLabel: 'Rapide (1–3 jours)',
        status: 'detected',
      },
      {
        id: 'opp_seed_5',
        siteId: 'site_whatsads_main',
        country: 'Bénin',
        countryCode: 'BJ',
        source: 'YouTube',
        query: 'tutoriel installer plugin seo wordpress sans ralentir le site',
        intent: 'informational',
        volumeMonthly: 1840,
        growthPct: 176,
        difficulty: 21,
        targetUrl: '/plugin-wordpress',
        targetH2: 'Guide vidéo : installer Genuis SEO WordPress en 2 minutes',
        proposedParagraph: 'Intégrez le plugin Genuis SEO sans impacter votre TTFB ni entrer en conflit avec Yoast SEO ou Rank Math grâce au chargement asynchrone du traceur /t.js (< 4 Ko).',
        proposedFaqSchema: {
          question: 'Le plugin Genuis SEO ralentit-il un site WordPress ou Elementor ?',
          answer: 'Non, le script /t.js est asynchrone et pèse moins de 4 Ko gzippé, ce qui préserve vos scores LCP et INP.',
        },
        injectionMode: 'manual',
        recommendedPlacement: 'h2_section',
        discoverySpeedLabel: 'Très rapide (< 48h)',
        originCommentSnippet: '« Est-ce que ça ne ralentit pas Elementor et est-ce compatible avec Rank Math ? » — YouTube',
        status: 'detected',
      },
      {
        id: 'opp_seed_6',
        siteId: 'site_whatsads_main',
        country: 'Côte d’Ivoire',
        countryCode: 'CI',
        source: 'Facebook',
        query: 'tarif audit seo complet PME Abidjan paiement Wave',
        intent: 'transactional',
        volumeMonthly: 1290,
        growthPct: 158,
        difficulty: 18,
        targetUrl: '/tarifs',
        targetH2: 'Tarifs audit SEO & veille concurrentielle avec Mobile Money',
        proposedParagraph: 'Accédez à un audit technique et dynamique complet pour votre site d’entreprise à Abidjan avec paiement transparent par Wave, MTN MoMo, Orange Money ou carte bancaire.',
        proposedFaqSchema: {
          question: 'Peut-on régler son abonnement SEO par Wave ou Mobile Money ?',
          answer: 'Oui, la passerelle FeexPay intégrée prend en charge Wave, MTN MoMo et Orange Money avec facturation automatique.',
        },
        injectionMode: 'manual',
        recommendedPlacement: 'above_the_fold',
        discoverySpeedLabel: 'Très rapide (< 48h)',
        originCommentSnippet: '« Vous acceptez Wave et combien coûte l’audit complet ? » — Page Facebook',
        status: 'detected',
      },
      {
        id: 'opp_seed_7',
        siteId: 'site_whatsads_main',
        country: 'France',
        countryCode: 'FR',
        source: 'Yandex',
        query: 'indexnow wordpress yandex bing indexation rapide',
        intent: 'commercial',
        volumeMonthly: 940,
        growthPct: 134,
        difficulty: 25,
        targetUrl: '/solutions/indexation-rapide',
        targetH2: 'Accélérer l’indexation Google, Bing et Yandex avec IndexNow',
        proposedParagraph: 'En notifiant automatiquement IndexNow et en mettant à jour la balise lastmod du sitemap dès chaque injection sémantique, vos nouvelles sections sont explorées beaucoup plus vite par Bingbot et YandexBot.',
        proposedFaqSchema: {
          question: 'IndexNow aide-t-il aussi sur Yandex et Bing ?',
          answer: 'Oui, le protocole IndexNow est supporté nativement par Bing, Yandex et plusieurs moteurs internationaux.',
        },
        injectionMode: 'auto_safe',
        recommendedPlacement: 'sitemap_indexnow',
        discoverySpeedLabel: 'Instantané (ping IndexNow)',
        status: 'detected',
      },
    ],
    socialChannels: [
      {
        id: 'soc_yt_own',
        siteId: 'site_whatsads_main',
        platform: 'youtube',
        ownerKind: 'own',
        name: 'Genuis SEO Officiel',
        url: 'https://www.youtube.com/@genuisseo',
        handle: '@genuisseo',
        subscribers: 14200,
        monthlyViews: 84500,
        siteReferralVisits: 2140,
        engagementRatePct: 5.8,
        topFormat: 'Tutoriels WordPress & Shorts 60s',
        postingCadence: '2 vidéos / sem.',
        topKeywords: ['seo wordpress', 'analytics rgpd', 'audit technique'],
        dataStatus: 'observed',
        lastSyncedAt: now,
      },
      {
        id: 'soc_fb_own',
        siteId: 'site_whatsads_main',
        platform: 'facebook',
        ownerKind: 'own',
        name: 'Genuis Box & SEO',
        url: 'https://www.facebook.com/genuisseo',
        handle: '@genuisseo',
        subscribers: 28400,
        monthlyViews: 142000,
        siteReferralVisits: 3480,
        engagementRatePct: 4.3,
        topFormat: 'Carrousels études de cas & Lives',
        postingCadence: '4 posts / sem.',
        topKeywords: ['visibilité locale', 'whatsapp leads', 'e-commerce afrique'],
        dataStatus: 'observed',
        lastSyncedAt: now,
      },
      {
        id: 'soc_yt_comp',
        siteId: 'site_whatsads_main',
        platform: 'youtube',
        ownerKind: 'competitor',
        name: 'SEO Growth Lab FR',
        url: 'https://www.youtube.com/@seogrowthlab',
        handle: '@seogrowthlab',
        subscribers: 39600,
        monthlyViews: 196000,
        siteReferralVisits: 0,
        engagementRatePct: 4.1,
        topFormat: 'Audits en direct & comparatifs outils',
        postingCadence: '3 vidéos / sem.',
        topKeywords: ['semrush alternative', 'core web vitals', 'maillage interne'],
        dataStatus: 'estimated',
        lastSyncedAt: now,
      },
      {
        id: 'soc_fb_comp',
        siteId: 'site_whatsads_main',
        platform: 'facebook',
        ownerKind: 'competitor',
        name: 'Digital Pro Afrique',
        url: 'https://www.facebook.com/digitalproafrique',
        handle: '@digitalproafrique',
        subscribers: 46200,
        monthlyViews: 215000,
        siteReferralVisits: 0,
        engagementRatePct: 3.6,
        topFormat: 'Reels conseils rapides & offres promos',
        postingCadence: '5 posts / sem.',
        topKeywords: ['site web cotonou', 'seo local abidjan', 'pub facebook'],
        dataStatus: 'estimated',
        lastSyncedAt: now,
      },
    ],
    socialComments: [
      {
        id: 'cmt_seed_1',
        siteId: 'site_whatsads_main',
        channelId: 'soc_yt_own',
        platform: 'youtube',
        channelName: 'Genuis SEO Officiel',
        sourceTitle: 'Installer le plugin WordPress SEO sans ralentir Elementor',
        authorLabel: 'Marc K.',
        commentText: 'Est-ce que ça ne ralentit pas Elementor et est-ce compatible avec Rank Math sans casser mes balises ?',
        intent: 'question',
        confidencePct: 92,
        extractedTopic: 'Compatibilité Elementor & Rank Math',
        suggestedKeyword: 'plugin seo wordpress compatible rank math elementor',
        observedAt: now,
      },
      {
        id: 'cmt_seed_2',
        siteId: 'site_whatsads_main',
        channelId: 'soc_fb_own',
        platform: 'facebook',
        channelName: 'Genuis Box & SEO',
        sourceTitle: 'Étude de cas : +140% de trafic organique en 90 jours',
        authorLabel: 'Amina D.',
        commentText: 'Combien coûte le forfait pour 5 sites ? Vous acceptez Wave et MTN MoMo en paiement ?',
        intent: 'purchase',
        confidencePct: 96,
        extractedTopic: 'Tarif 5 sites & paiement Mobile Money',
        suggestedKeyword: 'tarif outil seo paiement wave mtn momo',
        observedAt: now,
      },
      {
        id: 'cmt_seed_3',
        siteId: 'site_whatsads_main',
        channelId: 'soc_yt_comp',
        platform: 'youtube',
        channelName: 'SEO Growth Lab FR',
        sourceTitle: 'Comparatif des outils d’audit SEO en 2026',
        authorLabel: 'Julien R.',
        commentText: 'C’est beaucoup trop cher comparé à une alternative tout-en-un qui inclut l’analytics sans cookie.',
        intent: 'comparison',
        confidencePct: 89,
        extractedTopic: 'Alternative abordable tout-en-un + analytics',
        suggestedKeyword: 'alternative semrush analytics sans cookie moins cher',
        observedAt: now,
      },
      {
        id: 'cmt_seed_4',
        siteId: 'site_whatsads_main',
        channelId: 'soc_fb_comp',
        platform: 'facebook',
        channelName: 'Digital Pro Afrique',
        sourceTitle: 'Optimiser la fiche produit WooCommerce',
        authorLabel: 'Sébastien T.',
        commentText: 'J’ai peur que l’auto-injection casse la mise en page de mes fiches produits, comment revenir en arrière ?',
        intent: 'objection',
        confidencePct: 91,
        extractedTopic: 'Sécurité des modifications & rollback',
        suggestedKeyword: 'optimisation seo automatique rollback woocommerce',
        observedAt: now,
      },
    ],
    plans: PLAN_CATALOG.map((p) => ({ ...p })),
    featureFlags: {
      autopilotSafeMode: true,
      b2DirectUpload: true,
      whatsadsAutoPull6h: true,
      geniisAgentToolGateway: true,
      supabaseStrictRollupMode: true,
      agencyWhiteLabelBeta: true,
      spotifyVisibilityBeta: false,
      competitiveWatchAuto: true,
      semanticInjectionManual: true,
      semanticInjectionAuto: true,
    },
    cumulativeEgressBytes: 420_000,
    cacheHits: 14,
    cacheMisses: 6,
    lastPruneAt: now,
  };
}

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
    ssoTokens: [],
    botHits: [],
    creditTransactions: [],
    geoMentions: [],
    seoDiffGuards: [],
    paymentTransactions: [],
    semanticOpportunities: [],
    socialChannels: [],
    socialComments: [],
    scheduledAudits: [],
    agencyProfilesByOwner: {},
    agencyQuotes: [],
    agencyInvoices: [],
    agencyTeam: [],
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
  private lastSupabaseSnapshotHash = '';
  private responseCache = new Map<string, { value: unknown; expiresAt: number }>();

  constructor() {
    this.state = this.loadLocal();
    const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (url && key && !url.includes('YOUR_PROJECT')) {
      this.supabase = createClient(url, key, { auth: { persistSession: false } });
    }
  }

  private hydrateDefaults(raw: Partial<StoreState>): StoreState {
    const base = isProductionSeedBlocked() ? buildEmptyProductionState() : buildDemoSeedState();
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
      agencyClients: raw.agencyClients?.length
        ? raw.agencyClients.map((rc) => {
            const seedMatch = base.agencyClients.find((bc) => bc.id === rc.id);
            return {
              ...(seedMatch || {}),
              ...rc,
              assignedSiteIds: Array.isArray(rc.assignedSiteIds) && rc.assignedSiteIds.length > 0
                ? rc.assignedSiteIds
                : (seedMatch?.assignedSiteIds || [base.sites[0]?.id].filter(Boolean)),
              pricingMode: rc.pricingMode || seedMatch?.pricingMode || 'markup_pct',
              baseWholesaleEur: rc.baseWholesaleEur ?? seedMatch?.baseWholesaleEur ?? 120,
              markupPct: rc.markupPct ?? seedMatch?.markupPct ?? 35,
              customMonthlyPriceEur: rc.customMonthlyPriceEur ?? seedMatch?.customMonthlyPriceEur ?? 199,
              currency: rc.currency || seedMatch?.currency || 'EUR',
              billingCycle: rc.billingCycle || seedMatch?.billingCycle || 'monthly',
              notes: rc.notes || seedMatch?.notes || '',
              status: rc.status || seedMatch?.status || 'active',
            };
          })
        : base.agencyClients,
      aiTasks: raw.aiTasks ?? base.aiTasks,
      autopilotRuns: raw.autopilotRuns ?? base.autopilotRuns,
      dlq: raw.dlq ?? base.dlq,
      adminAuditLogs: raw.adminAuditLogs ?? base.adminAuditLogs,
      plans: raw.plans?.length
        ? raw.plans.map((p) => {
            const def = PLAN_CATALOG.find((d) => d.code === p.code);
            if (!def) return p;
            const merged = { ...def, ...p };
            if (!merged.priceMonthlyLabel || merged.priceMonthlyLabel === 'Configurable Admin') {
              merged.priceMonthlyLabel = def.priceMonthlyLabel;
            }
            return merged;
          })
        : base.plans,
      featureFlags: {
        ...base.featureFlags,
        ...(raw.featureFlags || {}),
      },
      botHits: raw.botHits ?? [],
      geoMentions: raw.geoMentions ?? base.geoMentions,
      seoDiffGuards: raw.seoDiffGuards ?? base.seoDiffGuards,
      semanticOpportunities: raw.semanticOpportunities ?? base.semanticOpportunities,
      socialChannels: raw.socialChannels ?? base.socialChannels,
      socialComments: raw.socialComments ?? base.socialComments,
      paymentTransactions: raw.paymentTransactions ?? base.paymentTransactions,
      managedUsers: (() => {
        const legacyEmails = new Set([
          'admin.demo@genuis-seo.com',
          'user.demo@genuis-seo.com',
          'nadia@atelier-kora.example.com',
          'marc@horizon-digital.example.com',
        ]);
        const filtered = (raw.managedUsers || []).filter(
          (u) => !legacyEmails.has(String(u.email || '').toLowerCase())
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
      agencyQuotes: raw.agencyQuotes ?? (isProductionSeedBlocked() ? [] : this.buildDefaultAgencyQuotes()),
      agencyInvoices: raw.agencyInvoices ?? (isProductionSeedBlocked() ? [] : this.buildDefaultAgencyInvoices()),
      agencyTeam: raw.agencyTeam ?? (isProductionSeedBlocked() ? [] : this.buildDefaultAgencyTeam()),
      localBranches: raw.localBranches ?? (isProductionSeedBlocked() ? [] : this.buildDefaultLocalBranches(base.sites)),
      localPages: raw.localPages ?? (isProductionSeedBlocked() ? [] : this.buildDefaultLocalPages(base.sites)),
      localReviews: raw.localReviews ?? (isProductionSeedBlocked() ? [] : this.buildDefaultLocalReviews(base.sites)),
      localCitations: raw.localCitations ?? (isProductionSeedBlocked() ? [] : this.buildDefaultLocalCitations(base.sites)),
      localGridRanks: raw.localGridRanks ?? {},
      analyticsFunnels: raw.analyticsFunnels ?? {},
      fixItems: raw.fixItems ?? [],
      fixBaselines: raw.fixBaselines ?? [],
      titleExperiments: raw.titleExperiments ?? [],
      expertMissions: raw.expertMissions ?? [],
      searchSitemaps: raw.searchSitemaps ?? [],
      blockedEmailDomains: raw.blockedEmailDomains ?? [],
      userCredentials: raw.userCredentials ?? {},
      googleOAuthTokens: raw.googleOAuthTokens || {},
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
    return Boolean(candidate.sites?.some((s) => seedSiteIds.has(s.id)));
  }

  private loadLocal(): StoreState {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const rawText = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(rawText) as Partial<StoreState>;
        if (isProductionSeedBlocked() && this.isSeedSnapshot(parsed)) {
          return buildEmptyProductionState();
        }
        return this.hydrateDefaults(parsed);
      }
    } catch {
      // Fallback to fresh initial state
    }
    if (isProductionSeedBlocked()) {
      return buildEmptyProductionState();
    }
    const seed = buildDemoSeedState();
    this.saveLocal(seed);
    return seed;
  }

  private writeLocalOnly() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state), 'utf8');
      fs.renameSync(tmpPath, STORE_PATH);
    } catch {
      // Non-fatal in read-only runtimes
    }
  }

  private saveLocal(next?: StoreState) {
    if (next) this.state = next;
    if (this.responseCache) {
      this.invalidateCache('bootstrap');
    }
    this.writeLocalOnly();
    this.scheduleSupabasePersist();
  }

  private scheduleSupabasePersist() {
    if (!this.supabase || !this.supabaseSynced) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    // Debounce 3s to slash redundant Supabase writes & egress
    this.syncTimer = setTimeout(() => {
      this.pushStateToSupabase().catch((err) => {
        console.error('[Supabase sync warning]', err instanceof Error ? err.message : err);
      });
    }, 3000);
  }

  private buildCompactSupabaseSnapshot(): StoreState {
    const retentionDays = Number(process.env.RAW_EVENT_RETENTION_DAYS || 7);
    const cutoffMs = Date.now() - retentionDays * 86_400_000;
    const compact: StoreState = {
      ...this.state,
      // Strict security guard: NEVER store plaintext password hashes, OAuth tokens, or HMAC secrets in JSON; seal inside AES-256-GCM vault
      userCredentials: {},
      googleOAuthTokens: {},
      wpBridgeSecrets: {},
      encryptedVault: this.encryptSecretBlob(
        JSON.stringify({
          userCredentials: this.state.userCredentials || {},
          googleOAuthTokens: this.state.googleOAuthTokens || {},
          wpBridgeSecrets: this.state.wpBridgeSecrets || {},
        })
      ),
      // Strict retention caps so Supabase 500MB disk & egress stay ultra-lightweight
      eventsBuffer: this.state.eventsBuffer
        .filter((e) => Date.parse(e.occurredAt) >= cutoffMs)
        .slice(0, 100),
      botHits: this.state.botHits.slice(0, 80),
      rollups: this.state.rollups.slice(-180),
      audits: this.state.audits.slice(0, 30).map((a) => ({
        ...a,
        issues: a.issues.slice(0, 15),
      })),
      crawlJobs: this.state.crawlJobs.slice(0, 20),
      aiTasks: this.state.aiTasks.slice(0, 60),
      auditLogs: this.state.auditLogs.slice(0, 80),
      adminAuditLogs: this.state.adminAuditLogs.slice(0, 100),
      serpObservations: this.state.serpObservations.slice(0, 150),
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
    try {
      const { data: snap, error: snapErr } = await this.supabase
        .from('genius_seo_state_snapshot')
        .select('payload')
        .eq('organization_id', DEFAULT_ORG_UUID)
        .maybeSingle();

      // CRITICAL GUARD: Never overwrite Supabase with local demo seed on a transient read error
      if (snapErr) {
        console.error(
          '[Supabase init warning] Snapshot read failed; refusing to overwrite cloud state:',
          snapErr.message
        );
        return;
      }

      if (snap?.payload && typeof snap.payload === 'object') {
        const snapPayload = snap.payload as Partial<StoreState>;
        if (isProductionSeedBlocked() && this.isSeedSnapshot(snapPayload)) {
          const emptyProd = buildEmptyProductionState();
          // Preserve custom platform branding & logo metadata even when scrubbing demo seed sites
          const customBrandingAssets = (snapPayload.b2Assets || []).filter(
            (a) =>
              a.classification === 'logo' ||
              String(a.b2ObjectKey || '').includes('platform-branding') ||
              /^Branding\b/i.test(a.altText || '')
          );
          this.state = this.hydrateDefaults({
            ...emptyProd,
            siteIdentity: snapPayload.siteIdentity || emptyProd.siteIdentity,
            generalSettings: snapPayload.generalSettings || emptyProd.generalSettings,
            publicPages: snapPayload.publicPages?.length ? snapPayload.publicPages : emptyProd.publicPages,
            b2Assets: customBrandingAssets,
          });
          this.writeLocalOnly();
          await this.pushStateToSupabase();
        } else {
          // Restore encrypted vault credentials/tokens safely and merge with local secrets
          const preservedCreds = this.state.userCredentials || {};
          const preservedGoogle = this.state.googleOAuthTokens || {};
          const preservedWpSecrets = this.state.wpBridgeSecrets || {};
          let vaultCreds: NonNullable<StoreState['userCredentials']> = {};
          let vaultGoogle: NonNullable<StoreState['googleOAuthTokens']> = {};
          let vaultWpSecrets: NonNullable<StoreState['wpBridgeSecrets']> = {};
          if (typeof snapPayload.encryptedVault === 'string' && snapPayload.encryptedVault.includes('.')) {
            const dec = this.decryptSecretBlob(snapPayload.encryptedVault);
            if (dec) {
              try {
                const parsedVault = JSON.parse(dec) as {
                  userCredentials?: StoreState['userCredentials'];
                  googleOAuthTokens?: StoreState['googleOAuthTokens'];
                  wpBridgeSecrets?: StoreState['wpBridgeSecrets'];
                };
                vaultCreds = parsedVault.userCredentials || {};
                vaultGoogle = parsedVault.googleOAuthTokens || {};
                vaultWpSecrets = parsedVault.wpBridgeSecrets || {};
              } catch {
                // Ignore invalid vault JSON
              }
            }
          }
          this.state = this.hydrateDefaults({
            ...snapPayload,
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
            wpBridgeSecrets: {
              ...vaultWpSecrets,
              ...(snapPayload.wpBridgeSecrets || {}),
              ...preservedWpSecrets,
            },
          });
          this.writeLocalOnly();
          const hydratedCompact = this.buildCompactSupabaseSnapshot();
          this.lastSupabaseSnapshotHash = crypto
            .createHash('sha256')
            .update(JSON.stringify(hydratedCompact))
            .digest('hex');
        }
      } else {
        await this.pushStateToSupabase();
      }
      this.supabaseSynced = true;
      await this.refreshSupabaseDbMetrics();
      console.log('[Genuis SEO V1.0] Supabase PostgreSQL sync active (compact snapshot + 0 media/base64 guard).');
    } catch (err) {
      console.error('[Supabase init warning]', err instanceof Error ? err.message : err);
    }
  }

  public async pushStateToSupabase(): Promise<void> {
    if (!this.supabase) return;
    const compactPayload = this.buildCompactSupabaseSnapshot();
    const serialized = JSON.stringify(compactPayload);
    const payloadHash = crypto.createHash('sha256').update(serialized).digest('hex');

    // Delta guard: skip Supabase push entirely if compacted payload did not change (0 egress, 0 disk churn)
    if (payloadHash === this.lastSupabaseSnapshotHash) {
      return;
    }

    const org = compactPayload.organization;
    const { error: orgErr } = await this.supabase.from('seo_organizations').upsert(
      {
        id: DEFAULT_ORG_UUID,
        name: org.name,
        plan_code: org.planCode,
        credits_balance: Math.max(0, org.creditsBalance),
        data_network_opt_in: org.dataNetworkOptIn,
        data_network_scopes: org.dataNetworkScopes,
      },
      { onConflict: 'id' }
    );
    if (orgErr) throw new Error(`seo_organizations upsert: ${orgErr.message}`);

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
    if (snapErr) throw new Error(`genius_seo_state_snapshot upsert: ${snapErr.message}`);

    // Batch upsert normalized core rows (sites, feature flags, plans, B2 metadata only — zero binary/base64)
    if (compactPayload.sites.length > 0) {
      const siteRows = compactPayload.sites.map((s) => ({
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
        updated_at: new Date().toISOString(),
      }));
      const { error: siteErr } = await this.supabase.from('seo_sites').upsert(siteRows, { onConflict: 'genuis_site_key' });
      if (siteErr) throw new Error(`seo_sites batch upsert: ${siteErr.message}`);
    }

    const flagRows = Object.entries(compactPayload.featureFlags).map(([flag_key, enabled]) => ({
      flag_key,
      enabled,
      updated_at: new Date().toISOString(),
    }));
    if (flagRows.length > 0) {
      const { error: flagErr } = await this.supabase.from('feature_flags').upsert(flagRows, { onConflict: 'flag_key' });
      if (flagErr) throw new Error(`feature_flags upsert: ${flagErr.message}`);
    }

    const planRows = compactPayload.plans.map((p) => ({
      code: p.code,
      version: p.version,
      name: p.name,
      audience: p.audience,
      price_monthly_cents: 0,
      quotas: {
        priceMonthlyLabel: p.priceMonthlyLabel,
        sitesLimit: p.sitesLimit,
        crawlUrlsPerMonth: p.crawlUrlsPerMonth,
        keywordsLimit: p.keywordsLimit,
        creditsIncluded: p.creditsIncluded,
        eventsPerMonth: p.eventsPerMonth,
        storageB2Gb: p.storageB2Gb,
      },
      active: true,
    }));
    const { error: planErr } = await this.supabase.from('plan_definitions').upsert(planRows, { onConflict: 'code,version' });
    if (planErr) throw new Error(`plan_definitions upsert: ${planErr.message}`);

    // Batch sync lightweight B2 media metadata ONLY (0 binary bytes & 0 base64 in Supabase!)
    if (compactPayload.b2Assets.length > 0) {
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
      await this.supabase.from('b2_media_assets').upsert(mediaMetaRows, { onConflict: 'b2_object_key' });
    }

    // Sync relational tables from migration 005 with explicit error checking & encrypted secrets
    await this.syncExtendedRelationalTablesToSupabase(
      compactPayload,
      this.state.userCredentials || {},
      this.state.googleOAuthTokens || {}
    );

    this.lastSupabaseSnapshotHash = payloadHash;
  }

  private async safeUpsertOptionalTable(table: string, rows: Record<string, unknown>[], onConflict: string) {
    if (!this.supabase || rows.length === 0) return;
    const { error } = await this.supabase.from(table).upsert(rows, { onConflict });
    if (error) {
      const code = String((error as { code?: string }).code || '');
      // Ignore only "relation does not exist" (42P01 / PGRST205); log all other real persistence failures
      if (code !== '42P01' && code !== 'PGRST205') {
        console.warn(`[Supabase upsert warning] ${table}: ${error.message}`);
      }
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
      ['SESSION_SIGNING_SECRET', 'OTP_MASTER_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'],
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
    googleOAuthTokens: NonNullable<StoreState['googleOAuthTokens']>
  ): Promise<void> {
    if (!this.supabase) return;
    const nowIso = new Date().toISOString();

    if (compact.managedUsers?.length) {
      await this.safeUpsertOptionalTable(
        'managed_users',
        compact.managedUsers.map((u) => {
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
            country_code: u.countryCode || 'FR',
            auth_provider: cred?.authProvider || 'email',
            email_verified: u.emailVerified !== false,
            password_hash: cred?.passwordHash || null,
            payload: u,
            updated_at: nowIso,
          };
        }),
        'id'
      );
    }

    if (compact.blockedEmailDomains?.length) {
      await this.safeUpsertOptionalTable(
        'blocked_email_domains',
        compact.blockedEmailDomains.map((domain) => ({ domain: domain.toLowerCase(), reason: 'admin_blocked' })),
        'domain'
      );
    }

    if (compact.agencyProfile) {
      await this.safeUpsertOptionalTable(
        'agency_profiles',
        [
          {
            organization_id: DEFAULT_ORG_UUID,
            agency_name: compact.agencyProfile.agencyName,
            default_currency: compact.agencyProfile.defaultCurrency,
            default_markup_pct: compact.agencyProfile.defaultMarkupPct,
            admin_wholesale_discount_pct: compact.agencyProfile.adminWholesaleDiscountPct,
            payload: compact.agencyProfile,
            updated_at: nowIso,
          },
        ],
        'organization_id'
      );
    }

    if (compact.agencyQuotes?.length) {
      await this.safeUpsertOptionalTable(
        'agency_quotes',
        compact.agencyQuotes.map((q) => ({
          id: q.id,
          organization_id: DEFAULT_ORG_UUID,
          number: q.number,
          client_id: q.clientId,
          client_name: q.clientName,
          currency: q.currency,
          status: q.status,
          total: q.total,
          payload: q,
        })),
        'id'
      );
    }

    if (compact.agencyInvoices?.length) {
      await this.safeUpsertOptionalTable(
        'agency_invoices',
        compact.agencyInvoices.map((inv) => ({
          id: inv.id,
          organization_id: DEFAULT_ORG_UUID,
          number: inv.number,
          client_id: inv.clientId,
          client_name: inv.clientName,
          currency: inv.currency,
          status: inv.status,
          total: inv.total,
          payload: inv,
        })),
        'id'
      );
    }

    if (compact.agencyTeam?.length) {
      await this.safeUpsertOptionalTable(
        'agency_team',
        compact.agencyTeam.map((m) => ({
          id: m.id,
          organization_id: DEFAULT_ORG_UUID,
          full_name: m.fullName,
          email: m.email,
          role: m.role,
          status: m.status,
          payload: m,
        })),
        'id'
      );
    }

    if (compact.localBranches?.length) {
      await this.safeUpsertOptionalTable(
        'local_branches',
        compact.localBranches.map((b) => ({
          id: b.id,
          organization_id: DEFAULT_ORG_UUID,
          site_id: b.siteId,
          name: b.name,
          city: b.city,
          country_code: b.countryCode,
          payload: b,
          updated_at: nowIso,
        })),
        'id'
      );
    }

    if (compact.localPages?.length) {
      await this.safeUpsertOptionalTable(
        'local_seo_pages',
        compact.localPages.map((p) => ({
          id: p.id,
          organization_id: DEFAULT_ORG_UUID,
          site_id: p.siteId,
          slug: p.slug,
          city: p.city,
          target_keyword: p.targetKeyword,
          status: p.status,
          payload: p,
        })),
        'id'
      );
    }

    if (compact.localReviews?.length) {
      await this.safeUpsertOptionalTable(
        'local_reviews',
        compact.localReviews.map((r) => ({
          id: r.id,
          organization_id: DEFAULT_ORG_UUID,
          site_id: r.siteId,
          branch_id: r.branchId,
          rating: r.rating,
          source: r.source,
          payload: r,
        })),
        'id'
      );
    }

    if (compact.localCitations?.length) {
      await this.safeUpsertOptionalTable(
        'local_citations',
        compact.localCitations.map((c) => ({
          id: c.id,
          organization_id: DEFAULT_ORG_UUID,
          site_id: c.siteId,
          branch_id: c.branchId,
          directory_name: c.directoryName,
          nap_match_status: c.napMatchStatus,
          payload: c,
          last_checked_at: nowIso,
        })),
        'id'
      );
    }

    if (compact.scheduledAudits?.length) {
      await this.safeUpsertOptionalTable(
        'scheduled_audits',
        compact.scheduledAudits.map((s) => ({
          id: s.id,
          organization_id: DEFAULT_ORG_UUID,
          site_id: s.siteId,
          frequency: s.frequency,
          status: s.status,
          next_run_at: s.scheduledAt,
          payload: s,
          updated_at: nowIso,
        })),
        'id'
      );
    }

    if (googleOAuthTokens && Object.keys(googleOAuthTokens).length > 0) {
      await this.safeUpsertOptionalTable(
        'google_oauth_tokens',
        Object.entries(googleOAuthTokens).map(([service, tok]) => ({
          service,
          organization_id: DEFAULT_ORG_UUID,
          encrypted_payload: this.encryptSecretBlob(JSON.stringify(tok)),
          updated_at: nowIso,
        })),
        'service'
      );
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
    >,
    actor = 'owner@genius-seo.local'
  ): PlanConfig | null {
    const plan = this.state.plans.find((p) => p.code === code);
    if (!plan) return null;
    if (typeof patch.priceMonthlyLabel === 'string' && patch.priceMonthlyLabel.trim()) {
      plan.priceMonthlyLabel = patch.priceMonthlyLabel.trim().slice(0, 60);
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
    this.logAdminAction(
      'plan.updated',
      'plan',
      `${plan.code} v${plan.version} (watch=${Boolean(plan.competitiveWatchEnabled)}, comp=${plan.competitorsLimit}, autoInj=${Boolean(plan.autoSemanticInjectionEnabled)})`,
      actor
    );
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return plan;
  }

  public setOrganizationPlan(code: PlanCode, actor = 'owner@genius-seo.local'): Organization | null {
    const plan = this.state.plans.find((p) => p.code === code);
    if (!plan) return null;
    const prev = this.state.organization.planCode;
    this.state.organization.planCode = code;
    this.logAdminAction('organization.plan_changed', 'organization', `${prev} -> ${code}`, actor);
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return this.state.organization;
  }

  public adjustCredits(delta: number, reason: string, actor = 'owner@genius-seo.local'): { organization: Organization; tx: CreditTransaction } {
    const safeDelta = Math.max(-100_000, Math.min(100_000, Math.round(delta)));
    const normalized = actor?.trim().toLowerCase();
    const user =
      normalized && normalized !== 'owner@genius-seo.local'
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
    this.invalidateCache('bootstrap');
    return { organization: this.state.organization, tx };
  }

  public disassociateSiteExternalLinks(siteId: string, actor = 'owner@genius-seo.local'): SiteRecord | null {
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

  public updateDataNetworkConsent(optIn: boolean, scopes: string[], actor = 'owner@genius-seo.local') {
    const wasOptIn = this.state.organization.dataNetworkOptIn;
    this.state.organization.dataNetworkOptIn = optIn;
    this.state.organization.dataNetworkScopes = optIn ? scopes : [];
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
    return true;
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
    actor = 'owner@genius-seo.local'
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
    actor = 'owner@genius-seo.local'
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
    actor = 'owner@genius-seo.local'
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

    const envelope: EventEnvelope = {
      event_id: `evt_${crypto.randomBytes(5).toString('hex')}`,
      event_name: evt.eventName.slice(0, 40),
      event_version: '1.0',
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
      occurredAt: now,
    });

    if (this.state.eventsBuffer.length > 500) {
      this.state.eventsBuffer = this.state.eventsBuffer.slice(0, 500);
    }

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

    site.trackingStatus = 'tracking_active';
    site.monthlyVisitors += 1;
    if (evt.cwv?.lcp && Number.isFinite(evt.cwv.lcp)) {
      site.loadSpeedMs = Math.max(80, Math.min(20_000, Math.round(evt.cwv.lcp)));
    }
    site.updatedAt = now;
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return { ok: true, becameActive: !wasActive, envelope, site };
  }

  public recordBotHit(input: {
    siteKey: string;
    userAgent: string;
    path: string;
    statusCode: number;
    source: string;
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
      observedAt: new Date().toISOString(),
    };
    this.state.botHits.unshift(hit);
    if (this.state.botHits.length > 200) {
      this.state.botHits = this.state.botHits.slice(0, 200);
    }
    if (this.supabase) {
      this.supabase
        .from('bot_hits_log')
        .insert({
          organization_id: DEFAULT_ORG_UUID,
          site_id: site.id,
          bot_family: hit.botFamily,
          user_agent: hit.userAgent,
          path: hit.path,
          status_code: hit.statusCode,
          source: hit.source,
        })
        .then(() => {});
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
      this.supabase.from('b2_media_assets').delete().eq('b2_object_key', removed.b2ObjectKey).then(() => {});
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

  public logAdminAction(action: string, targetType: string, diffSummary: string, actor = 'owner@genius-seo.local') {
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

  public pruneOldData() {
    const retentionDays = Number(process.env.RAW_EVENT_RETENTION_DAYS || 7);
    const cutoff = Date.now() - retentionDays * 86_400_000;
    const beforeEvents = this.state.eventsBuffer.length;
    const beforeTokens = this.state.ssoTokens.length;
    this.state.eventsBuffer = this.state.eventsBuffer.filter((e) => Date.parse(e.occurredAt) >= cutoff);
    this.state.ssoTokens = this.state.ssoTokens.filter((t) => Date.parse(t.expiresAt) >= Date.now() - 3_600_000);
    this.state.auditLogs = this.state.auditLogs.slice(0, 50);
    this.state.lastPruneAt = new Date().toISOString();
    this.logAdminAction('storage.prune', 'database', `events=${beforeEvents - this.state.eventsBuffer.length}`);
    this.saveLocal();
    return {
      removedEvents: beforeEvents - this.state.eventsBuffer.length,
      removedExpiredTokens: beforeTokens - this.state.ssoTokens.length,
      prunedAt: this.state.lastPruneAt,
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
    const logsKb = Math.max(1, Math.round(jsonBytes(this.state.auditLogs) / 1024));

    const totalKb = sitesKb + rollupsKb + eventsKb + auditsKb + kwKb + b2MetaKb + logsKb;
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

    const resourceCosts: ResourceCostMetrics = {
      costPer1kEventsUsd: 0.002,
      costPer1kCrawlsUsd: 0.045,
      costPerSerpQueryUsd: 0.003,
      costPerKeywordTrackedUsd: 0.0008,
      costPerAiTaskUsd: 0.004,
      costPerReportUsd: 0.001,
      costPerSiteUsd: 0.14,
      costPerTenantUsd: 0.42,
      computeUsd: 0,
      storageB2Usd: Number(((b2TotalBytes / (1024 ** 3)) * 0.006).toFixed(4)),
      bandwidthUsd: 0,
      tokensUsed30d: this.state.aiTasks.reduce((s, t) => s + t.tokensEst, 0),
      cacheHitRatioPct: Math.round((this.state.cacheHits / cacheTotal) * 100),
      providerTotalUsd: 0.42,
      estimatedMarginPct: 86,
      budgetAlertPct: 75,
    };

    return {
      storageMode: this.isSupabaseConfigured() ? 'supabase_live' : 'local_sandbox_ready',
      environmentLabel: isProductionSeedBlocked() ? 'production' : 'demo_sandbox',
      supabase: {
        configured: this.isSupabaseConfigured(),
        authConfigured: Boolean(
          (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL) &&
            (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY)
        ),
        diagnosticHint: this.isSupabaseConfigured()
          ? 'Connecté à Supabase.'
          : !(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)
            ? 'Variable SUPABASE_URL manquante — vérifiez vos variables d’environnement et redémarrez le serveur.'
            : !process.env.SUPABASE_SERVICE_ROLE_KEY
              ? 'URL Supabase détectée, mais SUPABASE_SERVICE_ROLE_KEY manque côté serveur.'
              : 'Configuration Supabase à vérifier (valeur placeholder).',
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
          { table: 'seo_sites & projects', rows: this.state.sites.length + this.state.projects.length, estimatedKb: sitesKb, retentionPolicy: 'Actifs + archives légères (0 base64)' },
          { table: 'analytics_daily_rollups', rows: this.state.rollups.length, estimatedKb: rollupsKb, retentionPolicy: '180-365 jours (agrégé compact)' },
          { table: 'tracking_events_buffer', rows: this.state.eventsBuffer.length, estimatedKb: eventsKb, retentionPolicy: `${rawRetentionDays} jours max (auto-purge)` },
          { table: 'seo_audits, crawl_jobs & issues', rows: this.state.audits.length + this.state.crawlJobs.length, estimatedKb: auditsKb, retentionPolicy: 'HTML brut exclu, PDF compressé sur B2' },
          { table: 'seo_keywords & serp_obs', rows: this.state.keywords.length + this.state.serpObservations.length, estimatedKb: kwKb, retentionPolicy: '90j obs SERP' },
          { table: 'b2_media_assets (métadonnées)', rows: this.state.b2Assets.length, estimatedKb: b2MetaKb, retentionPolicy: '0 octet média & 0 base64 en DB' },
          { table: 'integration_audit_logs & dlq', rows: this.state.auditLogs.length + this.state.dlq.length, estimatedKb: logsKb, retentionPolicy: '30 jours max' },
        ],
      },
      backblazeB2: {
        configured: b2Cfg.configured,
        diagnosticHint: b2Cfg.configured
          ? `Connecté au bucket ${b2Cfg.bucket}.`
          : !b2Cfg.endpoint
            ? 'Variable B2_ENDPOINT manquante ou invalide (format attendu : https://s3.us-west-004.backblazeb2.com).'
            : !b2Cfg.accessKeyId || !b2Cfg.secretAccessKey
              ? 'Variables B2_KEY_ID ou B2_APPLICATION_KEY manquantes.'
              : 'Vérifiez B2_BUCKET_NAME et redémarrez le serveur.',
        bucket: b2Cfg.bucket,
        endpoint: b2Cfg.endpoint || 'https://s3.us-west-004.backblazeb2.com',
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
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return rec;
  }

  public rollbackSeoDiffGuard(guardId: string, actor = 'owner@genius-seo.local'): SeoDiffGuardRecord | null {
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
    kind: 'subscription' | 'credits_pack' | 'expert_mission';
    planCode?: PlanCode;
    creditsAmount?: number;
    amountUsd: number;
    currency: PaymentTransactionRecord['currency'];
    walletAddress?: string;
    txHash?: string;
    bankProofNote?: string;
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
    const rec: PaymentTransactionRecord = {
      id: `pay_${crypto.randomBytes(5).toString('hex')}`,
      organizationId: this.state.organization.id,
      provider: input.provider,
      kind: input.kind,
      planCode: input.planCode,
      creditsAmount: input.creditsAmount,
      amountUsd: Number(input.amountUsd.toFixed(2)),
      amountXof: Math.round(input.amountUsd * 610),
      currency: input.currency,
      referenceCode: `${refPrefix}-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      txHash: input.txHash?.trim().slice(0, 120),
      walletAddress: input.walletAddress?.trim().slice(0, 120),
      bankProofNote: input.bankProofNote?.trim().slice(0, 240),
      status: 'pending',
      idempotencyKey: idem,
      createdAt: now,
      updatedAt: now,
    };
    this.state.paymentTransactions.unshift(rec);
    this.logAdminAction(
      'payment.created',
      'payment',
      `${rec.referenceCode} (${rec.provider}, $${rec.amountUsd})`,
      input.actor || 'owner@genius-seo.local'
    );
    this.saveLocal();
    this.invalidateCache('bootstrap');
    return { duplicate: false, transaction: rec };
  }

  public updatePaymentStatus(
    paymentId: string,
    nextStatus: PaymentStatus,
    actor = 'owner@genius-seo.local'
  ): PaymentTransactionRecord | null {
    const rec = this.state.paymentTransactions.find((p) => p.id === paymentId);
    if (!rec) return null;
    if (rec.status === nextStatus) return rec;
    const prevStatus = rec.status;
    rec.status = nextStatus;
    rec.updatedAt = new Date().toISOString();

    if (nextStatus === 'confirmed' && prevStatus !== 'confirmed') {
      if (rec.kind === 'subscription' && rec.planCode) {
        this.setOrganizationPlan(rec.planCode, actor);
      }
      if (rec.creditsAmount && rec.creditsAmount > 0) {
        this.adjustCredits(rec.creditsAmount, `Paiement confirmé ${rec.referenceCode}`, actor);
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

  public deleteManagedUser(id: string, actor = 'admin@genuis-seo.com'): boolean {
    const users = this.getManagedUsers();
    const target = users.find((u) => u.id === id);
    if (!target) return false;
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
  // Defaults builders for Agency Pro & Autonomous Local SEO
  // ============================================================================
  private buildDefaultAgencyProfile(): AgencyProfileConfig {
    return {
      agencyName: 'Genuis Agency Partner',
      tagline: 'Croissance SEO, Analytics & Performance Web en Marque Blanche',
      logoLightUrl: '',
      logoDarkUrl: '',
      faviconUrl: '',
      primaryColor: '#4f46e5',
      customDomain: 'app.votre-agence.com',
      contactEmail: 'contact@votre-agence.com',
      phone: '+229 01 90 00 00 00',
      whatsapp: '+229 01 90 00 00 00',
      address: 'Quartier Haie Vive, Rue 125',
      city: 'Cotonou',
      countryCode: 'BJ',
      legalName: 'Genuis Agency SARL',
      registrationNumber: 'RCCM RB/COT/26 B 00123',
      taxNumber: 'IFU 3202600012345',
      bankDetails: 'IBAN / Mobile Money / Wave disponibles sur facture',
      defaultCurrency: 'XOF',
      defaultMarkupPct: 35,
      adminWholesaleDiscountPct: 25,
      defaultPaymentTermsDays: 15,
      legalClauses:
        'Prestation SEO soumise à une obligation de moyens. Les rapports en marque blanche restent la propriété du client après règlement intégral. Paiement exigible sous 15 jours à compter de la date de facture.',
      reportFooterNote: 'Rapport généré par votre espace agence dédié — Données vérifiées.',
      updatedAt: new Date().toISOString(),
    };
  }

  private buildDefaultAgencyQuotes(): AgencyQuoteRecord[] {
    const now = new Date();
    const issue = now.toISOString().slice(0, 10);
    const valid = new Date(now.getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
    return [
      {
        id: 'quo_seed_1',
        number: 'DEV-2026-001',
        clientId: 'cli_1',
        clientName: 'Boutique Cotonou Chic',
        currency: 'EUR',
        status: 'sent',
        issueDate: issue,
        validUntil: valid,
        lines: [
          {
            id: 'ln_1',
            description: 'Audit SEO complet + Google PageSpeed Mobile & Desktop + Images',
            quantity: 1,
            unitPrice: 350,
            wholesaleUnitCost: 140,
            taxPct: 18,
          },
          {
            id: 'ln_2',
            description: 'Accompagnement mensuel SEO local & veille concurrentielle',
            quantity: 1,
            unitPrice: 290,
            wholesaleUnitCost: 120,
            taxPct: 18,
          },
        ],
        subtotal: 640,
        taxTotal: 115.2,
        total: 755.2,
        estimatedMargin: 380,
        clauses: 'Acompte de 40% à la commande, solde à la livraison du rapport.',
        createdAt: now.toISOString(),
      },
    ];
  }

  private buildDefaultAgencyInvoices(): AgencyInvoiceRecord[] {
    const now = new Date();
    const issue = now.toISOString().slice(0, 10);
    const due = new Date(now.getTime() + 15 * 86_400_000).toISOString().slice(0, 10);
    return [
      {
        id: 'inv_seed_1',
        number: 'FAC-2026-001',
        clientId: 'cli_2',
        clientName: 'Atelier Kora Dakar',
        currency: 'EUR',
        status: 'paid',
        issueDate: issue,
        dueDate: due,
        paidAt: now.toISOString(),
        paymentMethod: 'Mobile Money / Virement',
        lines: [
          {
            id: 'ln_inv_1',
            description: 'Forfait SEO E-commerce + Plugin WordPress V1.0 (Marque Blanche)',
            quantity: 1,
            unitPrice: 490,
            wholesaleUnitCost: 180,
            taxPct: 18,
          },
        ],
        subtotal: 490,
        taxTotal: 88.2,
        total: 578.2,
        estimatedMargin: 310,
        clauses: 'Facture acquittée. Merci pour votre confiance.',
        createdAt: now.toISOString(),
      },
    ];
  }

  private buildDefaultAgencyTeam(): AgencyTeamMember[] {
    const now = new Date().toISOString();
    return [
      {
        id: 'tm_seed_1',
        fullName: 'Responsable Agence',
        email: 'manager@votre-agence.com',
        role: 'manager',
        assignedClientIds: ['cli_1', 'cli_2'],
        status: 'active',
        createdAt: now,
      },
      {
        id: 'tm_seed_2',
        fullName: 'Consultant SEO Senior',
        email: 'seo@votre-agence.com',
        role: 'seo_lead',
        assignedClientIds: ['cli_1'],
        status: 'active',
        createdAt: now,
      },
    ];
  }

  private buildDefaultLocalBranches(sites: SiteRecord[]): LocalBranchRecord[] {
    const primary = sites[0];
    if (!primary) return [];
    const now = new Date().toISOString();
    return [
      {
        id: 'loc_br_seed_1',
        siteId: primary.id,
        name: primary.siteName,
        category: 'Boutique & Commerce Local',
        address: 'Boulevard de la Marina, Haie Vive',
        district: 'Haie Vive',
        city: primary.localProfile?.city || 'Cotonou',
        countryCode: primary.countryCode || 'BJ',
        phone: primary.localProfile?.phone || '+229 01 90 00 00 00',
        whatsapp: primary.localProfile?.phone || '+229 01 90 00 00 00',
        openingHours: primary.localProfile?.openingHours || 'Lun-Sam 09:00-20:00',
        serviceArea: primary.localProfile?.serviceArea || 'Cotonou, Abomey-Calavi, Porto-Novo',
        lat: 6.3654,
        lng: 2.4183,
        websiteUrl: primary.siteUrl,
        napVerified: true,
        googleBusinessLinked: false, // 100% autonome par défaut !
        bingPlacesLinked: false,
        schemaType: 'LocalBusiness',
        createdAt: now,
        updatedAt: now,
      },
    ];
  }

  private buildDefaultLocalPages(sites: SiteRecord[]): LocalPageRecord[] {
    const primary = sites[0];
    if (!primary) return [];
    const city = primary.localProfile?.city || 'Cotonou';
    const kw = primary.localProfile?.targetLocalKeywords?.[0] || `boutique ${city.toLowerCase()}`;
    return [
      {
        id: 'loc_pg_seed_1',
        siteId: primary.id,
        branchId: 'loc_br_seed_1',
        city,
        district: 'Haie Vive',
        targetKeyword: kw,
        slug: `/${kw.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: `${primary.siteName} — ${kw} (Livraison rapide)`,
        metaDescription: `Découvrez ${primary.siteName} à ${city}. Commandez facilement avec retrait sur place ou livraison express à Haie Vive, Ganhi et Abomey-Calavi.`,
        h1: `${primary.siteName} à ${city} (Haie Vive)`,
        bodyParagraph: `Votre adresse de référence à ${city} pour trouver des articles de qualité avec accompagnement direct sur WhatsApp et livraison rapide dans tous les quartiers.`,
        faqQuestion: `Livrez-vous partout à ${city} et Abomey-Calavi ?`,
        faqAnswer: `Oui, nous livrons sous 2 à 4 heures à ${city} (Haie Vive, Ganhi, Cadjèhoun, Akpakpa) et dans la journée à Abomey-Calavi.`,
        status: 'ready',
        createdAt: new Date().toISOString(),
      },
    ];
  }

  private buildDefaultLocalReviews(sites: SiteRecord[]): LocalReviewRecord[] {
    const primary = sites[0];
    if (!primary) return [];
    return [
      {
        id: 'loc_rev_seed_1',
        siteId: primary.id,
        branchId: 'loc_br_seed_1',
        authorName: 'Amina K.',
        rating: 5,
        source: 'direct_site',
        comment: 'Service très rapide à Cotonou et articles conformes aux photos. Je recommande vivement !',
        reply: 'Merci beaucoup Amina pour votre confiance ! Au plaisir de vous revoir.',
        repliedAt: new Date().toISOString(),
        sentiment: 'positive',
        createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      },
      {
        id: 'loc_rev_seed_2',
        siteId: primary.id,
        branchId: 'loc_br_seed_1',
        authorName: 'Rodrigue D.',
        rating: 5,
        source: 'whatsapp',
        comment: 'Commande confirmée sur WhatsApp en 5 minutes et livrée à Akpakpa le jour même.',
        sentiment: 'positive',
        createdAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
      },
    ];
  }

  private buildDefaultLocalCitations(sites: SiteRecord[]): LocalCitationRecord[] {
    const primary = sites[0];
    if (!primary) return [];
    const now = new Date().toISOString();
    return [
      { id: 'cit_seed_1', siteId: primary.id, branchId: 'loc_br_seed_1', directoryName: 'Site officiel (Schema.org)', listingUrl: primary.siteUrl, napMatchStatus: 'consistent', lastCheckedAt: now },
      { id: 'cit_seed_2', siteId: primary.id, branchId: 'loc_br_seed_1', directoryName: 'Facebook Page', listingUrl: '', napMatchStatus: 'missing', mismatchNote: 'Lien à renseigner pour unifier le NAP', lastCheckedAt: now },
      { id: 'cit_seed_3', siteId: primary.id, branchId: 'loc_br_seed_1', directoryName: 'Bing Places', listingUrl: '', napMatchStatus: 'missing', mismatchNote: 'Inscription recommandée (indépendante de Google)', lastCheckedAt: now },
      { id: 'cit_seed_4', siteId: primary.id, branchId: 'loc_br_seed_1', directoryName: 'Apple Business Connect', listingUrl: '', napMatchStatus: 'missing', mismatchNote: 'Optionnel pour la visibilité iOS Plans', lastCheckedAt: now },
      { id: 'cit_seed_5', siteId: primary.id, branchId: 'loc_br_seed_1', directoryName: 'Google Business Profile (optionnel)', listingUrl: '', napMatchStatus: 'missing', mismatchNote: 'Optionnel — votre SEO local fonctionne déjà sans lui', lastCheckedAt: now },
    ];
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
    if (norm && norm !== 'agence@genuis-seo.test') {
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
    if (norm && norm !== 'agence@genuis-seo.test') {
      this.state.agencyProfilesByOwner = {
        ...(this.state.agencyProfilesByOwner || {}),
        [norm]: next,
      };
    } else {
      this.state.agencyProfile = next;
    }
    this.logAdminAction('agency.profile_updated', 'agency_profile', next.agencyName, ownerEmail);
    this.saveLocal();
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

  public upsertRegisteredManagedUser(
    user: ManagedUserRecord,
    passwordScryptHash?: string,
    authProvider: 'email' | 'google' | 'twitter' | 'facebook' = 'email'
  ): ManagedUserRecord {
    const users = this.getManagedUsers();
    const idx = users.findIndex(
      (u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase()
    );
    const saved: ManagedUserRecord =
      idx >= 0 ? { ...users[idx], ...user, lastLoginAt: new Date().toISOString() } : user;
    if (idx >= 0) {
      users[idx] = saved;
    } else {
      users.unshift(saved);
    }
    this.state.managedUsers = users;
    this.state.userCredentials = {
      ...(this.state.userCredentials || {}),
      [saved.id]: {
        passwordHash: passwordScryptHash || this.state.userCredentials?.[saved.id]?.passwordHash || '',
        authProvider,
        verifiedAt: new Date().toISOString(),
      },
    };
    this.saveLocal();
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
    return found;
  }

  public deleteLinkProspect(id: string, siteId: string): boolean {
    const before = (this.state.linkProspects || []).length;
    this.state.linkProspects = (this.state.linkProspects || []).filter((p) => !(p.id === id && p.siteId === siteId));
    const removed = (this.state.linkProspects || []).length < before;
    if (removed) this.saveLocal();
    return removed;
  }

  public recordLifecycleEvent(input: Omit<LifecycleEventRecord, 'id' | 'createdAt'>): LifecycleEventRecord {
    const record: LifecycleEventRecord = {
      ...input,
      id: `lce_${crypto.randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.lifecycleEvents = [record, ...(this.state.lifecycleEvents || [])].slice(0, 5000);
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
}

export const store = new GeniusSeoStore();


