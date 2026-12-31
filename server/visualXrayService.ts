import crypto from 'crypto';
import type {
  AuditedImageIssueTag,
  AuditedImageItem,
  VisualXrayAnnotation,
  VisualXrayEngineStatus,
} from '../shared/types.js';
import { validateSafePublicUrl } from './security.js';
import { getB2Config, uploadBufferToB2 } from './b2Service.js';
import { fetchPageSpeedScreenshots } from './auditVisualAndIntel.js';
import { store } from './store.js';

export const VISUAL_XRAY_EXT_VERSION = '1.1.0';
const XRAY_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_STORED_ANNOTATIONS = 60;

export interface CachedVisualXrayResult {
  expiresAt: number;
  url: string;
  source: 'cloud_browser' | 'extension_dom' | 'pagespeed_only' | 'none';
  provider: VisualXrayEngineStatus['provider'];
  desktopScreenshotUrl?: string;
  mobileScreenshotUrl?: string;
  desktopScreenshotDataUrl?: string;
  mobileScreenshotDataUrl?: string;
  desktopViewport?: { width: number; height: number };
  mobileViewport?: { width: number; height: number };
  annotations: VisualXrayAnnotation[];
  capturedAt: string;
}

const xrayCache = new Map<string, CachedVisualXrayResult>();
const XRAY_CACHE_MAX_ENTRIES = 30;

function setXrayCache(key: string, value: CachedVisualXrayResult) {
  const now = Date.now();
  if (xrayCache.size >= XRAY_CACHE_MAX_ENTRIES) {
    for (const [k, v] of xrayCache) {
      if (v.expiresAt <= now) xrayCache.delete(k);
    }
  }
  while (xrayCache.size >= XRAY_CACHE_MAX_ENTRIES && !xrayCache.has(key)) {
    const oldestKey = xrayCache.keys().next().value;
    if (oldestKey === undefined) break;
    xrayCache.delete(oldestKey);
  }
  xrayCache.delete(key);
  xrayCache.set(key, value);
}

function cleanEnv(raw?: string): string {
  return String(raw || '').trim().replace(/^['"]|['"]$/g, '');
}

export function getVisualXrayEngineStatus(): VisualXrayEngineStatus {
  const customEndpoint = cleanEnv(process.env.VISUAL_XRAY_ENDPOINT);
  const browserlessToken = cleanEnv(process.env.BROWSERLESS_TOKEN);
  const cfAccount = cleanEnv(process.env.CLOUDFLARE_ACCOUNT_ID);
  const cfToken = cleanEnv(process.env.CLOUDFLARE_API_TOKEN);
  const b2Configured = getB2Config().configured;

  if (customEndpoint && /^https?:\/\//i.test(customEndpoint)) {
    return { cloudConfigured: true, provider: 'custom_endpoint', b2Configured, extensionVersion: VISUAL_XRAY_EXT_VERSION };
  }
  if (browserlessToken) {
    return { cloudConfigured: true, provider: 'browserless', b2Configured, extensionVersion: VISUAL_XRAY_EXT_VERSION };
  }
  if (cfAccount && cfToken) {
    return { cloudConfigured: true, provider: 'cloudflare', b2Configured, extensionVersion: VISUAL_XRAY_EXT_VERSION };
  }
  return { cloudConfigured: false, provider: 'pagespeed_fallback', b2Configured, extensionVersion: VISUAL_XRAY_EXT_VERSION };
}

function normalizeCacheKey(rawUrl: string, organizationId = 'org_public', siteId = 'default'): string {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    u.hash = '';
    const canonicalUrl = u.toString().replace(/\/+$/, '') || u.toString();
    return `${organizationId}:${siteId || 'default'}:${canonicalUrl}`;
  } catch {
    return `${organizationId}:${siteId || 'default'}:${rawUrl.trim().toLowerCase()}`;
  }
}

function extractAttr(tag: string, name: string): string | undefined {
  const dq = tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i'));
  if (dq) return dq[1];
  const sq = tag.match(new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, 'i'));
  if (sq) return sq[1];
  const uq = tag.match(new RegExp(`\\b${name}\\s*=\\s*([^\\s>"']+)`, 'i'));
  if (uq) return uq[1];
  return undefined;
}

function resolveImgUrl(raw: string | undefined, baseUrl: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('data:')) return undefined;
  try {
    const u = new URL(trimmed, baseUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

function inferImageFormat(urlStr: string): string {
  try {
    const path = new URL(urlStr).pathname.toLowerCase();
    const m = path.match(/\.([a-z0-9]{2,5})$/);
    if (m) {
      const ext = m[1];
      if (ext === 'jpeg') return 'jpg';
      if (['jpg', 'png', 'webp', 'avif', 'gif', 'svg', 'ico'].includes(ext)) return ext;
    }
  } catch {
    // ignore
  }
  if (/format=webp/i.test(urlStr)) return 'webp';
  if (/format=avif/i.test(urlStr)) return 'avif';
  if (/format=png/i.test(urlStr)) return 'png';
  return 'unknown';
}

export function extractAuditedImages(pageUrl: string, html: string): AuditedImageItem[] {
  const results: AuditedImageItem[] = [];
  const seen = new Set<string>();
  const matches = html.match(/<img\b[^>]*>/gi) || [];

  for (let i = 0; i < matches.length && results.length < 24; i += 1) {
    const tag = matches[i];
    const rawSrc =
      extractAttr(tag, 'src') ||
      extractAttr(tag, 'data-src') ||
      extractAttr(tag, 'data-lazy-src');
    const url = resolveImgUrl(rawSrc, pageUrl);
    if (!url || seen.has(url)) continue;
    seen.add(url);

    const rawAlt = extractAttr(tag, 'alt');
    const hasAltAttr = rawAlt !== undefined;
    const alt = (rawAlt || '').trim();
    const widthRaw = extractAttr(tag, 'width');
    const heightRaw = extractAttr(tag, 'height');
    const width = widthRaw && /^\d+$/.test(widthRaw.trim()) ? Number(widthRaw.trim()) : undefined;
    const height = heightRaw && /^\d+$/.test(heightRaw.trim()) ? Number(heightRaw.trim()) : undefined;
    const loading = extractAttr(tag, 'loading')?.toLowerCase();
    const format = inferImageFormat(url);

    const issueTags: AuditedImageIssueTag[] = [];
    if (!hasAltAttr) {
      issueTags.push('missing_alt');
    } else if (!alt) {
      issueTags.push('empty_alt');
    }
    if (format === 'png' || format === 'jpg' || format === 'gif') {
      issueTags.push('legacy_format');
    }
    if ((!width || !height) && format !== 'svg') {
      issueTags.push('missing_dimensions');
    }
    try {
      const baseName = new URL(url).pathname.split('/').pop() || '';
      const stem = baseName.replace(/\.[a-z0-9]{2,5}$/i, '');
      if (/^(img|dsc|pxl|photo|image|pic|screenshot|capture|file|unnamed|whatsapp)[-_]?\d*/i.test(stem)) {
        issueTags.push('non_descriptive_name');
      }
    } catch {
      // ignore
    }
    if (i >= 2 && loading !== 'lazy' && format !== 'svg') {
      issueTags.push('no_lazy');
    }

    results.push({
      url,
      alt: alt.slice(0, 140),
      hasAlt: hasAltAttr && alt.length > 0,
      format,
      width,
      height,
      loading,
      issueTags,
    });
  }

  // Prioritize images with real issues first
  return results.sort((a, b) => b.issueTags.length - a.issueTags.length);
}

function parseDataUrlImage(dataUrl: string): { buffer: Buffer; mimeType: string; ext: string } | null {
  const m = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|webp|avif));base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) return null;
  const rawMime = m[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const buffer = Buffer.from(m[2], 'base64');
  if (buffer.length <= 0 || buffer.length > 4 * 1024 * 1024) return null;
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : mimeType === 'image/avif' ? 'avif' : 'jpg';
  return { buffer, mimeType, ext };
}

async function persistScreenshotToB2(params: {
  buffer: Buffer;
  mimeType: string;
  ext: string;
  organizationId: string;
  siteId?: string;
  label: string;
  targetUrl: string;
}): Promise<string | null> {
  if (!getB2Config().configured) return null;
  try {
    const hash = crypto.createHash('sha256').update(params.buffer).digest('hex').slice(0, 10);
    const filename = `xray-${params.label}-${hash}.${params.ext}`;
    const uploaded = await uploadBufferToB2({
      organizationId: params.organizationId || 'org_public',
      siteId: params.siteId,
      purpose: 'audit-xray',
      filename,
      mimeType: params.mimeType,
      buffer: params.buffer,
    });
    const asset = store.registerB2Asset({
      organizationId: params.organizationId || 'org_public',
      siteId: params.siteId,
      filename,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      sha256Hash: uploaded.sha256Hash,
      b2Bucket: uploaded.bucket,
      b2ObjectKey: uploaded.objectKey,
      mediaKind: 'image',
      classification: 'informative',
      isPublic: true,
      altText: `Capture Rayons X (${params.label}) — ${params.targetUrl}`.slice(0, 180),
      seoStatus: 'optimized',
      publicUrl: uploaded.publicUrl || undefined,
    });
    const publicUrl = uploaded.publicUrl || `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
    store.setB2AssetPublicUrl(asset.id, publicUrl);
    return publicUrl;
  } catch (err) {
    console.warn('[VisualXray B2 upload skipped]', err instanceof Error ? err.message : err);
    return null;
  }
}

// Browserless /function script executed remotely inside headless Chromium
function buildBrowserlessScript(targetUrl: string, viewport: { width: number; height: number }, kind: 'desktop' | 'mobile'): string {
  return `
export default async ({ page }) => {
  await page.setViewport({ width: ${viewport.width}, height: ${viewport.height}, deviceScaleFactor: 1, isMobile: ${kind === 'mobile'} });
  await page.goto(${JSON.stringify(targetUrl)}, { waitUntil: 'networkidle2', timeout: 20000 }).catch(() => {});
  const data = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const items = [];
    const pushItem = (el, category, severity, label, detail, fixHint, metric) => {
      if (items.length >= 25) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return;
      const idPart = el.id ? '#' + el.id : '';
      const clsPart = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/)[0] : '';
      items.push({
        id: 'xr_' + items.length + '_' + category,
        category,
        severity,
        x: Math.round(r.left),
        y: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
        viewportWidth: vw,
        viewportHeight: vh,
        selector: (el.tagName.toLowerCase() + idPart + clsPart).slice(0, 80),
        label,
        detail,
        fixHint,
        metric: metric || (Math.round(r.width) + '×' + Math.round(r.height) + ' px'),
      });
    };
    document.querySelectorAll('img').forEach((img) => {
      const alt = img.getAttribute('alt');
      if (alt === null || !alt.trim()) {
        pushItem(img, 'image', 'warning', 'Image sans texte alternatif (alt)', 'Les moteurs de recherche et lecteurs d’écran ne peuvent pas décrire cette image.', 'Ajoutez un attribut alt descriptif en quelques mots.');
      } else if (!img.complete || img.naturalWidth === 0) {
        pushItem(img, 'image', 'critical', 'Image cassée ou introuvable', 'Le fichier image ne se charge pas sur la page.', 'Vérifiez l’URL de l’image ou remplacez-la.');
      }
    });
    document.querySelectorAll('a, button').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4 && (r.width < 44 || r.height < 44)) {
        pushItem(el, 'tap_target', 'warning', 'Zone cliquable trop petite', 'Les éléments inférieurs à 44×44 px sont difficiles à toucher sur mobile.', 'Agrandissez le padding ou min-height à 44 px.', Math.round(r.width) + '×' + Math.round(r.height) + ' px');
      }
      if (el.tagName === 'A') {
        const href = (el.getAttribute('href') || '').trim();
        if (!href || href === '#' || href.toLowerCase().startsWith('javascript:')) {
          pushItem(el, 'link', 'warning', 'Lien vide ou inactif', 'Ce lien ne mène vers aucune destination réelle.', 'Remplacez href="#" par une URL valide ou un bouton.');
        }
      }
    });
    const h1s = Array.from(document.querySelectorAll('h1'));
    if (h1s.length > 1) {
      h1s.slice(1).forEach((h) => pushItem(h, 'heading', 'warning', 'Titre H1 multiple', h1s.length + ' balises H1 détectées sur cette page.', 'Gardez un seul titre H1 principal et passez les autres en H2.'));
    }
    return { vw, vh, items };
  });
  const buf = await page.screenshot({ type: 'jpeg', quality: 78, fullPage: false });
  return {
    data: {
      viewportWidth: data.vw,
      viewportHeight: data.vh,
      items: data.items,
      screenshotBase64: buf.toString('base64'),
      mimeType: 'image/jpeg',
    },
    type: 'application/json',
  };
};
`;
}

async function runBrowserlessViewport(
  targetUrl: string,
  viewport: { width: number; height: number },
  kind: 'desktop' | 'mobile'
): Promise<{ buffer: Buffer; mimeType: string; ext: string; annotations: VisualXrayAnnotation[] } | null> {
  const token = cleanEnv(process.env.BROWSERLESS_TOKEN);
  if (!token) return null;
  const baseUrl = (cleanEnv(process.env.BROWSERLESS_URL) || 'https://production-sfo.browserless.io').replace(/\/+$/, '');
  const endpoint = `${baseUrl}/function?token=${encodeURIComponent(token)}`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/javascript' },
      body: buildBrowserlessScript(targetUrl, viewport, kind),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      viewportWidth?: number;
      viewportHeight?: number;
      items?: Array<Partial<VisualXrayAnnotation>>;
      screenshotBase64?: string;
      mimeType?: string;
    };
    if (!json.screenshotBase64) return null;
    const buffer = Buffer.from(json.screenshotBase64, 'base64');
    if (buffer.length <= 0) return null;
    const annotations: VisualXrayAnnotation[] = sanitizeAnnotations(json.items || [], kind, 'cloud_browser', {
      width: json.viewportWidth || viewport.width,
      height: json.viewportHeight || viewport.height,
    });
    return { buffer, mimeType: 'image/jpeg', ext: 'jpg', annotations };
  } catch {
    return null;
  }
}

async function runCloudflareScreenshot(
  targetUrl: string,
  viewport: { width: number; height: number }
): Promise<{ buffer: Buffer; mimeType: string; ext: string } | null> {
  const accountId = cleanEnv(process.env.CLOUDFLARE_ACCOUNT_ID);
  const apiToken = cleanEnv(process.env.CLOUDFLARE_API_TOKEN);
  if (!accountId || !apiToken) return null;
  try {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/browser-rendering/screenshot`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: targetUrl,
        viewport: { width: viewport.width, height: viewport.height },
        gotoOptions: { waitUntil: 'networkidle2', timeout: 20000 },
        screenshotOptions: { type: 'jpeg', quality: 80, fullPage: false },
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || 'image/jpeg';
    if (!ct.includes('image/')) return null;
    const ab = await res.arrayBuffer();
    const buffer = Buffer.from(ab);
    if (buffer.length <= 0) return null;
    return { buffer, mimeType: 'image/jpeg', ext: 'jpg' };
  } catch {
    return null;
  }
}

async function runCustomEndpointViewport(
  targetUrl: string,
  viewport: { width: number; height: number },
  kind: 'desktop' | 'mobile'
): Promise<{ buffer: Buffer; mimeType: string; ext: string; annotations: VisualXrayAnnotation[] } | null> {
  const endpoint = cleanEnv(process.env.VISUAL_XRAY_ENDPOINT);
  if (!endpoint || !/^https?:\/\//i.test(endpoint)) return null;
  const apiKey = cleanEnv(process.env.VISUAL_XRAY_API_KEY);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ url: targetUrl, viewport, kind }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      screenshotBase64?: string;
      mimeType?: string;
      viewportWidth?: number;
      viewportHeight?: number;
      annotations?: Array<Partial<VisualXrayAnnotation>>;
    };
    if (!json.screenshotBase64) return null;
    const buffer = Buffer.from(json.screenshotBase64, 'base64');
    if (buffer.length <= 0) return null;
    const mimeType = json.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const ext = mimeType === 'image/png' ? 'png' : 'jpg';
    const annotations = sanitizeAnnotations(json.annotations || [], kind, 'cloud_browser', {
      width: json.viewportWidth || viewport.width,
      height: json.viewportHeight || viewport.height,
    });
    return { buffer, mimeType, ext, annotations };
  } catch {
    return null;
  }
}

const VALID_CATEGORIES = new Set<VisualXrayAnnotation['category']>([
  'image',
  'tap_target',
  'heading',
  'link',
  'contrast',
  'font',
]);
const VALID_SEVERITIES = new Set<VisualXrayAnnotation['severity']>(['critical', 'warning', 'info']);

export function sanitizeAnnotations(
  rawList: Array<Partial<VisualXrayAnnotation>>,
  viewport: 'desktop' | 'mobile',
  source: 'cloud_browser' | 'extension_dom',
  fallbackViewport: { width: number; height: number }
): VisualXrayAnnotation[] {
  const clean: VisualXrayAnnotation[] = [];
  for (let i = 0; i < rawList.length && clean.length < MAX_STORED_ANNOTATIONS; i += 1) {
    const item = rawList[i];
    const vw = Math.max(200, Math.min(4000, Number(item.viewportWidth) || fallbackViewport.width));
    const vh = Math.max(200, Math.min(8000, Number(item.viewportHeight) || fallbackViewport.height));
    const x = Number(item.x);
    const y = Number(item.y);
    const width = Number(item.width);
    const height = Number(item.height);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) continue;
    if (width <= 0 || height <= 0) continue;
    const category = VALID_CATEGORIES.has(item.category as VisualXrayAnnotation['category'])
      ? (item.category as VisualXrayAnnotation['category'])
      : 'tap_target';
    const severity = VALID_SEVERITIES.has(item.severity as VisualXrayAnnotation['severity'])
      ? (item.severity as VisualXrayAnnotation['severity'])
      : 'warning';
    clean.push({
      id: String(item.id || `xr_${viewport}_${i}`).slice(0, 60),
      category,
      severity,
      viewport,
      x: Math.max(0, Math.min(vw, Math.round(x))),
      y: Math.max(0, Math.min(vh, Math.round(y))),
      width: Math.max(1, Math.min(vw, Math.round(width))),
      height: Math.max(1, Math.min(vh, Math.round(height))),
      viewportWidth: vw,
      viewportHeight: vh,
      selector: String(item.selector || 'element').slice(0, 120),
      label: String(item.label || 'Anomalie visuelle').slice(0, 120),
      detail: String(item.detail || '').slice(0, 320),
      fixHint: String(item.fixHint || '').slice(0, 260),
      metric: item.metric ? String(item.metric).slice(0, 60) : undefined,
      source,
    });
  }
  return clean;
}

export function getCachedVisualXray(
  rawUrl: string,
  organizationId = 'org_public',
  siteId = 'default'
): CachedVisualXrayResult | null {
  const key = normalizeCacheKey(rawUrl, organizationId, siteId);
  const hit = xrayCache.get(key);
  if (!hit || hit.expiresAt <= Date.now()) return null;
  return hit;
}

export async function ingestExtensionVisualXray(params: {
  url: string;
  viewport: 'desktop' | 'mobile';
  viewportWidth: number;
  viewportHeight: number;
  annotations: Array<Partial<VisualXrayAnnotation>>;
  screenshotDataUrl?: string;
  organizationId?: string;
  siteId?: string;
}): Promise<{ ok: boolean; cached: CachedVisualXrayResult; storedInB2: boolean }> {
  const safe = await validateSafePublicUrl(params.url, { requireHttps: false, resolveDns: false });
  if (!safe.ok || !safe.normalizedUrl) {
    throw new Error('URL invalide pour la capture Rayons X.');
  }
  const orgId = params.organizationId || 'org_public';
  const scopedSiteId = params.siteId || 'default';
  const key = normalizeCacheKey(safe.normalizedUrl, orgId, scopedSiteId);
  const existing = getCachedVisualXray(safe.normalizedUrl, orgId, scopedSiteId);
  const cleanAnn = sanitizeAnnotations(params.annotations || [], params.viewport, 'extension_dom', {
    width: params.viewportWidth,
    height: params.viewportHeight,
  });

  let uploadedUrl: string | undefined;
  let storedInB2 = false;
  if (params.screenshotDataUrl) {
    const parsed = parseDataUrlImage(params.screenshotDataUrl);
    if (parsed) {
      const b2Url = await persistScreenshotToB2({
        buffer: parsed.buffer,
        mimeType: parsed.mimeType,
        ext: parsed.ext,
        organizationId: params.organizationId || 'org_public',
        siteId: params.siteId,
        label: `ext-${params.viewport}`,
        targetUrl: safe.normalizedUrl,
      });
      if (b2Url) {
        uploadedUrl = b2Url;
        storedInB2 = true;
      }
    }
  }

  const otherAnnotations = (existing?.annotations || []).filter((a) => a.viewport !== params.viewport);
  const next: CachedVisualXrayResult = {
    expiresAt: Date.now() + XRAY_CACHE_TTL_MS,
    url: safe.normalizedUrl,
    source: 'extension_dom',
    provider: existing?.provider || getVisualXrayEngineStatus().provider,
    desktopScreenshotUrl: params.viewport === 'desktop' ? uploadedUrl || existing?.desktopScreenshotUrl : existing?.desktopScreenshotUrl,
    mobileScreenshotUrl: params.viewport === 'mobile' ? uploadedUrl || existing?.mobileScreenshotUrl : existing?.mobileScreenshotUrl,
    // Keep zero base64 persisted when B2 succeeded; only pass transient in-memory preview if B2 is disabled
    desktopScreenshotDataUrl:
      params.viewport === 'desktop'
        ? uploadedUrl
          ? undefined
          : params.screenshotDataUrl || existing?.desktopScreenshotDataUrl
        : existing?.desktopScreenshotDataUrl,
    mobileScreenshotDataUrl:
      params.viewport === 'mobile'
        ? uploadedUrl
          ? undefined
          : params.screenshotDataUrl || existing?.mobileScreenshotDataUrl
        : existing?.mobileScreenshotDataUrl,
    desktopViewport:
      params.viewport === 'desktop'
        ? { width: params.viewportWidth, height: params.viewportHeight }
        : existing?.desktopViewport,
    mobileViewport:
      params.viewport === 'mobile'
        ? { width: params.viewportWidth, height: params.viewportHeight }
        : existing?.mobileViewport,
    annotations: [...otherAnnotations, ...cleanAnn].slice(0, MAX_STORED_ANNOTATIONS),
    capturedAt: new Date().toISOString(),
  };

  setXrayCache(key, next);
  return { ok: true, cached: next, storedInB2 };
}

export async function runVisualXrayScan(params: {
  url: string;
  organizationId?: string;
  siteId?: string;
  forceRefresh?: boolean;
}): Promise<CachedVisualXrayResult> {
  const safe = await validateSafePublicUrl(params.url, { requireHttps: false, resolveDns: true });
  const engine = getVisualXrayEngineStatus();
  if (!safe.ok || !safe.normalizedUrl) {
    return {
      expiresAt: Date.now() + 60_000,
      url: params.url,
      source: 'none',
      provider: engine.provider,
      annotations: [],
      capturedAt: new Date().toISOString(),
    };
  }

  const orgId = params.organizationId || 'org_public';
  const scopedSiteId = params.siteId || 'default';
  const key = normalizeCacheKey(safe.normalizedUrl, orgId, scopedSiteId);
  const existing = !params.forceRefresh ? getCachedVisualXray(safe.normalizedUrl, orgId, scopedSiteId) : null;
  if (existing && (existing.source === 'extension_dom' || existing.source === 'cloud_browser')) {
    return existing;
  }

  // Try Option A: Real Cloud Headless Browser (pixel-exact bounding boxes + real viewport screenshots)
  if (engine.cloudConfigured) {
    const desktopVp = { width: 1440, height: 900 };
    const mobileVp = { width: 390, height: 844 };

    let desktopRes: { buffer: Buffer; mimeType: string; ext: string; annotations: VisualXrayAnnotation[] } | null = null;
    let mobileRes: { buffer: Buffer; mimeType: string; ext: string; annotations: VisualXrayAnnotation[] } | null = null;

    if (engine.provider === 'custom_endpoint') {
      [desktopRes, mobileRes] = await Promise.all([
        runCustomEndpointViewport(safe.normalizedUrl, desktopVp, 'desktop'),
        runCustomEndpointViewport(safe.normalizedUrl, mobileVp, 'mobile'),
      ]);
    } else if (engine.provider === 'browserless') {
      [desktopRes, mobileRes] = await Promise.all([
        runBrowserlessViewport(safe.normalizedUrl, desktopVp, 'desktop'),
        runBrowserlessViewport(safe.normalizedUrl, mobileVp, 'mobile'),
      ]);
    } else if (engine.provider === 'cloudflare') {
      const [cfDesktop, cfMobile] = await Promise.all([
        runCloudflareScreenshot(safe.normalizedUrl, desktopVp),
        runCloudflareScreenshot(safe.normalizedUrl, mobileVp),
      ]);
      if (cfDesktop) desktopRes = { ...cfDesktop, annotations: [] };
      if (cfMobile) mobileRes = { ...cfMobile, annotations: [] };
    }

    if (desktopRes || mobileRes) {
      const [deskB2, mobB2] = await Promise.all([
        desktopRes
          ? persistScreenshotToB2({
              buffer: desktopRes.buffer,
              mimeType: desktopRes.mimeType,
              ext: desktopRes.ext,
              organizationId: params.organizationId || 'org_public',
              siteId: params.siteId,
              label: 'desktop',
              targetUrl: safe.normalizedUrl,
            })
          : Promise.resolve(null),
        mobileRes
          ? persistScreenshotToB2({
              buffer: mobileRes.buffer,
              mimeType: mobileRes.mimeType,
              ext: mobileRes.ext,
              organizationId: params.organizationId || 'org_public',
              siteId: params.siteId,
              label: 'mobile',
              targetUrl: safe.normalizedUrl,
            })
          : Promise.resolve(null),
      ]);

      const result: CachedVisualXrayResult = {
        expiresAt: Date.now() + XRAY_CACHE_TTL_MS,
        url: safe.normalizedUrl,
        source: 'cloud_browser',
        provider: engine.provider,
        desktopScreenshotUrl: deskB2 || undefined,
        mobileScreenshotUrl: mobB2 || undefined,
        desktopScreenshotDataUrl:
          !deskB2 && desktopRes ? `data:${desktopRes.mimeType};base64,${desktopRes.buffer.toString('base64')}` : undefined,
        mobileScreenshotDataUrl:
          !mobB2 && mobileRes ? `data:${mobileRes.mimeType};base64,${mobileRes.buffer.toString('base64')}` : undefined,
        desktopViewport: desktopVp,
        mobileViewport: mobileVp,
        annotations: [...(desktopRes?.annotations || []), ...(mobileRes?.annotations || [])],
        capturedAt: new Date().toISOString(),
      };
      setXrayCache(key, result);
      return result;
    }
  }

  // Honest Fallback: Existing live Google PageSpeed Insights screenshots (+ B2 upload when configured)
  const psi = await fetchPageSpeedScreenshots(safe.normalizedUrl);
  let psiDeskUrl: string | undefined;
  let psiMobUrl: string | undefined;
  if (getB2Config().configured) {
    if (psi.desktop) {
      const parsed = parseDataUrlImage(psi.desktop);
      if (parsed) {
        psiDeskUrl =
          (await persistScreenshotToB2({
            buffer: parsed.buffer,
            mimeType: parsed.mimeType,
            ext: parsed.ext,
            organizationId: params.organizationId || 'org_public',
            siteId: params.siteId,
            label: 'psi-desktop',
            targetUrl: safe.normalizedUrl,
          })) || undefined;
      }
    }
    if (psi.mobile) {
      const parsed = parseDataUrlImage(psi.mobile);
      if (parsed) {
        psiMobUrl =
          (await persistScreenshotToB2({
            buffer: parsed.buffer,
            mimeType: parsed.mimeType,
            ext: parsed.ext,
            organizationId: params.organizationId || 'org_public',
            siteId: params.siteId,
            label: 'psi-mobile',
            targetUrl: safe.normalizedUrl,
          })) || undefined;
      }
    }
  }

  const fallback: CachedVisualXrayResult = {
    expiresAt: Date.now() + XRAY_CACHE_TTL_MS,
    url: safe.normalizedUrl,
    source: psi.source === 'pagespeed_live' ? 'pagespeed_only' : 'none',
    provider: 'pagespeed_fallback',
    desktopScreenshotUrl: psiDeskUrl,
    mobileScreenshotUrl: psiMobUrl,
    desktopScreenshotDataUrl: psiDeskUrl ? undefined : psi.desktop,
    mobileScreenshotDataUrl: psiMobUrl ? undefined : psi.mobile,
    annotations: [],
    capturedAt: new Date().toISOString(),
  };
  setXrayCache(key, fallback);
  return fallback;
}
