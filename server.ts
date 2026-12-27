import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import type { ExpertMissionRecord, FixItemRecord } from './shared/types.js';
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
  analyzeIdeaIntelligence,
  generateStructuredContentBrief,
  generateStudioFixVariants,
  isStudioGenerationAvailable,
  runAnalyticsAiQuery,
  runSeoAssistantChat,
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
  computeHmacHex,
  decryptVaultPayload,
  encryptVaultPayload,
  getGeniisBridgeSecret,
  getOrCreateRuntimeSecret,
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
} from './server/bridgeV1.js';
import {
  computeDailyFingerprintHash,
  extractCountryHeader,
  parseUserAgentAndHints,
} from './server/telemetryHelper.js';
import { getEffectivePlanPricing } from './shared/pricing.js';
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
  type ActorRole,
  type AuthenticatedRequest,
  canActorAccessSite,
  createTestAccountToken,
  ensureUserMembership,
  extractBearerToken,
  getActorAllowedSiteIds,
  getActorEffectivePermissions,
  getActorPlan,
  getTestAccountsAvailability,
  listOrganizationMemberships,
  requireAgencyOrAdmin,
  requireApiActor,
  requireModulePermission,
  resolveApiActor,
  revokeSessionToken,
  type TestAccountType,
  updateOrganizationMembershipRole,
  verifySupabaseBearerToken,
  verifyTestAccountPassword,
} from './server/supabaseAuth.js';
import { normalizeCanonicalEmail, validateEmailSecurity } from './server/emailSecurityService.js';
import { getEmailProviderStatus } from './server/mailerService.js';
import {
  confirmPasswordResetOtp,
  createSignedUserSessionToken,
  requestPasswordResetOtp,
  requestSignupOtp,
  resendOtpChallenge,
  verifyPasswordAgainstHash,
  verifySignupOtp,
} from './server/otpAuthService.js';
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
  SiteIdentityConfig,
  SiteRecord,
} from './shared/types.js';
import { getCountryByCode, getCurrencyByCode, getLanguageByCode, guessCountryFromTimezone, WORLD_CURRENCIES } from './shared/worldData.js';

function resolveValidCurrencyCode(raw?: unknown, fallbackCountryCode?: string): string {
  const clean = typeof raw === 'string' ? raw.trim().toUpperCase().slice(0, 6) : '';
  const match = WORLD_CURRENCIES.find((c) => c.code === clean);
  if (match) return match.code;
  const country = getCountryByCode(fallbackCountryCode);
  return country?.currency || 'EUR';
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

// Async Brotli / Gzip HTTP egress compression + compact egress tracking + security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data: blob:; media-src 'self' https: data: blob:; frame-src 'self' blob:; connect-src 'self' https: wss:; object-src 'none'; base-uri 'self';"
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
            if (err || res.headersSent) return origJson(body);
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
          if (err || res.headersSent) return origJson(body);
          store.trackEgress(compressed.length, rawBytes);
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.send(compressed);
        });
        return res;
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
  const infra = store.getInfrastructureMetrics();
  res.json({
    ok: true,
    service: 'genuis-seo-v1',
    storageMode: infra.storageMode,
    supabaseDiskUsagePct: infra.supabase.diskUsagePct,
    b2Configured: infra.backblazeB2.configured,
    brandingRecovery: lastBrandingRecovery,
    uptimeSeconds: infra.render.uptimeSeconds,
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
    creditPacks: store.getCreditPacks().filter((p) => p.enabled),
    paidServices: store.getPaidServices().filter((s) => s.enabled),
    pricingMatrix: store.getPricingMatrix(),
  });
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
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return res.json(body);
});

const ipGeoCache = new Map<string, { countryCode: string; expiresAt: number }>();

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
    const valid = /^[A-Z]{2}$/.test(code) ? code : '';
    ipGeoCache.set(ip, { countryCode: valid, expiresAt: Date.now() + 60 * 60 * 1000 });
    return valid;
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/public/locale-detect', async (req, res) => {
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
  let source: 'edge_country_header' | 'ip_geo_lookup' | 'accept_language_region' | 'platform_default' = countryInfo
    ? 'edge_country_header'
    : 'platform_default';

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
  const regionFromLang = langMatch?.[2] ? getCountryByCode(langMatch[2]) : undefined;

  if (!countryInfo && regionFromLang) {
    source = 'accept_language_region';
  }

  const settings = store.getGeneralSettings();
  const defaultCountry = getCountryByCode(guessCountryFromTimezone(settings.timezone)) || getCountryByCode('BJ');
  const finalCountry = countryInfo || regionFromLang || defaultCountry;
  const finalLang =
    source === 'edge_country_header' || source === 'ip_geo_lookup'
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

// Legacy demo endpoint permanently disabled
app.post('/api/auth/demo-session', (_req, res) => {
  return res.status(410).json({ ok: false, error: 'demo_endpoint_removed' });
});

app.post('/api/auth/test-login', authLimiter, (req, res) => {
  const schema = z.object({
    accountType: z.enum(['user', 'agency', 'admin']),
    password: z.string().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_test_account_type' });
  }
  const accountType = parsed.data.accountType as TestAccountType;
  const pwdCheck = verifyTestAccountPassword(accountType, parsed.data.password);
  if (!pwdCheck.ok) {
    return res.status(pwdCheck.status).json({ ok: false, error: pwdCheck.error });
  }

  const session = createTestAccountToken(accountType);
  const managed = store
    .getManagedUsers()
    .find((u) => u.email.toLowerCase() === session.actor.email.toLowerCase());
  if (managed && managed.status === 'suspended') {
    return res.status(403).json({ ok: false, error: 'account_suspended' });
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
  return res.json({
    ok: true,
    token: session.token,
    actor: session.actor,
  });
});

app.get('/api/public/wordpress-info', async (_req, res) => {
  try {
    const info = await getWordPressPackageInfo({
      appUrl: APP_URL,
      whatsadsUrl: process.env.WHATSADS_URL || process.env.WHATSADS_API_URL || '',
      geniisUrl: process.env.GENIIS_URL || '',
    });
    return res.json({ ok: true, ...info, sha256: info.sha256Checksum, downloadUrl: '/api/wordpress/download' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'wp_info_failed' });
  }
});

app.get('/api/public/extension-info', async (_req, res) => {
  try {
    const info = await getBrowserExtensionInfo({ appUrl: APP_URL });
    return res.json({ ok: true, ...info });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'ext_info_failed' });
  }
});

app.get('/api/extension/download', async (req, res) => {
  try {
    const browserTarget = req.query.browser === 'firefox' ? 'firefox' : 'chromium';
    const userEmail = typeof req.query.email === 'string' ? req.query.email.trim().slice(0, 120) : undefined;
    const buffer = await generateBrowserExtensionZip({
      appUrl: APP_URL,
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
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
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
  });
  const parsed = payloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_xray_payload' });
  }
  const safeTarget = await validateSafePublicUrl(parsed.data.url, { requireHttps: false, resolveDns: false });
  if (!safeTarget.ok || !safeTarget.normalizedUrl) {
    return res.status(400).json({ ok: false, error: 'invalid_url' });
  }
  // Prevent anonymous overwrites of Visual X-Ray cache belonging to registered customer sites
  const targetHost = (safeTarget.normalizedDomain || '').toLowerCase().replace(/^www\./, '');
  const matchedSite = store.getSites(false).find((s) => s.normalizedDomain.toLowerCase().replace(/^www\./, '') === targetHost);
  if (matchedSite) {
    const providedKey = String(req.header('X-Genuis-Site-Key') || req.body?.siteKey || '').trim();
    const keyMatches = providedKey && providedKey === matchedSite.genuisSiteKey;
    if (!keyMatches) {
      const actorRes = await resolveApiActor(req);
      if (!actorRes.ok || !canActorAccessSite(actorRes.actor, matchedSite.id)) {
        return res.status(403).json({ ok: false, error: 'site_auth_required_for_ingest' });
      }
    }
  }
  try {
    const out = await ingestExtensionVisualXray({
      url: safeTarget.normalizedUrl,
      viewport: parsed.data.viewport || ((parsed.data.viewportWidth || 1440) <= 768 ? 'mobile' : 'desktop'),
      viewportWidth: parsed.data.viewportWidth || 1440,
      viewportHeight: parsed.data.viewportHeight || 900,
      annotations: parsed.data.annotations,
      screenshotDataUrl: parsed.data.screenshotDataUrl,
      organizationId: 'org_public',
      siteId: parsed.data.siteId,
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
app.post('/api/audit/screenshot', requireApiActor('viewer'), auditLimiter, async (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  const forceRefresh = Boolean(req.body?.forceRefresh);
  const siteId = typeof req.body?.siteId === 'string' ? req.body.siteId.trim().slice(0, 120) : undefined;
  if (!rawUrl || rawUrl.length > 400) {
    return res.status(400).json({ ok: false, error: 'invalid_url' });
  }
  const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const xray = await runVisualXrayScan({
    url: normalized,
    organizationId: 'org_public',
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
    const etag = `W/"${crypto.createHash('sha1').update(JSON.stringify(full)).digest('hex')}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    if (req.headers['if-none-match'] === etag) {
      res.setHeader('X-Cache', 'HIT-304');
      return res.status(304).end();
    }
    res.setHeader('X-Cache', 'HIT');
    return res.json(full);
  }

  const allowedSiteIds = getActorAllowedSiteIds(req.actor);
  const allSites = store.getSites(false);
  const sites =
    allowedSiteIds === null
      ? allSites
      : allSites.filter((s) => allowedSiteIds.includes(s.id));
  const activeSite = (siteId && sites.find((s) => s.id === siteId)) || sites[0];
  const activeSiteId = activeSite?.id;
  const wpInfo = await getWordPressPackageInfo({ siteKey: activeSite?.genuisSiteKey, appUrl: APP_URL }).catch(() => null);
  const allowedProjectIds = new Set(sites.map((s) => s.projectId).filter(Boolean));
  const scopedProjects =
    allowedSiteIds === null
      ? store.getProjects()
      : store.getProjects().filter((p) => allowedProjectIds.has(p.id));

  const payload = {
    organization: store.getOrganization(),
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
    appUrl: APP_URL,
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
  const etag = `W/"${crypto.createHash('sha1').update(JSON.stringify(full)).digest('hex')}"`;
  res.setHeader('X-Cache', 'MISS');
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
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
    const managed = store
      .getManagedUsers()
      .find((u) => u.id === req.actor?.userId || (req.actor?.email && u.email.toLowerCase() === req.actor.email.toLowerCase()));
    const allowedIds = getActorAllowedSiteIds(req.actor);
    const actorSiteCount = allowedIds === null ? store.getSites(false).length : allowedIds.length;
    const maxSites =
      typeof managed?.maxSitesQuota === 'number' && managed.maxSitesQuota > 0
        ? managed.maxSitesQuota
        : plan.sitesLimit;
    if (actorSiteCount >= maxSites) {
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
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, project });
});

app.post('/api/crawl/run', requireApiActor('editor'), requireModulePermission('audits'), auditLimiter, async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const maxUrls = Math.min(15, Math.max(1, Number(req.body?.maxUrls || 6)));
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  if (!isAdmin) {
    const plan = getActorPlan(req.actor);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthCrawls = store
      .getCrawlJobs()
      .filter((j) => j.createdAt.startsWith(monthPrefix))
      .reduce((acc, j) => acc + (j.pagesCrawled || 0), 0);
    if (plan.crawlUrlsPerMonth > 0 && monthCrawls + maxUrls > plan.crawlUrlsPerMonth) {
      return res.status(403).json({
        ok: false,
        error: 'crawl_quota_exceeded',
        message: `Budget mensuel de crawl dépassé pour le forfait ${plan.name} (${plan.crawlUrlsPerMonth} URLs/mois).`,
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
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, issue: updated });
});

// ==============================================================================
// Lightweight RGPD Tracking Script & Collection
// ==============================================================================
app.get('/api/tracking/script.js', (req, res) => {
  const key = String(req.query.key || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const endpoint = `${APP_URL}/api/tracking/collect`;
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
  const plan = store.getActivePlan();
  if (plan.eventsPerMonth > 0) {
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthEvents = store
      .getRollups(undefined, 31)
      .filter((r) => r.day.startsWith(monthPrefix))
      .reduce((acc, r) => acc + (r.pageviews || 0), 0);
    if (monthEvents >= plan.eventsPerMonth) {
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
  const key = String(req.query.key || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const script = buildUniversalTrackerScript(APP_URL, key);
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.send(script);
});

app.get('/survey.js', (req, res) => {
  const key = String(req.query.key || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const script = buildAudienceSurveyScript(APP_URL, key);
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
  const plan = store.getActivePlan();
  if (plan.eventsPerMonth > 0) {
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthEvents = store
      .getRollups(undefined, 31)
      .filter((r) => r.day.startsWith(monthPrefix))
      .reduce((acc, r) => acc + (r.pageviews || 0), 0);
    if (monthEvents >= plan.eventsPerMonth) {
      return res.status(429).json({ ok: false, error: 'monthly_events_quota_exceeded' });
    }
  }
  const siteLookup = store.getSiteByKey(parsed.data.siteKey);
  if (!siteLookup) return res.status(404).json({ ok: false, error: 'unknown_site_key' });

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
  const responses = store.getAudienceSurveys(siteId);
  return res.json({ ok: true, responses });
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
    if (plan.keywordsLimit > 0 && store.getKeywords(site.id).length >= plan.keywordsLimit) {
      return res.status(403).json({
        ok: false,
        error: 'keywords_quota_exceeded',
        message: `Limite du forfait ${plan.name} atteinte (${plan.keywordsLimit} mots-clés max).`,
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
    const existingCount = store.getKeywords(site.id).length;
    if (plan.keywordsLimit > 0 && existingCount >= plan.keywordsLimit) {
      return res.status(403).json({
        ok: false,
        error: 'keywords_quota_exceeded',
        message: `Limite du forfait ${plan.name} atteinte (${plan.keywordsLimit} mots-clés max).`,
      });
    }
    if (plan.keywordsLimit > 0) {
      rowsToImport = rowsToImport.slice(0, Math.max(0, plan.keywordsLimit - existingCount));
    }
  }
  const result = store.importKeywordsCsv(site.id, rowsToImport);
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
    const limitBytes = Math.max(1, plan.storageB2Gb || 1) * 1024 * 1024 * 1024;
    const usedBytes = store.getB2Assets().reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
    if (usedBytes + parsed.data.sizeBytes > limitBytes) {
      return res.status(403).json({
        ok: false,
        error: 'storage_quota_exceeded',
        message: `Quota de stockage Backblaze B2 atteint (${plan.storageB2Gb} Go max pour le forfait ${plan.name}).`,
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
      const limitBytes = Math.max(1, plan.storageB2Gb || 1) * 1024 * 1024 * 1024;
      const usedBytes = store.getB2Assets().reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
      if (usedBytes + rawBuffer.length > limitBytes) {
        return res.status(403).json({
          ok: false,
          error: 'storage_quota_exceeded',
          message: `Quota de stockage Backblaze B2 atteint (${plan.storageB2Gb} Go max pour le forfait ${plan.name}).`,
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

app.get('/api/storage/b2/health', requireApiActor('viewer'), async (_req, res) => {
  const status = await checkB2Connectivity(APP_URL);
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
  return res.json({ ok: true, asset });
});

// ==============================================================================
// Phase 2/3 — Official Google OAuth 2.0 (GA4 & Search Console) + Bing Webmaster
// ==============================================================================
app.get('/api/connectors/status', requireApiActor('viewer'), (req: AuthenticatedRequest, res) => {
  const actorKey = req.actor?.userId || req.actor?.email || 'local';
  return res.json({ ok: true, ...getConnectorsStatus(APP_URL, actorKey) });
});

app.get('/api/connectors/google/:service/authorize', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const service = req.params.service;
  if (service !== 'ga4' && service !== 'gsc') {
    return res.status(400).json({ ok: false, error: 'invalid_google_service' });
  }
  const actorKey = req.actor?.userId || req.actor?.email || 'local';
  const result = createGoogleAuthorizeUrl(service as GoogleService, APP_URL, actorKey);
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
  return res.json({ ok: true, status: getConnectorsStatus(APP_URL, actorKey) });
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

app.get('/api/audit/:auditId/export', requireApiActor('viewer'), requireModulePermission('exports'), (req: AuthenticatedRequest, res) => {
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
app.post('/api/ai/chat', requireApiActor('editor'), aiLimiter, async (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const question = String(req.body?.question || '').trim();
  const lang = req.body?.lang === 'en' ? 'en' : 'fr';
  if (!question) return res.status(400).json({ ok: false, error: 'empty_question' });

  const allowedIds = getActorAllowedSiteIds(req.actor);
  const fallbackSite = allowedIds === null ? store.getSites(false)[0] : store.getSiteById(allowedIds[0] || '');
  const site = siteId ? store.getSiteById(siteId) : fallbackSite;
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const cost = 5;
  if (store.getActorCreditsBalance(req.actor?.email) < cost) {
    return res.status(402).json({ ok: false, error: 'insufficient_credits', requiredCredits: cost });
  }
  const tx = store.chargeCredits('Assistant IA SEO — Analyse transversale', cost, 'gemini-helium', req.actor?.email);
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

app.post('/api/innovations/diff-guard/:id/rollback', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSeoDiffGuards().find((g) => g.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'diff_guard_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const guard = store.rollbackSeoDiffGuard(req.params.id, req.actor?.email);
  if (!guard) return res.status(404).json({ ok: false, error: 'diff_guard_not_found' });
  return res.json({ ok: true, guard });
});

app.post('/api/payments/checkout', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    provider: z.enum(['feexpay', 'crypto_metamask', 'crypto_trustwallet', 'bank_transfer']),
    kind: z.enum(['subscription', 'credits_pack', 'service_purchase']).default('subscription'),
    planCode: z.enum(['free', 'starter', 'professional', 'agency', 'pro']).optional(),
    billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
    serviceId: z.string().max(80).optional(),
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
  }
  const result = store.createPaymentTransaction({
    provider: parsed.data.provider as PaymentProvider,
    kind: parsed.data.kind,
    planCode: normalizedPlan as PlanCode | undefined,
    billingCycle: parsed.data.kind === 'subscription' ? parsed.data.billingCycle : undefined,
    serviceId: parsed.data.serviceId,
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
    kind: z.enum(['subscription', 'credits_pack', 'expert_mission', 'service_purchase']).default('subscription'),
    planCode: z.enum(['free', 'starter', 'professional', 'agency', 'pro']).optional(),
    billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
    creditsAmount: z.number().int().min(0).max(1_000_000).optional(),
    missionId: z.string().max(120).optional(),
    serviceId: z.string().max(80).optional(),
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

  // Authoritative server-side pricing from Supabase-persisted catalog (never trust client amounts)
  const normalizedPlan = parsed.data.planCode === 'pro' ? 'professional' : parsed.data.planCode;
  let serverAmountUsd = 0;
  let serverCredits = 0;
  let description = 'Genuis SEO';
  let linkedMissionId: string | undefined;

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
      message: 'Passerelle FeexPay non configurée côté serveur. Ajoutez FEEXPAY_API_KEY et FEEXPAY_SHOP_ID dans les variables d’environnement.',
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

  const returnBase = APP_URL.replace(/\/$/, '');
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
  if (rec.organizationId !== store.getOrganization().id && actorRole !== 'admin' && actorRole !== 'owner') {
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
      store.updatePaymentStatus(rec.id, 'confirmed', 'feexpay_status_api');
    } else if (check.status === 'FAILED' || check.status === 'CANCELLED') {
      store.attachPaymentMeta(rec.id, { failureReason: check.reason || check.status });
      store.updatePaymentStatus(rec.id, 'failed', 'feexpay_status_api');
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
    process.env.GENUIS_BRIDGE_SECRET ||
    process.env.GENIUS_BRIDGE_SECRET ||
    process.env.GENIIS_BRIDGE_SECRET ||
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
  const currentCompetitors = store.getCompetitors(site.id);
  if (!isAdmin && typeof plan.competitorsLimit === 'number' && plan.competitorsLimit > 0 && currentCompetitors.length >= plan.competitorsLimit) {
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

app.post('/api/competitors/auto-detect', requireApiActor('editor'), requireModulePermission('competitors'), auditLimiter, (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });

  const added = store.autoDetectCompetitorsForSite(site.id);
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
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, competitor });
});

app.post('/api/surveillance/refresh', requireApiActor('editor'), requireModulePermission('competitors'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const site = store.getSiteById(siteId);
  if (!site) return res.status(404).json({ ok: false, error: 'site_not_found' });
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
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

app.post('/api/surveillance/:id/dismiss', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSemanticOpportunities().find((o) => o.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'opportunity_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const updated = store.dismissSemanticOpportunity(req.params.id);
  if (!updated) return res.status(404).json({ ok: false, error: 'opportunity_not_found' });
  return res.json({ ok: true, opportunity: updated });
});

app.post('/api/social/channels', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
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
  if (!canActorAccessSite(req.actor, site.id)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const channel = store.addSocialChannel(parsed.data);
  return res.status(201).json({ ok: true, channel });
});

app.delete('/api/social/channels/:id', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
  const existing = store.getSocialChannels().find((c) => c.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'social_channel_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const deleted = store.deleteSocialChannel(req.params.id);
  if (!deleted) return res.status(404).json({ ok: false, error: 'social_channel_not_found' });
  return res.json({ ok: true });
});

app.post('/api/social/comments/analyze', requireApiActor('editor'), (req: AuthenticatedRequest, res) => {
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
    const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
    if (!isAdmin && typeof plan.autoInjectionMonthlyLimit === 'number' && plan.autoInjectionMonthlyLimit > 0) {
      const monthPrefix = new Date().toISOString().slice(0, 7);
      const usedAutoCount = store
        .getSeoDiffGuards()
        .filter((g) => g.createdAt.startsWith(monthPrefix) && g.summary.includes('Injection (auto_safe)')).length;
      if (usedAutoCount >= plan.autoInjectionMonthlyLimit) {
        return res.status(403).json({
          ok: false,
          error: `Quota mensuel d’injection automatique atteint (${plan.autoInjectionMonthlyLimit}/mois pour le forfait ${plan.name}).`,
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

  // Envoi réel signé Bridge V1 HMAC vers WordPress uniquement si le site est connecté & configuré
  const site = store.getSiteById(parsed.data.siteId);
  let wordpressHookTriggered = false;
  let wordpressSyncStatus: 'delivered' | 'not_configured' | 'failed' = 'not_configured';
  let wordpressSyncDetail = 'Aucun secret HMAC ou domaine WordPress configuré ; changement journalisé dans Rollback Guard.';
  const siteWpCreds = site ? store.getSiteWpBridgeSecret(site.id) : null;
  const wpSecret = siteWpCreds?.secret || getGeniisBridgeSecret();
  const wpKeyId = siteWpCreds?.keyId || process.env.GENUIS_BRIDGE_KEY_ID || 'geniis-prod-v1';
  if (site && wpSecret && (site.sourceProduct === 'wordpress' || site.verificationMethod === 'wordpress')) {
    try {
      const origin = new URL(site.siteUrl).origin;
      const hookUrl = `${origin}/wp-json/genuis-seo/v1/semantic-inject`;
      const safeHook = await validateSafePublicUrl(hookUrl, { requireHttps: false, resolveDns: true });
      if (safeHook.ok) {
        const wpBody = JSON.stringify({
          targetUrl: parsed.data.targetUrl,
          h2: parsed.data.injectedContent.h2,
          paragraph: parsed.data.injectedContent.paragraph,
          faqJsonLd: parsed.data.injectedContent.faqJsonLd || '',
          mode: parsed.data.mode,
          placement: placementKey,
          diffGuardId: guard.id,
        });
        const ts = String(Math.floor(Date.now() / 1000));
        const nonce = crypto.randomBytes(12).toString('hex');
        const sig = crypto.createHmac('sha256', wpSecret).update(`${ts}.${nonce}.${wpBody}`).digest('hex');
        const wpRes = await fetch(hookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Genuis-Bridge-Version': 'v1',
            'X-Genuis-Key-Id': wpKeyId,
            'X-Genuis-Timestamp': ts,
            'X-Genuis-Nonce': nonce,
            'X-Genuis-Signature': `sha256=${sig}`,
          },
          body: wpBody,
          signal: AbortSignal.timeout(6000),
        });
        if (wpRes.ok) {
          wordpressHookTriggered = true;
          wordpressSyncStatus = 'delivered';
          wordpressSyncDetail = 'Bloc transmis et appliqué sur WordPress via Bridge V1 HMAC.';
        } else {
          wordpressSyncStatus = 'failed';
          wordpressSyncDetail = `WordPress a répondu HTTP ${wpRes.status}. Vérifiez le secret HMAC du plugin.`;
        }
      } else {
        wordpressSyncStatus = 'failed';
        wordpressSyncDetail = 'URL WordPress refusée par la protection réseau.';
      }
    } catch {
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
  store.invalidateCache('bootstrap');
  return res.json({ ok: true, scheduledAudit: updated });
});

app.delete('/api/audits/scheduled/:id', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const existing = store.getScheduledAudits().find((s) => s.id === req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'schedule_not_found' });
  if (!canActorAccessSite(req.actor, existing.siteId)) return res.status(403).json({ ok: false, error: 'site_access_denied' });
  const ok = store.deleteScheduledAudit(req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: 'schedule_not_found' });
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

app.put('/api/agency/profile', requireAgencyOrAdmin(), async (req: AuthenticatedRequest, res) => {
  const rawBody = (req.body || {}) as Record<string, unknown>;
  const logoFields = [rawBody.logoLightUrl, rawBody.logoDarkUrl, rawBody.faviconUrl];
  if (logoFields.some((v) => typeof v === 'string' && (/^data:/i.test(v.trim()) || /;base64,/i.test(v)))) {
    store.recordBase64Blocked(1);
    return res.status(400).json({
      ok: false,
      error: 'base64_media_forbidden',
      message: 'Les médias en base64 sont strictement interdits. Tous les logos doivent être envoyés dans Backblaze B2.',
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

app.get('/api/agency/clients/:id/portal-link', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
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

  return res.json({
    ok: true,
    client: safeClient,
    agency: safeAgency,
    sites: clientSites,
    keywords: clientKeywords,
    audits: clientAudits,
  });
});

const docLineSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1).max(300),
  quantity: z.number().min(0).max(10000),
  unitPrice: z.number().min(0).max(1000000),
  wholesaleUnitCost: z.number().min(0).max(1000000).optional(),
  taxPct: z.number().min(0).max(50).optional(),
});

app.get('/api/agency/quotes', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  return res.json({ ok: true, quotes: store.getAgencyQuotes(req.actor?.email, isAdmin) });
});

app.post('/api/agency/quotes', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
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

app.get('/api/agency/invoices', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
  const isAdmin = req.actor?.role === 'admin' || req.actor?.role === 'owner';
  return res.json({ ok: true, invoices: store.getAgencyInvoices(req.actor?.email, isAdmin) });
});

app.post('/api/agency/invoices', requireAgencyOrAdmin(), (req: AuthenticatedRequest, res) => {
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
      message: 'Générez un secret HMAC dédié dans Intégrations → WordPress ou configurez GENUIS_BRIDGE_SECRET côté serveur.',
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

app.post('/api/integrations/wordpress/test-connection', bridgeLimiter, (req: RawBodyRequest, res) => {
  const site = requireWordPressBridgeAuth(req, res);
  if (!site) return;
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
  const site = requireWordPressBridgeAuth(req, res);
  if (!site) return;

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
      genuisDashboard: `${APP_URL}`,
      whatsads: process.env.WHATSADS_URL || process.env.WHATSADS_API_URL || '',
      geniis: process.env.GENIIS_URL || '',
    },
  });
});

app.post('/api/integrations/wordpress/audit', auditLimiter, async (req: RawBodyRequest, res) => {
  const site = requireWordPressBridgeAuth(req, res);
  if (!site) return;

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

app.get('/api/bridge/v1/openapi.json', (_req, res) => {
  return res.json(getBridgeV1OpenApiSpec(APP_URL));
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
    }).catch((err) => console.warn('[webhook] audit.completed failed:', err instanceof Error ? err.message : String(err)));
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
  const result = store.pruneOldData();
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

const otpLimiter = rateLimitMiddleware({ windowMs: 60_000, max: 12, prefix: 'otp' });

app.get('/api/auth/config', (_req, res) => {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const supabaseAnonKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  const configured = Boolean(supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('YOUR_PROJECT'));
  const emailStatus = getEmailProviderStatus();
  return res.json({
    ok: true,
    configured,
    supabaseUrl: configured ? supabaseUrl : '',
    supabaseAnonKey: configured ? supabaseAnonKey : '',
    emailDeliveryConfigured: emailStatus.configured,
    emailProvider: emailStatus.provider,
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

  const managed = store
    .getManagedUsers()
    .find(
      (u) =>
        u.email.toLowerCase() === info.normalized ||
        normalizeCanonicalEmail(u.email).canonical === info.canonical
    );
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

  // 1. Check sovereign scrypt credential stored in our database
  if (managed) {
    const storedHash = store.getUserPasswordHash(managed.id);
    const testAccountMap: Record<string, TestAccountType | undefined> = {
      usr_test_admin: 'admin',
      usr_test_agency: 'agency',
      usr_test_user: 'user',
    };
    const testAccountType = testAccountMap[managed.id];
    const validStored = Boolean(storedHash && verifyPasswordAgainstHash(password, storedHash));
    const validEnvTest =
      !validStored &&
      !storedHash &&
      Boolean(testAccountType) &&
      verifyTestAccountPassword(testAccountType as TestAccountType, password).ok;

    if (validStored || validEnvTest) {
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
      store.logAdminAction('auth.login', 'user', `Connexion e-mail vérifiée : ${managed.email}`, managed.email);
      store.flushSupabaseNow();
      return res.json({ ok: true, token, actor, actorLocale: getActorLocalePrefs(actor) });
    }
  }

  // 2. Fallback to Supabase Auth password verification when SUPABASE_URL + ANON_KEY are configured
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const supabaseAnonKey =
    process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
  if (supabaseUrl && supabaseAnonKey) {
    try {
      const sbRes = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: supabaseAnonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: info.normalized, password }),
      });
      const sbData = (await sbRes.json().catch(() => ({}))) as {
        access_token?: string;
        user?: { id?: string; email?: string; user_metadata?: { full_name?: string } };
      };
      if (sbRes.ok && sbData.access_token && sbData.user?.id) {
        const actor = await ensureUserMembership(sbData.user.id, sbData.user.email || info.normalized);
        store.upsertRegisteredManagedUser(
          {
            id: actor.userId,
            email: actor.email,
            fullName: sbData.user.user_metadata?.full_name || actor.email.split('@')[0],
            role: actor.role === 'owner' || actor.role === 'admin' ? 'admin' : 'editor',
            status: 'active',
            planCode: 'free',
            countryCode: 'FR',
            sitesCount: 0,
            emailVerified: true,
            createdAt: new Date().toISOString(),
            lastLoginAt: new Date().toISOString(),
          },
          undefined,
          'email'
        );
        store.flushSupabaseNow();
        return res.json({ ok: true, token: sbData.access_token, actor, actorLocale: getActorLocalePrefs(actor) });
      }
    } catch {
      // Fall through to generic invalid_credentials response
    }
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
    const countryMeta = getCountryByCode(typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined) || getCountryByCode('FR');
    const countryCodeInput = countryMeta?.code || 'FR';
    const currencyInput = resolveValidCurrencyCode(req.body?.preferredCurrency, countryCodeInput);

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
      return res.json({
        ok: true,
        isNewAccount: false,
        needsAgencySetup: false,
        actor: { ...actor, role: effectiveRole },
        actorLocale: getActorLocalePrefs({ userId: existing.id, email: existing.email, role: effectiveRole }),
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
        planCode: requestedRole === 'agency' ? 'agency' : 'free',
        continent: countryMeta?.continent,
        countryCode: countryCodeInput,
        preferredCurrency: currencyInput,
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
    return res.json({
      ok: true,
      isNewAccount: true,
      needsAgencySetup: requestedRole === 'agency' && !agencyNameInput,
      actor: { ...actor, role: assignedRole },
      actorLocale: {
        countryCode: countryCodeInput,
        continent: countryMeta?.continent,
        preferredCurrency: currencyInput,
      },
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
  const resolved = await resolveApiActor(req);
  if (!resolved.ok) {
    if (resolved.error === 'invalid_token' || resolved.error === 'invalid_session_token') {
      return res.status(401).json({ ok: false, error: resolved.error });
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
  const isHttps = req.secure || req.header('x-forwarded-proto') === 'https';
  res.clearCookie('genuis_sso_session', {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    path: '/',
  });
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
    '006_dynamic_billing_catalog.sql',
  ];
  if (req.params.file === 'all_migrations_001_006.sql') {
    const chunks = orderedFiles
      .map((name) => {
        const p = path.resolve(process.cwd(), 'supabase/migrations', name);
        return fs.existsSync(p) ? `-- >>> ${name}\n${fs.readFileSync(p, 'utf8')}` : '';
      })
      .filter(Boolean);
    if (chunks.length === 0) return res.status(404).send('Migrations introuvables');
    chunks.push(`NOTIFY pgrst, 'reload schema';`);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="all_migrations_001_006.sql"');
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
    '006_dynamic_billing_catalog.sql',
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
      appUrl: APP_URL,
      whatsadsUrl: process.env.WHATSADS_URL || process.env.WHATSADS_API_URL || '',
      geniisUrl: process.env.GENIIS_URL || '',
    });
    try {
      store.recordLifecycleEvent({
        product: 'wordpress_plugin',
        eventType: 'download',
        instanceId: siteKey ? `wp_dl_${siteKey.slice(0, 24)}` : `wp_dl_${crypto.randomBytes(4).toString('hex')}`,
        siteKey: siteKey?.slice(0, 100),
        pluginVersion: '1.0.0',
        language: String(req.headers['accept-language'] || '').slice(0, 5) || undefined,
        actionName: 'wp_plugin_download',
        source: 'server_download',
      });
    } catch {
      // never fail download on telemetry error
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="genuis-seo-connector-1.0.0.zip"');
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
    res.setHeader('Content-Disposition', 'attachment; filename="genius-seo-laravel-sdk-1.0.0.zip"');
    return res.send(buffer);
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

  const cost = includeVisual ? STUDIO_VISUAL_CREDITS : STUDIO_COPY_CREDITS;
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

  const totalCost = targetItems.reduce((sum: number, it: FixItemRecord) => {
    const p = computePerIssuePricing({ category: it.category, severity: it.severity, title: it.title });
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

  const activePricingMatrix = store.getPricingMatrix();
  const isAgencyActor = req.actor?.role === 'agency';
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
      if (updated) updatedItems.push(enrichFixItemMetadata(updated));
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
    return res.json({ ok: true, item: updated ? enrichFixItemMetadata(updated) : updated, verification });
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
    return res.json({ ok: true, item: updated ? enrichFixItemMetadata(updated) : updated, verification });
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
  store.flushSupabaseNow();
  return res.json({ ok: true, item: updated ? enrichFixItemMetadata(updated) : updated, site, moderation });
});

app.post('/api/fix-engine/items/:id/rollback', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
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
  if (guard) {
    store.rollbackSeoDiffGuard(guard.id);
  }
  const site = store.recalculateSiteMetricsFromFixEngine(item.siteId);
  store.flushSupabaseNow();
  return res.json({ ok: true, item: updated, site });
});

app.post('/api/fix-engine/batch-apply', requireApiActor('editor'), requireModulePermission('audits'), (req: AuthenticatedRequest, res) => {
  const siteId = String(req.body?.siteId || '');
  const itemIds = Array.isArray(req.body?.itemIds) ? req.body.itemIds.map(String).slice(0, 20) : [];
  if (!siteId || !canActorAccessSite(req.actor, siteId)) {
    return res.status(403).json({ ok: false, error: 'site_access_denied' });
  }
  const applied: string[] = [];
  const siteObj = store.getSiteById(siteId);
  for (const id of itemIds) {
    const item = store.getFixItemById(id);
    if (!item || item.siteId !== siteId || item.status === 'applied') continue;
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
  return res.json({ ok: true, appliedCount: applied.length, appliedIds: applied, site });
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
  const pack = buildUniversalDeployPack(site, APP_URL, platform, store.getFixItems(siteId));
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

// Background 6-hour WhatsAds reconciliation + 24-hour rollup/buffer retention prune
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
setInterval(() => {
  if (whatsAdsBridgeService.isConfigured()) {
    whatsAdsBridgeService.pullCanonicalAssets().catch((err) => console.warn('[whatsads] sync failed:', err instanceof Error ? err.message : String(err)));
  }
}, SIX_HOURS_MS).unref();

setInterval(() => {
  store.pruneOldData();
  const sb = store.getSupabaseClient();
  if (sb) {
    sb.rpc('prune_genius_seo_storage').then(() => {}, () => {});
  }
}, DAY_MS).unref();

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
    const { Client } = await import('pg');
    const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
    await client.connect();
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
    if (store.getSupabaseClient()) {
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

async function startServer() {
  store.setMigrationRunner(ensureDatabaseMigrations);
  await ensureDatabaseMigrations();
  await store.initSupabaseSync();
  await autoRecoverBrandingFromB2().catch((err) => {
    console.warn('[B2 Auto-Recovery Error]', err instanceof Error ? err.message : err);
  });
  app.all('/api/*', (_req, res) => {
    return res.status(404).json({ ok: false, error: 'not_found' });
  });
  app.all('/v1/*', (_req, res) => {
    return res.status(404).json({ ok: false, error: 'not_found' });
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
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[GENIUS SEO V1.0] Server ready on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
