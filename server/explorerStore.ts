import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ExplorerAlert,
  ExplorerAlertCategory,
  ExplorerAlertPreference,
  ExplorerDemand,
  ExplorerModerationCase,
  ExplorerOutboxItem,
  ExplorerOwnerMetricEvent,
  ExplorerResource,
  ExplorerReview,
  ExplorerSellerLink,
  ExplorerSponsoredEvent,
  ExplorerStockMovement,
  ExplorerStockMovementType,
  ExplorerWatchlistItem,
  ProfileClaim,
  SearchAnalyticsEvent,
} from '../shared/explorerContracts.js';
import { EXPLORER_ALERT_CATEGORIES } from '../shared/explorerContracts.js';
import { isProductionSeedBlocked } from './security.js';

export interface ExplorerAuditLogEntry {
  id: string;
  explorerId: string;
  namespacedId?: string;
  action: string;
  actorId: string;
  fromStatus?: string;
  toStatus?: string;
  note?: string;
  createdAt: string;
}

export interface ExplorerProcessedEventEntry {
  eventId: string;
  namespacedId: string;
  eventType: string;
  occurredAt: string;
  processedAt: string;
}

export interface ExplorerPricePoint {
  id: string;
  explorerId: string;
  price: number;
  currency: string;
  observedAt: string;
}

export interface ExplorerDemandAlertSubscription {
  id: string;
  demandId: string;
  userId: string;
  organizationId?: string;
  consentGranted: boolean;
  notifiedAt?: string;
  createdAt: string;
}

export interface ExplorerPersistedState {
  version: string;
  resources: ExplorerResource[];
  claims: ProfileClaim[];
  reviews: ExplorerReview[];
  demands: ExplorerDemand[];
  searchAnalytics: SearchAnalyticsEvent[];
  watchlist: ExplorerWatchlistItem[];
  outbox: ExplorerOutboxItem[];
  dlq: ExplorerOutboxItem[];
  moderationCases: ExplorerModerationCase[];
  sponsoredEvents: ExplorerSponsoredEvent[];
  processedEvents: ExplorerProcessedEventEntry[];
  auditLogs: ExplorerAuditLogEntry[];
  priceHistory: ExplorerPricePoint[];
  demandAlerts: ExplorerDemandAlertSubscription[];
  dismissedActivationPrompts: Record<string, string[]>; // explorerId -> dismissed prompt ids
  activationPromptMeta: Record<string, { lastShownAt: string; count: number; disabled?: boolean }>;
  stockMovements: ExplorerStockMovement[];
  alerts: ExplorerAlert[];
  alertPreferences: Record<string, ExplorerAlertPreference>;
  ownerMetricEvents: ExplorerOwnerMetricEvent[];
  sellerLinks: ExplorerSellerLink[];
  claimOtpChallenges: Record<string, { codeHash: string; expiresAt: string; attempts: number }>;
  lastSyncAt?: string;
  lastSyncError?: string;
}

const DATA_DIR = path.resolve(process.env.GENIUS_SEO_DATA_DIR || path.join(process.cwd(), 'data'));
const EXPLORER_STATE_FILE = path.join(DATA_DIR, 'explorer-index.json');

/**
 * Empêche toute fuite de coordonnées personnelles privées dans la table JSONB Supabase (§19 & §21).
 */
function sanitizeResourceForStorage(res: ExplorerResource): ExplorerResource {
  const addr = res.address;
  if (!addr) return res;
  const level = addr.personalPrivacyLevel;
  if (addr.addressKind === 'professional' && level === 'exact_public') {
    return res;
  }
  const effectiveLevel =
    addr.addressKind === 'professional' && level === 'private' ? 'city_only' : level;
  const maskedAddress = {
    countryCode: addr.countryCode,
    countryName: addr.countryName,
    adminLevel1: effectiveLevel === 'private' ? undefined : addr.adminLevel1,
    adminLevel2: effectiveLevel === 'private' || effectiveLevel === 'on_agreement' ? undefined : addr.adminLevel2,
    adminLevel3: effectiveLevel === 'exact_public' || effectiveLevel === 'approx_neighborhood' ? addr.adminLevel3 : undefined,
    locality: effectiveLevel === 'exact_public' || effectiveLevel === 'approx_neighborhood' ? addr.locality : undefined,
    street: effectiveLevel === 'exact_public' ? addr.street : undefined,
    buildingPlot: effectiveLevel === 'exact_public' ? addr.buildingPlot : undefined,
    unitDoor: effectiveLevel === 'exact_public' ? addr.unitDoor : undefined,
    landmark: effectiveLevel === 'exact_public' ? addr.landmark : undefined,
    lat:
      effectiveLevel === 'exact_public'
        ? addr.lat
        : effectiveLevel === 'approx_neighborhood' && typeof addr.lat === 'number'
          ? Number(addr.lat.toFixed(2))
          : null,
    lng:
      effectiveLevel === 'exact_public'
        ? addr.lng
        : effectiveLevel === 'approx_neighborhood' && typeof addr.lng === 'number'
          ? Number(addr.lng.toFixed(2))
          : null,
    addressKind: addr.addressKind,
    personalPrivacyLevel: addr.personalPrivacyLevel,
    provenance: addr.provenance,
  };
  const maskedLoc = {
    countryCode: addr.countryCode,
    adminLevel1: maskedAddress.adminLevel1,
    city: maskedAddress.adminLevel2,
    district: maskedAddress.adminLevel3,
    neighborhood: maskedAddress.locality,
    lat: maskedAddress.lat,
    lng: maskedAddress.lng,
    precision: (
      effectiveLevel === 'exact_public'
        ? 'exact'
        : effectiveLevel === 'approx_neighborhood'
          ? 'neighborhood'
          : effectiveLevel === 'city_only'
            ? 'city'
            : 'hidden'
    ) as 'exact' | 'neighborhood' | 'city' | 'hidden',
    displayLabel:
      effectiveLevel === 'private'
        ? addr.countryName || addr.countryCode
        : effectiveLevel === 'on_agreement'
          ? `${addr.adminLevel2 || addr.countryCode} (adresse communiquée après accord)`
          : [maskedAddress.locality, maskedAddress.adminLevel2, addr.countryCode].filter(Boolean).join(', '),
  };
  return {
    ...res,
    address: maskedAddress,
    publishableLocation: maskedLoc,
  };
}

function buildEmptyState(): ExplorerPersistedState {
  return {
    version: '1.0.0',
    resources: [],
    claims: [],
    reviews: [],
    demands: [],
    searchAnalytics: [],
    watchlist: [],
    outbox: [],
    dlq: [],
    moderationCases: [],
    sponsoredEvents: [],
    processedEvents: [],
    auditLogs: [],
    priceHistory: [],
    demandAlerts: [],
    dismissedActivationPrompts: {},
    activationPromptMeta: {},
    stockMovements: [],
    alerts: [],
    alertPreferences: {},
    ownerMetricEvents: [],
    sellerLinks: [],
    claimOtpChallenges: {},
  };
}

function buildDevSeedResources(): ExplorerResource[] {
  const now = new Date().toISOString();
  return [
    {
      explorerId: 'exp_wa_samsung_s24',
      namespacedId: 'whatsads:product:wa_prod_901',
      sourcePlatform: 'whatsads',
      sourceId: 'wa_prod_901',
      organizationId: 'org-whatsads-benin-01',
      ownerUserId: 'usr_wa_01',
      ownerName: 'Cotonou Tech Store',
      ownerType: 'business',
      resourceType: 'product',
      category: 'electronics',
      subcategory: 'Téléphones et appareils électroniques',
      tags: ['samsung', 'smartphone', 'galaxy', 'cotonou', 'livraison'],
      title: 'Samsung Galaxy S24 Ultra 256 Go — Neuf scellé',
      shortDescription: 'Smartphone Samsung officiel avec garantie 12 mois, paiement mobile ou espèces, livraison express à Cotonou et Abomey-Calavi.',
      canonicalUrl: 'https://cotonou-tech.example.com/samsung-s24',
      externalLinks: [{ label: 'Commander via WhatsAds', url: 'https://cotonou-tech.example.com/samsung-s24', kind: 'storefront' }],
      contactModes: ['whatsapp', 'phone', 'website_form'],
      publicContactPhone: '+229 01 97 00 11 22',
      publicWhatsapp: '+2290197001122',
      visibility: 'public',
      status: 'verified',
      availability: 'available',
      verificationStatus: 'verified',
      claimedByOwner: true,
      indexAuthorized: true,
      price: 590000,
      currency: 'XOF',
      address: {
        countryCode: 'BJ',
        countryName: 'Bénin',
        adminLevel1: 'Littoral',
        adminLevel2: 'Cotonou',
        adminLevel3: '5e Arrondissement',
        locality: 'Haie Vive',
        street: 'Boulevard de la Marina',
        landmark: 'Près du carrefour Erevan',
        lat: 6.3568,
        lng: 2.4048,
        addressKind: 'professional',
        personalPrivacyLevel: 'exact_public',
        provenance: 'owner_declared',
      },
      publishableLocation: {
        countryCode: 'BJ',
        adminLevel1: 'Littoral',
        city: 'Cotonou',
        district: '5e Arrondissement',
        neighborhood: 'Haie Vive',
        lat: 6.3568,
        lng: 2.4048,
        precision: 'exact',
        displayLabel: 'Haie Vive, Cotonou, Bénin',
      },
      deliveryZones: [
        { id: 'dz_cotonou', role: 'delivery', countryCode: 'BJ', city: 'Cotonou', radiusKm: 15, feeAmount: 1000, currency: 'XOF', estimatedDelay: '2h' },
        { id: 'dz_calavi', role: 'delivery', countryCode: 'BJ', city: 'Abomey-Calavi', radiusKm: 20, feeAmount: 1500, currency: 'XOF', estimatedDelay: '3h' },
      ],
      productDetails: {
        brand: 'Samsung',
        skuRef: 'SM-S928B-256',
        price: 590000,
        currency: 'XOF',
        variants: ['Noir Titane 256 Go', 'Gris Titane 512 Go'],
        stockCount: 8,
        stockDisplayMode: 'status_only',
        stockDeclaredManually: true,
        condition: 'new',
        deliveryAvailable: true,
        deliveryConditions: 'Livraison à domicile Cotonou & Abomey-Calavi',
        warranty: 'Garantie constructeur 12 mois',
      },
      fieldProvenance: {
        title: 'owner_declared',
        address: 'owner_declared',
        verificationStatus: 'verified_procedure',
      },
      completenessScore: 94,
      ratingAvg: 4.8,
      reviewsCount: 19,
      linkedSources: [{ platform: 'whatsads', namespacedId: 'whatsads:product:wa_prod_901', verifiedLink: true }],
      sponsoredCampaign: {
        campaignId: 'camp_wa_electronics_01',
        advertiserOrgId: 'org-whatsads-benin-01',
        label: 'Sponsorisé',
        placement: 'top_slot',
        targetCategories: ['electronics', 'computers'],
        targetCities: ['Cotonou', 'Abomey-Calavi'],
        active: true,
      },
      images: [],
      createdAt: now,
      updatedAt: now,
      lastSyncedAt: now,
    },
    {
      explorerId: 'exp_geniis_ai_acct',
      namespacedId: 'geniis:ai_agent:agent_compta_pro_01',
      sourcePlatform: 'geniis',
      sourceId: 'agent_compta_pro_01',
      organizationId: 'org-geniis-agents-01',
      ownerName: 'GENIIS Finance Labs',
      ownerType: 'ai_org',
      resourceType: 'ai_agent',
      category: 'ai_accounting',
      subcategory: 'Agent IA comptable',
      tags: ['comptable', 'agent ia', 'ohada', 'tva', 'bilan', 'facturation'],
      title: 'Koffi — Agent IA Comptable & Fiscalité SYSCOHADA',
      shortDescription: 'Agent IA spécialisé en tenue comptable, rapprochement bancaire, déclarations fiscales et suivi de trésorerie 24h/24.',
      canonicalUrl: 'https://geniis.example.com/agents/koffi-compta',
      externalLinks: [{ label: 'Recruter sur GENIIS', url: 'https://geniis.example.com/agents/koffi-compta', kind: 'booking' }],
      contactModes: ['in_app_request', 'website_form'],
      visibility: 'public',
      status: 'verified',
      availability: 'available',
      verificationStatus: 'verified',
      claimedByOwner: true,
      indexAuthorized: true,
      price: 49,
      currency: 'USD',
      address: {
        countryCode: 'BJ',
        countryName: 'Bénin',
        adminLevel1: 'Littoral',
        adminLevel2: 'Cotonou',
        locality: 'Ganhi',
        lat: 6.3552,
        lng: 2.4331,
        addressKind: 'professional',
        personalPrivacyLevel: 'city_only',
        provenance: 'authorized_source',
      },
      publishableLocation: {
        countryCode: 'BJ',
        adminLevel1: 'Littoral',
        city: 'Cotonou',
        precision: 'city',
        displayLabel: 'Cotonou, Bénin (Intervention à distance internationale)',
      },
      deliveryZones: [
        { id: 'dz_ai_bj', role: 'intervention', countryCode: 'BJ', city: 'Cotonou', estimatedDelay: 'Instantané' },
        { id: 'dz_ai_fr', role: 'intervention', countryCode: 'FR', city: 'Paris', estimatedDelay: 'Instantané' },
      ],
      agentDetails: {
        agentName: 'Koffi Compta IA',
        roleTitle: 'Agent IA Comptable Senior',
        skills: ['Saisie comptable', 'Audit TVA', 'Bilan SYSCOHADA', 'Relance factures'],
        missions: ['Clôture mensuelle', 'Contrôle de justificatifs', 'Préparation liasses'],
        authorizedTools: ['Export CSV/Excel', 'OCR Factures', 'Webhook Comptabilité'],
        languages: ['fr', 'en'],
        recruitmentMode: 'subscription',
        startingPrice: 49,
        currency: 'USD',
        isPrivateOrRecruited: false,
      },
      fieldProvenance: {
        agentDetails: 'authorized_source',
        verificationStatus: 'verified_procedure',
      },
      completenessScore: 92,
      ratingAvg: 4.9,
      reviewsCount: 34,
      linkedSources: [{ platform: 'geniis', namespacedId: 'geniis:ai_agent:agent_compta_pro_01', verifiedLink: true }],
      images: [],
      createdAt: now,
      updatedAt: now,
      lastSyncedAt: now,
    },
    {
      explorerId: 'exp_wa_abomey_resto',
      namespacedId: 'whatsads:business:wa_biz_calavi_01',
      sourcePlatform: 'whatsads',
      sourceId: 'wa_biz_calavi_01',
      organizationId: 'org-calavi-food-01',
      ownerName: 'Saveurs du Golfe',
      ownerType: 'business',
      resourceType: 'business',
      category: 'restaurant',
      subcategory: 'Restaurant & Traiteur',
      tags: ['restaurant', 'abomey-calavi', 'livraison', 'porto-novo', 'traiteur'],
      title: 'Saveurs du Golfe — Restaurant & Livraison Rapide',
      shortDescription: 'Cuisine béninoise et grillades sur place à Abomey-Calavi, avec livraison déclarée vers Cotonou et Porto-Novo pour commandes groupées.',
      canonicalUrl: 'https://saveurs-golfe.example.com',
      externalLinks: [{ label: 'Menu WhatsApp', url: 'https://saveurs-golfe.example.com', kind: 'whatsapp' }],
      contactModes: ['whatsapp', 'phone'],
      publicWhatsapp: '+2290196004455',
      visibility: 'public',
      status: 'verified',
      availability: 'available',
      verificationStatus: 'verified',
      claimedByOwner: true,
      indexAuthorized: true,
      price: 3500,
      currency: 'XOF',
      address: {
        countryCode: 'BJ',
        countryName: 'Bénin',
        adminLevel1: 'Atlantique',
        adminLevel2: 'Abomey-Calavi',
        adminLevel3: 'Godomey',
        locality: 'Togoudo',
        landmark: 'Carrefour IITA',
        lat: 6.4185,
        lng: 2.3264,
        addressKind: 'professional',
        personalPrivacyLevel: 'exact_public',
        provenance: 'owner_declared',
      },
      publishableLocation: {
        countryCode: 'BJ',
        adminLevel1: 'Atlantique',
        city: 'Abomey-Calavi',
        district: 'Godomey',
        neighborhood: 'Togoudo',
        lat: 6.4185,
        lng: 2.3264,
        precision: 'exact',
        displayLabel: 'Abomey-Calavi, Atlantique, Bénin',
      },
      deliveryZones: [
        { id: 'dz_calavi_1', role: 'delivery', countryCode: 'BJ', city: 'Abomey-Calavi', radiusKm: 12, feeAmount: 700, currency: 'XOF', estimatedDelay: '35 min' },
        { id: 'dz_pn_1', role: 'delivery', countryCode: 'BJ', city: 'Porto-Novo', radiusKm: 35, feeAmount: 2500, currency: 'XOF', estimatedDelay: '90 min' },
      ],
      businessDetails: {
        tradeName: 'Saveurs du Golfe',
        sector: 'Restauration',
        openingHours: 'Lun–Dim 09h00–23h00',
        publicPhone: '+229 01 96 00 44 55',
        offeringsSummary: ['Plats locaux', 'Grillades', 'Service traiteur entreprise'],
        deliveryAvailable: true,
      },
      fieldProvenance: { address: 'owner_declared', deliveryZones: 'owner_declared' },
      completenessScore: 89,
      ratingAvg: 4.6,
      reviewsCount: 14,
      linkedSources: [],
      images: [],
      createdAt: now,
      updatedAt: now,
      lastSyncedAt: now,
    },
    {
      explorerId: 'exp_gseo_wp_dev',
      namespacedId: 'genius-seo:professional:pro_wp_dakar_01',
      sourcePlatform: 'genius-seo',
      sourceId: 'pro_wp_dakar_01',
      organizationId: 'org-wp-expert-sn',
      ownerName: 'Atelier Web Dakarois',
      ownerType: 'business',
      resourceType: 'professional',
      category: 'developer',
      subcategory: 'Création WordPress & SEO',
      tags: ['wordpress', 'développeur', 'site web', 'seo', 'francophone', 'dakar'],
      title: 'Atelier Web Dakarois — Création WordPress & Performance SEO',
      shortDescription: 'Conception de sites WordPress et WooCommerce rapides, optimisation Core Web Vitals et accompagnement SEO francophone.',
      canonicalUrl: 'https://atelier-web-sn.example.com',
      externalLinks: [{ label: 'Visiter le site vitrine', url: 'https://atelier-web-sn.example.com', kind: 'website' }],
      contactModes: ['email', 'website_form'],
      publicContactEmail: 'contact@atelier-web-sn.example.com',
      visibility: 'public',
      status: 'verified',
      availability: 'available',
      verificationStatus: 'verified',
      claimedByOwner: true,
      indexAuthorized: true,
      price: 250000,
      currency: 'XOF',
      address: {
        countryCode: 'SN',
        countryName: 'Sénégal',
        adminLevel1: 'Dakar',
        adminLevel2: 'Dakar',
        adminLevel3: 'Almadies',
        locality: 'Ngor',
        lat: 14.75,
        lng: -17.52,
        addressKind: 'professional',
        personalPrivacyLevel: 'approx_neighborhood',
        provenance: 'owner_declared',
      },
      publishableLocation: {
        countryCode: 'SN',
        adminLevel1: 'Dakar',
        city: 'Dakar',
        district: 'Almadies',
        lat: 14.75,
        lng: -17.52,
        precision: 'neighborhood',
        displayLabel: 'Almadies, Dakar, Sénégal',
      },
      deliveryZones: [
        { id: 'dz_sn_remote', role: 'intervention', countryCode: 'SN', city: 'Dakar', estimatedDelay: '24h' },
        { id: 'dz_bj_remote', role: 'intervention', countryCode: 'BJ', city: 'Cotonou', estimatedDelay: 'À distance' },
      ],
      serviceDetails: {
        professionOrSpecialty: 'Développeur WordPress & Consultant SEO',
        skills: ['WordPress', 'WooCommerce', 'Core Web Vitals', 'SEO Technique'],
        experienceYears: 7,
        startingPrice: 250000,
        currency: 'XOF',
        pricingUnit: 'fixed',
        remoteCapable: true,
      },
      fieldProvenance: { serviceDetails: 'owner_declared', verificationStatus: 'verified_procedure' },
      completenessScore: 90,
      ratingAvg: 4.9,
      reviewsCount: 11,
      linkedSources: [],
      images: [],
      createdAt: now,
      updatedAt: now,
      lastSyncedAt: now,
    },
    {
      explorerId: 'exp_wa_cosmetics_wholesale',
      namespacedId: 'whatsads:business:wa_cosmetics_bj_01',
      sourcePlatform: 'whatsads',
      sourceId: 'wa_cosmetics_bj_01',
      organizationId: 'org-karite-wholesale',
      ownerName: 'Karité & Beauté Distribution',
      ownerType: 'business',
      resourceType: 'business',
      category: 'wholesaler',
      subcategory: 'Grossiste en produits cosmétiques',
      tags: ['grossiste', 'cosmétiques', 'karité', 'beauté', 'b2b', 'porto-novo'],
      title: 'Karité & Beauté Distribution — Grossiste Cosmétiques Naturels',
      shortDescription: 'Fournisseur et grossiste en produits cosmétiques naturels certifiés, beurre de karité brut et huiles pour boutiques et instituts.',
      canonicalUrl: 'https://karite-distrib.example.com',
      externalLinks: [{ label: 'Catalogue B2B', url: 'https://karite-distrib.example.com', kind: 'storefront' }],
      contactModes: ['whatsapp', 'email'],
      publicContactEmail: 'b2b@karite-distrib.example.com',
      publicWhatsapp: '+2290195112233',
      visibility: 'public',
      status: 'claimed',
      availability: 'available',
      verificationStatus: 'claimed',
      claimedByOwner: true,
      indexAuthorized: true,
      price: 120000,
      currency: 'XOF',
      address: {
        countryCode: 'BJ',
        countryName: 'Bénin',
        adminLevel1: 'Ouémé',
        adminLevel2: 'Porto-Novo',
        adminLevel3: '2e Arrondissement',
        locality: 'Ouando',
        lat: 6.4969,
        lng: 2.6289,
        addressKind: 'professional',
        personalPrivacyLevel: 'exact_public',
        provenance: 'owner_declared',
      },
      publishableLocation: {
        countryCode: 'BJ',
        adminLevel1: 'Ouémé',
        city: 'Porto-Novo',
        district: '2e Arrondissement',
        neighborhood: 'Ouando',
        lat: 6.4969,
        lng: 2.6289,
        precision: 'exact',
        displayLabel: 'Ouando, Porto-Novo, Bénin',
      },
      deliveryZones: [
        { id: 'dz_pn_2', role: 'delivery', countryCode: 'BJ', city: 'Porto-Novo', radiusKm: 15, feeAmount: 1000, currency: 'XOF', estimatedDelay: '2h' },
        { id: 'dz_cot_2', role: 'delivery', countryCode: 'BJ', city: 'Cotonou', radiusKm: 40, feeAmount: 2500, currency: 'XOF', estimatedDelay: '4h' },
      ],
      businessDetails: {
        tradeName: 'Karité & Beauté Distribution',
        sector: 'Cosmétique & Gros B2B',
        openingHours: 'Lun–Sam 08h30–18h30',
        offeringsSummary: ['Beurre de karité en gros', 'Savons noirs', 'Conditionnement marque blanche'],
        deliveryAvailable: true,
      },
      fieldProvenance: { address: 'owner_declared' },
      completenessScore: 86,
      ratingAvg: 4.7,
      reviewsCount: 9,
      linkedSources: [],
      images: [],
      createdAt: now,
      updatedAt: now,
      lastSyncedAt: now,
    },
  ];
}

class ExplorerStore {
  private state: ExplorerPersistedState;
  private supabase: SupabaseClient | null = null;
  private writeTimer: NodeJS.Timeout | null = null;
  private searchCache = new Map<string, { expiresAt: number; value: unknown }>();

  constructor() {
    this.state = this.loadLocal();
    if (!isProductionSeedBlocked() && this.state.resources.length === 0) {
      this.state.resources = buildDevSeedResources();
      this.saveLocalImmediate();
    } else if (isProductionSeedBlocked()) {
      this.scrubDemoSeedFromProduction();
    }
  }

  public attachSupabase(client: SupabaseClient | null) {
    this.supabase = client;
    if (client) {
      void this.hydrateFromSupabase();
    }
  }

  public async hydrateFromSupabase(): Promise<void> {
    if (!this.supabase) return;
    try {
      const [
        resRows,
        claimRows,
        revRows,
        dmdRows,
        wlRows,
        outboxRows,
        modRows,
        evtRows,
        auditRows,
        priceRows,
        alertRows,
      ] = await Promise.all([
        this.supabase.from('explorer_resources').select('payload').order('updated_at', { ascending: false }).limit(500),
        this.supabase.from('explorer_profile_claims').select('*').order('created_at', { ascending: false }).limit(300),
        this.supabase.from('explorer_reviews').select('payload').order('created_at', { ascending: false }).limit(500),
        this.supabase.from('explorer_demand_requests').select('payload').order('updated_at', { ascending: false }).limit(250),
        this.supabase.from('explorer_watchlist').select('payload').order('created_at', { ascending: false }).limit(500),
        this.supabase.from('explorer_sync_outbox').select('payload, status').order('updated_at', { ascending: false }).limit(250),
        this.supabase.from('explorer_moderation_cases').select('payload').order('updated_at', { ascending: false }).limit(250),
        this.supabase.from('explorer_processed_events').select('*').order('occurred_at', { ascending: false }).limit(1000),
        this.supabase.from('explorer_audit_logs').select('*').order('created_at', { ascending: false }).limit(500),
        this.supabase.from('explorer_price_history').select('*').order('observed_at', { ascending: false }).limit(500),
        this.supabase.from('explorer_demand_alerts').select('*').order('created_at', { ascending: false }).limit(500),
      ]);

      let changed = false;

      if (!resRows.error && Array.isArray(resRows.data) && resRows.data.length > 0) {
        const map = new Map(this.state.resources.map((r) => [r.namespacedId, r]));
        for (const row of resRows.data) {
          const item = row?.payload as ExplorerResource | undefined;
          if (!item?.namespacedId) continue;
          const local = map.get(item.namespacedId);
          if (!local || (item.updatedAt && item.updatedAt > local.updatedAt)) {
            // Preserve local owner private address if remote row was sanitized
            map.set(item.namespacedId, local?.address?.addressKind === 'personal' && local.address.personalPrivacyLevel !== 'exact_public'
              ? { ...item, address: local.address }
              : item);
            changed = true;
          }
        }
        this.state.resources = Array.from(map.values());
      }

      if (!claimRows.error && Array.isArray(claimRows.data) && claimRows.data.length > 0) {
        const map = new Map(this.state.claims.map((c) => [c.claimId, c]));
        for (const r of claimRows.data) {
          if (!r?.id || map.has(r.id)) continue;
          map.set(r.id, {
            contractVersion: '1.0.0',
            claimId: r.id,
            explorerId: r.explorer_id,
            namespacedId: r.namespaced_id,
            organizationId: r.organization_id,
            claimantUserId: r.claimant_user_id,
            claimantEmail: r.claimant_email,
            verificationMethod: r.verification_method,
            evidenceNote: r.evidence_note || '',
            status: r.status,
            reviewedBy: r.reviewed_by || undefined,
            reviewedAt: r.reviewed_at || undefined,
            createdAt: r.created_at,
          });
          changed = true;
        }
        this.state.claims = Array.from(map.values());
      }

      if (!revRows.error && Array.isArray(revRows.data) && revRows.data.length > 0) {
        const map = new Map(this.state.reviews.map((r) => [r.id, r]));
        for (const row of revRows.data) {
          const item = row?.payload as ExplorerReview | undefined;
          if (item?.id && !map.has(item.id)) {
            map.set(item.id, item);
            changed = true;
          }
        }
        this.state.reviews = Array.from(map.values());
      }

      if (!dmdRows.error && Array.isArray(dmdRows.data) && dmdRows.data.length > 0) {
        const map = new Map(this.state.demands.map((d) => [d.id, d]));
        for (const row of dmdRows.data) {
          const item = row?.payload as ExplorerDemand | undefined;
          if (item?.id && !map.has(item.id)) {
            map.set(item.id, item);
            changed = true;
          }
        }
        this.state.demands = Array.from(map.values());
      }

      if (!wlRows.error && Array.isArray(wlRows.data) && wlRows.data.length > 0) {
        const map = new Map(this.state.watchlist.map((w) => [w.id, w]));
        for (const row of wlRows.data) {
          const item = row?.payload as ExplorerWatchlistItem | undefined;
          if (item?.id && !map.has(item.id)) {
            map.set(item.id, item);
            changed = true;
          }
        }
        this.state.watchlist = Array.from(map.values());
      }

      if (!outboxRows.error && Array.isArray(outboxRows.data) && outboxRows.data.length > 0) {
        const obMap = new Map(this.state.outbox.map((o) => [o.eventId, o]));
        const dlqMap = new Map(this.state.dlq.map((o) => [o.eventId, o]));
        for (const row of outboxRows.data) {
          const item = row?.payload as ExplorerOutboxItem | undefined;
          if (!item?.eventId) continue;
          if (item.status === 'dlq') {
            if (!dlqMap.has(item.eventId)) {
              dlqMap.set(item.eventId, item);
              changed = true;
            }
          } else if (!obMap.has(item.eventId)) {
            obMap.set(item.eventId, item);
            changed = true;
          }
        }
        this.state.outbox = Array.from(obMap.values()).slice(0, 200);
        this.state.dlq = Array.from(dlqMap.values()).slice(0, 100);
      }

      if (!modRows.error && Array.isArray(modRows.data) && modRows.data.length > 0) {
        const map = new Map(this.state.moderationCases.map((m) => [m.id, m]));
        for (const row of modRows.data) {
          const item = row?.payload as ExplorerModerationCase | undefined;
          if (item?.id && !map.has(item.id)) {
            map.set(item.id, item);
            changed = true;
          }
        }
        this.state.moderationCases = Array.from(map.values());
      }

      if (!evtRows.error && Array.isArray(evtRows.data) && evtRows.data.length > 0) {
        const map = new Map(this.state.processedEvents.map((e) => [e.eventId, e]));
        for (const r of evtRows.data) {
          if (r?.event_id && !map.has(r.event_id)) {
            map.set(r.event_id, {
              eventId: r.event_id,
              namespacedId: r.namespaced_id,
              eventType: r.event_type,
              occurredAt: r.occurred_at,
              processedAt: r.processed_at,
            });
            changed = true;
          }
        }
        this.state.processedEvents = Array.from(map.values()).slice(0, 1000);
      }

      if (!auditRows.error && Array.isArray(auditRows.data) && auditRows.data.length > 0) {
        const map = new Map(this.state.auditLogs.map((a) => [a.id, a]));
        for (const r of auditRows.data) {
          if (r?.id && !map.has(r.id)) {
            map.set(r.id, {
              id: r.id,
              explorerId: r.explorer_id,
              namespacedId: r.namespaced_id || undefined,
              action: r.action,
              actorId: r.actor_id,
              fromStatus: r.from_status || undefined,
              toStatus: r.to_status || undefined,
              note: r.note || undefined,
              createdAt: r.created_at,
            });
            changed = true;
          }
        }
        this.state.auditLogs = Array.from(map.values()).slice(0, 500);
      }

      if (!priceRows.error && Array.isArray(priceRows.data) && priceRows.data.length > 0) {
        const map = new Map(this.state.priceHistory.map((p) => [p.id, p]));
        for (const r of priceRows.data) {
          if (r?.id && !map.has(r.id)) {
            map.set(r.id, {
              id: r.id,
              explorerId: r.explorer_id,
              price: Number(r.price),
              currency: r.currency || 'XOF',
              observedAt: r.observed_at,
            });
            changed = true;
          }
        }
        this.state.priceHistory = Array.from(map.values()).slice(0, 500);
      }

      if (!alertRows.error && Array.isArray(alertRows.data) && alertRows.data.length > 0) {
        const map = new Map(this.state.demandAlerts.map((a) => [a.id, a]));
        for (const r of alertRows.data) {
          if (r?.id && !map.has(r.id)) {
            map.set(r.id, {
              id: r.id,
              demandId: r.demand_id,
              userId: r.user_id,
              organizationId: r.organization_id || undefined,
              consentGranted: Boolean(r.consent_granted),
              notifiedAt: r.notified_at || undefined,
              createdAt: r.created_at,
            });
            changed = true;
          }
        }
        this.state.demandAlerts = Array.from(map.values()).slice(0, 500);
      }

      if (changed) {
        if (isProductionSeedBlocked()) {
          this.scrubDemoSeedFromProduction();
        }
        this.searchCache.clear();
        this.saveLocalImmediate();
      }
    } catch {
      // Non-fatal: fallback to local persisted index
    }
  }

  private scrubDemoSeedFromProduction() {
    const demoIds = new Set(buildDevSeedResources().map((r) => r.explorerId));
    const filtered = this.state.resources.filter((r) => !demoIds.has(r.explorerId));
    if (filtered.length !== this.state.resources.length) {
      this.state.resources = filtered;
      this.saveLocalImmediate();
    }
  }

  private loadLocal(): ExplorerPersistedState {
    try {
      if (fs.existsSync(EXPLORER_STATE_FILE)) {
        const raw = fs.readFileSync(EXPLORER_STATE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ExplorerPersistedState>;
        return {
          ...buildEmptyState(),
          ...parsed,
          resources: Array.isArray(parsed.resources) ? parsed.resources : [],
          claims: Array.isArray(parsed.claims) ? parsed.claims : [],
          reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
          demands: Array.isArray(parsed.demands) ? parsed.demands : [],
          searchAnalytics: Array.isArray(parsed.searchAnalytics) ? parsed.searchAnalytics.slice(0, 500) : [],
          watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
          outbox: Array.isArray(parsed.outbox) ? parsed.outbox.slice(0, 200) : [],
          dlq: Array.isArray(parsed.dlq) ? parsed.dlq.slice(0, 100) : [],
          moderationCases: Array.isArray(parsed.moderationCases) ? parsed.moderationCases : [],
          sponsoredEvents: Array.isArray(parsed.sponsoredEvents) ? parsed.sponsoredEvents.slice(0, 400) : [],
          processedEvents: Array.isArray(parsed.processedEvents) ? parsed.processedEvents.slice(0, 1000) : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, 500) : [],
          priceHistory: Array.isArray(parsed.priceHistory) ? parsed.priceHistory.slice(0, 500) : [],
          demandAlerts: Array.isArray(parsed.demandAlerts) ? parsed.demandAlerts.slice(0, 500) : [],
          dismissedActivationPrompts: parsed.dismissedActivationPrompts || {},
          activationPromptMeta: parsed.activationPromptMeta || {},
          stockMovements: Array.isArray(parsed.stockMovements) ? parsed.stockMovements.slice(0, 2000) : [],
          alerts: Array.isArray(parsed.alerts) ? parsed.alerts.slice(0, 1000) : [],
          alertPreferences: parsed.alertPreferences || {},
          ownerMetricEvents: Array.isArray(parsed.ownerMetricEvents) ? parsed.ownerMetricEvents.slice(0, 4000) : [],
          sellerLinks: Array.isArray(parsed.sellerLinks) ? parsed.sellerLinks : [],
          claimOtpChallenges: parsed.claimOtpChallenges || {},
        };
      }
    } catch {
      // Fallback to clean empty state
    }
    return buildEmptyState();
  }

  private saveLocalImmediate() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${EXPLORER_STATE_FILE}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
      // Retention caps for low server disk footprint
      const bounded: ExplorerPersistedState = {
        ...this.state,
        searchAnalytics: this.state.searchAnalytics.slice(0, 400),
        sponsoredEvents: this.state.sponsoredEvents.slice(0, 400),
        outbox: this.state.outbox.slice(0, 200),
        dlq: this.state.dlq.slice(0, 100),
        demands: this.state.demands.slice(0, 250),
      };
      fs.writeFileSync(tmp, JSON.stringify(bounded), 'utf8');
      fs.renameSync(tmp, EXPLORER_STATE_FILE);
    } catch {
      // Ignore read-only filesystem edge cases
    }
  }

  private schedulePersist() {
    this.searchCache.clear();
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => {
      this.saveLocalImmediate();
    }, 120);
  }

  private schedulePersistNoCacheClear() {
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => {
      this.saveLocalImmediate();
    }, 120);
  }

  public getCachedSearch<T>(cacheKey: string): T | null {
    const hit = this.searchCache.get(cacheKey);
    if (!hit) return null;
    if (hit.expiresAt < Date.now()) {
      this.searchCache.delete(cacheKey);
      return null;
    }
    return hit.value as T;
  }

  public setCachedSearch<T>(cacheKey: string, value: T, ttlMs = 15_000) {
    if (this.searchCache.size >= 100) {
      const oldest = this.searchCache.keys().next().value;
      if (oldest) this.searchCache.delete(oldest);
    }
    this.searchCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, value });
  }

  public getSnapshot(): ExplorerPersistedState {
    return this.state;
  }

  public upsertResource(resource: ExplorerResource): ExplorerResource {
    const idx = this.state.resources.findIndex(
      (r) => r.namespacedId === resource.namespacedId || r.explorerId === resource.explorerId
    );
    if (idx >= 0) {
      this.state.resources[idx] = resource;
    } else {
      this.state.resources.unshift(resource);
    }
    this.schedulePersist();
    void this.syncResourceToSupabase(resource);
    return resource;
  }

  public removeResource(explorerIdOrNamespacedId: string): boolean {
    const before = this.state.resources.length;
    const target = this.state.resources.find(
      (r) => r.explorerId === explorerIdOrNamespacedId || r.namespacedId === explorerIdOrNamespacedId
    );
    this.state.resources = this.state.resources.filter(
      (r) => r.explorerId !== explorerIdOrNamespacedId && r.namespacedId !== explorerIdOrNamespacedId
    );
    if (this.state.resources.length !== before) {
      this.schedulePersist();
      if (target && this.supabase) {
        void Promise.resolve(this.supabase.from('explorer_resources').delete().eq('id', target.explorerId)).catch(() => {});
      }
      return true;
    }
    return false;
  }

  public addClaim(claim: ProfileClaim) {
    this.state.claims.unshift(claim);
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_profile_claims').upsert({
          id: claim.claimId,
          explorer_id: claim.explorerId,
          namespaced_id: claim.namespacedId,
          organization_id: claim.organizationId,
          claimant_user_id: claim.claimantUserId,
          claimant_email: claim.claimantEmail,
          verification_method: claim.verificationMethod,
          status: claim.status,
          evidence_note: claim.evidenceNote,
          reviewed_by: claim.reviewedBy || null,
          reviewed_at: claim.reviewedAt || null,
          created_at: claim.createdAt,
        })
      ).catch(() => {});
    }
  }

  public updateClaim(claim: ProfileClaim) {
    const idx = this.state.claims.findIndex((c) => c.claimId === claim.claimId);
    if (idx >= 0) this.state.claims[idx] = claim;
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase
          .from('explorer_profile_claims')
          .update({
            status: claim.status,
            reviewed_by: claim.reviewedBy || null,
            reviewed_at: claim.reviewedAt || null,
          })
          .eq('id', claim.claimId)
      ).catch(() => {});
    }
  }

  public upsertReview(review: ExplorerReview) {
    const idx = this.state.reviews.findIndex((r) => r.id === review.id);
    if (idx >= 0) {
      this.state.reviews[idx] = review;
    } else {
      this.state.reviews.unshift(review);
    }
    // Recalculate ratingAvg & reviewsCount on target resource
    const visible = this.state.reviews.filter((r) => r.explorerId === review.explorerId && r.moderationStatus === 'visible');
    const resIdx = this.state.resources.findIndex((r) => r.explorerId === review.explorerId);
    if (resIdx >= 0) {
      const avg = visible.length > 0 ? Number((visible.reduce((s, r) => s + r.rating, 0) / visible.length).toFixed(2)) : 0;
      this.state.resources[resIdx] = {
        ...this.state.resources[resIdx],
        ratingAvg: avg,
        reviewsCount: visible.length,
        updatedAt: new Date().toISOString(),
      };
      void this.syncResourceToSupabase(this.state.resources[resIdx]);
    }
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_reviews').upsert({
          id: review.id,
          explorer_id: review.explorerId,
          author_user_id: review.authorUserId,
          rating: review.rating,
          verification_tier: review.verificationTier,
          moderation_status: review.moderationStatus,
          abuse_reports_count: review.abuseReportsCount,
          payload: review,
          created_at: review.createdAt,
          updated_at: review.updatedAt,
        })
      ).catch(() => {});
    }
    return review;
  }

  public recordSearchAnalytics(evt: SearchAnalyticsEvent) {
    this.state.searchAnalytics.unshift(evt);
    if (this.state.searchAnalytics.length > 400) {
      this.state.searchAnalytics = this.state.searchAnalytics.slice(0, 400);
    }
    this.schedulePersist();
  }

  public upsertDemand(demand: ExplorerDemand) {
    const idx = this.state.demands.findIndex((d) => d.id === demand.id);
    if (idx >= 0) {
      this.state.demands[idx] = demand;
    } else {
      this.state.demands.unshift(demand);
    }
    if (this.state.demands.length > 250) {
      this.state.demands = this.state.demands.slice(0, 250);
    }
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_demand_requests').upsert({
          id: demand.id,
          query_normalized: demand.normalizedTopic,
          category: demand.category,
          resource_type: demand.resourceType || null,
          country_code: demand.countryCode,
          city: demand.city || null,
          district: demand.district || null,
          needs_delivery: demand.needsDelivery,
          occurrences_count: demand.occurrencesCount,
          status: demand.status,
          payload: demand,
          created_at: demand.createdAt,
          updated_at: demand.updatedAt,
        })
      ).catch(() => {});
    }
    return demand;
  }

  public addWatchlistItem(item: ExplorerWatchlistItem) {
    const exists = this.state.watchlist.find(
      (w) => w.userId === item.userId && w.kind === item.kind && w.targetExplorerId === item.targetExplorerId && w.targetTitle === item.targetTitle
    );
    if (exists) return exists;
    this.state.watchlist.unshift(item);
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_watchlist').upsert({
          id: item.id,
          user_id: item.userId,
          organization_id: item.organizationId,
          kind: item.kind,
          target_explorer_id: item.targetExplorerId || null,
          payload: item,
          created_at: item.createdAt,
        })
      ).catch(() => {});
    }
    return item;
  }

  public removeWatchlistItem(id: string, userId: string): boolean {
    const before = this.state.watchlist.length;
    this.state.watchlist = this.state.watchlist.filter((w) => !(w.id === id && w.userId === userId));
    if (this.state.watchlist.length !== before) {
      this.schedulePersist();
      if (this.supabase) {
        void Promise.resolve(this.supabase.from('explorer_watchlist').delete().eq('id', id).eq('user_id', userId)).catch(() => {});
      }
      return true;
    }
    return false;
  }

  public enqueueOutbox(item: ExplorerOutboxItem) {
    // Idempotence sur eventId
    if (this.state.outbox.some((o) => o.eventId === item.eventId) || this.state.dlq.some((d) => d.eventId === item.eventId)) {
      return;
    }
    this.state.outbox.unshift(item);
    if (this.state.outbox.length > 200) {
      this.state.outbox = this.state.outbox.slice(0, 200);
    }
    this.schedulePersist();
    this.syncOutboxToSupabase(item);
  }

  public updateOutboxItem(item: ExplorerOutboxItem) {
    const idx = this.state.outbox.findIndex((o) => o.id === item.id || o.eventId === item.eventId);
    if (idx >= 0) {
      if (item.status === 'dlq') {
        this.state.outbox.splice(idx, 1);
        this.state.dlq.unshift(item);
        if (this.state.dlq.length > 100) this.state.dlq = this.state.dlq.slice(0, 100);
      } else {
        this.state.outbox[idx] = item;
      }
    }
    if (item.status === 'sent') {
      this.state.lastSyncAt = new Date().toISOString();
      this.state.lastSyncError = undefined;
    } else if (item.lastError) {
      this.state.lastSyncError = item.lastError;
    }
    this.schedulePersist();
    this.syncOutboxToSupabase(item);
  }

  private syncOutboxToSupabase(item: ExplorerOutboxItem) {
    if (!this.supabase) return;
    void Promise.resolve(
      this.supabase.from('explorer_sync_outbox').upsert({
        id: item.id,
        event_id: item.eventId,
        event_type: item.eventType,
        namespaced_id: item.namespacedId,
        organization_id: item.organizationId,
        status: item.status,
        attempts: item.attempts,
        next_attempt_at: item.nextAttemptAt || null,
        last_error: item.lastError || null,
        payload: item,
        created_at: item.createdAt,
        updated_at: item.updatedAt,
      })
    ).catch(() => {});
  }

  public upsertModerationCase(mc: ExplorerModerationCase) {
    const idx = this.state.moderationCases.findIndex((c) => c.id === mc.id);
    if (idx >= 0) this.state.moderationCases[idx] = mc;
    else this.state.moderationCases.unshift(mc);
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_moderation_cases').upsert({
          id: mc.id,
          explorer_id: mc.explorerId,
          namespaced_id: mc.namespacedId,
          reason: mc.reason,
          status: mc.status,
          payload: mc,
          created_at: mc.createdAt,
          updated_at: mc.updatedAt,
        })
      ).catch(() => {});
    }
  }

  public hasProcessedEvent(eventId: string): boolean {
    return this.state.processedEvents.some((e) => e.eventId === eventId);
  }

  public getLastEventOccurredAt(namespacedId: string): string | null {
    const matches = this.state.processedEvents.filter((e) => e.namespacedId === namespacedId);
    if (matches.length === 0) return null;
    matches.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
    return matches[0].occurredAt;
  }

  public markProcessedEvent(eventId: string, namespacedId: string, eventType: string, occurredAt: string) {
    if (this.hasProcessedEvent(eventId)) return;
    const entry: ExplorerProcessedEventEntry = {
      eventId,
      namespacedId,
      eventType,
      occurredAt,
      processedAt: new Date().toISOString(),
    };
    this.state.processedEvents.unshift(entry);
    if (this.state.processedEvents.length > 1000) {
      this.state.processedEvents = this.state.processedEvents.slice(0, 1000);
    }
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_processed_events').upsert({
          event_id: entry.eventId,
          namespaced_id: entry.namespacedId,
          event_type: entry.eventType,
          occurred_at: entry.occurredAt,
          processed_at: entry.processedAt,
        })
      ).catch(() => {});
    }
  }

  public recordAuditLog(input: Omit<ExplorerAuditLogEntry, 'id' | 'createdAt'>): ExplorerAuditLogEntry {
    const entry: ExplorerAuditLogEntry = {
      id: `aud_${crypto.randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
      ...input,
    };
    this.state.auditLogs.unshift(entry);
    if (this.state.auditLogs.length > 500) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 500);
    }
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_audit_logs').insert({
          id: entry.id,
          explorer_id: entry.explorerId,
          namespaced_id: entry.namespacedId || null,
          action: entry.action,
          actor_id: entry.actorId,
          from_status: entry.fromStatus || null,
          to_status: entry.toStatus || null,
          note: entry.note || null,
          created_at: entry.createdAt,
        })
      ).catch(() => {});
    }
    return entry;
  }

  public recordPricePoint(explorerId: string, price: number, currency: string): ExplorerPricePoint {
    const point: ExplorerPricePoint = {
      id: `pr_${crypto.randomBytes(6).toString('hex')}`,
      explorerId,
      price,
      currency: currency || 'XOF',
      observedAt: new Date().toISOString(),
    };
    this.state.priceHistory.unshift(point);
    if (this.state.priceHistory.length > 500) {
      this.state.priceHistory = this.state.priceHistory.slice(0, 500);
    }
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_price_history').insert({
          id: point.id,
          explorer_id: point.explorerId,
          price: point.price,
          currency: point.currency,
          observed_at: point.observedAt,
        })
      ).catch(() => {});
    }
    return point;
  }

  public addDemandAlert(sub: Omit<ExplorerDemandAlertSubscription, 'id' | 'createdAt'>): ExplorerDemandAlertSubscription {
    const existing = this.state.demandAlerts.find((a) => a.demandId === sub.demandId && a.userId === sub.userId);
    if (existing) return existing;
    const entry: ExplorerDemandAlertSubscription = {
      id: `da_${crypto.randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
      ...sub,
    };
    this.state.demandAlerts.unshift(entry);
    if (this.state.demandAlerts.length > 500) {
      this.state.demandAlerts = this.state.demandAlerts.slice(0, 500);
    }
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_demand_alerts').upsert({
          id: entry.id,
          demand_id: entry.demandId,
          user_id: entry.userId,
          organization_id: entry.organizationId || null,
          consent_granted: entry.consentGranted,
          notified_at: entry.notifiedAt || null,
          created_at: entry.createdAt,
        })
      ).catch(() => {});
    }
    return entry;
  }

  public markDemandAlertNotified(alertId: string) {
    const item = this.state.demandAlerts.find((a) => a.id === alertId);
    if (!item) return;
    item.notifiedAt = new Date().toISOString();
    this.schedulePersist();
    if (this.supabase) {
      void Promise.resolve(
        this.supabase.from('explorer_demand_alerts').update({ notified_at: item.notifiedAt }).eq('id', alertId)
      ).catch(() => {});
    }
  }

  public recordSponsoredEvent(evt: ExplorerSponsoredEvent): { duplicate: boolean } {
    if (this.state.sponsoredEvents.some((e) => e.eventId === evt.eventId || (evt.dedupeHash && e.dedupeHash === evt.dedupeHash))) {
      return { duplicate: true };
    }
    this.state.sponsoredEvents.unshift(evt);
    if (this.state.sponsoredEvents.length > 400) {
      this.state.sponsoredEvents = this.state.sponsoredEvents.slice(0, 400);
    }
    this.schedulePersist();
    return { duplicate: false };
  }

  public dismissActivationPrompt(explorerId: string, promptId: string) {
    const current = this.state.dismissedActivationPrompts[explorerId] || [];
    if (!current.includes(promptId)) {
      this.state.dismissedActivationPrompts[explorerId] = [...current, promptId].slice(0, 20);
      this.schedulePersist();
    }
  }

  public setActivationPromptsDisabled(explorerId: string, disabled: boolean) {
    const prev = this.state.activationPromptMeta[explorerId] || { lastShownAt: new Date(0).toISOString(), count: 0 };
    this.state.activationPromptMeta[explorerId] = { ...prev, disabled };
    this.schedulePersist();
  }

  public recordActivationPromptShown(explorerId: string) {
    const prev = this.state.activationPromptMeta[explorerId] || { lastShownAt: new Date(0).toISOString(), count: 0 };
    this.state.activationPromptMeta[explorerId] = {
      ...prev,
      lastShownAt: new Date().toISOString(),
      count: prev.count + 1,
    };
    this.schedulePersist();
  }

  private async syncResourceToSupabase(resource: ExplorerResource) {
    if (!this.supabase) return;
    try {
      // CRITICAL P0: Always sanitize personal address/GPS BEFORE writing JSONB payload to Supabase
      const safePayload = sanitizeResourceForStorage(resource);
      await this.supabase.from('explorer_resources').upsert({
        id: safePayload.explorerId,
        namespaced_id: safePayload.namespacedId,
        source_platform: safePayload.sourcePlatform,
        source_id: safePayload.sourceId,
        organization_id: safePayload.organizationId,
        owner_user_id: safePayload.ownerUserId || null,
        resource_type: safePayload.resourceType,
        category: safePayload.category,
        title: safePayload.title,
        visibility: safePayload.visibility,
        status: safePayload.status,
        availability: safePayload.availability,
        index_authorized: safePayload.indexAuthorized,
        country_code: safePayload.publishableLocation?.countryCode || safePayload.address?.countryCode || null,
        city: safePayload.publishableLocation?.city || safePayload.address?.adminLevel2 || null,
        lat: safePayload.publishableLocation?.precision === 'exact' ? safePayload.publishableLocation?.lat ?? null : null,
        lng: safePayload.publishableLocation?.precision === 'exact' ? safePayload.publishableLocation?.lng ?? null : null,
        completeness_score: safePayload.completenessScore,
        rating_avg: safePayload.ratingAvg,
        reviews_count: safePayload.reviewsCount,
        payload: safePayload,
        last_synced_at: safePayload.lastSyncedAt || safePayload.updatedAt,
        created_at: safePayload.createdAt,
        updated_at: safePayload.updatedAt,
      });
    } catch {
      // Non-fatal: local store remains authoritative fallback
    }
  }

  // --- Addendum Officiel : Stock Intelligence (atomique, immuable, écriture inverse) ---
  public applyStockMovement(input: {
    explorerId: string;
    variantId?: string;
    type: ExplorerStockMovementType;
    quantity: number;
    authorId: string;
    origin: ExplorerStockMovement['origin'];
    reference?: string;
    note?: string;
    reversesMovementId?: string;
  }):
    | { ok: true; movement: ExplorerStockMovement; resource: ExplorerResource; alertCreated?: ExplorerAlert }
    | { ok: false; error: string } {
    const resource = this.state.resources.find((r) => r.explorerId === input.explorerId);
    if (!resource) return { ok: false, error: 'explorer_profile_not_found' };
    if (!Number.isInteger(input.quantity) || (input.type !== 'correction' && input.type !== 'reversal' && input.quantity === 0)) {
      return { ok: false, error: 'invalid_stock_quantity' };
    }

    const now = new Date().toISOString();
    const productDetails = {
      currency: resource.currency || 'XOF',
      deliveryAvailable: false,
      stockDisplayMode: 'status_only' as const,
      stockDeclaredManually: true,
      ...(resource.productDetails || {}),
    };

    let signedDelta = input.quantity;
    let effectiveVariantId = input.variantId;
    if (input.type === 'reversal') {
      if (!input.reversesMovementId) {
        return { ok: false, error: 'reversal_target_required' };
      }
      const target = this.state.stockMovements.find(
        (m) => m.id === input.reversesMovementId && m.explorerId === input.explorerId
      );
      if (!target) {
        return { ok: false, error: 'reversal_target_not_found' };
      }
      if (target.type === 'reversal') {
        return { ok: false, error: 'cannot_reverse_reversal' };
      }
      const alreadyReversed = this.state.stockMovements.some(
        (m) => m.explorerId === input.explorerId && m.reversesMovementId === target.id
      );
      if (alreadyReversed) {
        return { ok: false, error: 'movement_already_reversed' };
      }
      // Enforce exact inverse delta and target variant from immutable ledger record
      signedDelta = -target.quantity;
      effectiveVariantId = target.variantId;
    } else if (['sale', 'out', 'loss'].includes(input.type)) {
      signedDelta = -Math.abs(input.quantity);
    } else if (['in', 'restock', 'return'].includes(input.type)) {
      signedDelta = Math.abs(input.quantity);
    }

    const hasVariants = Array.isArray(productDetails.variantItems) && productDetails.variantItems.length > 0;
    if (hasVariants && !effectiveVariantId && input.type !== 'reversal') {
      return { ok: false, error: 'variant_selection_required' };
    }

    let previousStock = typeof productDetails.stockCount === 'number' ? productDetails.stockCount : 0;
    let newStock = previousStock;
    let variantLabel: string | undefined;

    if (effectiveVariantId && hasVariants) {
      const idx = productDetails.variantItems!.findIndex((v) => v.id === effectiveVariantId);
      if (idx < 0) return { ok: false, error: 'variant_not_found' };
      const variant = productDetails.variantItems![idx];
      variantLabel = variant.label;
      previousStock = variant.stockCount;
      newStock =
        input.type === 'correction'
          ? input.quantity
          : previousStock + signedDelta;
      if (newStock < 0) {
        return { ok: false, error: 'negative_stock_not_allowed' };
      }
      const nextVariants = [...productDetails.variantItems!];
      nextVariants[idx] = { ...variant, stockCount: newStock };
      productDetails.variantItems = nextVariants;
      productDetails.stockCount = nextVariants.reduce((sum, v) => sum + v.stockCount, 0);
    } else {
      newStock =
        input.type === 'correction'
          ? input.quantity
          : previousStock + signedDelta;
      if (newStock < 0) {
        return { ok: false, error: 'negative_stock_not_allowed' };
      }
      productDetails.stockCount = newStock;
    }

    productDetails.stockLastUpdatedAt = now;

    const movement: ExplorerStockMovement = {
      id: `stk_${crypto.randomBytes(6).toString('hex')}`,
      explorerId: resource.explorerId,
      variantId: effectiveVariantId,
      variantLabel,
      type: input.type,
      quantity: input.type === 'correction' ? newStock - previousStock : signedDelta,
      previousStock,
      newStock,
      authorId: input.authorId,
      origin: input.origin,
      reference: input.reference?.trim() || undefined,
      note: input.note?.trim() || undefined,
      reversesMovementId: input.reversesMovementId,
      createdAt: now,
    };

    const totalStock = typeof productDetails.stockCount === 'number' ? productDetails.stockCount : newStock;
    const minThreshold = typeof productDetails.minStockThreshold === 'number' ? productDetails.minStockThreshold : 5;
    const updatedResource = this.upsertResource({
      ...resource,
      productDetails,
      availability: totalStock <= 0 ? 'out_of_stock' : totalStock <= minThreshold ? 'limited' : 'available',
      updatedAt: now,
    });

    this.state.stockMovements.unshift(movement);
    if (this.state.stockMovements.length > 2000) {
      this.state.stockMovements = this.state.stockMovements.slice(0, 2000);
    }

    let alertCreated: ExplorerAlert | undefined;
    if (updatedResource.ownerUserId) {
      if (newStock <= 0) {
        alertCreated = this.addAlert({
          userId: updatedResource.ownerUserId,
          organizationId: updatedResource.organizationId,
          category: 'stocks',
          severity: 'critical',
          title: `Rupture de stock : ${updatedResource.title}`,
          message: variantLabel
            ? `La variante « ${variantLabel} » est en rupture de stock.`
            : `Le stock déclaré est tombé à 0 unité.`,
          targetExplorerId: updatedResource.explorerId,
          dedupeKey: `stock_out:${updatedResource.explorerId}:${effectiveVariantId || 'main'}`,
          channel: 'in_app',
        });
      } else if (newStock <= minThreshold) {
        alertCreated = this.addAlert({
          userId: updatedResource.ownerUserId,
          organizationId: updatedResource.organizationId,
          category: 'stocks',
          severity: 'warning',
          title: `Stock faible : ${updatedResource.title}`,
          message: variantLabel
            ? `Plus que ${newStock} unité(s) sur « ${variantLabel} » (seuil : ${minThreshold}).`
            : `Plus que ${newStock} unité(s) en stock (seuil : ${minThreshold}).`,
          targetExplorerId: updatedResource.explorerId,
          dedupeKey: `stock_low:${updatedResource.explorerId}:${effectiveVariantId || 'main'}:${newStock}`,
          channel: 'in_app',
        });
      } else if (previousStock <= 0 && newStock > 0) {
        alertCreated = this.addAlert({
          userId: updatedResource.ownerUserId,
          organizationId: updatedResource.organizationId,
          category: 'stocks',
          severity: 'success',
          title: `Réapprovisionnement : ${updatedResource.title}`,
          message: `Stock mis à jour à ${newStock} unité(s).`,
          targetExplorerId: updatedResource.explorerId,
          dedupeKey: `stock_restock:${updatedResource.explorerId}:${now.slice(0, 10)}`,
          channel: 'in_app',
        });
      }
    }

    this.schedulePersist();
    return { ok: true, movement, resource: updatedResource, alertCreated };
  }

  public recordInitialStockMovement(input: {
    explorerId: string;
    variantId?: string;
    variantLabel?: string;
    quantity: number;
    authorId: string;
    note?: string;
  }): ExplorerStockMovement | null {
    const qty = Math.floor(input.quantity);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    const now = new Date().toISOString();
    const movement: ExplorerStockMovement = {
      id: `stk_${crypto.randomBytes(6).toString('hex')}`,
      explorerId: input.explorerId,
      variantId: input.variantId,
      variantLabel: input.variantLabel,
      type: 'in',
      quantity: qty,
      previousStock: 0,
      newStock: qty,
      authorId: input.authorId,
      origin: 'initial',
      note: input.note?.trim() || 'Stock initial à la création du produit',
      createdAt: now,
    };
    this.state.stockMovements.unshift(movement);
    if (this.state.stockMovements.length > 2000) {
      this.state.stockMovements = this.state.stockMovements.slice(0, 2000);
    }
    this.schedulePersistNoCacheClear();
    return movement;
  }

  public listStockMovements(explorerId: string): ExplorerStockMovement[] {
    return this.state.stockMovements.filter((m) => m.explorerId === explorerId);
  }

  // --- Alert Center (11 catégories, anti-doublon, préférences) ---
  public getDefaultAlertPreferences(userId: string): ExplorerAlertPreference {
    const categories = {} as Record<ExplorerAlertCategory, boolean>;
    for (const c of EXPLORER_ALERT_CATEGORIES) categories[c] = true;
    return {
      userId,
      categories,
      channels: { in_app: true, email: true, whatsapp: false, sms: false },
      frequency: 'immediate',
      paused: false,
      updatedAt: new Date().toISOString(),
    };
  }

  public getAlertPreferences(userId: string): ExplorerAlertPreference {
    return this.state.alertPreferences[userId] || this.getDefaultAlertPreferences(userId);
  }

  public saveAlertPreferences(pref: ExplorerAlertPreference): ExplorerAlertPreference {
    const next = { ...pref, updatedAt: new Date().toISOString() };
    this.state.alertPreferences[pref.userId] = next;
    this.schedulePersistNoCacheClear();
    return next;
  }

  public addAlert(input: {
    userId: string;
    organizationId: string;
    category: ExplorerAlertCategory;
    severity: ExplorerAlert['severity'];
    title: string;
    message: string;
    targetExplorerId?: string;
    dedupeKey?: string;
    channel?: ExplorerAlert['channel'];
  }): ExplorerAlert | undefined {
    const prefs = this.getAlertPreferences(input.userId);
    if (prefs.paused || prefs.categories[input.category] === false) {
      return undefined;
    }
    if (input.dedupeKey) {
      const sixHoursAgo = Date.now() - 6 * 60 * 60 * 1000;
      const dup = this.state.alerts.find(
        (a) => a.userId === input.userId && a.dedupeKey === input.dedupeKey && Date.parse(a.createdAt) > sixHoursAgo
      );
      if (dup) return undefined;
    }
    const alert: ExplorerAlert = {
      id: `alt_${crypto.randomBytes(6).toString('hex')}`,
      userId: input.userId,
      organizationId: input.organizationId,
      category: input.category,
      severity: input.severity,
      title: input.title.slice(0, 180),
      message: input.message.slice(0, 500),
      targetExplorerId: input.targetExplorerId,
      dedupeKey: input.dedupeKey,
      channel: input.channel || 'in_app',
      read: false,
      createdAt: new Date().toISOString(),
    };
    this.state.alerts.unshift(alert);
    if (this.state.alerts.length > 1000) {
      this.state.alerts = this.state.alerts.slice(0, 1000);
    }
    this.schedulePersistNoCacheClear();
    return alert;
  }

  public listAlertsForUser(userId: string, organizationId?: string): ExplorerAlert[] {
    return this.state.alerts.filter(
      (a) => a.userId === userId || (organizationId && a.organizationId === organizationId && a.category === 'demands')
    );
  }

  public markAlertRead(alertId: string, userId: string, organizationId?: string): boolean {
    const found = this.state.alerts.find(
      (a) =>
        a.id === alertId &&
        (a.userId === userId || (organizationId && a.organizationId === organizationId && a.category === 'demands'))
    );
    if (!found) return false;
    found.read = true;
    this.schedulePersistNoCacheClear();
    return true;
  }

  public markAllAlertsRead(userId: string, organizationId?: string): number {
    let count = 0;
    for (const a of this.state.alerts) {
      const owns = a.userId === userId || Boolean(organizationId && a.organizationId === organizationId && a.category === 'demands');
      if (owns && !a.read) {
        a.read = true;
        count += 1;
      }
    }
    if (count > 0) this.schedulePersistNoCacheClear();
    return count;
  }

  // --- Owner Insights (événements réels uniquement, jamais de conversion inventée) ---
  public recordOwnerMetricEvent(input: {
    explorerId: string;
    eventType: ExplorerOwnerMetricEvent['eventType'];
    city?: string;
    term?: string;
  }) {
    const evt: ExplorerOwnerMetricEvent = {
      id: `met_${crypto.randomBytes(6).toString('hex')}`,
      explorerId: input.explorerId,
      eventType: input.eventType,
      city: input.city?.slice(0, 100),
      term: input.term?.slice(0, 120),
      createdAt: new Date().toISOString(),
    };
    this.state.ownerMetricEvents.unshift(evt);
    if (this.state.ownerMetricEvents.length > 4000) {
      this.state.ownerMetricEvents = this.state.ownerMetricEvents.slice(0, 4000);
    }
    this.schedulePersistNoCacheClear();
  }

  // --- Seller Link (lien vendeur partageable) ---
  public upsertSellerLink(link: ExplorerSellerLink): ExplorerSellerLink {
    const idx = this.state.sellerLinks.findIndex((s) => s.ownerUserId === link.ownerUserId);
    if (idx >= 0) this.state.sellerLinks[idx] = link;
    else this.state.sellerLinks.unshift(link);
    this.schedulePersist();
    return link;
  }

  public getSellerLinkByOwner(userId: string): ExplorerSellerLink | undefined {
    return this.state.sellerLinks.find((s) => s.ownerUserId === userId);
  }

  // Keep inactive/paused links reserved to their owner so another user cannot hijack the slug
  public getSellerLinkBySlug(slug: string): ExplorerSellerLink | undefined {
    const clean = slug.trim().toLowerCase();
    return this.state.sellerLinks.find((s) => s.slug.toLowerCase() === clean);
  }

  // --- Claim OTP challenges ---
  public saveClaimOtpChallenge(claimId: string, codeHash: string, expiresAt: string) {
    this.state.claimOtpChallenges[claimId] = { codeHash, expiresAt, attempts: 0 };
    this.schedulePersistNoCacheClear();
  }

  public getClaimOtpChallenge(claimId: string) {
    return this.state.claimOtpChallenges[claimId];
  }

  public recordClaimOtpFailure(claimId: string, maxAttempts = 5): { attempts: number; locked: boolean } {
    const ch = this.state.claimOtpChallenges[claimId];
    if (!ch) return { attempts: maxAttempts, locked: true };
    ch.attempts += 1;
    if (ch.attempts >= maxAttempts) {
      delete this.state.claimOtpChallenges[claimId];
      this.schedulePersistNoCacheClear();
      return { attempts: ch.attempts, locked: true };
    }
    this.schedulePersistNoCacheClear();
    return { attempts: ch.attempts, locked: false };
  }

  public consumeClaimOtpChallenge(claimId: string) {
    delete this.state.claimOtpChallenges[claimId];
    this.schedulePersistNoCacheClear();
  }
}

export const explorerStore = new ExplorerStore();
