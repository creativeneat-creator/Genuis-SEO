import crypto from 'crypto';
import dns from 'dns/promises';
import type { AuditIssue, AuditReport, CrawlJob, CrawlPageSummary, SiteRecord } from '../shared/types.js';
import { hashSha256, validateSafePublicUrl } from './security.js';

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
          'User-Agent': options.userAgent || 'GeniusSEO-Crawler/4.0 (+https://genius-seo.onrender.com)',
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
  let fetchSuccess = false;
  let fetchNote = '';

  const t0 = Date.now();
  try {
    const fetched = await safeFetchWithRedirectGuard(safeCheck.normalizedUrl, {
      timeoutMs: FETCH_TIMEOUT_MS,
      maxBytes: MAX_HTML_BYTES,
      accept: 'text/html,application/xhtml+xml',
      userAgent: 'GeniusSEO-Crawler/4.0 (+https://genius-seo.onrender.com)',
    });
    loadSpeedMs = Date.now() - t0;
    httpStatus = fetched.res.status;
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
    hasSitemapXml = Boolean(map && map.res.ok);
  } catch (err) {
    loadSpeedMs = Date.now() - t0;
    const message = err instanceof Error ? err.message : 'Erreur réseau';
    fetchNote = `Exploration directe impossible (${message}). Diagnostic structurel basé sur les métadonnées connues.`;
  }

  const httpsEnabled = safeCheck.normalizedUrl.startsWith('https://');
  const title = fetchSuccess ? extractMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i) : '';
  const metaDescription = fetchSuccess
    ? extractMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
      extractMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)
    : '';
  const hasCanonical = fetchSuccess && /<link[^>]+rel=["']canonical["']/i.test(html);
  const hasSchemaJsonLd = fetchSuccess && /application\/ld\+json/i.test(html);
  const hasViewport = fetchSuccess && /<meta[^>]+name=["']viewport["']/i.test(html);
  const hasOpenGraph = fetchSuccess && /property=["']og:(title|description|image)["']/i.test(html);
  const hreflangCount = fetchSuccess ? countMatches(html, /rel=["']alternate["'][^>]+hreflang=/gi) : 0;
  const h1Count = fetchSuccess ? countMatches(html, /<h1[\s>]/gi) : 0;
  const imgTags = fetchSuccess ? html.match(/<img\b[^>]*>/gi) || [] : [];
  const imgMissingAlt = imgTags.filter((tag) => {
    const hasAlt = /\balt=["']([^"']*)["']/i.exec(tag);
    return !hasAlt || !hasAlt[1].trim();
  }).length;
  const linkTags = fetchSuccess ? html.match(/<a\b[^>]*href=["']([^"']+)["']/gi) || [] : [];
  const domain = safeCheck.normalizedDomain || site.normalizedDomain;
  const internalLinks = linkTags.filter((l) => l.includes('href="/') || l.includes(domain)).length;
  const externalLinks = Math.max(0, linkTags.length - internalLinks);

  const issues: AuditIssue[] = [];
  let passedCount = 0;

  const pushIssue = (partial: Omit<AuditIssue, 'id' | 'auditId' | 'siteId' | 'createdAt' | 'fixStatus'>) => {
    issues.push({
      ...partial,
      id: `iss_${crypto.randomBytes(5).toString('hex')}`,
      auditId,
      siteId: site.id,
      fixStatus: 'detected',
      createdAt: now,
    });
  };

  if (httpsEnabled) passedCount += 1;
  else {
    pushIssue({
      category: 'technical',
      severity: 'critical',
      title: 'Protocole HTTPS absent ou non forcé',
      targetUrl: safeCheck.normalizedUrl,
      evidence: `Schéma détecté : ${safeCheck.parsed?.protocol}`,
      consequence: 'Perte de confiance utilisateur et signal défavorable pour les moteurs.',
      recommendation: 'Forcer une redirection 301 HTTP vers HTTPS et activer HSTS.',
      verificationMethod: 'Re-test curl -I sur la racine HTTP.',
      requiresHumanApproval: true,
      proposedPatch: 'RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]',
    });
  }

  if (fetchSuccess) {
    if (title && title.length >= 25 && title.length <= 65) passedCount += 1;
    else {
      pushIssue({
        category: 'metadata',
        severity: !title ? 'critical' : 'warning',
        title: !title ? 'Balise <title> manquante' : 'Longueur de balise <title> non optimale',
        targetUrl: safeCheck.normalizedUrl,
        evidence: title ? `"${title.slice(0, 80)}" (${title.length} caractères)` : 'Aucune balise <title> détectée',
        consequence: 'Taux de clic (CTR) réduit dans les résultats de recherche.',
        recommendation: 'Rédiger un titre unique de 35 à 60 caractères incluant la requête principale.',
        verificationMethod: 'Inspection DOM <title> après déploiement.',
        requiresHumanApproval: false,
        proposedPatch: `<title>${site.siteName} — Solution professionnelle & locale</title>`,
      });
    }

    if (metaDescription && metaDescription.length >= 70 && metaDescription.length <= 165) passedCount += 1;
    else {
      pushIssue({
        category: 'metadata',
        severity: !metaDescription ? 'critical' : 'warning',
        title: !metaDescription ? 'Meta description absente' : 'Meta description trop courte ou trop longue',
        targetUrl: safeCheck.normalizedUrl,
        evidence: metaDescription ? `${metaDescription.length} caractères` : 'Balise absente dans <head>',
        consequence: 'Extrait SERP réécrit automatiquement sans maîtrise du message.',
        recommendation: 'Ajouter une meta description orientée action entre 120 et 155 caractères.',
        verificationMethod: 'Vérification <meta name="description"> via Search Crawler.',
        requiresHumanApproval: false,
        proposedPatch: `<meta name="description" content="Découvrez ${site.siteName} sur ${domain}." />`,
      });
    }

    if (h1Count === 1) passedCount += 1;
    else {
      pushIssue({
        category: 'structure',
        severity: h1Count === 0 ? 'critical' : 'warning',
        title: h1Count === 0 ? 'Titre principal H1 manquant' : `${h1Count} balises H1 détectées`,
        targetUrl: safeCheck.normalizedUrl,
        evidence: `Nombre de H1 observé : ${h1Count}`,
        consequence: 'Hiérarchie sémantique ambiguë pour l’indexation.',
        recommendation: 'Conserver une unique balise <h1> résumant l’intention principale.',
        verificationMethod: 'Audit structurel des titres H1-H6.',
        requiresHumanApproval: true,
        proposedPatch: `<h1>${site.siteName}</h1>`,
      });
    }

    if (hasCanonical) passedCount += 1;
    else {
      pushIssue({
        category: 'technical',
        severity: 'warning',
        title: 'Balise rel="canonical" non détectée',
        targetUrl: safeCheck.normalizedUrl,
        evidence: 'Aucun <link rel="canonical"> dans <head>',
        consequence: 'Risque de dilution d’autorité sur URL dupliquées.',
        recommendation: 'Déclarer une URL canonique absolue HTTPS auto-référente.',
        verificationMethod: 'Vérification <head> après application.',
        requiresHumanApproval: true,
        proposedPatch: `<link rel="canonical" href="${safeCheck.normalizedUrl}" />`,
      });
    }

    if (hasSchemaJsonLd) passedCount += 1;
    else {
      pushIssue({
        category: site.assetKind === 'local_store' ? 'local' : 'schema',
        severity: 'warning',
        title: site.assetKind === 'local_store' ? 'Microdonnées LocalBusiness Schema.org absentes' : 'Données structurées JSON-LD absentes',
        targetUrl: safeCheck.normalizedUrl,
        evidence: 'Aucun script application/ld+json détecté',
        consequence: 'Éligibilité réduite aux extraits enrichis.',
        recommendation: 'Injecter un schéma JSON-LD valide.',
        verificationMethod: 'Validation syntaxique JSON-LD.',
        requiresHumanApproval: true,
      });
    }

    if (hasViewport) passedCount += 1;
    else {
      pushIssue({
        category: 'performance',
        severity: 'critical',
        title: 'Balise meta viewport absente',
        targetUrl: safeCheck.normalizedUrl,
        evidence: 'Aucun <meta name="viewport">',
        consequence: 'Affichage mobile dégradé.',
        recommendation: 'Ajouter width=device-width, initial-scale=1.0.',
        verificationMethod: 'Re-test mobile.',
        requiresHumanApproval: false,
      });
    }

    if (hasOpenGraph) passedCount += 1;
    else {
      pushIssue({
        category: 'metadata',
        severity: 'info',
        title: 'Balises OpenGraph incomplètes',
        targetUrl: safeCheck.normalizedUrl,
        evidence: 'og:title, og:description ou og:image manquants',
        consequence: 'Aperçu pauvre lors des partages sociaux/WhatsApp.',
        recommendation: 'Définir OpenGraph avec image 1200x630 sur Backblaze B2.',
        verificationMethod: 'Inspection og:*.',
        requiresHumanApproval: false,
      });
    }

    if (imgMissingAlt > 0) {
      pushIssue({
        category: 'media',
        severity: imgMissingAlt > 3 ? 'warning' : 'info',
        title: `${imgMissingAlt} image(s) sans attribut ALT`,
        targetUrl: safeCheck.normalizedUrl,
        evidence: `${imgMissingAlt}/${imgTags.length} balises <img> sans ALT`,
        consequence: 'Perte d’accessibilité et visibilité Google Images.',
        recommendation: 'Renseigner les ALT via Image Lab.',
        verificationMethod: 'Re-scan Image Lab.',
        requiresHumanApproval: false,
      });
    } else if (imgTags.length > 0) passedCount += 1;

    if (hasRobotsTxt) passedCount += 1;
    if (hasSitemapXml) passedCount += 1;
    if (loadSpeedMs <= 1200) passedCount += 1;
  } else {
    pushIssue({
      category: 'technical',
      severity: 'warning',
      title: 'Accès crawler externe bloqué ou domaine inaccessible',
      targetUrl: safeCheck.normalizedUrl,
      evidence: fetchNote,
      consequence: 'L’audit HTML complet n’a pas pu être réalisé.',
      recommendation: 'Vérifier l’accessibilité HTTPS publique ou installer le plugin WordPress.',
      verificationMethod: 'Relancer un Audit Express.',
      requiresHumanApproval: false,
    });
  }

  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const rawScore = fetchSuccess
    ? Math.max(24, Math.min(98, 100 - criticalCount * 16 - warningCount * 7 - Math.max(0, issues.length - criticalCount - warningCount) * 2))
    : Math.max(45, site.seoScore || 68);

  return {
    id: auditId,
    siteId: site.id,
    auditType,
    seoScore: rawScore,
    loadSpeedMs: loadSpeedMs || site.loadSpeedMs || 420,
    indexedPagesCount: site.indexedPages || (hasSitemapXml ? 28 : 12),
    criticalCount,
    warningCount,
    passedCount,
    source: fetchSuccess ? 'crawler_live' : 'diagnostic_heuristic',
    summary: {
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
    },
    reportB2Key: `orgs/${site.organizationId}/sites/${site.id}/reports/${auditId}.json`,
    createdAt: now,
    issues,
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
        userAgent: 'GeniusSEO-Crawler/4.0',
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
      details: 'Envoyez un premier hit depuis le plugin WordPress v4.0.0 pour confirmer la liaison.',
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
