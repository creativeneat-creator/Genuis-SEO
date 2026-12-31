import type {
  Lang,
  PlanCode,
  PlanFeatureAllocation,
  PlanFeatureBadge,
  PlanFeatureCatalogItem,
  PlanFeatureCategory,
  PlanFeatureEntitlement,
  PlanFeatureType,
} from './types';

export const PLAN_ORDER: PlanCode[] = ['free', 'starter', 'professional', 'agency'];

export const PLAN_FEATURE_CATEGORIES: Array<{
  id: PlanFeatureCategory;
  labelFr: string;
  labelEn: string;
}> = [
  { id: 'audit', labelFr: 'Audit & Technique', labelEn: 'Audit & Technical' },
  { id: 'analytics', labelFr: 'Analytics & Search Control', labelEn: 'Analytics & Search Control' },
  { id: 'content', labelFr: 'Contenu & Injection', labelEn: 'Content & Injection' },
  { id: 'watch', labelFr: 'Veille & Concurrence', labelEn: 'Watch & Competitors' },
  { id: 'integrations', labelFr: 'WordPress & Extension', labelEn: 'WordPress & Extension' },
  { id: 'agency', labelFr: 'Agence & Marque blanche', labelEn: 'Agency & White-label' },
  { id: 'ecosystem', labelFr: 'Écosystème Genuis Box', labelEn: 'Genuis Box Ecosystem' },
  { id: 'support', labelFr: 'Support & Sécurité', labelEn: 'Support & Security' },
];

export const PLAN_FEATURE_TYPES: Array<{
  id: PlanFeatureType;
  labelFr: string;
  labelEn: string;
}> = [
  { id: 'boolean', labelFr: 'Incluse / Non', labelEn: 'Included / No' },
  { id: 'quota', labelFr: 'Quota chiffré', labelEn: 'Numeric quota' },
  { id: 'tier', labelFr: 'Niveau / Palier', labelEn: 'Tier / Level' },
  { id: 'credits', labelFr: 'Déblocable en crédits', labelEn: 'Credit unlock' },
  { id: 'teaser', labelFr: 'Essai découverte', labelEn: 'Teaser trial' },
];

export const PLAN_FEATURE_BADGES: Array<{
  id: PlanFeatureBadge;
  labelFr: string;
  labelEn: string;
}> = [
  { id: 'none', labelFr: 'Aucun', labelEn: 'None' },
  { id: 'new', labelFr: 'Nouveau', labelEn: 'New' },
  { id: 'popular', labelFr: 'Populaire', labelEn: 'Popular' },
  { id: 'exclusive', labelFr: 'Exclusif', labelEn: 'Exclusive' },
  { id: 'partner', labelFr: 'Partenaire', labelEn: 'Partner' },
  { id: 'beta', labelFr: 'Bêta', labelEn: 'Beta' },
  { id: 'soon', labelFr: 'Bientôt', labelEn: 'Soon' },
];

export function sanitizeFeatureKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

export function getFeatureCategoryLabel(category: PlanFeatureCategory, lang: Lang): string {
  const found = PLAN_FEATURE_CATEGORIES.find((c) => c.id === category);
  return found ? (lang === 'fr' ? found.labelFr : found.labelEn) : category;
}

export function getFeatureBadgeLabel(badge: PlanFeatureBadge | undefined, lang: Lang): string {
  if (!badge || badge === 'none') return '';
  const found = PLAN_FEATURE_BADGES.find((b) => b.id === badge);
  return found ? (lang === 'fr' ? found.labelFr : found.labelEn) : '';
}

export function isFeaturePromoActive(item: PlanFeatureCatalogItem, nowMs = Date.now()): boolean {
  if (!item.promoStartsAt && !item.promoEndsAt) return false;
  if (item.promoStartsAt) {
    const start = Date.parse(item.promoStartsAt);
    if (Number.isFinite(start) && nowMs < start) return false;
  }
  if (item.promoEndsAt) {
    const endRaw = item.promoEndsAt.length === 10 ? `${item.promoEndsAt}T23:59:59.999Z` : item.promoEndsAt;
    const end = Date.parse(endRaw);
    if (Number.isFinite(end) && nowMs > end) return false;
  }
  return Boolean(item.promoLabelFr || item.promoLabelEn || item.promoEndsAt);
}

function allocBool(enabled: boolean, creditsCost?: number, addonPriceUsd?: number): PlanFeatureAllocation {
  return {
    enabled,
    ...(creditsCost && creditsCost > 0 ? { creditsCost } : {}),
    ...(addonPriceUsd && addonPriceUsd > 0 ? { addonPriceUsd } : {}),
  };
}

function allocQuota(
  limit: number,
  options?: { unlimited?: boolean; enabled?: boolean; creditsCost?: number }
): PlanFeatureAllocation {
  return {
    enabled: options?.enabled ?? (options?.unlimited ? true : limit > 0),
    limit,
    ...(options?.unlimited ? { unlimited: true } : {}),
    ...(options?.creditsCost ? { creditsCost: options.creditsCost } : {}),
  };
}

function allocTier(enabled: boolean, tierValue: string): PlanFeatureAllocation {
  return { enabled, tierValue };
}

function allocTeaser(limit: number, enabled = true): PlanFeatureAllocation {
  return { enabled, limit };
}

function allocCredits(creditsCost: number, included = false): PlanFeatureAllocation {
  return { enabled: included, creditsCost };
}

export interface FeaturePackPreset {
  id: string;
  labelFr: string;
  labelEn: string;
  descriptionFr: string;
  descriptionEn: string;
  patch: Array<{
    key: string;
    allocations: Partial<Record<PlanCode, PlanFeatureAllocation>>;
    badge?: PlanFeatureBadge;
  }>;
}

export const PLAN_FEATURE_PACKS: FeaturePackPreset[] = [
  {
    id: 'growth_pack',
    labelFr: 'Pack Croissance',
    labelEn: 'Growth Pack',
    descriptionFr: 'Renforce les quotas Starter & Pro sur la veille, l’audit et l’auto-correction.',
    descriptionEn: 'Boosts Starter & Pro quotas across watch, audits, and auto-fixes.',
    patch: [
      {
        key: 'auto_semantic_injection',
        allocations: {
          starter: allocTeaser(5, true),
          professional: allocQuota(60),
          agency: allocQuota(250),
        },
      },
      {
        key: 'competitive_watch',
        allocations: {
          free: allocTeaser(1, true),
          starter: allocBool(true),
          professional: allocBool(true),
          agency: allocBool(true),
        },
      },
      {
        key: 'competitors_tracked',
        allocations: {
          starter: allocQuota(8),
          professional: allocQuota(25),
          agency: allocQuota(100),
        },
      },
    ],
  },
  {
    id: 'agency_pro_pack',
    labelFr: 'Pack Agence Pro',
    labelEn: 'Agency Pro Pack',
    descriptionFr: 'Active la marque blanche, le portail client, les devis et le support dédié sur Agence.',
    descriptionEn: 'Enables white-label, client portal, quotes, and dedicated support on Agency.',
    patch: [
      {
        key: 'agency_white_label',
        badge: 'exclusive',
        allocations: {
          agency: allocBool(true),
        },
      },
      {
        key: 'agency_client_portal',
        allocations: {
          professional: allocTeaser(2, true),
          agency: allocBool(true),
        },
      },
      {
        key: 'agency_quotes_invoices',
        allocations: {
          agency: allocBool(true),
        },
      },
      {
        key: 'support_sla',
        allocations: {
          agency: allocTier(true, 'Dédié 24/7'),
        },
      },
    ],
  },
  {
    id: 'genuis_box_ecosystem',
    labelFr: 'Pack Écosystème Genuis Box',
    labelEn: 'Genuis Box Ecosystem Pack',
    descriptionFr: 'Met en avant WhatsAds, Geniis et l’extension navigateur sur tous les forfaits.',
    descriptionEn: 'Highlights WhatsAds, Geniis, and the browser extension across plans.',
    patch: [
      {
        key: 'whatsads_integration',
        badge: 'partner',
        allocations: {
          free: allocBool(true),
          starter: allocBool(true),
          professional: allocBool(true),
          agency: allocBool(true),
        },
      },
      {
        key: 'geniis_ai_agents',
        badge: 'partner',
        allocations: {
          free: allocTeaser(2, true),
          starter: allocBool(true),
          professional: allocBool(true),
          agency: allocBool(true),
        },
      },
      {
        key: 'browser_extension',
        badge: 'new',
        allocations: {
          free: allocBool(true),
          starter: allocBool(true),
          professional: allocBool(true),
          agency: allocBool(true),
        },
      },
    ],
  },
];

export function buildDefaultPlanFeatureCatalog(): PlanFeatureCatalogItem[] {
  const now = new Date().toISOString();
  const raw: Array<Omit<PlanFeatureCatalogItem, 'id' | 'order' | 'createdAt' | 'updatedAt' | 'source'>> = [
    {
      key: 'audit_xray_cwv',
      category: 'audit',
      type: 'tier',
      labelFr: 'Audit X-Ray & Core Web Vitals',
      labelEn: 'X-Ray Audit & Core Web Vitals',
      descriptionFr: 'Diagnostic conforme Google Search Central et API officielle PageSpeed v5.',
      descriptionEn: 'Google Search Central compliant diagnostics and official PageSpeed v5 API.',
      tierOptionsFr: ['Essentiel', 'Complet', 'Avancé + Historique', 'Multi-sites'],
      tierOptionsEn: ['Essential', 'Full', 'Advanced + History', 'Multi-site'],
      badge: 'popular',
      estimatedUnitCostUsd: 0.4,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocTier(true, 'Essentiel'),
        starter: allocTier(true, 'Complet'),
        professional: allocTier(true, 'Avancé + Historique'),
        agency: allocTier(true, 'Multi-sites'),
      },
    },
    {
      key: 'crawl_urls_monthly',
      category: 'audit',
      type: 'quota',
      labelFr: 'Pages crawlées / mois',
      labelEn: 'Crawled pages / month',
      descriptionFr: 'Nombre d’URL analysées en profondeur chaque mois.',
      descriptionEn: 'Maximum URLs deeply crawled each month.',
      unitFr: 'pages',
      unitEn: 'pages',
      badge: 'none',
      estimatedUnitCostUsd: 0.8,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocQuota(100),
        starter: allocQuota(1500),
        professional: allocQuota(10000),
        agency: allocQuota(50000),
      },
    },
    {
      key: 'web_kit_auto',
      category: 'audit',
      type: 'boolean',
      labelFr: 'Kit Web & pages légales automatiques',
      labelEn: 'Automatic Web Kit & legal pages',
      descriptionFr: 'Contact, Mentions légales, Confidentialité, Sitemap XML et robots.txt.',
      descriptionEn: 'Contact, Legal Notice, Privacy Policy, XML Sitemap, and robots.txt.',
      badge: 'none',
      estimatedUnitCostUsd: 0.1,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocBool(true),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'analytics_cookieless',
      category: 'analytics',
      type: 'boolean',
      labelFr: 'Genuis Analytics sans cookie intrusif',
      labelEn: 'Cookie-free Genuis Analytics',
      descriptionFr: 'Mesure légère respectueuse de la vie privée avec masquage IP.',
      descriptionEn: 'Lightweight privacy-first analytics with IP masking.',
      badge: 'popular',
      estimatedUnitCostUsd: 0.5,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocBool(true),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'search_control_multi',
      category: 'analytics',
      type: 'tier',
      labelFr: 'Search Control multi-sources',
      labelEn: 'Multi-source Search Control',
      descriptionFr: 'Centralisation GSC, GA4, Bing Webmaster et Yandex.',
      descriptionEn: 'Centralized GSC, GA4, Bing Webmaster, and Yandex.',
      tierOptionsFr: ['GSC / CSV', 'GSC + GA4', 'Toutes sources'],
      tierOptionsEn: ['GSC / CSV', 'GSC + GA4', 'All sources'],
      badge: 'none',
      estimatedUnitCostUsd: 0.3,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocTier(true, 'GSC / CSV'),
        starter: allocTier(true, 'GSC + GA4'),
        professional: allocTier(true, 'Toutes sources'),
        agency: allocTier(true, 'Toutes sources'),
      },
    },
    {
      key: 'audience_comparator',
      category: 'analytics',
      type: 'boolean',
      labelFr: 'Comparateur de périodes & canaux',
      labelEn: 'Period & channel comparator',
      descriptionFr: 'Analyse croisée d’audience, pages et conversions.',
      descriptionEn: 'Cross-analysis of audience, pages, and conversions.',
      badge: 'none',
      estimatedUnitCostUsd: 0.2,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocBool(false, 15),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'manual_semantic_injection',
      category: 'content',
      type: 'boolean',
      labelFr: 'Correction sémantique manuelle (1 clic)',
      labelEn: 'One-click manual semantic fixes',
      descriptionFr: 'Injection sécurisée de balises H2, FAQ structurées et méta.',
      descriptionEn: 'Safe injection of H2 sections, structured FAQs, and meta tags.',
      badge: 'none',
      linkedFlagKey: 'semanticInjectionManual',
      estimatedUnitCostUsd: 0.5,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocTeaser(2, true),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'auto_semantic_injection',
      category: 'content',
      type: 'quota',
      labelFr: 'Auto-correction sémantique sécurisée',
      labelEn: 'Safe automated semantic fixes',
      descriptionFr: 'Publication contrôlée avec garde-fous anti-régression SEO.',
      descriptionEn: 'Controlled publishing with anti-regression SEO safeguards.',
      unitFr: 'inj./mois',
      unitEn: 'fixes/mo',
      badge: 'new',
      linkedFlagKey: 'semanticInjectionAuto',
      estimatedUnitCostUsd: 2.0,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocQuota(0, { enabled: false, creditsCost: 25 }),
        starter: allocQuota(0, { enabled: false, creditsCost: 20 }),
        professional: allocQuota(30),
        agency: allocQuota(120),
      },
    },
    {
      key: 'ai_copilot_assistant',
      category: 'content',
      type: 'credits',
      labelFr: 'Copilote SEO & briefs éditoriaux IA',
      labelEn: 'SEO Copilot & editorial AI briefs',
      descriptionFr: 'Plans d’articles, réécriture méta et diagnostic guidé.',
      descriptionEn: 'Article outlines, meta rewrites, and guided diagnostics.',
      badge: 'popular',
      estimatedUnitCostUsd: 1.5,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocCredits(15, false),
        starter: allocCredits(10, true),
        professional: allocCredits(5, true),
        agency: allocCredits(0, true),
      },
    },
    {
      key: 'competitive_watch',
      category: 'watch',
      type: 'boolean',
      labelFr: 'Veille concurrentielle automatisée',
      labelEn: 'Automated competitive watch',
      descriptionFr: 'Détection des évolutions techniques et éditoriales de vos rivaux.',
      descriptionEn: 'Detects technical and content shifts from your rivals.',
      badge: 'none',
      linkedFlagKey: 'competitiveWatchAuto',
      estimatedUnitCostUsd: 1.2,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocBool(false, 20),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'competitors_tracked',
      category: 'watch',
      type: 'quota',
      labelFr: 'Concurrents suivis',
      labelEn: 'Tracked competitors',
      unitFr: 'domaines',
      unitEn: 'domains',
      badge: 'none',
      estimatedUnitCostUsd: 0.3,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocQuota(2),
        starter: allocQuota(5),
        professional: allocQuota(15),
        agency: allocQuota(50),
      },
    },
    {
      key: 'wordpress_plugin',
      category: 'integrations',
      type: 'boolean',
      labelFr: 'Plugin WordPress sécurisé',
      labelEn: 'Secure WordPress plugin',
      descriptionFr: 'Connexion certifiée, plan de site XML et synchronisation sans casser le thème.',
      descriptionEn: 'Verified connection, XML sitemap, and theme-safe sync.',
      badge: 'none',
      estimatedUnitCostUsd: 0.2,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocBool(true),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'browser_extension',
      category: 'integrations',
      type: 'boolean',
      labelFr: 'Extension Chrome, Edge, Brave & Firefox',
      labelEn: 'Chrome, Edge, Brave & Firefox extension',
      descriptionFr: 'Audit X-Ray instantané en un clic sur n’importe quel site visité.',
      descriptionEn: 'Instant one-click X-Ray audit on any visited website.',
      badge: 'new',
      estimatedUnitCostUsd: 0.1,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocBool(true),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'data_exports',
      category: 'integrations',
      type: 'tier',
      labelFr: 'Exports & rapports',
      labelEn: 'Exports & reports',
      tierOptionsFr: ['JSON', 'CSV / JSON', 'CSV / JSON / PDF'],
      tierOptionsEn: ['JSON', 'CSV / JSON', 'CSV / JSON / PDF'],
      badge: 'none',
      estimatedUnitCostUsd: 0.1,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocTier(true, 'JSON'),
        starter: allocTier(true, 'CSV / JSON'),
        professional: allocTier(true, 'CSV / JSON / PDF'),
        agency: allocTier(true, 'CSV / JSON / PDF'),
      },
    },
    {
      key: 'agency_white_label',
      category: 'agency',
      type: 'boolean',
      labelFr: 'Espace Agence marque blanche',
      labelEn: 'White-label Agency workspace',
      descriptionFr: 'Logo, nom, couleurs personnalisées et domaines dédiés.',
      descriptionEn: 'Custom logo, brand name, colors, and dedicated domains.',
      badge: 'exclusive',
      linkedFlagKey: 'agencyWhiteLabelBeta',
      estimatedUnitCostUsd: 4.0,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocBool(false),
        starter: allocBool(false),
        professional: allocBool(false, undefined, 29),
        agency: allocBool(true),
      },
    },
    {
      key: 'agency_client_portal',
      category: 'agency',
      type: 'boolean',
      labelFr: 'Portail client partagé',
      labelEn: 'Shared client portal',
      descriptionFr: 'Lien sécurisé de suivi en lecture seule pour vos clients finaux.',
      descriptionEn: 'Secure read-only progress link for your end clients.',
      badge: 'none',
      estimatedUnitCostUsd: 1.5,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocBool(false),
        starter: allocBool(false),
        professional: allocTeaser(1, true),
        agency: allocBool(true),
      },
    },
    {
      key: 'agency_quotes_invoices',
      category: 'agency',
      type: 'boolean',
      labelFr: 'Gestion clients, devis & factures',
      labelEn: 'Clients, quotes & invoicing',
      descriptionFr: 'Facturation multi-devises et suivi commercial intégré.',
      descriptionEn: 'Multi-currency invoicing and built-in client billing.',
      badge: 'none',
      estimatedUnitCostUsd: 1.0,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocBool(false),
        starter: allocBool(false),
        professional: allocBool(false),
        agency: allocBool(true),
      },
    },
    {
      key: 'whatsads_integration',
      category: 'ecosystem',
      type: 'boolean',
      labelFr: 'Accès direct WhatsAds (boost ventes & vues)',
      labelEn: 'Direct WhatsAds access (sales & reach)',
      descriptionFr: 'Lancez des campagnes locales et internationales dès 2,5 FCFA/vue.',
      descriptionEn: 'Launch local and global campaigns from 2.5 FCFA/view.',
      badge: 'partner',
      linkedFlagKey: 'whatsadsAutoPull6h',
      estimatedUnitCostUsd: 0,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocBool(true),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'geniis_ai_agents',
      category: 'ecosystem',
      type: 'boolean',
      labelFr: 'Accès Geniis (employés IA par métier)',
      labelEn: 'Geniis access (AI employees by role)',
      descriptionFr: 'Créez des agents IA qualifiés avec contrôle humain sur les actions sensibles.',
      descriptionEn: 'Create qualified AI agents with human approval on sensitive actions.',
      badge: 'partner',
      linkedFlagKey: 'geniisAgentToolGateway',
      estimatedUnitCostUsd: 0,
      grandfatherExisting: true,
      showOnCard: true,
      showInComparison: true,
      allocations: {
        free: allocTeaser(1, true),
        starter: allocBool(true),
        professional: allocBool(true),
        agency: allocBool(true),
      },
    },
    {
      key: 'support_sla',
      category: 'support',
      type: 'tier',
      labelFr: 'Support & accompagnement',
      labelEn: 'Support & onboarding',
      tierOptionsFr: ['Communauté', 'E-mail 48h', 'Prioritaire 12h', 'Dédié 24/7'],
      tierOptionsEn: ['Community', 'Email 48h', 'Priority 12h', 'Dedicated 24/7'],
      badge: 'none',
      estimatedUnitCostUsd: 2.0,
      grandfatherExisting: true,
      showOnCard: false,
      showInComparison: true,
      allocations: {
        free: allocTier(true, 'Communauté'),
        starter: allocTier(true, 'E-mail 48h'),
        professional: allocTier(true, 'Prioritaire 12h'),
        agency: allocTier(true, 'Dédié 24/7'),
      },
    },
  ];

  return raw.map((item, idx) => ({
    id: `pf_${item.key}`,
    ...item,
    order: idx + 1,
    source: 'system',
    createdAt: now,
    updatedAt: now,
  }));
}

export function formatFeatureAllocation(
  item: PlanFeatureCatalogItem,
  alloc: PlanFeatureAllocation | undefined,
  lang: Lang
): { text: string; muted: boolean; accent?: 'teal' | 'amber' | 'indigo' } {
  const isFr = lang === 'fr';
  if (!alloc) {
    return { text: '—', muted: true };
  }
  const unit = isFr ? item.unitFr || '' : item.unitEn || item.unitFr || '';
  if (item.type === 'credits') {
    if (alloc.enabled && (!alloc.creditsCost || alloc.creditsCost === 0)) {
      return { text: isFr ? 'Inclus' : 'Included', muted: false, accent: 'teal' };
    }
    if (alloc.creditsCost && alloc.creditsCost > 0) {
      return {
        text: alloc.enabled
          ? `${alloc.creditsCost} ${isFr ? 'cr./action' : 'cr./action'}`
          : `${alloc.creditsCost} cr.`,
        muted: !alloc.enabled,
        accent: 'indigo',
      };
    }
    return { text: alloc.enabled ? (isFr ? 'Inclus' : 'Included') : '—', muted: !alloc.enabled };
  }
  if (item.type === 'teaser') {
    if (alloc.enabled && alloc.limit && alloc.limit > 0) {
      return {
        text: isFr ? `Essai ${alloc.limit}/mois` : `Trial ${alloc.limit}/mo`,
        muted: false,
        accent: 'amber',
      };
    }
    return alloc.enabled
      ? { text: isFr ? 'Inclus' : 'Included', muted: false, accent: 'teal' }
      : { text: '—', muted: true };
  }
  if (item.type === 'quota') {
    if (alloc.unlimited) {
      return { text: isFr ? 'Illimité' : 'Unlimited', muted: false, accent: 'teal' };
    }
    if (alloc.enabled && typeof alloc.limit === 'number' && alloc.limit > 0) {
      return {
        text: `${alloc.limit.toLocaleString(isFr ? 'fr-FR' : 'en-US')}${unit ? ` ${unit}` : ''}`,
        muted: false,
      };
    }
    if (alloc.creditsCost && alloc.creditsCost > 0) {
      return { text: `${alloc.creditsCost} cr.`, muted: true, accent: 'indigo' };
    }
    if (alloc.addonPriceUsd && alloc.addonPriceUsd > 0) {
      return { text: `+$${alloc.addonPriceUsd}/${isFr ? 'mois' : 'mo'}`, muted: true, accent: 'amber' };
    }
    return { text: '—', muted: true };
  }
  if (item.type === 'tier') {
    if (!alloc.enabled) return { text: '—', muted: true };
    return { text: alloc.tierValue || (isFr ? 'Inclus' : 'Included'), muted: false };
  }
  // boolean
  if (alloc.enabled) {
    return { text: isFr ? 'Inclus' : 'Included', muted: false, accent: 'teal' };
  }
  if (alloc.addonPriceUsd && alloc.addonPriceUsd > 0) {
    return { text: `+$${alloc.addonPriceUsd}/${isFr ? 'mois' : 'mo'}`, muted: true, accent: 'amber' };
  }
  if (alloc.creditsCost && alloc.creditsCost > 0) {
    return { text: `${alloc.creditsCost} cr.`, muted: true, accent: 'indigo' };
  }
  return { text: '—', muted: true };
}

export function getCardHighlightsForPlan(
  catalog: PlanFeatureCatalogItem[],
  planCode: PlanCode,
  lang: Lang,
  maxItems = 6
): Array<{ id: string; text: string; badgeLabel: string; promoLabel: string }> {
  const isFr = lang === 'fr';
  const sorted = [...catalog]
    .filter((f) => !f.archived && f.showOnCard)
    .sort((a, b) => a.order - b.order);

  const out: Array<{ id: string; text: string; badgeLabel: string; promoLabel: string }> = [];
  for (const item of sorted) {
    const alloc = item.allocations?.[planCode];
    if (!alloc?.enabled && !(item.type === 'credits' && alloc?.creditsCost && alloc.enabled)) {
      continue;
    }
    const baseLabel = isFr ? item.labelFr : item.labelEn || item.labelFr;
    const formatted = formatFeatureAllocation(item, alloc, lang);
    const text =
      item.type === 'boolean'
        ? baseLabel
        : `${baseLabel} (${formatted.text})`;
    const promoLabel = isFeaturePromoActive(item)
      ? (isFr ? item.promoLabelFr : item.promoLabelEn || item.promoLabelFr) || ''
      : '';
    out.push({
      id: item.id,
      text,
      badgeLabel: getFeatureBadgeLabel(item.badge, lang),
      promoLabel,
    });
    if (out.length >= maxItems) break;
  }
  return out;
}

export function evaluatePlanFeatureAccess(
  item: PlanFeatureCatalogItem,
  planCode: PlanCode,
  featureFlags: Record<string, boolean> = {}
): PlanFeatureEntitlement {
  const alloc = item.allocations?.[planCode];
  const globallyPaused = Boolean(item.linkedFlagKey && featureFlags[item.linkedFlagKey] === false);
  const promoActive = isFeaturePromoActive(item);
  const upgradeIdx = PLAN_ORDER.indexOf(planCode);
  let upgradePlanCode: PlanCode | undefined;
  for (let i = upgradeIdx + 1; i < PLAN_ORDER.length; i++) {
    const cand = PLAN_ORDER[i];
    if (item.allocations?.[cand]?.enabled) {
      upgradePlanCode = cand;
      break;
    }
  }

  if (globallyPaused) {
    return {
      id: item.id,
      key: item.key,
      category: item.category,
      type: item.type,
      allowed: false,
      globallyPaused: true,
      promoActive,
      reason: 'flag_paused',
      upgradePlanCode,
    };
  }

  if (!alloc) {
    return {
      id: item.id,
      key: item.key,
      category: item.category,
      type: item.type,
      allowed: false,
      globallyPaused: false,
      promoActive,
      reason: 'plan_locked',
      upgradePlanCode,
    };
  }

  if (item.type === 'teaser' && alloc.enabled) {
    return {
      id: item.id,
      key: item.key,
      category: item.category,
      type: item.type,
      allowed: true,
      globallyPaused: false,
      promoActive,
      reason: 'teaser',
      limit: alloc.limit,
      upgradePlanCode,
    };
  }

  if (alloc.enabled) {
    return {
      id: item.id,
      key: item.key,
      category: item.category,
      type: item.type,
      allowed: true,
      globallyPaused: false,
      promoActive,
      reason: 'included',
      limit: alloc.limit,
      unlimited: alloc.unlimited,
      tierValue: alloc.tierValue,
      creditsCost: alloc.creditsCost,
    };
  }

  const effectiveCreditsCost =
    promoActive && alloc.creditsCost && alloc.creditsCost > 1
      ? Math.max(1, Math.round(alloc.creditsCost * 0.5))
      : alloc.creditsCost;

  if (alloc.creditsCost && alloc.creditsCost > 0) {
    return {
      id: item.id,
      key: item.key,
      category: item.category,
      type: item.type,
      allowed: false,
      globallyPaused: false,
      promoActive,
      reason: 'credits_unlock',
      creditsCost: effectiveCreditsCost,
      addonPriceUsd: alloc.addonPriceUsd,
      upgradePlanCode,
    };
  }

  if (alloc.addonPriceUsd && alloc.addonPriceUsd > 0) {
    return {
      id: item.id,
      key: item.key,
      category: item.category,
      type: item.type,
      allowed: false,
      globallyPaused: false,
      promoActive,
      reason: 'addon',
      addonPriceUsd: alloc.addonPriceUsd,
      upgradePlanCode,
    };
  }

  return {
    id: item.id,
    key: item.key,
    category: item.category,
    type: item.type,
    allowed: false,
    globallyPaused: false,
    promoActive,
    reason: 'plan_locked',
    upgradePlanCode,
  };
}

export function resolveEffectivePlanEntitlements(params: {
  catalog: PlanFeatureCatalogItem[];
  planCode: PlanCode;
  featureFlags?: Record<string, boolean>;
  purchasedAddonKeys?: string[];
  planSnapshot?: { planCode: PlanCode; entitlements: PlanFeatureEntitlement[] };
}): PlanFeatureEntitlement[] {
  const purchased = new Set((params.purchasedAddonKeys || []).map((k) => k.trim()));
  const snapshotMap = new Map<string, PlanFeatureEntitlement>();
  if (params.planSnapshot && params.planSnapshot.planCode === params.planCode) {
    for (const ent of params.planSnapshot.entitlements || []) {
      snapshotMap.set(ent.key, ent);
    }
  }
  return params.catalog.map((item) => {
    const base = evaluatePlanFeatureAccess(item, params.planCode, params.featureFlags || {});
    if (base.globallyPaused) return base;
    if (purchased.has(item.key) || purchased.has(item.id)) {
      return {
        ...base,
        allowed: true,
        reason: 'addon',
      };
    }
    if (!base.allowed && item.grandfatherExisting !== false) {
      const prev = snapshotMap.get(item.key);
      if (prev && prev.allowed) {
        return {
          ...prev,
          promoActive: base.promoActive,
        };
      }
    }
    return base;
  });
}

export function computePlanMarginEstimate(
  catalog: PlanFeatureCatalogItem[],
  planCode: PlanCode,
  monthlyPriceUsd: number
): { estimatedCostUsd: number; marginUsd: number; marginPct: number | null; status: 'healthy' | 'tight' | 'loss' } {
  const estimatedCostUsd = Number(
    catalog
      .filter((f) => !f.archived && f.allocations?.[planCode]?.enabled)
      .reduce((sum, f) => sum + Math.max(0, Number(f.estimatedUnitCostUsd || 0)), 0)
      .toFixed(2)
  );
  if (monthlyPriceUsd <= 0) {
    return {
      estimatedCostUsd,
      marginUsd: Number((-estimatedCostUsd).toFixed(2)),
      marginPct: null,
      status: estimatedCostUsd <= 5 ? 'healthy' : 'tight',
    };
  }
  const marginUsd = Number((monthlyPriceUsd - estimatedCostUsd).toFixed(2));
  const marginPct = Math.round((marginUsd / monthlyPriceUsd) * 100);
  const status = marginPct >= 50 ? 'healthy' : marginPct >= 15 ? 'tight' : 'loss';
  return { estimatedCostUsd, marginUsd, marginPct, status };
}
