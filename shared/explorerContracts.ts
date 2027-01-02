import { z } from 'zod';

/**
 * GENIUS EXPLORER — Contrats d'interopérabilité partagés & versionnés
 * Compatible avec GENIUS SEO, WhatsAds et GENIIS sans couplage ni fusion de bases métier.
 */
export const EXPLORER_CONTRACT_VERSION = '1.0.0' as const;
export const EXPLORER_BRIDGE_HEADER_VERSION = 'v1' as const;

export const EXPLORER_PLATFORMS = ['genius-seo', 'whatsads', 'geniis'] as const;
export type ExplorerPlatform = (typeof EXPLORER_PLATFORMS)[number];

export const EXPLORER_RESOURCE_TYPES = [
  'product',
  'business',
  'service',
  'professional',
  'ai_agent',
  'website',
  'storefront',
  'local_page',
  'smart_link',
  'media',
  'opportunity',
] as const;
export type ExplorerResourceType = (typeof EXPLORER_RESOURCE_TYPES)[number];

export const EXPLORER_VISIBILITIES = ['public', 'unlisted', 'private'] as const;
export type ExplorerVisibility = (typeof EXPLORER_VISIBILITIES)[number];

export const EXPLORER_STATUSES = [
  'draft',
  'pending',
  'public',
  'private',
  'claimed',
  'verified',
  'suspended',
  'archived',
  'deleted',
] as const;
export type ExplorerStatus = (typeof EXPLORER_STATUSES)[number];

export const EXPLORER_AVAILABILITIES = [
  'available',
  'limited',
  'busy',
  'unavailable',
  'out_of_stock',
  'recruited',
  'private',
  'suspended',
  'on_demand',
] as const;
export type ExplorerAvailability = (typeof EXPLORER_AVAILABILITIES)[number];

export const EXPLORER_PROVENANCES = [
  'owner_declared',
  'authorized_source',
  'verified_procedure',
  'auto_estimated',
] as const;
export type ExplorerProvenance = (typeof EXPLORER_PROVENANCES)[number];

export const EXPLORER_PERSONAL_ADDRESS_PRIVACY = [
  'exact_public',
  'approx_neighborhood',
  'city_only',
  'private',
  'on_agreement',
] as const;
export type ExplorerPersonalAddressPrivacy = (typeof EXPLORER_PERSONAL_ADDRESS_PRIVACY)[number];

export const EXPLORER_ZONE_ROLES = [
  'physical',
  'delivery',
  'intervention',
  'commercial',
  'availability',
] as const;
export type ExplorerZoneRole = (typeof EXPLORER_ZONE_ROLES)[number];

export const EXPLORER_SYNC_EVENT_TYPES = [
  'resource.created',
  'resource.updated',
  'resource.published',
  'resource.unpublished',
  'resource.deleted',
  'resource.availability.changed',
  'resource.location.changed',
  'owner.changed',
  'resource.claimed',
] as const;
export type ExplorerSyncEventType = (typeof EXPLORER_SYNC_EVENT_TYPES)[number];

export const EXPLORER_CATEGORIES = [
  'electronics',
  'computers',
  'vehicles',
  'fashion',
  'furniture',
  'food',
  'cosmetics',
  'pro_equipment',
  'crafts',
  'digital_products',
  'retail_shop',
  'restaurant',
  'hotel',
  'agency',
  'consulting_firm',
  'service_provider',
  'distributor',
  'wholesaler',
  'manufacturer',
  'developer',
  'designer',
  'accountant',
  'photographer',
  'trainer',
  'technician',
  'repair',
  'transporter',
  'ai_accounting',
  'ai_sales',
  'ai_community',
  'ai_seo',
  'ai_developer',
  'ai_support',
  'web_showcase',
  'ecommerce_site',
  'local_business',
  'social_media_channel',
  'b2b_opportunity',
  'jobs_training',
  'other',
] as const;
export type ExplorerCategory = (typeof EXPLORER_CATEGORIES)[number];

// Labels administratifs adaptatifs par pays (ne jamais imposer le découpage béninois aux autres pays)
export interface CountryAdminLabels {
  level1Fr: string;
  level1En: string;
  level2Fr: string;
  level2En: string;
  level3Fr: string;
  level3En: string;
  localityFr: string;
  localityEn: string;
  plotFr: string;
  plotEn: string;
  presetsLevel1?: string[];
}

export const COUNTRY_ADMIN_LABELS: Record<string, CountryAdminLabels> = {
  BJ: {
    level1Fr: 'Département',
    level1En: 'Department',
    level2Fr: 'Commune / Ville',
    level2En: 'Commune / City',
    level3Fr: 'Arrondissement',
    level3En: 'Borough',
    localityFr: 'Quartier / Village',
    localityEn: 'Neighborhood / Village',
    plotFr: 'Maison, carré ou parcelle',
    plotEn: 'House, block or plot',
    presetsLevel1: ['Littoral', 'Atlantique', 'Ouémé', 'Borgou', 'Zou', 'Mono', 'Couffo', 'Alibori', 'Atacora', 'Collines', 'Donga', 'Plateau'],
  },
  TG: {
    level1Fr: 'Région',
    level1En: 'Region',
    level2Fr: 'Préfecture / Commune',
    level2En: 'Prefecture / City',
    level3Fr: 'Canton / Arrondissement',
    level3En: 'Canton / District',
    localityFr: 'Quartier / Village',
    localityEn: 'Neighborhood / Village',
    plotFr: 'Lot / Concession',
    plotEn: 'Lot / Plot',
    presetsLevel1: ['Maritime', 'Plateaux', 'Centrale', 'Kara', 'Savanes'],
  },
  CI: {
    level1Fr: 'District / Région',
    level1En: 'District / Region',
    level2Fr: 'Département / Commune',
    level2En: 'Department / City',
    level3Fr: 'Sous-préfecture',
    level3En: 'Sub-prefecture',
    localityFr: 'Quartier / Village',
    localityEn: 'Neighborhood / Village',
    plotFr: 'Îlot / Lot',
    plotEn: 'Block / Lot',
    presetsLevel1: ['Abidjan', 'Yamoussoukro', 'Lagunes', 'Vallée du Bandama', 'Haut-Sassandra', 'Bas-Sassandra'],
  },
  SN: {
    level1Fr: 'Région',
    level1En: 'Region',
    level2Fr: 'Département / Ville',
    level2En: 'Department / City',
    level3Fr: 'Arrondissement / Commune',
    level3En: 'District / Commune',
    localityFr: 'Quartier / Village',
    localityEn: 'Neighborhood / Village',
    plotFr: 'Villa / Parcelle',
    plotEn: 'Villa / Plot',
    presetsLevel1: ['Dakar', 'Thiès', 'Saint-Louis', 'Diourbel', 'Ziguinchor', 'Kaolack'],
  },
  CM: {
    level1Fr: 'Région',
    level1En: 'Region',
    level2Fr: 'Département / Ville',
    level2En: 'Division / City',
    level3Fr: 'Arrondissement',
    level3En: 'Subdivision',
    localityFr: 'Quartier / Village',
    localityEn: 'Quarter / Village',
    plotFr: 'Immeuble / Lieu-dit',
    plotEn: 'Building / Locality',
    presetsLevel1: ['Littoral', 'Centre', 'Ouest', 'Nord', 'Sud', 'Sud-Ouest', 'Nord-Ouest'],
  },
  FR: {
    level1Fr: 'Région',
    level1En: 'Region',
    level2Fr: 'Département / Ville',
    level2En: 'Department / City',
    level3Fr: 'Arrondissement / Code postal',
    level3En: 'Borough / Postal Code',
    localityFr: 'Quartier / Lieu-dit',
    localityEn: 'Neighborhood / District',
    plotFr: 'Numéro / Bâtiment',
    plotEn: 'Street number / Building',
    presetsLevel1: ['Île-de-France', 'Auvergne-Rhône-Alpes', 'Nouvelle-Aquitaine', 'Occitanie', 'Provence-Alpes-Côte d’Azur'],
  },
  US: {
    level1Fr: 'État',
    level1En: 'State',
    level2Fr: 'Ville / Comté',
    level2En: 'City / County',
    level3Fr: 'Code ZIP / District',
    level3En: 'ZIP / District',
    localityFr: 'Quartier',
    localityEn: 'Neighborhood',
    plotFr: 'Numéro / Immeuble',
    plotEn: 'Street Number / Building',
  },
  CA: {
    level1Fr: 'Province / Territoire',
    level1En: 'Province / Territory',
    level2Fr: 'Ville / Municipalité',
    level2En: 'City / Municipality',
    level3Fr: 'Arrondissement / Code postal',
    level3En: 'Borough / Postal Code',
    localityFr: 'Quartier',
    localityEn: 'Neighborhood',
    plotFr: 'Numéro civique / Édifice',
    plotEn: 'Civic number / Building',
  },
};

export function getCountryAdminLabels(countryCode?: string): CountryAdminLabels {
  const code = String(countryCode || 'BJ').trim().toUpperCase();
  return (
    COUNTRY_ADMIN_LABELS[code] || {
      level1Fr: 'Région / État / Province',
      level1En: 'Region / State / Province',
      level2Fr: 'Ville / Municipalité',
      level2En: 'City / Municipality',
      level3Fr: 'District / Code postal',
      level3En: 'District / Postal Code',
      localityFr: 'Quartier / Secteur',
      localityEn: 'Neighborhood / Sector',
      plotFr: 'Bâtiment / Numéro',
      plotEn: 'Building / Number',
    }
  );
}

// Identifiants namespaced obligatoires (§4 Protocole)
export function formatExplorerNamespacedId(
  platform: ExplorerPlatform,
  resourceType: ExplorerResourceType,
  sourceId: string
): string {
  const cleanSource = String(sourceId || '').trim().replace(/[^a-zA-Z0-9._:-]/g, '_');
  return `${platform}:${resourceType}:${cleanSource}`;
}

export function parseExplorerNamespacedId(value: string): {
  platform: ExplorerPlatform | null;
  resourceType: ExplorerResourceType | null;
  sourceId: string;
} {
  const parts = String(value || '').split(':');
  if (parts.length < 3) {
    return { platform: null, resourceType: null, sourceId: value };
  }
  const [plat, type, ...rest] = parts;
  const platform = (EXPLORER_PLATFORMS as readonly string[]).includes(plat)
    ? (plat as ExplorerPlatform)
    : null;
  const resourceType = (EXPLORER_RESOURCE_TYPES as readonly string[]).includes(type)
    ? (type as ExplorerResourceType)
    : null;
  return { platform, resourceType, sourceId: rest.join(':') };
}

// Garde URL sûre & anti-SSRF (http/https ou chemin relatif uniquement, jamais localhost/IP privée/javascript:)
export const SafePublicUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => {
      if (!v) return true;
      if (v.startsWith('/') && !v.startsWith('//')) return true;
      if (!/^https?:\/\//i.test(v)) return false;
      try {
        const u = new URL(v);
        if (u.username || u.password) return false;
        const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
        if (!h || h === 'localhost' || h === '0.0.0.0' || h === '::1' || h === '::') return false;
        if (h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost')) return false;
        if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return false;
        if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return false;
        if (/^(fc|fd|fe80)/i.test(h)) return false;
        return true;
      } catch {
        return false;
      }
    },
    {
      message: 'invalid_or_ssrf_blocked_public_url',
    }
  );

// --- Localisation & Zones structurées (11 champs + séparation pro/perso) ---
export const ExplorerAddressSchema = z.object({
  countryCode: z.string().trim().min(2).max(4).transform((s) => s.toUpperCase()),
  countryName: z.string().trim().max(120).optional(),
  adminLevel1: z.string().trim().max(120).optional(), // Département / Région / État
  adminLevel2: z.string().trim().max(120).optional(), // Commune / Ville
  adminLevel3: z.string().trim().max(120).optional(), // Arrondissement / District / Code postal
  locality: z.string().trim().max(120).optional(), // Quartier / Village
  street: z.string().trim().max(160).optional(), // Rue / Avenue
  buildingPlot: z.string().trim().max(120).optional(), // Maison / Carré / Parcelle
  unitDoor: z.string().trim().max(80).optional(), // Porte / Appartement / Étage
  landmark: z.string().trim().max(180).optional(), // Repère de proximité
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  addressKind: z.enum(['professional', 'personal']).default('professional'),
  personalPrivacyLevel: z.enum(EXPLORER_PERSONAL_ADDRESS_PRIVACY).default('private'),
  provenance: z.enum(EXPLORER_PROVENANCES).default('owner_declared'),
});
export type ExplorerAddress = z.infer<typeof ExplorerAddressSchema>;

export const ExplorerLocationSchema = z.object({
  countryCode: z.string().trim().min(2).max(4),
  adminLevel1: z.string().trim().max(120).optional(),
  city: z.string().trim().max(120).optional(),
  district: z.string().trim().max(120).optional(),
  neighborhood: z.string().trim().max(120).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  precision: z.enum(['exact', 'neighborhood', 'city', 'hidden']).default('city'),
  displayLabel: z.string().trim().max(220).optional(),
});
export type ExplorerLocation = z.infer<typeof ExplorerLocationSchema>;

export const ExplorerDeliveryZoneSchema = z.object({
  id: z.string().trim().min(1).max(80),
  role: z.enum(EXPLORER_ZONE_ROLES),
  countryCode: z.string().trim().min(2).max(4),
  adminLevel1: z.string().trim().max(120).optional(),
  city: z.string().trim().max(120).optional(),
  districts: z.array(z.string().trim().max(120)).max(50).optional(),
  radiusKm: z.number().min(0).max(2000).optional(),
  feeAmount: z.number().min(0).optional(),
  currency: z.string().trim().max(8).optional(),
  estimatedDelay: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(240).optional(),
});
export type ExplorerDeliveryZone = z.infer<typeof ExplorerDeliveryZoneSchema>;

// --- Sous-modèles spécialisés GUPE (§13 Cahier des charges + Addendum Product Hub & Stock Intelligence) ---
export const EXPLORER_STOCK_MOVEMENT_TYPES = [
  'in',
  'sale',
  'out',
  'loss',
  'return',
  'correction',
  'restock',
  'adjustment',
  'reversal',
] as const;
export type ExplorerStockMovementType = (typeof EXPLORER_STOCK_MOVEMENT_TYPES)[number];

export const EXPLORER_STOCK_DISPLAY_MODES = ['exact', 'range', 'status_only', 'hidden'] as const;
export type ExplorerStockDisplayMode = (typeof EXPLORER_STOCK_DISPLAY_MODES)[number];

export const ExplorerProductVariantSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  attributes: z.record(z.string(), z.string().trim().max(60)).optional(),
  sku: z.string().trim().max(80).optional(),
  price: z.number().min(0).nullable().optional(),
  wholesalePrice: z.number().min(0).nullable().optional(),
  stockCount: z.number().int().min(0).default(0),
  minThreshold: z.number().int().min(0).optional(),
});
export type ExplorerProductVariant = z.infer<typeof ExplorerProductVariantSchema>;

export const ExplorerProductSchema = z.object({
  brand: z.string().trim().max(120).optional(),
  skuRef: z.string().trim().max(100).optional(),
  barcodeOrQr: z.string().trim().max(120).optional(),
  price: z.number().min(0).nullable().optional(),
  promoPrice: z.number().min(0).nullable().optional(),
  wholesalePrice: z.number().min(0).nullable().optional(),
  minOrderQty: z.number().int().min(1).optional(),
  currency: z.string().trim().max(8).default('XOF'),
  variants: z.array(z.string().trim().max(80)).max(25).optional(),
  variantItems: z.array(ExplorerProductVariantSchema).max(40).optional(),
  stockCount: z.number().int().min(0).nullable().optional(),
  minStockThreshold: z.number().int().min(0).optional(),
  stockDisplayMode: z.enum(EXPLORER_STOCK_DISPLAY_MODES).default('status_only'),
  stockLastUpdatedAt: z.string().optional(),
  stockDeclaredManually: z.boolean().default(true),
  condition: z.enum(['new', 'used', 'refurbished', 'digital']).optional(),
  deliveryAvailable: z.boolean().default(false),
  deliveryConditions: z.string().trim().max(240).optional(),
  warranty: z.string().trim().max(160).optional(),
});
export type ExplorerProduct = z.infer<typeof ExplorerProductSchema>;

/**
 * Libellé public de stock respectant le mode choisi par le propriétaire (Addendum §4.4).
 * Ne présente jamais un stock déclaré manuellement comme synchronisé en temps réel.
 */
export function formatPublicStockDisplay(
  product: Partial<ExplorerProduct> | undefined,
  lang: 'fr' | 'en' = 'fr'
): { label: string; tone: 'emerald' | 'amber' | 'rose' | 'slate'; lastUpdated?: string; manualNote: string } | null {
  if (!product) return null;
  const mode = product.stockDisplayMode || 'status_only';
  if (mode === 'hidden') return null;
  const qty = typeof product.stockCount === 'number' ? product.stockCount : null;
  const minThreshold = typeof product.minStockThreshold === 'number' ? product.minStockThreshold : 5;
  const manualNote =
    product.stockDeclaredManually !== false
      ? lang === 'fr'
        ? 'Stock déclaré par le propriétaire'
        : 'Owner-declared stock'
      : lang === 'fr'
        ? 'Stock synchronisé via connecteur'
        : 'Connector-synced stock';

  if (qty === null) {
    return {
      label: lang === 'fr' ? 'Disponibilité à confirmer' : 'Availability to confirm',
      tone: 'slate',
      lastUpdated: product.stockLastUpdatedAt,
      manualNote,
    };
  }
  if (qty <= 0) {
    return {
      label: lang === 'fr' ? 'Rupture de stock' : 'Out of stock',
      tone: 'rose',
      lastUpdated: product.stockLastUpdatedAt,
      manualNote,
    };
  }
  if (mode === 'exact') {
    return {
      label: lang === 'fr' ? `En stock : ${qty} unité${qty > 1 ? 's' : ''}` : `In stock: ${qty} unit${qty > 1 ? 's' : ''}`,
      tone: qty <= minThreshold ? 'amber' : 'emerald',
      lastUpdated: product.stockLastUpdatedAt,
      manualNote,
    };
  }
  if (mode === 'range') {
    const label =
      qty < 10
        ? lang === 'fr'
          ? 'En stock : moins de 10 unités'
          : 'In stock: fewer than 10'
        : qty < 50
          ? lang === 'fr'
            ? 'En stock : 10 à 49 unités'
            : 'In stock: 10 to 49'
          : lang === 'fr'
            ? 'En stock : 50+ unités'
            : 'In stock: 50+';
    return {
      label,
      tone: qty <= minThreshold ? 'amber' : 'emerald',
      lastUpdated: product.stockLastUpdatedAt,
      manualNote,
    };
  }
  return {
    label:
      qty <= minThreshold
        ? lang === 'fr'
          ? 'Stock faible'
          : 'Low stock'
        : lang === 'fr'
          ? 'Disponible'
          : 'Available',
    tone: qty <= minThreshold ? 'amber' : 'emerald',
    lastUpdated: product.stockLastUpdatedAt,
    manualNote,
  };
}

export const ExplorerBusinessSchema = z.object({
  tradeName: z.string().trim().min(1).max(160),
  sector: z.string().trim().max(120).optional(),
  openingHours: z.string().trim().max(240).optional(),
  publicPhone: z.string().trim().max(40).optional(),
  publicEmail: z.string().trim().email().max(140).optional().or(z.literal('')),
  whatsappNumber: z.string().trim().max(40).optional(),
  websiteUrl: SafePublicUrlSchema.optional(),
  offeringsSummary: z.array(z.string().trim().max(120)).max(30).optional(),
  deliveryAvailable: z.boolean().default(false),
});
export type ExplorerBusiness = z.infer<typeof ExplorerBusinessSchema>;

export const ExplorerServiceSchema = z.object({
  professionOrSpecialty: z.string().trim().max(120).optional(),
  skills: z.array(z.string().trim().max(80)).max(30).optional(),
  experienceYears: z.number().min(0).max(80).nullable().optional(),
  startingPrice: z.number().min(0).nullable().optional(),
  currency: z.string().trim().max(8).default('XOF'),
  pricingUnit: z.enum(['fixed', 'hourly', 'daily', 'monthly', 'quote']).default('quote'),
  remoteCapable: z.boolean().default(false),
  portfolioUrls: z.array(SafePublicUrlSchema).max(10).optional(),
});
export type ExplorerService = z.infer<typeof ExplorerServiceSchema>;

export const ExplorerAgentSchema = z.object({
  agentName: z.string().trim().min(1).max(120),
  roleTitle: z.string().trim().max(120),
  skills: z.array(z.string().trim().max(80)).max(30).default([]),
  missions: z.array(z.string().trim().max(140)).max(20).default([]),
  authorizedTools: z.array(z.string().trim().max(80)).max(20).default([]),
  languages: z.array(z.string().trim().max(24)).max(15).default(['fr']),
  recruitmentMode: z.enum(['subscription', 'per_task', 'team_hire', 'demo']).default('subscription'),
  startingPrice: z.number().min(0).nullable().optional(),
  currency: z.string().trim().max(8).default('USD'),
  demoUrl: SafePublicUrlSchema.optional(),
  isPrivateOrRecruited: z.boolean().default(false),
});
export type ExplorerAgent = z.infer<typeof ExplorerAgentSchema>;

export const ExplorerWebsiteSchema = z.object({
  domain: z.string().trim().max(180),
  canonicalUrl: SafePublicUrlSchema,
  activity: z.string().trim().max(160).optional(),
  publicPages: z.array(SafePublicUrlSchema).max(20).optional(),
  services: z.array(z.string().trim().max(100)).max(25).optional(),
  lastVerifiedAt: z.string().optional(),
  ownershipVerified: z.boolean().default(false),
});
export type ExplorerWebsite = z.infer<typeof ExplorerWebsiteSchema>;

export const ExplorerProvenanceMapSchema = z.record(z.string(), z.enum(EXPLORER_PROVENANCES));

// --- Entité Fiche Universelle (GUPE) ---
export const ExplorerResourceSchema = z.object({
  explorerId: z.string().trim().min(1).max(120),
  namespacedId: z.string().trim().min(3).max(180),
  sourcePlatform: z.enum(EXPLORER_PLATFORMS),
  sourceId: z.string().trim().min(1).max(120),
  organizationId: z.string().trim().min(1).max(120),
  ownerUserId: z.string().trim().max(120).optional(),
  ownerName: z.string().trim().max(140).optional(),
  ownerType: z.enum(['business', 'individual', 'agency', 'ai_org']).default('business'),
  resourceType: z.enum(EXPLORER_RESOURCE_TYPES),
  category: z.string().trim().min(1).max(80),
  subcategory: z.string().trim().max(80).optional(),
  tags: z.array(z.string().trim().max(48)).max(20).default([]),
  title: z.string().trim().min(2).max(180),
  shortDescription: z.string().trim().min(2).max(400),
  fullDescription: z.string().trim().max(2400).optional(),
  canonicalUrl: SafePublicUrlSchema.optional(),
  externalLinks: z
    .array(
      z.object({
        label: z.string().trim().max(80),
        url: SafePublicUrlSchema,
        kind: z.enum(['website', 'whatsapp', 'social', 'smart_link', 'storefront', 'video', 'booking']).default('website'),
      })
    )
    .max(12)
    .default([]),
  contactModes: z
    .array(z.enum(['whatsapp', 'email', 'phone', 'website_form', 'in_app_request']))
    .max(6)
    .default(['website_form']),
  publicContactEmail: z.string().trim().email().max(140).optional().or(z.literal('')),
  publicContactPhone: z.string().trim().max(40).optional(),
  publicWhatsapp: z.string().trim().max(40).optional(),
  logoUrl: SafePublicUrlSchema.optional(),
  images: z.array(SafePublicUrlSchema).max(10).default([]),
  videoUrl: SafePublicUrlSchema.optional(),
  visibility: z.enum(EXPLORER_VISIBILITIES).default('public'),
  status: z.enum(EXPLORER_STATUSES).default('public'),
  availability: z.enum(EXPLORER_AVAILABILITIES).default('available'),
  verificationStatus: z.enum(['unverified', 'pending', 'claimed', 'verified']).default('unverified'),
  claimedByOwner: z.boolean().default(false),
  indexAuthorized: z.boolean().default(true),
  price: z.number().min(0).nullable().optional(),
  currency: z.string().trim().max(8).default('XOF'),
  address: ExplorerAddressSchema.optional(),
  publishableLocation: ExplorerLocationSchema.optional(),
  deliveryZones: z.array(ExplorerDeliveryZoneSchema).max(30).default([]),
  productDetails: ExplorerProductSchema.optional(),
  businessDetails: ExplorerBusinessSchema.optional(),
  serviceDetails: ExplorerServiceSchema.optional(),
  agentDetails: ExplorerAgentSchema.optional(),
  websiteDetails: ExplorerWebsiteSchema.optional(),
  fieldProvenance: ExplorerProvenanceMapSchema.default({}),
  completenessScore: z.number().min(0).max(100).default(0),
  ratingAvg: z.number().min(0).max(5).default(0),
  reviewsCount: z.number().int().min(0).default(0),
  linkedSources: z
    .array(
      z.object({
        platform: z.enum(EXPLORER_PLATFORMS),
        namespacedId: z.string().trim().max(180),
        canonicalUrl: SafePublicUrlSchema.optional(),
        verifiedLink: z.boolean().default(false),
      })
    )
    .max(12)
    .default([]),
  sponsoredCampaign: z
    .object({
      campaignId: z.string().trim().max(100),
      advertiserOrgId: z.string().trim().max(100),
      label: z.string().trim().max(40).default('Sponsorisé'),
      placement: z.enum(['top_slot', 'inline', 'category_recommendation', 'map_pin']),
      targetCategories: z.array(z.string().trim().max(80)).max(15).default([]),
      targetCities: z.array(z.string().trim().max(80)).max(20).default([]),
      active: z.boolean().default(true),
    })
    .optional(),
  sourceOfTruth: z.enum(['explorer', 'genius-seo', 'whatsads', 'geniis']).optional(),
  publicStockDisplay: z
    .object({
      label: z.string(),
      tone: z.enum(['emerald', 'amber', 'rose', 'slate']),
      lastUpdated: z.string().optional(),
      manualNote: z.string(),
    })
    .nullable()
    .optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastSyncedAt: z.string().optional(),
});
export type ExplorerResource = z.infer<typeof ExplorerResourceSchema>;
export type ExplorerProfile = ExplorerResource;
export type ExplorerUniversalProfile = ExplorerResource;

// --- Les 12 Contrats Communs obligatoires (§3 du Protocole) ---
export const ResourcePublicationSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  eventId: z.string().trim().min(6).max(120),
  occurredAt: z.string(),
  sourcePlatform: z.enum(EXPLORER_PLATFORMS),
  sourceId: z.string().trim().min(1).max(120),
  organizationId: z.string().trim().min(1).max(120),
  explicitConsent: z.literal(true),
  resource: ExplorerResourceSchema,
});
export type ResourcePublication = z.infer<typeof ResourcePublicationSchema>;

export const ResourceUpdateSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  eventId: z.string().trim().min(6).max(120),
  occurredAt: z.string(),
  sourcePlatform: z.enum(EXPLORER_PLATFORMS),
  sourceId: z.string().trim().min(1).max(120),
  namespacedId: z.string().trim().min(3).max(180),
  organizationId: z.string().trim().min(1).max(120),
  patch: ExplorerResourceSchema.partial(),
});
export type ResourceUpdate = z.infer<typeof ResourceUpdateSchema>;

export const ResourceDeletionSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  eventId: z.string().trim().min(6).max(120),
  occurredAt: z.string(),
  sourcePlatform: z.enum(EXPLORER_PLATFORMS),
  sourceId: z.string().trim().min(1).max(120),
  namespacedId: z.string().trim().min(3).max(180),
  organizationId: z.string().trim().min(1).max(120),
  mode: z.enum(['unpublish', 'archive', 'delete']).default('unpublish'),
  reason: z.string().trim().max(240).optional(),
});
export type ResourceDeletion = z.infer<typeof ResourceDeletionSchema>;

export const ProfileClaimSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  claimId: z.string().trim().min(4).max(120),
  explorerId: z.string().trim().min(1).max(120),
  namespacedId: z.string().trim().min(3).max(180),
  claimantUserId: z.string().trim().min(1).max(120),
  claimantEmail: z.string().trim().email().max(160),
  organizationId: z.string().trim().min(1).max(120),
  verificationMethod: z.enum(['domain_dns_meta', 'tracking_key_verified', 'business_email_otp', 'admin_review']),
  evidenceNote: z.string().trim().min(4).max(500),
  status: z.enum(['pending', 'approved', 'rejected', 'appealed']).default('pending'),
  rejectionReason: z.string().trim().max(400).optional(),
  appealNote: z.string().trim().max(500).optional(),
  appealedAt: z.string().optional(),
  otpVerified: z.boolean().optional(),
  history: z
    .array(
      z.object({
        action: z.string().trim().max(80),
        actorId: z.string().trim().max(120),
        note: z.string().trim().max(400).optional(),
        at: z.string(),
      })
    )
    .max(30)
    .optional(),
  reviewedBy: z.string().trim().max(120).optional(),
  reviewedAt: z.string().optional(),
  createdAt: z.string(),
});
export type ProfileClaim = z.infer<typeof ProfileClaimSchema>;

export const ResourceVisibilitySchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  namespacedId: z.string().trim().min(3).max(180),
  organizationId: z.string().trim().min(1).max(120),
  visibility: z.enum(EXPLORER_VISIBILITIES),
  indexAuthorized: z.boolean(),
  updatedAt: z.string(),
});
export type ResourceVisibility = z.infer<typeof ResourceVisibilitySchema>;

export const ResourceAvailabilitySchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  namespacedId: z.string().trim().min(3).max(180),
  organizationId: z.string().trim().min(1).max(120),
  availability: z.enum(EXPLORER_AVAILABILITIES),
  stockCount: z.number().int().min(0).nullable().optional(),
  updatedAt: z.string(),
});
export type ResourceAvailability = z.infer<typeof ResourceAvailabilitySchema>;

export const BusinessLocationSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  namespacedId: z.string().trim().min(3).max(180),
  organizationId: z.string().trim().min(1).max(120),
  address: ExplorerAddressSchema,
  updatedAt: z.string(),
});
export type BusinessLocation = z.infer<typeof BusinessLocationSchema>;

export const DeliveryAreaSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  namespacedId: z.string().trim().min(3).max(180),
  organizationId: z.string().trim().min(1).max(120),
  zones: z.array(ExplorerDeliveryZoneSchema).max(30),
  updatedAt: z.string(),
});
export type DeliveryArea = z.infer<typeof DeliveryAreaSchema>;

export const SearchAnalyticsEventSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  eventId: z.string().trim().min(4).max(120),
  occurredAt: z.string(),
  queryNormalized: z.string().trim().max(180),
  detectedCategory: z.string().trim().max(80).optional(),
  detectedResourceType: z.enum(EXPLORER_RESOURCE_TYPES).optional(),
  countryCode: z.string().trim().max(4).optional(),
  city: z.string().trim().max(100).optional(),
  resultsCount: z.number().int().min(0),
  zeroResult: z.boolean(),
  originPlatform: z.enum(EXPLORER_PLATFORMS).default('genius-seo'),
});
export type SearchAnalyticsEvent = z.infer<typeof SearchAnalyticsEventSchema>;

export const SponsoredCampaignEventSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  eventId: z.string().trim().min(6).max(120),
  campaignId: z.string().trim().min(1).max(100),
  explorerId: z.string().trim().min(1).max(120),
  namespacedId: z.string().trim().min(3).max(180),
  eventType: z.enum(['impression', 'click', 'profile_open', 'contact_click', 'quote_request', 'confirmed_conversion']),
  placement: z.enum(['top_slot', 'inline', 'category_recommendation', 'map_pin']),
  occurredAt: z.string(),
  dedupeHash: z.string().trim().max(128).optional(),
});
export type SponsoredCampaignEvent = z.infer<typeof SponsoredCampaignEventSchema>;
export type ExplorerSponsoredEvent = SponsoredCampaignEvent;

export const DemandNotificationSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  demandId: z.string().trim().min(1).max(120),
  category: z.string().trim().max(80),
  resourceType: z.enum(EXPLORER_RESOURCE_TYPES).optional(),
  summaryTitle: z.string().trim().min(2).max(180),
  countryCode: z.string().trim().min(2).max(4),
  city: z.string().trim().max(120).optional(),
  district: z.string().trim().max(120).optional(),
  budgetMax: z.number().min(0).nullable().optional(),
  currency: z.string().trim().max(8).optional(),
  needsDelivery: z.boolean().default(false),
  routingScore: z.number().min(0).max(100),
  matchedNamespacedId: z.string().trim().max(180),
  requesterConsentShared: z.literal(false).or(z.boolean()).default(false),
  status: z.enum(['pending', 'notified', 'responded', 'satisfied', 'expired']).default('notified'),
  createdAt: z.string(),
});
export type DemandNotification = z.infer<typeof DemandNotificationSchema>;

export const SyncStatusSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  platform: z.enum(EXPLORER_PLATFORMS),
  connectorMode: z.enum(['live_remote', 'autonomous_local', 'degraded_outbox']),
  lastSyncAt: z.string().optional(),
  publishedCount: z.number().int().min(0),
  pendingOutboxCount: z.number().int().min(0),
  dlqCount: z.number().int().min(0),
  lastError: z.string().max(300).optional(),
});
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const ExplorerSyncEventSchema = z.object({
  contractVersion: z.literal(EXPLORER_CONTRACT_VERSION).default(EXPLORER_CONTRACT_VERSION),
  eventId: z.string().trim().min(6).max(120),
  eventType: z.enum(EXPLORER_SYNC_EVENT_TYPES),
  sourcePlatform: z.enum(EXPLORER_PLATFORMS),
  sourceId: z.string().trim().min(1).max(120),
  namespacedId: z.string().trim().min(3).max(180),
  explorerId: z.string().trim().max(120).optional(),
  organizationId: z.string().trim().min(1).max(120),
  occurredAt: z.string(),
  authorizedPayload: z.record(z.string(), z.unknown()),
});
export type ExplorerSyncEvent = z.infer<typeof ExplorerSyncEventSchema>;

// --- Recherche & Intention ---
export const ExplorerSearchRequestSchema = z.object({
  query: z.string().trim().max(260).default(''),
  interpretationId: z.string().trim().max(80).optional(),
  countryCode: z.string().trim().max(4).optional(),
  adminLevel1: z.string().trim().max(120).optional(),
  city: z.string().trim().max(120).optional(),
  arrondissement: z.string().trim().max(120).optional(),
  district: z.string().trim().max(120).optional(),
  maxDistanceKm: z.number().min(1).max(1000).optional(),
  userLat: z.number().min(-90).max(90).optional(),
  userLng: z.number().min(-180).max(180).optional(),
  resourceType: z.enum(EXPLORER_RESOURCE_TYPES).optional(),
  category: z.string().trim().max(80).optional(),
  subcategory: z.string().trim().max(80).optional(),
  priceMin: z.number().min(0).optional(),
  priceMax: z.number().min(0).optional(),
  currency: z.string().trim().max(8).optional(),
  availability: z.enum(EXPLORER_AVAILABILITIES).optional(),
  deliveryOnly: z.boolean().optional(),
  interventionCity: z.string().trim().max(120).optional(),
  minRating: z.number().min(0).max(5).optional(),
  minReviewsCount: z.number().int().min(0).optional(),
  verifiedOnly: z.boolean().optional(),
  freshnessDays: z.number().int().min(1).max(3650).optional(),
  sourcePlatform: z.enum(EXPLORER_PLATFORMS).optional(),
  ownerType: z.enum(['business', 'individual', 'agency', 'ai_org']).optional(),
  contactMode: z.enum(['whatsapp', 'email', 'phone', 'website_form', 'in_app_request']).optional(),
  sortBy: z.enum(['relevance', 'distance', 'rating', 'price_asc', 'price_desc', 'newest']).default('relevance'),
  page: z.number().int().min(1).max(100).default(1),
  pageSize: z.number().int().min(1).max(50).default(18),
});
export type ExplorerSearchRequest = z.infer<typeof ExplorerSearchRequestSchema>;

export interface ExplorerSearchInterpretation {
  id: string;
  labelFr: string;
  labelEn: string;
  resourceType?: ExplorerResourceType;
  category?: string;
}

export interface ExplorerSearchDetectedIntent {
  rawQuery: string;
  detectedType?: ExplorerResourceType;
  detectedCategory?: string;
  detectedCity?: string;
  detectedCountry?: string;
  budgetMax?: number;
  budgetCurrency?: string;
  needsDelivery: boolean;
  needsIntervention: boolean;
  wantsAvailableNow: boolean;
  desiredContactMode?: 'whatsapp' | 'email' | 'phone' | 'website_form';
  ambiguous: boolean;
  interpretations: ExplorerSearchInterpretation[];
}

export interface ExplorerRankedResult {
  resource: ExplorerResource;
  score: number;
  distanceKm: number | null;
  sponsored: boolean;
  sponsoredLabel?: string;
  matchReasons: string[];
  scoreBreakdown: {
    textMatch: number;
    geo: number;
    availability: number;
    completeness: number;
    reputation: number;
    freshness: number;
    category: number;
  };
}

export interface ExplorerSearchResponse {
  ok: boolean;
  queryTimeMs: number;
  totalCount: number;
  page: number;
  pageSize: number;
  intent: ExplorerSearchDetectedIntent;
  results: ExplorerRankedResult[];
  sponsoredResults: ExplorerRankedResult[];
  zeroResultDemandRecorded?: {
    demandId: string;
    matchedProvidersCount: number;
    alertSuggested: boolean;
  };
  facets: {
    platforms: Array<{ value: ExplorerPlatform; count: number }>;
    resourceTypes: Array<{ value: ExplorerResourceType; count: number }>;
    categories: Array<{ value: string; count: number }>;
    cities: Array<{ value: string; count: number }>;
  };
}

// --- Avis & Modération (§27, §44) ---
export const ExplorerReviewCreateSchema = z.object({
  explorerId: z.string().trim().min(1).max(120),
  rating: z.number().min(1).max(5),
  criteriaScores: z.record(z.string(), z.number().min(1).max(5)).default({}),
  comment: z.string().trim().min(4).max(1200),
  photos: z.array(SafePublicUrlSchema).max(4).default([]),
  verificationTier: z.enum(['classic', 'interaction', 'verified_experience']).default('classic'),
});
export type ExplorerReviewCreate = z.infer<typeof ExplorerReviewCreateSchema>;

export interface ExplorerReview {
  id: string;
  explorerId: string;
  authorUserId: string;
  authorDisplayName: string;
  resourceType: ExplorerResourceType;
  rating: number;
  criteriaScores: Record<string, number>;
  comment: string;
  photos: string[];
  verificationTier: 'classic' | 'interaction' | 'verified_experience';
  ownerReply?: { text: string; repliedAt: string };
  abuseReportsCount: number;
  moderationStatus: 'visible' | 'flagged' | 'hidden';
  createdAt: string;
  updatedAt: string;
}

export interface ExplorerDemand {
  id: string;
  queryText: string;
  normalizedTopic: string;
  category: string;
  resourceType?: ExplorerResourceType;
  countryCode: string;
  city?: string;
  district?: string;
  budgetMax?: number | null;
  currency?: string;
  needsDelivery: boolean;
  needsIntervention: boolean;
  status: 'open' | 'notified' | 'matched' | 'responded' | 'satisfied' | 'expired';
  notifiedBusinessesCount: number;
  matchedNamespacedIds: string[];
  requesterAlertOptIn: boolean;
  requesterContactSharedWithConsent: false;
  occurrencesCount: number;
  ownerReplies?: Array<{
    explorerId?: string;
    responderUserId: string;
    message: string;
    at: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ExplorerWatchlistItem {
  id: string;
  userId: string;
  organizationId: string;
  kind: 'resource' | 'category' | 'region' | 'query';
  targetExplorerId?: string;
  targetTitle: string;
  priceWatchEnabled: boolean;
  targetMaxPrice?: number | null;
  currency?: string;
  lastObservedPrice?: number | null;
  createdAt: string;
}

export interface ExplorerModerationCase {
  id: string;
  explorerId: string;
  namespacedId: string;
  reason:
    | 'fake_owner'
    | 'fake_product'
    | 'fake_contact'
    | 'spam'
    | 'dangerous_link'
    | 'fake_review'
    | 'expired'
    | 'impersonation'
    | 'ranking_manipulation'
    | 'duplicate_conflict';
  reporterUserId: string;
  notes: string;
  status: 'open' | 'under_review' | 'resolved_corrected' | 'suspended' | 'dismissed' | 'appealed';
  decisionHistory: Array<{
    action: string;
    actorId: string;
    note: string;
    at: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ExplorerOutboxItem {
  id: string;
  eventId: string;
  eventType: ExplorerSyncEventType;
  namespacedId: string;
  organizationId: string;
  status: 'pending' | 'sent' | 'failed' | 'dlq';
  attempts: number;
  nextAttemptAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExplorerDemandInsightsSummary {
  contractVersion: typeof EXPLORER_CONTRACT_VERSION;
  anonymized: true;
  generatedAt: string;
  totalSearches: number;
  zeroResultSearches: number;
  zeroResultRatePct: number;
  topCategories: Array<{ category: string; count: number; zeroResults: number; growthTrend: 'rising' | 'steady' }>;
  topKeywordsAndServices: Array<{ term: string; count: number; zeroResults: number; suggestedType: ExplorerResourceType }>;
  topGeoDemand: Array<{ countryCode: string; city: string; count: number; zeroResults: number }>;
  unmetDemands: Array<{
    id: string;
    topic: string;
    category: string;
    countryCode: string;
    city: string;
    occurrencesCount: number;
    needsDelivery: boolean;
    updatedAt: string;
  }>;
}

export interface ExplorerConnectorHealth {
  contractVersion: typeof EXPLORER_CONTRACT_VERSION;
  mode: 'live_remote' | 'autonomous_local' | 'degraded_outbox';
  remoteConfigured: boolean;
  remoteHost?: string;
  keyId: string;
  secretConfigured: boolean;
  publishedResourcesCount: number;
  totalIndexCount: number;
  outboxPendingCount: number;
  dlqCount: number;
  claimsPendingCount: number;
  moderationOpenCount: number;
  lastSyncAt?: string;
  lastError?: string;
  rankingWeights: {
    textMatch: number;
    geo: number;
    availability: number;
    completeness: number;
    reputation: number;
    freshness: number;
    category: number;
  };
  routingWeights: {
    category: number;
    geo: number;
    availability: number;
    productMatch: number;
    responseCapacity: number;
    minThreshold: number;
  };
}

// Clés SEO strictement confidentielles qui ne doivent JAMAIS apparaître dans un payload Explorer
export const FORBIDDEN_SEO_PRIVATE_KEYS = new Set([
  'audits',
  'auditReport',
  'issues',
  'confidentialKeywords',
  'keywordStrategy',
  'keywords',
  'competitors',
  'privateTraffic',
  'rollups',
  'eventsBuffer',
  'zeroPartyIntent',
  'seoDiffGuards',
  'clientEmails',
  'trackingSnippet',
  'genuisSiteKey',
  'passwordHash',
  'encryptedVault',
  'privateHomeCoordinates',
]);

export function assertNoConfidentialSeoFields(payload: unknown): { safe: boolean; violations: string[] } {
  const violations: string[] = [];
  const visit = (val: unknown, depth: number) => {
    if (depth > 8 || !val || typeof val !== 'object') return;
    if (Array.isArray(val)) {
      for (const item of val) visit(item, depth + 1);
      return;
    }
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (FORBIDDEN_SEO_PRIVATE_KEYS.has(k)) {
        violations.push(k);
      }
      visit(v, depth + 1);
    }
  };
  visit(payload, 0);
  return { safe: violations.length === 0, violations };
}

// --- Addendum Officiel : Stock Intelligence, Alert Center, Owner Insights, Seller Link ---
export const ExplorerStockMovementSchema = z.object({
  id: z.string().trim().min(2).max(120),
  explorerId: z.string().trim().min(1).max(120),
  variantId: z.string().trim().max(80).optional(),
  variantLabel: z.string().trim().max(120).optional(),
  type: z.enum(EXPLORER_STOCK_MOVEMENT_TYPES),
  quantity: z.number().int(), // signé ou positif selon le type
  previousStock: z.number().int().min(0),
  newStock: z.number().int().min(0),
  authorId: z.string().trim().min(1).max(120),
  origin: z.enum(['manual_ui', 'bulk_update', 'api_connector', 'reversal', 'initial']).default('manual_ui'),
  reference: z.string().trim().max(120).optional(),
  note: z.string().trim().max(320).optional(),
  reversesMovementId: z.string().trim().max(120).optional(),
  createdAt: z.string(),
});
export type ExplorerStockMovement = z.infer<typeof ExplorerStockMovementSchema>;

export const EXPLORER_ALERT_CATEGORIES = [
  'products',
  'stocks',
  'profiles',
  'claims',
  'demands',
  'contacts',
  'favorites',
  'saved_searches',
  'opportunities',
  'analytics',
  'followed_resources',
] as const;
export type ExplorerAlertCategory = (typeof EXPLORER_ALERT_CATEGORIES)[number];

export const EXPLORER_ALERT_CHANNELS = ['in_app', 'email', 'whatsapp', 'sms'] as const;
export type ExplorerAlertChannel = (typeof EXPLORER_ALERT_CHANNELS)[number];

export const EXPLORER_ALERT_FREQUENCIES = ['immediate', 'daily', 'weekly'] as const;
export type ExplorerAlertFrequency = (typeof EXPLORER_ALERT_FREQUENCIES)[number];

export interface ExplorerAlert {
  id: string;
  userId: string;
  organizationId: string;
  category: ExplorerAlertCategory;
  severity: 'info' | 'warning' | 'critical' | 'success';
  title: string;
  message: string;
  targetExplorerId?: string;
  dedupeKey?: string;
  channel: ExplorerAlertChannel;
  read: boolean;
  createdAt: string;
}

export interface ExplorerAlertPreference {
  userId: string;
  categories: Record<ExplorerAlertCategory, boolean>;
  channels: Record<ExplorerAlertChannel, boolean>;
  frequency: ExplorerAlertFrequency;
  paused: boolean;
  updatedAt: string;
}

export interface ExplorerOwnerMetricEvent {
  id: string;
  explorerId: string;
  eventType: 'impression' | 'view' | 'click' | 'profile_open' | 'contact_click' | 'demand_received';
  city?: string;
  term?: string;
  createdAt: string;
}

export interface ExplorerOwnerInsights {
  contractVersion: typeof EXPLORER_CONTRACT_VERSION;
  generatedAt: string;
  totals: {
    views: number;
    impressions: number;
    clicks: number;
    profileOpens: number;
    contacts: number;
    demandsReceived: number;
  };
  disclaimer: string;
  topResources: Array<{
    explorerId: string;
    title: string;
    resourceType: ExplorerResourceType;
    views: number;
    impressions: number;
    clicks: number;
    contacts: number;
  }>;
  topSearchedTerms: Array<{ term: string; count: number }>;
  topLocations: Array<{ location: string; count: number }>;
  dailySeries: Array<{
    date: string;
    views: number;
    impressions: number;
    clicks: number;
    contacts: number;
  }>;
  alertsCount: number;
  opportunitiesCount: number;
}

export const ExplorerSellerLinkSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'invalid_seller_slug'),
  ownerUserId: z.string().trim().min(1).max(120),
  organizationId: z.string().trim().min(1).max(120),
  displayName: z.string().trim().min(2).max(140),
  tagline: z.string().trim().max(260).optional(),
  publicPhone: z.string().trim().max(40).optional(),
  publicWhatsapp: z.string().trim().max(40).optional(),
  publicEmail: z.string().trim().email().max(140).optional().or(z.literal('')),
  publicLocationLabel: z.string().trim().max(180).optional(),
  websiteUrl: SafePublicUrlSchema.optional(),
  active: z.boolean().default(true),
  updatedAt: z.string(),
});
export type ExplorerSellerLink = z.infer<typeof ExplorerSellerLinkSchema>;

