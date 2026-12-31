import type {
  AuditEntityKind,
  AuditReport,
  InsightRadarAxis,
  KeywordProminenceItem,
  QuickChecklistItem,
  SiteLanguageProfile,
  SiteVisualPreview,
  YouTubeAuditResult,
} from '../shared/types.js';
import { validateSafePublicUrl } from './security.js';
import { safeFetchWithRedirectGuard } from './crawlerService.js';

const SCREENSHOT_CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const SCREENSHOT_CACHE_MAX_ENTRIES = 40;
const screenshotCache = new Map<
  string,
  { expiresAt: number; desktop?: string; mobile?: string; source: 'pagespeed_live' | 'unavailable' }
>();

function setScreenshotCache(
  key: string,
  entry: { desktop?: string; mobile?: string; source: 'pagespeed_live' | 'unavailable' }
) {
  const now = Date.now();
  if (screenshotCache.size >= SCREENSHOT_CACHE_MAX_ENTRIES) {
    for (const [k, v] of screenshotCache.entries()) {
      if (v.expiresAt <= now) screenshotCache.delete(k);
    }
    while (screenshotCache.size >= SCREENSHOT_CACHE_MAX_ENTRIES) {
      const oldest = screenshotCache.keys().next().value;
      if (oldest === undefined) break;
      screenshotCache.delete(oldest);
    }
  }
  screenshotCache.set(key, { expiresAt: now + SCREENSHOT_CACHE_TTL_MS, ...entry });
}

const LANG_LABELS: Record<string, string> = {
  fr: 'Français',
  en: 'English',
  es: 'Español',
  pt: 'Português',
  de: 'Deutsch',
  it: 'Italiano',
  ar: 'العربية',
  nl: 'Nederlands',
  ru: 'Русский',
  zh: '中文',
  ja: '日本語',
  ko: '한국어',
  he: 'עברית',
  fa: 'فارسی',
  ur: 'اردو',
  sw: 'Kiswahili',
  yo: 'Yorùbá',
  ha: 'Hausa',
};

const STOPWORDS: Record<string, string[]> = {
  fr: ['le', 'la', 'les', 'des', 'une', 'est', 'dans', 'pour', 'que', 'qui', 'avec', 'sur', 'vous', 'nous', 'pas', 'plus', 'sont'],
  en: ['the', 'and', 'for', 'that', 'with', 'you', 'this', 'from', 'are', 'have', 'your', 'not', 'but', 'all', 'can', 'will'],
  es: ['el', 'la', 'los', 'las', 'una', 'del', 'con', 'para', 'por', 'que', 'como', 'mas', 'pero', 'sus', 'todo', 'esta'],
  pt: ['os', 'as', 'uma', 'com', 'para', 'por', 'que', 'nao', 'mais', 'como', 'dos', 'das', 'seu', 'sua', 'esta', 'sao'],
  de: ['der', 'die', 'das', 'und', 'ist', 'ein', 'eine', 'mit', 'auf', 'für', 'von', 'den', 'dem', 'nicht', 'auch', 'als'],
  it: ['il', 'la', 'gli', 'una', 'per', 'con', 'che', 'non', 'del', 'della', 'sono', 'come', 'piu', 'anche', 'dei', 'nel'],
};

const TLD_LANG_MAP: Record<string, string> = {
  fr: 'fr',
  bj: 'fr',
  sn: 'fr',
  ci: 'fr',
  tg: 'fr',
  cm: 'fr',
  be: 'fr',
  es: 'es',
  mx: 'es',
  ar: 'es',
  co: 'es',
  pt: 'pt',
  br: 'pt',
  de: 'de',
  at: 'de',
  it: 'it',
  nl: 'nl',
  ru: 'ru',
  jp: 'ja',
  cn: 'zh',
  kr: 'ko',
  sa: 'ar',
  eg: 'ar',
  ma: 'fr',
  uk: 'en',
};

const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur']);
const CJK_LANGS = new Set(['zh', 'ja', 'ko']);

function resolveAbsoluteUrl(candidate: string | undefined, baseUrl: string): string | undefined {
  if (!candidate) return undefined;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:')) return undefined;
  try {
    const abs = new URL(trimmed, baseUrl);
    if (abs.protocol === 'https:' || abs.protocol === 'http:') return abs.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

function extractMetaContent(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<meta[^>]+(?:name|property)=["']${escaped}["'][^>]+content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${escaped}["']`, 'i');
  return (html.match(re1)?.[1] || html.match(re2)?.[1] || '').replace(/\s+/g, ' ').trim();
}

function extractLinkHref(html: string, relPattern: RegExp): string {
  const matches = html.matchAll(/<link\b([^>]+)>/gi);
  for (const m of matches) {
    const attrs = m[1] || '';
    const rel = attrs.match(/\brel=["']([^"']+)["']/i)?.[1] || '';
    if (relPattern.test(rel)) {
      const href = attrs.match(/\bhref=["']([^"']+)["']/i)?.[1] || '';
      if (href) return href.trim();
    }
  }
  return '';
}

function stripText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isYouTubeUrl(rawUrl: string): boolean {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    return host === 'youtube.com' || host === 'youtu.be' || host === 'studio.youtube.com';
  } catch {
    return false;
  }
}

export function parseYouTubeTarget(rawUrl: string): { kind: 'video' | 'channel'; videoId?: string; channelHandle?: string; normalizedUrl: string } | null {
  try {
    const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    const u = new URL(normalized);
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const vid = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return { kind: 'video', videoId: vid, normalizedUrl: `https://www.youtube.com/watch?v=${vid}` };
      }
    }
    if (host === 'youtube.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return { kind: 'video', videoId: v, normalizedUrl: `https://www.youtube.com/watch?v=${v}` };
      }
      const shorts = u.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,20})/);
      if (shorts) {
        return { kind: 'video', videoId: shorts[1], normalizedUrl: `https://www.youtube.com/watch?v=${shorts[1]}` };
      }
      const handleMatch = u.pathname.match(/^\/(@[a-zA-Z0-9._-]+)/);
      if (handleMatch) {
        return { kind: 'channel', channelHandle: handleMatch[1], normalizedUrl: `https://www.youtube.com/${handleMatch[1]}` };
      }
      if (/^\/(channel|c|user)\//.test(u.pathname)) {
        return { kind: 'channel', channelHandle: u.pathname.replace(/^\/+/, ''), normalizedUrl: `https://www.youtube.com${u.pathname}` };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function detectEntityKind(url: string, html: string): AuditEntityKind {
  const yt = parseYouTubeTarget(url);
  if (yt) return yt.kind === 'video' ? 'youtube_video' : 'youtube_channel';
  const lowerHtml = html.toLowerCase();
  if (/["']@type["']\s*:\s*["']product["']/i.test(html) || extractMetaContent(html, 'og:type').toLowerCase() === 'product') {
    return 'ecommerce_product';
  }
  if (/["']@type["']\s*:\s*["'](?:localbusiness|restaurant|store|medicalbusiness|legalservice|beautysalon)["']/i.test(html)) {
    return 'local_business';
  }
  if (/rel=["']manifest["']/i.test(html) || lowerHtml.includes('apple-mobile-web-app-capable')) {
    return 'webapp_pwa';
  }
  return 'website';
}

export function detectSiteLanguage(url: string, html: string, contentLangHeader?: string): SiteLanguageProfile {
  const htmlLangRaw = (html.match(/<html[^>]+lang=["']([^"']+)["']/i)?.[1] || '').trim().toLowerCase();
  const ogLocale = extractMetaContent(html, 'og:locale').toLowerCase();
  const headerLang = (contentLangHeader || '').split(',')[0].trim().toLowerCase();

  const hreflangs: Array<{ lang: string; url: string }> = [];
  for (const m of html.matchAll(/<link\b([^>]+)>/gi)) {
    const attrs = m[1] || '';
    if (!/\brel=["']alternate["']/i.test(attrs)) continue;
    const hlang = attrs.match(/\bhreflang=["']([^"']+)["']/i)?.[1];
    const href = attrs.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (hlang && href) {
      hreflangs.push({ lang: hlang.toLowerCase(), url: resolveAbsoluteUrl(href, url) || href });
    }
  }

  const plain = stripText(html).slice(0, 6000);
  // Script-based detection for Arabic / Hebrew / CJK
  let textGuess = '';
  if (/[\u3040-\u30ff]/.test(plain)) textGuess = 'ja';
  else if (/[\uac00-\ud7af]/.test(plain)) textGuess = 'ko';
  else if (/[\u4e00-\u9fff]{6,}/.test(plain)) textGuess = 'zh';
  else if (/[\u0600-\u06ff]{10,}/.test(plain)) textGuess = 'ar';
  else if (/[\u0590-\u05ff]{8,}/.test(plain)) textGuess = 'he';
  else if (/[\u0400-\u04ff]{10,}/.test(plain)) textGuess = 'ru';
  else {
    const tokens = plain.toLowerCase().split(/[^a-zà-ÿ]+/i).filter((w) => w.length >= 2);
    let bestLang = '';
    let bestScore = 0;
    for (const [lang, list] of Object.entries(STOPWORDS)) {
      const set = new Set(list);
      let hits = 0;
      for (const tok of tokens.slice(0, 350)) if (set.has(tok)) hits++;
      if (hits > bestScore) {
        bestScore = hits;
        bestLang = lang;
      }
    }
    if (bestScore >= 4) textGuess = bestLang;
  }

  let tldLang = '';
  try {
    const parts = new URL(url).hostname.toLowerCase().split('.');
    const tld = parts[parts.length - 1];
    tldLang = TLD_LANG_MAP[tld] || '';
  } catch {
    // ignore
  }

  const norm = (v: string) => v.split(/[-_]/)[0].replace(/[^a-z]/g, '');
  let detected = 'fr';
  let source: SiteLanguageProfile['source'] = 'text_heuristic';
  let confidence: SiteLanguageProfile['confidence'] = 'low';

  if (htmlLangRaw && norm(htmlLangRaw).length === 2) {
    detected = norm(htmlLangRaw);
    source = 'html_lang';
    confidence = 'high';
  } else if (headerLang && norm(headerLang).length === 2) {
    detected = norm(headerLang);
    source = 'http_header';
    confidence = 'high';
  } else if (ogLocale && norm(ogLocale).length === 2) {
    detected = norm(ogLocale);
    source = 'og_locale';
    confidence = 'medium';
  } else if (textGuess) {
    detected = textGuess;
    source = 'text_heuristic';
    confidence = 'medium';
  } else if (hreflangs.length > 0 && hreflangs[0].lang !== 'x-default') {
    detected = norm(hreflangs[0].lang) || 'en';
    source = 'hreflang';
    confidence = 'medium';
  } else if (tldLang) {
    detected = tldLang;
    source = 'tld';
    confidence = 'low';
  }

  let mismatchWarning: string | undefined;
  if (htmlLangRaw && textGuess && norm(htmlLangRaw) !== textGuess) {
    mismatchWarning = `Balise <html lang="${htmlLangRaw}"> différente de la langue majoritaire détectée (${LANG_LABELS[textGuess] || textGuess.toUpperCase()}).`;
  } else if (!htmlLangRaw) {
    mismatchWarning = `Attribut <html lang="..."> absent — ajoutez lang="${detected}" pour aider les moteurs et lecteurs d’écran.`;
  }

  return {
    detectedLang: detected,
    languageLabel: LANG_LABELS[detected] || detected.toUpperCase(),
    confidence,
    source,
    direction: RTL_LANGS.has(detected) ? 'rtl' : 'ltr',
    isCjk: CJK_LANGS.has(detected),
    htmlLangAttr: htmlLangRaw || undefined,
    ogLocale: ogLocale || undefined,
    contentLangHeader: headerLang || undefined,
    hreflangs: hreflangs.slice(0, 12),
    mismatchWarning,
  };
}

export function extractVisualPreview(url: string, html: string, entityKind: AuditEntityKind): SiteVisualPreview {
  const ogImage = resolveAbsoluteUrl(extractMetaContent(html, 'og:image') || extractMetaContent(html, 'og:image:secure_url'), url);
  const twitterImage = resolveAbsoluteUrl(extractMetaContent(html, 'twitter:image'), url);
  const appleIcon = resolveAbsoluteUrl(extractLinkHref(html, /apple-touch-icon/i), url);
  const rawIcon = resolveAbsoluteUrl(extractLinkHref(html, /\bicon\b/i), url);
  let fallbackFavicon: string | undefined;
  try {
    fallbackFavicon = `${new URL(url).origin}/favicon.ico`;
  } catch {
    fallbackFavicon = undefined;
  }

  // Extract inline or JSON-LD logo if present
  const jsonLdLogo = html.match(/["']logo["']\s*:\s*["'](https?:\/\/[^"']+)["']/i)?.[1];
  const logoUrl = resolveAbsoluteUrl(jsonLdLogo, url) || appleIcon || rawIcon || fallbackFavicon;

  const title =
    extractMetaContent(html, 'og:title') ||
    (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim() ||
    url;
  const description =
    extractMetaContent(html, 'og:description') ||
    extractMetaContent(html, 'description') ||
    '';
  const siteName = extractMetaContent(html, 'og:site_name') || (() => {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
  })();
  const themeColor = extractMetaContent(html, 'theme-color') || undefined;

  return {
    capturedUrl: url,
    finalUrl: url,
    entityKind,
    title: title.slice(0, 160),
    description: description.slice(0, 260),
    siteName: siteName.slice(0, 80),
    logoUrl,
    faviconUrl: rawIcon || fallbackFavicon,
    ogImageUrl: ogImage || twitterImage,
    twitterImageUrl: twitterImage,
    themeColor,
    screenshotSource: ogImage || twitterImage ? 'og_preview' : 'minimal_card',
    capturedAt: new Date().toISOString(),
  };
}

export async function fetchPageSpeedScreenshots(rawUrl: string): Promise<{ desktop?: string; mobile?: string; source: 'pagespeed_live' | 'unavailable' }> {
  const safe = await validateSafePublicUrl(rawUrl, { requireHttps: false, resolveDns: true });
  if (!safe.ok || !safe.normalizedUrl) return { source: 'unavailable' };
  const cacheKey = safe.normalizedUrl;
  const cached = screenshotCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { desktop: cached.desktop, mobile: cached.mobile, source: cached.source };
  }

  const keyParam = process.env.GOOGLE_PAGESPEED_API_KEY
    ? `&key=${encodeURIComponent(process.env.GOOGLE_PAGESPEED_API_KEY.trim())}`
    : '';

  const runStrategy = async (strategy: 'desktop' | 'mobile'): Promise<string | undefined> => {
    try {
      const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(safe.normalizedUrl!)}&strategy=${strategy}&category=performance${keyParam}`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(12_000) });
      if (!res.ok) return undefined;
      const json = (await res.json()) as {
        lighthouseResult?: { audits?: { 'final-screenshot'?: { details?: { data?: string } } } };
      };
      const dataUrl = json.lighthouseResult?.audits?.['final-screenshot']?.details?.data;
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        return dataUrl;
      }
      return undefined;
    } catch {
      return undefined;
    }
  };

  const [mobile, desktop] = await Promise.all([runStrategy('mobile'), runStrategy('desktop')]);
  const source: 'pagespeed_live' | 'unavailable' = mobile || desktop ? 'pagespeed_live' : 'unavailable';
  setScreenshotCache(cacheKey, { mobile, desktop, source });
  return { mobile, desktop, source };
}

export function buildQuickChecklistAndProminence(
  url: string,
  html: string,
  summary: AuditReport['summary'],
  langProfile: SiteLanguageProfile
): { checklist: QuickChecklistItem[]; prominence: KeywordProminenceItem[] } {
  const plain = stripText(html);
  const wordCount = langProfile.isCjk
    ? Math.round(plain.replace(/\s+/g, '').length / 2)
    : plain.split(/\s+/).filter(Boolean).length;

  const h1Text = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const h2Count = (html.match(/<h2\b/gi) || []).length;
  const titleLen = (summary.title || '').length;
  const metaLen = (summary.metaDescription || '').length;

  const checklist: QuickChecklistItem[] = [
    {
      id: 'chk_title',
      group: 'metadata',
      label: 'Balise <title> calibrée (30–65 caractères)',
      status: titleLen >= 30 && titleLen <= 65 ? 'pass' : titleLen > 0 ? 'warn' : 'fail',
      detail: titleLen > 0 ? `${titleLen} caractères détectés.` : 'Aucune balise <title> trouvée.',
      actionHint: 'Placez votre expression principale au début, suivie de votre marque.',
      codeSnippet: `<title>${(summary.title || 'Votre mot-clé principal').slice(0, 52)} | Marque</title>`,
    },
    {
      id: 'chk_meta_desc',
      group: 'metadata',
      label: 'Meta description persuasive (110–160 car.)',
      status: metaLen >= 110 && metaLen <= 165 ? 'pass' : metaLen > 0 ? 'warn' : 'fail',
      detail: metaLen > 0 ? `${metaLen} caractères détectés.` : 'Balise absente.',
      actionHint: 'Ajoutez un bénéfice concret et un appel à l’action clair.',
      codeSnippet: `<meta name="description" content="Découvrez nos services détaillés, nos tarifs et un accompagnement rapide." />`,
    },
    {
      id: 'chk_h1',
      group: 'structure',
      label: 'Titre principal H1 unique',
      status: summary.h1Count === 1 ? 'pass' : 'fail',
      detail: `${summary.h1Count} balise(s) H1 observée(s).`,
      actionHint: 'Utilisez exactement une balise H1 décrivant l’intention principale de la page.',
    },
    {
      id: 'chk_h2',
      group: 'structure',
      label: 'Découpage H2 structuré',
      status: h2Count >= 2 ? 'pass' : h2Count === 1 ? 'warn' : 'fail',
      detail: `${h2Count} sous-titre(s) H2 détecté(s).`,
      actionHint: 'Structurez vos sections clés avec au moins 2 sous-titres H2 explicites.',
    },
    {
      id: 'chk_words',
      group: 'keywords',
      label: langProfile.isCjk ? 'Volume de contenu CJK adapté' : 'Profondeur éditoriale (>= 350 mots)',
      status: wordCount >= 350 ? 'pass' : wordCount >= 180 ? 'warn' : 'fail',
      detail: `${wordCount} unité(s) estimée(s) (${langProfile.languageLabel}).`,
      actionHint: 'Enrichissez la page avec des réponses pratiques, exemples et une FAQ visible.',
    },
    {
      id: 'chk_img_alt',
      group: 'media',
      label: 'Attributs Alt des images',
      status: summary.imgCount === 0 || summary.imgMissingAlt === 0 ? 'pass' : summary.imgMissingAlt <= 2 ? 'warn' : 'fail',
      detail: `${summary.imgMissingAlt} image(s) sans alt sur ${summary.imgCount}.`,
      actionHint: 'Décrivez chaque image utile en une phrase courte et naturelle.',
    },
    {
      id: 'chk_https',
      group: 'technical',
      label: 'Protocole HTTPS sécurisé',
      status: summary.httpsEnabled ? 'pass' : 'fail',
      detail: summary.httpsEnabled ? 'Connexion chiffrée active.' : 'Site servi en HTTP non chiffré.',
      actionHint: 'Activez un certificat TLS/HTTPS et redirigez tout le trafic HTTP en 301.',
    },
    {
      id: 'chk_canonical',
      group: 'technical',
      label: 'URL canonique déclarée',
      status: summary.hasCanonical ? 'pass' : 'warn',
      detail: summary.hasCanonical ? 'Balise canonical détectée.' : 'Balise canonical manquante.',
      actionHint: 'Déclarez une canonical auto-référencée pour éviter les doublons d’URL.',
      codeSnippet: `<link rel="canonical" href="${url}" />`,
    },
    {
      id: 'chk_lang',
      group: 'multilingual',
      label: `Attribut langue (<html lang="${langProfile.detectedLang}">)`,
      status: langProfile.htmlLangAttr && !langProfile.mismatchWarning ? 'pass' : 'warn',
      detail: langProfile.mismatchWarning || `Langue détectée : ${langProfile.languageLabel} (${langProfile.direction.toUpperCase()}).`,
      actionHint: 'Assurez-vous que <html lang="..."> correspond exactement à la langue réelle du texte.',
      codeSnippet: `<html lang="${langProfile.detectedLang}" dir="${langProfile.direction}">`,
    },
    {
      id: 'chk_og',
      group: 'metadata',
      label: 'Aperçu réseaux sociaux (OpenGraph)',
      status: summary.hasOpenGraph ? 'pass' : 'warn',
      detail: summary.hasOpenGraph ? 'Balises OpenGraph présentes.' : 'Balises OpenGraph incomplètes.',
      actionHint: 'Ajoutez og:title, og:description et og:image pour soigner vos partages WhatsApp/LinkedIn.',
    },
  ];

  // Keyword prominence extraction from real visible text (no invented metrics)
  const stop = new Set([...(STOPWORDS[langProfile.detectedLang] || []), ...STOPWORDS.en, ...STOPWORDS.fr]);
  const tokens = plain
    .toLowerCase()
    .split(/[^a-zà-ÿ0-9]+/i)
    .filter((w) => w.length >= 4 && !stop.has(w) && !/^\d+$/.test(w));
  const freq = new Map<string, number>();
  for (const t of tokens) freq.set(t, (freq.get(t) || 0) + 1);
  const totalWords = Math.max(1, tokens.length);
  const intro = plain.slice(0, 600).toLowerCase();
  const titleLower = (summary.title || '').toLowerCase();
  const h1Lower = h1Text.toLowerCase();

  const prominence: KeywordProminenceItem[] = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([term, count]) => ({
      term,
      count,
      densityPct: Number(((count / totalWords) * 100).toFixed(2)),
      inTitle: titleLower.includes(term),
      inH1: h1Lower.includes(term),
      inIntro: intro.includes(term),
    }));

  return { checklist, prominence };
}

export function buildInsightRadar(report: Pick<AuditReport, 'pillars' | 'dynamicAudit' | 'summary' | 'seoScore'>): InsightRadarAxis[] {
  const byId = new Map((report.pillars || []).map((p) => [p.id, p.score]));
  const dyn = report.dynamicAudit;
  const technical = Math.round(((byId.get('indexability') ?? report.seoScore) + (byId.get('architecture') ?? report.seoScore)) / 2);
  const content = byId.get('onpage') ?? report.seoScore;
  const speed = dyn
    ? Math.max(15, Math.min(100, Math.round(100 - Math.max(0, dyn.estimatedLcpSec - 1.5) * 16 - Math.max(0, dyn.estimatedCls - 0.05) * 120)))
    : report.seoScore;
  const ux = byId.get('media_wcag') ?? report.seoScore;
  const security = byId.get('security') ?? (report.summary.httpsEnabled ? 78 : 35);
  const aiGeo = Math.round(
    ((report.summary.hasSchemaJsonLd ? 90 : 40) +
      (report.summary.hasRobotsTxt ? 85 : 45) +
      ((report.summary.wordCount || 0) >= 350 ? 85 : 50)) / 3
  );

  const mk = (id: InsightRadarAxis['id'], label: string, score: number, weightPct: number): InsightRadarAxis => ({
    id,
    label,
    score: Math.max(10, Math.min(100, score)),
    weightPct,
    status: score >= 75 ? 'good' : score >= 50 ? 'warn' : 'critical',
  });

  return [
    mk('technical', 'Technique', technical, 20),
    mk('content', 'Contenu & Entités', content, 20),
    mk('speed', 'Vitesse / CWV', speed, 15),
    mk('ux_a11y', 'UX & Accessibilité', ux, 15),
    mk('security', 'Sécurité & Confiance', security, 15),
    mk('ai_geo', 'Visibilité IA / GEO', aiGeo, 15),
  ];
}

export async function runYouTubeAudit(rawUrl: string): Promise<YouTubeAuditResult> {
  const target = parseYouTubeTarget(rawUrl);
  if (!target) {
    throw new Error('URL YouTube invalide. Collez un lien youtube.com ou youtu.be.');
  }

  let title = target.channelHandle || target.videoId || 'YouTube';
  let authorName = '';
  let authorUrl = target.normalizedUrl;
  let thumbnailUrl = target.videoId ? `https://i.ytimg.com/vi/${target.videoId}/hqdefault.jpg` : undefined;
  let description = '';
  let publishedAt: string | undefined;
  let duration: string | undefined;
  let viewCount: number | undefined;
  let likeCount: number | undefined;
  let commentCount: number | undefined;
  let subscriberCount: number | undefined;
  let viewsPerHour: number | undefined;
  let tags: string[] = [];
  let apiEnriched = false;
  let notice: string | undefined;

  // 1. Public official oEmbed metadata (zero key required, zero fabricated metrics)
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(target.normalizedUrl)}&format=json`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(7_000) });
    if (res.ok) {
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        author_url?: string;
        thumbnail_url?: string;
      };
      if (data.title) title = data.title;
      if (data.author_name) authorName = data.author_name;
      if (data.author_url) authorUrl = data.author_url;
      if (data.thumbnail_url) thumbnailUrl = data.thumbnail_url;
    }
  } catch {
    // non-fatal
  }

  // 2. Optional YouTube Data API v3 enrichment when server key is configured
  const ytKey = (process.env.YOUTUBE_API_KEY || '').trim();
  if (ytKey && target.kind === 'video' && target.videoId) {
    try {
      const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(target.videoId)}&key=${encodeURIComponent(ytKey)}`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(7_000) });
      if (res.ok) {
        const json = (await res.json()) as {
          items?: Array<{
            snippet?: { title?: string; description?: string; tags?: string[]; publishedAt?: string; channelTitle?: string; thumbnails?: Record<string, { url?: string }> };
            statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
            contentDetails?: { duration?: string };
          }>;
        };
        const item = json.items?.[0];
        if (item) {
          apiEnriched = true;
          title = item.snippet?.title || title;
          description = item.snippet?.description || '';
          tags = Array.isArray(item.snippet?.tags) ? item.snippet!.tags! : [];
          publishedAt = item.snippet?.publishedAt;
          authorName = item.snippet?.channelTitle || authorName;
          duration = item.contentDetails?.duration;
          viewCount = item.statistics?.viewCount ? Number(item.statistics.viewCount) : undefined;
          likeCount = item.statistics?.likeCount ? Number(item.statistics.likeCount) : undefined;
          commentCount = item.statistics?.commentCount ? Number(item.statistics.commentCount) : undefined;
          thumbnailUrl = item.snippet?.thumbnails?.maxres?.url || item.snippet?.thumbnails?.high?.url || thumbnailUrl;
          if (publishedAt && typeof viewCount === 'number') {
            const hours = Math.max(1, (Date.now() - Date.parse(publishedAt)) / 3_600_000);
            viewsPerHour = Math.round(viewCount / hours);
          }
        }
      }
    } catch {
      // non-fatal
    }
  } else if (!ytKey) {
    notice = 'Données publiques oEmbed chargées. Ajoutez YOUTUBE_API_KEY côté serveur pour les vues, likes, tags complets et vélocité (vues/heure) réels.';
  }

  // Fallback safe HTML read for public description/tags when API key absent
  if (!apiEnriched) {
    try {
      const { bytes } = await safeFetchWithRedirectGuard(target.normalizedUrl, { timeoutMs: 6_000, maxBytes: 450_000 });
      const html = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      description = description || extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
      const kw = extractMetaContent(html, 'keywords');
      if (kw && tags.length === 0) {
        tags = kw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20);
      }
    } catch {
      // non-fatal
    }
  }

  // Detect chapters (00:00 Intro)
  const chapters: Array<{ time: string; label: string }> = [];
  for (const line of description.split(/\r?\n/)) {
    const m = line.match(/^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s+[-–—]?\s*(.+)$/);
    if (m) chapters.push({ time: m[1], label: m[2].trim().slice(0, 90) });
  }

  const checks: QuickChecklistItem[] = [
    {
      id: 'yt_title',
      group: 'metadata',
      label: 'Titre accrocheur & lisible (40–70 caractères)',
      status: title.length >= 35 && title.length <= 70 ? 'pass' : title.length > 0 ? 'warn' : 'fail',
      detail: `${title.length} caractères.`,
      actionHint: 'Placez l’accroche principale et le mot-clé dans les 50 premiers caractères (visible sur mobile).',
    },
    {
      id: 'yt_thumb',
      group: 'media',
      label: 'Miniature HD détectée',
      status: thumbnailUrl ? 'pass' : 'fail',
      detail: thumbnailUrl ? 'Aperçu miniature récupéré.' : 'Aucune miniature disponible.',
      actionHint: 'Utilisez un contraste élevé, 3 à 4 mots lisibles et un visage ou sujet central net.',
    },
    {
      id: 'yt_desc',
      group: 'keywords',
      label: 'Description détaillée (>= 150 caractères)',
      status: description.length >= 150 ? 'pass' : description.length > 0 ? 'warn' : 'fail',
      detail: `${description.length} caractères.`,
      actionHint: 'Rédigez les 2 premières lignes comme un résumé riche en mots-clés avec lien d’action.',
    },
    {
      id: 'yt_chapters',
      group: 'structure',
      label: 'Chapitres vidéo (timestamps 00:00)',
      status: chapters.length >= 3 ? 'pass' : 'warn',
      detail: chapters.length > 0 ? `${chapters.length} chapitre(s) détecté(s).` : 'Aucun chapitre détecté.',
      actionHint: 'Ajoutez au moins 3 chapitres dès 00:00 pour apparaître dans les moments clés Google.',
    },
    {
      id: 'yt_tags',
      group: 'keywords',
      label: 'Tags / mots-clés vidéo',
      status: tags.length >= 5 ? 'pass' : tags.length > 0 ? 'warn' : 'fail',
      detail: tags.length > 0 ? `${tags.length} tag(s) observé(s).` : 'Aucun tag public récupéré.',
      actionHint: 'Ajoutez 6 à 12 tags ciblant la requête exacte et ses variantes naturelles.',
    },
  ];

  const score = Math.round(
    (checks.reduce((acc, c) => acc + (c.status === 'pass' ? 100 : c.status === 'warn' ? 60 : 25), 0)) / checks.length
  );

  return {
    kind: target.kind,
    url: target.normalizedUrl,
    videoId: target.videoId,
    channelHandle: target.channelHandle,
    title,
    authorName,
    authorUrl,
    thumbnailUrl,
    description: description.slice(0, 800),
    publishedAt,
    duration,
    viewCount,
    likeCount,
    commentCount,
    subscriberCount,
    viewsPerHour,
    tags,
    chapters: chapters.slice(0, 15),
    score,
    checks,
    apiEnriched,
    notice,
    capturedAt: new Date().toISOString(),
  };
}
