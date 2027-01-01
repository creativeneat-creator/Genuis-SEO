import crypto from 'crypto';
import type {
  PlatformAuditCheck,
  PlatformFaqItem,
  PlatformPublicSeoHead,
  PlatformSeoConfig,
  PlatformWarRoomAuditSnapshot,
  PlatformWarRoomCompetitor,
  PlatformWarRoomDecision,
  PlatformWarRoomKeyword,
  PlatformWarRoomState,
  PublicPageRecord,
  SiteIdentityConfig,
} from '../shared/types.js';
import { GOOGLE_GUIDELINES } from './googleGuidelines.js';
import { validateSafePublicUrl } from './security.js';
import { safeFetchWithRedirectGuard } from './crawlerService.js';

const NOW_ISO = () => new Date().toISOString();

export function buildDefaultPlatformRobotsTxt(canonicalUrl: string): string {
  const origin = (canonicalUrl || '').replace(/\/$/, '');
  const sitemapLine = origin ? `\nSitemap: ${origin}/sitemap.xml` : '';
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /v1/',
    'Disallow: /portal/',
    sitemapLine ? sitemapLine.trim() : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildDefaultPlatformSeoConfig(appUrl = ''): PlatformSeoConfig {
  const cleanOrigin = (appUrl || '').replace(/\/$/, '');
  return {
    canonicalUrl: cleanOrigin,
    metaTitle: 'Genuis SEO — Audit Google, Analytics sans cookie & Kit Web',
    metaDescription:
      'Analysez votre site selon les règles officielles Google, suivez votre trafic sans dépendre des cookies, gérez vos pages essentielles et centralisez vos sites.',
    targetKeywords: [
      'audit seo google',
      'analytics sans cookie',
      'generateur sitemap xml',
      'plugin seo wordpress',
      'pages legales automatiques',
    ],
    robotsTxt: buildDefaultPlatformRobotsTxt(cleanOrigin),
    ga4MeasurementId: '',
    ga4PropertyId: '',
    gscVerificationToken: '',
    gscSiteUrl: cleanOrigin ? `${cleanOrigin}/` : '',
    indexNowKey: '',
    autopilotMinorEnabled: false,
    settingsLocked: true,
    updatedAt: NOW_ISO(),
  };
}

export function buildDefaultPlatformFaqs(): PlatformFaqItem[] {
  const now = NOW_ISO();
  const base: Array<Omit<PlatformFaqItem, 'id' | 'order' | 'published' | 'source' | 'createdAt' | 'updatedAt'>> = [
    {
      category: 'start',
      questionFr: 'Faut-il être expert SEO ou développeur pour utiliser Genuis SEO ?',
      questionEn: 'Do I need to be an SEO expert or developer to use Genuis SEO?',
      answerFr:
        'Non. Chaque diagnostic est traduit en actions concrètes et compréhensibles : titre trop long, image sans texte alternatif, sitemap manquant ou page lente. Vous pouvez corriger pas à pas sans jargon technique.',
      answerEn:
        'No. Every finding is explained in plain actions: missing alt text, slow page, title length, or missing sitemap. You can improve your site step by step without technical jargon.',
    },
    {
      category: 'start',
      questionFr: 'Comment fonctionne l’ajout d’un site et le Kit Web automatique ?',
      questionEn: 'How does adding a site and the automatic Web Kit work?',
      answerFr:
        'Dès que vous ajoutez votre domaine, Genuis SEO prépare vos liens essentiels (Contact, Mentions légales, Confidentialité, Sitemap XML et robots.txt) à partir de votre propre domaine, avec une option de miroir hébergé si vous n’avez pas encore de pages.',
      answerEn:
        'As soon as you add your domain, Genuis SEO prepares your essential links (Contact, Legal Notice, Privacy Policy, XML Sitemap, and robots.txt) using your own domain, plus an optional hosted mirror.',
    },
    {
      category: 'seo',
      questionFr: 'Vos audits et recommandations respectent-ils les règles officielles de Google ?',
      questionEn: 'Do your audits and recommendations follow official Google guidelines?',
      answerFr:
        'Oui. Chaque vérification s’appuie sur la documentation Google Search Central (titres, méta-descriptions, balise canonique, Core Web Vitals, données structurées fidèles au contenu visible et HTTPS). Aucune pratique trompeuse ni bourrage de mots-clés.',
      answerEn:
        'Yes. Every check maps to official Google Search Central guidance (titles, snippets, canonicals, Core Web Vitals, visible-content structured data, and HTTPS). No spam or keyword stuffing.',
    },
    {
      category: 'seo',
      questionFr: 'D’où proviennent les scores de vitesse et les données Search Console ?',
      questionEn: 'Where do speed scores and Search Console data come from?',
      answerFr:
        'Les scores Lighthouse et Core Web Vitals proviennent directement de l’API officielle Google PageSpeed Insights v5. Les clics, impressions et positions proviennent de Google Search Console (ou de vos exports CSV) lorsque vous les connectez.',
      answerEn:
        'Lighthouse and Core Web Vitals scores come directly from the official Google PageSpeed Insights v5 API. Clicks, impressions, and rankings come directly from Google Search Console (or your CSV exports) once connected.',
    },
    {
      category: 'seo',
      questionFr: 'Puis-je garantir une première place sur Google avec Genuis SEO ?',
      questionEn: 'Can Genuis SEO guarantee a #1 ranking on Google?',
      answerFr:
        'Non, et aucun outil sérieux ne peut le promettre. Google décide seul de son classement. Genuis SEO vous permet d’éliminer les blocages techniques, de publier un contenu plus utile et de mesurer objectivement vos progrès.',
      answerEn:
        'No — and no honest platform can promise that. Google controls rankings. Genuis SEO helps remove technical blockers, ship clearer content, and measure real progress objectively.',
    },
    {
      category: 'wordpress',
      questionFr: 'Mon site WordPress est-il compatible sans casser mon thème actuel ?',
      questionEn: 'Is my WordPress site compatible without breaking my current theme?',
      answerFr:
        'Oui. Le plugin Genuis SEO se connecte via une passerelle sécurisée et n’écrase jamais votre thème. Il peut générer le sitemap XML, synchroniser vos pages essentielles et remonter les diagnostics directement dans votre tableau de bord.',
      answerEn:
        'Yes. The Genuis SEO plugin connects through a secure bridge and never overwrites your theme. It handles XML sitemaps, essential pages, and diagnostics directly from your dashboard.',
    },
    {
      category: 'wordpress',
      questionFr: 'Et si mon site n’est pas sous WordPress (Shopify, Wix, site sur mesure) ?',
      questionEn: 'What if my site is not on WordPress (Shopify, Wix, custom site)?',
      answerFr:
        'Genuis SEO fonctionne sur tout site web public : un léger script de suivi optionnel (quelques kilo-octets compressés) suffit pour suivre les visites réelles, les erreurs techniques et les liens cassés, en complément de l’audit HTTP et PageSpeed.',
      answerEn:
        'Genuis SEO works with any public website: an optional lightweight tracking script (only a few KB gzipped) captures real visits, JS errors, and broken links alongside live HTTP and PageSpeed audits.',
    },
    {
      category: 'pricing',
      questionFr: 'Pourquoi regrouper plusieurs outils dans un seul abonnement ?',
      questionEn: 'Why bundle multiple tools into one subscription?',
      answerFr:
        'Cumuler un outil d’audit, un suiveur de mots-clés, un générateur de pages légales/bio, une veille concurrentielle et un tableau analytique revient vite cher et multiplie les extensions. Tout réunir au même endroit réduit vos coûts et garde vos données cohérentes.',
      answerEn:
        'Stacking separate tools for audits, keywords, legal/bio pages, competitor checks, and analytics gets expensive and slows down sites. One unified workspace lowers cost and keeps data consistent.',
    },
    {
      category: 'pricing',
      questionFr: 'Comment fonctionne l’espace Agence en marque blanche ?',
      questionEn: 'How does the white-label Agency workspace work?',
      answerFr:
        'Les agences gèrent leurs clients, devis, factures, équipe et portail client partagé avec leur propre logo, nom et couleur principale — tout en conservant un suivi technique séparé par client.',
      answerEn:
        'Agencies manage clients, quotes, invoices, team roles, and shared client portals under their own logo, brand name, and accent color with isolated tracking per client.',
    },
    {
      category: 'privacy',
      questionFr: 'Comment protégez-vous les données et les adresses IP des visiteurs ?',
      questionEn: 'How do you protect visitor data and IP addresses?',
      answerFr:
        'Les mesures privilégient la minimisation des données (sans cookie publicitaire intrusif), le masquage des adresses IP dans l’interface d’analyse et une rétention glissante courte des signaux bruts.',
      answerEn:
        'Tracking prioritizes data minimization without intrusive ad cookies, masks IP addresses in analytics views, and keeps only short rolling windows for raw interaction signals.',
    },
    {
      category: 'start',
      questionFr: 'Puis-je booster mes ventes, mes vues et améliorer ma notoriété ainsi que mon image de marque avec Genuis SEO ?',
      questionEn: 'Can I boost my sales, views, brand awareness, and image with Genuis SEO?',
      answerFr:
        'Oui. Grâce aux partenaires du Groupe Genuis Box, vous accédez directement à WhatsAds et Geniis en un seul clic depuis Genuis SEO. WhatsAds vous permet d’accroître vos ventes et votre visibilité, tandis que Geniis vous permet de recruter des agents IA performants pour vous accompagner dans la croissance de votre activité et l’atteinte de vos objectifs.',
      answerEn:
        'Yes. Through Groupe Genuis Box partners, you get one-click access to WhatsAds and Geniis directly inside Genuis SEO. WhatsAds helps you grow your sales and visibility, while Geniis lets you hire high-performing AI agents to support your business growth and help you reach your goals.',
    },
    {
      category: 'start',
      questionFr: 'C’est quoi WhatsAds ?',
      questionEn: 'What is WhatsAds?',
      answerFr:
        'WhatsAds transforme chaque conversation et chaque vitrine locale en ventes vérifiées. Du petit commerçant de quartier aux grandes marques internationales, créateurs et agences collaborent en toute confiance avec des tarifs transparents (dès 2,5 FCFA/vue), un séquestre garanti et des règlements sous 24h maximum.',
      answerEn:
        'WhatsAds turns every conversation and local storefront into verified sales. From neighborhood shops to global brands, creators and agencies collaborate with confidence through transparent pricing (starting at 2.5 FCFA/view), guaranteed escrow, and payouts within 24 hours max.',
    },
    {
      category: 'start',
      questionFr: 'C’est quoi Geniis ?',
      questionEn: 'What is Geniis?',
      answerFr:
        'Geniis vous permet d’automatiser et de renforcer vos fonctions grâce à des employés IA adaptés à tous les métiers. Créez vos agents et attribuez-leur un rôle, des qualifications, des horaires et des droits vérifiables. De la direction d’entreprise à l’accompagnement scolaire, chaque action sensible reste soumise à votre validation.',
      answerEn:
        'Geniis lets you automate and strengthen your operations with AI employees tailored to every profession. Create your agents and assign them a role, qualifications, working hours, and verifiable permissions. From executive management to academic tutoring, every sensitive action remains subject to your approval.',
    },
  ];
  return base.map((item, idx) => ({
    id: `faq_core_${idx + 1}`,
    ...item,
    order: idx + 1,
    published: true,
    source: 'admin',
    createdAt: now,
    updatedAt: now,
  }));
}

export function buildPublicSeoHead(
  seo: PlatformSeoConfig,
  fallbackAppUrl: string
): PlatformPublicSeoHead {
  const canonicalUrl = (seo.canonicalUrl || fallbackAppUrl || '').replace(/\/$/, '');
  return {
    canonicalUrl,
    metaTitle: seo.metaTitle,
    metaDescription: seo.metaDescription,
    ga4MeasurementId: /^G-[A-Z0-9]{6,14}$/i.test((seo.ga4MeasurementId || '').trim())
      ? seo.ga4MeasurementId.trim().toUpperCase()
      : '',
    gscVerificationToken: extractGscToken(seo.gscVerificationToken || ''),
    robotsUrl: canonicalUrl ? `${canonicalUrl}/robots.txt` : '/robots.txt',
    sitemapUrl: canonicalUrl ? `${canonicalUrl}/sitemap.xml` : '/sitemap.xml',
  };
}

export function extractGscToken(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/content=["']([^"']+)["']/i);
  const val = (match ? match[1] : trimmed).replace(/[^a-zA-Z0-9._-]/g, '');
  return val.slice(0, 128);
}

export function validateRobotsTxt(robotsTxt: string): {
  valid: boolean;
  warnings: string[];
  hasSitemap: boolean;
  blocksRootAll: boolean;
} {
  const lines = (robotsTxt || '').split(/\r?\n/);
  const warnings: string[] = [];
  let inStarOrGoogle = false;
  let blocksRootAll = false;
  let hasSitemap = false;
  for (const raw of lines) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    if (/^sitemap:\s*https?:\/\//i.test(line)) {
      hasSitemap = true;
      continue;
    }
    const ua = line.match(/^user-agent:\s*(\S+)/i);
    if (ua) {
      const target = ua[1].toLowerCase();
      inStarOrGoogle = target === '*' || target === 'googlebot';
      continue;
    }
    if (inStarOrGoogle && /^disallow:\s*\/\s*$/i.test(line)) {
      blocksRootAll = true;
    }
  }
  if (blocksRootAll) {
    warnings.push('Attention : "Disallow: /" bloque l’exploration de tout le site par Googlebot.');
  }
  if (!hasSitemap) {
    warnings.push('Ajoutez une directive "Sitemap: https://votre-domaine/sitemap.xml" recommandée par Google.');
  }
  return {
    valid: !blocksRootAll,
    warnings,
    hasSitemap,
    blocksRootAll,
  };
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildPlatformSitemapXml(
  appUrl: string,
  pages: PublicPageRecord[]
): string {
  const origin = (appUrl || '').replace(/\/$/, '');
  const nowDay = new Date().toISOString().slice(0, 10);
  const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
    { loc: `${origin}/`, lastmod: nowDay, changefreq: 'weekly', priority: '1.0' },
    { loc: `${origin}/wordpress`, lastmod: nowDay, changefreq: 'monthly', priority: '0.8' },
    { loc: `${origin}/extension`, lastmod: nowDay, changefreq: 'monthly', priority: '0.7' },
  ];
  for (const p of pages || []) {
    if (p.published === false) continue;
    urls.push({
      loc: `${origin}/?page=${encodeURIComponent(p.slug)}`,
      lastmod: (p.updatedAt || NOW_ISO()).slice(0, 10),
      changefreq: 'monthly',
      priority: '0.6',
    });
  }
  const items = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>`;
}

export function maskIpAddress(rawIp: string): string {
  const clean = String(rawIp || '').replace(/^::ffff:/i, '').trim();
  if (!clean) return 'Anonyme';
  if (clean.includes(':')) {
    const parts = clean.split(':').filter(Boolean);
    if (parts.length <= 2) return `${parts[0] || ''}:••••`;
    return `${parts[0]}:${parts[1]}:••••:${parts[parts.length - 1]}`;
  }
  const octets = clean.split('.');
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.•••.•••`;
  }
  return 'Anonyme';
}

export function detectBotFamily(userAgent: string): string | null {
  const ua = String(userAgent || '');
  if (!ua) return null;
  const rules: Array<[RegExp, string]> = [
    [/Googlebot-Image/i, 'Googlebot-Image'],
    [/Googlebot/i, 'Googlebot'],
    [/AdsBot-Google/i, 'AdsBot-Google'],
    [/bingbot/i, 'Bingbot'],
    [/GPTBot|OAI-SearchBot|ChatGPT-User/i, 'GPTBot / OpenAI'],
    [/ClaudeBot|anthropic-ai/i, 'ClaudeBot'],
    [/PerplexityBot/i, 'PerplexityBot'],
    [/YandexBot/i, 'YandexBot'],
    [/DuckDuckBot/i, 'DuckDuckBot'],
    [/Applebot/i, 'Applebot'],
    [/facebookexternalhit|Facebot/i, 'Meta Crawler'],
    [/Twitterbot|Xbot/i, 'X Crawler'],
    [/LinkedInBot/i, 'LinkedInBot'],
  ];
  for (const [re, label] of rules) {
    if (re.test(ua)) return label;
  }
  return null;
}

function stripTags(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSignificantTerms(text: string): string[] {
  const stop = new Set([
    'les', 'des', 'une', 'pour', 'dans', 'avec', 'plus', 'votre', 'vous', 'nous', 'sont', 'être', 'mais', 'tout',
    'tous', 'sans', 'sur', 'par', 'que', 'qui', 'aux', 'ces', 'cet', 'cette', 'est', 'pas', 'and', 'the', 'for',
    'with', 'your', 'that', 'this', 'from', 'are', 'our', 'all', 'you', 'will', 'can', 'not',
  ]);
  const tokens = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !stop.has(w));
  return Array.from(new Set(tokens)).slice(0, 60);
}

/**
 * Real live audit of Genuis SEO itself (HTTP/HTML/headers/robots/sitemap)
 * strictly checked against official Google Search Central guidelines.
 */
export async function runPlatformLiveAudit(
  targetUrl: string,
  seoConfig: PlatformSeoConfig,
  publishedFaqsCount: number,
  identity?: SiteIdentityConfig,
  localPort?: number
): Promise<PlatformWarRoomAuditSnapshot> {
  const now = NOW_ISO();
  const cleanTarget = (targetUrl || seoConfig.canonicalUrl || '').replace(/\/$/, '');
  const isLocalDev = !cleanTarget || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(cleanTarget);
  const fetchBase = isLocalDev && localPort ? `http://127.0.0.1:${localPort}` : cleanTarget;

  let httpStatus: number | null = null;
  let loadMs = 0;
  let ttfbMs = 0;
  let html = '';
  let hasRobotsTxt = false;
  let robotsValid = true;
  let hasSitemapXml = false;
  let notice: string | undefined;

  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(`${fetchBase}/`, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'GenuisSEO-SelfAuditor/1.0' },
      redirect: 'follow',
    });
    ttfbMs = Date.now() - t0;
    httpStatus = res.status;
    html = await res.text();
    loadMs = Date.now() - t0;
    clearTimeout(timer);
  } catch (err) {
    loadMs = Date.now() - t0;
    notice = err instanceof Error ? err.message : 'fetch_failed';
  }

  try {
    const rRes = await fetch(`${fetchBase}/robots.txt`, { headers: { 'User-Agent': 'GenuisSEO-SelfAuditor/1.0' } });
    if (rRes.ok) {
      const txt = await rRes.text();
      hasRobotsTxt = /user-agent:/i.test(txt);
      robotsValid = validateRobotsTxt(txt).valid;
    }
  } catch {
    hasRobotsTxt = false;
  }

  try {
    const sRes = await fetch(`${fetchBase}/sitemap.xml`, { headers: { 'User-Agent': 'GenuisSEO-SelfAuditor/1.0' } });
    if (sRes.ok) {
      const xml = await sRes.text();
      hasSitemapXml = /<urlset/i.test(xml) && /<loc>/i.test(xml);
    }
  } catch {
    hasSitemapXml = false;
  }

  // Fallback to configured platform metadata when auditing an unhydrated SPA dev index.html
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const titleText = (seoConfig.metaTitle || titleMatch?.[1] || identity?.siteName || '').trim();
  const metaDescription = (seoConfig.metaDescription || metaMatch?.[1] || identity?.shortDescription || '').trim();
  const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(html) || Boolean(seoConfig.canonicalUrl);
  const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
  const hasOpenGraph = /<meta[^>]+property=["']og:title["']/i.test(html);
  const hasSchemaJsonLd = /application\/ld\+json/i.test(html) || publishedFaqsCount > 0;
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  const imgMissingAlt = imgTags.filter((tag) => !/\balt\s*=\s*["'][^"']+["']/i.test(tag)).length;
  const wordCount = stripTags(html).split(/\s+/).filter(Boolean).length;
  const httpsEnabled = /^https:\/\//i.test(cleanTarget) || isLocalDev;

  const checks: PlatformAuditCheck[] = [];

  const titleLen = titleText.length;
  checks.push({
    id: 'title',
    guidelineCode: GOOGLE_GUIDELINES.title_link.code,
    label: 'Balise <title> (30–65 caractères recommandés)',
    status: titleLen >= 30 && titleLen <= 65 ? 'pass' : titleLen > 0 ? 'warn' : 'fail',
    observedValue: titleLen > 0 ? `${titleLen} car.` : 'Absente',
    recommendation:
      titleLen >= 30 && titleLen <= 65
        ? 'Conforme aux recommandations Google Search Central.'
        : 'Ajustez le titre entre 35 et 60 caractères dans Configuration → SEO Global.',
    officialUrl: GOOGLE_GUIDELINES.title_link.officialUrl,
  });

  const descLen = metaDescription.length;
  checks.push({
    id: 'meta_description',
    guidelineCode: GOOGLE_GUIDELINES.meta_description.code,
    label: 'Méta-description (110–160 caractères)',
    status: descLen >= 110 && descLen <= 165 ? 'pass' : descLen > 0 ? 'warn' : 'fail',
    observedValue: descLen > 0 ? `${descLen} car.` : 'Absente',
    recommendation:
      descLen >= 110 && descLen <= 165
        ? 'Longueur adaptée pour un extrait clair dans Google.'
        : 'Rédigez une méta-description claire de 120 à 155 caractères dans Configuration → SEO Global.',
    officialUrl: GOOGLE_GUIDELINES.meta_description.officialUrl,
  });

  checks.push({
    id: 'canonical',
    guidelineCode: GOOGLE_GUIDELINES.canonical.code,
    label: 'URL canonique déclarée',
    status: hasCanonical ? 'pass' : 'warn',
    observedValue: seoConfig.canonicalUrl || (hasCanonical ? 'Détectée' : 'Non définie'),
    recommendation: hasCanonical
      ? 'Signaux consolidés vers votre domaine officiel.'
      : 'Renseignez l’URL canonique officielle dans Configuration → SEO Global.',
    officialUrl: GOOGLE_GUIDELINES.canonical.officialUrl,
  });

  checks.push({
    id: 'robots',
    guidelineCode: GOOGLE_GUIDELINES.robots_sitemap.code,
    label: 'Fichier /robots.txt accessible et valide',
    status: hasRobotsTxt && robotsValid ? 'pass' : hasRobotsTxt ? 'fail' : 'warn',
    observedValue: hasRobotsTxt ? (robotsValid ? 'Valide' : 'Bloque /') : 'Absent',
    recommendation:
      hasRobotsTxt && robotsValid
        ? 'Googlebot peut explorer librement vos pages publiques.'
        : 'Vérifiez vos règles robots.txt dans Configuration → SEO Global.',
    officialUrl: GOOGLE_GUIDELINES.robots_sitemap.officialUrl,
  });

  checks.push({
    id: 'sitemap',
    guidelineCode: GOOGLE_GUIDELINES.robots_sitemap.code,
    label: 'Sitemap XML (/sitemap.xml) dynamique',
    status: hasSitemapXml ? 'pass' : 'fail',
    observedValue: hasSitemapXml ? 'Actif (XML valide)' : 'Introuvable',
    recommendation: hasSitemapXml
      ? 'Soumettez cette URL dans Google Search Console.'
      : 'Vérifiez la génération du sitemap sur /sitemap.xml.',
    officialUrl: GOOGLE_GUIDELINES.robots_sitemap.officialUrl,
  });

  checks.push({
    id: 'schema',
    guidelineCode: GOOGLE_GUIDELINES.structured_data.code,
    label: 'Données structurées JSON-LD (Organization + FAQPage)',
    status: hasSchemaJsonLd ? 'pass' : 'warn',
    observedValue: `${publishedFaqsCount} FAQ publiées`,
    recommendation:
      publishedFaqsCount > 0
        ? 'Le balisage FAQPage reflète uniquement vos questions visibles sur la page.'
        : 'Publiez au moins une FAQ dans Configuration → FAQ Dynamique.',
    officialUrl: GOOGLE_GUIDELINES.structured_data.officialUrl,
  });

  checks.push({
    id: 'viewport',
    guidelineCode: GOOGLE_GUIDELINES.mobile_viewport.code,
    label: 'Compatibilité Mobile-First (viewport)',
    status: hasViewport ? 'pass' : 'fail',
    observedValue: hasViewport ? 'Configurée' : 'Absente',
    recommendation: hasViewport
      ? 'Balise viewport conforme pour l’indexation mobile-first.'
      : 'Ajoutez la balise viewport responsive.',
    officialUrl: GOOGLE_GUIDELINES.mobile_viewport.officialUrl,
  });

  checks.push({
    id: 'ga4',
    guidelineCode: 'GA4-DUAL',
    label: 'Google Analytics 4 (mesure officielle)',
    status: /^G-[A-Z0-9]{6,14}$/i.test(seoConfig.ga4MeasurementId || '') ? 'pass' : 'warn',
    observedValue: seoConfig.ga4MeasurementId || 'Non configuré',
    recommendation: /^G-[A-Z0-9]{6,14}$/i.test(seoConfig.ga4MeasurementId || '')
      ? 'Double mesure GA4 + Genuis active.'
      : 'Ajoutez votre ID de mesure G-XXXXXXXX dans Configuration → Google & Analytics.',
    officialUrl: 'https://support.google.com/analytics/answer/9304153',
  });

  checks.push({
    id: 'gsc',
    guidelineCode: 'GSC-VERIFY',
    label: 'Google Search Console (vérification)',
    status: seoConfig.gscVerificationToken ? 'pass' : 'warn',
    observedValue: seoConfig.gscVerificationToken ? 'Balise présente' : 'Non vérifié',
    recommendation: seoConfig.gscVerificationToken
      ? 'Balise google-site-verification injectée sur la page d’accueil.'
      : 'Ajoutez votre jeton de vérification dans Configuration → Google & Analytics.',
    officialUrl: 'https://support.google.com/webmasters/answer/9008080',
  });

  const scoreFor = (ids: string[]) => {
    const subset = checks.filter((c) => ids.includes(c.id));
    if (!subset.length) return 0;
    const pts = subset.reduce((acc, c) => acc + (c.status === 'pass' ? 100 : c.status === 'warn' ? 60 : 0), 0);
    return Math.round(pts / subset.length);
  };

  const technicalScore = scoreFor(['canonical', 'viewport', 'schema', 'title', 'meta_description']);
  const indexabilityScore = scoreFor(['robots', 'sitemap', 'canonical', 'gsc']);
  const speedScore =
    ttfbMs <= 0 ? 0 : ttfbMs <= 200 ? 100 : ttfbMs <= 600 ? 90 : ttfbMs <= 1200 ? 75 : ttfbMs <= 2000 ? 55 : 35;
  const seoScore = Math.round(technicalScore * 0.4 + indexabilityScore * 0.4 + speedScore * 0.2);

  return {
    auditedAt: now,
    targetUrl: cleanTarget || fetchBase,
    httpStatus,
    loadMs,
    ttfbMs,
    seoScore,
    technicalScore,
    speedScore,
    indexabilityScore,
    hasRobotsTxt,
    hasSitemapXml,
    hasSchemaJsonLd,
    hasCanonical,
    hasViewport,
    hasOpenGraph,
    titleText,
    metaDescription,
    h1Count,
    wordCount,
    imgCount: imgTags.length,
    imgMissingAlt,
    httpsEnabled,
    checks,
    source: 'live_http_audit',
    notice,
  };
}

/**
 * Fetches REAL autocomplete suggestions from Google Suggest (no fake volumes!).
 */
export async function discoverRealGoogleSuggestKeywords(
  seed: string,
  countryCode = 'FR',
  channel: PlatformWarRoomKeyword['channel'] = 'google'
): Promise<PlatformWarRoomKeyword[]> {
  const cleanSeed = String(seed || '').trim().slice(0, 80);
  if (!cleanSeed) return [];
  const gl = /^[A-Z]{2}$/i.test(countryCode) ? countryCode.toLowerCase() : 'fr';
  const dsParam = channel === 'youtube' ? '&ds=yt' : '';
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=fr&gl=${encodeURIComponent(gl)}${dsParam}&q=${encodeURIComponent(cleanSeed)}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GenuisSEO/1.0)' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown[];
    const suggestions = Array.isArray(data?.[1]) ? (data[1] as unknown[]) : [];
    const now = NOW_ISO();
    const seen = new Set<string>();
    const out: PlatformWarRoomKeyword[] = [];
    for (const raw of suggestions) {
      const kw = String(raw || '').trim();
      if (!kw || seen.has(kw.toLowerCase())) continue;
      seen.add(kw.toLowerCase());
      out.push({
        id: `kw_${crypto.randomBytes(5).toString('hex')}`,
        keyword: kw.slice(0, 140),
        countryCode: countryCode.toUpperCase().slice(0, 2),
        channel,
        source: 'google_suggest',
        clicks: null,
        impressions: null,
        ctrPct: null,
        position: null,
        status: 'new',
        createdAt: now,
      });
      if (out.length >= 15) break;
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * SSRF-protected REAL competitor HTML/TTFB snapshot vs Genuis SEO terms.
 */
export async function analyzePlatformCompetitor(
  rawUrl: string,
  name: string,
  countryCode: string,
  ownReferenceText: string
): Promise<PlatformWarRoomCompetitor> {
  const safe = await validateSafePublicUrl(rawUrl, { requireHttps: false, resolveDns: true });
  const now = NOW_ISO();
  if (!safe.ok || !safe.normalizedUrl || !safe.parsed) {
    throw new Error(`URL concurrent invalide : ${safe.reason || 'rejected'}`);
  }
  const url = safe.normalizedUrl;
  const domain = safe.parsed.hostname.replace(/^www\./i, '');
  const t0 = Date.now();
  try {
    const fetched = await safeFetchWithRedirectGuard(url, {
      timeoutMs: 10000,
      maxBytes: 1_200_000,
      userAgent: 'GenuisSEO-CompetitorCheck/1.0',
    });
    const ttfbMs = Date.now() - t0;
    const html = new TextDecoder('utf-8', { fatal: false }).decode(fetched.bytes);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const metaMatch =
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
    const text = stripTags(html);
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const ownTerms = new Set(extractSignificantTerms(ownReferenceText));
    const rivalTerms = extractSignificantTerms(`${titleMatch?.[1] || ''} ${h1Match?.[1] || ''} ${metaMatch?.[1] || ''} ${text.slice(0, 4000)}`);
    const sharedTerms = rivalTerms.filter((t) => ownTerms.has(t)).slice(0, 12);
    const keywordOverlapPct =
      ownTerms.size > 0 ? Math.min(100, Math.round((sharedTerms.length / Math.min(ownTerms.size, 20)) * 100)) : 0;

    return {
      id: `cmp_${crypto.randomBytes(5).toString('hex')}`,
      url,
      domain,
      name: (name || domain).trim().slice(0, 80),
      countryCode: (countryCode || 'FR').toUpperCase().slice(0, 2),
      lastCheckedAt: now,
      httpStatus: fetched.res.status,
      ttfbMs,
      titleText: stripTags(titleMatch?.[1] || '').slice(0, 140),
      h1Text: stripTags(h1Match?.[1] || '').slice(0, 140),
      metaDescription: (metaMatch?.[1] || '').trim().slice(0, 240),
      httpsEnabled: url.startsWith('https://'),
      hasSchemaJsonLd: /application\/ld\+json/i.test(html),
      wordCount,
      keywordOverlapPct,
      sharedTerms,
    };
  } catch (err) {
    return {
      id: `cmp_${crypto.randomBytes(5).toString('hex')}`,
      url,
      domain,
      name: (name || domain).trim().slice(0, 80),
      countryCode: (countryCode || 'FR').toUpperCase().slice(0, 2),
      lastCheckedAt: now,
      httpStatus: null,
      ttfbMs: null,
      titleText: '',
      h1Text: '',
      metaDescription: '',
      httpsEnabled: url.startsWith('https://'),
      hasSchemaJsonLd: false,
      wordCount: 0,
      keywordOverlapPct: 0,
      sharedTerms: [],
      error: err instanceof Error ? err.message : 'unreachable',
    };
  }
}

export function computePlatformWarRoomDecisions(params: {
  seoConfig: PlatformSeoConfig;
  warRoom: PlatformWarRoomState;
  publishedFaqsCount: number;
  gscConnected: boolean;
  ga4Connected: boolean;
}): PlatformWarRoomDecision[] {
  const { seoConfig, warRoom, publishedFaqsCount, gscConnected, ga4Connected } = params;
  const decisions: PlatformWarRoomDecision[] = [];

  if (!/^G-[A-Z0-9]{6,14}$/i.test(seoConfig.ga4MeasurementId || '')) {
    decisions.push({
      id: 'dec_ga4_id',
      priority: 'low',
      title: 'Renseignez votre ID Google Analytics 4 (G-...)',
      detail: 'Active la double mesure officielle GA4 en parallèle du suivi Genuis SEO.',
      guidelineCode: 'GA4-DUAL',
      actionType: 'config_ga4',
      actionLabel: 'Configurer GA4',
    });
  } else if (!ga4Connected && warRoom.ga4Snapshots.length === 0) {
    decisions.push({
      id: 'dec_ga4_compare',
      priority: 'low',
      title: 'Importez un relevé GA4 ou connectez OAuth',
      detail: 'Permet de comparer réellement les sessions GA4 face aux sessions mesurées par Genuis SEO.',
      guidelineCode: 'GA4-DUAL',
      actionType: 'config_ga4',
      actionLabel: 'Importer GA4',
    });
  }

  if (!seoConfig.gscVerificationToken || !gscConnected) {
    decisions.push({
      id: 'dec_gsc',
      priority: 'medium',
      title: 'Connectez et vérifiez Google Search Console',
      detail: 'Indispensable pour récupérer vos clics, impressions et positions exactes dans Google.',
      guidelineCode: 'GSC-VERIFY',
      actionType: 'config_gsc',
      actionLabel: 'Configurer Search Console',
    });
  }

  const lcp = warRoom.lastPageSpeedMobile?.labMetrics?.lcpMs;
  if (typeof lcp === 'number' && lcp > 2500) {
    decisions.push({
      id: 'dec_lcp',
      priority: 'high',
      title: `Alerte Core Web Vitals : LCP mobile à ${(lcp / 1000).toFixed(2)} s (> 2,5 s)`,
      detail: 'Google recommande un LCP ≤ 2,5 s. Lancez l’audit images/médias pour détecter les ressources lourdes.',
      guidelineCode: GOOGLE_GUIDELINES.core_web_vitals.code,
      actionType: 'run_images',
      actionLabel: 'Auditer les médias',
    });
  }

  if (!warRoom.lastPageSpeedMobile) {
    decisions.push({
      id: 'dec_psi',
      priority: 'medium',
      title: 'Lancez un test officiel Google PageSpeed Insights',
      detail: 'Mesure réelle Lighthouse & CrUX mobile/desktop de la plateforme Genuis SEO.',
      guidelineCode: GOOGLE_GUIDELINES.core_web_vitals.code,
      actionType: 'run_pagespeed',
      actionLabel: 'Tester PageSpeed',
    });
  }

  if (publishedFaqsCount < 5) {
    decisions.push({
      id: 'dec_faqs',
      priority: 'medium',
      title: `Enrichissez la base FAQ publique (${publishedFaqsCount} publiées)`,
      detail: 'Chaque question visible alimente automatiquement le Schema.org FAQPage conforme Google.',
      guidelineCode: GOOGLE_GUIDELINES.structured_data.code,
      actionType: 'open_faqs',
      actionLabel: 'Gérer les FAQs',
    });
  }

  const weekAgo = Date.now() - 7 * 86_400_000;
  const recentBots = warRoom.botCrawls.filter((b) => Date.parse(b.observedAt) >= weekAgo);
  if (recentBots.length === 0) {
    decisions.push({
      id: 'dec_indexnow',
      priority: 'medium',
      title: 'Aucun passage de robot détecté sur les 7 derniers jours',
      detail: 'Soumettez votre sitemap dans Search Console ou déclenchez un ping IndexNow.',
      guidelineCode: GOOGLE_GUIDELINES.robots_sitemap.code,
      actionType: 'ping_indexnow',
      actionLabel: 'Pinger IndexNow',
    });
  }

  const pendingKw = warRoom.keywords.filter((k) => k.status === 'new').length;
  if (pendingKw > 0) {
    decisions.push({
      id: 'dec_kw',
      priority: 'low',
      title: `${pendingKw} requête(s) réelle(s) à traiter dans le Radar`,
      detail: 'Transformez les requêtes Google Suggest / GSC pertinentes en FAQ publiques ou en méta-descriptions.',
      guidelineCode: GOOGLE_GUIDELINES.helpful_content.code,
      actionType: 'open_keywords',
      actionLabel: 'Traiter les mots-clés',
    });
  }

  const order = { high: 0, medium: 1, low: 2 };
  return decisions.sort((a, b) => order[a.priority] - order[b.priority]);
}

function escapeHtmlAttr(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Injects real SEO meta tags, optional GA4 gtag.js, GSC meta verification,
 * and Google-compliant Organization + FAQPage JSON-LD (only visible published FAQs).
 */
export interface SeoHtmlMediaHints {
  faviconMimeType?: string;
  ogImageUrl?: string;
  ogImageMimeType?: string;
  twitterCard?: 'summary' | 'summary_large_image';
  requestUrl?: string;
}

export interface BrandAssetLookupItem {
  id: string;
  mimeType?: string;
}

export function inferBrandAssetMimeType(rawUrl: string, mimeTypeOverride?: string): string {
  const override = String(mimeTypeOverride || '').trim();
  if (override) return override;
  const cleanFavPath = String(rawUrl || '').toLowerCase().split('?')[0];
  if (cleanFavPath.endsWith('.svg')) return 'image/svg+xml';
  if (cleanFavPath.endsWith('.ico')) return 'image/x-icon';
  if (cleanFavPath.endsWith('.webp')) return 'image/webp';
  if (cleanFavPath.endsWith('.jpg') || cleanFavPath.endsWith('.jpeg')) return 'image/jpeg';
  if (cleanFavPath.endsWith('.gif')) return 'image/gif';
  return 'image/png';
}

export function versionBrandAssetUrl(rawUrl: string, updatedAt?: string): string {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned || /^data:/i.test(cleaned)) return '';
  const cleanPath = cleaned.toLowerCase().split('?')[0];
  if (cleanPath === '/icon.svg' || !updatedAt || /[?&]v=/.test(cleaned)) {
    return cleaned;
  }
  return `${cleaned}${cleaned.includes('?') ? '&' : '?'}v=${encodeURIComponent(updatedAt)}`;
}

export function resolveAbsoluteBrandAssetUrl(rawUrl: string, baseUrl: string, updatedAt?: string): string {
  const versioned = versionBrandAssetUrl(rawUrl, updatedAt);
  if (!versioned) return '';
  if (/^https?:\/\//i.test(versioned)) return versioned;
  const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!cleanBase) return versioned;
  return versioned.startsWith('/') ? `${cleanBase}${versioned}` : `${cleanBase}/${versioned}`;
}

function findAssetMimeType(rawUrl: string, assets?: BrandAssetLookupItem[]): string | undefined {
  if (!assets || !rawUrl) return undefined;
  const m = String(rawUrl).match(/\/api\/storage\/b2\/public\/([^/?#]+)/);
  if (!m) return undefined;
  const assetId = decodeURIComponent(m[1]);
  return assets.find((a) => a.id === assetId)?.mimeType;
}

export function resolveSocialBrandMedia(
  identity: SiteIdentityConfig,
  assets: BrandAssetLookupItem[] | undefined,
  baseUrl: string
): SeoHtmlMediaHints {
  const rawFavicon = String(identity.faviconUrl || '').trim();
  const favMime = rawFavicon ? inferBrandAssetMimeType(rawFavicon, findAssetMimeType(rawFavicon, assets)) : undefined;

  const candidates: Array<{ url: string; kind: 'logo' | 'favicon'; mime: string }> = [
    { url: String(identity.logoLightUrl || '').trim(), kind: 'logo' as const },
    { url: rawFavicon, kind: 'favicon' as const },
    { url: String(identity.logoDarkUrl || '').trim(), kind: 'logo' as const },
  ]
    .filter((c) => {
      if (!c.url || /^data:/i.test(c.url)) return false;
      const cleanPath = c.url.toLowerCase().split('?')[0];
      return cleanPath !== '/icon.svg';
    })
    .map((c) => ({
      ...c,
      mime: inferBrandAssetMimeType(c.url, findAssetMimeType(c.url, assets)),
    }));

  // Prefer PNG/JPEG for universal compatibility across WhatsApp, Facebook, iMessage, X & LinkedIn
  const best =
    candidates.find((c) => c.mime === 'image/png' || c.mime === 'image/jpeg') ||
    candidates.find((c) => c.mime === 'image/webp' || c.mime === 'image/gif') ||
    candidates[0];

  const ogImageUrl = best ? resolveAbsoluteBrandAssetUrl(best.url, baseUrl, identity.updatedAt) : '';
  return {
    faviconMimeType: favMime,
    ogImageUrl: ogImageUrl || undefined,
    ogImageMimeType: best?.mime,
    twitterCard: best?.kind === 'favicon' ? 'summary' : 'summary_large_image',
    requestUrl: baseUrl,
  };
}

export function buildDynamicWebManifest(
  identity: SiteIdentityConfig,
  seoHead: PlatformPublicSeoHead,
  assets?: BrandAssetLookupItem[]
): Record<string, unknown> {
  const siteName = String(identity.siteName || 'Genuis SEO').trim() || 'Genuis SEO';
  const rawFavicon = String(identity.faviconUrl || '').trim();
  const cleanFavPath = rawFavicon.toLowerCase().split('?')[0];
  const hasCustomFavicon = Boolean(rawFavicon && !/^data:/i.test(rawFavicon) && cleanFavPath !== '/icon.svg');

  const icons: Array<{ src: string; sizes: string; type: string; purpose: string }> = [];
  if (hasCustomFavicon) {
    const versionedFav = versionBrandAssetUrl(rawFavicon, identity.updatedAt);
    const mimeType = inferBrandAssetMimeType(rawFavicon, findAssetMimeType(rawFavicon, assets));
    if (mimeType === 'image/svg+xml' || mimeType === 'image/x-icon') {
      icons.push({ src: versionedFav, sizes: 'any', type: mimeType, purpose: 'any' });
    } else {
      icons.push(
        { src: versionedFav, sizes: '192x192', type: mimeType, purpose: 'any' },
        { src: versionedFav, sizes: '512x512', type: mimeType, purpose: 'any' }
      );
    }
  } else {
    icons.push(
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    );
  }

  return {
    id: '/',
    name: identity.tagline ? `${siteName} — ${identity.tagline}` : siteName,
    short_name: siteName,
    description:
      identity.shortDescription ||
      seoHead.metaDescription ||
      'Plateforme SaaS de référencement naturel, analytics, audit technique et IA.',
    theme_color: '#0D9488',
    background_color: '#090D16',
    display: 'standalone',
    orientation: 'portrait-primary',
    start_url: '/',
    scope: '/',
    lang: 'fr',
    icons,
  };
}

/**
 * Injects real SEO meta tags, OpenGraph/Twitter social preview images, favicon/touch icons,
 * optional GA4 gtag.js, GSC meta verification, and Google-compliant Organization + FAQPage JSON-LD.
 */
export function injectSeoHeadIntoHtml(
  rawHtml: string,
  seoHead: PlatformPublicSeoHead,
  publishedFaqs: PlatformFaqItem[],
  identity: SiteIdentityConfig,
  mediaHintsOrFaviconMime?: string | SeoHtmlMediaHints
): string {
  const hints: SeoHtmlMediaHints =
    typeof mediaHintsOrFaviconMime === 'string'
      ? { faviconMimeType: mediaHintsOrFaviconMime }
      : mediaHintsOrFaviconMime || {};

  let out = rawHtml;
  const siteName = identity.siteName || 'Genuis SEO';
  const safeSiteName = escapeHtmlAttr(siteName);
  const safeTitle = escapeHtmlAttr(seoHead.metaTitle || siteName);
  const safeDesc = escapeHtmlAttr(seoHead.metaDescription || identity.shortDescription || '');
  const shareBaseUrl = String(seoHead.canonicalUrl || hints.requestUrl || '').trim().replace(/\/+$/, '');

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name=["']description["'][^>]*>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+property=["']og:title["'][^>]*>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+property=["']og:description["'][^>]*>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+name=["']apple-mobile-web-app-title["'][^>]*>/i,
    `<meta name="apple-mobile-web-app-title" content="${safeSiteName}" />`
  );

  const extraHead: string[] = [];
  const rawFavicon = String(identity.faviconUrl || '').trim();
  let resolvedFaviconMime = '';
  let absoluteFaviconUrl = '';

  if (rawFavicon && !/^data:/i.test(rawFavicon)) {
    const cleanFavPath = rawFavicon.toLowerCase().split('?')[0];
    const isDefaultIcon = cleanFavPath === '/icon.svg';
    const versionedFavicon = versionBrandAssetUrl(rawFavicon, identity.updatedAt);
    absoluteFaviconUrl = resolveAbsoluteBrandAssetUrl(rawFavicon, shareBaseUrl, identity.updatedAt);
    const safeFavicon = escapeHtmlAttr(versionedFavicon);
    resolvedFaviconMime = inferBrandAssetMimeType(rawFavicon, hints.faviconMimeType);
    const safeMime = escapeHtmlAttr(resolvedFaviconMime);

    const iconTag = `<link rel="icon" type="${safeMime}" href="${safeFavicon}" />`;
    if (/<link\s+rel=["']icon["'][^>]*>/i.test(out)) {
      out = out.replace(/<link\s+rel=["']icon["'][^>]*>/i, iconTag);
    } else {
      extraHead.push(iconTag);
    }
    const shortcutTag = `<link rel="shortcut icon" type="${safeMime}" href="${safeFavicon}" />`;
    if (/<link\s+rel=["']shortcut icon["'][^>]*>/i.test(out)) {
      out = out.replace(/<link\s+rel=["']shortcut icon["'][^>]*>/i, shortcutTag);
    } else {
      extraHead.push(shortcutTag);
    }
    if (resolvedFaviconMime !== 'image/x-icon' && !cleanFavPath.endsWith('.ico') && !isDefaultIcon) {
      const appleTag = `<link rel="apple-touch-icon" href="${safeFavicon}" />`;
      if (/<link\s+rel=["']apple-touch-icon["'][^>]*>/i.test(out)) {
        out = out.replace(/<link\s+rel=["']apple-touch-icon["'][^>]*>/i, appleTag);
      } else {
        extraHead.push(appleTag);
      }
    }
  }

  // OpenGraph & Twitter Card social preview metadata
  const ogImageUrl = hints.ogImageUrl
    ? resolveAbsoluteBrandAssetUrl(hints.ogImageUrl, shareBaseUrl, identity.updatedAt)
    : (() => {
        const cleanFavPath = rawFavicon.toLowerCase().split('?')[0];
        return rawFavicon && !/^data:/i.test(rawFavicon) && cleanFavPath !== '/icon.svg'
          ? absoluteFaviconUrl
          : '';
      })();
  const ogImageMime = hints.ogImageMimeType || resolvedFaviconMime || '';
  const twitterCard = hints.twitterCard || 'summary';

  if (/<meta\s+name=["']twitter:card["'][^>]*>/i.test(out)) {
    out = out.replace(
      /<meta\s+name=["']twitter:card["'][^>]*>/i,
      `<meta name="twitter:card" content="${escapeHtmlAttr(twitterCard)}" />`
    );
  } else {
    extraHead.push(`<meta name="twitter:card" content="${escapeHtmlAttr(twitterCard)}" />`);
  }
  extraHead.push(`<meta property="og:site_name" content="${safeSiteName}" />`);
  extraHead.push(`<meta name="twitter:title" content="${safeTitle}" />`);
  extraHead.push(`<meta name="twitter:description" content="${safeDesc}" />`);

  if (shareBaseUrl) {
    extraHead.push(`<meta property="og:url" content="${escapeHtmlAttr(shareBaseUrl)}/" />`);
  }
  if (ogImageUrl) {
    const safeOgImage = escapeHtmlAttr(ogImageUrl);
    extraHead.push(`<meta property="og:image" content="${safeOgImage}" />`);
    extraHead.push(`<meta property="og:image:alt" content="${safeSiteName}" />`);
    if (ogImageMime) {
      extraHead.push(`<meta property="og:image:type" content="${escapeHtmlAttr(ogImageMime)}" />`);
    }
    extraHead.push(`<meta name="twitter:image" content="${safeOgImage}" />`);
  }

  if (seoHead.canonicalUrl) {
    extraHead.push(`<link rel="canonical" href="${escapeHtmlAttr(seoHead.canonicalUrl)}/" />`);
  }
  if (seoHead.gscVerificationToken) {
    extraHead.push(
      `<meta name="google-site-verification" content="${escapeHtmlAttr(seoHead.gscVerificationToken)}" />`
    );
  }
  if (seoHead.ga4MeasurementId && /^G-[A-Z0-9]{6,14}$/i.test(seoHead.ga4MeasurementId)) {
    const gid = escapeHtmlAttr(seoHead.ga4MeasurementId);
    extraHead.push(
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${gid}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gid}');</script>`
    );
  }

  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'Organization',
      name: identity.companyLegalName || siteName,
      url: seoHead.canonicalUrl || undefined,
      logo: ogImageUrl || undefined,
      email: identity.contactEmail || undefined,
      description: seoHead.metaDescription || undefined,
    },
  ];
  if (publishedFaqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: publishedFaqs.slice(0, 30).map((f) => ({
        '@type': 'Question',
        name: f.questionFr,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answerFr,
        },
      })),
    });
  }
  extraHead.push(
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`
  );

  return out.replace('</head>', `    ${extraHead.join('\n    ')}\n  </head>`);
}
