import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type {
  AuditIssue,
  AuditReport,
  DynamicPricingMatrixConfig,
  ExpertMissionMilestone,
  ExpertMissionRecord,
  ExpertMissionScope,
  FixCategory,
  FixDeployPlatform,
  FixItemRecord,
  RegressionAlert,
  SiteRecord,
  SiteSeoBaseline,
  UniversalDeployPack,
} from '../shared/types.js';
import { applyQuoteDiscounts } from '../shared/pricing.js';
import {
  classifyFixCategoryFromIssue,
  computePerIssuePricing,
  enrichFixItemMetadata,
} from '../shared/fixModeration.js';
import { GOOGLE_GUIDELINES, resolveGuidelineForIssue } from './googleGuidelines.js';

export const EXPERT_SCOPE_CATALOG: Array<{
  scope: ExpertMissionScope;
  label: string;
  description: string;
  baseUsd: number;
  perCriticalUsd: number;
  deliveryDays: number;
}> = [
  {
    scope: 'technical_urgency',
    label: 'Urgence technique & indexation',
    description: 'Correction directe des bloquants crawl, 404/301, canonical, robots.txt, sitemap et Core Web Vitals.',
    baseUsd: 190,
    perCriticalUsd: 25,
    deliveryDays: 2,
  },
  {
    scope: 'editorial_refonte',
    label: 'Refonte éditoriale & maillage',
    description: 'Réécriture complète des pages stratégiques, titres, extraits, structure H1/H2 et liens internes E-E-A-T.',
    baseUsd: 290,
    perCriticalUsd: 30,
    deliveryDays: 5,
  },
  {
    scope: 'ecommerce_pack',
    label: 'Optimisation catalogue e-commerce',
    description: 'Traitement des variantes dupliquées, ruptures sans redirection, fiches produits et données structurées Product.',
    baseUsd: 390,
    perCriticalUsd: 35,
    deliveryDays: 6,
  },
  {
    scope: 'full_audit_remediation',
    label: 'Prise en charge intégrale + contrôle J+30',
    description: 'Pilotage technique, éditorial et visuel de bout en bout par un spécialiste senior avec bilan vidéo et suivi J+30.',
    baseUsd: 540,
    perCriticalUsd: 40,
    deliveryDays: 7,
  },
];

export const STUDIO_COPY_CREDITS = 15;
export const STUDIO_VISUAL_CREDITS = 25;

export function calculateExpertQuote(scope: ExpertMissionScope, criticalCount: number, issuesCount: number) {
  const def = EXPERT_SCOPE_CATALOG.find((s) => s.scope === scope) || EXPERT_SCOPE_CATALOG[0];
  const cappedCritical = Math.min(20, Math.max(0, criticalCount));
  const extraIssues = Math.max(0, Math.min(25, issuesCount - cappedCritical));
  const quotedPriceUsd = def.baseUsd + cappedCritical * def.perCriticalUsd + extraIssues * 8;
  return {
    scope: def.scope,
    scopeLabel: def.label,
    quotedPriceUsd,
    estimatedDeliveryDays: def.deliveryDays,
  };
}

export function calculateItemizedExpertQuote(
  scope: ExpertMissionScope,
  selectedFixes: FixItemRecord[],
  selectedIssues: AuditIssue[],
  options: { matrix?: DynamicPricingMatrixConfig | null; isAgency?: boolean } = {}
) {
  const def = EXPERT_SCOPE_CATALOG.find((s) => s.scope === scope) || EXPERT_SCOPE_CATALOG[0];
  if (selectedFixes.length > 0 || selectedIssues.length > 0) {
    let totalUsd = 0;
    let criticalCount = 0;
    const seenIssueIds = new Set<string>();
    for (const fix of selectedFixes) {
      if (fix.issueId) seenIssueIds.add(fix.issueId);
      if (fix.severity === 'critical') criticalCount += 1;
      const unitUsd = computePerIssuePricing({
        category: fix.category,
        severity: fix.severity,
        title: fix.title,
        matrix: options.matrix,
        isAgency: false,
        feasibilityMode: fix.feasibilityMode,
      }).expertUsd;
      totalUsd += unitUsd;
    }
    for (const iss of selectedIssues) {
      if (seenIssueIds.has(iss.id)) continue;
      if (iss.severity === 'critical') criticalCount += 1;
      const cat = classifyFixCategoryFromIssue(iss);
      totalUsd += computePerIssuePricing({
        category: cat,
        severity: iss.severity,
        title: iss.title,
        matrix: options.matrix,
        isAgency: false,
      }).expertUsd;
    }
    const count = selectedFixes.length + selectedIssues.filter((i) => !seenIssueIds.has(i.id)).length;
    const discounted = applyQuoteDiscounts({
      subtotalUsd: totalUsd,
      itemsCount: count,
      matrix: options.matrix,
      isAgency: options.isAgency,
    });
    return {
      scope: def.scope,
      scopeLabel:
        count > 0
          ? `Sélection ciblée (${count} correction${count > 1 ? 's' : ''}${discounted.totalDiscountPct > 0 ? ` · -${discounted.totalDiscountPct}%` : ''}) · ${def.label}`
          : def.label,
      quotedPriceUsd: Math.max(19, Math.round(discounted.finalUsd)),
      subtotalUsd: discounted.subtotalUsd,
      discountPct: discounted.totalDiscountPct,
      estimatedDeliveryDays: count <= 3 ? 2 : def.deliveryDays,
      issuesCount: count,
      criticalCount,
    };
  }
  const fallback = calculateExpertQuote(scope, 0, 0);
  return { ...fallback, subtotalUsd: fallback.quotedPriceUsd, discountPct: 0, issuesCount: 0, criticalCount: 0 };
}

export function sanitizeExpertMissionForClient(mission: ExpertMissionRecord): ExpertMissionRecord {
  if (!mission.accessVaultEncrypted) return mission;
  const clone = { ...mission };
  delete clone.accessVaultEncrypted;
  return clone;
}

export function buildInitialMilestones(): ExpertMissionMilestone[] {
  const now = new Date().toISOString();
  return [
    { key: 'requested', label: 'Demande reçue', completedAt: now, note: 'Audit et périmètre transmis à l’équipe.' },
    { key: 'assigned', label: 'Expert assigné' },
    { key: 'in_progress', label: 'Corrections en cours' },
    { key: 'qa_audit', label: 'Nouvel audit de contrôle' },
    { key: 'delivered', label: 'Livré & garanti J+30' },
  ];
}

function classifyIssueCategory(issue: AuditIssue): FixCategory {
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

function safeOrigin(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

function truncateClean(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function buildStandardSchemaJsonLd(site: SiteRecord): string {
  const origin = safeOrigin(site.siteUrl);
  const isLocal = site.assetKind === 'local_store' || Boolean(site.localProfile?.city);
  const payload = isLocal
    ? {
        '@context': 'https://schema.org',
        '@type': site.localProfile?.schemaType || 'LocalBusiness',
        name: site.siteName,
        ...(origin ? { url: origin } : {}),
        ...(site.localProfile?.phone ? { telephone: site.localProfile.phone } : {}),
        ...(site.localProfile?.city
          ? {
              address: {
                '@type': 'PostalAddress',
                addressLocality: site.localProfile.city,
                addressCountry: site.countryCode || 'FR',
              },
            }
          : {}),
        ...(site.localProfile?.openingHours ? { openingHours: site.localProfile.openingHours } : {}),
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: site.siteName,
        url: origin,
      };
  return `<script type="application/ld+json">\n${JSON.stringify(payload, null, 2)}\n</script>`;
}

/**
 * Tier 1 — 100% deterministic, rule-based, zero generative model, zero human needed.
 * Strictly obeys Google Search Central specifications.
 */
export function generateStandardFixesFromAudit(site: SiteRecord, audit: AuditReport): FixItemRecord[] {
  const now = new Date().toISOString();
  const origin = safeOrigin(site.siteUrl);
  const items: FixItemRecord[] = [];
  const usedKeys = new Set<string>();

  const pushUnique = (dedupeKey: string, item: Omit<FixItemRecord, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (usedKeys.has(dedupeKey)) return;
    usedKeys.add(dedupeKey);
    items.push(
      enrichFixItemMetadata({
        ...item,
        id: `fix_${crypto.randomBytes(5).toString('hex')}`,
        createdAt: now,
        updatedAt: now,
      })
    );
  };

  // 1. Canonical tag
  if (!audit.summary.hasCanonical) {
    const after = `<link rel="canonical" href="${origin}/" />`;
    pushUnique('canonical_home', {
      siteId: site.id,
      auditId: audit.id,
      tier: 'standard_auto',
      category: 'canonical_index',
      severity: 'critical',
      title: 'Ajouter la balise canonique auto-référente',
      targetUrl: `${origin}/`,
      fieldLabel: 'Canonical URL',
      beforeValue: '(Balise <link rel="canonical"> absente)',
      afterValue: after,
      rollbackValue: '',
      estimatedScoreGainPts: 6,
      creditCost: 0,
      status: 'proposed',
      guideline: GOOGLE_GUIDELINES.canonical,
      sourceLabel: 'Règle standard Google-conforme',
    });
  }

  // 2. Viewport Mobile-First
  if (!audit.summary.hasViewport) {
    pushUnique('viewport', {
      siteId: site.id,
      auditId: audit.id,
      tier: 'standard_auto',
      category: 'core_web_vitals',
      severity: 'critical',
      title: 'Déclarer la balise mobile viewport',
      targetUrl: `${origin}/`,
      fieldLabel: 'Meta Viewport',
      beforeValue: '(Absent)',
      afterValue: '<meta name="viewport" content="width=device-width, initial-scale=1" />',
      rollbackValue: '',
      estimatedScoreGainPts: 7,
      creditCost: 0,
      status: 'proposed',
      guideline: GOOGLE_GUIDELINES.mobile_viewport,
      sourceLabel: 'Règle standard Google-conforme',
    });
  }

  // 3. Structured Data JSON-LD
  if (!audit.summary.hasSchemaJsonLd) {
    pushUnique('schema_jsonld', {
      siteId: site.id,
      auditId: audit.id,
      tier: 'standard_auto',
      category: 'structured_data',
      severity: 'warning',
      title: `Injecter Schema.org (${site.localProfile?.city ? 'LocalBusiness' : 'Organization'})`,
      targetUrl: `${origin}/`,
      fieldLabel: 'JSON-LD',
      beforeValue: '(Aucune donnée structurée JSON-LD détectée)',
      afterValue: buildStandardSchemaJsonLd(site),
      rollbackValue: '',
      estimatedScoreGainPts: 5,
      creditCost: 0,
      status: 'proposed',
      guideline: GOOGLE_GUIDELINES.structured_data,
      sourceLabel: 'Règle standard Google-conforme',
    });
  }

  // 4. robots.txt
  if (!audit.summary.hasRobotsTxt) {
    const robots = `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml`;
    pushUnique('robots_txt', {
      siteId: site.id,
      auditId: audit.id,
      tier: 'standard_auto',
      category: 'crawl_redirects',
      severity: 'warning',
      title: 'Publier un fichier robots.txt conforme',
      targetUrl: `${origin}/robots.txt`,
      fieldLabel: 'robots.txt',
      beforeValue: '(robots.txt absent ou inaccessible)',
      afterValue: robots,
      rollbackValue: '',
      estimatedScoreGainPts: 4,
      creditCost: 0,
      status: 'proposed',
      guideline: GOOGLE_GUIDELINES.robots_sitemap,
      sourceLabel: 'Règle standard Google-conforme',
    });
  }

  // 5. sitemap.xml (Google uses <lastmod>; ignores <changefreq> and <priority>)
  if (!audit.summary.hasSitemapXml) {
    const lastMod = now.slice(0, 10);
    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${origin}/</loc>\n    <lastmod>${lastMod}</lastmod>\n  </url>\n</urlset>`;
    pushUnique('sitemap_xml', {
      siteId: site.id,
      auditId: audit.id,
      tier: 'standard_auto',
      category: 'crawl_redirects',
      severity: 'warning',
      title: 'Générer sitemap.xml canonique',
      targetUrl: `${origin}/sitemap.xml`,
      fieldLabel: 'sitemap.xml',
      beforeValue: '(sitemap.xml non détecté)',
      afterValue: sitemap,
      rollbackValue: '',
      estimatedScoreGainPts: 4,
      creditCost: 0,
      status: 'proposed',
      guideline: GOOGLE_GUIDELINES.robots_sitemap,
      sourceLabel: 'Règle standard Google-conforme',
    });
  }

  // 6. OpenGraph social tags
  if (!audit.summary.hasOpenGraph) {
    const ogTitle = truncateClean(`${site.siteName} — Site officiel`, 60);
    const ogDesc = truncateClean(
      `Découvrez ${site.siteName}${site.localProfile?.city ? ` à ${site.localProfile.city}` : ''} : informations officielles, services et contact direct.`,
      152
    );
    pushUnique('opengraph', {
      siteId: site.id,
      auditId: audit.id,
      tier: 'standard_auto',
      category: 'structured_data',
      severity: 'info',
      title: 'Ajouter les balises de partage OpenGraph',
      targetUrl: `${origin}/`,
      fieldLabel: 'OpenGraph',
      beforeValue: '(og:title / og:description / og:url absents)',
      afterValue: `<meta property="og:type" content="website" />\n<meta property="og:title" content="${ogTitle}" />\n<meta property="og:description" content="${ogDesc}" />\n<meta property="og:url" content="${origin}/" />`,
      rollbackValue: '',
      estimatedScoreGainPts: 2,
      creditCost: 0,
      status: 'proposed',
      guideline: GOOGLE_GUIDELINES.structured_data,
      sourceLabel: 'Règle standard Google-conforme',
    });
  }

  // 7. Convert real audit issues into concrete deterministic rule patches
  for (const issue of audit.issues || []) {
    const category = classifyIssueCategory(issue);
    const guideline = resolveGuidelineForIssue(`${issue.title} ${issue.recommendation}`, category);
    const targetUrl = issue.targetUrl || `${origin}/`;

    let title = issue.title;
    let fieldLabel: string = issue.category || 'Technique';
    let beforeValue = issue.evidence || 'Anomalie détectée lors du dernier audit.';
    let afterValue = issue.recommendation;

    if (category === 'title_meta' && /title|titre/i.test(issue.title)) {
      const candidate = truncateClean(
        `${site.siteName}${site.localProfile?.city ? ` — ${site.localProfile.city}` : ' — Officiel'}`,
        58
      );
      fieldLabel = 'Balise <title>';
      beforeValue = audit.summary.title || '(Titre absent ou non conforme)';
      afterValue = `<title>${candidate}</title>`;
      title = `Normaliser le titre principal (≤ 60 car.)`;
    } else if (category === 'title_meta' && /desc/i.test(issue.title)) {
      const desc = truncateClean(
        `Consultez ${site.siteName}${site.localProfile?.city ? ` à ${site.localProfile.city}` : ''} : informations vérifiées, prestations détaillées et contact direct.`,
        150
      );
      fieldLabel = 'Meta Description';
      beforeValue = audit.summary.metaDescription || '(Méta-description absente ou trop courte)';
      afterValue = `<meta name="description" content="${desc}" />`;
      title = 'Compléter la méta-description (120–155 car.)';
    } else if (category === 'images_media') {
      fieldLabel = 'Attributs image & LCP';
      afterValue = `<!-- Format WebP/AVIF + dimensions explicites contre le CLS -->\n<img src="/chemin/image.webp" alt="${site.siteName} — illustration principale" width="1200" height="675" loading="eager" fetchpriority="high" decoding="async" />\n<!-- Sur les images sous la ligne de flottaison : loading="lazy" -->`;
      title = 'Sécuriser les images (ALT, dimensions et LCP)';
    } else if (category === 'security_headers') {
      fieldLabel = 'En-têtes HTTP';
      afterValue = `Strict-Transport-Security: max-age=31536000; includeSubDomains\nX-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin\nX-Frame-Options: SAMEORIGIN`;
      title = 'Appliquer les en-têtes de sécurité recommandés';
    } else if (category === 'crawl_redirects') {
      fieldLabel = 'Règle 301 / Crawl';
      afterValue = `# Remplacer /ancienne-page par l’URL cible exacte en 301 directe\nRedirect 301 /ancienne-page ${origin}/nouvelle-page`;
      title = 'Configurer une redirection 301 directe';
    }

    pushUnique(`issue_${issue.id}`, {
      siteId: site.id,
      auditId: audit.id,
      issueId: issue.id,
      tier: 'standard_auto',
      category,
      severity: issue.severity,
      title,
      targetUrl,
      fieldLabel,
      beforeValue,
      afterValue,
      rollbackValue: beforeValue,
      estimatedScoreGainPts: issue.severity === 'critical' ? 6 : issue.severity === 'warning' ? 3 : 1,
      creditCost: 0,
      status: issue.fixStatus === 'applied' ? 'applied' : issue.fixStatus === 'rolled_back' ? 'rolled_back' : 'proposed',
      guideline,
      sourceLabel: 'Règle standard Google-conforme',
    });
  }

  return items;
}

export function buildFixItemForSingleIssue(site: SiteRecord, audit: AuditReport | undefined, issue: AuditIssue): FixItemRecord {
  const now = new Date().toISOString();
  const origin = safeOrigin(site.siteUrl);
  const category = classifyIssueCategory(issue);
  const guideline = resolveGuidelineForIssue(`${issue.title} ${issue.recommendation}`, category);
  const targetUrl = issue.targetUrl || `${origin}/`;

  let title = issue.title;
  let fieldLabel: string = issue.category || 'Technique';
  let beforeValue = issue.snapshotBefore || issue.evidence || 'Anomalie détectée lors du dernier audit.';
  let afterValue = issue.proposedPatch || issue.recommendation;

  if (category === 'title_meta' && /title|titre/i.test(issue.title)) {
    const candidate = truncateClean(
      `${site.siteName}${site.localProfile?.city ? ` — ${site.localProfile.city}` : ' — Officiel'}`,
      58
    );
    fieldLabel = 'Balise <title>';
    beforeValue = audit?.summary.title || beforeValue;
    afterValue = `<title>${candidate}</title>`;
    title = `Normaliser le titre principal (≤ 60 car.)`;
  } else if (category === 'title_meta' && /desc/i.test(issue.title)) {
    const desc = truncateClean(
      `Consultez ${site.siteName}${site.localProfile?.city ? ` à ${site.localProfile.city}` : ''} : informations vérifiées, prestations détaillées et contact direct.`,
      150
    );
    fieldLabel = 'Meta Description';
    beforeValue = audit?.summary.metaDescription || beforeValue;
    afterValue = `<meta name="description" content="${desc}" />`;
    title = 'Compléter la méta-description (120–155 car.)';
  } else if (category === 'canonical_index' && /canon/i.test(issue.title)) {
    fieldLabel = 'Canonical URL';
    afterValue = `<link rel="canonical" href="${origin}/" />`;
  } else if (category === 'structured_data' && /json|schema/i.test(issue.title)) {
    fieldLabel = 'JSON-LD';
    afterValue = buildStandardSchemaJsonLd(site);
  } else if (category === 'images_media') {
    fieldLabel = 'Attributs image & LCP';
    afterValue = `<!-- Format WebP/AVIF + dimensions explicites contre le CLS -->\n<img src="/chemin/image.webp" alt="${site.siteName} — illustration principale" width="1200" height="675" loading="eager" fetchpriority="high" decoding="async" />`;
  } else if (category === 'security_headers') {
    fieldLabel = 'En-têtes HTTP';
    afterValue = `Strict-Transport-Security: max-age=31536000; includeSubDomains\nX-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin\nX-Frame-Options: SAMEORIGIN`;
  } else if (category === 'crawl_redirects') {
    fieldLabel = 'Règle 301 / Crawl';
    afterValue = `# Remplacer /ancienne-page par l’URL cible exacte en 301 directe\nRedirect 301 /ancienne-page ${origin}/nouvelle-page`;
  }

  return enrichFixItemMetadata({
    id: `fix_${crypto.randomBytes(5).toString('hex')}`,
    siteId: site.id,
    auditId: audit?.id || issue.auditId,
    issueId: issue.id,
    tier: 'standard_auto',
    category,
    severity: issue.severity,
    title,
    targetUrl,
    fieldLabel,
    beforeValue,
    afterValue,
    rollbackValue: beforeValue,
    estimatedScoreGainPts: issue.severity === 'critical' ? 6 : issue.severity === 'warning' ? 3 : 1,
    creditCost: 0,
    status: issue.fixStatus === 'applied' ? 'applied' : issue.fixStatus === 'rolled_back' ? 'rolled_back' : 'proposed',
    guideline,
    sourceLabel: 'Règle standard Google-conforme',
    createdAt: now,
    updatedAt: now,
  });
}

export function buildBaselineFromAudit(site: SiteRecord, audit: AuditReport, lockedBy: string): SiteSeoBaseline {
  return {
    siteId: site.id,
    auditId: audit.id,
    lockedAt: new Date().toISOString(),
    lockedBy,
    seoScore: audit.seoScore,
    httpsEnabled: audit.summary.httpsEnabled,
    hasCanonical: audit.summary.hasCanonical,
    hasViewport: audit.summary.hasViewport,
    hasRobotsTxt: audit.summary.hasRobotsTxt,
    hasSitemapXml: audit.summary.hasSitemapXml,
    h1Count: audit.summary.h1Count,
    titleText: audit.summary.title || '',
    metaDescription: audit.summary.metaDescription || '',
    robotsDirectives: audit.summary.robotsDirectives || 'index, follow',
    schemaTypes: [...(audit.summary.schemaTypes || [])],
  };
}

export function detectBaselineRegressions(baseline: SiteSeoBaseline | null, latestAudit?: AuditReport): RegressionAlert[] {
  if (!baseline || !latestAudit) return [];
  const alerts: RegressionAlert[] = [];

  if (baseline.httpsEnabled && !latestAudit.summary.httpsEnabled) {
    alerts.push({
      id: 'reg_https',
      field: 'httpsEnabled',
      label: 'HTTPS désactivé ou rompu',
      expected: 'Actif',
      observed: 'Inactif',
      severity: 'critical',
      guideline: GOOGLE_GUIDELINES.https_security,
    });
  }
  if (baseline.hasCanonical && !latestAudit.summary.hasCanonical) {
    alerts.push({
      id: 'reg_canonical',
      field: 'hasCanonical',
      label: 'Balise canonical disparue',
      expected: 'Présente',
      observed: 'Absente',
      severity: 'critical',
      guideline: GOOGLE_GUIDELINES.canonical,
    });
  }
  if (baseline.hasViewport && !latestAudit.summary.hasViewport) {
    alerts.push({
      id: 'reg_viewport',
      field: 'hasViewport',
      label: 'Balise mobile viewport disparue',
      expected: 'Présente',
      observed: 'Absente',
      severity: 'critical',
      guideline: GOOGLE_GUIDELINES.mobile_viewport,
    });
  }
  if (baseline.h1Count === 1 && latestAudit.summary.h1Count !== 1) {
    alerts.push({
      id: 'reg_h1',
      field: 'h1Count',
      label: 'Structure H1 altérée',
      expected: '1 balise H1',
      observed: `${latestAudit.summary.h1Count} balise(s) H1`,
      severity: 'warning',
      guideline: GOOGLE_GUIDELINES.helpful_content,
    });
  }
  if (!/noindex/i.test(baseline.robotsDirectives) && /noindex/i.test(latestAudit.summary.robotsDirectives || '')) {
    alerts.push({
      id: 'reg_noindex',
      field: 'robotsDirectives',
      label: 'Directive noindex ajoutée par erreur',
      expected: baseline.robotsDirectives || 'index, follow',
      observed: latestAudit.summary.robotsDirectives || 'noindex',
      severity: 'critical',
      guideline: GOOGLE_GUIDELINES.robots_sitemap,
    });
  }
  if (baseline.hasSitemapXml && !latestAudit.summary.hasSitemapXml) {
    alerts.push({
      id: 'reg_sitemap',
      field: 'hasSitemapXml',
      label: 'sitemap.xml inaccessible',
      expected: 'Accessible',
      observed: 'Absent',
      severity: 'warning',
      guideline: GOOGLE_GUIDELINES.robots_sitemap,
    });
  }
  if (baseline.seoScore - latestAudit.seoScore >= 8) {
    alerts.push({
      id: 'reg_score_drop',
      field: 'seoScore',
      label: 'Chute importante du score global',
      expected: `${baseline.seoScore}/100`,
      observed: `${latestAudit.seoScore}/100`,
      severity: 'warning',
      guideline: GOOGLE_GUIDELINES.anti_spam,
    });
  }

  return alerts;
}

function escapeSingleQuote(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

function escapeHtmlAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeJsonForScriptTag(json: string): string {
  return json.replace(/<\//gi, '<\\/').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function extractTagContent(snippet: string, tagRegex: RegExp): string {
  const m = snippet.match(tagRegex);
  return m?.[1]?.trim() || '';
}

export function buildUniversalDeployPack(
  site: SiteRecord,
  appUrl: string,
  platform: FixDeployPlatform,
  items: FixItemRecord[]
): UniversalDeployPack {
  const origin = safeOrigin(site.siteUrl);
  const trackerUrl = `${appUrl.replace(/\/$/, '')}/t.js?key=${encodeURIComponent(site.genuisSiteKey)}`;
  const activeItems = items.filter((i) => i.status === 'applied' || i.status === 'approved');
  const previewOnly = activeItems.length === 0;
  const sourceItems = activeItems;

  const titleItem = sourceItems.find(
    (i) => i.fieldLabel === 'Balise <title>' || (i.category === 'title_meta' && /<title>/i.test(i.afterValue))
  );
  const descItem = sourceItems.find(
    (i) => i.fieldLabel === 'Meta Description' || (i.category === 'title_meta' && /name=["']description["']/i.test(i.afterValue))
  );
  const canonicalItem = sourceItems.find(
    (i) => i.fieldLabel === 'Canonical URL' || (i.category === 'canonical_index' && /rel=["']canonical["']/i.test(i.afterValue))
  );
  const schemaItem = sourceItems.find(
    (i) => i.fieldLabel === 'JSON-LD' || (i.category === 'structured_data' && /application\/ld\+json/i.test(i.afterValue))
  );

  const resolvedTitle = titleItem
    ? extractTagContent(titleItem.afterValue, /<title[^>]*>([\s\S]*?)<\/title>/i) || site.siteName
    : site.siteName;
  const resolvedDesc = descItem
    ? extractTagContent(descItem.afterValue, /content=["']([^"']+)["']/i) || `Site officiel de ${site.siteName}.`
    : `Site officiel de ${site.siteName}.`;
  const resolvedCanonicalRaw = canonicalItem
    ? extractTagContent(canonicalItem.afterValue, /href=["']([^"']+)["']/i) || `${origin}/`
    : `${origin}/`;
  const resolvedCanonical = /^https?:\/\//i.test(resolvedCanonicalRaw) ? resolvedCanonicalRaw : `${origin}/`;
  const resolvedSchema = schemaItem
    ? extractTagContent(schemaItem.afterValue, /<script[^>]*>([\s\S]*?)<\/script>/i) ||
      buildStandardSchemaJsonLd(site).replace(/<\/?script[^>]*>/gi, '').trim()
    : '';
  const safeSchemaForScript = resolvedSchema ? escapeJsonForScriptTag(resolvedSchema) : '';

  const pathPatchMap: Record<string, { title?: string; description?: string; canonical?: string; jsonLd?: string }> = {
    '/': {
      title: resolvedTitle,
      description: resolvedDesc,
      canonical: resolvedCanonical,
      ...(safeSchemaForScript ? { jsonLd: safeSchemaForScript } : {}),
    },
  };
  for (const item of sourceItems) {
    let itemPath = '/';
    try {
      const parsed = new URL(item.targetUrl.startsWith('http') ? item.targetUrl : `${origin}${item.targetUrl.startsWith('/') ? '' : '/'}${item.targetUrl}`);
      itemPath = parsed.pathname || '/';
    } catch {
      itemPath = '/';
    }
    if (!pathPatchMap[itemPath]) pathPatchMap[itemPath] = {};
    if (item.fieldLabel === 'Balise <title>' || (item.category === 'title_meta' && /<title/i.test(item.afterValue))) {
      const t = extractTagContent(item.afterValue, /<title[^>]*>([\s\S]*?)<\/title>/i);
      if (t) pathPatchMap[itemPath].title = t;
    }
    if (item.fieldLabel === 'Meta Description' || (item.category === 'title_meta' && /name=["']description["']/i.test(item.afterValue))) {
      const d = extractTagContent(item.afterValue, /content=["']([^"']+)["']/i);
      if (d) pathPatchMap[itemPath].description = d;
    }
    if (item.fieldLabel === 'Canonical URL' || (item.category === 'canonical_index' && /rel=["']canonical["']/i.test(item.afterValue))) {
      const c = extractTagContent(item.afterValue, /href=["']([^"']+)["']/i);
      if (c && /^https?:\/\//i.test(c)) pathPatchMap[itemPath].canonical = c;
    }
    if (item.fieldLabel === 'JSON-LD' || (item.category === 'structured_data' && /application\/ld\+json/i.test(item.afterValue))) {
      const j = extractTagContent(item.afterValue, /<script[^>]*>([\s\S]*?)<\/script>/i);
      if (j) pathPatchMap[itemPath].jsonLd = escapeJsonForScriptTag(j);
    }
  }

  const baseNote = previewOnly
    ? 'Mode aperçu : aucun correctif n’est encore appliqué. Appliquez d’abord vos correctifs dans Audit → Réparations pour les inclure. Toutes les injections restent identiques pour les visiteurs et Googlebot.'
    : 'Toutes les injections restent strictement identiques pour les visiteurs et Googlebot (aucun cloaking, conformité Google Search Central).';
  const generatedAt = new Date().toISOString();

  switch (platform) {
    case 'cloudflare_worker': {
      const workerCode = `// Cloudflare Worker — Injection côté serveur conforme Google Search Central
// Site : ${site.siteName} (${origin}) · Correctifs appliqués inclus : ${sourceItems.length}

const PATCHES_BY_PATH = ${JSON.stringify(pathPatchMap, null, 2)};
const TRACKER_SRC = '${escapeSingleQuote(trackerUrl)}';

function escAttr(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export default {
  async fetch(request) {
    const response = await fetch(request);
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) return response;

    const url = new URL(request.url);
    const pathname = url.pathname || '/';
    const patch = PATCHES_BY_PATH[pathname] || null;

    let rewriter = new HTMLRewriter();

    // Google Search Central : n'écraser que les URLs explicitement corrigées sans jamais dupliquer
    if (patch) {
      if (patch.title) {
        rewriter = rewriter.on('title', { element(el) { el.setInnerContent(patch.title); } });
      }
      if (patch.description) {
        rewriter = rewriter.on('meta[name="description"]', { element(el) { el.remove(); } });
      }
      if (patch.canonical) {
        rewriter = rewriter.on('link[rel="canonical"]', { element(el) { el.remove(); } });
      }
      if (patch.jsonLd) {
        rewriter = rewriter.on('script[type="application/ld+json"]', { element(el) { el.remove(); } });
      }
    }

    rewriter = rewriter.on('head', {
      element(el) {
        if (patch?.description) {
          el.append(\`<meta name="description" content="\${escAttr(patch.description)}" />\`, { html: true });
        }
        if (patch?.canonical) {
          el.append(\`<link rel="canonical" href="\${escAttr(patch.canonical)}" />\`, { html: true });
        }
        if (patch?.jsonLd) {
          el.append(\`<script type="application/ld+json">\${patch.jsonLd}</script>\`, { html: true });
        }
        el.append(\`<script async defer src="\${escAttr(TRACKER_SRC)}"></script>\`, { html: true });
      },
    });

    const rewritten = rewriter.transform(response);
    const headers = new Headers(rewritten.headers);
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    return new Response(rewritten.body, { status: rewritten.status, headers });
  },
};`;
      return {
        siteId: site.id,
        platform,
        platformLabel: 'Cloudflare Worker (Edge)',
        filename: 'genuis-seo-worker.js',
        language: 'javascript',
        appliedItemsCount: sourceItems.length,
        previewOnly,
        installSteps: [
          'Créez un Worker dans Cloudflare → Workers & Pages.',
          'Collez le code ci-dessous et déployez-le sur la route de votre domaine.',
          'Chaque URL corrigée reçoit ses propres balises sans doublon (title, description, canonical, JSON-LD).',
        ],
        googleComplianceNote: baseNote,
        code: workerCode,
        generatedAt,
      };
    }

    case 'shopify': {
      const liquidCode = `{%- comment -%}
  Genuis SEO V1.0 — Correctifs Shopify (thème Liquid)
  À placer juste avant </head> dans layout/theme.liquid
{%- endcomment -%}
{% if template == 'index' %}
  <meta name="description" content="${escapeHtmlAttr(resolvedDesc)}" />
  <link rel="canonical" href="${escapeHtmlAttr(resolvedCanonical)}" />
${safeSchemaForScript ? `  <script type="application/ld+json">\n${safeSchemaForScript}\n  </script>\n` : ''}{% endif %}
<script async defer src="${escapeHtmlAttr(trackerUrl)}" data-genius-key="${escapeHtmlAttr(site.genuisSiteKey)}"></script>`;
      return {
        siteId: site.id,
        platform,
        platformLabel: 'Shopify (Liquid)',
        filename: 'genuis-seo-snippet.liquid',
        language: 'html',
        appliedItemsCount: sourceItems.length,
        previewOnly,
        installSteps: [
          'Ouvrez Shopify Admin → Boutique en ligne → Thèmes → Modifier le code.',
          'Créez le snippet snippets/genuis-seo.liquid et collez le code ci-dessous.',
          'Ajoutez {% render "genuis-seo" %} juste avant </head> dans layout/theme.liquid.',
        ],
        googleComplianceNote: baseNote,
        code: liquidCode,
        generatedAt,
      };
    }

    case 'webflow': {
      const wfCode = `<!-- Genuis SEO V1.0 — Webflow Head Code (Page d'accueil uniquement !) -->
<!-- IMPORTANT : placez meta description, canonical et JSON-LD dans Pages → Accueil → Custom Code (pas en global site) -->
<link rel="canonical" href="${escapeHtmlAttr(resolvedCanonical)}" />
<meta name="description" content="${escapeHtmlAttr(resolvedDesc)}" />
${safeSchemaForScript ? `<script type="application/ld+json">\n${safeSchemaForScript}\n</script>\n` : ''}<!-- Traceur global (Project Settings → Custom Code → Head Code) -->
<script async defer src="${escapeHtmlAttr(trackerUrl)}" data-genius-key="${escapeHtmlAttr(site.genuisSiteKey)}"></script>`;
      return {
        siteId: site.id,
        platform,
        platformLabel: 'Webflow',
        filename: 'webflow-head-code.html',
        language: 'html',
        appliedItemsCount: sourceItems.length,
        previewOnly,
        installSteps: [
          'Placez les balises canonical, description et JSON-LD UNIQUEMENT dans Pages → Accueil → Custom Code (pour préserver les pages internes).',
          'Placez la seule balise <script src=".../t.js"> dans Project Settings → Custom Code → Head Code.',
          'Sauvegardez puis publiez votre domaine.',
        ],
        googleComplianceNote: baseNote,
        code: wfCode,
        generatedAt,
      };
    }

    case 'nextjs': {
      const nextCode = `// app/page.tsx — Métadonnées de la page d'accueil (Genuis SEO V1.0)
import type { Metadata } from 'next';
import Script from 'next/script';

export const metadata: Metadata = {
  title: '${escapeSingleQuote(resolvedTitle)}',
  description: '${escapeSingleQuote(resolvedDesc)}',
  alternates: {
    canonical: '${escapeSingleQuote(resolvedCanonical)}',
  },
};

export function GenuisSeoHead() {
  return (
    <>
${safeSchemaForScript ? `      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ${JSON.stringify(safeSchemaForScript)} }} />\n` : ''}      <Script src="${escapeSingleQuote(trackerUrl)}" strategy="afterInteractive" />
    </>
  );
}`;
      return {
        siteId: site.id,
        platform,
        platformLabel: 'Next.js / React',
        filename: 'genuis-seo-layout.tsx',
        language: 'tsx',
        appliedItemsCount: sourceItems.length,
        previewOnly,
        installSteps: [
          'Exportez l’objet metadata uniquement dans app/page.tsx (chaque page interne conserve ainsi son propre canonical).',
          'Ajoutez <GenuisSeoHead /> dans votre layout racine pour charger les données structurées et le script /t.js.',
          'Déployez : les balises sont rendues côté serveur (SSR) et lisibles immédiatement par Googlebot.',
        ],
        googleComplianceNote: baseNote,
        code: nextCode,
        generatedAt,
      };
    }

    case 'nginx': {
      const nginxCode = `# Nginx — En-têtes sécurité & redirections SEO (${site.siteName})
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header X-Frame-Options "SAMEORIGIN" always;

# Exemple de redirection 301 directe (évitez les chaînes)
# rewrite ^/ancienne-url/?$ ${origin}/nouvelle-url permanent;

# Cache long pour formats modernes WebP / AVIF
location ~* \\.(webp|avif|svg|woff2)$ {
    expires 180d;
    add_header Cache-Control "public, immutable";
}`;
      return {
        siteId: site.id,
        platform,
        platformLabel: 'Nginx',
        filename: 'genuis-seo-nginx.conf',
        language: 'nginx',
        appliedItemsCount: sourceItems.length,
        previewOnly,
        installSteps: [
          'Placez ces directives dans votre bloc server { ... } Nginx.',
          'Testez la syntaxe avec nginx -t avant de recharger (systemctl reload nginx).',
        ],
        googleComplianceNote: baseNote,
        code: nginxCode,
        generatedAt,
      };
    }

    case 'apache': {
      const htaccessCode = `# Apache .htaccess — Sécurité HTTPS, redirections 301 & compression (${site.siteName})
<IfModule mod_headers.c>
  Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set X-Frame-Options "SAMEORIGIN"
</IfModule>

<IfModule mod_rewrite.c>
  RewriteEngine On
  # Forcer HTTPS sans chaîne
  RewriteCond %{HTTPS} !=on
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
  # Exemple redirection 301 directe :
  # Redirect 301 /ancienne-page ${origin}/nouvelle-page
</IfModule>`;
      return {
        siteId: site.id,
        platform,
        platformLabel: 'Apache (.htaccess)',
        filename: '.htaccess-genuis-seo',
        language: 'apache',
        appliedItemsCount: sourceItems.length,
        previewOnly,
        installSteps: [
          'Sauvegardez votre fichier .htaccess actuel avant toute modification.',
          'Collez ces directives en haut du fichier puis vérifiez que la page d’accueil répond en HTTP 200.',
        ],
        googleComplianceNote: baseNote,
        code: htaccessCode,
        generatedAt,
      };
    }

    case 'html_gtm': {
      const htmlCode = `<!-- Genuis SEO V1.0 — HTML Universel / GTM (Wix, PrestaShop, Squarespace) -->
<!-- IMPORTANT : ne placez description / canonical que sur la page d'accueil afin d'éviter de canonicaliser vos pages internes -->
<meta name="viewport" content="width=device-width, initial-scale=1" />
<script>
  if (location.pathname === '/' || location.pathname === '') {
    var setMeta = function (sel, attrs, tag) {
      if (document.querySelector(sel)) return;
      var el = document.createElement(tag);
      Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
      document.head.appendChild(el);
    };
    setMeta('meta[name="description"]', { name: 'description', content: '${escapeSingleQuote(resolvedDesc)}' }, 'meta');
    setMeta('link[rel="canonical"]', { rel: 'canonical', href: '${escapeSingleQuote(resolvedCanonical)}' }, 'link');
  }
</script>
${safeSchemaForScript ? `<script type="application/ld+json">\n${safeSchemaForScript}\n</script>\n` : ''}<script async defer src="${escapeHtmlAttr(trackerUrl)}" data-genius-key="${escapeHtmlAttr(site.genuisSiteKey)}"></script>`;
      return {
        siteId: site.id,
        platform,
        platformLabel: 'HTML / GTM / Autres CMS',
        filename: 'genuis-seo-universal.html',
        language: 'html',
        appliedItemsCount: sourceItems.length,
        previewOnly,
        installSteps: [
          'Copiez ce bloc dans l’en-tête (<head>) de votre site ou dans une balise HTML personnalisée Google Tag Manager.',
          'Le script ne crée la canonical et la description que sur « / » et uniquement si elles sont absentes.',
        ],
        googleComplianceNote: baseNote,
        code: htmlCode,
        generatedAt,
      };
    }

    case 'csv_json':
    default: {
      const packJson = JSON.stringify(
        {
          version: '1.0.0',
          previewOnly,
          site: { id: site.id, name: site.siteName, url: origin },
          generatedAt,
          googleCompliance: baseNote,
          patches: sourceItems.map((i) => ({
            id: i.id,
            tier: i.tier,
            status: i.status,
            targetUrl: i.targetUrl,
            field: i.fieldLabel,
            before: i.beforeValue,
            after: i.afterValue,
            guidelineCode: i.guideline.code,
            guidelineUrl: i.guideline.officialUrl,
          })),
        },
        null,
        2
      );
      return {
        siteId: site.id,
        platform: 'csv_json',
        platformLabel: 'Pack de patchs JSON',
        filename: `genuis-seo-patches-${site.id}.json`,
        language: 'json',
        appliedItemsCount: sourceItems.length,
        previewOnly,
        installSteps: [
          'Importez ce fichier JSON dans votre pipeline CI/CD, outil de ticketing ou back-office sur mesure.',
          'Chaque patch inclut la valeur Avant, la valeur Après et la référence officielle Google Search Central.',
        ],
        googleComplianceNote: baseNote,
        code: packJson,
        generatedAt,
      };
    }
  }
}

const execFileAsync = promisify(execFile);

function cleanCardText(input: string, maxLen: number): string {
  return String(input || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>`"'\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Generates an actual 1200x630 Google Images & OpenGraph WebP card via ImageMagick.
 */
export async function generateSeoVisualWebpBuffer(params: {
  siteName: string;
  domain: string;
  headline: string;
  subtitle: string;
}): Promise<{ buffer: Buffer; mimeType: 'image/webp'; dimensions: '1200x630' } | null> {
  const tmpId = crypto.randomBytes(6).toString('hex');
  const outPath = path.join(os.tmpdir(), `gseo_vis_${tmpId}.webp`);
  const safeBrand = cleanCardText(params.siteName, 44) || 'Genuis SEO';
  const safeDomain = cleanCardText(params.domain, 52);
  const safeHeadline = cleanCardText(params.headline, 72) || safeBrand;
  const safeSub = cleanCardText(params.subtitle, 100) || safeDomain;

  // Wrap headline cleanly at word boundary around 32 chars for large crisp legibility
  const words = safeHeadline.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur ? `${cur} ${w}` : w).length <= 30) {
      cur = cur ? `${cur} ${w}` : w;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
    if (lines.length >= 2) break;
  }
  if (cur && lines.length < 3) lines.push(cur);
  const wrappedHeadline = lines.slice(0, 3).join('\n');

  try {
    await execFileAsync(
      'convert',
      [
        '-size',
        '1200x630',
        'xc:#0B1120',
        '-fill',
        '#0F1B2E',
        '-draw',
        'roundrectangle 48,48 1152,582 28,28',
        '-fill',
        '#0D9488',
        '-draw',
        'rectangle 48,48 1152,58',
        '-fill',
        '#2DD4BF',
        '-pointsize',
        '24',
        '-annotate',
        '+96+128',
        safeBrand.toUpperCase(),
        '-fill',
        '#F8FAFC',
        '-pointsize',
        '52',
        '-annotate',
        '+96+245',
        wrappedHeadline,
        '-fill',
        '#94A3B8',
        '-pointsize',
        '26',
        '-annotate',
        '+96+445',
        safeSub,
        '-fill',
        '#14B8A6',
        '-pointsize',
        '22',
        '-annotate',
        '+96+525',
        safeDomain,
        '-strip',
        '-quality',
        '86',
        '-define',
        'webp:method=6',
        outPath,
      ],
      { timeout: 15_000 }
    );
    if (!fs.existsSync(outPath)) return null;
    const buffer = await fs.promises.readFile(outPath);
    if (!buffer.length) return null;
    return { buffer, mimeType: 'image/webp', dimensions: '1200x630' };
  } catch (err) {
    console.warn('[fixEngine] WebP visual card skipped:', err instanceof Error ? err.message : String(err));
    return null;
  } finally {
    try {
      if (fs.existsSync(outPath)) await fs.promises.unlink(outPath);
    } catch {
      // ignore cleanup
    }
  }
}
