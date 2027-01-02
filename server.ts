import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import type { ExpertMissionRecord, FixItemRecord, GeniisEmbedContext, GeniisEmbedTab } from './shared/types.js';
import {
  checkB2Connectivity,
  checkB2ObjectExists,
  createPresignedB2Download,
  createPresignedB2Upload,
  deleteB2Object,
  fetchB2ObjectForDelivery,
  findB2ObjectByBasename,
  getB2Config,
  isAllowedMediaMime,
  listB2BrandingObjects,
  MAX_UPLOAD_BYTES,
  readSandboxVaultFile,
  sanitizeFilename,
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
import { runDeepImageAudit, runOfficialPageSpeedAudit } from './server/pageSpeedService.js';
import {
  isYouTubeUrl,
  runYouTubeAudit,
} from './server/auditVisualAndIntel.js';
import {
  EXTENSION_VERSION,
  generateBrowserExtensionZip,
  getBrowserExtensionInfo,
} from './server/browserExtension.js';
import {
  getCachedVisualXray,
  getVisualXrayEngineStatus,
  ingestExtensionVisualXray,
  runVisualXrayScan,
} from './server/visualXrayService.js';
import {
  buildCopilotBriefing,
  executeConfirmedCopilotAction,
  generateCopilotReply,
  generatePortalCopilotReply,
  type CopilotActorInfo,
} from './server/copilotEngine.js';
import {
  copilotIdempotencyCache,
  getCopilotCacheMetrics,
  getOwnerStateEtag,
  getSessionDeltaEtag,
  invalidateCopilotOwnerCache,
  invalidateCopilotSiteCache,
  setOwnerStateEtag,
  setSessionDeltaEtag,
  subscribeCopilotEvents,
} from './server/copilotCache.js';
import { translateTopicLine } from './server/copilotMultilingual.js';
import { isRtlLang, normalizeCopilotLang } from './shared/copilotLang.js';
import {
  emitNotificationEvent,
  subscribeNotifications,
  type NotificationStreamEvent,
} from './server/notificationHub.js';
import type {
  AppNotificationCategory,
  AppNotificationScope,
  AppNotificationTone,
  CopilotLang,
} from './shared/types.js';
import {
  analyzeIdeaIntelligence,
  generateStructuredContentBrief,
  generateStudioFixVariants,
  isStudioGenerationAvailable,
  runAnalyticsAiQuery,
  runSeoAssistantChat,
  runWordPressGeniisAction,
  translatePluginCatalog,
} from './server/geminiService.js';
import {
  buildBaselineFromAudit,
  buildFixItemForSingleIssue,
  buildInitialMilestones,
  buildUniversalDeployPack,
  calculateExpertQuote,
  calculateItemizedExpertQuote,
  detectBaselineRegressions,
  EXPERT_SCOPE_CATALOG,
  generateSeoVisualWebpBuffer,
  generateStandardFixesFromAudit,
  sanitizeExpertMissionForClient,
  STUDIO_COPY_CREDITS,
  STUDIO_VISUAL_CREDITS,
} from './server/fixEngineService.js';
import {
  computePerIssuePricing,
  enrichFixItemMetadata,
  evaluateFixLiveModeration,
} from './shared/fixModeration.js';
import { listAllGoogleGuidelines } from './server/googleGuidelines.js';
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
  buildSiteDuplicateStats,
  buildTwoVoiceVariants,
  checkLocalPageDraftDuplicates,
  checkSmartLinkDraftDuplicates,
  emptyByKind,
  extractPlainTextFromHtml,
  runCrossEntityDuplicateScan,
} from './server/duplicateShield.js';
import {
  computeHmacHex,
  consumeSoftRateLimit,
  decryptVaultPayload,
  encryptVaultPayload,
  getGeniisAllowedOrigins,
  getGeniisAppUrl,
  getGeniisBridgeKeyId,
  getGeniisBridgeSecret,
  getOrCreateRuntimeSecret,
  getWhatsAdsBridgeSecret,
  parseCookieHeader,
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
  buildAudienceSurveyScript,
  buildTrackingSnippet,
  buildUniversalTrackerScript,
  dispatchGeniisWebhook,
  getBridgeV1OpenApiSpec,
  getGeniisEmbedBridgeContract,
  isValidAllowedParentOrigin,
  requestGeniisEmbedSession,
  requestGeniisFullLaunchUrl,
} from './server/bridgeV1.js';
import {
  computeDailyFingerprintHash,
  extractCountryHeader,
  parseUserAgentAndHints,
} from './server/telemetryHelper.js';
import { getEffectivePlanPricing } from './shared/pricing.js';
import { isFeaturePromoActive } from './shared/planFeatures.js';
import {
  checkFeexPayStatus,
  findFeexPayOperator,
  getFeexPayConfig,
  getFeexPayFxRate,
  getFeexPayPublicConfig,
  initiateFeexPayPayment,
  maskPhoneNumber,
  verifyFeexPayWebhookSignature,
} from './server/feexpayService.js';
import { store } from './server/store.js';
import {
  buildSiteToolkitLinks,
  buildUniversalRobotsTxt,
  generateVisitorAssistantReply,
  getCachedRobotsTxt,
  getCachedSitemapXml,
  invalidateSiteToolkitCache,
  runSiteHealthCheck,
} from './server/siteToolkitService.js';
import {
  buildWpAutoPagesPayload,
  renderHostedBioPage,
  renderHostedContactPage,
  renderHostedLegalPage,
  renderHostedPrivacyPage,
  renderHostedStatusPage,
} from './server/sitePagesRenderer.js';
import { explorerStore } from './server/explorerStore.js';
import { registerExplorerRoutes } from './server/explorerRoutes.js';
import {
  type ActorRole,
  type AuthenticatedRequest,
  canActorAccessSite,
  clearUserSessionCookie,
  createTestAccountToken,
  ensureUserMembership,
  extractBearerToken,
  getActorAllowedSiteIds,
  getActorEffectivePermissions,
  getActorFeatureEntitlement,
  getActorPlan,
  getTestAccountsAvailability,
  listOrganizationMemberships,
  requireAgencyOrAdmin,
  requireApiActor,
  requireFeatureEntitlement,
  requireModulePermission,
  resolveApiActor,
  revokeSessionToken,
  ROLE_RANK,
  setUserSessionCookie,
  TEST_ACCOUNTS,
  type TestAccountType,
  updateOrganizationMembershipRole,
  USER_SESSION_COOKIE_NAME,
  verifySupabaseBearerToken,
  verifyTestAccountPasswordAsync,
} from './server/supabaseAuth.js';
import { normalizeCanonicalEmail, validateEmailSecurity, validatePasswordStrength } from './server/emailSecurityService.js';
import { getEmailProviderStatus, isOtpSandboxAllowed } from './server/mailerService.js';
import {
  confirmPasswordResetOtp,
  consumeProfilePasswordOtpChallenge,
  createAdminVaultUnlockToken,
  createSignedUserSessionToken,
  getAdminVaultPasscodeSource,
  hashPasswordWithSaltAsync,
  maskEmailAddress,
  requestAdminVaultOtp,
  requestPasswordResetOtp,
  requestProfilePasswordChangeOtp,
  requestSignupOtp,
  resendOtpChallenge,
  verifyAdminVaultOtp,
  verifyAdminVaultPasscode,
  verifyAdminVaultUnlockToken,
  verifyPasswordAgainstHashAsync,
  verifyProfilePasswordOtpChallenge,
  verifySignupOtp,
} from './server/otpAuthService.js';
import {
  analyzePlatformCompetitor,
  buildDynamicWebManifest,
  buildPlatformSitemapXml,
  buildPublicSeoHead,
  computePlatformWarRoomDecisions,
  detectBotFamily,
  discoverRealGoogleSuggestKeywords,
  injectSeoHeadIntoHtml,
  maskIpAddress,
  resolveSocialBrandMedia,
  runPlatformLiveAudit,
  validateRobotsTxt,
  versionBrandAssetUrl,
} from './server/platformSeoService.js';
import {
  whatsAdsBridgeService,
  WhatsAdsBridgeError,
  type WhatsAdsAsset,
} from './server/whatsadsBridge.js';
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
  SiteIdentityConfig,
  SiteRecord,
} from './shared/types.js';
import {
  getCountryByCode,
  getCurrencyByCode,
  getLanguageByCode,
  guessCountryFromTimezone,
  resolveCountryFromTimezone,
  WORLD_CURRENCIES,
} from './shared/worldData.js';

function getDefaultPlatformCountryCode(): string {
  return guessCountryFromTimezone(store.getGeneralSettings().timezone) || 'BJ';
}

function resolveValidCurrencyCode(raw?: unknown, fallbackCountryCode?: string): string {
  const clean = typeof raw === 'string' ? raw.trim().toUpperCase().slice(0, 6) : '';
  const match = WORLD_CURRENCIES.find((c) => c.code === clean);
  if (match) return match.code;
  const country = getCountryByCode(fallbackCountryCode || getDefaultPlatformCountryCode());
  return country?.currency || store.getGeneralSettings().currency || 'XOF';
}

function getActorLocalePrefs(actor?: { userId?: string; email?: string; role?: string } | null): {
  countryCode?: string;
  continent?: string;
  preferredCurrency?: string;
  preferredLanguage?: string;
} | null {
  if (!actor) return null;
  const emailLower = (actor.email || '').toLowerCase();
  const managed = store.getManagedUsers().find(
    (u) => (actor.userId && u.id === actor.userId) || (emailLower && u.email.toLowerCase() === emailLower)
  );
  const agencyCur =
    actor.role === 'agency' ? store.getAgencyProfile(actor.email)?.defaultCurrency : undefined;
  // Do not lock the browser locale unless the user or agency explicitly chose/saved a preference
  const hasExplicitLocale = Boolean(
    managed?.localeExplicit ||
    managed?.preferredCurrency ||
    managed?.preferredLanguage ||
    agencyCur
  );
  if (!hasExplicitLocale) return null;
  const countryCode = managed?.countryCode || undefined;
  const countryMeta = countryCode ? getCountryByCode(countryCode) : undefined;
  const rawCur = managed?.preferredCurrency || agencyCur || countryMeta?.currency;
  const preferredCurrency = rawCur && WORLD_CURRENCIES.some((c) => c.code === rawCur.toUpperCase())
    ? rawCur.toUpperCase()
    : undefined;
  if (!countryCode && !preferredCurrency && !managed?.preferredLanguage) return null;
  return {
    countryCode,
    continent: managed?.continent || countryMeta?.continent,
    preferredCurrency,
    preferredLanguage: managed?.preferredLanguage || undefined,
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
// Domain resolution is handled dynamically per-request via getEffectiveAppUrl(req)

function isTrustedAppHost(candidateHost: string): boolean {
  const clean = candidateHost.trim().toLowerCase().replace(/\.$/, '');
  if (!clean || clean.includes('localhost:0') || /[\s/\\@?#]/.test(clean)) return false;
  const hostname = clean.split(':')[0];
  const trustedHosts = new Set<string>(['localhost', '127.0.0.1']);
  for (const rawUrl of [
    process.env.APP_URL,
    process.env.ALLOWED_APP_HOSTS ? `https://${process.env.ALLOWED_APP_HOSTS}` : '',
    ...String(process.env.ALLOWED_APP_HOSTS || '').split(',').map((h) => (h.trim() ? `https://${h.trim()}` : '')),
  ]) {
    if (!rawUrl) continue;
    try {
      const parsed = new URL(rawUrl.trim());
      trustedHosts.add(parsed.host.toLowerCase());
      trustedHosts.add(parsed.hostname.toLowerCase());
    } catch {
      // ignore invalid entries
    }
  }
  if (trustedHosts.has(clean) || trustedHosts.has(hostname)) return true;
  if (process.env.NODE_ENV !== 'production' && (hostname.endsWith('.run.app') || hostname.endsWith('.onrender.com'))) {
    return true;
  }
  if (hostname.startsWith('ais-dev-') || hostname.startsWith('ais-pre-')) {
    return true;
  }
  return false;
}

export function getEffectiveAppUrl(req?: express.Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const hasCanonicalEnvUrl = Boolean(envUrl && !envUrl.includes('aidevstudio.com'));
  if (req) {
    const rawProto = req.headers['x-forwarded-proto'];
    const protoCandidate = (typeof rawProto === 'string' ? rawProto.split(',')[0].trim() : req.protocol || 'https').toLowerCase();
    const proto = protoCandidate === 'http' || protoCandidate === 'https' ? protoCandidate : 'https';
    const rawForwardedHost = req.headers['x-forwarded-host'];
    const hostCandidate = (
      typeof rawForwardedHost === 'string'
        ? rawForwardedHost.split(',')[0].trim()
        : req.get('host') || ''
    ).trim();
    if (hostCandidate && isTrustedAppHost(hostCandidate)) {
      return `${proto}://${hostCandidate}`.replace(/\/$/, '');
    }
  }
  if (hasCanonicalEnvUrl) {
    return envUrl;
  }
  return `http://localhost:${PORT}`;
}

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

// Async Brotli / Gzip HTTP egress compression + compact egress tracking + security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  const allowedFrameOriginsList = Array.from(
    new Set([...whatsAdsBridgeService.getAllowedOrigins(), ...getGeniisAllowedOrigins()])
  ).filter(Boolean);
  const dynamicFrameOrigins = allowedFrameOriginsList.join(' ');
  const micOrigins = allowedFrameOriginsList.length
    ? `(self ${allowedFrameOriginsList.map((o) => `"${o}"`).join(' ')})`
    : '(self)';
  res.setHeader('Permissions-Policy', `camera=(), microphone=${micOrigins}, geolocation=()`);
  const extraFrameAncestors = String(process.env.FRAME_ANCESTORS || '')
    .split(/[\s,]+/)
    .map((entry) => entry.trim())
    .filter((entry) => /^(?:'self'|'none'|https?:\/\/(\*\.)?[a-zA-Z0-9.-]+(:\d+)?)$/.test(entry));
  const reqHost = String(req.hostname || '').toLowerCase();
  const isAiStudioPreviewHost =
    process.env.NODE_ENV !== 'production' ||
    /(^|\.)run\.app$/.test(reqHost) ||
    /(^|\.)googleusercontent\.com$/.test(reqHost);
  const frameAncestorsList = Array.from(
    new Set([
      "'self'",
      ...allowedFrameOriginsList,
      ...extraFrameAncestors,
      ...(isAiStudioPreviewHost
        ? ['https://aistudio.google.com', 'https://*.google.com', 'https://*.googleusercontent.com']
        : []),
    ])
  ).filter(Boolean);
  const frameAncestors = frameAncestorsList.join(' ');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data: blob:; media-src 'self' https: data: blob:; frame-src 'self' blob:${dynamicFrameOrigins ? ' ' + dynamicFrameOrigins : ''}; connect-src 'self' https: wss:; object-src 'none'; base-uri 'self'; frame-ancestors ${frameAncestors};`
  );
  const origJson = res.json.bind(res);
  res.json = (body: unknown) => {
    try {
      const jsonStr = JSON.stringify(body);
      const rawBytes = Buffer.byteLength(jsonStr, 'utf8');
      const acceptEnc = String(req.headers['accept-encoding'] || '').toLowerCase();
      if (rawBytes > 1024 && acceptEnc.includes('br')) {
        zlib.brotliCompress(
          jsonStr,
          { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
          (err, compressed) => {
            if (res.headersSent || res.destroyed || req.aborted) return;
            if (err) {
              store.trackEgress(rawBytes, rawBytes);
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.send(jsonStr);
              return;
            }
            store.trackEgress(compressed.length, rawBytes);
            res.setHeader('Content-Encoding', 'br');
            res.setHeader('Vary', 'Accept-Encoding');
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.send(compressed);
          }
        );
        return res;
      }
      if (rawBytes > 1024 && acceptEnc.includes('gzip')) {
        zlib.gzip(jsonStr, { level: 6 }, (err, compressed) => {
          if (res.headersSent || res.destroyed || req.aborted) return;
          if (err) {
            store.trackEgress(rawBytes, rawBytes);
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.send(jsonStr);
            return;
          }
          store.trackEgress(compressed.length, rawBytes);
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.send(compressed);
        });
        return res;
      }
      store.trackEgress(rawBytes, rawBytes);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.send(jsonStr);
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
const telemetryLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 60, prefix: 'telemetry' });

// ==============================================================================
// Health Check (Render)
// ==============================================================================
let lastBrandingRecovery: {
  status: 'skipped' | 'ok' | 'none_found' | 'error';
  foundCount: number;
  recoveredFields: string[];
  error?: string;
} = { status: 'skipped', foundCount: 0, recoveredFields: [] };

app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    service: 'genuis-seo-v1',
    timestamp: new Date().toISOString(),
  });
});

// ==============================================================================
// Public SaaS Endpoints (Landing Page, Free Express Audit, Public WP ZIP info)
// ==============================================================================
app.get('/api/public/plans', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res.json({
    ok: true,
    plans: store.getPlans(),
    featureCatalog: store.getPlanFeatureCatalog(false),
    creditPacks: store.getCreditPacks().filter((p) => p.enabled),
    paidServices: store.getPaidServices().filter((s) => s.enabled),
    pricingMatrix: store.getPricingMatrix(),
  });
});

app.get('/api/public/site-config', (req, res) => {
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const seoCfg = store.getPlatformSeoConfig(effectiveAppUrl);
  const publishedFaqs = store.getPlatformFaqs().filter((f) => f.published);
  const body = {
    ok: true,
    identity: store.getSiteIdentity(),
    settings: store.getGeneralSettings(),
    pages: store.getPublicPages(),
    faqs: publishedFaqs,
    seoHead: buildPublicSeoHead(seoCfg, effectiveAppUrl),
  };
  const etag = `W/"${crypto.createHash('sha1').update(JSON.stringify(body)).digest('hex')}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return res.json(body);
});

// Dynamic platform robots.txt & sitemap.xml + real bot crawl logging
app.get('/robots.txt', (req, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seo = store.getPlatformSeoConfig(appUrl);
  const content = seo.robotsTxt || `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${appUrl}/sitemap.xml`;
  const bot = detectBotFamily(String(req.headers['user-agent'] || ''));
  if (bot) store.recordPlatformBotCrawl({ botFamily: bot, userAgent: String(req.headers['user-agent'] || ''), path: '/robots.txt', statusCode: 200 });
  const etag = `W/"${crypto.createHash('sha1').update(content).digest('hex')}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  if (req.headers['if-none-match'] === etag) return res.status(304).end();
  return res.send(content);
});

app.get('/sitemap.xml', (req, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seo = store.getPlatformSeoConfig(appUrl);
  const xml = buildPlatformSitemapXml(seo.canonicalUrl || appUrl, store.getPublicPages());
  const bot = detectBotFamily(String(req.headers['user-agent'] || ''));
  if (bot) store.recordPlatformBotCrawl({ botFamily: bot, userAgent: String(req.headers['user-agent'] || ''), path: '/sitemap.xml', statusCode: 200 });
  const etag = `W/"${crypto.createHash('sha1').update(xml).digest('hex')}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  if (req.headers['if-none-match'] === etag) return res.status(304).end();
  return res.send(xml);
});

// Dynamic PWA manifest & blind icon routes (/favicon.ico, /apple-touch-icon.png) synced with Admin Identity
app.get('/manifest.webmanifest', (req, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seoCfg = store.getPlatformSeoConfig(appUrl);
  const seoHead = buildPublicSeoHead(seoCfg, appUrl);
  const manifest = buildDynamicWebManifest(store.getSiteIdentity(), seoHead, store.getB2Assets());
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  return res.json(manifest);
});

app.get('/favicon.ico', (_req, res, next) => {
  const identity = store.getSiteIdentity();
  const rawFavicon = String(identity.faviconUrl || '').trim();
  const cleanPath = rawFavicon.toLowerCase().split('?')[0];
  if (rawFavicon && !/^data:/i.test(rawFavicon) && cleanPath !== '/icon.svg') {
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    return res.redirect(302, versionBrandAssetUrl(rawFavicon, identity.updatedAt));
  }
  return next();
});

app.get('/apple-touch-icon.png', (_req, res, next) => {
  const identity = store.getSiteIdentity();
  const rawFavicon = String(identity.faviconUrl || '').trim();
  const cleanPath = rawFavicon.toLowerCase().split('?')[0];
  const isIco = cleanPath.endsWith('.ico');
  if (rawFavicon && !/^data:/i.test(rawFavicon) && cleanPath !== '/icon.svg' && !isIco) {
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    return res.redirect(302, versionBrandAssetUrl(rawFavicon, identity.updatedAt));
  }
  return next();
});

// Real first-party telemetry for Genuis SEO itself (IP masked for GDPR, rolling 7-day cap)
app.post('/api/public/platform-telemetry', async (req, res) => {
  const schema = z.object({
    visitorKey: z.string().min(4).max(64),
    path: z.string().max(160).default('/'),
    durationSec: z.number().min(0).max(600).default(0),
    scrollPct: z.number().min(0).max(100).default(0),
    actionKind: z.string().max(24).optional(),
    actionLabel: z.string().max(100).optional(),
    referrerHost: z.string().max(100).optional(),
    deviceType: z.enum(['mobile', 'desktop', 'tablet']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false });
  const ua = String(req.headers['user-agent'] || '');
  const bot = detectBotFamily(ua);
  if (bot) {
    store.recordPlatformBotCrawl({ botFamily: bot, userAgent: ua, path: parsed.data.path, statusCode: 200 });
    return res.json({ ok: true, ignored: 'bot' });
  }
  const resolvedActor = await resolveApiActor(req);
  const rawIp = extractClientPublicIp(req);
  const headerCountry = String(req.header('cf-ipcountry') || req.header('x-country-code') || '').trim().toUpperCase().slice(0, 2);
  const deviceType: 'mobile' | 'desktop' | 'tablet' =
    parsed.data.deviceType || (/ipad|tablet/i.test(ua) ? 'tablet' : /mobile|android|iphone/i.test(ua) ? 'mobile' : 'desktop');
  const browser = /edg\//i.test(ua) ? 'Edge' : /chrome\//i.test(ua) ? 'Chrome' : /firefox\//i.test(ua) ? 'Firefox' : /safari\//i.test(ua) ? 'Safari' : 'Autre';
  const os = /windows/i.test(ua) ? 'Windows' : /mac os/i.test(ua) ? 'macOS' : /android/i.test(ua) ? 'Android' : /iphone|ipad|ios/i.test(ua) ? 'iOS' : /linux/i.test(ua) ? 'Linux' : 'Autre';
  store.recordPlatformVisitorTelemetry({
    visitorKey: parsed.data.visitorKey,
    ipMasked: maskIpAddress(rawIp),
    countryCode: /^[A-Z]{2}$/.test(headerCountry) ? headerCountry : '—',
    deviceType,
    browser,
    os,
    referrerHost: (parsed.data.referrerHost || 'direct').slice(0, 100),
    isAdmin: resolvedActor.ok && resolvedActor.actor.role === 'admin',
    path: parsed.data.path,
    durationSec: parsed.data.durationSec,
    scrollPct: parsed.data.scrollPct,
    actionKind: parsed.data.actionKind,
    actionLabel: parsed.data.actionLabel,
  });
  return res.json({ ok: true });
});

const ipGeoCache = new Map<string, { countryCode: string; expiresAt: number }>();
const IP_GEO_CACHE_MAX_ENTRIES = 500;

function setIpGeoCache(ip: string, entry: { countryCode: string; expiresAt: number }) {
  const now = Date.now();
  if (ipGeoCache.size >= IP_GEO_CACHE_MAX_ENTRIES) {
    for (const [k, v] of ipGeoCache) {
      if (v.expiresAt <= now) ipGeoCache.delete(k);
    }
  }
  while (ipGeoCache.size >= IP_GEO_CACHE_MAX_ENTRIES && !ipGeoCache.has(ip)) {
    const oldestKey = ipGeoCache.keys().next().value;
    if (oldestKey === undefined) break;
    ipGeoCache.delete(oldestKey);
  }
  ipGeoCache.delete(ip);
  ipGeoCache.set(ip, entry);
}

function extractClientPublicIp(req: express.Request): string {
  const fwd = String(req.header('x-forwarded-for') || '')
    .split(',')[0]
    ?.trim();
  const raw = fwd || String(req.header('x-real-ip') || req.ip || '').trim();
  const clean = raw.replace(/^::ffff:/i, '');
  if (!clean || clean === '127.0.0.1' || clean === '::1') return '';
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(clean)) return '';
  return clean;
}

async function lookupCountryByIp(ip: string): Promise<string> {
  if (!ip) return '';
  const cached = ipGeoCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) return cached.countryCode;

  const tryIpWho = async (): Promise<string> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1800);
    try {
      const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`, {
        signal: ctrl.signal,
        headers: { Accept: 'application/json' },
      });
      if (!r.ok) return '';
      const data = (await r.json()) as { success?: boolean; country_code?: string };
      const code = data?.success && typeof data.country_code === 'string' ? data.country_code.trim().toUpperCase() : '';
      return /^[A-Z]{2}$/.test(code) ? code : '';
    } catch {
      return '';
    } finally {
      clearTimeout(timer);
    }
  };

  const tryCountryIs = async (): Promise<string> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1800);
    try {
      const r = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, {
        signal: ctrl.signal,
        headers: { Accept: 'application/json' },
      });
      if (!r.ok) return '';
      const data = (await r.json()) as { country?: string };
      const code = typeof data?.country === 'string' ? data.country.trim().toUpperCase() : '';
      return /^[A-Z]{2}$/.test(code) ? code : '';
    } catch {
      return '';
    } finally {
      clearTimeout(timer);
    }
  };

  const valid = (await tryIpWho()) || (await tryCountryIs());
  if (valid) {
    setIpGeoCache(ip, { countryCode: valid, expiresAt: Date.now() + 60 * 60 * 1000 });
  }
  return valid;
}

app.get('/api/public/locale-detect', async (req, res) => {
  const settings = store.getGeneralSettings();
  const defaultCountry =
    getCountryByCode(guessCountryFromTimezone(settings.timezone)) || getCountryByCode('BJ');

  const headerCountry = String(
    req.header('cf-ipcountry') ||
      req.header('x-appengine-country') ||
      req.header('x-vercel-ip-country') ||
      req.header('x-country-code') ||
      req.header('x-geo-country') ||
      req.header('fastly-client-country') ||
      ''
  )
    .trim()
    .toUpperCase();
  const validHeaderCountry =
    /^[A-Z]{2}$/.test(headerCountry) && headerCountry !== 'XX' && headerCountry !== 'ZZ' ? headerCountry : '';
  let countryInfo = validHeaderCountry ? getCountryByCode(validHeaderCountry) : undefined;
  let source: 'edge_country_header' | 'ip_geo_lookup' | 'browser_timezone' | 'accept_language_region' | 'platform_default' =
    countryInfo ? 'edge_country_header' : 'platform_default';

  if (!countryInfo) {
    const clientIp = extractClientPublicIp(req);
    const ipCountry = await lookupCountryByIp(clientIp);
    if (ipCountry) {
      const resolved = getCountryByCode(ipCountry);
      if (resolved) {
        countryInfo = resolved;
        source = 'ip_geo_lookup';
      }
    }
  }

  const acceptLang = String(req.header('accept-language') || '');
  const firstTag = acceptLang.split(',')[0]?.trim().split(';')[0]?.trim() || '';
  const langMatch = firstTag.match(/^([a-z]{2,3})(?:[-_]([A-Za-z]{2}))?/i);
  const detectedLang = langMatch ? getLanguageByCode(langMatch[1]).code : undefined;

  if (!countryInfo) {
    const rawTz = typeof req.query.tz === 'string' ? req.query.tz.trim().slice(0, 80) : '';
    const tzCountryCode = rawTz
      ? resolveCountryFromTimezone(rawTz, detectedLang || settings.defaultLanguage || 'fr')
      : '';
    if (tzCountryCode) {
      const tzCountry = getCountryByCode(tzCountryCode);
      if (tzCountry) {
        countryInfo = tzCountry;
        source = 'browser_timezone';
      }
    }
  }

  // Browsers in Benin/West Africa almost always send Accept-Language: fr-FR;
  // do not override the platform Benin/XOF default unless IP/edge/timezone indicates France.
  const rawRegion = langMatch?.[2] ? getCountryByCode(langMatch[2]) : undefined;
  const regionFromLang =
    rawRegion && !(rawRegion.code === 'FR' && detectedLang === 'fr' && defaultCountry?.code !== 'FR')
      ? rawRegion
      : undefined;

  if (!countryInfo && regionFromLang) {
    countryInfo = regionFromLang;
    source = 'accept_language_region';
  }

  const finalCountry = countryInfo || defaultCountry;
  const finalLang =
    source === 'edge_country_header' || source === 'ip_geo_lookup' || source === 'browser_timezone'
      ? finalCountry?.lang || detectedLang || settings.defaultLanguage || 'fr'
      : detectedLang || finalCountry?.lang || settings.defaultLanguage || 'fr';
  const finalCurrency = finalCountry?.currency || settings.currency || 'XOF';

  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    ok: true,
    countryCode: finalCountry?.code || 'BJ',
    language: getLanguageByCode(finalLang).code,
    currency: getCurrencyByCode(finalCurrency).code,
    source,
  });
});

const authLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 20, prefix: 'auth' });
const otpLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 12, prefix: 'otp' });

// Legacy demo endpoint permanently disabled
app.post('/api/auth/demo-session', (_req, res) => {
  return res.status(410).json({ ok: false, error: 'demo_endpoint_removed' });
});

app.post('/api/auth/test-login', authLimiter, async (req, res) => {
  const schema = z.object({
    accountType: z.enum(['user', 'agency']),
    password: z.string().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_test_account_type' });
  }
  const accountType = parsed.data.accountType as TestAccountType;
  const pwdCheck = await verifyTestAccountPasswordAsync(accountType, parsed.data.password);
  if (!pwdCheck.ok) {
    return res.status(pwdCheck.status).json({
      ok: false,
      error: pwdCheck.error,
      message:
        pwdCheck.error === 'test_account_disabled'
          ? 'Ce compte test a été désactivé par l’administrateur.'
          : pwdCheck.error === 'test_accounts_disabled_in_production'
            ? 'Les comptes test sont désactivés en production.'
            : undefined,
      testAccounts: getTestAccountsAvailability(),
    });
  }

  const session = createTestAccountToken(accountType);
  const managed = store
    .getManagedUsers()
    .find((u) => u.email.toLowerCase() === session.actor.email.toLowerCase());
  if (managed && managed.status === 'suspended') {
    return res.status(403).json({
      ok: false,
      error: 'account_suspended',
      testAccounts: getTestAccountsAvailability(),
    });
  }
  if (managed) {
    store.updateManagedUser(managed.id, { lastLoginAt: new Date().toISOString() }, session.actor.email);
  }
  store.logAdminAction(
    'auth.test_login',
    'user',
    `Connexion compte test ${accountType} (${session.actor.email})`,
    session.actor.email
  );
  store.flushSupabaseNow();
  setUserSessionCookie(req, res, session.token);
  return res.json({
    ok: true,
    token: session.token,
    actor: session.actor,
    actorLocale: getActorLocalePrefs(session.actor),
  });
});

function sendVerifiedZipBuffer(res: express.Response, buffer: Buffer, filename: string) {
  if (
    !Buffer.isBuffer(buffer) ||
    buffer.byteLength <= 22 ||
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    return res.status(500).json({ ok: false, error: 'Archive ZIP invalide côté serveur.' });
  }
  res.removeHeader('ETag');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
  res.setHeader('Content-Length', String(buffer.byteLength));
  res.setHeader('Content-Transfer-Encoding', 'binary');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.end(buffer);
}

app.get('/api/public/wordpress-info', async (req, res) => {
  try {
    const info = await getWordPressPackageInfo({
      appUrl: getEffectiveAppUrl(req),
      whatsadsUrl: process.env.WHATSADS_URL || '',
      geniisUrl: getGeniisAppUrl(),
    });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, ...info, sha256: info.sha256Checksum, downloadUrl: '/api/wordpress/download' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'wp_info_failed' });
  }
});

app.get('/api/public/wordpress-update-manifest', async (req, res) => {
  try {
    const appUrl = getEffectiveAppUrl(req);
    const rawKey = typeof req.query.siteKey === 'string' ? req.query.siteKey.replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const siteKey = rawKey || undefined;
    const info = await getWordPressPackageInfo({
      siteKey,
      appUrl,
      whatsadsUrl: process.env.WHATSADS_URL || '',
      geniisUrl: getGeniisAppUrl(),
    });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      slug: 'genuis-seo-connector',
      plugin: 'genuis-seo-connector/genuis-seo-connector.php',
      version: info.version,
      homepage: `${appUrl}/?view=wordpress`,
      canonicalSaasUrl: appUrl,
      download_url: `${appUrl}/api/wordpress/download${siteKey ? `?siteKey=${encodeURIComponent(siteKey)}` : ''}`,
      requires: '5.8',
      tested: '6.7',
      requires_php: '7.4',
      last_updated: info.releasedAt,
      sha256: info.sha256Checksum,
      buildHash: info.sha256Checksum.slice(0, 12),
      sections: {
        description: 'Suite SEO complète niveau Rank Math Pro+ connectée à Genuis SEO (domaine dynamique, Gutenberg Sidebar native, Sitemaps XML/KML, /llms.txt, Redirections Pro, IndexNow + Google Indexing API, Image SEO, WooCommerce Merchant/Shipping, hreflang, Bouclier bots, Bandeau RGPD + journal des preuves, Time Machine SQL & Bridge V1 HMAC).',
        changelog: info.changelog.map((entry) => `<h4>${entry.version} (${entry.date})</h4><ul>${entry.highlights.map((h) => `<li>${h}</li>`).join('')}</ul>`).join(''),
      },
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'wp_manifest_failed' });
  }
});

app.get('/api/public/extension-info', async (req, res) => {
  try {
    const info = await getBrowserExtensionInfo({ appUrl: getEffectiveAppUrl(req) });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, ...info });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'ext_info_failed' });
  }
});

app.get('/api/extension/download', async (req, res) => {
  try {
    const browserTarget = req.query.browser === 'firefox' ? 'firefox' : 'chromium';
    // Only embed the caller's email if verified via active session (never trust raw ?email= query param)
    const resolvedActor = await resolveApiActor(req).catch(() => null);
    const userEmail =
      resolvedActor && resolvedActor.ok && resolvedActor.actor.email
        ? resolvedActor.actor.email.trim().slice(0, 120)
        : undefined;
    const buffer = await generateBrowserExtensionZip({
      appUrl: getEffectiveAppUrl(req),
      browser: browserTarget,
      userEmail,
    });
    try {
      const ua = String(req.headers['user-agent'] || '');
      const detectedBrowser =
        browserTarget === 'firefox'
          ? 'firefox'
          : /Edg\//i.test(ua)
            ? 'edge'
            : /OPR\/|Opera/i.test(ua)
              ? 'opera'
              : /Brave/i.test(ua)
                ? 'brave'
                : /Chrome\//i.test(ua)
                  ? 'chrome'
                  : 'chromium';
      store.recordLifecycleEvent({
        product: 'browser_extension',
        eventType: 'download',
        instanceId: userEmail ? `dl_${crypto.createHash('sha256').update(userEmail).digest('hex').slice(0, 12)}` : `dl_ext_${crypto.randomBytes(4).toString('hex')}`,
        userEmail,
        browser: detectedBrowser,
        pluginVersion: EXTENSION_VERSION,
        language: String(req.headers['accept-language'] || '').slice(0, 5) || undefined,
        actionName: `extension_download_${browserTarget}`,
        source: 'server_download',
      });
    } catch {
      // never fail download on telemetry error
    }
    const filename = `genuis-seo-extension-${browserTarget}-${EXTENSION_VERSION}.zip`;
    return sendVerifiedZipBuffer(res, buffer, filename);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'extension_zip_failed' });
  }
});

app.post('/api/telemetry/lifecycle', telemetryLimiter, (req, res) => {
  const schema = z.object({
    product: z.enum(['wordpress_plugin', 'browser_extension']),
    eventType: z.enum(['download', 'install', 'activate', 'action', 'update', 'deactivate', 'uninstall', 'feedback']),
    instanceId: z.string().min(3).max(80),
    userEmail: z.string().email().max(120).optional().or(z.literal('')),
    siteKey: z.string().max(100).optional(),
    siteDomain: z.string().max(180).optional(),
    browser: z.string().max(32).optional(),
    browserVersion: z.string().max(32).optional(),
    pluginVersion: z.string().max(24).optional(),
    wpVersion: z.string().max(24).optional(),
    phpVersion: z.string().max(24).optional(),
    countryCode: z.string().max(4).optional(),
    language: z.string().max(12).optional(),
    actionName: z.string().max(80).optional(),
    actionTarget: z.string().max(180).optional(),
    reasonPhase: z.enum(['activate', 'deactivate', 'uninstall']).optional(),
    reasonCode: z.string().max(48).optional().nullable(),
    reasonText: z.string().max(600).optional().nullable(),
    source: z.enum(['server_download', 'wp_plugin', 'browser_ext', 'feedback_page']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_lifecycle_payload' });
  }
  const d = parsed.data;
  const safeDomain = d.siteDomain ? d.siteDomain.replace(/[^a-zA-Z0-9.-]/g, '').slice(0, 120) : undefined;
  const event = store.recordLifecycleEvent({
    product: d.product,
    eventType: d.eventType,
    instanceId: d.instanceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'anon',
    userEmail: d.userEmail || undefined,
    siteKey: d.siteKey ? d.siteKey.slice(0, 100) : undefined,
    siteDomain: safeDomain || undefined,
    browser: d.browser ? d.browser.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) : undefined,
    browserVersion: d.browserVersion ? d.browserVersion.slice(0, 24) : undefined,
    pluginVersion: d.pluginVersion || '1.0.0',
    wpVersion: d.wpVersion ? d.wpVersion.slice(0, 24) : undefined,
    phpVersion: d.phpVersion ? d.phpVersion.slice(0, 24) : undefined,
    countryCode: d.countryCode ? d.countryCode.toUpperCase().slice(0, 2) : undefined,
    language: d.language ? d.language.slice(0, 8) : undefined,
    actionName: d.actionName ? d.actionName.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 64) : undefined,
    actionTarget: d.actionTarget ? d.actionTarget.replace(/[\r\n<>]/g, '').slice(0, 140) : undefined,
    reasonPhase: d.reasonPhase,
    reasonCode: d.reasonCode || undefined,
    reasonText: d.reasonText ? d.reasonText.trim().slice(0, 600) : undefined,
    source: d.source || (d.product === 'wordpress_plugin' ? 'wp_plugin' : 'browser_ext'),
  });
  return res.json({ ok: true, id: event.id });
});

app.get('/api/admin/lifecycle/:product', requireApiActor('admin'), (req, res) => {
  const product = req.params.product === 'browser_extension' ? 'browser_extension' : req.params.product === 'wordpress_plugin' ? 'wordpress_plugin' : null;
  if (!product) return res.status(400).json({ ok: false, error: 'invalid_product' });
  const data = store.getLifecycleAnalytics(product, {
    days: Number(req.query.days || 90),
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    eventType: typeof req.query.eventType === 'string' ? req.query.eventType : undefined,
    version: typeof req.query.version === 'string' ? req.query.version : undefined,
    browser: typeof req.query.browser === 'string' ? req.query.browser : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  });
  return res.json({ ok: true, ...data });
});

app.get('/api/admin/lifecycle/:product/export', requireApiActor('admin'), (req, res) => {
  const product = req.params.product === 'browser_extension' ? 'browser_extension' : req.params.product === 'wordpress_plugin' ? 'wordpress_plugin' : null;
  if (!product) return res.status(400).json({ ok: false, error: 'invalid_product' });
  const data = store.getLifecycleAnalytics(product, {
    days: Number(req.query.days || 365),
  });
  const csvCell = (val: unknown) => {
    const s = String(val ?? '').replace(/"/g, '""');
    // Prevent CSV formula injection
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe}"`;
  };
  const header = ['date', 'event_type', 'instance_id', 'email', 'domain', 'browser', 'version', 'wp_version', 'action', 'reason_phase', 'reason_code', 'reason_text', 'source'];
  const rows = data.events.map((e) =>
    [e.createdAt, e.eventType, e.instanceId, e.userEmail, e.siteDomain, e.browser, e.pluginVersion, e.wpVersion, e.actionName, e.reasonPhase, e.reasonCode, e.reasonText, e.source]
      .map(csvCell)
      .join(',')
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="genuis-lifecycle-${product}.csv"`);
  return res.send([header.join(','), ...rows].join('\n'));
});

app.post('/api/public/express-audit', auditLimiter, async (req, res) => {
  const schema = z.object({
    url: z.string().min(4).max(300),
    countryCode: z.string().max(4).optional(),
    language: z.string().max(8).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_public_url' });
  }
  const rawInput = parsed.data.url.trim();
  const normalizedInput = /^https?:\/\//i.test(rawInput) ? rawInput : `https://${rawInput}`;
  const safeUrl = await validateSafePublicUrl(normalizedInput, { requireHttps: false, resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeUrl.reason}` });
  }
  // Auto-detect YouTube video/channel links in the Omnibox
  if (isYouTubeUrl(safeUrl.normalizedUrl)) {
    try {
      const youtubeReport = await runYouTubeAudit(safeUrl.normalizedUrl);
      return res.json({
        ok: true,
        kind: 'youtube',
        youtubeReport,
        readOnlyNotice: 'Recommandation seulement — écriture absente',
        dataSource: youtubeReport.apiEnriched ? 'youtube_api_v3' : 'youtube_oembed_public',
      });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'youtube_audit_failed' });
    }
  }
  const resolvedCountry = (parsed.data.countryCode || 'BJ').toUpperCase().slice(0, 2);
  const resolvedLang = parsed.data.language === 'en' ? 'en' : 'fr';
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
    countryCode: resolvedCountry,
    language: resolvedLang,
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
      kind: 'web',
      report,
      readOnlyNotice: 'Recommandation seulement — écriture absente',
      dataSource: 'crawler',
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'express_audit_failed' });
  }
});

// Safe image proxy (SSRF-checked, image/* only, 2.5 MB max) for logos, favicons, OG cards & thumbnails
app.get('/api/proxy/image', auditLimiter, async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl || rawUrl.length > 800) {
    return res.status(400).end();
  }
  try {
    let currentUrl = rawUrl;
    let upstream: globalThis.Response | null = null;
    for (let hop = 0; hop <= 3; hop += 1) {
      const safe = await validateSafePublicUrl(currentUrl, { requireHttps: false, resolveDns: true });
      if (!safe.ok || !safe.normalizedUrl) {
        return res.status(400).end();
      }
      const resp = await fetch(safe.normalizedUrl, {
        redirect: 'manual',
        signal: AbortSignal.timeout(6_000),
        headers: {
          'User-Agent': 'GenuisSEO-Preview/1.0',
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/svg+xml,image/x-icon,image/*;q=0.8',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location || hop === 3) return res.status(400).end();
        currentUrl = new URL(location, safe.normalizedUrl).toString();
        continue;
      }
      upstream = resp;
      break;
    }
    if (!upstream || !upstream.ok) return res.status(404).end();
    const ct = (upstream.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    const safeRasterTypes = new Set([
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/webp',
      'image/avif',
      'image/gif',
      'image/x-icon',
      'image/vnd.microsoft.icon',
    ]);
    if (!safeRasterTypes.has(ct)) return res.status(415).end();
    const ab = await upstream.arrayBuffer();
    if (ab.byteLength > 2_500_000) return res.status(413).end();
    res.setHeader('Content-Type', ct === 'image/jpg' ? 'image/jpeg' : ct);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    return res.send(Buffer.from(ab));
  } catch {
    return res.status(502).end();
  }
});

// Visual X-Ray Engine status (Cloud Browser + Backblaze B2 + Extension version)
app.get('/api/audit/visual-xray/status', (_req, res) => {
  return res.json({ ok: true, status: getVisualXrayEngineStatus() });
});

// Latest cached/ingested pixel-exact Visual X-Ray data for a URL
app.get('/api/audit/visual-xray/latest', requireApiActor('viewer'), auditLimiter, (req: AuthenticatedRequest, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl || rawUrl.length > 400) {
    return res.status(400).json({ ok: false, error: 'invalid_url' });
  }
  const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  try {
    const host = new URL(normalized).hostname.toLowerCase().replace(/^www\./, '');
    const matchedSite = store.getSites(false).find((s) => s.normalizedDomain.toLowerCase().replace(/^www\./, '') === host);
    if (matchedSite && !canActorAccessSite(req.actor, matchedSite.id)) {
      return res.status(403).json({ ok: false, error: 'site_access_denied' });
    }
  } catch {
    return res.status(400).json({ ok: false, error: 'invalid_url' });
  }
  const cached = getCachedVisualXray(normalized);
  if (!cached) {
    return res.json({ ok: true, found: false, status: getVisualXrayEngineStatus() });
  }
  return res.json({
    ok: true,
    found: true,
    source: cached.source,
    provider: cached.provider,
    desktopScreenshotUrl: cached.desktopScreenshotUrl,
    mobileScreenshotUrl: cached.mobileScreenshotUrl,
    desktopScreenshotDataUrl: cached.desktopScreenshotDataUrl,
    mobileScreenshotDataUrl: cached.mobileScreenshotDataUrl,
    desktopViewport: cached.desktopViewport,
    mobileViewport: cached.mobileViewport,
    annotations: cached.annotations,
    capturedAt: cached.capturedAt,
    status: getVisualXrayEngineStatus(),
  });
});

// Ingest live pixel-exact Visual X-Ray scan + optional screenshot from the Browser Extension v1.1.0
app.post('/api/audit/visual-xray/ingest', auditLimiter, async (req, res) => {
  const annotationSchema = z.object({
    id: z.string().max(60).optional(),
    category: z.enum(['image', 'tap_target', 'heading', 'link', 'contrast', 'font']),
    severity: z.enum(['critical', 'warning', 'info']).optional(),
    viewport: z.enum(['desktop', 'mobile']).optional(),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
    viewportWidth: z.number().finite().positive().optional(),
    viewportHeight: z.number().finite().positive().optional(),
    selector: z.string().max(120).optional(),
    label: z.string().max(120).optional(),
    detail: z.string().max(320).optional(),
    fixHint: z.string().max(260).optional(),
    metric: z.string().max(60).optional(),
  });
  const payloadSchema = z.object({
    url: z.string().min(4).max(500),
    viewport: z.enum(['desktop', 'mobile']).optional(),
    viewportWidth: z.number().finite().min(200).max(4000).optional(),
    viewportHeight: z.number().finite().min(200).max(8000).optional(),
    annotations: z.array(annotationSchema).max(60).default([]),
    screenshotDataUrl: z.string().max(2_000_000).optional(),
    siteId: z.string().max(120).optional(),
    siteKey: z.string().max(120).optional(),
  });
  const parsed = payloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_xray_payload' });
  }
  const safeTarget = await validateSafePublicUrl(parsed.data.url, { requireHttps: false, resolveDns: false });
  if (!safeTarget.ok || !safeTarget.normalizedUrl) {
    return res.status(400).json({ ok: false, error: 'invalid_url' });
  }
  // Strictly authenticate every Visual X-Ray ingest (either valid matching siteKey or authenticated actor)
  const targetHost = (safeTarget.normalizedDomain || '').toLowerCase().replace(/^www\./, '');
  const matchedSite = store.getSites(false).find((s) => s.normalizedDomain.toLowerCase().replace(/^www\./, '') === targetHost);
  const providedKey = String(req.header('X-Genuis-Site-Key') || parsed.data.siteKey || '').trim();
  const safeKeyEquals = (a: string, b: string) => {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    return ba.length > 0 && ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  };
  let authorizedOrgId = 'org_public';
  if (matchedSite) {
    const keyMatches = Boolean(providedKey && safeKeyEquals(providedKey, matchedSite.genuisSiteKey));
    if (!keyMatches) {
      const actorRes = await resolveApiActor(req);
      if (!actorRes.ok || !canActorAccessSite(actorRes.actor, matchedSite.id)) {
        return res.status(403).json({ ok: false, error: 'site_auth_required_for_ingest' });
      }
      authorizedOrgId = actorRes.actor.organizationId;
    } else {
      authorizedOrgId = matchedSite.organizationId;
    }
  } else {
    const actorRes = await resolveApiActor(req);
    if (!actorRes.ok) {
      return res.status(401).json({ ok: false, error: 'auth_required_for_xray_ingest' });
    }
    authorizedOrgId = actorRes.actor.organizationId;
  }
  try {
    const out = await ingestExtensionVisualXray({
      url: safeTarget.normalizedUrl,
      viewport: parsed.data.viewport || ((parsed.data.viewportWidth || 1440) <= 768 ? 'mobile' : 'desktop'),
      viewportWidth: parsed.data.viewportWidth || 1440,
      viewportHeight: parsed.data.viewportHeight || 900,
      annotations: parsed.data.annotations,
      screenshotDataUrl: parsed.data.screenshotDataUrl,
      organizationId: authorizedOrgId,
      siteId: matchedSite?.id || parsed.data.siteId,
    });
    return res.json({
      ok: true,
      storedInB2: out.storedInB2,
      count: out.cached.annotations.length,
      capturedAt: out.cached.capturedAt,
    });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'xray_ingest_failed',
    });
  }
});

// Live desktop & mobile screenshots + optional pixel-exact Cloud Browser X-Ray (B2-cached, PageSpeed fallback)
app.post('/api/audit/screenshot', requireApiActor('viewer'), requireFeatureEntitlement('audit_xray_cwv'), auditLimiter, async (req: AuthenticatedRequest, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  const forceRefresh = Boolean(req.body?.forceRefresh);
  const siteId = typeof req.body?.siteId === 'string' ? req.body.siteId.trim().slice(0, 120) : undefined;
  if (siteId && !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  if (!rawUrl || rawUrl.length > 400) {
    return res.status(400).json({ ok: false, error: 'invalid_url' });
  }
  const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const xray = await runVisualXrayScan({
    url: normalized,
    organizationId: req.actor?.organizationId || 'org_public',
    siteId,
    forceRefresh,
  });
  const mappedSource =
    xray.source === 'cloud_browser'
      ? 'cloud_browser'
      : xray.source === 'extension_dom'
        ? 'extension_dom'
        : xray.source === 'pagespeed_only'
          ? 'pagespeed_live'
          : 'unavailable';
  return res.json({
    ok: true,
    source: mappedSource,
    provider: xray.provider,
    desktopScreenshotUrl: xray.desktopScreenshotUrl,
    mobileScreenshotUrl: xray.mobileScreenshotUrl,
    desktopScreenshotDataUrl: xray.desktopScreenshotDataUrl,
    mobileScreenshotDataUrl: xray.mobileScreenshotDataUrl,
    desktopViewport: xray.desktopViewport,
    mobileViewport: xray.mobileViewport,
    annotations: xray.annotations,
    engineStatus: getVisualXrayEngineStatus(),
  });
});

// Dashboard Studio Vidéo (YouTube audit via public oEmbed + optional YouTube Data API v3)
app.post('/api/audit/youtube', requireApiActor('viewer'), auditLimiter, async (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  if (!rawUrl || !isYouTubeUrl(rawUrl)) {
    return res.status(400).json({ ok: false, error: 'invalid_youtube_url' });
  }
  try {
    const youtubeReport = await runYouTubeAudit(rawUrl);
    return res.json({ ok: true, youtubeReport });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'youtube_audit_failed' });
  }
});

// CRM Liens & Partenariats (zero invented backlinks — real manual/GSC CSV tracking)
app.get('/api/link-prospects', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.query.siteId || '').trim();
  if (!siteId) return res.json({ ok: true, prospects: [] });
  if (!canActorAccessSite(req.actor, siteId)) return res.status(403).json({ ok: false, error: 'forbidden_site' });
  return res.json({ ok: true, prospects: store.getLinkProspects(siteId) });
});

app.post('/api/link-prospects', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(2).max(120),
    domain: z.string().min(3).max(200),
    pageUrl: z.string().max(400).optional(),
    contactName: z.string().max(120).optional(),
    contactEmail: z.string().max(160).optional(),
    anchorPlanned: z.string().max(180).optional(),
    status: z.enum(['to_contact', 'contacted', 'acquired', 'lost']).optional(),
    source: z.enum(['manual', 'gsc_import', 'crawler']).optional(),
    notes: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_prospect_payload' });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) return res.status(403).json({ ok: false, error: 'forbidden_site' });
  const created = store.createLinkProspect({
    ...parsed.data,
    domain: parsed.data.domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0],
    status: parsed.data.status || 'to_contact',
    source: parsed.data.source || 'manual',
  });
  return res.json({ ok: true, prospect: created, prospects: store.getLinkProspects(parsed.data.siteId) });
});

app.patch('/api/link-prospects/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(2).max(120),
    status: z.enum(['to_contact', 'contacted', 'acquired', 'lost']).optional(),
    anchorPlanned: z.string().max(180).optional(),
    contactName: z.string().max(120).optional(),
    contactEmail: z.string().max(160).optional(),
    notes: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_prospect_patch' });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) return res.status(403).json({ ok: false, error: 'forbidden_site' });
  const updated = store.updateLinkProspect(String(req.params.id), parsed.data.siteId, parsed.data);
  if (!updated) return res.status(404).json({ ok: false, error: 'prospect_not_found' });
  return res.json({ ok: true, prospect: updated, prospects: store.getLinkProspects(parsed.data.siteId) });
});

app.delete('/api/link-prospects/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.query.siteId || '').trim();
  if (!siteId || !canActorAccessSite(req.actor, siteId)) return res.status(403).json({ ok: false, error: 'forbidden_site' });
  store.deleteLinkProspect(String(req.params.id), siteId);
  return res.json({ ok: true, prospects: store.getLinkProspects(siteId) });
});

// ==============================================================================
// Core Workspace Bootstrap (cached 10s to minimize Supabase egress)
// ==============================================================================
app.get('/api/bootstrap', requireApiActor('viewer'), async (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : undefined;
  const actorRole = req.actor?.role;
  const isAdminActor = actorRole === 'admin' || actorRole === 'owner';
  const isAgencyActor = isAdminActor || actorRole === 'agency';
  const cacheKey = `bootstrap:${siteId || 'all'}:${req.actor?.role || 'viewer'}:${req.actor?.userId || 'anon'}`;
  const cached = store.getCached<Record<string, unknown>>(cacheKey);
  if (cached) {
    const agencyClientsForActor = isAgencyActor ? store.getAgencyClients(req.actor?.email, isAdminActor) : [];
    const agencySiteIds = new Set(agencyClientsForActor.flatMap((c) => c.assignedSiteIds || []));
    const agencyPortalTokens = isAgencyActor
      ? Object.fromEntries(agencyClientsForActor.map((c) => [c.id, createPortalShareToken(c.id)]))
      : {};
    const full = {
      ...cached,
      outbox: isAdminActor ? store.getOutbox() : [],
      dlq: isAdminActor ? store.getDlq() : [],
      auditLogs: isAdminActor ? store.getAuditLogs() : [],
      adminAuditLogs: isAdminActor ? store.getAdminAuditLogs() : [],
      managedUsers: isAdminActor ? store.getManagedUsers() : [],
      agencyClients: agencyClientsForActor,
      agencyProfile: isAgencyActor ? store.getAgencyProfile(isAdminActor ? undefined : req.actor?.email) : undefined,
      agencyQuotes: isAgencyActor ? store.getAgencyQuotes(req.actor?.email, isAdminActor) : [],
      agencyInvoices: isAgencyActor ? store.getAgencyInvoices(req.actor?.email, isAdminActor) : [],
      agencyTeam: isAgencyActor ? store.getAgencyTeam(req.actor?.email, isAdminActor) : [],
      agencyPayouts: isAgencyActor ? store.getAgencyPayouts(req.actor?.email, isAdminActor) : [],
      agencyKeywords: isAgencyActor
        ? (isAdminActor ? store.getKeywords() : store.getKeywords().filter((k) => agencySiteIds.has(k.siteId)))
        : [],
      agencyAudits: isAgencyActor
        ? (isAdminActor ? store.getAudits() : store.getAudits().filter((a) => agencySiteIds.has(a.siteId)))
        : [],
      agencyPortalTokens,
      actorCreditsBalance: store.getActorCreditsBalance(req.actor?.email),
      actor: req.actor,
      actorLocale: getActorLocalePrefs(req.actor),
      actorPermissions: getActorEffectivePermissions(req.actor),
      testAccounts: getTestAccountsAvailability(),
    };
    const fullSerialized = JSON.stringify(full);
    const etag = `W/"${crypto.createHash('sha1').update(fullSerialized).digest('hex')}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, no-cache');
    if (req.headers['if-none-match'] === etag) {
      res.setHeader('X-Cache', 'HIT-304');
      return res.status(304).end();
    }
    res.setHeader('X-Cache', 'HIT');
    const rawBytes = Buffer.byteLength(fullSerialized, 'utf8');
    const acceptEnc = String(req.headers['accept-encoding'] || '').toLowerCase();
    if (rawBytes > 1024 && acceptEnc.includes('br')) {
      return zlib.brotliCompress(
        fullSerialized,
        { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
        (err, compressed) => {
          if (err || res.headersSent) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            return res.send(fullSerialized);
          }
          store.trackEgress(compressed.length, rawBytes);
          res.setHeader('Content-Encoding', 'br');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.send(compressed);
        }
      );
    }
    if (rawBytes > 1024 && acceptEnc.includes('gzip')) {
      return zlib.gzip(fullSerialized, { level: 6 }, (err, compressed) => {
        if (err || res.headersSent) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.send(fullSerialized);
        }
        store.trackEgress(compressed.length, rawBytes);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.send(compressed);
      });
    }
    store.trackEgress(rawBytes, rawBytes);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.send(fullSerialized);
  }

  const allowedSiteIds = getActorAllowedSiteIds(req.actor);
  const allSites = store.getSites(false);
  const sites =
    allowedSiteIds === null
      ? allSites
      : allSites.filter((s) => allowedSiteIds.includes(s.id));
  const activeSite = (siteId && sites.find((s) => s.id === siteId)) || sites[0];
  const activeSiteId = activeSite?.id;
  const currentAppUrl = getEffectiveAppUrl(req);
  const wpInfo = await getWordPressPackageInfo({ siteKey: activeSite?.genuisSiteKey, appUrl: currentAppUrl }).catch(() => null);
  const allowedProjectIds = new Set(sites.map((s) => s.projectId).filter(Boolean));
  const scopedProjects =
    allowedSiteIds === null
      ? store.getProjects()
      : store.getProjects().filter((p) => allowedProjectIds.has(p.id));

  const baseOrg = store.getOrganization();
  const actorManagedUser = req.actor?.email ? store.findManagedUserByEmail(req.actor.email) : undefined;
  const effectivePlanCode = actorManagedUser?.planCode || baseOrg.planCode;
  const payload = {
    organization: { ...baseOrg, planCode: effectivePlanCode },
    entitlements: store.getPlanEntitlements(effectivePlanCode, req.actor?.email),
    projects: scopedProjects,
    sites,
    activeSiteId,
    ownershipChallenges: [],
    rollups: activeSiteId ? store.getRollups(activeSiteId, 30) : [],
    eventsBuffer: activeSiteId ? store.getEventsBuffer(activeSiteId, 50) : [],
    botHits: activeSiteId ? store.getBotHits(activeSiteId) : [],
    audits: activeSiteId ? store.getAudits(activeSiteId) : [],
    allAuditsCount: isAdminActor ? store.getAudits().length : sites.reduce((acc, s) => acc + store.getAudits(s.id).length, 0),
    crawlJobs: activeSiteId ? store.getCrawlJobs(activeSiteId) : [],
    keywords: activeSiteId ? store.getKeywords(activeSiteId) : [],
    serpObservations: activeSiteId ? store.getSerpObservations(activeSiteId) : [],
    b2Assets: activeSiteId ? store.getB2Assets(activeSiteId) : [],
    allB2AssetsCount: isAdminActor ? store.getB2Assets().length : sites.reduce((acc, s) => acc + store.getB2Assets(s.id).length, 0),
    ideaAnalyses: activeSiteId ? store.getIdeaAnalyses(activeSiteId) : [],
    competitors: activeSiteId ? store.getCompetitors(activeSiteId) : [],
    recoveryIncidents: activeSiteId ? store.getRecoveryIncidents(activeSiteId) : [],
    scheduledAudits: activeSiteId ? store.getScheduledAudits(activeSiteId) : [],
    agentPermissions: isAgencyActor ? store.getAgentPermissions() : [],
    aiTasks: isAgencyActor ? store.getAiTasks() : [],
    autopilotRuns: activeSiteId ? store.getAutopilotRuns(activeSiteId) : [],
    outbox: [],
    dlq: [],
    auditLogs: [],
    adminAuditLogs: [],
    creditTransactions: isAdminActor ? store.getCreditTransactions() : [],
    contentDrafts: activeSiteId ? store.getContentDrafts(activeSiteId) : [],
    geoMentions: activeSiteId ? store.getGeoMentions(activeSiteId) : [],
    proofOfIndex: activeSiteId ? store.getProofOfIndexMatrix(activeSiteId) : [],
    zeroPartyIntent: activeSiteId ? store.getZeroPartyIntentGraph(activeSiteId) : [],
    seoDiffGuards: activeSiteId ? store.getSeoDiffGuards(activeSiteId) : [],
    semanticOpportunities: activeSiteId ? store.getSemanticOpportunities(activeSiteId) : [],
    socialChannels: activeSiteId ? store.getSocialChannels(activeSiteId) : [],
    socialComments: activeSiteId ? store.getSocialComments(activeSiteId) : [],
    paymentTransactions: isAdminActor ? store.getPaymentTransactions() : [],
    wordpressPackage: wpInfo,
    featureFlags: store.getFeatureFlags(),
    plans: store.getPlans(),
    planFeatureCatalog: store.getPlanFeatureCatalog(isAdminActor),
    creditPacks: store.getCreditPacks(),
    paidServices: store.getPaidServices(),
    pricingMatrix: store.getPricingMatrix(),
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
    appUrl: getEffectiveAppUrl(req),
  };

  store.setCached(cacheKey, payload, 15_000);
  const agencyClientsForActor = isAgencyActor ? store.getAgencyClients(req.actor?.email, isAdminActor) : [];
  const agencySiteIds = new Set(agencyClientsForActor.flatMap((c) => c.assignedSiteIds || []));
  const agencyPortalTokens = isAgencyActor
    ? Object.fromEntries(agencyClientsForActor.map((c) => [c.id, createPortalShareToken(c.id)]))
    : {};
  const full = {
    ...payload,
    outbox: isAdminActor ? store.getOutbox() : [],
    dlq: isAdminActor ? store.getDlq() : [],
    auditLogs: isAdminActor ? store.getAuditLogs() : [],
    adminAuditLogs: isAdminActor ? store.getAdminAuditLogs() : [],
    managedUsers: isAdminActor ? store.getManagedUsers() : [],
    agencyClients: agencyClientsForActor,
    agencyProfile: isAgencyActor ? store.getAgencyProfile(isAdminActor ? undefined : req.actor?.email) : undefined,
    agencyQuotes: isAgencyActor ? store.getAgencyQuotes(req.actor?.email, isAdminActor) : [],
    agencyInvoices: isAgencyActor ? store.getAgencyInvoices(req.actor?.email, isAdminActor) : [],
    agencyTeam: isAgencyActor ? store.getAgencyTeam(req.actor?.email, isAdminActor) : [],
    agencyPayouts: isAgencyActor ? store.getAgencyPayouts(req.actor?.email, isAdminActor) : [],
    agencyKeywords: isAgencyActor
      ? (isAdminActor ? store.getKeywords() : store.getKeywords().filter((k) => agencySiteIds.has(k.siteId)))
      : [],
    agencyAudits: isAgencyActor
      ? (isAdminActor ? store.getAudits() : store.getAudits().filter((a) => agencySiteIds.has(a.siteId)))
      : [],
    agencyPortalTokens,
    actorCreditsBalance: store.getActorCreditsBalance(req.actor?.email),
    actor: req.actor,
    actorLocale: getActorLocalePrefs(req.actor),
    actorPermissions: getActorEffectivePermissions(req.actor),
    testAccounts: getTestAccountsAvailability(),
  };
  const fullSerialized = JSON.stringify(full);
  const etag = `W/"${crypto.createHash('sha1').update(fullSerialized).digest('hex')}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, no-cache');
  if (req.headers['if-none-match'] === etag) {
    res.setHeader('X-Cache', 'MISS-304');
    return res.status(304).end();
  }
  res.setHeader('X-Cache', 'MISS');
  const rawBytes = Buffer.byteLength(fullSerialized, 'utf8');
  const acceptEnc = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (rawBytes > 1024 && acceptEnc.includes('br')) {
    return zlib.brotliCompress(
      fullSerialized,
      { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
      (err, compressed) => {
        if (err || res.headersSent) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.send(fullSerialized);
        }
        store.trackEgress(compressed.length, rawBytes);
        res.setHeader('Content-Encoding', 'br');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.send(compressed);
      }
    );
  }
  if (rawBytes > 1024 && acceptEnc.includes('gzip')) {
    return zlib.gzip(fullSerialized, { level: 6 }, (err, compressed) => {
      if (err || res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.send(fullSerialized);
      }
      store.trackEgress(compressed.length, rawBytes);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.send(compressed);
    });
  }
  store.trackEgress(rawBytes, rawBytes);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.send(fullSerialized);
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

app.post('/api/sites', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const parsed = createSiteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_site_payload', details: parsed.error.flatten() });
  }
  const safeUrl = await validateSafePublicUrl(parsed.data.siteUrl, { requireHttps: false, resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeUrl.reason}` });
  }
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  const existingSite = store.getSites(false).find((s) => s.normalizedDomain === safeUrl.normalizedDomain);
  if (existingSite && !canActorAccessSite(req.actor, existingSite.id)) {
    return res.status(403).json({
      ok: false,
      error: 'site_already_claimed',
      message: 'Ce domaine est déjà enregistré sur un autre espace.',
    });
  }
  if (!existingSite && !isAdmin) {
    const plan = getActorPlan(req.actor);
    const sitesEnt = getActorFeatureEntitlement(req.actor, 'sites_limit');
    if (sitesEnt && !sitesEnt.allowed && !sitesEnt.canUnlockWithCredits) {
      return res.status(403).json({ ok: false, error: 'feature_disabled', message: 'Création de site non incluse dans votre forfait.' });
    }
    const managed = store
      .getManagedUsers()
      .find((u) => u.id === req.actor?.userId || (req.actor?.email && u.email.toLowerCase() === req.actor.email.toLowerCase()));
    const allowedIds = getActorAllowedSiteIds(req.actor);
    const actorSiteCount = allowedIds === null ? store.getSites(false).length : allowedIds.length;
    const isUnlimited = Boolean(sitesEnt?.unlimited);
    const maxSites =
      typeof managed?.maxSitesQuota === 'number' && managed.maxSitesQuota > 0
        ? managed.maxSitesQuota
        : typeof sitesEnt?.limit === 'number' && sitesEnt.limit > 0
          ? sitesEnt.limit
          : plan.sitesLimit;
    if (!isUnlimited && actorSiteCount >= maxSites) {
      return res.status(403).json({
        ok: false,
        error: 'site_quota_exceeded',
        message: `Limite du forfait ${plan.name} atteinte (${maxSites} site(s) max). Mettez à niveau votre offre ou libérez un emplacement.`,
      });
    }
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
  // Automatically link newly created site to non-admin creator's managed profile
  if (req.actor && !isAdmin) {
    const managed = store
      .getManagedUsers()
      .find((u) => u.id === req.actor!.userId || (req.actor!.email && u.email.toLowerCase() === req.actor!.email.toLowerCase()));
    if (managed && !managed.assignedSiteIds?.includes(site.id)) {
      store.updateManagedUser(
        managed.id,
        { assignedSiteIds: [...(managed.assignedSiteIds || []), site.id] },
        req.actor.email
      );
    }
  }
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const detectedCompetitors = store.getCompetitors(site.id).length;
  const toolkit = store.getSiteToolkit(site.id);
  const toolkitLinks = toolkit
    ? buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode)
    : undefined;
  return res.status(201).json({
    ok: true,
    site,
    trackingKey: site.genuisSiteKey,
    trackingSnippet: buildTrackingSnippet(effectiveAppUrl, site.genuisSiteKey),
    gdaScore: site.gdaScore,
    competitorsDetectedCount: detectedCompetitors,
    toolkit,
    toolkitLinks,
  });
});

app.post('/api/sites/:id/verify-tracking', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(req.params.id);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  // WhatsAds & Geniis connected sites bypass script validation automatically
  if (site.sourceProduct === 'whatsads' || site.sourceProduct === 'geniis') {
    const updated = store.markSiteTrackingVerified(site.id, 'bridge_auto', req.actor?.email) || site;
    store.flushSupabaseNow();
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
    store.flushSupabaseNow();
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
      store.flushSupabaseNow();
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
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
  store.flushSupabaseNow();
  return res.json({
    ok: true,
    verified: true,
    reason: check.reason,
    details: check.details,
    site: updatedSite,
  });
});

app.post('/api/sites/:id/ownership-challenge', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  if (!canActorAccessSite(req.actor, req.params.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const method = (['dns', 'html_tag', 'file', 'wordpress', 'oauth'].includes(req.body?.method)
    ? req.body.method
    : 'dns') as 'dns' | 'html_tag' | 'file' | 'wordpress' | 'oauth';
  const challenge = store.createOwnershipChallenge(req.params.id, method);
  if (!challenge) return res.status(404).json({ ok: false, error: 'site_not_found' });
  store.flushSupabaseNow();
  return res.json({ ok: true, challenge });
});

app.delete('/api/sites/:id', requireApiActor('admin'), (req, res) => {
  const archived = store.archiveSiteById(req.params.id);
  if (!archived) return res.status(404).json({ ok: false, error: 'site_not_found' });
  store.flushSupabaseNow();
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
  store.flushSupabaseNow();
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
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, project });
});

app.post('/api/crawl/run', requireApiActor('editor'), requireModulePermission('audits'), requireFeatureEntitlement('crawl_urls_monthly'), auditLimiter, async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const maxUrls = Math.min(15, Math.max(1, Number(req.body?.maxUrls || 6)));
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin) {
    const plan = getActorPlan(req.actor);
    const ent = getActorFeatureEntitlement(req.actor, 'crawl_urls_monthly');
    const crawlLimit =
      ent?.unlimited
        ? 5_000_000
        : typeof ent?.limit === 'number' && ent.limit > 0
          ? ent.limit
          : plan.crawlUrlsPerMonth;
    const allowedIds = getActorAllowedSiteIds(req.actor);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthCrawls = store
      .getCrawlJobs()
      .filter((j) => j.createdAt.startsWith(monthPrefix) && (allowedIds === null || allowedIds.includes(j.siteId)))
      .reduce((acc, j) => acc + (j.pagesCrawled || 0), 0);
    if (crawlLimit > 0 && monthCrawls + maxUrls > crawlLimit) {
      return res.status(403).json({
        ok: false,
        error: 'crawl_quota_exceeded',
        message: `Budget mensuel de crawl dépassé pour le forfait ${plan.name} (${crawlLimit} pages/mois).`,
      });
    }
  }
  try {
    const job = await runMultiPageCrawl(site, maxUrls);
    store.saveCrawlJob(job);
    store.invalidateCache('bootstrap');
    store.flushSupabaseNow();
    return res.json({ ok: true, job });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'crawl_failed' });
  }
});

// ==============================================================================
// Real Express / Technical SEO Audit Engine & Autopilot Workflow
// ==============================================================================
app.post('/api/audit/run', requireApiActor('editor'), requireModulePermission('audits'), auditLimiter, async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const auditType = req.body?.auditType === 'deep' ? 'deep' : 'express';
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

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

    store.invalidateCache('bootstrap');
    store.flushSupabaseNow();
    return res.json({ ok: true, report, site: store.getSiteById(site.id) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'audit_failed' });
  }
});

app.patch('/api/issues/:issueId/status', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const allowed = ['detected', 'previewed', 'pending_approval', 'applied', 'rolled_back'] as const;
  const nextStatus = req.body?.status;
  if (!allowed.includes(nextStatus)) {
    return res.status(400).json({ ok: false, error: 'invalid_fix_status' });
  }
  const parentAudit = store.getAudits().find((a) => a.issues.some((i) => i.id === req.params.issueId));
  if (!parentAudit) return res.status(404).json({ ok: false, error: 'issue_not_found' });
  if (!canActorAccessSite(req.actor, parentAudit.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const updated = store.updateIssueFixStatus(req.params.issueId, nextStatus, req.actor?.email);
  if (!updated) return res.status(404).json({ ok: false, error: 'issue_not_found' });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, issue: updated });
});

// ==============================================================================
// Lightweight RGPD Tracking Script & Collection
// ==============================================================================
app.get('/api/tracking/script.js', (req, res) => {
  const key = String(req.query.key || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const endpoint = `${getEffectiveAppUrl(req)}/api/tracking/collect`;
  const script = `/* GENIUS SEO V1.0 Lightweight RGPD Tracker — 0 intrusive cookies */
(function(){
  var k="${key}"||(document.currentScript&&document.currentScript.getAttribute("data-genius-key"))||"";
  if(!k)return;
  var sid=Math.random().toString(36).slice(2,10);
  function send(name,meta){
    try{
      var payload=JSON.stringify({
        siteKey:k,
        eventName:name||"page_view",
        path:location.pathname||"/",
        referrerHost:document.referrer?(new URL(document.referrer)).hostname:"direct",
        deviceType:window.innerWidth<768?"mobile":window.innerWidth<1024?"tablet":"desktop",
        sessionHint:sid,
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
    sessionHint: z.string().max(40).optional(),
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
  const targetSite = store.getSiteByKey(parsed.data.siteKey);
  if (!targetSite) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  const siteOwner = store
    .getManagedUsers()
    .find((u) => Array.isArray(u.assignedSiteIds) && u.assignedSiteIds.includes(targetSite.id));
  const ownerPlan = siteOwner?.planCode
    ? store.getPlans().find((p) => p.code === siteOwner.planCode) || store.getActivePlan()
    : store.getActivePlan();
  if (ownerPlan.eventsPerMonth > 0) {
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const ownerSiteIds = siteOwner?.assignedSiteIds?.length ? new Set(siteOwner.assignedSiteIds) : new Set([targetSite.id]);
    const monthEvents = store
      .getRollups(undefined, 31)
      .filter((r) => r.day.startsWith(monthPrefix) && ownerSiteIds.has(r.siteId))
      .reduce((acc, r) => acc + (r.pageviews || 0), 0);
    if (monthEvents >= ownerPlan.eventsPerMonth) {
      return res.status(429).json({ ok: false, error: 'monthly_events_quota_exceeded' });
    }
  }
  const result = store.recordTrackingEvent(parsed.data);
  if (!result.ok) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  if (result.becameActive && result.site) {
    dispatchGeniisWebhook('tracking.verified', result.site, {
      trackingKey: result.site.genuisSiteKey,
      firstPath: parsed.data.path,
    }).catch((err) => console.warn('[webhook] tracking.verified failed:', err instanceof Error ? err.message : String(err)));
  }
  return res.status(202).json({
    ok: true,
    duplicate: Boolean(result.duplicate),
    trackingStatus: result.site?.trackingStatus,
  });
});

// Universal Tracker /t.js (< 4 KB gzipped) & Collector POST /v1/collect + /v1/collect/bot + /llms.txt
app.get('/t.js', (req, res) => {
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const key = String(req.query.key || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const site = key ? store.getSiteByKey(key) : undefined;
  const toolkit = site ? store.getSiteToolkit(site.id) : undefined;
  const links = toolkit
    ? buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site?.siteUrl, toolkit.preferredLinkMode)
    : undefined;
  const script = buildUniversalTrackerScript(effectiveAppUrl, key, toolkit, links);
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', toolkit ? 'public, max-age=300' : 'public, max-age=3600');
  return res.send(script);
});

app.get('/survey.js', (req, res) => {
  const key = String(req.query.key || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const script = buildAudienceSurveyScript(getEffectiveAppUrl(req), key);
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.send(script);
});

app.get('/geniis-embed.js', (_req, res) => {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'geniis-embed.js'),
    path.resolve(__dirname, 'public', 'geniis-embed.js'),
    path.resolve(__dirname, '../public', 'geniis-embed.js'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    return res.status(404).type('application/javascript').send('/* geniis-embed.js unavailable */');
  }
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.setHeader('Access-Control-Allow-Origin', '*');
  return res.sendFile(filePath);
});

app.post('/v1/collect', collectLimiter, (req, res) => {
  const schema = z.object({
    siteKey: z.string().min(4).max(80),
    eventName: z.string().min(1).max(40).default('page_view'),
    path: z.string().max(240).default('/'),
    referrerHost: z.string().max(120).optional(),
    deviceType: z.string().max(20).optional(),
    countryCode: z.string().max(4).optional(),
    screenSize: z.string().max(24).optional(),
    browserLang: z.string().max(24).optional(),
    timezone: z.string().max(64).optional(),
    connectionType: z.string().max(24).optional(),
    isWebdriver: z.boolean().optional(),
    scrollDepth: z.number().min(0).max(100).optional(),
    durationSec: z.number().min(0).max(86_400).optional(),
    formHesitationMs: z.number().min(0).max(120_000).optional(),
    internalSearchTerm: z.string().max(120).optional(),
    utmSource: z.string().max(80).optional(),
    utmMedium: z.string().max(80).optional(),
    utmCampaign: z.string().max(100).optional(),
    revenueUsd: z.number().min(0).max(1_000_000).optional(),
    sessionHint: z.string().max(40).optional(),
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
  const siteLookup = store.getSiteByKey(parsed.data.siteKey);
  if (!siteLookup) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  const siteOwner = store
    .getManagedUsers()
    .find((u) => Array.isArray(u.assignedSiteIds) && u.assignedSiteIds.includes(siteLookup.id));
  const ownerPlan = siteOwner?.planCode
    ? store.getPlans().find((p) => p.code === siteOwner.planCode) || store.getActivePlan()
    : store.getActivePlan();
  if (ownerPlan.eventsPerMonth > 0) {
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const ownerSiteIds = siteOwner?.assignedSiteIds?.length ? new Set(siteOwner.assignedSiteIds) : new Set([siteLookup.id]);
    const monthEvents = store
      .getRollups(undefined, 31)
      .filter((r) => r.day.startsWith(monthPrefix) && ownerSiteIds.has(r.siteId))
      .reduce((acc, r) => acc + (r.pageviews || 0), 0);
    if (monthEvents >= ownerPlan.eventsPerMonth) {
      return res.status(429).json({ ok: false, error: 'monthly_events_quota_exceeded' });
    }
  }

  const uaRaw = String(req.headers['user-agent'] || '');
  const signals = parseUserAgentAndHints({
    userAgent: req.headers['user-agent'],
    secChUa: req.headers['sec-ch-ua'],
    secChUaPlatform: req.headers['sec-ch-ua-platform'],
    secChUaMobile: req.headers['sec-ch-ua-mobile'],
    reportedDeviceType: parsed.data.deviceType,
    isWebdriver: parsed.data.isWebdriver,
  });
  const headerLang = String(req.headers['accept-language'] || '').split(',')[0]?.trim().slice(0, 16);
  const browserLang = parsed.data.browserLang || headerLang || undefined;
  const countryCode = parsed.data.countryCode || extractCountryHeader(req.headers) || undefined;
  const ipRaw = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0]?.trim();
  const fingerprintHash = computeDailyFingerprintHash({
    ip: ipRaw,
    userAgent: uaRaw,
    browserLang,
    timezone: parsed.data.timezone,
    siteId: siteLookup.id,
  });

  const result = store.recordTrackingEvent({
    ...parsed.data,
    deviceType: signals.deviceType,
    countryCode,
    browserLang,
    browser: signals.browser,
    os: signals.os,
    deviceModel: signals.deviceModel,
    fingerprintHash,
    trafficKind: signals.trafficKind,
    botName: signals.botName,
  });
  if (!result.ok) return res.status(404).json({ ok: false, error: 'unknown_site_key' });

  if (signals.trafficKind !== 'human' && !result.duplicate) {
    store.recordBotHit({
      siteKey: parsed.data.siteKey,
      userAgent: uaRaw || signals.botName || 'unknown_bot',
      path: parsed.data.path || '/',
      statusCode: 200,
      source: 'tracker_v1_1',
    });
  }

  if (result.becameActive && result.site) {
    dispatchGeniisWebhook('tracking.verified', result.site, {
      trackingKey: result.site.genuisSiteKey,
      firstPath: parsed.data.path,
    }).catch((err) => console.warn('[webhook] tracking.verified failed:', err instanceof Error ? err.message : String(err)));
  }
  return res.status(202).json({
    ok: true,
    duplicate: Boolean(result.duplicate),
    trackingStatus: result.site?.trackingStatus,
    trafficKind: signals.trafficKind,
  });
});

app.post('/v1/collect/survey', collectLimiter, (req, res) => {
  const schema = z.object({
    siteKey: z.string().min(4).max(80),
    ageRange: z.enum(['18-24', '25-34', '35-44', '45-54', '55+']).optional(),
    roleType: z.enum(['individual', 'merchant', 'smb', 'agency', 'enterprise']).optional(),
    goalTag: z.string().max(60).optional(),
    deviceType: z.string().max(20).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || (!parsed.data.ageRange && !parsed.data.roleType && !parsed.data.goalTag)) {
    return res.status(400).json({ ok: false, error: 'invalid_survey' });
  }
  const countryCode = extractCountryHeader(req.headers);
  const saved = store.recordAudienceSurvey({ ...parsed.data, countryCode });
  if (!saved) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  return res.status(201).json({ ok: true, id: saved.id });
});

app.get('/api/analytics/surveys', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId.trim() : undefined;
  if (siteId && !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const allowedIds = getActorAllowedSiteIds(req.actor);
  const responses = store
    .getAudienceSurveys(siteId)
    .filter((r) => allowedIds === null || allowedIds.includes(r.siteId));
  return res.json({ ok: true, responses });
});

app.post('/v1/collect/bot', collectLimiter, (req, res) => {
  const schema = z.object({
    siteKey: z.string().min(4).max(80),
    userAgent: z.string().max(240).optional().default('Unknown/Bot'),
    path: z.string().max(240).default('/'),
    statusCode: z.number().int().min(100).max(599).default(200),
    source: z.string().max(40).default('cloudflare_worker'),
    reason: z.string().max(40).optional(),
    ip: z.string().max(64).optional(), // Accepted for WP plugin compatibility; not persisted raw (GDPR).
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_bot_hit' });
  const ua = (parsed.data.userAgent || '').trim() || 'Unknown/Bot';
  const hit = store.recordBotHit({
    siteKey: parsed.data.siteKey,
    userAgent: ua,
    path: parsed.data.path,
    statusCode: parsed.data.statusCode,
    source: parsed.data.source,
    reason: parsed.data.reason,
  });
  if (!hit) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  return res.status(202).json({ ok: true, botFamily: hit.botFamily, hitId: hit.id });
});

app.get('/llms.txt', (req, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : undefined;
  const site = (siteId ? store.getSiteById(siteId) : undefined) || store.getSites()[0];
  const fallbackAppUrl = getEffectiveAppUrl(req);
  const kwList = site ? store.getKeywords(site.id).slice(0, 8).map((k) => `- ${k.term} (${k.targetUrl})`) : [];
  const body = [
    `# ${site?.siteName || 'GENIUS SEO'}`,
    `> Source officielle vérifiée : ${site?.siteUrl || fallbackAppUrl}`,
    '',
    '## Thématiques & URLs prioritaires',
    ...(kwList.length ? kwList : [`- Accueil (${site?.siteUrl || fallbackAppUrl})`]),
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
app.post('/api/keywords', requireApiActor('editor'), requireModulePermission('searchControl'), (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin) {
    const plan = getActorPlan(req.actor);
    const kwEnt = getActorFeatureEntitlement(req.actor, 'keywords_limit');
    const kwLimit = kwEnt?.unlimited ? 0 : typeof kwEnt?.limit === 'number' && kwEnt.limit > 0 ? kwEnt.limit : plan.keywordsLimit;
    if (kwLimit > 0 && store.getKeywords(site.id).length >= kwLimit) {
      return res.status(403).json({
        ok: false,
        error: 'keywords_quota_exceeded',
        message: `Limite du forfait ${plan.name} atteinte (${kwLimit} mots-clés max).`,
      });
    }
  }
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
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, keyword: kw });
});

app.post('/api/keywords/import', requireApiActor('editor'), requireModulePermission('searchControl'), (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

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
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin) {
    const plan = getActorPlan(req.actor);
    const kwEnt = getActorFeatureEntitlement(req.actor, 'keywords_limit');
    const kwLimit = kwEnt?.unlimited ? 0 : typeof kwEnt?.limit === 'number' && kwEnt.limit > 0 ? kwEnt.limit : plan.keywordsLimit;
    const existingCount = store.getKeywords(site.id).length;
    if (kwLimit > 0 && existingCount >= kwLimit) {
      return res.status(403).json({
        ok: false,
        error: 'keywords_quota_exceeded',
        message: `Limite du forfait ${plan.name} atteinte (${kwLimit} mots-clés max).`,
      });
    }
    if (kwLimit > 0) {
      rowsToImport = rowsToImport.slice(0, Math.max(0, kwLimit - existingCount));
    }
  }
  const result = store.importKeywordsCsv(site.id, rowsToImport);
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, addedCount: result.added.length, ...result });
});

app.post('/api/serp/observe', requireApiActor('editor'), requireModulePermission('searchControl'), (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const observation = store.recordSerpObservation({
    siteId: parsed.data.siteId,
    term: parsed.data.term,
    engine: parsed.data.engine,
    countryCode: parsed.data.countryCode,
    language: parsed.data.language,
    device: parsed.data.device,
    position: parsed.data.position,
  });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, observation });
});

// ==============================================================================
// Backblaze B2 Storage (ZERO media bytes inside Supabase 500 MB database!)
// ==============================================================================
app.post('/api/storage/b2/presign-upload', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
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
    isPublic: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_upload_request' });
  if (parsed.data.siteId && !canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin) {
    const plan = getActorPlan(req.actor);
    const allowedIds = getActorAllowedSiteIds(req.actor);
    const limitBytes = Math.max(1, plan.storageB2Gb || 1) * 1024 * 1024 * 1024;
    const usedBytes = store
      .getB2Assets()
      .filter((a) => allowedIds === null || (a.siteId ? allowedIds.includes(a.siteId) : false))
      .reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
    if (usedBytes + parsed.data.sizeBytes > limitBytes) {
      return res.status(403).json({
        ok: false,
        error: 'storage_quota_exceeded',
        message: `Quota de stockage médias atteint (${plan.storageB2Gb} Go max pour le forfait ${plan.name}).`,
      });
    }
  }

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
          note: 'Fichier déjà présent (empreinte identique) : aucun doublon stocké.',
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
      isPublic: parsed.data.isPublic,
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
    if (store.isAssetPubliclyAccessible(asset)) {
      const nextUrl = presign.publicUrl || `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
      store.setB2AssetPublicUrl(asset.id, nextUrl);
    }

    store.invalidateCache('bootstrap');
    if (store.getSupabaseClient()) {
      store.pushStateToSupabase().catch((syncErr) => {
        console.warn('[Supabase immediate sync warning]', syncErr instanceof Error ? syncErr.message : syncErr);
      });
    }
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
        message: 'Ce format texte n’est pas accepté pour les médias. Envoyez directement le fichier image/vidéo pour compression et enregistrement.',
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

    const rawPurpose = String(req.query.purpose || 'standard');
    const purpose: MediaPurpose =
      rawPurpose === 'logo_light' || rawPurpose === 'logo_dark' || rawPurpose === 'favicon' ? rawPurpose : 'standard';
    const isOfficialPlatformBranding = purpose !== 'standard' && req.query.siteScope !== 'site';
    const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
    if (isOfficialPlatformBranding && !isAdmin) {
      return res.status(403).json({ ok: false, error: 'admin_required_for_platform_branding' });
    }
    const siteId =
      !isOfficialPlatformBranding && typeof req.query.siteId === 'string' && req.query.siteId
        ? req.query.siteId
        : undefined;
    if (siteId && !canActorAccessSite(req.actor, siteId)) {
      return res.status(403).json({ ok: false, error: 'site_access_denied' });
    }
    if (!isAdmin) {
      const plan = getActorPlan(req.actor);
      const allowedIds = getActorAllowedSiteIds(req.actor);
      const limitBytes = Math.max(1, plan.storageB2Gb || 1) * 1024 * 1024 * 1024;
      const usedBytes = store
        .getB2Assets()
        .filter((a) => allowedIds === null || (a.siteId ? allowedIds.includes(a.siteId) : false))
        .reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
      if (usedBytes + rawBuffer.length > limitBytes) {
        return res.status(403).json({
          ok: false,
          error: 'storage_quota_exceeded',
          message: `Quota de stockage médias atteint (${plan.storageB2Gb} Go max pour le forfait ${plan.name}).`,
        });
      }
    }
    const rawPreset = String(req.query.preset || 'balanced');
    const preset: MediaCompressionPreset =
      rawPreset === 'max_economy' || rawPreset === 'high_quality' ? rawPreset : 'balanced';
    const rawClass = String(req.query.classification || (purpose === 'standard' ? 'informative' : 'logo'));
    const classification = (
      ['informative', 'decorative', 'logo', 'product', 'document', 'media'].includes(rawClass)
        ? rawClass
        : 'informative'
    ) as 'informative' | 'decorative' | 'logo' | 'product' | 'document' | 'media';
    const protectOriginal = String(req.query.protectOriginal || 'false') === 'true';
    const explicitIsPublicParam =
      typeof req.query.isPublic === 'string'
        ? req.query.isPublic === 'true'
        : undefined;
    const isPublic =
      purpose !== 'standard'
        ? true
        : explicitIsPublicParam !== undefined
          ? explicitIsPublicParam
          : classification === 'logo' || classification !== 'document';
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
      const cfgNow = getB2Config();
      const existing = store.findB2AssetByHash(org.id, finalHash);
      const existingInSandbox = existing ? Boolean(await readSandboxVaultFile(existing.b2ObjectKey)) : false;
      const existingMisplacedSiteBranding = Boolean(
        existing && isOfficialPlatformBranding && existing.b2ObjectKey.includes('/sites/')
      );
      const existingMissingRemote = Boolean(
        existing &&
          !existingInSandbox &&
          cfgNow.configured &&
          !(await checkB2ObjectExists(existing.b2ObjectKey, existing.b2Bucket))
      );

      if (existing && ((existingInSandbox && cfgNow.configured) || existingMissingRemote || existingMisplacedSiteBranding)) {
        // Ancien envoi absent sur Backblaze, resté en coffre local, ou mal classé sous sites/ → on ré-envoie proprement
        if (!existingMisplacedSiteBranding) {
          store.deleteB2Asset(existing.id);
        }
      } else if (existing) {
        if (isPublic && !existing.isPublic) {
          store.updateB2AssetVisibility(existing.id, true);
        }
        const proxyUrl = `/api/storage/b2/public/${encodeURIComponent(existing.id)}`;
        const publicUrl =
          cfgNow.allowDirectCdnUrl && existing.publicUrl
            ? existing.publicUrl
            : proxyUrl;
        existing.publicUrl = publicUrl;
        return res.json({
          ok: true,
          deduplicated: true,
          configured: cfgNow.configured && !existingInSandbox,
          storedIn: existingInSandbox ? ('local_vault_sandbox' as const) : ('backblaze_b2' as const),
          publicUrl,
          asset: existing,
          compression: {
            originalBytes: effectiveOriginalBytes,
            compressedBytes: existing.sizeBytes,
            savedBytes: Math.max(0, effectiveOriginalBytes - existing.sizeBytes),
            savedPct: effectiveOriginalBytes > 0 ? Number((((effectiveOriginalBytes - existing.sizeBytes) / effectiveOriginalBytes) * 100).toFixed(1)) : 0,
            method: existing.compressionMethod || compressed.compressionMethod,
          },
          note: existingInSandbox
            ? 'Fichier compressé identique présent en coffre local (Backblaze B2 non configuré).'
            : 'Fichier compressé identique déjà présent dans Backblaze B2 (déduplication SHA-256).',
        });
      }

      const uploaded = await uploadBufferToB2({
        organizationId: org.id,
        siteId,
        purpose,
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
        isPublic,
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
      store.setB2AssetPublicUrl(asset.id, resolvedPublicUrl);
      store.invalidateCache('bootstrap');
      if (isOfficialPlatformBranding || classification === 'logo') {
        try {
          await store.pushStateToSupabase();
        } catch (syncErr) {
          console.warn('[Supabase immediate branding sync warning]', syncErr instanceof Error ? syncErr.message : syncErr);
        }
      }

      return res.json({
        ok: true,
        deduplicated: false,
        configured: uploaded.configured,
        storedIn: uploaded.storedIn,
        b2Error: uploaded.b2Error,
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

  const isPublicAsset = store.isAssetPubliclyAccessible(asset);
  if (!isPublicAsset) {
    const resolved = await resolveApiActor(req);
    if (!resolved.ok || !resolved.actor.authenticated) {
      return res.status(403).json({
        ok: false,
        error: 'private_media_requires_auth',
        message: 'Ce média est privé. Authentification requise ou passez le fichier en mode Public.',
      });
    }
    if (!canActorAccessAsset(resolved.actor, { siteId: asset.siteId, isPublic: isPublicAsset }, 'read')) {
      return res.status(403).json({
        ok: false,
        error: 'asset_access_denied',
        message: 'Vous n’avez pas l’autorisation d’accéder à ce média privé.',
      });
    }
  }

  const etag = `"${asset.sha256Hash}"`;
  const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
  if (ifNoneMatch && ifNoneMatch === etag) {
    res.setHeader('ETag', etag);
    res.setHeader(
      'Cache-Control',
      isPublicAsset ? 'public, max-age=86400, stale-while-revalidate=604800' : 'private, no-store'
    );
    return res.status(304).end();
  }

  const safeDownloadName = sanitizeFilename(asset.filename || 'media');
  const forceDownload = req.query.download === '1';

  res.setHeader('ETag', etag);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Cache-Control',
    isPublicAsset ? 'public, max-age=86400, stale-while-revalidate=604800' : 'private, no-store'
  );
  res.setHeader(
    'Content-Disposition',
    `${forceDownload ? 'attachment' : 'inline'}; filename="${safeDownloadName}"`
  );
  if (isPublicAsset) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  } else {
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  }

  const cfg = getB2Config();
  let lastB2ReadErr = '';
  let isNoSuchKey = false;
  if (cfg.configured) {
    try {
      const b2Stream = await fetchB2ObjectForDelivery(asset.b2ObjectKey, asset.b2Bucket);
      if (b2Stream) {
        res.setHeader('Content-Type', asset.mimeType || b2Stream.contentType || 'application/octet-stream');
        if (b2Stream.contentLength) {
          res.setHeader('Content-Length', String(b2Stream.contentLength));
        }
        b2Stream.stream.on('error', () => {
          if (!res.headersSent) res.status(502).send('Upstream Backblaze B2 read error');
          else res.end();
        });
        req.on('close', () => {
          b2Stream.stream.destroy();
        });
        return b2Stream.stream.pipe(res);
      }
    } catch (b2ReadErr) {
      const awsErr = b2ReadErr as { name?: string; Code?: string; message?: string; $metadata?: { httpStatusCode?: number } };
      const code = awsErr?.Code || awsErr?.name || '';
      const status = awsErr?.$metadata?.httpStatusCode;
      isNoSuchKey = code === 'NoSuchKey' || status === 404;
      lastB2ReadErr = [code, status ? `HTTP ${status}` : '', awsErr?.message].filter(Boolean).join(' · ');

      if (isNoSuchKey) {
        const recovered = await findB2ObjectByBasename(path.basename(asset.b2ObjectKey), asset.b2Bucket);
        if (recovered) {
          asset.b2Bucket = recovered.bucket;
          asset.b2ObjectKey = recovered.key;
          try {
            const retryStream = await fetchB2ObjectForDelivery(recovered.key, recovered.bucket);
            if (retryStream) {
              res.setHeader('Content-Type', asset.mimeType || retryStream.contentType || 'application/octet-stream');
              if (retryStream.contentLength) {
                res.setHeader('Content-Length', String(retryStream.contentLength));
              }
              retryStream.stream.on('error', () => {
                if (!res.headersSent) res.status(502).send('Upstream Backblaze B2 read error');
                else res.end();
              });
              req.on('close', () => {
                retryStream.stream.destroy();
              });
              return retryStream.stream.pipe(res);
            }
          } catch {
            // Fall through to sandbox/fallback below
          }
        }
      } else {
        console.warn('[B2 Public Proxy Read Error]', asset.id, asset.b2Bucket, asset.b2ObjectKey, lastB2ReadErr);
      }
    }
  }

  const sandboxBuf = await readSandboxVaultFile(asset.b2ObjectKey);
  if (sandboxBuf) {
    res.setHeader('Content-Type', asset.mimeType || 'application/octet-stream');
    res.setHeader('Content-Length', String(sandboxBuf.length));
    return res.send(sandboxBuf);
  }

  const isBrandingAsset = asset.classification === 'logo' || /^Branding\b/i.test(asset.altText || '');
  if ((isNoSuchKey || !cfg.configured) && isBrandingAsset) {
    const fallbackIconPath = path.resolve(process.cwd(), 'public', 'icon.svg');
    if (fs.existsSync(fallbackIconPath)) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('X-B2-Fallback', 'missing_remote_object');
      res.removeHeader('ETag');
      return res.sendFile(fallbackIconPath);
    }
  }

  if (lastB2ReadErr) {
    res.setHeader('X-B2-Read-Error', lastB2ReadErr.slice(0, 180));
  }
  return res.status(404).send(lastB2ReadErr ? `Media object error: ${lastB2ReadErr}` : 'Media object unavailable');
});

app.get('/api/storage/b2/health', requireApiActor('viewer'), async (req, res) => {
  const status = await checkB2Connectivity(getEffectiveAppUrl(req));
  return res.json(status);
});

function canActorAccessAsset(actor: AuthenticatedRequest['actor'], asset: { siteId?: string; isPublic?: boolean }, mode: 'read' | 'write'): boolean {
  if (!actor) return false;
  if (actor.role === 'owner' || actor.role === 'admin') return true;
  if (mode === 'read' && asset.isPublic) return true;
  if (!asset.siteId) {
    return mode === 'read' && Boolean(asset.isPublic);
  }
  return canActorAccessSite(actor, asset.siteId);
}

app.get('/api/storage/b2/download/:assetId', requireApiActor('viewer'), async (req: AuthenticatedRequest, res) => {
  const asset = store.getB2Assets().find((a) => a.id === req.params.assetId);
  if (!asset) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  const isPublicAsset = store.isAssetPubliclyAccessible(asset);
  if (!canActorAccessAsset(req.actor, { siteId: asset.siteId, isPublic: isPublicAsset }, 'read')) {
    return res.status(403).json({ ok: false, error: 'asset_access_denied' });
  }
  const proxyUrl = `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
  if (isPublicAsset) {
    return res.json({
      ok: true,
      asset,
      configured: getB2Config().configured,
      downloadUrl: proxyUrl,
      viaCdn: false,
      b2ConfigConfigured: getB2Config().configured,
    });
  }
  const result = await createPresignedB2Download(asset.b2ObjectKey, asset.b2Bucket);
  return res.json({
    ok: true,
    asset,
    ...result,
    downloadUrl: result.downloadUrl || proxyUrl,
    b2ConfigConfigured: getB2Config().configured,
  });
});

app.patch('/api/storage/b2/:assetId/visibility', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getB2Assets().find((a) => a.id === req.params.assetId);
  if (!existing) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  if (!canActorAccessAsset(req.actor, { siteId: existing.siteId }, 'write')) {
    return res.status(403).json({ ok: false, error: 'asset_access_denied' });
  }
  const schema = z.object({ isPublic: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_visibility' });
  const asset = store.updateB2AssetVisibility(req.params.assetId, parsed.data.isPublic);
  if (!asset) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({
    ok: true,
    asset,
    publicUrl: `/api/storage/b2/public/${encodeURIComponent(asset.id)}`,
  });
});

app.delete('/api/storage/b2/:assetId', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const existing = store.getB2Assets().find((a) => a.id === req.params.assetId);
  if (!existing) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  if (!canActorAccessAsset(req.actor, { siteId: existing.siteId }, 'write')) {
    return res.status(403).json({ ok: false, error: 'asset_access_denied' });
  }
  const removed = store.deleteB2Asset(req.params.assetId);
  if (!removed) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  const remote = await deleteB2Object(removed.b2ObjectKey, removed.b2Bucket);
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, deletedId: removed.id, ...remote });
});

app.patch('/api/storage/b2/:assetId/alt', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getB2Assets().find((a) => a.id === req.params.assetId);
  if (!existing) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  if (!canActorAccessAsset(req.actor, { siteId: existing.siteId }, 'write')) {
    return res.status(403).json({ ok: false, error: 'asset_access_denied' });
  }
  const altText = String(req.body?.altText || '');
  const updated = store.updateB2AssetAlt(req.params.assetId, altText);
  if (!updated) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, asset: updated });
});

app.patch('/api/storage/b2/:assetId/media-meta', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getB2Assets().find((a) => a.id === req.params.assetId);
  if (!existing) return res.status(404).json({ ok: false, error: 'asset_not_found' });
  if (!canActorAccessAsset(req.actor, { siteId: existing.siteId }, 'write')) {
    return res.status(403).json({ ok: false, error: 'asset_access_denied' });
  }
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
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, asset });
});

// ==============================================================================
// Phase 2/3 — Official Google OAuth 2.0 (GA4 & Search Console) + Bing Webmaster
// ==============================================================================
app.get('/api/connectors/status', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const actorKey = req.actor?.userId || req.actor?.email || 'local';
  return res.json({ ok: true, ...getConnectorsStatus(getEffectiveAppUrl(req), actorKey) });
});

app.get('/api/connectors/google/:service/authorize', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const service = req.params.service;
  if (service !== 'ga4' && service !== 'gsc') {
    return res.status(400).json({ ok: false, error: 'invalid_google_service' });
  }
  const actorKey = req.actor?.userId || req.actor?.email || 'local';
  const result = createGoogleAuthorizeUrl(service as GoogleService, getEffectiveAppUrl(req), actorKey);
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

app.post('/api/connectors/google/:service/disconnect', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const service = req.params.service;
  if (service !== 'ga4' && service !== 'gsc') {
    return res.status(400).json({ ok: false, error: 'invalid_google_service' });
  }
  const actorKey = req.actor?.userId || req.actor?.email || 'local';
  await disconnectGoogleConnector(service as GoogleService, actorKey);
  return res.json({ ok: true, status: getConnectorsStatus(getEffectiveAppUrl(req), actorKey) });
});

app.post('/api/connectors/ga4/report', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.body?.siteId === 'string' ? req.body.siteId : '';
  if (siteId && !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const actorKey = req.actor?.userId || req.actor?.email || 'local';
  const propertyId = String(req.body?.propertyId || '');
  const result = await fetchGa4Report(propertyId, actorKey);
  return res.status(result.ok ? 200 : result.status).json(result);
});

app.post('/api/connectors/gsc/report', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.body?.siteId === 'string' ? req.body.siteId : '';
  if (siteId && !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const actorKey = req.actor?.userId || req.actor?.email || 'local';
  const siteUrl = String(req.body?.siteUrl || '');
  const result = await fetchSearchConsoleReport(siteUrl, actorKey);
  return res.status(result.ok ? 200 : result.status).json(result);
});

app.post('/api/connectors/bing/report', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.body?.siteId === 'string' ? req.body.siteId : '';
  if (siteId && !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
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

app.get('/api/audit/:auditId/export', requireApiActor('viewer'), requireModulePermission('exports'), requireFeatureEntitlement('data_exports'), (req: AuthenticatedRequest, res) => {
  const audit = store.getAudits().find((a) => a.id === req.params.auditId);
  if (!audit) return res.status(404).json({ ok: false, error: 'audit_not_found' });
  if (!canActorAccessSite(req.actor, audit.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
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
app.post('/api/ai/chat', requireApiActor('editor'), requireFeatureEntitlement('ai_copilot_assistant', { allowCreditsUnlock: true }), aiLimiter, async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const question = String(req.body?.question || '').trim();
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  if (!question) return res.status(400).json({ ok: false, error: 'empty_question' });

  const allowedIds = getActorAllowedSiteIds(req.actor);
  const fallbackSite = allowedIds === null ? store.getSites(false)[0] : store.getSiteById(allowedIds[0] || '');
  const site = siteId ? store.getSiteById(siteId) : fallbackSite;
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const ent = getActorFeatureEntitlement(req.actor, 'ai_copilot_assistant');
  const matrixCost = store.getPricingMatrix().actionCosts.find((a) => a.id === 'copilot_chat');
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  const cost = isAdmin
    ? 0
    : typeof ent?.creditsCost === 'number' && ent.creditsCost > 0
      ? ent.creditsCost
      : matrixCost?.enabled && !matrixCost.freeIncluded
        ? matrixCost.creditsCost
        : ent?.allowed && ent?.creditsCost === 0
          ? 0
          : 5;
  if (cost > 0 && store.getActorCreditsBalance(req.actor?.email) < cost) {
    return res.status(402).json({ ok: false, error: 'insufficient_credits', requiredCredits: cost });
  }
  const tx = cost > 0 ? store.chargeCredits('Assistant IA SEO — Analyse transversale', cost, 'gemini-helium', req.actor?.email) : { id: 'ctx_free' };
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
      creditsCharged: cost,
      refunded: false,
      confidence: result.confidence,
    });
    store.invalidateCache('bootstrap');
    return res.json({ ok: true, ...result, creditTx: tx, creditsBalance: store.getActorCreditsBalance(req.actor?.email) });
  } catch (err) {
    // Idempotent refund on technical failure per Cahier des charges §28
    store.refundCredits(tx.id, req.actor?.email);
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
      creditsBalance: store.getActorCreditsBalance(req.actor?.email),
    });
  }
});

// ==============================================================================
// Sovereign Internal Copilot (Zero-Hallucination, Multi-Tenant, Voice & Actions)
// ==============================================================================
function buildCopilotActorInfo(actor: AuthenticatedRequest['actor']): CopilotActorInfo {
  const role = actor?.role || 'viewer';
  const isAdmin = role === 'admin' || role === 'owner';
  const isAgency = role === 'agency';
  const ownerKey = String(actor?.email || actor?.userId || 'anonymous').trim().toLowerCase();
  return {
    ownerKey,
    userId: actor?.userId,
    email: actor?.email,
    role,
    isAdmin,
    isAgency,
    allowedSiteIds: getActorAllowedSiteIds(actor),
    plan: getActorPlan(actor),
    creditsBalance: store.getActorCreditsBalance(actor?.email),
  };
}

function sendCompressedCopilotJson(req: Request, res: Response, payload: unknown) {
  const jsonText = JSON.stringify(payload);
  const acceptEnc = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (acceptEnc.includes('gzip') && Buffer.byteLength(jsonText, 'utf8') > 1024) {
    try {
      const gz = zlib.gzipSync(jsonText, { level: 6 });
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.send(gz);
    } catch {
      // fallback to standard JSON
    }
  }
  return res.json(payload);
}

app.get('/api/copilot/events', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const copilotEnt = getActorFeatureEntitlement(req.actor, 'ai_copilot_assistant');
  if (copilotEnt && !copilotEnt.allowed && !copilotEnt.canUnlockWithCredits) {
    return res.status(403).json({
      ok: false,
      error: 'feature_not_in_plan',
      featureKey: 'ai_copilot_assistant',
      message: copilotEnt.reasonFr || 'L’assistant IA Copilot n’est pas activé sur votre forfait actuel.',
    });
  }
  const info = buildCopilotActorInfo(req.actor);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const unsubscribe = subscribeCopilotEvents(info.ownerKey, (ev) => {
    try {
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    } catch {
      // ignore closed socket
    }
  });
  const keepalive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepalive);
    }
  }, 30_000);

  req.on('close', () => {
    clearInterval(keepalive);
    unsubscribe();
  });
});

// ==============================================================================
// Unified Persistent & Real-Time Synchronized Notifications API
// ==============================================================================
const ALLOWED_NOTIFICATION_TONES = new Set<AppNotificationTone>(['success', 'info', 'warning', 'error']);
const ALLOWED_NOTIFICATION_CATEGORIES = new Set<AppNotificationCategory>([
  'system',
  'admin',
  'site',
  'audit',
  'seo',
  'billing',
  'agency',
  'account',
  'security',
  'sync',
]);

function getNotificationActorKey(actor: AuthenticatedRequest['actor']): {
  ownerKey: string;
  role: string;
  isAdmin: boolean;
} {
  const role = actor?.role || 'viewer';
  const isAdmin = role === 'admin' || role === 'owner';
  const ownerKey = String(actor?.email || actor?.userId || '').trim().toLowerCase();
  return { ownerKey, role, isAdmin };
}

function recordServerNotification(input: {
  ownerKey: string;
  scope?: AppNotificationScope;
  tone: AppNotificationTone;
  category: AppNotificationCategory;
  title: string;
  message: string;
  sourceAction?: string;
  siteId?: string;
  dedupeKey?: string;
}) {
  const { record, created } = store.addNotification(input);
  if (created) {
    emitNotificationEvent(
      { type: 'notification:created', notification: record, ts: Date.now() },
      { ownerKey: record.ownerKey, scope: record.scope }
    );
  }
  return { record, created };
}

app.get('/api/notifications', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const { ownerKey, role } = getNotificationActorKey(req.actor);
  if (!ownerKey) {
    return res.status(401).json({ ok: false, error: 'auth_required' });
  }
  const limitRaw = Number(req.query.limit || 80);
  const since = typeof req.query.since === 'string' ? req.query.since.trim() : undefined;
  const { notifications, unreadCount } = store.getNotificationsForActor(ownerKey, role, {
    limit: Number.isFinite(limitRaw) ? limitRaw : 80,
    since,
  });
  const infra = store.getInfrastructureMetrics();
  return res.json({
    ok: true,
    notifications,
    unreadCount,
    syncedAt: new Date().toISOString(),
    storageMode: infra.storageMode,
  });
});

app.get('/api/notifications/events', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const { ownerKey, isAdmin } = getNotificationActorKey(req.actor);
  if (!ownerKey) {
    return res.status(401).json({ ok: false, error: 'auth_required' });
  }
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const unsubscribe = subscribeNotifications(ownerKey, isAdmin, (event: NotificationStreamEvent) => {
    try {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch {
      // socket closed
    }
  });
  const keepalive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepalive);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(keepalive);
    unsubscribe();
  });
});

app.post('/api/notifications', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const { ownerKey, isAdmin } = getNotificationActorKey(req.actor);
  if (!ownerKey) {
    return res.status(401).json({ ok: false, error: 'auth_required' });
  }
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
  const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
  if (!rawMessage) {
    return res.status(400).json({ ok: false, error: 'message_required' });
  }
  const rawTone = typeof body.tone === 'string' ? (body.tone.trim().toLowerCase() as AppNotificationTone) : 'info';
  const tone: AppNotificationTone = ALLOWED_NOTIFICATION_TONES.has(rawTone) ? rawTone : 'info';
  const rawCat =
    typeof body.category === 'string'
      ? (body.category.trim().toLowerCase() as AppNotificationCategory)
      : 'system';
  const category: AppNotificationCategory = ALLOWED_NOTIFICATION_CATEGORIES.has(rawCat) ? rawCat : 'system';
  const requestedScope =
    typeof body.scope === 'string' ? (body.scope.trim().toLowerCase() as AppNotificationScope) : 'user';
  const scope: AppNotificationScope =
    isAdmin && (requestedScope === 'admin' || requestedScope === 'global') ? requestedScope : 'user';

  const { record, created } = recordServerNotification({
    ownerKey,
    scope,
    tone,
    category,
    title: rawTitle || (tone === 'success' ? 'Confirmation' : tone === 'error' ? 'Erreur' : tone === 'warning' ? 'Attention' : 'Information'),
    message: rawMessage.slice(0, 400),
    sourceAction: typeof body.sourceAction === 'string' ? body.sourceAction.slice(0, 80) : undefined,
    siteId: typeof body.siteId === 'string' ? body.siteId.slice(0, 80) : undefined,
    dedupeKey: typeof body.dedupeKey === 'string' ? body.dedupeKey.slice(0, 140) : undefined,
  });

  return res.status(created ? 201 : 200).json({ ok: true, notification: record, created });
});

app.patch('/api/notifications/:id/read', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const { ownerKey, role } = getNotificationActorKey(req.actor);
  if (!ownerKey) {
    return res.status(401).json({ ok: false, error: 'auth_required' });
  }
  const id = String(req.params.id || '').trim();
  const updated = store.markNotificationRead(id, ownerKey, role);
  if (!updated) {
    return res.status(404).json({ ok: false, error: 'notification_not_found' });
  }
  emitNotificationEvent(
    { type: 'notification:read', id, ownerKey, ts: Date.now() },
    { ownerKey, scope: 'user' }
  );
  return res.json({ ok: true, notification: updated });
});

app.post('/api/notifications/read-all', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const { ownerKey, role } = getNotificationActorKey(req.actor);
  if (!ownerKey) {
    return res.status(401).json({ ok: false, error: 'auth_required' });
  }
  const count = store.markAllNotificationsRead(ownerKey, role);
  emitNotificationEvent(
    { type: 'notification:all_read', ownerKey, ts: Date.now() },
    { ownerKey, scope: 'user' }
  );
  return res.json({ ok: true, updatedCount: count });
});

app.delete('/api/notifications/:id', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const { ownerKey, role } = getNotificationActorKey(req.actor);
  if (!ownerKey) {
    return res.status(401).json({ ok: false, error: 'auth_required' });
  }
  const id = String(req.params.id || '').trim();
  const ok = store.dismissNotification(id, ownerKey, role);
  if (!ok) {
    return res.status(404).json({ ok: false, error: 'notification_not_found' });
  }
  emitNotificationEvent(
    { type: 'notification:deleted', id, ownerKey, ts: Date.now() },
    { ownerKey, scope: 'user' }
  );
  return res.json({ ok: true });
});

app.delete('/api/notifications', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const { ownerKey, role } = getNotificationActorKey(req.actor);
  if (!ownerKey) {
    return res.status(401).json({ ok: false, error: 'auth_required' });
  }
  const count = store.clearNotifications(ownerKey, role);
  emitNotificationEvent(
    { type: 'notification:cleared', ownerKey, ts: Date.now() },
    { ownerKey, scope: 'user' }
  );
  return res.json({ ok: true, clearedCount: count });
});

app.get('/api/copilot/state', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const info = buildCopilotActorInfo(req.actor);
  const lite = req.query.lite === '1' || req.query.lite === 'true';
  const mode: 'full' | 'lite' = lite ? 'lite' : 'full';
  const ifNoneMatch = typeof req.headers['if-none-match'] === 'string' ? req.headers['if-none-match'].trim() : '';
  const cachedEtag = getOwnerStateEtag(info.ownerKey, mode);
  if (ifNoneMatch && cachedEtag && ifNoneMatch === cachedEtag) {
    res.setHeader('ETag', cachedEtag);
    res.setHeader('Cache-Control', 'private, max-age=15');
    return res.status(304).end();
  }

  const sessions = lite ? [] : store.getCopilotSessions(info.ownerKey, 'workspace');
  const sessionSummaries = store.getCopilotSessionSummaries(info.ownerKey, 'workspace');
  const permissions = store.getCopilotPermissions(info.ownerKey);
  const allowedSet = info.allowedSiteIds === null ? null : new Set(info.allowedSiteIds);
  const scopedSites = store.getSites(false).filter((s) => !allowedSet || allowedSet.has(s.id));
  const criticalCount = scopedSites.reduce((sum, s) => sum + (s.criticalIssuesCount || 0), 0);
  const pendingIncidents = scopedSites.reduce(
    (sum, s) => sum + store.getRecoveryIncidents(s.id).filter((i) => i.status !== 'closed').length,
    0
  );
  const alertsCount = criticalCount + pendingIncidents;
  const sigSource = JSON.stringify({
    owner: info.ownerKey,
    mode,
    cnt: sessionSummaries.length,
    sSig: sessionSummaries.map((s) => `${s.id}:${s.updatedAt}:${s.messageCount}`),
    perms: permissions,
    alertsCount,
    criticalCount,
  });
  const etag = `W/"cop_${crypto.createHash('sha1').update(sigSource).digest('hex').slice(0, 16)}"`;
  setOwnerStateEtag(info.ownerKey, etag, mode);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, max-age=15');
  if (ifNoneMatch && ifNoneMatch === etag) {
    return res.status(304).end();
  }
  return sendCompressedCopilotJson(req, res, {
    ok: true,
    brandName: 'Genuis Copilot',
    mode,
    sessions,
    sessionSummaries,
    permissions,
    alertsCount,
    criticalCount,
    etag,
  });
});

app.get('/api/copilot/sessions/:id', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const info = buildCopilotActorInfo(req.actor);
  const sessionId = String(req.params.id || '').trim();
  if (!sessionId) return res.status(400).json({ ok: false, error: 'missing_session_id' });
  const since = typeof req.query.since === 'string' && req.query.since.trim() ? req.query.since.trim() : undefined;
  const ifNoneMatch = typeof req.headers['if-none-match'] === 'string' ? req.headers['if-none-match'].trim() : '';
  const cachedEtag = getSessionDeltaEtag(info.ownerKey, sessionId, since || '');
  if (ifNoneMatch && cachedEtag && ifNoneMatch === cachedEtag) {
    res.setHeader('ETag', cachedEtag);
    res.setHeader('Cache-Control', 'private, max-age=10');
    return res.status(304).end();
  }
  const delta = store.getCopilotSessionDelta(sessionId, info.ownerKey, since);
  if (!delta) return res.status(404).json({ ok: false, error: 'session_not_found' });
  const sigSource = `${delta.session.id}:${delta.session.updatedAt}:${delta.totalMessages}:${delta.session.messages.length}`;
  const etag = `W/"ses_${crypto.createHash('sha1').update(sigSource).digest('hex').slice(0, 16)}"`;
  setSessionDeltaEtag(info.ownerKey, sessionId, since || '', etag);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, max-age=10');
  if (ifNoneMatch && ifNoneMatch === etag) {
    return res.status(304).end();
  }
  return sendCompressedCopilotJson(req, res, {
    ok: true,
    session: delta.session,
    totalMessages: delta.totalMessages,
    isDelta: Boolean(since),
    etag,
  });
});

app.get('/api/copilot/cache-stats', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const role = req.actor?.role;
  if (role !== 'admin' && role !== 'owner') {
    return res.status(403).json({ ok: false, error: 'admin_required' });
  }
  return res.json({ ok: true, cache: getCopilotCacheMetrics(store.getCopilotSessionsStats()) });
});

app.put('/api/copilot/permissions', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    readAnalytics: z.boolean().optional(),
    readSearch: z.boolean().optional(),
    readKeywords: z.boolean().optional(),
    readAudits: z.boolean().optional(),
    readRepairs: z.boolean().optional(),
    readAgency: z.boolean().optional(),
    proposeActions: z.boolean().optional(),
    executeSiteCreate: z.boolean().optional(),
    executeAuditCrawl: z.boolean().optional(),
    executeKeywords: z.boolean().optional(),
    executeRepairs: z.boolean().optional(),
    autoNavigate: z.boolean().optional(),
    autoReadVoice: z.boolean().optional(),
    voiceSpeed: z.number().min(0.8).max(1.5).optional(),
    visualGuideEnabled: z.boolean().optional(),
    dismissedGuides: z.array(z.string().max(60)).max(40).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_permissions' });
  const info = buildCopilotActorInfo(req.actor);
  const permissions = store.updateCopilotPermissions(info.ownerKey, parsed.data);
  invalidateCopilotOwnerCache(info.ownerKey);
  return res.json({ ok: true, permissions });
});

app.get('/api/copilot/briefing', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const info = buildCopilotActorInfo(req.actor);
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : undefined;
  const rawLang = typeof req.query.lang === 'string' ? req.query.lang : 'fr';
  const lang = normalizeCopilotLang(rawLang, 'fr');
  const briefing = buildCopilotBriefing({ actor: info, siteId, lang });
  const sig = `${info.ownerKey}:${briefing.siteId || 'none'}:${lang}:${briefing.alertsCount}:${briefing.criticalCount}:${briefing.writtenSummary}`;
  const etag = `W/"brf_${crypto.createHash('sha1').update(sig).digest('hex').slice(0, 16)}"`;
  const ifNoneMatch = typeof req.headers['if-none-match'] === 'string' ? req.headers['if-none-match'].trim() : '';
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, max-age=30');
  if (ifNoneMatch && ifNoneMatch === etag) {
    return res.status(304).end();
  }
  return res.json({ ok: true, briefing, etag });
});

app.post('/api/copilot/chat', requireApiActor('viewer'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    sessionId: z.string().max(120).optional(),
    siteId: z.string().max(120).optional(),
    activeView: z.string().max(60).optional(),
    message: z.string().min(1).max(2000),
    lang: z.string().max(8).optional().default('fr'),
    lockedLang: z.string().max(8).optional(),
    clientMsgId: z.string().max(100).optional(),
    tone: z.enum(['simple', 'expert']).default('simple'),
    inputKind: z.enum(['text', 'voice']).default('text'),
    currency: z.string().min(3).max(8).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_copilot_message' });
  const info = buildCopilotActorInfo(req.actor);
  const now = new Date().toISOString();

  // Idempotency guard: prevent duplicate messages on network retry / double-click
  const clientMsgId = parsed.data.clientMsgId?.trim();
  const idemKey = clientMsgId ? `${info.ownerKey}:${clientMsgId}` : '';
  if (idemKey) {
    const cachedResponse = copilotIdempotencyCache.get(idemKey) as Record<string, unknown> | undefined;
    if (cachedResponse) {
      return res.json({ ...cachedResponse, deduplicated: true });
    }
  }

  const existing = parsed.data.sessionId
    ? store.getCopilotSessionById(parsed.data.sessionId, info.ownerKey)
    : undefined;

  const uiLang = normalizeCopilotLang(parsed.data.lang, 'fr');
  const rawLocked = parsed.data.lockedLang;
  const resolvedLockedLang: CopilotLang | 'auto' | undefined =
    rawLocked === 'auto'
      ? 'auto'
      : rawLocked
        ? normalizeCopilotLang(rawLocked, uiLang)
        : existing?.lockedLang;

  const userMsg = {
    id: `usr_${crypto.randomBytes(5).toString('hex')}`,
    role: 'user' as const,
    text: parsed.data.message.trim(),
    inputKind: parsed.data.inputKind,
    tone: parsed.data.tone,
    createdAt: now,
  };

  const reply = generateCopilotReply({
    actor: info,
    message: parsed.data.message.trim(),
    lang: uiLang,
    tone: parsed.data.tone,
    activeSiteId: parsed.data.siteId,
    activeView: parsed.data.activeView,
    inputKind: parsed.data.inputKind,
    currency: parsed.data.currency,
    previousLang: existing?.preferredReplyLang,
    lockedLang: resolvedLockedLang,
    contextMemory: existing?.contextMemory,
    recentMessages: existing?.messages,
    appBaseUrl: getEffectiveAppUrl(req),
  });

  const { assistantMessage, siteContextId, detectedLang, contextMemory, autoResolvePendingAction } = reply;

  const sessionId = existing?.id || `cop_${crypto.randomBytes(6).toString('hex')}`;
  const title = existing?.title || parsed.data.message.trim().slice(0, 48);
  let session = store.upsertCopilotSession({
    id: sessionId,
    ownerKey: info.ownerKey,
    scope: 'workspace',
    siteId: siteContextId || parsed.data.siteId || existing?.siteId,
    title,
    tone: parsed.data.tone,
    preferredReplyLang: detectedLang,
    lockedLang: resolvedLockedLang,
    contextMemory,
    messages: [...(existing?.messages || []), userMsg, assistantMessage],
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });
  invalidateCopilotOwnerCache(info.ownerKey);

  // Instant multi-turn resolution when user replies "oui/ok/yes/sí/ja/نعم" or "non/no/cancel/nein/لا"
  if (autoResolvePendingAction) {
    const actionId = autoResolvePendingAction.actionId;
    const found = store.findCopilotPendingAction(info.ownerKey, actionId);
    if (found && found.action.status === 'pending') {
      if (autoResolvePendingAction.decision === 'cancel') {
        const updatedAction = store.updateCopilotPendingAction(info.ownerKey, actionId, {
          status: 'cancelled',
          resultSummary: assistantMessage.text,
        });
        const refreshed = store.getCopilotSessionById(session.id, info.ownerKey) || session;
        invalidateCopilotOwnerCache(info.ownerKey);
        const cancelPayload = {
          ok: true,
          session: refreshed,
          userMessage: userMsg,
          assistantMessage,
          action: updatedAction,
          autoResolved: 'cancelled',
        };
        if (idemKey) copilotIdempotencyCache.set(idemKey, cancelPayload);
        return res.json(cancelPayload);
      }

      const exec = await executeConfirmedCopilotAction({
        actor: info,
        action: found.action,
        lang: detectedLang,
      });
      const updatedAction = store.updateCopilotPendingAction(info.ownerKey, actionId, {
        status: exec.ok ? 'executed' : 'failed',
        resultSummary: exec.resultSummary,
        errorMessage: exec.error,
        targetSiteId: exec.targetSiteId,
        targetView: exec.targetView,
        directLinkLabel: exec.directLinkLabel,
      });
      const resultMsg = {
        id: `res_${crypto.randomBytes(5).toString('hex')}`,
        role: 'assistant' as const,
        text: exec.resultSummary,
        spokenSummary: exec.spokenSummary,
        veracity: exec.ok ? ('measured' as const) : ('not_measured' as const),
        detectedLang,
        dir: isRtlLang(detectedLang) ? ('rtl' as const) : ('ltr' as const),
        navigationHint: {
          view: exec.targetView,
          siteId: exec.targetSiteId,
          label: exec.directLinkLabel,
        },
        brandName: 'Genuis Copilot',
        createdAt: new Date().toISOString(),
      };
      const refreshed = store.getCopilotSessionById(session.id, info.ownerKey) || session;
      session = store.upsertCopilotSession({
        ...refreshed,
        siteId: exec.targetSiteId || refreshed.siteId,
        preferredReplyLang: detectedLang,
        lockedLang: resolvedLockedLang,
        contextMemory: {
          ...contextMemory,
          lastSiteId: exec.targetSiteId || contextMemory.lastSiteId,
          lastModule: exec.targetView || contextMemory.lastModule,
          lastActionType: found.action.type,
        },
        messages: [...refreshed.messages, resultMsg],
      });
      invalidateCopilotOwnerCache(info.ownerKey);
      const perms = store.getCopilotPermissions(info.ownerKey);
      const execPayload = {
        ok: exec.ok,
        session,
        userMessage: userMsg,
        assistantMessage: resultMsg,
        action: updatedAction,
        navigation: {
          view: exec.targetView,
          siteId: exec.targetSiteId,
          label: exec.directLinkLabel,
        },
        autoNavigate: exec.ok && perms.autoNavigate,
        autoResolved: exec.ok ? 'executed' : 'failed',
        error: exec.error,
      };
      if (idemKey) copilotIdempotencyCache.set(idemKey, execPayload);
      return res.json(execPayload);
    }
  }

  const responsePayload = {
    ok: true,
    session,
    userMessage: userMsg,
    assistantMessage,
  };
  if (idemKey) copilotIdempotencyCache.set(idemKey, responsePayload);
  return res.json(responsePayload);
});

app.post('/api/copilot/actions/:actionId/confirm', requireApiActor('viewer'), async (req: AuthenticatedRequest, res) => {
  const actionId = String(req.params.actionId || '').trim();
  const info = buildCopilotActorInfo(req.actor);
  const found = store.findCopilotPendingAction(info.ownerKey, actionId);
  if (!found) {
    return res.status(404).json({ ok: false, error: 'action_not_found' });
  }
  const fullLang = normalizeCopilotLang(
    req.body?.lang || found.session.preferredReplyLang,
    'fr'
  );
  if (found.action.status !== 'pending') {
    return res.json({
      ok: true,
      alreadyResolved: true,
      action: found.action,
      session: found.session,
    });
  }

  const exec = await executeConfirmedCopilotAction({
    actor: info,
    action: found.action,
    lang: fullLang,
  });

  const updatedAction = store.updateCopilotPendingAction(info.ownerKey, actionId, {
    status: exec.ok ? 'executed' : 'failed',
    resultSummary: exec.resultSummary,
    errorMessage: exec.error,
    targetSiteId: exec.targetSiteId,
    targetView: exec.targetView,
    directLinkLabel: exec.directLinkLabel,
  });

  const refreshedSession = store.getCopilotSessionById(found.session.id, info.ownerKey);
  const replyLang = refreshedSession?.preferredReplyLang || fullLang;
  const resultMsg = {
    id: `res_${crypto.randomBytes(5).toString('hex')}`,
    role: 'assistant' as const,
    text: exec.resultSummary,
    spokenSummary: exec.spokenSummary,
    veracity: exec.ok ? ('measured' as const) : ('not_measured' as const),
    detectedLang: replyLang,
    dir: isRtlLang(replyLang) ? ('rtl' as const) : ('ltr' as const),
    navigationHint: {
      view: exec.targetView,
      siteId: exec.targetSiteId,
      label: exec.directLinkLabel,
    },
    brandName: 'Genuis Copilot',
    createdAt: new Date().toISOString(),
  };
  const finalSession = refreshedSession
    ? store.upsertCopilotSession({
        ...refreshedSession,
        siteId: exec.targetSiteId || refreshedSession.siteId,
        messages: [...refreshedSession.messages, resultMsg],
      })
    : found.session;
  invalidateCopilotOwnerCache(info.ownerKey);

  const perms = store.getCopilotPermissions(info.ownerKey);
  return res.json({
    ok: exec.ok,
    action: updatedAction,
    resultMessage: resultMsg,
    session: finalSession,
    navigation: {
      view: exec.targetView,
      siteId: exec.targetSiteId,
      label: exec.directLinkLabel,
    },
    autoNavigate: exec.ok && perms.autoNavigate,
    error: exec.error,
  });
});

app.post('/api/copilot/actions/:actionId/cancel', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const actionId = String(req.params.actionId || '').trim();
  const info = buildCopilotActorInfo(req.actor);
  const found = store.findCopilotPendingAction(info.ownerKey, actionId);
  if (!found) return res.status(404).json({ ok: false, error: 'action_not_found' });
  const fullLang = normalizeCopilotLang(req.body?.lang || found.session.preferredReplyLang, 'fr');
  const cancelSummary =
    fullLang === 'fr'
      ? 'Action annulée sur votre demande.'
      : fullLang === 'en'
        ? 'Action cancelled at your request.'
        : translateTopicLine(fullLang, 'action_cancelled');

  const updatedAction = store.updateCopilotPendingAction(info.ownerKey, actionId, {
    status: 'cancelled',
    resultSummary: cancelSummary,
  });
  invalidateCopilotOwnerCache(info.ownerKey);
  const refreshedSession = store.getCopilotSessionById(found.session.id, info.ownerKey) || found.session;
  return res.json({ ok: true, action: updatedAction, session: refreshedSession });
});

app.delete('/api/copilot/sessions/:id', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const info = buildCopilotActorInfo(req.actor);
  const deleted = store.deleteCopilotSession(String(req.params.id || ''), info.ownerKey);
  invalidateCopilotOwnerCache(info.ownerKey);
  return res.json({ ok: deleted });
});

app.get('/api/agency/copilot-config', requireApiActor('agency'), (req: AuthenticatedRequest, res) => {
  const role = req.actor?.role;
  const isAdmin = role === 'admin' || role === 'owner';
  if (role !== 'agency' && !isAdmin) {
    return res.status(403).json({ ok: false, error: 'agency_role_required' });
  }
  const config = store.getAgencyCopilotConfig(isAdmin ? undefined : req.actor?.email);
  return res.json({ ok: true, config });
});

app.put('/api/agency/copilot-config', requireApiActor('agency'), (req: AuthenticatedRequest, res) => {
  const role = req.actor?.role;
  const isAdmin = role === 'admin' || role === 'owner';
  if (role !== 'agency' && !isAdmin) {
    return res.status(403).json({ ok: false, error: 'agency_role_required' });
  }
  const schema = z.object({
    enabled: z.boolean().optional(),
    assistantName: z.string().max(60).optional(),
    welcomeMessage: z.string().max(320).optional(),
    defaultTone: z.enum(['simple', 'expert']).optional(),
    allowedModules: z.array(z.enum(['seo', 'keywords', 'audits', 'analytics'])).optional(),
    clientOverrides: z
      .record(
        z.string(),
        z.object({
          enabled: z.boolean(),
          welcomeMessage: z.string().max(320).optional(),
          allowedModules: z.array(z.enum(['seo', 'keywords', 'audits', 'analytics'])).optional(),
        })
      )
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_agency_copilot_config' });
  const config = store.updateAgencyCopilotConfig(parsed.data, isAdmin ? undefined : req.actor?.email);
  return res.json({ ok: true, config });
});

app.post('/api/ai/content-brief', requireApiActor('editor'), aiLimiter, async (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const cost = 8;
  if (store.getActorCreditsBalance(req.actor?.email) < cost) {
    return res.status(402).json({ ok: false, error: 'insufficient_credits', requiredCredits: cost });
  }
  const tx = store.chargeCredits(`Content Studio — Brief ${parsed.data.kind}`, cost, 'gemini-helium', req.actor?.email);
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
      creditsCharged: cost,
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
      creditsBalance: store.getActorCreditsBalance(req.actor?.email),
    });
  } catch (err) {
    store.refundCredits(tx.id, req.actor?.email);
    store.invalidateCache('bootstrap');
    return res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : 'gemini_error',
      refunded: true,
      creditsBalance: store.getActorCreditsBalance(req.actor?.email),
    });
  }
});

app.post('/api/ai/idea-analyze', requireApiActor('editor'), aiLimiter, async (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const cost = 4;
  if (store.getActorCreditsBalance(req.actor?.email) < cost) {
    return res.status(402).json({ ok: false, error: 'insufficient_credits', requiredCredits: cost });
  }
  const tx = store.chargeCredits(`Idea Intelligence (${parsed.data.inputKind})`, cost, 'gemini-helium', req.actor?.email);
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
      creditsCharged: cost,
      refunded: false,
      confidence: 'medium',
    });
    store.invalidateCache('bootstrap');
    return res.json({ ok: true, idea, creditsBalance: store.getActorCreditsBalance(req.actor?.email) });
  } catch (err) {
    store.refundCredits(tx.id, req.actor?.email);
    store.invalidateCache('bootstrap');
    return res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : 'gemini_error',
      refunded: true,
      creditsBalance: store.getActorCreditsBalance(req.actor?.email),
    });
  }
});

app.post('/api/ai/analytics-query', requireApiActor('viewer'), aiLimiter, async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const question = String(req.body?.question || '').trim();
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  if (!question) return res.status(400).json({ ok: false, error: 'empty_question' });
  const allowedIds = getActorAllowedSiteIds(req.actor);
  const fallbackSite = allowedIds === null ? store.getSites(false)[0] : store.getSiteById(allowedIds[0] || '');
  const site = siteId ? store.getSiteById(siteId) : fallbackSite;
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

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

app.post('/api/content/:id/approve', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getContentDrafts().find((d) => d.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'draft_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const draft = store.approveContentDraft(req.params.id);
  if (!draft) return res.status(404).json({ ok: false, error: 'draft_not_found' });
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, draft });
});

// ==============================================================================
// 5 Innovations ("Jamais Assemblées") + Paiements (FeexPay / Crypto / Virement)
// ==============================================================================
app.post('/api/innovations/geo', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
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

async function callWordPressBridgeHook(params: {
  site: SiteRecord;
  endpoint: string;
  bodyPayload: Record<string, unknown>;
  wpSecret: string;
  wpKeyId: string;
  saasUrl?: string;
  timeoutMs?: number;
}): Promise<{ ok: boolean; status: number; json: Record<string, unknown>; error?: string }> {
  let baseUrl = '';
  try {
    const parsed = new URL(params.site.siteUrl);
    const cleanPath = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/+$/, '') : '';
    baseUrl = `${parsed.origin}${cleanPath}`;
  } catch {
    baseUrl = params.site.siteUrl.replace(/\/+$/, '');
  }
  const cleanEndpoint = params.endpoint.replace(/^\/+/, '');
  const candidates = [
    `${baseUrl}/wp-json/genuis-seo/v1/${cleanEndpoint}`,
    `${baseUrl}/?rest_route=/genuis-seo/v1/${cleanEndpoint}`,
  ];
  const wpBody = JSON.stringify(params.bodyPayload);
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(12).toString('hex');
  const sig = crypto.createHmac('sha256', params.wpSecret).update(`${ts}.${nonce}.${wpBody}`).digest('hex');

  let safeSaasHeader = '';
  if (params.saasUrl && params.saasUrl.startsWith('https://')) {
    try {
      const sh = new URL(params.saasUrl).hostname.toLowerCase();
      if (sh && !isEphemeralOrStagingHostname(sh)) safeSaasHeader = params.saasUrl.replace(/\/+$/, '');
    } catch {}
  }

  let lastStatus = 0;
  let lastError = 'wp_unreachable';
  for (let i = 0; i < candidates.length; i += 1) {
    const safeHook = await validateSafePublicUrl(candidates[i], { requireHttps: false, resolveDns: true });
    if (!safeHook.ok || !safeHook.normalizedUrl) {
      lastError = 'unsafe_wp_url';
      continue;
    }
    try {
      const wpRes = await fetch(safeHook.normalizedUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(params.site.genuisSiteKey ? { 'X-Genuis-Site-Key': params.site.genuisSiteKey } : {}),
          ...(safeSaasHeader ? { 'X-Genuis-Saas-Url': safeSaasHeader } : {}),
          'X-Genuis-Bridge-Version': 'v1',
          'X-Genuis-Key-Id': params.wpKeyId,
          'X-Genuis-Timestamp': ts,
          'X-Genuis-Nonce': nonce,
          'X-Genuis-Signature': `sha256=${sig}`,
        },
        body: wpBody,
        signal: AbortSignal.timeout(params.timeoutMs || 6000),
      });
      lastStatus = wpRes.status;
      if (wpRes.ok) {
        const json = (await wpRes.json().catch(() => ({}))) as Record<string, unknown>;
        return { ok: true, status: wpRes.status, json };
      }
      if (wpRes.status !== 404) {
        return { ok: false, status: wpRes.status, json: {} };
      }
    } catch {
      lastError = 'wp_unreachable';
    }
  }
  return { ok: false, status: lastStatus, json: {}, error: lastError };
}

async function dispatchWordPressRollback(
  siteId: string,
  diffGuardId: string,
): Promise<{ wordpressSyncStatus: 'delivered' | 'not_configured' | 'failed'; wordpressSyncDetail: string }> {
  const site = store.getSiteById(siteId);
  if (!site) {
    return { wordpressSyncStatus: 'not_configured', wordpressSyncDetail: 'Site introuvable.' };
  }
  const siteWpCreds = store.getSiteWpBridgeSecret(site.id);
  const wpSecret = siteWpCreds?.secret || getGeniisBridgeSecret();
  const wpKeyId = siteWpCreds?.keyId || getGeniisBridgeKeyId();
  const isWpConnected =
    site.sourceProduct === 'wordpress' ||
    site.verificationMethod === 'wordpress' ||
    Boolean(site.wpBridgeSecretConfigured);
  if (!wpSecret || !isWpConnected) {
    return {
      wordpressSyncStatus: 'not_configured',
      wordpressSyncDetail: 'Connecteur WordPress non configuré ; rollback enregistré dans SaaS.',
    };
  }
  const res = await callWordPressBridgeHook({
    site,
    endpoint: 'rollback',
    bodyPayload: { diffGuardId },
    wpSecret,
    wpKeyId,
    timeoutMs: 5000,
  });
  if (res.ok) {
    return {
      wordpressSyncStatus: 'delivered',
      wordpressSyncDetail: 'Rollback appliqué sur WordPress via Time Machine.',
    };
  }
  if (res.error === 'unsafe_wp_url') {
    return {
      wordpressSyncStatus: 'failed',
      wordpressSyncDetail: 'URL WordPress refusée par la protection réseau.',
    };
  }
  if (res.status > 0) {
    return {
      wordpressSyncStatus: 'failed',
      wordpressSyncDetail: `WordPress a répondu HTTP ${res.status} lors du rollback.`,
    };
  }
  return {
    wordpressSyncStatus: 'failed',
    wordpressSyncDetail: 'WordPress injoignable pour le rollback ; état restauré dans SaaS.',
  };
}

app.post('/api/innovations/diff-guard/:id/rollback', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const existing = store.getSeoDiffGuards().find((g) => g.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'diff_guard_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const guard = store.rollbackSeoDiffGuard(req.params.id, req.actor?.email);
  if (!guard) return res.status(404).json({ ok: false, error: 'diff_guard_not_found' });
  const wpRollback = await dispatchWordPressRollback(existing.siteId, guard.id);
  store.flushSupabaseNow();
  return res.json({ ok: true, guard, ...wpRollback });
});

app.post('/api/payments/checkout', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    provider: z.enum(['feexpay', 'crypto_metamask', 'crypto_trustwallet', 'bank_transfer']),
    kind: z.enum(['subscription', 'credits_pack', 'service_purchase', 'addon_purchase']).default('subscription'),
    planCode: z.enum(['free', 'starter', 'professional', 'agency', 'pro']).optional(),
    billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
    serviceId: z.string().max(80).optional(),
    addonFeatureId: z.string().max(80).optional(),
    creditsAmount: z.number().int().min(0).max(1_000_000).optional(),
    creditsGranted: z.number().int().min(0).max(1_000_000).optional(),
    amountUsd: z.number().min(0).max(50_000),
    currency: z.string().trim().min(3).max(6).regex(/^[A-Za-z]{3,6}$/).transform((s) => s.toUpperCase()).default('USD'),
    idempotencyKey: z.string().min(6).max(120),
    walletAddress: z.string().max(120).optional(),
    txHash: z.string().max(120).optional(),
    bankProofNote: z.string().max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_payment_checkout' });
  const normalizedPlan = parsed.data.planCode === 'pro' ? 'professional' : parsed.data.planCode;
  // Derive authoritative amount & credits server-side to prevent client tampering
  let serverAmountUsd = parsed.data.amountUsd;
  let serverCredits = parsed.data.creditsAmount ?? parsed.data.creditsGranted;
  let resolvedAddonFeatureKey: string | undefined;
  if (parsed.data.kind === 'subscription' && normalizedPlan) {
    const planCfg = store.getPlans().find((p) => p.code === normalizedPlan);
    if (!planCfg) return res.status(400).json({ ok: false, error: 'unknown_plan' });
    if (normalizedPlan === 'free') {
      serverAmountUsd = 0;
    } else {
      if (parsed.data.billingCycle === 'annual' && planCfg.annualBillingEnabled === false) {
        return res.status(400).json({ ok: false, error: 'annual_billing_disabled' });
      }
      const pricing = getEffectivePlanPricing(planCfg, parsed.data.billingCycle);
      if (!Number.isFinite(pricing.totalUsd) || pricing.totalUsd <= 0) {
        return res.status(400).json({ ok: false, error: 'plan_price_not_configured' });
      }
      serverAmountUsd = pricing.totalUsd;
    }
    serverCredits = planCfg.creditsIncluded;
  } else if (parsed.data.kind === 'credits_pack') {
    const reqCredits = serverCredits || 500;
    const dynamicPack = store.getCreditPacks().find((p) => p.enabled && p.credits === reqCredits);
    if (dynamicPack) {
      serverCredits = dynamicPack.credits;
      serverAmountUsd = dynamicPack.priceUsd;
    } else if (req.actor?.role !== 'admin' && req.actor?.role !== 'owner') {
      return res.status(400).json({ ok: false, error: 'invalid_credits_pack' });
    }
  } else if (parsed.data.kind === 'service_purchase') {
    const svc = parsed.data.serviceId ? store.getPaidServiceById(parsed.data.serviceId) : undefined;
    if (!svc || !svc.enabled || svc.billingMode !== 'direct_payment') {
      return res.status(400).json({ ok: false, error: 'invalid_paid_service' });
    }
    serverAmountUsd = Math.max(1, svc.priceUsd);
    serverCredits = 0;
  } else if (parsed.data.kind === 'addon_purchase') {
    const feat = parsed.data.addonFeatureId
      ? store.getPlanFeatureCatalog(false).find((f) => f.id === parsed.data.addonFeatureId || f.key === parsed.data.addonFeatureId)
      : undefined;
    if (!feat || !feat.addonPriceUsd || feat.addonPriceUsd <= 0) {
      return res.status(400).json({ ok: false, error: 'addon_not_purchasable' });
    }
    const promo = isFeaturePromoActive(feat);
    serverAmountUsd = promo ? Math.max(1, Number((feat.addonPriceUsd * 0.5).toFixed(2))) : feat.addonPriceUsd;
    serverCredits = 0;
    resolvedAddonFeatureKey = feat.key;
  }
  const result = store.createPaymentTransaction({
    provider: parsed.data.provider as PaymentProvider,
    kind: parsed.data.kind,
    planCode: normalizedPlan as PlanCode | undefined,
    billingCycle: parsed.data.kind === 'subscription' ? parsed.data.billingCycle : undefined,
    serviceId: parsed.data.serviceId,
    addonFeatureId: parsed.data.addonFeatureId,
    addonFeatureKey: resolvedAddonFeatureKey,
    creditsAmount: serverCredits,
    amountUsd: serverAmountUsd,
    currency: parsed.data.currency,
    idempotencyKey: parsed.data.idempotencyKey,
    walletAddress: parsed.data.walletAddress,
    txHash: parsed.data.txHash,
    bankProofNote: parsed.data.bankProofNote,
    actor: req.actor?.email,
  });
  return res.status(201).json({ ok: true, ...result });
});

app.get('/api/payments/feexpay/config', (_req, res) => {
  return res.json({ ok: true, ...getFeexPayPublicConfig() });
});

app.post('/api/payments/feexpay/initiate', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    kind: z.enum(['subscription', 'credits_pack', 'expert_mission', 'service_purchase', 'addon_purchase']).default('subscription'),
    planCode: z.enum(['free', 'starter', 'professional', 'agency', 'pro']).optional(),
    billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
    creditsAmount: z.number().int().min(0).max(1_000_000).optional(),
    missionId: z.string().max(120).optional(),
    serviceId: z.string().max(80).optional(),
    addonFeatureId: z.string().max(80).optional(),
    operatorId: z.string().min(2).max(40),
    phoneNumber: z.string().max(24).optional(),
    idempotencyKey: z.string().min(6).max(120).optional(),
    firstName: z.string().trim().min(1).max(60).optional(),
    lastName: z.string().trim().min(1).max(60).optional(),
    customerName: z.string().max(80).optional(),
    customerEmail: z.string().trim().email().max(120).optional(),
    otp: z.string().max(12).optional(),
    company: z.string().trim().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_feexpay_payload' });
  }
  const operator = findFeexPayOperator(parsed.data.operatorId);
  if (!operator) {
    return res.status(400).json({ ok: false, error: 'unsupported_operator' });
  }

  // Authoritative server-side pricing from persisted catalog (never trust client amounts)
  const normalizedPlan = parsed.data.planCode === 'pro' ? 'professional' : parsed.data.planCode;
  let serverAmountUsd = 0;
  let serverCredits = 0;
  let description = 'Genuis SEO';
  let linkedMissionId: string | undefined;
  let resolvedAddonFeatureKey: string | undefined;

  if (parsed.data.kind === 'subscription') {
    const targetPlanCode = normalizedPlan || 'starter';
    const planCfg = store.getPlans().find((p) => p.code === targetPlanCode);
    if (!planCfg) return res.status(400).json({ ok: false, error: 'unknown_plan' });
    if (targetPlanCode === 'free') {
      return res.status(400).json({ ok: false, error: 'free_plan_no_payment' });
    }
    if (parsed.data.billingCycle === 'annual' && planCfg.annualBillingEnabled === false) {
      return res.status(400).json({ ok: false, error: 'annual_billing_disabled' });
    }
    const pricing = getEffectivePlanPricing(planCfg, parsed.data.billingCycle);
    if (!Number.isFinite(pricing.totalUsd) || pricing.totalUsd <= 0) {
      return res.status(400).json({ ok: false, error: 'plan_price_not_configured' });
    }
    serverAmountUsd = pricing.totalUsd;
    serverCredits = planCfg.creditsIncluded;
    description =
      pricing.cycle === 'annual'
        ? `Plan ${planCfg.name} (Annuel) - Genuis SEO`
        : `Plan ${planCfg.name} (Mensuel) - Genuis SEO`;
  } else if (parsed.data.kind === 'credits_pack') {
    const reqCredits = parsed.data.creditsAmount || 500;
    const dynamicPack = store.getCreditPacks().find((p) => p.enabled && p.credits === reqCredits);
    if (!dynamicPack) {
      return res.status(400).json({ ok: false, error: 'invalid_credits_pack' });
    }
    serverCredits = dynamicPack.credits;
    serverAmountUsd = dynamicPack.priceUsd;
    description = `Pack ${dynamicPack.credits} credits - Genuis`;
  } else if (parsed.data.kind === 'service_purchase') {
    const svc = parsed.data.serviceId ? store.getPaidServiceById(parsed.data.serviceId) : undefined;
    if (!svc || !svc.enabled || svc.billingMode !== 'direct_payment') {
      return res.status(400).json({ ok: false, error: 'service_not_available_for_direct_payment' });
    }
    serverAmountUsd = Math.max(1, svc.priceUsd);
    serverCredits = 0;
    description = `${svc.labelFr} - Genuis`.slice(0, 120);
  } else if (parsed.data.kind === 'addon_purchase') {
    const feat = parsed.data.addonFeatureId
      ? store.getPlanFeatureCatalog(false).find((f) => f.id === parsed.data.addonFeatureId || f.key === parsed.data.addonFeatureId)
      : undefined;
    if (!feat || !feat.addonPriceUsd || feat.addonPriceUsd <= 0) {
      return res.status(400).json({ ok: false, error: 'addon_not_purchasable' });
    }
    const promo = isFeaturePromoActive(feat);
    serverAmountUsd = promo ? Math.max(1, Number((feat.addonPriceUsd * 0.5).toFixed(2))) : feat.addonPriceUsd;
    serverCredits = 0;
    resolvedAddonFeatureKey = feat.key;
    description = `Option ${feat.labelFr} - Genuis`.slice(0, 120);
  } else {
    const mission = parsed.data.missionId ? store.getExpertMissions().find((m) => m.id === parsed.data.missionId) : undefined;
    if (!mission) return res.status(404).json({ ok: false, error: 'mission_not_found' });
    linkedMissionId = mission.id;
    serverAmountUsd = Math.max(1, mission.quotedPriceUsd || 49);
    serverCredits = 0;
    description = `Mission SEO ${mission.id} - Genuis`;
  }

  const fxRate = getFeexPayFxRate(operator.currency === 'XAF' ? 'XAF' : 'XOF');
  const amountXof = Math.max(operator.minAmount, Math.round(serverAmountUsd * fxRate));
  const fxpCfg = getFeexPayConfig();
  if (!fxpCfg.configured) {
    return res.status(503).json({
      ok: false,
      configured: false,
      mode: fxpCfg.mode,
      amountUsd: serverAmountUsd,
      amountXof,
      error: 'feexpay_not_configured',
      message: 'Passerelle FeexPay en attente d’activation par l’administrateur.',
    });
  }

  const idemKey = parsed.data.idempotencyKey || `fxp_${parsed.data.kind}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const txCustomerNote = [
    parsed.data.firstName || parsed.data.lastName
      ? `${parsed.data.firstName || ''} ${parsed.data.lastName || ''}`.trim()
      : parsed.data.customerName?.trim(),
    parsed.data.customerEmail || req.actor?.email,
    parsed.data.company,
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 180);

  const created = store.createPaymentTransaction({
    provider: 'feexpay',
    kind: parsed.data.kind,
    planCode: normalizedPlan as PlanCode | undefined,
    billingCycle: parsed.data.kind === 'subscription' ? parsed.data.billingCycle : undefined,
    serviceId: parsed.data.serviceId,
    addonFeatureId: parsed.data.addonFeatureId,
    addonFeatureKey: resolvedAddonFeatureKey,
    creditsAmount: serverCredits,
    amountUsd: serverAmountUsd,
    currency: operator.currency === 'XAF' ? 'XAF' : 'XOF',
    operatorId: operator.id,
    phoneMasked: maskPhoneNumber(parsed.data.phoneNumber),
    bankProofNote: txCustomerNote || undefined,
    feexpayMode: fxpCfg.mode,
    idempotencyKey: idemKey,
    actor: req.actor?.email,
  });

  if (linkedMissionId && !created.duplicate) {
    store.updateExpertMission(linkedMissionId, (cur) => ({
      ...cur,
      paymentTransactionId: created.transaction.id,
      paymentStatus: 'pending',
      updatedAt: new Date().toISOString(),
    }));
  }

  if (created.duplicate) {
    return res.json({
      ok: true,
      duplicate: true,
      configured: true,
      mode: fxpCfg.mode,
      transaction: created.transaction,
      reference: created.transaction.externalReference,
      paymentUrl: created.transaction.paymentUrl,
    });
  }

  const returnBase = getEffectiveAppUrl(req).replace(/\/$/, '');
  const remote = await initiateFeexPayPayment({
    operator,
    amountXof,
    phoneNumber: parsed.data.phoneNumber,
    description,
    orderId: created.transaction.referenceCode,
    returnUrl: `${returnBase}/?feexpay_ref=${encodeURIComponent(created.transaction.id)}&status=return`,
    cancelUrl: `${returnBase}/?feexpay_ref=${encodeURIComponent(created.transaction.id)}&status=cancel`,
    firstName: parsed.data.firstName,
    lastName: parsed.data.lastName,
    customerEmail: parsed.data.customerEmail || req.actor?.email,
    customerName: parsed.data.customerName,
    otp: parsed.data.otp,
    company: parsed.data.company,
  });

  if (!remote.ok) {
    store.attachPaymentMeta(created.transaction.id, {
      failureReason: remote.message || remote.error,
    });
    store.updatePaymentStatus(created.transaction.id, 'failed', 'feexpay_api');
    return res.status(remote.error === 'invalid_phone' ? 400 : 502).json({
      ok: false,
      configured: remote.configured,
      mode: remote.mode,
      error: remote.error,
      message: remote.message || 'Impossible d’initier la transaction FeexPay.',
      transaction: store.getPaymentByIdOrRef(created.transaction.id),
    });
  }

  const updated = store.attachPaymentMeta(created.transaction.id, {
    externalReference: remote.reference,
    paymentUrl: remote.paymentUrl,
    feexpayMode: remote.mode,
  });

  if (remote.remoteStatus === 'SUCCESSFUL') {
    store.updatePaymentStatus(created.transaction.id, 'confirmed', 'feexpay_instant');
  } else if (remote.remoteStatus === 'FAILED' || remote.remoteStatus === 'CANCELLED') {
    store.updatePaymentStatus(created.transaction.id, 'failed', 'feexpay_instant');
  }

  return res.status(201).json({
    ok: true,
    duplicate: false,
    configured: true,
    mode: remote.mode,
    reference: remote.reference,
    paymentUrl: remote.paymentUrl,
    remoteStatus: remote.remoteStatus,
    amountXof,
    amountUsd: serverAmountUsd,
    transaction: store.getPaymentByIdOrRef(created.transaction.id) || updated,
  });
});

app.get('/api/payments/feexpay/status/:txId', requireApiActor('viewer'), async (req: AuthenticatedRequest, res) => {
  const rec = store.getPaymentByIdOrRef(req.params.txId);
  if (!rec) {
    return res.status(404).json({ ok: false, error: 'transaction_not_found' });
  }
  const actorRole = req.actor?.role;
  const isAdminActor = actorRole === 'admin' || actorRole === 'owner';
  const callerEmail = req.actor?.email?.trim().toLowerCase() || '';
  const txOwnerEmail =
    rec.actorEmail?.trim().toLowerCase() ||
    String(rec.bankProofNote || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0]?.toLowerCase() ||
    '';
  if (!isAdminActor && (rec.organizationId !== store.getOrganization().id || (txOwnerEmail && txOwnerEmail !== callerEmail))) {
    return res.status(403).json({ ok: false, error: 'payment_access_denied' });
  }
  if (rec.status === 'confirmed' || rec.status === 'refunded') {
    return res.json({ ok: true, remoteStatus: 'SUCCESSFUL', transaction: rec });
  }
  if (!rec.externalReference) {
    return res.json({
      ok: true,
      remoteStatus: rec.status === 'failed' ? 'FAILED' : 'PENDING',
      transaction: rec,
    });
  }

  const check = await checkFeexPayStatus(rec.externalReference);
  if (check.ok) {
    if (check.status === 'SUCCESSFUL') {
      const updated = store.updatePaymentStatus(rec.id, 'confirmed', 'feexpay_status_api');
      if (updated) {
        recordServerNotification({
          ownerKey: (updated.actorEmail || req.actor?.email || 'system').toLowerCase(),
          scope: updated.actorEmail ? 'user' : 'admin',
          tone: 'success',
          category: 'billing',
          title: 'Paiement confirmé',
          message: `Transaction ${updated.referenceCode} validée (${updated.kind}).`,
          sourceAction: 'payment.confirmed',
          dedupeKey: `pay:confirmed:${updated.id}`,
        });
      }
    } else if (check.status === 'FAILED' || check.status === 'CANCELLED') {
      store.attachPaymentMeta(rec.id, { failureReason: check.reason || check.status });
      const updated = store.updatePaymentStatus(rec.id, 'failed', 'feexpay_status_api');
      if (updated) {
        recordServerNotification({
          ownerKey: (updated.actorEmail || req.actor?.email || 'system').toLowerCase(),
          scope: updated.actorEmail ? 'user' : 'admin',
          tone: 'error',
          category: 'billing',
          title: 'Échec de paiement',
          message: `Transaction ${updated.referenceCode} refusée ou annulée.`,
          sourceAction: 'payment.failed',
          dedupeKey: `pay:failed:${updated.id}`,
        });
      }
    }
  }
  return res.json({
    ok: true,
    remoteStatus: check.status,
    reason: check.reason,
    transaction: store.getPaymentByIdOrRef(rec.id) || rec,
  });
});

app.post('/api/payments/webhook/:provider', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const provider = req.params.provider as PaymentProvider;
  if (!['feexpay', 'crypto_metamask', 'crypto_trustwallet', 'bank_transfer'].includes(provider)) {
    return res.status(404).json({ ok: false, error: 'unsupported_payment_provider' });
  }
  const secret =
    process.env.FEEXPAY_WEBHOOK_SECRET ||
    process.env.GENIIS_BRIDGE_SECRET ||
    process.env.GENUIS_BRIDGE_SECRET ||
    process.env.GENIUS_BRIDGE_SECRET ||
    '';
  const rawBody = req.rawBody || JSON.stringify(req.body || {});
  if (!secret) {
    if (process.env.NODE_ENV === 'production' || process.env.ALLOW_UNSIGNED_WEBHOOKS_DEV !== 'true') {
      return res.status(503).json({ ok: false, error: 'webhook_secret_unconfigured' });
    }
  } else {
    const fxpSig = (req.header('x-feexpay-signature') || '').trim();
    const fxpTs = (req.header('x-feexpay-timestamp') || '').trim();
    const legacySig = (req.header('X-Payment-Signature') || req.header('X-Genuis-Signature') || '').trim();
    const verified = fxpSig
      ? verifyFeexPayWebhookSignature({ secret, rawBody, signatureHeader: fxpSig, timestampHeader: fxpTs })
      : (() => {
          const expected = computeHmacHex(secret, rawBody);
          const sigBuf = Buffer.from(legacySig);
          const expBuf = Buffer.from(expected);
          return Boolean(legacySig && sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf));
        })();
    if (!verified) {
      return res.status(401).json({ ok: false, error: 'invalid_payment_signature' });
    }
  }

  // Accept both FeexPay v2 native webhook payload and internal schema
  if (provider === 'feexpay' && (req.body?.reference || req.body?.order_id)) {
    const refCandidate = String(req.body.reference || req.body.order_id || '');
    const orderCandidate = String(req.body.order_id || req.body.callback_info?.order_id || '');
    const rec = store.getPaymentByIdOrRef(refCandidate) || store.getPaymentByIdOrRef(orderCandidate);
    if (!rec) return res.status(404).json({ ok: false, error: 'transaction_not_found' });

    let nextStatus: PaymentStatus = 'pending';
    const incoming = String(req.body.status || '').toUpperCase();
    if (rec.externalReference && getFeexPayConfig().configured) {
      // Double-verify authoritative status against FeexPay API v2
      const verifiedCheck = await checkFeexPayStatus(rec.externalReference);
      if (verifiedCheck.ok && verifiedCheck.status === 'SUCCESSFUL') nextStatus = 'confirmed';
      else if (verifiedCheck.ok && (verifiedCheck.status === 'FAILED' || verifiedCheck.status === 'CANCELLED')) {
        nextStatus = 'failed';
        store.attachPaymentMeta(rec.id, { failureReason: verifiedCheck.reason });
      } else {
        nextStatus = incoming === 'SUCCESSFUL' ? 'confirmed' : incoming === 'FAILED' ? 'failed' : 'pending';
      }
    } else {
      nextStatus = incoming === 'SUCCESSFUL' ? 'confirmed' : incoming === 'FAILED' ? 'failed' : 'pending';
    }
    const transaction = store.updatePaymentStatus(rec.id, nextStatus, 'webhook:feexpay');
    if (transaction && (nextStatus === 'confirmed' || nextStatus === 'failed')) {
      recordServerNotification({
        ownerKey: (transaction.actorEmail || 'admin').toLowerCase(),
        scope: transaction.actorEmail ? 'user' : 'admin',
        tone: nextStatus === 'confirmed' ? 'success' : 'error',
        category: 'billing',
        title: nextStatus === 'confirmed' ? 'Paiement confirmé' : 'Échec de paiement',
        message:
          nextStatus === 'confirmed'
            ? `Paiement FeexPay ${transaction.referenceCode} confirmé.`
            : `Paiement FeexPay ${transaction.referenceCode} échoué.`,
        sourceAction: `payment.webhook.${nextStatus}`,
        dedupeKey: `pay:${nextStatus}:${transaction.id}`,
      });
    }
    return res.json({ ok: true, duplicate: false, transaction });
  }

  const webhookSchema = z.object({
    txId: z.string().min(2).max(120),
    status: z.enum(['confirmed', 'pending', 'failed', 'expired', 'duplicate', 'refunded']),
  });
  const parsed = webhookSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_webhook_payload' });
  }
  const transaction = store.updatePaymentStatus(parsed.data.txId, parsed.data.status, `webhook:${provider}`);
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
  store.invalidateCache('bootstrap');
  if (transaction.actorEmail) {
    recordServerNotification({
      ownerKey: transaction.actorEmail.toLowerCase(),
      scope: 'user',
      tone: status === 'confirmed' ? 'success' : status === 'failed' || status === 'expired' ? 'error' : 'info',
      category: 'billing',
      title: status === 'confirmed' ? 'Paiement validé' : 'Statut de paiement mis à jour',
      message: `Transaction ${transaction.referenceCode} : ${status}.`,
      sourceAction: `payment.admin.${status}`,
      dedupeKey: `pay:${status}:${transaction.id}`,
    });
  }
  store.flushSupabaseNow();
  return res.json({ ok: true, duplicate: false, transaction });
});

app.post('/api/competitors', requireApiActor('editor'), requireModulePermission('competitors'), auditLimiter, async (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  const plan = isAdmin ? store.getActivePlan() : getActorPlan(req.actor);
  const compEnt = isAdmin ? undefined : getActorFeatureEntitlement(req.actor, 'competitors_tracked');
  if (compEnt && !compEnt.allowed && !compEnt.canUnlockWithCredits) {
    return res.status(403).json({ ok: false, error: 'feature_not_in_plan', message: compEnt.reasonFr || 'Suivi concurrents non inclus.' });
  }
  const compLimit = compEnt?.unlimited ? 0 : typeof compEnt?.limit === 'number' ? compEnt.limit : plan.competitorsLimit;
  const currentCompetitors = store.getCompetitors(site.id);
  if (!isAdmin && typeof compLimit === 'number' && compLimit > 0 && currentCompetitors.length >= compLimit) {
    return res.status(403).json({
      ok: false,
      error: `Limite du forfait ${plan.name} atteinte (${compLimit} concurrents max). Mettez à niveau ou ajustez le quota dans Admin.`,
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
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, competitor });
});

app.post('/api/competitors/auto-detect', requireApiActor('editor'), requireModulePermission('competitors'), auditLimiter, (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const added = store.autoDetectCompetitorsForSite(site.id);
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, count: added.length, competitors: store.getCompetitors(site.id) });
});

app.post('/api/competitors/:id/check', requireApiActor('editor'), requireModulePermission('competitors'), auditLimiter, async (req: AuthenticatedRequest, res) => {
  const comp = store.getCompetitorById(req.params.id);
  if (!comp) return res.status(404).json({ ok: false, error: 'competitor_not_found' });
  if (!canActorAccessSite(req.actor, comp.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const siteKw = store.getKeywords(comp.siteId).map((k) => k.term);
  const result = await inspectCompetitorPublicSignals(comp.domain, siteKw);
  if (!result.ok) {
    return res.status(400).json({ ok: false, error: `url_rejected:${result.error || 'unsafe'}` });
  }
  const competitor = store.updateCompetitorObservation(comp.id, result);
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, competitor });
});

app.post('/api/surveillance/refresh', requireApiActor('editor'), requireModulePermission('competitors'), requireFeatureEntitlement('competitive_watch', { allowCreditsUnlock: true }), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const plan = getActorPlan(req.actor);
  const ent = getActorFeatureEntitlement(req.actor, 'competitive_watch');
  if (plan.competitiveWatchEnabled === false && !ent?.allowed) {
    return res.status(403).json({
      ok: false,
      error: `La veille concurrentielle est désactivée dans le forfait ${plan.name}.`,
    });
  }
  const opportunities = store.refreshSemanticOpportunities(site.id);
  return res.json({ ok: true, opportunities });
});

app.post('/api/surveillance/:id/dismiss', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSemanticOpportunities().find((o) => o.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'opportunity_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const updated = store.dismissSemanticOpportunity(req.params.id);
  if (!updated) return res.status(404).json({ ok: false, error: 'opportunity_not_found' });
  store.flushSupabaseNow();
  return res.json({ ok: true, opportunity: updated });
});

app.post('/api/social/channels', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    platform: z.enum(['whatsapp', 'youtube', 'facebook', 'instagram', 'linkedin', 'tiktok', 'x', 'pinterest']),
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const channel = store.addSocialChannel(parsed.data);
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, channel });
});

app.delete('/api/social/channels/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSocialChannels().find((c) => c.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'social_channel_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const deleted = store.deleteSocialChannel(req.params.id);
  if (!deleted) return res.status(404).json({ ok: false, error: 'social_channel_not_found' });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true });
});

// ==================== SMART LINKS & SOCIAL TRACKING (PUBLIC REDIRECT + PROTECTED CRUD) ====================

function parseSmartLinkUserAgent(uaRaw: string): {
  isBot: boolean;
  botReason?: string;
  device: 'mobile' | 'desktop' | 'tablet';
  os: string;
  browser: string;
} {
  const ua = uaRaw || '';
  const botMatch = ua.match(
    /(facebookexternalhit|facebot|whatsapp|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|pinterest|tiktok|bytespider|googlebot|bingbot|yandexbot|duckduckbot|petalbot|applebot|crawler|spider|curl\/|wget\/|python-requests|node-fetch|headlesschrome|lighthouse)/i
  );
  if (botMatch) {
    return { isBot: true, botReason: botMatch[1], device: 'desktop', os: 'Bot', browser: botMatch[1] };
  }
  const isTablet = /ipad|tablet|playbook|silk/i.test(ua);
  const isMobile = !isTablet && /mobi|android|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua);
  const device: 'mobile' | 'desktop' | 'tablet' = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop';

  let os = 'Autre';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Navigateur';
  if (/tiktok|bytedance/i.test(ua)) browser = 'TikTok App';
  else if (/fban|fbav|fb_iab/i.test(ua)) browser = 'Facebook App';
  else if (/instagram/i.test(ua)) browser = 'Instagram App';
  else if (/whatsapp/i.test(ua)) browser = 'WhatsApp';
  else if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';

  return { isBot: false, device, os, browser };
}

function resolveSmartLinkReferrer(refererHeader: string, viaQr: boolean, ua: string): string {
  if (viaQr) return 'QR Code';
  const ref = (refererHeader || '').toLowerCase();
  if (ref.includes('tiktok')) return 'TikTok';
  if (ref.includes('facebook') || ref.includes('fb.com') || ref.includes('m.facebook')) return 'Facebook';
  if (ref.includes('instagram')) return 'Instagram';
  if (ref.includes('t.co') || ref.includes('twitter') || ref.includes('x.com')) return 'X';
  if (ref.includes('whatsapp') || ref.includes('wa.me')) return 'WhatsApp';
  if (ref.includes('youtube') || ref.includes('youtu.be')) return 'YouTube';
  if (ref.includes('linkedin')) return 'LinkedIn';
  if (ref.includes('telegram') || ref.includes('t.me')) return 'Telegram';
  if (ref.includes('google.')) return 'Google';
  if (/tiktok|bytedance/i.test(ua)) return 'TikTok';
  if (/fban|fbav|fb_iab/i.test(ua)) return 'Facebook';
  if (/instagram/i.test(ua)) return 'Instagram';
  if (ref) {
    try {
      return new URL(refererHeader).hostname.replace(/^www\./, '').slice(0, 40);
    } catch {
      return 'Web';
    }
  }
  return 'Direct';
}

function resolveSmartLinkCountry(req: express.Request): string {
  const candidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-appengine-country'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-country-code'],
  ];
  for (const val of candidates) {
    const s = String(val || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(s) && s !== 'XX') return s;
  }
  const al = String(req.headers['accept-language'] || '');
  const m = al.match(/[-_]([A-Z]{2})\b/i);
  if (m) return m[1].toUpperCase();
  return '—';
}

function canActorAccessSmartLink(actor: AuthenticatedRequest['actor'], link: { organizationId: string; siteId?: string }): boolean {
  if (!actor) return false;
  if (actor.role === 'admin') return true;
  if (link.siteId && canActorAccessSite(actor, link.siteId)) return true;
  return Boolean(actor.organizationId && link.organizationId === actor.organizationId);
}

// Public redirect endpoint: tracks real human vs preview bot clicks, QR scans, then redirects safely (302)
app.get('/r/:slug', (req, res) => {
  const slug = String(req.params.slug || '').trim().slice(0, 64);
  const link = store.getSmartLinkBySlug(slug);
  if (!link) {
    return res
      .status(404)
      .type('html')
      .send('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lien introuvable</title></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;color:#0f172a;margin:0;padding:24px;text-align:center"><div><h1 style="font-size:20px;margin:0 0 8px">Lien introuvable</h1><p style="color:#475569;font-size:14px;margin:0">Ce lien court n’existe plus ou a été supprimé.</p></div></body></html>');
  }

  let safeDest = '';
  try {
    const parsed = new URL(link.destinationUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      safeDest = parsed.toString();
    }
  } catch {
    safeDest = '';
  }
  if (!safeDest) {
    return res.status(400).type('text/plain').send('Invalid destination URL');
  }

  if (link.adminSuspended) {
    const safeTitle = escapeHtmlText(link.title);
    const safeReason = escapeHtmlText(link.adminSuspendReason || 'Ce lien est temporairement suspendu par la modération.');
    return res
      .status(403)
      .type('html')
      .send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;color:#0f172a;margin:0;padding:24px;text-align:center"><div><h1 style="font-size:20px;margin:0 0 8px">${safeTitle}</h1><p style="color:#475569;font-size:14px;margin:0">${safeReason}</p></div></body></html>`);
  }

  if (link.status === 'paused') {
    const safeTitle = escapeHtmlText(link.title);
    return res
      .status(410)
      .type('html')
      .send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;color:#0f172a;margin:0;padding:24px;text-align:center"><div><h1 style="font-size:20px;margin:0 0 8px">${safeTitle}</h1><p style="color:#475569;font-size:14px;margin:0">Ce lien est temporairement mis en pause par son propriétaire.</p></div></body></html>`);
  }

  const ua = String(req.headers['user-agent'] || '');
  const viaQr = String(req.query.qr || '') === '1';
  const parsedUa = parseSmartLinkUserAgent(ua);
  const referrerSource = resolveSmartLinkReferrer(String(req.headers.referer || ''), viaQr, ua);
  const countryCode = resolveSmartLinkCountry(req);
  const visitorIp = req.ip || req.socket.remoteAddress || 'unknown';

  // Always let the visitor redirect through, while softly capping click-event writes per IP/min to protect DB & Supabase egress
  if (consumeSoftRateLimit('smartlink_r', visitorIp, 60_000, 60)) {
    store.recordSmartLinkClick(link.id, {
      isBot: parsedUa.isBot,
      botReason: parsedUa.botReason,
      countryCode,
      device: parsedUa.device,
      os: parsedUa.os,
      browser: parsedUa.browser,
      referrerSource,
      viaQr,
    });
  }

  // Preview crawlers (WhatsApp, Facebook, X, Telegram, etc.) get crisp OG tags without being miscounted as human clicks
  if (parsedUa.isBot) {
    const safeTitle = escapeHtmlText(link.title);
    const safeDesc = escapeHtmlText(link.prefillMessage || link.channelLabel || `Lien officiel partagé via Genuis SEO (${link.platform})`);
    const safeUrl = escapeHtmlText(safeDest);
    return res
      .status(200)
      .type('html')
      .send(
        `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${safeTitle}</title>` +
          `<meta property="og:title" content="${safeTitle}">` +
          `<meta property="og:description" content="${safeDesc}">` +
          `<meta property="og:type" content="website">` +
          `<meta property="og:url" content="${safeUrl}">` +
          `<meta name="twitter:card" content="summary">` +
          `</head><body><a href="${safeUrl}">${safeTitle}</a></body></html>`
      );
  }

  res.setHeader('Cache-Control', 'no-store, max-age=0');
  return res.redirect(302, safeDest);
});

const smartLinkPlatformSchema = z.enum([
  'whatsapp',
  'whatsapp_channel',
  'facebook',
  'tiktok',
  'x',
  'instagram',
  'youtube',
  'linkedin',
  'telegram',
  'other',
]);

app.get('/api/smart-links', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.query.siteId === 'string' && req.query.siteId.trim() ? req.query.siteId.trim() : undefined;
  const lang = req.query.lang === 'en' ? 'en' : 'fr';
  if (siteId && !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const plan = getActorPlan(req.actor);
  const payload = store.buildSmartLinkAnalyticsPayload({
    baseUrl: getEffectiveAppUrl(req),
    organizationId: req.actor?.organizationId || store.getOrganization().id,
    siteId,
    isAdmin: req.actor?.role === 'admin',
    planCode: plan?.code,
    lang,
  });
  return res.json({ ok: true, ...payload });
});

app.post('/api/smart-links/whatsads-click', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const linkId = typeof req.body?.linkId === 'string' && req.body.linkId.trim() ? req.body.linkId.trim() : undefined;
  if (linkId) {
    const existing = store.getSmartLinkById(linkId);
    if (existing && !canActorAccessSmartLink(req.actor, existing)) {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
  }
  const result = store.recordSmartLinkWhatsAdsClick(linkId);
  return res.json({ ok: true, ...result });
});

app.post('/api/smart-links', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().max(100).optional(),
    platform: smartLinkPlatformSchema,
    title: z.string().min(2).max(120),
    originalInput: z.string().min(3).max(500),
    slug: z.string().max(48).optional(),
    prefillMessage: z.string().max(320).optional(),
    channelLabel: z.string().max(80).optional(),
    revenueCurrency: z.string().min(3).max(6).optional(),
    linkedStorefrontId: z.string().max(120).optional(),
    linkedStorefrontUrl: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_smart_link_payload' });
  }
  if (parsed.data.siteId && !canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const orgId = req.actor?.organizationId || store.getOrganization().id;
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin) {
    const plan = getActorPlan(req.actor);
    const limit = store.getSmartLinkLimitForPlan(plan?.code);
    const currentCount = store.getSmartLinks({ organizationId: orgId, isAdmin: false }).length;
    if (limit > 0 && currentCount >= limit) {
      return res.status(403).json({
        ok: false,
        error: 'smart_link_limit_reached',
        message: `Limite de ${limit} lien(s) atteinte pour votre forfait (${plan?.name || 'Gratuit'}).`,
      });
    }
  }
  try {
    const link = store.createSmartLink({
      organizationId: orgId,
      ownerUserId: req.actor?.userId,
      siteId: parsed.data.siteId || undefined,
      platform: parsed.data.platform,
      title: parsed.data.title,
      originalInput: parsed.data.originalInput,
      slug: parsed.data.slug,
      prefillMessage: parsed.data.prefillMessage,
      channelLabel: parsed.data.channelLabel,
      revenueCurrency: parsed.data.revenueCurrency,
      sourceProduct: 'genuis',
      linkedStorefrontId: parsed.data.linkedStorefrontId,
      linkedStorefrontUrl: parsed.data.linkedStorefrontUrl,
    });
    const cfg = store.getSmartLinksAdminConfig();
    const baseUrl = (cfg.shortDomain || getEffectiveAppUrl(req)).replace(/\/+$/, '');
    return res.status(201).json({
      ok: true,
      link: {
        ...link,
        shortUrl: `${baseUrl}/r/${encodeURIComponent(link.slug)}`,
        qrShortUrl: `${baseUrl}/r/${encodeURIComponent(link.slug)}?qr=1`,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'invalid_smart_link';
    return res.status(400).json({ ok: false, error: msg });
  }
});

app.patch('/api/smart-links/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSmartLinkById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'smart_link_not_found' });
  if (!canActorAccessSmartLink(req.actor, existing)) return res.status(403).json({ ok: false, error: 'forbidden' });

  const schema = z.object({
    title: z.string().min(2).max(120).optional(),
    platform: smartLinkPlatformSchema.optional(),
    originalInput: z.string().min(3).max(500).optional(),
    prefillMessage: z.string().max(320).optional(),
    channelLabel: z.string().max(80).optional(),
    status: z.enum(['active', 'paused']).optional(),
    revenueCurrency: z.string().min(3).max(6).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_smart_link_patch' });

  try {
    const updated = store.updateSmartLink(existing.id, parsed.data);
    return res.json({ ok: true, link: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'invalid_smart_link';
    return res.status(msg === 'link_suspended_by_admin' ? 403 : 400).json({ ok: false, error: msg });
  }
});

app.delete('/api/smart-links/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSmartLinkById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'smart_link_not_found' });
  if (!canActorAccessSmartLink(req.actor, existing)) return res.status(403).json({ ok: false, error: 'forbidden' });
  store.deleteSmartLink(existing.id);
  return res.json({ ok: true });
});

app.post('/api/smart-links/:id/conversion', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSmartLinkById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'smart_link_not_found' });
  if (!canActorAccessSmartLink(req.actor, existing)) return res.status(403).json({ ok: false, error: 'forbidden' });

  const schema = z.object({
    count: z.number().int().min(1).max(100).optional(),
    revenueAmount: z.number().min(0).max(1000000000).optional(),
    revenueCurrency: z.string().min(3).max(6).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_conversion_payload' });

  const { link: updated } = store.recordSmartLinkConversion(existing.id, { ...parsed.data, source: 'manual' });
  return res.json({ ok: true, link: updated });
});

// ==============================================================================
// Admin Smart Links Configuration, Supervision & Moderation
// ==============================================================================
app.get('/api/admin/smart-links/overview', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const overview = store.buildSmartLinksAdminOverview({
    baseUrl: getEffectiveAppUrl(req),
    bridgeSecretConfigured: Boolean(getWhatsAdsBridgeSecret()),
  });
  return res.json({ ok: true, ...overview });
});

app.put('/api/admin/smart-links/config', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    shortDomain: z.string().max(240).optional(),
    lowTrafficMonthlyVisitorsThreshold: z.number().int().min(0).max(1000000).optional(),
    lowClicks7dThreshold: z.number().int().min(0).max(100000).optional(),
    autoBoostZeroSales: z.boolean().optional(),
    whatsAdsBoostPromptEnabled: z.boolean().optional(),
    autoSyncWhatsAdsStorefronts: z.boolean().optional(),
    retentionDays: z.number().int().min(7).max(365).optional(),
    blockSuspiciousDomains: z.boolean().optional(),
    blockedDomains: z.array(z.string().max(120)).max(200).optional(),
    planLimits: z
      .object({
        free: z.number().int().min(0).max(10000).optional(),
        starter: z.number().int().min(0).max(10000).optional(),
        pro: z.number().int().min(0).max(10000).optional(),
        agency: z.number().int().min(0).max(100000).optional(),
        enterprise: z.number().int().min(0).max(100000).optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_admin_smart_links_config' });
  try {
    const config = store.updateSmartLinksAdminConfig({
      ...parsed.data,
      planLimits: parsed.data.planLimits
        ? {
            ...store.getSmartLinksAdminConfig().planLimits,
            ...parsed.data.planLimits,
          }
        : undefined,
    });
    return res.json({ ok: true, config });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'invalid_config';
    return res.status(400).json({ ok: false, error: msg });
  }
});

app.post('/api/admin/smart-links/:id/moderate', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    action: z.enum(['pause', 'suspend', 'restore', 'clear_flag']),
    reason: z.string().max(240).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_moderation_payload' });
  const updated = store.moderateSmartLink(req.params.id, parsed.data.action, parsed.data.reason);
  if (!updated) return res.status(404).json({ ok: false, error: 'smart_link_not_found' });
  return res.json({ ok: true, link: updated });
});

app.post('/api/admin/smart-links/sync-whatsads', requireApiActor('admin'), async (_req: AuthenticatedRequest, res) => {
  let remotePulled = 0;
  let remoteMode = 'local_only';
  try {
    const pull = await whatsAdsBridgeService.pullCanonicalAssets();
    remotePulled = pull.pulled;
    remoteMode = pull.mode;
  } catch {
    remoteMode = 'local_only';
  }
  let synced = 0;
  for (const s of store.getSites(false)) {
    if (s.sourceProduct === 'whatsads') {
      const link = store.syncWhatsAdsStorefrontSmartLink({
        storefrontId: s.externalSiteId || s.id,
        organizationId: s.organizationId,
        siteId: s.id,
        title: s.siteName,
        url: s.siteUrl,
        channelLabel: s.assetKind === 'local_store' ? 'Vitrine locale WhatsAds' : 'Site synchronisé WhatsAds',
      });
      if (link) synced += 1;
    }
  }
  return res.json({ ok: true, remotePulled, remoteMode, synced });
});

app.post('/api/admin/smart-links/cleanup-clicks', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const days =
    typeof req.body?.retentionDays === 'number' && Number.isFinite(req.body.retentionDays)
      ? Math.max(7, Math.min(365, Math.round(req.body.retentionDays)))
      : undefined;
  const result = store.cleanupOldSmartLinkClicks(days);
  return res.json({ ok: true, ...result });
});

// ==============================================================================
// HMAC-Protected Bridge Endpoints for Automatic WhatsAds Sales & Storefronts
// ==============================================================================
function requireWhatsAdsBridgeHmac(req: RawBodyRequest, res: Response): boolean {
  const secret = getWhatsAdsBridgeSecret();
  const rawBody = req.rawBody || JSON.stringify(req.body || {});
  const signature = req.header('X-WhatsAds-Signature') || req.header('X-Geniis-Signature');
  const timestamp = req.header('X-WhatsAds-Timestamp') || req.header('X-Geniis-Timestamp');
  const check = verifyBridgeSignature({
    secret,
    rawBody,
    signatureHeader: signature,
    timestampHeader: timestamp,
    requireTimestamp: true,
  });
  if (!check.ok) {
    res.status(check.reason === 'bridge_secret_not_configured' ? 503 : 401).json({
      ok: false,
      error: check.reason,
    });
    return false;
  }
  return true;
}

app.post('/api/bridge/smart-links/conversion', (req: RawBodyRequest, res) => {
  if (!requireWhatsAdsBridgeHmac(req, res)) return;
  const schema = z.object({
    linkId: z.string().max(100).optional(),
    slug: z.string().max(80).optional(),
    refTag: z.string().max(40).optional(),
    storefrontId: z.string().max(120).optional(),
    siteId: z.string().max(120).optional(),
    count: z.number().int().min(1).max(100).optional(),
    revenueAmount: z.number().min(0).max(1000000000).optional(),
    revenueCurrency: z.string().min(3).max(6).optional(),
    externalOrderId: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_bridge_conversion' });

  const matched = store.findSmartLinkForAutoConversion(parsed.data);
  if (!matched) return res.status(404).json({ ok: false, error: 'smart_link_not_matched' });

  const { link, duplicate } = store.recordSmartLinkConversion(matched.id, {
    count: parsed.data.count,
    revenueAmount: parsed.data.revenueAmount,
    revenueCurrency: parsed.data.revenueCurrency,
    source: 'verified_auto',
    externalOrderId: parsed.data.externalOrderId,
  });
  return res.json({ ok: true, duplicate: Boolean(duplicate), linkId: link?.id, verifiedConversions: link?.verifiedConversions || 0 });
});

app.post('/api/bridge/smart-links/sync-storefront', (req: RawBodyRequest, res) => {
  if (!requireWhatsAdsBridgeHmac(req, res)) return;
  const schema = z.object({
    storefrontId: z.string().min(2).max(120),
    organizationId: z.string().max(120).optional(),
    siteId: z.string().max(120).optional(),
    title: z.string().min(2).max(120),
    url: z.string().url().max(500),
    channelLabel: z.string().max(80).optional(),
    revenueCurrency: z.string().min(3).max(6).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_storefront_sync' });

  const link = store.syncWhatsAdsStorefrontSmartLink(parsed.data);
  if (!link) return res.status(400).json({ ok: false, error: 'storefront_sync_disabled_or_invalid_url' });
  const cfg = store.getSmartLinksAdminConfig();
  const baseUrl = (cfg.shortDomain || getEffectiveAppUrl(req)).replace(/\/+$/, '');
  return res.json({
    ok: true,
    link: {
      ...link,
      shortUrl: `${baseUrl}/r/${encodeURIComponent(link.slug)}`,
      qrShortUrl: `${baseUrl}/r/${encodeURIComponent(link.slug)}?qr=1`,
    },
  });
});

app.post('/api/smart-links/:id/health-check', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const existing = store.getSmartLinkById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'smart_link_not_found' });
  if (!canActorAccessSmartLink(req.actor, existing)) return res.status(403).json({ ok: false, error: 'forbidden' });

  const safeCheck = await validateSafePublicUrl(existing.destinationUrl);
  if (!safeCheck.ok || !safeCheck.normalizedUrl) {
    const updated = store.updateSmartLinkHealth(existing.id, { status: 'broken', httpCode: 0, latencyMs: 0 });
    return res.json({ ok: true, link: updated, error: safeCheck.reason || 'blocked_url' });
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch(safeCheck.normalizedUrl, {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'GenuisSEO-LinkHealth/1.0' },
    }).catch(async () =>
      fetch(safeCheck.normalizedUrl!, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'GenuisSEO-LinkHealth/1.0' },
      })
    );
    const latencyMs = Date.now() - started;
    const isBroken = resp.status >= 404 || resp.status >= 500;
    const status: 'ok' | 'broken' | 'slow' = isBroken ? 'broken' : latencyMs > 2800 ? 'slow' : 'ok';
    const updated = store.updateSmartLinkHealth(existing.id, { status, httpCode: resp.status, latencyMs });
    return res.json({ ok: true, link: updated });
  } catch {
    const latencyMs = Date.now() - started;
    const updated = store.updateSmartLinkHealth(existing.id, { status: 'broken', latencyMs });
    return res.json({ ok: true, link: updated });
  } finally {
    clearTimeout(timer);
  }
});

// ==============================================================================
// Bouclier Anti-Doublon Croisé (Local Pages ↔ Site Web ↔ Vitrine WhatsAds ↔ Liens)
// ==============================================================================
async function fetchSafePublicPageText(url: string): Promise<string> {
  const check = await validateSafePublicUrl(url);
  if (!check.ok || !check.normalizedUrl) return '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const resp = await fetch(check.normalizedUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'GenuisSEO-DuplicateShield/1.0',
        Accept: 'text/html,text/plain;q=0.8',
      },
    });
    if (!resp.ok || resp.status >= 300) return '';
    const html = await resp.text();
    return extractPlainTextFromHtml(html);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

app.post('/api/duplicates/check-local-page', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1).max(120),
    city: z.string().max(120).default(''),
    district: z.string().max(120).optional(),
    targetKeyword: z.string().max(160).default(''),
    title: z.string().max(180).optional(),
    bodyParagraph: z.string().max(4000).optional(),
    excludePageId: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_duplicate_check' });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(parsed.data.siteId);
  const orgId = site?.organizationId || req.actor?.organizationId || store.getOrganization().id;
  const result = checkLocalPageDraftDuplicates({
    siteId: parsed.data.siteId,
    siteName: site?.siteName,
    city: parsed.data.city,
    district: parsed.data.district,
    targetKeyword: parsed.data.targetKeyword,
    title: parsed.data.title,
    bodyParagraph: parsed.data.bodyParagraph,
    existingPages: store.getAllLocalPages().filter((p) => p.siteId === parsed.data.siteId),
    existingLinks: store.getSmartLinks({ organizationId: orgId, isAdmin: false }),
    existingBranches: store.getAllLocalBranches().filter((b) => b.siteId === parsed.data.siteId),
    excludePageId: parsed.data.excludePageId,
    canonicalDecisions: store.getDuplicateCanonicalDecisions({ organizationId: orgId, siteId: parsed.data.siteId }),
  });
  return res.json({ ok: true, ...result });
});

app.post('/api/duplicates/check-smart-link', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    platform: z.string().min(1).max(40),
    originalInput: z.string().max(500).default(''),
    title: z.string().max(120).optional(),
    channelLabel: z.string().max(80).optional(),
    excludeLinkId: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_link_duplicate_check' });
  const orgId = req.actor?.organizationId || store.getOrganization().id;
  const result = checkSmartLinkDraftDuplicates({
    platform: parsed.data.platform,
    originalInput: parsed.data.originalInput,
    title: parsed.data.title,
    channelLabel: parsed.data.channelLabel,
    existingLinks: store.getSmartLinks({ organizationId: orgId, isAdmin: false }),
    excludeLinkId: parsed.data.excludeLinkId,
  });
  return res.json({ ok: true, ...result });
});

app.post('/api/duplicates/two-voices', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().max(120).optional(),
    businessName: z.string().max(120).optional(),
    city: z.string().min(1).max(120),
    district: z.string().max(120).optional(),
    targetKeyword: z.string().min(1).max(160),
    phone: z.string().max(40).optional(),
    baseText: z.string().max(2000).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_two_voices_payload' });
  if (parsed.data.siteId && !canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = parsed.data.siteId ? store.getSiteById(parsed.data.siteId) : undefined;
  const variants = buildTwoVoiceVariants({
    businessName: parsed.data.businessName || site?.siteName || store.getOrganization().name,
    city: parsed.data.city,
    district: parsed.data.district,
    targetKeyword: parsed.data.targetKeyword,
    phone: parsed.data.phone || site?.localProfile?.phone,
    baseText: parsed.data.baseText,
  });
  return res.json({ ok: true, ...variants });
});

app.post('/api/duplicates/scan', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1).max(120),
    includeLiveFetch: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_scan_payload' });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const orgId = site.organizationId || req.actor?.organizationId || store.getOrganization().id;

  const pages = store.getAllLocalPages().filter((p) => p.siteId === site.id);
  const branches = store.getAllLocalBranches().filter((b) => b.siteId === site.id);
  const links = store.getSmartLinks({ organizationId: orgId, isAdmin: false });
  const canonicalDecisions = store.getDuplicateCanonicalDecisions({ organizationId: orgId, siteId: site.id });

  const liveTexts: Array<{ kind: 'site_url' | 'whatsads_storefront'; id: string; label: string; url: string; text: string }> = [];
  if (parsed.data.includeLiveFetch !== false) {
    const candidates: Array<{ kind: 'site_url' | 'whatsads_storefront'; id: string; label: string; url: string }> = [];
    if (site.siteUrl) {
      candidates.push({
        kind: site.sourceProduct === 'whatsads' ? 'whatsads_storefront' : 'site_url',
        id: site.id,
        label: site.siteName,
        url: site.siteUrl,
      });
    }
    const waLink = links.find((l) => l.sourceProduct === 'whatsads' && l.destinationUrl && l.destinationUrl !== site.siteUrl);
    if (waLink) {
      candidates.push({
        kind: 'whatsads_storefront',
        id: waLink.id,
        label: waLink.title,
        url: waLink.destinationUrl,
      });
    }
    const results = await Promise.all(
      candidates.slice(0, 2).map(async (c) => ({ ...c, text: await fetchSafePublicPageText(c.url) }))
    );
    for (const r of results) {
      if (r.text) liveTexts.push(r);
    }
  }

  const matches = runCrossEntityDuplicateScan({
    pages,
    links,
    branches,
    canonicalDecisions,
    liveTexts,
  });
  const unresolvedPenalty = matches
    .filter((m) => !m.resolvedCanonicalId)
    .reduce((sum, m) => sum + (m.severity === 'duplicate' ? 18 : 8), 0);
  const uniqueScorePct = Math.max(0, Math.min(100, 100 - unresolvedPenalty));

  return res.json({
    ok: true,
    scannedAt: new Date().toISOString(),
    uniqueScorePct,
    totalChecked: pages.length + links.length + branches.length + liveTexts.length,
    livePagesScanned: liveTexts.length,
    duplicatesCount: matches.filter((m) => m.severity === 'duplicate' && !m.resolvedCanonicalId).length,
    similarCount: matches.filter((m) => m.severity === 'similar' && !m.resolvedCanonicalId).length,
    matches,
    canonicalDecisions,
  });
});

app.post('/api/duplicates/canonical', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const kindSchema = z.enum(['local_page', 'smart_link', 'branch', 'site_url', 'whatsads_storefront']);
  const schema = z.object({
    siteId: z.string().max(120).optional(),
    pairKey: z.string().min(4).max(64),
    primaryKind: kindSchema,
    primaryId: z.string().min(1).max(120),
    primaryLabel: z.string().min(1).max(180),
    primaryUrl: z.string().max(500).optional(),
    secondaryKind: kindSchema,
    secondaryId: z.string().min(1).max(120),
    secondaryLabel: z.string().min(1).max(180),
    secondaryUrl: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_canonical_payload' });
  if (parsed.data.siteId && !canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = parsed.data.siteId ? store.getSiteById(parsed.data.siteId) : undefined;
  const orgId = site?.organizationId || req.actor?.organizationId || store.getOrganization().id;
  const decision = store.upsertDuplicateCanonicalDecision({
    organizationId: orgId,
    ...parsed.data,
  });
  return res.json({ ok: true, decision });
});

app.get('/api/admin/duplicates/radar', requireApiActor('admin'), (_req: AuthenticatedRequest, res) => {
  const sites = store.getSites(false);
  const allPages = store.getAllLocalPages();
  const allBranches = store.getAllLocalBranches();
  const allLinks = store.getSmartLinks({ isAdmin: true });
  const defaultOrg = store.getOrganization();
  const usersByOrg = new Map<string, string>();
  for (const s of sites) {
    if (s.organizationId && !usersByOrg.has(s.organizationId)) {
      usersByOrg.set(s.organizationId, s.organizationId === defaultOrg.id ? defaultOrg.name : s.siteName);
    }
  }

  const byKind = emptyByKind();
  const allItems: Array<
    import('./shared/types.js').DuplicateMatchItem & {
      organizationId: string;
      organizationName: string;
      siteId?: string;
      siteName?: string;
    }
  > = [];
  let totalScoreSum = 0;
  let scoreCount = 0;
  let canonicalResolvedCount = 0;

  for (const site of sites) {
    const pages = allPages.filter((p) => p.siteId === site.id);
    const branches = allBranches.filter((b) => b.siteId === site.id);
    const links = allLinks.filter((l) => l.organizationId === site.organizationId);
    const decisions = store.getDuplicateCanonicalDecisions({ organizationId: site.organizationId, siteId: site.id });
    canonicalResolvedCount += decisions.length;

    const stats = buildSiteDuplicateStats({
      site,
      pages,
      links,
      branches,
      canonicalDecisions: decisions,
    });
    totalScoreSum += stats.uniqueScorePct;
    scoreCount += 1;

    for (const m of stats.matches) {
      byKind[m.kind] = (byKind[m.kind] || 0) + 1;
      allItems.push({
        ...m,
        organizationId: site.organizationId,
        organizationName: usersByOrg.get(site.organizationId) || defaultOrg.name,
        siteId: site.id,
        siteName: site.siteName,
      });
    }
  }

  const dedupedItems = Array.from(new Map(allItems.map((i) => [`${i.organizationId}:${i.pairKey}`, i])).values()).sort(
    (a, b) => b.scorePct - a.scorePct
  );

  return res.json({
    ok: true,
    summary: {
      totalSites: sites.length,
      totalLocalPages: allPages.length,
      totalLinks: allLinks.length,
      totalMatches: dedupedItems.length,
      duplicatesCount: dedupedItems.filter((i) => i.severity === 'duplicate' && !i.resolvedCanonicalId).length,
      similarCount: dedupedItems.filter((i) => i.severity === 'similar' && !i.resolvedCanonicalId).length,
      canonicalResolvedCount,
      avgUniqueScorePct: scoreCount > 0 ? Math.round(totalScoreSum / scoreCount) : 100,
    },
    byKind,
    items: dedupedItems.slice(0, 120),
  });
});

app.post('/api/social/comments/analyze', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    channelId: z.string().optional(),
    platform: z.enum(['whatsapp', 'youtube', 'facebook', 'instagram', 'linkedin', 'tiktok', 'x', 'pinterest']),
    channelName: z.string().min(1).max(120),
    sourceTitle: z.string().min(1).max(180),
    authorLabel: z.string().max(80).optional(),
    commentText: z.string().min(5).max(1200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_comment_payload' });
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const comment = store.analyzeAndStoreSocialComment(parsed.data);
  return res.status(201).json({ ok: true, comment });
});

app.post('/api/social/comments/:id/convert-opportunity', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSocialComments().find((c) => c.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'comment_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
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

app.post('/api/semantic-injection/apply', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }

  const flags = store.getFeatureFlags();
  const plan = getActorPlan(req.actor);
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (parsed.data.mode === 'manual') {
    if (flags.semanticInjectionManual === false) {
      return res.status(403).json({ ok: false, error: 'Injection manuelle désactivée globalement par l’administrateur.' });
    }
    const manualEnt = getActorFeatureEntitlement(req.actor, 'manual_semantic_injection');
    if (plan.manualSemanticInjectionEnabled === false && !manualEnt?.allowed) {
      return res.status(403).json({
        ok: false,
        error: `L’injection sémantique manuelle n’est pas incluse dans le forfait ${plan.name}. Activez-la dans Admin → Forfaits.`,
      });
    }
  } else {
    if (flags.semanticInjectionAuto === false) {
      return res.status(403).json({ ok: false, error: 'Injection automatique désactivée globalement par l’administrateur.' });
    }
    const autoEnt = getActorFeatureEntitlement(req.actor, 'auto_semantic_injection');
    if (plan.autoSemanticInjectionEnabled === false && !autoEnt?.allowed) {
      return res.status(403).json({
        ok: false,
        error: `L’injection automatique sécurisée n’est pas incluse dans le forfait ${plan.name}. Passez en Professional/Agency ou activez-la dans Admin.`,
      });
    }
    const autoLimit =
      typeof autoEnt?.limit === 'number' && autoEnt.limit > 0
        ? autoEnt.limit
        : plan.autoInjectionMonthlyLimit;
    if (!isAdmin && typeof autoLimit === 'number' && autoLimit > 0) {
      const allowedIds = getActorAllowedSiteIds(req.actor);
      const monthPrefix = new Date().toISOString().slice(0, 7);
      const usedAutoCount = store
        .getSeoDiffGuards()
        .filter(
          (g) =>
            g.createdAt.startsWith(monthPrefix) &&
            g.summary.includes('Injection (auto_safe)') &&
            (allowedIds === null || allowedIds.includes(g.siteId))
        ).length;
      if (usedAutoCount >= autoLimit) {
        return res.status(403).json({
          ok: false,
          error: `Quota mensuel d’injection automatique atteint (${autoLimit}/mois pour le forfait ${plan.name}).`,
        });
      }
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

  // Envoi réel signé Bridge V1 vers WordPress uniquement si le site est connecté & configuré
  const site = store.getSiteById(parsed.data.siteId);
  let wordpressHookTriggered = false;
  let wordpressSyncStatus: 'delivered' | 'not_configured' | 'failed' = 'not_configured';
  let wordpressSyncDetail = 'Connexion WordPress sécurisée non configurée ; modification journalisée avec possibilité d’annulation.';
  const siteWpCreds = site ? store.getSiteWpBridgeSecret(site.id) : null;
  const wpSecret = siteWpCreds?.secret || getGeniisBridgeSecret();
  const wpKeyId = siteWpCreds?.keyId || getGeniisBridgeKeyId();
  if (site && wpSecret && (site.sourceProduct === 'wordpress' || site.verificationMethod === 'wordpress' || Boolean(site.wpBridgeSecretConfigured))) {
    const wpCall = await callWordPressBridgeHook({
      site,
      endpoint: 'semantic-inject',
      bodyPayload: {
        targetUrl: parsed.data.targetUrl,
        h2: parsed.data.injectedContent.h2,
        paragraph: parsed.data.injectedContent.paragraph,
        faqJsonLd: parsed.data.injectedContent.faqJsonLd || '',
        mode: parsed.data.mode,
        placement: placementKey,
        diffGuardId: guard.id,
      },
      wpSecret,
      wpKeyId,
      saasUrl: getEffectiveAppUrl(req),
      timeoutMs: 6000,
    });
    if (wpCall.ok) {
      wordpressHookTriggered = true;
      wordpressSyncStatus = 'delivered';
      wordpressSyncDetail = 'Bloc transmis et appliqué sur WordPress via Bridge V1 HMAC.';
    } else if (wpCall.error === 'unsafe_wp_url') {
      wordpressSyncStatus = 'failed';
      wordpressSyncDetail = 'URL WordPress refusée par la protection réseau.';
    } else if (wpCall.status > 0) {
      wordpressSyncStatus = 'failed';
      wordpressSyncDetail = `WordPress a répondu HTTP ${wpCall.status}. Vérifiez le secret HMAC du plugin.`;
    } else {
      wordpressSyncStatus = 'failed';
      wordpressSyncDetail = 'Connecteur WordPress injoignable. Changement sauvegardé dans Rollback Guard.';
    }
  }

  store.flushSupabaseNow();
  return res.json({
    ok: true,
    appliedAt: new Date().toISOString(),
    mode: parsed.data.mode,
    placement: placementKey,
    wordpressHookTriggered,
    wordpressSyncStatus,
    diffGuardId: guard.id,
    notice: `Injection enregistrée sur « ${placementLabel} » (Rollback Guard actif). ${wordpressSyncDetail}`,
  });
});

app.post('/api/recovery/scan', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const scan = store.scanRecoveryAnomalies(site.id);
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, ...scan });
});

app.patch('/api/recovery/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getRecoveryIncidents().find((r) => r.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'incident_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const schema = z.object({
    causalityStatus: z.enum(['hypothesis', 'verified']).optional(),
    status: z.enum(['investigating', 'mitigating', 'verified', 'closed']).optional(),
    probableCause: z.string().min(3).max(260).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_recovery_update' });
  const incident = store.updateRecoveryIncident(req.params.id, parsed.data);
  if (!incident) return res.status(404).json({ ok: false, error: 'incident_not_found' });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, incident });
});

const agencyClientExtraSchema = z.object({
  contactPhone: z.string().max(60).optional(),
  companyLegalName: z.string().max(160).optional(),
  address: z.string().max(240).optional(),
  countryCode: z.string().max(4).optional(),
  city: z.string().max(100).optional(),
  pricingMode: z.enum(['markup_pct', 'custom_price']).optional(),
  baseWholesaleEur: z.number().min(0).max(1_000_000).optional(),
  markupPct: z.number().min(0).max(500).optional(),
  customMonthlyPriceEur: z.number().min(0).max(1_000_000).optional(),
  currency: z.string().max(6).optional(),
  billingCycle: z.enum(['monthly', 'annual']).optional(),
  assignedSiteIds: z.array(z.string().max(80)).max(200).optional(),
  notes: z.string().max(2000).optional(),
  status: z.enum(['active', 'paused']).optional(),
});

app.post('/api/agency/clients', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const schema = z
    .object({
      clientName: z.string().min(2).max(120),
      contactEmail: z.string().email().max(160),
      sitesQuota: z.number().int().min(1).max(200).default(3),
      creditsQuota: z.number().int().min(10).max(10000).default(250),
      whiteLabelEnabled: z.boolean().default(false),
    })
    .merge(agencyClientExtraSchema);
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_client' });
  const { clientName, contactEmail, sitesQuota, creditsQuota, whiteLabelEnabled, ...extraPatch } = parsed.data;
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && Array.isArray(extraPatch.assignedSiteIds)) {
    const unauthorizedSite = extraPatch.assignedSiteIds.find((sid) => !canActorAccessSite(req.actor, sid));
    if (unauthorizedSite) {
      return res.status(403).json({ ok: false, error: 'site_access_denied' });
    }
  }
  const client = store.addAgencyClient({
    clientName,
    contactEmail,
    sitesQuota,
    creditsQuota,
    whiteLabelEnabled,
    ownerAgencyEmail: req.actor?.email,
    assignedSiteIds: extraPatch.assignedSiteIds,
  });
  const finalClient =
    Object.keys(extraPatch).length > 0 ? store.updateAgencyClient(client.id, extraPatch, req.actor?.email, isAdmin) || client : client;
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, client: finalClient });
});

// ==============================================================================
// PageSpeed Officiel (Google PSI v5) + Audit Images + Audits Programmés
// ==============================================================================
async function executeScheduledAuditJob(item: ReturnType<typeof store.getScheduledAudits>[number]) {
  const site = store.getSiteById(item.siteId);
  if (!site) {
    return store.markScheduledAuditRun(item.id, {
      score: null,
      status: 'error',
      note: 'Site introuvable lors de l’exécution programmée.',
    });
  }
  try {
    let score: number | null = null;
    let note = '';
    if (item.kind === 'pagespeed') {
      const mobile = item.strategy !== 'desktop' ? await runOfficialPageSpeedAudit(site.siteUrl, 'mobile') : null;
      const desktop = item.strategy !== 'mobile' ? await runOfficialPageSpeedAudit(site.siteUrl, 'desktop') : null;
      const vals = [mobile?.scores.performance, desktop?.scores.performance].filter(
        (v): v is number => typeof v === 'number'
      );
      score = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
      note =
        score !== null
          ? `PageSpeed officiel exécuté (Perf ${score}/100)`
          : mobile?.notice || desktop?.notice || 'API PageSpeed temporairement indisponible';
    } else if (item.kind === 'images') {
      const imgReport = await runDeepImageAudit(site.id, site.siteUrl);
      score = imgReport.healthScore;
      note = `Audit Images : ${imgReport.totalImages} analysées, ${imgReport.brokenCount} cassée(s), ${imgReport.missingAltCount} sans ALT`;
    } else {
      const report = await runRealSeoAudit(site, item.kind === 'deep' ? 'deep' : 'express');
      store.saveAudit(report);
      score = report.seoScore;
      note = `Audit ${item.kind} terminé (${report.seoScore}/100, ${report.criticalCount} critique(s))`;
    }
    const prev = item.lastScore;
    const dropPts =
      typeof prev === 'number' && typeof score === 'number' ? prev - score : null;
    const dropped = dropPts !== null && dropPts >= item.alertDropThresholdPts;
    const status: 'ok' | 'regression_alert' = dropped ? 'regression_alert' : 'ok';
    if (dropped && dropPts !== null) {
      note = `Alerte régression (-${dropPts} pts) · ${note}`;
      store.addAuditLog({
        sourceProduct: 'genius_seo',
        endpoint: `scheduler:${item.kind}`,
        outcome: 'error',
        statusCode: 200,
        note: `[ALERTE] ${site.siteName} : ${note}`,
      });
    }
    store.invalidateCache('bootstrap');
    return store.markScheduledAuditRun(item.id, { score, status, note });
  } catch (err) {
    return store.markScheduledAuditRun(item.id, {
      score: null,
      status: 'error',
      note: err instanceof Error ? err.message : 'Erreur d’exécution',
    });
  }
}

app.post('/api/audit/pagespeed', requireApiActor('viewer'), auditLimiter, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().optional(),
    url: z.string().optional(),
    strategy: z.enum(['mobile', 'desktop', 'both']).default('both'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_pagespeed_payload' });
  const site = parsed.data.siteId ? store.getSiteById(parsed.data.siteId) : undefined;
  if (parsed.data.siteId && (!site || !canActorAccessSite(req.actor, site.id))) {
    return res.status(site ? 403 : 404).json({ ok: false, error: site ? 'site_access_denied' : 'site_not_found' });
  }
  const targetUrl = (parsed.data.url || site?.siteUrl || '').trim();
  if (!targetUrl) return res.status(400).json({ ok: false, error: 'missing_url' });
  const safeCheck = await validateSafePublicUrl(targetUrl, { requireHttps: false, resolveDns: true });
  if (!safeCheck.ok || !safeCheck.normalizedUrl) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeCheck.reason || 'unsafe'}` });
  }

  const [mobile, desktop] = await Promise.all([
    parsed.data.strategy === 'desktop' ? Promise.resolve(null) : runOfficialPageSpeedAudit(safeCheck.normalizedUrl, 'mobile'),
    parsed.data.strategy === 'mobile' ? Promise.resolve(null) : runOfficialPageSpeedAudit(safeCheck.normalizedUrl, 'desktop'),
  ]);
  return res.json({ ok: true, url: safeCheck.normalizedUrl, mobile, desktop });
});

app.post('/api/audit/images', requireApiActor('viewer'), auditLimiter, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().optional(),
    url: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_image_audit_payload' });
  const site = parsed.data.siteId ? store.getSiteById(parsed.data.siteId) : undefined;
  if (parsed.data.siteId && (!site || !canActorAccessSite(req.actor, site.id))) {
    return res.status(site ? 403 : 404).json({ ok: false, error: site ? 'site_access_denied' : 'site_not_found' });
  }
  const targetUrl = (parsed.data.url || site?.siteUrl || '').trim();
  if (!targetUrl) return res.status(400).json({ ok: false, error: 'missing_url' });
  const safeCheck = await validateSafePublicUrl(targetUrl, { requireHttps: false, resolveDns: true });
  if (!safeCheck.ok || !safeCheck.normalizedUrl) {
    return res.status(400).json({ ok: false, error: `url_rejected:${safeCheck.reason || 'unsafe'}` });
  }
  try {
    const report = await runDeepImageAudit(site?.id || 'custom', safeCheck.normalizedUrl);
    return res.json({ ok: true, report });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'image_audit_failed' });
  }
});

app.get('/api/audits/scheduled', requireApiActor('viewer'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : undefined;
  if (siteId && !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const allowedIds = getActorAllowedSiteIds(req.actor);
  const list = store
    .getScheduledAudits(siteId)
    .filter((item) => allowedIds === null || allowedIds.includes(item.siteId));
  return res.json({ ok: true, scheduledAudits: list });
});

app.post('/api/audits/scheduled', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    label: z.string().min(2).max(120),
    kind: z.enum(['express', 'deep', 'pagespeed', 'images']).default('deep'),
    strategy: z.enum(['mobile', 'desktop', 'both']).default('both'),
    frequency: z.enum(['once', 'daily', 'weekly', 'monthly']).default('weekly'),
    scheduledAt: z.string().min(10),
    timezone: z.string().max(80).default('UTC'),
    alertDropThresholdPts: z.number().min(1).max(50).default(5),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_schedule_payload', details: parsed.error.flatten() });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const created = store.createScheduledAudit(parsed.data);
  if (!created) return res.status(404).json({ ok: false, error: 'site_not_found' });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.status(201).json({ ok: true, scheduledAudit: created });
});

app.patch('/api/audits/scheduled/:id', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const existing = store.getScheduledAudits().find((s) => s.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'schedule_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const schema = z.object({
    label: z.string().min(2).max(120).optional(),
    kind: z.enum(['express', 'deep', 'pagespeed', 'images']).optional(),
    strategy: z.enum(['mobile', 'desktop', 'both']).optional(),
    frequency: z.enum(['once', 'daily', 'weekly', 'monthly']).optional(),
    scheduledAt: z.string().min(10).optional(),
    timezone: z.string().max(80).optional(),
    status: z.enum(['active', 'paused', 'completed']).optional(),
    alertDropThresholdPts: z.number().min(1).max(50).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_schedule_update' });
  const updated = store.updateScheduledAudit(req.params.id, parsed.data);
  if (!updated) return res.status(404).json({ ok: false, error: 'schedule_not_found' });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, scheduledAudit: updated });
});

app.delete('/api/audits/scheduled/:id', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const existing = store.getScheduledAudits().find((s) => s.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'schedule_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const ok = store.deleteScheduledAudit(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'schedule_not_found' });
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true });
});

app.post('/api/audits/scheduled/:id/run-now', requireApiActor('editor'), requireModulePermission('audits'), auditLimiter, async (req: AuthenticatedRequest, res) => {
  const item = store.getScheduledAudits().find((s) => s.id === req.params.id);
  if (!item) return res.status(404).json({ ok: false, error: 'schedule_not_found' });
  if (!canActorAccessSite(req.actor, item.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const updated = await executeScheduledAuditJob(item);
  return res.json({ ok: true, scheduledAudit: updated });
});

// ==============================================================================
// Agency Pro White-Label Suite (strictly agency/admin/owner; wholesale discount admin-only)
// ==============================================================================
const safeUrlFieldSchema = z
  .string()
  .max(500)
  .refine((v) => v === '' || (!/^data:/i.test(v) && !v.includes(';base64,') && (v.startsWith('/') || /^https?:\/\//i.test(v))), {
    message: 'invalid_or_base64_url',
  });

const agencyProfilePatchSchema = z.object({
  agencyName: z.string().min(1).max(140).optional(),
  tagline: z.string().max(260).optional(),
  logoLightUrl: safeUrlFieldSchema.optional(),
  logoDarkUrl: safeUrlFieldSchema.optional(),
  faviconUrl: safeUrlFieldSchema.optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
  customDomain: z.string().max(160).optional(),
  contactEmail: z.string().email().max(160).or(z.literal('')).optional(),
  phone: z.string().max(60).optional(),
  whatsapp: z.string().max(60).optional(),
  address: z.string().max(240).optional(),
  city: z.string().max(100).optional(),
  countryCode: z.string().max(4).optional(),
  legalName: z.string().max(180).optional(),
  registrationNumber: z.string().max(80).optional(),
  taxNumber: z.string().max(80).optional(),
  bankDetails: z.string().max(600).optional(),
  defaultCurrency: z.string().max(6).optional(),
  defaultMarkupPct: z.number().min(0).max(500).optional(),
  adminWholesaleDiscountPct: z.number().min(0).max(80).optional(),
  defaultPaymentTermsDays: z.number().int().min(0).max(365).optional(),
  legalClauses: z.string().max(4000).optional(),
  reportFooterNote: z.string().max(500).optional(),
});

app.get('/api/agency/profile', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  return res.json({ ok: true, profile: store.getAgencyProfile(isAdmin ? undefined : req.actor?.email) });
});

app.put('/api/agency/profile', requireAgencyOrAdmin(), requireFeatureEntitlement('agency_white_label'), async (req: AuthenticatedRequest, res) => {
  const rawBody = (req.body || {}) as Record<string, unknown>;
  const logoFields = [rawBody.logoLightUrl, rawBody.logoDarkUrl, rawBody.faviconUrl];
  if (logoFields.some((v) => typeof v === 'string' && (/^data:/i.test(v.trim()) || /;base64,/i.test(v)))) {
    store.recordBase64Blocked(1);
    return res.status(400).json({
      ok: false,
      error: 'base64_media_forbidden',
      message: 'Format image inline non accepté. Téléversez votre logo via le sélecteur de fichier.',
    });
  }
  const parsed = agencyProfilePatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_agency_profile', details: parsed.error.flatten() });
  }
  const safePatch: Record<string, unknown> = { ...parsed.data };
  // Only platform Admins can modify the wholesale discount granted to agencies
  const actorRole = String(req.actor?.role || '').toLowerCase();
  const isAdmin = actorRole === 'admin' || actorRole === 'owner';
  if (!isAdmin) {
    delete safePatch.adminWholesaleDiscountPct;
  }
  const profile = store.updateAgencyProfile(safePatch, isAdmin ? undefined : req.actor?.email);
  store.invalidateCache('bootstrap');
  if (store.getSupabaseClient()) {
    try {
      await store.pushStateToSupabase();
    } catch (syncErr) {
      console.warn('[Supabase immediate agency profile sync warning]', syncErr instanceof Error ? syncErr.message : syncErr);
    }
  }
  return res.json({ ok: true, profile });
});

app.patch('/api/agency/clients/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const patchSchema = z
    .object({
      clientName: z.string().min(2).max(120).optional(),
      contactEmail: z.string().email().max(160).optional(),
      sitesQuota: z.number().int().min(1).max(200).optional(),
      creditsQuota: z.number().int().min(10).max(10000).optional(),
      whiteLabelEnabled: z.boolean().optional(),
    })
    .merge(agencyClientExtraSchema);
  const parsed = patchSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_client_patch' });
  const existing = store.getAgencyClientById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'client_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!store.canActorAccessAgencyClient(req.params.id, req.actor?.email, isAdmin)) {
    return res.status(403).json({ ok: false, error: 'agency_client_access_denied' });
  }
  if (!isAdmin && Array.isArray(parsed.data.assignedSiteIds)) {
    const denied = parsed.data.assignedSiteIds.find((sid) => !canActorAccessSite(req.actor, sid));
    if (denied) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const client = store.updateAgencyClient(req.params.id, parsed.data, req.actor?.email, isAdmin);
  if (!client) return res.status(404).json({ ok: false, error: 'client_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, client });
});

app.delete('/api/agency/clients/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const existing = store.getAgencyClientById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'client_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!store.canActorAccessAgencyClient(req.params.id, req.actor?.email, isAdmin)) {
    return res.status(403).json({ ok: false, error: 'agency_client_access_denied' });
  }
  const ok = store.deleteAgencyClient(req.params.id, req.actor?.email, isAdmin);
  if (!ok) return res.status(404).json({ ok: false, error: 'client_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

// ==============================================================================
// White-Label Client Portal Endpoint (Signed share token OR agency/admin session)
// ==============================================================================
function getPortalTokenSecret(): string {
  return getOrCreateRuntimeSecret(['SESSION_SIGNING_SECRET', 'TEST_SESSION_SECRET'], 'portal_share');
}

function createPortalShareToken(clientId: string): string {
  return crypto
    .createHmac('sha256', getPortalTokenSecret())
    .update(`portal_share_v1:${clientId}`)
    .digest('base64url');
}

function verifyPortalShareToken(clientId: string, token: string): boolean {
  if (!token || token.length < 20) return false;
  const expected = createPortalShareToken(clientId);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

app.get('/api/agency/clients/:id/portal-link', requireAgencyOrAdmin(), requireFeatureEntitlement('agency_client_portal'), (req: AuthenticatedRequest, res) => {
  const clientId = String(req.params.id || '').trim();
  const client = store.getAgencyClientById(clientId);
  if (!client) {
    return res.status(404).json({ ok: false, error: 'client_not_found' });
  }
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!store.canActorAccessAgencyClient(clientId, req.actor?.email, isAdmin)) {
    return res.status(403).json({ ok: false, error: 'agency_client_access_denied' });
  }
  const token = createPortalShareToken(client.id);
  const path = `/?portal=${encodeURIComponent(client.id)}&t=${encodeURIComponent(token)}`;
  return res.json({ ok: true, clientId: client.id, token, path });
});

app.get('/api/portal/:clientId', async (req, res) => {
  const clientId = String(req.params.clientId || '').trim();
  const suppliedToken = typeof req.query.t === 'string' ? req.query.t.trim() : '';
  const hasValidToken = verifyPortalShareToken(clientId, suppliedToken);

  const client = store.getAgencyClientById(clientId);
  if (!client) {
    return res.status(404).json({ ok: false, error: 'client_not_found', message: 'Portail client introuvable.' });
  }

  if (!hasValidToken) {
    const actorResult = await resolveApiActor(req);
    const isAdmin = actorResult.ok && (actorResult.actor.role === 'admin' || actorResult.actor.role === 'owner');
    const isOwningAgency =
      actorResult.ok &&
      actorResult.actor.role === 'agency' &&
      store.canActorAccessAgencyClient(clientId, actorResult.actor.email, false);
    const allowed = actorResult.ok && actorResult.actor.authenticated && (isAdmin || isOwningAgency);
    if (!allowed) {
      return res.status(403).json({
        ok: false,
        error: 'portal_access_denied',
        message: 'Lien de partage invalide ou expiré. Demandez un nouveau lien à votre agence.',
      });
    }
  }

  const assignedSiteIds = client.assignedSiteIds || [];
  const allSites = store.getSites(false);
  const clientSites = allSites.filter((s) => assignedSiteIds.includes(s.id));
  const clientKeywords = store.getKeywords().filter((k) => assignedSiteIds.includes(k.siteId));
  const clientAudits = store.getAudits().filter((a) => assignedSiteIds.includes(a.siteId));
  const agencyProfile = store.getAgencyProfile(client.ownerAgencyEmail);

  // Strip personal contact details, internal margins, wholesale costs, and confidential notes
  const safeClient = {
    id: client.id,
    clientName: client.clientName,
    companyLegalName: client.companyLegalName,
    city: client.city,
    countryCode: client.countryCode,
    whiteLabelEnabled: client.whiteLabelEnabled,
    status: client.status,
    sitesCount: clientSites.length,
  };

  const safeAgency = {
    agencyName: agencyProfile.agencyName,
    tagline: agencyProfile.tagline,
    logoLightUrl: agencyProfile.logoLightUrl,
    logoDarkUrl: agencyProfile.logoDarkUrl,
    primaryColor: agencyProfile.primaryColor || '#4f46e5',
    customDomain: agencyProfile.customDomain,
    contactEmail: agencyProfile.contactEmail,
    phone: agencyProfile.phone,
    reportFooterNote: agencyProfile.reportFooterNote,
  };

  const copilotConfig = store.getAgencyCopilotConfig(client.ownerAgencyEmail);
  const clientOverride = copilotConfig.clientOverrides?.[client.id];
  const portalCopilot = {
    enabled: clientOverride ? clientOverride.enabled : copilotConfig.enabled,
    assistantName: (copilotConfig.assistantName || '').trim() || `Assistant ${agencyProfile.agencyName}`,
    welcomeMessage: clientOverride?.welcomeMessage || copilotConfig.welcomeMessage || '',
    defaultTone: copilotConfig.defaultTone || 'simple',
    allowedModules: clientOverride?.allowedModules?.length ? clientOverride.allowedModules : copilotConfig.allowedModules,
  };

  return res.json({
    ok: true,
    client: safeClient,
    agency: safeAgency,
    sites: clientSites,
    keywords: clientKeywords,
    audits: clientAudits,
    copilot: portalCopilot,
  });
});

app.post('/api/portal/:clientId/copilot/chat', async (req, res) => {
  const clientId = String(req.params.clientId || '').trim();
  const suppliedToken = typeof req.body?.token === 'string'
    ? req.body.token.trim()
    : typeof req.query.t === 'string'
      ? req.query.t.trim()
      : '';
  const hasValidToken = verifyPortalShareToken(clientId, suppliedToken);

  const client = store.getAgencyClientById(clientId);
  if (!client) {
    return res.status(404).json({ ok: false, error: 'client_not_found' });
  }

  if (!hasValidToken) {
    const actorResult = await resolveApiActor(req);
    const isAdmin = actorResult.ok && (actorResult.actor.role === 'admin' || actorResult.actor.role === 'owner');
    const isOwningAgency =
      actorResult.ok &&
      actorResult.actor.role === 'agency' &&
      store.canActorAccessAgencyClient(clientId, actorResult.actor.email, false);
    const allowed = actorResult.ok && actorResult.actor.authenticated && (isAdmin || isOwningAgency);
    if (!allowed) {
      return res.status(403).json({ ok: false, error: 'portal_access_denied' });
    }
  }

  const agencyProfile = store.getAgencyProfile(client.ownerAgencyEmail);
  const copilotConfig = store.getAgencyCopilotConfig(client.ownerAgencyEmail);
  const clientOverride = copilotConfig.clientOverrides?.[client.id];
  const isEnabled = clientOverride ? clientOverride.enabled : copilotConfig.enabled;
  if (!isEnabled) {
    return res.status(403).json({ ok: false, error: 'portal_copilot_disabled' });
  }

  const message = String(req.body?.message || '').trim().slice(0, 1200);
  if (!message) return res.status(400).json({ ok: false, error: 'empty_message' });
  const clientMsgId = typeof req.body?.clientMsgId === 'string' ? req.body.clientMsgId.trim().slice(0, 100) : '';
  const portalIdemKey = clientMsgId ? `portal:${clientId}:${clientMsgId}` : '';
  if (portalIdemKey) {
    const cachedPortal = copilotIdempotencyCache.get(portalIdemKey) as Record<string, unknown> | undefined;
    if (cachedPortal) {
      return res.json({ ...cachedPortal, deduplicated: true });
    }
  }
  const lang = normalizeCopilotLang(req.body?.lang, 'fr');
  const previousLang = typeof req.body?.previousLang === 'string' ? normalizeCopilotLang(req.body.previousLang, lang) : undefined;
  const lastTopic = typeof req.body?.lastTopic === 'string' ? req.body.lastTopic.slice(0, 40) : undefined;
  const siteId = typeof req.body?.siteId === 'string' ? req.body.siteId : undefined;

  const { assistantMessage, detectedTopic } = generatePortalCopilotReply({
    client,
    agency: agencyProfile,
    config: copilotConfig,
    message,
    lang,
    previousLang,
    lastTopic,
    siteId,
  });

  const portalPayload = {
    ok: true,
    assistantMessage,
    detectedTopic,
    brandName: (copilotConfig.assistantName || '').trim() || `Assistant ${agencyProfile.agencyName}`,
  };
  if (portalIdemKey) {
    copilotIdempotencyCache.set(portalIdemKey, portalPayload);
  }
  return res.json(portalPayload);
});

const docLineSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1).max(300),
  quantity: z.number().min(0).max(10000),
  unitPrice: z.number().min(0).max(1000000),
  wholesaleUnitCost: z.number().min(0).max(1000000).optional(),
  taxPct: z.number().min(0).max(50).optional(),
});

app.get('/api/agency/quotes', requireAgencyOrAdmin(), requireFeatureEntitlement('agency_quotes_invoices'), (req: AuthenticatedRequest, res) => {
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  return res.json({ ok: true, quotes: store.getAgencyQuotes(req.actor?.email, isAdmin) });
});

app.post('/api/agency/quotes', requireAgencyOrAdmin(), requireFeatureEntitlement('agency_quotes_invoices'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    clientId: z.string().min(1),
    currency: z.string().max(6).default('EUR'),
    validUntil: z.string().min(8),
    lines: z.array(docLineSchema).min(1),
    clauses: z.string().max(2000).optional(),
    notes: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_quote' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!store.canActorAccessAgencyClient(parsed.data.clientId, req.actor?.email, isAdmin)) {
    return res.status(403).json({ ok: false, error: 'agency_client_access_denied' });
  }
  const quote = store.createAgencyQuote({ ...parsed.data, ownerAgencyEmail: req.actor?.email });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, quote });
});

app.patch('/api/agency/quotes/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const patchSchema = z.object({
    status: z.enum(['draft', 'sent', 'accepted', 'rejected', 'converted']).optional(),
    validUntil: z.string().min(8).optional(),
    currency: z.string().max(6).optional(),
    lines: z.array(docLineSchema).min(1).optional(),
    clauses: z.string().max(2000).optional(),
    notes: z.string().max(1000).optional(),
  });
  const parsed = patchSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_quote_patch' });
  const existing = store.getAgencyQuoteById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'quote_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_quote_access_denied' });
  }
  const quote = store.updateAgencyQuote(req.params.id, parsed.data);
  if (!quote) return res.status(404).json({ ok: false, error: 'quote_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, quote });
});

app.delete('/api/agency/quotes/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const existing = store.getAgencyQuoteById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'quote_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_quote_access_denied' });
  }
  const ok = store.deleteAgencyQuote(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'quote_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

app.post('/api/agency/quotes/:id/convert', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const existing = store.getAgencyQuoteById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'quote_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_quote_access_denied' });
  }
  const invoice = store.convertQuoteToInvoice(req.params.id);
  if (!invoice) return res.status(404).json({ ok: false, error: 'quote_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, invoice });
});

app.get('/api/agency/invoices', requireAgencyOrAdmin(), requireFeatureEntitlement('agency_quotes_invoices'), (req: AuthenticatedRequest, res) => {
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  return res.json({ ok: true, invoices: store.getAgencyInvoices(req.actor?.email, isAdmin) });
});

app.post('/api/agency/invoices', requireAgencyOrAdmin(), requireFeatureEntitlement('agency_quotes_invoices'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    clientId: z.string().min(1),
    currency: z.string().max(6).default('EUR'),
    dueDate: z.string().min(8),
    lines: z.array(docLineSchema).min(1),
    clauses: z.string().max(2000).optional(),
    notes: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_invoice' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!store.canActorAccessAgencyClient(parsed.data.clientId, req.actor?.email, isAdmin)) {
    return res.status(403).json({ ok: false, error: 'agency_client_access_denied' });
  }
  const invoice = store.createAgencyInvoice({ ...parsed.data, ownerAgencyEmail: req.actor?.email });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, invoice });
});

app.patch('/api/agency/invoices/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const patchSchema = z.object({
    status: z.enum(['draft', 'sent', 'paid', 'overdue', 'cancelled']).optional(),
    dueDate: z.string().min(8).optional(),
    paidAt: z.string().optional(),
    paymentMethod: z.string().max(120).optional(),
    currency: z.string().max(6).optional(),
    lines: z.array(docLineSchema).min(1).optional(),
    clauses: z.string().max(2000).optional(),
    notes: z.string().max(1000).optional(),
  });
  const parsed = patchSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_invoice_patch' });
  const existing = store.getAgencyInvoiceById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'invoice_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_invoice_access_denied' });
  }
  const invoice = store.updateAgencyInvoice(req.params.id, parsed.data);
  if (!invoice) return res.status(404).json({ ok: false, error: 'invoice_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, invoice });
});

app.delete('/api/agency/invoices/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const existing = store.getAgencyInvoiceById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'invoice_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_invoice_access_denied' });
  }
  const ok = store.deleteAgencyInvoice(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'invoice_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

app.get('/api/agency/team', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  return res.json({ ok: true, team: store.getAgencyTeam(req.actor?.email, isAdmin) });
});

app.post('/api/agency/team', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email().max(160),
    role: z.enum(['manager', 'seo_lead', 'editor', 'analyst', 'viewer']).default('seo_lead'),
    assignedClientIds: z.array(z.string()).default([]),
    salaryMonthlyUsd: z.number().min(0).max(500_000).optional(),
    commissionRatePct: z.number().min(0).max(100).optional(),
    payoutMethod: z.string().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_team_member' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin) {
    const unauthorizedClient = parsed.data.assignedClientIds.find(
      (cid) => !store.canActorAccessAgencyClient(cid, req.actor?.email, false)
    );
    if (unauthorizedClient) {
      return res.status(403).json({ ok: false, error: 'agency_client_access_denied' });
    }
  }
  const member = store.createAgencyTeamMember({ ...parsed.data, ownerAgencyEmail: req.actor?.email });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, member });
});

app.patch('/api/agency/team/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const patchSchema = z.object({
    fullName: z.string().min(2).max(120).optional(),
    email: z.string().email().max(160).optional(),
    role: z.enum(['manager', 'seo_lead', 'editor', 'analyst', 'viewer']).optional(),
    status: z.enum(['active', 'invited', 'suspended']).optional(),
    assignedClientIds: z.array(z.string().max(80)).max(200).optional(),
    salaryMonthlyUsd: z.number().min(0).max(500_000).optional(),
    commissionRatePct: z.number().min(0).max(100).optional(),
    payoutMethod: z.string().max(80).optional(),
  });
  const parsed = patchSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_team_member_patch' });
  const existing = store.getAgencyTeamMemberById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'member_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_team_access_denied' });
  }
  if (!isAdmin && Array.isArray(parsed.data.assignedClientIds)) {
    const unauthorizedClient = parsed.data.assignedClientIds.find(
      (cid) => !store.canActorAccessAgencyClient(cid, req.actor?.email, false)
    );
    if (unauthorizedClient) {
      return res.status(403).json({ ok: false, error: 'agency_client_access_denied' });
    }
  }
  const member = store.updateAgencyTeamMember(req.params.id, parsed.data);
  if (!member) return res.status(404).json({ ok: false, error: 'member_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, member });
});

app.delete('/api/agency/team/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const existing = store.getAgencyTeamMemberById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'member_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_team_access_denied' });
  }
  const ok = store.deleteAgencyTeamMember(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'member_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

app.get('/api/agency/payouts', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  return res.json({ ok: true, payouts: store.getAgencyPayouts(req.actor?.email, isAdmin) });
});

app.post('/api/agency/payouts', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    memberId: z.string().min(1),
    periodLabel: z.string().min(2).max(60),
    baseAmountUsd: z.number().min(0).max(500_000),
    commissionAmountUsd: z.number().min(0).max(500_000).optional(),
    bonusAmountUsd: z.number().min(0).max(500_000).optional(),
    currency: z.string().max(6).default('USD'),
    paymentMethod: z.string().max(80).optional(),
    status: z.enum(['scheduled', 'paid']).default('paid'),
    note: z.string().max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_payout_payload' });
  const member = store.getAgencyTeamMemberById(parsed.data.memberId);
  if (!member) return res.status(404).json({ ok: false, error: 'member_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!member.ownerAgencyEmail || member.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_team_access_denied' });
  }
  const payout = store.createAgencyPayout({ ...parsed.data, ownerAgencyEmail: req.actor?.email });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, payout });
});

app.patch('/api/agency/payouts/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const status = req.body?.status;
  if (status !== 'scheduled' && status !== 'paid') {
    return res.status(400).json({ ok: false, error: 'invalid_payout_status' });
  }
  const existing = store.getAgencyPayoutById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'payout_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_payout_access_denied' });
  }
  const payout = store.updateAgencyPayoutStatus(req.params.id, status);
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, payout });
});

app.delete('/api/agency/payouts/:id', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const existing = store.getAgencyPayoutById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'payout_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && (!existing.ownerAgencyEmail || existing.ownerAgencyEmail !== req.actor?.email?.toLowerCase())) {
    return res.status(403).json({ ok: false, error: 'agency_payout_access_denied' });
  }
  store.deleteAgencyPayout(req.params.id);
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

// ==============================================================================
// Autonomous Local SEO Suite + Persisted Geo-Grid & Analytics Funnel
// ==============================================================================
app.get('/api/analytics/funnel', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const allowedIds = getActorAllowedSiteIds(req.actor);
  const requestedSiteId = typeof req.query.siteId === 'string' ? req.query.siteId : '';
  const fallbackId = allowedIds === null ? (store.getSites(false)[0]?.id || '') : (allowedIds[0] || '');
  const siteId = requestedSiteId || fallbackId;
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  return res.json({ ok: true, siteId, steps: store.getAnalyticsFunnel(siteId) });
});

app.put('/api/analytics/funnel', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    steps: z.array(z.string().min(1).max(120)).min(2).max(12),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_funnel_steps' });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const steps = store.saveAnalyticsFunnel(parsed.data.siteId, parsed.data.steps);
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, siteId: parsed.data.siteId, steps });
});

app.put('/api/local/grid', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    gridRanks: z.record(z.string(), z.number().int().min(1).max(20).nullable()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_grid_ranks' });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const gridRanks = store.setLocalGridRanks(parsed.data.siteId, parsed.data.gridRanks);
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, siteId: parsed.data.siteId, gridRanks });
});

app.get('/api/local/suite', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const allowedIds = getActorAllowedSiteIds(req.actor);
  const requestedSiteId = typeof req.query.siteId === 'string' ? req.query.siteId : '';
  const fallbackId = allowedIds === null ? (store.getSites(false)[0]?.id || '') : (allowedIds[0] || '');
  const siteId = requestedSiteId || fallbackId;
  if (siteId && !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  return res.json({ ok: true, siteId, ...store.getLocalSuiteData(siteId) });
});

app.post('/api/local/branches', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const b = req.body || {};
  if (!b.siteId || !b.name || !b.city) return res.status(400).json({ ok: false, error: 'missing_branch_fields' });
  if (!canActorAccessSite(req.actor, String(b.siteId))) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const branch = store.createLocalBranch({
    siteId: String(b.siteId),
    name: String(b.name).slice(0, 140),
    category: String(b.category || 'Commerce local').slice(0, 100),
    address: String(b.address || '').slice(0, 220),
    district: String(b.district || '').slice(0, 100),
    city: String(b.city).slice(0, 100),
    postalCode: b.postalCode ? String(b.postalCode).slice(0, 20) : undefined,
    countryCode: String(b.countryCode || 'BJ').slice(0, 4).toUpperCase(),
    phone: String(b.phone || '').slice(0, 60),
    whatsapp: b.whatsapp ? String(b.whatsapp).slice(0, 60) : undefined,
    email: b.email ? String(b.email).slice(0, 120) : undefined,
    openingHours: String(b.openingHours || 'Lun-Sam 09:00-19:00').slice(0, 120),
    serviceArea: String(b.serviceArea || b.city).slice(0, 200),
    lat: typeof b.lat === 'number' ? b.lat : undefined,
    lng: typeof b.lng === 'number' ? b.lng : undefined,
    websiteUrl: b.websiteUrl ? String(b.websiteUrl).slice(0, 300) : undefined,
    napVerified: Boolean(b.napVerified ?? true),
    googleBusinessLinked: Boolean(b.googleBusinessLinked ?? false),
    googleBusinessPlaceId: b.googleBusinessPlaceId ? String(b.googleBusinessPlaceId).slice(0, 120) : undefined,
    bingPlacesLinked: Boolean(b.bingPlacesLinked ?? false),
    schemaType: String(b.schemaType || 'LocalBusiness').slice(0, 60),
  });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, branch });
});

app.patch('/api/local/branches/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    name: z.string().min(1).max(140).optional(),
    category: z.string().max(100).optional(),
    address: z.string().max(220).optional(),
    district: z.string().max(100).optional(),
    city: z.string().max(100).optional(),
    postalCode: z.string().max(20).optional(),
    countryCode: z.string().max(4).optional(),
    phone: z.string().max(60).optional(),
    whatsapp: z.string().max(60).optional(),
    email: z.string().max(120).optional(),
    openingHours: z.string().max(120).optional(),
    serviceArea: z.string().max(200).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    websiteUrl: z.string().max(300).optional(),
    napVerified: z.boolean().optional(),
    googleBusinessLinked: z.boolean().optional(),
    googleBusinessPlaceId: z.string().max(120).optional(),
    bingPlacesLinked: z.boolean().optional(),
    schemaType: z.string().max(60).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_branch_patch' });
  const existing = store.getLocalBranchById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'branch_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const branch = store.updateLocalBranch(req.params.id, parsed.data);
  if (!branch) return res.status(404).json({ ok: false, error: 'branch_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, branch });
});

app.delete('/api/local/branches/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getLocalBranchById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'branch_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const ok = store.deleteLocalBranch(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'branch_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

app.post('/api/local/pages', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const p = req.body || {};
  if (!p.siteId || !p.city || !p.targetKeyword) return res.status(400).json({ ok: false, error: 'missing_local_page_fields' });
  if (!canActorAccessSite(req.actor, String(p.siteId))) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const slug = String(p.slug || `/${p.targetKeyword.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
  const page = store.createLocalPage({
    siteId: String(p.siteId),
    branchId: p.branchId ? String(p.branchId) : undefined,
    city: String(p.city).slice(0, 100),
    district: String(p.district || '').slice(0, 100),
    targetKeyword: String(p.targetKeyword).slice(0, 120),
    slug,
    title: String(p.title || `${p.targetKeyword} à ${p.city}`).slice(0, 120),
    metaDescription: String(p.metaDescription || `Services ${p.targetKeyword} à ${p.city} avec réponse rapide et qualité garantie.`).slice(0, 220),
    h1: String(p.h1 || `${p.targetKeyword} à ${p.city}`).slice(0, 140),
    bodyParagraph: String(p.bodyParagraph || '').slice(0, 2000),
    faqQuestion: String(p.faqQuestion || `Intervenez-vous à ${p.city} ?`).slice(0, 200),
    faqAnswer: String(p.faqAnswer || `Oui, notre équipe accompagne les clients à ${p.city} et dans les zones voisines.`).slice(0, 600),
    status: p.status === 'injected' || p.status === 'ready' ? p.status : 'draft',
  });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, page });
});

app.patch('/api/local/pages/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    city: z.string().max(100).optional(),
    district: z.string().max(100).optional(),
    targetKeyword: z.string().max(120).optional(),
    slug: z.string().max(180).optional(),
    title: z.string().max(120).optional(),
    metaDescription: z.string().max(220).optional(),
    h1: z.string().max(140).optional(),
    bodyParagraph: z.string().max(2000).optional(),
    faqQuestion: z.string().max(200).optional(),
    faqAnswer: z.string().max(600).optional(),
    status: z.enum(['draft', 'ready', 'injected']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_local_page_patch' });
  const existing = store.getLocalPageById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'local_page_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const page = store.updateLocalPage(req.params.id, parsed.data);
  if (!page) return res.status(404).json({ ok: false, error: 'local_page_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, page });
});

app.delete('/api/local/pages/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getLocalPageById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'local_page_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const ok = store.deleteLocalPage(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'local_page_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

app.post('/api/local/reviews', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const r = req.body || {};
  if (!r.siteId || !r.authorName || !r.comment) return res.status(400).json({ ok: false, error: 'missing_review_fields' });
  if (!canActorAccessSite(req.actor, String(r.siteId))) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const review = store.createLocalReview({
    siteId: String(r.siteId),
    branchId: String(r.branchId || ''),
    authorName: String(r.authorName).slice(0, 80),
    rating: Math.max(1, Math.min(5, Number(r.rating) || 5)),
    source: ['direct_site', 'whatsapp', 'google_optional', 'facebook', 'directory'].includes(r.source) ? r.source : 'direct_site',
    comment: String(r.comment).slice(0, 1200),
  });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, review });
});

app.post('/api/local/reviews/:id/reply', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const reply = String(req.body?.reply || '').trim();
  if (!reply) return res.status(400).json({ ok: false, error: 'empty_reply' });
  const existing = store.getLocalReviewById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'review_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const review = store.replyLocalReview(req.params.id, reply);
  if (!review) return res.status(404).json({ ok: false, error: 'review_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, review });
});

app.delete('/api/local/reviews/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getLocalReviewById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'review_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const ok = store.deleteLocalReview(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'review_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

app.post('/api/local/citations', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const c = req.body || {};
  if (!c.siteId || !c.directoryName) return res.status(400).json({ ok: false, error: 'missing_citation_fields' });
  if (!canActorAccessSite(req.actor, String(c.siteId))) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const citation = store.createLocalCitation({
    siteId: String(c.siteId),
    branchId: String(c.branchId || ''),
    directoryName: String(c.directoryName).slice(0, 120),
    listingUrl: c.listingUrl ? String(c.listingUrl).slice(0, 300) : '',
    napMatchStatus: ['consistent', 'mismatch', 'missing'].includes(c.napMatchStatus) ? c.napMatchStatus : 'missing',
    mismatchNote: c.mismatchNote ? String(c.mismatchNote).slice(0, 260) : undefined,
  });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.status(201).json({ ok: true, citation });
});

app.patch('/api/local/citations/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    directoryName: z.string().max(120).optional(),
    listingUrl: z.string().max(300).optional(),
    napMatchStatus: z.enum(['consistent', 'mismatch', 'missing']).optional(),
    mismatchNote: z.string().max(260).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_citation_patch' });
  const existing = store.getLocalCitationById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'citation_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const citation = store.updateLocalCitation(req.params.id, parsed.data);
  if (!citation) return res.status(404).json({ ok: false, error: 'citation_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, citation });
});

app.delete('/api/local/citations/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getLocalCitationById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'citation_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const ok = store.deleteLocalCitation(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'citation_not_found' });
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true });
});

// ==============================================================================
// WordPress Plugin V1.0 Bridge (Strict Bridge V1 HMAC + Site Key verification)
// ==============================================================================
function findSiteByVerifiedKey(req: Request): SiteRecord | null {
  const headerKey = String(req.header('X-Genuis-Site-Key') || '').trim();
  const bodyKey = process.env.NODE_ENV === 'production' ? '' : String(req.body?.siteKey || '').trim();
  const siteKey = headerKey || bodyKey;
  if (!siteKey || siteKey.length < 6) return null;
  const keyBuf = Buffer.from(siteKey);
  for (const s of store.getSites(false)) {
    if (!s.genuisSiteKey) continue;
    const sBuf = Buffer.from(s.genuisSiteKey);
    if (keyBuf.length === sBuf.length && crypto.timingSafeEqual(keyBuf, sBuf)) {
      return s;
    }
  }
  return null;
}

function requireWordPressBridgeAuth(req: RawBodyRequest, res: Response): SiteRecord | null {
  const site = findSiteByVerifiedKey(req);
  if (!site) {
    res.status(401).json({ ok: false, error: 'invalid_site_key' });
    return null;
  }
  const siteCreds = store.getSiteWpBridgeSecret(site.id);
  const envSecret = getGeniisBridgeSecret();
  const secret = siteCreds?.secret || envSecret;
  const expectedKeyId = siteCreds?.keyId || undefined;
  if (!secret) {
    res.status(503).json({
      ok: false,
      error: 'bridge_secret_not_configured',
      message: 'Générez un secret HMAC dédié dans Intégrations → WordPress ou configurez GENIIS_BRIDGE_SECRET côté serveur.',
    });
    return null;
  }
  const rawBody = req.rawBody || (req.method === 'GET' ? '' : JSON.stringify(req.body || {}));
  const check = verifyBridgeV1Signature({
    secret,
    expectedKeyId,
    rawBody,
    versionHeader: req.header('X-Genuis-Bridge-Version'),
    keyIdHeader: req.header('X-Genuis-Key-Id'),
    timestampHeader: req.header('X-Genuis-Timestamp'),
    nonceHeader: req.header('X-Genuis-Nonce'),
    signatureHeader: req.header('X-Genuis-Signature'),
  });
  if (!check.ok) {
    res.status(401).json({ ok: false, error: `hmac_rejected:${check.reason}` });
    return null;
  }
  return site;
}

function isEphemeralOrStagingHostname(host: string): boolean {
  const h = host.toLowerCase().trim();
  if (!h || h === 'localhost' || h === '127.0.0.1' || h === '::1') return true;
  if (h.startsWith('ais-dev-') || h.startsWith('ais-pre-')) return true;
  if (h.startsWith('staging.') || h.startsWith('dev.')) return true;
  if (h.endsWith('.local') || h.endsWith('.test') || h.endsWith('.localhost')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
  return false;
}

async function maybeSyncWpBridgeDomain(site: SiteRecord, candidateUrl: unknown): Promise<SiteRecord> {
  if (typeof candidateUrl !== 'string' || candidateUrl.trim().length < 8) return site;
  let parsed: URL;
  try {
    parsed = new URL(candidateUrl.trim());
  } catch {
    return site;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return site;
  const candidateHost = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!candidateHost || isEphemeralOrStagingHostname(candidateHost)) return site;

  const currentHost = site.normalizedDomain.toLowerCase().replace(/^www\./, '');
  const cleanPath = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/+$/, '') : '';
  const candidateBase = `${parsed.origin}${cleanPath}`;
  if (candidateHost === currentHost && site.siteUrl.replace(/\/+$/, '') === candidateBase) {
    return site;
  }

  const safe = await validateSafePublicUrl(candidateBase, { requireHttps: false, resolveDns: true });
  if (!safe.ok || !safe.normalizedUrl || !safe.normalizedDomain) return site;
  const cleanDomain = safe.normalizedDomain.toLowerCase().replace(/^www\./, '');
  if (!cleanDomain || isEphemeralOrStagingHostname(cleanDomain)) return site;

  return store.syncSiteDomainFromBridge(site.id, safe.normalizedUrl.replace(/\/+$/, ''), cleanDomain) || site;
}

app.post('/api/sites/:id/wordpress-credentials', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(String(req.params.id || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'forbidden_site' });
  const rotated = store.rotateSiteWpBridgeSecret(site.id, req.actor?.email);
  if (!rotated) return res.status(404).json({ ok: false, error: 'site_not_found' });
  return res.json({
    ok: true,
    siteId: site.id,
    siteKey: rotated.siteKey,
    keyId: rotated.keyId,
    secret: rotated.secret,
    updatedAt: rotated.updatedAt,
    notice: 'Copiez ce secret maintenant : il ne sera plus affiché après fermeture.',
  });
});

app.delete('/api/sites/:id/wordpress-credentials', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(String(req.params.id || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'forbidden_site' });
  store.revokeSiteWpBridgeSecret(site.id, req.actor?.email);
  return res.json({ ok: true, siteId: site.id, revoked: true });
});

app.post('/api/integrations/wordpress/test-connection', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);
  try {
    store.recordLifecycleEvent({
      product: 'wordpress_plugin',
      eventType: 'action',
      instanceId: `wp_${site.genuisSiteKey}`,
      siteKey: site.genuisSiteKey,
      siteDomain: site.normalizedDomain,
      pluginVersion: '1.0.0',
      actionName: 'hmac_test_ok',
      actionTarget: site.normalizedDomain,
      source: 'wp_plugin',
    });
  } catch {
    // non-fatal telemetry
  }
  return res.json({
    ok: true,
    siteId: site.id,
    siteName: site.siteName,
    siteUrl: site.siteUrl,
    normalizedDomain: site.normalizedDomain,
    keyId: req.header('X-Genuis-Key-Id') || site.wpBridgeKeyId || 'env-default',
    serverTime: new Date().toISOString(),
    message: 'Connexion Bridge V1 HMAC vérifiée avec succès.',
  });
});

app.get('/api/integrations/wordpress/live', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const days = Math.min(Math.max(Number(req.query.days || 30), 1), 365);
  const requestedSiteId = typeof req.query.siteId === 'string' ? req.query.siteId.trim() : '';
  if (requestedSiteId && !canActorAccessSite(req.actor, requestedSiteId)) {
    return res.status(403).json({ ok: false, error: 'forbidden_site' });
  }

  const allowedIds = getActorAllowedSiteIds(req.actor);
  const allSites = store.getSites(false);
  const scopedSites =
    allowedIds === null ? allSites : allSites.filter((s) => allowedIds.includes(s.id));
  const targetSites = requestedSiteId
    ? scopedSites.filter((s) => s.id === requestedSiteId)
    : scopedSites;

  const normalizeHost = (raw?: string) =>
    String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];

  const keyToSiteId = new Map<string, string>();
  const domainToSiteId = new Map<string, string>();
  for (const s of scopedSites) {
    if (s.genuisSiteKey) keyToSiteId.set(s.genuisSiteKey, s.id);
    const norm = normalizeHost(s.normalizedDomain || s.siteUrl);
    if (norm) domainToSiteId.set(norm, s.id);
  }

  const analytics = store.getLifecycleAnalytics('wordpress_plugin', { days });
  const resolveEventSiteId = (ev: { siteKey?: string; siteDomain?: string }) => {
    if (ev.siteKey && keyToSiteId.has(ev.siteKey)) return keyToSiteId.get(ev.siteKey)!;
    const dom = normalizeHost(ev.siteDomain);
    if (dom && domainToSiteId.has(dom)) return domainToSiteId.get(dom)!;
    return null;
  };

  const eventsBySite = new Map<string, typeof analytics.events>();
  const filteredRecentEvents: typeof analytics.events = [];
  for (const ev of analytics.events) {
    const sid = resolveEventSiteId(ev);
    if (!sid) continue;
    if (requestedSiteId && sid !== requestedSiteId) continue;
    if (!eventsBySite.has(sid)) eventsBySite.set(sid, []);
    eventsBySite.get(sid)!.push(ev);
    if (filteredRecentEvents.length < 40) filteredRecentEvents.push(ev);
  }

  const instanceBySite = new Map<string, (typeof analytics.instances)[number]>();
  for (const inst of analytics.instances) {
    const sid = resolveEventSiteId(inst);
    if (!sid) continue;
    if (!instanceBySite.has(sid)) {
      instanceBySite.set(sid, inst);
    }
  }

  const now = Date.now();
  const ONLINE_WINDOW_MS = 24 * 60 * 60 * 1000;

  const siteStatuses = targetSites.map((s) => {
    const inst = instanceBySite.get(s.id);
    const siteEvents = eventsBySite.get(s.id) || [];
    const latestEv = siteEvents[0];
    const status = inst?.status ?? 'not_installed';
    const lastSeenAt = inst?.lastSeenAt || latestEv?.createdAt;
    const lastSeenTs = lastSeenAt ? Date.parse(lastSeenAt) : NaN;
    const recentSeen = Number.isFinite(lastSeenTs) && now - lastSeenTs <= ONLINE_WINDOW_MS;
    const isOnline = status === 'active' && (recentSeen || Boolean(s.wpBridgeSecretConfigured));

    return {
      siteId: s.id,
      siteName: s.siteName,
      normalizedDomain: s.normalizedDomain,
      siteUrl: s.siteUrl,
      genuisSiteKey: s.genuisSiteKey,
      wpBridgeSecretConfigured: Boolean(s.wpBridgeSecretConfigured),
      wpBridgeKeyId: s.wpBridgeKeyId,
      status,
      isOnline,
      pluginVersion: inst?.pluginVersion || latestEv?.pluginVersion || '1.0.0',
      wpVersion: inst?.wpVersion || latestEv?.wpVersion,
      phpVersion: inst?.phpVersion || latestEv?.phpVersion,
      actionsCount: inst?.actionsCount ?? siteEvents.filter((e) => e.eventType === 'action').length,
      downloadsCount: inst?.downloadsCount ?? siteEvents.filter((e) => e.eventType === 'download').length,
      lastActionName: inst?.lastActionName || latestEv?.actionName,
      lastEventType: latestEv?.eventType,
      lastSeenAt,
      firstSeenAt: inst?.firstSeenAt,
    };
  });

  return res.json({
    ok: true,
    totals: {
      totalSites: siteStatuses.length,
      activeSites: siteStatuses.filter((s) => s.status === 'active').length,
      onlineNow: siteStatuses.filter((s) => s.isOnline).length,
      totalActions: siteStatuses.reduce((sum, s) => sum + s.actionsCount, 0),
      totalDownloads: siteStatuses.reduce((sum, s) => sum + s.downloadsCount, 0),
    },
    sites: siteStatuses,
    recentEvents: filteredRecentEvents,
    syncedAt: new Date().toISOString(),
  });
});

app.post('/api/integrations/wordpress/live-ping', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ siteId: z.string().min(1).max(120) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_site_id' });
  }
  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) {
    return res.status(403).json({ ok: false, error: 'forbidden_site' });
  }

  let httpStatus: number | null = null;
  let snippetDetected = false;
  let wpJsonDetected = false;
  let probeNote = 'Site injoignable ou pare-feu distant actif';

  const safeUrl = await validateSafePublicUrl(site.siteUrl, { requireHttps: false, resolveDns: true });
  if (safeUrl.ok && safeUrl.normalizedUrl) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    try {
      const resp = await fetch(safeUrl.normalizedUrl, {
        method: 'GET',
        signal: ctrl.signal,
        redirect: 'manual',
        headers: { 'User-Agent': 'GenuisSEO-WordPressMonitor/1.0' },
      });
      httpStatus = resp.status;
      const html = await resp.text().catch(() => '');
      snippetDetected =
        html.includes(site.genuisSiteKey) ||
        html.includes('/t.js') ||
        html.toLowerCase().includes('genuis-seo');
      wpJsonDetected = html.includes('wp-json') || html.includes('wp-content');
      probeNote =
        snippetDetected
          ? `Connecteur & script détectés (HTTP ${httpStatus})`
          : wpJsonDetected
            ? `Site WordPress joignable (HTTP ${httpStatus}) · En attente d'activation du plugin`
            : `Site joignable (HTTP ${httpStatus})`;
    } catch {
      probeNote = 'Délai dépassé lors de la sonde HTTP directe';
    } finally {
      clearTimeout(timer);
    }
  } else {
    probeNote = `Sonde bloquée par sécurité (${safeUrl.reason || 'invalid_url'})`;
  }

  const event = store.recordLifecycleEvent({
    product: 'wordpress_plugin',
    eventType: snippetDetected ? 'action' : 'feedback',
    instanceId: `wp_${site.genuisSiteKey}`,
    userEmail: req.actor?.email,
    siteKey: site.genuisSiteKey,
    siteDomain: site.normalizedDomain,
    pluginVersion: '1.0.0',
    actionName: snippetDetected ? 'live_ping_verified' : 'live_ping_checked',
    actionTarget: site.normalizedDomain,
    meta: {
      ...(httpStatus !== null ? { httpStatus } : {}),
      snippetDetected,
      wpJsonDetected,
    },
    source: 'wp_plugin',
  });

  return res.json({
    ok: true,
    siteId: site.id,
    httpStatus,
    snippetDetected,
    wpJsonDetected,
    probeNote,
    event,
  });
});

app.post('/api/integrations/wordpress/seo-assist', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);

  const title = String(req.body?.title || '').trim();
  const content = String(req.body?.content || '').trim();
  const period = (['7d', '30d', '90d', '12m'].includes(req.body?.period) ? req.body.period : '30d') as '7d' | '30d' | '90d' | '12m';

  const topic = title || site.siteName;
  const siteKeywords = store.getKeywords(site.id);
  const competitors = store.getCompetitors(site.id);
  const opportunities = store.getSemanticOpportunities(site.id);
  const serpObservations = store.getSerpObservations(site.id);

  const periodDays = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : 365;
  const cutoffMs = Date.now() - periodDays * 86_400_000;

  // Use only real recorded SERP observations for curves (score & position evolution, never fabricated flat lines)
  const relatedKeywords = siteKeywords.slice(0, 8).map((kw) => {
    const obsPoints = serpObservations
      .filter((o) => o.term.toLowerCase() === kw.term.toLowerCase() && new Date(o.observedAt).getTime() >= cutoffMs)
      .sort((a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime())
      .map((o) => ({
        date: o.observedAt.slice(5, 10),
        position: o.position || null,
        volume: kw.volumeEst,
        score: o.position ? Math.max(5, Math.min(100, Math.round(105 - o.position * 4))) : null,
      }));
    return {
      term: kw.term,
      source: kw.source || 'search_control',
      intent: kw.intent,
      volume: kw.volumeEst,
      difficulty: kw.difficulty,
      cpcUsd: kw.cpcUsd,
      position: kw.positionObserved,
      score: kw.difficulty > 0 ? Math.min(99, Math.max(10, 100 - kw.difficulty)) : null,
      updatedAt: kw.observedAt,
      curve: obsPoints,
      dataStatus: obsPoints.length >= 2 ? 'real' : 'awaiting_data',
    };
  });

  const suggestedTitles = [
    `${topic} : guide complet, conseils & meilleures pratiques`,
    `${topic} — Comparatif, tarifs et astuces SEO efficaces`,
    `Comment réussir ${topic.toLowerCase()} (méthode simple et résultats)`,
  ];
  const suggestedMetaTitle = `${topic.slice(0, 48)} | ${site.siteName}`.slice(0, 65);
  const suggestedMetaDescription =
    `Découvrez tout sur ${topic} : étapes clés, comparatif concurrentiel, FAQ et conseils pratiques pour attirer plus de visiteurs qualifiés.`.slice(0, 158);

  const internalLinks = opportunities.slice(0, 5).map((opp) => ({
    anchor: opp.query,
    targetUrl: opp.targetUrl,
    placement: opp.recommendedPlacement || 'h2_section',
  }));

  // Only return observed competitor records — no fabricated URLs or fake word counts
  const competitorArticles = competitors.slice(0, 5).map((c) => ({
    domain: c.domain,
    displayName: c.displayName || c.domain,
    country: c.country || '',
    gdaScore: c.gdaScore || 0,
    visibilityScore: c.visibilityScore || 0,
    avgPosition: c.avgPosition || 0,
    keywordGapCount: c.keywordGapCount,
    contentGapCount: c.contentGapCount,
    strengths: c.strengths || [],
    weaknesses: c.weaknesses || [],
    recentKeywordsWon: c.recentKeywordsWon || [],
    relatedArticleTitle: c.domain,
    relatedArticleUrl: '',
    changeSummary: c.changeSummary,
    lastCheckedAt: c.lastCheckedAt,
    dataStatus: c.dataStatus,
  }));

  const wordCount = content ? content.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length : 0;

  return res.json({
    ok: true,
    siteName: site.siteName,
    period,
    wordCount,
    suggestedTitles,
    suggestedMetaTitle,
    suggestedMetaDescription,
    internalLinks,
    opportunities: opportunities.slice(0, 6).map((o) => ({
      id: o.id,
      query: o.query,
      h2: o.targetH2,
      paragraph: o.proposedParagraph,
      faqQuestion: o.proposedFaqSchema.question,
      faqAnswer: o.proposedFaqSchema.answer,
      volumeMonthly: o.volumeMonthly,
      growthPct: o.growthPct,
      source: o.source || 'search_control',
      injectionMode: o.injectionMode,
    })),
    relatedKeywords,
    competitorArticles,
    ecosystemLinks: {
      genuisDashboard: getEffectiveAppUrl(req),
      whatsads: process.env.WHATSADS_URL || '',
      geniis: getGeniisAppUrl(),
    },
  });
});

const wpCatalogTranslationCache = new Map<string, { translations: Record<string, string>; source: string; ts: number }>();

app.post('/api/integrations/wordpress/geniis-action', auditLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);

  const rawAction = String(req.body?.action || 'optimize_seo');
  const action = (['optimize_seo', 'faq_schema', 'content_brief', 'product_copy', 'chat'].includes(rawAction)
    ? rawAction
    : 'optimize_seo') as 'optimize_seo' | 'faq_schema' | 'content_brief' | 'product_copy' | 'chat';

  const result = await runWordPressGeniisAction({
    action,
    siteName: site.siteName,
    domain: site.normalizedDomain,
    postTitle: String(req.body?.title || ''),
    postContent: String(req.body?.content || ''),
    focusKeywords: Array.isArray(req.body?.focusKeywords)
      ? req.body.focusKeywords.map((x: unknown) => String(x || '').trim()).filter(Boolean)
      : [],
    question: String(req.body?.question || ''),
    lang: String(req.body?.lang || site.language || 'fr'),
    postType: String(req.body?.postType || 'post'),
  });

  store.addAuditLog({
    sourceProduct: 'geniis',
    endpoint: 'POST /api/integrations/wordpress/geniis-action',
    outcome: 'success',
    statusCode: 200,
    note: `Action ${action} pour ${site.normalizedDomain}`,
  });

  return res.json({
    ok: true,
    siteName: site.siteName,
    domain: site.normalizedDomain,
    action,
    ...result,
    geniisUrl: getGeniisAppUrl(),
    dashboardUrl: `${getEffectiveAppUrl(req)}/?site=${encodeURIComponent(site.id)}`,
  });
});

app.post('/api/integrations/wordpress/geniis-embed-session', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);

  const schema = z.object({
    siteUrl: z.string().max(300).optional(),
    targetTab: z.enum(['campaigns', 'agents', 'chat', 'stats']).default('campaigns'),
    parentOrigin: z.string().max(300),
    postId: z.number().int().nonnegative().optional(),
    postType: z.string().max(40).optional(),
    title: z.string().max(240).optional(),
    excerpt: z.string().max(600).optional(),
    sourceUrl: z.string().max(500).optional(),
    focusKeyword: z.string().max(160).optional(),
    seoScore: z.number().min(0).max(100).optional(),
    lang: z.string().max(24).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, status: 'unreachable', error: 'invalid_wp_geniis_embed_payload' });
  }

  const allowedSiteOrigins: string[] = [];
  try {
    const u = new URL(site.siteUrl);
    allowedSiteOrigins.push(u.origin);
    if (u.hostname.startsWith('www.')) {
      allowedSiteOrigins.push(`${u.protocol}//${u.hostname.slice(4)}${u.port ? ':' + u.port : ''}`);
    } else {
      allowedSiteOrigins.push(`${u.protocol}//www.${u.hostname}${u.port ? ':' + u.port : ''}`);
    }
  } catch {
    // ignore malformed stored URL
  }
  if (site.normalizedDomain) {
    allowedSiteOrigins.push(`https://${site.normalizedDomain}`);
    allowedSiteOrigins.push(`https://www.${site.normalizedDomain}`);
    if (process.env.NODE_ENV !== 'production') {
      allowedSiteOrigins.push(`http://${site.normalizedDomain}`);
      allowedSiteOrigins.push(`http://www.${site.normalizedDomain}`);
    }
  }
  const parentCheck = isValidAllowedParentOrigin(parsed.data.parentOrigin, allowedSiteOrigins);
  if (!parentCheck.ok || !parentCheck.origin) {
    return res.status(403).json({
      ok: false,
      status: 'unreachable',
      error: 'invalid_parent_origin',
      message: 'Origine WordPress non autorisée pour ouvrir le modal GENIIS.',
    });
  }

  const latestAudit = store.getAudits(site.id)[0];
  const topIssues = latestAudit
    ? latestAudit.issues.slice(0, 5).map((iss) => ({
        title: iss.title,
        severity: iss.severity,
        pageUrl: iss.targetUrl,
      }))
    : undefined;

  const context: GeniisEmbedContext = {
    source: parsed.data.postType === 'product' ? 'woo_product' : parsed.data.postId ? 'wp_post' : 'site',
    siteId: site.id,
    siteName: site.siteName,
    siteUrl: site.siteUrl,
    seoScore: typeof parsed.data.seoScore === 'number' ? parsed.data.seoScore : site.seoScore,
    criticalIssuesCount: site.criticalIssuesCount,
    topIssues,
    keyword: parsed.data.focusKeyword || undefined,
    targetUrl: parsed.data.sourceUrl || site.siteUrl,
    postId: parsed.data.postId,
    postType: parsed.data.postType,
    postTitle: parsed.data.title,
    postExcerpt: parsed.data.excerpt,
    postUrl: parsed.data.sourceUrl,
    lang: parsed.data.lang || site.language || 'fr',
  };

  // Never impersonate the global platform owner/admin for a WordPress site bridge call.
  // Use a site-scoped identity (or the explicitly linked non-admin site contact).
  const scopedWpEmail = `wp-site-${site.id.replace(/[^a-zA-Z0-9_-]/g, '')}@wp-bridge.genuis.local`;

  const result = await requestGeniisEmbedSession({
    site,
    actorEmail: scopedWpEmail,
    targetTab: parsed.data.targetTab as GeniisEmbedTab,
    parentOrigin: parentCheck.origin,
    context,
  });

  store.recordLifecycleEvent({
    product: 'wordpress_plugin',
    eventType: 'action',
    instanceId: String(req.body?.instanceId || `wp_${site.id}`).slice(0, 64),
    siteKey: site.genuisSiteKey,
    siteDomain: site.normalizedDomain,
    pluginVersion: '1.1.0',
    actionName: 'geniis_unified_modal_embed',
    source: 'wp_plugin',
    meta: { postId: parsed.data.postId || 0, targetTab: parsed.data.targetTab, status: result.status || 'ok' },
  });

  return res.json(result);
});

app.post('/api/integrations/wordpress/geniis-full-launch', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);
  const schema = z.object({
    siteUrl: z.string().max(300).optional(),
    parentOrigin: z.string().max(300).optional(),
    targetTab: z.enum(['campaigns', 'agents', 'chat', 'stats']).default('stats'),
    postId: z.number().int().nonnegative().optional(),
    title: z.string().max(240).optional(),
    sourceUrl: z.string().max(500).optional(),
    focusKeyword: z.string().max(160).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  const data = parsed.success ? parsed.data : { targetTab: 'stats' as const };
  if (data.parentOrigin) {
    const allowedSiteOrigins = Array.from(
      new Set([
        ...(() => {
          try {
            return site.siteUrl ? [new URL(site.siteUrl).origin] : [];
          } catch {
            return [];
          }
        })(),
        ...(site.normalizedDomain ? [`https://${site.normalizedDomain}`, `https://www.${site.normalizedDomain}`] : []),
        ...(site.normalizedDomain && process.env.NODE_ENV !== 'production'
          ? [`http://${site.normalizedDomain}`, `http://www.${site.normalizedDomain}`]
          : []),
        ...getGeniisAllowedOrigins(),
      ])
    );
    const parentCheck = isValidAllowedParentOrigin(data.parentOrigin, allowedSiteOrigins);
    if (!parentCheck.ok) {
      return res.status(403).json({
        ok: false,
        status: 'unreachable',
        error: 'invalid_parent_origin',
        message: 'Origine WordPress non autorisée pour générer un lien SSO GENIIS.',
      });
    }
  }
  const scopedWpEmail = `wp-site-${site.id.replace(/[^a-zA-Z0-9_-]/g, '')}@wp-bridge.genuis.local`;
  const result = await requestGeniisFullLaunchUrl({
    site,
    actorEmail: scopedWpEmail,
    targetTab: data.targetTab,
    context: {
      source: data.postId ? 'wp_post' : 'site',
      siteId: site.id,
      siteName: site.siteName,
      siteUrl: site.siteUrl,
      seoScore: site.seoScore,
      keyword: data.focusKeyword,
      targetUrl: data.sourceUrl || site.siteUrl,
      postId: data.postId,
      postTitle: data.title,
      postUrl: data.sourceUrl,
    },
  });
  return res.json(result);
});

app.post('/api/integrations/wordpress/whatsads-event', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);

  const eventName = String(req.body?.eventName || 'whatsapp_campaign_sync').slice(0, 80);
  const campaign = String(req.body?.campaign || '').slice(0, 120);
  const phone = String(req.body?.phone || '').replace(/[^0-9+]/g, '').slice(0, 24);
  const targetUrl = String(req.body?.targetUrl || site.siteUrl).slice(0, 300);

  let dispatched = false;
  if (site.externalSiteId) {
    try {
      const dispatch = await whatsAdsBridgeService.dispatchSeoEvent({
        event_type: 'seo.audit.completed',
        canonical_asset_id: site.externalSiteId,
        idempotency_key: `wp_wa_${site.id}_${Date.now()}`,
        payload: {
          overall_score: site.seoScore,
          load_speed_ms: site.loadSpeedMs || 320,
          indexed_pages: site.indexedPages || 1,
          critical_issues_count: site.criticalIssuesCount,
          top_keywords: store.getKeywords(site.id).slice(0, 3).map((k) => k.term),
        },
      });
      dispatched = Boolean(dispatch?.sent);
    } catch {
      dispatched = false;
    }
  }

  store.recordLifecycleEvent({
    product: 'wordpress_plugin',
    eventType: 'action',
    instanceId: String(req.body?.instanceId || `wp_${site.id}`).slice(0, 64),
    siteKey: site.genuisSiteKey,
    siteDomain: site.normalizedDomain,
    pluginVersion: '1.0.0',
    actionName: `whatsads:${eventName}`,
    source: 'wp_plugin',
    meta: { campaign, hasPhone: Boolean(phone), targetUrl },
  });

  const rollups = store.getRollups(site.id, 30);
  const conversions = rollups.reduce((sum, r) => sum + (r.conversions || 0), 0);

  return res.json({
    ok: true,
    siteName: site.siteName,
    domain: site.normalizedDomain,
    eventName,
    campaign,
    dispatchedToWhatsAds: dispatched,
    whatsadsUrl: process.env.WHATSADS_URL || '',
    conversions30d: conversions,
    syncedAt: new Date().toISOString(),
  });
});

app.post('/api/wordpress/translate-catalog', auditLimiter, async (req: RawBodyRequest, res) => {
  // Require either a signed WordPress Bridge V1 request or an authenticated SaaS actor
  const hasWpSig = Boolean(req.header('X-Genuis-Signature') || req.header('X-Genuis-Key-Id') || req.header('X-Genuis-Site-Key'));
  if (hasWpSig) {
    const authedSite = requireWordPressBridgeAuth(req, res);
    if (!authedSite) return;
  } else {
    const actorRes = await resolveApiActor(req);
    if (!actorRes.ok) {
      return res.status(401).json({ ok: false, error: 'auth_required_for_translation' });
    }
  }
  const schema = z.object({
    locale: z.string().min(2).max(20).regex(/^[A-Za-z0-9_-]+$/),
    languageName: z.string().max(80).optional(),
    strings: z.array(z.string().min(1).max(500)).min(1).max(500),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_translation_request' });
  }
  const locale = parsed.data.locale;
  const languageName = (parsed.data.languageName || locale).trim();
  const catalogHash = crypto
    .createHash('sha256')
    .update(JSON.stringify([locale, parsed.data.strings]))
    .digest('hex')
    .slice(0, 20);

  const cached = wpCatalogTranslationCache.get(catalogHash);
  if (cached && Date.now() - cached.ts < 24 * 60 * 60 * 1000) {
    return res.json({ ok: true, locale, source: `${cached.source}_cached`, translations: cached.translations });
  }

  try {
    const out = await translatePluginCatalog({
      targetLocale: locale,
      targetLanguageName: languageName,
      strings: parsed.data.strings,
    });

    if (out.source === 'gemini') {
      if (wpCatalogTranslationCache.size > 120) {
        const oldest = wpCatalogTranslationCache.keys().next().value;
        if (oldest) wpCatalogTranslationCache.delete(oldest);
      }
      wpCatalogTranslationCache.set(catalogHash, { translations: out.translations, source: out.source, ts: Date.now() });
    }

    return res.json({
      ok: true,
      locale,
      source: out.source,
      translations: out.translations,
    });
  } catch (err) {
    console.warn('[WP Translate Catalog Error]', err instanceof Error ? err.message : err);
    return res.status(502).json({ ok: false, error: 'translation_service_unavailable' });
  }
});

app.post('/api/integrations/wordpress/audit', auditLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);

  const mode = (['seo', 'pagespeed', 'images'].includes(req.body?.mode) ? req.body.mode : 'seo') as 'seo' | 'pagespeed' | 'images';
  const rawTargetUrl = String(req.body?.url || site.siteUrl);
  let targetUrl = site.siteUrl;
  try {
    const parsedTarget = new URL(rawTargetUrl);
    const targetHost = parsedTarget.hostname.toLowerCase().replace(/^www\./, '');
    const siteHost = site.normalizedDomain.toLowerCase().replace(/^www\./, '');
    if (targetHost !== siteHost && !targetHost.endsWith(`.${siteHost}`)) {
      return res.status(403).json({ ok: false, error: 'url_domain_mismatch' });
    }
    targetUrl = parsedTarget.toString();
  } catch {
    return res.status(400).json({ ok: false, error: 'invalid_url' });
  }
  if (mode === 'pagespeed') {
    const [mobile, desktop] = await Promise.all([
      runOfficialPageSpeedAudit(targetUrl, 'mobile'),
      runOfficialPageSpeedAudit(targetUrl, 'desktop'),
    ]);
    return res.json({ ok: true, mode, targetUrl, mobile, desktop });
  }
  if (mode === 'images') {
    const report = await runDeepImageAudit(site.id, targetUrl);
    return res.json({ ok: true, mode, targetUrl, report });
  }
  const audit = await runRealSeoAudit(site, 'express');
  store.saveAudit(audit);
  return res.json({ ok: true, mode, targetUrl, audit });
});

app.post('/api/integrations/wordpress/search-analytics', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);

  const rawRange = typeof req.body?.range === 'string' ? req.body.range.trim().toLowerCase() : '';
  const rangeDays = rawRange === '7d' ? 7 : rawRange === '14d' ? 14 : rawRange === '28d' ? 28 : rawRange === '30d' ? 30 : rawRange === '90d' ? 90 : undefined;
  const days = Math.min(90, Math.max(7, Number(rangeDays ?? req.body?.days ?? 30)));
  const rollups = store.getRollups(site.id, days);
  const totals = rollups.reduce(
    (acc, r) => ({
      pageviews: acc.pageviews + (r.pageviews || 0),
      uniqueVisitors: acc.uniqueVisitors + (r.uniqueVisitors || 0),
      sessions: acc.sessions + (r.sessions || 0),
      conversions: acc.conversions + (r.conversions || 0),
      durationSum: acc.durationSum + (r.avgDurationSec || 0),
      bounceSum: acc.bounceSum + (r.bounceRatePct || 0),
    }),
    { pageviews: 0, uniqueVisitors: 0, sessions: 0, conversions: 0, durationSum: 0, bounceSum: 0 }
  );
  const count = Math.max(1, rollups.length);
  const keywords = store
    .getKeywords(site.id)
    .slice(0, 12)
    .map((k) => ({
      term: k.term,
      targetUrl: k.targetUrl,
      volume: k.volumeEst,
      difficulty: k.difficulty,
      position: k.positionObserved,
      delta: k.positionDelta,
      intent: k.intent,
    }));
  const indexRows = store.getProofOfIndexMatrix(site.id).slice(0, 12).map((row) => ({
    url: row.url,
    indexed: row.indexedObserved,
    status: row.httpStatus ? `HTTP ${row.httpStatus}` : 'OK',
    lastCheckedAt: row.lastBotCrawlAt,
  }));
  const latestAudit = store.getAudits(site.id)[0] || null;
  const geoMentions = store.getGeoMentions(site.id).slice(0, 8);
  const localSuite = store.getLocalSuiteData(site.id);

  return res.json({
    ok: true,
    siteName: site.siteName,
    siteUrl: site.siteUrl,
    days,
    traffic: {
      pageviews: totals.pageviews,
      uniqueVisitors: totals.uniqueVisitors,
      sessions: totals.sessions,
      conversions: totals.conversions,
      avgDurationSec: rollups.length ? Math.round(totals.durationSum / count) : 0,
      avgBounceRatePct: rollups.length ? Math.round((totals.bounceSum / count) * 10) / 10 : 0,
      daily: rollups.slice(-14).map((r) => ({
        day: r.day,
        pageviews: r.pageviews,
        conversions: r.conversions,
      })),
    },
    keywords,
    indexRows,
    latestAudit: latestAudit
      ? {
          seoScore: latestAudit.seoScore,
          criticalCount: latestAudit.criticalCount,
          warningCount: latestAudit.warningCount,
          createdAt: latestAudit.createdAt,
        }
      : null,
    geoMentionsCount: geoMentions.length,
    branchesCount: localSuite.branches.length,
  });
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
      dashboardUrl: `${getEffectiveAppUrl(req)}/`,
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
    dashboardUrl: `${getEffectiveAppUrl(req)}/?site=${encodeURIComponent(site.id)}`,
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
    launchUrl: `${getEffectiveAppUrl(req)}/auth/geniis-sso?token=${encodeURIComponent(rawToken)}`,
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
    role: 'viewer',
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
    auditUrl: `${getEffectiveAppUrl(req)}/?site=${encodeURIComponent(site.id)}&tab=audit`,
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
app.post('/api/integrations/geniis/sandbox-test', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const configuredSecret = getGeniisBridgeSecret();
  if (!configuredSecret) {
    return res.status(503).json({
      ok: false,
      error: 'geniis_bridge_secret_missing',
      message: 'Configurez GENIIS_BRIDGE_SECRET dans les variables d’environnement avant de tester le pont.',
    });
  }
  const action = String(req.body?.action || 'summary');
  const ts = String(Math.floor(Date.now() / 1000));
  const payload = JSON.stringify({
    externalOrgId: String(req.body?.externalOrgId || ''),
    externalUserEmail: String(req.body?.externalUserEmail || req.actor?.email || ''),
    externalSiteId: String(req.body?.externalSiteId || store.getSites()[0]?.id || ''),
    action,
  });
  const signature = computeHmacHex(configuredSecret, `${ts}.${payload}`);
  const verify = verifyBridgeSignature({
    secret: configuredSecret,
    rawBody: payload,
    signatureHeader: signature,
    timestampHeader: ts,
    requireTimestamp: true,
  });
  const site = store.getSites()[0];
  store.addAuditLog({
    sourceProduct: 'geniis',
    endpoint: `BRIDGE_TEST ${action}`,
    outcome: verify.ok ? 'success' : 'rejected',
    statusCode: verify.ok ? 200 : 401,
    note: 'Test HMAC-SHA256 anti-rejeu vérifié (secret env configuré)',
  });
  return res.json({
    ok: verify.ok,
    timestamp: ts,
    signaturePreview: `${signature.slice(0, 12)}…${signature.slice(-6)}`,
    antiReplayWindowSeconds: 300,
    usingConfiguredEnvSecret: true,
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

app.get('/api/bridge/v1/openapi.json', (req, res) => {
  return res.json(getBridgeV1OpenApiSpec(getEffectiveAppUrl(req)));
});

app.get('/api/bridge/v1/health', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  return res.json({
    ok: true,
    bridgeVersion: 'v1',
    service: 'genius-seo-v1',
    storageMode: store.getSupabaseClient() ? 'supabase_live' : 'local_store',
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
        }).catch((err) => console.warn('[webhook] audit.completed failed:', err instanceof Error ? err.message : String(err)));
      })
      .catch((err) => console.warn('[bridge] async audit failed:', err instanceof Error ? err.message : String(err)));
  }

  const effectiveAppUrl = getEffectiveAppUrl(req);
  return res.json({
    ok: true,
    genuisSeoSiteId: site.id,
    trackingKey: site.genuisSiteKey,
    trackingStatus: site.trackingStatus,
    trackingSnippet: buildTrackingSnippet(effectiveAppUrl, site.genuisSiteKey),
    deepLinks: buildDeepLinks(effectiveAppUrl, site.id),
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

  const effectiveAppUrl = getEffectiveAppUrl(req);
  return res.json({
    ok: true,
    count: list.length,
    summaries: list.map((s) => buildSiteBridgeSummary(effectiveAppUrl, s)),
  });
});

app.get('/api/bridge/v1/site-summary/:externalSiteId', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const site = store.getSiteByExternalId(req.params.externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  return res.json({ ok: true, summary: buildSiteBridgeSummary(getEffectiveAppUrl(req), site) });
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
    }).catch((err) => console.warn('[webhook] audit.completed failed:', err instanceof Error ? err.message : String(err)));
    return res.json({ ok: true, audit: report, summary: buildSiteBridgeSummary(getEffectiveAppUrl(req), site) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'audit_failed' });
  }
});

app.get('/api/bridge/v1/tracking-snippet/:externalSiteId', bridgeLimiter, (req: RawBodyRequest, res) => {
  if (!requireBridgeV1Hmac(req, res)) return;
  const site = store.getSiteByExternalId(req.params.externalSiteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const effectiveAppUrl = getEffectiveAppUrl(req);
  return res.json({
    ok: true,
    trackingKey: site.genuisSiteKey,
    trackingStatus: site.trackingStatus,
    snippet: buildTrackingSnippet(effectiveAppUrl, site.genuisSiteKey),
    guides: buildCmsGuides(effectiveAppUrl, site),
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
    launchUrl: `${getEffectiveAppUrl(req)}/auth/geniis-sso?code=${encodeURIComponent(rawToken)}`,
  });
});

function resolveAllowedWebParentOrigins(req: Request): string[] {
  const effectiveOrigin = new URL(getEffectiveAppUrl(req)).origin;
  const list = [effectiveOrigin];
  if (process.env.APP_URL) {
    try {
      list.push(new URL(process.env.APP_URL).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  if (process.env.NODE_ENV !== 'production') {
    list.push(
      'https://ais-dev-sa6a66akgfpy7nnqrssf42-171168057634.europe-west2.run.app',
      'https://ais-pre-sa6a66akgfpy7nnqrssf42-171168057634.europe-west2.run.app',
      `http://localhost:${PORT}`,
      `http://127.0.0.1:${PORT}`
    );
  }
  return Array.from(new Set(list));
}

app.post('/api/geniis/embed-session', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().max(120).optional(),
    targetTab: z.enum(['campaigns', 'agents', 'chat', 'stats']).default('campaigns'),
    parentOrigin: z.string().max(300),
    context: z.record(z.string(), z.unknown()).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, status: 'unreachable', error: 'invalid_geniis_embed_payload' });
  }

  const accessibleSites = store.getSites(false).filter((s) => canActorAccessSite(req.actor, s.id));
  const site = parsed.data.siteId
    ? accessibleSites.find((s) => s.id === parsed.data.siteId) || null
    : accessibleSites[0] || null;
  if (!site) {
    return res.status(404).json({ ok: false, status: 'unreachable', error: 'site_not_found' });
  }

  const parentCheck = isValidAllowedParentOrigin(parsed.data.parentOrigin, resolveAllowedWebParentOrigins(req));
  if (!parentCheck.ok || !parentCheck.origin) {
    return res.status(403).json({
      ok: false,
      status: 'unreachable',
      error: 'invalid_parent_origin',
      message: 'Origine parent non autorisée pour ouvrir le modal GENIIS.',
    });
  }

  const latestAudit = store.getAudits(site.id)[0];
  const topIssues = latestAudit
    ? latestAudit.issues.slice(0, 5).map((iss) => ({
        title: iss.title,
        severity: iss.severity,
        pageUrl: iss.targetUrl,
      }))
    : undefined;
  const rawCtx = (parsed.data.context || {}) as Partial<GeniisEmbedContext>;
  const enrichedContext: GeniisEmbedContext = {
    source: rawCtx.source || 'overview',
    siteId: site.id,
    siteName: site.siteName,
    siteUrl: site.siteUrl,
    seoScore: typeof rawCtx.seoScore === 'number' ? rawCtx.seoScore : site.seoScore,
    criticalIssuesCount:
      typeof rawCtx.criticalIssuesCount === 'number' ? rawCtx.criticalIssuesCount : site.criticalIssuesCount,
    topIssues: Array.isArray(rawCtx.topIssues) && rawCtx.topIssues.length ? rawCtx.topIssues.slice(0, 5) : topIssues,
    keyword: typeof rawCtx.keyword === 'string' ? rawCtx.keyword.slice(0, 160) : undefined,
    targetUrl: typeof rawCtx.targetUrl === 'string' ? rawCtx.targetUrl.slice(0, 500) : site.siteUrl,
    lang: typeof rawCtx.lang === 'string' ? rawCtx.lang.slice(0, 12) : site.language || 'fr',
  };

  const fallbackOwnerEmail =
    store.getManagedUsers().find((u) => u.role === 'owner' || u.role === 'admin')?.email ||
    `owner@${site.normalizedDomain || 'genuis-seo.local'}`;

  const result = await requestGeniisEmbedSession({
    site,
    actorEmail: req.actor?.email || fallbackOwnerEmail,
    targetTab: parsed.data.targetTab,
    parentOrigin: parentCheck.origin,
    context: enrichedContext,
  });

  return res.json(result);
});

app.post('/api/geniis/full-launch-url', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().max(120).optional(),
    targetTab: z.enum(['campaigns', 'agents', 'chat', 'stats']).default('stats'),
    context: z.record(z.string(), z.unknown()).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, status: 'unreachable', error: 'invalid_geniis_full_launch_payload' });
  }

  const accessibleSites = store.getSites(false).filter((s) => canActorAccessSite(req.actor, s.id));
  const site = parsed.data.siteId
    ? accessibleSites.find((s) => s.id === parsed.data.siteId) || null
    : accessibleSites[0] || null;
  if (!site) {
    return res.status(404).json({ ok: false, status: 'unreachable', error: 'site_not_found' });
  }

  const rawCtx = (parsed.data.context || {}) as Partial<GeniisEmbedContext>;
  const fallbackOwnerEmail =
    store.getManagedUsers().find((u) => u.role === 'owner' || u.role === 'admin')?.email ||
    `owner@${site.normalizedDomain || 'genuis-seo.local'}`;
  const result = await requestGeniisFullLaunchUrl({
    site,
    actorEmail: req.actor?.email || fallbackOwnerEmail,
    targetTab: parsed.data.targetTab,
    context: {
      source: rawCtx.source || 'overview',
      siteId: site.id,
      siteName: site.siteName,
      siteUrl: site.siteUrl,
      seoScore: typeof rawCtx.seoScore === 'number' ? rawCtx.seoScore : site.seoScore,
      keyword: typeof rawCtx.keyword === 'string' ? rawCtx.keyword.slice(0, 160) : undefined,
      targetUrl: typeof rawCtx.targetUrl === 'string' ? rawCtx.targetUrl.slice(0, 500) : site.siteUrl,
      lang: typeof rawCtx.lang === 'string' ? rawCtx.lang.slice(0, 12) : site.language || 'fr',
    },
  });

  return res.json(result);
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

function escapeHtmlText(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function resolveWhatsAdsCockpitActor(
  req: Request,
  res: Response
): Promise<{
  organizationId: string;
  userId: string;
  siteId?: string;
  wpPrefill?: import('./shared/types.js').WhatsAdsContextPrefill | null;
  isWpEmbed: boolean;
} | null> {
  const headerWpToken = req.header('X-Genuis-Wp-Embed');
  const bearerToken = extractBearerToken(req);
  const candidateWp = headerWpToken || (bearerToken?.startsWith('wt_v1.') ? bearerToken : undefined);
  if (candidateWp) {
    const verified = whatsAdsBridgeService.verifyWpEmbedToken(candidateWp);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'invalid_wp_embed_token' });
      return null;
    }
    return {
      organizationId: verified.claims.orgId,
      userId: verified.claims.userId,
      siteId: verified.claims.siteId,
      wpPrefill: verified.prefill,
      isWpEmbed: true,
    };
  }

  const resolved = await resolveApiActor(req);
  if (!resolved.ok) {
    res.status(resolved.status).json({ ok: false, error: resolved.error });
    return null;
  }
  if (ROLE_RANK[resolved.actor.role] < ROLE_RANK.editor) {
    res.status(403).json({ ok: false, error: 'insufficient_role' });
    return null;
  }
  return {
    organizationId: resolved.actor.organizationId || store.getOrganization().id,
    userId: resolved.actor.userId,
    isWpEmbed: false,
  };
}

function handleWhatsAdsRouteError(res: Response, err: unknown) {
  if (err instanceof WhatsAdsBridgeError) {
    return res.status(err.statusCode).json({ ok: false, error: err.code, message: err.message });
  }
  return res.status(502).json({
    ok: false,
    error: 'whatsads_proxy_error',
    message: err instanceof Error ? err.message : 'Erreur de communication avec WhatsAds',
  });
}

// Signed WordPress Embed Session (server-to-server HMAC Bridge V1 — never exposes client_secret or OAuth tokens to WP)
app.post('/api/integrations/wordpress/whatsads-embed-session', bridgeLimiter, async (req: RawBodyRequest, res) => {
  const authedSite = requireWordPressBridgeAuth(req, res);
  if (!authedSite) return;
  const site = await maybeSyncWpBridgeDomain(authedSite, req.body?.siteUrl);

  const schema = z.object({
    siteUrl: z.string().max(300).optional(),
    postId: z.number().int().nonnegative().optional(),
    postType: z.string().max(40).optional(),
    sourceUrl: z.string().max(500).optional(),
    title: z.string().max(240).optional(),
    excerpt: z.string().max(600).optional(),
    featuredImage: z.string().max(500).optional(),
    productPrice: z.string().max(80).optional(),
    currency: z.string().max(12).optional(),
    seoScore: z.number().min(0).max(100).optional(),
    focusKeyword: z.string().max(160).optional(),
    lang: z.string().max(24).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  const ctx = parsed.success ? parsed.data : {};
  const rawLang = String(ctx.lang || '').toLowerCase();
  const baseLang = rawLang.startsWith('fr') ? 'fr' : rawLang ? 'en' : '';

  const isWoo = ctx.postType === 'product' || Boolean(ctx.productPrice);
  const prefill: import('./shared/types.js').WhatsAdsContextPrefill = {
    sourceType: isWoo ? 'woo_product' : ctx.postId ? 'wp_post' : 'site',
    siteId: site.id,
    siteName: site.siteName,
    sourceUrl: ctx.sourceUrl || site.siteUrl,
    title: ctx.title || site.siteName,
    excerpt: ctx.excerpt || '',
    featuredImage: ctx.featuredImage || '',
    productPrice: ctx.productPrice || '',
    currency: ctx.currency || 'USD',
    seoScore: typeof ctx.seoScore === 'number' ? ctx.seoScore : site.seoScore,
    focusKeyword: ctx.focusKeyword || '',
    postId: ctx.postId,
    postType: ctx.postType,
    loadSpeedMs: site.loadSpeedMs,
    hasOgImage: Boolean(ctx.featuredImage),
    trackerActive: site.trackingStatus === 'tracking_active',
  };

  const { embedToken, expiresAt } = whatsAdsBridgeService.createWpEmbedSession({ site, prefill });
  const appBase = getEffectiveAppUrl(req);
  const embedUrl = `${appBase}/?embed=whatsads&wt=${encodeURIComponent(embedToken)}${baseLang ? `&lang=${encodeURIComponent(baseLang)}` : ''}`;

  store.recordLifecycleEvent({
    product: 'wordpress_plugin',
    eventType: 'action',
    instanceId: String(req.body?.instanceId || `wp_${site.id}`).slice(0, 64),
    siteKey: site.genuisSiteKey,
    siteDomain: site.normalizedDomain,
    pluginVersion: '1.0.0',
    actionName: 'whatsads_cockpit_embed',
    source: 'wp_plugin',
    meta: { postId: ctx.postId || 0, postType: ctx.postType || 'site', ...(baseLang ? { lang: baseLang } : {}) },
  });

  return res.json({
    ok: true,
    embedToken,
    embedUrl,
    expiresAt,
    siteName: site.siteName,
    domain: site.normalizedDomain,
    appOrigin: new URL(appBase).origin,
    whatsadsOrigin: whatsAdsBridgeService.getAllowedOrigins()[0] || '',
    ...(baseLang ? { lang: baseLang } : {}),
  });
});

app.get('/api/whatsads/embed-bootstrap', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const orgSites = store.getSites(false).filter((s) => s.organizationId === actor.organizationId);
  const site = actor.siteId
    ? orgSites.find((s) => s.id === actor.siteId) || null
    : orgSites[0] || null;
  const defaultOrg = store.getOrganization();
  const org =
    defaultOrg.id === actor.organizationId
      ? { id: defaultOrg.id, name: defaultOrg.name, planCode: defaultOrg.planCode }
      : { id: actor.organizationId, name: site?.siteName || actor.organizationId, planCode: defaultOrg.planCode };
  const status = await whatsAdsBridgeService.getCockpitStatus(actor.organizationId);
  const prefill: import('./shared/types.js').WhatsAdsContextPrefill = actor.wpPrefill || (site ? {
    sourceType: 'site',
    siteId: site.id,
    siteName: site.siteName,
    sourceUrl: site.siteUrl,
    title: site.siteName,
    seoScore: site.seoScore,
    loadSpeedMs: site.loadSpeedMs,
    trackerActive: site.trackingStatus === 'tracking_active',
  } : {});
  return res.json({
    ok: true,
    organization: org,
    site: site ? { id: site.id, siteName: site.siteName, siteUrl: site.siteUrl, seoScore: site.seoScore, countryCode: site.countryCode } : null,
    prefill,
    status,
  });
});

app.get('/api/whatsads/status', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  try {
    const status = await whatsAdsBridgeService.getCockpitStatus(actor.organizationId);
    return res.json({ ok: true, status });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.post('/api/whatsads/oauth/start', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  try {
    const appBaseUrl = getEffectiveAppUrl(req);
    const result = whatsAdsBridgeService.startOAuthPkce({
      appBaseUrl,
      organizationId: actor.organizationId,
      userId: actor.userId,
      promptConsent: Boolean(req.body?.promptConsent),
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.get('/api/whatsads/oauth/callback', async (req, res) => {
  const code = String(req.query.code || '').trim();
  const state = String(req.query.state || '').trim();
  const oauthError = String(req.query.error || '').trim();
  const oauthDesc = String(req.query.error_description || oauthError || '').trim();

  let ok = false;
  let message = 'Connexion WhatsAds établie avec succès.';
  let accountLabel = '';

  if (oauthError) {
    ok = false;
    message = oauthDesc || 'Autorisation refusée.';
  } else if (!code || !state) {
    ok = false;
    message = 'Paramètres OAuth PKCE incomplets.';
  } else {
    try {
      const result = await whatsAdsBridgeService.exchangeOAuthCode({ code, state });
      ok = true;
      accountLabel = result.accountLabel || result.whatsadsOrgName || '';
      message = 'Compte WhatsAds lié avec succès.';
    } catch (err) {
      ok = false;
      message = err instanceof Error ? err.message : 'Échec de l’échange OAuth PKCE.';
    }
  }

  const payloadJson = JSON.stringify({
    type: 'WHATSADS_OAUTH_CONNECTED',
    ok,
    state,
    accountLabel,
    message,
  }).replace(/</g, '\\u003c');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.send(`<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WhatsAds · Connexion</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;}
.card{max-width:420px;width:100%;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:24px;text-align:center;}
h1{font-size:18px;margin:0 0 8px;}p{font-size:14px;color:#cbd5e1;margin:0 0 18px;}
button{background:#0d9488;color:#fff;border:none;border-radius:10px;padding:10px 18px;font-weight:600;cursor:pointer;}</style></head>
<body><div class="card"><h1>${ok ? 'WhatsAds connecté' : 'Connexion interrompue'}</h1><p>${escapeHtmlText(message)}</p><button onclick="window.close()">Fermer cette fenêtre</button></div>
<script>(function(){var data=${payloadJson};var targetOrigin=window.location.origin;try{if(window.opener&&!window.opener.closed){window.opener.postMessage(data,targetOrigin);}}catch(e){}try{if(window.parent&&window.parent!==window){window.parent.postMessage(data,targetOrigin);}}catch(e){}try{if(typeof BroadcastChannel!=='undefined'){var bc=new BroadcastChannel('gseo_whatsads_oauth');bc.postMessage(data);bc.close();}}catch(e){}if(data.ok){setTimeout(function(){try{window.close();}catch(e){}},750);}})();</script>
</body></html>`);
});

app.post('/api/whatsads/oauth/revoke', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  try {
    await whatsAdsBridgeService.revokeOAuthToken(actor.organizationId);
    return res.json({ ok: true });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.get('/api/whatsads/wallet', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  try {
    const wallet = await whatsAdsBridgeService.fetchWallet(actor.organizationId);
    return res.json({ ok: true, wallet });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.get('/api/whatsads/campaigns', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  try {
    const campaigns = await whatsAdsBridgeService.listCampaigns(actor.organizationId);
    return res.json({ ok: true, campaigns });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.get('/api/whatsads/campaigns/:campaignId/stats', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  try {
    const stats = await whatsAdsBridgeService.getCampaignStats(actor.organizationId, String(req.params.campaignId || ''));
    return res.json({ ok: true, stats });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.post('/api/whatsads/predict-worth', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const schema = z.object({
    sources: z.array(z.string().max(40)).min(1).max(12),
    objective: z.string().max(40).default('traffic'),
    budgetAmount: z.number().min(1).max(10_000_000),
    budgetCurrency: z.string().max(8).default('USD'),
    durationDays: z.number().int().min(1).max(365).default(7),
    targetCountries: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_predict_worth_payload' });
  }
  try {
    const prediction = await whatsAdsBridgeService.predictWorth(actor.organizationId, parsed.data);
    return res.json({ ok: true, prediction });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.post('/api/whatsads/studio/generate', aiLimiter, async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const schema = z.object({
    prompt: z.string().trim().min(3).max(800),
    aspectRatio: z.enum(['1:1', '4:5', '9:16', '16:9']).default('1:1'),
    style: z.string().max(80).optional(),
    title: z.string().max(200).optional(),
    destinationUrl: z.string().max(500).optional(),
    focusKeyword: z.string().max(120).optional(),
    productPrice: z.string().max(60).optional(),
    variantsCount: z.number().int().min(1).max(4).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_studio_generate_payload' });
  }
  try {
    const result = await whatsAdsBridgeService.generateStudioMedia(actor.organizationId, parsed.data);
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.post(
  '/api/whatsads/media/upload',
  express.raw({ type: () => true, limit: '10mb' }),
  async (req, res) => {
    const actor = await resolveWhatsAdsCockpitActor(req, res);
    if (!actor) return;
    const contentType = String(req.headers['content-type'] || '').toLowerCase().split(';')[0].trim();
    if (contentType === 'application/json' || contentType === 'text/plain') {
      store.recordBase64Blocked(1);
      return res.status(400).json({ ok: false, error: 'base64_forbidden', message: 'Envoyez le fichier image brut (JPEG, PNG, WebP ou GIF).' });
    }
    const rawBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (rawBuffer.length === 0 || rawBuffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ ok: false, error: 'invalid_image_size', message: 'Taille d’image invalide (max 8 Mo).' });
    }
    const rawMime = String(req.headers['x-media-mime'] || contentType || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(rawMime) || !isAllowedMediaMime(rawMime)) {
      return res.status(400).json({ ok: false, error: 'unsupported_image_type', message: 'Formats acceptés : JPEG, PNG, WebP ou GIF.' });
    }
    const rawFilenameHeader = String(req.headers['x-media-filename'] || req.query.filename || 'whatsads-creative');
    let filename = 'whatsads-creative';
    try {
      filename = decodeURIComponent(rawFilenameHeader).slice(0, 140) || 'whatsads-creative';
    } catch {
      filename = rawFilenameHeader.slice(0, 140) || 'whatsads-creative';
    }
    try {
      const compressed = await compressMediaBeforeB2({
        buffer: rawBuffer,
        filename,
        mimeType: rawMime,
        preset: 'balanced',
        purpose: 'standard',
      });
      const uploaded = await uploadBufferToB2({
        organizationId: actor.organizationId,
        siteId: actor.siteId,
        purpose: 'standard',
        filename: compressed.outputFilename,
        mimeType: compressed.outputMimeType,
        buffer: compressed.outputBuffer,
      });
      const asset = store.registerB2Asset({
        organizationId: actor.organizationId,
        siteId: actor.siteId,
        b2Bucket: uploaded.bucket,
        b2ObjectKey: uploaded.objectKey,
        filename: compressed.outputFilename,
        mimeType: compressed.outputMimeType,
        mediaKind: uploaded.mediaKind,
        classification: 'media',
        isPublic: true,
        sizeBytes: compressed.compressedBytes,
        originalSizeBytes: compressed.originalBytes,
        compressedSizeBytes: compressed.compressedBytes,
        compressionSavedPct: compressed.savedPct,
        compressionMethod: compressed.compressionMethod,
        publicUrl: uploaded.publicUrl || undefined,
        sha256Hash: uploaded.sha256Hash,
        altText: '',
        dimensions: compressed.dimensions,
        webpAvailable: compressed.webpAvailable,
        seoStatus: 'optimized',
      });
      const relOrFullUrl = uploaded.publicUrl || `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
      const publicUrl = relOrFullUrl.startsWith('/') ? `${getEffectiveAppUrl(req)}${relOrFullUrl}` : relOrFullUrl;
      store.setB2AssetPublicUrl(asset.id, publicUrl);
      return res.json({
        ok: true,
        publicUrl,
        configured: uploaded.configured,
        storedIn: uploaded.storedIn,
        savedPct: compressed.savedPct,
      });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: 'whatsads_media_upload_failed',
        message: err instanceof Error ? err.message : 'Échec du téléversement média.',
      });
    }
  }
);

app.post('/api/whatsads/prepare-campaign', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const schema = z.object({
    intentType: z.enum(['campaign', 'storefront']).default('campaign'),
    title: z.string().trim().min(2).max(200),
    destinationUrl: z.string().trim().min(8).max(600).refine((u) => /^https?:\/\//i.test(u), {
      message: 'destination_url_must_be_http',
    }),
    sources: z.array(z.string().max(40)).min(1).max(12),
    objective: z.string().max(40),
    hookText: z.string().max(1000).optional(),
    ctaLabel: z.string().max(80).optional(),
    targetCountries: z.string().max(200).optional(),
    targetInterests: z.string().max(400).optional(),
    targetLanguage: z.string().max(24).optional(),
    budgetAmount: z.number().min(1).max(10_000_000),
    budgetCurrency: z.string().max(8).default('USD'),
    durationDays: z.number().int().min(1).max(365).default(7),
    mediaAssets: z.array(z.object({
      slot: z.string().max(40),
      url: z.string().trim().max(800).refine((u) => /^https?:\/\//i.test(u), {
        message: 'media_url_must_be_http',
      }),
    })).max(8).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_campaign_payload',
      message: parsed.error.issues[0]?.message || 'Paramètres de campagne invalides.',
    });
  }
  const minByCurrency: Record<string, number> = { USD: 5, EUR: 5, XOF: 3000 };
  const minBudget = minByCurrency[parsed.data.budgetCurrency.toUpperCase()] ?? 5;
  if (parsed.data.intentType === 'campaign' && parsed.data.budgetAmount < minBudget) {
    return res.status(400).json({
      ok: false,
      error: 'budget_below_minimum',
      message: `Budget minimum requis : ${minBudget} ${parsed.data.budgetCurrency.toUpperCase()}.`,
    });
  }
  try {
    const result = await whatsAdsBridgeService.prepareCampaign(actor.organizationId, parsed.data);
    return res.json({ ok: true, ...result });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.post('/api/whatsads/retarget-from-seo', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const schema = z.object({
    siteId: z.string().max(120).optional(),
    sourceUrl: z.string().trim().max(600).optional(),
    title: z.string().trim().max(240).optional(),
    focusKeyword: z.string().trim().max(160).optional(),
    seoScore: z.number().min(0).max(100).optional(),
    productPrice: z.string().trim().max(80).optional(),
    currency: z.string().trim().max(12).optional(),
    excerpt: z.string().trim().max(600).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_retarget_payload',
      message: parsed.error.issues[0]?.message || 'Données SEO invalides.',
    });
  }
  try {
    const result = await whatsAdsBridgeService.retargetFromSeo(actor.organizationId, parsed.data);
    return res.json({ ok: true, suggestion: result });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.get('/api/whatsads/autopilot/proposals', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  try {
    const proposals = await whatsAdsBridgeService.listAutopilotProposals(actor.organizationId);
    return res.json({ ok: true, proposals });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.post('/api/whatsads/autopilot/proposals/:proposalId/decide', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const schema = z.object({
    decision: z.enum(['approve', 'reject']),
    note: z.string().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_autopilot_decision' });
  }
  try {
    const result = await whatsAdsBridgeService.decideAutopilotProposal(
      actor.organizationId,
      String(req.params.proposalId || ''),
      parsed.data.decision,
      parsed.data.note
    );
    return res.json({ ok: true, result });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.post('/api/whatsads/autopilot-check', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  try {
    const result = await whatsAdsBridgeService.runAutopilotCheck(
      actor.organizationId,
      typeof req.body?.campaignId === 'string' ? req.body.campaignId : undefined
    );
    return res.json({ ok: true, result });
  } catch (err) {
    return handleWhatsAdsRouteError(res, err);
  }
});

app.post('/api/whatsads/sso-ticket', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const targetPath = typeof req.body?.targetPath === 'string' ? req.body.targetPath : '/dashboard';
  const sso = await whatsAdsBridgeService.createSsoLaunchUrl(actor.organizationId, targetPath);
  return res.json({ ok: true, ...sso });
});

app.get('/api/whatsads/workspace-url', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const workspace = whatsAdsBridgeService.getWorkspaceEmbedUrl(actor.organizationId, actor.wpPrefill || {
    sourceUrl: typeof req.query.sourceUrl === 'string' ? req.query.sourceUrl : undefined,
    title: typeof req.query.title === 'string' ? req.query.title : undefined,
    focusKeyword: typeof req.query.focusKeyword === 'string' ? req.query.focusKeyword : undefined,
    productPrice: typeof req.query.productPrice === 'string' ? req.query.productPrice : undefined,
    seoScore: req.query.seoScore ? Number(req.query.seoScore) : undefined,
  });
  return res.json({ ok: true, ...workspace });
});

app.get('/api/whatsads/draft', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const contextKey = String(req.query.contextKey || 'default').slice(0, 120);
  const draftKey = `${actor.organizationId}:${contextKey}`;
  return res.json({ ok: true, draft: store.getWhatsAdsDraft(draftKey) });
});

app.put('/api/whatsads/draft', async (req, res) => {
  const actor = await resolveWhatsAdsCockpitActor(req, res);
  if (!actor) return;
  const body = req.body || {};
  const contextKey = String(body.contextKey || 'default').slice(0, 120);
  const draftKey = `${actor.organizationId}:${contextKey}`;
  store.saveWhatsAdsDraft(draftKey, {
    contextKey,
    title: String(body.title || '').slice(0, 200),
    destinationUrl: String(body.destinationUrl || '').slice(0, 500),
    sources: Array.isArray(body.sources) ? body.sources.slice(0, 10) : ['whatsapp_status'],
    objective: body.objective || 'traffic',
    hookText: String(body.hookText || '').slice(0, 1000),
    ctaLabel: String(body.ctaLabel || '').slice(0, 80),
    targetCountries: String(body.targetCountries || '').slice(0, 200),
    targetInterests: String(body.targetInterests || '').slice(0, 400),
    targetLanguage: String(body.targetLanguage || 'fr').slice(0, 24),
    budgetAmount: Number(body.budgetAmount || 25),
    budgetCurrency: String(body.budgetCurrency || 'USD').slice(0, 8),
    durationDays: Number(body.durationDays || 7),
    primaryMediaUrl: String(body.primaryMediaUrl || '').slice(0, 800),
    storyMediaUrl: String(body.storyMediaUrl || '').slice(0, 800),
    bannerMediaUrl: String(body.bannerMediaUrl || '').slice(0, 800),
    updatedAt: new Date().toISOString(),
  });
  return res.json({ ok: true });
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
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, agent });
});

app.post('/api/data-network/consent', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const optIn = Boolean(req.body?.optIn);
  const scopes = Array.isArray(req.body?.scopes)
    ? req.body.scopes.filter((s: unknown): s is string => typeof s === 'string').slice(0, 10)
    : [];
  const org = store.updateDataNetworkConsent(optIn, scopes, req.actor?.email);
  store.flushSupabaseNow();
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, organization: org });
});

app.patch('/api/admin/feature-flags/:flag', requireApiActor('admin'), async (req, res) => {
  const flags = store.toggleFeatureFlag(req.params.flag);
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    featureFlags: flags,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/prune', requireApiActor('admin'), async (_req, res) => {
  const result = store.pruneOldData(true);
  const supabase = store.getSupabaseClient();
  if (supabase) {
    try {
      await supabase.rpc('prune_genius_seo_storage');
      await store.persistNow();
      await store.refreshSupabaseDbMetrics();
    } catch {
      // Keep local prune result if RPC unavailable
    }
  }
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, ...result, infrastructure: store.getInfrastructureMetrics() });
});

app.patch('/api/admin/plans/:code', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const code = req.params.code as PlanCode;
  if (!['free', 'starter', 'professional', 'agency'].includes(code)) {
    return res.status(404).json({ ok: false, error: 'plan_not_found' });
  }
  const schema = z.object({
    name: z.string().min(1).max(40).optional(),
    audience: z.string().min(1).max(140).optional(),
    priceMonthlyLabel: z.string().min(1).max(60).optional(),
    priceAnnualLabel: z.string().max(60).optional(),
    annualDiscountPercent: z.number().int().min(0).max(80).optional(),
    annualBillingEnabled: z.boolean().optional(),
    highlighted: z.boolean().optional(),
    features: z.array(z.string().max(120)).max(12).optional(),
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
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    plan,
    plans: store.getPlans(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

// Dynamic Plan Feature Catalog & Interactive Matrix (Admin Studio)
const planFeatureAllocSchema = z.object({
  enabled: z.boolean(),
  limit: z.number().int().min(0).max(10_000_000).optional(),
  unlimited: z.boolean().optional(),
  tierValue: z.string().max(60).optional(),
  creditsCost: z.number().int().min(0).max(100_000).optional(),
  addonPriceUsd: z.number().min(0).max(10_000).optional(),
});

const planFeatureItemSchema = z.object({
  id: z.string().max(80).optional(),
  key: z.string().max(64).optional(),
  category: z.enum(['audit', 'analytics', 'content', 'watch', 'integrations', 'agency', 'ecosystem', 'support']),
  type: z.enum(['boolean', 'quota', 'tier', 'credits', 'teaser']),
  labelFr: z.string().min(1).max(120),
  labelEn: z.string().max(120).optional(),
  descriptionFr: z.string().max(280).optional(),
  descriptionEn: z.string().max(280).optional(),
  unitFr: z.string().max(32).optional(),
  unitEn: z.string().max(32).optional(),
  tierOptionsFr: z.array(z.string().max(48)).max(8).optional(),
  tierOptionsEn: z.array(z.string().max(48)).max(8).optional(),
  badge: z.enum(['none', 'new', 'popular', 'exclusive', 'beta', 'partner', 'soon']).optional(),
  linkedFlagKey: z.string().max(80).optional(),
  estimatedUnitCostUsd: z.number().min(0).max(1000).optional(),
  promoStartsAt: z.string().max(40).optional(),
  promoEndsAt: z.string().max(40).optional(),
  promoLabelFr: z.string().max(60).optional(),
  promoLabelEn: z.string().max(60).optional(),
  grandfatherExisting: z.boolean().optional(),
  showOnCard: z.boolean().optional(),
  showInComparison: z.boolean().optional(),
  archived: z.boolean().optional(),
  order: z.number().int().min(0).max(10_000).optional(),
  allocations: z
    .object({
      free: planFeatureAllocSchema.partial().optional(),
      starter: planFeatureAllocSchema.partial().optional(),
      professional: planFeatureAllocSchema.partial().optional(),
      agency: planFeatureAllocSchema.partial().optional(),
    })
    .optional(),
});

app.get('/api/billing/entitlements', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const actorPlan = (req.actor?.email ? store.findManagedUserByEmail(req.actor.email)?.planCode : undefined) || store.getOrganization().planCode;
  return res.json({
    ok: true,
    planCode: actorPlan,
    entitlements: store.getPlanEntitlements(actorPlan, req.actor?.email),
    featureCatalog: store.getPlanFeatureCatalog(false),
  });
});

app.get('/api/admin/plan-features', requireApiActor('admin'), (_req: AuthenticatedRequest, res) => {
  return res.json({
    ok: true,
    featureCatalog: store.getPlanFeatureCatalog(true),
    plans: store.getPlans(),
    featureFlags: store.getFeatureFlags(),
  });
});

app.post('/api/admin/plan-features', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const parsed = planFeatureItemSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_plan_feature' });
  const item = store.upsertPlanFeatureItem(parsed.data, req.actor?.email);
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    item,
    featureCatalog: store.getPlanFeatureCatalog(true),
    plans: store.getPlans(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.patch('/api/admin/plan-features/matrix/bulk', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    packId: z.string().max(64).optional(),
    updates: z
      .array(
        z.object({
          id: z.string().min(1).max(80),
          order: z.number().int().min(0).max(10_000).optional(),
          badge: z.enum(['none', 'new', 'popular', 'exclusive', 'beta', 'partner', 'soon']).optional(),
          showOnCard: z.boolean().optional(),
          showInComparison: z.boolean().optional(),
          archived: z.boolean().optional(),
          allocations: z
            .object({
              free: planFeatureAllocSchema.optional(),
              starter: planFeatureAllocSchema.optional(),
              professional: planFeatureAllocSchema.optional(),
              agency: planFeatureAllocSchema.optional(),
            })
            .optional(),
        })
      )
      .max(100)
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_matrix_payload' });
  const featureCatalog = store.bulkUpdatePlanFeatureMatrix(parsed.data, req.actor?.email);
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    featureCatalog,
    plans: store.getPlans(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/plan-features/import-presets', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({ keys: z.array(z.string().max(64)).max(50).optional() });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_preset_keys' });
  const result = store.importPlanFeaturePresets(parsed.data.keys, req.actor?.email);
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    importedCount: result.importedCount,
    featureCatalog: result.catalog,
    plans: store.getPlans(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/plan-features/clone-plan', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    sourcePlan: z.enum(['free', 'starter', 'professional', 'agency']),
    targetPlan: z.enum(['free', 'starter', 'professional', 'agency']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || parsed.data.sourcePlan === parsed.data.targetPlan) {
    return res.status(400).json({ ok: false, error: 'invalid_clone_request' });
  }
  const featureCatalog = store.clonePlanFeatureAllocations(
    parsed.data.sourcePlan,
    parsed.data.targetPlan,
    req.actor?.email
  );
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    featureCatalog,
    plans: store.getPlans(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.patch('/api/admin/plan-features/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const parsed = planFeatureItemSchema.safeParse({ ...(req.body || {}), id: req.params.id });
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_plan_feature' });
  const item = store.upsertPlanFeatureItem(parsed.data, req.actor?.email);
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    item,
    featureCatalog: store.getPlanFeatureCatalog(true),
    plans: store.getPlans(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.delete('/api/admin/plan-features/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const ok = store.deletePlanFeatureItem(req.params.id, req.actor?.email);
  if (!ok) return res.status(404).json({ ok: false, error: 'plan_feature_not_found' });
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    featureCatalog: store.getPlanFeatureCatalog(true),
    plans: store.getPlans(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.patch('/api/admin/billing/packs', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const packSchema = z.object({
    id: z.string().min(1).max(48),
    credits: z.number().int().min(10).max(1_000_000),
    priceUsd: z.number().min(1).max(50_000),
    bonusLabel: z.string().max(24).optional(),
    enabled: z.boolean().default(true),
    highlighted: z.boolean().optional(),
  });
  const schema = z.object({ packs: z.array(packSchema).min(1).max(12) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_credit_packs' });
  const packs = store.updateCreditPacks(parsed.data.packs, req.actor?.email);
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    creditPacks: packs,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.patch('/api/admin/billing/services/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    labelFr: z.string().min(2).max(100).optional(),
    labelEn: z.string().min(2).max(100).optional(),
    descriptionFr: z.string().max(220).optional(),
    descriptionEn: z.string().max(220).optional(),
    billingMode: z.enum(['included', 'credits', 'direct_payment']).optional(),
    priceUsd: z.number().min(0).max(50_000).optional(),
    creditsCost: z.number().int().min(0).max(100_000).optional(),
    enabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_paid_service_patch' });
  const updated = store.updatePaidService(req.params.id, parsed.data, req.actor?.email);
  if (!updated) return res.status(404).json({ ok: false, error: 'service_not_found' });
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    service: updated,
    paidServices: store.getPaidServices(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.get('/api/admin/pricing-matrix', requireApiActor('admin'), (_req, res) => {
  return res.json({ ok: true, pricingMatrix: store.getPricingMatrix() });
});

app.patch('/api/admin/pricing-matrix', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const catSchema = z.object({
    category: z.enum([
      'title_meta',
      'canonical_index',
      'crawl_redirects',
      'structured_data',
      'images_media',
      'core_web_vitals',
      'security_headers',
      'content_links',
    ]),
    labelFr: z.string().min(1).max(80),
    labelEn: z.string().min(1).max(80),
    aiCreditsBase: z.number().min(0).max(5000),
    aiVisualExtraCredits: z.number().min(0).max(5000),
    expertUsdBase: z.number().min(0).max(50000),
    enabled: z.boolean(),
  });
  const actionSchema = z.object({
    id: z.string().min(1).max(60),
    labelFr: z.string().min(1).max(100),
    labelEn: z.string().min(1).max(100),
    descriptionFr: z.string().max(220),
    creditsCost: z.number().min(0).max(10000),
    freeIncluded: z.boolean(),
    enabled: z.boolean(),
  });
  const schema = z.object({
    fixCategories: z.array(catSchema).optional(),
    severityBonusAi: z.object({ critical: z.number().min(0).max(1000), warning: z.number().min(0).max(1000), info: z.number().min(0).max(1000) }).optional(),
    severityBonusExpertUsd: z.object({ critical: z.number().min(0).max(10000), warning: z.number().min(0).max(10000), info: z.number().min(0).max(10000) }).optional(),
    serverActionSurchargeUsd: z.number().min(0).max(5000).optional(),
    batchDiscountThreshold: z.number().int().min(2).max(50).optional(),
    batchDiscountPercent: z.number().min(0).max(70).optional(),
    agencyWholesaleDiscountPercent: z.number().min(0).max(70).optional(),
    globalPromoPercent: z.number().min(0).max(70).optional(),
    globalPromoLabel: z.string().max(60).optional(),
    actionCosts: z.array(actionSchema).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_pricing_matrix_payload' });
  }
  const pricingMatrix = store.updatePricingMatrix(parsed.data, req.actor?.email || 'admin');
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    pricingMatrix,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.patch('/api/admin/organization/plan', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const planCode = req.body?.planCode as PlanCode;
  if (!['free', 'starter', 'professional', 'agency'].includes(planCode)) {
    return res.status(400).json({ ok: false, error: 'invalid_plan_code' });
  }
  const organization = store.setOrganizationPlan(planCode, req.actor?.email);
  if (!organization) return res.status(404).json({ ok: false, error: 'plan_not_found' });
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    organization,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/credits/adjust', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    delta: z.number().int().min(-100_000).max(100_000).refine((n) => n !== 0),
    reason: z.string().min(2).max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_credit_adjustment' });
  const result = store.adjustCredits(parsed.data.delta, parsed.data.reason, req.actor?.email);
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    ...result,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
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
app.put('/api/admin/identity', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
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
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    identity,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.get('/api/admin/storage/b2/branding-objects', requireApiActor('admin'), async (_req, res) => {
  const org = store.getOrganization();
  const result = await listB2BrandingObjects(org.id);
  return res.json({ ok: true, ...result });
});

app.post('/api/admin/storage/b2/reattach-branding', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    objectKey: z.string().min(1).max(500),
    bucket: z.string().min(1).max(160).optional(),
    field: z.enum(['logoLightUrl', 'logoDarkUrl', 'faviconUrl']),
    mimeType: z.string().min(1).max(80).optional(),
    sizeBytes: z.number().int().min(0).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_payload', details: parsed.error.flatten() });
  }
  const cfg = getB2Config();
  if (!cfg.configured) {
    return res.status(400).json({ ok: false, error: 'b2_not_configured' });
  }
  const { objectKey, field, bucket, mimeType, sizeBytes } = parsed.data;
  const targetBucket = bucket || cfg.bucket;
  const exists = await checkB2ObjectExists(objectKey, targetBucket);
  if (!exists) {
    return res.status(404).json({ ok: false, error: 'b2_object_not_found' });
  }

  const org = store.getOrganization();
  let asset = store.findB2AssetByObjectKey(objectKey);
  if (!asset) {
    const filename = sanitizeFilename(path.basename(objectKey));
    const lower = filename.toLowerCase();
    const resolvedMime =
      mimeType ||
      (lower.endsWith('.webp')
        ? 'image/webp'
        : lower.endsWith('.svg')
          ? 'image/svg+xml'
          : lower.endsWith('.ico')
            ? 'image/x-icon'
            : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
              ? 'image/jpeg'
              : lower.endsWith('.gif')
                ? 'image/gif'
                : 'image/png');
    const hashSeed = crypto.createHash('sha256').update(`${targetBucket}:${objectKey}`).digest('hex');
    asset = store.registerB2Asset({
      organizationId: org.id,
      b2Bucket: targetBucket,
      b2ObjectKey: objectKey,
      filename,
      mimeType: resolvedMime,
      mediaKind: 'image',
      classification: 'logo',
      isPublic: true,
      sizeBytes: Math.max(1, sizeBytes || 1024),
      sha256Hash: hashSeed,
      altText: `Branding ${field === 'faviconUrl' ? 'favicon' : field === 'logoDarkUrl' ? 'logo_dark' : 'logo_light'}`,
      seoStatus: 'optimized',
    });
  } else if (!asset.isPublic) {
    store.updateB2AssetVisibility(asset.id, true);
  }

  const publicUrl = cfg.allowDirectCdnUrl
    ? `${cfg.publicCdnUrl.replace(/\/$/, '')}/${objectKey}`
    : `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
  store.setB2AssetPublicUrl(asset.id, publicUrl);
  const identity = store.updateSiteIdentity({ [field]: publicUrl }, req.actor?.email || 'admin');
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    identity,
    asset,
    publicUrl,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.put('/api/admin/settings', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const settings = store.updateGeneralSettings(req.body || {}, req.actor?.email || 'admin');
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    settings,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.put('/api/admin/pages/:slug', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const slug = req.params.slug as PublicPageSlug;
  if (!['privacy', 'legal', 'about', 'terms'].includes(slug)) {
    return res.status(400).json({ ok: false, error: 'invalid_page_slug' });
  }
  const updated = store.updatePublicPage(slug, req.body || {}, req.actor?.email || 'admin');
  if (!updated) return res.status(404).json({ ok: false, error: 'page_not_found' });
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    page: updated,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/pages/reset', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const rawSlug = typeof req.body?.slug === 'string' ? req.body.slug : undefined;
  const slug =
    rawSlug && ['privacy', 'legal', 'about', 'terms'].includes(rawSlug)
      ? (rawSlug as PublicPageSlug)
      : undefined;
  const pages = store.resetPublicPages(slug, req.actor?.email || 'admin');
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    pages,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.get('/api/admin/users', requireApiActor('admin'), (_req, res) => {
  return res.json({ ok: true, users: store.getManagedUsers() });
});

// ==============================================================================
// Admin Platform Self-SEO Configuration, Dynamic FAQs & War Room (100% Real)
// ==============================================================================
app.get('/api/admin/platform-seo', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seoConfig = store.getPlatformSeoConfig(appUrl);
  const faqs = store.getPlatformFaqs();
  const actorKey = req.actor?.email || 'local';
  const connectors = getConnectorsStatus(appUrl, actorKey);
  return res.json({
    ok: true,
    appUrl,
    seoConfig,
    robotsValidation: validateRobotsTxt(seoConfig.robotsTxt),
    faqs,
    connectors,
    smtpStatus: getEmailProviderStatus(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.put('/api/admin/platform-seo', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const schema = z.object({
    canonicalUrl: z.string().max(220).optional(),
    metaTitle: z.string().max(120).optional(),
    metaDescription: z.string().max(320).optional(),
    targetKeywords: z.array(z.string().max(80)).max(30).optional(),
    robotsTxt: z.string().max(4000).optional(),
    ga4MeasurementId: z.string().max(24).optional(),
    ga4PropertyId: z.string().max(24).optional(),
    gscVerificationToken: z.string().max(300).optional(),
    gscSiteUrl: z.string().max(220).optional(),
    indexNowKey: z.string().max(64).optional(),
    autopilotMinorEnabled: z.boolean().optional(),
    settingsLocked: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_seo_config', details: parsed.error.flatten() });
  }
  const seoConfig = store.updatePlatformSeoConfig(parsed.data, req.actor?.email || 'admin', appUrl);
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    seoConfig,
    robotsValidation: validateRobotsTxt(seoConfig.robotsTxt),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.get('/api/admin/faqs', requireApiActor('admin'), (_req, res) => {
  return res.json({ ok: true, faqs: store.getPlatformFaqs() });
});

app.post('/api/admin/faqs', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    category: z.enum(['start', 'seo', 'wordpress', 'pricing', 'privacy']),
    questionFr: z.string().min(4).max(240),
    questionEn: z.string().max(240).optional(),
    answerFr: z.string().min(8).max(1200),
    answerEn: z.string().max(1200).optional(),
    published: z.boolean().optional(),
    order: z.number().int().min(0).max(500).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_faq', details: parsed.error.flatten() });
  }
  const faq = store.upsertPlatformFaq(parsed.data, req.actor?.email || 'admin');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    faq,
    faqs: store.getPlatformFaqs(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.put('/api/admin/faqs/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const existing = store.getPlatformFaqs().find((f) => f.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'faq_not_found' });
  const schema = z.object({
    category: z.enum(['start', 'seo', 'wordpress', 'pricing', 'privacy']).optional(),
    questionFr: z.string().min(4).max(240).optional(),
    questionEn: z.string().max(240).optional(),
    answerFr: z.string().min(8).max(1200).optional(),
    answerEn: z.string().max(1200).optional(),
    published: z.boolean().optional(),
    order: z.number().int().min(0).max(500).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_faq' });
  const faq = store.upsertPlatformFaq(
    {
      id: existing.id,
      category: parsed.data.category ?? existing.category,
      questionFr: parsed.data.questionFr ?? existing.questionFr,
      questionEn: parsed.data.questionEn ?? existing.questionEn,
      answerFr: parsed.data.answerFr ?? existing.answerFr,
      answerEn: parsed.data.answerEn ?? existing.answerEn,
      published: parsed.data.published ?? existing.published,
      order: parsed.data.order ?? existing.order,
    },
    req.actor?.email || 'admin'
  );
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    faq,
    faqs: store.getPlatformFaqs(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.delete('/api/admin/faqs/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const ok = store.deletePlatformFaq(req.params.id, req.actor?.email || 'admin');
  if (!ok) return res.status(404).json({ ok: false, error: 'faq_not_found' });
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    faqs: store.getPlatformFaqs(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.get('/api/admin/war-room', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seoConfig = store.getPlatformSeoConfig(appUrl);
  const warRoom = store.getPlatformWarRoomState();
  const faqs = store.getPlatformFaqs();
  const publishedFaqsCount = faqs.filter((f) => f.published).length;
  const actorKey = req.actor?.email || 'local';
  const connectors = getConnectorsStatus(appUrl, actorKey);
  const includeAdmin = req.query.includeAdmin === '1' || req.query.includeAdmin === 'true';
  const days = Math.min(90, Math.max(1, Number(req.query.days) || 30));
  const cutoff = Date.now() - days * 86_400_000;

  const filteredSessions = (warRoom.visitorSessions || []).filter((s) => {
    if (!includeAdmin && s.isAdmin) return false;
    return Date.parse(s.lastSeenAt) >= cutoff;
  });

  const pageMap = new Map<string, { path: string; views: number; durationSec: number; maxScrollPct: number }>();
  const actionMap = new Map<string, { kind: string; label: string; count: number }>();
  const countryMap = new Map<string, number>();
  let totalPageviews = 0;
  let totalDuration = 0;
  let returningVisitors = 0;
  let newVisitors = 0;

  for (const s of filteredSessions) {
    totalPageviews += s.pageviewsCount;
    totalDuration += s.totalDurationSec;
    if (s.isReturning) returningVisitors += 1;
    else newVisitors += 1;
    countryMap.set(s.countryCode, (countryMap.get(s.countryCode) || 0) + 1);
    for (const p of s.pages || []) {
      const prev = pageMap.get(p.path) || { path: p.path, views: 0, durationSec: 0, maxScrollPct: 0 };
      prev.views += p.views;
      prev.durationSec += p.durationSec;
      prev.maxScrollPct = Math.max(prev.maxScrollPct, p.maxScrollPct);
      pageMap.set(p.path, prev);
    }
    for (const a of s.actions || []) {
      const k = `${a.kind}:${a.label}`;
      const prev = actionMap.get(k) || { kind: a.kind, label: a.label, count: 0 };
      prev.count += 1;
      actionMap.set(k, prev);
    }
  }

  const decisions = computePlatformWarRoomDecisions({
    seoConfig,
    warRoom,
    publishedFaqsCount,
    gscConnected: connectors.gsc.connected,
    ga4Connected: connectors.ga4.connected,
  });

  return res.json({
    ok: true,
    appUrl,
    seoConfig,
    warRoom: {
      ...warRoom,
      visitorSessions: filteredSessions,
    },
    faqsCount: publishedFaqsCount,
    connectors,
    decisions,
    telemetrySummary: {
      days,
      includeAdmin,
      impressions: totalPageviews,
      uniqueVisitors: filteredSessions.length,
      newVisitors,
      returningVisitors,
      avgDurationSec: filteredSessions.length ? Math.round(totalDuration / filteredSessions.length) : 0,
      topPages: Array.from(pageMap.values()).sort((a, b) => b.views - a.views).slice(0, 15),
      topActions: Array.from(actionMap.values()).sort((a, b) => b.count - a.count).slice(0, 15),
      topCountries: Array.from(countryMap.entries())
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    },
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post('/api/admin/war-room/audit', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seoConfig = store.getPlatformSeoConfig(appUrl);
  const publishedFaqsCount = store.getPlatformFaqs().filter((f) => f.published).length;
  const target = seoConfig.canonicalUrl || appUrl;
  const report = await runPlatformLiveAudit(target, seoConfig, publishedFaqsCount, store.getSiteIdentity(), PORT);
  store.updatePlatformWarRoomState({ lastAudit: report });
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    report,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/war-room/pagespeed', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seoConfig = store.getPlatformSeoConfig(appUrl);
  const strategy = req.body?.strategy === 'desktop' ? 'desktop' : 'mobile';
  const target = (typeof req.body?.url === 'string' && req.body.url.trim()) || seoConfig.canonicalUrl || appUrl;
  const result = await runOfficialPageSpeedAudit(target, strategy);
  store.updatePlatformWarRoomState(
    strategy === 'desktop' ? { lastPageSpeedDesktop: result } : { lastPageSpeedMobile: result }
  );
  await store.persistNow();
  return res.json({ ok: true, result });
});

app.post('/api/admin/war-room/images', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const appUrl = getEffectiveAppUrl(req);
    const seoConfig = store.getPlatformSeoConfig(appUrl);
    const target = (typeof req.body?.url === 'string' && req.body.url.trim()) || seoConfig.canonicalUrl || appUrl;
    const report = await runDeepImageAudit('platform_genuis_seo', target);
    store.updatePlatformWarRoomState({ lastImageAudit: report });
    await store.persistNow();
    return res.json({ ok: true, report });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'image_audit_failed' });
  }
});

app.post('/api/admin/war-room/indexnow', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seoConfig = store.getPlatformSeoConfig(appUrl);
  const targetOrigin = (seoConfig.canonicalUrl || appUrl).replace(/\/$/, '');
  const now = new Date().toISOString();
  if (!seoConfig.indexNowKey) {
    return res.status(400).json({
      ok: false,
      error: 'indexnow_key_missing',
      message: 'Configurez d’abord votre clé IndexNow dans Configuration → SEO Global.',
    });
  }
  const urlList = [
    `${targetOrigin}/`,
    `${targetOrigin}/wordpress`,
    `${targetOrigin}/extension`,
    ...store.getPublicPages().filter((p) => p.published !== false).map((p) => `${targetOrigin}/?page=${p.slug}`),
  ];
  try {
    const host = new URL(targetOrigin).hostname;
    const pingRes = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host,
        key: seoConfig.indexNowKey,
        keyLocation: `${targetOrigin}/${seoConfig.indexNowKey}.txt`,
        urlList,
      }),
    });
    const statusText = `HTTP ${pingRes.status} (${pingRes.ok ? 'Accepté' : 'Refusé'}) · ${urlList.length} URL`;
    store.updatePlatformWarRoomState({ lastIndexNowPingAt: now, lastIndexNowStatus: statusText });
    await store.persistNow();
    return res.json({ ok: pingRes.ok, status: pingRes.status, statusText, urlList });
  } catch (err) {
    const statusText = err instanceof Error ? err.message : 'Erreur réseau IndexNow';
    store.updatePlatformWarRoomState({ lastIndexNowPingAt: now, lastIndexNowStatus: statusText });
    return res.status(502).json({ ok: false, error: statusText });
  }
});

app.post('/api/admin/war-room/ga4-import', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const mode = req.body?.mode === 'oauth' ? 'oauth' : 'manual';
  const appUrl = getEffectiveAppUrl(req);
  const seoConfig = store.getPlatformSeoConfig(appUrl);
  if (mode === 'oauth') {
    const propertyId = String(req.body?.propertyId || seoConfig.ga4PropertyId || '').trim();
    if (!propertyId) {
      return res.status(400).json({ ok: false, error: 'Saisissez d’abord votre ID de propriété GA4 numérique dans Configuration.' });
    }
    const r = await fetchGa4Report(propertyId, req.actor?.email || 'local');
    if (!r.ok) return res.status(r.status || 400).json(r);
    const snap = store.addPlatformGa4Snapshot({
      periodDays: 30,
      sessions: r.metrics.sessions,
      users: r.metrics.activeUsers,
      pageviews: r.metrics.screenPageViews,
      conversions: r.metrics.conversions,
      bounceRatePct: 0,
      source: 'ga4_oauth_official',
    });
    await store.persistNow();
    return res.json({ ok: true, snapshot: snap });
  }

  const schema = z.object({
    periodDays: z.number().int().min(1).max(365).default(7),
    sessions: z.number().int().min(0),
    users: z.number().int().min(0).default(0),
    pageviews: z.number().int().min(0).default(0),
    conversions: z.number().int().min(0).default(0),
    bounceRatePct: z.number().min(0).max(100).default(0),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_ga4_snapshot' });
  const snap = store.addPlatformGa4Snapshot({ ...parsed.data, source: 'manual_import' });
  await store.persistNow();
  return res.json({ ok: true, snapshot: snap });
});

app.post('/api/admin/war-room/gsc-sync', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const appUrl = getEffectiveAppUrl(req);
  const seoConfig = store.getPlatformSeoConfig(appUrl);
  const target = String(req.body?.siteUrl || seoConfig.gscSiteUrl || seoConfig.canonicalUrl || appUrl).trim();
  const report = await fetchSearchConsoleReport(target, req.actor?.email || 'local');
  if (!report.ok) return res.status(report.status || 400).json(report);
  const now = new Date().toISOString();
  const items = report.queries.map((q) => ({
    id: `gsc_${crypto.createHash('sha1').update(q.query.toLowerCase()).digest('hex').slice(0, 10)}`,
    keyword: q.query,
    countryCode: 'FR',
    channel: 'google' as const,
    source: 'gsc_official' as const,
    clicks: q.clicks,
    impressions: q.impressions,
    ctrPct: q.ctrPct,
    position: q.position,
    status: 'new' as const,
    createdAt: now,
  }));
  const keywords = store.upsertPlatformKeywords(items);
  await store.persistNow();
  return res.json({ ok: true, importedCount: items.length, keywords, period: report.period });
});

app.post('/api/admin/war-room/keywords/discover', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    seed: z.string().min(2).max(80),
    countryCode: z.string().min(2).max(2).default('FR'),
    channel: z.enum(['google', 'youtube', 'local', 'ai_search']).default('google'),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_seed' });
  const discovered = await discoverRealGoogleSuggestKeywords(parsed.data.seed, parsed.data.countryCode, parsed.data.channel);
  const keywords = discovered.length > 0 ? store.upsertPlatformKeywords(discovered) : store.getPlatformWarRoomState().keywords;
  if (discovered.length > 0) await store.persistNow();
  return res.json({ ok: true, discoveredCount: discovered.length, keywords });
});

app.post('/api/admin/war-room/keywords/import-csv', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const csv = typeof req.body?.csv === 'string' ? req.body.csv.slice(0, 200_000) : '';
  const countryCode = typeof req.body?.countryCode === 'string' ? req.body.countryCode.slice(0, 2).toUpperCase() : 'FR';
  if (!csv.trim()) return res.status(400).json({ ok: false, error: 'empty_csv' });
  const lines = csv.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
  const now = new Date().toISOString();
  const parsedItems = [];
  for (let i = 0; i < Math.min(lines.length, 150); i++) {
    const line = lines[i];
    if (i === 0 && /^(query|keyword|mot[- ]cl|top queries)/i.test(line)) continue;
    const cols = line.split(/[;\t,]/).map((c: string) => c.replace(/^"|"$/g, '').trim());
    const kw = cols[0];
    if (!kw || kw.length < 2) continue;
    const clicks = cols[1] && /^\d+$/.test(cols[1]) ? Number(cols[1]) : null;
    const impressions = cols[2] && /^\d+$/.test(cols[2]) ? Number(cols[2]) : null;
    const position = cols[4] && /^\d+(\.\d+)?$/.test(cols[4]) ? Number(cols[4]) : null;
    parsedItems.push({
      id: `csv_${crypto.createHash('sha1').update(kw.toLowerCase()).digest('hex').slice(0, 10)}`,
      keyword: kw.slice(0, 140),
      countryCode,
      channel: 'google' as const,
      source: 'csv_import' as const,
      clicks,
      impressions,
      ctrPct: clicks !== null && impressions && impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : null,
      position,
      status: 'new' as const,
      createdAt: now,
    });
  }
  const keywords = store.upsertPlatformKeywords(parsedItems);
  await store.persistNow();
  return res.json({ ok: true, importedCount: parsedItems.length, keywords });
});

app.post('/api/admin/war-room/keywords/:id/to-faq', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const wr = store.getPlatformWarRoomState();
  const kw = wr.keywords.find((k) => k.id === req.params.id);
  if (!kw) return res.status(404).json({ ok: false, error: 'keyword_not_found' });
  const answerFr =
    typeof req.body?.answerFr === 'string' && req.body.answerFr.trim().length >= 8
      ? req.body.answerFr.trim()
      : `Genuis SEO accompagne votre site sur « ${kw.keyword} » avec des vérifications conformes aux recommandations officielles Google Search Central.`;
  const questionFr =
    typeof req.body?.questionFr === 'string' && req.body.questionFr.trim().length >= 4
      ? req.body.questionFr.trim()
      : kw.keyword.endsWith('?')
        ? kw.keyword
        : `${kw.keyword.charAt(0).toUpperCase()}${kw.keyword.slice(1)} : comment Genuis SEO aide-t-il ?`;
  const faq = store.upsertPlatformFaq(
    {
      category: 'seo',
      questionFr,
      answerFr,
      published: req.body?.published !== false,
      source: 'war_room_keyword',
      keywordRef: kw.keyword,
    },
    req.actor?.email || 'admin'
  );
  store.updatePlatformKeywordStatus(kw.id, 'faq_created', faq.id);
  await store.persistNow();
  return res.json({ ok: true, faq, keywords: store.getPlatformWarRoomState().keywords });
});

app.patch('/api/admin/war-room/keywords/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const status = req.body?.status;
  if (!['new', 'faq_created', 'meta_applied', 'archived'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'invalid_status' });
  }
  const updated = store.updatePlatformKeywordStatus(req.params.id, status);
  if (!updated) return res.status(404).json({ ok: false, error: 'keyword_not_found' });
  await store.persistNow();
  return res.json({ ok: true, keyword: updated });
});

app.post('/api/admin/war-room/competitors', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    url: z.string().min(4).max(300),
    name: z.string().max(80).optional(),
    countryCode: z.string().min(2).max(2).default('FR'),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_url' });
  try {
    const seo = store.getPlatformSeoConfig(getEffectiveAppUrl(req));
    const ownText = `${seo.metaTitle} ${seo.metaDescription} ${seo.targetKeywords.join(' ')}`;
    const comp = await analyzePlatformCompetitor(parsed.data.url, parsed.data.name || '', parsed.data.countryCode, ownText);
    const competitors = store.upsertPlatformCompetitor(comp);
    await store.persistNow();
    return res.json({ ok: true, competitor: comp, competitors });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'competitor_check_failed' });
  }
});

app.delete('/api/admin/war-room/competitors/:id', requireApiActor('admin'), async (_req, res) => {
  const ok = store.deletePlatformCompetitor(_req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'not_found' });
  await store.persistNow();
  return res.json({ ok: true, competitors: store.getPlatformWarRoomState().competitors });
});

app.post('/api/admin/war-room/visitors/:id/analyze', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const wr = store.getPlatformWarRoomState();
  const s = (wr.visitorSessions || []).find((v) => v.id === req.params.id);
  if (!s) return res.status(404).json({ ok: false, error: 'visitor_not_found' });
  try {
    const result = await runSeoAssistantChat({
      question: `Analyse ce comportement visiteur réel (données minimisées) sur Genuis SEO : ${s.pageviewsCount} pages vues, ${s.totalDurationSec}s total, scroll max ${s.maxScrollPct}%, appareil ${s.deviceType}, pays ${s.countryCode}, pages visitées : ${s.pages.map((p) => `${p.path} (${p.views}v, ${p.durationSec}s)`).join(', ')}. Donne en 3 lignes l'intention probable et 1 action concrète d'amélioration UX/SEO.`,
      siteContext: {
        siteName: store.getSiteIdentity().siteName,
        domain: store.getPlatformSeoConfig(getEffectiveAppUrl(req)).canonicalUrl || 'genuis-seo',
        seoScore: wr.lastAudit?.seoScore ?? 0,
        criticalIssues: [],
        topKeywords: store.getPlatformSeoConfig().targetKeywords,
        countryCode: s.countryCode,
      },
      lang: 'fr',
    });
    store.updateVisitorAiSummary(s.id, result.answer);
    return res.json({ ok: true, summary: result.answer, model: result.model });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Analyse IA indisponible (GEMINI_API_KEY manquante).',
    });
  }
});

// ==============================================================================
// Unified User, Agency & Admin Self-Profile Endpoints (Persisted & Synced)
// ==============================================================================
app.get('/api/profile/me', requireApiActor(), (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const rec = store.ensureManagedUserForProfile(actor.email, actor.email.split('@')[0], actor.role);
  const testMap: Record<string, TestAccountType | undefined> = {
    usr_test_user: 'user',
    usr_test_agency: 'agency',
  };
  const testType = actor.testAccountType || testMap[rec.id];
  const hasEnvTestPwd = Boolean(testType && String(process.env[TEST_ACCOUNTS[testType].envVar] || '').trim());
  const hasPasswordAuth = Boolean(store.getUserPasswordHash(rec.id) || hasEnvTestPwd);
  const isTestAccount = Boolean(
    testType || /\.(test|local|localhost|internal)$/i.test(rec.email.trim().toLowerCase().split('@')[1] || '')
  );
  const defaultOtpEmail =
    isTestAccount && (actor.role === 'admin' || actor.role === 'owner')
      ? store.getSecurityPolicy().serversOtpEmailOverride
      : undefined;
  return res.json({
    ok: true,
    profile: {
      id: rec.id,
      fullName: rec.fullName,
      email: rec.email,
      role: rec.role,
      avatarUrl: rec.avatarUrl,
      jobTitle: rec.jobTitle,
      bio: rec.bio,
      company: rec.company,
      phone: rec.phone,
      whatsapp: rec.whatsapp,
      countryCode: rec.countryCode,
      city: rec.city,
      address: rec.address,
      timezone: rec.timezone,
      preferredLanguage: rec.preferredLanguage,
      preferredCurrency: rec.preferredCurrency,
      businessActivity: rec.businessActivity,
      firstSiteUrl: rec.firstSiteUrl,
      agencyName: rec.agencyName,
      agencyWebsite: rec.agencyWebsite,
      twoFactorEnabled: rec.twoFactorEnabled,
      emailVerified: rec.emailVerified,
      planCode: rec.planCode,
      hasPasswordAuth,
      isTestAccount,
      defaultOtpEmail,
      notifications: rec.notifications || {
        emailAlerts: true,
        sslAlerts: true,
        leadAlerts: true,
        weeklyDigest: false,
      },
      updatedAt: rec.updatedAt,
    },
  });
});

app.put('/api/profile/me', requireApiActor(), async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const rec = store.ensureManagedUserForProfile(actor.email, actor.email.split('@')[0], actor.role);
  const schema = z.object({
    fullName: z.string().min(2).max(120).optional(),
    jobTitle: z.string().max(100).optional(),
    bio: z.string().max(600).optional(),
    company: z.string().max(120).optional(),
    phone: z.string().max(60).optional(),
    whatsapp: z.string().max(60).optional(),
    countryCode: z.string().max(4).optional(),
    city: z.string().max(100).optional(),
    address: z.string().max(220).optional(),
    timezone: z.string().max(80).optional(),
    preferredLanguage: z.string().max(10).optional(),
    preferredCurrency: z.string().max(5).optional(),
    avatarUrl: z.string().max(500).optional(),
    twoFactorEnabled: z.boolean().optional(),
    notifications: z
      .object({
        emailAlerts: z.boolean(),
        sslAlerts: z.boolean(),
        leadAlerts: z.boolean(),
        weeklyDigest: z.boolean(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_profile', details: parsed.error.flatten() });
  if (parsed.data.avatarUrl && (/^data:/i.test(parsed.data.avatarUrl) || /;base64,/i.test(parsed.data.avatarUrl))) {
    return res.status(400).json({ ok: false, error: 'base64_avatar_forbidden' });
  }
  const updated = store.updateManagedUser(rec.id, parsed.data, actor.email);
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    profile: updated,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/profile/me/password/request-otp', requireApiActor(), otpLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const schema = z.object({
    destinationEmail: z.string().max(254).optional(),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_payload', message: 'Requête OTP invalide.' });
  }
  const out = await requestProfilePasswordChangeOtp({
    actor: { userId: actor.userId, email: actor.email, role: actor.role, source: actor.source },
    destinationEmail: parsed.data.destinationEmail,
    lang: parsed.data.lang || 'fr',
    ip: req.ip || 'unknown',
    userAgent: req.get('user-agent') || 'unknown',
  });
  if (!out.ok) {
    return res.status(out.status).json({
      ok: false,
      error: out.error,
      message: out.message,
    });
  }
  return res.json(out);
});

app.post('/api/profile/me/password/resend-otp', requireApiActor(), otpLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const schema = z.object({
    challengeId: z.string().min(8).max(120),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_challenge_id', message: 'Session OTP invalide.' });
  }
  const out = await resendOtpChallenge({
    challengeId: parsed.data.challengeId,
    lang: parsed.data.lang || 'fr',
    expectedPurpose: 'profile_password_change',
    boundActorUserId: actor.userId,
  });
  if (!out.ok) {
    return res.status(out.status).json({
      ok: false,
      error: out.error,
      message: out.message,
      retryAfterSec: out.retryAfterSec,
    });
  }
  return res.json(out);
});

app.post('/api/profile/me/password', requireApiActor(), otpLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  if (actor.source === 'geniis_sso') {
    return res.status(403).json({
      ok: false,
      error: 'sso_password_change_forbidden',
      message: 'La modification du mot de passe est désactivée pour les sessions SSO embarquées.',
    });
  }
  const schema = z.object({
    currentPassword: z.string().min(1).max(128).optional(),
    newPassword: z.string().min(8).max(128),
    otpChallengeId: z.string().min(8).max(120),
    otpCode: z.string().min(4).max(12),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'otp_required_for_password_change',
      message: 'Vérification OTP et nouveau mot de passe (min. 8 caractères) requis.',
    });
  }
  const lang = parsed.data.lang === 'en' ? 'en' : 'fr';
  const policy = store.getSecurityPolicy();
  const strength = validatePasswordStrength(parsed.data.newPassword, actor.email, {
    minLength: policy.minPasswordLength,
    minClasses: policy.minPasswordClasses,
    blockCommonWeak: policy.blockCommonWeakPasswords,
    blockEmailSubstring: policy.blockEmailInPassword,
  });
  if (!strength.valid) {
    return res.status(400).json({
      ok: false,
      error: 'weak_password',
      message:
        (lang === 'en' ? strength.reasonEn : strength.reasonFr) ||
        (lang === 'en'
          ? 'Password does not meet security policy requirements.'
          : 'Mot de passe insuffisant selon la politique de sécurité.'),
    });
  }
  const rec = store.ensureManagedUserForProfile(actor.email, actor.email.split('@')[0], actor.role);
  const existingHash = store.getUserPasswordHash(rec.id);
  const testMap: Record<string, TestAccountType | undefined> = {
    usr_test_user: 'user',
    usr_test_agency: 'agency',
  };
  const testType = actor.testAccountType || testMap[rec.id];
  if (existingHash) {
    const matchesCurrent = parsed.data.currentPassword
      ? await verifyPasswordAgainstHashAsync(parsed.data.currentPassword, existingHash)
      : false;
    if (!matchesCurrent) {
      return res.status(401).json({
        ok: false,
        error: 'current_password_incorrect',
        message: lang === 'en' ? 'Current password is incorrect.' : 'Mot de passe actuel incorrect.',
      });
    }
  } else if (testType && String(process.env[TEST_ACCOUNTS[testType].envVar] || '').trim()) {
    const checkEnv = await verifyTestAccountPasswordAsync(testType, parsed.data.currentPassword);
    if (!checkEnv.ok) {
      return res.status(401).json({
        ok: false,
        error: 'current_password_incorrect',
        message: lang === 'en' ? 'Current password is incorrect.' : 'Mot de passe actuel incorrect.',
      });
    }
  }

  const otpVerdict = await verifyProfilePasswordOtpChallenge({
    challengeId: parsed.data.otpChallengeId,
    code: parsed.data.otpCode,
    actor: { userId: actor.userId, email: actor.email },
    lang,
  });
  if (!otpVerdict.ok) {
    return res.status(otpVerdict.status).json({
      ok: false,
      error: otpVerdict.error,
      message: otpVerdict.message,
      remainingAttempts: otpVerdict.remainingAttempts,
    });
  }

  const consumed = await consumeProfilePasswordOtpChallenge(otpVerdict.challenge);
  if (!consumed) {
    return res.status(409).json({
      ok: false,
      error: 'otp_already_used',
      message: lang === 'en' ? 'This verification code has already been used.' : 'Ce code OTP a déjà été utilisé.',
    });
  }

  const nextHash = await hashPasswordWithSaltAsync(parsed.data.newPassword);
  store.setUserPasswordHash(rec.id, nextHash);
  store.updateManagedUser(
    rec.id,
    {
      updatedAt: new Date().toISOString(),
    },
    actor.email
  );
  const supabase = store.getSupabaseClient();
  if (supabase && /^[0-9a-f-]{36}$/i.test(actor.userId)) {
    try {
      await supabase.auth.admin.updateUserById(actor.userId, { password: parsed.data.newPassword });
    } catch {
      // Keep sovereign scrypt credential updated even if upstream auth update fails transiently
    }
  }
  const currentBearer = String(req.header('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const newSessionToken =
    actor.source === 'test_account' && actor.testAccountType
      ? createTestAccountToken(actor.testAccountType).token
      : createSignedUserSessionToken(actor);
  if (currentBearer.length > 20) {
    revokeSessionToken(currentBearer);
  }
  store.logAdminAction(
    'auth.password_changed',
    'user',
    `Mot de passe modifié avec authentification OTP pour ${actor.email}`,
    actor.email
  );
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    token: newSessionToken,
    hasPasswordAuth: true,
    testAccounts: getTestAccountsAvailability(),
    message:
      lang === 'en'
        ? 'Password updated successfully after OTP verification.'
        : 'Mot de passe mis à jour avec succès après vérification OTP.',
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/profile/me/apply-to-toolkits', requireApiActor(), async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const rec = store.ensureManagedUserForProfile(actor.email, actor.email.split('@')[0], actor.role);
  const updatedCount = store.applyProfileToUserToolkits(actor.email, rec);
  await store.persistNow();
  return res.json({ ok: true, updatedCount });
});

const userPermissionsSchema = z
  .object({
    analytics: z.boolean().optional(),
    searchControl: z.boolean().optional(),
    audits: z.boolean().optional(),
    mediaStudio: z.boolean().optional(),
    wordpress: z.boolean().optional(),
    competitors: z.boolean().optional(),
    exports: z.boolean().optional(),
    billing: z.boolean().optional(),
    apiAccess: z.boolean().optional(),
    adminAccess: z.boolean().optional(),
  })
  .optional();

function hasBase64Avatar(url: unknown): boolean {
  return typeof url === 'string' && (/^data:/i.test(url.trim()) || url.includes(';base64,'));
}

app.post('/api/admin/users', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  if (hasBase64Avatar(req.body?.avatarUrl)) {
    return res.status(400).json({
      ok: false,
      error: 'base64_avatar_forbidden',
      message: 'Les avatars base64 sont interdits. Utilisez une URL ou un média Backblaze B2.',
    });
  }
  const schema = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email().max(160),
    role: z.enum(['owner', 'admin', 'agency', 'editor', 'analyst', 'viewer']).default('editor'),
    status: z.enum(['active', 'invited', 'suspended']).default('active'),
    planCode: z.enum(['free', 'starter', 'professional', 'agency']).default('starter'),
    avatarUrl: z.string().max(500).optional(),
    jobTitle: z.string().max(100).optional(),
    bio: z.string().max(600).optional(),
    company: z.string().max(120).optional(),
    phone: z.string().max(60).optional(),
    whatsapp: z.string().max(60).optional(),
    continent: z.string().max(40).optional(),
    countryCode: z.string().max(4).optional(),
    city: z.string().max(100).optional(),
    address: z.string().max(220).optional(),
    timezone: z.string().max(80).optional(),
    preferredLanguage: z.string().max(10).optional(),
    preferredCurrency: z.string().max(5).optional(),
    creditsBalance: z.number().min(0).max(10000000).optional(),
    maxSitesQuota: z.number().min(0).max(10000).optional(),
    monthlyAuditQuota: z.number().min(0).max(100000).optional(),
    storageQuotaMb: z.number().min(0).max(1000000).optional(),
    billingCycle: z.enum(['monthly', 'annual', 'custom']).optional(),
    paymentMethod: z.string().max(60).optional(),
    twoFactorEnabled: z.boolean().optional(),
    forcePasswordReset: z.boolean().optional(),
    emailVerified: z.boolean().optional(),
    accountLocked: z.boolean().optional(),
    assignedSiteIds: z.array(z.string().max(80)).max(100).optional(),
    permissions: userPermissionsSchema,
    tags: z.array(z.string().max(32)).max(12).optional(),
    notes: z.string().max(1200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_user_payload', details: parsed.error.flatten() });
  }
  const user = store.createManagedUser(parsed.data, req.actor?.email || 'admin');
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.status(201).json({
    ok: true,
    user,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/users/bulk', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    ids: z.array(z.string().min(1).max(80)).min(1).max(200),
    status: z.enum(['active', 'invited', 'suspended']).optional(),
    planCode: z.enum(['free', 'starter', 'professional', 'agency']).optional(),
    role: z.enum(['owner', 'admin', 'agency', 'editor', 'analyst', 'viewer']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_bulk_payload' });
  }
  const demotesOrSuspends =
    (parsed.data.role && parsed.data.role !== 'admin' && parsed.data.role !== 'owner') ||
    (parsed.data.status && parsed.data.status !== 'active');
  if (demotesOrSuspends) {
    const affectedActiveAdmins = store
      .getManagedUsers()
      .filter(
        (u) =>
          parsed.data.ids.includes(u.id) &&
          u.status === 'active' &&
          (u.role === 'admin' || u.role === 'owner')
      ).length;
    if (affectedActiveAdmins > 0 && store.countActiveAdmins() - affectedActiveAdmins < 1) {
      return res.status(400).json({
        ok: false,
        error: 'last_admin_protected',
        message: 'Impossible de retirer ou suspendre le dernier administrateur actif.',
      });
    }
  }
  const users = store.bulkUpdateManagedUsers(
    parsed.data.ids,
    { status: parsed.data.status, planCode: parsed.data.planCode, role: parsed.data.role },
    req.actor?.email || 'admin'
  );
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    updatedCount: users.length,
    users,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/users/:id/duplicate', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const copy = store.duplicateManagedUser(req.params.id, req.actor?.email || 'admin');
  if (!copy) return res.status(404).json({ ok: false, error: 'user_not_found' });
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.status(201).json({
    ok: true,
    user: copy,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.patch('/api/admin/users/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  if (hasBase64Avatar(body.avatarUrl)) {
    return res.status(400).json({
      ok: false,
      error: 'base64_avatar_forbidden',
      message: 'Les avatars base64 sont interdits. Utilisez une URL ou un média Backblaze B2.',
    });
  }
  const allowedRoles: ManagedUserRole[] = ['owner', 'admin', 'agency', 'editor', 'analyst', 'viewer'];
  const allowedStatuses: ManagedUserStatus[] = ['active', 'invited', 'suspended'];
  const allowedPlans: PlanCode[] = ['free', 'starter', 'professional', 'agency'];
  const allowedCycles = ['monthly', 'annual', 'custom'];
  const patch: Record<string, unknown> = {};
  if (typeof body.fullName === 'string') patch.fullName = body.fullName;
  if (typeof body.email === 'string') patch.email = body.email;
  if (allowedRoles.includes(body.role)) patch.role = body.role;
  if (allowedStatuses.includes(body.status)) patch.status = body.status;
  if (allowedPlans.includes(body.planCode)) patch.planCode = body.planCode;
  if (typeof body.avatarUrl === 'string') patch.avatarUrl = body.avatarUrl;
  if (typeof body.jobTitle === 'string') patch.jobTitle = body.jobTitle;
  if (typeof body.bio === 'string') patch.bio = body.bio;
  if (typeof body.company === 'string') patch.company = body.company;
  if (typeof body.phone === 'string') patch.phone = body.phone;
  if (typeof body.whatsapp === 'string') patch.whatsapp = body.whatsapp;
  if (typeof body.continent === 'string') patch.continent = body.continent;
  if (typeof body.countryCode === 'string') patch.countryCode = body.countryCode;
  if (typeof body.city === 'string') patch.city = body.city;
  if (typeof body.address === 'string') patch.address = body.address;
  if (typeof body.timezone === 'string') patch.timezone = body.timezone;
  if (typeof body.preferredLanguage === 'string') patch.preferredLanguage = body.preferredLanguage;
  if (typeof body.preferredCurrency === 'string') patch.preferredCurrency = body.preferredCurrency;
  if (typeof body.creditsBalance === 'number') patch.creditsBalance = body.creditsBalance;
  if (typeof body.maxSitesQuota === 'number') patch.maxSitesQuota = body.maxSitesQuota;
  if (typeof body.monthlyAuditQuota === 'number') patch.monthlyAuditQuota = body.monthlyAuditQuota;
  if (typeof body.storageQuotaMb === 'number') patch.storageQuotaMb = body.storageQuotaMb;
  if (allowedCycles.includes(body.billingCycle)) patch.billingCycle = body.billingCycle;
  if (typeof body.paymentMethod === 'string') patch.paymentMethod = body.paymentMethod;
  if (typeof body.twoFactorEnabled === 'boolean') patch.twoFactorEnabled = body.twoFactorEnabled;
  if (typeof body.forcePasswordReset === 'boolean') patch.forcePasswordReset = body.forcePasswordReset;
  if (typeof body.emailVerified === 'boolean') patch.emailVerified = body.emailVerified;
  if (typeof body.accountLocked === 'boolean') patch.accountLocked = body.accountLocked;
  if (Array.isArray(body.assignedSiteIds)) patch.assignedSiteIds = body.assignedSiteIds;
  if (body.permissions && typeof body.permissions === 'object') patch.permissions = body.permissions;
  if (Array.isArray(body.tags)) patch.tags = body.tags;
  if (typeof body.lastIpCountry === 'string') patch.lastIpCountry = body.lastIpCountry;
  if (typeof body.notes === 'string') patch.notes = body.notes;
  if (typeof body.sitesCount === 'number') patch.sitesCount = body.sitesCount;
  const targetUser = store.getManagedUsers().find((u) => u.id === req.params.id);
  if (!targetUser) return res.status(404).json({ ok: false, error: 'user_not_found' });
  const isTargetAdmin = (targetUser.role === 'admin' || targetUser.role === 'owner') && targetUser.status === 'active';
  const nextIsAdmin =
    ((patch.role as ManagedUserRole | undefined) ?? targetUser.role) === 'admin' ||
    ((patch.role as ManagedUserRole | undefined) ?? targetUser.role) === 'owner';
  const nextIsActive = ((patch.status as ManagedUserStatus | undefined) ?? targetUser.status) === 'active';
  if (isTargetAdmin && (!nextIsAdmin || !nextIsActive) && store.countActiveAdmins() <= 1) {
    return res.status(400).json({
      ok: false,
      error: 'last_admin_protected',
      message: 'Impossible de rétrograder ou suspendre le dernier administrateur actif.',
    });
  }
  const updated = store.updateManagedUser(req.params.id, patch, req.actor?.email || 'admin');
  if (!updated) return res.status(404).json({ ok: false, error: 'user_not_found' });
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    user: updated,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.delete('/api/admin/users/:id', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const targetUser = store.getManagedUsers().find((u) => u.id === req.params.id);
  if (!targetUser) return res.status(404).json({ ok: false, error: 'user_not_found' });
  if ((targetUser.role === 'admin' || targetUser.role === 'owner') && targetUser.status === 'active' && store.countActiveAdmins() <= 1) {
    return res.status(400).json({
      ok: false,
      error: 'last_admin_protected',
      message: 'Impossible de supprimer le dernier administrateur actif.',
    });
  }
  const removed = store.deleteManagedUser(req.params.id, req.actor?.email || 'admin');
  if (!removed) return res.status(404).json({ ok: false, error: 'user_not_found' });
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/account-links/disassociate', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.disassociateSiteExternalLinks(siteId, req.actor?.email);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  store.invalidateCache('bootstrap');
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    site,
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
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
  res.setHeader('Cache-Control', 'no-store');
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const supabaseAnonKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    '';
  const configured = Boolean(supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('YOUR_PROJECT'));
  const emailStatus = getEmailProviderStatus();
  const secPolicy = store.getSecurityPolicy();
  return res.json({
    ok: true,
    configured,
    supabaseUrl: configured ? supabaseUrl : '',
    supabaseAnonKey: configured ? supabaseAnonKey : '',
    emailDeliveryConfigured: emailStatus.configured,
    emailProvider: emailStatus.provider,
    otpPolicy: {
      otpLength: secPolicy.otpLength,
      otpTtlMinutes: secPolicy.otpTtlMinutes,
      otpMaxAttempts: secPolicy.otpMaxAttempts,
      minPasswordLength: secPolicy.minPasswordLength,
      minPasswordClasses: secPolicy.minPasswordClasses,
    },
    oauthProviders: {
      google: configured,
      twitter: configured,
      facebook: configured,
    },
    testAccounts: getTestAccountsAvailability(),
  });
});

app.post('/api/auth/email-check', authLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim();
  if (!email) {
    return res.status(400).json({ ok: false, valid: false, error: 'missing_email' });
  }
  const verdict = await validateEmailSecurity(email, {
    checkMx: true,
    allowRoleAddress: false,
    extraBlockedDomains: store.getBlockedEmailDomains(),
  });
  return res.json({
    ok: true,
    valid: verdict.valid,
    code: verdict.code,
    messageFr: verdict.messageFr,
    messageEn: verdict.messageEn,
    suggestedEmail: verdict.suggestedEmail,
    domain: verdict.domain,
    mxValid: verdict.mxHosts.length > 0,
    riskScore: verdict.riskScore,
  });
});

app.post('/api/auth/signup/request-otp', otpLimiter, async (req, res) => {
  const schema = z.object({
    email: z.string().email().max(254),
    password: z.string().min(8).max(128),
    fullName: z.string().min(2).max(120),
    countryCode: z.string().max(4).optional(),
    requestedRole: z.enum(['user', 'agency']).optional().default('user'),
    businessActivity: z.string().max(80).optional(),
    firstSiteUrl: z.string().max(200).optional(),
    agencyName: z.string().max(120).optional(),
    agencyClientRange: z.string().max(40).optional(),
    agencyWebsite: z.string().max(200).optional(),
    preferredCurrency: z.string().max(6).optional(),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_signup_payload' });
  }
  const out = await requestSignupOtp({
    email: parsed.data.email,
    password: parsed.data.password,
    fullName: parsed.data.fullName,
    countryCode: parsed.data.countryCode,
    requestedRole: parsed.data.requestedRole,
    businessActivity: parsed.data.businessActivity,
    firstSiteUrl: parsed.data.firstSiteUrl,
    agencyName: parsed.data.agencyName,
    agencyClientRange: parsed.data.agencyClientRange,
    agencyWebsite: parsed.data.agencyWebsite,
    preferredCurrency: parsed.data.preferredCurrency,
    lang: parsed.data.lang || 'fr',
    ip: req.ip || 'unknown',
    userAgent: req.header('user-agent') || 'unknown',
  });
  if (!out.ok) {
    return res.status(out.status).json({
      ok: false,
      error: out.error,
      message: out.message,
      suggestedEmail: out.suggestedEmail,
    });
  }
  return res.json(out);
});

app.post('/api/auth/signup/verify-otp', otpLimiter, async (req, res) => {
  const schema = z.object({
    challengeId: z.string().min(8).max(120),
    code: z.string().min(4).max(12),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_otp_payload' });
  }
  const out = await verifySignupOtp({
    challengeId: parsed.data.challengeId,
    code: parsed.data.code,
    lang: parsed.data.lang || 'fr',
  });
  if (!out.ok) {
    return res.status(out.status).json({
      ok: false,
      error: out.error,
      message: out.message,
      remainingAttempts: out.remainingAttempts,
    });
  }
  store.flushSupabaseNow();
  if (out.token) {
    setUserSessionCookie(req, res, out.token);
  }
  return res.json(out);
});

app.post('/api/auth/otp/resend', otpLimiter, async (req, res) => {
  const schema = z.object({
    challengeId: z.string().min(8).max(120),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_challenge_id' });
  }
  const out = await resendOtpChallenge({
    challengeId: parsed.data.challengeId,
    lang: parsed.data.lang || 'fr',
    allowedPurposes: ['signup', 'password_reset', 'login_2fa'],
  });
  if (!out.ok) {
    return res.status(out.status).json({
      ok: false,
      error: out.error,
      message: out.message,
      retryAfterSec: out.retryAfterSec,
    });
  }
  return res.json(out);
});

async function connectPgClientSafely(dbUrl: string) {
  const { Client } = await import('pg');
  const rejectEnv = String(process.env.DATABASE_SSL_REJECT_UNAUTHORIZED || '').trim().toLowerCase();
  if (rejectEnv === 'false' || rejectEnv === '0') {
    const c = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
    await c.connect();
    return c;
  }
  if (rejectEnv === 'true' || rejectEnv === '1') {
    const c = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: true } });
    await c.connect();
    return c;
  }
  const strictClient = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: true } });
  try {
    await strictClient.connect();
    return strictClient;
  } catch (err) {
    await strictClient.end().catch(() => {});
    const msg = err instanceof Error ? err.message : String(err);
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (
      /self-signed certificate|certificate|unable to verify/i.test(msg) ||
      ['SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'DEPTH_ZERO_SELF_SIGNED_CERT'].includes(code)
    ) {
      const compatClient = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
      await compatClient.connect();
      return compatClient;
    }
    throw err;
  }
}

const loginFailuresByEmail = new Map<string, { count: number; resetAt: number; lockedUntil: number }>();

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const schema = z.object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(200),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_login_payload' });
  }
  const { email, password, lang } = parsed.data;
  const info = normalizeCanonicalEmail(email);
  const existingFail = loginFailuresByEmail.get(info.canonical);
  if (existingFail && existingFail.lockedUntil > Date.now()) {
    return res.status(429).json({
      ok: false,
      error: 'account_temporarily_locked',
      message:
        lang === 'en'
          ? 'Too many failed attempts. Please wait 15 minutes or reset your password.'
          : 'Trop de tentatives échouées. Patientez 15 minutes ou réinitialisez votre mot de passe.',
    });
  }
  const verdict = await validateEmailSecurity(email, {
    checkMx: false,
    allowRoleAddress: true,
    extraBlockedDomains: store.getBlockedEmailDomains(),
  });
  if (!verdict.valid) {
    return res.status(400).json({
      ok: false,
      error: verdict.code,
      message: lang === 'en' ? verdict.messageEn : verdict.messageFr,
    });
  }

  let managed = store
    .getManagedUsers()
    .find(
      (u) =>
        u.email.toLowerCase() === info.normalized ||
        normalizeCanonicalEmail(u.email).canonical === info.canonical
    );
  if (
    !managed ||
    !store.getUserPasswordHash(managed.id) ||
    managed.status === 'suspended' ||
    managed.accountLocked ||
    managed.forcePasswordReset
  ) {
    const refreshed = await store.refreshManagedUserFromSupabaseByEmail(info.normalized);
    if (refreshed) managed = refreshed;
  }

  if (managed && managed.status === 'suspended') {
    return res.status(403).json({
      ok: false,
      error: 'account_suspended',
      message: lang === 'en' ? 'This account is suspended.' : 'Ce compte est suspendu.',
    });
  }
  if (managed && managed.accountLocked) {
    return res.status(403).json({
      ok: false,
      error: 'account_locked',
      message:
        lang === 'en'
          ? 'This account is temporarily locked. Please reset your password or contact support.'
          : 'Ce compte est temporairement verrouillé. Réinitialisez votre mot de passe ou contactez le support.',
    });
  }
  if (managed && managed.forcePasswordReset) {
    return res.status(403).json({
      ok: false,
      error: 'force_password_reset',
      message:
        lang === 'en'
          ? 'A password reset is required before signing in.'
          : 'Une réinitialisation de votre mot de passe est requise avant de vous connecter.',
    });
  }

  // Helper to verify bcrypt ($2a$/$2b$/$2y$) password hashes created via PostgreSQL pgcrypto SQL scripts
  const verifyBcryptViaPg = async (plain: string, bcryptHash: string): Promise<boolean> => {
    const dbUrl = (process.env.DATABASE_URL || '').trim().replace(/^['"]|['"]$/g, '');
    if (!dbUrl || dbUrl.includes('YOUR_PROJECT') || !/^\$2[aby]\$/i.test(bcryptHash)) return false;
    try {
      const client = await connectPgClientSafely(dbUrl);
      try {
        await client.query(`BEGIN`);
        await client.query(`SET LOCAL search_path TO public, extensions`);
        const chk = await client.query<{ ok: boolean }>(`SELECT (crypt($1, $2) = $2) AS ok`, [plain, bcryptHash]);
        await client.query(`COMMIT`).catch(() => {});
        return Boolean(chk.rows[0]?.ok);
      } catch (qErr) {
        await client.query(`ROLLBACK`).catch(() => {});
        throw qErr;
      } finally {
        await client.end().catch(() => {});
      }
    } catch {
      return false;
    }
  };

  // 1. Check sovereign scrypt credential stored in our database (or bcrypt hash from manual SQL)
  if (managed) {
    if (managed.id === 'usr_test_admin' || managed.email.toLowerCase() === 'admin@genuis-seo.test') {
      return res.status(403).json({
        ok: false,
        error: 'test_account_disabled',
        message: lang === 'en' ? 'This test account has been removed.' : 'Ce compte test a été supprimé.',
      });
    }
    const storedHash = store.getUserPasswordHash(managed.id);
    const testAccountMap: Record<string, TestAccountType | undefined> = {
      usr_test_agency: 'agency',
      usr_test_user: 'user',
    };
    const testAccountType = testAccountMap[managed.id];
    if (testAccountType && !getTestAccountsAvailability().accounts[testAccountType]) {
      return res.status(403).json({
        ok: false,
        error: 'test_account_disabled',
        message:
          lang === 'en'
            ? 'This test account has been disabled by an administrator.'
            : 'Ce compte test a été désactivé par l’administrateur.',
      });
    }
    const validScrypt = Boolean(storedHash && (await verifyPasswordAgainstHashAsync(password, storedHash)));
    const validBcrypt = Boolean(!validScrypt && storedHash && (await verifyBcryptViaPg(password, storedHash)));
    const validStored = validScrypt || validBcrypt;
    const testEnvVar =
      testAccountType === 'agency'
        ? process.env.TEST_AGENCY_PASSWORD
        : testAccountType === 'user'
          ? process.env.TEST_USER_PASSWORD
          : '';
    const validEnvTest =
      !validStored &&
      !storedHash &&
      Boolean(testAccountType) &&
      Boolean(String(testEnvVar || '').trim()) &&
      (await verifyTestAccountPasswordAsync(testAccountType as TestAccountType, password)).ok;

    if (validStored || validEnvTest) {
      loginFailuresByEmail.delete(info.canonical);
      if (validBcrypt) {
        const upgradedScrypt = await hashPasswordWithSaltAsync(password);
        store.setUserPasswordHash(managed.id, upgradedScrypt);
      }
      store.updateManagedUser(managed.id, { lastLoginAt: new Date().toISOString() }, managed.email);
      const actor = {
        authenticated: true,
        userId: managed.id,
        email: managed.email,
        role: managed.role as ActorRole,
        organizationId: store.getOrganization().id,
        source: validEnvTest ? ('test_account' as const) : ('supabase_auth' as const),
      };
      const token = createSignedUserSessionToken(actor);
      setUserSessionCookie(req, res, token);
      store.logAdminAction('auth.login', 'user', `Connexion e-mail vérifiée : ${managed.email}`, managed.email);
      store.flushSupabaseNow();
      return res.json({ ok: true, token, actor, actorLocale: getActorLocalePrefs(actor) });
    }
  }

  // 2. Fallback to Supabase Auth password verification when SUPABASE_URL + (ANON_KEY or SERVICE_ROLE_KEY) are configured
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const candidateKeys = [anonKey, serviceRoleKey].filter((k, idx, arr) => Boolean(k) && arr.indexOf(k) === idx);
  let goTrueServerError = false;
  if (supabaseUrl && candidateKeys.length > 0) {
    for (const apiKey of candidateKeys) {
      try {
        const sbRes = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: {
            apikey: apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email: info.normalized, password }),
          signal: AbortSignal.timeout(10_000),
        });
        const sbData = (await sbRes.json().catch(() => ({}))) as {
          access_token?: string;
          error?: string;
          error_code?: string;
          error_description?: string;
          msg?: string;
          user?: { id?: string; email?: string; user_metadata?: { full_name?: string } };
        };
        if (sbRes.ok && sbData.access_token && sbData.user?.id) {
          loginFailuresByEmail.delete(info.canonical);
          const actor = await ensureUserMembership(sbData.user.id, sbData.user.email || info.normalized);
          const refreshed = await store.refreshManagedUserFromSupabaseByEmail(actor.email);
          const existingManaged =
            refreshed ||
            store
              .getManagedUsers()
              .find(
                (u) =>
                  u.id === actor.userId ||
                  u.email.toLowerCase() === actor.email.toLowerCase() ||
                  normalizeCanonicalEmail(u.email).canonical === info.canonical
              );
          if (existingManaged?.status === 'suspended') {
            return res.status(403).json({
              ok: false,
              error: 'account_suspended',
              message: lang === 'en' ? 'This account is suspended.' : 'Ce compte est suspendu.',
            });
          }
          const effectiveRole: ActorRole =
            existingManaged && (ROLE_RANK[existingManaged.role as ActorRole] || 0) > (ROLE_RANK[actor.role] || 0)
              ? (existingManaged.role as ActorRole)
              : actor.role;
          const verifiedScryptHash = await hashPasswordWithSaltAsync(password);
          const savedUser = store.upsertRegisteredManagedUser(
            {
              id: existingManaged?.id || sbData.user.id,
              email: (sbData.user.email || info.normalized).toLowerCase(),
              fullName: existingManaged?.fullName || sbData.user.user_metadata?.full_name || info.localPart || 'Utilisateur',
              role: effectiveRole,
              status: 'active',
              planCode: existingManaged?.planCode || (effectiveRole === 'admin' || effectiveRole === 'owner' ? 'agency' : 'free'),
              countryCode: existingManaged?.countryCode || getDefaultPlatformCountryCode(),
              sitesCount: existingManaged?.sitesCount || 0,
              emailVerified: true,
              accountLocked: false,
              forcePasswordReset: false,
              createdAt: existingManaged?.createdAt || new Date().toISOString(),
              lastLoginAt: new Date().toISOString(),
            },
            verifiedScryptHash,
            'email'
          );
          const effectiveActor = {
            ...actor,
            userId: savedUser.id,
            email: savedUser.email,
            role: effectiveRole,
            organizationId: store.getOrganization().id,
          };
          const token = createSignedUserSessionToken(effectiveActor);
          setUserSessionCookie(req, res, token);
          store.logAdminAction('auth.login', 'user', `Connexion Supabase vérifiée : ${savedUser.email}`, savedUser.email);
          store.flushSupabaseNow();
          return res.json({ ok: true, token, actor: effectiveActor, actorLocale: getActorLocalePrefs(effectiveActor) });
        }
        if (sbRes.status >= 500) goTrueServerError = true;
        console.warn(
          `[Auth Login] Supabase GoTrue rejected ${info.normalized} (HTTP ${sbRes.status}):`,
          sbData.error_description || sbData.msg || sbData.error_code || sbData.error || 'unknown_error'
        );
        // Only retry with the next key if this key itself was rejected (HTTP 401/403 Invalid API key)
        if (sbRes.status !== 401 && sbRes.status !== 403) break;
      } catch (err) {
        goTrueServerError = true;
        console.warn('[Auth Login] Supabase GoTrue network error:', err instanceof Error ? err.message : String(err));
        break;
      }
    }
  }

  // 3. Direct PostgreSQL auth.users verification fallback (handles manual SQL auth.users inserts or missing GoTrue keys)
  const dbUrlFallback = (process.env.DATABASE_URL || '').trim().replace(/^['"]|['"]$/g, '');
  let pgFallbackFailed = false;
  if (dbUrlFallback && !dbUrlFallback.includes('YOUR_PROJECT')) {
    try {
      const client = await connectPgClientSafely(dbUrlFallback);
      try {
        await client.query(`BEGIN`);
        await client.query(`SET LOCAL search_path TO public, auth, extensions`);
        const authRowRes = await client.query<{
          id: string;
          email: string;
          full_name: string | null;
          pwd_ok: boolean;
          banned: boolean;
          confirmed: boolean;
        }>(
          `SELECT u.id::text AS id,
                  u.email,
                  COALESCE(u.raw_user_meta_data->>'full_name', '') AS full_name,
                  (u.encrypted_password IS NOT NULL AND u.encrypted_password = crypt($2, u.encrypted_password)) AS pwd_ok,
                  (u.banned_until IS NOT NULL AND u.banned_until > now()) AS banned,
                  (
                    u.email_confirmed_at IS NOT NULL
                    OR EXISTS (
                      SELECT 1 FROM public.managed_users m
                       WHERE lower(m.email) = lower(u.email)
                         AND m.email_verified = true
                    )
                  ) AS confirmed
             FROM auth.users u
            WHERE lower(u.email) = lower($1)
            LIMIT 1`,
          [info.normalized, password]
        );
        await client.query(`COMMIT`).catch(() => {});
        const authRow = authRowRes.rows[0];
        if (authRow && authRow.pwd_ok && !authRow.banned && authRow.confirmed) {
          loginFailuresByEmail.delete(info.canonical);
          const actor = await ensureUserMembership(authRow.id, authRow.email || info.normalized);
          const refreshed = await store.refreshManagedUserFromSupabaseByEmail(actor.email);
          const existingManaged =
            refreshed ||
            store
              .getManagedUsers()
              .find(
                (u) =>
                  u.id === actor.userId ||
                  u.email.toLowerCase() === actor.email.toLowerCase() ||
                  normalizeCanonicalEmail(u.email).canonical === info.canonical
              );
          if (existingManaged?.status === 'suspended') {
            return res.status(403).json({
              ok: false,
              error: 'account_suspended',
              message: lang === 'en' ? 'This account is suspended.' : 'Ce compte est suspendu.',
            });
          }
          const effectiveRole: ActorRole =
            existingManaged && (ROLE_RANK[existingManaged.role as ActorRole] || 0) > (ROLE_RANK[actor.role] || 0)
              ? (existingManaged.role as ActorRole)
              : actor.role;
          const verifiedScryptHash = await hashPasswordWithSaltAsync(password);
          const savedUser = store.upsertRegisteredManagedUser(
            {
              id: existingManaged?.id || authRow.id,
              email: (authRow.email || info.normalized).toLowerCase(),
              fullName: existingManaged?.fullName || authRow.full_name || info.localPart || 'Utilisateur',
              role: effectiveRole,
              status: 'active',
              planCode: existingManaged?.planCode || (effectiveRole === 'admin' || effectiveRole === 'owner' ? 'agency' : 'free'),
              countryCode: existingManaged?.countryCode || getDefaultPlatformCountryCode(),
              sitesCount: existingManaged?.sitesCount || 0,
              emailVerified: true,
              accountLocked: false,
              forcePasswordReset: false,
              createdAt: existingManaged?.createdAt || new Date().toISOString(),
              lastLoginAt: new Date().toISOString(),
            },
            verifiedScryptHash,
            'email'
          );
          const effectiveActor = {
            ...actor,
            userId: savedUser.id,
            email: savedUser.email,
            role: effectiveRole,
            organizationId: store.getOrganization().id,
          };
          const token = createSignedUserSessionToken(effectiveActor);
          setUserSessionCookie(req, res, token);
          store.logAdminAction('auth.login', 'user', `Connexion PostgreSQL/Supabase vérifiée : ${savedUser.email}`, savedUser.email);
          store.flushSupabaseNow();
          return res.json({ ok: true, token, actor: effectiveActor, actorLocale: getActorLocalePrefs(effectiveActor) });
        }
      } catch (qErr) {
        await client.query(`ROLLBACK`).catch(() => {});
        throw qErr;
      } finally {
        await client.end().catch(() => {});
      }
    } catch (pgErr) {
      pgFallbackFailed = true;
      console.warn('[Auth Login] Direct PG auth fallback skipped:', pgErr instanceof Error ? pgErr.message : String(pgErr));
    }
  }
  if (goTrueServerError && (!dbUrlFallback || dbUrlFallback.includes('YOUR_PROJECT') || pgFallbackFailed)) {
    return res.status(503).json({
      ok: false,
      error: 'supabase_auth_unavailable',
      message:
        lang === 'en'
          ? 'Authentication service returned an internal schema error. Please reset the user password in Supabase Auth Dashboard or verify DATABASE_URL.'
          : 'Le service d’authentification Supabase a renvoyé une erreur interne (vérifiez l’utilisateur dans Supabase → Authentication → Users ou DATABASE_URL).',
    });
  }

  const prevFail = loginFailuresByEmail.get(info.canonical);
  const nowFail = Date.now();
  const nextCount = prevFail && prevFail.resetAt > nowFail ? prevFail.count + 1 : 1;
  if (loginFailuresByEmail.size >= 1000) {
    for (const [k, v] of loginFailuresByEmail) {
      if (v.resetAt <= nowFail && v.lockedUntil <= nowFail) loginFailuresByEmail.delete(k);
    }
    while (loginFailuresByEmail.size >= 1000 && !loginFailuresByEmail.has(info.canonical)) {
      const oldestKey = loginFailuresByEmail.keys().next().value;
      if (oldestKey === undefined) break;
      loginFailuresByEmail.delete(oldestKey);
    }
  }
  loginFailuresByEmail.delete(info.canonical);
  loginFailuresByEmail.set(info.canonical, {
    count: nextCount,
    resetAt: nowFail + 15 * 60_000,
    lockedUntil: nextCount >= 8 ? nowFail + 15 * 60_000 : 0,
  });
  if (nextCount >= 8) {
    return res.status(429).json({
      ok: false,
      error: 'account_temporarily_locked',
      message:
        lang === 'en'
          ? 'Too many failed attempts. Please wait 15 minutes or reset your password.'
          : 'Trop de tentatives échouées. Patientez 15 minutes ou réinitialisez votre mot de passe.',
    });
  }

  return res.status(401).json({
    ok: false,
    error: 'invalid_credentials',
    message: lang === 'en' ? 'Invalid email or password.' : 'E-mail ou mot de passe incorrect.',
  });
});

app.post('/api/auth/password-reset/request-otp', otpLimiter, async (req, res) => {
  const schema = z.object({
    email: z.string().email().max(254),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_email' });
  }
  const out = await requestPasswordResetOtp({
    email: parsed.data.email,
    lang: parsed.data.lang || 'fr',
    ip: req.ip || 'unknown',
    userAgent: req.header('user-agent') || 'unknown',
  });
  if (!out.ok) {
    return res.status(out.status).json({ ok: false, error: out.error, message: out.message });
  }
  return res.json(out);
});

app.post('/api/auth/password-reset/confirm', otpLimiter, async (req, res) => {
  const schema = z.object({
    challengeId: z.string().min(8).max(120),
    code: z.string().min(4).max(12),
    newPassword: z.string().min(8).max(128),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_reset_payload' });
  }
  const out = await confirmPasswordResetOtp(parsed.data);
  if (!out.ok) {
    return res.status(out.status).json({ ok: false, error: out.error, message: out.message });
  }
  return res.json({ ok: true });
});

app.post('/api/auth/oauth/sync', authLimiter, async (req, res) => {
  const verified = await verifySupabaseBearerToken(req);
  if (!verified) {
    return res.status(401).json({ ok: false, error: 'auth_token_required_or_invalid' });
  }
  const providerRaw = String(req.body?.provider || '').toLowerCase();
  const authProvider =
    providerRaw === 'google' || providerRaw === 'twitter' || providerRaw === 'facebook' ? providerRaw : 'google';
  if (verified.email) {
    const emailVerdict = await validateEmailSecurity(verified.email, {
      checkMx: false,
      allowRoleAddress: true,
      extraBlockedDomains: store.getBlockedEmailDomains(),
    });
    if (!emailVerdict.valid) {
      return res.status(403).json({
        ok: false,
        error: emailVerdict.code,
        message: emailVerdict.messageFr,
      });
    }
  }
  try {
    const actor = await ensureUserMembership(verified.userId, verified.email);
    const resolvedEmail = actor.email || verified.email || `${actor.userId}@oauth.user`;
    const fullName = String(req.body?.fullName || '').trim() || resolvedEmail.split('@')[0];
    const requestedRoleRaw = String(req.body?.requestedRole || '').toLowerCase();
    const requestedRole: 'user' | 'agency' = requestedRoleRaw === 'agency' ? 'agency' : 'user';
    const agencyNameInput = typeof req.body?.agencyName === 'string' ? req.body.agencyName.trim().slice(0, 120) : '';
    const explicitCountry = getCountryByCode(typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined);
    const defaultCountry = getCountryByCode(getDefaultPlatformCountryCode()) || getCountryByCode('BJ');
    const countryMeta = explicitCountry || defaultCountry;
    const countryCodeInput = countryMeta?.code || getDefaultPlatformCountryCode();
    const explicitCurrency = typeof req.body?.preferredCurrency === 'string' ? req.body.preferredCurrency.trim() : '';
    const currencyInput = resolveValidCurrencyCode(explicitCurrency, countryCodeInput);
    const localeExplicit = Boolean(explicitCountry || explicitCurrency);

    // CRITICAL: Preserve existing user's real persisted role/status so OAuth login never overwrites or escalates/demotes!
    const existing = store.getManagedUsers().find(
      (u) => u.id === actor.userId || u.email.toLowerCase() === resolvedEmail.toLowerCase()
    );

    if (existing) {
      if (existing.status === 'suspended') {
        return res.status(403).json({
          ok: false,
          error: 'account_suspended',
          message: 'Ce compte est suspendu.',
        });
      }
      store.updateManagedUser(existing.id, { lastLoginAt: new Date().toISOString() }, resolvedEmail);
      store.flushSupabaseNow();
      const effectiveRole: ActorRole =
        actor.role === 'owner' || actor.role === 'admin' ? actor.role : (existing.role as ActorRole);
      const effectiveActor = {
        ...actor,
        userId: existing.id,
        email: existing.email,
        role: effectiveRole,
        organizationId: store.getOrganization().id,
      };
      const sessionToken = createSignedUserSessionToken(effectiveActor);
      setUserSessionCookie(req, res, sessionToken);
      return res.json({
        ok: true,
        token: sessionToken,
        isNewAccount: false,
        needsAgencySetup: false,
        actor: effectiveActor,
        actorLocale: getActorLocalePrefs(effectiveActor),
      });
    }

    const assignedRole: ActorRole =
      actor.role === 'owner' || actor.role === 'admin'
        ? actor.role
        : requestedRole === 'agency'
          ? 'agency'
          : (store.getGeneralSettings().defaultNewUserRole === 'analyst' || store.getGeneralSettings().defaultNewUserRole === 'viewer'
              ? store.getGeneralSettings().defaultNewUserRole!
              : 'editor');

    const agencyAutoApprove = store.getGeneralSettings().agencyAutoApprove !== false;
    const defaultRolePerms = store.getGeneralSettings().defaultRolePermissions?.[assignedRole];

    store.upsertRegisteredManagedUser(
      {
        id: actor.userId,
        email: resolvedEmail,
        fullName,
        role: assignedRole,
        status: requestedRole === 'agency' && !agencyAutoApprove ? 'invited' : 'active',
        planCode: 'free',
        continent: countryMeta?.continent,
        countryCode: countryCodeInput,
        preferredCurrency: localeExplicit ? currencyInput : undefined,
        localeExplicit,
        company: requestedRole === 'agency' ? (agencyNameInput || fullName) : undefined,
        signupOriginRole: requestedRole,
        agencyName: requestedRole === 'agency' ? agencyNameInput || undefined : undefined,
        permissions: defaultRolePerms ? { ...defaultRolePerms } : undefined,
        sitesCount: 0,
        emailVerified: true,
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        notes: `Inscription sociale ${authProvider} · Profil ${requestedRole === 'agency' ? 'Agence' : 'Utilisateur'}`,
      },
      undefined,
      authProvider
    );

    if (requestedRole === 'agency') {
      store.updateAgencyProfile(
        {
          agencyName: agencyNameInput || `${fullName} Studio`,
          contactEmail: resolvedEmail,
          defaultCurrency: currencyInput,
        },
        resolvedEmail
      );
    }

    store.flushSupabaseNow();
    const effectiveActor = { ...actor, role: assignedRole, organizationId: store.getOrganization().id };
    const sessionToken = createSignedUserSessionToken(effectiveActor);
    setUserSessionCookie(req, res, sessionToken);
    return res.json({
      ok: true,
      token: sessionToken,
      isNewAccount: true,
      needsAgencySetup: requestedRole === 'agency' && !agencyNameInput,
      actor: effectiveActor,
      actorLocale: localeExplicit
        ? {
            countryCode: countryCodeInput,
            continent: countryMeta?.continent,
            preferredCurrency: currencyInput,
          }
        : null,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'oauth_sync_failed' });
  }
});

app.post('/api/auth/oauth/complete-agency', requireApiActor('agency'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    agencyName: z.string().min(2).max(120),
    defaultCurrency: z.string().min(3).max(6).optional(),
    agencyClientRange: z.string().max(40).optional(),
    agencyWebsite: z.string().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_agency_setup_payload' });
  }
  const cleanCur = (parsed.data.defaultCurrency || 'EUR').trim().toUpperCase();
  if (!WORLD_CURRENCIES.some((c) => c.code === cleanCur)) {
    return res.status(400).json({ ok: false, error: 'invalid_currency' });
  }
  const email = req.actor?.email || '';
  if (email) {
    store.updateAgencyProfile(
      {
        agencyName: parsed.data.agencyName.trim(),
        contactEmail: email,
        defaultCurrency: cleanCur,
      },
      email
    );
    const managed = store.getManagedUsers().find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (managed) {
      store.updateManagedUser(
        managed.id,
        {
          company: parsed.data.agencyName.trim(),
          agencyName: parsed.data.agencyName.trim(),
          preferredCurrency: cleanCur,
          agencyClientRange: parsed.data.agencyClientRange,
          agencyWebsite: parsed.data.agencyWebsite,
        },
        email
      );
    }
  }
  store.invalidateCache('bootstrap');
  await store.persistNow();
  return res.json({ ok: true, actorLocale: getActorLocalePrefs(req.actor) });
});

app.patch('/api/me/locale', requireApiActor('viewer'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    countryCode: z.string().min(2).max(4).optional(),
    preferredCurrency: z.string().min(3).max(6).optional(),
    preferredLanguage: z.string().min(2).max(10).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_locale_payload' });
  }
  const patch: Partial<import('./shared/types.js').ManagedUserRecord> = {};
  if (parsed.data.countryCode) {
    const country = getCountryByCode(parsed.data.countryCode);
    if (!country) return res.status(400).json({ ok: false, error: 'invalid_country_code' });
    patch.countryCode = country.code;
    patch.continent = country.continent;
  }
  if (parsed.data.preferredCurrency) {
    const cleanCur = parsed.data.preferredCurrency.trim().toUpperCase();
    if (!WORLD_CURRENCIES.some((c) => c.code === cleanCur)) {
      return res.status(400).json({ ok: false, error: 'invalid_currency' });
    }
    patch.preferredCurrency = cleanCur;
  }
  if (parsed.data.preferredLanguage) {
    patch.preferredLanguage = getLanguageByCode(parsed.data.preferredLanguage).code;
  }
  if (Object.keys(patch).length > 0) {
    patch.localeExplicit = true;
  }
  const emailLower = (req.actor?.email || '').toLowerCase();
  const managed = store.getManagedUsers().find(
    (u) => (req.actor?.userId && u.id === req.actor.userId) || (emailLower && u.email.toLowerCase() === emailLower)
  );
  if (managed && Object.keys(patch).length > 0) {
    store.updateManagedUser(managed.id, patch, req.actor?.email || 'user');
    if (req.actor?.role === 'agency' && patch.preferredCurrency) {
      store.updateAgencyProfile({ defaultCurrency: patch.preferredCurrency }, req.actor.email);
    }
    store.invalidateCache('bootstrap');
    await store.persistNow();
  }
  return res.json({ ok: true, actorLocale: getActorLocalePrefs(req.actor) });
});

app.get('/api/auth/status', async (req, res) => {
  const supabaseAuthConfigured = Boolean(
    (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL) &&
      (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY)
  );
  res.setHeader('Cache-Control', 'no-store');
  const resolved = await resolveApiActor(req);
  if (!resolved.ok) {
    if (resolved.error === 'invalid_token' || resolved.error === 'invalid_session_token' || resolved.error === 'test_account_disabled') {
      return res.status(resolved.status).json({
        ok: false,
        error: resolved.error,
        testAccounts: getTestAccountsAvailability(),
      });
    }
    return res.json({
      ok: true,
      mode: identityProviderAdapter.mode,
      supabaseDbConfigured: store.isSupabaseConfigured(),
      supabaseAuthConfigured,
      emailDeliveryConfigured: getEmailProviderStatus().configured,
      testAccounts: getTestAccountsAvailability(),
      authenticated: false,
      actor: null,
    });
  }
  return res.json({
    ok: true,
    mode: identityProviderAdapter.mode,
    supabaseDbConfigured: store.isSupabaseConfigured(),
    supabaseAuthConfigured,
    emailDeliveryConfigured: getEmailProviderStatus().configured,
    testAccounts: getTestAccountsAvailability(),
    authenticated: resolved.actor.authenticated,
    actor: resolved.actor,
    actorLocale: getActorLocalePrefs(resolved.actor),
    permissions: getActorEffectivePermissions(resolved.actor),
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) revokeSessionToken(token);
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[USER_SESSION_COOKIE_NAME];
  if (cookieToken) revokeSessionToken(cookieToken);
  clearUserSessionCookie(req, res);
  return res.json({ ok: true });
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
  const orderedFiles = [
    '001_genius_seo_v4_schema.sql',
    '002_genius_seo_v4_full_core.sql',
    '003_rls_policies_complete.sql',
    '004_bridge_v1_and_whatsads_contracts.sql',
    '005_auth_otp_agency_local_sync.sql',
    '005b_auth_otp_purposes_and_updated_at.sql',
    '006_dynamic_billing_catalog.sql',
    '007_copilot_split_threads.sql',
    '008_security_rls_hardening.sql',
  ];
  if (
    req.params.file === 'all_migrations_001_006.sql' ||
    req.params.file === 'all_migrations_001_007.sql' ||
    req.params.file === 'all_migrations_001_008.sql'
  ) {
    const chunks = orderedFiles
      .map((name) => {
        const p = path.resolve(process.cwd(), 'supabase/migrations', name);
        return fs.existsSync(p) ? `-- >>> ${name}\n${fs.readFileSync(p, 'utf8')}` : '';
      })
      .filter(Boolean);
    if (chunks.length === 0) return res.status(404).send('Migrations introuvables');
    chunks.push(`NOTIFY pgrst, 'reload schema';`);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.file}"`);
    return res.send(chunks.join('\n\n'));
  }
  const allowlist = new Set(orderedFiles);
  if (!allowlist.has(req.params.file)) {
    return res.status(404).json({ ok: false, error: 'schema_not_allowed' });
  }
  const sqlPath = path.resolve(process.cwd(), 'supabase/migrations', req.params.file);
  if (!fs.existsSync(sqlPath)) return res.status(404).send('Schema introuvable');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.file}"`);
  return res.send(fs.readFileSync(sqlPath, 'utf8'));
});

function buildCombinedSupabaseSqlBundle(): string {
  const orderedFiles = [
    '001_genius_seo_v4_schema.sql',
    '002_genius_seo_v4_full_core.sql',
    '003_rls_policies_complete.sql',
    '004_bridge_v1_and_whatsads_contracts.sql',
    '005_auth_otp_agency_local_sync.sql',
    '005b_auth_otp_purposes_and_updated_at.sql',
    '006_dynamic_billing_catalog.sql',
    '007_copilot_split_threads.sql',
    '008_security_rls_hardening.sql',
  ];
  const chunks = orderedFiles
    .map((name) => {
      const p = path.resolve(process.cwd(), 'supabase/migrations', name);
      return fs.existsSync(p) ? `-- >>> ${name}\n${fs.readFileSync(p, 'utf8')}` : '';
    })
    .filter(Boolean);
  if (chunks.length > 0) {
    chunks.push(
      `CREATE TABLE IF NOT EXISTS public.schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());`,
      `INSERT INTO public.schema_migrations (filename) VALUES ${orderedFiles.map((f) => `('${f}')`).join(', ')} ON CONFLICT (filename) DO NOTHING;`,
      `GRANT USAGE ON SCHEMA public TO service_role, authenticated;\nGRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;\nGRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;\nGRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;\nNOTIFY pgrst, 'reload schema';`
    );
  }
  return chunks.join('\n\n');
}

app.get('/api/admin/supabase/status', requireApiActor('admin'), async (_req, res) => {
  const status = await store.getSupabaseManagementStatus();
  const sqlScript = buildCombinedSupabaseSqlBundle();
  return res.json({
    ok: true,
    status,
    sqlScript,
  });
});

// ============================================================================
// Admin Security & OTP Policy + Servers Vault Step-Up 2FA (Password + Email OTP)
// ============================================================================

function getAdminVaultStatusForActor(actor: { userId: string; email: string }, vaultToken?: string | null) {
  const policy = store.getSecurityPolicy();
  const passcodeSource = getAdminVaultPasscodeSource();
  const targetEmail = policy.serversOtpEmailOverride || actor.email;
  const mailer = getEmailProviderStatus();
  const tokenCheck = policy.protectServersEnv
    ? verifyAdminVaultUnlockToken(vaultToken, actor)
    : { valid: true as const, expiresAtIso: undefined };

  return {
    protectionEnabled: policy.protectServersEnv,
    requirePassword: policy.serversRequirePassword,
    requireOtp: policy.serversRequireOtp,
    unlockTtlMinutes: policy.serversUnlockTtlMinutes,
    otpLength: policy.otpLength,
    otpTtlMinutes: policy.otpTtlMinutes,
    passcodeConfigured: passcodeSource !== 'none',
    passcodeSource,
    canClaimInitialPasscode: passcodeSource === 'none',
    otpTargetMasked: maskEmailAddress(targetEmail),
    emailProvider: {
      configured: mailer.configured,
      provider: mailer.provider,
      fromAddress: mailer.fromAddress,
      sandboxAllowed: isOtpSandboxAllowed(policy.otpAllowSandboxInDev),
    },
    unlocked: tokenCheck.valid,
    unlockedUntil: tokenCheck.expiresAtIso,
  };
}

function readVaultTokenFromReq(req: AuthenticatedRequest): string {
  const raw = req.headers['x-admin-vault-token'];
  return Array.isArray(raw) ? String(raw[0] || '').trim() : String(raw || '').trim();
}

app.get('/api/admin/security-policy', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const policy = store.getSecurityPolicy();
  const mailer = getEmailProviderStatus();
  return res.json({
    ok: true,
    policy,
    blockedEmailDomains: store.getBlockedEmailDomains(),
    emailProvider: {
      configured: mailer.configured,
      provider: mailer.provider,
      fromAddress: mailer.fromAddress,
      sandboxAllowed: isOtpSandboxAllowed(policy.otpAllowSandboxInDev),
    },
    secretsHealth: {
      otpMasterSecretConfigured: Boolean((process.env.OTP_MASTER_SECRET || '').trim()),
      sessionSecretConfigured: Boolean((process.env.SESSION_SECRET || process.env.SESSION_SIGNING_SECRET || '').trim()),
      envPasscodeConfigured: Boolean((process.env.ADMIN_SERVERS_PASSCODE || '').trim()),
      vaultPasscodeConfigured: Boolean(store.getAdminVaultPasscodeHash()),
      nodeEnv: process.env.NODE_ENV || 'development',
    },
    vaultStatus: getAdminVaultStatusForActor(actor, readVaultTokenFromReq(req)),
    testAccounts: getTestAccountsAvailability(),
  });
});

app.patch('/api/admin/security-policy', requireApiActor('admin'), async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const schema = z.object({
    otpLength: z.number().int().min(4).max(10).optional(),
    otpTtlMinutes: z.number().int().min(1).max(30).optional(),
    otpMaxAttempts: z.number().int().min(3).max(10).optional(),
    otpLockoutMinutes: z.number().int().min(5).max(120).optional(),
    otpMaxResends: z.number().int().min(1).max(10).optional(),
    otpResendCooldownSec: z.number().int().min(15).max(180).optional(),
    otpAllowSandboxInDev: z.boolean().optional(),
    minPasswordLength: z.number().int().min(8).max(24).optional(),
    minPasswordClasses: z.number().int().min(2).max(4).optional(),
    blockCommonWeakPasswords: z.boolean().optional(),
    blockEmailInPassword: z.boolean().optional(),
    protectServersEnv: z.boolean().optional(),
    serversRequirePassword: z.boolean().optional(),
    serversRequireOtp: z.boolean().optional(),
    serversUnlockTtlMinutes: z.number().int().min(5).max(120).optional(),
    serversOtpEmailOverride: z.string().email().max(254).or(z.literal('')).optional(),
    testAccountsEnabled: z
      .object({
        user: z.boolean().optional(),
        agency: z.boolean().optional(),
        admin: z.boolean().optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_security_policy', message: 'Valeurs de politique invalides.' });
  }

  const current = store.getSecurityPolicy();
  const data = parsed.data;
  const nextProtect = data.protectServersEnv ?? current.protectServersEnv;
  const nextReqPwd = data.serversRequirePassword ?? current.serversRequirePassword;
  const nextReqOtp = data.serversRequireOtp ?? current.serversRequireOtp;
  if (nextProtect && !nextReqPwd && !nextReqOtp) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_lock_mode',
      message: 'Activez au moins un facteur (mot de passe ou OTP e-mail) lorsque le verrou coffre est activé.',
    });
  }

  const isRelaxingProtection =
    (current.protectServersEnv && data.protectServersEnv === false) ||
    (current.protectServersEnv && current.serversRequirePassword && data.serversRequirePassword === false) ||
    (current.protectServersEnv && current.serversRequireOtp && data.serversRequireOtp === false) ||
    (current.protectServersEnv &&
      typeof data.serversOtpEmailOverride === 'string' &&
      data.serversOtpEmailOverride.trim().toLowerCase() !== (current.serversOtpEmailOverride || '')) ||
    (current.protectServersEnv &&
      typeof data.serversUnlockTtlMinutes === 'number' &&
      data.serversUnlockTtlMinutes > current.serversUnlockTtlMinutes) ||
    (current.protectServersEnv &&
      typeof data.otpLength === 'number' &&
      data.otpLength < current.otpLength) ||
    (current.protectServersEnv &&
      typeof data.otpTtlMinutes === 'number' &&
      data.otpTtlMinutes > current.otpTtlMinutes) ||
    (current.protectServersEnv &&
      typeof data.otpMaxAttempts === 'number' &&
      data.otpMaxAttempts > current.otpMaxAttempts) ||
    (current.protectServersEnv &&
      typeof data.otpMaxResends === 'number' &&
      data.otpMaxResends > current.otpMaxResends) ||
    (current.protectServersEnv &&
      typeof data.otpResendCooldownSec === 'number' &&
      data.otpResendCooldownSec < current.otpResendCooldownSec) ||
    (current.protectServersEnv &&
      typeof data.otpLockoutMinutes === 'number' &&
      data.otpLockoutMinutes < current.otpLockoutMinutes) ||
    (current.protectServersEnv &&
      typeof data.minPasswordLength === 'number' &&
      data.minPasswordLength < current.minPasswordLength) ||
    (current.protectServersEnv &&
      typeof data.minPasswordClasses === 'number' &&
      data.minPasswordClasses < current.minPasswordClasses) ||
    (current.protectServersEnv && current.blockCommonWeakPasswords && data.blockCommonWeakPasswords === false) ||
    (current.protectServersEnv && current.blockEmailInPassword && data.blockEmailInPassword === false) ||
    (current.protectServersEnv && !current.otpAllowSandboxInDev && data.otpAllowSandboxInDev === true);

  if (isRelaxingProtection) {
    const tokenCheck = verifyAdminVaultUnlockToken(readVaultTokenFromReq(req), actor);
    if (!tokenCheck.valid) {
      return res.status(403).json({
        ok: false,
        error: 'vault_unlock_required',
        message: 'Déverrouillez d’abord la section Serveurs & Variables (mot de passe + OTP) pour assouplir ou désactiver la sécurité.',
      });
    }
  }

  const currentTest = current.testAccountsEnabled || { user: true, agency: true, admin: false };
  const mergedTestAccounts = data.testAccountsEnabled
    ? {
        user: data.testAccountsEnabled.user ?? currentTest.user,
        agency: data.testAccountsEnabled.agency ?? currentTest.agency,
        admin: false,
      }
    : undefined;

  const updated = store.updateSecurityPolicy(
    {
      ...data,
      testAccountsEnabled: mergedTestAccounts,
      serversOtpEmailOverride: data.serversOtpEmailOverride !== undefined ? data.serversOtpEmailOverride : undefined,
    },
    actor.email
  );
  const sync = await store.persistNow();
  return res.json({
    ok: true,
    policy: updated,
    vaultStatus: getAdminVaultStatusForActor(actor, readVaultTokenFromReq(req)),
    testAccounts: getTestAccountsAvailability(),
    ...(sync.error && sync.error !== 'supabase_not_configured' ? { syncWarning: sync.error } : {}),
  });
});

app.post('/api/admin/security-policy/blocked-domains', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const policy = store.getSecurityPolicy();
  if (policy.protectServersEnv) {
    const tokenCheck = verifyAdminVaultUnlockToken(readVaultTokenFromReq(req), req.actor!);
    if (!tokenCheck.valid) {
      return res.status(403).json({
        ok: false,
        error: 'vault_locked',
        message: 'Section verrouillée. Veuillez déverrouiller le coffre (mot de passe + OTP e-mail).',
      });
    }
  }
  const schema = z.object({ domain: z.string().min(3).max(160) });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_domain', message: 'Domaine invalide.' });
  }
  const clean = parsed.data.domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^@/, '').split('/')[0];
  if (!clean || !clean.includes('.') || /\s/.test(clean)) {
    return res.status(400).json({ ok: false, error: 'invalid_domain', message: 'Saisissez un domaine valide (ex. exemple.com).' });
  }
  const list = store.addBlockedEmailDomain(clean);
  store.logAdminAction('security.domain_blocked', 'security', `Domaine e-mail bloqué : ${clean}`, req.actor!.email);
  store.flushSupabaseNow();
  return res.json({ ok: true, blockedEmailDomains: list });
});

app.delete('/api/admin/security-policy/blocked-domains/:domain', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const policy = store.getSecurityPolicy();
  if (policy.protectServersEnv) {
    const tokenCheck = verifyAdminVaultUnlockToken(readVaultTokenFromReq(req), req.actor!);
    if (!tokenCheck.valid) {
      return res.status(403).json({
        ok: false,
        error: 'vault_locked',
        message: 'Section verrouillée. Veuillez déverrouiller le coffre (mot de passe + OTP e-mail).',
      });
    }
  }
  let clean = '';
  try {
    clean = decodeURIComponent(String(req.params.domain || '')).trim().toLowerCase();
  } catch {
    return res.status(400).json({ ok: false, error: 'invalid_domain_encoding' });
  }
  const list = store.removeBlockedEmailDomain(clean);
  store.logAdminAction('security.domain_unblocked', 'security', `Domaine e-mail débloqué : ${clean}`, req.actor!.email);
  store.flushSupabaseNow();
  return res.json({ ok: true, blockedEmailDomains: list });
});

app.post('/api/admin/security-policy/test-otp', requireApiActor('admin'), otpLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const policy = store.getSecurityPolicy();
  if (policy.protectServersEnv) {
    const tokenCheck = verifyAdminVaultUnlockToken(readVaultTokenFromReq(req), actor);
    if (!tokenCheck.valid) {
      return res.status(403).json({
        ok: false,
        error: 'vault_locked',
        message: 'Section verrouillée. Déverrouillez le coffre pour tester l’envoi OTP admin.',
      });
    }
  }
  const schema = z.object({
    email: z.string().email().max(254).optional(),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_test_otp_payload' });
  }
  const targetEmail = (parsed.data.email || policy.serversOtpEmailOverride || actor.email).trim();
  const lang = parsed.data.lang === 'en' ? 'en' : 'fr';
  const result = await requestAdminVaultOtp({
    actorUserId: actor.userId,
    targetEmail,
    lang,
    ip: String(req.ip || req.socket.remoteAddress || '0.0.0.0'),
    userAgent: String(req.headers['user-agent'] || ''),
    purpose: 'admin_security_test',
  });
  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  return res.json(result);
});

app.get('/api/admin/servers-vault/status', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  return res.json({
    ok: true,
    status: getAdminVaultStatusForActor(req.actor!, readVaultTokenFromReq(req)),
  });
});

app.post('/api/admin/servers-vault/claim-password', requireApiActor('admin'), authLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const source = getAdminVaultPasscodeSource();
  if (source !== 'none') {
    return res.status(409).json({
      ok: false,
      error: 'passcode_already_configured',
      message: 'Un mot de passe coffre est déjà configuré. Utilisez le changement de mot de passe.',
    });
  }
  const newPassword = String(req.body?.newPassword || '');
  const policy = store.getSecurityPolicy();
  const strength = validatePasswordStrength(newPassword, actor.email, {
    minLength: policy.minPasswordLength,
    minClasses: policy.minPasswordClasses,
    blockCommonWeak: policy.blockCommonWeakPasswords,
    blockEmailSubstring: policy.blockEmailInPassword,
  });
  if (!strength.valid) {
    return res.status(400).json({
      ok: false,
      error: 'weak_password',
      message: strength.reasonFr || 'Mot de passe insuffisant.',
    });
  }
  store.setAdminVaultPasscodeHash(await hashPasswordWithSaltAsync(newPassword), actor.email);
  store.flushSupabaseNow();
  return res.json({
    ok: true,
    status: getAdminVaultStatusForActor(actor, null),
  });
});

app.post('/api/admin/servers-vault/change-password', requireApiActor('admin'), authLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const source = getAdminVaultPasscodeSource();
  if (source === 'env') {
    return res.status(409).json({
      ok: false,
      error: 'managed_by_env',
      message: 'Le mot de passe coffre est défini par la variable serveur ADMIN_SERVERS_PASSCODE. Modifiez-la côté hébergeur.',
    });
  }
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  if (source === 'vault') {
    const tokenOk = verifyAdminVaultUnlockToken(readVaultTokenFromReq(req), actor).valid;
    const currentOk = (await verifyAdminVaultPasscode(currentPassword)).ok;
    if (!currentOk && !tokenOk) {
      return res.status(401).json({
        ok: false,
        error: 'invalid_current_password',
        message: 'Mot de passe actuel incorrect (ou session coffre expirée).',
      });
    }
  }
  const policy = store.getSecurityPolicy();
  const strength = validatePasswordStrength(newPassword, actor.email, {
    minLength: policy.minPasswordLength,
    minClasses: policy.minPasswordClasses,
    blockCommonWeak: policy.blockCommonWeakPasswords,
    blockEmailSubstring: policy.blockEmailInPassword,
  });
  if (!strength.valid) {
    return res.status(400).json({
      ok: false,
      error: 'weak_password',
      message: strength.reasonFr || 'Mot de passe insuffisant.',
    });
  }
  store.setAdminVaultPasscodeHash(await hashPasswordWithSaltAsync(newPassword), actor.email);
  store.flushSupabaseNow();
  return res.json({
    ok: true,
    status: getAdminVaultStatusForActor(actor, null),
  });
});

app.post('/api/admin/servers-vault/request-unlock', requireApiActor('admin'), otpLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const policy = store.getSecurityPolicy();
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';

  if (!policy.protectServersEnv) {
    const unlock = createAdminVaultUnlockToken(actor);
    return res.json({ ok: true, step: 'unlocked', token: unlock.token, expiresAtIso: unlock.expiresAtIso });
  }

  if (policy.serversRequirePassword) {
    const source = getAdminVaultPasscodeSource();
    if (source === 'none') {
      return res.status(409).json({
        ok: false,
        error: 'passcode_setup_required',
        message: lang === 'en' ? 'Configure an initial vault passcode first.' : 'Configurez d’abord le mot de passe initial du coffre.',
      });
    }
    const candidate = String(req.body?.password || '');
    const pwdCheck = await verifyAdminVaultPasscode(candidate);
    if (!pwdCheck.ok) {
      store.logAdminAction('security.vault_password_failed', 'security', 'Échec mot de passe coffre Serveurs & Variables', actor.email);
      return res.status(401).json({
        ok: false,
        error: 'invalid_vault_password',
        message: lang === 'en' ? 'Incorrect vault password.' : 'Mot de passe coffre incorrect.',
      });
    }
  }

  if (!policy.serversRequireOtp) {
    const unlock = createAdminVaultUnlockToken(actor);
    store.logAdminAction('security.vault_unlocked', 'security', 'Section Serveurs & Variables déverrouillée (Mot de passe)', actor.email);
    return res.json({ ok: true, step: 'unlocked', token: unlock.token, expiresAtIso: unlock.expiresAtIso });
  }

  const targetEmail = policy.serversOtpEmailOverride || actor.email;
  const otpRes = await requestAdminVaultOtp({
    actorUserId: actor.userId,
    targetEmail,
    lang,
    ip: String(req.ip || req.socket.remoteAddress || '0.0.0.0'),
    userAgent: String(req.headers['user-agent'] || ''),
    purpose: 'admin_servers_unlock',
  });
  if (!otpRes.ok) {
    return res.status(otpRes.status).json(otpRes);
  }
  return res.json({
    ok: true,
    step: 'otp_required',
    challengeId: otpRes.challengeId,
    otpLength: otpRes.otpLength,
    expiresInSec: otpRes.expiresInSec,
    resendCooldownSec: otpRes.resendCooldownSec,
    maskedEmail: otpRes.maskedEmail,
    provider: otpRes.provider,
    sandboxCode: otpRes.sandboxCode,
  });
});

app.post('/api/admin/servers-vault/resend-unlock-otp', requireApiActor('admin'), otpLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const challengeId = String(req.body?.challengeId || '').trim();
  if (!challengeId) {
    return res.status(400).json({ ok: false, error: 'missing_challenge_id', message: 'Défi manquant.' });
  }
  const out = await resendOtpChallenge({
    challengeId,
    lang: req.body?.lang === 'en' ? 'en' : 'fr',
    expectedPurpose: 'admin_servers_unlock',
    boundActorUserId: actor.userId,
  });
  if (!out.ok) {
    return res.status(out.status).json(out);
  }
  return res.json(out);
});

app.post('/api/admin/servers-vault/verify-unlock', requireApiActor('admin'), otpLimiter, async (req: AuthenticatedRequest, res) => {
  const actor = req.actor!;
  const schema = z.object({
    challengeId: z.string().min(4).max(128),
    code: z.string().min(4).max(12),
    lang: z.enum(['fr', 'en']).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_otp_payload', message: 'Code OTP invalide.' });
  }
  const out = await verifyAdminVaultOtp({
    challengeId: parsed.data.challengeId,
    code: parsed.data.code,
    actor: { userId: actor.userId, email: actor.email },
    lang: parsed.data.lang || 'fr',
  });
  if (!out.ok) {
    return res.status(out.status).json(out);
  }
  return res.json({
    ok: true,
    token: out.token,
    expiresAtIso: out.expiresAtIso,
  });
});

app.post('/api/admin/servers-vault/lock', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  store.bumpAdminVaultEpoch();
  store.logAdminAction('security.vault_locked', 'security', 'Coffre Serveurs & Variables verrouillé manuellement', req.actor!.email);
  store.flushSupabaseNow();
  return res.json({
    ok: true,
    status: getAdminVaultStatusForActor(req.actor!, null),
  });
});

app.get('/api/admin/server-env-overview', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const policy = store.getSecurityPolicy();
  if (policy.protectServersEnv) {
    const tokenCheck = verifyAdminVaultUnlockToken(readVaultTokenFromReq(req), req.actor!);
    if (!tokenCheck.valid) {
      return res.status(403).json({
        ok: false,
        error: 'vault_locked',
        message: 'Section verrouillée. Veuillez vous authentifier (mot de passe + OTP e-mail).',
      });
    }
  }
  const has = (...names: string[]) => names.some((n) => Boolean((process.env[n] || '').trim()));
  const effectiveAppUrl = getEffectiveAppUrl(req).replace(/\/+$/, '');
  const specs = whatsAdsBridgeService.getOAuthSpecs();
  const whatsadsWebUrl = whatsAdsBridgeService.getWebBaseUrl().replace(/\/+$/, '');
  const whatsadsApiUrl = whatsAdsBridgeService.getApiBaseUrl().replace(/\/+$/, '');
  const whatsadsWebhookUrl = `${effectiveAppUrl}/api/v1/integrations/whatsads/webhook`;
  const whatsadsCallbackUrl = `${effectiveAppUrl}/api/whatsads/oauth/callback`;
  const wpEmbedEndpoint = `${effectiveAppUrl}/api/integrations/wordpress/whatsads-embed-session`;
  const isProdRuntime = process.env.NODE_ENV === 'production';
  const devOrigin = 'https://ais-dev-sa6a66akgfpy7nnqrssf42-171168057634.europe-west2.run.app';
  const sharedOrigin = 'https://ais-pre-sa6a66akgfpy7nnqrssf42-171168057634.europe-west2.run.app';
  const includePreviewOrigins =
    !isProdRuntime || effectiveAppUrl.includes('ais-dev-') || effectiveAppUrl.includes('ais-pre-');
  const configuredAppOrigin = (() => {
    try {
      return process.env.APP_URL ? new URL(process.env.APP_URL).origin : '';
    } catch {
      return '';
    }
  })();
  const candidateOrigins = Array.from(
    new Set(
      [
        effectiveAppUrl,
        configuredAppOrigin,
        ...(includePreviewOrigins ? [devOrigin, sharedOrigin] : []),
      ].filter(Boolean)
    )
  );
  const redirectUris = candidateOrigins.map((o) => `${o}/api/whatsads/oauth/callback`).join(',');

  const whatsadsRemoteVars = [
    {
      name: 'FRONTEND_BRIDGE_ORIGIN',
      required: true,
      isSecret: false,
      valueToCopy: effectiveAppUrl,
      hintFr: 'Origine exacte de Genuis SEO (sans / final). Autorise frame-ancestors, postMessage et le pont.',
      hintEn: 'Exact Genuis SEO origin (no trailing slash). Allows frame-ancestors, postMessage and bridge.',
    },
    {
      name: 'GENIIS_REDIRECT_URIS',
      required: true,
      isSecret: false,
      valueToCopy: redirectUris,
      hintFr: 'Liste exacte des callbacks OAuth PKCE autorisés (séparés par des virgules). Chemin réel : /api/whatsads/oauth/callback.',
      hintEn: 'Exact allowed OAuth PKCE callback URLs (comma-separated). Real path: /api/whatsads/oauth/callback.',
    },
    {
      name: 'GENIIS_OAUTH_CLIENT_ID',
      required: true,
      isSecret: false,
      valueToCopy: specs.clientId,
      hintFr: 'Identifiant OAuth du pont (identique à WHATSADS_CLIENT_ID côté Genuis SEO).',
      hintEn: 'OAuth bridge client ID (matches WHATSADS_CLIENT_ID on Genuis SEO).',
    },
    {
      name: 'GENIIS_OAUTH_CLIENT_SECRET',
      required: true,
      isSecret: true,
      mirrorOf: 'WHATSADS_OAUTH_SECRET',
      hintFr: 'Secret serveur-à-serveur généré dans l’admin WhatsAds. Copiez la même valeur dans WHATSADS_OAUTH_SECRET sur Genuis SEO.',
      hintEn: 'Server-to-server secret generated in WhatsAds admin. Mirror it into WHATSADS_OAUTH_SECRET on Genuis SEO.',
    },
    {
      name: 'OAUTH_BRIDGE_JWT_SECRET',
      required: true,
      isSecret: true,
      hintFr: 'Longue clé aléatoire propre à WhatsAds pour signer les jetons du pont (évite les déconnexions au redémarrage).',
      hintEn: 'Long random secret internal to WhatsAds for signing bridge tokens across restarts.',
    },
    {
      name: 'GENIIS_SEO_APP_URL',
      required: false,
      isSecret: false,
      valueToCopy: effectiveAppUrl,
      hintFr: 'URL publique de l’application Genuis SEO (alias reconnu : GENUIS_SEO_APP_URL).',
      hintEn: 'Public Genuis SEO application URL (alias: GENUIS_SEO_APP_URL).',
    },
    {
      name: 'GENIIS_WEBHOOK_SECRET',
      required: false,
      isSecret: true,
      mirrorOf: 'WHATSADS_BRIDGE_SECRET',
      hintFr: 'Secret HMAC partagé avec Genuis SEO. Copiez la même valeur dans WHATSADS_BRIDGE_SECRET côté Genuis SEO.',
      hintEn: 'Shared HMAC secret with Genuis SEO. Mirror it into WHATSADS_BRIDGE_SECRET on Genuis SEO.',
    },
    {
      name: 'GENIIS_WEBHOOK_URL',
      required: false,
      isSecret: false,
      valueToCopy: whatsadsWebhookUrl,
      hintFr: 'URL de réception des webhooks entrants côté Genuis SEO.',
      hintEn: 'Incoming webhook receiver URL on Genuis SEO.',
    },
    {
      name: 'GENIIS_ASSETS_WEBHOOK_URL',
      required: false,
      isSecret: false,
      valueToCopy: whatsadsWebhookUrl,
      hintFr: 'URL de synchronisation des vitrines/assets vers Genuis SEO.',
      hintEn: 'Asset/storefront sync webhook URL pointing to Genuis SEO.',
    },
    {
      name: 'GENIIS_REQUIRE_HMAC_ON_BEARER',
      required: false,
      isSecret: false,
      valueToCopy: 'false',
      hintFr: 'Laissez false : les appels Bearer REST de Genuis SEO n’envoient pas d’en-tête HMAC.',
      hintEn: 'Keep false: Genuis SEO REST Bearer calls do not attach an HMAC signature header.',
    },
  ];

  const geniisAppUrl = getGeniisAppUrl();
  const geniisKeyId = getGeniisBridgeKeyId();
  const geniisEmbedEndpoint = `${effectiveAppUrl}/api/geniis/embed-session`;
  const geniisWpEmbedEndpoint = `${effectiveAppUrl}/api/integrations/wordpress/geniis-embed-session`;
  const geniisEmbedContract = getGeniisEmbedBridgeContract(effectiveAppUrl);
  const frameAncestorsList = candidateOrigins.join(',');

  const geniisRemoteVars = [
    {
      name: 'GENUIS_SEO_BRIDGE_ENABLED',
      required: true,
      isSecret: false,
      valueToCopy: 'true',
      hintFr: 'Active le pont bidirectionnel HMAC V1 + Modal SSO unifié entre GENIIS et Genuis SEO.',
      hintEn: 'Enables the bidirectional HMAC V1 + Unified SSO Modal bridge with Genuis SEO.',
    },
    {
      name: 'GENUIS_SEO_BASE_URL',
      required: true,
      isSecret: false,
      valueToCopy: effectiveAppUrl,
      mirrorOf: 'APP_URL (Genuis SEO)',
      hintFr: 'URL publique canonique de Genuis SEO (sans / final).',
      hintEn: 'Canonical public URL of Genuis SEO (no trailing slash).',
    },
    {
      name: 'GENUIS_SEO_BRIDGE_KEY_ID',
      required: true,
      isSecret: false,
      valueToCopy: geniisKeyId,
      mirrorOf: 'GENIIS_BRIDGE_KEY_ID',
      hintFr: 'Identifiant de clé HMAC partagé (défaut : genuis-seo-v1).',
      hintEn: 'Shared HMAC key ID (default: genuis-seo-v1).',
    },
    {
      name: 'GENUIS_SEO_BRIDGE_SECRET',
      required: true,
      isSecret: true,
      mirrorOf: 'GENIIS_BRIDGE_SECRET',
      hintFr: 'Secret HMAC-SHA256 partagé (identique à GENIIS_BRIDGE_SECRET côté Genuis SEO).',
      hintEn: 'Shared HMAC-SHA256 secret (must match GENIIS_BRIDGE_SECRET on Genuis SEO).',
    },
    {
      name: 'GENUIS_SEO_WEBHOOK_SECRET',
      required: false,
      isSecret: true,
      mirrorOf: 'GENIIS_WEBHOOK_SECRET',
      hintFr: 'Secret HMAC dédié aux webhooks entrants depuis Genuis SEO.',
      hintEn: 'HMAC secret for incoming webhooks from Genuis SEO.',
    },
    {
      name: 'GENUIS_SEO_ALLOWED_FRAME_ANCESTORS',
      required: true,
      isSecret: false,
      valueToCopy: frameAncestorsList,
      hintFr: 'Origines Genuis SEO (+ vos domaines WordPress inscrits) autorisées dans Content-Security-Policy frame-ancestors côté GENIIS pour le Grand Modal.',
      hintEn: 'Genuis SEO (+ registered WordPress site origins) allowed in CSP frame-ancestors on the GENIIS side for the Unified Modal.',
    },
  ];

  const envGroups = [
    {
      id: 'whatsads_local',
      titleFr: '4.1 Pont WhatsAds (variables serveur Genuis SEO)',
      titleEn: '4.1 WhatsAds Bridge (Genuis SEO server env vars)',
      descriptionFr: 'À renseigner dans l’environnement de CE serveur Genuis SEO pour contacter WhatsAds, déclencher OAuth PKCE et ouvrir le cockpit embarqué (en miroir de la section 1).',
      descriptionEn: 'Set on THIS Genuis SEO server to call WhatsAds, initiate OAuth PKCE and embed the cockpit (mirrors section 1).',
      vars: [
        { name: 'WHATSADS_URL', required: true, isSecret: false, configured: has('WHATSADS_URL'), mirrorOf: 'URL web WhatsAds', hintFr: 'URL web principale WhatsAds (ex. https://whatsads.onrender.com).', hintEn: 'Primary WhatsAds web URL.' },
        { name: 'WHATSADS_API_URL', required: true, isSecret: false, configured: has('WHATSADS_API_URL'), mirrorOf: 'URL API WhatsAds', hintFr: 'URL API REST Bridge WhatsAds.', hintEn: 'WhatsAds Bridge REST API base URL.' },
        { name: 'WHATSADS_CLIENT_ID', required: true, isSecret: false, configured: has('WHATSADS_CLIENT_ID'), mirrorOf: 'GENIIS_OAUTH_CLIENT_ID', hintFr: 'Défaut : geniis_native_bridge.', hintEn: 'Default: geniis_native_bridge.' },
        { name: 'WHATSADS_OAUTH_SECRET', required: true, isSecret: true, configured: has('WHATSADS_OAUTH_SECRET'), mirrorOf: 'GENIIS_OAUTH_CLIENT_SECRET', hintFr: 'Même secret que GENIIS_OAUTH_CLIENT_SECRET dans WhatsAds.', hintEn: 'Must match GENIIS_OAUTH_CLIENT_SECRET on WhatsAds.' },
        { name: 'WHATSADS_BRIDGE_SECRET', required: true, isSecret: true, configured: has('WHATSADS_BRIDGE_SECRET', 'GENUIS_BRIDGE_SECRET', 'GENIIS_BRIDGE_SECRET'), mirrorOf: 'GENIIS_WEBHOOK_SECRET', hintFr: 'Secret HMAC partagé (alias acceptés : GENUIS_BRIDGE_SECRET / GENIIS_BRIDGE_SECRET).', hintEn: 'Shared HMAC secret.' },
        { name: 'WHATSADS_WORKSPACE_EMBED', required: false, isSecret: false, configured: process.env.WHATSADS_WORKSPACE_EMBED === 'true', hintFr: 'Mettez true dès que /bridge/workspace est actif sur WhatsAds.', hintEn: 'Set true once /bridge/workspace is live on WhatsAds.' },
        { name: 'WHATSADS_SSO_TICKET_ENABLED', required: false, isSecret: false, configured: process.env.WHATSADS_SSO_TICKET_ENABLED === 'true', hintFr: 'Mettez true dès que POST /api/v1/bridge/sso-ticket est actif sur WhatsAds.', hintEn: 'Set true once SSO ticket endpoint is live.' },
      ],
    },
    {
      id: 'geniis_wp',
      titleFr: '4.2 Pont Geniis IA (Modal SSO Unifié) & WordPress (variables serveur Genuis SEO)',
      titleEn: '4.2 Geniis AI (Unified SSO Modal) & WordPress Bridge (Genuis SEO server env vars)',
      descriptionFr: 'À renseigner dans l’environnement de CE serveur Genuis SEO pour ouvrir le Grand Modal GENIIS (Web + WordPress), signer les appels sortants et vérifier les tickets SSO (en miroir de la section 2).',
      descriptionEn: 'Set on THIS Genuis SEO server to open the Unified GENIIS Modal (Web + WordPress), sign outbound V1 calls and validate SSO tickets (mirrors section 2).',
      vars: [
        { name: 'GENIIS_APP_URL', required: true, isSecret: false, configured: has('GENIIS_APP_URL', 'GENIIS_URL'), mirrorOf: 'APP_URL (serveur GENIIS distant)', hintFr: 'URL publique GENIIS (ex. https://geniis.onrender.com, alias GENIIS_URL).', hintEn: 'Public GENIIS URL (alias GENIIS_URL).' },
        { name: 'GENIIS_BRIDGE_KEY_ID', required: true, isSecret: false, configured: has('GENIIS_BRIDGE_KEY_ID', 'GENUIS_BRIDGE_KEY_ID'), mirrorOf: 'GENUIS_SEO_BRIDGE_KEY_ID', hintFr: 'Identifiant clé HMAC V1 (défaut : genuis-seo-v1).', hintEn: 'HMAC V1 key ID (default: genuis-seo-v1).' },
        { name: 'GENIIS_BRIDGE_SECRET', required: true, isSecret: true, configured: has('GENIIS_BRIDGE_SECRET', 'GENUIS_BRIDGE_SECRET', 'GENIUS_BRIDGE_SECRET'), mirrorOf: 'GENUIS_SEO_BRIDGE_SECRET', hintFr: 'Secret HMAC-SHA256 partagé entre GENIIS, Genuis SEO et WordPress.', hintEn: 'Shared HMAC-SHA256 secret across GENIIS, Genuis SEO and WordPress.' },
        { name: 'GENIIS_ALLOWED_ORIGIN', required: false, isSecret: false, configured: has('GENIIS_ALLOWED_ORIGIN'), hintFr: 'Origine(s) autorisée(s) pour iframe / postMessage GENIIS (séparées par virgules).', hintEn: 'Allowed origin(s) for GENIIS iframe / postMessage (comma-separated).' },
        { name: 'GENIIS_WEBHOOK_SECRET', required: false, isSecret: true, configured: has('GENIIS_WEBHOOK_SECRET', 'GENUIS_WEBHOOK_SECRET', 'GENIIS_BRIDGE_SECRET', 'GENUIS_BRIDGE_SECRET'), mirrorOf: 'GENUIS_SEO_WEBHOOK_SECRET', hintFr: 'Secret HMAC des webhooks GENIIS ↔ Genuis SEO.', hintEn: 'Webhook HMAC secret.' },
        { name: 'GENIIS_WEBHOOK_URL', required: false, isSecret: false, configured: has('GENIIS_WEBHOOK_URL', 'GENUIS_WEBHOOK_URL'), hintFr: 'URL webhook sortante vers GENIIS.', hintEn: 'Outbound webhook URL to GENIIS.' },
        { name: 'GENIIS_SSO_TTL_SECONDS', required: false, isSecret: false, configured: has('GENIIS_SSO_TTL_SECONDS'), hintFr: 'Durée de validité des tickets SSO à usage unique (défaut : 60 s).', hintEn: 'One-time SSO ticket TTL in seconds (default: 60s).' },
      ],
    },
    {
      id: 'core_server',
      titleFr: '4.3 Serveur, Sécurité OTP & Base Supabase (variables serveur Genuis SEO)',
      titleEn: '4.3 Server, OTP Security & Supabase Database (Genuis SEO server env vars)',
      descriptionFr: 'Clés fondamentales de CE serveur Genuis SEO : origine publique canonique, signature des sessions/embeds, chiffrement OTP, coffre admin et stockage persistant PostgreSQL/Supabase.',
      descriptionEn: 'Core environment settings for THIS Genuis SEO server: canonical URL, session/embed signing, OTP master secret, admin vault and Supabase/PostgreSQL persistence.',
      vars: [
        { name: 'APP_URL', required: true, isSecret: false, configured: has('APP_URL'), hintFr: 'URL publique canonique de Genuis SEO (sans / final).', hintEn: 'Canonical public Genuis SEO URL.' },
        { name: 'NODE_ENV', required: true, isSecret: false, configured: has('NODE_ENV'), hintFr: 'production en déploiement live.', hintEn: 'production on live deployment.' },
        { name: 'SESSION_SECRET', required: true, isSecret: true, configured: has('SESSION_SECRET', 'SESSION_SIGNING_SECRET'), hintFr: 'Clé de signature des sessions et des jetons d’embed WordPress.', hintEn: 'Signing secret for sessions and WP embed tokens.' },
        { name: 'OTP_MASTER_SECRET', required: true, isSecret: true, configured: has('OTP_MASTER_SECRET'), hintFr: 'Clé maître HMAC pour les codes OTP et les jetons coffre admin.', hintEn: 'HMAC master secret for OTP codes and admin vault tokens.' },
        { name: 'ADMIN_SERVERS_PASSCODE', required: false, isSecret: true, configured: has('ADMIN_SERVERS_PASSCODE'), hintFr: 'Mot de passe coffre Serveurs & Variables (prioritaire sur le mot de passe défini en UI).', hintEn: 'Vault passcode for Servers & Env Vars (overrides UI passcode).' },
        { name: 'ALLOW_OTP_SANDBOX', required: false, isSecret: false, configured: has('ALLOW_OTP_SANDBOX'), hintFr: 'Contrôle le mode aperçu OTP hors production (toujours coupé en prod).', hintEn: 'Controls non-prod OTP preview sandbox (always off in prod).' },
        { name: 'SUPABASE_URL', required: false, isSecret: false, configured: has('SUPABASE_URL'), hintFr: 'URL de votre projet Supabase.', hintEn: 'Supabase project URL.' },
        { name: 'SUPABASE_SERVICE_ROLE_KEY', required: false, isSecret: true, configured: has('SUPABASE_SERVICE_ROLE_KEY'), hintFr: 'Clé serveur Supabase (ne jamais exposer côté navigateur).', hintEn: 'Server-side Supabase service role key.' },
        { name: 'DATABASE_URL', required: false, isSecret: true, configured: has('DATABASE_URL'), hintFr: 'Connexion PostgreSQL directe pour migrations automatiques.', hintEn: 'Direct PostgreSQL URL for automatic migrations.' },
        { name: 'GENIUS_SEO_DATA_DIR', required: false, isSecret: false, configured: has('GENIUS_SEO_DATA_DIR'), hintFr: 'Dossier persistant de stockage local (si disque monté).', hintEn: 'Persistent local data directory.' },
        { name: 'RAW_EVENT_RETENTION_DAYS', required: false, isSecret: false, configured: has('RAW_EVENT_RETENTION_DAYS'), hintFr: 'Rétention des événements bruts (défaut : 7 jours).', hintEn: 'Raw event retention days (default: 7).' },
      ],
    },
    {
      id: 'storage_b2',
      titleFr: '4.4 Stockage Médias Backblaze B2 (variables serveur Genuis SEO)',
      titleEn: '4.4 Backblaze B2 Media Storage (Genuis SEO server env vars)',
      descriptionFr: 'Identifiants de stockage objet S3 Backblaze B2 utilisés par Genuis SEO pour sauvegarder les logos, captures d’audit et ressources médias optimisées.',
      descriptionEn: 'S3-compatible Backblaze B2 credentials used by Genuis SEO to store branding logos, audit visuals and optimized media assets.',
      vars: [
        { name: 'B2_BUCKET_NAME', required: false, isSecret: false, configured: has('B2_BUCKET_NAME'), hintFr: 'Nom du bucket Backblaze B2.', hintEn: 'Backblaze B2 bucket name.' },
        { name: 'B2_ENDPOINT', required: false, isSecret: false, configured: has('B2_ENDPOINT'), hintFr: 'Endpoint S3 Backblaze B2.', hintEn: 'Backblaze B2 S3 endpoint.' },
        { name: 'B2_REGION', required: false, isSecret: false, configured: has('B2_REGION'), hintFr: 'Région du bucket B2.', hintEn: 'B2 bucket region.' },
        { name: 'B2_KEY_ID', required: false, isSecret: true, configured: has('B2_KEY_ID'), hintFr: 'Key ID d’application B2.', hintEn: 'B2 application Key ID.' },
        { name: 'B2_APPLICATION_KEY', required: false, isSecret: true, configured: has('B2_APPLICATION_KEY'), hintFr: 'Clé secrète d’application B2.', hintEn: 'B2 application secret key.' },
        { name: 'B2_PUBLIC_CDN_URL', required: false, isSecret: false, configured: has('B2_PUBLIC_CDN_URL'), hintFr: 'Domaine CDN public optionnel (ex. Cloudflare).', hintEn: 'Optional public CDN URL.' },
      ],
    },
    {
      id: 'ai_oauth_pay_mail',
      titleFr: '4.5 IA, OAuth Google, Paiements & Email OTP (variables serveur Genuis SEO)',
      titleEn: '4.5 AI, Google OAuth, Payments & OTP Email (Genuis SEO server env vars)',
      descriptionFr: 'Clés API externes de CE serveur Genuis SEO : moteur Gemini, connecteurs Google (Search Console, Analytics, PageSpeed), passerelle de paiement FeexPay et envoi réel des e-mails OTP (Resend, Brevo ou SMTP).',
      descriptionEn: 'Third-party API credentials on THIS Genuis SEO server: Gemini AI, Google connectors (Search Console, Analytics, PageSpeed), FeexPay billing and real OTP email delivery (Resend, Brevo or SMTP).',
      vars: [
        { name: 'GEMINI_API_KEY', required: false, isSecret: true, configured: has('GEMINI_API_KEY'), hintFr: 'Clé serveur pour les analyses et optimisations IA.', hintEn: 'Server key for AI analyses.' },
        { name: 'GOOGLE_OAUTH_CLIENT_ID', required: false, isSecret: false, configured: has('GOOGLE_OAUTH_CLIENT_ID'), hintFr: 'OAuth Google (Search Console / Analytics).', hintEn: 'Google OAuth client ID.' },
        { name: 'GOOGLE_OAUTH_CLIENT_SECRET', required: false, isSecret: true, configured: has('GOOGLE_OAUTH_CLIENT_SECRET'), hintFr: 'Secret OAuth Google.', hintEn: 'Google OAuth client secret.' },
        { name: 'GOOGLE_PAGESPEED_API_KEY', required: false, isSecret: true, configured: has('GOOGLE_PAGESPEED_API_KEY', 'PSI_API_KEY'), hintFr: 'Clé API PageSpeed Insights.', hintEn: 'PageSpeed Insights API key.' },
        { name: 'FEEXPAY_API_KEY', required: false, isSecret: true, configured: has('FEEXPAY_API_KEY'), hintFr: 'Clé API serveur FeexPay.', hintEn: 'FeexPay server API key.' },
        { name: 'FEEXPAY_SHOP_ID', required: false, isSecret: false, configured: has('FEEXPAY_SHOP_ID'), hintFr: 'Identifiant boutique FeexPay.', hintEn: 'FeexPay shop ID.' },
        { name: 'FEEXPAY_WEBHOOK_SECRET', required: false, isSecret: true, configured: has('FEEXPAY_WEBHOOK_SECRET'), hintFr: 'Secret HMAC webhook FeexPay.', hintEn: 'FeexPay webhook secret.' },
        { name: 'RESEND_API_KEY', required: false, isSecret: true, configured: has('RESEND_API_KEY'), hintFr: 'Fournisseur email transactionnel Resend (recommandé pour OTP).', hintEn: 'Resend transactional email key (recommended for OTP).' },
        { name: 'BREVO_API_KEY', required: false, isSecret: true, configured: has('BREVO_API_KEY'), hintFr: 'Fournisseur email transactionnel Brevo (alternatif à Resend).', hintEn: 'Brevo transactional email key (alternative to Resend).' },
        { name: 'SMTP_HOST', required: false, isSecret: false, configured: has('SMTP_HOST'), hintFr: 'Hôte SMTP alternatif.', hintEn: 'Alternative SMTP host.' },
        { name: 'SMTP_PORT', required: false, isSecret: false, configured: has('SMTP_PORT'), hintFr: 'Port SMTP (ex. 587 ou 465).', hintEn: 'SMTP port (e.g. 587 or 465).' },
        { name: 'SMTP_SECURE', required: false, isSecret: false, configured: has('SMTP_SECURE'), hintFr: 'TLS direct (true pour le port 465).', hintEn: 'Direct TLS flag (true for port 465).' },
        { name: 'SMTP_USER', required: false, isSecret: false, configured: has('SMTP_USER'), hintFr: 'Utilisateur d’authentification SMTP.', hintEn: 'SMTP auth username.' },
        { name: 'SMTP_PASS', required: false, isSecret: true, configured: has('SMTP_PASS'), hintFr: 'Mot de passe SMTP.', hintEn: 'SMTP auth password.' },
        { name: 'SMTP_FROM', required: false, isSecret: false, configured: has('SMTP_FROM'), hintFr: 'Adresse expéditeur des e-mails OTP (ex. no-reply@domaine.com).', hintEn: 'Sender email address for OTP emails.' },
      ],
    },
  ];

  const envBlockTemplate = [
    `# === À copier dans les variables serveur de WhatsAds ===`,
    `FRONTEND_BRIDGE_ORIGIN=${effectiveAppUrl}`,
    `GENIIS_REDIRECT_URIS=${redirectUris}`,
    `GENIIS_OAUTH_CLIENT_ID=${specs.clientId}`,
    `GENIIS_OAUTH_CLIENT_SECRET=<RECUPERER_DANS_ADMIN_WHATSADS>`,
    `OAUTH_BRIDGE_JWT_SECRET=<CLE_ALEATOIRE_LONGUE_WHATSADS>`,
    `GENIIS_SEO_APP_URL=${effectiveAppUrl}`,
    `GENIIS_WEBHOOK_SECRET=<MEME_CLE_HMAC_QUE_WHATSADS_BRIDGE_SECRET>`,
    `GENIIS_WEBHOOK_URL=${whatsadsWebhookUrl}`,
    `GENIIS_ASSETS_WEBHOOK_URL=${whatsadsWebhookUrl}`,
    `GENIIS_REQUIRE_HMAC_ON_BEARER=false`,
    ``,
    `# === Miroir à définir dans les variables serveur de Genuis SEO (WhatsAds) ===`,
    `WHATSADS_URL=${whatsadsWebUrl}`,
    `WHATSADS_API_URL=${whatsadsApiUrl}`,
    `WHATSADS_CLIENT_ID=${specs.clientId}`,
    `WHATSADS_OAUTH_SECRET=<MEME_VALEUR_QUE_GENIIS_OAUTH_CLIENT_SECRET>`,
    `WHATSADS_BRIDGE_SECRET=<MEME_VALEUR_QUE_GENIIS_WEBHOOK_SECRET>`,
    `WHATSADS_WORKSPACE_EMBED=false`,
    `WHATSADS_SSO_TICKET_ENABLED=false`,
    ``,
    `# === À copier dans les variables serveur de GENIIS (Pont Bidirectionnel & Modal SSO) ===`,
    `GENUIS_SEO_BRIDGE_ENABLED=true`,
    `GENUIS_SEO_BASE_URL=${effectiveAppUrl}`,
    `GENUIS_SEO_BRIDGE_KEY_ID=${geniisKeyId}`,
    `GENUIS_SEO_BRIDGE_SECRET=<MEME_SECRET_HMAC_QUE_GENIIS_BRIDGE_SECRET>`,
    `GENUIS_SEO_WEBHOOK_SECRET=<SECRET_HMAC_WEBHOOKS>`,
    `GENUIS_SEO_ALLOWED_FRAME_ANCESTORS=${frameAncestorsList}`,
    ``,
    `# === Miroir à définir dans les variables serveur de Genuis SEO (GENIIS) ===`,
    `GENIIS_APP_URL=${geniisAppUrl || 'https://votre-domaine-geniis.example'}`,
    `GENIIS_BRIDGE_KEY_ID=${geniisKeyId}`,
    `GENIIS_BRIDGE_SECRET=<MEME_SECRET_HMAC_QUE_GENUIS_SEO_BRIDGE_SECRET>`,
    `GENIIS_ALLOWED_ORIGIN=${geniisAppUrl || 'https://votre-domaine-geniis.example'}`,
    `GENIIS_SSO_TTL_SECONDS=60`,
  ].join('\n');

  return res.json({
    ok: true,
    effectiveAppUrl,
    devOrigin,
    sharedOrigin,
    nodeEnv: process.env.NODE_ENV || 'development',
    region: process.env.RENDER_REGION || process.env.K_SERVICE || 'local',
    whatsadsConnectedFlag: whatsAdsBridgeService.isConfigured(),
    whatsadsWorkspaceEmbedEnabled: whatsAdsBridgeService.isWorkspaceEmbedEnabled(),
    whatsadsSsoTicketEnabled: whatsAdsBridgeService.isSsoTicketEnabled(),
    geniisConfigured: Boolean(geniisAppUrl && getGeniisBridgeSecret()),
    publicEndpoints: {
      whatsadsWebUrl,
      whatsadsApiUrl,
      oauthAuthorize: specs.authorizeEndpoint,
      oauthToken: specs.tokenEndpoint,
      oauthRevoke: specs.revokeEndpoint,
      oauthCallback: whatsadsCallbackUrl,
      whatsadsWebhookUrl,
      wpEmbedEndpoint,
      geniisEmbedEndpoint,
      geniisWpEmbedEndpoint,
      scopes: specs.scopes,
    },
    whatsadsRemoteVars,
    geniisRemoteVars,
    geniisEmbedContract,
    envGroups,
    envBlockTemplate,
  });
});

app.post('/api/admin/supabase/sync-all', requireApiActor('admin'), async (req, res) => {
  const excludeMedia = req.body?.excludeMedia !== false;
  const runMigrations = req.body?.runMigrations !== false;
  const preStatus = await store.getSupabaseManagementStatus();
  let migration: { ok: boolean; dbConfigured: boolean; newlyApplied: number; error?: string; skippedBecauseReady?: boolean } | undefined;

  if (runMigrations && preStatus.missingTablesCount > 0 && (process.env.DATABASE_URL || '').trim()) {
    migration = await ensureDatabaseMigrations();
    if (migration.ok) {
      await new Promise((r) => setTimeout(r, 700));
    }
  } else if (preStatus.missingTablesCount === 0) {
    store.setMigrationError(null);
    migration = {
      ok: true,
      dbConfigured: preStatus.databaseUrlConfigured,
      newlyApplied: 0,
      skippedBecauseReady: true,
    };
  }

  const sync = await store.syncAllDataWithoutMediaToSupabase({ excludeMedia });
  store.invalidateCache('bootstrap');
  const status = await store.getSupabaseManagementStatus();
  return res.json({
    ok: sync.ok,
    migration,
    sync,
    status,
    infrastructure: store.getInfrastructureMetrics(),
  });
});

app.post('/api/admin/supabase-migrations/run', requireApiActor('admin'), async (_req, res) => {
  const migration = await ensureDatabaseMigrations();
  if (!migration.ok) {
    const postStatus = await store.getSupabaseManagementStatus();
    if (postStatus.missingTablesCount === 0) {
      store.setMigrationError(null);
      const sync = await store.persistNow();
      return res.json({
        ok: sync.synced,
        migration: { ...migration, ok: true, skippedBecauseReady: true },
        sync,
        warning: `Les 14 tables sont déjà créées dans Supabase. Note DATABASE_URL : ${migration.error}`,
        infrastructure: store.getInfrastructureMetrics(),
      });
    }
    return res.status(migration.dbConfigured ? 500 : 400).json({
      ok: false,
      migration,
      error: migration.error || 'migration_failed',
    });
  }
  await new Promise((r) => setTimeout(r, 700));
  await store.initSupabaseSync();
  const sync = await store.persistNow();
  store.invalidateCache('bootstrap');
  return res.json({
    ok: sync.synced,
    migration,
    sync,
    infrastructure: store.getInfrastructureMetrics(),
  });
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
    const buffer = await generateWordPressPluginZip({
      siteKey,
      appUrl: getEffectiveAppUrl(req),
      whatsadsUrl: process.env.WHATSADS_URL || '',
      geniisUrl: getGeniisAppUrl(),
    });
    try {
      store.recordLifecycleEvent({
        product: 'wordpress_plugin',
        eventType: 'download',
        instanceId: siteKey ? `wp_dl_${siteKey.slice(0, 24)}` : `wp_dl_${crypto.randomBytes(4).toString('hex')}`,
        siteKey: siteKey?.slice(0, 100),
        pluginVersion: '1.1.0',
        language: String(req.headers['accept-language'] || '').slice(0, 5) || undefined,
        actionName: 'wp_plugin_download',
        source: 'server_download',
      });
    } catch {
      // never fail download on telemetry error
    }
    return sendVerifiedZipBuffer(res, buffer, 'genuis-seo-connector-1.1.0.zip');
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'zip_failed' });
  }
});

app.get('/api/sdk/laravel/download', requireApiActor('viewer'), async (req, res) => {
  try {
    const siteKey = typeof req.query.siteKey === 'string' ? req.query.siteKey : undefined;
    const buffer = await generateLaravelSdkZip({ siteKey, appUrl: getEffectiveAppUrl(req) });
    return sendVerifiedZipBuffer(res, buffer, 'genius-seo-laravel-sdk-1.0.0.zip');
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'laravel_zip_failed' });
  }
});

// ==============================================================================
// Genuis Fix Engine — 3-Tier Google-Compliant Repair, Shield & Expert Missions
// ==============================================================================
app.get('/api/fix-engine/guidelines', requireApiActor('viewer'), (_req, res) => {
  return res.json({ ok: true, guidelines: listAllGoogleGuidelines() });
});

app.get('/api/fix-engine/state', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const allowedIds = getActorAllowedSiteIds(req.actor);
  const requestedSiteId = typeof req.query.siteId === 'string' ? req.query.siteId : '';
  const fallbackId = allowedIds === null ? (store.getSites(false)[0]?.id || '') : (allowedIds[0] || '');
  const siteId = requestedSiteId || fallbackId;
  const dynamicServices = store.getPaidServices();
  const svcCopy = dynamicServices.find((s) => s.id === 'studio_copy');
  const svcVisual = dynamicServices.find((s) => s.id === 'studio_visual');
  const dynamicStudioCopy = svcCopy?.billingMode === 'included' ? 0 : svcCopy?.creditsCost ?? STUDIO_COPY_CREDITS;
  const dynamicStudioVisual = svcVisual?.billingMode === 'included' ? 0 : svcVisual?.creditsCost ?? STUDIO_VISUAL_CREDITS;
  const dynamicExpertScopes = EXPERT_SCOPE_CATALOG.map((sc) => {
    const svc = dynamicServices.find((s) => s.id === `expert_${sc.scope}`);
    if (!svc) return sc;
    return {
      ...sc,
      label: svc.labelFr.replace(/^Mission Expert\s*:\s*/i, '') || sc.label,
      description: svc.descriptionFr || sc.description,
      baseUsd: svc.billingMode === 'included' ? 0 : svc.priceUsd,
    };
  });

  if (!siteId) {
    return res.json({
      ok: true,
      siteId: '',
      items: [],
      baseline: null,
      regressions: [],
      experiments: [],
      expertMissions: [],
      studioAvailable: isStudioGenerationAvailable(),
      creditsBalance: store.getActorCreditsBalance(req.actor?.email),
      pricing: {
        standardAuto: 0,
        studioCopyCredits: dynamicStudioCopy,
        studioVisualCredits: dynamicStudioVisual,
        expertScopes: dynamicExpertScopes,
      },
      guidelinesCount: listAllGoogleGuidelines().length,
    });
  }
  if (!canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const latestAudit = store.getAudits(siteId)[0];
  const siteRecord = store.getSiteById(siteId);
  const baseline = store.getFixBaseline(siteId);
  const regressions = detectBaselineRegressions(baseline, latestAudit);
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  const rawExpertMissions = isAdmin && req.query.allMissions === 'true'
    ? store.getExpertMissions()
    : store.getExpertMissions(siteId);
  const expertMissions = rawExpertMissions.map(sanitizeExpertMissionForClient);

  const wpLifecycle = store.getLifecycleAnalytics('wordpress_plugin', { days: 7 });
  const normHost = (siteRecord?.normalizedDomain || '').toLowerCase().replace(/^www\./, '');
  const hasWpActive = Boolean(
    siteRecord?.wpBridgeSecretConfigured ||
      wpLifecycle.instances.some(
        (inst) =>
          inst.status === 'active' &&
          ((siteRecord?.genuisSiteKey && inst.siteKey === siteRecord.genuisSiteKey) ||
            (normHost && (inst.siteDomain || '').toLowerCase().replace(/^www\./, '') === normHost))
      )
  );
  const hasLiveConnector = Boolean(hasWpActive || siteRecord?.trackingStatus === 'tracking_active');
  const activePricingMatrix = store.getPricingMatrix();
  const isAgencyActor = req.actor?.role === 'agency';
  const enrichedItems = store.getFixItems(siteId).map((item) =>
    enrichFixItemMetadata(item, { hasLiveConnector, matrix: activePricingMatrix, isAgency: isAgencyActor })
  );

  return res.json({
    ok: true,
    siteId,
    items: enrichedItems,
    baseline,
    regressions,
    experiments: store.getTitleExperiments(siteId),
    expertMissions,
    studioAvailable: isStudioGenerationAvailable(),
    hasLiveConnector,
    creditsBalance: store.getActorCreditsBalance(req.actor?.email),
    pricing: {
      standardAuto: 0,
      studioCopyCredits: dynamicStudioCopy,
      studioVisualCredits: dynamicStudioVisual,
      expertScopes: dynamicExpertScopes,
    },
    guidelinesCount: listAllGoogleGuidelines().length,
  });
});

app.post('/api/fix-engine/ensure-issue-fix', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const issueId = String(req.body?.issueId || '');
  if (!siteId || !issueId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const existing = store.getFixItems(siteId).find((f) => f.issueId === issueId);
  if (existing) {
    return res.json({ ok: true, item: enrichFixItemMetadata(existing, { hasLiveConnector: Boolean(site.wpBridgeSecretConfigured || site.trackingStatus === 'tracking_active') }) });
  }

  const audits = store.getAudits(siteId);
  const latestAudit = audits[0];
  let matchedIssue = latestAudit?.issues.find((i) => i.id === issueId);
  if (!matchedIssue) {
    for (const a of audits) {
      const found = a.issues.find((i) => i.id === issueId);
      if (found) {
        matchedIssue = found;
        break;
      }
    }
  }
  if (!matchedIssue) return res.status(404).json({ ok: false, error: 'issue_not_found' });

  const built = buildFixItemForSingleIssue(site, latestAudit, matchedIssue);
  store.mergeGeneratedFixItems(siteId, [built]);
  const stored = store.getFixItems(siteId).find((f) => f.issueId === issueId) || built;
  return res.json({
    ok: true,
    item: enrichFixItemMetadata(stored, { hasLiveConnector: Boolean(site.wpBridgeSecretConfigured || site.trackingStatus === 'tracking_active') }),
  });
});

app.post('/api/fix-engine/generate-standard', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const latestAudit = store.getAudits(siteId)[0];
  if (!latestAudit) return res.status(400).json({ ok: false, error: 'no_audit_found' });

  const generated = generateStandardFixesFromAudit(site, latestAudit);
  const items = store.mergeGeneratedFixItems(siteId, generated);
  return res.json({ ok: true, generatedCount: generated.length, items });
});

app.post('/api/fix-engine/generate-studio', requireApiActor('editor'), requireModulePermission('audits'), async (req: AuthenticatedRequest, res) => {
  const itemId = String(req.body?.itemId || '');
  const includeVisual = Boolean(req.body?.includeVisual);
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  const item = store.getFixItemById(itemId);
  if (!item) return res.status(404).json({ ok: false, error: 'fix_item_not_found' });
  if (!canActorAccessSite(req.actor, item.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  if (!isStudioGenerationAvailable()) {
    return res.status(503).json({
      ok: false,
      error: 'studio_unavailable',
      message:
        lang === 'fr'
          ? 'Le Studio Éditorial & Visuel avancé n’est pas encore activé sur ce serveur. Utilisez le Palier 1 (gratuit) ou confiez la page à un Expert.'
          : 'The Advanced Editorial & Visual Studio is not enabled on this server yet. Use Tier 1 (included) or escalate to an Expert.',
    });
  }
  const site = store.getSiteById(item.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });

  const dynamicIssuePricing = computePerIssuePricing({
    category: item.category,
    severity: item.severity,
    title: item.title,
    matrix: store.getPricingMatrix(),
    isAgency: req.actor?.role === 'agency',
    feasibilityMode: item.feasibilityMode,
  });
  const cost = includeVisual ? dynamicIssuePricing.aiVisualCredits : dynamicIssuePricing.aiCredits;
  if (store.getActorCreditsBalance(req.actor?.email) < cost) {
    return res.status(402).json({ ok: false, error: 'insufficient_credits', requiredCredits: cost });
  }

  const tx = store.chargeCredits(`Optimisation Studio : ${item.fieldLabel}`, cost, 'editorial_studio', req.actor?.email);
  try {
    const keywords = store.getKeywords(site.id).slice(0, 6).map((k) => k.term);
    const result = await generateStudioFixVariants({
      siteName: site.siteName,
      domain: site.normalizedDomain,
      targetUrl: item.targetUrl,
      category: item.category,
      fieldLabel: item.fieldLabel,
      currentValue: item.beforeValue,
      guidelineTitle: item.guideline.title,
      guidelineRequirement: item.guideline.requirement,
      keywords,
      lang,
    });
    const firstVar = result.variants[0];
    const nextAfter = firstVar?.title
      ? `<title>${firstVar.title}</title>${firstVar.metaDescription ? `\n<meta name="description" content="${firstVar.metaDescription}" />` : ''}`
      : firstVar?.metaDescription
        ? `<meta name="description" content="${firstVar.metaDescription}" />`
        : firstVar?.altText || firstVar?.contentSnippet || item.afterValue;

    let visualAssetId: string | undefined;
    let visualAssetUrl: string | undefined;
    if (includeVisual && result.visualBrief) {
      const rendered = await generateSeoVisualWebpBuffer({
        siteName: site.siteName,
        domain: site.normalizedDomain,
        headline: firstVar?.title || item.title,
        subtitle: firstVar?.metaDescription || result.visualBrief.recommendedAlt,
      });
      if (rendered) {
        const org = store.getOrganization();
        const filename = sanitizeFilename(
          (result.visualBrief.recommendedFilename || `seo-cover-${site.normalizedDomain}`).replace(/\.[^.]+$/, '') + '.webp'
        );
        const sha256Hash = crypto.createHash('sha256').update(rendered.buffer).digest('hex');
        const uploaded = await uploadBufferToB2({
          organizationId: org.id,
          siteId: site.id,
          filename,
          mimeType: rendered.mimeType,
          buffer: rendered.buffer,
        });
        const registered = store.registerB2Asset({
          organizationId: org.id,
          siteId: site.id,
          b2Bucket: uploaded.bucket,
          b2ObjectKey: uploaded.objectKey,
          filename,
          mimeType: rendered.mimeType,
          mediaKind: 'image',
          classification: 'informative',
          isPublic: true,
          sizeBytes: rendered.buffer.length,
          originalSizeBytes: rendered.buffer.length,
          compressionSavedPct: 0,
          sha256Hash,
          altText: result.visualBrief.recommendedAlt || firstVar?.altText || site.siteName,
          dimensions: rendered.dimensions,
          webpAvailable: true,
          schemaJsonLd: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'ImageObject',
            name: filename,
            description: result.visualBrief.recommendedAlt || site.siteName,
            encodingFormat: 'image/webp',
          }),
          seoStatus: 'optimized',
        });
        visualAssetId = registered.id;
        visualAssetUrl = `/api/storage/b2/public/${encodeURIComponent(registered.id)}`;
      }
    }

    const updated = store.updateFixItem(item.id, {
      tier: 'studio_advanced',
      creditCost: cost,
      variants: result.variants,
      selectedVariantId: firstVar?.id,
      afterValue: nextAfter,
      visualBrief: result.visualBrief,
      ...(visualAssetId ? { visualAssetId, visualAssetUrl } : {}),
      sourceLabel: 'Studio Éditorial & Visuel (conforme Google)',
    });
    return res.json({
      ok: true,
      item: updated,
      creditsCharged: cost,
      creditsBalance: store.getActorCreditsBalance(req.actor?.email),
    });
  } catch (err) {
    store.refundCredits(tx.id, req.actor?.email);
    console.warn('[fix-engine] studio generation failed, refunded:', err instanceof Error ? err.message : String(err));
    return res.status(502).json({
      ok: false,
      error: 'studio_generation_failed',
      message: 'La génération a échoué — aucun crédit n’a été débité.',
    });
  }
});

app.post('/api/fix-engine/items/:id/select-variant', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const item = store.getFixItemById(req.params.id);
  if (!item) return res.status(404).json({ ok: false, error: 'fix_item_not_found' });
  if (!canActorAccessSite(req.actor, item.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const variantId = String(req.body?.variantId || '');
  const chosen = (item.variants || []).find((v) => v.id === variantId);
  if (!chosen) return res.status(404).json({ ok: false, error: 'variant_not_found' });

  const nextAfter = chosen.title
    ? `<title>${chosen.title}</title>${chosen.metaDescription ? `\n<meta name="description" content="${chosen.metaDescription}" />` : ''}`
    : chosen.metaDescription
      ? `<meta name="description" content="${chosen.metaDescription}" />`
      : chosen.altText || chosen.contentSnippet || item.afterValue;

  const updated = store.updateFixItem(item.id, { selectedVariantId: chosen.id, afterValue: nextAfter });
  return res.json({ ok: true, item: updated });
});

app.post('/api/fix-engine/batch-ai', requireApiActor('editor'), requireModulePermission('audits'), async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const itemIds = Array.isArray(req.body?.itemIds) ? req.body.itemIds.map(String).slice(0, 15) : [];
  const includeVisual = Boolean(req.body?.includeVisual);
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (itemIds.length === 0) {
    return res.status(400).json({ ok: false, error: 'no_items_selected' });
  }

  const targetItems: FixItemRecord[] = (itemIds as string[])
    .map((id: string) => store.getFixItemById(id))
    .filter((i: FixItemRecord | undefined): i is FixItemRecord => Boolean(i && i.siteId === siteId));
  if (targetItems.length === 0) {
    return res.status(404).json({ ok: false, error: 'fix_items_not_found' });
  }

  if (!isStudioGenerationAvailable()) {
    return res.status(503).json({
      ok: false,
      error: 'studio_unavailable',
      message:
        lang === 'fr'
          ? 'L’Expert IA n’est pas encore activé sur ce serveur. Aucun crédit n’a été débité — utilisez la correction simple (0 cr.) ou l’Expert humain.'
          : 'AI Expert is not enabled on this server yet. No credits charged — use Simple Fix (0 cr.) or Human Expert.',
    });
  }

  const activePricingMatrix = store.getPricingMatrix();
  const isAgencyActor = req.actor?.role === 'agency';
  const totalCost = targetItems.reduce((sum: number, it: FixItemRecord) => {
    const p = computePerIssuePricing({
      category: it.category,
      severity: it.severity,
      title: it.title,
      matrix: activePricingMatrix,
      isAgency: isAgencyActor,
      feasibilityMode: it.feasibilityMode,
    });
    return sum + (includeVisual ? p.aiVisualCredits : p.aiCredits);
  }, 0);

  if (store.getActorCreditsBalance(req.actor?.email) < totalCost) {
    return res.status(402).json({
      ok: false,
      error: 'insufficient_credits',
      requiredCredits: totalCost,
      message:
        lang === 'fr'
          ? `Solde insuffisant : ${totalCost} crédits requis pour ces ${targetItems.length} corrections.`
          : `Insufficient credits: ${totalCost} credits required for ${targetItems.length} fixes.`,
    });
  }

  const keywords = store.getKeywords(site.id).slice(0, 6).map((k) => k.term);
  const updatedItems = [];
  let creditsCharged = 0;

  for (const item of targetItems) {
    const p = computePerIssuePricing({
      category: item.category,
      severity: item.severity,
      title: item.title,
      matrix: activePricingMatrix,
      isAgency: isAgencyActor,
      feasibilityMode: item.feasibilityMode,
    });
    const unitCost = includeVisual ? p.aiVisualCredits : p.aiCredits;
    const tx = store.chargeCredits(`Expert IA lot : ${item.fieldLabel}`, unitCost, 'editorial_studio', req.actor?.email);
    try {
      const result = await generateStudioFixVariants({
        siteName: site.siteName,
        domain: site.normalizedDomain,
        targetUrl: item.targetUrl,
        category: item.category,
        fieldLabel: item.fieldLabel,
        currentValue: item.beforeValue,
        guidelineTitle: item.guideline.title,
        guidelineRequirement: item.guideline.requirement,
        keywords,
        lang,
      });
      const firstVar = result.variants[0];
      const nextAfter = firstVar?.title
        ? `<title>${firstVar.title}</title>${firstVar.metaDescription ? `\n<meta name="description" content="${firstVar.metaDescription}" />` : ''}`
        : firstVar?.metaDescription
          ? `<meta name="description" content="${firstVar.metaDescription}" />`
          : firstVar?.altText || firstVar?.contentSnippet || item.afterValue;
      const updated = store.updateFixItem(item.id, {
        tier: 'studio_advanced',
        creditCost: unitCost,
        variants: result.variants,
        selectedVariantId: firstVar?.id,
        afterValue: nextAfter,
        visualBrief: result.visualBrief,
        sourceLabel: 'Expert IA Google-conforme',
      });
      creditsCharged += unitCost;
      const hasLiveConnector = Boolean(site.wpBridgeSecretConfigured || site.trackingStatus === 'tracking_active');
      if (updated) updatedItems.push(enrichFixItemMetadata(updated, { hasLiveConnector, matrix: activePricingMatrix, isAgency: isAgencyActor }));
    } catch {
      store.refundCredits(tx.id, req.actor?.email);
    }
  }

  return res.json({
    ok: true,
    processedCount: updatedItems.length,
    items: updatedItems,
    creditsCharged,
    creditsBalance: store.getActorCreditsBalance(req.actor?.email),
  });
});

app.post('/api/fix-engine/verify-live', requireApiActor('editor'), requireModulePermission('audits'), async (req: AuthenticatedRequest, res) => {
  const itemId = String(req.body?.itemId || '');
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  const item = store.getFixItemById(itemId);
  if (!item) return res.status(404).json({ ok: false, error: 'fix_item_not_found' });
  if (!canActorAccessSite(req.actor, item.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }

  const safeTarget = await validateSafePublicUrl(item.targetUrl, { resolveDns: true });
  if (!safeTarget.ok || !safeTarget.normalizedUrl) {
    return res.status(400).json({ ok: false, error: safeTarget.reason || 'unsafe_target_url' });
  }

  const checkedAt = new Date().toISOString();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7500);
  try {
    const response = await fetch(safeTarget.normalizedUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GenuisSEO-Verifier/1.0)',
        Accept: 'text/html,application/xhtml+xml,application/xml,text/plain;q=0.9,*/*;q=0.8',
      },
    });
    const rawText = (await response.text()).slice(0, 380_000);
    const httpStatus = response.status;
    let detected = false;
    let observedValue = '';
    let detail = '';

    if (item.category === 'title_meta') {
      const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const descMatch =
        rawText.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i) ||
        rawText.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i);
      const liveTitle = titleMatch?.[1]?.replace(/\s+/g, ' ').trim() || '';
      const liveDesc = descMatch?.[1]?.replace(/\s+/g, ' ').trim() || '';
      observedValue = liveTitle || liveDesc || '(vide)';
      detected = Boolean(
        (liveTitle && liveTitle.length >= 20 && liveTitle.length <= 65) ||
          (liveDesc && liveDesc.length >= 70 && liveDesc.length <= 165)
      );
      detail = detected
        ? lang === 'fr'
          ? `Balise détectée en direct (HTTP ${httpStatus}) : « ${observedValue.slice(0, 90)} ».`
          : `Live tag detected (HTTP ${httpStatus}): "${observedValue.slice(0, 90)}".`
        : lang === 'fr'
          ? `HTTP ${httpStatus} : la balise en production reste hors plage optimale (« ${observedValue.slice(0, 80)} »).`
          : `HTTP ${httpStatus}: live tag is still outside optimal bounds.`;
    } else if (item.category === 'canonical_index') {
      const canMatch = rawText.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
      observedValue = canMatch?.[1] || '(absente)';
      detected = Boolean(canMatch?.[1] && /^https:\/\//i.test(canMatch[1]));
      detail = detected
        ? lang === 'fr'
          ? `Canonique HTTPS détectée : ${observedValue}`
          : `HTTPS canonical verified: ${observedValue}`
        : lang === 'fr'
          ? `HTTP ${httpStatus} : aucune balise canonical HTTPS absolue détectée sur cette URL.`
          : `HTTP ${httpStatus}: no absolute HTTPS canonical found.`;
    } else if (item.category === 'structured_data') {
      const hasJsonLd = /application\/ld\+json/i.test(rawText);
      const hasOg = /property=["']og:title["']/i.test(rawText);
      detected = hasJsonLd || hasOg;
      observedValue = hasJsonLd ? 'JSON-LD détecté' : hasOg ? 'OpenGraph détecté' : 'Absent';
      detail = detected
        ? lang === 'fr'
          ? `${observedValue} en direct sur la page (HTTP ${httpStatus}).`
          : `${observedValue} verified live (HTTP ${httpStatus}).`
        : lang === 'fr'
          ? `Aucun bloc JSON-LD ou OpenGraph détecté en direct (HTTP ${httpStatus}).`
          : `No live JSON-LD or OpenGraph detected (HTTP ${httpStatus}).`;
    } else if (item.category === 'security_headers') {
      const hsts = response.headers.get('strict-transport-security');
      const xcto = response.headers.get('x-content-type-options');
      detected = Boolean(hsts && xcto);
      observedValue = `HSTS=${hsts ? 'OK' : 'absent'} · nosniff=${xcto ? 'OK' : 'absent'}`;
      detail = detected
        ? `En-têtes confirmés en direct (${observedValue}).`
        : `En-têtes encore incomplets en production (${observedValue}).`;
    } else if (item.category === 'crawl_redirects') {
      detected = httpStatus >= 200 && httpStatus < 400 && (/<urlset/i.test(rawText) || /User-agent:/i.test(rawText) || response.redirected);
      observedValue = `HTTP ${httpStatus}${response.redirected ? ` → ${response.url}` : ''}`;
      detail = detected
        ? `Réponse confirmée en direct : ${observedValue}`
        : `Vérification en direct (${observedValue}) — ressource non conforme ou absente.`;
    } else {
      const hasViewport = /name=["']viewport["']/i.test(rawText);
      detected = httpStatus >= 200 && httpStatus < 400 && hasViewport;
      observedValue = `HTTP ${httpStatus}`;
      detail = detected
        ? `Page accessible en direct (${observedValue}) et signal technique détecté.`
        : `HTTP ${httpStatus} — mise à jour non encore détectée sur la page publique.`;
    }

    const verification = {
      status: detected ? ('verified_live' as const) : ('not_detected_yet' as const),
      checkedAt,
      httpStatus,
      detail,
      observedValue: observedValue.slice(0, 180),
    };
    const updated = store.updateFixItem(item.id, { liveVerification: verification });
    const vSite = store.getSiteById(item.siteId);
    const vConn = Boolean(vSite?.wpBridgeSecretConfigured || vSite?.trackingStatus === 'tracking_active');
    return res.json({
      ok: true,
      item: updated ? enrichFixItemMetadata(updated, { hasLiveConnector: vConn, matrix: store.getPricingMatrix(), isAgency: req.actor?.role === 'agency' }) : updated,
      verification,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'fetch_failed';
    const verification = {
      status: 'unreachable' as const,
      checkedAt,
      httpStatus: null,
      detail:
        lang === 'fr'
          ? `Site inaccessible depuis ce serveur de contrôle (${msg}). Vérifiez que l’URL publique répond sans blocage pare-feu.`
          : `Public URL unreachable from verifier (${msg}).`,
    };
    const updated = store.updateFixItem(item.id, { liveVerification: verification });
    const vSite = store.getSiteById(item.siteId);
    const vConn = Boolean(vSite?.wpBridgeSecretConfigured || vSite?.trackingStatus === 'tracking_active');
    return res.json({
      ok: true,
      item: updated ? enrichFixItemMetadata(updated, { hasLiveConnector: vConn, matrix: store.getPricingMatrix(), isAgency: req.actor?.role === 'agency' }) : updated,
      verification,
    });
  } finally {
    clearTimeout(timer);
  }
});

app.post('/api/fix-engine/items/:id/apply', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const item = store.getFixItemById(req.params.id);
  if (!item) return res.status(404).json({ ok: false, error: 'fix_item_not_found' });
  if (!canActorAccessSite(req.actor, item.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const customAfter = typeof req.body?.customAfterValue === 'string' ? req.body.customAfterValue.slice(0, 4000) : undefined;
  const effectiveAfter = (customAfter ?? item.afterValue).trim();

  const moderation = evaluateFixLiveModeration({
    category: item.category,
    fieldLabel: item.fieldLabel,
    beforeValue: item.beforeValue,
    afterValue: effectiveAfter,
    lang: req.body?.lang === 'en' ? 'en' : 'fr',
  });
  if (!moderation.canApply) {
    const blocker = moderation.checks.find((c) => c.status === 'fail');
    return res.status(400).json({
      ok: false,
      error: 'moderation_blocked',
      message: blocker ? `${blocker.label} : ${blocker.detail}` : 'Correction bloquée par la modération Google.',
      moderation,
    });
  }

  const updated = store.updateFixItem(item.id, {
    status: 'applied',
    afterValue: effectiveAfter,
    appliedAt: new Date().toISOString(),
  });
  if (item.issueId) {
    store.updateIssueFixStatus(item.issueId, 'applied', req.actor?.email || 'editor');
  } else {
    const site = store.getSiteById(item.siteId);
    store.createSeoDiffGuard({
      siteId: item.siteId,
      issueId: item.id,
      changeType:
        item.category === 'structured_data'
          ? 'schema'
          : item.category === 'title_meta'
            ? 'title'
            : 'content',
      targetUrl: item.targetUrl,
      summary: item.title,
      beforeSnapshot: item.beforeValue,
      afterSnapshot: effectiveAfter,
      preWindowVisitors: site?.monthlyVisitors || 0,
    });
  }
  const site = store.recalculateSiteMetricsFromFixEngine(item.siteId);
  const hasLiveConn = Boolean(site?.wpBridgeSecretConfigured || site?.trackingStatus === 'tracking_active');
  store.flushSupabaseNow();
  return res.json({
    ok: true,
    item: updated ? enrichFixItemMetadata(updated, { hasLiveConnector: hasLiveConn, matrix: store.getPricingMatrix(), isAgency: req.actor?.role === 'agency' }) : updated,
    site,
    moderation,
  });
});

app.post('/api/fix-engine/items/:id/rollback', requireApiActor('editor'), requireModulePermission('audits'), async (req: AuthenticatedRequest, res) => {
  const item = store.getFixItemById(req.params.id);
  if (!item) return res.status(404).json({ ok: false, error: 'fix_item_not_found' });
  if (!canActorAccessSite(req.actor, item.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const updated = store.updateFixItem(item.id, {
    status: 'rolled_back',
    rolledBackAt: new Date().toISOString(),
  });
  if (item.issueId) {
    store.updateIssueFixStatus(item.issueId, 'rolled_back', req.actor?.email || 'editor');
  }
  const guard = store
    .getSeoDiffGuards(item.siteId)
    .find((g) => g.status !== 'rolled_back' && (g.issueId === item.issueId || g.issueId === item.id || (g.summary === item.title && g.targetUrl === item.targetUrl)));
  let wpRollback: { wordpressSyncStatus: 'delivered' | 'not_configured' | 'failed'; wordpressSyncDetail: string } | null = null;
  if (guard) {
    store.rollbackSeoDiffGuard(guard.id);
    wpRollback = await dispatchWordPressRollback(item.siteId, guard.id);
  }
  const site = store.recalculateSiteMetricsFromFixEngine(item.siteId);
  store.flushSupabaseNow();
  return res.json({ ok: true, item: updated, site, ...(wpRollback || {}) });
});

app.post('/api/fix-engine/batch-apply', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const itemIds = Array.isArray(req.body?.itemIds) ? req.body.itemIds.map(String).slice(0, 20) : [];
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const applied: string[] = [];
  const moderationBlocked: Array<{ id: string; title: string; reason: string }> = [];
  const siteObj = store.getSiteById(siteId);
  for (const id of itemIds) {
    const item = store.getFixItemById(id);
    if (!item || item.siteId !== siteId || item.status === 'applied') continue;
    const moderation = evaluateFixLiveModeration({
      category: item.category,
      fieldLabel: item.fieldLabel,
      beforeValue: item.beforeValue,
      afterValue: String(item.afterValue || '').trim(),
      lang,
    });
    if (!moderation.canApply) {
      const blocker = moderation.checks.find((c) => c.status === 'fail');
      moderationBlocked.push({
        id: item.id,
        title: item.title,
        reason: blocker ? `${blocker.label} : ${blocker.detail}` : 'Correction bloquée par la modération.',
      });
      continue;
    }
    store.updateFixItem(id, { status: 'applied', appliedAt: new Date().toISOString() });
    if (item.issueId) {
      store.updateIssueFixStatus(item.issueId, 'applied', req.actor?.email || 'editor');
    } else {
      store.createSeoDiffGuard({
        siteId: item.siteId,
        issueId: item.id,
        changeType:
          item.category === 'structured_data'
            ? 'schema'
            : item.category === 'title_meta'
              ? 'title'
              : 'content',
        targetUrl: item.targetUrl,
        summary: item.title,
        beforeSnapshot: item.beforeValue,
        afterSnapshot: item.afterValue,
        preWindowVisitors: siteObj?.monthlyVisitors || 0,
      });
    }
    applied.push(id);
  }
  const site = applied.length > 0 ? store.recalculateSiteMetricsFromFixEngine(siteId) : siteObj;
  if (applied.length > 0) store.flushSupabaseNow();
  return res.json({
    ok: true,
    appliedCount: applied.length,
    appliedIds: applied,
    blockedCount: moderationBlocked.length,
    moderationBlocked,
    site,
  });
});

app.post('/api/fix-engine/baseline', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(siteId);
  const latestAudit = store.getAudits(siteId)[0];
  if (!site || !latestAudit) return res.status(400).json({ ok: false, error: 'no_audit_found' });
  const baseline = store.saveFixBaseline(buildBaselineFromAudit(site, latestAudit, req.actor?.email || 'user'));
  return res.json({ ok: true, baseline, regressions: [] });
});

app.post('/api/fix-engine/experiments', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    targetUrl: z.string().min(1).max(300),
    variantA: z.string().min(5).max(110),
    variantB: z.string().min(5).max(110),
    durationDays: z.number().int().min(7).max(28).default(14),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_experiment' });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const now = new Date();
  const ends = new Date(now.getTime() + parsed.data.durationDays * 86_400_000);
  const created = store.createTitleExperiment({
    id: `exp_${crypto.randomBytes(4).toString('hex')}`,
    siteId: parsed.data.siteId,
    targetUrl: parsed.data.targetUrl,
    variantA: parsed.data.variantA.trim(),
    variantB: parsed.data.variantB.trim(),
    durationDays: parsed.data.durationDays,
    status: 'running_a',
    clicksA: 0,
    impressionsA: 0,
    clicksB: 0,
    impressionsB: 0,
    startedAt: now.toISOString(),
    endsAt: ends.toISOString(),
    updatedAt: now.toISOString(),
  });
  return res.status(201).json({ ok: true, experiment: created });
});

app.patch('/api/fix-engine/experiments/:id', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const existing = store.getTitleExperiments().find((e) => e.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'experiment_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const allowedStatus = ['running_a', 'running_b', 'completed', 'rolled_back'] as const;
  const nextStatus = allowedStatus.includes(req.body?.status) ? req.body.status : existing.status;
  const clicksA = typeof req.body?.clicksA === 'number' ? Math.max(0, Math.round(req.body.clicksA)) : existing.clicksA;
  const impressionsA = typeof req.body?.impressionsA === 'number' ? Math.max(0, Math.round(req.body.impressionsA)) : existing.impressionsA;
  const clicksB = typeof req.body?.clicksB === 'number' ? Math.max(0, Math.round(req.body.clicksB)) : existing.clicksB;
  const impressionsB = typeof req.body?.impressionsB === 'number' ? Math.max(0, Math.round(req.body.impressionsB)) : existing.impressionsB;

  let winner = existing.winner;
  if (nextStatus === 'completed') {
    const ctrA = impressionsA > 0 ? clicksA / impressionsA : 0;
    const ctrB = impressionsB > 0 ? clicksB / impressionsB : 0;
    winner = ctrA > ctrB ? 'A' : ctrB > ctrA ? 'B' : 'tie';
  }
  const updated = store.updateTitleExperiment(existing.id, {
    status: nextStatus,
    clicksA,
    impressionsA,
    clicksB,
    impressionsB,
    winner,
  });
  return res.json({ ok: true, experiment: updated });
});

app.post('/api/fix-engine/expert-missions', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    siteId: z.string().min(1),
    scope: z.enum(['technical_urgency', 'editorial_refonte', 'ecommerce_pack', 'full_audit_remediation']).default('technical_urgency'),
    issueIds: z.array(z.string()).max(60).default([]),
    fixIds: z.array(z.string()).max(60).default([]),
    note: z.string().max(1500).optional(),
    accessVault: z
      .object({
        channels: z.array(z.string().max(40)).max(6).default([]),
        loginUrl: z.string().max(300).optional(),
        username: z.string().max(160).optional(),
        secret: z.string().max(600).optional(),
        extraNotes: z.string().max(1000).optional(),
        tempAccountConfirmed: z.boolean().optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_mission_request' });
  if (!canActorAccessSite(req.actor, parsed.data.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const site = store.getSiteById(parsed.data.siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const latestAudit = store.getAudits(site.id)[0];
  const auditIssues = latestAudit?.issues || [];
  const siteFixes = store.getFixItems(site.id);

  const selectedFixes = parsed.data.fixIds.length > 0
    ? siteFixes.filter((f) => parsed.data.fixIds.includes(f.id))
    : [];
  const combinedIssueIds = Array.from(
    new Set([
      ...parsed.data.issueIds,
      ...selectedFixes.map((f) => f.issueId).filter((x): x is string => Boolean(x)),
    ])
  );
  const selectedIssues = combinedIssueIds.length > 0
    ? auditIssues.filter((i) => combinedIssueIds.includes(i.id))
    : selectedFixes.length > 0
      ? []
      : auditIssues;

  const isCustomBatch = parsed.data.fixIds.length > 0 || parsed.data.issueIds.length > 0;
  let quotedPriceUsd = 0;
  let scopeLabel = '';
  let estimatedDeliveryDays = 2;
  let criticalCount = 0;
  let issuesCount = 0;

  if (isCustomBatch) {
    const itemized = calculateItemizedExpertQuote(parsed.data.scope, selectedFixes, selectedIssues, {
      matrix: store.getPricingMatrix(),
      isAgency: req.actor?.role === 'agency',
    });
    quotedPriceUsd = itemized.quotedPriceUsd;
    scopeLabel = itemized.scopeLabel;
    estimatedDeliveryDays = itemized.estimatedDeliveryDays;
    criticalCount = itemized.criticalCount;
    issuesCount = itemized.issuesCount;
  } else {
    criticalCount = selectedIssues.filter((i) => i.severity === 'critical').length;
    issuesCount = selectedIssues.length;
    const baseQuote = calculateExpertQuote(parsed.data.scope, criticalCount, issuesCount);
    const adminSvc = store.getPaidServiceById(`expert_${parsed.data.scope}`);
    const dynamicBaseUsd = adminSvc
      ? adminSvc.billingMode === 'included'
        ? 0
        : adminSvc.priceUsd
      : EXPERT_SCOPE_CATALOG.find((s) => s.scope === parsed.data.scope)?.baseUsd ?? baseQuote.quotedPriceUsd;
    const originalBaseUsd = EXPERT_SCOPE_CATALOG.find((s) => s.scope === parsed.data.scope)?.baseUsd ?? 0;
    quotedPriceUsd = Math.max(0, Math.round(dynamicBaseUsd + Math.max(0, baseQuote.quotedPriceUsd - originalBaseUsd)));
    scopeLabel = adminSvc ? adminSvc.labelFr.replace(/^Mission Expert\s*:\s*/i, '') || baseQuote.scopeLabel : baseQuote.scopeLabel;
    estimatedDeliveryDays = baseQuote.estimatedDeliveryDays;
  }

  const now = new Date().toISOString();
  const followUp = new Date(Date.now() + (estimatedDeliveryDays + 30) * 86_400_000).toISOString();
  const missionId = `msn_${crypto.randomBytes(4).toString('hex')}`;

  // Encrypt submitted temporary site credentials before persistence; never expose ciphertext to client responses.
  let accessVaultEncrypted: string | undefined;
  let accessVaultSummary: ExpertMissionRecord['accessVaultSummary'];
  const v = parsed.data.accessVault;
  if (v && (v.channels.length > 0 || v.loginUrl?.trim() || v.username?.trim() || v.secret?.trim() || v.extraNotes?.trim())) {
    const cleanUrl = (v.loginUrl || '').trim();
    let loginUrlHost = '';
    if (cleanUrl) {
      try {
        loginUrlHost = new URL(/^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`).host;
      } catch {
        loginUrlHost = cleanUrl.slice(0, 48);
      }
    }
    const cleanUser = (v.username || '').trim();
    const maskedUsername = cleanUser
      ? cleanUser.length <= 3
        ? '***'
        : `${cleanUser.slice(0, 2)}***${cleanUser.slice(-2)}`
      : undefined;
    accessVaultEncrypted = encryptVaultPayload({
      channels: v.channels,
      loginUrl: cleanUrl,
      username: cleanUser,
      secret: (v.secret || '').trim(),
      extraNotes: (v.extraNotes || '').trim(),
      tempAccountConfirmed: Boolean(v.tempAccountConfirmed),
      submittedBy: req.actor?.email || 'client',
      submittedAt: now,
    });
    accessVaultSummary = {
      channels: v.channels,
      loginUrlHost: loginUrlHost || undefined,
      maskedUsername,
      hasSecret: Boolean(v.secret?.trim()),
      submittedAt: now,
      status: 'locked_encrypted',
    };
  }

  const payRes = store.createPaymentTransaction({
    provider: 'feexpay',
    kind: 'expert_mission',
    amountUsd: quotedPriceUsd,
    currency: 'USD',
    bankProofNote: `Devis Expert ${missionId} · ${site.siteName} · ${scopeLabel}`,
    idempotencyKey: `mission_${missionId}`,
    actor: req.actor?.email || 'client',
  });

  const targetFixIds = selectedFixes.map((f) => f.id);
  const mission = store.createExpertMission({
    id: missionId,
    siteId: site.id,
    siteName: site.siteName,
    scope: parsed.data.scope,
    scopeLabel,
    status: 'requested',
    issueIds: selectedIssues.map((i) => i.id),
    fixIds: targetFixIds,
    issuesCount,
    criticalCount,
    quotedPriceUsd,
    estimatedDeliveryDays,
    paymentTransactionId: payRes.transaction.id,
    paymentStatus: payRes.transaction.status,
    followUpAuditDueAt: followUp,
    j30ScoreBefore: latestAudit?.seoScore,
    accessVaultEncrypted,
    accessVaultSummary,
    milestones: buildInitialMilestones(),
    notes: parsed.data.note?.trim()
      ? [
          {
            id: `note_${crypto.randomBytes(3).toString('hex')}`,
            author: req.actor?.email || 'client',
            authorRole: 'client',
            body: parsed.data.note.trim(),
            createdAt: now,
          },
        ]
      : [],
    createdBy: req.actor?.email || 'client',
    createdAt: now,
    updatedAt: now,
  });

  for (const item of siteFixes) {
    const matchByFixId = targetFixIds.includes(item.id);
    const matchByIssueId = Boolean(item.issueId && combinedIssueIds.includes(item.issueId));
    if ((matchByFixId || matchByIssueId) && item.status !== 'applied') {
      store.updateFixItem(item.id, { status: 'escalated', tier: 'human_expert' });
    }
  }
  store.flushSupabaseNow();
  return res.status(201).json({
    ok: true,
    mission: sanitizeExpertMissionForClient(mission),
    paymentTransaction: payRes.transaction,
  });
});

app.post('/api/fix-engine/expert-missions/:id/reveal-vault', requireApiActor('admin'), (req: AuthenticatedRequest, res) => {
  const existing = store.getExpertMissionById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'mission_not_found' });
  if (!existing.accessVaultEncrypted || existing.accessVaultSummary?.status === 'purged') {
    return res.status(404).json({ ok: false, error: 'vault_empty_or_purged' });
  }
  const decrypted = decryptVaultPayload<{
    channels?: string[];
    loginUrl?: string;
    username?: string;
    secret?: string;
    extraNotes?: string;
  }>(existing.accessVaultEncrypted);
  if (!decrypted) return res.status(500).json({ ok: false, error: 'vault_decrypt_failed' });

  store.updateExpertMission(existing.id, (cur) => ({
    ...cur,
    accessVaultSummary: cur.accessVaultSummary
      ? { ...cur.accessVaultSummary, status: 'viewed_by_expert' }
      : undefined,
  }));
  store.logAdminAction('expert_mission.vault_revealed', 'mission', `Accès coffre consulté pour mission #${existing.id}`, req.actor?.email || 'admin');
  return res.json({ ok: true, vault: decrypted });
});

app.post('/api/fix-engine/expert-missions/:id/purge-vault', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getExpertMissionById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'mission_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && !canActorAccessSite(req.actor, existing.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const updated = store.updateExpertMission(existing.id, (cur) => ({
    ...cur,
    accessVaultEncrypted: undefined,
    accessVaultSummary: cur.accessVaultSummary
      ? { ...cur.accessVaultSummary, hasSecret: false, status: 'purged' }
      : undefined,
  }));
  store.flushSupabaseNow();
  return res.json({ ok: true, mission: updated ? sanitizeExpertMissionForClient(updated) : undefined });
});

app.patch('/api/fix-engine/expert-missions/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getExpertMissionById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'mission_not_found' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin && !canActorAccessSite(req.actor, existing.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }

  const updated = store.updateExpertMission(existing.id, (cur) => {
    const next = { ...cur, milestones: cur.milestones.map((m) => ({ ...m })), notes: [...cur.notes] };
    if (typeof req.body?.clientNote === 'string' && req.body.clientNote.trim()) {
      next.notes.push({
        id: `note_${crypto.randomBytes(3).toString('hex')}`,
        author: req.actor?.email || 'user',
        authorRole: isAdmin ? 'expert' : 'client',
        body: req.body.clientNote.trim().slice(0, 1200),
        createdAt: new Date().toISOString(),
      });
    }
    if (isAdmin) {
      const order = store.getNextMissionStatusList();
      if (typeof req.body?.status === 'string' && order.includes(req.body.status)) {
        next.status = req.body.status;
        const targetIdx = order.indexOf(req.body.status);
        next.milestones = next.milestones.map((m, idx) =>
          idx <= targetIdx ? { ...m, completedAt: m.completedAt || new Date().toISOString() } : m
        );
        // Auto-purge encrypted credentials once delivered
        if (req.body.status === 'delivered') {
          next.accessVaultEncrypted = undefined;
          if (next.accessVaultSummary) {
            next.accessVaultSummary = { ...next.accessVaultSummary, hasSecret: false, status: 'purged' };
          }
        }
      }
      if (typeof req.body?.assignedExpertName === 'string') {
        next.assignedExpertName = req.body.assignedExpertName.trim().slice(0, 120);
      }
      if (typeof req.body?.videoSummaryUrl === 'string') {
        const cleanUrl = req.body.videoSummaryUrl.trim();
        if (!cleanUrl || /^https?:\/\//i.test(cleanUrl)) {
          next.videoSummaryUrl = cleanUrl;
        }
      }
      if (req.body?.verifyJ30 === true) {
        const latest = store.getAudits(cur.siteId)[0];
        next.j30VerifiedAt = new Date().toISOString();
        next.j30ScoreAfter = latest?.seoScore ?? cur.j30ScoreBefore;
      }
    }
    return next;
  });

  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: true, mission: updated ? sanitizeExpertMissionForClient(updated) : undefined });
});

app.get('/api/fix-engine/deploy-pack', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : '';
  const platformRaw = String(req.query.platform || 'cloudflare_worker');
  const allowedPlatforms = [
    'cloudflare_worker',
    'shopify',
    'webflow',
    'nextjs',
    'nginx',
    'apache',
    'html_gtm',
    'csv_json',
  ] as const;
  const platform = allowedPlatforms.includes(platformRaw as typeof allowedPlatforms[number])
    ? (platformRaw as typeof allowedPlatforms[number])
    : 'cloudflare_worker';
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const pack = buildUniversalDeployPack(site, getEffectiveAppUrl(req), platform, store.getFixItems(siteId));
  return res.json({ ok: true, pack });
});

// ==============================================================================
// Real Search Control Endpoints (URL Inspector, robots.txt Tester, Sitemaps CRUD)
// ==============================================================================
app.post('/api/search-control/inspect-url', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const rawUrl = String(req.body?.url || '').trim();
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const targetInput = rawUrl.startsWith('/') ? `${site.siteUrl.replace(/\/$/, '')}${rawUrl}` : rawUrl || site.siteUrl;
  const safe = await validateSafePublicUrl(targetInput, { requireHttps: false, resolveDns: true });
  if (!safe.ok || !safe.normalizedUrl) {
    return res.status(400).json({ ok: false, error: safe.reason || 'unsafe_url' });
  }
  const safeUrl = safe.normalizedUrl;

  const startedAt = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const resp = await fetch(safeUrl, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GenuisSeoInspector/1.0)' },
    });
    clearTimeout(timer);
    const elapsedMs = Date.now() - startedAt;
    const html = (await resp.text()).slice(0, 250_000);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 140) : '';
    const canonicalMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) ||
      html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
    const canonicalUrl = canonicalMatch?.[1]?.trim() || '';
    const robotsMatch = html.match(/<meta[^>]+name=["']robots["'][^>]*content=["']([^"']+)["']/i);
    const robotsMeta = robotsMatch?.[1]?.trim() || '';
    const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    const hasNoindex = /noindex/i.test(robotsMeta) || /noindex/i.test(resp.headers.get('x-robots-tag') || '');
    const ldBlocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    const structuredData: Array<{ type: string; valid: boolean; itemsFound: number; errorsCount: number }> = [];
    for (const blk of ldBlocks.slice(0, 12)) {
      try {
        const parsed = JSON.parse(blk[1].trim());
        const t = Array.isArray(parsed?.['@graph'])
          ? parsed['@graph'].map((n: { '@type'?: string }) => n?.['@type']).filter(Boolean).join(', ')
          : String(parsed?.['@type'] || 'Schema');
        structuredData.push({ type: t || 'Schema', valid: true, itemsFound: 1, errorsCount: 0 });
      } catch {
        structuredData.push({ type: 'JSON-LD invalide', valid: false, itemsFound: 1, errorsCount: 1 });
      }
    }

    const indexStatus = resp.status >= 400
      ? 'error_404'
      : hasNoindex
        ? 'noindex_detected'
        : 'indexed_and_live';

    return res.json({
      ok: true,
      result: {
        url: resp.url || safeUrl,
        checkedAt: new Date().toISOString(),
        responseTimeMs: elapsedMs,
        httpResponseCode: resp.status,
        title,
        robotsMeta: robotsMeta || 'index, follow (par défaut)',
        canonicalUrl,
        canonicalStatus: canonicalUrl ? 'declared_and_matched' : 'missing_canonical',
        mobileUsability: hasViewport ? 'usable_mobile' : 'mobile_issues',
        indexStatus,
        structuredData,
        actionSuggested:
          resp.status >= 400
            ? `Code HTTP ${resp.status} détecté : corrigez ou redirigez (301) cette URL.`
            : hasNoindex
              ? 'Directive noindex détectée : retirez-la si la page doit figurer dans Google.'
              : !canonicalUrl
                ? 'Aucune balise canonical déclarée : ajoutez une canonical auto-référente.'
                : !hasViewport
                  ? 'Balise viewport absente : ajoutez width=device-width, initial-scale=1.'
                  : 'Page accessible en direct sans blocage détecté.',
      },
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: 'inspect_fetch_failed',
      message: err instanceof Error ? err.message : 'Impossible d’atteindre cette URL.',
    });
  }
});

app.post('/api/search-control/test-robots', requireApiActor('viewer'), async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const testPathRaw = String(req.body?.path || '/').trim() || '/';
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const origin = (() => {
    try {
      return new URL(site.siteUrl).origin;
    } catch {
      return '';
    }
  })();
  if (!origin) return res.status(400).json({ ok: false, error: 'invalid_site_url' });
  const robotsUrl = `${origin}/robots.txt`;
  const safe = await validateSafePublicUrl(robotsUrl, { requireHttps: false, resolveDns: true });
  if (!safe.ok || !safe.normalizedUrl) return res.status(400).json({ ok: false, error: safe.reason || 'unsafe_url' });
  const safeRobotsUrl = safe.normalizedUrl;

  const testPath = testPathRaw.startsWith('http')
    ? (() => { try { return new URL(testPathRaw).pathname; } catch { return '/'; } })()
    : testPathRaw.startsWith('/') ? testPathRaw : `/${testPathRaw}`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    const resp = await fetch(safeRobotsUrl, { signal: ctrl.signal, headers: { 'User-Agent': 'GenuisSeoRobotsTester/1.0' } });
    clearTimeout(timer);
    if (!resp.ok) {
      return res.json({
        ok: true,
        robotsUrl: safeRobotsUrl,
        found: false,
        httpStatus: resp.status,
        allowed: true,
        rule: `Aucun robots.txt accessible (HTTP ${resp.status}) — exploration autorisée par défaut.`,
        sitemaps: [],
      });
    }
    const text = (await resp.text()).slice(0, 60_000);
    const lines = text.split(/\r?\n/);
    let inRelevantAgent = false;
    const rules: Array<{ type: 'allow' | 'disallow'; pattern: string }> = [];
    const sitemaps: string[] = [];
    for (const rawLine of lines) {
      const line = rawLine.split('#')[0].trim();
      if (!line) continue;
      const [kRaw, ...rest] = line.split(':');
      const key = (kRaw || '').trim().toLowerCase();
      const val = rest.join(':').trim();
      if (key === 'sitemap' && val) {
        sitemaps.push(val);
        continue;
      }
      if (key === 'user-agent') {
        const ua = val.toLowerCase();
        inRelevantAgent = ua === '*' || ua.includes('googlebot');
        continue;
      }
      if (inRelevantAgent && (key === 'allow' || key === 'disallow') && val) {
        rules.push({ type: key, pattern: val });
      }
    }

    const matchRule = (pattern: string, p: string) => {
      const esc = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      const rx = new RegExp(`^${esc.endsWith('$') ? esc : esc}`);
      return rx.test(p);
    };
    const matched = rules
      .filter((r) => matchRule(r.pattern, testPath))
      .sort((a, b) => b.pattern.length - a.pattern.length);
    const winner = matched[0];
    const allowed = winner ? winner.type === 'allow' : true;
    return res.json({
      ok: true,
      robotsUrl: safeRobotsUrl,
      found: true,
      httpStatus: resp.status,
      allowed,
      rule: winner
        ? `${winner.type === 'allow' ? 'Allow' : 'Disallow'}: ${winner.pattern}`
        : 'Aucune règle bloquante correspondante (Allow implicite)',
      sitemaps,
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: 'robots_fetch_failed',
      message: err instanceof Error ? err.message : 'Erreur lecture robots.txt',
    });
  }
});

app.get('/api/search-control/sitemaps', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : '';
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  return res.json({ ok: true, sitemaps: store.getSearchSitemaps(siteId) });
});

app.post('/api/search-control/sitemaps', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const rawPath = String(req.body?.url || '').trim();
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const origin = (() => {
    try { return new URL(site.siteUrl).origin; } catch { return ''; }
  })();
  if (!origin || !rawPath) return res.status(400).json({ ok: false, error: 'invalid_sitemap_url' });
  const fullUrl = rawPath.startsWith('http')
    ? rawPath
    : `${origin}${rawPath.startsWith('/') ? rawPath : `/${rawPath}`}`;
  const safe = await validateSafePublicUrl(fullUrl, { requireHttps: false, resolveDns: true });
  if (!safe.ok || !safe.normalizedUrl) return res.status(400).json({ ok: false, error: safe.reason || 'unsafe_url' });
  const safeSitemapUrl = safe.normalizedUrl;

  let httpStatus: number | null = null;
  let status: 'ok' | 'unreachable' | 'invalid_xml' = 'unreachable';
  let urlsDiscovered = 0;
  let type = 'Sitemap XML';
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const resp = await fetch(safeSitemapUrl, { signal: ctrl.signal, headers: { 'User-Agent': 'GenuisSeoSitemapChecker/1.0' } });
    clearTimeout(timer);
    httpStatus = resp.status;
    if (resp.ok) {
      const body = (await resp.text()).slice(0, 500_000);
      if (/<sitemapindex/i.test(body)) {
        type = 'Index de sitemaps';
        urlsDiscovered = (body.match(/<loc>/gi) || []).length;
        status = 'ok';
      } else if (/<urlset/i.test(body)) {
        urlsDiscovered = (body.match(/<loc>/gi) || []).length;
        status = 'ok';
      } else {
        status = 'invalid_xml';
      }
    }
  } catch {
    status = 'unreachable';
  }

  const now = new Date().toISOString();
  const record = store.upsertSearchSitemap({
    id: `sm_${crypto.randomBytes(4).toString('hex')}`,
    siteId,
    url: safeSitemapUrl,
    type,
    submittedAt: now,
    lastCheckedAt: now,
    httpStatus,
    status,
    urlsDiscovered,
  });
  return res.status(201).json({ ok: true, sitemap: record, sitemaps: store.getSearchSitemaps(siteId) });
});

app.delete('/api/search-control/sitemaps/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : '';
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const removed = store.deleteSearchSitemap(req.params.id, siteId);
  store.invalidateCache('bootstrap');
  store.flushSupabaseNow();
  return res.json({ ok: removed, sitemaps: store.getSearchSitemaps(siteId) });
});

// ============================================================================
// Universal Site Toolkit: Hosted Essential Pages, XML Sitemap, Sentinel, CRM
// ============================================================================

app.get('/site/:slug/sitemap.xml', (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).type('text/plain').send('Site not found');
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit || !toolkit.autoSitemapEnabled) {
    return res.status(404).type('text/plain').send('Sitemap disabled');
  }
  const { body, etag } = getCachedSitemapXml(site, toolkit);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('ETag', etag);
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return res.send(body);
});

app.get('/site/:slug/robots.txt', (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).type('text/plain').send('Site not found');
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit) return res.status(404).type('text/plain').send('Not found');
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const { body, etag } = getCachedRobotsTxt(site, toolkit, effectiveAppUrl);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('ETag', etag);
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return res.send(body);
});

app.get('/site/:slug/legal', (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).type('text/plain').send('Site not found');
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit || !toolkit.autoLegalEnabled) return res.status(404).type('text/plain').send('Legal page disabled');
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const links = buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=600');
  return res.send(renderHostedLegalPage(site, toolkit, links));
});

app.get('/site/:slug/privacy', (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).type('text/plain').send('Site not found');
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit || !toolkit.autoPrivacyEnabled) return res.status(404).type('text/plain').send('Privacy page disabled');
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const links = buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=600');
  return res.send(renderHostedPrivacyPage(site, toolkit, links));
});

app.get('/site/:slug/contact', (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).type('text/plain').send('Site not found');
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit || !toolkit.autoContactEnabled) return res.status(404).type('text/plain').send('Contact page disabled');
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const links = buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.send(renderHostedContactPage(site, toolkit, links, effectiveAppUrl));
});

app.get('/site/:slug/bio', (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).type('text/plain').send('Site not found');
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit || !toolkit.autoBioEnabled) return res.status(404).type('text/plain').send('Bio page disabled');
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const links = buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=600');
  return res.send(renderHostedBioPage(site, toolkit, links));
});

app.get('/site/:slug/status', (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).type('text/plain').send('Site not found');
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit || !toolkit.autoStatusEnabled) return res.status(404).type('text/plain').send('Status page disabled');
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const links = buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode);
  const health = store.getSiteHealthReport(site.id);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=180');
  return res.send(renderHostedStatusPage(site, toolkit, links, health));
});

app.post('/api/public/site/:slug/contact', collectLimiter, (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit) return res.status(404).json({ ok: false, error: 'toolkit_not_found' });

  const schema = z.object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().email().max(140),
    phone: z.string().trim().max(40).optional(),
    subject: z.string().trim().max(140).optional(),
    message: z.string().trim().min(2).max(2000),
    pagePath: z.string().trim().max(240).optional(),
    source: z.enum(['hosted_contact', 'widget_form', 'widget_assistant', 'bio_page']).default('hosted_contact'),
    website_hp: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_contact_payload' });

  // Honeypot trap: silently accept bot submission without saving lead
  if (parsed.data.website_hp && parsed.data.website_hp.trim().length > 0) {
    return res.status(200).json({ ok: true, leadId: 'filtered' });
  }

  const lead = store.addSiteLead({
    siteId: site.id,
    source: parsed.data.source,
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone,
    subject: parsed.data.subject,
    message: parsed.data.message,
    pagePath: parsed.data.pagePath,
  });
  return res.status(201).json({ ok: true, leadId: lead.id });
});

app.post('/api/public/site/:slug/assistant', collectLimiter, (req, res) => {
  const site = store.getSiteByPublicSlug(String(req.params.slug || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit || !toolkit.widgets?.aiVisitorAssistantEnabled) {
    return res.status(403).json({ ok: false, error: 'assistant_disabled' });
  }
  const schema = z.object({
    message: z.string().trim().min(1).max(600),
    lang: z.string().max(12).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_message' });
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const links = buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode);
  const reply = generateVisitorAssistantReply({
    site,
    toolkit,
    links,
    message: parsed.data.message,
    preferredLang: parsed.data.lang,
  });
  return res.json({ ok: true, ...reply });
});

app.post('/api/public/site-ux', collectLimiter, (req, res) => {
  const schema = z.object({
    siteKey: z.string().min(4).max(80),
    kind: z.enum(['rage_click', 'js_error', 'broken_link']),
    path: z.string().max(240).default('/'),
    detail: z.string().max(180).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_ux_signal' });
  const site = store.getSiteByKey(parsed.data.siteKey);
  if (!site) return res.status(404).json({ ok: false, error: 'unknown_site_key' });
  store.recordSiteUxSignal(site.id, parsed.data.kind, parsed.data.path, parsed.data.detail);
  return res.status(202).json({ ok: true });
});

app.get('/api/sites/:id/toolkit', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(String(req.params.id || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit) return res.status(404).json({ ok: false, error: 'toolkit_not_found' });
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const links = buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode);
  const health = store.getSiteHealthReport(site.id) || null;
  const leads = store.getSiteLeads(site.id);
  const ux = store.getSiteUxTelemetry(site.id);
  return res.json({
    ok: true,
    site,
    toolkit,
    links,
    robotsTxtPreview: buildUniversalRobotsTxt(site, toolkit, effectiveAppUrl),
    health,
    leads,
    ux,
    trackingSnippet: buildTrackingSnippet(effectiveAppUrl, site.genuisSiteKey),
    wpAutoPages: buildWpAutoPagesPayload(site, toolkit, links),
  });
});

app.put('/api/sites/:id/toolkit', requireApiActor('editor'), requireFeatureEntitlement('web_kit_auto'), async (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(String(req.params.id || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const schema = z.object({
    siteUrl: z.string().trim().url().optional(),
    preferredLinkMode: z.enum(['site', 'hosted']).optional(),
    customDomain: z.string().trim().max(120).optional(),
    companyName: z.string().trim().max(120).optional(),
    legalRepresentative: z.string().trim().max(120).optional(),
    contactEmail: z.string().trim().max(140).optional(),
    phone: z.string().trim().max(40).optional(),
    whatsapp: z.string().trim().max(40).optional(),
    address: z.string().trim().max(240).optional(),
    countryCode: z.string().trim().max(6).optional(),
    language: z.string().trim().max(8).optional(),
    autoLegalEnabled: z.boolean().optional(),
    autoPrivacyEnabled: z.boolean().optional(),
    autoContactEnabled: z.boolean().optional(),
    autoSitemapEnabled: z.boolean().optional(),
    autoBioEnabled: z.boolean().optional(),
    autoStatusEnabled: z.boolean().optional(),
    customSitemapUrls: z.array(z.string().trim().max(240)).max(120).optional(),
    bioTagline: z.string().trim().max(200).optional(),
    bioLinks: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(60),
          url: z.string().trim().min(1).max(240),
        })
      )
      .max(20)
      .optional(),
    widgets: z
      .object({
        cookieBannerEnabled: z.boolean().optional(),
        contactWidgetEnabled: z.boolean().optional(),
        accessibilityWidgetEnabled: z.boolean().optional(),
        aiVisitorAssistantEnabled: z.boolean().optional(),
        trustBadgeEnabled: z.boolean().optional(),
        uxSentinelEnabled: z.boolean().optional(),
        accentColor: z.string().regex(/^#[0-9a-f]{3,6}$/i).optional(),
        assistantWelcome: z.string().trim().max(160).optional(),
        assistantLanguage: z.string().trim().max(10).optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_toolkit_patch' });

  // Dynamically update site domain/url if changed (SSRF guarded)
  if (parsed.data.siteUrl && parsed.data.siteUrl !== site.siteUrl) {
    const safeUrl = await validateSafePublicUrl(parsed.data.siteUrl.trim(), {
      requireHttps: false,
      resolveDns: true,
    });
    if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) {
      return res.status(400).json({ ok: false, error: `url_rejected:${safeUrl.reason}` });
    }
    site.siteUrl = safeUrl.normalizedUrl;
    site.normalizedDomain = safeUrl.normalizedDomain;
    store.upsertSite(site);
  }

  const effectiveAppUrl = getEffectiveAppUrl(req);
  const current = store.getSiteToolkit(site.id);
  const updated = store.updateSiteToolkit(
    site.id,
    {
      ...parsed.data,
      widgets: parsed.data.widgets
        ? { ...(current?.widgets || {}), ...parsed.data.widgets } as NonNullable<typeof current>['widgets']
        : undefined,
    }
  );
  if (!updated) return res.status(404).json({ ok: false, error: 'toolkit_not_found' });
  invalidateSiteToolkitCache(site.id);
  store.flushSupabaseNow();
  const links = buildSiteToolkitLinks(effectiveAppUrl, updated.publicSlug, site.siteUrl, updated.preferredLinkMode);
  return res.json({
    ok: true,
    site,
    toolkit: updated,
    links,
    robotsTxtPreview: buildUniversalRobotsTxt(site, updated, effectiveAppUrl),
    wpAutoPages: buildWpAutoPagesPayload(site, updated, links),
  });
});

app.put('/api/sites/:id/traffic-shield', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(String(req.params.id || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const schema = z.object({
    botThresholdScore: z.number().min(10).max(95).optional(),
    blockAutomatedBots: z.boolean().optional(),
    quarantineSpamReferrers: z.boolean().optional(),
    whitelistedPaths: z.array(z.string().max(120)).max(25).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_traffic_shield_payload' });
  const updatedSite = store.updateSiteTrafficShield(site.id, parsed.data);
  return res.json({ ok: true, site: updatedSite, trafficShield: updatedSite?.trafficShield });
});

app.post('/api/sites/:id/health-check', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(String(req.params.id || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  try {
    const report = await runSiteHealthCheck(site);
    const toolkit = store.getSiteToolkit(site.id);
    store.flushSupabaseNow();
    return res.json({ ok: true, report, toolkit });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: 'health_check_failed',
      message: err instanceof Error ? err.message : 'Vérification impossible pour le moment.',
    });
  }
});

app.patch('/api/sites/:id/leads/:leadId', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(String(req.params.id || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const schema = z.object({ status: z.enum(['new', 'replied', 'archived']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_lead_status' });

  const lead = store.updateSiteLeadStatus(site.id, String(req.params.leadId || ''), parsed.data.status);
  if (!lead) return res.status(404).json({ ok: false, error: 'lead_not_found' });
  store.flushSupabaseNow();
  return res.json({ ok: true, lead, leads: store.getSiteLeads(site.id) });
});

app.post('/api/sites/:id/wordpress/auto-pages', requireApiActor('editor'), async (req: AuthenticatedRequest, res) => {
  const site = store.getSiteById(String(req.params.id || ''));
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const toolkit = store.getSiteToolkit(site.id);
  if (!toolkit) return res.status(404).json({ ok: false, error: 'toolkit_not_found' });
  const effectiveAppUrl = getEffectiveAppUrl(req);
  const links = buildSiteToolkitLinks(effectiveAppUrl, toolkit.publicSlug, site.siteUrl, toolkit.preferredLinkMode);
  const pages = buildWpAutoPagesPayload(site, toolkit, links);

  const siteWpCreds = store.getSiteWpBridgeSecret(site.id);
  const wpSecret = siteWpCreds?.secret || getGeniisBridgeSecret();
  const wpKeyId = siteWpCreds?.keyId || getGeniisBridgeKeyId();

  let syncStatus: 'delivered' | 'not_configured' | 'failed' = 'not_configured';
  let detail = 'Plugin WordPress non connecté à distance. Utilisez le bouton 1-Clic directement dans votre admin WordPress → Genuis SEO ou copiez les pages ci-dessous.';
  let createdPages: Array<{ slug: string; url: string; status: string }> = [];

  if (wpSecret && (site.sourceProduct === 'wordpress' || site.verificationMethod === 'wordpress' || Boolean(site.wpBridgeSecretConfigured))) {
    const wpCall = await callWordPressBridgeHook({
      site,
      endpoint: 'auto-pages',
      bodyPayload: { pages, enableSitemap: toolkit.autoSitemapEnabled },
      wpSecret,
      wpKeyId,
      saasUrl: effectiveAppUrl,
      timeoutMs: 8000,
    });
    if (wpCall.ok) {
      syncStatus = 'delivered';
      createdPages = Array.isArray(wpCall.json.pages) ? (wpCall.json.pages as Array<{ slug: string; url: string; status: string }>) : [];
      detail = 'Pages légales, Contact et Sitemap XML créés et publiés directement sur votre WordPress.';
    } else if (wpCall.error === 'unsafe_wp_url') {
      syncStatus = 'failed';
      detail = 'URL WordPress refusée par la validation réseau sécurisée.';
    } else if (wpCall.status > 0) {
      syncStatus = 'failed';
      detail = `WordPress a répondu HTTP ${wpCall.status}. Mettez à jour le plugin Genuis SEO ou cliquez sur "Créer les pages" dans wp-admin.`;
    } else {
      syncStatus = 'failed';
      detail = 'Site WordPress injoignable pour le moment. Vos pages hébergées restent immédiatement utilisables.';
    }
  }

  return res.json({
    ok: true,
    syncStatus,
    detail,
    createdPages,
    pages,
    links,
  });
});

// Background 6-hour WhatsAds reconciliation + 24-hour rollup/buffer retention prune
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
setInterval(() => {
  if (whatsAdsBridgeService.isConfigured()) {
    whatsAdsBridgeService.pullCanonicalAssets().catch((err) => console.warn('[whatsads] sync failed:', err instanceof Error ? err.message : String(err)));
  }
}, SIX_HOURS_MS).unref();

function runDailyStoragePrune() {
  const now = Date.now();
  for (const [k, v] of loginFailuresByEmail) {
    if (v.resetAt <= now && v.lockedUntil <= now) loginFailuresByEmail.delete(k);
  }
  for (const [k, v] of ipGeoCache) {
    if (v.expiresAt <= now) ipGeoCache.delete(k);
  }
  store.pruneOldData(false);
  void store.flushBotHitsBatch();
  const sb = store.getSupabaseClient();
  if (sb) {
    Promise.resolve(sb.rpc('prune_genius_seo_storage'))
      .then(({ error }) => {
        if (error) console.warn('[Supabase prune_genius_seo_storage warning]', error.message);
      })
      .catch((err) => {
        console.warn('[Supabase prune_genius_seo_storage error]', err instanceof Error ? err.message : String(err));
      });
    Promise.resolve(sb.rpc('prune_copilot_split_threads'))
      .then(({ error }) => {
        if (error) console.warn('[Supabase prune_copilot_split_threads warning]', error.message);
      })
      .catch((err) => {
        console.warn('[Supabase prune_copilot_split_threads error]', err instanceof Error ? err.message : String(err));
      });
  }
}

// Run one delayed retention pass 2 minutes after boot so ephemeral containers still prune
setTimeout(runDailyStoragePrune, 2 * 60_000).unref();
setInterval(runDailyStoragePrune, DAY_MS).unref();

// Background 30-second Scheduled Audits runner
let scheduledRunnerBusy = false;
setInterval(async () => {
  if (scheduledRunnerBusy) return;
  const due = store.getDueScheduledAudits();
  if (due.length === 0) return;
  scheduledRunnerBusy = true;
  try {
    for (const item of due.slice(0, 3)) {
      await executeScheduledAuditJob(item);
    }
  } finally {
    scheduledRunnerBusy = false;
  }
}, 30_000).unref();

// ==============================================================================
// Vite Dev Middleware / Production Static Hosting
// ==============================================================================
async function ensureDatabaseMigrations(): Promise<{
  ok: boolean;
  dbConfigured: boolean;
  newlyApplied: number;
  error?: string;
}> {
  const dbUrl = (process.env.DATABASE_URL || '').trim().replace(/^['"]|['"]$/g, '');
  if (!dbUrl || dbUrl.includes('YOUR_PROJECT')) {
    return {
      ok: false,
      dbConfigured: false,
      newlyApplied: 0,
      error: 'DATABASE_URL manquante côté serveur.',
    };
  }
  try {
    const client = await connectPgClientSafely(dbUrl);
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
          filename text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      const appliedRes = await client.query<{ filename: string }>(
        `SELECT filename FROM public.schema_migrations`
      );
      const snapshotExistsRes = await client.query<{ reg: string | null }>(
        `SELECT to_regclass('public.genius_seo_state_snapshot')::text AS reg`
      );
      const snapshotMissing = !snapshotExistsRes.rows[0]?.reg;
      const applied = snapshotMissing ? new Set<string>() : new Set(appliedRes.rows.map((r) => r.filename));
      const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
      let newlyApplied = 0;
      if (fs.existsSync(migrationsDir)) {
        const files = fs
          .readdirSync(migrationsDir)
          .filter((f) => f.endsWith('.sql'))
          .sort();
        for (const file of files) {
          if (applied.has(file)) continue;
          const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
          await client.query(sql);
          await client.query(
            `INSERT INTO public.schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING`,
            [file]
          );
          newlyApplied += 1;
        }
        await client
          .query(
            `GRANT USAGE ON SCHEMA public TO service_role, authenticated;
             GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
             GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
             GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;`
          )
          .catch(() => {});
        await client.query(`NOTIFY pgrst, 'reload schema';`).catch(() => {});
        if (newlyApplied > 0) {
          console.log(`[GENIUS SEO V1.0] Applied ${newlyApplied} Supabase SQL migration(s) cleanly.`);
        }
      }
      store.setMigrationError(null);
      return { ok: true, dbConfigured: true, newlyApplied };
    } finally {
      await client.end();
    }
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    const message = /password authentication failed/i.test(rawMessage)
      ? 'Mot de passe DATABASE_URL refusé par Postgres (vérifiez Supabase → Settings → Database et encodez @ en %40 / # en %23).'
      : rawMessage;
    store.setMigrationError(message);
    console.warn('[Supabase Auto-Migration Warning]', message);
    return { ok: false, dbConfigured: true, newlyApplied: 0, error: message };
  }
}

function isDefaultBrandUrl(url?: string): boolean {
  const clean = String(url || '').trim();
  return !clean || clean === '/icon.svg';
}

async function autoRecoverBrandingFromB2() {
  if (store.getSupabaseClient() && (!store.isSupabaseHydrated() || store.hasStartupReadFailed())) {
    lastBrandingRecovery = {
      status: 'skipped',
      foundCount: 0,
      recoveredFields: [],
      error: 'supabase_not_hydrated',
    };
    console.warn('[B2 Auto-Recovery] Différé : attente de la lecture initiale Supabase pour éviter d’écraser les réglages cloud.');
    return;
  }
  const cfg = getB2Config();
  if (!cfg.configured) {
    lastBrandingRecovery = { status: 'skipped', foundCount: 0, recoveredFields: [], error: 'b2_not_configured' };
    return;
  }
  const identity = store.getSiteIdentity();
  const needsLight = isDefaultBrandUrl(identity.logoLightUrl);
  const needsDark = isDefaultBrandUrl(identity.logoDarkUrl);
  const needsFavicon = isDefaultBrandUrl(identity.faviconUrl);

  if (!needsLight && !needsDark && !needsFavicon) {
    lastBrandingRecovery = { status: 'skipped', foundCount: 0, recoveredFields: [] };
    return;
  }

  const org = store.getOrganization();
  const listing = await listB2BrandingObjects(org.id);
  if (listing.error) {
    console.warn('[B2 Auto-Recovery Warning]', listing.error);
    lastBrandingRecovery = {
      status: 'error',
      foundCount: 0,
      recoveredFields: [],
      error: listing.error,
    };
    return;
  }
  if (!listing.objects.length) {
    lastBrandingRecovery = { status: 'none_found', foundCount: 0, recoveredFields: [] };
    return;
  }

  const pickUrlForObject = (
    obj: (typeof listing.objects)[number],
    purposeLabel: 'logo_light' | 'logo_dark' | 'favicon'
  ) => {
    let asset = store.findB2AssetByObjectKey(obj.key);
    if (!asset) {
      const hashSeed = crypto.createHash('sha256').update(`${obj.bucket}:${obj.key}`).digest('hex');
      asset = store.registerB2Asset({
        organizationId: org.id,
        b2Bucket: obj.bucket,
        b2ObjectKey: obj.key,
        filename: sanitizeFilename(obj.filename),
        mimeType: obj.mimeType,
        mediaKind: 'image',
        classification: 'logo',
        isPublic: true,
        sizeBytes: Math.max(1, obj.sizeBytes || 1024),
        sha256Hash: hashSeed,
        altText: `Branding ${purposeLabel}`,
        seoStatus: 'optimized',
      });
    } else if (!asset.isPublic) {
      store.updateB2AssetVisibility(asset.id, true);
    }
    const publicUrl = cfg.allowDirectCdnUrl
      ? `${cfg.publicCdnUrl.replace(/\/$/, '')}/${obj.key}`
      : `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
    store.setB2AssetPublicUrl(asset.id, publicUrl);
    return publicUrl;
  };

  const faviconObj = listing.objects.find((o) => o.suggestedField === 'faviconUrl');
  const darkObj = listing.objects.find((o) => o.suggestedField === 'logoDarkUrl');
  const lightObj =
    listing.objects.find((o) => o.suggestedField === 'logoLightUrl') ||
    listing.objects.find((o) => o.suggestedField !== 'faviconUrl');

  const patch: Partial<SiteIdentityConfig> = {};
  const recoveredFields: string[] = [];

  if (needsLight && lightObj) {
    patch.logoLightUrl = pickUrlForObject(lightObj, 'logo_light');
    recoveredFields.push('logoLightUrl');
  }
  if (needsDark && (darkObj || lightObj)) {
    patch.logoDarkUrl = pickUrlForObject(darkObj || lightObj!, 'logo_dark');
    recoveredFields.push('logoDarkUrl');
  }
  if (needsFavicon && faviconObj) {
    patch.faviconUrl = pickUrlForObject(faviconObj, 'favicon');
    recoveredFields.push('faviconUrl');
  }

  if (recoveredFields.length > 0) {
    store.updateSiteIdentity(patch, 'system:b2-auto-recovery');
    if (store.getSupabaseClient() && store.isSupabaseHydrated() && !store.hasStartupReadFailed()) {
      try {
        await store.pushStateToSupabase();
      } catch (syncErr) {
        console.warn('[Supabase branding auto-recovery sync warning]', syncErr instanceof Error ? syncErr.message : syncErr);
      }
    }
    console.log(`[Genuis SEO] Backblaze B2 branding auto-recovered: ${recoveredFields.join(', ')}`);
  }

  lastBrandingRecovery = {
    status: recoveredFields.length > 0 ? 'ok' : 'none_found',
    foundCount: listing.objects.length,
    recoveredFields,
  };
}

async function bootstrapAdminAccountFromEnv(): Promise<void> {
  const rawEmail = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim();
  if (!rawEmail) return;
  const emailInfo = normalizeCanonicalEmail(rawEmail);
  if (!emailInfo.domain) {
    console.warn('[Bootstrap Admin] Invalid BOOTSTRAP_ADMIN_EMAIL ignored.');
    return;
  }
  const bootstrapPassword = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || '').trim();
  const forcePassword = String(process.env.BOOTSTRAP_ADMIN_FORCE_PASSWORD || '').toLowerCase() === 'true';

  await store.refreshManagedUserFromSupabaseByEmail(emailInfo.normalized);

  const existingLocal = store
    .getManagedUsers()
    .find(
      (u) =>
        u.email.toLowerCase() === emailInfo.normalized ||
        normalizeCanonicalEmail(u.email).canonical === emailInfo.canonical
    );

  // Check Supabase managed_users for an existing row ID to avoid unique-email conflicts
  let supabaseUserId: string | undefined;
  let supabasePasswordHash: string | undefined;
  const sb = store.getSupabaseClient();
  if (sb) {
    try {
      let existingSbRow: { id?: unknown; password_hash?: unknown } | null = null;
      const byEmail = await sb
        .from('managed_users')
        .select('id, password_hash')
        .eq('email', emailInfo.normalized)
        .limit(1)
        .maybeSingle();
      if (!byEmail.error && byEmail.data) {
        existingSbRow = byEmail.data;
      } else if (emailInfo.canonical && emailInfo.canonical !== emailInfo.normalized) {
        const byCanon = await sb
          .from('managed_users')
          .select('id, password_hash')
          .eq('canonical_email', emailInfo.canonical)
          .limit(1)
          .maybeSingle();
        if (!byCanon.error && byCanon.data) existingSbRow = byCanon.data;
      }
      if (existingSbRow?.id) {
        supabaseUserId = String(existingSbRow.id);
      }
      if (existingSbRow?.password_hash) {
        supabasePasswordHash = String(existingSbRow.password_hash);
      }
    } catch {
      // Ignore if table not migrated yet
    }
  }

  const userId =
    supabaseUserId ||
    existingLocal?.id ||
    `usr_admin_${crypto.createHash('sha256').update(emailInfo.canonical).digest('hex').slice(0, 12)}`;

  const existingHash = store.getUserPasswordHash(userId) || supabasePasswordHash || null;
  let nextPasswordHash: string | undefined = existingHash || undefined;
  let passwordUpdated = false;
  if (bootstrapPassword && (!existingHash || forcePassword)) {
    nextPasswordHash = await hashPasswordWithSaltAsync(bootstrapPassword);
    passwordUpdated = true;
  }

  const needsRolePromotion =
    !existingLocal ||
    (existingLocal.role !== 'owner' && existingLocal.role !== 'admin') ||
    existingLocal.status !== 'active' ||
    existingLocal.emailVerified === false ||
    existingLocal.id !== userId;

  if (needsRolePromotion || passwordUpdated) {
    const nowIso = new Date().toISOString();
    store.upsertRegisteredManagedUser(
      {
        id: userId,
        email: emailInfo.normalized,
        fullName:
          existingLocal?.fullName ||
          String(process.env.BOOTSTRAP_ADMIN_NAME || '').trim() ||
          emailInfo.localPart ||
          'Administrateur',
        role: existingLocal?.role === 'owner' ? 'owner' : 'admin',
        status: 'active',
        planCode: 'agency',
        company: existingLocal?.company || store.getSiteIdentity().siteName || 'Genuis SEO',
        countryCode: existingLocal?.countryCode || getDefaultPlatformCountryCode(),
        sitesCount: existingLocal?.sitesCount || 0,
        emailVerified: true,
        accountLocked: false,
        forcePasswordReset: false,
        lastLoginAt: existingLocal?.lastLoginAt || nowIso,
        createdAt: existingLocal?.createdAt || nowIso,
        notes: existingLocal?.notes || 'Compte administrateur synchronisé (bootstrap serveur / Supabase).',
      },
      nextPasswordHash,
      'email'
    );
    if (!store.getSupabaseClient() || (store.isSupabaseHydrated() && !store.hasStartupReadFailed())) {
      await store.pushStateToSupabase({ force: true }).catch((err) => {
        console.warn('[Bootstrap Admin Supabase Sync Warning]', err instanceof Error ? err.message : err);
      });
      console.log(`[Bootstrap Admin] Administrateur synchronisé (${emailInfo.normalized}, role=admin).`);
    } else {
      console.warn(
        `[Bootstrap Admin] Synchronisation cloud différée (${emailInfo.normalized}) : lecture initiale Supabase incomplète, snapshot existant protégé.`
      );
    }
  }
}

async function startServer() {
  store.setMigrationRunner(ensureDatabaseMigrations);
  await ensureDatabaseMigrations();
  await store.initSupabaseSync();
  explorerStore.attachSupabase(store.getSupabaseClient());
  registerExplorerRoutes(app);
  await bootstrapAdminAccountFromEnv().catch((err) => {
    console.warn('[Bootstrap Admin Error]', err instanceof Error ? err.message : err);
  });
  await autoRecoverBrandingFromB2().catch((err) => {
    console.warn('[B2 Auto-Recovery Error]', err instanceof Error ? err.message : err);
  });
  app.all('/api/*', (_req, res) => {
    return res.status(404).json({ ok: false, error: 'not_found' });
  });
  app.all('/v1/*', (_req, res) => {
    return res.status(404).json({ ok: false, error: 'not_found' });
  });
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    const statusCandidate =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : 500;
    const status = Number.isInteger(statusCandidate) && statusCandidate >= 400 && statusCandidate < 600 ? statusCandidate : 500;
    console.error(`[Express Error] ${req.method} ${req.path} -> HTTP ${status}:`, err instanceof Error ? err.message : err);
    return res.status(status).json({
      ok: false,
      error: status >= 500 ? 'internal_server_error' : 'request_error',
    });
  });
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
    const htmlPath = path.join(staticDir, 'index.html');
    const cachedIndexHtml = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, 'utf8') : '';
    app.use(
      '/assets',
      express.static(path.join(staticDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
        etag: true,
      })
    );
    app.use(
      express.static(staticDir, {
        maxAge: '1h',
        etag: true,
        setHeaders: (res, filePath) => {
          if (/\.(html|webmanifest)$/i.test(filePath) || /sw\.js$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      const bot = detectBotFamily(String(req.headers['user-agent'] || ''));
      if (bot && !req.path.startsWith('/assets/')) {
        store.recordPlatformBotCrawl({ botFamily: bot, userAgent: String(req.headers['user-agent'] || ''), path: req.path, statusCode: 200 });
      }
      const seoCfg = store.getPlatformSeoConfig(getEffectiveAppUrl(req));
      if (seoCfg.indexNowKey && req.path === `/${seoCfg.indexNowKey}.txt`) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.send(seoCfg.indexNowKey);
      }
      try {
        const raw = cachedIndexHtml || fs.readFileSync(htmlPath, 'utf8');
        const effectiveUrl = getEffectiveAppUrl(req);
        const seoHead = buildPublicSeoHead(seoCfg, effectiveUrl);
        const faqs = store.getPlatformFaqs().filter((f) => f.published);
        const identity = store.getSiteIdentity();
        const mediaHints = resolveSocialBrandMedia(identity, store.getB2Assets(), seoHead.canonicalUrl || effectiveUrl);
        const injected = injectSeoHeadIntoHtml(raw, seoHead, faqs, identity, mediaHints);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        const acceptEnc = String(req.headers['accept-encoding'] || '').toLowerCase();
        const rawBytes = Buffer.byteLength(injected, 'utf8');
        if (rawBytes > 1024 && acceptEnc.includes('gzip')) {
          return zlib.gzip(injected, { level: 6 }, (err, gz) => {
            if (err || res.headersSent) return res.send(injected);
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Vary', 'Accept-Encoding');
            return res.send(gz);
          });
        }
        return res.send(injected);
      } catch {
        return res.sendFile(htmlPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[GENIUS SEO V1.0] Server ready on http://0.0.0.0:${PORT}`);
  });
}

let shuttingDown = false;
async function handleGracefulShutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[Genuis SEO] Received ${signal}, flushing split chat & store state...`);
  try {
    store.flushLocalWriteSync();
    await Promise.race([
      Promise.allSettled([
        store.flushCopilotPersistNow(),
        store.flushBotHitsBatch(),
        store.persistNow(),
      ]),
      new Promise((resolve) => setTimeout(resolve, 4500)),
    ]);
  } catch {
    // ignore shutdown flush errors
  }
  process.exit(0);
}

process.on('SIGTERM', () => {
  void handleGracefulShutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void handleGracefulShutdown('SIGINT');
});
process.on('unhandledRejection', (reason) => {
  console.error('[GENIUS SEO] Unhandled promise rejection:', reason instanceof Error ? reason.message : reason);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
