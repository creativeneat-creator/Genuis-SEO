import crypto from 'crypto';
import dns from 'dns/promises';
import type { AuditIssue, AuditReport, CrawlJob, CrawlPageSummary, SiteRecord } from '../shared/types.js';
import { hashSha256, validateSafePublicUrl } from './security.js';
import {
  buildInsightRadar,
  buildQuickChecklistAndProminence,
  detectEntityKind,
  detectSiteLanguage,
  extractVisualPreview,
} from './auditVisualAndIntel.js';
import { extractAuditedImages, getCachedVisualXray } from './visualXrayService.js';

const MAX_HTML_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_REDIRECT_HOPS = 5;

async function readResponseWithByteCap(res: Response, maxBytes: number): Promise<Uint8Array> {
  if (!res.body) {
    const ab = await res.arrayBuffer();
    return new Uint8Array(ab.byteLength > maxBytes ? ab.slice(0, maxBytes) : ab);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (remaining <= 0) {
        await reader.cancel().catch(() => {});
        break;
      }
      const slice = value.byteLength > remaining ? value.slice(0, remaining) : value;
      chunks.push(slice);
      total += slice.byteLength;
      if (total >= maxBytes) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/**
 * Fetches a public URL safely using redirect: 'manual' and re-validating every redirect hop
 * against private IP/metadata/localhost rules (prevents SSRF redirect & DNS rebinding bypasses).
 */
export async function safeFetchWithRedirectGuard(
  initialUrl: string,
  options: { timeoutMs?: number; accept?: string; userAgent?: string; maxBytes?: number } = {}
): Promise<{ res: Response; finalUrl: string; redirectHops: number; bytes: Uint8Array }> {
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? MAX_HTML_BYTES;
  let currentUrl = initialUrl;
  let redirectHops = 0;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const check = await validateSafePublicUrl(currentUrl, { resolveDns: true });
    if (!check.ok || !check.normalizedUrl) {
      throw new Error(`URL bloquée par anti-SSRF (${check.reason || 'unsafe_url'})`);
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(check.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          'User-Agent': options.userAgent || 'GenuisSEO-Crawler/1.0 (+https://genius-seo.onrender.com)',
          Accept: options.accept || 'text/html,application/xhtml+xml,text/plain,application/xml',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        const bytes = await readResponseWithByteCap(res, Math.min(maxBytes, 8192));
        return { res, finalUrl: check.normalizedUrl, redirectHops, bytes };
      }
      if (hop === MAX_REDIRECT_HOPS) {
        throw new Error(`Trop de redirections (>${MAX_REDIRECT_HOPS})`);
      }
      const nextUrl = new URL(location, check.normalizedUrl).toString();
      redirectHops += 1;
      currentUrl = nextUrl;
      continue;
    }

    const bytes = await readResponseWithByteCap(res, maxBytes);
    return { res, finalUrl: check.normalizedUrl, redirectHops, bytes };
  }

  throw new Error('Limite de redirections dépassée');
}

function extractMatch(html: string, regex: RegExp): string {
  const m = html.match(regex);
  return m?.[1]?.replace(/\s+/g, ' ').trim() || '';
}

function countMatches(html: string, regex: RegExp): number {
  return (html.match(regex) || []).length;
}

function stripTagsToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function runRealSeoAudit(
  site: SiteRecord,
  auditType: 'express' | 'deep' | 'bridge' = 'express'
): Promise<AuditReport> {
  const auditId = `aud_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const safeCheck = await validateSafePublicUrl(site.siteUrl, { resolveDns: true });

  if (!safeCheck.ok || !safeCheck.normalizedUrl) {
    throw new Error(`URL bloquée par la sécurité anti-SSRF : ${safeCheck.reason}`);
  }

  let html = '';
  let loadSpeedMs = 0;
  let httpStatus = 0;
  let hasRobotsTxt = false;
  let hasSitemapXml = false;
  let sitemapUrlsCount = 0;
  let sitemapUrls: string[] = [];
  let robotsDirectives = '';
  let fetchSuccess = false;
  let fetchNote = '';
  let resHeaders = new Headers();
  let finalUrl = safeCheck.normalizedUrl;

  const t0 = Date.now();
  try {
    const fetched = await safeFetchWithRedirectGuard(safeCheck.normalizedUrl, {
      timeoutMs: FETCH_TIMEOUT_MS,
      maxBytes: MAX_HTML_BYTES,
      accept: 'text/html,application/xhtml+xml',
      userAgent: 'GenuisSEO-Crawler/1.0 (+https://genius-seo.onrender.com)',
    });
    loadSpeedMs = Date.now() - t0;
    httpStatus = fetched.res.status;
    resHeaders = fetched.res.headers;
    finalUrl = fetched.finalUrl;
    html = new TextDecoder('utf-8', { fatal: false }).decode(fetched.bytes);
    fetchSuccess = fetched.res.ok && html.length > 0;
    const hopNote = fetched.redirectHops > 0 ? ` · ${fetched.redirectHops} redirection(s) vérifiée(s)` : '';
    fetchNote = `HTTP ${httpStatus} · ${Math.round(fetched.bytes.byteLength / 1024)} Ko inspectés en direct${hopNote}`;

    const origin = new URL(fetched.finalUrl).origin;
    const [rob, map] = await Promise.all([
      safeFetchWithRedirectGuard(`${origin}/robots.txt`, { timeoutMs: 2500, maxBytes: 128_000 }).catch(() => null),
      safeFetchWithRedirectGuard(`${origin}/sitemap.xml`, { timeoutMs: 2500, maxBytes: 256_000 }).catch(() => null),
    ]);
    hasRobotsTxt = Boolean(rob && rob.res.ok);
    if (rob && rob.res.ok) {
      robotsDirectives = new TextDecoder('utf-8', { fatal: false }).decode(rob.bytes).slice(0, 600);
    }
    hasSitemapXml = Boolean(map && map.res.ok);
    if (map && map.res.ok) {
      const xml = new TextDecoder('utf-8', { fatal: false }).decode(map.bytes);
      sitemapUrls = [...xml.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/gi)].map((m) => m[1]);
      sitemapUrlsCount = sitemapUrls.length;
    }
  } catch (err) {
    loadSpeedMs = Date.now() - t0;
    const message = err instanceof Error ? err.message : 'Erreur réseau';
    fetchNote = `Exploration directe impossible (${message}). Diagnostic structurel basé sur les métadonnées connues.`;
  }

  const httpsEnabled = finalUrl.startsWith('https://');
  const title = fetchSuccess ? extractMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i) : '';
  const titleWidthPxEst = Math.round(title.length * 8.6);
  const metaDescription = fetchSuccess
    ? extractMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
      extractMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)
    : '';
  const metaRobots = fetchSuccess
    ? extractMatch(html, /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']*)["']/i) ||
      extractMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']robots["']/i)
    : '';
  const xRobotsTag = (resHeaders.get('x-robots-tag') || '').trim();
  const pageRobotsDirectives = [metaRobots, xRobotsTag].filter(Boolean).join(' · ') || (fetchSuccess ? 'index, follow' : '');
  const hasCanonical = fetchSuccess && /<link[^>]+rel=["']canonical["']/i.test(html);
  const hasSchemaJsonLd = fetchSuccess && /application\/ld\+json/i.test(html);
  const schemaTypes = fetchSuccess
    ? Array.from(new Set([...html.matchAll(/"@type"\s*:\s*"([^"]+)"/gi)].map((m) => m[1]))).slice(0, 8)
    : [];
  const hasViewport = fetchSuccess && /<meta[^>]+name=["']viewport["']/i.test(html);
  const hasOpenGraph = fetchSuccess && /property=["']og:(title|description|image)["']/i.test(html);
  const hreflangCount = fetchSuccess ? countMatches(html, /rel=["']alternate["'][^>]+hreflang=/gi) : 0;
  const h1Count = fetchSuccess ? countMatches(html, /<h1[\s>]/gi) : 0;
  const plainText = fetchSuccess ? stripTagsToText(html) : '';
  const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const docLang = fetchSuccess ? extractMatch(html, /<html[^>]+lang=["']([^"']+)["']/i) : '';

  // Heading hierarchy jump check (H1->H3 skipping H2, etc.)
  const headingLevels = fetchSuccess
    ? [...html.matchAll(/<h([1-6])[\s>]/gi)].map((m) => Number(m[1]))
    : [];
  let headingJumps = 0;
  for (let i = 1; i < headingLevels.length; i++) {
    if (headingLevels[i] > headingLevels[i - 1] + 1) headingJumps += 1;
  }

  // Image SEO & CLS explicit dimensions
  const imgTags = fetchSuccess ? html.match(/<img\b[^>]*>/gi) || [] : [];
  const imgMissingAlt = imgTags.filter((tag) => {
    const hasAlt = /\balt=["']([^"']*)["']/i.exec(tag);
    return !hasAlt || !hasAlt[1].trim();
  }).length;
  const modernImgCount = imgTags.filter((t) => /\.(webp|avif|svg)(\?|["'\s>])/i.test(t)).length;
  const explicitDimImgCount = imgTags.filter((t) => /\bwidth=["']?\d+/i.test(t) && /\bheight=["']?\d+/i.test(t)).length;
  const modernImagePct = imgTags.length ? Math.round((modernImgCount / imgTags.length) * 100) : 100;
  const explicitImgDimensionsPct = imgTags.length ? Math.round((explicitDimImgCount / imgTags.length) * 100) : 100;

  // Links analysis
  const linkTags = fetchSuccess ? html.match(/<a\b[^>]*href=["']([^"']+)["']/gi) || [] : [];
  const domain = safeCheck.normalizedDomain || site.normalizedDomain;
  const internalLinks = linkTags.filter((l) => l.includes('href="/') || l.includes(domain)).length;
  const externalLinks = Math.max(0, linkTags.length - internalLinks);
  const mixedContentCount = httpsEnabled && fetchSuccess ? countMatches(html, /(src|href)=["']http:\/\/[^"']+\.(js|css|png|jpg|jpeg|webp)/gi) : 0;

  // Dynamic JS / SPA & Performance inspection
  const scriptTags = fetchSuccess ? html.match(/<script\b[^>]*>/gi) || [] : [];
  const externalScriptsCount = scriptTags.filter((s) => /\bsrc=/i.test(s)).length;
  const renderBlockingScripts = scriptTags.filter((s) => /\bsrc=/i.test(s) && !/\b(async|defer|type=["']module["'])/i.test(s)).length;
  const renderBlockingStyles = fetchSuccess ? countMatches(html, /<link[^>]+rel=["']stylesheet["'][^>]*>/gi) : 0;
  const inlineJsMatches = fetchSuccess ? html.match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi) || [] : [];
  const inlineJsBytes = inlineJsMatches.reduce((acc, s) => acc + Buffer.byteLength(s, 'utf8'), 0);
  const inlineJsKb = Math.round((inlineJsBytes / 1024) * 10) / 10;

  const frameworkHints: string[] = [];
  if (/__NEXT_DATA__|\/_next\//i.test(html)) frameworkHints.push('Next.js');
  if (/__NUXT__|\/_nuxt\//i.test(html)) frameworkHints.push('Nuxt');
  if (/data-reactroot|id=["']root["']/i.test(html)) frameworkHints.push('React SPA');
  if (/id=["']app["']|data-v-/i.test(html)) frameworkHints.push('Vue');
  if (/wp-content|wp-includes/i.test(html)) frameworkHints.push('WordPress');
  if (/elementor/i.test(html)) frameworkHints.push('Elementor');
  if (/woocommerce/i.test(html)) frameworkHints.push('WooCommerce');

  const spaDetected = (frameworkHints.includes('React SPA') || frameworkHints.includes('Vue')) && wordCount < 160;
  const noscriptFallback = /<noscript[\s>]/i.test(html);
  const htmlVsJsRisk: 'low' | 'medium' | 'high' =
    spaDetected && wordCount < 80 ? 'high' : renderBlockingScripts >= 3 || spaDetected ? 'medium' : 'low';

  const cacheControlHeader = resHeaders.get('cache-control') || 'absent';
  const compressionEncoding = resHeaders.get('content-encoding') || 'non détecté';

  const securityHeaders = [
    {
      name: 'Strict-Transport-Security',
      present: Boolean(resHeaders.get('strict-transport-security')),
      value: resHeaders.get('strict-transport-security') || 'absent',
      recommendation: 'Activer HSTS (max-age=31536000; includeSubDomains).',
    },
    {
      name: 'Content-Security-Policy',
      present: Boolean(resHeaders.get('content-security-policy')),
      value: resHeaders.get('content-security-policy')?.slice(0, 64) || 'absent',
      recommendation: 'Définir une CSP stricte pour limiter les risques XSS.',
    },
    {
      name: 'X-Content-Type-Options',
      present: Boolean(resHeaders.get('x-content-type-options')),
      value: resHeaders.get('x-content-type-options') || 'absent',
      recommendation: 'Ajouter X-Content-Type-Options: nosniff.',
    },
    {
      name: 'Referrer-Policy',
      present: Boolean(resHeaders.get('referrer-policy')),
      value: resHeaders.get('referrer-policy') || 'absent',
      recommendation: 'Définir strict-origin-when-cross-origin.',
    },
    {
      name: 'X-Frame-Options',
      present: Boolean(resHeaders.get('x-frame-options')),
      value: resHeaders.get('x-frame-options') || 'absent',
      recommendation: 'Ajouter SAMEORIGIN ou frame-ancestors en CSP.',
    },
  ];

  // Sample up to 3 extra representative internal pages (for deep or express pro audit)
  const sampledPages: Array<{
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
  }> = [];

  if (fetchSuccess) {
    sampledPages.push({
      url: finalUrl,
      httpStatus,
      loadMs: loadSpeedMs,
      wordCount,
      titleLength: title.length,
      metaLength: metaDescription.length,
      h1Count,
      hasCanonical,
      hasJsonLd: hasSchemaJsonLd,
      imgMissingAlt,
    });

    const origin = new URL(finalUrl).origin;
    const candidateLimit = auditType === 'deep' ? 4 : 2;
    const internalHrefs = Array.from(
      new Set([
        ...sitemapUrls.filter((u) => u.startsWith(origin) && u !== finalUrl),
        ...[...html.matchAll(/href=["'](\/[^"'#?\s]+)["']/gi)]
          .map((m) => `${origin}${m[1]}`)
          .filter((u) => !/\.(css|js|png|jpg|jpeg|webp|svg|ico|xml|pdf|zip)$/i.test(u) && u !== finalUrl),
      ])
    ).slice(0, candidateLimit);

    const extraResults = await Promise.all(
      internalHrefs.map(async (u) => {
        const pt0 = Date.now();
        try {
          const f = await safeFetchWithRedirectGuard(u, { timeoutMs: 3500, maxBytes: 400_000 });
          const pHtml = new TextDecoder('utf-8', { fatal: false }).decode(f.bytes);
          const pTitle = extractMatch(pHtml, /<title[^>]*>([\s\S]*?)<\/title>/i);
          const pMeta =
            extractMatch(pHtml, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
            extractMatch(pHtml, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
          const pWords = stripTagsToText(pHtml).split(/\s+/).filter(Boolean).length;
          const pImgs = pHtml.match(/<img\b[^>]*>/gi) || [];
          const pMissing = pImgs.filter((tg) => {
            const a = /\balt=["']([^"']*)["']/i.exec(tg);
            return !a || !a[1].trim();
          }).length;
          return {
            url: f.finalUrl,
            httpStatus: f.res.status,
            loadMs: Date.now() - pt0,
            wordCount: pWords,
            titleLength: pTitle.length,
            metaLength: pMeta.length,
            h1Count: countMatches(pHtml, /<h1[\s>]/gi),
            hasCanonical: /<link[^>]+rel=["']canonical["']/i.test(pHtml),
            hasJsonLd: /application\/ld\+json/i.test(pHtml),
            imgMissingAlt: pMissing,
          };
        } catch {
          return {
            url: u,
            httpStatus: 0,
            loadMs: Date.now() - pt0,
            wordCount: 0,
            titleLength: 0,
            metaLength: 0,
            h1Count: 0,
            hasCanonical: false,
            hasJsonLd: false,
            imgMissingAlt: 0,
          };
        }
      })
    );
    sampledPages.push(...extraResults);
  }

  const issues: AuditIssue[] = [];
  const pillarCounters: Record<
    NonNullable<AuditIssue['pillar']>,
    { label: string; weightPct: number; passed: number; penalty: number; issues: number }
  > = {
    indexability: { label: 'Indexabilité & Crawl', weightPct: 22, passed: 0, penalty: 0, issues: 0 },
    architecture: { label: 'Architecture & Maillage', weightPct: 14, passed: 0, penalty: 0, issues: 0 },
    onpage: { label: 'Sémantique On-Page', weightPct: 20, passed: 0, penalty: 0, issues: 0 },
    schema_intl: { label: 'Schema.org & International', weightPct: 10, passed: 0, penalty: 0, issues: 0 },
    media_wcag: { label: 'Médias & Accessibilité WCAG', weightPct: 10, passed: 0, penalty: 0, issues: 0 },
    security: { label: 'Sécurité & En-têtes HTTP', weightPct: 10, passed: 0, penalty: 0, issues: 0 },
    dynamic_js: { label: 'Audit Dynamique & Rendu JS', weightPct: 14, passed: 0, penalty: 0, issues: 0 },
  };

  const passCheck = (pillar: NonNullable<AuditIssue['pillar']>) => {
    pillarCounters[pillar].passed += 1;
  };

  const pushIssue = (partial: Omit<AuditIssue, 'id' | 'auditId' | 'siteId' | 'createdAt' | 'fixStatus'>) => {
    const pillar = partial.pillar || 'indexability';
    const pen = partial.severity === 'critical' ? 28 : partial.severity === 'warning' ? 14 : 6;
    pillarCounters[pillar].penalty += pen;
    pillarCounters[pillar].issues += 1;
    issues.push({
      ...partial,
      pillar,
      impactScore: partial.impactScore ?? (partial.severity === 'critical' ? 92 : partial.severity === 'warning' ? 66 : 34),
      effortLevel: partial.effortLevel ?? (partial.requiresHumanApproval ? 'medium' : 'low'),
      id: `iss_${crypto.randomBytes(5).toString('hex')}`,
      auditId,
      siteId: site.id,
      fixStatus: 'detected',
      createdAt: now,
    });
  };

  if (httpsEnabled) passCheck('security');
  else {
    pushIssue({
      category: 'technical',
      pillar: 'security',
      severity: 'critical',
      impactScore: 98,
      effortLevel: 'medium',
      title: 'Protocole HTTPS absent ou non forcé',
      targetUrl: finalUrl,
      evidence: `Schéma détecté : ${safeCheck.parsed?.protocol}`,
      consequence: 'Perte de confiance utilisateur et signal défavorable pour les moteurs.',
      recommendation: 'Forcer une redirection 301 HTTP vers HTTPS et activer HSTS.',
      verificationMethod: 'Re-test curl -I sur la racine HTTP.',
      requiresHumanApproval: true,
      proposedPatch: 'RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]',
    });
  }

  if (fetchSuccess) {
    // 1. Security Headers
    const missingSec = securityHeaders.filter((h) => !h.present);
    if (missingSec.length === 0) passCheck('security');
    else {
      pushIssue({
        category: 'technical',
        pillar: 'security',
        severity: missingSec.some((h) => h.name === 'Strict-Transport-Security') ? 'warning' : 'info',
        impactScore: 52,
        effortLevel: 'low',
        title: `${missingSec.length} en-tête(s) de sécurité HTTP manquant(s)`,
        targetUrl: finalUrl,
        evidence: `Absents : ${missingSec.map((h) => h.name).join(', ')}`,
        consequence: 'Exposition accrue (clickjacking, downgrade HTTPS, MIME sniffing).',
        recommendation: 'Configurer HSTS, X-Content-Type-Options, Referrer-Policy et CSP côté serveur/CDN.',
        verificationMethod: 'Inspecter la réponse HTTP via curl -I.',
        requiresHumanApproval: false,
        proposedPatch: 'Strict-Transport-Security: max-age=31536000\nX-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin',
      });
    }

    if (mixedContentCount === 0) passCheck('security');
    else {
      pushIssue({
        category: 'technical',
        pillar: 'security',
        severity: 'warning',
        impactScore: 68,
        effortLevel: 'low',
        title: `${mixedContentCount} ressource(s) en contenu mixte HTTP`,
        targetUrl: finalUrl,
        evidence: `${mixedContentCount} URL(s) http:// détectée(s) sur une page HTTPS.`,
        consequence: 'Avertissements navigateur et ressources bloquées au chargement.',
        recommendation: 'Remplacer toutes les URL http:// par https:// ou des chemins relatifs.',
        verificationMethod: 'Vérifier la console navigateur.',
        requiresHumanApproval: false,
      });
    }

    // 2. On-page semantics
    if (title && title.length >= 25 && title.length <= 65 && titleWidthPxEst <= 600) passCheck('onpage');
    else {
      pushIssue({
        category: 'metadata',
        pillar: 'onpage',
        severity: !title ? 'critical' : 'warning',
        impactScore: !title ? 95 : 72,
        effortLevel: 'low',
        title: !title ? 'Balise <title> manquante' : 'Longueur/largeur de <title> non optimale',
        targetUrl: finalUrl,
        evidence: title ? `"${title.slice(0, 80)}" (${title.length} car. · ~${titleWidthPxEst} px)` : 'Aucune balise <title>',
        consequence: 'Troncature dans la SERP ou baisse du taux de clic (CTR).',
        recommendation: 'Viser 35–60 caractères (~520 px max) avec le mot-clé principal au début.',
        verificationMethod: 'Inspection DOM <title>.',
        requiresHumanApproval: false,
        proposedPatch: `<title>${site.siteName} — Solution professionnelle & locale</title>`,
      });
    }

    if (metaDescription && metaDescription.length >= 70 && metaDescription.length <= 165) passCheck('onpage');
    else {
      pushIssue({
        category: 'metadata',
        pillar: 'onpage',
        severity: !metaDescription ? 'critical' : 'warning',
        impactScore: !metaDescription ? 84 : 58,
        effortLevel: 'low',
        title: !metaDescription ? 'Meta description absente' : 'Meta description hors plage optimale',
        targetUrl: finalUrl,
        evidence: metaDescription ? `${metaDescription.length} caractères` : 'Balise absente dans <head>',
        consequence: 'Extrait SERP réécrit automatiquement sans maîtrise du message commercial.',
        recommendation: 'Rédiger entre 120 et 155 caractères orientés bénéfice + appel à l’action.',
        verificationMethod: 'Vérification <meta name="description">.',
        requiresHumanApproval: false,
        proposedPatch: `<meta name="description" content="Découvrez ${site.siteName} sur ${domain}." />`,
      });
    }

    if (h1Count === 1) passCheck('onpage');
    else {
      pushIssue({
        category: 'structure',
        pillar: 'onpage',
        severity: h1Count === 0 ? 'critical' : 'warning',
        impactScore: h1Count === 0 ? 88 : 60,
        effortLevel: 'low',
        title: h1Count === 0 ? 'Titre principal H1 manquant' : `${h1Count} balises H1 détectées`,
        targetUrl: finalUrl,
        evidence: `Nombre de H1 observé : ${h1Count}`,
        consequence: 'Hiérarchie sémantique ambiguë pour l’indexation et les moteurs IA.',
        recommendation: 'Conserver une unique balise <h1> résumant l’intention principale.',
        verificationMethod: 'Audit structurel H1–H6.',
        requiresHumanApproval: true,
        proposedPatch: `<h1>${site.siteName}</h1>`,
      });
    }

    if (headingJumps === 0) passCheck('architecture');
    else {
      pushIssue({
        category: 'structure',
        pillar: 'architecture',
        severity: 'info',
        impactScore: 36,
        effortLevel: 'low',
        title: `${headingJumps} saut(s) de hiérarchie dans les titres H1–H6`,
        targetUrl: finalUrl,
        evidence: `Séquence détectée : ${headingLevels.slice(0, 12).map((l) => `H${l}`).join(' → ')}`,
        consequence: 'Structure éditoriale moins lisible pour les lecteurs d’écran et les parseurs sémantiques.',
        recommendation: 'Respecter un enchaînement logique H1 → H2 → H3 sans sauter de niveau.',
        verificationMethod: 'Inspection de l’arborescence des titres.',
        requiresHumanApproval: false,
      });
    }

    if (wordCount >= 350) passCheck('onpage');
    else if (!spaDetected) {
      pushIssue({
        category: 'structure',
        pillar: 'onpage',
        severity: 'warning',
        impactScore: 69,
        effortLevel: 'medium',
        title: 'Contenu textuel trop court sur la page inspectée',
        targetUrl: finalUrl,
        evidence: `${wordCount} mots visibles dans le HTML brut.`,
        consequence: 'Faible couverture sémantique face aux leaders Top 3.',
        recommendation: 'Enrichir avec une section H2 + FAQ ciblée (via Veille & Injection).',
        verificationMethod: 'Recalculer le nombre de mots après injection.',
        requiresHumanApproval: false,
      });
    }

    // 3. Indexability & Crawl
    if (!/\bnoindex\b/i.test(pageRobotsDirectives)) {
      passCheck('indexability');
    } else {
      pushIssue({
        category: 'technical',
        pillar: 'indexability',
        severity: 'critical',
        impactScore: 99,
        effortLevel: 'low',
        title: 'Directive noindex active sur la page analysée',
        targetUrl: finalUrl,
        evidence: `Directives détectées : ${pageRobotsDirectives}`,
        consequence: 'Google exclut entièrement cette page de l’index de recherche.',
        recommendation: 'Retirer noindex de <meta name="robots"> et X-Robots-Tag si la page doit être indexée.',
        verificationMethod: 'Inspection URL en direct.',
        requiresHumanApproval: true,
        proposedPatch: '<meta name="robots" content="index, follow" />',
      });
    }

    if (hasCanonical) passCheck('indexability');
    else {
      pushIssue({
        category: 'technical',
        pillar: 'indexability',
        severity: 'warning',
        impactScore: 76,
        effortLevel: 'low',
        title: 'Balise rel="canonical" non détectée',
        targetUrl: finalUrl,
        evidence: 'Aucun <link rel="canonical"> dans <head>',
        consequence: 'Risque de dilution d’autorité sur URL dupliquées (paramètres UTM, www/non-www).',
        recommendation: 'Déclarer une URL canonique absolue HTTPS auto-référente.',
        verificationMethod: 'Vérification <head>.',
        requiresHumanApproval: true,
        proposedPatch: `<link rel="canonical" href="${finalUrl}" />`,
      });
    }

    if (hasRobotsTxt) passCheck('indexability');
    else {
      pushIssue({
        category: 'technical',
        pillar: 'indexability',
        severity: 'warning',
        impactScore: 65,
        effortLevel: 'low',
        title: 'Fichier robots.txt inaccessible ou absent',
        targetUrl: `${new URL(finalUrl).origin}/robots.txt`,
        evidence: 'Requête GET /robots.txt non valide.',
        consequence: 'Budget de crawl non guidé et pas de déclaration centralisée du sitemap.',
        recommendation: 'Publier un /robots.txt autorisant le crawl utile et référençant sitemap.xml.',
        verificationMethod: 'GET /robots.txt HTTP 200.',
        requiresHumanApproval: false,
        proposedPatch: `User-agent: *\nAllow: /\nSitemap: ${new URL(finalUrl).origin}/sitemap.xml`,
      });
    }

    if (hasSitemapXml) passCheck('indexability');
    else {
      pushIssue({
        category: 'technical',
        pillar: 'indexability',
        severity: 'warning',
        impactScore: 70,
        effortLevel: 'low',
        title: 'Fichier sitemap.xml absent ou non trouvé',
        targetUrl: `${new URL(finalUrl).origin}/sitemap.xml`,
        evidence: 'Requête GET /sitemap.xml non valide.',
        consequence: 'Découverte plus lente des nouvelles pages et sections injectées.',
        recommendation: 'Générer un sitemap.xml dynamique avec balises <lastmod>.',
        verificationMethod: 'GET /sitemap.xml HTTP 200.',
        requiresHumanApproval: false,
      });
    }

    // 4. Architecture & Links
    if (internalLinks >= 5) passCheck('architecture');
    else {
      pushIssue({
        category: 'structure',
        pillar: 'architecture',
        severity: 'warning',
        impactScore: 62,
        effortLevel: 'low',
        title: 'Maillage interne insuffisant sur la page analysée',
        targetUrl: finalUrl,
        evidence: `${internalLinks} lien(s) interne(s) détecté(s).`,
        consequence: 'Distribution d’autorité (GDA) limitée vers les pages stratégiques.',
        recommendation: 'Ajouter des liens contextuels vers vos pages piliers et offres clés.',
        verificationMethod: 'Compter les balises <a href> internes.',
        requiresHumanApproval: false,
      });
    }

    // 5. Schema.org & International
    if (hasSchemaJsonLd) passCheck('schema_intl');
    else {
      pushIssue({
        category: site.assetKind === 'local_store' ? 'local' : 'schema',
        pillar: 'schema_intl',
        severity: 'warning',
        impactScore: 74,
        effortLevel: 'low',
        title: site.assetKind === 'local_store' ? 'Microdonnées LocalBusiness Schema.org absentes' : 'Données structurées JSON-LD absentes',
        targetUrl: finalUrl,
        evidence: 'Aucun script application/ld+json détecté.',
        consequence: 'Éligibilité réduite aux extraits enrichis Google et citations IA (GEO).',
        recommendation: 'Injecter un schéma JSON-LD (Organization, FAQPage, Product ou LocalBusiness).',
        verificationMethod: 'Validation syntaxique JSON-LD.',
        requiresHumanApproval: true,
      });
    }

    if (hasOpenGraph) passCheck('schema_intl');
    else {
      pushIssue({
        category: 'metadata',
        pillar: 'schema_intl',
        severity: 'info',
        impactScore: 38,
        effortLevel: 'low',
        title: 'Balises OpenGraph incomplètes',
        targetUrl: finalUrl,
        evidence: 'og:title, og:description ou og:image manquants.',
        consequence: 'Aperçu pauvre lors des partages Facebook, LinkedIn et WhatsApp.',
        recommendation: 'Définir OpenGraph avec une image 1200×630.',
        verificationMethod: 'Inspection og:*.',
        requiresHumanApproval: false,
      });
    }

    // 6. Media & WCAG
    if (imgMissingAlt > 0) {
      pushIssue({
        category: 'media',
        pillar: 'media_wcag',
        severity: imgMissingAlt > 3 ? 'warning' : 'info',
        impactScore: imgMissingAlt > 3 ? 64 : 40,
        effortLevel: 'low',
        title: `${imgMissingAlt} image(s) sans attribut ALT`,
        targetUrl: finalUrl,
        evidence: `${imgMissingAlt}/${imgTags.length} balises <img> sans texte alternatif.`,
        consequence: 'Accessibilité WCAG dégradée et perte de visibilité Google Images.',
        recommendation: 'Renseigner des attributs ALT descriptifs sur les images informatives.',
        verificationMethod: 'Re-scan Médias & ALT.',
        requiresHumanApproval: false,
      });
    } else passCheck('media_wcag');

    if (imgTags.length > 0 && explicitImgDimensionsPct < 70) {
      pushIssue({
        category: 'performance',
        pillar: 'media_wcag',
        severity: 'warning',
        impactScore: 56,
        effortLevel: 'low',
        title: 'Images sans dimensions width/height explicites (risque CLS)',
        targetUrl: finalUrl,
        evidence: `${explicitImgDimensionsPct}% des images possèdent width/height.`,
        consequence: 'Décalages visuels au chargement nuisant au Core Web Vital CLS.',
        recommendation: 'Déclarer systématiquement width et height sur les balises <img>.',
        verificationMethod: 'Re-scan HTML.',
        requiresHumanApproval: false,
      });
    } else passCheck('media_wcag');

    if (docLang) passCheck('media_wcag');
    else {
      pushIssue({
        category: 'technical',
        pillar: 'media_wcag',
        severity: 'info',
        impactScore: 30,
        effortLevel: 'low',
        title: 'Attribut lang absent sur la balise <html>',
        targetUrl: finalUrl,
        evidence: 'Balise <html> sans attribut lang="fr" / "en".',
        consequence: 'Accessibilité réduite et signal de langue moins clair.',
        recommendation: 'Ajouter <html lang="fr"> (ou la langue cible du site).',
        verificationMethod: 'Inspection de la balise <html>.',
        requiresHumanApproval: false,
        proposedPatch: `<html lang="${site.language || 'fr'}">`,
      });
    }

    // 7. Dynamic JS & Rendering Audit
    if (hasViewport) passCheck('dynamic_js');
    else {
      pushIssue({
        category: 'performance',
        pillar: 'dynamic_js',
        severity: 'critical',
        impactScore: 90,
        effortLevel: 'low',
        title: 'Balise meta viewport absente',
        targetUrl: finalUrl,
        evidence: 'Aucun <meta name="viewport">',
        consequence: 'Affichage mobile cassé pénalisant l’indexation mobile-first.',
        recommendation: 'Ajouter width=device-width, initial-scale=1.0.',
        verificationMethod: 'Re-test mobile.',
        requiresHumanApproval: false,
      });
    }

    if (renderBlockingScripts <= 1) passCheck('dynamic_js');
    else {
      pushIssue({
        category: 'performance',
        pillar: 'dynamic_js',
        severity: renderBlockingScripts >= 4 ? 'warning' : 'info',
        impactScore: renderBlockingScripts >= 4 ? 72 : 45,
        effortLevel: 'medium',
        title: `${renderBlockingScripts} script(s) bloquant le rendu initial`,
        targetUrl: finalUrl,
        evidence: `${renderBlockingScripts}/${externalScriptsCount} scripts sans defer/async · JS inline ${inlineJsKb} Ko`,
        consequence: 'Ralentissement du LCP et temps d’interactivité INP dégradé.',
        recommendation: 'Ajouter defer ou async aux scripts non critiques et différer les traceurs tiers.',
        verificationMethod: 'Re-lancer l’audit dynamique.',
        requiresHumanApproval: false,
      });
    }

    if (spaDetected) {
      pushIssue({
        category: 'technical',
        pillar: 'dynamic_js',
        severity: wordCount < 80 ? 'critical' : 'warning',
        impactScore: wordCount < 80 ? 91 : 74,
        effortLevel: 'high',
        title: 'Rendu client (SPA) à risque pour l’indexation rapide',
        targetUrl: finalUrl,
        evidence: `HTML initial très léger (${wordCount} mots) · Indices : ${frameworkHints.join(', ')}`,
        consequence: 'Les crawlers ne exécutant pas JS (ou lentement) risquent de voir une page quasi vide.',
        recommendation: 'Activer SSR / pré-rendu statique (Next.js/Nuxt/prerender) pour servir le HTML complet.',
        verificationMethod: 'Comparer HTML brut vs DOM rendu après JS.',
        requiresHumanApproval: true,
      });
    } else passCheck('dynamic_js');

    if (loadSpeedMs <= 1200) passCheck('dynamic_js');
    else {
      pushIssue({
        category: 'performance',
        pillar: 'dynamic_js',
        severity: loadSpeedMs > 2500 ? 'critical' : 'warning',
        impactScore: loadSpeedMs > 2500 ? 86 : 64,
        effortLevel: 'medium',
        title: `Temps de réponse serveur (TTFB) élevé : ${loadSpeedMs} ms`,
        targetUrl: finalUrl,
        evidence: `TTFB mesuré : ${loadSpeedMs} ms · Cache-Control : ${cacheControlHeader}`,
        consequence: 'Dégradation directe du LCP et du budget de crawl Googlebot.',
        recommendation: 'Activer un cache CDN/edge, la compression Brotli/Gzip et optimiser les requêtes serveur.',
        verificationMethod: 'Re-mesurer TTFB après mise en cache.',
        requiresHumanApproval: false,
      });
    }
  } else {
    pushIssue({
      category: 'technical',
      pillar: 'indexability',
      severity: 'warning',
      impactScore: 80,
      effortLevel: 'medium',
      title: 'Accès crawler externe bloqué ou domaine inaccessible',
      targetUrl: safeCheck.normalizedUrl,
      evidence: fetchNote,
      consequence: 'L’audit HTML statique & dynamique complet n’a pas pu aboutir.',
      recommendation: 'Vérifier l’accessibilité HTTPS publique, pare-feu WAF ou installer le plugin WordPress.',
      verificationMethod: 'Relancer un Audit complet.',
      requiresHumanApproval: false,
    });
  }

  const pillars = (Object.keys(pillarCounters) as Array<NonNullable<AuditIssue['pillar']>>).map((id) => {
    const p = pillarCounters[id];
    const score = fetchSuccess
      ? Math.max(20, Math.min(100, 100 - p.penalty + Math.min(12, p.passed * 2)))
      : Math.max(40, site.seoScore || 65);
    return {
      id,
      label: p.label,
      score,
      passed: p.passed,
      issues: p.issues,
      weightPct: p.weightPct,
    };
  });

  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const passedCount = pillars.reduce((s, p) => s + p.passed, 0);
  const weightedScore = fetchSuccess
    ? Math.round(pillars.reduce((s, p) => s + p.score * (p.weightPct / 100), 0))
    : Math.max(45, site.seoScore || 68);

  const estimatedLcpSec = Math.round(((loadSpeedMs || 650) / 1000 + renderBlockingScripts * 0.25 + renderBlockingStyles * 0.12) * 10) / 10;
  const estimatedCls = explicitImgDimensionsPct >= 85 ? 0.03 : explicitImgDimensionsPct >= 50 ? 0.12 : 0.24;
  const estimatedInpMs = Math.min(600, Math.round(90 + externalScriptsCount * 14 + inlineJsKb * 3));

  const summaryObj: AuditReport['summary'] = {
    title,
    metaDescription,
    hasCanonical,
    hasRobotsTxt,
    hasSitemapXml,
    hasSchemaJsonLd,
    hasViewport,
    hasOpenGraph,
    h1Count,
    imgCount: imgTags.length,
    imgMissingAlt,
    internalLinks,
    externalLinks,
    htmlBytes: Buffer.byteLength(html, 'utf8'),
    httpsEnabled,
    hreflangCount,
    fetchNote,
    titleWidthPxEst,
    wordCount,
    robotsDirectives: pageRobotsDirectives || undefined,
    sitemapUrlsCount,
    schemaTypes,
  };

  const entityKind = detectEntityKind(finalUrl, html);
  const visualPreview = extractVisualPreview(finalUrl, html, entityKind);
  visualPreview.auditedImages = extractAuditedImages(finalUrl, html);
  const cachedXray = getCachedVisualXray(finalUrl);
  if (cachedXray) {
    visualPreview.xrayAnnotations = cachedXray.annotations;
    visualPreview.xraySource = cachedXray.source;
    visualPreview.desktopScreenshotUrl = cachedXray.desktopScreenshotUrl;
    visualPreview.mobileScreenshotUrl = cachedXray.mobileScreenshotUrl;
    visualPreview.desktopViewport = cachedXray.desktopViewport;
    visualPreview.mobileViewport = cachedXray.mobileViewport;
    if (cachedXray.source === 'cloud_browser') {
      visualPreview.screenshotSource = 'cloud_browser_b2';
    } else if (cachedXray.source === 'extension_dom') {
      visualPreview.screenshotSource = 'extension_capture';
    }
  }
  const languageProfile = detectSiteLanguage(finalUrl, html, undefined);
  const { checklist: quickChecklist, prominence: keywordProminence } = buildQuickChecklistAndProminence(
    finalUrl,
    html,
    summaryObj,
    languageProfile
  );
  const dynamicAuditObj: AuditReport['dynamicAudit'] = {
    spaDetected,
    frameworkHints,
    renderBlockingScripts,
    renderBlockingStyles,
    externalScriptsCount,
    inlineJsKb,
    htmlVsJsRisk,
    noscriptFallback,
    estimatedLcpSec,
    estimatedCls,
    estimatedInpMs,
    cacheControlHeader,
    compressionEncoding,
    securityHeaders,
    headingJumps,
    modernImagePct,
    explicitImgDimensionsPct,
    docLang: languageProfile.detectedLang || docLang || 'absent',
    mixedContentCount,
    sampledPages,
  };
  const seoScoreFinal = Math.max(18, Math.min(100, weightedScore));
  const insightRadar = buildInsightRadar({
    pillars,
    dynamicAudit: dynamicAuditObj,
    summary: summaryObj,
    seoScore: seoScoreFinal,
  });

  return {
    id: auditId,
    siteId: site.id,
    auditType,
    seoScore: seoScoreFinal,
    loadSpeedMs: loadSpeedMs || site.loadSpeedMs || 420,
    indexedPagesCount: site.indexedPages || sitemapUrlsCount,
    criticalCount,
    warningCount,
    passedCount,
    source: fetchSuccess ? 'crawler_live' : 'diagnostic_heuristic',
    summary: summaryObj,
    pillars,
    dynamicAudit: dynamicAuditObj,
    entityKind,
    visualPreview,
    languageProfile,
    quickChecklist,
    insightRadar,
    keywordProminence,
    reportB2Key: `orgs/${site.organizationId}/sites/${site.id}/reports/${auditId}.json`,
    createdAt: now,
    issues: issues.sort((a, b) => (b.impactScore || 0) - (a.impactScore || 0)),
  };
}

/**
 * Search Crawler multi-URL borné : extrait les liens internes + sitemap,
 * détecte doublons, contenu faible, pages orphelines et calcule un SHA-256 structurel.
 * ZÉRO HTML brut stocké en base (protection stricte 500 Mo Supabase).
 */
export async function runMultiPageCrawl(site: SiteRecord, maxUrls = 8): Promise<CrawlJob> {
  const jobId = `crw_${crypto.randomBytes(5).toString('hex')}`;
  const capped = Math.min(Math.max(1, maxUrls), 15);
  const rootCheck = await validateSafePublicUrl(site.siteUrl, { resolveDns: true });
  if (!rootCheck.ok || !rootCheck.normalizedUrl || !rootCheck.parsed) {
    throw new Error(`URL bloquée par anti-SSRF : ${rootCheck.reason}`);
  }

  const origin = rootCheck.parsed.origin;
  const visited = new Set<string>();
  const queue: string[] = [rootCheck.normalizedUrl];
  const pages: CrawlPageSummary[] = [];
  const seenTitles = new Map<string, number>();
  let robotsTxtOk = false;
  let sitemapUrlsFound = 0;

  let redirectChainsCount = 0;

  try {
    const r = await safeFetchWithRedirectGuard(`${origin}/robots.txt`, { timeoutMs: 3000, maxBytes: 128_000 }).catch(() => null);
    robotsTxtOk = Boolean(r && r.res.ok);
    const s = await safeFetchWithRedirectGuard(`${origin}/sitemap.xml`, { timeoutMs: 3500, maxBytes: 512_000 }).catch(() => null);
    if (s && s.res.ok) {
      const xml = new TextDecoder('utf-8', { fatal: false }).decode(s.bytes);
      const locs = [...xml.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/gi)].map((m) => m[1]);
      sitemapUrlsFound = locs.length;
      for (const u of locs.slice(0, capped)) {
        if (!queue.includes(u)) queue.push(u);
      }
    }
  } catch {
    // Best effort
  }

  while (queue.length > 0 && pages.length < capped) {
    const url = queue.shift()!;
    if (visited.has(url)) continue;
    visited.add(url);

    const check = await validateSafePublicUrl(url, { resolveDns: true });
    if (!check.ok || !check.parsed || check.parsed.origin !== origin) continue;

    const t0 = Date.now();
    try {
      const fetched = await safeFetchWithRedirectGuard(check.normalizedUrl!, {
        timeoutMs: 5000,
        maxBytes: 600_000,
        userAgent: 'GenuisSEO-Crawler/1.0',
      });
      if (fetched.redirectHops > 0) redirectChainsCount += 1;
      const html = new TextDecoder('utf-8', { fatal: false }).decode(fetched.bytes);
      const title = extractMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
      const meta = extractMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
      const wordCount = stripTagsToText(html).split(/\s+/).filter(Boolean).length;
      if (title) seenTitles.set(title.toLowerCase(), (seenTitles.get(title.toLowerCase()) || 0) + 1);

      pages.push({
        url: fetched.finalUrl,
        httpStatus: fetched.res.status,
        contentHash: hashSha256(stripTagsToText(html).slice(0, 2000)),
        titleLength: title.length,
        metaLength: meta.length,
        h1Count: countMatches(html, /<h1[\s>]/gi),
        wordCount,
        canonicalPresent: /<link[^>]+rel=["']canonical["']/i.test(html),
        hreflangCount: countMatches(html, /rel=["']alternate["'][^>]+hreflang=/gi),
        isOrphan: pages.length > 0 && sitemapUrlsFound > 0 && !html.includes('<a '),
        loadMs: Date.now() - t0,
      });

      const hrefs = [...html.matchAll(/href=["'](\/[^"'#?]+)["']/gi)].map((m) => `${origin}${m[1]}`);
      for (const h of hrefs.slice(0, 6)) {
        if (!visited.has(h) && !queue.includes(h) && queue.length < capped * 2) queue.push(h);
      }
    } catch {
      pages.push({
        url: check.normalizedUrl!,
        httpStatus: 0,
        contentHash: '',
        titleLength: 0,
        metaLength: 0,
        h1Count: 0,
        wordCount: 0,
        canonicalPresent: false,
        hreflangCount: 0,
        isOrphan: false,
        loadMs: Date.now() - t0,
      });
    }
  }

  const duplicateTitlesCount = [...seenTitles.values()].filter((c) => c > 1).length;
  const thinContentCount = pages.filter((p) => p.httpStatus >= 200 && p.httpStatus < 300 && p.wordCount < 180).length;
  const orphanCount = pages.filter((p) => p.isOrphan).length;

  return {
    id: jobId,
    siteId: site.id,
    status: pages.length > 0 ? 'completed' : 'failed',
    maxUrls: capped,
    pagesCrawled: pages.length,
    orphanCount,
    duplicateTitlesCount,
    thinContentCount,
    redirectChainsCount,
    robotsTxtOk,
    sitemapUrlsFound,
    pages,
    reportB2Key: `orgs/${site.organizationId}/sites/${site.id}/crawls/${jobId}.json`,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Verifies technical domain ownership remotely via DNS TXT, HTML meta tag, or HTTP verification file.
 * Never claims verification unless the exact verification token is confirmed on the public asset.
 */
export async function verifySiteOwnershipRemote(
  site: SiteRecord,
  method: 'dns' | 'html_tag' | 'file' | 'wordpress' | 'oauth'
): Promise<{
  verified: boolean;
  reason: string;
  details: string;
}> {
  const token = site.verificationToken;
  if (!token) {
    return {
      verified: false,
      reason: 'verification_token_missing',
      details: 'Générez d’abord un jeton de vérification.',
    };
  }

  const safeUrl = await validateSafePublicUrl(site.siteUrl, { resolveDns: true });
  if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain || !safeUrl.parsed) {
    return {
      verified: false,
      reason: `url_rejected:${safeUrl.reason || 'unsafe'}`,
      details: 'Domaine bloqué par la protection anti-SSRF.',
    };
  }

  if (method === 'dns') {
    try {
      const records = await dns.resolveTxt(safeUrl.normalizedDomain);
      const flat = records.map((chunks) => chunks.join(''));
      const found = flat.some((txt) => txt.includes(token));
      return found
        ? {
            verified: true,
            reason: 'dns_txt_verified',
            details: `Enregistrement TXT confirmé sur ${safeUrl.normalizedDomain}.`,
          }
        : {
            verified: false,
            reason: 'dns_txt_not_found',
            details: `${flat.length} enregistrement(s) TXT inspecté(s) sur ${safeUrl.normalizedDomain}, jeton absent.`,
          };
    } catch (err) {
      return {
        verified: false,
        reason: 'dns_lookup_failed',
        details: err instanceof Error ? err.message : 'Résolution DNS TXT impossible.',
      };
    }
  }

  if (method === 'html_tag') {
    try {
      const fetched = await safeFetchWithRedirectGuard(safeUrl.normalizedUrl, {
        timeoutMs: 6000,
        maxBytes: 400_000,
        accept: 'text/html,application/xhtml+xml',
      });
      const html = new TextDecoder('utf-8', { fatal: false }).decode(fetched.bytes);
      const metaMatch =
        html.match(/<meta[^>]+name=["']genius-seo-verification["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']genius-seo-verification["']/i)?.[1] ||
        '';
      if (metaMatch.trim() === token) {
        return {
          verified: true,
          reason: 'html_meta_verified',
          details: `Balise meta genius-seo-verification confirmée sur ${fetched.finalUrl}.`,
        };
      }
      return {
        verified: false,
        reason: 'html_meta_not_found',
        details: `Page inspectée (${fetched.finalUrl}, HTTP ${fetched.res.status}), balise meta de vérification absente ou différente.`,
      };
    } catch (err) {
      return {
        verified: false,
        reason: 'html_fetch_failed',
        details: err instanceof Error ? err.message : 'Impossible de joindre la page.',
      };
    }
  }

  if (method === 'file') {
    const fileUrl = `${safeUrl.parsed.origin}/genius-seo-verify.txt`;
    try {
      const fetched = await safeFetchWithRedirectGuard(fileUrl, {
        timeoutMs: 5000,
        maxBytes: 16_384,
        accept: 'text/plain',
      });
      const text = new TextDecoder('utf-8', { fatal: false }).decode(fetched.bytes).trim();
      if (fetched.res.ok && text.includes(token)) {
        return {
          verified: true,
          reason: 'verify_file_verified',
          details: `Fichier ${fileUrl} vérifié avec succès.`,
        };
      }
      return {
        verified: false,
        reason: 'verify_file_not_found',
        details: `Fichier ${fileUrl} HTTP ${fetched.res.status}, jeton attendu absent.`,
      };
    } catch (err) {
      return {
        verified: false,
        reason: 'file_fetch_failed',
        details: err instanceof Error ? err.message : 'Fichier de vérification inaccessible.',
      };
    }
  }

  if (method === 'wordpress') {
    if (site.trackingStatus === 'tracking_active') {
      return {
        verified: true,
        reason: 'wordpress_tracking_verified',
        details: 'Signal WordPress actif confirmé par télémétrie site.',
      };
    }
    return {
      verified: false,
      reason: 'wordpress_signal_pending',
      details: 'Envoyez un premier hit depuis le plugin WordPress V1.0 pour confirmer la liaison.',
    };
  }

  return {
    verified: false,
    reason: 'oauth_verification_required',
    details: 'Connectez Google Search Console pour valider via OAuth.',
  };
}

/**
 * Inspects public SEO signals of a competitor domain safely (anti-SSRF, 0 raw HTML stored).
 */
export async function inspectCompetitorPublicSignals(
  rawDomain: string,
  siteKeywords: string[]
): Promise<{
  ok: boolean;
  normalizedDomain?: string;
  visibilityScore: number;
  keywordGapCount: number;
  contentGapCount: number;
  changeSummary: string;
  dataStatus: 'observed' | 'unavailable';
  error?: string;
}> {
  const safe = await validateSafePublicUrl(rawDomain, { resolveDns: true });
  if (!safe.ok || !safe.normalizedUrl || !safe.normalizedDomain) {
    return {
      ok: false,
      visibilityScore: 0,
      keywordGapCount: 0,
      contentGapCount: 0,
      changeSummary: `Domaine rejeté (${safe.reason || 'unsafe_url'})`,
      dataStatus: 'unavailable',
      error: safe.reason || 'unsafe_url',
    };
  }

  const t0 = Date.now();
  try {
    const fetched = await safeFetchWithRedirectGuard(safe.normalizedUrl, {
      timeoutMs: 6500,
      maxBytes: 450_000,
      accept: 'text/html,application/xhtml+xml',
    });
    const loadMs = Date.now() - t0;
    const html = new TextDecoder('utf-8', { fatal: false }).decode(fetched.bytes);
    if (!fetched.res.ok || !html) {
      return {
        ok: true,
        normalizedDomain: safe.normalizedDomain,
        visibilityScore: 0,
        keywordGapCount: 0,
        contentGapCount: 0,
        changeSummary: `Accès public HTTP ${fetched.res.status} (${loadMs} ms) — signal indisponible`,
        dataStatus: 'unavailable',
      };
    }

    const title = extractMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
    const metaDesc =
      extractMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
      extractMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
    const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(html);
    const hasJsonLd = /application\/ld\+json/i.test(html);
    const h1Count = countMatches(html, /<h1[\s>]/gi);
    const bodyText = stripTagsToText(html).toLowerCase();
    const wordCount = bodyText ? bodyText.split(/\s+/).length : 0;

    let score = 20;
    if (safe.normalizedUrl.startsWith('https://')) score += 15;
    if (title.length >= 20) score += 15;
    if (metaDesc.length >= 60) score += 15;
    if (h1Count === 1) score += 10;
    if (hasCanonical) score += 10;
    if (hasJsonLd) score += 10;
    if (loadMs < 1500) score += 5;

    const missingTerms = siteKeywords.filter((k) => !bodyText.includes(k.toLowerCase())).length;
    const contentGapCount = wordCount < 350 ? 2 : wordCount < 700 ? 1 : 0;

    const hash = hashSha256(bodyText.slice(0, 1500)).slice(0, 8);
    const summaryParts = [
      `HTTP ${fetched.res.status}`,
      `${loadMs} ms`,
      `${wordCount} mots`,
      hasJsonLd ? 'JSON-LD' : 'sans JSON-LD',
      `sha:${hash}`,
    ];

    return {
      ok: true,
      normalizedDomain: safe.normalizedDomain,
      visibilityScore: Math.min(100, score),
      keywordGapCount: missingTerms,
      contentGapCount,
      changeSummary: `Observé (${summaryParts.join(' · ')})`,
      dataStatus: 'observed',
    };
  } catch (err) {
    return {
      ok: true,
      normalizedDomain: safe.normalizedDomain,
      visibilityScore: 0,
      keywordGapCount: 0,
      contentGapCount: 0,
      changeSummary: `Indisponible (${err instanceof Error ? err.message.slice(0, 60) : 'timeout'})`,
      dataStatus: 'unavailable',
    };
  }
}
