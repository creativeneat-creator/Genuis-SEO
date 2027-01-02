import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Bookmark,
  Bot,
  Building2,
  CheckCircle2,
  Compass,
  ExternalLink,
  Filter,
  Flag,
  Globe,
  List,
  Lock,
  Mail,
  Map as MapIcon,
  MapPin,
  Megaphone,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import type { Lang, WhatsAdsContextPrefill } from '../../shared/types';
import {
  EXPLORER_AVAILABILITIES,
  EXPLORER_CATEGORIES,
  EXPLORER_PLATFORMS,
  EXPLORER_RESOURCE_TYPES,
  formatPublicStockDisplay,
  getCountryAdminLabels,
  type ExplorerAvailability,
  type ExplorerPlatform,
  type ExplorerRankedResult,
  type ExplorerResource,
  type ExplorerResourceType,
  type ExplorerReview,
  type ExplorerSearchResponse,
  type ExplorerWatchlistItem,
} from '../../shared/explorerContracts';
import { api } from '../lib/api';
import { ExplorerMap } from './ExplorerMap';

interface ExplorerModalProps {
  open: boolean;
  lang: Lang;
  onClose: () => void;
  initialQuery?: string;
  initialExplorerId?: string;
  onOpenMyProfiles?: (explorerId?: string) => void;
  onOpenWhatsAds?: (ctx?: WhatsAdsContextPrefill) => void;
}

const EXAMPLE_QUERIES_FR = [
  'Téléphone Samsung à Cotonou',
  'Agent IA comptable disponible',
  'Restaurant à Abomey-Calavi',
  'Entreprise qui livre à Porto-Novo',
  'comptable',
  'Grossiste en produits cosmétiques',
  'Prestataire SEO francophone',
];

const EXAMPLE_QUERIES_EN = [
  'Samsung phone in Cotonou',
  'Available accounting AI agent',
  'Restaurant in Abomey-Calavi',
  'Company delivering to Porto-Novo',
  'accountant',
  'Cosmetics wholesaler',
  'French SEO agency',
];

const COUNTRY_OPTIONS = [
  { code: 'BJ', fr: 'Bénin', en: 'Benin' },
  { code: 'TG', fr: 'Togo', en: 'Togo' },
  { code: 'CI', fr: 'Côte d’Ivoire', en: 'Ivory Coast' },
  { code: 'SN', fr: 'Sénégal', en: 'Senegal' },
  { code: 'CM', fr: 'Cameroun', en: 'Cameroon' },
  { code: 'NG', fr: 'Nigeria', en: 'Nigeria' },
  { code: 'FR', fr: 'France', en: 'France' },
  { code: 'BE', fr: 'Belgique', en: 'Belgium' },
  { code: 'CA', fr: 'Canada', en: 'Canada' },
  { code: 'US', fr: 'États-Unis', en: 'United States' },
];

const TYPE_LABELS: Record<ExplorerResourceType, { fr: string; en: string }> = {
  product: { fr: 'Produit', en: 'Product' },
  business: { fr: 'Entreprise', en: 'Business' },
  service: { fr: 'Service', en: 'Service' },
  professional: { fr: 'Professionnel', en: 'Professional' },
  ai_agent: { fr: 'Agent IA', en: 'AI Agent' },
  website: { fr: 'Site web SEO', en: 'SEO Website' },
  storefront: { fr: 'Vitrine', en: 'Storefront' },
  local_page: { fr: 'Page locale', en: 'Local page' },
  smart_link: { fr: 'SmartLink', en: 'SmartLink' },
  media: { fr: 'Média / Créateur', en: 'Media / Creator' },
  opportunity: { fr: 'Opportunité', en: 'Opportunity' },
};

const AVAILABILITY_LABELS: Record<ExplorerAvailability, { fr: string; en: string; tone: string }> = {
  available: { fr: 'Disponible', en: 'Available', tone: 'text-teal-700 dark:text-teal-400' },
  limited: { fr: 'Stock limité', en: 'Limited', tone: 'text-amber-700 dark:text-amber-400' },
  on_demand: { fr: 'Sur demande', en: 'On demand', tone: 'text-sky-700 dark:text-sky-400' },
  busy: { fr: 'Occupé', en: 'Busy', tone: 'text-amber-700 dark:text-amber-400' },
  out_of_stock: { fr: 'Rupture de stock', en: 'Out of stock', tone: 'text-rose-700 dark:text-rose-400' },
  unavailable: { fr: 'Indisponible', en: 'Unavailable', tone: 'text-slate-500 dark:text-slate-400' },
  private: { fr: 'Privé', en: 'Private', tone: 'text-slate-500 dark:text-slate-400' },
  recruited: { fr: 'Recruté', en: 'Recruited', tone: 'text-slate-500 dark:text-slate-400' },
  suspended: { fr: 'Suspendu', en: 'Suspended', tone: 'text-rose-600 dark:text-rose-400' },
};

const PROVENANCE_LABELS: Record<string, { fr: string; en: string }> = {
  owner_declared: { fr: 'Déclaré propriétaire', en: 'Owner declared' },
  authorized_source: { fr: 'Source autorisée', en: 'Authorized source' },
  verified_procedure: { fr: 'Vérifiée par procédure', en: 'Verified procedure' },
  auto_estimated: { fr: 'Estimation automatique', en: 'Automated estimate' },
};

const REVIEW_CRITERIA: Record<ExplorerResourceType, Array<{ key: string; fr: string; en: string }>> = {
  product: [
    { key: 'quality', fr: 'Qualité', en: 'Quality' },
    { key: 'conformity', fr: 'Conformité', en: 'Conformity' },
    { key: 'value', fr: 'Rapport qualité/prix', en: 'Value for money' },
    { key: 'delivery', fr: 'Livraison', en: 'Delivery' },
  ],
  business: [
    { key: 'welcome', fr: 'Accueil', en: 'Hospitality' },
    { key: 'reliability', fr: 'Fiabilité', en: 'Reliability' },
    { key: 'service_quality', fr: 'Qualité du service', en: 'Service quality' },
    { key: 'commitments', fr: 'Respect des engagements', en: 'Commitments' },
  ],
  storefront: [
    { key: 'welcome', fr: 'Accueil', en: 'Hospitality' },
    { key: 'reliability', fr: 'Fiabilité', en: 'Reliability' },
    { key: 'service_quality', fr: 'Qualité du service', en: 'Service quality' },
    { key: 'commitments', fr: 'Respect des engagements', en: 'Commitments' },
  ],
  local_page: [
    { key: 'welcome', fr: 'Accueil', en: 'Hospitality' },
    { key: 'reliability', fr: 'Fiabilité', en: 'Reliability' },
    { key: 'info_quality', fr: 'Qualité des infos', en: 'Info quality' },
  ],
  smart_link: [
    { key: 'usefulness', fr: 'Utilité', en: 'Usefulness' },
    { key: 'reliability', fr: 'Fiabilité', en: 'Reliability' },
  ],
  service: [
    { key: 'skill', fr: 'Compétence', en: 'Skill' },
    { key: 'punctuality', fr: 'Ponctualité', en: 'Punctuality' },
    { key: 'result', fr: 'Résultat', en: 'Result' },
    { key: 'communication', fr: 'Communication', en: 'Communication' },
  ],
  professional: [
    { key: 'skill', fr: 'Compétence', en: 'Skill' },
    { key: 'punctuality', fr: 'Ponctualité', en: 'Punctuality' },
    { key: 'result', fr: 'Résultat', en: 'Result' },
    { key: 'communication', fr: 'Communication', en: 'Communication' },
  ],
  ai_agent: [
    { key: 'efficiency', fr: 'Efficacité', en: 'Efficiency' },
    { key: 'accuracy', fr: 'Exactitude', en: 'Accuracy' },
    { key: 'speed', fr: 'Rapidité', en: 'Speed' },
    { key: 'mission_adherence', fr: 'Respect des missions', en: 'Mission adherence' },
  ],
  website: [
    { key: 'usefulness', fr: 'Utilité', en: 'Usefulness' },
    { key: 'reliability', fr: 'Fiabilité', en: 'Reliability' },
    { key: 'ux', fr: 'Expérience utilisateur', en: 'User experience' },
    { key: 'info_quality', fr: 'Qualité des infos', en: 'Info quality' },
  ],
  media: [
    { key: 'usefulness', fr: 'Utilité', en: 'Usefulness' },
    { key: 'reliability', fr: 'Fiabilité', en: 'Reliability' },
    { key: 'info_quality', fr: 'Qualité du contenu', en: 'Content quality' },
  ],
  opportunity: [
    { key: 'reliability', fr: 'Fiabilité', en: 'Reliability' },
    { key: 'communication', fr: 'Communication', en: 'Communication' },
  ],
};

function stableEventHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function getSponsoredDedupeId(
  eventType: 'impression' | 'click' | 'profile_open' | 'contact_click' | 'quote_request',
  campaignId: string,
  explorerId: string,
  scopeKey: string
): { eventId: string; dedupeHash: string } {
  const hourBucket = new Date().toISOString().slice(0, 13);
  const raw = `${eventType}:${campaignId}:${explorerId}:${scopeKey}:${hourBucket}`;
  const hash = stableEventHash(raw);
  return {
    eventId: `sp_${eventType.slice(0, 3)}_${hash}`,
    dedupeHash: `dh_${hash}_${raw.length}`,
  };
}

function formatPrice(price: number | null | undefined, currency: string, isFr: boolean): string | null {
  if (price === null || price === undefined || Number.isNaN(price)) return null;
  if (price === 0) return isFr ? 'Gratuit' : 'Free';
  return `${new Intl.NumberFormat(isFr ? 'fr-FR' : 'en-US').format(price)} ${currency || 'XOF'}`;
}

function safeExternalHref(raw?: string): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (/^https?:\/\//i.test(v)) return v;
  return null;
}

function safeImageSrc(raw?: string): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith('/') && !v.startsWith('//')) return v;
  return null;
}

function safeMailtoHref(raw?: string): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!/^[^\s@?&#\r\n]+@[^\s@?&#\r\n]+\.[^\s@?&#\r\n]+$/.test(v)) return null;
  return `mailto:${v}`;
}

function sanitizePhoneHref(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^+\d]/g, '');
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
}

function sanitizeWhatsappHref(raw?: string, title?: string, isFr?: boolean): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return null;
  const msg = isFr
    ? `Bonjour, je vous contacte depuis GENIUS EXPLORER à propos de « ${title || ''} ».`
    : `Hello, I am reaching out via GENIUS EXPLORER regarding "${title || ''}".`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export function ExplorerModal({
  open,
  lang,
  onClose,
  initialQuery = '',
  initialExplorerId,
  onOpenMyProfiles,
  onOpenWhatsAds,
}: ExplorerModalProps) {
  const isFr = lang === 'fr';
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const recordedImpressionsRef = useRef<Set<string>>(new Set());

  const [query, setQuery] = useState(initialQuery);
  const [interpretationId, setInterpretationId] = useState<string | undefined>(undefined);
  const [countryCode, setCountryCode] = useState<string>('');
  const [adminLevel1, setAdminLevel1] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [arrondissement, setArrondissement] = useState<string>('');
  const [district, setDistrict] = useState<string>('');
  const [maxDistanceKm, setMaxDistanceKm] = useState<string>('');
  const [resourceType, setResourceType] = useState<ExplorerResourceType | ''>('');
  const [category, setCategory] = useState<string>('');
  const [availability, setAvailability] = useState<ExplorerAvailability | ''>('');
  const [deliveryOnly, setDeliveryOnly] = useState<boolean>(false);
  const [priceMin, setPriceMin] = useState<string>('');
  const [priceMax, setPriceMax] = useState<string>('');
  const [currency, setCurrency] = useState<string>('');
  const [minRating, setMinRating] = useState<string>('');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);
  const [freshnessDays, setFreshnessDays] = useState<string>('');
  const [sourcePlatform, setSourcePlatform] = useState<ExplorerPlatform | ''>('');
  const [ownerType, setOwnerType] = useState<'business' | 'individual' | 'agency' | 'ai_org' | ''>('');
  const [contactMode, setContactMode] = useState<'whatsapp' | 'email' | 'phone' | 'website_form' | ''>('');
  const [sortBy, setSortBy] = useState<'relevance' | 'distance' | 'rating' | 'price_asc' | 'price_desc' | 'newest'>('relevance');
  const [page, setPage] = useState<number>(1);

  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [showWatchlist, setShowWatchlist] = useState<boolean>(false);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string>('');
  const [searchData, setSearchData] = useState<ExplorerSearchResponse | null>(null);

  const [selectedProfile, setSelectedProfile] = useState<{
    resource: ExplorerResource;
    reviews: ExplorerReview[];
    confidentLinks: ExplorerResource['linkedSources'];
    canManage: boolean;
    sponsored?: boolean;
    sponsoredCampaign?: ExplorerResource['sponsoredCampaign'];
  } | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);

  const [watchlist, setWatchlist] = useState<ExplorerWatchlistItem[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState<boolean>(false);
  const [demandAlertDone, setDemandAlertDone] = useState<Record<string, boolean>>({});
  const [contactConsentGranted, setContactConsentGranted] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string>('');

  const [claimOpen, setClaimOpen] = useState(false);
  const [claimMethod, setClaimMethod] = useState<'domain_dns_meta' | 'tracking_key_verified' | 'business_email_otp' | 'admin_review'>('domain_dns_meta');
  const [claimEvidence, setClaimEvidence] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewCriteria, setReviewCriteria] = useState<Record<string, number>>({});
  const [reviewBusy, setReviewBusy] = useState(false);
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const runSearch = useCallback(
    async (overridePage?: number, overrideInterp?: string, overrideQuery?: string) => {
      setLoading(true);
      setSearchError('');
      try {
        const res = await api.explorerSearch({
          query: (overrideQuery !== undefined ? overrideQuery : query).trim(),
          interpretationId: overrideInterp !== undefined ? overrideInterp || undefined : interpretationId,
          countryCode: countryCode || undefined,
          adminLevel1: adminLevel1.trim() || undefined,
          city: city.trim() || undefined,
          arrondissement: arrondissement.trim() || undefined,
          district: district.trim() || undefined,
          maxDistanceKm: maxDistanceKm ? Number(maxDistanceKm) : undefined,
          resourceType: resourceType || undefined,
          category: category || undefined,
          availability: availability || undefined,
          deliveryOnly: deliveryOnly || undefined,
          priceMin: priceMin ? Number(priceMin) : undefined,
          priceMax: priceMax ? Number(priceMax) : undefined,
          currency: currency || undefined,
          minRating: minRating ? Number(minRating) : undefined,
          verifiedOnly: verifiedOnly || undefined,
          freshnessDays: freshnessDays ? Number(freshnessDays) : undefined,
          sourcePlatform: sourcePlatform || undefined,
          ownerType: ownerType || undefined,
          contactMode: contactMode || undefined,
          sortBy,
          page: overridePage ?? page,
          pageSize: 16,
        });
        setSearchData(res);
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : isFr ? 'Erreur de recherche' : 'Search error');
      } finally {
        setLoading(false);
      }
    },
    [
      query,
      interpretationId,
      countryCode,
      adminLevel1,
      city,
      arrondissement,
      district,
      maxDistanceKm,
      resourceType,
      category,
      availability,
      deliveryOnly,
      priceMin,
      priceMax,
      currency,
      minRating,
      verifiedOnly,
      freshnessDays,
      sourcePlatform,
      ownerType,
      contactMode,
      sortBy,
      page,
      isFr,
    ]
  );

  const loadWatchlist = useCallback(async () => {
    setWatchlistLoading(true);
    try {
      const res = await api.listExplorerWatchlist();
      setWatchlist(res.items || []);
    } catch {
      // Unauthenticated public browsing keeps empty watchlist silently
    } finally {
      setWatchlistLoading(false);
    }
  }, []);

  const trackSponsored = useCallback(
    (
      eventType: 'impression' | 'click' | 'profile_open' | 'contact_click' | 'quote_request',
      res: ExplorerResource,
      scopeKey: string
    ) => {
      if (!res.sponsoredCampaign) return;
      const { eventId, dedupeHash } = getSponsoredDedupeId(
        eventType,
        res.sponsoredCampaign.campaignId,
        res.explorerId,
        scopeKey
      );
      void api
        .trackExplorerSponsoredEvent({
          eventId,
          dedupeHash,
          campaignId: res.sponsoredCampaign.campaignId,
          explorerId: res.explorerId,
          namespacedId: res.namespacedId,
          eventType,
          placement: res.sponsoredCampaign.placement,
        })
        .catch(() => {});
    },
    []
  );

  const openProfile = useCallback(
    async (explorerId: string, sponsoredInfo?: ExplorerRankedResult) => {
      setProfileLoading(true);
      setContactConsentGranted(false);
      setClaimOpen(false);
      setReviewOpen(false);
      setActionFeedback('');
      try {
        if (sponsoredInfo?.sponsored && sponsoredInfo.resource.sponsoredCampaign) {
          trackSponsored('click', sponsoredInfo.resource, query.trim() || 'browse');
          trackSponsored('profile_open', sponsoredInfo.resource, query.trim() || 'browse');
        }
        const data = await api.getExplorerProfile(explorerId);
        setSelectedProfile({
          resource: data.resource,
          reviews: data.reviews || [],
          confidentLinks: data.confidentLinks || [],
          canManage: Boolean(data.canManage),
          sponsored: sponsoredInfo?.sponsored,
          sponsoredCampaign: sponsoredInfo?.resource.sponsoredCampaign || data.resource.sponsoredCampaign,
        });
      } catch (err) {
        setActionFeedback(
          err instanceof Error
            ? err.message
            : isFr
              ? 'Impossible de charger cette fiche.'
              : 'Unable to load this profile.'
        );
      } finally {
        setProfileLoading(false);
      }
    },
    [isFr, query, trackSponsored]
  );

  useEffect(() => {
    if (!open) return;
    setSelectedProfile(null);
    setShowWatchlist(false);
    setActionFeedback('');
    setQuery(initialQuery || '');
    void runSearch(1, undefined, initialQuery || '');
    void loadWatchlist();
    if (initialExplorerId) {
      void openProfile(initialExplorerId);
    }
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialExplorerId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (selectedProfile) {
          setSelectedProfile(null);
        } else if (filtersOpen) {
          setFiltersOpen(false);
        } else if (showWatchlist) {
          setShowWatchlist(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, selectedProfile, filtersOpen, showWatchlist, onClose]);

  const didMountFilterRef = useRef(false);
  useEffect(() => {
    if (!open) {
      didMountFilterRef.current = false;
      return;
    }
    if (!didMountFilterRef.current) {
      didMountFilterRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      setPage(1);
      void runSearch(1);
    }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    countryCode,
    adminLevel1,
    city,
    arrondissement,
    district,
    maxDistanceKm,
    resourceType,
    category,
    availability,
    deliveryOnly,
    priceMin,
    priceMax,
    currency,
    minRating,
    verifiedOnly,
    freshnessDays,
    sourcePlatform,
    ownerType,
    contactMode,
    sortBy,
  ]);

  useEffect(() => {
    if (!open || !searchData?.sponsoredResults?.length) return;
    for (const sp of searchData.sponsoredResults) {
      if (!sp.resource.sponsoredCampaign) continue;
      const scope = `${searchData.intent.rawQuery}|${category}|${city}`;
      const key = `${sp.resource.sponsoredCampaign.campaignId}:${sp.resource.explorerId}:${scope}`;
      if (recordedImpressionsRef.current.has(key)) continue;
      recordedImpressionsRef.current.add(key);
      trackSponsored('impression', sp.resource, scope);
    }
  }, [open, searchData, category, city, trackSponsored]);

  const adminLabels = useMemo(() => getCountryAdminLabels(countryCode || undefined), [countryCode]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of searchData?.facets?.categories || []) {
      map.set(f.value, f.count);
    }
    return map;
  }, [searchData]);

  const activeFilterCount = [
    countryCode,
    adminLevel1,
    city,
    arrondissement,
    district,
    maxDistanceKm,
    resourceType,
    category,
    availability,
    deliveryOnly ? '1' : '',
    priceMin,
    priceMax,
    currency,
    minRating,
    verifiedOnly ? '1' : '',
    freshnessDays,
    sourcePlatform,
    ownerType,
    contactMode,
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setInterpretationId(undefined);
    setCountryCode('');
    setAdminLevel1('');
    setCity('');
    setArrondissement('');
    setDistrict('');
    setMaxDistanceKm('');
    setResourceType('');
    setCategory('');
    setAvailability('');
    setDeliveryOnly(false);
    setPriceMin('');
    setPriceMax('');
    setCurrency('');
    setMinRating('');
    setVerifiedOnly(false);
    setFreshnessDays('');
    setSourcePlatform('');
    setOwnerType('');
    setContactMode('');
    setSortBy('relevance');
    setPage(1);
    setSearchError('');
  };

  const handleToggleWatch = async (res: ExplorerResource, withPriceWatch = false) => {
    const existing = watchlist.find((w) => w.targetExplorerId === res.explorerId);
    try {
      if (existing) {
        await api.removeExplorerWatchlist(existing.id);
        setWatchlist((prev) => prev.filter((w) => w.id !== existing.id));
        setActionFeedback(isFr ? 'Retiré de vos suivis.' : 'Removed from watchlist.');
      } else {
        const added = await api.addExplorerWatchlist({
          kind: 'resource',
          targetExplorerId: res.explorerId,
          targetTitle: res.title,
          priceWatchEnabled: withPriceWatch && res.price !== null && res.price !== undefined,
          targetMaxPrice: res.price ?? null,
          currency: res.currency || 'XOF',
        });
        setWatchlist((prev) => [added.item, ...prev]);
        setActionFeedback(
          withPriceWatch
            ? isFr
              ? 'Alerte baisse de prix activée.'
              : 'Price watch alert enabled.'
            : isFr
              ? 'Fiche ajoutée à vos suivis.'
              : 'Added to watchlist.'
        );
      }
    } catch (err) {
      setActionFeedback(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Connectez-vous pour enregistrer vos suivis.'
            : 'Sign in to save items to your watchlist.'
      );
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile) return;
    setClaimBusy(true);
    setActionFeedback('');
    try {
      const resp = await api.claimExplorerProfile(selectedProfile.resource.explorerId, {
        verificationMethod: claimMethod,
        evidenceNote: claimEvidence.trim() || (isFr ? 'Propriétaire vérifié depuis GENIUS SEO' : 'Verified owner via GENIUS SEO'),
      });
      setSelectedProfile((prev) => (prev ? { ...prev, resource: resp.resource } : prev));
      setClaimOpen(false);
      setClaimEvidence('');
      setActionFeedback(
        resp.claim.status === 'approved'
          ? isFr
            ? 'Revendication approuvée automatiquement.'
            : 'Claim approved automatically.'
          : resp.note ||
              (isFr
                ? 'Demande de revendication transmise à la modération.'
                : 'Claim submitted for moderation review.')
      );
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : isFr ? 'Revendication refusée' : 'Claim rejected');
    } finally {
      setClaimBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile) return;
    setReviewBusy(true);
    setActionFeedback('');
    try {
      const res = await api.createExplorerReview({
        explorerId: selectedProfile.resource.explorerId,
        rating: reviewRating,
        criteriaScores: reviewCriteria,
        comment: reviewComment.trim(),
      });
      setSelectedProfile((prev) =>
        prev
          ? {
              ...prev,
              resource: res.resource || prev.resource,
              reviews: [res.review, ...prev.reviews.filter((r) => r.id !== res.review.id)],
            }
          : prev
      );
      setReviewOpen(false);
      setReviewComment('');
      setActionFeedback(isFr ? 'Votre avis a été enregistré.' : 'Your review has been saved.');
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : isFr ? 'Erreur lors de l’envoi de l’avis' : 'Review submission error');
    } finally {
      setReviewBusy(false);
    }
  };

  if (!open) return null;

  const allMapItems = [...(searchData?.sponsoredResults || []), ...(searchData?.results || [])];
  const unmappedCount = allMapItems.filter((it) => {
    const loc = it.resource.publishableLocation;
    return !loc || loc.precision === 'hidden' || typeof loc.lat !== 'number' || typeof loc.lng !== 'number';
  }).length;

  const renderResultCard = (item: ExplorerRankedResult) => {
    const r = item.resource;
    const isWatched = watchlist.some((w) => w.targetExplorerId === r.explorerId);
    const isSelected = selectedProfile?.resource.explorerId === r.explorerId;
    const priceLabel = formatPrice(r.price, r.currency, isFr);
    const avail = AVAILABILITY_LABELS[r.availability] || AVAILABILITY_LABELS.available;
    const hasZones = r.deliveryZones && r.deliveryZones.length > 0;
    const typeLabel = TYPE_LABELS[r.resourceType]?.[isFr ? 'fr' : 'en'] || r.resourceType;
    const thumbSrc = safeImageSrc(r.images?.[0]) || safeImageSrc(r.logoUrl);

    return (
      <article
        key={`${item.sponsored ? 'sp_' : 'org_'}${r.explorerId}`}
        className={`rounded-xl border p-4 transition-colors flex flex-col justify-between gap-3 ${
          item.sponsored
            ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50/50 dark:bg-amber-950/20'
            : isSelected
              ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/25'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-teal-300 dark:hover:border-teal-700'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0 overflow-hidden">
                {thumbSrc ? (
                  <img src={thumbSrc} alt={r.title} loading="lazy" className="w-full h-full object-cover" />
                ) : r.resourceType === 'ai_agent' ? (
                  <Bot className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                ) : r.resourceType === 'product' ? (
                  <Package className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                ) : r.resourceType === 'business' || r.resourceType === 'storefront' ? (
                  <Building2 className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                ) : (
                  <Globe className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  {item.sponsored && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 uppercase tracking-wide">
                      <Sparkles className="w-2.5 h-2.5" />
                      {isFr ? 'Sponsorisé' : 'Sponsored'}
                    </span>
                  )}
                  <span className="text-slate-700 dark:text-slate-200">{typeLabel}</span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">{r.category}</span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-mono uppercase text-slate-500 dark:text-slate-400">{r.sourcePlatform}</span>
                  {r.verificationStatus === 'verified' && (
                    <span className="inline-flex items-center gap-0.5 text-teal-700 dark:text-teal-300">
                      <ShieldCheck className="w-3 h-3" />
                      {isFr ? 'Vérifiée' : 'Verified'}
                    </span>
                  )}
                </div>

                <h3 className="font-bold text-sm text-slate-900 dark:text-white leading-snug mt-0.5 truncate">
                  {r.title}
                </h3>
              </div>
            </div>

            {priceLabel && (
              <div className="text-right shrink-0">
                <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">{priceLabel}</p>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">{r.shortDescription}</p>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span>
                {r.publishableLocation?.displayLabel ||
                  r.publishableLocation?.city ||
                  r.publishableLocation?.countryCode ||
                  (isFr ? 'En ligne' : 'Online')}
              </span>
              {item.distanceKm !== null && (
                <span className="font-mono text-[10px] tabular-nums">({item.distanceKm} km)</span>
              )}
            </span>

            <span className={`font-semibold ${avail.tone}`}>{avail[isFr ? 'fr' : 'en']}</span>

            {r.reviewsCount > 0 ? (
              <span className="inline-flex items-center gap-1 tabular-nums text-slate-700 dark:text-slate-200">
                <Star className="w-3 h-3 text-teal-600 dark:text-teal-400 fill-teal-600 dark:fill-teal-400" />
                <span className="font-bold">{r.ratingAvg.toFixed(1)}</span>
                <span className="text-slate-400">({r.reviewsCount})</span>
              </span>
            ) : (
              <span className="text-slate-400">{isFr ? 'Nouveau' : 'New'}</span>
            )}
          </div>

          {hasZones && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-[10px] font-semibold">
                <Truck className="w-3 h-3" />
                <span>
                  {isFr ? 'Zones d’intervention' : 'Service zones'}:{' '}
                  {r.deliveryZones[0]?.city || r.deliveryZones[0]?.countryCode}
                  {r.deliveryZones.length > 1 ? ` +${r.deliveryZones.length - 1}` : ''}
                </span>
              </span>
            </div>
          )}
        </div>

        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleToggleWatch(r, Boolean(r.price))}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                isWatched
                  ? 'border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{isWatched ? (isFr ? 'Suivi' : 'Saved') : isFr ? 'Suivre' : 'Save'}</span>
            </button>
            {r.publicWhatsapp && <MessageCircle className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
            {r.publicContactPhone && <Phone className="w-3.5 h-3.5 text-slate-400" />}
            {r.publicContactEmail && <Mail className="w-3.5 h-3.5 text-slate-400" />}
          </div>

          <button
            type="button"
            onClick={() => void openProfile(r.explorerId, item)}
            className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
              item.sponsored
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-teal-600 hover:bg-teal-700 text-white'
            }`}
          >
            <span>{isFr ? 'Voir la fiche' : 'View profile'}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </article>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isFr ? 'GENIUS EXPLORER — Moteur intelligent de découverte' : 'GENIUS EXPLORER — Smart discovery engine'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full h-[100dvh] sm:w-[95vw] sm:max-w-[1440px] sm:h-[92vh] bg-white dark:bg-slate-950 sm:rounded-2xl border-0 sm:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col text-slate-900 dark:text-slate-100">
        {/* Barre supérieure du modal */}
        <div className="shrink-0 px-3 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center gap-2.5">
          {/* 1. Badge logo carré */}
          <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" />
          </div>

          {/* 2. Bloc titre */}
          <div className="hidden md:block min-w-0 shrink-0">
            <div className="text-sm font-black tracking-tight text-slate-900 dark:text-white leading-none">
              GENIUS EXPLORER
            </div>
            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
              <span>{isFr ? 'Adaptateur local GENIUS SEO' : 'GENIUS SEO local adapter'}</span>
              <span>·</span>
              <span className="tabular-nums">
                {searchData?.totalCount ?? 0} {isFr ? 'fiche(s)' : 'profile(s)'}
              </span>
            </div>
          </div>

          {/* 3. Barre de recherche extensible */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setShowWatchlist(false);
              setSelectedProfile(null);
              void runSearch(1);
            }}
            className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus-within:border-teal-500 transition-colors"
          >
            <Search className={`w-4 h-4 shrink-0 text-slate-400 ${loading ? 'animate-pulse text-teal-600' : ''}`} />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isFr
                  ? 'Ex : Téléphone Samsung à Cotonou, Agent IA comptable, entreprise qui livre…'
                  : 'Search products, businesses, AI agents, services, cities or URLs…'
              }
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setInterpretationId(undefined);
                  void runSearch(1, '', '');
                }}
                aria-label={isFr ? 'Effacer la recherche' : 'Clear search'}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isFr ? 'Chercher' : 'Search'}
            </button>
          </form>

          {/* 4. Sélecteur Liste / Carte */}
          <div className="hidden sm:flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowWatchlist(false);
                setViewMode('list');
              }}
              className={`h-9 px-3 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'list' && !showWatchlist
                  ? 'bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{isFr ? 'Liste' : 'List'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowWatchlist(false);
                setViewMode('map');
              }}
              className={`h-9 px-3 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer border-l border-slate-200 dark:border-slate-700 ${
                viewMode === 'map' && !showWatchlist
                  ? 'bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>{isFr ? 'Carte' : 'Map'}</span>
            </button>
          </div>

          {/* 5. Bouton Filtres (directement à côté de Carte, desktop & mobile) */}
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              filtersOpen || activeFilterCount > 0
                ? 'border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Filter className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{isFr ? 'Filtres' : 'Filters'}</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* 6. Bouton Suivis (compact) */}
          <button
            type="button"
            onClick={() => {
              setShowWatchlist((v) => !v);
              setSelectedProfile(null);
              void loadWatchlist();
            }}
            title={isFr ? 'Mes suivis & alertes prix' : 'Watchlist & price alerts'}
            className={`hidden md:inline-flex h-9 px-2.5 rounded-xl border text-xs font-bold items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              showWatchlist
                ? 'border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span className="tabular-nums">{watchlist.length}</span>
          </button>

          {/* 7. Bouton fermer */}
          <button
            type="button"
            onClick={onClose}
            aria-label={isFr ? 'Fermer GENIUS EXPLORER' : 'Close GENIUS EXPLORER'}
            className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Barre d'onglets par type de ressource + panneau de filtres vertical déroulant */}
        <div className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5">
              {(
                [
                  { id: '', fr: 'Tout', en: 'All' },
                  { id: 'product', fr: 'Produits', en: 'Products' },
                  { id: 'business', fr: 'Entreprises', en: 'Businesses' },
                  { id: 'service', fr: 'Services', en: 'Services' },
                  { id: 'professional', fr: 'Professionnels', en: 'Professionals' },
                  { id: 'ai_agent', fr: 'Agents IA', en: 'AI Agents' },
                  { id: 'website', fr: 'Sites web', en: 'Websites' },
                  { id: 'media', fr: 'Réseaux & Médias', en: 'Social & Media' },
                  { id: 'smart_link', fr: 'Liens intelligents', en: 'Smart Links' },
                ] as Array<{ id: ExplorerResourceType | ''; fr: string; en: string }>
              ).map((tab) => {
                const active = resourceType === tab.id;
                return (
                  <button
                    key={tab.id || 'all'}
                    type="button"
                    onClick={() => {
                      setResourceType(tab.id);
                      setShowWatchlist(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                      active
                        ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-400 dark:hover:border-teal-600'
                    }`}
                  >
                    {isFr ? tab.fr : tab.en}
                  </button>
                );
              })}
            </div>

            {/* Mobile List/Map switcher */}
            <div className="flex sm:hidden items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowWatchlist(false);
                  setViewMode('list');
                }}
                className={`p-1.5 rounded-lg border ${
                  viewMode === 'list' ? 'bg-teal-600 text-white border-teal-600' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
                aria-label={isFr ? 'Vue liste' : 'List view'}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowWatchlist(false);
                  setViewMode('map');
                }}
                className={`p-1.5 rounded-lg border ${
                  viewMode === 'map' ? 'bg-teal-600 text-white border-teal-600' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
                aria-label={isFr ? 'Vue carte' : 'Map view'}
              >
                <MapIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {searchData?.intent &&
            (searchData.intent.ambiguous || searchData.intent.detectedCity || searchData.intent.detectedType || searchData.intent.needsDelivery) && (
              <div
                className={`flex flex-wrap items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] border ${
                  searchData.intent.ambiguous
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                    : 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                }`}
              >
                <Sparkles
                  className={`w-3.5 h-3.5 shrink-0 ${
                    searchData.intent.ambiguous ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'
                  }`}
                />
                <span className="font-semibold">
                  {searchData.intent.ambiguous
                    ? isFr
                      ? 'Requête ambiguë — choisissez une intention :'
                      : 'Ambiguous query — pick an intent:'
                    : isFr
                      ? 'Intention détectée :'
                      : 'Detected intent:'}
                </span>

                {searchData.intent.interpretations.map((interp) => (
                  <button
                    key={interp.id}
                    type="button"
                    onClick={() => {
                      const next = interpretationId === interp.id ? undefined : interp.id;
                      setInterpretationId(next);
                      void runSearch(1, next || '');
                    }}
                    className={`px-2 py-0.5 rounded-md border font-semibold cursor-pointer transition-colors ${
                      interpretationId === interp.id
                        ? searchData.intent.ambiguous
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-400'
                    }`}
                  >
                    {isFr ? interp.labelFr : interp.labelEn}
                  </button>
                ))}

                {searchData.intent.detectedCity && (
                  <span className="font-medium">
                    · {isFr ? 'Zone' : 'Area'}: <strong>{searchData.intent.detectedCity}</strong>
                  </span>
                )}
                {searchData.intent.needsDelivery && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-semibold">
                    <Truck className="w-3 h-3" />
                    {isFr ? 'Livraison / intervention' : 'Delivery / service area'}
                  </span>
                )}
              </div>
            )}
        </div>

        {/* Corps principal avec panneau de filtres vertical déroulant */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          {filtersOpen && (
            <>
              <div
                className="fixed inset-0 z-30 bg-slate-950/35 lg:hidden"
                onClick={() => setFiltersOpen(false)}
                aria-hidden="true"
              />
              <aside className="fixed inset-y-0 left-0 z-40 w-[300px] max-w-[85vw] lg:static lg:z-auto lg:w-72 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col overflow-hidden shadow-2xl lg:shadow-none">
                <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    <Filter className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{isFr ? 'Filtres' : 'Filters'}</span>
                    {activeFilterCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold tabular-nums">
                        {activeFilterCount}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{isFr ? 'Réinitialiser' : 'Reset'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      aria-label={isFr ? 'Fermer les filtres' : 'Close filters'}
                      className="lg:hidden h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Tri' : 'Sort by'}
                      </label>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="relevance">{isFr ? 'Pertinence' : 'Relevance'}</option>
                        <option value="distance">{isFr ? 'Distance' : 'Distance'}</option>
                        <option value="rating">{isFr ? 'Meilleure note' : 'Best rating'}</option>
                        <option value="price_asc">{isFr ? 'Prix croissant' : 'Price ascending'}</option>
                        <option value="price_desc">{isFr ? 'Prix décroissant' : 'Price descending'}</option>
                        <option value="newest">{isFr ? 'Plus récents' : 'Newest'}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Plateforme d’origine' : 'Source platform'}
                      </label>
                      <select
                        value={sourcePlatform}
                        onChange={(e) => setSourcePlatform(e.target.value as ExplorerPlatform | '')}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Toutes (WhatsAds, GENIIS, SEO)' : 'All platforms'}</option>
                        {EXPLORER_PLATFORMS.map((p) => (
                          <option key={p} value={p}>
                            {p.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Type de ressource' : 'Resource type'}
                      </label>
                      <select
                        value={resourceType}
                        onChange={(e) => setResourceType(e.target.value as ExplorerResourceType | '')}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Tous les types' : 'All types'}</option>
                        <option value="product">{isFr ? 'Produits' : 'Products'}</option>
                        <option value="business">{isFr ? 'Entreprises' : 'Businesses'}</option>
                        <option value="service">{isFr ? 'Services' : 'Services'}</option>
                        <option value="professional">{isFr ? 'Professionnels' : 'Professionals'}</option>
                        <option value="ai_agent">{isFr ? 'Agents IA' : 'AI Agents'}</option>
                        <option value="website">{isFr ? 'Sites web' : 'Websites'}</option>
                        <option value="media">{isFr ? 'Réseaux & Médias' : 'Social & Media'}</option>
                        <option value="smart_link">{isFr ? 'Liens intelligents' : 'Smart Links'}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Catégorie' : 'Category'}
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Toutes catégories' : 'All categories'}</option>
                        {EXPLORER_CATEGORIES.map((c) => {
                          const cnt = categoryCounts.get(c);
                          return (
                            <option key={c} value={c}>
                              {c}
                              {cnt !== undefined ? ` (${cnt})` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {isFr ? 'Localisation' : 'Location'}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Pays' : 'Country'}
                      </label>
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Tous les pays' : 'All countries'}</option>
                        {COUNTRY_OPTIONS.map((c) => (
                          <option key={c.code} value={c.code}>
                            {isFr ? c.fr : c.en} ({c.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? adminLabels.level1Fr : adminLabels.level1En}
                      </label>
                      <input
                        value={adminLevel1}
                        onChange={(e) => setAdminLevel1(e.target.value)}
                        placeholder={isFr ? 'Ex : Littoral' : 'e.g. Littoral'}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? adminLabels.level2Fr : adminLabels.level2En}
                      </label>
                      <input
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder={isFr ? 'Ex : Cotonou' : 'e.g. Cotonou'}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? adminLabels.level3Fr : adminLabels.level3En}
                      </label>
                      <input
                        value={arrondissement}
                        onChange={(e) => setArrondissement(e.target.value)}
                        placeholder={isFr ? adminLabels.level3Fr : adminLabels.level3En}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? adminLabels.localityFr : adminLabels.localityEn}
                      </label>
                      <input
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        placeholder={isFr ? 'Ex : Haie Vive' : 'e.g. Downtown'}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Distance max (km)' : 'Max distance (km)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={maxDistanceKm}
                        onChange={(e) => setMaxDistanceKm(e.target.value)}
                        placeholder="Ex : 15"
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {isFr ? 'Prix & Qualité' : 'Price & Quality'}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          {isFr ? 'Prix min.' : 'Min price'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={priceMin}
                          onChange={(e) => setPriceMin(e.target.value)}
                          placeholder="0"
                          className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          {isFr ? 'Prix max.' : 'Max price'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={priceMax}
                          onChange={(e) => setPriceMax(e.target.value)}
                          placeholder="∞"
                          className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Disponibilité' : 'Availability'}
                      </label>
                      <select
                        value={availability}
                        onChange={(e) => setAvailability(e.target.value as ExplorerAvailability | '')}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Toutes' : 'Any'}</option>
                        {EXPLORER_AVAILABILITIES.map((av) => (
                          <option key={av} value={av}>
                            {AVAILABILITY_LABELS[av][isFr ? 'fr' : 'en']}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Note minimale' : 'Minimum rating'}
                      </label>
                      <select
                        value={minRating}
                        onChange={(e) => setMinRating(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Toutes' : 'Any'}</option>
                        <option value="4.5">4.5+</option>
                        <option value="4">4.0+</option>
                        <option value="3">3.0+</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Fraîcheur' : 'Freshness'}
                      </label>
                      <select
                        value={freshnessDays}
                        onChange={(e) => setFreshnessDays(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Toute période' : 'Any time'}</option>
                        <option value="7">{isFr ? '7 derniers jours' : 'Last 7 days'}</option>
                        <option value="30">{isFr ? '30 derniers jours' : 'Last 30 days'}</option>
                        <option value="90">{isFr ? '90 derniers jours' : 'Last 90 days'}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Propriétaire' : 'Owner type'}
                      </label>
                      <select
                        value={ownerType}
                        onChange={(e) => setOwnerType(e.target.value as typeof ownerType)}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Tous' : 'All'}</option>
                        <option value="business">{isFr ? 'Entreprise' : 'Business'}</option>
                        <option value="agency">{isFr ? 'Agence' : 'Agency'}</option>
                        <option value="individual">{isFr ? 'Indépendant' : 'Individual'}</option>
                        <option value="ai_org">{isFr ? 'Organisation IA' : 'AI Organization'}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Mode de contact' : 'Contact mode'}
                      </label>
                      <select
                        value={contactMode}
                        onChange={(e) => setContactMode(e.target.value as typeof contactMode)}
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs focus:border-teal-500 focus:outline-none"
                      >
                        <option value="">{isFr ? 'Tous' : 'Any'}</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="phone">{isFr ? 'Téléphone' : 'Phone'}</option>
                        <option value="email">Email</option>
                        <option value="website_form">{isFr ? 'Formulaire web' : 'Website form'}</option>
                      </select>
                    </div>

                    <div className="space-y-2 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={deliveryOnly}
                          onChange={(e) => setDeliveryOnly(e.target.checked)}
                          className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                        <span>{isFr ? 'Livraison / zone déclarée' : 'Delivery / service area'}</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={verifiedOnly}
                          onChange={(e) => setVerifiedOnly(e.target.checked)}
                          className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                        <span>{isFr ? 'Fiches vérifiées uniquement' : 'Verified profiles only'}</span>
                      </label>
                    </div>
                  </div>
                </div>
              </aside>
            </>
          )}
          {/* Zone centrale : Liste / Carte / Suivis */}
          <main className="flex-1 min-w-0 overflow-y-auto bg-slate-50 dark:bg-slate-950/60 p-3 sm:p-5 space-y-5">
            {searchError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
                {searchError}
              </div>
            )}

            {actionFeedback && !selectedProfile && (
              <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-3.5 py-2 text-xs text-teal-800 dark:text-teal-200 flex items-center justify-between gap-2">
                <span>{actionFeedback}</span>
                <button type="button" onClick={() => setActionFeedback('')} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {showWatchlist ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {isFr ? 'Mes suivis & alertes prix' : 'Watchlist & price alerts'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isFr
                        ? 'Ressources suivies sans mélanger les variantes.'
                        : 'Tracked resources and price alerts on comparable items.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadWatchlist()}
                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${watchlistLoading ? 'animate-spin' : ''}`} />
                      <span>{isFr ? 'Actualiser' : 'Refresh'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowWatchlist(false)}
                      className="h-9 px-3 rounded-lg bg-teal-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {isFr ? 'Retour aux résultats' : 'Back to results'}
                    </button>
                  </div>
                </div>

                {watchlist.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
                    {isFr
                      ? 'Aucun élément suivi pour le moment. Cliquez sur « Suivre » sur un résultat.'
                      : 'Your watchlist is empty. Click "Save" on any result.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {watchlist.map((w) => (
                      <div
                        key={w.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{w.targetTitle}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {w.priceWatchEnabled && w.lastObservedPrice !== null && w.lastObservedPrice !== undefined
                              ? `${isFr ? 'Alerte prix' : 'Price Watch'} · ${formatPrice(w.lastObservedPrice, w.currency || 'XOF', isFr)}`
                              : `${isFr ? 'Suivi' : 'Saved'} (${w.kind})`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {w.targetExplorerId && (
                            <button
                              type="button"
                              onClick={() => void openProfile(w.targetExplorerId!)}
                              className="h-8 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                            >
                              {isFr ? 'Ouvrir' : 'Open'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await api.removeExplorerWatchlist(w.id);
                                setWatchlist((prev) => prev.filter((x) => x.id !== w.id));
                              } catch (err) {
                                setActionFeedback(
                                  err instanceof Error
                                    ? err.message
                                    : isFr
                                    ? 'Impossible de retirer cet élément.'
                                    : 'Unable to remove watchlist item.'
                                );
                              }
                            }}
                            className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                            aria-label={isFr ? 'Retirer' : 'Remove'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : viewMode === 'map' ? (
              <div className="flex flex-col h-full min-h-[420px] gap-4">
                <ExplorerMap
                  items={allMapItems}
                  selectedId={selectedProfile?.resource.explorerId || null}
                  onSelect={(id) => {
                    const match = allMapItems.find((it) => it.resource.explorerId === id);
                    void openProfile(id, match);
                  }}
                  lang={lang}
                />

                {unmappedCount > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <Lock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>
                        {isFr
                          ? `${unmappedCount} fiche(s) sans coordonnée GPS publique (services en ligne, agents IA ou adresses privées)`
                          : `${unmappedCount} profile(s) without public GPS pin (online services, AI agents or private addresses)`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                      {allMapItems
                        .filter((it) => {
                          const loc = it.resource.publishableLocation;
                          return !loc || loc.precision === 'hidden' || typeof loc.lat !== 'number' || typeof loc.lng !== 'number';
                        })
                        .map(renderResultCard)}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                {/* Barre résumé */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="tabular-nums font-semibold">
                    {loading
                      ? isFr
                        ? 'Recherche en cours…'
                        : 'Searching…'
                      : isFr
                        ? `${searchData?.totalCount ?? 0} résultat(s) en ${searchData?.queryTimeMs ?? 0} ms`
                        : `${searchData?.totalCount ?? 0} result(s) in ${searchData?.queryTimeMs ?? 0} ms`}
                  </span>
                  {searchData?.facets?.platforms && searchData.facets.platforms.length > 0 && (
                    <span className="hidden sm:inline font-mono text-[10px]">
                      {searchData.facets.platforms.map((f) => `${f.value.toUpperCase()} (${f.count})`).join(' · ')}
                    </span>
                  )}
                </div>

                {/* Section Sponsorisé (strictement amber) */}
                {searchData?.sponsoredResults && searchData.sponsoredResults.length > 0 && (
                  <section className="rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/40 dark:bg-amber-950/15 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>{isFr ? 'Sponsorisé' : 'Sponsored'}</span>
                      </span>
                      <span className="text-[10px] font-medium text-amber-700/80 dark:text-amber-300/80">
                        {isFr ? 'Annonces contextuelles WhatsAds' : 'Contextual WhatsAds placements'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                      {searchData.sponsoredResults.map(renderResultCard)}
                    </div>
                  </section>
                )}

                {/* Résultats organiques ou 0 résultat */}
                {searchData && searchData.results.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4">
                    <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
                      <Bell className="w-5 h-5" />
                    </div>
                    <div className="max-w-lg mx-auto space-y-1.5">
                      <h3 className="font-black text-base text-slate-900 dark:text-white">
                        {isFr ? 'Aucun résultat exact — demande enregistrée' : 'No exact match yet — demand recorded'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {isFr
                          ? `Votre besoin a été enregistré de manière confidentielle.${
                              searchData.zeroResultDemandRecorded?.matchedProvidersCount
                                ? ` ${searchData.zeroResultDemandRecorded.matchedProvidersCount} entreprise(s) qualifiée(s) peuvent être notifiées.`
                                : ''
                            }`
                          : `Your unmet demand has been logged safely without sharing personal data.${
                              searchData.zeroResultDemandRecorded?.matchedProvidersCount
                                ? ` ${searchData.zeroResultDemandRecorded.matchedProvidersCount} qualified provider(s) can be notified.`
                                : ''
                            }`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {searchData.zeroResultDemandRecorded &&
                        (demandAlertDone[searchData.zeroResultDemandRecorded.demandId] ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-400">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{isFr ? 'Alerte activée' : 'Alert enabled'}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const id = searchData.zeroResultDemandRecorded!.demandId;
                              try {
                                await api.enableExplorerDemandAlert(id);
                                setDemandAlertDone((prev) => ({ ...prev, [id]: true }));
                              } catch {
                                setActionFeedback(
                                  isFr
                                    ? 'Connectez-vous pour activer cette alerte.'
                                    : 'Sign in to enable this alert.'
                                );
                              }
                            }}
                            className="h-10 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                          >
                            <Bell className="w-4 h-4" />
                            <span>{isFr ? 'M’alerter dès qu’une offre arrive' : 'Alert me when a match appears'}</span>
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer"
                      >
                        {isFr ? 'Réinitialiser les filtres' : 'Reset filters'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                    {(searchData?.results || []).map(renderResultCard)}
                  </div>
                )}

                {/* Pagination */}
                {searchData && searchData.totalCount > searchData.pageSize && (
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      disabled={page <= 1 || loading}
                      onClick={() => {
                        const prev = page - 1;
                        setPage(prev);
                        void runSearch(prev);
                      }}
                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {isFr ? 'Précédent' : 'Previous'}
                    </button>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {isFr ? 'Page' : 'Page'} {page} / {Math.ceil(searchData.totalCount / searchData.pageSize)}
                    </span>
                    <button
                      type="button"
                      disabled={page >= Math.ceil(searchData.totalCount / searchData.pageSize) || loading}
                      onClick={() => {
                        const next = page + 1;
                        setPage(next);
                        void runSearch(next);
                      }}
                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {isFr ? 'Suivant' : 'Next'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </main>

          {/* Panneau détail latéral droit */}
          {(selectedProfile || profileLoading) && (
            <aside className="fixed inset-0 sm:static z-40 sm:z-auto w-full sm:w-[430px] lg:w-[470px] shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col overflow-hidden shadow-2xl sm:shadow-none">
              <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isFr ? 'Fiche universelle' : 'Universal profile'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  aria-label={isFr ? 'Fermer la fiche' : 'Close profile'}
                  className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {profileLoading || !selectedProfile ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {isFr ? 'Chargement de la fiche…' : 'Loading profile…'}
                </div>
              ) : (
                (() => {
                  const r = selectedProfile.resource;
                  const criteriaList = REVIEW_CRITERIA[r.resourceType] || REVIEW_CRITERIA.business;
                  const avail = AVAILABILITY_LABELS[r.availability] || AVAILABILITY_LABELS.available;
                  const priceLabel = formatPrice(r.price, r.currency, isFr);
                  const isWatched = watchlist.some((w) => w.targetExplorerId === r.explorerId);
                  const waHref = sanitizeWhatsappHref(r.publicWhatsapp, r.title, isFr);
                  const telHref = sanitizePhoneHref(r.publicContactPhone);
                  const webHref = safeExternalHref(r.canonicalUrl);
                  const mailHref = safeMailtoHref(r.publicContactEmail);
                  const logoSrc = safeImageSrc(r.logoUrl) || safeImageSrc(r.images?.[0]);

                  return (
                    <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
                      {actionFeedback && (
                        <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-3 py-2 text-teal-800 dark:text-teal-200">
                          {actionFeedback}
                        </div>
                      )}

                      {/* En-tête fiche */}
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0 overflow-hidden">
                          {logoSrc ? (
                            <img src={logoSrc} alt={r.title} className="w-full h-full object-cover" />
                          ) : (
                            <Globe className="w-6 h-6 text-teal-600 dark:text-teal-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                            {selectedProfile.sponsored && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 uppercase">
                                {isFr ? 'Sponsorisé' : 'Sponsored'}
                              </span>
                            )}
                            <span className="text-slate-600 dark:text-slate-300">
                              {TYPE_LABELS[r.resourceType]?.[isFr ? 'fr' : 'en'] || r.resourceType}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono uppercase text-slate-500">{r.sourcePlatform}</span>
                            {r.verificationStatus === 'verified' && (
                              <span className="inline-flex items-center gap-0.5 text-teal-700 dark:text-teal-300">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {isFr ? 'Vérifiée' : 'Verified'}
                              </span>
                            )}
                          </div>
                          <h2 className="text-base font-black text-slate-900 dark:text-white leading-snug">{r.title}</h2>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className={`font-semibold ${avail.tone}`}>{avail[isFr ? 'fr' : 'en']}</span>
                            {priceLabel && (
                              <span className="font-mono font-bold text-slate-900 dark:text-white">{priceLabel}</span>
                            )}
                            {r.reviewsCount > 0 && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Star className="w-3.5 h-3.5 text-teal-600 fill-teal-600" />
                                <strong>{r.ratingAvg.toFixed(1)}</strong>
                                <span className="text-slate-400">({r.reviewsCount})</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {r.fullDescription || r.shortDescription}
                      </p>

                      {(() => {
                        if (r.productDetails?.stockDisplayMode === 'hidden') return null;
                        const stockDisplay =
                          r.publicStockDisplay ?? formatPublicStockDisplay(r.productDetails, isFr ? 'fr' : 'en');
                        if (!stockDisplay) return null;
                        const toneCls =
                          stockDisplay.tone === 'emerald'
                            ? 'border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300'
                            : stockDisplay.tone === 'amber'
                            ? 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                            : stockDisplay.tone === 'rose'
                            ? 'border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300';
                        return (
                          <div className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${toneCls}`}>
                            <div className="flex items-center gap-1.5 font-bold">
                              <Package className="w-3.5 h-3.5 shrink-0" />
                              <span>{stockDisplay.label}</span>
                            </div>
                            <span className="text-[10.5px] opacity-85">
                              {stockDisplay.manualNote}
                              {stockDisplay.lastUpdated
                                ? ` · ${new Date(stockDisplay.lastUpdated).toLocaleDateString(isFr ? 'fr-FR' : 'en-US')}`
                                : ''}
                            </span>
                          </div>
                        );
                      })()}

                      {/* Actions rapides */}
                      <div className="flex flex-wrap gap-2">
                        {selectedProfile.canManage && onOpenMyProfiles && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenMyProfiles(r.explorerId);
                            }}
                            className="h-9 px-3 rounded-lg border border-teal-300 dark:border-teal-700 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Settings className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>{isFr ? 'Gérer ma fiche' : 'Manage profile'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleToggleWatch(r, Boolean(r.price))}
                          className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                            isWatched
                              ? 'border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>{isWatched ? (isFr ? 'Suivi' : 'Saved') : isFr ? 'Suivre / Alerte' : 'Save / Alert'}</span>
                        </button>

                        {!r.claimedByOwner && (
                          <button
                            type="button"
                            onClick={() => setClaimOpen((v) => !v)}
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>{isFr ? 'Revendiquer' : 'Claim'}</span>
                          </button>
                        )}

                        {onOpenWhatsAds && selectedProfile.canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenWhatsAds({
                                sourceType: r.resourceType === 'product' ? 'woo_product' : 'site',
                                title: r.title,
                                excerpt: r.shortDescription,
                                sourceUrl: r.canonicalUrl,
                                productPrice: r.price ? String(r.price) : undefined,
                                currency: r.currency || undefined,
                              });
                            }}
                            className="h-9 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Megaphone className="w-3.5 h-3.5" />
                            <span>{isFr ? 'Promouvoir sur WhatsAds' : 'Promote on WhatsAds'}</span>
                          </button>
                        )}
                      </div>

                      {/* Formulaire revendication */}
                      {claimOpen && (
                        <form
                          onSubmit={handleSubmitClaim}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 space-y-2.5"
                        >
                          <p className="font-bold text-slate-800 dark:text-slate-100">
                            {isFr ? 'Revendiquer cette fiche' : 'Claim this profile'}
                          </p>
                          <select
                            value={claimMethod}
                            onChange={(e) => setClaimMethod(e.target.value as typeof claimMethod)}
                            className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5"
                          >
                            <option value="domain_dns_meta">{isFr ? 'Vérification DNS / meta' : 'DNS / meta verification'}</option>
                            <option value="tracking_key_verified">{isFr ? 'Clé de suivi vérifiée' : 'Verified tracking key'}</option>
                            <option value="business_email_otp">{isFr ? 'Email professionnel OTP' : 'Business email OTP'}</option>
                            <option value="admin_review">{isFr ? 'Examen administrateur' : 'Admin review'}</option>
                          </select>
                          <textarea
                            rows={2}
                            value={claimEvidence}
                            onChange={(e) => setClaimEvidence(e.target.value)}
                            placeholder={isFr ? 'Justificatif ou preuve de propriété…' : 'Ownership evidence note…'}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setClaimOpen(false)}
                              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                            >
                              {isFr ? 'Annuler' : 'Cancel'}
                            </button>
                            <button
                              type="submit"
                              disabled={claimBusy}
                              className="h-8 px-3 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
                            >
                              {claimBusy ? '…' : isFr ? 'Soumettre' : 'Submit'}
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Localisation & Zones d'intervention (sky) */}
                      <section className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                          <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>{isFr ? 'Localisation publique' : 'Public location'}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">
                          {r.publishableLocation?.displayLabel ||
                            r.publishableLocation?.city ||
                            r.publishableLocation?.countryCode ||
                            (isFr ? 'Activité en ligne / adresse protégée' : 'Online / protected address')}
                          {r.publishableLocation?.precision === 'neighborhood' && (
                            <span className="ml-1.5 text-slate-400">
                              ({isFr ? 'position approximative' : 'approximate position'})
                            </span>
                          )}
                        </p>

                        {r.deliveryZones.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="text-[11px] font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5" />
                              <span>{isFr ? 'Zones d’intervention & livraison' : 'Delivery & service zones'}</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {r.deliveryZones.map((z) => (
                                <span
                                  key={z.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-[10.5px] font-semibold"
                                >
                                  {z.city || z.adminLevel1 || z.countryCode}
                                  {z.districts?.length ? ` (${z.districts.slice(0, 2).join(', ')})` : ''}
                                  {z.estimatedDelay ? ` · ${z.estimatedDelay}` : ''}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </section>

                      {/* Contact avec consentement */}
                      <section className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            {isFr ? 'Contacter' : 'Contact'}
                          </span>
                          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-500 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={contactConsentGranted}
                              onChange={(e) => setContactConsentGranted(e.target.checked)}
                              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                            />
                            <span>{isFr ? 'Consentement contact' : 'Consent to contact'}</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                trackSponsored('contact_click', r, 'whatsapp');
                                void api.recordExplorerMetric(r.explorerId, 'contact_click', 'whatsapp').catch(() => {});
                              }}
                              className="h-9 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold inline-flex items-center justify-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                          {telHref && (
                            <a
                              href={telHref}
                              onClick={() => {
                                trackSponsored('contact_click', r, 'phone');
                                void api.recordExplorerMetric(r.explorerId, 'contact_click', 'phone').catch(() => {});
                              }}
                              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold inline-flex items-center justify-center gap-1.5"
                            >
                              <Phone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              <span>{isFr ? 'Appeler' : 'Call'}</span>
                            </a>
                          )}
                          {mailHref && (
                            <a
                              href={mailHref}
                              onClick={() => {
                                trackSponsored('contact_click', r, 'email');
                                void api.recordExplorerMetric(r.explorerId, 'contact_click', 'email').catch(() => {});
                              }}
                              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold inline-flex items-center justify-center gap-1.5"
                            >
                              <Mail className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              <span>Email</span>
                            </a>
                          )}
                          {webHref && (
                            <a
                              href={webHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                trackSponsored('contact_click', r, 'website');
                                void api.recordExplorerMetric(r.explorerId, 'contact_click', 'website').catch(() => {});
                              }}
                              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold inline-flex items-center justify-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              <span>{isFr ? 'Site web' : 'Website'}</span>
                            </a>
                          )}
                        </div>
                        {!waHref && !telHref && !r.publicContactEmail && !webHref && (
                          <p className="text-[11px] text-slate-400">
                            {isFr ? 'Aucun canal de contact public déclaré.' : 'No public contact channel listed.'}
                          </p>
                        )}
                      </section>

                      {/* Provenance & sources liées */}
                      {(Object.keys(r.fieldProvenance || {}).length > 0 || selectedProfile.confidentLinks.length > 0) && (
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                          <p className="font-bold text-slate-800 dark:text-slate-100">
                            {isFr ? 'Provenance & traçabilité' : 'Data provenance'}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from(new Set(Object.values(r.fieldProvenance || {}))).map((prov) => (
                              <span
                                key={prov}
                                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                              >
                                {PROVENANCE_LABELS[prov]?.[isFr ? 'fr' : 'en'] || prov}
                              </span>
                            ))}
                          </div>
                          {selectedProfile.confidentLinks.length > 0 && (
                            <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              {isFr ? 'Sources vérifiées :' : 'Verified linked sources:'}{' '}
                              {selectedProfile.confidentLinks.map((l) => l.platform.toUpperCase()).join(', ')}
                            </div>
                          )}
                        </section>
                      )}

                      {/* Avis & réputation */}
                      <section className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            {isFr ? `Avis (${selectedProfile.reviews.length})` : `Reviews (${selectedProfile.reviews.length})`}
                          </span>
                          {!selectedProfile.canManage && (
                            <button
                              type="button"
                              onClick={() => setReviewOpen((v) => !v)}
                              className="text-[11px] font-bold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                            >
                              {isFr ? 'Laisser un avis' : 'Write a review'}
                            </button>
                          )}
                        </div>

                        {reviewOpen && (
                          <form
                            onSubmit={handleSubmitReview}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 space-y-2.5"
                          >
                            <select
                              value={reviewRating}
                              onChange={(e) => setReviewRating(Number(e.target.value))}
                              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5"
                            >
                              <option value={5}>5 / 5 — {isFr ? 'Excellent' : 'Excellent'}</option>
                              <option value={4}>4 / 5 — {isFr ? 'Très bien' : 'Very good'}</option>
                              <option value={3}>3 / 5 — {isFr ? 'Correct' : 'Good'}</option>
                              <option value={2}>2 / 5 — {isFr ? 'Insuffisant' : 'Fair'}</option>
                              <option value={1}>1 / 5 — {isFr ? 'À éviter' : 'Poor'}</option>
                            </select>

                            <div className="grid grid-cols-2 gap-2">
                              {criteriaList.map((crit) => (
                                <div key={crit.key}>
                                  <label className="block text-[10px] text-slate-500 mb-0.5">
                                    {isFr ? crit.fr : crit.en}
                                  </label>
                                  <select
                                    value={reviewCriteria[crit.key] ?? 5}
                                    onChange={(e) =>
                                      setReviewCriteria((prev) => ({
                                        ...prev,
                                        [crit.key]: Number(e.target.value),
                                      }))
                                    }
                                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px]"
                                  >
                                    {[5, 4, 3, 2, 1].map((n) => (
                                      <option key={n} value={n}>
                                        {n}/5
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              ))}
                            </div>

                            <textarea
                              required
                              minLength={4}
                              rows={3}
                              value={reviewComment}
                              onChange={(e) => setReviewComment(e.target.value)}
                              placeholder={
                                isFr
                                  ? 'Partagez un retour concret sur votre expérience…'
                                  : 'Share specific feedback about your experience…'
                              }
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setReviewOpen(false)}
                                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                              >
                                {isFr ? 'Annuler' : 'Cancel'}
                              </button>
                              <button
                                type="submit"
                                disabled={reviewBusy}
                                className="h-8 px-3 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
                              >
                                {reviewBusy ? '…' : isFr ? 'Publier' : 'Publish'}
                              </button>
                            </div>
                          </form>
                        )}

                        {selectedProfile.reviews.length === 0 ? (
                          <p className="text-slate-400">{isFr ? 'Aucun avis pour le moment.' : 'No reviews yet.'}</p>
                        ) : (
                          <div className="space-y-2.5">
                            {selectedProfile.reviews.map((rev) => (
                              <div key={rev.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <strong className="text-slate-800 dark:text-slate-100">{rev.authorDisplayName}</strong>
                                    <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                                      <Star className="w-3 h-3 text-teal-600 fill-teal-600" />
                                      {rev.rating.toFixed(1)}
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {rev.verificationTier === 'verified_experience'
                                        ? isFr
                                          ? 'Expérience vérifiée'
                                          : 'Verified experience'
                                        : rev.verificationTier === 'interaction'
                                          ? isFr
                                            ? 'Interaction'
                                            : 'Interaction'
                                          : isFr
                                            ? 'Avis classique'
                                            : 'Classic review'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {selectedProfile.canManage && !rev.ownerReply && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setReplyTargetId(rev.id);
                                          setReplyText('');
                                        }}
                                        className="text-[10px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                                      >
                                        {isFr ? 'Répondre' : 'Reply'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await api.reportExplorerReview(
                                            rev.id,
                                            isFr ? 'Signalement depuis fiche Explorer' : 'Reported from Explorer profile'
                                          );
                                          setActionFeedback(
                                            isFr
                                              ? 'Avis signalé à la modération.'
                                              : 'Review reported to moderation.'
                                          );
                                        } catch {
                                          setActionFeedback(
                                            isFr ? 'Connectez-vous pour signaler un avis.' : 'Sign in to report a review.'
                                          );
                                        }
                                      }}
                                      className="text-[10px] text-slate-400 hover:text-rose-500 inline-flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Flag className="w-3 h-3" />
                                      <span>{isFr ? 'Signaler' : 'Report'}</span>
                                    </button>
                                  </div>
                                </div>
                                <p className="text-slate-600 dark:text-slate-300">{rev.comment}</p>
                                {rev.ownerReply && (
                                  <div className="rounded bg-slate-50 dark:bg-slate-900 p-2 text-[11px] text-slate-600 dark:text-slate-300">
                                    <strong>{isFr ? 'Réponse :' : 'Reply:'}</strong> {rev.ownerReply.text}
                                  </div>
                                )}
                                {replyTargetId === rev.id && (
                                  <div className="flex gap-1.5 pt-1">
                                    <input
                                      value={replyText}
                                      onChange={(e) => setReplyText(e.target.value)}
                                      placeholder={isFr ? 'Votre réponse…' : 'Your reply…'}
                                      className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2"
                                    />
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (replyText.trim().length < 3) return;
                                        try {
                                          const res = await api.replyExplorerReview(rev.id, replyText.trim());
                                          setSelectedProfile((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  reviews: prev.reviews.map((x) => (x.id === rev.id ? res.review : x)),
                                                }
                                              : prev
                                          );
                                          setReplyTargetId(null);
                                          setReplyText('');
                                        } catch (err) {
                                          setActionFeedback(
                                            err instanceof Error
                                              ? err.message
                                              : isFr
                                              ? 'Erreur lors de l’envoi de la réponse.'
                                              : 'Failed to send reply.'
                                          );
                                        }
                                      }}
                                      className="h-8 px-2.5 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
                                    >
                                      {isFr ? 'OK' : 'Send'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  );
                })()
              )}
            </aside>
          )}
        </div>

        {/* Barre de pied de modal */}
        <div className="shrink-0 px-3 sm:px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0">
            <span>{isFr ? 'Raccourci :' : 'Shortcut:'}</span>
            <kbd className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 font-mono text-[10px] font-semibold text-slate-700 dark:text-slate-300">
              Ctrl+K
            </kbd>
            <span className="truncate">
              ·{' '}
              {isFr
                ? 'Données privées et adresses personnelles protégées'
                : 'Private data and residential addresses protected'}
            </span>
          </div>
          {onOpenMyProfiles && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMyProfiles();
              }}
              className="inline-flex items-center gap-1 font-bold text-teal-700 dark:text-teal-400 hover:underline shrink-0 cursor-pointer"
            >
              <span>{isFr ? 'Mes fiches Explorer' : 'My Explorer profiles'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
