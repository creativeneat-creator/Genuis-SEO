import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ExplorerDemand,
  ExplorerModerationCase,
  ExplorerOutboxItem,
  ExplorerResource,
  ExplorerReview,
  ExplorerSponsoredEvent,
  ExplorerWatchlistItem,
  ProfileClaim,
  SearchAnalyticsEvent,
} from '../shared/explorerContracts.js';
import { isProductionSeedBlocked } from './security.js';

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
  dismissedActivationPrompts: Record<string, string[]>; // explorerId -> dismissed prompt ids
  activationPromptMeta: Record<string, { lastShownAt: string; count: number }>;
  lastSyncAt?: string;
  lastSyncError?: string;
}

const DATA_DIR = path.resolve(process.env.GENIUS_SEO_DATA_DIR || path.join(process.cwd(), 'data'));
const EXPLORER_STATE_FILE = path.join(DATA_DIR, 'explorer-index.json');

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
    dismissedActivationPrompts: {},
    activationPromptMeta: {},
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
        lat: 14.7458,
        lng: -17.5153,
        addressKind: 'professional',
        personalPrivacyLevel: 'approx_neighborhood',
        provenance: 'owner_declared',
      },
      publishableLocation: {
        countryCode: 'SN',
        adminLevel1: 'Dakar',
        city: 'Dakar',
        district: 'Almadies',
        lat: 14.7458,
        lng: -17.5153,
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
          dismissedActivationPrompts: parsed.dismissedActivationPrompts || {},
          activationPromptMeta: parsed.activationPromptMeta || {},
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
  }

  public updateOutboxItem(item: ExplorerOutboxItem) {
    const idx = this.state.outbox.findIndex((o) => o.id === item.id);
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
  }

  public upsertModerationCase(mc: ExplorerModerationCase) {
    const idx = this.state.moderationCases.findIndex((c) => c.id === mc.id);
    if (idx >= 0) this.state.moderationCases[idx] = mc;
    else this.state.moderationCases.unshift(mc);
    this.schedulePersist();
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

  private async syncResourceToSupabase(resource: ExplorerResource) {
    if (!this.supabase) return;
    try {
      await this.supabase.from('explorer_resources').upsert({
        id: resource.explorerId,
        namespaced_id: resource.namespacedId,
        source_platform: resource.sourcePlatform,
        source_id: resource.sourceId,
        organization_id: resource.organizationId,
        owner_user_id: resource.ownerUserId || null,
        resource_type: resource.resourceType,
        category: resource.category,
        title: resource.title,
        visibility: resource.visibility,
        status: resource.status,
        availability: resource.availability,
        index_authorized: resource.indexAuthorized,
        country_code: resource.publishableLocation?.countryCode || resource.address?.countryCode || null,
        city: resource.publishableLocation?.city || resource.address?.adminLevel2 || null,
        lat: resource.publishableLocation?.precision === 'exact' ? resource.publishableLocation?.lat ?? null : null,
        lng: resource.publishableLocation?.precision === 'exact' ? resource.publishableLocation?.lng ?? null : null,
        completeness_score: resource.completenessScore,
        rating_avg: resource.ratingAvg,
        reviews_count: resource.reviewsCount,
        payload: resource,
        last_synced_at: resource.lastSyncedAt || resource.updatedAt,
        created_at: resource.createdAt,
        updated_at: resource.updatedAt,
      });
    } catch {
      // Non-fatal: local store remains authoritative fallback
    }
  }
}

export const explorerStore = new ExplorerStore();
