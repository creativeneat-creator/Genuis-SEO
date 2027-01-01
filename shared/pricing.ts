import type { CreditPackConfig, DynamicPricingMatrixConfig, Lang, PaidServiceConfig, PlanConfig } from './types';

export const DEFAULT_CREDIT_PACKS: CreditPackConfig[] = [
  { id: 'pack_500', credits: 500, priceUsd: 29, enabled: true, highlighted: false },
  { id: 'pack_1500', credits: 1500, priceUsd: 79, bonusLabel: '-9%', enabled: true, highlighted: true },
  { id: 'pack_5000', credits: 5000, priceUsd: 199, bonusLabel: '-31%', enabled: true, highlighted: false },
  { id: 'pack_15000', credits: 15000, priceUsd: 499, bonusLabel: '-43%', enabled: true, highlighted: false },
];

export const DEFAULT_PAID_SERVICES: PaidServiceConfig[] = [
  {
    id: 'expert_technical_urgency',
    labelFr: 'Mission Expert : Urgence technique & indexation',
    labelEn: 'Expert Mission: Technical urgency & indexing',
    descriptionFr: 'Correction directe des bloquants crawl, 404/301, canonical et Core Web Vitals.',
    descriptionEn: 'Direct remediation of crawl blockers, 404/301, canonical and Core Web Vitals.',
    category: 'expert_mission',
    billingMode: 'direct_payment',
    priceUsd: 190,
    creditsCost: 0,
    enabled: true,
  },
  {
    id: 'expert_editorial_refonte',
    labelFr: 'Mission Expert : Refonte éditoriale & maillage',
    labelEn: 'Expert Mission: Editorial & internal linking',
    descriptionFr: 'Réécriture stratégique, structure H1/H2, titres, extraits et maillage E-E-A-T.',
    descriptionEn: 'Strategic copywriting, H1/H2 hierarchy, titles, snippets and E-E-A-T links.',
    category: 'expert_mission',
    billingMode: 'direct_payment',
    priceUsd: 290,
    creditsCost: 0,
    enabled: true,
  },
  {
    id: 'expert_ecommerce_pack',
    labelFr: 'Mission Expert : Optimisation catalogue e-commerce',
    labelEn: 'Expert Mission: E-commerce catalog optimization',
    descriptionFr: 'Variantes dupliquées, ruptures, fiches produits et données structurées Product.',
    descriptionEn: 'Duplicate variants, out-of-stock redirects, product cards and Product schema.',
    category: 'expert_mission',
    billingMode: 'direct_payment',
    priceUsd: 390,
    creditsCost: 0,
    enabled: true,
  },
  {
    id: 'expert_full_audit_remediation',
    labelFr: 'Mission Expert : Prise en charge intégrale + J+30',
    labelEn: 'Expert Mission: Full remediation + Day-30 check',
    descriptionFr: 'Pilotage complet par un spécialiste senior avec bilan vidéo et suivi J+30.',
    descriptionEn: 'End-to-end remediation led by a senior specialist with video recap and Day-30 audit.',
    category: 'expert_mission',
    billingMode: 'direct_payment',
    priceUsd: 540,
    creditsCost: 0,
    enabled: true,
  },
  {
    id: 'studio_copy',
    labelFr: 'Studio Éditorial (réécriture SEO & extraits)',
    labelEn: 'Editorial Studio (SEO rewrite & snippets)',
    descriptionFr: 'Génération et optimisation d’extraits et de contenus prêts à publier.',
    descriptionEn: 'Ready-to-publish SEO snippets and copy generation.',
    category: 'studio_ai',
    billingMode: 'credits',
    priceUsd: 9,
    creditsCost: 15,
    enabled: true,
  },
  {
    id: 'studio_visual',
    labelFr: 'Studio Visuel (génération & retouche médias)',
    labelEn: 'Visual Studio (media generation & optimization)',
    descriptionFr: 'Création de visuels optimisés pour le web et les réseaux.',
    descriptionEn: 'Optimized visual assets created for web and social.',
    category: 'studio_ai',
    billingMode: 'credits',
    priceUsd: 15,
    creditsCost: 25,
    enabled: true,
  },
  {
    id: 'deep_image_xray',
    labelFr: 'Audit Rayons X Visuel approfondi',
    labelEn: 'Deep Visual X-Ray Audit',
    descriptionFr: 'Capture cloud mobile/bureau avec superposition pixel des problèmes.',
    descriptionEn: 'Cloud mobile/desktop capture with pixel-level issue overlays.',
    category: 'feature_addon',
    billingMode: 'included',
    priceUsd: 12,
    creditsCost: 10,
    enabled: true,
  },
  {
    id: 'whitelabel_report',
    labelFr: 'Export rapport PDF Marque Blanche',
    labelEn: 'White-label PDF Report Export',
    descriptionFr: 'Rapport exécutif prêt à envoyer au client avec votre identité visuelle.',
    descriptionEn: 'Executive client-ready report branded with your agency identity.',
    category: 'feature_addon',
    billingMode: 'included',
    priceUsd: 19,
    creditsCost: 20,
    enabled: true,
  },
];

export type BillingCycle = 'monthly' | 'annual';

const RATES_FROM_EUR: Record<string, number> = {
  EUR: 1,
  USD: 1.087,
  XOF: 655.957,
  XAF: 655.957,
  GBP: 0.855,
};

/**
 * Parses a price label such as "49 € / mois", "470 € / an", "19 $", "30 000 FCFA / mois"
 * into a numeric EUR amount. Returns 0 for free/empty/unparseable labels.
 */
export function parsePriceLabelToEur(rawLabel?: string): number {
  const clean = String(rawLabel || '').trim();
  if (!clean) return 0;
  if (/^0\s*(€|\$|eur|usd|xof|xaf|fcfa)?(\s*\/\s*(mois|mo|an|year|yr))?$/i.test(clean) || /gratuit|free/i.test(clean)) {
    return 0;
  }
  const numMatch = clean.replace(/\s+/g, '').replace(',', '.').match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return 0;
  const numeric = Number(numMatch[1]);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;

  if (/\$|usd/i.test(clean)) return numeric / RATES_FROM_EUR.USD;
  if (/fcfa|xof|xaf/i.test(clean)) return numeric / RATES_FROM_EUR.XOF;
  if (/£|gbp/i.test(clean)) return numeric / RATES_FROM_EUR.GBP;
  return numeric;
}

/**
 * Parses a price label into a numeric USD amount (rounded to 2 decimals).
 */
export function parsePriceLabelToUsd(rawLabel?: string): number {
  const eur = parsePriceLabelToEur(rawLabel);
  if (eur <= 0) return 0;
  return Number((eur * RATES_FROM_EUR.USD).toFixed(2));
}

const ZERO_DECIMAL_CURRENCIES = new Set([
  'XOF', 'XAF', 'XPF', 'JPY', 'KRW', 'VND', 'IDR', 'CLP', 'PYG', 'GNF',
  'UGX', 'TZS', 'RWF', 'BIF', 'NGN', 'CDF', 'MGA', 'IRR', 'IQD', 'LBP',
  'LAK', 'KHR', 'MMK', 'UZS',
]);

export function isZeroDecimalCurrency(code?: string): boolean {
  return ZERO_DECIMAL_CURRENCIES.has(String(code || '').trim().toUpperCase());
}

export function getRateFromEur(currencyCode?: string, customRates?: Record<string, number>): number {
  const code = String(currencyCode || 'EUR').trim().toUpperCase();
  if (customRates && typeof customRates[code] === 'number' && customRates[code] > 0) {
    return customRates[code];
  }
  return RATES_FROM_EUR[code] ?? 1;
}

export function fromUsdToCurrency(amountUsd: number, targetCurrency: string, usdToEurScale?: number, targetRateFromEur?: number): number {
  const usd = Number(amountUsd);
  if (!Number.isFinite(usd) || usd <= 0) return 0;
  const usdRate = usdToEurScale && usdToEurScale > 0 ? usdToEurScale : RATES_FROM_EUR.USD;
  const code = String(targetCurrency || 'USD').trim().toUpperCase();
  if (code === 'USD') return Number(usd.toFixed(2));
  const tgtRate = targetRateFromEur && targetRateFromEur > 0 ? targetRateFromEur : RATES_FROM_EUR[code] ?? 1;
  const converted = (usd / usdRate) * tgtRate;
  return isZeroDecimalCurrency(code) ? Math.round(converted) : Number(converted.toFixed(2));
}

export function toUsdFromCurrency(amount: number, sourceCurrency: string, usdRateFromEur?: number, sourceRateFromEur?: number): number {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const code = String(sourceCurrency || 'USD').trim().toUpperCase();
  if (code === 'USD') return Number(num.toFixed(2));
  const usdRate = usdRateFromEur && usdRateFromEur > 0 ? usdRateFromEur : RATES_FROM_EUR.USD;
  const srcRate = sourceRateFromEur && sourceRateFromEur > 0 ? sourceRateFromEur : RATES_FROM_EUR[code] ?? 1;
  if (!srcRate) return 0;
  return Number(((num / srcRate) * usdRate).toFixed(2));
}

export interface EffectivePlanPricing {
  cycle: BillingCycle;
  annualAvailable: boolean;
  discountPercent: number;
  monthlyEur: number;
  monthlyUsd: number;
  totalEur: number;
  totalUsd: number;
  monthlyEquivalentEur: number;
  monthlyEquivalentUsd: number;
  displayLabel: string;
  annualTotalLabel: string;
  savingsEur: number;
}

/**
 * Single source of truth for plan pricing across Landing, Pricing View, FeexPayModal and Server API.
 */
export function getEffectivePlanPricing(plan: PlanConfig | undefined, cycle: BillingCycle): EffectivePlanPricing {
  if (!plan || plan.code === 'free') {
    return {
      cycle,
      annualAvailable: true,
      discountPercent: 0,
      monthlyEur: 0,
      monthlyUsd: 0,
      totalEur: 0,
      totalUsd: 0,
      monthlyEquivalentEur: 0,
      monthlyEquivalentUsd: 0,
      displayLabel: cycle === 'annual' ? '0 € / an' : '0 € / mois',
      annualTotalLabel: '0 € / an',
      savingsEur: 0,
    };
  }

  const monthlyEur = parsePriceLabelToEur(plan.priceMonthlyLabel);
  const monthlyUsd = Number((monthlyEur * RATES_FROM_EUR.USD).toFixed(2));
  const annualAvailable = plan.annualBillingEnabled !== false;
  const rawDiscount =
    typeof plan.annualDiscountPercent === 'number' && Number.isFinite(plan.annualDiscountPercent)
      ? Math.max(0, Math.min(80, Math.round(plan.annualDiscountPercent)))
      : 20;

  const configuredAnnualEur = parsePriceLabelToEur(plan.priceAnnualLabel);
  const fallbackAnnualEur = monthlyEur > 0 ? Number((monthlyEur * 12 * (1 - rawDiscount / 100)).toFixed(2)) : 0;
  const annualTotalEur = configuredAnnualEur > 0 ? configuredAnnualEur : fallbackAnnualEur;
  const annualTotalUsd = Number((annualTotalEur * RATES_FROM_EUR.USD).toFixed(2));

  const effectiveDiscount =
    monthlyEur > 0 && annualTotalEur > 0 && annualTotalEur < monthlyEur * 12
      ? Math.round((1 - annualTotalEur / (monthlyEur * 12)) * 100)
      : rawDiscount;

  const annualTotalLabel =
    configuredAnnualEur > 0 && plan.priceAnnualLabel?.trim()
      ? plan.priceAnnualLabel.trim()
      : `${Math.round(annualTotalEur)} € / an`;

  const resolvedCycle: BillingCycle = cycle === 'annual' && annualAvailable ? 'annual' : 'monthly';
  const totalEur = resolvedCycle === 'annual' ? annualTotalEur : monthlyEur;
  const totalUsd = resolvedCycle === 'annual' ? annualTotalUsd : monthlyUsd;
  const monthlyEquivalentEur = resolvedCycle === 'annual' ? Number((annualTotalEur / 12).toFixed(2)) : monthlyEur;
  const monthlyEquivalentUsd = Number((monthlyEquivalentEur * RATES_FROM_EUR.USD).toFixed(2));
  const savingsEur = Math.max(0, Number((monthlyEur * 12 - annualTotalEur).toFixed(2)));

  return {
    cycle: resolvedCycle,
    annualAvailable,
    discountPercent: effectiveDiscount,
    monthlyEur,
    monthlyUsd,
    totalEur,
    totalUsd,
    monthlyEquivalentEur,
    monthlyEquivalentUsd,
    displayLabel: resolvedCycle === 'annual' ? annualTotalLabel : plan.priceMonthlyLabel,
    annualTotalLabel,
    savingsEur,
  };
}

/**
 * Returns admin-customized benefits if present, otherwise clean localized bullets generated from quotas.
 */
export function getPlanFeatures(plan: PlanConfig, lang: Lang): string[] {
  const custom = Array.isArray(plan.features)
    ? plan.features.map((f) => String(f || '').trim()).filter(Boolean)
    : [];
  if (custom.length > 0) return custom;

  const isFr = lang === 'fr';
  const items: string[] = [
    isFr
      ? `${plan.sitesLimit.toLocaleString('fr-FR')} site(s) connecté(s)`
      : `${plan.sitesLimit.toLocaleString('en-US')} connected site(s)`,
    isFr
      ? `${plan.eventsPerMonth.toLocaleString('fr-FR')} clics & visites / mois`
      : `${plan.eventsPerMonth.toLocaleString('en-US')} events & visits / mo`,
    isFr
      ? `${plan.crawlUrlsPerMonth.toLocaleString('fr-FR')} pages auditées / mois`
      : `${plan.crawlUrlsPerMonth.toLocaleString('en-US')} crawled pages / mo`,
    isFr
      ? `${plan.keywordsLimit.toLocaleString('fr-FR')} mots-clés suivis`
      : `${plan.keywordsLimit.toLocaleString('en-US')} tracked keywords`,
    isFr
      ? `${plan.creditsIncluded.toLocaleString('fr-FR')} Crédits Genuis / mois`
      : `${plan.creditsIncluded.toLocaleString('en-US')} Genuis Credits / mo`,
    isFr
      ? `${plan.storageB2Gb} Go de stockage médias`
      : `${plan.storageB2Gb} GB media storage`,
  ];

  if (plan.competitiveWatchEnabled !== false) {
    items.push(
      isFr
        ? `Veille concurrentielle (${plan.competitorsLimit ?? 5} concurrents)`
        : `Competitor watch (${plan.competitorsLimit ?? 5} competitors)`
    );
  }
  if (plan.autoSemanticInjectionEnabled) {
    items.push(
      isFr
        ? `Auto-injection sécurisée (${plan.autoInjectionMonthlyLimit ?? 10} / mois)`
        : `Safe auto-injection (${plan.autoInjectionMonthlyLimit ?? 10} / mo)`
    );
  } else if (plan.manualSemanticInjectionEnabled) {
    items.push(isFr ? 'Réparation & injection assistée en 1 clic' : '1-click assisted repair & injection');
  } else {
    items.push(isFr ? 'Audit & suivi de base' : 'Core audit & tracking');
  }
  if (plan.code === 'agency') {
    items.push(isFr ? 'Portail marque blanche multi-clients' : 'Multi-client white-label portal');
  }
  return items;
}

export const DEFAULT_PRICING_MATRIX: DynamicPricingMatrixConfig = {
  fixCategories: [
    { category: 'title_meta', labelFr: 'Titres & Descriptions Google', labelEn: 'Titles & Meta Descriptions', aiCreditsBase: 10, aiVisualExtraCredits: 10, expertUsdBase: 19, enabled: true },
    { category: 'canonical_index', labelFr: 'Canonique & Indexation', labelEn: 'Canonical & Indexing', aiCreditsBase: 8, aiVisualExtraCredits: 10, expertUsdBase: 29, enabled: true },
    { category: 'structured_data', labelFr: 'Données structurées (JSON-LD)', labelEn: 'Structured Data (JSON-LD)', aiCreditsBase: 12, aiVisualExtraCredits: 10, expertUsdBase: 29, enabled: true },
    { category: 'images_media', labelFr: 'Images, ALT & Compression', labelEn: 'Images, ALT & Compression', aiCreditsBase: 10, aiVisualExtraCredits: 10, expertUsdBase: 24, enabled: true },
    { category: 'crawl_redirects', labelFr: 'Crawl, Sitemap & Redirections', labelEn: 'Crawl, Sitemap & Redirects', aiCreditsBase: 12, aiVisualExtraCredits: 10, expertUsdBase: 39, enabled: true },
    { category: 'security_headers', labelFr: 'Sécurité HTTPS & En-têtes', labelEn: 'HTTPS Security & Headers', aiCreditsBase: 10, aiVisualExtraCredits: 10, expertUsdBase: 39, enabled: true },
    { category: 'core_web_vitals', labelFr: 'Vitesse & Core Web Vitals', labelEn: 'Speed & Core Web Vitals', aiCreditsBase: 14, aiVisualExtraCredits: 10, expertUsdBase: 49, enabled: true },
    { category: 'content_links', labelFr: 'Contenu & Maillage interne', labelEn: 'Content & Internal Linking', aiCreditsBase: 14, aiVisualExtraCredits: 10, expertUsdBase: 35, enabled: true },
  ],
  severityBonusAi: { critical: 6, warning: 3, info: 0 },
  severityBonusExpertUsd: { critical: 12, warning: 5, info: 0 },
  serverActionSurchargeUsd: 0,
  batchDiscountThreshold: 5,
  batchDiscountPercent: 15,
  agencyWholesaleDiscountPercent: 20,
  globalPromoPercent: 0,
  globalPromoLabel: '',
  actionCosts: [
    { id: 'keyword_analysis', labelFr: 'Analyse mot-clé Genuis Keyword', labelEn: 'Genuis Keyword analysis', descriptionFr: 'Analyse d’intention, difficulté, tendance et opportunités SERP.', creditsCost: 2, freeIncluded: true, enabled: true },
    { id: 'semantic_injection', labelFr: 'Injection veille concurrentielle', labelEn: 'Competitive watch injection', descriptionFr: 'Génération et placement de section SEO prête à publier.', creditsCost: 8, freeIncluded: false, enabled: true },
    { id: 'media_generation', labelFr: 'Génération / retouche image Studio', labelEn: 'Studio image generation', descriptionFr: 'Création de visuel optimisé web avec texte alternatif.', creditsCost: 25, freeIncluded: false, enabled: true },
    { id: 'article_draft', labelFr: 'Rédaction article SEO complet', labelEn: 'Full SEO article draft', descriptionFr: 'Plan H1/H2/H3, FAQ et brouillon prêt à relire.', creditsCost: 18, freeIncluded: false, enabled: true },
    { id: 'audio_transcription', labelFr: 'Transcription audio / vidéo', labelEn: 'Audio / video transcription', descriptionFr: 'Sous-titres et résumé exploitable en FAQ SEO.', creditsCost: 12, freeIncluded: false, enabled: true },
    { id: 'deep_xray_audit', labelFr: 'Audit Rayons X visuel approfondi', labelEn: 'Deep Visual X-Ray audit', descriptionFr: 'Capture mobile/desktop avec repérage visuel des erreurs.', creditsCost: 10, freeIncluded: true, enabled: true },
    { id: 'whitelabel_pdf', labelFr: 'Export PDF Marque Blanche', labelEn: 'White-label PDF export', descriptionFr: 'Rapport client brandé avec le logo de l’agence.', creditsCost: 20, freeIncluded: false, enabled: true },
    { id: 'live_url_verify', labelFr: 'Revérification URL en direct', labelEn: 'Live URL verification', descriptionFr: 'Test immédiat des balises et en-têtes en production.', creditsCost: 0, freeIncluded: true, enabled: true },
  ],
  updatedAt: new Date(0).toISOString(),
};

export function mergePricingMatrix(raw?: Partial<DynamicPricingMatrixConfig> | null): DynamicPricingMatrixConfig {
  const incomingCats = Array.isArray(raw?.fixCategories) ? raw!.fixCategories : [];
  const catMap = new Map(incomingCats.map((c) => [c.category, c]));
  const fixCategories = DEFAULT_PRICING_MATRIX.fixCategories.map((def) => {
    const found = catMap.get(def.category);
    if (!found) return { ...def };
    return {
      ...def,
      labelFr: typeof found.labelFr === 'string' && found.labelFr.trim() ? found.labelFr.trim() : def.labelFr,
      labelEn: typeof found.labelEn === 'string' && found.labelEn.trim() ? found.labelEn.trim() : def.labelEn,
      aiCreditsBase: Number.isFinite(found.aiCreditsBase) ? Math.max(0, Math.round(found.aiCreditsBase)) : def.aiCreditsBase,
      aiVisualExtraCredits: Number.isFinite(found.aiVisualExtraCredits) ? Math.max(0, Math.round(found.aiVisualExtraCredits)) : def.aiVisualExtraCredits,
      expertUsdBase: Number.isFinite(found.expertUsdBase) ? Math.max(0, Number(found.expertUsdBase.toFixed(2))) : def.expertUsdBase,
      enabled: found.enabled !== false,
    };
  });

  const incomingActions = Array.isArray(raw?.actionCosts) ? raw!.actionCosts : [];
  const actionMap = new Map(incomingActions.map((a) => [a.id, a]));
  const actionCosts = DEFAULT_PRICING_MATRIX.actionCosts.map((def) => {
    const found = actionMap.get(def.id);
    if (!found) return { ...def };
    return {
      ...def,
      labelFr: typeof found.labelFr === 'string' && found.labelFr.trim() ? found.labelFr.trim() : def.labelFr,
      labelEn: typeof found.labelEn === 'string' && found.labelEn.trim() ? found.labelEn.trim() : def.labelEn,
      descriptionFr: typeof found.descriptionFr === 'string' ? found.descriptionFr.trim() : def.descriptionFr,
      creditsCost: Number.isFinite(found.creditsCost) ? Math.max(0, Math.round(found.creditsCost)) : def.creditsCost,
      freeIncluded: Boolean(found.freeIncluded),
      enabled: found.enabled !== false,
    };
  });

  return {
    fixCategories,
    severityBonusAi: {
      critical: Number.isFinite(raw?.severityBonusAi?.critical) ? Math.max(0, Math.round(raw!.severityBonusAi!.critical)) : DEFAULT_PRICING_MATRIX.severityBonusAi.critical,
      warning: Number.isFinite(raw?.severityBonusAi?.warning) ? Math.max(0, Math.round(raw!.severityBonusAi!.warning)) : DEFAULT_PRICING_MATRIX.severityBonusAi.warning,
      info: Number.isFinite(raw?.severityBonusAi?.info) ? Math.max(0, Math.round(raw!.severityBonusAi!.info)) : DEFAULT_PRICING_MATRIX.severityBonusAi.info,
    },
    severityBonusExpertUsd: {
      critical: Number.isFinite(raw?.severityBonusExpertUsd?.critical) ? Math.max(0, Number(raw!.severityBonusExpertUsd!.critical.toFixed(2))) : DEFAULT_PRICING_MATRIX.severityBonusExpertUsd.critical,
      warning: Number.isFinite(raw?.severityBonusExpertUsd?.warning) ? Math.max(0, Number(raw!.severityBonusExpertUsd!.warning.toFixed(2))) : DEFAULT_PRICING_MATRIX.severityBonusExpertUsd.warning,
      info: Number.isFinite(raw?.severityBonusExpertUsd?.info) ? Math.max(0, Number(raw!.severityBonusExpertUsd!.info.toFixed(2))) : DEFAULT_PRICING_MATRIX.severityBonusExpertUsd.info,
    },
    serverActionSurchargeUsd: Number.isFinite(raw?.serverActionSurchargeUsd) ? Math.max(0, Number(raw!.serverActionSurchargeUsd!.toFixed(2))) : 0,
    batchDiscountThreshold: Number.isFinite(raw?.batchDiscountThreshold) ? Math.max(2, Math.min(50, Math.round(raw!.batchDiscountThreshold!))) : 5,
    batchDiscountPercent: Number.isFinite(raw?.batchDiscountPercent) ? Math.max(0, Math.min(70, Math.round(raw!.batchDiscountPercent!))) : 15,
    agencyWholesaleDiscountPercent: Number.isFinite(raw?.agencyWholesaleDiscountPercent) ? Math.max(0, Math.min(70, Math.round(raw!.agencyWholesaleDiscountPercent!))) : 20,
    globalPromoPercent: Number.isFinite(raw?.globalPromoPercent) ? Math.max(0, Math.min(70, Math.round(raw!.globalPromoPercent!))) : 0,
    globalPromoLabel: typeof raw?.globalPromoLabel === 'string' ? raw.globalPromoLabel.trim().slice(0, 60) : '',
    actionCosts,
    updatedAt: raw?.updatedAt || new Date().toISOString(),
  };
}

export function applyQuoteDiscounts(params: {
  subtotalUsd: number;
  itemsCount: number;
  matrix?: DynamicPricingMatrixConfig | null;
  isAgency?: boolean;
}): {
  subtotalUsd: number;
  batchDiscountPct: number;
  agencyDiscountPct: number;
  promoDiscountPct: number;
  totalDiscountPct: number;
  finalUsd: number;
} {
  const m = mergePricingMatrix(params.matrix);
  const batchDiscountPct = params.itemsCount >= m.batchDiscountThreshold ? m.batchDiscountPercent : 0;
  const agencyDiscountPct = params.isAgency ? m.agencyWholesaleDiscountPercent : 0;
  const promoDiscountPct = m.globalPromoPercent > 0 ? m.globalPromoPercent : 0;
  const totalDiscountPct = Math.min(75, Math.max(batchDiscountPct, promoDiscountPct) + agencyDiscountPct);
  const finalUsd = Math.max(0, Number((params.subtotalUsd * (1 - totalDiscountPct / 100)).toFixed(2)));
  return {
    subtotalUsd: Number(params.subtotalUsd.toFixed(2)),
    batchDiscountPct,
    agencyDiscountPct,
    promoDiscountPct,
    totalDiscountPct,
    finalUsd,
  };
}
