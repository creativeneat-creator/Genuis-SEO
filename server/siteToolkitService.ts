import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import tls from 'node:tls';
import type {
  SiteHealthIssue,
  SiteHealthReport,
  SiteRecord,
  SiteToolkitConfig,
  SiteToolkitLinks,
} from '../shared/types.js';
import { detectMessageLang, isRtlLang, normalizeCopilotLang } from '../shared/copilotLang.js';
import { safeFetchWithRedirectGuard } from './crawlerService.js';
import { validateSafePublicUrl } from './security.js';
import { store } from './store.js';

export function buildSiteToolkitLinks(
  appUrl: string,
  publicSlug: string,
  siteUrl?: string,
  preferredSource: 'site' | 'hosted' = 'site'
): SiteToolkitLinks {
  const base = appUrl.replace(/\/$/, '');
  const slug = encodeURIComponent(publicSlug);

  let siteOrigin = '';
  let siteDomain = '';
  if (siteUrl) {
    try {
      const u = new URL(siteUrl);
      siteOrigin = u.origin.replace(/\/$/, '');
      siteDomain = u.hostname;
    } catch {
      siteOrigin = siteUrl.replace(/\/$/, '');
      siteDomain = siteUrl.replace(/^https?:\/\//i, '').split('/')[0];
    }
  }

  const siteUrls = siteOrigin
    ? {
        contact: `${siteOrigin}/contact`,
        legal: `${siteOrigin}/mentions-legales`,
        privacy: `${siteOrigin}/politique-de-confidentialite`,
        sitemap: `${siteOrigin}/sitemap.xml`,
        robots: `${siteOrigin}/robots.txt`,
        bio: `${siteOrigin}/bio`,
      }
    : {
        contact: `${base}/site/${slug}/contact`,
        legal: `${base}/site/${slug}/legal`,
        privacy: `${base}/site/${slug}/privacy`,
        sitemap: `${base}/site/${slug}/sitemap.xml`,
        robots: `${base}/site/${slug}/robots.txt`,
        bio: `${base}/site/${slug}/bio`,
      };

  const hostedUrls = {
    contact: `${base}/site/${slug}/contact`,
    legal: `${base}/site/${slug}/legal`,
    privacy: `${base}/site/${slug}/privacy`,
    sitemap: `${base}/site/${slug}/sitemap.xml`,
    robots: `${base}/site/${slug}/robots.txt`,
    bio: `${base}/site/${slug}/bio`,
    status: `${base}/site/${slug}/status`,
  };

  const useSiteMode = preferredSource === 'site' && Boolean(siteOrigin);

  return {
    legalUrl: useSiteMode ? siteUrls.legal : hostedUrls.legal,
    privacyUrl: useSiteMode ? siteUrls.privacy : hostedUrls.privacy,
    contactUrl: useSiteMode ? siteUrls.contact : hostedUrls.contact,
    sitemapUrl: useSiteMode ? siteUrls.sitemap : hostedUrls.sitemap,
    robotsUrl: useSiteMode ? siteUrls.robots : hostedUrls.robots,
    bioUrl: useSiteMode ? siteUrls.bio : hostedUrls.bio,
    statusUrl: hostedUrls.status,
    siteOrigin,
    siteDomain,
    preferredSource: useSiteMode ? 'site' : 'hosted',
    siteUrls,
    hostedUrls,
  };
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function collectSiteKnownUrls(site: SiteRecord, toolkit: SiteToolkitConfig): string[] {
  const urls = new Set<string>();
  const origin = (() => {
    try {
      return new URL(site.siteUrl).origin;
    } catch {
      return site.siteUrl.replace(/\/$/, '');
    }
  })();

  // 1. Root of user's site (normalized with trailing slash, avoid duplicate root entries)
  urls.add(`${origin}/`);
  if (site.siteUrl) {
    const trimmed = site.siteUrl.trim();
    if (trimmed && trimmed !== origin && trimmed !== `${origin}/`) {
      urls.add(trimmed);
    }
  }

  // 2. Automatically generate essential pages under user's domain upon site addition
  const lang = (toolkit.language || site.language || 'fr').toLowerCase();
  if (lang.startsWith('fr')) {
    urls.add(`${origin}/contact`);
    urls.add(`${origin}/mentions-legales`);
    urls.add(`${origin}/politique-de-confidentialite`);
    urls.add(`${origin}/a-propos`);
    urls.add(`${origin}/services`);
  } else if (lang.startsWith('es')) {
    urls.add(`${origin}/contacto`);
    urls.add(`${origin}/aviso-legal`);
    urls.add(`${origin}/politica-de-privacidad`);
    urls.add(`${origin}/sobre-nosotros`);
  } else if (lang.startsWith('de')) {
    urls.add(`${origin}/kontakt`);
    urls.add(`${origin}/impressum`);
    urls.add(`${origin}/datenschutz`);
    urls.add(`${origin}/ueber-uns`);
  } else {
    urls.add(`${origin}/contact`);
    urls.add(`${origin}/legal-notice`);
    urls.add(`${origin}/privacy-policy`);
    urls.add(`${origin}/about`);
    urls.add(`${origin}/services`);
  }
  urls.add(`${origin}/bio`);

  // 3. Discovered pages via crawl
  for (const job of store.getCrawlJobs(site.id).slice(0, 5)) {
    for (const item of job.pages || []) {
      if (item?.url && /^https?:\/\//i.test(item.url) && item.httpStatus >= 200 && item.httpStatus < 400) {
        urls.add(item.url);
      }
    }
  }

  // 4. Discovered pages via audits
  for (const audit of store.getAudits(site.id).slice(0, 2)) {
    for (const issue of audit.issues || []) {
      if (issue?.targetUrl && /^https?:\/\//i.test(issue.targetUrl) && issue.targetUrl.startsWith(origin)) {
        urls.add(issue.targetUrl);
      }
    }
  }

  // 5. Custom sitemap URLs (prefixed by site origin if relative)
  for (const custom of toolkit.customSitemapUrls || []) {
    const clean = String(custom || '').trim();
    if (/^https?:\/\//i.test(clean)) {
      urls.add(clean);
    } else if (clean.startsWith('/')) {
      urls.add(`${origin}${clean}`);
    } else if (clean) {
      urls.add(`${origin}/${clean}`);
    }
  }
  return Array.from(urls).slice(0, 500);
}

export function buildUniversalSitemapXml(site: SiteRecord, toolkit: SiteToolkitConfig, extraUrls: string[] = []): string {
  const urls = Array.from(new Set([...collectSiteKnownUrls(site, toolkit), ...extraUrls])).slice(0, 500);
  const lastmod = new Date().toISOString().slice(0, 10);
  const rows = urls
    .map(
      (u, idx) =>
        `  <url>\n    <loc>${escapeXml(u)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <priority>${idx === 0 ? '1.0' : '0.8'}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}

export function buildUniversalRobotsTxt(site: SiteRecord, toolkit: SiteToolkitConfig, appUrl: string): string {
  const links = buildSiteToolkitLinks(appUrl, toolkit.publicSlug, site.siteUrl);
  const origin = (() => {
    try {
      return new URL(site.siteUrl).origin;
    } catch {
      return site.siteUrl.replace(/\/$/, '');
    }
  })();
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin/',
    'Disallow: /wp-admin/',
    '',
    `# Sitemap dynamique de votre domaine`,
    `Sitemap: ${origin}/sitemap.xml`,
    ...(links.hostedUrls?.sitemap ? [`Sitemap: ${links.hostedUrls.sitemap}`] : []),
    '',
  ].join('\n');
}

interface CachedTextEntry {
  body: string;
  etag: string;
  signature: string;
  expiresAt: number;
}

const TOOLKIT_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const TOOLKIT_CACHE_MAX = 250;
const sitemapCache = new Map<string, CachedTextEntry>();
const robotsCache = new Map<string, CachedTextEntry>();

function computeWeakEtag(body: string): string {
  const hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 16);
  return `W/"${hash}"`;
}

function setBoundedCache(map: Map<string, CachedTextEntry>, key: string, entry: CachedTextEntry): void {
  if (map.has(key)) map.delete(key);
  map.set(key, entry);
  while (map.size > TOOLKIT_CACHE_MAX) {
    const oldest = map.keys().next().value;
    if (!oldest) break;
    map.delete(oldest);
  }
}

export function getCachedSitemapXml(site: SiteRecord, toolkit: SiteToolkitConfig): { body: string; etag: string } {
  const crawls = store.getCrawlJobs(site.id);
  const audits = store.getAudits(site.id);
  const signature = [
    site.siteUrl,
    toolkit.updatedAt,
    toolkit.language,
    (toolkit.customSitemapUrls || []).length,
    (toolkit.customSitemapUrls || []).slice(0, 20).join(','),
    crawls.length,
    crawls[0]?.createdAt || '',
    audits.length,
    audits[0]?.createdAt || '',
    new Date().toISOString().slice(0, 10),
  ].join('|');

  const hit = sitemapCache.get(site.id);
  const now = Date.now();
  if (hit && hit.signature === signature && hit.expiresAt > now) {
    return { body: hit.body, etag: hit.etag };
  }

  const body = buildUniversalSitemapXml(site, toolkit);
  const etag = computeWeakEtag(body);
  setBoundedCache(sitemapCache, site.id, { body, etag, signature, expiresAt: now + TOOLKIT_CACHE_TTL_MS });
  return { body, etag };
}

export function getCachedRobotsTxt(
  site: SiteRecord,
  toolkit: SiteToolkitConfig,
  appUrl: string
): { body: string; etag: string } {
  const signature = `${site.siteUrl}|${toolkit.publicSlug}|${toolkit.updatedAt}|${appUrl}`;
  const hit = robotsCache.get(site.id);
  const now = Date.now();
  if (hit && hit.signature === signature && hit.expiresAt > now) {
    return { body: hit.body, etag: hit.etag };
  }

  const body = buildUniversalRobotsTxt(site, toolkit, appUrl);
  const etag = computeWeakEtag(body);
  setBoundedCache(robotsCache, site.id, { body, etag, signature, expiresAt: now + TOOLKIT_CACHE_TTL_MS });
  return { body, etag };
}

export function invalidateSiteToolkitCache(siteId?: string): void {
  if (siteId) {
    sitemapCache.delete(siteId);
    robotsCache.delete(siteId);
  } else {
    sitemapCache.clear();
    robotsCache.clear();
  }
}

export function detectToolsFromHtml(html: string): string[] {
  const detected: string[] = ['Genuis Analytics (Cookieless)'];
  const lower = String(html || '').toLowerCase();
  const checks: Array<[RegExp, string]> = [
    [/gtag\(|googletagmanager|google-analytics\.com/, 'Google Analytics / GTM'],
    [/connect\.facebook\.net|fbq\(/, 'Meta Pixel'],
    [/js\.stripe\.com|stripe\.com/, 'Stripe Paiement'],
    [/fonts\.googleapis\.com|fonts\.gstatic\.com/, 'Google Fonts'],
    [/wp-content\/|wp-includes\//, 'WordPress'],
    [/cdn\.shopify\.com|shopify\.com/, 'Shopify'],
    [/youtube\.com\/embed|youtu\.be/, 'YouTube Embed'],
    [/clarity\.ms/, 'Microsoft Clarity'],
    [/hotjar\.com/, 'Hotjar'],
    [/challenges\.cloudflare\.com|cloudflare/, 'Cloudflare'],
  ];
  for (const [rx, label] of checks) {
    if (rx.test(lower)) detected.push(label);
  }
  return Array.from(new Set(detected));
}

async function inspectTlsCertificate(hostname: string, port = 443): Promise<{
  sslValid: boolean;
  sslIssuer?: string;
  sslExpiresAt?: string;
  sslDaysRemaining?: number | null;
}> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (res: {
      sslValid: boolean;
      sslIssuer?: string;
      sslExpiresAt?: string;
      sslDaysRemaining?: number | null;
    }) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    try {
      const socket = tls.connect(
        { host: hostname, port, servername: hostname, timeout: 4500, rejectUnauthorized: false },
        () => {
          try {
            const cert = socket.getPeerCertificate();
            const authorized = socket.authorized;
            socket.end();
            if (!cert || !cert.valid_to) {
              done({ sslValid: false, sslDaysRemaining: null });
              return;
            }
            const expMs = Date.parse(cert.valid_to);
            const daysRemaining = Number.isFinite(expMs)
              ? Math.floor((expMs - Date.now()) / 86_400_000)
              : null;
            const issuerObj = cert.issuer as Record<string, string> | undefined;
            const issuer = issuerObj?.O || issuerObj?.CN || undefined;
            done({
              sslValid: Boolean(authorized && (daysRemaining === null || daysRemaining >= 0)),
              sslIssuer: issuer,
              sslExpiresAt: Number.isFinite(expMs) ? new Date(expMs).toISOString() : undefined,
              sslDaysRemaining: daysRemaining,
            });
          } catch {
            socket.destroy();
            done({ sslValid: false, sslDaysRemaining: null });
          }
        }
      );
      socket.setTimeout(4500, () => {
        socket.destroy();
        done({ sslValid: false, sslDaysRemaining: null });
      });
      socket.on('error', () => {
        socket.destroy();
        done({ sslValid: false, sslDaysRemaining: null });
      });
    } catch {
      done({ sslValid: false, sslDaysRemaining: null });
    }
  });
}

async function inspectEmailDns(domain: string): Promise<{
  emailMxOk: boolean;
  emailSpfOk: boolean;
  emailDmarcOk: boolean;
  emailDmarcPolicy?: string;
}> {
  let emailMxOk = false;
  let emailSpfOk = false;
  let emailDmarcOk = false;
  let emailDmarcPolicy: string | undefined;

  try {
    const mx = await dns.resolveMx(domain);
    emailMxOk = Array.isArray(mx) && mx.length > 0;
  } catch {
    emailMxOk = false;
  }

  try {
    const txts = await dns.resolveTxt(domain);
    const flat = txts.map((parts) => parts.join(''));
    emailSpfOk = flat.some((line) => /^v=spf1\b/i.test(line.trim()));
  } catch {
    emailSpfOk = false;
  }

  try {
    const dmarcTxt = await dns.resolveTxt(`_dmarc.${domain}`);
    const flat = dmarcTxt.map((parts) => parts.join(''));
    const match = flat.find((line) => /^v=dmarc1\b/i.test(line.trim()));
    if (match) {
      emailDmarcOk = true;
      const pMatch = match.match(/\bp=([a-z]+)/i);
      if (pMatch) emailDmarcPolicy = pMatch[1].toLowerCase();
    }
  } catch {
    emailDmarcOk = false;
  }

  return { emailMxOk, emailSpfOk, emailDmarcOk, emailDmarcPolicy };
}

export async function runSiteHealthCheck(site: SiteRecord): Promise<SiteHealthReport> {
  const now = new Date().toISOString();
  const isFr = (site.language || 'fr').toLowerCase().startsWith('fr');

  const safeCheck = await validateSafePublicUrl(site.siteUrl, { requireHttps: false, resolveDns: true });
  if (!safeCheck.ok || !safeCheck.normalizedUrl || !safeCheck.normalizedDomain) {
    const report: SiteHealthReport = {
      siteId: site.id,
      checkedAt: now,
      httpStatus: null,
      responseMs: null,
      isOnline: false,
      uptimeNote: isFr ? 'Adresse invalide ou non résolue publiquement.' : 'URL invalid or not publicly reachable.',
      sslValid: false,
      sslDaysRemaining: null,
      dnsResolved: false,
      emailMxOk: false,
      emailSpfOk: false,
      emailDmarcOk: false,
      securityHeaders: { hsts: false, xFrame: false, xContentType: false, csp: false },
      sitemapFound: false,
      robotsFound: false,
      issues: [
        {
          code: 'dns_or_url_blocked',
          severity: 'critical',
          title: isFr ? 'Domaine injoignable' : 'Domain unreachable',
          fixAdvice: isFr
            ? 'Vérifiez que votre nom de domaine pointe bien vers un hébergeur actif.'
            : 'Make sure your domain resolves to an active public hosting server.',
        },
      ],
    };
    return store.saveSiteHealthReport(report);
  }

  const parsed = new URL(safeCheck.normalizedUrl);
  const hostname = parsed.hostname;
  const origin = parsed.origin;

  const t0 = Date.now();
  const [homeRes, tlsInfo, emailDns, sitemapRes, robotsRes] = await Promise.all([
    safeFetchWithRedirectGuard(safeCheck.normalizedUrl, { timeoutMs: 6000, maxBytes: 256_000 }).catch(() => null),
    inspectTlsCertificate(hostname, 443),
    inspectEmailDns(hostname.replace(/^www\./i, '')),
    safeFetchWithRedirectGuard(`${origin}/sitemap.xml`, { timeoutMs: 3500, maxBytes: 128_000 }).catch(() => null),
    safeFetchWithRedirectGuard(`${origin}/robots.txt`, { timeoutMs: 3000, maxBytes: 64_000 }).catch(() => null),
  ]);
  const responseMs = homeRes ? Math.max(12, Date.now() - t0) : null;
  const httpStatus = homeRes?.res.status ?? null;
  const isOnline = Boolean(homeRes && homeRes.res.status >= 200 && homeRes.res.status < 400);

  const securityHeaders = {
    hsts: Boolean(homeRes?.res.headers.get('strict-transport-security')),
    xFrame: Boolean(homeRes?.res.headers.get('x-frame-options')),
    xContentType: Boolean(homeRes?.res.headers.get('x-content-type-options')),
    csp: Boolean(homeRes?.res.headers.get('content-security-policy')),
  };

  const decoder = new TextDecoder('utf-8', { fatal: false });
  const homeBody = homeRes?.bytes ? decoder.decode(homeRes.bytes) : '';
  const sitemapBody = sitemapRes?.bytes ? decoder.decode(sitemapRes.bytes) : '';
  const robotsBody = robotsRes?.bytes ? decoder.decode(robotsRes.bytes) : '';

  const sitemapFound = Boolean(
    sitemapRes && sitemapRes.res.status === 200 && /<(urlset|sitemapindex)\b/i.test(sitemapBody)
  );
  const robotsFound = Boolean(robotsRes && robotsRes.res.status === 200 && robotsBody.trim().length > 0);

  // Auto-enrich toolkit detectedTools from homepage HTML
  if (homeBody) {
    const tools = detectToolsFromHtml(homeBody);
    store.updateSiteToolkit(site.id, { detectedTools: tools });
  }

  const issues: SiteHealthIssue[] = [];
  if (!isOnline) {
    issues.push({
      code: 'site_offline',
      severity: 'critical',
      title: isFr ? 'Site indisponible ou erreur serveur' : 'Website offline or server error',
      fixAdvice: isFr
        ? `Le serveur a renvoyé ${httpStatus ?? 'aucune réponse'}. Vérifiez votre hébergeur ou vos DNS.`
        : `Server returned ${httpStatus ?? 'no response'}. Check your web host or DNS records.`,
    });
  } else {
    issues.push({
      code: 'site_online',
      severity: 'ok',
      title: isFr ? `Site en ligne (${httpStatus} · ${responseMs} ms)` : `Website online (${httpStatus} · ${responseMs} ms)`,
      fixAdvice: isFr ? 'Disponibilité HTTP normale.' : 'HTTP uptime is healthy.',
    });
  }

  if (!tlsInfo.sslValid) {
    issues.push({
      code: 'ssl_invalid',
      severity: 'critical',
      title: isFr ? 'Certificat HTTPS (SSL) manquant ou expiré' : 'Missing or expired HTTPS (SSL) certificate',
      fixAdvice: isFr
        ? 'Activez un certificat SSL gratuit (Let’s Encrypt) chez votre hébergeur pour éviter l’avertissement navigateur.'
        : 'Enable a free SSL certificate (Let’s Encrypt) on your hosting panel to prevent browser security warnings.',
    });
  } else if (typeof tlsInfo.sslDaysRemaining === 'number' && tlsInfo.sslDaysRemaining < 15) {
    issues.push({
      code: 'ssl_expiring',
      severity: 'warning',
      title: isFr
        ? `Certificat SSL expire dans ${tlsInfo.sslDaysRemaining} jours`
        : `SSL certificate expires in ${tlsInfo.sslDaysRemaining} days`,
      fixAdvice: isFr
        ? 'Activez le renouvellement automatique SSL chez votre hébergeur.'
        : 'Turn on automatic SSL renewal in your hosting panel.',
    });
  } else {
    issues.push({
      code: 'ssl_ok',
      severity: 'ok',
      title: isFr
        ? `HTTPS sécurisé${tlsInfo.sslDaysRemaining != null ? ` (${tlsInfo.sslDaysRemaining}j restants)` : ''}`
        : `HTTPS secure${tlsInfo.sslDaysRemaining != null ? ` (${tlsInfo.sslDaysRemaining}d left)` : ''}`,
      fixAdvice: isFr ? 'Chiffrement actif et valide.' : 'TLS encryption is active and valid.',
    });
  }

  if (!emailDns.emailSpfOk || !emailDns.emailDmarcOk) {
    issues.push({
      code: 'email_auth_missing',
      severity: 'warning',
      title: isFr ? 'Protection E-mail (SPF / DMARC) incomplète' : 'Email deliverability (SPF / DMARC) incomplete',
      fixAdvice: isFr
        ? 'Ajoutez un enregistrement TXT SPF et _dmarc dans votre zone DNS pour éviter que vos e-mails arrivent en spam.'
        : 'Add SPF and _dmarc TXT records in your DNS zone so client emails do not land in spam.',
    });
  }

  if (!sitemapFound) {
    issues.push({
      code: 'sitemap_missing',
      severity: 'warning',
      title: isFr ? 'Sitemap XML absent à la racine du site' : 'XML Sitemap missing on site root',
      fixAdvice: isFr
        ? 'Utilisez votre Sitemap automatique hébergé par Genuis SEO ou activez le module Sitemap WordPress en 1 clic.'
        : 'Use the auto-generated Sitemap hosted by Genuis SEO or enable 1-click WordPress Sitemap.',
    });
  }

  if (!securityHeaders.hsts || !securityHeaders.xContentType) {
    issues.push({
      code: 'headers_hardening',
      severity: 'warning',
      title: isFr ? 'En-têtes de sécurité HTTP à renforcer' : 'HTTP security headers can be hardened',
      fixAdvice: isFr
        ? 'Ajoutez Strict-Transport-Security et X-Content-Type-Options: nosniff dans votre serveur ou Cloudflare.'
        : 'Add Strict-Transport-Security and X-Content-Type-Options: nosniff on your server or Cloudflare.',
    });
  }

  const report: SiteHealthReport = {
    siteId: site.id,
    checkedAt: now,
    httpStatus,
    responseMs,
    isOnline,
    uptimeNote: isOnline
      ? isFr
        ? `Accessible en ${responseMs} ms (HTTP ${httpStatus})`
        : `Reachable in ${responseMs} ms (HTTP ${httpStatus})`
      : isFr
        ? `Site injoignable (HTTP ${httpStatus ?? 'timeout'})`
        : `Site unreachable (HTTP ${httpStatus ?? 'timeout'})`,
    sslValid: tlsInfo.sslValid,
    sslIssuer: tlsInfo.sslIssuer,
    sslExpiresAt: tlsInfo.sslExpiresAt,
    sslDaysRemaining: tlsInfo.sslDaysRemaining,
    dnsResolved: true,
    emailMxOk: emailDns.emailMxOk,
    emailSpfOk: emailDns.emailSpfOk,
    emailDmarcOk: emailDns.emailDmarcOk,
    emailDmarcPolicy: emailDns.emailDmarcPolicy,
    securityHeaders,
    sitemapFound,
    robotsFound,
    issues,
  };

  return store.saveSiteHealthReport(report);
}

export function generateVisitorAssistantReply(params: {
  site: SiteRecord;
  toolkit: SiteToolkitConfig;
  links: SiteToolkitLinks;
  message: string;
  preferredLang?: string;
}): {
  reply: string;
  detectedLang: string;
  dir: 'ltr' | 'rtl';
  suggestContact: boolean;
  quickActions: Array<{ label: string; url?: string }>;
} {
  const { site, toolkit, links, message, preferredLang } = params;
  const baseline = normalizeCopilotLang(
    toolkit.widgets.assistantLanguage && toolkit.widgets.assistantLanguage !== 'auto'
      ? toolkit.widgets.assistantLanguage
      : toolkit.language || site.language || preferredLang || 'fr',
    'fr'
  );
  const detectedLang = detectMessageLang(message, baseline);
  const dir = isRtlLang(detectedLang) ? 'rtl' : 'ltr';
  const low = message.toLowerCase();

  const isFr = detectedLang === 'fr';
  const isEs = detectedLang === 'es';
  const isDe = detectedLang === 'de';
  const isAr = detectedLang === 'ar';

  const latestAudit = store.getAudits(site.id)[0];
  const siteTitle = latestAudit?.summary?.title || toolkit.companyName || site.siteName;
  const siteDesc = latestAudit?.summary?.metaDescription || toolkit.bioTagline || '';

  const asksContact = /\b(contact\w*|prix|devis|tarif\w*|acheter|rdv|rendez\w*|appel\w*|whatsapp|email|mail|aide|support|quote\w*|price\w*|buy|book\w*|help\w*|telefono\w*|precio\w*|presupuesto\w*|kontakt\w*|preis\w*|سعر|اتصال|تواصل)\b/i.test(low);
  const asksLegal = /\b(legal|mention|rgpd|gdpr|privacy|confidential|cookie|cookies|aviso|datenschutz|سياسة|خصوصية)\b/i.test(low);

  if (asksLegal) {
    const reply = isFr
      ? `Vous pouvez consulter nos Mentions légales et notre Politique de confidentialité directement via les liens officiels de ${site.siteName}.`
      : isEs
        ? `Puede consultar el Aviso legal y la Política de privacidad oficiales de ${site.siteName} en estos enlaces.`
        : isDe
          ? `Sie können das Impressum und die Datenschutzerklärung von ${site.siteName} direkt über diese Links öffnen.`
          : isAr
            ? `يمكنك الاطلاع على الإشعار القانوني وسياسة الخصوصية الرسمية لموقع ${site.siteName} عبر الروابط التالية.`
            : `You can review the official Legal Notice and Privacy Policy for ${site.siteName} using these links.`;
    return {
      reply,
      detectedLang,
      dir,
      suggestContact: false,
      quickActions: [
        { label: isFr ? 'Mentions légales' : isEs ? 'Aviso legal' : isDe ? 'Impressum' : isAr ? 'الإشعار القانوني' : 'Legal Notice', url: links.legalUrl },
        { label: isFr ? 'Confidentialité' : isEs ? 'Privacidad' : isDe ? 'Datenschutz' : isAr ? 'الخصوصية' : 'Privacy Policy', url: links.privacyUrl },
      ],
    };
  }

  if (asksContact) {
    const contactParts: string[] = [];
    if (toolkit.contactEmail) contactParts.push(`E-mail : ${toolkit.contactEmail}`);
    if (toolkit.phone) contactParts.push(`${isFr ? 'Tél' : 'Tel'} : ${toolkit.phone}`);
    if (toolkit.whatsapp) contactParts.push(`WhatsApp : ${toolkit.whatsapp}`);
    const details = contactParts.length ? ` (${contactParts.join(' · ')})` : '';
    const reply = isFr
      ? `Avec plaisir ! Vous pouvez laisser votre demande directement ici ou via la page Contact de ${site.siteName}${details}. Un conseiller vous répondra rapidement.`
      : isEs
        ? `¡Con gusto! Puede enviar su solicitud aquí mismo o desde la página de Contacto de ${site.siteName}${details}.`
        : isDe
          ? `Gerne! Sie können uns Ihre Anfrage direkt hier oder über die Kontaktseite von ${site.siteName}${details} senden.`
          : isAr
            ? `بكل سرور! يمكنك إرسال طلبك مباشرة هنا أو عبر صفحة الاتصال الخاصة بـ ${site.siteName}${details}.`
            : `Happy to help! You can send your request right here or via the Contact page of ${site.siteName}${details}.`;
    return {
      reply,
      detectedLang,
      dir,
      suggestContact: true,
      quickActions: [{ label: isFr ? 'Ouvrir Contact' : isEs ? 'Abrir Contacto' : isAr ? 'صفحة الاتصال' : 'Open Contact', url: links.contactUrl }],
    };
  }

  const infoLine = siteDesc
    ? `${siteTitle} — ${siteDesc}`
    : isFr
      ? `Bienvenue sur ${site.siteName} (${site.siteUrl}).`
      : isEs
        ? `Bienvenido a ${site.siteName} (${site.siteUrl}).`
        : isDe
          ? `Willkommen bei ${site.siteName} (${site.siteUrl}).`
          : isAr
            ? `مرحبًا بكم في ${site.siteName} (${site.siteUrl}).`
            : `Welcome to ${site.siteName} (${site.siteUrl}).`;

  const hint = isFr
    ? ' Comment puis-je vous aider aujourd’hui ? (infos, contact ou devis)'
    : isEs
      ? ' ¿Cómo puedo ayudarle hoy? (información, contacto o presupuesto)'
      : isDe
        ? ' Wie kann ich Ihnen heute helfen? (Infos, Kontakt oder Angebot)'
        : isAr
          ? ' كيف يمكنني مساعدتك اليوم؟ (معلومات أو تواصل)'
          : ' How can I help you today? (info, contact or quote)';

  return {
    reply: `${infoLine}${hint}`,
    detectedLang,
    dir,
    suggestContact: false,
    quickActions: [
      { label: isFr ? 'Contacter' : isEs ? 'Contactar' : isAr ? 'تواصل' : 'Contact', url: links.contactUrl },
      ...(toolkit.bioLinks || []).slice(0, 2).map((b) => ({ label: b.label, url: b.url })),
    ],
  };
}

export function getLocalizedToolkitGreeting(langRaw: string, site: SiteRecord): string {
  const lang = normalizeCopilotLang(langRaw, 'fr');
  if (lang === 'en') return `Hello! Ask a question about ${site.siteName} or leave a message.`;
  if (lang === 'es') return `¡Hola! Haz una pregunta sobre ${site.siteName} o déjanos un mensaje.`;
  if (lang === 'de') return `Hallo! Stellen Sie eine Frage zu ${site.siteName} oder senden Sie uns eine Nachricht.`;
  if (lang === 'pt') return `Olá! Faça uma pergunta sobre ${site.siteName} ou envie-nos uma mensagem.`;
  if (lang === 'it') return `Ciao! Fai una domanda su ${site.siteName} o lasciaci un messaggio.`;
  if (lang === 'nl') return `Hallo! Stel een vraag over ${site.siteName} of laat een bericht achter.`;
  if (lang === 'ar') return `مرحبًا! اطرح سؤالاً حول ${site.siteName} أو أرسل لنا رسالة.`;
  return `Bonjour ! Posez votre question sur ${site.siteName} ou laissez-nous un message.`;
}
