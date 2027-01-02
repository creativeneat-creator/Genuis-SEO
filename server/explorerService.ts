import crypto from 'crypto';
import type {
  LocalBranchRecord,
  LocalPageRecord,
  SiteRecord,
  SiteToolkitConfig,
  SmartLinkRecord,
} from '../shared/types.js';
import {
  assertNoConfidentialSeoFields,
  EXPLORER_BRIDGE_HEADER_VERSION,
  EXPLORER_CONTRACT_VERSION,
  ExplorerAddressSchema,
  ExplorerResourceSchema,
  ExplorerSearchRequestSchema,
  ExplorerSyncEventSchema,
  formatExplorerNamespacedId,
  formatPublicStockDisplay,
  type ExplorerAddress,
  type ExplorerConnectorHealth,
  type ExplorerDeliveryZone,
  type ExplorerDemand,
  type ExplorerDemandInsightsSummary,
  type ExplorerLocation,
  type ExplorerOutboxItem,
  type ExplorerOwnerInsights,
  type ExplorerPlatform,
  type ExplorerRankedResult,
  type ExplorerResource,
  type ExplorerResourceType,
  type ExplorerReview,
  type ExplorerSearchDetectedIntent,
  type ExplorerSearchInterpretation,
  type ExplorerSearchRequest,
  type ExplorerSearchResponse,
  type ExplorerSyncEvent,
  type ExplorerSyncEventType,
  type ProfileClaim,
} from '../shared/explorerContracts.js';
import { explorerStore } from './explorerStore.js';
import { computeHmacHex, getExplorerBridgeConfig, validateSafePublicUrl } from './security.js';
import { store } from './store.js';

// Pondérations configurables du moteur de recherche (§29)
export const EXPLORER_RANKING_WEIGHTS = {
  textMatch: 0.3,
  geo: 0.15,
  availability: 0.15,
  completeness: 0.1,
  reputation: 0.1,
  freshness: 0.1,
  category: 0.1,
};

// Pondérations configurables du score de routage des demandes (§23)
export const EXPLORER_DEMAND_ROUTING_WEIGHTS = {
  category: 0.3,
  geo: 0.3,
  availability: 0.2,
  productMatch: 0.15,
  responseCapacity: 0.05,
  minThreshold: 65,
};

function normalizeText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 3) return 99;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : Math.min(prev, dp[j], dp[j - 1]) + 1;
      prev = tmp;
    }
  }
  return dp[b.length];
}

const TOKEN_SYNONYMS: Record<string, string[]> = {
  telephone: ['smartphone', 'mobile', 'samsung', 'iphone', 'phone', 'cellphone'],
  phone: ['telephone', 'smartphone', 'mobile', 'samsung', 'iphone'],
  smartphone: ['telephone', 'mobile', 'samsung', 'iphone', 'phone'],
  ordinateur: ['laptop', 'pc', 'macbook', 'informatique', 'computer', 'notebook'],
  computer: ['ordinateur', 'laptop', 'pc', 'macbook', 'informatique'],
  laptop: ['ordinateur', 'pc', 'macbook', 'computer'],
  informatique: ['ordinateur', 'pc', 'laptop', 'materiel', 'computer'],
  comptable: ['comptabilite', 'fiscalite', 'audit', 'syscohada', 'expert comptable', 'accountant', 'accounting'],
  accountant: ['comptable', 'accounting', 'fiscalite', 'audit', 'syscohada'],
  wordpress: ['site web', 'woocommerce', 'webmaster', 'developpeur web', 'website'],
  website: ['site web', 'wordpress', 'ecommerce', 'vitrine', 'web'],
  cosmetique: ['cosmetiques', 'beaute', 'karite', 'savon', 'soin', 'grossiste', 'beauty', 'cosmetics'],
  cosmetics: ['cosmetique', 'cosmetiques', 'beaute', 'karite', 'beauty'],
  grossiste: ['fournisseur', 'distributeur', 'b2b', 'gros', 'wholesaler', 'wholesale', 'supplier'],
  wholesaler: ['grossiste', 'fournisseur', 'distributeur', 'b2b', 'supplier'],
  restaurant: ['traiteur', 'repas', 'manger', 'cuisine', 'grillade', 'food', 'catering'],
  seo: ['referencement', 'visibilite', 'google', 'trafic', 'ranking'],
  youtube: ['chaine', 'video', 'createur', 'media', 'channel'],
  developer: ['developpeur', 'wordpress', 'web', 'code', 'programmeur'],
  developpeur: ['developer', 'wordpress', 'web', 'site web', 'woocommerce'],
  agent: ['ia', 'ai', 'bot', 'assistant', 'geniis'],
};

const KNOWN_CITIES = [
  'cotonou',
  'abomey-calavi',
  'calavi',
  'porto-novo',
  'parakou',
  'bohicon',
  'ouidah',
  'dakar',
  'abidjan',
  'lome',
  'douala',
  'yaounde',
  'paris',
  'lyon',
  'marseille',
  'montreal',
];

const KNOWN_COUNTRIES: Record<string, string> = {
  benin: 'BJ',
  togo: 'TG',
  senegal: 'SN',
  'cote d ivoire': 'CI',
  cameroun: 'CM',
  france: 'FR',
  canada: 'CA',
};

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

export function computeResourceCompleteness(res: Partial<ExplorerResource>): number {
  let score = 0;
  if (res.title && res.title.trim().length >= 3) score += 15;
  if (res.shortDescription && res.shortDescription.trim().length >= 20) score += 15;
  if (res.category) score += 10;
  if (res.canonicalUrl || (res.externalLinks && res.externalLinks.length > 0)) score += 12;
  if (res.contactModes && res.contactModes.length > 0 && (res.publicWhatsapp || res.publicContactEmail || res.publicContactPhone)) score += 13;
  if (res.address && (res.address.adminLevel2 || res.address.locality)) score += 15;
  if (res.deliveryZones && res.deliveryZones.length > 0) score += 10;
  if ((res.images && res.images.length > 0) || res.logoUrl) score += 5;
  if (res.verificationStatus === 'verified' || res.verificationStatus === 'claimed') score += 5;
  return Math.min(100, score);
}

/**
 * Empêche toute fuite de coordonnées GPS précises d'un domicile privé (§19 & §21).
 */
export function sanitizeResourceForPublicView(res: ExplorerResource): ExplorerResource {
  const addr = res.address;
  let base: ExplorerResource = res;

  if (addr) {
    const level = addr.personalPrivacyLevel;
    if (!(addr.addressKind === 'professional' && level === 'exact_public')) {
      const effectiveLevel =
        addr.addressKind === 'professional' && level === 'private' ? 'city_only' : level;
      const maskedAddress: ExplorerAddress = {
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
        // Jamais de GPS exact d'un domicile si niveau != exact_public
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

      const maskedLoc: ExplorerLocation = {
        countryCode: addr.countryCode,
        adminLevel1: maskedAddress.adminLevel1,
        city: maskedAddress.adminLevel2,
        district: maskedAddress.adminLevel3,
        neighborhood: maskedAddress.locality,
        lat: maskedAddress.lat,
        lng: maskedAddress.lng,
        precision:
          effectiveLevel === 'exact_public'
            ? 'exact'
            : effectiveLevel === 'approx_neighborhood'
              ? 'neighborhood'
              : effectiveLevel === 'city_only'
                ? 'city'
                : 'hidden',
        displayLabel:
          effectiveLevel === 'private'
            ? addr.countryName || addr.countryCode
            : effectiveLevel === 'on_agreement'
              ? `${addr.adminLevel2 || addr.countryCode} (adresse communiquée après accord)`
              : [maskedAddress.locality, maskedAddress.adminLevel2, addr.countryCode].filter(Boolean).join(', '),
      };

      base = {
        ...res,
        address: maskedAddress,
        publishableLocation: maskedLoc,
      };
    }
  }

  // Mask exact stock quantities publicly whenever stockDisplayMode !== 'exact'
  if (base.resourceType === 'product' && base.productDetails) {
    const publicStockDisplay = formatPublicStockDisplay(base.productDetails, 'fr');
    const isExact = base.productDetails.stockDisplayMode === 'exact';
    base = {
      ...base,
      publicStockDisplay,
      productDetails: {
        ...base.productDetails,
        stockCount: isExact ? base.productDetails.stockCount : null,
        variantItems: (base.productDetails.variantItems || []).map((v) =>
          isExact ? v : { ...v, stockCount: 0 }
        ),
      },
    };
  }

  return base;
}

/**
 * Détecte les incohérences adresse/GPS (validation multi-pays §18).
 */
export function validateExplorerAddressCoherence(address: ExplorerAddress): { valid: boolean; warnings: string[] } {
  const warnings: string[] = [];
  if (address.lat !== null && address.lat !== undefined && (address.lng === null || address.lng === undefined)) {
    warnings.push('Longitude manquante alors que la latitude est renseignée.');
  }
  if (address.lng !== null && address.lng !== undefined && (address.lat === null || address.lat === undefined)) {
    warnings.push('Latitude manquante alors que la longitude est renseignée.');
  }
  if (address.countryCode === 'BJ' && typeof address.lat === 'number' && typeof address.lng === 'number') {
    if (address.lat < 5.5 || address.lat > 13.0 || address.lng < 0.5 || address.lng > 4.2) {
      warnings.push('Les coordonnées GPS ne semblent pas situées au Bénin (BJ).');
    }
  }
  return { valid: warnings.length === 0, warnings };
}

/**
 * Analyseur d'intention en langage naturel FR/EN + désambiguïsation (§7–8).
 */
export function parseExplorerSearchIntent(rawQuery: string): ExplorerSearchDetectedIntent {
  const norm = normalizeText(rawQuery);
  const tokens = norm.split(' ').filter(Boolean);

  let detectedCity: string | undefined;
  for (const city of KNOWN_CITIES) {
    if (norm.includes(normalizeText(city))) {
      detectedCity = city === 'calavi' ? 'Abomey-Calavi' : city.replace(/\b\w/g, (c) => c.toUpperCase());
      break;
    }
  }

  let detectedCountry: string | undefined;
  for (const [label, code] of Object.entries(KNOWN_COUNTRIES)) {
    if (norm.includes(label)) {
      detectedCountry = code;
      break;
    }
  }

  const needsDelivery = /\b(livre|livrer|livraison|deliver|delivery|expedition)\b/.test(norm);
  const needsIntervention = /\b(intervenir|intervention|deplace|depannage|a domicile|remote)\b/.test(norm);
  const wantsAvailableNow = /\b(disponible|dispo|available|ouvert|maintenant|immediat)\b/.test(norm);

  let detectedType: ExplorerResourceType | undefined;
  let detectedCategory: string | undefined;

  if (/\b(agent ia|ia|bot|assistant ia|geniis)\b/.test(norm)) {
    detectedType = 'ai_agent';
  } else if (/\b(grossiste|fournisseur|distributeur|fabricant)\b/.test(norm)) {
    detectedType = 'business';
    detectedCategory = 'wholesaler';
  } else if (/\b(restaurant|traiteur|manger|grillade)\b/.test(norm)) {
    detectedType = 'business';
    detectedCategory = 'restaurant';
  } else if (/\b(youtube|chaine|tiktok|podcast|video)\b/.test(norm)) {
    detectedType = 'media';
    detectedCategory = 'social_media_channel';
  } else if (/\b(wordpress|creer un site|developpeur|prestataire|consultant|seo)\b/.test(norm)) {
    detectedType = 'professional';
    if (norm.includes('wordpress') || norm.includes('developpeur')) detectedCategory = 'developer';
  } else if (/\b(telephone|samsung|iphone|ordinateur|pc|laptop|voiture|meuble|produit|vend)\b/.test(norm)) {
    detectedType = 'product';
    if (/\b(ordinateur|pc|laptop|informatique)\b/.test(norm)) detectedCategory = 'computers';
    else if (/\b(telephone|samsung|iphone)\b/.test(norm)) detectedCategory = 'electronics';
  }

  const budgetMatch = norm.match(/(?:moins de|max|budget|under|<)\s*(\d[\d\s]{1,8})\s*(fcfa|xof|usd|\$|eur|€)?/);
  const budgetMax = budgetMatch ? Number(budgetMatch[1].replace(/\s+/g, '')) : undefined;
  const budgetCurrency = budgetMatch?.[2]
    ? budgetMatch[2].includes('usd') || budgetMatch[2] === '$'
      ? 'USD'
      : budgetMatch[2].includes('eur') || budgetMatch[2] === '€'
        ? 'EUR'
        : 'XOF'
    : undefined;

  const interpretations: ExplorerSearchInterpretation[] = [];
  if (tokens.length <= 2 && norm.includes('comptable')) {
    interpretations.push(
      { id: 'interp_indep', labelFr: 'Comptable indépendant', labelEn: 'Independent accountant', resourceType: 'professional', category: 'accountant' },
      { id: 'interp_firm', labelFr: 'Cabinet comptable', labelEn: 'Accounting firm', resourceType: 'business', category: 'consulting_firm' },
      { id: 'interp_ai', labelFr: 'Agent IA comptable', labelEn: 'AI Accounting Agent', resourceType: 'ai_agent', category: 'ai_accounting' },
      { id: 'interp_soft', labelFr: 'Logiciel de comptabilité', labelEn: 'Accounting software', resourceType: 'product', category: 'digital_products' },
      { id: 'interp_train', labelFr: 'Formation en comptabilité', labelEn: 'Accounting training', resourceType: 'opportunity', category: 'jobs_training' }
    );
  } else if (tokens.length <= 2 && norm.includes('seo')) {
    interpretations.push(
      { id: 'interp_seo_pro', labelFr: 'Prestataire / Consultant SEO', labelEn: 'SEO Consultant', resourceType: 'professional', category: 'service_provider' },
      { id: 'interp_seo_agency', labelFr: 'Agence SEO & Marketing', labelEn: 'SEO & Digital Agency', resourceType: 'business', category: 'agency' },
      { id: 'interp_seo_ai', labelFr: 'Agent IA SEO GENIIS', labelEn: 'GENIIS AI SEO Agent', resourceType: 'ai_agent', category: 'ai_seo' },
      { id: 'interp_seo_site', labelFr: 'Site web optimisé SEO', labelEn: 'SEO Website Showcase', resourceType: 'website', category: 'web_showcase' }
    );
  }

  let desiredContactMode: ExplorerSearchDetectedIntent['desiredContactMode'];
  if (/\bwhatsapp\b/.test(norm)) desiredContactMode = 'whatsapp';
  else if (/\b(email|mail|courriel)\b/.test(norm)) desiredContactMode = 'email';
  else if (/\b(telephone|appel|appeler|call|phone)\b/.test(norm)) desiredContactMode = 'phone';
  else if (/\b(site|formulaire|web|online)\b/.test(norm)) desiredContactMode = 'website_form';

  return {
    rawQuery,
    detectedType,
    detectedCategory,
    detectedCity,
    detectedCountry,
    budgetMax: Number.isFinite(budgetMax) ? budgetMax : undefined,
    budgetCurrency,
    needsDelivery,
    needsIntervention,
    wantsAvailableNow,
    desiredContactMode,
    ambiguous: interpretations.length > 1,
    interpretations,
  };
}

function resourceServesLocation(res: ExplorerResource, targetCity?: string, targetCountry?: string, requireDelivery = false): boolean {
  const normTarget = targetCity ? normalizeText(targetCity) : '';
  const physCity = normalizeText(res.publishableLocation?.city || res.address?.adminLevel2 || '');
  const physCountry = (res.publishableLocation?.countryCode || res.address?.countryCode || '').toUpperCase();

  if (requireDelivery) {
    // Vérifie d'abord explicitement les zones de livraison/intervention (§20 & §23)
    const deliversExplicitly = res.deliveryZones.some((z) => {
      if (z.role !== 'delivery' && z.role !== 'intervention' && z.role !== 'commercial') return false;
      if (normTarget && normalizeText(z.city || '') === normTarget) return true;
      if (!normTarget && targetCountry && z.countryCode.toUpperCase() === targetCountry.toUpperCase()) return true;
      return false;
    });
    if (deliversExplicitly) return true;
    // Une entreprise située dans la ville même ne doit être retenue en livraison que si elle livre
    if (normTarget && physCity === normTarget && (res.productDetails?.deliveryAvailable || res.businessDetails?.deliveryAvailable || res.serviceDetails?.remoteCapable)) {
      return true;
    }
    return false;
  }

  if (normTarget) {
    if (physCity === normTarget) return true;
    if (normalizeText(res.publishableLocation?.neighborhood || '') === normTarget) return true;
    if (res.deliveryZones.some((z) => normalizeText(z.city || '') === normTarget)) return true;
    return false;
  }

  if (targetCountry) {
    if (physCountry === targetCountry.toUpperCase()) return true;
    if (res.deliveryZones.some((z) => z.countryCode.toUpperCase() === targetCountry.toUpperCase())) return true;
    return false;
  }

  return true;
}

function computeTokenMatchScore(queryNorm: string, res: ExplorerResource): { score: number; matched: string[] } {
  if (!queryNorm) return { score: 0.7, matched: [] };
  const hay = normalizeText(
    [
      res.title,
      res.shortDescription,
      res.fullDescription || '',
      res.category,
      res.subcategory || '',
      res.ownerName || '',
      res.canonicalUrl || '',
      ...res.tags,
      ...(res.businessDetails?.offeringsSummary || []),
      ...(res.serviceDetails?.skills || []),
      ...(res.agentDetails?.skills || []),
      res.publishableLocation?.city || '',
      res.publishableLocation?.neighborhood || '',
    ].join(' ')
  );

  // Recherche par URL canonique directe (§7)
  if (res.canonicalUrl && queryNorm.includes(normalizeText(res.canonicalUrl.replace(/^https?:\/\//, '')))) {
    return { score: 1, matched: ['url'] };
  }

  const stopWords = new Set(['a', 'au', 'aux', 'de', 'du', 'des', 'le', 'la', 'les', 'qui', 'et', 'en', 'un', 'une', 'pour', 'avec']);
  const tokens = queryNorm
    .split(' ')
    .filter((t) => t.length >= 2 && !stopWords.has(t));
  if (tokens.length === 0) return { score: 0.7, matched: [] };

  let hits = 0;
  const matched: string[] = [];
  const hayTokens = hay.split(' ');

  for (const tok of tokens) {
    if (hay.includes(tok)) {
      hits += 1;
      matched.push(tok);
      continue;
    }
    // Synonymes (§28)
    const syns = TOKEN_SYNONYMS[tok] || [];
    if (syns.some((s) => hay.includes(normalizeText(s)))) {
      hits += 0.85;
      matched.push(`${tok}≈`);
      continue;
    }
    // Tolérance aux fautes de frappe (Levenshtein <= 1 ou 2)
    if (tok.length >= 5) {
      const fuzzy = hayTokens.some((ht) => ht.length >= 4 && levenshtein(tok, ht) <= 2);
      if (fuzzy) {
        hits += 0.75;
        matched.push(`${tok}~`);
      }
    }
  }

  return { score: Math.min(1, hits / tokens.length), matched };
}

/**
 * Moteur de recherche principal GENIUS EXPLORER (avec cache 15s, intention, géo, ranking & sponsorisé distinct).
 */
export function searchExplorer(rawReq: unknown): ExplorerSearchResponse {
  const started = Date.now();
  const req: ExplorerSearchRequest = ExplorerSearchRequestSchema.parse(rawReq || {});
  const cacheKey = JSON.stringify(req);
  const cached = explorerStore.getCachedSearch<ExplorerSearchResponse>(cacheKey);
  if (cached) return cached;

  const snap = explorerStore.getSnapshot();
  const intent = parseExplorerSearchIntent(req.query);

  // Appliquer l'interprétation choisie si fournie
  const selectedInterp = req.interpretationId
    ? intent.interpretations.find((i) => i.id === req.interpretationId)
    : undefined;

  const effectiveType = req.resourceType || selectedInterp?.resourceType || undefined;
  const effectiveCategory = req.category || selectedInterp?.category || undefined;
  const effectiveCity = req.city || intent.detectedCity;
  const effectiveCountry = req.countryCode || intent.detectedCountry;
  const requireDelivery = Boolean(req.deliveryOnly || intent.needsDelivery);

  // Filtrage strict : uniquement les ressources publiques autorisées (jamais privées/suspendues/agents recrutés)
  const eligible = snap.resources.filter((r) => {
    if (r.visibility !== 'public') return false;
    if (!r.indexAuthorized) return false;
    if (r.status === 'draft' || r.status === 'private' || r.status === 'suspended' || r.status === 'archived' || r.status === 'deleted') {
      return false;
    }
    if (r.resourceType === 'ai_agent' && (r.agentDetails?.isPrivateOrRecruited || r.availability === 'recruited' || r.availability === 'private')) {
      return false;
    }
    if (req.sourcePlatform && r.sourcePlatform !== req.sourcePlatform) return false;
    if (effectiveType && r.resourceType !== effectiveType) return false;
    if (effectiveCategory && r.category !== effectiveCategory) return false;
    if (req.subcategory && normalizeText(r.subcategory || '') !== normalizeText(req.subcategory)) return false;
    if (req.availability && r.availability !== req.availability) return false;
    if (req.verifiedOnly && r.verificationStatus !== 'verified') return false;
    if (req.ownerType && r.ownerType !== req.ownerType) return false;
    if (req.contactMode && !r.contactModes.includes(req.contactMode)) return false;
    if (req.currency && r.currency.toUpperCase() !== req.currency.toUpperCase()) return false;
    if (typeof req.priceMin === 'number' && (typeof r.price !== 'number' || r.price < req.priceMin)) return false;
    if (typeof req.priceMax === 'number' && (typeof r.price !== 'number' || r.price > req.priceMax)) return false;
    if (typeof req.minRating === 'number' && r.ratingAvg < req.minRating) return false;
    if (typeof req.minReviewsCount === 'number' && r.reviewsCount < req.minReviewsCount) return false;
    const pubView = sanitizeResourceForPublicView(r);
    if (req.adminLevel1 && normalizeText(pubView.address?.adminLevel1 || '') !== normalizeText(req.adminLevel1)) return false;
    if (req.arrondissement && normalizeText(pubView.address?.adminLevel3 || '') !== normalizeText(req.arrondissement)) return false;
    if (req.district && normalizeText(pubView.address?.locality || '') !== normalizeText(req.district)) return false;
    if (req.freshnessDays) {
      const ageDays = (Date.now() - Date.parse(r.updatedAt)) / 86_400_000;
      if (ageDays > req.freshnessDays) return false;
    }
    if (req.interventionCity && !resourceServesLocation(r, req.interventionCity, undefined, true)) return false;
    if ((effectiveCity || effectiveCountry || requireDelivery) && !resourceServesLocation(r, effectiveCity, effectiveCountry, requireDelivery)) {
      return false;
    }
    return true;
  });

  const queryNorm = normalizeText(req.query);
  const scored: ExplorerRankedResult[] = [];

  for (const rawRes of eligible) {
    const publicRes = sanitizeResourceForPublicView(rawRes);
    const { score: textMatch, matched } = computeTokenMatchScore(queryNorm, publicRes);

    // Si une requête textuelle est saisie, exiger un minimum de correspondance textuelle ou de type
    if (queryNorm && textMatch < 0.2 && !(intent.detectedType && publicRes.resourceType === intent.detectedType && effectiveCity)) {
      continue;
    }

    let distanceKm: number | null = null;
    if (
      typeof req.userLat === 'number' &&
      typeof req.userLng === 'number' &&
      typeof publicRes.publishableLocation?.lat === 'number' &&
      typeof publicRes.publishableLocation?.lng === 'number'
    ) {
      distanceKm = haversineKm(req.userLat, req.userLng, publicRes.publishableLocation.lat, publicRes.publishableLocation.lng);
      if (typeof req.maxDistanceKm === 'number' && distanceKm > req.maxDistanceKm) continue;
    }

    const geoScore = effectiveCity
      ? resourceServesLocation(publicRes, effectiveCity, effectiveCountry, requireDelivery)
        ? 1
        : 0.3
      : distanceKm !== null
        ? Math.max(0.1, 1 - distanceKm / 100)
        : 0.7;

    const availabilityScore =
      publicRes.availability === 'available'
        ? 1
        : publicRes.availability === 'on_demand'
          ? 0.85
          : publicRes.availability === 'limited'
            ? 0.65
            : 0.2;

    const completenessNorm = (publicRes.completenessScore || computeResourceCompleteness(publicRes)) / 100;
    const reputationNorm = publicRes.reviewsCount > 0 ? publicRes.ratingAvg / 5 : 0.5;
    const ageDays = Math.max(0, (Date.now() - Date.parse(publicRes.updatedAt)) / 86_400_000);
    const freshnessNorm = Math.max(0.2, 1 - ageDays / 180);
    const categoryNorm =
      (effectiveCategory && publicRes.category === effectiveCategory) ||
      (intent.detectedCategory && publicRes.category === intent.detectedCategory)
        ? 1
        : 0.5;

    const totalScore =
      textMatch * EXPLORER_RANKING_WEIGHTS.textMatch +
      geoScore * EXPLORER_RANKING_WEIGHTS.geo +
      availabilityScore * EXPLORER_RANKING_WEIGHTS.availability +
      completenessNorm * EXPLORER_RANKING_WEIGHTS.completeness +
      reputationNorm * EXPLORER_RANKING_WEIGHTS.reputation +
      freshnessNorm * EXPLORER_RANKING_WEIGHTS.freshness +
      categoryNorm * EXPLORER_RANKING_WEIGHTS.category;

    const matchReasons: string[] = [];
    if (matched.length > 0) matchReasons.push(`Correspondance: ${matched.slice(0, 3).join(', ')}`);
    if (effectiveCity && resourceServesLocation(publicRes, effectiveCity, effectiveCountry, requireDelivery)) {
      matchReasons.push(requireDelivery ? `Livre / intervient à ${effectiveCity}` : `Présent à ${effectiveCity}`);
    }
    if (publicRes.verificationStatus === 'verified') matchReasons.push('Vérifiée');

    scored.push({
      resource: publicRes,
      score: Number((totalScore * 100).toFixed(1)),
      distanceKm,
      sponsored: false,
      matchReasons,
      scoreBreakdown: {
        textMatch: Number((textMatch * 100).toFixed(1)),
        geo: Number((geoScore * 100).toFixed(1)),
        availability: Number((availabilityScore * 100).toFixed(1)),
        completeness: Number((completenessNorm * 100).toFixed(1)),
        reputation: Number((reputationNorm * 100).toFixed(1)),
        freshness: Number((freshnessNorm * 100).toFixed(1)),
        category: Number((categoryNorm * 100).toFixed(1)),
      },
    });
  }

  // Tri configurable (§29)
  scored.sort((a, b) => {
    if (req.sortBy === 'distance') return (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999);
    if (req.sortBy === 'rating') return b.resource.ratingAvg - a.resource.ratingAvg;
    if (req.sortBy === 'price_asc') return (a.resource.price ?? 1e12) - (b.resource.price ?? 1e12);
    if (req.sortBy === 'price_desc') return (b.resource.price ?? -1) - (a.resource.price ?? -1);
    if (req.sortBy === 'newest') return b.resource.updatedAt.localeCompare(a.resource.updatedAt);
    return b.score - a.score;
  });

  // Emplacements sponsorisés WhatsAds strictement contextuels & séparés (§30-32)
  const sponsoredResults: ExplorerRankedResult[] = [];
  const queryCategory = effectiveCategory || intent.detectedCategory;
  for (const item of scored) {
    const camp = item.resource.sponsoredCampaign;
    if (!camp || !camp.active) continue;
    // Une recherche d'agent comptable ne doit jamais afficher une pub sans rapport (§32)
    const categoryMatches = queryCategory
      ? camp.targetCategories.length > 0
        ? camp.targetCategories.includes(queryCategory) || item.resource.category === queryCategory
        : item.resource.category === queryCategory
      : queryNorm
        ? item.scoreBreakdown.textMatch >= 40
        : true;
    const cityMatches = effectiveCity
      ? camp.targetCities.length === 0 ||
        camp.targetCities.some((tc) => normalizeText(tc) === normalizeText(effectiveCity)) ||
        resourceServesLocation(item.resource, effectiveCity, effectiveCountry, requireDelivery)
      : true;
    if (!categoryMatches || !cityMatches || item.score < 35) continue;
    if (sponsoredResults.length < 2) {
      sponsoredResults.push({
        ...item,
        sponsored: true,
        sponsoredLabel: camp.label || 'Sponsorisé',
      });
    }
  }

  // Facettes dynamiques (§9)
  const countMap = <T extends string>(arr: T[]) => {
    const m = new Map<T, number>();
    for (const v of arr) {
      if (!v) continue;
      m.set(v, (m.get(v) || 0) + 1);
    }
    return Array.from(m.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  };

  const facets = {
    platforms: countMap(scored.map((s) => s.resource.sourcePlatform)),
    resourceTypes: countMap(scored.map((s) => s.resource.resourceType)),
    categories: countMap(scored.map((s) => s.resource.category)),
    cities: countMap(scored.map((s) => s.resource.publishableLocation?.city || '').filter(Boolean)),
  };

  // Enregistrement analytique anonymisé & Demand Intelligence si 0 résultat (§22)
  if (queryNorm) {
    explorerStore.recordSearchAnalytics({
      contractVersion: EXPLORER_CONTRACT_VERSION,
      eventId: `srch_${crypto.randomBytes(6).toString('hex')}`,
      occurredAt: new Date().toISOString(),
      queryNormalized: queryNorm.slice(0, 140),
      detectedCategory: effectiveCategory || intent.detectedCategory,
      detectedResourceType: effectiveType || intent.detectedType,
      countryCode: effectiveCountry,
      city: effectiveCity,
      resultsCount: scored.length,
      zeroResult: scored.length === 0,
      originPlatform: 'genius-seo',
    });
  }

  let zeroResultDemandRecorded: ExplorerSearchResponse['zeroResultDemandRecorded'];
  if (scored.length === 0 && queryNorm.length >= 2) {
    const demand = recordZeroResultDemand({
      rawQuery: req.query,
      normalizedTopic: queryNorm,
      category: effectiveCategory || intent.detectedCategory || 'other',
      resourceType: effectiveType || intent.detectedType,
      countryCode: effectiveCountry || 'BJ',
      city: effectiveCity,
      district: req.district,
      budgetMax: req.priceMax ?? intent.budgetMax,
      currency: req.currency || intent.budgetCurrency || 'XOF',
      needsDelivery: requireDelivery,
      needsIntervention: intent.needsIntervention,
    });
    zeroResultDemandRecorded = {
      demandId: demand.id,
      matchedProvidersCount: demand.notifiedBusinessesCount,
      alertSuggested: true,
    };
  }

  const start = (req.page - 1) * req.pageSize;
  const pagedResults = scored.slice(start, start + req.pageSize);

  // Enregistrer les impressions réelles (sans jamais inventer de clic ou de vente)
  const searchTerm = req.query.trim().slice(0, 100) || undefined;
  const searchCity = req.city || intent.detectedCity || undefined;
  for (const item of [...sponsoredResults.slice(0, 5), ...pagedResults.slice(0, 18)]) {
    explorerStore.recordOwnerMetricEvent({
      explorerId: item.resource.explorerId,
      eventType: 'impression',
      city: searchCity,
      term: searchTerm,
    });
  }

  const response: ExplorerSearchResponse = {
    ok: true,
    queryTimeMs: Math.max(1, Date.now() - started),
    totalCount: scored.length,
    page: req.page,
    pageSize: req.pageSize,
    intent,
    results: pagedResults,
    sponsoredResults,
    zeroResultDemandRecorded,
    facets,
  };

  // Ne pas mettre en cache une recherche 0 résultat qui vient de créer une demande si même requête répétée
  if (scored.length > 0) {
    explorerStore.setCachedSearch(cacheKey, response);
  }
  return response;
}

/**
 * GENIUS DEMAND INTELLIGENCE (§22-25) : Enregistrement anonyme des recherches sans résultat
 * et routage géographique strict selon zones déclarées (pas d'élargissement abusif).
 */
export function recordZeroResultDemand(input: {
  rawQuery: string;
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
}): ExplorerDemand {
  const snap = explorerStore.getSnapshot();
  const now = new Date().toISOString();

  // Dédupliquer demande similaire existante dans la même ville/catégorie
  const existing = snap.demands.find(
    (d) =>
      d.normalizedTopic === input.normalizedTopic &&
      d.countryCode === input.countryCode.toUpperCase() &&
      normalizeText(d.city || '') === normalizeText(input.city || '')
  );

  // Score de routage strict (§23) : Catégorie 30% + Géo 30% + Dispo 20% + Produit/Service 15% + Capacité 5%
  const matchedNamespacedIds: string[] = [];
  for (const res of snap.resources) {
    if (res.visibility !== 'public' || !res.indexAuthorized) continue;
    if (['suspended', 'draft', 'private', 'archived', 'deleted'].includes(res.status)) continue;
    if (
      res.resourceType === 'ai_agent' &&
      (res.agentDetails?.isPrivateOrRecruited || res.availability === 'recruited' || res.availability === 'private')
    ) {
      continue;
    }

    // 1. Catégorie (30%)
    const catScore = res.category === input.category ? 30 : input.resourceType && res.resourceType === input.resourceType ? 15 : 0;
    if (catScore === 0) continue; // Une entreprise à Porto-Novo qui ne vend pas cette catégorie ne reçoit jamais la demande

    // 2. Géographie stricte (30%) : une entreprise à Abomey-Calavi ne reçoit une demande Porto-Novo QUE si elle livre/intervient à Porto-Novo
    const geoMatched = resourceServesLocation(
      res,
      input.city,
      input.countryCode,
      Boolean(input.needsDelivery || input.needsIntervention)
    );
    // Si aucune ville spécifiée, comparer pays ; si ville spécifiée, exiger correspondance ville ou zone de livraison explicite
    const physCityMatch =
      input.city && normalizeText(res.publishableLocation?.city || res.address?.adminLevel2 || '') === normalizeText(input.city);
    const explicitZoneMatch =
      input.city &&
      res.deliveryZones.some(
        (z) =>
          (z.role === 'delivery' || z.role === 'intervention' || z.role === 'commercial') &&
          normalizeText(z.city || '') === normalizeText(input.city!)
      );
    const resCountry = (res.publishableLocation?.countryCode || res.address?.countryCode || '').toUpperCase();
    const geoScore = input.city
      ? explicitZoneMatch || physCityMatch
        ? geoMatched
          ? 30
          : 12
        : 0
      : resCountry === input.countryCode.toUpperCase()
        ? 25
        : 0;
    if (input.city && geoScore === 0) continue;

    // 3. Disponibilité (20%)
    const availScore = res.availability === 'available' ? 20 : res.availability === 'on_demand' ? 16 : res.availability === 'limited' ? 10 : 0;

    // 4. Correspondance produit/service (15%)
    const { score: txtMatch } = computeTokenMatchScore(input.normalizedTopic, res);
    const prodScore = Math.round(txtMatch * 15);

    // 5. Capacité de réponse (5%)
    const capScore = res.contactModes.length > 0 ? 5 : 2;

    const totalRoutingScore = catScore + geoScore + availScore + prodScore + capScore;
    if (totalRoutingScore >= EXPLORER_DEMAND_ROUTING_WEIGHTS.minThreshold) {
      matchedNamespacedIds.push(res.namespacedId);
    }
  }

  const mergedMatched = existing
    ? Array.from(new Set([...existing.matchedNamespacedIds, ...matchedNamespacedIds]))
    : Array.from(new Set(matchedNamespacedIds));

  const demand: ExplorerDemand = existing
    ? {
        ...existing,
        occurrencesCount: existing.occurrencesCount + 1,
        matchedNamespacedIds: mergedMatched,
        notifiedBusinessesCount: mergedMatched.length,
        status: matchedNamespacedIds.length > 0 ? 'notified' : existing.status,
        updatedAt: now,
      }
    : {
        id: `dmd_${crypto.randomBytes(6).toString('hex')}`,
        queryText: input.rawQuery.slice(0, 180),
        normalizedTopic: input.normalizedTopic.slice(0, 140),
        category: input.category,
        resourceType: input.resourceType,
        countryCode: input.countryCode.toUpperCase(),
        city: input.city,
        district: input.district,
        budgetMax: input.budgetMax ?? null,
        currency: input.currency,
        needsDelivery: input.needsDelivery,
        needsIntervention: input.needsIntervention,
        status: matchedNamespacedIds.length > 0 ? 'notified' : 'open',
        notifiedBusinessesCount: matchedNamespacedIds.length,
        matchedNamespacedIds,
        requesterAlertOptIn: false,
        requesterContactSharedWithConsent: false, // Jamais partagé sans consentement explicite (§24 & §40)
        occurrencesCount: 1,
        createdAt: now,
        updatedAt: now,
      };

  explorerStore.upsertDemand(demand);

  // Notifier les propriétaires des fiches correspondantes (sans jamais exposer les coordonnées du demandeur)
  const snapResources = explorerStore.getSnapshot().resources;
  for (const nsId of matchedNamespacedIds.slice(0, 10)) {
    const targetRes = snapResources.find((r) => r.namespacedId === nsId);
    if (!targetRes) continue;
    explorerStore.recordOwnerMetricEvent({
      explorerId: targetRes.explorerId,
      eventType: 'demand_received',
      city: input.city,
      term: input.normalizedTopic,
    });
    if (targetRes.ownerUserId) {
      explorerStore.addAlert({
        userId: targetRes.ownerUserId,
        organizationId: targetRes.organizationId,
        category: 'demands',
        severity: 'info',
        title: `Nouvelle demande locale : ${input.normalizedTopic}`,
        message: `Un utilisateur recherche « ${input.normalizedTopic} »${input.city ? ` à ${input.city}` : ''}. Coordonnées protégées jusqu’au consentement.`,
        targetExplorerId: targetRes.explorerId,
        dedupeKey: `demand:${demand.id}:${targetRes.explorerId}`,
        channel: 'in_app',
      });
    }
  }

  return demand;
}

/**
 * Extracteur GUPE autorisé depuis GENIUS SEO — Barrière anti-fuite SEO stricte (§23-24 Mission GENIUS SEO).
 * Jamais d'audits privés, mots-clés confidentiels, analytics privés ou emails clients.
 */
export function buildAuthorizedExplorerResourceFromSite(params: {
  site: SiteRecord;
  organizationId: string;
  ownerUserId?: string;
  toolkit?: SiteToolkitConfig;
  branches?: LocalBranchRecord[];
  localPages?: LocalPageRecord[];
  smartLinks?: SmartLinkRecord[];
  overrides?: {
    resourceType?: ExplorerResourceType;
    category?: string;
    title?: string;
    shortDescription?: string;
    fullDescription?: string;
    price?: number | null;
    currency?: string;
    availability?: ExplorerResource['availability'];
    visibility?: ExplorerResource['visibility'];
    address?: ExplorerAddress;
    deliveryZones?: ExplorerDeliveryZone[];
    images?: string[];
    services?: string[];
    publicEmail?: string;
    publicPhone?: string;
    publicWhatsapp?: string;
  };
}): ExplorerResource {
  const { site, organizationId, ownerUserId, toolkit, branches = [], smartLinks = [], overrides } = params;
  const now = new Date().toISOString();
  const resType: ExplorerResourceType =
    overrides?.resourceType ||
    (site.assetKind === 'local_store' ? 'business' : site.assetKind === 'landing_page' ? 'storefront' : 'website');

  const namespacedId = formatExplorerNamespacedId('genius-seo', resType, site.id);
  const existing = explorerStore.getSnapshot().resources.find((r) => r.namespacedId === namespacedId);
  const explorerId = existing?.explorerId || `exp_gseo_${crypto.createHash('sha1').update(namespacedId).digest('hex').slice(0, 12)}`;

  const primaryBranch = branches[0];
  let parsedDomain = site.siteUrl;
  try {
    parsedDomain = new URL(site.siteUrl).hostname.replace(/^www\./, '');
  } catch {
    // keep raw
  }

  const address: ExplorerAddress =
    overrides?.address ||
    existing?.address ||
    ExplorerAddressSchema.parse({
      countryCode: site.countryCode || 'BJ',
      adminLevel2: primaryBranch?.city || '',
      adminLevel3: primaryBranch?.district || '',
      street: primaryBranch?.address || toolkit?.address || '',
      lat: primaryBranch?.lat ?? null,
      lng: primaryBranch?.lng ?? null,
      addressKind: 'professional',
      personalPrivacyLevel: 'city_only',
      provenance: primaryBranch ? 'owner_declared' : 'authorized_source',
    });

  const externalLinks: ExplorerResource['externalLinks'] = [
    { label: 'Site officiel', url: site.siteUrl, kind: 'website' },
  ];
  for (const link of smartLinks.filter((l) => l.status === 'active').slice(0, 3)) {
    if (link.originalInput && /^https?:\/\//i.test(link.originalInput)) {
      externalLinks.push({ label: link.title || link.platform, url: link.originalInput, kind: 'smart_link' });
    }
  }

  const pubWhatsapp = overrides?.publicWhatsapp || toolkit?.whatsapp || primaryBranch?.whatsapp || existing?.publicWhatsapp || '';
  const pubEmail = overrides?.publicEmail || toolkit?.contactEmail || primaryBranch?.email || existing?.publicContactEmail || '';
  const pubPhone = overrides?.publicPhone || toolkit?.phone || primaryBranch?.phone || existing?.publicContactPhone || '';

  const contactModes: ExplorerResource['contactModes'] = ['website_form'];
  if (pubWhatsapp) contactModes.push('whatsapp');
  if (pubEmail) contactModes.push('email');
  if (pubPhone) contactModes.push('phone');

  const baseResource: ExplorerResource = {
    explorerId,
    namespacedId,
    sourcePlatform: 'genius-seo',
    sourceId: site.id,
    organizationId,
    ownerUserId,
    ownerName: toolkit?.companyName || primaryBranch?.name || site.siteName,
    ownerType: 'business',
    resourceType: resType,
    category: overrides?.category || existing?.category || (resType === 'business' ? 'local_business' : 'web_showcase'),
    subcategory: primaryBranch?.category || existing?.subcategory,
    tags: Array.from(
      new Set(
        [
          site.siteName,
          parsedDomain,
          address.adminLevel2 || '',
          ...(overrides?.services || []),
        ]
          .map((t) => t.trim())
          .filter((t) => t.length >= 2)
      )
    ).slice(0, 15),
    title: overrides?.title || existing?.title || toolkit?.companyName || site.siteName,
    shortDescription:
      overrides?.shortDescription ||
      existing?.shortDescription ||
      toolkit?.bioTagline ||
      `Ressource web publique autorisée : ${site.siteName} (${parsedDomain})`,
    fullDescription: overrides?.fullDescription || existing?.fullDescription || toolkit?.bioTagline,
    canonicalUrl: site.siteUrl,
    externalLinks,
    contactModes,
    publicContactEmail: pubEmail,
    publicContactPhone: pubPhone,
    publicWhatsapp: pubWhatsapp,
    logoUrl: existing?.logoUrl,
    images: overrides?.images || existing?.images || [],
    visibility: overrides?.visibility || existing?.visibility || 'public',
    status:
      (overrides?.visibility || existing?.visibility || 'public') === 'private'
        ? 'private'
        : site.ownershipVerified
          ? 'verified'
          : existing?.claimedByOwner
            ? 'claimed'
            : 'public',
    availability: overrides?.availability || existing?.availability || 'available',
    verificationStatus: site.ownershipVerified ? 'verified' : existing?.verificationStatus || 'unverified',
    claimedByOwner: Boolean(site.ownershipVerified || existing?.claimedByOwner),
    indexAuthorized: (overrides?.visibility || existing?.visibility || 'public') === 'public',
    price: overrides?.price !== undefined ? overrides.price : existing?.price ?? null,
    currency: overrides?.currency || existing?.currency || 'XOF',
    address,
    publishableLocation: sanitizeResourceForPublicView({
      explorerId,
      namespacedId,
      sourcePlatform: 'genius-seo',
      sourceId: site.id,
      organizationId,
      ownerType: 'business',
      resourceType: resType,
      category: overrides?.category || existing?.category || 'web_showcase',
      tags: [],
      title: site.siteName,
      shortDescription: site.siteName,
      externalLinks: [],
      contactModes: ['website_form'],
      images: [],
      visibility: 'public',
      status: 'public',
      availability: 'available',
      verificationStatus: 'unverified',
      claimedByOwner: false,
      indexAuthorized: true,
      currency: 'XOF',
      deliveryZones: [],
      fieldProvenance: {},
      completenessScore: 0,
      ratingAvg: 0,
      reviewsCount: 0,
      linkedSources: [],
      createdAt: now,
      updatedAt: now,
      address,
      publishableLocation: {
        countryCode: address.countryCode,
        adminLevel1: address.adminLevel1,
        city: address.adminLevel2,
        district: address.adminLevel3,
        neighborhood: address.locality,
        lat: address.lat ?? null,
        lng: address.lng ?? null,
        precision:
          address.addressKind === 'professional'
            ? address.personalPrivacyLevel === 'city_only'
              ? 'city'
              : address.lat
                ? 'exact'
                : 'city'
            : 'city',
        displayLabel: [address.locality, address.adminLevel2, address.countryCode].filter(Boolean).join(', '),
      },
    }).publishableLocation,
    deliveryZones: overrides?.deliveryZones || existing?.deliveryZones || [],
    websiteDetails: {
      domain: parsedDomain,
      canonicalUrl: site.siteUrl,
      activity: primaryBranch?.category || toolkit?.bioTagline,
      publicPages: [site.siteUrl],
      services: overrides?.services || existing?.websiteDetails?.services || [],
      lastVerifiedAt: site.ownershipVerified ? now : undefined,
      ownershipVerified: Boolean(site.ownershipVerified),
    },
    fieldProvenance: {
      title: overrides?.title ? 'owner_declared' : 'authorized_source',
      canonicalUrl: 'authorized_source',
      verificationStatus: site.ownershipVerified ? 'verified_procedure' : 'authorized_source',
      address: 'owner_declared',
    },
    completenessScore: 0,
    ratingAvg: existing?.ratingAvg ?? 0,
    reviewsCount: existing?.reviewsCount ?? 0,
    linkedSources: existing?.linkedSources || [],
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    lastSyncedAt: now,
  };

  baseResource.completenessScore = computeResourceCompleteness(baseResource);
  const validated = ExplorerResourceSchema.parse(baseResource);
  const privacyCheck = assertNoConfidentialSeoFields(validated);
  if (!privacyCheck.safe) {
    throw new Error(`confidential_seo_leak_blocked:${privacyCheck.violations.join(',')}`);
  }
  return validated;
}

/**
 * Déduplication contrôlée inter-plateformes (§16 Cahier des charges) :
 * Utilise domaine/URL canonique, téléphone confirmé, email public ou orgId.
 * Jamais de fusion automatique basée sur la simple ressemblance de nom.
 */
export function detectCrossPlatformEntityLinks(candidate: ExplorerResource): {
  confidentLinks: ExplorerResource['linkedSources'];
  uncertainDuplicates: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }>;
} {
  const confidentLinks: ExplorerResource['linkedSources'] = [];
  const uncertainDuplicates: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }> = [];
  const snap = explorerStore.getSnapshot();

  const candDomain = candidate.canonicalUrl
    ? (() => {
        try {
          return new URL(candidate.canonicalUrl).hostname.replace(/^www\./, '').toLowerCase();
        } catch {
          return '';
        }
      })()
    : '';
  const candPhone = (candidate.publicWhatsapp || candidate.publicContactPhone || '').replace(/\D+/g, '');

  for (const other of snap.resources) {
    if (other.explorerId === candidate.explorerId || other.namespacedId === candidate.namespacedId) continue;
    const otherDomain = other.canonicalUrl
      ? (() => {
          try {
            return new URL(other.canonicalUrl).hostname.replace(/^www\./, '').toLowerCase();
          } catch {
            return '';
          }
        })()
      : '';
    const otherPhone = (other.publicWhatsapp || other.publicContactPhone || '').replace(/\D+/g, '');

    if (candDomain && otherDomain && candDomain === otherDomain && other.sourcePlatform !== candidate.sourcePlatform) {
      confidentLinks.push({
        platform: other.sourcePlatform,
        namespacedId: other.namespacedId,
        canonicalUrl: other.canonicalUrl,
        verifiedLink: true,
      });
    } else if (candPhone.length >= 8 && otherPhone === candPhone && other.organizationId === candidate.organizationId) {
      confidentLinks.push({
        platform: other.sourcePlatform,
        namespacedId: other.namespacedId,
        canonicalUrl: other.canonicalUrl,
        verifiedLink: true,
      });
    } else if (
      normalizeText(other.title) === normalizeText(candidate.title) &&
      normalizeText(other.publishableLocation?.city || '') === normalizeText(candidate.publishableLocation?.city || '') &&
      other.organizationId !== candidate.organizationId
    ) {
      // Similitude de nom uniquement -> jamais fusion automatique, soumis à validation manuelle (§16)
      uncertainDuplicates.push({
        explorerId: other.explorerId,
        namespacedId: other.namespacedId,
        title: other.title,
        reason: 'Similitude nom + ville sur une autre organisation (validation manuelle requise)',
      });
    }
  }

  return { confidentLinks, uncertainDuplicates };
}

/**
 * Moteur d'activation de fiche (§26) — Messages progressifs, contextualisés, non répétitifs.
 */
export function computeProfileActivationPrompts(resource: ExplorerResource): Array<{
  id: string;
  titleFr: string;
  titleEn: string;
  ctaFr: string;
  ctaEn: string;
}> {
  const snap = explorerStore.getSnapshot();
  const meta = snap.activationPromptMeta[resource.explorerId];
  // Désactivation explicite ou plafond de fréquence (§26)
  if (meta?.disabled) return [];
  const dismissed = snap.dismissedActivationPrompts[resource.explorerId] || [];
  const prompts: Array<{ id: string; titleFr: string; titleEn: string; ctaFr: string; ctaEn: string }> = [];

  if (!resource.address?.adminLevel2 || !resource.address?.locality) {
    prompts.push({
      id: 'add_location',
      titleFr: 'Des utilisateurs recherchent peut-être vos offres dans votre zone. Ajoutez votre adresse professionnelle structurée.',
      titleEn: 'Users may be searching nearby. Add your structured business address to boost local discovery.',
      ctaFr: 'Ajouter mon emplacement',
      ctaEn: 'Add location',
    });
  }
  if (!resource.deliveryZones || resource.deliveryZones.length === 0) {
    prompts.push({
      id: 'add_delivery_zones',
      titleFr: 'Déclarez vos zones de livraison ou d’intervention pour recevoir des demandes commerciales réellement adaptées.',
      titleEn: 'Declare your delivery or service areas to receive accurately targeted buyer demands.',
      ctaFr: 'Déclarer mes zones de livraison',
      ctaEn: 'Declare delivery zones',
    });
  }
  if ((!resource.images || resource.images.length === 0) && !resource.logoUrl) {
    prompts.push({
      id: 'add_media',
      titleFr: 'Votre fiche est incomplète. Ajoutez vos visuels publics et moyens de contact pour rassurer les visiteurs.',
      titleEn: 'Your profile is incomplete. Add public visuals and contact details for a stronger impression.',
      ctaFr: 'Compléter ma fiche',
      ctaEn: 'Complete profile',
    });
  }
  if (!resource.websiteDetails?.services?.length && !resource.serviceDetails?.skills?.length) {
    prompts.push({
      id: 'enrich_services',
      titleFr: 'Complétez vos services proposés pour améliorer la correspondance avec les requêtes Explorer.',
      titleEn: 'List your services to improve matching accuracy in Explorer search.',
      ctaFr: 'Enrichir mes services',
      ctaEn: 'Enrich services',
    });
  }

  return prompts.filter((p) => !dismissed.includes(p.id)).slice(0, 2);
}

/**
 * Vérifie si une fiche populaire sans campagne active est éligible à la boucle commerciale inverse (§34).
 */
export function isPopularUnpromotedResource(res: ExplorerResource): boolean {
  return (
    res.visibility === 'public' &&
    res.indexAuthorized &&
    !res.sponsoredCampaign?.active &&
    (res.completenessScore >= 75 || res.reviewsCount >= 3)
  );
}

/**
 * Notifie les demandes enregistrées lorsqu'une nouvelle ressource correspondante est publiée (§22 steps 9-10).
 */
export function matchDemandsForNewResource(resource: ExplorerResource): number {
  if (resource.visibility !== 'public' || !resource.indexAuthorized) return 0;
  if (['suspended', 'draft', 'private', 'archived', 'deleted'].includes(resource.status)) return 0;
  if (
    resource.resourceType === 'ai_agent' &&
    (resource.agentDetails?.isPrivateOrRecruited || resource.availability === 'recruited' || resource.availability === 'private')
  ) {
    return 0;
  }
  const snap = explorerStore.getSnapshot();
  let matched = 0;
  const now = new Date().toISOString();

  for (const demand of snap.demands) {
    if (demand.status === 'expired' || demand.status === 'satisfied') continue;
    const catMatch = demand.category === 'other' || demand.category === resource.category;
    if (!catMatch) continue;
    const geoMatch = resourceServesLocation(
      resource,
      demand.city,
      demand.countryCode,
      Boolean(demand.needsDelivery || demand.needsIntervention)
    );
    if (!geoMatch) continue;
    const { score } = computeTokenMatchScore(demand.normalizedTopic, resource);
    if (score >= 0.45) {
      explorerStore.upsertDemand({
        ...demand,
        status: 'matched',
        matchedNamespacedIds: Array.from(new Set([...demand.matchedNamespacedIds, resource.namespacedId])),
        notifiedBusinessesCount: Math.max(demand.notifiedBusinessesCount, 1),
        updatedAt: now,
      });
      // Marquer les abonnés opt-in comme notifiés sans exposer leurs coordonnées au marchand
      for (const sub of snap.demandAlerts.filter((a) => a.demandId === demand.id && !a.notifiedAt)) {
        explorerStore.markDemandAlertNotified(sub.id);
      }
      matched += 1;
    }
  }
  return matched;
}

/**
 * Connecteur sécurisé : file d'attente, signature HMAC + Timestamp + Nonce, anti-SSRF & DLQ (§50-51).
 */
async function deliverOutboxItem(
  outboxItem: ExplorerOutboxItem,
  resource: ExplorerResource
): Promise<{ status: ExplorerOutboxItem['status']; eventId: string; remoteDispatched: boolean; lastError?: string }> {
  const cfg = getExplorerBridgeConfig();
  const attemptNum = outboxItem.attempts + 1;

  if (!cfg.remoteConfigured) {
    // Mode autonome / index local : traité localement, remoteDispatched=false explicite
    explorerStore.updateOutboxItem({
      ...outboxItem,
      status: 'sent',
      attempts: attemptNum,
      updatedAt: new Date().toISOString(),
    });
    return { status: 'sent', eventId: outboxItem.eventId, remoteDispatched: false };
  }

  const targetUrl = `${cfg.apiUrl}${cfg.eventsPath}`;
  const urlCheck = await validateSafePublicUrl(targetUrl);
  if (!urlCheck.ok) {
    const err = `explorer_url_blocked_ssrf:${urlCheck.reason || 'invalid'}`;
    explorerStore.updateOutboxItem({
      ...outboxItem,
      status: 'dlq',
      attempts: attemptNum,
      lastError: err,
      updatedAt: new Date().toISOString(),
    });
    return { status: 'dlq', eventId: outboxItem.eventId, remoteDispatched: false, lastError: err };
  }

  const envelope: ExplorerSyncEvent = ExplorerSyncEventSchema.parse({
    contractVersion: EXPLORER_CONTRACT_VERSION,
    eventId: outboxItem.eventId,
    eventType: outboxItem.eventType,
    sourcePlatform: resource.sourcePlatform,
    sourceId: resource.sourceId,
    namespacedId: resource.namespacedId,
    explorerId: resource.explorerId,
    organizationId: resource.organizationId,
    occurredAt: outboxItem.createdAt,
    authorizedPayload: sanitizeResourceForPublicView(resource) as unknown as Record<string, unknown>,
  });

  const rawBody = JSON.stringify(envelope);
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = `exp_${crypto.randomBytes(10).toString('hex')}`;
  const sig = computeHmacHex(cfg.bridgeSecret, `${ts}.${nonce}.${rawBody}`);

  try {
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Genuis-Bridge-Version': EXPLORER_BRIDGE_HEADER_VERSION,
        'X-Genuis-Key-Id': cfg.keyId,
        'X-Genuis-Timestamp': ts,
        'X-Genuis-Nonce': nonce,
        'X-Genuis-Signature': `sha256=${sig}`,
      },
      body: rawBody,
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      throw new Error(`HTTP_${resp.status}`);
    }
    explorerStore.updateOutboxItem({
      ...outboxItem,
      status: 'sent',
      attempts: attemptNum,
      lastError: undefined,
      updatedAt: new Date().toISOString(),
    });
    return { status: 'sent', eventId: outboxItem.eventId, remoteDispatched: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'remote_unreachable';
    const nextStatus: ExplorerOutboxItem['status'] = attemptNum >= 3 ? 'dlq' : 'failed';
    const nextRetry = new Date(Date.now() + 60_000 * attemptNum).toISOString();
    explorerStore.updateOutboxItem({
      ...outboxItem,
      status: nextStatus,
      attempts: attemptNum,
      nextAttemptAt: nextStatus === 'failed' ? nextRetry : undefined,
      lastError: msg,
      updatedAt: new Date().toISOString(),
    });
    return { status: nextStatus, eventId: outboxItem.eventId, remoteDispatched: false, lastError: msg };
  }
}

export async function dispatchExplorerSyncEvent(
  eventType: ExplorerSyncEventType,
  resource: ExplorerResource
): Promise<{ status: ExplorerOutboxItem['status']; eventId: string; remoteDispatched: boolean; lastError?: string }> {
  const safeCheck = assertNoConfidentialSeoFields(resource);
  if (!safeCheck.safe) {
    throw new Error(`confidential_seo_data_blocked:${safeCheck.violations.join(',')}`);
  }

  const eventId = `expevt_${crypto.randomBytes(8).toString('hex')}`;
  const nowIso = new Date().toISOString();
  const outboxItem: ExplorerOutboxItem = {
    id: `exo_${crypto.randomBytes(6).toString('hex')}`,
    eventId,
    eventType,
    namespacedId: resource.namespacedId,
    organizationId: resource.organizationId,
    status: 'pending',
    attempts: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  explorerStore.enqueueOutbox(outboxItem);
  return deliverOutboxItem(outboxItem, resource);
}

/**
 * Réconciliation idempotente de l'outbox : réutilise le même eventId (ne crée aucun doublon!).
 */
export async function reconcilePendingExplorerOutbox(): Promise<{
  processed: number;
  succeeded: number;
  remaining: number;
}> {
  const snap = explorerStore.getSnapshot();
  const candidates = snap.outbox.filter((o) => o.status === 'pending' || o.status === 'failed').slice(0, 20);
  let succeeded = 0;

  for (const item of candidates) {
    const res = snap.resources.find((r) => r.namespacedId === item.namespacedId);
    if (!res) {
      explorerStore.updateOutboxItem({
        ...item,
        status: 'dlq',
        lastError: 'resource_missing_during_reconcile',
        updatedAt: new Date().toISOString(),
      });
      continue;
    }
    const result = await deliverOutboxItem(item, res);
    if (result.status === 'sent') {
      succeeded += 1;
    }
  }

  const after = explorerStore.getSnapshot().outbox.filter((o) => o.status !== 'sent').length;
  return { processed: candidates.length, succeeded, remaining: after };
}

/**
 * Remonte de façon asynchrone & non bloquante les statistiques sponsorisées vers WhatsAds si configuré (§33).
 */
export async function forwardSponsoredEventToWhatsAds(evt: Record<string, unknown>): Promise<boolean> {
  const cfg = getExplorerBridgeConfig();
  if (!cfg.whatsAdsEventsUrl || !cfg.bridgeSecret) return false;
  const check = await validateSafePublicUrl(cfg.whatsAdsEventsUrl);
  if (!check.ok) return false;
  try {
    const rawBody = JSON.stringify(evt);
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = `wsp_${crypto.randomBytes(8).toString('hex')}`;
    const sig = computeHmacHex(cfg.bridgeSecret, `${ts}.${nonce}.${rawBody}`);
    const resp = await fetch(cfg.whatsAdsEventsUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Genuis-Bridge-Version': EXPLORER_BRIDGE_HEADER_VERSION,
        'X-Genuis-Key-Id': cfg.keyId,
        'X-Genuis-Timestamp': ts,
        'X-Genuis-Nonce': nonce,
        'X-Genuis-Signature': `sha256=${sig}`,
      },
      body: rawBody,
      signal: AbortSignal.timeout(3500),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

/**
 * Données agrégées et strictement anonymisées utiles au SEO (§9 Mission GENIUS SEO).
 * Aucun email, téléphone ou coordonnée personnelle du demandeur n'est exposé.
 */
export function getAnonymizedDemandInsights(): ExplorerDemandInsightsSummary {
  const snap = explorerStore.getSnapshot();
  const totalSearches = snap.searchAnalytics.length;
  const zeroResultSearches = snap.searchAnalytics.filter((s) => s.zeroResult).length;

  const catMap = new Map<string, { count: number; zeroResults: number }>();
  const termMap = new Map<string, { count: number; zeroResults: number; suggestedType: ExplorerResourceType }>();
  const geoMap = new Map<string, { countryCode: string; city: string; count: number; zeroResults: number }>();

  for (const evt of snap.searchAnalytics) {
    const cat = evt.detectedCategory || 'general';
    const cPrev = catMap.get(cat) || { count: 0, zeroResults: 0 };
    cPrev.count += 1;
    if (evt.zeroResult) cPrev.zeroResults += 1;
    catMap.set(cat, cPrev);

    if (evt.queryNormalized.length >= 2) {
      const tPrev = termMap.get(evt.queryNormalized) || {
        count: 0,
        zeroResults: 0,
        suggestedType: evt.detectedResourceType || 'website',
      };
      tPrev.count += 1;
      if (evt.zeroResult) tPrev.zeroResults += 1;
      termMap.set(evt.queryNormalized, tPrev);
    }

    const country = evt.countryCode || 'ALL';
    const city = evt.city || 'Multi-villes';
    const gk = `${country}|${city}`;
    const gPrev = geoMap.get(gk) || { countryCode: country, city, count: 0, zeroResults: 0 };
    gPrev.count += 1;
    if (evt.zeroResult) gPrev.zeroResults += 1;
    geoMap.set(gk, gPrev);
  }

  return {
    contractVersion: EXPLORER_CONTRACT_VERSION,
    anonymized: true,
    generatedAt: new Date().toISOString(),
    totalSearches,
    zeroResultSearches,
    zeroResultRatePct: totalSearches > 0 ? Number(((zeroResultSearches / totalSearches) * 100).toFixed(1)) : 0,
    topCategories: Array.from(catMap.entries())
      .map(([category, v]) => ({
        category,
        count: v.count,
        zeroResults: v.zeroResults,
        growthTrend: (v.zeroResults > 0 || v.count >= 2 ? 'rising' : 'steady') as 'rising' | 'steady',
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    topKeywordsAndServices: Array.from(termMap.entries())
      .map(([term, v]) => ({ term, count: v.count, zeroResults: v.zeroResults, suggestedType: v.suggestedType }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15),
    topGeoDemand: Array.from(geoMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    unmetDemands: snap.demands.slice(0, 20).map((d) => ({
      id: d.id,
      topic: d.queryText,
      category: d.category,
      countryCode: d.countryCode,
      city: d.city || 'Zone non précisée',
      occurrencesCount: d.occurrencesCount,
      needsDelivery: d.needsDelivery,
      updatedAt: d.updatedAt,
    })),
  };
}

export function getExplorerConnectorHealth(): ExplorerConnectorHealth {
  const cfg = getExplorerBridgeConfig();
  const snap = explorerStore.getSnapshot();
  const pendingOutbox = snap.outbox.filter((o) => o.status === 'pending' || o.status === 'failed').length;
  let remoteHost: string | undefined;
  if (cfg.apiUrl) {
    try {
      remoteHost = new URL(cfg.apiUrl).host;
    } catch {
      remoteHost = undefined;
    }
  }
  return {
    contractVersion: EXPLORER_CONTRACT_VERSION,
    mode: cfg.remoteConfigured ? (snap.lastSyncError ? 'degraded_outbox' : 'live_remote') : 'autonomous_local',
    remoteConfigured: cfg.remoteConfigured,
    remoteHost,
    keyId: cfg.keyId,
    secretConfigured: Boolean(cfg.bridgeSecret),
    publishedResourcesCount: snap.resources.filter((r) => r.sourcePlatform === 'genius-seo' && r.visibility === 'public').length,
    totalIndexCount: snap.resources.filter((r) => r.visibility === 'public' && r.indexAuthorized).length,
    outboxPendingCount: pendingOutbox,
    dlqCount: snap.dlq.length,
    claimsPendingCount: snap.claims.filter((c) => c.status === 'pending').length,
    moderationOpenCount: snap.moderationCases.filter((m) => m.status === 'open' || m.status === 'under_review').length,
    lastSyncAt: snap.lastSyncAt,
    lastError: snap.lastSyncError,
    rankingWeights: EXPLORER_RANKING_WEIGHTS,
    routingWeights: EXPLORER_DEMAND_ROUTING_WEIGHTS,
  };
}

export function verifyClaimEligibilityForSite(params: {
  resource: ExplorerResource;
  actorUserId: string;
  actorOrgId: string;
  actorEmail: string;
  verificationMethod: ProfileClaim['verificationMethod'];
}): { eligible: boolean; autoApprove: boolean; reason?: string } {
  const { resource, actorUserId, actorOrgId, actorEmail, verificationMethod } = params;
  const sameOrgOrOwner = resource.organizationId === actorOrgId || resource.ownerUserId === actorUserId;
  const managedUser = store
    .getManagedUsers()
    .find((u) => u.id === actorUserId || (actorEmail && u.email.toLowerCase() === actorEmail.toLowerCase()));
  const assignedIds = managedUser?.assignedSiteIds || [];

  let resourceDomain = '';
  if (resource.canonicalUrl) {
    try {
      resourceDomain = new URL(resource.canonicalUrl).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      resourceDomain = '';
    }
  }
  const allSites = store.getSites(false);
  const ownedDomainSite = resourceDomain
    ? allSites.find(
        (s) =>
          s.normalizedDomain === resourceDomain &&
          s.ownershipVerified &&
          (s.organizationId === actorOrgId || assignedIds.includes(s.id) || resource.ownerUserId === actorUserId)
      )
    : undefined;

  if (resource.sourcePlatform === 'genius-seo') {
    const ownedSite = allSites.find(
      (s) =>
        s.id === resource.sourceId &&
        (s.organizationId === actorOrgId || assignedIds.includes(s.id) || resource.ownerUserId === actorUserId)
    );
    if (!ownedSite && !sameOrgOrOwner) {
      return {
        eligible: false,
        autoApprove: false,
        reason: 'Domaine ou site non vérifié dans votre organisation : impossible de revendiquer arbitrairement un site tiers.',
      };
    }
    if (ownedSite && ownedSite.ownershipVerified) {
      return { eligible: true, autoApprove: true };
    }
    if (ownedSite && verificationMethod === 'tracking_key_verified' && ownedSite.trackingStatus === 'tracking_active') {
      return { eligible: true, autoApprove: true };
    }
    return { eligible: true, autoApprove: false };
  }

  // Ressource externe (WhatsAds / GENIIS) d'une autre organisation : anti-usurpation strict (§15)
  if (!sameOrgOrOwner) {
    if (verificationMethod === 'domain_dns_meta' || verificationMethod === 'tracking_key_verified') {
      if (ownedDomainSite) {
        return { eligible: true, autoApprove: !resource.claimedByOwner };
      }
      return {
        eligible: false,
        autoApprove: false,
        reason: 'Aucune preuve DNS/tracking vérifiée pour cette ressource externe dans votre organisation.',
      };
    }
    if (verificationMethod === 'business_email_otp') {
      const publicMail = (resource.publicContactEmail || '').trim().toLowerCase();
      if (publicMail && actorEmail && publicMail === actorEmail.trim().toLowerCase()) {
        return { eligible: true, autoApprove: false };
      }
      return {
        eligible: false,
        autoApprove: false,
        reason: 'L’adresse e-mail du compte ne correspond pas à l’e-mail professionnel public de la fiche.',
      };
    }
    if (verificationMethod === 'admin_review') {
      return {
        eligible: true,
        autoApprove: false,
        reason: 'Demande de contestation transmise pour vérification administrative manuelle.',
      };
    }
  }

  return { eligible: true, autoApprove: false };
}

/**
 * Helper pour récupérer les éléments de review d'une fiche sans exposer les avis masqués.
 */
export function listPublicReviewsForResource(explorerId: string): ExplorerReview[] {
  return explorerStore
    .getSnapshot()
    .reviews.filter((r) => r.explorerId === explorerId && r.moderationStatus === 'visible');
}

export function getExplorerStatusForSite(siteId: string) {
  const namespacedId = formatExplorerNamespacedId('genius-seo', 'website', siteId);
  const res = explorerStore
    .getSnapshot()
    .resources.find((r) => r.sourcePlatform === 'genius-seo' && (r.sourceId === siteId || r.namespacedId === namespacedId));
  return res || null;
}

/**
 * GENIUS OWNER INSIGHTS (Addendum §9) :
 * Agrège uniquement les événements réels mesurés pour les fiches du propriétaire.
 * Ne confond jamais vue, impression, clic, contact, demande et vente.
 */
export function getOwnerInsightsForResources(
  resources: ExplorerResource[],
  alertsCount: number,
  opportunitiesCount: number
): ExplorerOwnerInsights {
  const ownedIds = new Set(resources.map((r) => r.explorerId));
  const resourceMap = new Map(resources.map((r) => [r.explorerId, r]));
  const events = explorerStore.getSnapshot().ownerMetricEvents.filter((e) => ownedIds.has(e.explorerId));

  let views = 0;
  let impressions = 0;
  let clicks = 0;
  let profileOpens = 0;
  let contacts = 0;
  let demandsReceived = 0;

  const perRes = new Map<
    string,
    { explorerId: string; title: string; resourceType: ExplorerResourceType; views: number; impressions: number; clicks: number; contacts: number }
  >();
  const termCounts = new Map<string, number>();
  const locCounts = new Map<string, number>();
  const dailyMap = new Map<string, { date: string; views: number; impressions: number; clicks: number; contacts: number }>();

  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    dailyMap.set(d, { date: d, views: 0, impressions: 0, clicks: 0, contacts: 0 });
  }

  for (const r of resources) {
    perRes.set(r.explorerId, {
      explorerId: r.explorerId,
      title: r.title,
      resourceType: r.resourceType,
      views: 0,
      impressions: 0,
      clicks: 0,
      contacts: 0,
    });
  }

  for (const e of events) {
    const day = e.createdAt.slice(0, 10);
    const dayBucket = dailyMap.get(day);
    const resBucket = perRes.get(e.explorerId);

    if (e.eventType === 'view') {
      views += 1;
      if (resBucket) resBucket.views += 1;
      if (dayBucket) dayBucket.views += 1;
    } else if (e.eventType === 'impression') {
      impressions += 1;
      if (resBucket) resBucket.impressions += 1;
      if (dayBucket) dayBucket.impressions += 1;
    } else if (e.eventType === 'click') {
      clicks += 1;
      if (resBucket) resBucket.clicks += 1;
      if (dayBucket) dayBucket.clicks += 1;
    } else if (e.eventType === 'profile_open') {
      profileOpens += 1;
    } else if (e.eventType === 'contact_click') {
      contacts += 1;
      if (resBucket) resBucket.contacts += 1;
      if (dayBucket) dayBucket.contacts += 1;
    } else if (e.eventType === 'demand_received') {
      demandsReceived += 1;
    }

    if (e.term && e.term.trim().length >= 2) {
      const t = e.term.trim().toLowerCase();
      termCounts.set(t, (termCounts.get(t) || 0) + 1);
    }
    if (e.city && e.city.trim().length >= 2) {
      const c = e.city.trim();
      locCounts.set(c, (locCounts.get(c) || 0) + 1);
    } else {
      const fallbackCity = resourceMap.get(e.explorerId)?.publishableLocation?.city;
      if (fallbackCity && e.eventType === 'profile_open') {
        locCounts.set(fallbackCity, (locCounts.get(fallbackCity) || 0) + 1);
      }
    }
  }

  return {
    contractVersion: EXPLORER_CONTRACT_VERSION,
    generatedAt: new Date().toISOString(),
    totals: { views, impressions, clicks, profileOpens, contacts, demandsReceived },
    disclaimer:
      'Données issues exclusivement des événements réels mesurés. Une vue, une impression ou un clic ne constitue jamais une vente ni une conversion confirmée.',
    topResources: Array.from(perRes.values())
      .sort((a, b) => b.views + b.clicks + b.impressions - (a.views + a.clicks + a.impressions))
      .slice(0, 10),
    topSearchedTerms: Array.from(termCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([term, count]) => ({ term, count })),
    topLocations: Array.from(locCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([location, count]) => ({ location, count })),
    dailySeries: Array.from(dailyMap.values()),
    alertsCount,
    opportunitiesCount,
  };
}

