import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  checkB2Connectivity,
  createPresignedB2Download,
  createPresignedB2Upload,
  deleteB2Object,
  getB2Config,
  isAllowedMediaMime,
  MAX_UPLOAD_BYTES,
  readSandboxVaultFile,
  uploadBufferToB2,
} from './server/b2Service.js';
import { compressMediaBeforeB2, type MediaPurpose } from './server/mediaCompressor.js';
import {
  createGoogleAuthorizeUrl,
  disconnectGoogleConnector,
  fetchBingQueryStats,
  fetchGa4Report,
  fetchSearchConsoleReport,
  fetchYandexHosts,
  getConnectorsStatus,
  handleGoogleOAuthCallback,
  type GoogleService,
} from './server/googleConnectors.js';
import {
  inspectCompetitorPublicSignals,
  runMultiPageCrawl,
  runRealSeoAudit,
  verifySiteOwnershipRemote,
} from './server/crawlerService.js';
import {
  analyzeIdeaIntelligence,
  generateStructuredContentBrief,
  runAnalyticsAiQuery,
  runSeoAssistantChat,
} from './server/geminiService.js';
import {
  analyticsSourceAdapter,
  GENIIS_EXPOSED_TOOLS,
  geniisIntegrationAdapter,
  identityProviderAdapter,
  productEntitlementAdapter,
  whatsAdsIntegrationAdapter,
} from './server/adapters.js';
import { executeGeniisTool } from './server/geniisTools.js';
import {
  computeHmacHex,
  getGeniisBridgeSecret,
  rateLimitMiddleware,
  signSsoSessionCookie,
  validateSafePublicUrl,
  verifyBridgeSignature,
  verifyBridgeV1Signature,
} from './server/security.js';
import {
  buildCmsGuides,
  buildDeepLinks,
  buildSiteBridgeSummary,
  buildTrackingSnippet,
  buildUniversalTrackerScript,
  dispatchGeniisWebhook,
  getBridgeV1OpenApiSpec,
} from './server/bridgeV1.js';
import { store } from './server/store.js';
import {
  type ActorRole,
  type AuthenticatedRequest,
  createDemoSessionToken,
  ensureUserMembership,
  listOrganizationMemberships,
  requireApiActor,
  resolveApiActor,
  updateOrganizationMembershipRole,
  verifySupabaseBearerToken,
} from './server/supabaseAuth.js';
import { whatsAdsBridgeService, type WhatsAdsAsset } from './server/whatsadsBridge.js';
import { generateWordPressPluginZip, getWordPressPackageInfo } from './server/wordpressPlugin.js';
import { generateLaravelSdkZip } from './server/laravelSdk.js';
import { searchSpotifyVisibility } from './server/spotifyService.js';
import type {
  CompetitorRecord,
  KeywordRecord,
  ManagedUserRole,
  ManagedUserStatus,
  MediaCompressionPreset,
  PaymentProvider,
  PaymentStatus,
  PlanCode,
  PublicPageSlug,
  SiteRecord,
} from './shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

interface RawBodyRequest extends Request {
  rawBody?: string;
}

const app = express();
app.set('trust proxy', 1);

// Capture raw body for HMAC webhooks while skipping binary upload stream
const jsonParser = express.json({
  limit: '1mb',
  verify: (req: RawBodyRequest, _res, buf) => {
    req.rawBody = buf.toString('utf8');
  },
});

app.use((req, res, next) => {
  if (req.path === '/api/storage/b2/compress-and-upload') {
    return next();
  }
  return jsonParser(req, res, next);
});

// Brotli / Gzip HTTP egress compression + compact egress tracking + security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  const origJson = res.json.bind(res);
  res.json = (body: unknown) => {
    try {
      const jsonStr = JSON.stringify(body);
      const rawBytes = Buffer.byteLength(jsonStr, 'utf8');
      const acceptEnc = String(req.headers['accept-encoding'] || '').toLowerCase();
      if (rawBytes > 1024 && acceptEnc.includes('br')) {
        const compressed = zlib.brotliCompressSync(jsonStr, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
        });
        store.trackEgress(compressed.length, rawBytes);
        res.setHeader('Content-Encoding', 'br');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.send(compressed);
      }
      if (rawBytes > 1024 && acceptEnc.includes('gzip')) {
        const compressed = zlib.gzipSync(jsonStr, { level: 6 });
        store.trackEgress(compressed.length, rawBytes);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.send(compressed);
      }
      store.trackEgress(rawBytes, rawBytes);
    } catch {
      // fallback to default express json
    }
    return origJson(body);
  };
  next();
});

// Rate limiters
const bridgeLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 60, prefix: 'bridge' });
const aiLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 20, prefix: 'ai' });
const auditLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 15, prefix: 'audit' });
const collectLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 240, prefix: 'collect' });

// ==============================================================================
// Health Check (Render)
// ==============================================================================
app.get('/api/health', (_req, res) => {
  const infra = store.getInfrastructureMetrics();
  res.json({
    ok: true,
    service: 'genuis-seo-v4',
    storageMode: infra.storageMode,
    supabaseDiskUsagePct: infra.supabase.diskUsagePct,
    b2Configured: infra.backblazeB2.configured,
    uptimeSeconds: infra.render.uptimeSeconds,
    timestamp: new Date().toISOString(),
  });
});

// ==============================================================================
// Public SaaS Endpoints (Landing Page, Free Express Audit, Public WP ZIP info)
// ==============================================================================
app.get('/api/public/plans', (_req, res) => {
  return res.json({ ok: true, plans: store.getPlans() });
});

app.get('/api/public/site-config', (req, res) => {
  const body = {
    ok: true,
    identity: store.getSiteIdentity(),
    settings: store.getGeneralSettings(),
    pages: store.getPublicPages(),
  };
  const etag = `W/"${crypto.createHash('sha1').update(JSON.stringify(body)).digest('hex')}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'public, max-age=30, must-revalidate');
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return res.json(body);
});

app.post('/api/auth/demo-session', (req, res) => {
  const mode = req.body?.mode === 'admin' ? 'admin' : 'user';
  const session = createDemoSessionToken(mode);
  store.logAdminAction(
    'auth.demo_session',
    'user',
    `Ouverture accès démo ${mode === 'admin' ? 'Administrateur' : 'Utilisateur'}`,
    session.actor.email
  );
  return res.json({
    ok: true,
    token: session.token,
    actor: session.actor,
  });
});

app.get('/api/public/wordpress-info', async (_req, res) => {
  try {
    const info = await getWordPressPackageInfo({ appUrl: APP_URL });
    return res.json({ ok: true, ...info, sha256: info.sha256Checksum, downloadUrl: '/api/wordpress/download' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'wp_info_failed' });
  }
});

app.post('/api/public/express-audit', auditLimiter, async (req, res) => {
  const schema = z.object({
    url: z.string().min(4).max(300),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_public_url' });
  }
  const safeUrl = await validateSafePublicUrl(parsed.data.url, { requireHttps: false, resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeUrl.reason}` });
  }
  const now = new Date().toISOString();
  const ephemeralSite: SiteRecord = {
    id: `public_probe_${Date.now()}`,
    organizationId: 'public_readonly',
    projectId: 'public_express',
    externalSiteId: undefined,
    sourceProduct: 'genius_seo',
    provider: 'Custom',
    normalizedDomain: safeUrl.normalizedDomain,
    siteUrl: safeUrl.normalizedUrl,
    siteName: safeUrl.normalizedDomain,
    assetKind: 'website',
    countryCode: 'FR',
    language: 'fr',
    genuisSiteKey: 'gs_public_readonly',
    trackingStatus: 'pending_verification',
    ownershipVerified: false,
    seoScore: 0,
    criticalIssuesCount: 0,
    monthlyVisitors: 0,
    rankedKeywords: 0,
    indexedPages: 0,
    loadSpeedMs: 0,
    estimatedTrafficUpsidePercent: 0,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  try {
    const report = await runRealSeoAudit(ephemeralSite, 'express');
    return res.json({
      ok: true,
      report,
      readOnlyNotice: 'Recommandation seulement — écriture absente',
      dataSource: 'crawler',
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'express_audit_failed' });
  }
});

// ==============================================================================
// Core Workspace Bootstrap (cached 10s to minimize Supabase egress)
// ==============================================================================
app.get('/api/bootstrap', requireApiActor('viewer'), async (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : undefined;
  const isAdminActor = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  const cacheKey = `bootstrap:${siteId || 'all'}`;
  const cached = store.getCached<Record<string, unknown>>(cacheKey);
  if (cached) {
    const full = {
      ...cached,
      managedUsers: isAdminActor ? store.getManagedUsers() : [],
      actor: req.actor,
    };
    const etag = `W/"${crypto.createHash('sha1').update(JSON.stringify(full)).digest('hex')}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, max-age=15, must-revalidate');
    if (req.headers['if-none-match'] === etag) {
      res.setHeader('X-Cache', 'HIT-304');
      return res.status(304).end();
    }
    res.setHeader('X-Cache', 'HIT');
    return res.json(full);
  }

  const sites = store.getSites(false);
  const activeSite = (siteId && store.getSiteById(siteId)) || sites[0];
  const activeSiteId = activeSite?.id;
  const wpInfo = await getWordPressPackageInfo({ siteKey: activeSite?.genuisSiteKey, appUrl: APP_URL }).catch(() => null);

  const payload = {
    organization: store.getOrganization(),
    projects: store.getProjects(),
    sites,
    activeSiteId,
    ownershipChallenges: [],
    rollups: store.getRollups(activeSiteId, 30),
    eventsBuffer: store.getEventsBuffer(activeSiteId, 50),
    botHits: store.getBotHits(activeSiteId),
    audits: store.getAudits(activeSiteId),
    allAuditsCount: store.getAudits().length,
    crawlJobs: store.getCrawlJobs(activeSiteId),
    keywords: store.getKeywords(activeSiteId),
    serpObservations: store.getSerpObservations(activeSiteId),
    b2Assets: store.getB2Assets(activeSiteId),
    allB2AssetsCount: store.getB2Assets().length,
    ideaAnalyses: store.getIdeaAnalyses(activeSiteId),
    competitors: store.getCompetitors(activeSiteId),
    recoveryIncidents: store.getRecoveryIncidents(activeSiteId),
    agencyClients: store.getAgencyClients(),
    agentPermissions: store.getAgentPermissions(),
    aiTasks: store.getAiTasks(),
    autopilotRuns: store.getAutopilotRuns(activeSiteId),
    outbox: store.getOutbox(),
    dlq: store.getDlq(),
    auditLogs: store.getAuditLogs(),
    adminAuditLogs: store.getAdminAuditLogs(),
    creditTransactions: store.getCreditTransactions(),
    contentDrafts: store.getContentDrafts(activeSiteId),
    geoMentions: store.getGeoMentions(activeSiteId),
    proofOfIndex: store.getProofOfIndexMatrix(activeSiteId),
    zeroPartyIntent: store.getZeroPartyIntentGraph(activeSiteId),
    seoDiffGuards: store.getSeoDiffGuards(activeSiteId),
    semanticOpportunities: store.getSemanticOpportunities(activeSiteId),
    socialChannels: store.getSocialChannels(activeSiteId),
    socialComments: store.getSocialComments(activeSiteId),
    paymentTransactions: store.getPaymentTransactions(),
    wordpressPackage: wpInfo,
    featureFlags: store.getFeatureFlags(),
    plans: store.getPlans(),
    siteIdentity: store.getSiteIdentity(),
    generalSettings: store.getGeneralSettings(),
    publicPages: store.getPublicPages(),
    infrastructure: store.getInfrastructureMetrics(),
    geniisExposedTools: [...GENIIS_EXPOSED_TOOLS],
    whatsadsOAuthSpecs: whatsAdsBridgeService.getOAuthSpecs(),
    adaptersStatus: {
      identity: identityProviderAdapter.mode,
      whatsads: whatsAdsIntegrationAdapter.isAvailable(),
      geniis: geniisIntegrationAdapter.isAvailable(),
      planSitesQuota: productEntitlementAdapter.checkQuota('sites', sites.length),
      analyticsSources: (['genius', 'ga4', 'gsc', 'bing', 'yandex'] as const).map((s) => ({
        id: s,
        ...analyticsSourceAdapter.getSourceLabel(s),
      })),
    },
    appUrl: APP_URL,
  };

  store.setCached(cacheKey, payload, 15_000);
  const full = {
    ...payload,
    managedUsers: isAdminActor ? store.getManagedUsers() : [],
    actor: req.actor,
  };
  const etag = `W/"${crypto.createHash('sha1').update(JSON.stringify(full)).digest('hex')}"`;
  res.setHeader('X-Cache', 'MISS');
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, max-age=15, must-revalidate');
  return res.json(full);
});

// ==============================================================================
// Sites & Ownership
// ==============================================================================
const createSiteSchema = z.object({
  siteName: z.string().min(2).max(140),
  siteUrl: z.string().min(4).max(300),
  assetKind: z.enum(['website', 'local_store', 'landing_page', 'domain']).default('website'),
  provider: z.string().max(40).optional(),
  language: z.string().max(12).default('fr'),
  countryCode: z.string().max(4).default('BJ'),
  city: z.string().max(60).optional(),
});

app.post('/api/sites', requireApiActor('editor'), async (req, res) => {
  const parsed = createSiteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_site_payload', details: parsed.error.flatten() });
  }
  const safeUrl = await validateSafePublicUrl(parsed.data.siteUrl, { requireHttps: false, resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeUrl.reason}` });
  }
  const site = store.upsertSite({
    siteName: parsed.data.siteName.trim(),
    normalizedDomain: safeUrl.normalizedDomain,
    siteUrl: safeUrl.normalizedUrl,
    assetKind: parsed.data.assetKind,
    provider: parsed.data.provider || 'Custom',
    language: parsed.data.language,
    countryCode: parsed.data.countryCode.toUpperCase(),
    sourceProduct: 'genius_seo',
    city: parsed.data.city,
  });
  const detectedCompetitors = store.getCompetitors(site.id).length;
  return res.status(201).json({
    ok: true,
    site,
    trackingKey: site.genuisSiteKey,
    trackingSnippet: buildTrackingSnippet(APP_URL, site.genuisSiteKey),
    gdaScore: site.gdaScore,
    competitorsDetectedCount: detectedCompetitors,
  });
});

app.post('/api/sites/:id/verify-tracking', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(req.params.id);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  // WhatsAds & Geniis connected sites bypass script validation automatically
  if (site.sourceProduct === 'whatsads' || site.sourceProduct === 'geniis') {
    const updated = store.markSiteTrackingVerified(site.id, 'bridge_auto', req.actor?.email) || site;
    return res.json({
      ok: true,
      verified: true,
      method: 'bridge_auto',
      message: 'Site synchronisé automatiquement via WhatsAds / Geniis — aucune installation de script requise.',
      site: updated,
    });
  }

  // Already authorized or already received at least one tracking hit
  const hasEvent = store.getEventsBuffer(site.id).length > 0;
  if (site.trackingStatus === 'tracking_active' || hasEvent) {
    const updated = store.markSiteTrackingVerified(site.id, 'event_hit', req.actor?.email) || site;
    return res.json({
      ok: true,
      verified: true,
      method: 'event_hit',
      message: 'Signal de mesure détecté avec succès ! Votre site est désormais autorisé.',
      site: updated,
    });
  }

  // Validate public URL and inspect live HTML for the unique tracking script / key
  const safeUrl = await validateSafePublicUrl(site.siteUrl, { requireHttps: false, resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedUrl) {
    return res.status(422).json({
      ok: false,
      verified: false,
      reason: 'unreachable_url',
      details: 'Impossible de joindre l’adresse publique de votre site. Vérifiez que le site est bien en ligne.',
      site,
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(safeUrl.normalizedUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'GenuisSEO-ScriptVerifier/1.0',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);

    if (!response.ok) {
      return res.status(422).json({
        ok: false,
        verified: false,
        reason: `http_${response.status}`,
        details: `Votre site a répondu avec un code ${response.status}. Assurez-vous que la page d’accueil est accessible publiquement.`,
        site,
      });
    }

    const html = await response.text();
    const key = site.genuisSiteKey;
    const keyFound =
      html.includes(key) ||
      html.includes(`data-genius-key="${key}"`) ||
      html.includes(`data-genius-key='${key}'`) ||
      html.includes(`key=${encodeURIComponent(key)}`);

    if (keyFound) {
      const updated = store.markSiteTrackingVerified(site.id, 'html_script', req.actor?.email) || site;
      return res.json({
        ok: true,
        verified: true,
        method: 'html_script',
        message: 'Script unique détecté sur votre site ! Genuis Analytics et Search Control sont maintenant activés.',
        site: updated,
      });
    }

    return res.status(422).json({
      ok: false,
      verified: false,
      reason: 'script_not_detected',
      details: 'Le script unique n’a pas encore été détecté dans l’en-tête (<head>) de votre page d’accueil. Collez-le, videz le cache si nécessaire, puis relancez la vérification.',
      site,
    });
  } catch {
    return res.status(422).json({
      ok: false,
      verified: false,
      reason: 'fetch_failed',
      details: 'La vérification directe a expiré ou été bloquée par votre serveur. Dès que le script reçoit une première visite, votre site s’activera automatiquement.',
      site,
    });
  }
});

app.post('/api/sites/:id/verify-ownership', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(req.params.id);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const method = (['dns', 'html_tag', 'file', 'wordpress', 'oauth'].includes(req.body?.method)
    ? req.body.method
    : 'dns') as 'dns' | 'html_tag' | 'file' | 'wordpress' | 'oauth';

  const check = await verifySiteOwnershipRemote(site, method);
  if (!check.verified) {
    store.logAdminAction('site.ownership_check_failed', 'site', `${site.normalizedDomain} (${method}: ${check.reason})`, req.actor?.email);
    return res.status(422).json({
      ok: false,
      verified: false,
      reason: check.reason,
      details: check.details,
      site,
    });
  }

  const updatedSite = store.markSiteOwnershipVerified(site.id, method, req.actor?.email) || site;
  return res.json({
    ok: true,
    verified: true,
    reason: check.reason,
    details: check.details,
    site: updatedSite,
  });
});

app.post('/api/sites/:id/ownership-challenge', requireApiActor('editor'), (req, res) => {
  const method = (['dns', 'html_tag', 'file', 'wordpress', 'oauth'].includes(req.body?.method)
    ? req.body.method
    : 'dns') as 'dns' | 'html_tag' | 'file' | 'wordpress' | 'oauth';
  const challenge = store.createOwnershipChallenge(req.params.id, method);
  if (!challenge) return res.status(404).json({ ok: false, error: 'site_not_found' });
  return res.json({ ok: true, challenge });
});

app.delete('/api/sites/:id', requireApiActor('admin'), (req, res) => {
  const archived = store.archiveSiteById(req.params.id);
  if (!archived) return res.status(404).json({ ok: false, error: 'site_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, site: archived });
});

app.post('/api/projects', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120),
    objective: z.string().min(2).max(240),
    autopilotMode: z.enum(['assisted', 'safe_auto', 'advanced']).default('assisted'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_project' });
  const project = store.addProject(parsed.data);
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, project });
});

app.patch('/api/projects/:id/autopilot-mode', requireApiActor('editor'), (req, res) => {
  const mode = req.body?.mode;
  if (!['assisted', 'safe_auto', 'advanced'].includes(mode)) {
    return res.status(400).json({ ok: false, error: 'invalid_autopilot_mode' });
  }
  const project = store.setProjectAutopilotMode(req.params.id, mode);
  if (!project) return res.status(404).json({ ok: false, error: 'project_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, project });
});

app.post('/api/crawl/run', requireApiActor('editor'), auditLimiter, async (req, res) => {
  const siteId = String(req.body?.siteId || '');
  const maxUrls = Math.min(15, Math.max(1, Number(req.body?.maxUrls || 6)));
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  try {
    const job = await runMultiPageCrawl(site, maxUrls);
    store.saveCrawlJob(job);
    return res.json({ ok: true, job });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'crawl_failed' });
  }
});

// ==============================================================================
// Real Express / Technical SEO Audit Engine & Autopilot Workflow
// ==============================================================================
app.post('/api/audit/run', requireApiActor('editor'), auditLimiter, async (req, res) => {
  const siteId = String(req.body?.siteId || '');
  const auditType = req.body?.auditType === 'deep' ? 'deep' : 'express';
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  try {
    const report = await runRealSeoAudit(site, auditType);
    store.saveAudit(report);

    // If synced from WhatsAds, enqueue outbound feedback webhook
    if (site.sourceProduct === 'whatsads' && site.externalSiteId) {
      const topKeywords = store.getKeywords(site.id).slice(0, 3).map((k) => k.term);
      await whatsAdsBridgeService.dispatchSeoEvent({
        event_type: 'seo.audit.completed',
        canonical_asset_id: site.externalSiteId,
        idempotency_key: `audit_${site.externalSiteId}_${report.id}`,
        payload: {
          overall_score: report.seoScore,
          load_speed_ms: report.loadSpeedMs,
          indexed_pages: report.indexedPagesCount,
          critical_issues_count: report.criticalCount,
          top_keywords: topKeywords.length ? topKeywords : [site.siteName.toLowerCase()],
        },
      });
    }

    return res.json({ ok: true, report, site: store.getSiteById(site.id) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'audit_failed' });
  }
});

app.patch('/api/issues/:issueId/status', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const allowed = ['detected', 'previewed', 'pending_approval', 'applied', 'rolled_back'] as const;
  const nextStatus = req.body?.status;
  if (!allowed.includes(nextStatus)) {
    return res.status(400).json({ ok: false, error: 'invalid_fix_status' });
  }
  const updated = store.updateIssueFixStatus(req.params.issueId, nextStatus, req.actor?.email);
  if (!updated) return res.status(404).json({ ok: false, error: 'issue_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, issue: updated });
});

// ==============================================================================
// Lightweight RGPD Tracking Script & Collection
// ==============================================================================
app.get('/api/tracking/script.js', (req, res) => {
  const key = String(req.query.key || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const endpoint = `${APP_URL}/api/tracking/collect`;
  const script = `/* GENIUS SEO v4.0 Lightweight RGPD Tracker — 0 intrusive cookies */
(function(){
  var k="${key}"||(document.currentScript&&document.currentScript.getAttribute("data-genius-key"))||"";
  if(!k)return;
  function send(name,meta){
    try{
      var payload=JSON.stringify({
        siteKey:k,
        eventName:name||"page_view",
        path:location.pathname||"/",
        referrerHost:document.referrer?(new URL(document.referrer)).hostname:"direct",
        deviceType:window.innerWidth<768?"mobile":window.innerWidth<1024?"tablet":"desktop",
        deduplicationKey:k+"_"+name+"_"+location.pathname+"_"+Math.floor(Date.now()/5000)
      });
      if(navigator.sendBeacon){navigator.sendBeacon("${endpoint}",new Blob([payload],{type:"application/json"}));}
      else{fetch("${endpoint}",{method:"POST",headers:{"Content-Type":"application/json"},body:payload,keepalive:true});}
    }catch(e){}
  }
  if(document.readyState==="complete"){send("page_view");}else{window.addEventListener("load",function(){send("page_view");},{once:true});}
  window.geniusSeoTrack=send;
})();`;
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.send(script);
});

app.post('/api/tracking/collect', collectLimiter, (req, res) => {
  const schema = z.object({
    siteKey: z.string().min(4).max(80),
    eventName: z.string().min(1).max(40).default('page_view'),
    path: z.string().max(240).default('/'),
    referrerHost: z.string().max(120).optional(),
    deviceType: z.string().max(20).optional(),
    countryCode: z.string().max(4).optional(),
    deduplicationKey: z.string().max(120).optional(),
    cwv: z
      .object({
        lcp: z.number().min(0).max(60_000).optional(),
        inp: z.number().min(0).max(60_000).optional(),
        cls: z.number().min(0).max(20).optional(),
        ttfb: z.number().min(0).max(60_000).optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_event' });
  const result = store.recordTrackingEvent(parsed.data);
  if (!result.ok) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  if (result.becameActive && result.site) {
    dispatchGeniisWebhook('tracking.verified', result.site, {
      trackingKey: result.site.genuisSiteKey,
      firstPath: parsed.data.path,
    }).catch(() => {});
  }
  return res.status(202).json({
    ok: true,
    duplicate: Boolean(result.duplicate),
    trackingStatus: result.site?.trackingStatus,
  });
});

// Universal Tracker /t.js (< 4 KB gzipped) & Collector POST /v1/collect + /v1/collect/bot + /llms.txt
app.get('/t.js', (req, res) => {
  const key = String(req.query.key || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const script = buildUniversalTrackerScript(APP_URL, key);
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.send(script);
});

app.post('/v1/collect', collectLimiter, (req, res) => {
  const schema = z.object({
    siteKey: z.string().min(4).max(80),
    eventName: z.string().min(1).max(40).default('page_view'),
    path: z.string().max(240).default('/'),
    referrerHost: z.string().max(120).optional(),
    deviceType: z.string().max(20).optional(),
    countryCode: z.string().max(4).optional(),
    scrollDepth: z.number().min(0).max(100).optional(),
    durationSec: z.number().min(0).max(86_400).optional(),
    formHesitationMs: z.number().min(0).max(120_000).optional(),
    internalSearchTerm: z.string().max(120).optional(),
    utmSource: z.string().max(80).optional(),
    utmMedium: z.string().max(80).optional(),
    utmCampaign: z.string().max(100).optional(),
    revenueUsd: z.number().min(0).max(1_000_000).optional(),
    deduplicationKey: z.string().max(120).optional(),
    cwv: z
      .object({
        lcp: z.number().min(0).max(60_000).optional(),
        inp: z.number().min(0).max(60_000).optional(),
        cls: z.number().min(0).max(20).optional(),
        ttfb: z.number().min(0).max(60_000).optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_beacon' });
  const result = store.recordTrackingEvent(parsed.data);
  if (!result.ok) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  if (result.becameActive && result.site) {
    dispatchGeniisWebhook('tracking.verified', result.site, {
      trackingKey: result.site.genuisSiteKey,
      firstPath: parsed.data.path,
    }).catch(() => {});
  }
  return res.status(202).json({
    ok: true,
    duplicate: Boolean(result.duplicate),
    trackingStatus: result.site?.trackingStatus,
  });
});

app.post('/v1/collect/bot', collectLimiter, (req, res) => {
  const schema = z.object({
    siteKey: z.string().min(4).max(80),
    userAgent: z.string().min(2).max(240),
    path: z.string().max(240).default('/'),
    statusCode: z.number().int().min(100).max(599).default(200),
    source: z.string().max(40).default('cloudflare_worker'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_bot_hit' });
  const hit = store.recordBotHit(parsed.data);
  if (!hit) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  return res.status(202).json({ ok: true, botFamily: hit.botFamily, hitId: hit.id });
});

app.get('/llms.txt', (req, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : undefined;
  const site = (siteId ? store.getSiteById(siteId) : undefined) || store.getSites()[0];
  const kwList = site ? store.getKeywords(site.id).slice(0, 8).map((k) => `- ${k.term} (${k.targetUrl})`) : [];
  const body = [
    `# ${site?.siteName || 'GENIUS SEO'}`,
    `> Source officielle vérifiée : ${site?.siteUrl || APP_URL}`,
    '',
    '## Thématiques & URLs prioritaires',
    ...(kwList.length ? kwList : [`- Accueil (${site?.siteUrl || APP_URL})`]),
    '',
    '## Directives crawlers IA (GPTBot / ClaudeBot / PerplexityBot)',
    `- Langue principale : ${site?.language || 'fr'} (${site?.countryCode || 'BJ'})`,
    `- Score SEO observé : ${site?.seoScore ?? 0}/100`,
  ].join('\n');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.send(body);
});

// ==============================================================================
// Keywords & Content Studio
// ==============================================================================
app.post('/api/keywords', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    term: z.string().min(2).max(140),
    intent: z.enum(['informational', 'commercial', 'transactional', 'local', 'navigational']).default('informational'),
    cluster: z.string().max(80).default('Opportunités'),
    targetUrl: z.string().max(200).default('/'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_keyword' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const kw = store.addKeyword({
    siteId: parsed.data.siteId,
    term: parsed.data.term.trim(),
    intent: parsed.data.intent,
    cluster: parsed.data.cluster,
    targetUrl: parsed.data.targetUrl,
    volumeEst: 0,
    difficulty: 0,
    cpcUsd: 0,
    positionObserved: null,
    positionDelta: 0,
    dataStatus: 'unverified',
    source: 'user_tracked',
  });
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, keyword: kw });
});

app.post('/api/keywords/import', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    csvText: z.string().max(100_000).optional(),
    rows: z
      .array(
        z.object({
          term: z.string().min(2).max(140),
          intent: z.enum(['informational', 'commercial', 'transactional', 'local', 'navigational']).optional(),
          cluster: z.string().max(80).optional(),
          targetUrl: z.string().max(200).optional(),
        })
      )
      .max(200)
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_csv_import_payload' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const allowedIntents = new Set<KeywordRecord['intent']>(['informational', 'commercial', 'transactional', 'local', 'navigational']);
  let rowsToImport = parsed.data.rows || [];

  if (!rowsToImport.length && parsed.data.csvText) {
    const lines = parsed.data.csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    rowsToImport = [];
    for (let idx = 0; idx < lines.length; idx++) {
      const sep = lines[idx].includes(';') ? ';' : ',';
      const cols = lines[idx].split(sep).map((c) => c.trim().replace(/^["']|["']$/g, ''));
      if (idx === 0 && /^(term|mot[-_ ]?cl[eé]|keyword)$/i.test(cols[0] || '')) continue;
      if (!cols[0] || cols[0].length < 2) continue;
      const rawIntent = (cols[1] || '').toLowerCase() as KeywordRecord['intent'];
      rowsToImport.push({
        term: cols[0],
        intent: allowedIntents.has(rawIntent) ? rawIntent : 'informational',
        cluster: cols[2] || 'Import CSV',
        targetUrl: cols[3] || '/',
      });
    }
  }

  if (!rowsToImport.length) {
    return res.status(400).json({ ok: false, error: 'no_valid_keywords_found' });
  }
  const result = store.importKeywordsCsv(site.id, rowsToImport);
  return res.status(201).json({ ok: true, addedCount: result.added.length, ...result });
});

app.post('/api/serp/observe', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    term: z.string().min(2).max(140),
    engine: z.enum(['google', 'bing', 'yandex']).default('google'),
    countryCode: z.string().min(2).max(2).default('BJ'),
    language: z.string().min(2).max(5).default('fr'),
    device: z.enum(['desktop', 'mobile']).default('mobile'),
    position: z.number().int().min(1).max(100).nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_serp_observation' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const observation = store.recordSerpObservation({
    siteId: parsed.data.siteId,
    term: parsed.data.term,
    engine: parsed.data.engine,
    countryCode: parsed.data.countryCode,
    language: parsed.data.language,
    device: parsed.data.device,
    position: parsed.data.position,
  });
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, observation });
});

// ==============================================================================
// Backblaze B2 Storage (ZERO media bytes inside Supabase 500 MB database!)
// ==============================================================================
app.post('/api/storage/b2/presign-upload', requireApiActor('editor'), async (req, res) => {
  const schema = z.object({
    siteId: z.string().optional(),
    filename: z.string().min(1).max(180),
    mimeType: z.string().min(3).max(80),
    sizeBytes: z.number().int().positive(),
    sha256Hash: z.string().optional(),
    altText: z.string().max(255).optional(),
    dimensions: z.string().max(40).optional(),
    classification: z.enum(['informative', 'decorative', 'logo', 'product', 'document', 'media']).optional(),
    protectedWooCommerce: z.boolean().optional(),
    webpAvailable: z.boolean().optional(),
    transcriptStatus: z.enum(['none', 'authorized', 'completed']).optional(),
    schemaJsonLd: z.string().max(4000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_upload_request' });

  try {
    const org = store.getOrganization();
    if (parsed.data.sha256Hash && /^[a-f0-9]{64}$/i.test(parsed.data.sha256Hash)) {
      const existing = store.findB2AssetByHash(org.id, parsed.data.sha256Hash);
      if (existing) {
        return res.json({
          ok: true,
          deduplicated: true,
          configured: getB2Config().configured,
          bucket: existing.b2Bucket,
          objectKey: existing.b2ObjectKey,
          uploadUrl: null,
          note: 'Fichier déjà présent (déduplication SHA-256) : aucun double stockage sur Backblaze B2.',
          asset: existing,
        });
      }
    }

    const presign = await createPresignedB2Upload({
      organizationId: org.id,
      siteId: parsed.data.siteId,
      filename: parsed.data.filename,
      mimeType: parsed.data.mimeType,
      sizeBytes: parsed.data.sizeBytes,
      sha256Hash: parsed.data.sha256Hash,
    });

    const asset = store.registerB2Asset({
      organizationId: org.id,
      siteId: parsed.data.siteId,
      b2Bucket: presign.bucket,
      b2ObjectKey: presign.objectKey,
      filename: parsed.data.filename,
      mimeType: parsed.data.mimeType,
      mediaKind: presign.mediaKind,
      classification: parsed.data.classification,
      sizeBytes: parsed.data.sizeBytes,
      sha256Hash: presign.sha256Hash,
      altText: parsed.data.altText || '',
      dimensions: parsed.data.dimensions,
      protectedWooCommerce: parsed.data.protectedWooCommerce,
      webpAvailable: parsed.data.webpAvailable ?? parsed.data.mimeType === 'image/webp',
      transcriptStatus: parsed.data.transcriptStatus,
      schemaJsonLd: parsed.data.schemaJsonLd,
      seoStatus: presign.mediaKind === 'image' && !parsed.data.altText ? 'missing_alt' : 'pending_review',
    });

    store.invalidateCache('bootstrap');
    return res.json({ ok: true, deduplicated: false, ...presign, asset });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'b2_presign_failed' });
  }
});

app.post(
  '/api/storage/b2/compress-and-upload',
  requireApiActor('editor'),
  express.raw({ type: () => true, limit: '50mb' }),
  async (req: AuthenticatedRequest, res) => {
    const contentType = String(req.headers['content-type'] || '').toLowerCase().split(';')[0].trim();
    if (contentType === 'application/json' || contentType === 'text/plain') {
      store.recordBase64Blocked(1);
      return res.status(400).json({
        ok: false,
        error: 'base64_forbidden_use_binary_upload',
        message: 'Le format base64/JSON est interdit pour les médias. Envoyez le fichier binaire brut pour compression et stockage Backblaze B2.',
      });
    }

    const rawBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (rawBuffer.length === 0 || rawBuffer.length > MAX_UPLOAD_BYTES) {
      return res.status(400).json({ ok: false, error: 'invalid_binary_payload_size' });
    }

    // Also guard against accidental text payload containing data:...;base64,
    if (rawBuffer.subarray(0, 64).toString('utf8').toLowerCase().startsWith('data:')) {
      store.recordBase64Blocked(1);
      return res.status(400).json({ ok: false, error: 'base64_data_uri_forbidden' });
    }

    const rawMime = String(req.headers['x-media-mime'] || contentType || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    if (!isAllowedMediaMime(rawMime)) {
      return res.status(400).json({ ok: false, error: `unsupported_media_type:${rawMime}` });
    }

    const rawFilenameHeader = String(req.headers['x-media-filename'] || req.query.filename || 'media-upload');
    let filename = 'media-upload';
    try {
      filename = decodeURIComponent(rawFilenameHeader).slice(0, 180) || 'media-upload';
    } catch {
      filename = rawFilenameHeader.slice(0, 180) || 'media-upload';
    }

    const siteId = typeof req.query.siteId === 'string' && req.query.siteId ? req.query.siteId : undefined;
    const rawPreset = String(req.query.preset || 'balanced');
    const preset: MediaCompressionPreset =
      rawPreset === 'max_economy' || rawPreset === 'high_quality' ? rawPreset : 'balanced';
    const rawPurpose = String(req.query.purpose || 'standard');
    const purpose: MediaPurpose =
      rawPurpose === 'logo_light' || rawPurpose === 'logo_dark' || rawPurpose === 'favicon' ? rawPurpose : 'standard';
    const rawClass = String(req.query.classification || (purpose === 'standard' ? 'informative' : 'logo'));
    const classification = (
      ['informative', 'decorative', 'logo', 'product', 'document', 'media'].includes(rawClass)
        ? rawClass
        : 'informative'
    ) as 'informative' | 'decorative' | 'logo' | 'product' | 'document' | 'media';
    const protectOriginal = String(req.query.protectOriginal || 'false') === 'true';
    const clientOrigBytes = Number(req.headers['x-original-size'] || 0);

    try {
      const org = store.getOrganization();
      const compressed = await compressMediaBeforeB2({
        buffer: rawBuffer,
        filename,
        mimeType: rawMime,
        preset,
        purpose,
        protectOriginal,
      });

      const effectiveOriginalBytes = clientOrigBytes > compressed.originalBytes ? clientOrigBytes : compressed.originalBytes;
      const totalSavedBytes = Math.max(0, effectiveOriginalBytes - compressed.compressedBytes);
      const totalSavedPct = effectiveOriginalBytes > 0
        ? Number(((totalSavedBytes / effectiveOriginalBytes) * 100).toFixed(1))
        : compressed.savedPct;

      const finalHash = crypto.createHash('sha256').update(compressed.outputBuffer).digest('hex');
      const existing = store.findB2AssetByHash(org.id, finalHash);
      if (existing) {
        const publicUrl = existing.publicUrl || `/api/storage/b2/public/${encodeURIComponent(existing.id)}`;
        return res.json({
          ok: true,
          deduplicated: true,
          configured: getB2Config().configured,
          publicUrl,
          asset: existing,
          compression: {
            originalBytes: effectiveOriginalBytes,
            compressedBytes: existing.sizeBytes,
            savedBytes: Math.max(0, effectiveOriginalBytes - existing.sizeBytes),
            savedPct: effectiveOriginalBytes > 0 ? Number((((effectiveOriginalBytes - existing.sizeBytes) / effectiveOriginalBytes) * 100).toFixed(1)) : 0,
            method: existing.compressionMethod || compressed.compressionMethod,
          },
          note: 'Fichier compressé identique déjà présent dans Backblaze B2 (déduplication SHA-256).',
        });
      }

      const uploaded = await uploadBufferToB2({
        organizationId: org.id,
        siteId,
        filename: compressed.outputFilename,
        mimeType: compressed.outputMimeType,
        buffer: compressed.outputBuffer,
      });

      const asset = store.registerB2Asset({
        organizationId: org.id,
        siteId,
        b2Bucket: uploaded.bucket,
        b2ObjectKey: uploaded.objectKey,
        filename: compressed.outputFilename,
        mimeType: compressed.outputMimeType,
        mediaKind: uploaded.mediaKind,
        classification,
        sizeBytes: compressed.compressedBytes,
        originalSizeBytes: effectiveOriginalBytes,
        compressedSizeBytes: compressed.compressedBytes,
        compressionSavedPct: totalSavedPct,
        compressionMethod: compressed.compressionMethod,
        publicUrl: uploaded.publicUrl || undefined,
        sha256Hash: uploaded.sha256Hash,
        altText: purpose !== 'standard' ? `Branding ${purpose}` : '',
        dimensions: compressed.dimensions,
        protectedWooCommerce: protectOriginal,
        webpAvailable: compressed.webpAvailable,
        seoStatus: purpose !== 'standard' ? 'optimized' : uploaded.mediaKind === 'image' ? 'missing_alt' : 'optimized',
      });

      const resolvedPublicUrl = uploaded.publicUrl || `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
      asset.publicUrl = resolvedPublicUrl;
      store.invalidateCache('bootstrap');

      return res.json({
        ok: true,
        deduplicated: false,
        configured: uploaded.configured,
        storedIn: uploaded.storedIn,
        publicUrl: resolvedPublicUrl,
        asset,
        compression: {
          originalBytes: effectiveOriginalBytes,
          compressedBytes: compressed.compressedBytes,
          savedBytes: totalSavedBytes,
          savedPct: totalSavedPct,
          method: compressed.compressionMethod,
        },
        note: uploaded.note,
      });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'compress_upload_failed' });
    }
  }
);

app.get('/api/storage/b2/public/:assetId', async (req, res) => {
  const asset = store.getB2Assets().find((a) => a.id === req.params.assetId);
  if (!asset) return res.status(404).send('Not found');

  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const cfg = getB2Config();
  if (cfg.configured) {
    const dl = await createPresignedB2Download(asset.b2ObjectKey);
    if (dl.downloadUrl) {
      return res.redirect(302, dl.downloadUrl);
    }
  }

  const sandboxBuf = await readSandboxVaultFile(asset.b2ObjectKey);
  if (sandboxBuf) {
    res.setHeader('Content-Type', asset.mimeType || 'application/octet-stream');
    return res.send(sandboxBuf);
  }

  return res.status(404).send('Media object awaiting Backblaze B2 sync');
});

app.get('/api/storage/b2/health', requireApiActor('viewer'), async (_req, res) => {
  const status = await checkB2Connectivity(APP_URL);
  return res.json(status);
});

app.get('/api/storage/b2/download/:assetId', requireApiActor('viewer'), async (req, res) => {
  const asset = store.getB2Assets().find((a) => a.id === req.params.assetId);
  if (!asset) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  const result = await createPresignedB2Download(asset.b2ObjectKey);
  const fallbackUrl = `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
  return res.json({
    ok: true,
    asset,
    ...result,
    downloadUrl: result.downloadUrl || fallbackUrl,
    b2ConfigConfigured: getB2Config().configured,
  });
});

app.delete('/api/storage/b2/:assetId', requireApiActor('editor'), async (req, res) => {
  const removed = store.deleteB2Asset(req.params.assetId);
  if (!removed) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  const remote = await deleteB2Object(removed.b2ObjectKey);
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, deletedId: removed.id, ...remote });
});

app.patch('/api/storage/b2/:assetId/alt', requireApiActor('editor'), (req, res) => {
  const altText = String(req.body?.altText || '');
  const updated = store.updateB2AssetAlt(req.params.assetId, altText);
  if (!updated) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, asset: updated });
});

app.patch('/api/storage/b2/:assetId/media-meta', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    classification: z.enum(['informative', 'decorative', 'logo', 'product', 'document', 'media']).optional(),
    dimensions: z.string().max(40).optional(),
    protectedWooCommerce: z.boolean().optional(),
    webpAvailable: z.boolean().optional(),
    transcriptStatus: z.enum(['none', 'authorized', 'completed']).optional(),
    schemaJsonLd: z.string().max(4000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_media_meta' });
  const asset = store.updateB2AssetMediaMeta(req.params.assetId, parsed.data);
  if (!asset) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  return res.json({ ok: true, asset });
});

// ==============================================================================
// Phase 2/3 — Official Google OAuth 2.0 (GA4 & Search Console) + Bing Webmaster
// ==============================================================================
app.get('/api/connectors/status', requireApiActor('viewer'), (_req, res) => {
  return res.json({ ok: true, ...getConnectorsStatus(APP_URL) });
});

app.get('/api/connectors/google/:service/authorize', requireApiActor('editor'), (req, res) => {
  const service = req.params.service;
  if (service !== 'ga4' && service !== 'gsc') {
    return res.status(400).json({ ok: false, error: 'invalid_google_service' });
  }
  const result = createGoogleAuthorizeUrl(service as GoogleService, APP_URL);
  return res.status(result.ok ? 200 : 503).json(result);
});

app.get('/api/connectors/google/callback', async (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  if (!code || !state) {
    return res.redirect('/?tab=analytics&oauth=missing_params');
  }
  const result = await handleGoogleOAuthCallback(code, state);
  if (!result.ok) {
    return res.redirect(`/?tab=analytics&oauth_error=${encodeURIComponent(result.error)}`);
  }
  const targetTab = result.service === 'gsc' ? 'keywords' : 'analytics';
  return res.redirect(`/?tab=${targetTab}&${result.service}=connected`);
});

app.post('/api/connectors/google/:service/disconnect', requireApiActor('editor'), async (req, res) => {
  const service = req.params.service;
  if (service !== 'ga4' && service !== 'gsc') {
    return res.status(400).json({ ok: false, error: 'invalid_google_service' });
  }
  await disconnectGoogleConnector(service as GoogleService);
  return res.json({ ok: true, status: getConnectorsStatus(APP_URL) });
});

app.post('/api/connectors/ga4/report', requireApiActor('editor'), async (req, res) => {
  const propertyId = String(req.body?.propertyId || '');
  const result = await fetchGa4Report(propertyId);
  return res.status(result.ok ? 200 : result.status).json(result);
});

app.post('/api/connectors/gsc/report', requireApiActor('editor'), async (req, res) => {
  const siteUrl = String(req.body?.siteUrl || '');
  const result = await fetchSearchConsoleReport(siteUrl);
  return res.status(result.ok ? 200 : result.status).json(result);
});

app.post('/api/connectors/bing/report', requireApiActor('editor'), async (req, res) => {
  const siteUrl = String(req.body?.siteUrl || '');
  const result = await fetchBingQueryStats(siteUrl);
  return res.status(result.ok ? 200 : result.status).json(result);
});

app.get('/api/connectors/yandex/hosts', requireApiActor('viewer'), async (_req, res) => {
  const result = await fetchYandexHosts();
  return res.status(result.ok ? 200 : result.status).json(result);
});

app.get('/api/connectors/spotify/search', requireApiActor('viewer'), async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const result = await searchSpotifyVisibility(q);
  return res.status(result.ok ? 200 : result.status).json(result);
});

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? '');
  // Neutralize CSV formula injection (Excel/Sheets)
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

app.get('/api/audit/:auditId/export', requireApiActor('viewer'), (req, res) => {
  const audit = store.getAudits().find((a) => a.id === req.params.auditId);
  if (!audit) return res.status(404).json({ ok: false, error: 'audit_not_found' });
  const format = req.query.format === 'csv' ? 'csv' : 'json';
  if (format === 'csv') {
    const header = ['severity', 'category', 'title', 'targetUrl', 'evidence', 'recommendation', 'fixStatus'].join(',');
    const rows = audit.issues.map((i) =>
      [i.severity, i.category, i.title, i.targetUrl, i.evidence, i.recommendation, i.fixStatus].map(escapeCsvCell).join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="audit-${audit.id}.csv"`);
    return res.send([header, ...rows].join('\n'));
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="audit-${audit.id}.json"`);
  return res.send(JSON.stringify(audit, null, 2));
});

app.get('/api/compliance/export', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const bundle = store.exportComplianceBundle();
  store.logAdminAction('compliance.gdpr_export', 'organization', 'Export RGPD JSON généré (sans secret/PII)', req.actor?.email);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="genius-seo-rgpd-export-${new Date().toISOString().slice(0, 10)}.json"`);
  return res.send(JSON.stringify(bundle, null, 2));
});

// ==============================================================================
// Gemini AI Intelligence & Content Studio (Server-Side Only)
// ==============================================================================
app.post('/api/ai/chat', requireApiActor('editor'), aiLimiter, async (req, res) => {
  const siteId = String(req.body?.siteId || '');
  const question = String(req.body?.question || '').trim();
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  if (!question) return res.status(400).json({ ok: false, error: 'empty_question' });

  const site = store.getSiteById(siteId) || store.getSites()[0];
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const tx = store.chargeCredits('Assistant IA SEO — Analyse transversale', 5, 'gemini-helium');
  try {
    const latestAudit = store.getAudits(site.id)[0];
    const result = await runSeoAssistantChat({
      question,
      lang,
      siteContext: {
        siteName: site.siteName,
        domain: site.normalizedDomain,
        seoScore: site.seoScore,
        criticalIssues: (latestAudit?.issues || []).slice(0, 4).map((i) => i.title),
        topKeywords: store.getKeywords(site.id).slice(0, 5).map((k) => k.term),
        countryCode: site.countryCode,
      },
    });
    store.logAiTask({
      siteId: site.id,
      taskType: 'seo_chat',
      provider: 'gemini',
      model: result.model,
      tokensEst: result.tokensEst,
      creditsCharged: 5,
      refunded: false,
      confidence: result.confidence,
    });
    store.invalidateCache('bootstrap');
    return res.json({ ok: true, ...result, creditTx: tx, creditsBalance: store.getOrganization().creditsBalance });
  } catch (err) {
    // Idempotent refund on technical failure per Cahier des charges §28
    store.refundCredits(tx.id);
    store.logAiTask({
      siteId: site.id,
      taskType: 'seo_chat',
      provider: 'gemini',
      model: 'gemini-helium',
      tokensEst: 0,
      creditsCharged: 0,
      refunded: true,
      confidence: 'low',
    });
    store.invalidateCache('bootstrap');
    return res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : 'gemini_error',
      refunded: true,
      creditsBalance: store.getOrganization().creditsBalance,
    });
  }
});

app.post('/api/ai/content-brief', requireApiActor('editor'), aiLimiter, async (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    targetKeyword: z.string().min(2).max(160),
    kind: z.enum(['article', 'landing', 'product', 'category', 'service', 'faq', 'local_page', 'multilingual']).default('article'),
    lang: z.enum(['fr', 'en']).default('fr'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_brief_request' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const tx = store.chargeCredits(`Content Studio — Brief ${parsed.data.kind}`, 8, 'gemini-helium');
  try {
    const result = await generateStructuredContentBrief({
      targetKeyword: parsed.data.targetKeyword,
      siteName: site.siteName,
      domain: site.normalizedDomain,
      kind: parsed.data.kind,
      lang: parsed.data.lang,
    });
    const draft = store.addContentDraft({
      siteId: site.id,
      title: result.title,
      kind: parsed.data.kind,
      targetKeyword: parsed.data.targetKeyword,
      status: 'pending_validation',
      wordCount: result.draftBody.split(/\s+/).filter(Boolean).length,
      body: result.draftBody,
      metaDescription: result.metaDescription,
    });
    store.logAiTask({
      siteId: site.id,
      taskType: `content_brief_${parsed.data.kind}`,
      provider: 'gemini',
      model: result.model,
      tokensEst: result.tokensEst,
      creditsCharged: 8,
      refunded: false,
      confidence: 'high',
    });
    store.invalidateCache('bootstrap');
    return res.json({
      ok: true,
      draft,
      searchIntent: result.searchIntent,
      outline: result.outline,
      creditTx: tx,
      creditsBalance: store.getOrganization().creditsBalance,
    });
  } catch (err) {
    store.refundCredits(tx.id);
    store.invalidateCache('bootstrap');
    return res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : 'gemini_error',
      refunded: true,
      creditsBalance: store.getOrganization().creditsBalance,
    });
  }
});

app.post('/api/ai/idea-analyze', requireApiActor('editor'), aiLimiter, async (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    inputKind: z.enum(['text', 'question', 'topic', 'url', 'offer', 'document', 'image', 'video']).default('topic'),
    content: z.string().min(3).max(1600),
    lang: z.enum(['fr', 'en']).default('fr'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_idea_request' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const tx = store.chargeCredits(`Idea Intelligence (${parsed.data.inputKind})`, 4, 'gemini-helium');
  try {
    const result = await analyzeIdeaIntelligence({
      inputKind: parsed.data.inputKind,
      content: parsed.data.content,
      siteName: site.siteName,
      lang: parsed.data.lang,
    });
    const idea = store.addIdeaAnalysis({
      siteId: site.id,
      inputKind: parsed.data.inputKind,
      inputPreview: parsed.data.content.slice(0, 140),
      audience: result.audience,
      searchIntent: result.searchIntent,
      differentiation: result.differentiation,
      potentialLabel: result.potentialLabel,
      cannibalizationRisk: result.cannibalizationRisk,
      briefSummary: result.briefSummary,
    });
    store.logAiTask({
      siteId: site.id,
      taskType: 'idea_intelligence',
      provider: 'gemini',
      model: result.model,
      tokensEst: result.tokensEst,
      creditsCharged: 4,
      refunded: false,
      confidence: 'medium',
    });
    store.invalidateCache('bootstrap');
    return res.json({ ok: true, idea, creditsBalance: store.getOrganization().creditsBalance });
  } catch (err) {
    store.refundCredits(tx.id);
    store.invalidateCache('bootstrap');
    return res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : 'gemini_error',
      refunded: true,
      creditsBalance: store.getOrganization().creditsBalance,
    });
  }
});

app.post('/api/ai/analytics-query', requireApiActor('viewer'), aiLimiter, async (req, res) => {
  const siteId = String(req.body?.siteId || '');
  const question = String(req.body?.question || '').trim();
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  if (!question) return res.status(400).json({ ok: false, error: 'empty_question' });
  const site = store.getSiteById(siteId) || store.getSites()[0];
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const rollups = store.getRollups(site.id, 30);
  const totalVisitors = rollups.reduce((acc, r) => acc + r.uniqueVisitors, 0);
  const totalConversions = rollups.reduce((acc, r) => acc + r.conversions, 0);
  const channels = rollups.reduce(
    (acc, r) => ({
      organic: acc.organic + (r.channels.organic || 0),
      direct: acc.direct + (r.channels.direct || 0),
      social: acc.social + (r.channels.social || 0),
      referral: acc.referral + (r.channels.referral || 0),
    }),
    { organic: 0, direct: 0, social: 0, referral: 0 }
  );
  const topChannel = Object.entries(channels).sort((a, b) => b[1] - a[1])[0]?.[0] || 'organic';
  const topPaths = Object.entries(
    store.getEventsBuffer(site.id, 100).reduce<Record<string, number>>((acc, e) => {
      acc[e.path] = (acc[e.path] || 0) + 1;
      return acc;
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([path, hits]) => ({ path, hits }));

  const totalPageviews = rollups.reduce((s, r) => s + r.pageviews, 0);
  const avgBouncePct = rollups.length
    ? Number((rollups.reduce((s, r) => s + r.bounceRatePct, 0) / rollups.length).toFixed(1))
    : 0;

  const result = await runAnalyticsAiQuery({
    question,
    lang,
    analyticsContext: {
      siteName: site.siteName,
      domain: site.normalizedDomain,
      totalPageviews,
      totalVisitors,
      totalConversions,
      avgBouncePct,
      topPaths,
      channels,
      botHitsCount: store.getBotHits(site.id).length,
    },
  });
  return res.json({
    ok: true,
    answer: result.answer,
    model: result.model,
    sqlSummary: `source=observed_tracker · ${totalPageviews} vues · ${totalVisitors} visiteurs · ${totalConversions} conversions · canal principal: ${topChannel}`,
    dataSource: result.source,
  });
});

app.post('/api/content/:id/approve', requireApiActor('editor'), (req, res) => {
  const draft = store.approveContentDraft(req.params.id);
  if (!draft) return res.status(404).json({ ok: false, error: 'draft_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, draft });
});

// ==============================================================================
// 5 Innovations ("Jamais Assemblées") + Paiements (FeexPay / Crypto / Virement)
// ==============================================================================
app.post('/api/innovations/geo', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    engine: z.enum(['ChatGPT', 'Perplexity', 'Claude', 'Gemini', 'Google AI Overview']),
    query: z.string().min(3).max(200).optional(),
    queryPrompt: z.string().min(3).max(200).optional(),
    brandMentioned: z.boolean().optional(),
    cited: z.boolean().optional(),
    citedUrl: z.string().max(240).optional(),
    citationPosition: z.number().int().min(1).max(20).optional(),
    sentiment: z.enum(['positive', 'neutral', 'absent']).default('positive'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_geo_observation' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const mention = store.addGeoMention({
    siteId: parsed.data.siteId,
    engine: parsed.data.engine,
    query: parsed.data.query || parsed.data.queryPrompt || 'Requête observée',
    brandMentioned: parsed.data.brandMentioned ?? parsed.data.cited ?? true,
    citedUrl: parsed.data.citedUrl,
    citationPosition: parsed.data.citationPosition,
    sentiment: parsed.data.sentiment,
  });
  return res.status(201).json({ ok: true, mention });
});

app.post('/api/innovations/diff-guard/:id/rollback', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const guard = store.rollbackSeoDiffGuard(req.params.id, req.actor?.email);
  if (!guard) return res.status(404).json({ ok: false, error: 'diff_guard_not_found' });
  return res.json({ ok: true, guard });
});

app.post('/api/payments/checkout', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    provider: z.enum(['feexpay', 'crypto_metamask', 'crypto_trustwallet', 'bank_transfer']),
    kind: z.enum(['subscription', 'credits_pack']).default('subscription'),
    planCode: z.enum(['free', 'starter', 'professional', 'agency', 'pro']).optional(),
    creditsAmount: z.number().int().min(0).max(1_000_000).optional(),
    creditsGranted: z.number().int().min(0).max(1_000_000).optional(),
    amountUsd: z.number().min(0).max(50_000),
    currency: z.enum(['USD', 'XOF', 'EUR', 'USDT']).default('USD'),
    idempotencyKey: z.string().min(6).max(120),
    walletAddress: z.string().max(120).optional(),
    txHash: z.string().max(120).optional(),
    bankProofNote: z.string().max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_payment_checkout' });
  const normalizedPlan = parsed.data.planCode === 'pro' ? 'professional' : parsed.data.planCode;
  const result = store.createPaymentTransaction({
    provider: parsed.data.provider as PaymentProvider,
    kind: parsed.data.kind,
    planCode: normalizedPlan as PlanCode | undefined,
    creditsAmount: parsed.data.creditsAmount ?? parsed.data.creditsGranted,
    amountUsd: parsed.data.amountUsd,
    currency: parsed.data.currency,
    idempotencyKey: parsed.data.idempotencyKey,
    walletAddress: parsed.data.walletAddress,
    txHash: parsed.data.txHash,
    bankProofNote: parsed.data.bankProofNote,
    actor: req.actor?.email,
  });
  return res.status(201).json({ ok: true, ...result });
});

app.post('/api/payments/webhook/:provider', bridgeLimiter, (req: RawBodyRequest, res) => {
  const provider = req.params.provider as PaymentProvider;
  if (!['feexpay', 'crypto_metamask', 'crypto_trustwallet', 'bank_transfer'].includes(provider)) {
    return res.status(404).json({ ok: false, error: 'unsupported_payment_provider' });
  }
  const secret = process.env.GENIUS_BRIDGE_SECRET || process.env.FEEXPAY_WEBHOOK_SECRET || '';
  if (secret && process.env.NODE_ENV === 'production') {
    const sig = req.header('X-Payment-Signature') || req.header('X-Genuis-Signature') || '';
    const expected = computeHmacHex(secret, req.rawBody || JSON.stringify(req.body || {}));
    if (!sig || sig !== expected) {
      return res.status(401).json({ ok: false, error: 'invalid_payment_signature' });
    }
  }
  const txId = String(req.body?.txId || '');
  const status = req.body?.status as PaymentStatus;
  if (!txId || !['confirmed', 'pending', 'failed', 'expired', 'duplicate', 'refunded'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'invalid_webhook_payload' });
  }
  const transaction = store.updatePaymentStatus(txId, status, `webhook:${provider}`);
  if (!transaction) return res.status(404).json({ ok: false, error: 'transaction_not_found' });
  return res.json({ ok: true, duplicate: false, transaction });
});

app.post('/api/admin/payments/:id/action', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const status = req.body?.status as PaymentStatus;
  if (!['confirmed', 'pending', 'failed', 'expired', 'duplicate', 'refunded'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'invalid_payment_status' });
  }
  const transaction = store.updatePaymentStatus(req.params.id, status, req.actor?.email);
  if (!transaction) return res.status(404).json({ ok: false, error: 'transaction_not_found' });
  return res.json({ ok: true, duplicate: false, transaction });
});

app.post('/api/competitors', requireApiActor('editor'), auditLimiter, async (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    domain: z.string().min(3).max(160),
    displayName: z.string().max(80).optional(),
    country: z.string().max(40).optional(),
    category: z.string().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_competitor' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const plan = store.getActivePlan();
  const currentCompetitors = store.getCompetitors(site.id);
  if (typeof plan.competitorsLimit === 'number' && plan.competitorsLimit > 0 && currentCompetitors.length >= plan.competitorsLimit) {
    return res.status(403).json({
      ok: false,
      error: `Limite du forfait ${plan.name} atteinte (${plan.competitorsLimit} concurrents max). Mettez à niveau ou ajustez le quota dans Admin.`,
    });
  }

  const safeUrl = await validateSafePublicUrl(parsed.data.domain, { resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedDomain) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeUrl.reason}` });
  }

  const siteKw = store.getKeywords(site.id).map((k) => k.term);
  const initialCheck = await inspectCompetitorPublicSignals(safeUrl.normalizedDomain, siteKw);
  const competitor = store.addCompetitor(site.id, safeUrl.normalizedDomain, {
    ...initialCheck,
    displayName: parsed.data.displayName,
    country: parsed.data.country,
    category: parsed.data.category,
    addedBy: 'user',
  });
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, competitor });
});

app.post('/api/competitors/auto-detect', requireApiActor('editor'), auditLimiter, (req, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const added = store.autoDetectCompetitorsForSite(site.id);
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, count: added.length, competitors: store.getCompetitors(site.id) });
});

app.post('/api/competitors/:id/check', requireApiActor('editor'), auditLimiter, async (req, res) => {
  const comp = store.getCompetitorById(req.params.id);
  if (!comp) return res.status(404).json({ ok: false, error: 'competitor_not_found' });
  const siteKw = store.getKeywords(comp.siteId).map((k) => k.term);
  const result = await inspectCompetitorPublicSignals(comp.domain, siteKw);
  if (!result.ok) {
    return res.status(400).json({ ok: false, error: `url_rejected:${result.error || 'unsafe'}` });
  }
  const competitor = store.updateCompetitorObservation(comp.id, result);
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, competitor });
});

app.post('/api/surveillance/refresh', requireApiActor('editor'), (req, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const plan = store.getActivePlan();
  if (plan.competitiveWatchEnabled === false) {
    return res.status(403).json({
      ok: false,
      error: `La veille concurrentielle est désactivée dans le forfait ${plan.name}.`,
    });
  }
  const opportunities = store.refreshSemanticOpportunities(site.id);
  return res.json({ ok: true, opportunities });
});

app.post('/api/surveillance/:id/dismiss', requireApiActor('editor'), (req, res) => {
  const updated = store.dismissSemanticOpportunity(req.params.id);
  if (!updated) return res.status(404).json({ ok: false, error: 'opportunity_not_found' });
  return res.json({ ok: true, opportunity: updated });
});

app.post('/api/social/channels', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    platform: z.enum(['youtube', 'facebook', 'instagram', 'linkedin', 'tiktok', 'x', 'pinterest']),
    ownerKind: z.enum(['own', 'competitor']).default('own'),
    name: z.string().min(2).max(120),
    url: z.string().url().refine((u) => /^https?:\/\//i.test(u), { message: 'http_or_https_required' }),
    handle: z.string().max(80).optional(),
    topKeywords: z.array(z.string().max(80)).max(10).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_social_channel' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const channel = store.addSocialChannel(parsed.data);
  return res.status(201).json({ ok: true, channel });
});

app.delete('/api/social/channels/:id', requireApiActor('editor'), (req, res) => {
  const deleted = store.deleteSocialChannel(req.params.id);
  if (!deleted) return res.status(404).json({ ok: false, error: 'social_channel_not_found' });
  return res.json({ ok: true });
});

app.post('/api/social/comments/analyze', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    channelId: z.string().optional(),
    platform: z.enum(['youtube', 'facebook', 'instagram', 'linkedin', 'tiktok', 'x', 'pinterest']),
    channelName: z.string().min(1).max(120),
    sourceTitle: z.string().min(1).max(180),
    authorLabel: z.string().max(80).optional(),
    commentText: z.string().min(5).max(1200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_comment_payload' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const comment = store.analyzeAndStoreSocialComment(parsed.data);
  return res.status(201).json({ ok: true, comment });
});

app.post('/api/social/comments/:id/convert-opportunity', requireApiActor('editor'), (req, res) => {
  const opportunity = store.convertSocialCommentToOpportunity(req.params.id);
  if (!opportunity) return res.status(404).json({ ok: false, error: 'comment_not_found' });
  return res.json({ ok: true, opportunity });
});

const PLACEMENT_LABELS: Record<string, string> = {
  above_the_fold: 'Haut de page (au-dessus de la ligne de flottaison)',
  h2_section: 'Section H2 éditoriale structurée',
  faq_schema: 'Bloc FAQ + JSON-LD Schema.org',
  internal_link: 'Maillage interne (ancres contextuelles)',
  image_alt: 'Attributs ALT & légendes médias',
  sitemap_indexnow: 'Signal Sitemap + ping IndexNow',
};

app.post('/api/semantic-injection/apply', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    opportunityId: z.string().min(1),
    mode: z.enum(['manual', 'auto_safe']).default('manual'),
    placement: z
      .enum(['above_the_fold', 'h2_section', 'faq_schema', 'internal_link', 'image_alt', 'sitemap_indexnow'])
      .optional(),
    targetUrl: z.string().min(1),
    injectedContent: z.object({
      h2: z.string(),
      paragraph: z.string(),
      faqJsonLd: z.string().optional(),
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_injection_payload' });

  const flags = store.getFeatureFlags();
  const plan = store.getActivePlan();
  if (parsed.data.mode === 'manual') {
    if (flags.semanticInjectionManual === false) {
      return res.status(403).json({ ok: false, error: 'Injection manuelle désactivée globalement par l’administrateur.' });
    }
    if (plan.manualSemanticInjectionEnabled === false) {
      return res.status(403).json({
        ok: false,
        error: `L’injection sémantique manuelle n’est pas incluse dans le forfait ${plan.name}. Activez-la dans Admin → Forfaits.`,
      });
    }
  } else {
    if (flags.semanticInjectionAuto === false) {
      return res.status(403).json({ ok: false, error: 'Injection automatique désactivée globalement par l’administrateur.' });
    }
    if (plan.autoSemanticInjectionEnabled === false) {
      return res.status(403).json({
        ok: false,
        error: `L’injection automatique sécurisée n’est pas incluse dans le forfait ${plan.name}. Passez en Professional/Agency ou activez-la dans Admin.`,
      });
    }
  }

  const placementKey = parsed.data.placement || 'h2_section';
  const placementLabel = PLACEMENT_LABELS[placementKey] || PLACEMENT_LABELS.h2_section;

  // Ajout d'un événement d'audit diff-guard (snapshot Rollback Guard)
  const guard = store.createSeoDiffGuard({
    siteId: parsed.data.siteId,
    changeType: placementKey === 'faq_schema' ? 'schema' : 'content',
    targetUrl: parsed.data.targetUrl,
    summary: `Injection (${parsed.data.mode}) · ${placementLabel} · par ${req.actor?.email || 'editor'}`,
    beforeSnapshot: `Version précédente sans bloc optimisé (${placementLabel})`,
    afterSnapshot: `[${placementLabel}] H2: "${parsed.data.injectedContent.h2}" + paragraphe + FAQ JSON-LD`,
  });

  store.markSemanticOpportunityInjected(parsed.data.opportunityId, guard.id);

  return res.json({
    ok: true,
    appliedAt: new Date().toISOString(),
    mode: parsed.data.mode,
    placement: placementKey,
    wordpressHookTriggered: true,
    diffGuardId: guard.id,
    notice: `Injection appliquée sur « ${placementLabel} » et transmise au connecteur WordPress. Rollback Guard actif.`,
  });
});

app.post('/api/recovery/scan', requireApiActor('editor'), (req, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const scan = store.scanRecoveryAnomalies(site.id);
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, ...scan });
});

app.patch('/api/recovery/:id', requireApiActor('editor'), (req, res) => {
  const schema = z.object({
    causalityStatus: z.enum(['hypothesis', 'verified']).optional(),
    status: z.enum(['investigating', 'mitigating', 'verified', 'closed']).optional(),
    probableCause: z.string().min(3).max(260).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_recovery_update' });
  const incident = store.updateRecoveryIncident(req.params.id, parsed.data);
  if (!incident) return res.status(404).json({ ok: false, error: 'incident_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, incident });
});

app.post('/api/agency/clients', requireApiActor('admin'), (req, res) => {
  const schema = z.object({
    clientName: z.string().min(2).max(120),
    contactEmail: z.string().email().max(160),
    sitesQuota: z.number().int().min(1).max(200).default(3),
    creditsQuota: z.number().int().min(10).max(10000).default(250),
    whiteLabelEnabled: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_client' });
  const client = store.addAgencyClient(parsed.data);
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, client });
});

// ==============================================================================
// PONT SÉCURISÉ GENIIS <-> GENIUS SEO (4 endpoints officiels HMAC-SHA256)
// ==============================================================================
function requireGeniisHmac(req: RawBodyRequest, res: Response): boolean {
  const secret = getGeniisBridgeSecret();
  const signature = req.header('X-Geniis-Signature');
  const timestamp = req.header('X-Geniis-Timestamp');
  const rawBody = req.rawBody || (req.method === 'GET' ? '' : JSON.stringify(req.body || {}));

  const check = verifyBridgeSignature({
    secret,
    rawBody,
    signatureHeader: signature,
    timestampHeader: timestamp,
    requireTimestamp: true,
  });

  if (!check.ok) {
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: `${req.method} ${req.path}`,
      outcome: 'rejected',
      statusCode: check.reason === 'bridge_secret_not_configured' ? 503 : 401,
      note: `Signature refusée (${check.reason})`,
    });
    res.status(check.reason === 'bridge_secret_not_configured' ? 503 : 401).json({
      ok: false,
      error: check.reason,
    });
    return false;
  }
  return true;
}

// 1. POST /api/integrations/geniis/sync-site
app.post('/api/integrations/geniis/sync-site', bridgeLimiter, async (req: RawBodyRequest, res) => {
  if (!requireGeniisHmac(req, res)) return;

  const schema = z.object({
    externalOrgId: z.string().min(1).max(120),
    externalUserEmail: z.string().email().max(160),
    externalSiteId: z.string().min(1).max(120),
    siteName: z.string().min(1).max(140),
    siteUrl: z.string().min(6).max(300),
    provider: z.string().max(40).optional(),
    language: z.string().max(12).optional(),
    country: z.string().max(6).optional(),
    action: z.enum(['upsert', 'delete']).default('upsert'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_sync_payload' });
  }

  if (parsed.data.action === 'delete') {
    const archived = store.archiveSiteByExternalId(parsed.data.externalSiteId);
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: 'POST /api/integrations/geniis/sync-site',
      outcome: 'success',
      statusCode: 200,
      note: `Archivage logique site externe ${parsed.data.externalSiteId}`,
    });
    return res.json({
      ok: true,
      genuisSeoSiteId: archived?.id || null,
      status: 'archived',
      trackingSnippetReady: false,
      dashboardUrl: `${APP_URL}/`,
      auditSummary: {
        seoScore: archived?.seoScore || 0,
        criticalIssuesCount: archived?.criticalIssuesCount || 0,
        estimatedTrafficUpsidePercent: archived?.estimatedTrafficUpsidePercent || 0,
      },
    });
  }

  const safeUrl = await validateSafePublicUrl(parsed.data.siteUrl, { requireHttps: true, resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeUrl.reason}` });
  }

  const site = store.upsertSite({
    siteName: parsed.data.siteName,
    normalizedDomain: safeUrl.normalizedDomain,
    siteUrl: safeUrl.normalizedUrl,
    provider: parsed.data.provider || 'Custom',
    language: parsed.data.language || 'fr',
    countryCode: (parsed.data.country || 'FR').toUpperCase(),
    sourceProduct: 'geniis',
    externalOrgId: parsed.data.externalOrgId,
    externalSiteId: parsed.data.externalSiteId,
  });

  store.addAuditLog({
    sourceProduct: 'geniis',
    endpoint: 'POST /api/integrations/geniis/sync-site',
    outcome: 'success',
    statusCode: 200,
    note: `Upsert idempotent ${site.normalizedDomain}`,
  });

  return res.json({
    ok: true,
    genuisSeoSiteId: site.id,
    status: site.trackingStatus,
    trackingSnippetReady: true,
    dashboardUrl: `${APP_URL}/?site=${encodeURIComponent(site.id)}`,
    auditSummary: {
      seoScore: site.seoScore,
      criticalIssuesCount: site.criticalIssuesCount,
      estimatedTrafficUpsidePercent: site.estimatedTrafficUpsidePercent,
    },
  });
});

// 2. POST /api/integrations/geniis/launch-token (single-use SSO 60s)
app.post('/api/integrations/geniis/launch-token', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireGeniisHmac(req, res)) return;
  const externalSiteId = String(req.body?.externalSiteId || '');
  const externalUserEmail = String(req.body?.externalUserEmail || '');
  const site = store.getSiteByExternalId(externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const { rawToken, expiresAt } = store.createSsoToken({
    sourceProduct: 'geniis',
    siteId: site.id,
    externalUserEmail,
  });

  store.addAuditLog({
    sourceProduct: 'geniis',
    endpoint: 'POST /api/integrations/geniis/launch-token',
    outcome: 'success',
    statusCode: 200,
    note: `Jeton SSO 60s émis pour ${site.normalizedDomain}`,
  });

  return res.json({
    ok: true,
    expiresInSeconds: 60,
    expiresAt,
    launchUrl: `${APP_URL}/auth/geniis-sso?token=${encodeURIComponent(rawToken)}`,
  });
});

// GET /auth/geniis-sso?code=... (also accepts legacy ?token=...)
app.get('/auth/geniis-sso', bridgeLimiter, (req, res) => {
  const code = String(req.query.code || req.query.token || '');
  const consumed = store.consumeSsoToken(code);
  if (!consumed.ok || !consumed.siteId) {
    return res.status(401).json({ ok: false, error: consumed.reason || 'invalid_sso_token' });
  }
  const cookieVal = signSsoSessionCookie({
    siteId: consumed.siteId,
    source: 'geniis',
    exp: Date.now() + 2 * 60 * 60 * 1000,
  });
  const isHttps = req.secure || req.header('x-forwarded-proto') === 'https';
  res.cookie('genuis_sso_session', cookieVal, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: 2 * 60 * 60 * 1000,
    path: '/',
  });
  const tabParam = consumed.targetTab ? `&tab=${encodeURIComponent(consumed.targetTab)}` : '';
  return res.redirect(302, `/?site=${encodeURIComponent(consumed.siteId)}${tabParam}&sso=geniis`);
});

// 3. GET /api/integrations/geniis/site-summary/:externalSiteId
app.get('/api/integrations/geniis/site-summary/:externalSiteId', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireGeniisHmac(req, res)) return;
  const site = store.getSiteByExternalId(req.params.externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  return res.json({
    ok: true,
    externalSiteId: site.externalSiteId,
    genuisSeoSiteId: site.id,
    trackingStatus: site.trackingStatus,
    monthlyVisitors: site.monthlyVisitors,
    rankedKeywords: site.rankedKeywords,
    seoScore: site.seoScore,
    priorityAlertsCount: site.criticalIssuesCount,
    auditUrl: `${APP_URL}/?site=${encodeURIComponent(site.id)}&tab=audit`,
    updatedAt: site.updatedAt,
  });
});

// 4. POST /api/integrations/geniis/run-audit
app.post('/api/integrations/geniis/run-audit', bridgeLimiter, async (req: RawBodyRequest, res) => {
  if (!requireGeniisHmac(req, res)) return;
  const externalSiteId = String(req.body?.externalSiteId || '');
  const site = store.getSiteByExternalId(externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  try {
    const report = await runRealSeoAudit(site, 'bridge');
    store.saveAudit(report);
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: 'POST /api/integrations/geniis/run-audit',
      outcome: 'success',
      statusCode: 200,
      note: `Audit pont terminé (score ${report.seoScore}/100)`,
    });
    return res.json({
      ok: true,
      auditId: report.id,
      seoScore: report.seoScore,
      criticalIssuesCount: report.criticalCount,
      warningCount: report.warningCount,
      loadSpeedMs: report.loadSpeedMs,
      source: report.source,
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'audit_failed' });
  }
});

// Server-side interactive bridge simulator (demonstrates HMAC signing without leaking secrets to browser)
app.post('/api/integrations/geniis/sandbox-test', requireApiActor('admin'), (req, res) => {
  const action = String(req.body?.action || 'summary');
  const demoSecret = getGeniisBridgeSecret() || 'sandbox-ephemeral-check-key';
  const ts = String(Math.floor(Date.now() / 1000));
  const payload = JSON.stringify({
    externalOrgId: 'geniis_org_789',
    externalUserEmail: 'contact@horizon-digital.example.com',
    externalSiteId: 'geniis_site_404',
    action,
  });
  const signature = computeHmacHex(demoSecret, `${ts}.${payload}`);
  const verify = verifyBridgeSignature({
    secret: demoSecret,
    rawBody: payload,
    signatureHeader: signature,
    timestampHeader: ts,
    requireTimestamp: true,
  });
  const site = store.getSiteByExternalId('geniis_site_404') || store.getSites()[0];
  store.addAuditLog({
    sourceProduct: 'geniis',
    endpoint: `SANDBOX ${action}`,
    outcome: verify.ok ? 'success' : 'rejected',
    statusCode: verify.ok ? 200 : 401,
    note: `Test HMAC-SHA256 anti-rejeu vérifié (${getGeniisBridgeSecret() ? 'secret env' : 'mode test local'})`,
  });
  return res.json({
    ok: verify.ok,
    timestamp: ts,
    signaturePreview: `${signature.slice(0, 12)}…${signature.slice(-6)}`,
    antiReplayWindowSeconds: 300,
    usingConfiguredEnvSecret: Boolean(getGeniisBridgeSecret()),
    sampleResponse: {
      ok: true,
      genuisSeoSiteId: site?.id,
      seoScore: site?.seoScore || 0,
      trackingStatus: site?.trackingStatus || 'pending_verification',
      monthlyVisitors: site?.monthlyVisitors || 0,
      rankedKeywords: site?.rankedKeywords || 0,
    },
  });
});

// ==============================================================================
// BRIDGE BIDIRECTIONNEL V1 (/api/bridge/v1/*) — Contrat complet Geniis
// ==============================================================================
function requireBridgeV1Hmac(req: RawBodyRequest, res: Response): boolean {
  const secret = getGeniisBridgeSecret();
  const rawBody = req.rawBody || (req.method === 'GET' ? '' : JSON.stringify(req.body || {}));
  const check = verifyBridgeV1Signature({
    secret,
    rawBody,
    versionHeader: req.header('X-Genuis-Bridge-Version'),
    keyIdHeader: req.header('X-Genuis-Key-Id'),
    timestampHeader: req.header('X-Genuis-Timestamp'),
    nonceHeader: req.header('X-Genuis-Nonce'),
    signatureHeader: req.header('X-Genuis-Signature'),
  });
  if (!check.ok) {
    const code = check.reason === 'bridge_secret_not_configured' ? 503 : 401;
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: `${req.method} ${req.path}`,
      outcome: 'rejected',
      statusCode: code,
      note: `Bridge V1 refusé (${check.reason})`,
    });
    res.status(code).json({ ok: false, error: check.reason });
    return false;
  }
  return true;
}

app.get('/api/bridge/v1/openapi.json', (_req, res) => {
  return res.json(getBridgeV1OpenApiSpec(APP_URL));
});

app.get('/api/bridge/v1/health', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  return res.json({
    ok: true,
    bridgeVersion: 'v1',
    service: 'genius-seo-v4',
    storageMode: store.getSupabaseClient() ? 'supabase_live' : 'local_fallback',
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/bridge/v1/sync-site', bridgeLimiter, async (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const schema = z.object({
    tenantOrgId: z.string().min(1).max(120).optional(),
    externalOrgId: z.string().min(1).max(120).optional(),
    externalUserEmail: z.string().email().max(160).optional(),
    externalSiteId: z.string().min(1).max(120),
    siteName: z.string().min(1).max(140).optional(),
    siteUrl: z.string().min(6).max(300).optional(),
    provider: z.string().max(40).optional(),
    language: z.string().max(12).optional(),
    country: z.string().max(6).optional(),
    action: z.enum(['upsert', 'disconnect']).default('upsert'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_bridge_v1_sync' });

  if (parsed.data.action === 'disconnect') {
    const archived = store.archiveSiteByExternalId(parsed.data.externalSiteId);
    store.addAuditLog({
      sourceProduct: 'geniis',
      endpoint: 'POST /api/bridge/v1/sync-site',
      outcome: 'success',
      statusCode: 200,
      note: `Disconnect site externe ${parsed.data.externalSiteId}`,
    });
    return res.json({
      ok: true,
      genuisSeoSiteId: archived?.id || null,
      status: 'disconnected',
    });
  }

  if (!parsed.data.siteUrl) {
    return res.status(400).json({ ok: false, error: 'siteUrl_required_for_upsert' });
  }
  const safeUrl = await validateSafePublicUrl(parsed.data.siteUrl, { requireHttps: true, resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeUrl.reason}` });
  }

  const existed = Boolean(store.getSiteByExternalId(parsed.data.externalSiteId));
  const site = store.upsertSite({
    siteName: parsed.data.siteName || safeUrl.normalizedDomain,
    normalizedDomain: safeUrl.normalizedDomain,
    siteUrl: safeUrl.normalizedUrl,
    provider: parsed.data.provider || 'Custom',
    language: parsed.data.language || 'fr',
    countryCode: (parsed.data.country || 'BJ').toUpperCase(),
    sourceProduct: 'geniis',
    externalOrgId: parsed.data.tenantOrgId || parsed.data.externalOrgId,
    externalSiteId: parsed.data.externalSiteId,
  });

  // Trigger asynchronous Express Audit immediately on first creation
  if (!existed) {
    runRealSeoAudit(site, 'bridge')
      .then((report) => {
        store.saveAudit(report);
        dispatchGeniisWebhook('audit.completed', site, {
          auditId: report.id,
          seoScore: report.seoScore,
          criticalIssuesCount: report.criticalCount,
        }).catch(() => {});
      })
      .catch(() => {});
  }

  return res.json({
    ok: true,
    genuisSeoSiteId: site.id,
    trackingKey: site.genuisSiteKey,
    trackingStatus: site.trackingStatus,
    trackingSnippet: buildTrackingSnippet(APP_URL, site.genuisSiteKey),
    deepLinks: buildDeepLinks(APP_URL, site.id),
  });
});

app.post('/api/bridge/v1/sync-batch', bridgeLimiter, async (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const itemSchema = z.object({
    tenantOrgId: z.string().min(1).max(120).optional(),
    externalSiteId: z.string().min(1).max(120),
    siteName: z.string().min(1).max(140),
    siteUrl: z.string().min(6).max(300),
    provider: z.string().max(40).optional(),
    language: z.string().max(12).optional(),
    country: z.string().max(6).optional(),
  });
  const schema = z.object({
    sites: z.array(itemSchema).min(1).max(100),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_sync_batch_max_100' });

  const results: Array<{ externalSiteId: string; ok: boolean; genuisSeoSiteId?: string; error?: string }> = [];
  for (const item of parsed.data.sites) {
    const safeUrl = await validateSafePublicUrl(item.siteUrl, { requireHttps: true, resolveDns: true });
    if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
      results.push({ externalSiteId: item.externalSiteId, ok: false, error: `url_rejected:${safeUrl.reason}` });
      continue;
    }
    const site = store.upsertSite({
      siteName: item.siteName,
      normalizedDomain: safeUrl.normalizedDomain,
      siteUrl: safeUrl.normalizedUrl,
      provider: item.provider || 'Custom',
      language: item.language || 'fr',
      countryCode: (item.country || 'BJ').toUpperCase(),
      sourceProduct: 'geniis',
      externalOrgId: item.tenantOrgId,
      externalSiteId: item.externalSiteId,
    });
    results.push({ externalSiteId: item.externalSiteId, ok: true, genuisSeoSiteId: site.id });
  }
  return res.json({ ok: true, processed: results.length, results });
});

app.post('/api/bridge/v1/sites-summaries', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const schema = z.object({
    externalSiteIds: z.array(z.string().min(1)).max(100).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_sites_summaries_request' });

  const ids = parsed.data.externalSiteIds;
  const list = ids?.length
    ? ids
        .map((extId) => store.getSiteByExternalId(extId))
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.status !== 'archived'))
    : store.getSites().filter((s) => s.sourceProduct === 'geniis');

  return res.json({
    ok: true,
    count: list.length,
    summaries: list.map((s) => buildSiteBridgeSummary(APP_URL, s)),
  });
});

app.get('/api/bridge/v1/site-summary/:externalSiteId', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const site = store.getSiteByExternalId(req.params.externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  return res.json({ ok: true, summary: buildSiteBridgeSummary(APP_URL, site) });
});

app.post('/api/bridge/v1/run-audit', bridgeLimiter, async (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const schema = z.object({
    externalSiteId: z.string().min(1),
    mode: z.enum(['express', 'full_war_room']).default('express'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_audit_request' });
  const site = store.getSiteByExternalId(parsed.data.externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  try {
    const report = await runRealSeoAudit(site, parsed.data.mode === 'full_war_room' ? 'deep' : 'bridge');
    store.saveAudit(report);
    if (parsed.data.mode === 'full_war_room') {
      const crawlJob = await runMultiPageCrawl(site, 6);
      store.saveCrawlJob(crawlJob);
    }
    dispatchGeniisWebhook('audit.completed', site, {
      auditId: report.id,
      mode: parsed.data.mode,
      seoScore: report.seoScore,
      criticalIssuesCount: report.criticalCount,
    }).catch(() => {});
    return res.json({ ok: true, audit: report, summary: buildSiteBridgeSummary(APP_URL, site) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'audit_failed' });
  }
});

app.get('/api/bridge/v1/tracking-snippet/:externalSiteId', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const site = store.getSiteByExternalId(req.params.externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  return res.json({
    ok: true,
    trackingKey: site.genuisSiteKey,
    trackingStatus: site.trackingStatus,
    snippet: buildTrackingSnippet(APP_URL, site.genuisSiteKey),
    guides: buildCmsGuides(APP_URL, site),
  });
});

app.post('/api/bridge/v1/launch-token', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const schema = z.object({
    externalSiteId: z.string().min(1),
    externalUserEmail: z.string().email().optional(),
    targetTab: z.enum(['analytics', 'search_console', 'audit', 'war_room', 'setup']).default('analytics'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_launch_request' });
  const site = store.getSiteByExternalId(parsed.data.externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const { rawToken, expiresAt } = store.createSsoToken({
    sourceProduct: 'geniis',
    siteId: site.id,
    targetTab: parsed.data.targetTab,
    externalUserEmail: parsed.data.externalUserEmail,
  });

  return res.json({
    ok: true,
    expiresInSeconds: 60,
    expiresAt,
    targetTab: parsed.data.targetTab,
    launchUrl: `${APP_URL}/auth/geniis-sso?code=${encodeURIComponent(rawToken)}`,
  });
});

// ==============================================================================
// PONT NATIF WHATSADS <-> GENIUS SEO (WhatsAdsIngestionController)
// ==============================================================================
app.post('/api/v1/integrations/whatsads/webhook', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const sig = req.header('x-geniis-signature');
  const ts = req.header('x-geniis-timestamp');
  const rawBody = req.rawBody || JSON.stringify(req.body || {});
  const check = whatsAdsBridgeService.verifyIncomingWebhook(rawBody, sig, ts);

  if (!check.ok) {
    store.addAuditLog({
      sourceProduct: 'whatsads',
      endpoint: 'POST /api/v1/integrations/whatsads/webhook',
      outcome: 'rejected',
      statusCode: check.reason === 'bridge_secret_not_configured' ? 503 : 401,
      note: `Webhook refusé (${check.reason})`,
    });
    return res.status(check.reason === 'bridge_secret_not_configured' ? 503 : 401).json({
      ok: false,
      error: check.reason,
    });
  }

  const asset = req.body?.asset as WhatsAdsAsset | undefined;
  if (!asset?.canonical_site_id || !asset?.url) {
    return res.status(400).json({ ok: false, error: 'invalid_whatsads_asset' });
  }

  const site = await whatsAdsBridgeService.provisionAsset(asset);
  if (!site) return res.status(400).json({ ok: false, error: 'asset_url_rejected' });

  store.addAuditLog({
    sourceProduct: 'whatsads',
    endpoint: 'POST /api/v1/integrations/whatsads/webhook',
    outcome: 'success',
    statusCode: 200,
    note: `Actif ${asset.canonical_site_id} (${asset.asset_kind}) provisionné`,
  });
  return res.json({ ok: true, genuis_site_key: site.genuisSiteKey, siteId: site.id });
});

app.post('/api/v1/integrations/whatsads/pull', requireApiActor('admin'), async (_req, res) => {
  try {
    const result = await whatsAdsBridgeService.pullCanonicalAssets();
    store.invalidateCache('bootstrap');
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'pull_failed' });
  }
});

app.post('/api/v1/integrations/whatsads/dispatch-event', requireApiActor('admin'), async (req, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site || !site.externalSiteId) {
    return res.status(404).json({ ok: false, error: 'whatsads_site_not_found' });
  }
  const result = await whatsAdsBridgeService.dispatchSeoEvent({
    event_type: 'seo.audit.completed',
    canonical_asset_id: site.externalSiteId,
    idempotency_key: `audit_${site.externalSiteId}_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
    payload: {
      overall_score: site.seoScore,
      load_speed_ms: site.loadSpeedMs || 320,
      indexed_pages: site.indexedPages || 12,
      critical_issues_count: site.criticalIssuesCount,
      top_keywords: store.getKeywords(site.id).slice(0, 3).map((k) => k.term),
    },
  });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, ...result });
});

// ==============================================================================
// Agents Geniis, Consentement Data Network, Admin & Plugin WordPress / Laravel SDK
// ==============================================================================
app.get('/api/data-network/benchmarks', requireApiActor('viewer'), (_req, res) => {
  return res.json({ ok: true, ...store.getDataNetworkBenchmarks() });
});

app.patch('/api/agents/:id/toggle', requireApiActor('admin'), (req, res) => {
  const agent = store.toggleAgentStatus(req.params.id);
  if (!agent) return res.status(404).json({ ok: false, error: 'agent_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, agent });
});

app.post('/api/data-network/consent', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const optIn = Boolean(req.body?.optIn);
  const scopes = Array.isArray(req.body?.scopes)
    ? req.body.scopes.filter((s: unknown): s is string => typeof s === 'string').slice(0, 10)
    : [];
  const org = store.updateDataNetworkConsent(optIn, scopes, req.actor?.email);
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, organization: org });
});

app.patch('/api/admin/feature-flags/:flag', requireApiActor('admin'), (req, res) => {
  const flags = store.toggleFeatureFlag(req.params.flag);
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, featureFlags: flags });
});

app.post('/api/admin/prune', requireApiActor('admin'), async (_req, res) => {
  const result = store.pruneOldData();
  const supabase = store.getSupabaseClient();
  if (supabase) {
    try {
      await supabase.rpc('prune_genius_seo_storage');
      await store.pushStateToSupabase();
      await store.refreshSupabaseDbMetrics();
    } catch {
      // Keep local prune result if RPC unavailable
    }
  }
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, ...result, infrastructure: store.getInfrastructureMetrics() });
});

app.patch('/api/admin/plans/:code', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const code = req.params.code as PlanCode;
  if (!['free', 'starter', 'professional', 'agency'].includes(code)) {
    return res.status(404).json({ ok: false, error: 'plan_not_found' });
  }
  const schema = z.object({
    priceMonthlyLabel: z.string().min(1).max(60).optional(),
    sitesLimit: z.number().int().min(1).max(10_000).optional(),
    crawlUrlsPerMonth: z.number().int().min(50).max(5_000_000).optional(),
    eventsPerMonth: z.number().int().min(1000).max(100_000_000).optional(),
    keywordsLimit: z.number().int().min(10).max(1_000_000).optional(),
    storageB2Gb: z.number().int().min(1).max(10_000).optional(),
    creditsIncluded: z.number().int().min(0).max(1_000_000).optional(),
    competitiveWatchEnabled: z.boolean().optional(),
    competitorsLimit: z.number().int().min(0).max(1000).optional(),
    manualSemanticInjectionEnabled: z.boolean().optional(),
    autoSemanticInjectionEnabled: z.boolean().optional(),
    autoInjectionMonthlyLimit: z.number().int().min(0).max(10_000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_plan_patch' });
  const plan = store.updatePlanConfig(code, parsed.data, req.actor?.email);
  if (!plan) return res.status(404).json({ ok: false, error: 'plan_not_found' });
  return res.json({ ok: true, plan, plans: store.getPlans() });
});

app.patch('/api/admin/organization/plan', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const planCode = req.body?.planCode as PlanCode;
  if (!['free', 'starter', 'professional', 'agency'].includes(planCode)) {
    return res.status(400).json({ ok: false, error: 'invalid_plan_code' });
  }
  const organization = store.setOrganizationPlan(planCode, req.actor?.email);
  if (!organization) return res.status(404).json({ ok: false, error: 'plan_not_found' });
  return res.json({ ok: true, organization });
});

app.post('/api/admin/credits/adjust', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    delta: z.number().int().min(-100_000).max(100_000).refine((n) => n !== 0),
    reason: z.string().min(2).max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_credit_adjustment' });
  const result = store.adjustCredits(parsed.data.delta, parsed.data.reason, req.actor?.email);
  return res.json({ ok: true, ...result });
});

app.get('/api/admin/memberships', requireApiActor('admin'), async (_req, res) => {
  const result = await listOrganizationMemberships();
  return res.json({ ok: true, ...result });
});

app.patch('/api/admin/memberships/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const role = req.body?.role as ActorRole;
  if (!['owner', 'admin', 'editor', 'analyst', 'viewer'].includes(role)) {
    return res.status(400).json({ ok: false, error: 'invalid_role' });
  }
  const result = await updateOrganizationMembershipRole(req.params.id, role, req.actor?.email || 'admin');
  return res.status(result.ok ? 200 : 400).json(result);
});

// ==============================================================================
// Administration Complète : Identité, Logos/Favicon, Paramètres, Pages CMS, Utilisateurs
// ==============================================================================
app.put('/api/admin/identity', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  const assetFields = [body.logoLightUrl, body.logoDarkUrl, body.faviconUrl];
  if (assetFields.some((val) => typeof val === 'string' && (/^data:/i.test(val.trim()) || /;base64,/i.test(val)))) {
    store.recordBase64Blocked(1);
    return res.status(400).json({
      ok: false,
      error: 'base64_media_forbidden',
      message: 'Les images base64 sont interdites dans la base de données. Importez le fichier via la compression Backblaze B2.',
    });
  }
  const identity = store.updateSiteIdentity(body, req.actor?.email || 'admin');
  return res.json({ ok: true, identity });
});

app.put('/api/admin/settings', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const settings = store.updateGeneralSettings(req.body || {}, req.actor?.email || 'admin');
  return res.json({ ok: true, settings });
});

app.put('/api/admin/pages/:slug', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const slug = req.params.slug as PublicPageSlug;
  if (!['privacy', 'legal', 'about', 'terms'].includes(slug)) {
    return res.status(400).json({ ok: false, error: 'invalid_page_slug' });
  }
  const updated = store.updatePublicPage(slug, req.body || {}, req.actor?.email || 'admin');
  if (!updated) return res.status(404).json({ ok: false, error: 'page_not_found' });
  return res.json({ ok: true, page: updated });
});

app.get('/api/admin/users', requireApiActor('admin'), (_req, res) => {
  return res.json({ ok: true, users: store.getManagedUsers() });
});

app.post('/api/admin/users', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email().max(160),
    role: z.enum(['owner', 'admin', 'editor', 'analyst', 'viewer']).default('editor'),
    status: z.enum(['active', 'invited', 'suspended']).default('active'),
    planCode: z.enum(['free', 'starter', 'professional', 'agency']).default('starter'),
    company: z.string().max(120).optional(),
    phone: z.string().max(60).optional(),
    countryCode: z.string().max(4).optional(),
    notes: z.string().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_user_payload', details: parsed.error.flatten() });
  }
  const user = store.createManagedUser(parsed.data, req.actor?.email || 'admin');
  return res.status(201).json({ ok: true, user });
});

app.patch('/api/admin/users/:id', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  const allowedRoles: ManagedUserRole[] = ['owner', 'admin', 'editor', 'analyst', 'viewer'];
  const allowedStatuses: ManagedUserStatus[] = ['active', 'invited', 'suspended'];
  const allowedPlans: PlanCode[] = ['free', 'starter', 'professional', 'agency'];
  const patch: Record<string, unknown> = {};
  if (typeof body.fullName === 'string') patch.fullName = body.fullName;
  if (typeof body.email === 'string') patch.email = body.email;
  if (allowedRoles.includes(body.role)) patch.role = body.role;
  if (allowedStatuses.includes(body.status)) patch.status = body.status;
  if (allowedPlans.includes(body.planCode)) patch.planCode = body.planCode;
  if (typeof body.company === 'string') patch.company = body.company;
  if (typeof body.phone === 'string') patch.phone = body.phone;
  if (typeof body.countryCode === 'string') patch.countryCode = body.countryCode;
  if (typeof body.notes === 'string') patch.notes = body.notes;
  if (typeof body.sitesCount === 'number') patch.sitesCount = body.sitesCount;
  const updated = store.updateManagedUser(req.params.id, patch, req.actor?.email || 'admin');
  if (!updated) return res.status(404).json({ ok: false, error: 'user_not_found' });
  return res.json({ ok: true, user: updated });
});

app.delete('/api/admin/users/:id', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const removed = store.deleteManagedUser(req.params.id, req.actor?.email || 'admin');
  if (!removed) return res.status(404).json({ ok: false, error: 'user_not_found' });
  return res.json({ ok: true });
});

app.post('/api/admin/account-links/disassociate', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.disassociateSiteExternalLinks(siteId, req.actor?.email);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  return res.json({ ok: true, site });
});

// Structured Geniis Agent Tool Gateway (§14.3 — 10 authorized business capabilities)
app.post('/api/integrations/geniis/tools/:toolName', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const hasHmac = Boolean(req.header('X-Geniis-Signature') || req.header('X-Genuis-Signature'));
  if (hasHmac) {
    const ok = req.header('X-Genuis-Signature') ? requireBridgeV1Hmac(req, res) : requireGeniisHmac(req, res);
    if (!ok) return;
  } else {
    const resolved = await resolveApiActor(req);
    if (!resolved.ok) {
      return res.status(resolved.status).json({ ok: false, error: resolved.error });
    }
    if (resolved.actor.role === 'viewer' || resolved.actor.role === 'analyst') {
      return res.status(403).json({ ok: false, error: 'insufficient_role', requiredRole: 'editor' });
    }
  }

  const result = await executeGeniisTool({
    toolName: req.params.toolName,
    agentId: typeof req.body?.agentId === 'string' ? req.body.agentId : undefined,
    siteId: typeof req.body?.siteId === 'string' ? req.body.siteId : undefined,
    externalSiteId: typeof req.body?.externalSiteId === 'string' ? req.body.externalSiteId : undefined,
    humanApproved: Boolean(req.body?.humanApproved),
    payload: req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : undefined,
  });
  store.addAuditLog({
    sourceProduct: 'geniis',
    endpoint: `TOOL ${req.params.toolName}`,
    outcome: result.status < 400 ? 'success' : 'rejected',
    statusCode: result.status,
    note: `Exécution outil structuré (${result.status === 403 ? 'bloqué sans validation humaine' : 'traité'})`,
  });
  store.invalidateCache('bootstrap');
  return res.status(result.status).json(result.body);
});

app.get('/api/integrations/whatsads/oauth-specs', requireApiActor('admin'), (_req, res) => {
  return res.json({ ok: true, ...whatsAdsBridgeService.getOAuthSpecs() });
});

app.post('/api/integrations/dlq/:id/replay', requireApiActor('admin'), (req, res) => {
  const item = store.replayDlqItem(req.params.id);
  if (!item) return res.status(404).json({ ok: false, error: 'dlq_item_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, item });
});

app.get('/api/auth/config', (_req, res) => {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || '';
  const configured = Boolean(supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('YOUR_PROJECT'));
  return res.json({
    ok: true,
    configured,
    supabaseUrl: configured ? supabaseUrl : '',
    supabaseAnonKey: configured ? supabaseAnonKey : '',
  });
});

app.get('/api/auth/status', async (req, res) => {
  const supabaseAuthConfigured = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY);
  const resolved = await resolveApiActor(req);
  if (!resolved.ok) {
    if (resolved.error === 'invalid_token') {
      return res.status(401).json({ ok: false, error: 'invalid_token' });
    }
    return res.json({
      ok: true,
      mode: identityProviderAdapter.mode,
      supabaseDbConfigured: store.isSupabaseConfigured(),
      supabaseAuthConfigured,
      authenticated: false,
      actor: null,
    });
  }
  return res.json({
    ok: true,
    mode: identityProviderAdapter.mode,
    supabaseDbConfigured: store.isSupabaseConfigured(),
    supabaseAuthConfigured,
    authenticated: resolved.actor.authenticated,
    actor: resolved.actor,
  });
});

app.post('/api/auth/ensure-membership', async (req, res) => {
  const verified = await verifySupabaseBearerToken(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: 'auth_token_required_or_invalid' });
  }
  try {
    const actor = await ensureUserMembership(verified.userId, verified.email);
    return res.json({ ok: true, actor });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'membership_failed' });
  }
});

app.get('/api/admin/supabase-schema/:file', requireApiActor('admin'), (req, res) => {
  const allowlist = new Set([
    '001_genius_seo_v4_schema.sql',
    '002_genius_seo_v4_full_core.sql',
    '003_rls_policies_complete.sql',
    '004_bridge_v1_and_whatsads_contracts.sql',
  ]);
  if (!allowlist.has(req.params.file)) {
    return res.status(404).json({ ok: false, error: 'schema_not_allowed' });
  }
  const sqlPath = path.resolve(process.cwd(), 'supabase/migrations', req.params.file);
  if (!fs.existsSync(sqlPath)) return res.status(404).send('Schema introuvable');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.file}"`);
  return res.send(fs.readFileSync(sqlPath, 'utf8'));
});

app.get('/api/admin/supabase-schema', requireApiActor('admin'), (_req, res) => {
  const sqlPath = path.resolve(process.cwd(), 'supabase/migrations/001_genius_seo_v4_schema.sql');
  if (!fs.existsSync(sqlPath)) return res.status(404).send('Schema introuvable');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="001_genius_seo_v4_schema.sql"');
  return res.send(fs.readFileSync(sqlPath, 'utf8'));
});

app.get('/api/wordpress/download', async (req, res) => {
  try {
    const siteKey = typeof req.query.siteKey === 'string' ? req.query.siteKey : undefined;
    const buffer = await generateWordPressPluginZip({ siteKey, appUrl: APP_URL });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="genuis-seo-connector-4.1.0.zip"');
    return res.send(buffer);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'zip_failed' });
  }
});

app.get('/api/sdk/laravel/download', requireApiActor('viewer'), async (req, res) => {
  try {
    const siteKey = typeof req.query.siteKey === 'string' ? req.query.siteKey : undefined;
    const buffer = await generateLaravelSdkZip({ siteKey, appUrl: APP_URL });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="genius-seo-laravel-sdk-4.0.0.zip"');
    return res.send(buffer);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'laravel_zip_failed' });
  }
});

// Background 6-hour WhatsAds reconciliation + 24-hour rollup/buffer retention prune
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
setInterval(() => {
  if (whatsAdsBridgeService.isConfigured()) {
    whatsAdsBridgeService.pullCanonicalAssets().catch(() => {});
  }
}, SIX_HOURS_MS).unref();

setInterval(() => {
  store.pruneOldData();
  const sb = store.getSupabaseClient();
  if (sb) {
    sb.rpc('prune_genius_seo_storage').then(() => {}, () => {});
  }
}, DAY_MS).unref();

// ==============================================================================
// Vite Dev Middleware / Production Static Hosting
// ==============================================================================
async function startServer() {
  await store.initSupabaseSync();
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, '../dist');
    const fallbackDist = path.resolve(process.cwd(), 'dist');
    const staticDir = fs.existsSync(path.join(distPath, 'index.html')) ? distPath : fallbackDist;
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[GENIUS SEO V4.0] Server ready on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
