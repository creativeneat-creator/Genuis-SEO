import crypto from 'crypto';
import type {
  ImageAuditItem,
  ImageAuditReport,
  PageSpeedAuditOpportunity,
  PageSpeedStrategyResult,
} from '../shared/types.js';
import { validateSafePublicUrl } from './security.js';
import { safeFetchWithRedirectGuard } from './crawlerService.js';

const psiCache = new Map<string, { expiresAt: number; data: PageSpeedStrategyResult }>();
const PSI_CACHE_TTL_MS = 10 * 60 * 1000;
const PSI_CACHE_MAX_ENTRIES = 100;

function setPsiCache(key: string, data: PageSpeedStrategyResult) {
  const now = Date.now();
  if (psiCache.size >= PSI_CACHE_MAX_ENTRIES) {
    for (const [k, v] of psiCache.entries()) {
      if (v.expiresAt <= now) psiCache.delete(k);
    }
    while (psiCache.size >= PSI_CACHE_MAX_ENTRIES) {
      const oldest = psiCache.keys().next().value;
      if (oldest === undefined) break;
      psiCache.delete(oldest);
    }
  }
  psiCache.set(key, { expiresAt: now + PSI_CACHE_TTL_MS, data });
}

function extractMetric(audits: Record<string, any>, id: string): number | null {
  const val = audits?.[id]?.numericValue;
  return typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(id === 'cumulative-layout-shift' ? 3 : 0)) : null;
}

function extractScorePct(cat?: { score?: number | null }): number | null {
  if (!cat || typeof cat.score !== 'number') return null;
  return Math.round(cat.score * 100);
}

/**
 * Queries the official Google PageSpeed Insights API v5 (same Lighthouse + CrUX engine as Google).
 * Transparently reports `source: 'google_psi_official'` when returned by Google, or
 * `source: 'heuristic_unavailable'` with an explicit notice when rate-limited / unreachable.
 */
export async function runOfficialPageSpeedAudit(
  targetUrl: string,
  strategy: 'mobile' | 'desktop' = 'mobile'
): Promise<PageSpeedStrategyResult> {
  const safe = await validateSafePublicUrl(targetUrl, { requireHttps: false, resolveDns: true });
  if (!safe.ok || !safe.normalizedUrl) {
    return {
      strategy,
      source: 'heuristic_unavailable',
      fetchedAt: new Date().toISOString(),
      url: targetUrl,
      scores: { performance: null, accessibility: null, bestPractices: null, seo: null },
      labMetrics: { lcpMs: null, cls: null, inpMs: null, fcpMs: null, ttfbMs: null, speedIndexMs: null, tbtMs: null },
      fieldCrux: null,
      opportunities: [],
      diagnosticsCount: 0,
      notice: `URL refusée : ${safe.reason || 'invalid_url'}.`,
    };
  }

  const cacheKey = `${strategy}:${safe.normalizedUrl}`;
  const cached = psiCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const apiKey = (process.env.GOOGLE_PAGESPEED_API_KEY || process.env.PSI_API_KEY || '').trim();
  const params = new URLSearchParams({
    url: safe.normalizedUrl,
    strategy,
  });
  params.append('category', 'performance');
  params.append('category', 'accessibility');
  params.append('category', 'best-practices');
  params.append('category', 'seo');
  if (apiKey) params.set('key', apiKey);

  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 28000);
    const res = await fetch(endpoint, { signal: ctrl.signal });
    clearTimeout(timer);

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({} as any));
      const msg = errBody?.error?.message || `HTTP ${res.status}`;
      return {
        strategy,
        source: 'heuristic_unavailable',
        fetchedAt: new Date().toISOString(),
        url: safe.normalizedUrl,
        scores: { performance: null, accessibility: null, bestPractices: null, seo: null },
        labMetrics: { lcpMs: null, cls: null, inpMs: null, fcpMs: null, ttfbMs: null, speedIndexMs: null, tbtMs: null },
        fieldCrux: null,
        opportunities: [],
        diagnosticsCount: 0,
        notice:
          res.status === 429
            ? 'Quota public Google PageSpeed temporairement atteint. Ajoutez GOOGLE_PAGESPEED_API_KEY côté serveur pour des appels illimités.'
            : `Réponse Google PageSpeed indisponible (${msg}).`,
      };
    }

    const json = (await res.json()) as any;
    const lh = json?.lighthouseResult;
    const cats = lh?.categories || {};
    const audits = lh?.audits || {};
    const loadingExp = json?.loadingExperience?.metrics || {};

    const opportunities: PageSpeedAuditOpportunity[] = Object.values(audits)
      .filter(
        (a: any) =>
          a &&
          a.details?.type === 'opportunity' &&
          (typeof a.score === 'number' ? a.score < 0.9 : false)
      )
      .map((a: any) => ({
        id: String(a.id || ''),
        title: String(a.title || a.id || ''),
        displayValue: a.displayValue ? String(a.displayValue) : undefined,
        savingsMs: typeof a.details?.overallSavingsMs === 'number' ? Math.round(a.details.overallSavingsMs) : undefined,
        savingsBytes: typeof a.details?.overallSavingsBytes === 'number' ? Math.round(a.details.overallSavingsBytes) : undefined,
        score: typeof a.score === 'number' ? Math.round(a.score * 100) : null,
      }))
      .sort((a, b) => (b.savingsMs || 0) - (a.savingsMs || 0) || (b.savingsBytes || 0) - (a.savingsBytes || 0))
      .slice(0, 12);

    const diagnosticsCount = Object.values(audits).filter(
      (a: any) => a && a.details?.type === 'table' && typeof a.score === 'number' && a.score < 0.9
    ).length;

    const fieldCrux = Object.keys(loadingExp).length
      ? {
          overallCategory: json?.loadingExperience?.overall_category || undefined,
          lcpMs: loadingExp?.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? null,
          inpMs: loadingExp?.INTERACTION_TO_NEXT_PAINT?.percentile ?? null,
          cls:
            typeof loadingExp?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile === 'number'
              ? Number((loadingExp.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100).toFixed(3))
              : null,
          fcpMs: loadingExp?.FIRST_CONTENTFUL_PAINT_MS?.percentile ?? null,
        }
      : null;

    const result: PageSpeedStrategyResult = {
      strategy,
      source: 'google_psi_official',
      fetchedAt: new Date().toISOString(),
      url: safe.normalizedUrl,
      scores: {
        performance: extractScorePct(cats.performance),
        accessibility: extractScorePct(cats.accessibility),
        bestPractices: extractScorePct(cats['best-practices']),
        seo: extractScorePct(cats.seo),
      },
      labMetrics: {
        lcpMs: extractMetric(audits, 'largest-contentful-paint'),
        cls: extractMetric(audits, 'cumulative-layout-shift'),
        inpMs: extractMetric(audits, 'interaction-to-next-paint') ?? extractMetric(audits, 'max-potential-fid'),
        fcpMs: extractMetric(audits, 'first-contentful-paint'),
        ttfbMs: extractMetric(audits, 'server-response-time'),
        speedIndexMs: extractMetric(audits, 'speed-index'),
        tbtMs: extractMetric(audits, 'total-blocking-time'),
      },
      fieldCrux,
      opportunities,
      diagnosticsCount,
    };

    setPsiCache(cacheKey, result);
    return result;
  } catch (err) {
    return {
      strategy,
      source: 'heuristic_unavailable',
      fetchedAt: new Date().toISOString(),
      url: safe.normalizedUrl,
      scores: { performance: null, accessibility: null, bestPractices: null, seo: null },
      labMetrics: { lcpMs: null, cls: null, inpMs: null, fcpMs: null, ttfbMs: null, speedIndexMs: null, tbtMs: null },
      fieldCrux: null,
      opportunities: [],
      diagnosticsCount: 0,
      notice:
        err instanceof Error && err.name === 'AbortError'
          ? 'Délai dépassé auprès de Google PageSpeed Insights (28 s).'
          : `Impossible de contacter Google PageSpeed Insights (${err instanceof Error ? err.message : 'erreur réseau'}).`,
    };
  }
}

function getAttr(tag: string, name: string): string {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
}

function isFilenameDescriptive(filename: string): boolean {
  const base = filename.split('?')[0].split('#')[0].replace(/\.[^.]+$/, '').toLowerCase();
  if (!base || base.length < 4) return false;
  if (/^(img|dsc|pxl|photo|image|pic|screenshot|capture|file|unnamed|whatsapp)[-_]?\d+/i.test(base)) return false;
  if (/^[0-9a-f]{12,}$/.test(base)) return false;
  return /[a-z]{3,}/.test(base);
}

/**
 * Deep Image SEO, Indexability & Performance Scanner.
 * Checks alt quality/duplication, explicit width/height (CLS), lazy-loading on LCP hero images,
 * modern formats (WebP/AVIF/SVG), mixed HTTP content, robots.txt disallow rules, og:image,
 * and real HTTP HEAD checks (status + Content-Length) for up to 20 images.
 */
export async function runDeepImageAudit(siteId: string, targetUrl: string): Promise<ImageAuditReport> {
  const safe = await validateSafePublicUrl(targetUrl, { requireHttps: false, resolveDns: true });
  if (!safe.ok || !safe.normalizedUrl) {
    throw new Error(`URL invalide : ${safe.reason || 'rejected'}`);
  }

  const pageUrl = safe.normalizedUrl;
  const origin = new URL(pageUrl).origin;

  let html = '';
  try {
    const fetched = await safeFetchWithRedirectGuard(pageUrl, {
      timeoutMs: 12000,
      maxBytes: 1_500_000,
      userAgent: 'GenuisSEO-ImageAuditor/2.0 (+https://genuis-seo.com)',
    });
    if (fetched.res.ok) {
      html = new TextDecoder('utf-8', { fatal: false }).decode(fetched.bytes);
    }
  } catch {
    html = '';
  }

  // Check robots.txt for image blocking rules matching '*' or Googlebot-Image / Googlebot
  let robotsDisallowsImages = false;
  const disallowedPrefixes: string[] = [];
  try {
    const rFetched = await safeFetchWithRedirectGuard(`${origin}/robots.txt`, {
      timeoutMs: 5000,
      maxBytes: 128_000,
      accept: 'text/plain,*/*',
    });
    if (rFetched.res.ok) {
      const robotsTxt = new TextDecoder('utf-8', { fatal: false }).decode(rFetched.bytes);
      const lines = robotsTxt.split(/\r?\n/);
      let appliesToImages = false;
      for (const raw of lines) {
        const line = raw.split('#')[0].trim();
        if (!line) continue;
        const uaMatch = line.match(/^User-agent:\s*(\S+)/i);
        if (uaMatch) {
          const ua = uaMatch[1].toLowerCase();
          appliesToImages = ua === '*' || ua === 'googlebot' || ua === 'googlebot-image';
          continue;
        }
        if (!appliesToImages) continue;
        const m = line.match(/^Disallow:\s*(\S+)/i);
        if (m) {
          const rule = m[1];
          disallowedPrefixes.push(rule);
          if (/\/(images?|img|media|uploads?)/i.test(rule) || /\.(png|jpe?g|webp|avif|gif)/i.test(rule)) {
            robotsDisallowsImages = true;
          }
        }
      }
    }
  } catch {
    // ignore robots fetch failure
  }

  // Extract og:image
  const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  const ogImageUrl = ogMatch?.[1]?.trim() || '';

  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  const altCounts = new Map<string, number>();
  const parsed = imgTags.slice(0, 60).map((tag, idx) => {
    const rawSrc = getAttr(tag, 'src') || getAttr(tag, 'data-src');
    const alt = getAttr(tag, 'alt');
    const widthAttr = getAttr(tag, 'width');
    const heightAttr = getAttr(tag, 'height');
    const loadingAttr = getAttr(tag, 'loading').toLowerCase();
    const fetchPriorityAttr = getAttr(tag, 'fetchpriority').toLowerCase();

    if (alt) {
      const norm = alt.toLowerCase();
      altCounts.set(norm, (altCounts.get(norm) || 0) + 1);
    }

    let resolvedSrc = rawSrc;
    try {
      if (rawSrc && !/^data:/i.test(rawSrc)) {
        resolvedSrc = new URL(rawSrc, pageUrl).href;
      }
    } catch {
      resolvedSrc = rawSrc;
    }

    const filename = (() => {
      try {
        return resolvedSrc && !/^data:/i.test(resolvedSrc) ? new URL(resolvedSrc).pathname.split('/').pop() || 'image' : 'inline-data';
      } catch {
        return rawSrc.split('/').pop()?.split('?')[0] || 'image';
      }
    })();

    const extMatch = filename.toLowerCase().match(/\.(webp|avif|svg|png|jpe?g|gif|bmp|ico)(?:$|\?)/);
    const format = rawSrc.startsWith('data:') ? 'base64-inline' : extMatch?.[1]?.toUpperCase() || 'INCONNU';

    return {
      idx,
      src: resolvedSrc || '(src manquant)',
      filename,
      format,
      alt,
      widthAttr,
      heightAttr,
      loadingAttr,
      fetchPriorityAttr,
    };
  });

  // Perform real HTTP HEAD checks on first 20 validated public remote images (anti-SSRF)
  const headResults = new Map<string, { status: number | null; bytes: number | null }>();
  const toCheck = Array.from(
    new Set(parsed.map((p) => p.src).filter((s) => /^https?:\/\//i.test(s)))
  ).slice(0, 20);

  await Promise.all(
    toCheck.map(async (imgUrl) => {
      try {
        const check = await validateSafePublicUrl(imgUrl, { requireHttps: false, resolveDns: true });
        if (!check.ok || !check.normalizedUrl) {
          headResults.set(imgUrl, { status: null, bytes: null });
          return;
        }
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        try {
          const r = await fetch(check.normalizedUrl, {
            method: 'HEAD',
            redirect: 'manual',
            signal: ctrl.signal,
          });
          const cl = r.headers.get('content-length');
          headResults.set(imgUrl, {
            status: r.status,
            bytes: cl && /^\d+$/.test(cl) ? Number(cl) : null,
          });
        } finally {
          clearTimeout(timer);
        }
      } catch {
        headResults.set(imgUrl, { status: null, bytes: null });
      }
    })
  );

  let brokenCount = 0;
  let missingAltCount = 0;
  let heavyCount = 0;
  let nonModernCount = 0;
  let missingDimensionsCount = 0;
  let lazyHeroCount = 0;
  let totalBytesSampled = 0;
  let totalSavingsKb = 0;

  const items: ImageAuditItem[] = parsed.map((p) => {
    const issues: string[] = [];
    const head = headResults.get(p.src);
    const httpStatus = head?.status ?? null;
    const contentLengthBytes = head?.bytes ?? null;
    if (contentLengthBytes) totalBytesSampled += contentLengthBytes;

    const isAboveFoldCandidate = p.idx < 2;
    const lazyLoadedHeroRisk = isAboveFoldCandidate && p.loadingAttr === 'lazy';
    const hasAlt = Boolean(p.alt.trim());
    const altDuplicate = hasAlt && (altCounts.get(p.alt.toLowerCase()) || 0) > 1;
    const hasDimensions = Boolean(p.widthAttr && p.heightAttr);
    const isModernFormat = ['WEBP', 'AVIF', 'SVG'].includes(p.format);
    const isMixedContent = pageUrl.startsWith('https://') && p.src.startsWith('http://');
    const descriptiveFilename = p.format === 'base64-inline' ? false : isFilenameDescriptive(p.filename);
    let blockedByRobots = false;
    try {
      if (p.src.startsWith(origin)) {
        const pathOnly = new URL(p.src).pathname;
        blockedByRobots = disallowedPrefixes.some((pref) => pref !== '/' && pathOnly.startsWith(pref));
      }
    } catch {
      blockedByRobots = false;
    }

    let estSavingsKb = 0;
    if (httpStatus !== null && httpStatus >= 400) {
      brokenCount++;
      issues.push(`Image cassée (HTTP ${httpStatus})`);
    }
    if (blockedByRobots) {
      issues.push('Bloquée par robots.txt (non indexable Google Images)');
    }
    if (isMixedContent) {
      issues.push('Contenu mixte HTTP sur page HTTPS');
    }
    if (!hasAlt) {
      missingAltCount++;
      issues.push('Attribut ALT manquant');
    } else if (altDuplicate) {
      issues.push('Texte ALT dupliqué sur la page');
    }
    if (!hasDimensions) {
      missingDimensionsCount++;
      issues.push('width/height absents (risque de CLS)');
    }
    if (lazyLoadedHeroRisk) {
      lazyHeroCount++;
      issues.push('loading="lazy" sur une image visible en haut (ralentit le LCP)');
    }
    if (isAboveFoldCandidate && p.fetchPriorityAttr !== 'high' && p.idx === 0) {
      issues.push('Ajoutez fetchpriority="high" sur l’image principale');
    }
    if (p.format === 'base64-inline') {
      issues.push('Image embarquée en base64 (alourdit le HTML, non cachable)');
      estSavingsKb += 35;
    } else if (!isModernFormat && p.format !== 'INCONNU') {
      nonModernCount++;
      issues.push(`Format ancien (${p.format}) → préférer WebP/AVIF`);
      estSavingsKb += contentLengthBytes ? Math.round((contentLengthBytes * 0.45) / 1024) : 45;
    }
    if (contentLengthBytes && contentLengthBytes > 150 * 1024) {
      heavyCount++;
      issues.push(`Image lourde (${Math.round(contentLengthBytes / 1024)} Ko)`);
      estSavingsKb += Math.max(20, Math.round((contentLengthBytes - 95 * 1024) / 1024));
    }
    if (!descriptiveFilename) {
      issues.push('Nom de fichier non descriptif pour le SEO');
    }

    totalSavingsKb += estSavingsKb;

    const severity: ImageAuditItem['severity'] =
      (httpStatus !== null && httpStatus >= 400) || blockedByRobots || lazyLoadedHeroRisk || (contentLengthBytes !== null && contentLengthBytes > 350 * 1024)
        ? 'critical'
        : issues.length >= 2 || !hasAlt || !hasDimensions || !isModernFormat
          ? 'warning'
          : 'good';

    const recommendation = issues.length === 0
      ? 'Image conforme aux bonnes pratiques Google Images & Core Web Vitals.'
      : `Priorité : ${issues[0]}. ${!isModernFormat || heavyCount > 0 ? 'Convertissez en WebP/AVIF et hébergez sur Backblaze B2.' : ''}`.trim();

    return {
      id: `img_${crypto.createHash('sha1').update(`${p.idx}:${p.src}`).digest('hex').slice(0, 8)}`,
      src: p.src,
      filename: p.filename,
      format: p.format,
      alt: p.alt,
      hasAlt,
      altDuplicate,
      hasDimensions,
      widthAttr: p.widthAttr || undefined,
      heightAttr: p.heightAttr || undefined,
      loadingAttr: p.loadingAttr,
      fetchPriorityAttr: p.fetchPriorityAttr,
      isAboveFoldCandidate,
      lazyLoadedHeroRisk,
      isModernFormat,
      isMixedContent,
      descriptiveFilename,
      httpStatus,
      contentLengthBytes,
      blockedByRobots,
      seoIssues: issues,
      estimatedSavingsKb: estSavingsKb,
      severity,
      recommendation,
    };
  });

  const penalty =
    brokenCount * 15 +
    lazyHeroCount * 12 +
    (robotsDisallowsImages ? 15 : 0) +
    heavyCount * 6 +
    missingAltCount * 4 +
    missingDimensionsCount * 3 +
    nonModernCount * 2 +
    (ogImageUrl ? 0 : 5);
  const healthScore = parsed.length === 0 ? 100 : Math.max(5, Math.min(100, 100 - penalty));

  return {
    siteId,
    url: pageUrl,
    scannedAt: new Date().toISOString(),
    totalImages: parsed.length,
    brokenCount,
    missingAltCount,
    heavyCount,
    nonModernCount,
    missingDimensionsCount,
    lazyHeroCount,
    totalBytesSampled,
    estimatedSavingsKb: totalSavingsKb,
    hasOgImage: Boolean(ogImageUrl),
    ogImageUrl,
    robotsDisallowsImages,
    healthScore,
    items,
  };
}
