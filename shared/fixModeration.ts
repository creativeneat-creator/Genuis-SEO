import type { AuditIssue, DynamicPricingMatrixConfig, FixCategory, FixItemRecord, Lang } from './types';
import { DEFAULT_PRICING_MATRIX } from './pricing';

export type FixFeasibilityMode = 'auto_console' | 'cms_manual';
export type ModerationCheckStatus = 'pass' | 'warn' | 'fail';
export type GoogleModerationStatus = 'compliant' | 'needs_work' | 'blocked';
export type VaultChannelId = 'wp_admin' | 'cms_admin' | 'cloudflare_dns' | 'hosting_sftp';

export interface LiveModerationCheck {
  id: string;
  status: ModerationCheckStatus;
  label: string;
  detail: string;
}

export interface LiveModerationResult {
  score: number;
  beforeScore: number;
  deltaScore: number;
  googleStatus: GoogleModerationStatus;
  canApply: boolean;
  extractedTitle?: string;
  extractedDescription?: string;
  titleChars: number;
  titlePixelsDesktop: number;
  descChars: number;
  descPixelsDesktop: number;
  checks: LiveModerationCheck[];
}

export interface FixRoutingInfo {
  feasibilityMode: FixFeasibilityMode;
  consolePushSupported: boolean;
  badgeLabelFr: string;
  badgeLabelEn: string;
  detailFr: string;
  detailEn: string;
  cmsStepsFr: string[];
  cmsStepsEn: string[];
  requiredVaultChannels: VaultChannelId[];
}

export interface PerIssuePricing {
  aiCredits: number;
  aiVisualCredits: number;
  expertUsd: number;
}

/**
 * Estimates Google SERP pixel width accurately for Arial/Google Sans headline/snippet chars.
 */
export function estimateSerpPixelWidth(text: string, fontSizePx = 20): number {
  const clean = (text || '').trim();
  if (!clean) return 0;
  const scale = fontSizePx / 20;
  let width = 0;
  for (const ch of clean) {
    if (/[ilI|.,:;!'` ]/.test(ch)) width += 5.2;
    else if (/[mwMW@]/.test(ch)) width += 14.5;
    else if (/[A-ZÉÈÊÀÙÇ]/.test(ch)) width += 11.4;
    else if (/[0-9]/.test(ch)) width += 9.8;
    else width += 9.1;
  }
  return Math.round(width * scale);
}

export function extractTagValues(raw: string): { title?: string; description?: string } {
  const text = (raw || '').trim();
  if (!text) return {};
  const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaMatch =
    text.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i) ||
    text.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i);
  return {
    title: titleMatch?.[1]?.replace(/\s+/g, ' ').trim(),
    description: metaMatch?.[1]?.replace(/\s+/g, ' ').trim(),
  };
}

export function classifyFixCategoryFromIssue(issue: Pick<AuditIssue, 'title' | 'category' | 'pillar'>): FixCategory {
  const blob = `${issue.title} ${issue.category} ${issue.pillar || ''}`.toLowerCase();
  if (/title|titre|meta\s?desc|snippet|extrait/.test(blob)) return 'title_meta';
  if (/canonical|canonique|dupli|noindex|index/.test(blob)) return 'canonical_index';
  if (/robot|sitemap|404|301|redirect|crawl|url/.test(blob)) return 'crawl_redirects';
  if (/schema|json-ld|opengraph|structur/.test(blob)) return 'structured_data';
  if (/image|\balt\b|webp|avif|media|dimension|lazy/.test(blob)) return 'images_media';
  if (/lcp|inp|cls|speed|vitesse|perf|cwv|script|js|render|ttfb/.test(blob)) return 'core_web_vitals';
  if (/https|hsts|csp|header|en-tête|sécu|secu|ssl/.test(blob)) return 'security_headers';
  return 'content_links';
}

export function classifyFixRouting(params: {
  category: FixCategory;
  title?: string;
  fieldLabel?: string;
  hasLiveConnector?: boolean;
}): FixRoutingInfo {
  const blob = `${params.title || ''} ${params.fieldLabel || ''}`.toLowerCase();
  const hasWpOrEdge = Boolean(params.hasLiveConnector);

  if (params.category === 'title_meta' || params.category === 'structured_data' || (params.category === 'canonical_index' && !/server|htaccess|nginx/.test(blob))) {
    return {
      feasibilityMode: 'auto_console',
      consolePushSupported: true,
      badgeLabelFr: hasWpOrEdge ? 'Console + Sync site directe' : 'Depuis notre console (ou copie 1 clic)',
      badgeLabelEn: hasWpOrEdge ? 'Console + Direct site sync' : 'From our console (or 1-click copy)',
      detailFr: hasWpOrEdge
        ? 'Votre connecteur live est actif : ce correctif peut être appliqué avec historique de retour arrière puis poussé.'
        : 'Vous pouvez appliquer et générer le bloc prêt à coller directement depuis cette console (avec retour arrière instantané).',
      detailEn: hasWpOrEdge
        ? 'Your live connector is active: apply with rollback snapshot and sync directly.'
        : 'Apply with rollback snapshot or copy the verified snippet straight into your head template.',
      cmsStepsFr: [
        'Vérifiez le rendu Google Desktop & Mobile dans le simulateur ci-dessus.',
        'Cliquez sur Appliquer pour enregistrer le snapshot, puis synchronisez WordPress ou collez le bloc dans votre modèle d’en-tête.',
        'Lancez « Revérifier en direct » pour confirmer la présence réelle sur la page.',
      ],
      cmsStepsEn: [
        'Preview the Google Desktop & Mobile snippet above.',
        'Click Apply to save a rollback snapshot, then sync WordPress or paste into your <head> template.',
        'Run "Verify Live URL" to confirm production detection.',
      ],
      requiredVaultChannels: hasWpOrEdge ? ['wp_admin'] : ['wp_admin', 'cms_admin'],
    };
  }

  if (params.category === 'security_headers' || (params.category === 'crawl_redirects' && /301|redirect|htaccess|nginx|server/.test(blob))) {
    return {
      feasibilityMode: 'cms_manual',
      consolePushSupported: false,
      badgeLabelFr: 'Action sur le site / serveur requise',
      badgeLabelEn: 'Site / server action required',
      detailFr: 'Les redirections serveur, en-têtes HTTPS/HSTS et règles réseau s’appliquent côté hébergeur, Cloudflare ou .htaccess.',
      detailEn: 'Server redirects and HTTPS/HSTS headers must be applied at hosting, Cloudflare, or .htaccess level.',
      cmsStepsFr: [
        'Copiez les directives exactes préparées dans le panneau Après.',
        'Appliquez-les dans Cloudflare Rules, Nginx, Apache (.htaccess) ou votre extension de redirection.',
        'Cliquez sur « J’ai modifié sur mon site → Revérifier » pour valider les en-têtes HTTP en direct.',
      ],
      cmsStepsEn: [
        'Copy the exact directives from the After panel.',
        'Apply them in Cloudflare Rules, Nginx, Apache (.htaccess), or your redirect plugin.',
        'Click "I updated my site → Verify Live" to test live HTTP headers.',
      ],
      requiredVaultChannels: ['cloudflare_dns', 'hosting_sftp'],
    };
  }

  if (params.category === 'images_media' || params.category === 'core_web_vitals') {
    return {
      feasibilityMode: 'cms_manual',
      consolePushSupported: hasWpOrEdge && /viewport|alt/.test(blob),
      badgeLabelFr: hasWpOrEdge && /viewport|alt/.test(blob) ? 'Console + Médiathèque' : 'Intervention sur le site recommandée',
      badgeLabelEn: hasWpOrEdge && /viewport|alt/.test(blob) ? 'Console + Media library' : 'On-site edit recommended',
      detailFr: 'Les attributs d’images, dimensions WebP/AVIF et scripts bloquants dépendent de votre thème ou médiathèque CMS.',
      detailEn: 'Image attributes, WebP/AVIF assets, and render-blocking scripts depend on your CMS theme or media library.',
      cmsStepsFr: [
        'Remplacez l’attribut ALT ou ajoutez width/height directement dans votre éditeur d’article ou médiathèque.',
        'Pour les scripts bloquants / LCP, reportez l’exécution (defer) ou préchargez l’image héroïque.',
        'Revenez ici et cliquez sur « Revérifier en direct ».',
      ],
      cmsStepsEn: [
        'Update ALT text or explicit width/height in your CMS media library or template.',
        'For LCP/blocking scripts, defer non-critical JS or preload the hero asset.',
        'Return here and run "Verify Live URL".',
      ],
      requiredVaultChannels: ['wp_admin', 'cms_admin'],
    };
  }

  return {
    feasibilityMode: 'cms_manual',
    consolePushSupported: false,
    badgeLabelFr: 'Modification éditoriale sur votre site',
    badgeLabelEn: 'Editorial update on your site',
    detailFr: 'Le remplacement de liens internes ou la refonte éditoriale s’effectue directement dans votre CMS ou via nos experts.',
    detailEn: 'Replacing internal links or rewriting body copy happens inside your CMS or through our SEO team.',
    cmsStepsFr: [
      'Ouvrez la page cible dans votre éditeur (WordPress, Shopify, Webflow, etc.).',
      'Appliquez la proposition corrigée en vérifiant les ancres et liens cassés.',
      'Testez ensuite l’URL en direct depuis cette fenêtre.',
    ],
    cmsStepsEn: [
      'Open the target URL inside your CMS editor.',
      'Apply the clean copy or corrected links.',
      'Run a live URL verification right after publishing.',
    ],
    requiredVaultChannels: ['wp_admin', 'cms_admin'],
  };
}

export function computePerIssuePricing(params: {
  category: FixCategory;
  severity: 'critical' | 'warning' | 'info';
  title?: string;
  matrix?: DynamicPricingMatrixConfig | null;
  isAgency?: boolean;
  feasibilityMode?: FixFeasibilityMode;
}): PerIssuePricing {
  const { category, severity, matrix, isAgency, feasibilityMode } = params;
  const activeMatrix = matrix && matrix.fixCategories?.length ? matrix : DEFAULT_PRICING_MATRIX;
  const rule = activeMatrix.fixCategories.find((c) => c.category === category);

  const sevAiBonus =
    severity === 'critical'
      ? activeMatrix.severityBonusAi.critical
      : severity === 'warning'
        ? activeMatrix.severityBonusAi.warning
        : activeMatrix.severityBonusAi.info;
  const sevUsdBonus =
    severity === 'critical'
      ? activeMatrix.severityBonusExpertUsd.critical
      : severity === 'warning'
        ? activeMatrix.severityBonusExpertUsd.warning
        : activeMatrix.severityBonusExpertUsd.info;

  const baseAi = rule ? rule.aiCreditsBase : 10;
  const extraVisual = rule ? rule.aiVisualExtraCredits : 10;
  const baseUsd = rule ? rule.expertUsdBase : 22;
  const serverSurcharge = feasibilityMode === 'cms_manual' ? activeMatrix.serverActionSurchargeUsd || 0 : 0;

  let discountPct = 0;
  if (activeMatrix.globalPromoPercent > 0) discountPct += activeMatrix.globalPromoPercent;
  if (isAgency && activeMatrix.agencyWholesaleDiscountPercent > 0) {
    discountPct += activeMatrix.agencyWholesaleDiscountPercent;
  }
  discountPct = Math.min(75, discountPct);
  const multiplier = 1 - discountPct / 100;

  return {
    aiCredits: Math.max(0, Math.round((baseAi + sevAiBonus) * multiplier)),
    aiVisualCredits: Math.max(0, Math.round((baseAi + sevAiBonus + extraVisual) * multiplier)),
    expertUsd: Math.max(0, Number(((baseUsd + sevUsdBonus + serverSurcharge) * multiplier).toFixed(2))),
  };
}

function detectKeywordStuffing(text: string): { stuffed: boolean; repeatedWord?: string; count?: number } {
  const words = (text || '')
    .toLowerCase()
    .replace(/[^a-zàâäéèêëïîôöùûüç0-9\s-]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  const counts = new Map<string, number>();
  for (const w of words) {
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  for (const [word, count] of counts.entries()) {
    if (count >= 4 || (words.length >= 6 && count / words.length >= 0.45 && count >= 3)) {
      return { stuffed: true, repeatedWord: word, count };
    }
  }
  return { stuffed: false };
}

export function evaluateFixLiveModeration(params: {
  category: FixCategory;
  fieldLabel?: string;
  beforeValue: string;
  afterValue: string;
  keywords?: string[];
  siteDomain?: string;
  lang?: Lang;
}): LiveModerationResult {
  const fr = params.lang !== 'en';
  const after = (params.afterValue || '').trim();
  const before = (params.beforeValue || '').trim();
  const extracted = extractTagValues(after);
  const rawTitle =
    extracted.title ??
    (params.category === 'title_meta' && /title|titre/i.test(`${params.fieldLabel || ''} ${after}`)
      ? after.replace(/<[^>]+>/g, '').trim()
      : '');
  const rawDesc =
    extracted.description ??
    (params.category === 'title_meta' && /desc/i.test(`${params.fieldLabel || ''}`) && !rawTitle
      ? after.replace(/<[^>]+>/g, '').trim()
      : '');

  const titlePixels = estimateSerpPixelWidth(rawTitle, 20);
  const descPixels = estimateSerpPixelWidth(rawDesc, 14);
  const checks: LiveModerationCheck[] = [];
  let score = 74;
  let hasBlocker = false;

  // Baseline beforeScore estimate
  let beforeScore = 44;
  if (!before || /absent|manquant|aucun|non détecté|non conforme|missing/i.test(before)) {
    beforeScore = 24;
  } else if (before.length < 25) {
    beforeScore = 38;
  } else if (before.length > 175) {
    beforeScore = 48;
  }

  // Universal empty check
  if (!after || after.length < 3) {
    hasBlocker = true;
    score = 15;
    checks.push({
      id: 'empty',
      status: 'fail',
      label: fr ? 'Contenu requis' : 'Content required',
      detail: fr ? 'La proposition Après ne peut pas être vide.' : 'After value cannot be empty.',
    });
  } else {
    checks.push({
      id: 'present',
      status: 'pass',
      label: fr ? 'Syntaxe non vide' : 'Non-empty fix',
      detail: fr ? 'Correctif prêt pour validation Google.' : 'Ready for Google validation.',
    });
  }

  // Dangerous noindex guard
  if (/<meta[^>]+noindex/i.test(after) || /^noindex\b/i.test(after)) {
    hasBlocker = true;
    score = Math.min(score, 20);
    checks.push({
      id: 'noindex_guard',
      status: 'fail',
      label: fr ? 'Garde-fou désindexation' : 'Deindexing guard',
      detail: fr
        ? 'Directive noindex détectée : bloquée par modération pour éviter toute perte de trafic.'
        : 'noindex detected: blocked by moderation to prevent accidental deindexing.',
    });
  }

  // Title & Meta SERP checks
  if (params.category === 'title_meta') {
    if (rawTitle) {
      if (rawTitle.length < 25) {
        score -= 14;
        checks.push({
          id: 'title_short',
          status: 'warn',
          label: fr ? 'Titre trop court' : 'Title too short',
          detail: fr
            ? `${rawTitle.length} car. — visez 45 à 60 caractères (~580 px).`
            : `${rawTitle.length} chars — aim for 45–60 chars (~580 px).`,
        });
      } else if (titlePixels > 580 || rawTitle.length > 65) {
        score -= 12;
        checks.push({
          id: 'title_truncate',
          status: 'warn',
          label: fr ? 'Risque de troncature SERP Google' : 'Google SERP truncation risk',
          detail: fr
            ? `${rawTitle.length} car. (~${titlePixels} px) — dépasse les 580 px Desktop.`
            : `${rawTitle.length} chars (~${titlePixels} px) — exceeds 580 px desktop cap.`,
        });
      } else {
        score += 14;
        checks.push({
          id: 'title_ok',
          status: 'pass',
          label: fr ? 'Calibrage Title Google optimal' : 'Optimal Google Title width',
          detail: `${rawTitle.length} car. · ~${titlePixels}/580 px`,
        });
      }
    }

    if (rawDesc) {
      if (rawDesc.length < 70) {
        score -= 10;
        checks.push({
          id: 'desc_short',
          status: 'warn',
          label: fr ? 'Méta-description trop brève' : 'Meta description too brief',
          detail: fr
            ? `${rawDesc.length} car. — Google risque de réécrire l’extrait (visez 120–155 car.).`
            : `${rawDesc.length} chars — Google may rewrite it (aim for 120–155 chars).`,
        });
      } else if (rawDesc.length > 160 || descPixels > 960) {
        score -= 10;
        checks.push({
          id: 'desc_long',
          status: 'warn',
          label: fr ? 'Coupure mobile possible' : 'Mobile snippet truncation risk',
          detail: fr
            ? `${rawDesc.length} car. (~${descPixels} px) — gardez l’essentiel sous 155 car.`
            : `${rawDesc.length} chars (~${descPixels} px) — keep key message under 155 chars.`,
        });
      } else {
        score += 12;
        checks.push({
          id: 'desc_ok',
          status: 'pass',
          label: fr ? 'Longueur méta-description idéale' : 'Ideal meta description length',
          detail: `${rawDesc.length} car. · ~${descPixels}/920 px`,
        });
      }
    }

    const stuffing = detectKeywordStuffing(`${rawTitle} ${rawDesc} ${after}`);
    if (stuffing.stuffed) {
      hasBlocker = true;
      score -= 28;
      checks.push({
        id: 'stuffing',
        status: 'fail',
        label: fr ? 'Modération anti-sur-optimisation' : 'Keyword stuffing blocker',
        detail: fr
          ? `Le terme « ${stuffing.repeatedWord} » revient ${stuffing.count} fois (spam Google).`
          : `Term "${stuffing.repeatedWord}" repeats ${stuffing.count} times (Google spam signal).`,
      });
    } else {
      score += 6;
      checks.push({
        id: 'natural_tone',
        status: 'pass',
        label: fr ? 'Densité sémantique naturelle' : 'Natural keyword density',
        detail: fr ? 'Aucune répétition abusive détectée.' : 'No keyword stuffing detected.',
      });
    }

    if (params.keywords && params.keywords.length > 0) {
      const lowerBody = `${rawTitle} ${rawDesc} ${after}`.toLowerCase();
      const matched = params.keywords.find((kw) => kw.length >= 3 && lowerBody.includes(kw.toLowerCase()));
      if (matched) {
        score += 6;
        checks.push({
          id: 'kw_signal',
          status: 'pass',
          label: fr ? 'Signal d’intention présent' : 'Intent keyword aligned',
          detail: fr ? `Mot-clé détecté : « ${matched} ».` : `Detected keyword: "${matched}".`,
        });
      } else {
        checks.push({
          id: 'kw_hint',
          status: 'warn',
          label: fr ? 'Mot-clé principal absent' : 'Primary keyword missing',
          detail: fr
            ? `Pensez à inclure « ${params.keywords[0]} » naturellement.`
            : `Consider including "${params.keywords[0]}" naturally.`,
        });
      }
    }
  }

  // Canonical checks
  if (params.category === 'canonical_index') {
    const hrefMatch = after.match(/href=["']([^"']+)["']/i);
    const candidateHref = hrefMatch?.[1] || (after.startsWith('http') ? after : '');
    if (!candidateHref || !/^https:\/\//i.test(candidateHref)) {
      hasBlocker = true;
      score -= 25;
      checks.push({
        id: 'canonical_https',
        status: 'fail',
        label: fr ? 'URL canonique absolue HTTPS requise' : 'Absolute HTTPS canonical required',
        detail: fr
          ? 'Google exige une URL complète commençant par https:// (pas de chemin relatif).'
          : 'Google requires an absolute URL starting with https:// (never a relative path).',
      });
    } else {
      score += 22;
      checks.push({
        id: 'canonical_ok',
        status: 'pass',
        label: fr ? 'Canonique HTTPS absolue conforme' : 'Valid absolute HTTPS canonical',
        detail: candidateHref,
      });
    }
  }

  // Structured data JSON-LD / OpenGraph checks
  if (params.category === 'structured_data') {
    if (/application\/ld\+json/i.test(after) || after.trim().startsWith('{')) {
      const jsonBlock = after
        .replace(/<script[^>]*>/i, '')
        .replace(/<\/script>/i, '')
        .trim();
      try {
        const parsed = JSON.parse(jsonBlock) as Record<string, unknown>;
        if (!parsed['@context'] || !parsed['@type']) {
          score -= 15;
          checks.push({
            id: 'jsonld_fields',
            status: 'warn',
            label: fr ? '@context ou @type manquant' : 'Missing @context or @type',
            detail: fr ? 'Ajoutez "@context": "https://schema.org" et "@type".' : 'Include "@context" and "@type".',
          });
        } else {
          score += 22;
          checks.push({
            id: 'jsonld_ok',
            status: 'pass',
            label: fr ? 'JSON-LD syntaxiquement valide' : 'Valid JSON-LD syntax',
            detail: `@type: ${String(parsed['@type'])}`,
          });
        }
      } catch {
        hasBlocker = true;
        score -= 30;
        checks.push({
          id: 'jsonld_syntax',
          status: 'fail',
          label: fr ? 'Erreur de syntaxe JSON-LD' : 'Invalid JSON-LD syntax',
          detail: fr ? 'Le bloc JSON contient une virgule ou accolade invalide.' : 'JSON block has a syntax error.',
        });
      }
    } else if (/og:title|og:description/i.test(after)) {
      score += 18;
      checks.push({
        id: 'og_ok',
        status: 'pass',
        label: fr ? 'Balises OpenGraph conformes' : 'Compliant OpenGraph tags',
        detail: fr ? 'Prêt pour partage social et aperçus enrichis.' : 'Ready for social previews.',
      });
    }
  }

  // Crawl / redirects / sitemap checks
  if (params.category === 'crawl_redirects') {
    if (/sitemap\.xml|<urlset/i.test(`${params.fieldLabel || ''} ${after}`)) {
      const hasUrlset = /<urlset[\s>]/i.test(after) && /<loc>https?:\/\//i.test(after);
      if (!hasUrlset) {
        hasBlocker = true;
        score -= 25;
        checks.push({
          id: 'sitemap_xml',
          status: 'fail',
          label: fr ? 'Structure XML sitemap incomplète' : 'Incomplete sitemap XML',
          detail: fr ? 'Doit contenir <urlset> et au moins une balise <loc>https://...</loc>.' : 'Must contain <urlset> and <loc>https://...</loc>.',
        });
      } else {
        score += 22;
        checks.push({
          id: 'sitemap_ok',
          status: 'pass',
          label: fr ? 'Sitemap XML valide (Google Search)' : 'Valid Google Sitemap XML',
          detail: fr ? 'Balises <urlset> et <loc> conformes.' : '<urlset> and <loc> tags valid.',
        });
      }
    } else if (/301|Redirect/i.test(after)) {
      const sameSourceTarget = after.match(/Redirect\s+301\s+(\S+)\s+(\S+)/i);
      if (sameSourceTarget && sameSourceTarget[2].endsWith(sameSourceTarget[1])) {
        hasBlocker = true;
        score -= 30;
        checks.push({
          id: 'loop_301',
          status: 'fail',
          label: fr ? 'Boucle de redirection 301 détectée' : '301 redirect loop detected',
          detail: fr ? 'La source et la destination pointent vers la même URL.' : 'Source and target point to the same URL.',
        });
      } else {
        score += 18;
        checks.push({
          id: 'redirect_ok',
          status: 'pass',
          label: fr ? 'Redirection 301 directe sans chaîne' : 'Direct 301 without chain',
          detail: fr ? 'Un seul saut HTTP 301 recommandé par Google.' : 'Single-hop 301 redirect.',
        });
      }
    } else if (/User-agent:/i.test(after)) {
      if (/Disallow:\s*\/\s*$/m.test(after)) {
        hasBlocker = true;
        score -= 35;
        checks.push({
          id: 'robots_block_all',
          status: 'fail',
          label: fr ? 'Blocage intégral du site détecté' : 'Sitewide crawl block detected',
          detail: fr ? 'Disallow: / empêche Google d’explorer tout le site.' : 'Disallow: / blocks Googlebot from the entire site.',
        });
      } else {
        score += 18;
        checks.push({
          id: 'robots_ok',
          status: 'pass',
          label: fr ? 'Directives robots.txt saines' : 'Healthy robots.txt rules',
          detail: fr ? 'Exploration publique autorisée avec Sitemap.' : 'Public crawling permitted with Sitemap.',
        });
      }
    }
  }

  // Image ALT / CLS check
  if (params.category === 'images_media') {
    const altMatch = after.match(/alt=["']([^"']*)["']/i);
    const altText = altMatch ? altMatch[1] : after.replace(/<[^>]+>/g, '').trim();
    if (!altText || altText.length < 5 || /\.(jpg|jpeg|png|webp|gif)$/i.test(altText)) {
      score -= 18;
      checks.push({
        id: 'alt_weak',
        status: 'warn',
        label: fr ? 'Texte descriptif (ALT) insuffisant' : 'Weak image ALT text',
        detail: fr ? 'Décrivez l’image en 5–125 car. sans nom de fichier (.jpg/.webp).' : 'Describe the image clearly (5–125 chars, no file extension).',
      });
    } else {
      score += 18;
      checks.push({
        id: 'alt_ok',
        status: 'pass',
        label: fr ? 'ALT descriptif conforme Google Images' : 'Descriptive ALT compliant with Google Images',
        detail: `${altText.length} car.`,
      });
    }
  }

  // Security headers / Core Web Vitals
  if (params.category === 'security_headers' || params.category === 'core_web_vitals') {
    if (/viewport|Strict-Transport-Security|X-Content-Type-Options|preload|defer/i.test(after)) {
      score += 20;
      checks.push({
        id: 'tech_ok',
        status: 'pass',
        label: fr ? 'Directives techniques validées' : 'Technical directives verified',
        detail: fr ? 'Conforme aux signaux Core Web Vitals & HTTPS Google.' : 'Aligned with Google CWV & HTTPS signals.',
      });
    }
  }

  const finalScore = Math.max(10, Math.min(99, Math.round(score)));
  const googleStatus: GoogleModerationStatus = hasBlocker
    ? 'blocked'
    : finalScore >= 80
      ? 'compliant'
      : 'needs_work';

  return {
    score: finalScore,
    beforeScore,
    deltaScore: finalScore - beforeScore,
    googleStatus,
    canApply: !hasBlocker,
    extractedTitle: rawTitle || undefined,
    extractedDescription: rawDesc || undefined,
    titleChars: rawTitle.length,
    titlePixelsDesktop: titlePixels,
    descChars: rawDesc.length,
    descPixelsDesktop: descPixels,
    checks,
  };
}

/**
 * 1-click deterministic refinement actions inside the Fix Studio Modal (0 credit).
 */
export function applyQuickModerationImprovement(params: {
  action: 'trim_mobile' | 'add_keyword' | 'simplify_natural' | 'force_https_canonical';
  currentAfter: string;
  category: FixCategory;
  siteName?: string;
  siteDomain?: string;
  primaryKeyword?: string;
}): string {
  const { action, currentAfter, category, siteName, siteDomain, primaryKeyword } = params;
  const extracted = extractTagValues(currentAfter);

  if (action === 'trim_mobile' && category === 'title_meta') {
    let next = currentAfter;
    if (extracted.title && extracted.title.length > 56) {
      const cut = extracted.title.slice(0, 54);
      const safe = (cut.lastIndexOf(' ') > 30 ? cut.slice(0, cut.lastIndexOf(' ')) : cut).trim();
      next = next.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${safe}</title>`);
    }
    if (extracted.description && extracted.description.length > 148) {
      const cut = extracted.description.slice(0, 144);
      const safe = `${(cut.lastIndexOf(' ') > 90 ? cut.slice(0, cut.lastIndexOf(' ')) : cut).trim()}…`;
      next = next.replace(/(<meta[^>]+name=["']description["'][^>]+content=["'])([\s\S]*?)(["'])/i, `$1${safe}$3`);
    }
    if (!extracted.title && !extracted.description && currentAfter.length > 58) {
      return currentAfter.slice(0, 56).trim();
    }
    return next;
  }

  if (action === 'add_keyword' && primaryKeyword && category === 'title_meta') {
    const cleanKw = primaryKeyword.trim();
    if (!cleanKw) return currentAfter;
    if (extracted.title && !extracted.title.toLowerCase().includes(cleanKw.toLowerCase())) {
      const candidate = `${cleanKw} — ${siteName || extracted.title}`.slice(0, 58).trim();
      return currentAfter.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${candidate}</title>`);
    }
    if (extracted.description && !extracted.description.toLowerCase().includes(cleanKw.toLowerCase())) {
      const candidate = `${cleanKw} : ${extracted.description}`.slice(0, 152).trim();
      return currentAfter.replace(/(<meta[^>]+name=["']description["'][^>]+content=["'])([\s\S]*?)(["'])/i, `$1${candidate}$3`);
    }
    return `${cleanKw} — ${currentAfter}`.slice(0, 155);
  }

  if (action === 'simplify_natural') {
    return currentAfter
      .replace(/\|+/g, '—')
      .replace(/\b(SEO|SERP|CTA|KPI|H1|CTR)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  if (action === 'force_https_canonical' && siteDomain) {
    return `<link rel="canonical" href="https://${siteDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}/" />`;
  }

  return currentAfter;
}

export function enrichFixItemMetadata(
  item: FixItemRecord,
  options: { hasLiveConnector?: boolean; matrix?: DynamicPricingMatrixConfig | null; isAgency?: boolean } = {}
): FixItemRecord {
  const routing = classifyFixRouting({
    category: item.category,
    title: item.title,
    fieldLabel: item.fieldLabel,
    hasLiveConnector: options.hasLiveConnector,
  });
  const pricing = computePerIssuePricing({
    category: item.category,
    severity: item.severity,
    title: item.title,
    matrix: options.matrix,
    isAgency: options.isAgency,
    feasibilityMode: routing.feasibilityMode,
  });
  return {
    ...item,
    feasibilityMode: item.feasibilityMode ?? routing.feasibilityMode,
    aiCreditsCost: pricing.aiCredits,
    expertPriceUsd: pricing.expertUsd,
    requiredAccessChannels: item.requiredAccessChannels ?? routing.requiredVaultChannels,
  };
}
