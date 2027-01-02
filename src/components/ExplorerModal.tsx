import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-50m.json';
import {
  ArrowLeft,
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
  MessageSquare,
  Minus,
  Package,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import type { Lang, WhatsAdsContextPrefill } from '../../shared/types';
import {
  COUNTRY_ADMIN_LABELS,
  EXPLORER_AVAILABILITIES,
  EXPLORER_CATEGORIES,
  EXPLORER_PLATFORMS,
  EXPLORER_RESOURCE_TYPES,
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

interface ExplorerModalProps {
  open: boolean;
  lang: Lang;
  onClose: () => void;
  initialQuery?: string;
  initialExplorerId?: string;
  onOpenMyProfiles?: () => void;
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
  available: { fr: 'Disponible', en: 'Available', tone: 'text-emerald-700 dark:text-emerald-400' },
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
  automated_estimate: { fr: 'Estimation automatique', en: 'Automated estimate' },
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

type MapFocusPreset = 'world' | 'west_africa' | 'benin' | 'europe';

const MAP_PRESETS: Record<MapFocusPreset, { labelFr: string; labelEn: string; center: [number, number]; scale: number }> = {
  benin: { labelFr: 'Bénin & Voisins', labelEn: 'Benin & Neighbors', center: [2.4, 7.6], scale: 2800 },
  west_africa: { labelFr: 'Afrique de l’Ouest', labelEn: 'West Africa', center: [-1.5, 11.5], scale: 680 },
  europe: { labelFr: 'Europe', labelEn: 'Europe', center: [6.0, 47.0], scale: 520 },
  world: { labelFr: 'Monde', labelEn: 'World', center: [10, 15], scale: 175 },
};

function formatPrice(price: number | null | undefined, currency: string): string | null {
  if (price === null || price === undefined || Number.isNaN(price)) return null;
  if (price === 0) return 'Gratuit';
  return `${new Intl.NumberFormat('fr-FR').format(price)} ${currency || 'XOF'}`;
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
  const [query, setQuery] = useState(initialQuery);
  const [interpretationId, setInterpretationId] = useState<string | undefined>(undefined);
  const [countryCode, setCountryCode] = useState<string>('');
  const [adminLevel1, setAdminLevel1] = useState<string>('');
  const [city, setCity] = useState<string>('');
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
  const [sourcePlatform, setSourcePlatform] = useState<ExplorerPlatform | ''>('');
  const [ownerType, setOwnerType] = useState<'business' | 'individual' | 'agency' | 'ai_org' | ''>('');
  const [contactMode, setContactMode] = useState<'whatsapp' | 'email' | 'phone' | 'website_form' | ''>('');
  const [sortBy, setSortBy] = useState<'relevance' | 'distance' | 'rating' | 'price_asc' | 'price_desc' | 'newest'>('relevance');
  const [page, setPage] = useState<number>(1);

  const [viewMode, setViewMode] = useState<'list' | 'map' | 'watchlist'>('list');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string>('');
  const [searchData, setSearchData] = useState<ExplorerSearchResponse | null>(null);

  const [selectedProfile, setSelectedProfile] = useState<{
    resource: ExplorerResource;
    reviews: ExplorerReview[];
    confidentLinks: ExplorerResource['linkedSources'];
    canManage: boolean;
  } | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);

  const [watchlist, setWatchlist] = useState<ExplorerWatchlistItem[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState<boolean>(false);
  const [demandAlertDone, setDemandAlertDone] = useState<Record<string, boolean>>({});
  const [contactConsentGranted, setContactConsentGranted] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string>('');

  // Interactive Claim & Review states inside Profile view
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

  // GENIUS MAP state
  const [mapPreset, setMapPreset] = useState<MapFocusPreset>('benin');
  const [mapZoomMultiplier, setMapZoomMultiplier] = useState<number>(1);
  const [hoveredClusterKey, setHoveredClusterKey] = useState<string | null>(null);

  const recordedImpressionsRef = useRef<Set<string>>(new Set());

  const worldFeatures = useMemo(() => {
    try {
      const topology = worldAtlas as unknown as Topology<{ countries: GeometryCollection<{ name?: string }> }>;
      return feature(topology, topology.objects.countries) as FeatureCollection<Geometry, { name?: string }>;
    } catch {
      return null;
    }
  }, []);

  const runSearch = useCallback(
    async (overridePage?: number, overrideInterp?: string) => {
      setLoading(true);
      setSearchError('');
      try {
        const res = await api.explorerSearch({
          query: query.trim(),
          interpretationId: overrideInterp !== undefined ? overrideInterp : interpretationId,
          countryCode: countryCode || undefined,
          adminLevel1: adminLevel1 || undefined,
          city: city || undefined,
          district: district || undefined,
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
          sourcePlatform: sourcePlatform || undefined,
          ownerType: ownerType || undefined,
          contactMode: contactMode || undefined,
          sortBy,
          page: overridePage ?? page,
          pageSize: 16,
        });
        setSearchData(res);
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : lang === 'fr' ? 'Erreur de recherche' : 'Search error');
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
      sourcePlatform,
      ownerType,
      contactMode,
      sortBy,
      page,
      lang,
    ]
  );

  const loadWatchlist = useCallback(async () => {
    setWatchlistLoading(true);
    try {
      const res = await api.listExplorerWatchlist();
      setWatchlist(res.items || []);
    } catch {
      // ignore if unauthorized
    } finally {
      setWatchlistLoading(false);
    }
  }, []);

  const openProfile = useCallback(async (explorerId: string, sponsoredInfo?: ExplorerRankedResult) => {
    setProfileLoading(true);
    setContactConsentGranted(false);
    setClaimOpen(false);
    setReviewOpen(false);
    setActionFeedback('');
    try {
      if (sponsoredInfo?.sponsored && sponsoredInfo.resource.sponsoredCampaign) {
        void api
          .trackExplorerSponsoredEvent({
            eventId: `spk_${sponsoredInfo.resource.explorerId}_${Date.now()}`,
            campaignId: sponsoredInfo.resource.sponsoredCampaign.campaignId,
            explorerId: sponsoredInfo.resource.explorerId,
            namespacedId: sponsoredInfo.resource.namespacedId,
            eventType: 'profile_open',
            placement: sponsoredInfo.resource.sponsoredCampaign.placement,
          })
          .catch(() => {});
      }
      const data = await api.getExplorerProfile(explorerId);
      setSelectedProfile({
        resource: data.resource,
        reviews: data.reviews || [],
        confidentLinks: data.confidentLinks || [],
        canManage: Boolean(data.canManage),
      });
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Impossible de charger la fiche');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setSelectedProfile(null);
    void runSearch(1);
    void loadWatchlist();
    if (initialExplorerId) {
      void openProfile(initialExplorerId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialExplorerId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedProfile) {
          setSelectedProfile(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, selectedProfile, onClose]);

  // Track contextual sponsored impressions once per search render
  useEffect(() => {
    if (!searchData?.sponsoredResults?.length) return;
    for (const sp of searchData.sponsoredResults) {
      if (!sp.resource.sponsoredCampaign) continue;
      const key = `${sp.resource.sponsoredCampaign.campaignId}:${sp.resource.explorerId}:${searchData.intent.rawQuery}`;
      if (recordedImpressionsRef.current.has(key)) continue;
      recordedImpressionsRef.current.add(key);
      void api
        .trackExplorerSponsoredEvent({
          eventId: `spi_${sp.resource.explorerId}_${Date.now()}`,
          campaignId: sp.resource.sponsoredCampaign.campaignId,
          explorerId: sp.resource.explorerId,
          namespacedId: sp.resource.namespacedId,
          eventType: 'impression',
          placement: sp.resource.sponsoredCampaign.placement,
        })
        .catch(() => {});
    }
  }, [searchData]);

  const handleResetFilters = () => {
    setInterpretationId(undefined);
    setCountryCode('');
    setAdminLevel1('');
    setCity('');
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
    setSourcePlatform('');
    setOwnerType('');
    setContactMode('');
    setSortBy('relevance');
    setPage(1);
    setTimeout(() => {
      void runSearch(1, '');
    }, 10);
  };

  const handleToggleWatch = async (res: ExplorerResource, withPriceWatch = false) => {
    const existing = watchlist.find((w) => w.targetExplorerId === res.explorerId);
    try {
      if (existing) {
        await api.removeExplorerWatchlist(existing.id);
        setWatchlist((prev) => prev.filter((w) => w.id !== existing.id));
        setActionFeedback(lang === 'fr' ? 'Retiré de vos suivis.' : 'Removed from watchlist.');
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
            ? lang === 'fr'
              ? 'Alerte baisse de prix activée.'
              : 'Price watch alert enabled.'
            : lang === 'fr'
              ? 'Fiche ajoutée à vos suivis.'
              : 'Added to watchlist.'
        );
      }
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Erreur watchlist');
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
        evidenceNote: claimEvidence.trim() || 'Propriétaire vérifié depuis GENIUS SEO',
      });
      setSelectedProfile((prev) => (prev ? { ...prev, resource: resp.resource } : prev));
      setClaimOpen(false);
      setActionFeedback(
        resp.claim.status === 'approved'
          ? lang === 'fr'
            ? 'Revendication approuvée automatiquement via vérification de propriété.'
            : 'Claim auto-approved via verified domain ownership.'
          : resp.note ||
              (lang === 'fr'
                ? 'Demande de revendication transmise à l’administrateur Explorer.'
                : 'Claim submitted for administrator review.')
      );
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Revendication refusée');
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
      setActionFeedback(lang === 'fr' ? 'Votre avis a été enregistré.' : 'Your review has been saved.');
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Erreur lors de l’envoi de l’avis');
    } finally {
      setReviewBusy(false);
    }
  };

  // GENIUS MAP projection & pin clustering
  const mapProjectionData = useMemo(() => {
    const preset = MAP_PRESETS[mapPreset];
    const width = 880;
    const height = 460;
    const projection = geoNaturalEarth1()
      .center(preset.center)
      .scale(preset.scale * mapZoomMultiplier)
      .translate([width / 2, height / 2]);
    const pathGen = geoPath().projection(projection);

    const allResults = searchData?.results || [];
    const pinClusters = new Map<
      string,
      {
        key: string;
        x: number;
        y: number;
        lat: number;
        lng: number;
        items: ExplorerRankedResult[];
        hasDelivery: boolean;
      }
    >();
    const unmappedResources: ExplorerRankedResult[] = [];

    for (const item of allResults) {
      const loc = item.resource.publishableLocation;
      if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number' && loc.precision !== 'hidden') {
        const coords = projection([loc.lng, loc.lat]);
        if (coords && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
          const clusterKey = `${Math.round(coords[0] / 18)}_${Math.round(coords[1] / 18)}`;
          const prev = pinClusters.get(clusterKey);
          if (prev) {
            prev.items.push(item);
            if (item.resource.deliveryZones.length > 0) prev.hasDelivery = true;
          } else {
            pinClusters.set(clusterKey, {
              key: clusterKey,
              x: coords[0],
              y: coords[1],
              lat: loc.lat,
              lng: loc.lng,
              items: [item],
              hasDelivery: item.resource.deliveryZones.length > 0,
            });
          }
          continue;
        }
      }
      unmappedResources.push(item);
    }

    return {
      width,
      height,
      pathGen,
      clusters: Array.from(pinClusters.values()),
      unmappedResources,
    };
  }, [mapPreset, mapZoomMultiplier, searchData]);

  if (!open) return null;

  const adminLabels = COUNTRY_ADMIN_LABELS[countryCode || 'BJ'] || COUNTRY_ADMIN_LABELS.BJ;
  const activeFilterCount = [
    countryCode,
    adminLevel1,
    city,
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
    sourcePlatform,
    ownerType,
    contactMode,
  ].filter(Boolean).length;

  const renderResultCard = (item: ExplorerRankedResult) => {
    const r = item.resource;
    const isWatched = watchlist.some((w) => w.targetExplorerId === r.explorerId);
    const priceLabel = formatPrice(r.price, r.currency);
    const avail = AVAILABILITY_LABELS[r.availability] || AVAILABILITY_LABELS.available;
    const hasDelivery = r.deliveryZones && r.deliveryZones.length > 0;
    const typeLabel = TYPE_LABELS[r.resourceType]?.[lang === 'fr' ? 'fr' : 'en'] || r.resourceType;

    return (
      <article
        key={`${item.sponsored ? 'sp_' : 'org_'}${r.explorerId}`}
        className={`rounded-xl border p-4 transition-colors flex flex-col justify-between gap-3 ${
          item.sponsored
            ? 'border-amber-300/80 dark:border-amber-700/60 bg-amber-50/40 dark:bg-amber-950/15'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] hover:border-teal-400/70 dark:hover:border-teal-600/60'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0 overflow-hidden">
                {r.images?.[0] || r.logoUrl ? (
                  <img
                    src={r.images?.[0] || r.logoUrl}
                    alt={r.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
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
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {item.sponsored && (
                    <span className="font-semibold text-amber-700 dark:text-amber-300 uppercase tracking-wide text-[10px]">
                      {item.sponsoredLabel || 'Sponsorisé'}
                    </span>
                  )}
                  <span className="font-medium text-slate-700 dark:text-slate-300">{typeLabel}</span>
                  <span>·</span>
                  <span>{r.category}</span>
                  <span>·</span>
                  <span className="font-mono uppercase text-[10px]">{r.sourcePlatform}</span>
                  {r.verificationStatus === 'verified' && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-medium">
                        <ShieldCheck className="w-3 h-3" />
                        {lang === 'fr' ? 'Vérifiée' : 'Verified'}
                      </span>
                    </>
                  )}
                </div>

                <h3 className="font-display font-semibold text-[15px] text-slate-900 dark:text-white leading-snug mt-0.5 truncate">
                  {r.title}
                </h3>
              </div>
            </div>

            {priceLabel && (
              <div className="text-right shrink-0">
                <p className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {priceLabel}
                </p>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
            {r.shortDescription}
          </p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{r.publishableLocation?.displayLabel || r.publishableLocation?.city || r.publishableLocation?.countryCode || 'En ligne'}</span>
              {item.distanceKm !== null && (
                <span className="tabular-nums font-mono text-[10.5px]">({item.distanceKm} km)</span>
              )}
            </span>

            <span className={`font-medium ${avail.tone}`}>{avail[lang === 'fr' ? 'fr' : 'en']}</span>

            {r.reviewsCount > 0 ? (
              <span className="inline-flex items-center gap-1 tabular-nums text-slate-700 dark:text-slate-200">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span className="font-semibold">{r.ratingAvg.toFixed(1)}</span>
                <span className="text-slate-400">({r.reviewsCount})</span>
              </span>
            ) : (
              <span className="text-slate-400">{lang === 'fr' ? 'Nouveau' : 'New'}</span>
            )}

            {hasDelivery && (
              <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                <Truck className="w-3.5 h-3.5" />
                <span>
                  {r.deliveryZones[0]?.city || r.deliveryZones[0]?.countryCode}
                  {r.deliveryZones.length > 1 ? ` +${r.deliveryZones.length - 1}` : ''}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleToggleWatch(r, Boolean(r.price))}
            className={`min-h-[36px] px-2.5 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-colors ${
              isWatched
                ? 'border-teal-500/60 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title={lang === 'fr' ? 'Suivre / Alerte prix' : 'Watchlist / Price alert'}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>{isWatched ? (lang === 'fr' ? 'Suivi' : 'Saved') : (lang === 'fr' ? 'Suivre' : 'Save')}</span>
          </button>

          <button
            type="button"
            onClick={() => void openProfile(r.explorerId, item)}
            className="min-h-[36px] px-3.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span>{lang === 'fr' ? 'Voir la fiche' : 'View profile'}</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm lg:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="GENIUS EXPLORER"
    >
      {/* Container : Plein écran sur mobile/PWA, 94vw x 93vh sur desktop (§6) */}
      <div className="w-full h-full lg:w-[94vw] lg:max-w-[1440px] lg:h-[93vh] lg:rounded-2xl border-0 lg:border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden shadow-2xl">
        {/* Top Modal Header + Barre de recherche intelligente (§6-7) */}
        <header className="px-3.5 sm:px-6 py-3 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white truncate">
                    GENIUS EXPLORER
                  </h2>
                  <span className="hidden sm:inline font-mono text-[10px] text-slate-400 dark:text-slate-500">
                    WhatsAds · GENIIS · GENIUS SEO
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'fr'
                    ? 'Moteur de découverte unifié — Ressources autorisées, fiches universelles & géolocalisation'
                    : 'Unified discovery engine — Authorized resources, universal profiles & geo intelligence'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onOpenMyProfiles && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMyProfiles();
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <UserCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{lang === 'fr' ? 'Mes fiches Explorer' : 'My Explorer Profiles'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={lang === 'fr' ? 'Fermer GENIUS EXPLORER' : 'Close GENIUS EXPLORER'}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Search Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setSelectedProfile(null);
              void runSearch(1);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === 'fr'
                    ? 'Ex : Téléphone Samsung à Cotonou, Agent IA comptable disponible, Entreprise qui livre à Porto-Novo…'
                    : 'Search products, businesses, AI agents, services, cities or URLs…'
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-10 pr-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className="lg:hidden min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Filter className="w-4 h-4" />
                <span>{lang === 'fr' ? 'Filtres' : 'Filters'}</span>
                {activeFilterCount > 0 && <span className="font-mono text-teal-600">({activeFilterCount})</span>}
              </button>

              <button
                type="submit"
                disabled={loading}
                className="flex-1 sm:flex-none min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Search className={`w-4 h-4 ${loading ? 'animate-pulse' : ''}`} />
                <span>{lang === 'fr' ? 'Rechercher' : 'Search'}</span>
              </button>
            </div>
          </form>

          {/* Suggestions rapides & Onglets Liste / GENIUS MAP / Watchlist */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto gseo-no-scrollbar max-w-full pb-0.5">
              {(lang === 'fr' ? EXAMPLE_QUERIES_FR : EXAMPLE_QUERIES_EN).map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setQuery(sample);
                    setInterpretationId(undefined);
                    setSelectedProfile(null);
                    setTimeout(() => void runSearch(1, ''), 0);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 hover:border-teal-400 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
                >
                  {sample}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedProfile(null);
                  setViewMode('list');
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border ${
                  viewMode === 'list' && !selectedProfile
                    ? 'bg-slate-900 dark:bg-teal-600 text-white border-transparent'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Liste' : 'List'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedProfile(null);
                  setViewMode('map');
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border ${
                  viewMode === 'map' && !selectedProfile
                    ? 'bg-slate-900 dark:bg-teal-600 text-white border-transparent'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>GENIUS MAP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedProfile(null);
                  setViewMode('watchlist');
                  void loadWatchlist();
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border ${
                  viewMode === 'watchlist' && !selectedProfile
                    ? 'bg-slate-900 dark:bg-teal-600 text-white border-transparent'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  {lang === 'fr' ? `Suivis (${watchlist.length})` : `Watchlist (${watchlist.length})`}
                </span>
              </button>
            </div>
          </div>

          {/* Barre d'interprétation / désambiguïsation (§8) */}
          {searchData?.intent && (searchData.intent.ambiguous || searchData.intent.detectedCity || searchData.intent.detectedType) && (
            <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                {searchData.intent.ambiguous
                  ? lang === 'fr'
                    ? 'Intention multiple détectée — affinez :'
                    : 'Multiple intents detected — clarify:'
                  : lang === 'fr'
                    ? 'Intention détectée :'
                    : 'Detected intent:'}
              </span>

              {searchData.intent.interpretations.map((interp) => (
                <button
                  key={interp.id}
                  type="button"
                  onClick={() => {
                    const nextInterp = interpretationId === interp.id ? undefined : interp.id;
                    setInterpretationId(nextInterp);
                    void runSearch(1, nextInterp || '');
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                    interpretationId === interp.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-400'
                  }`}
                >
                  {lang === 'fr' ? interp.labelFr : interp.labelEn}
                </button>
              ))}

              {searchData.intent.detectedCity && (
                <span className="text-[11px] text-slate-600 dark:text-slate-300">
                  · {lang === 'fr' ? 'Zone' : 'Area'} : <strong>{searchData.intent.detectedCity}</strong>
                </span>
              )}
              {searchData.intent.needsDelivery && (
                <span className="text-[11px] text-teal-700 dark:text-teal-400">
                  · {lang === 'fr' ? 'Livraison / intervention requise' : 'Delivery / service area required'}
                </span>
              )}
            </div>
          )}
        </header>

        {/* Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Faceted Filters Rail (§9) */}
          {!selectedProfile && viewMode !== 'watchlist' && (
            <aside
              className={`${
                mobileFiltersOpen ? 'fixed inset-0 z-20 flex' : 'hidden'
              } lg:static lg:block lg:w-72 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] overflow-y-auto gseo-scroll`}
            >
              <div className="p-4 space-y-4 w-full bg-white dark:bg-[#0D1320]">
                <div className="flex items-center justify-between">
                  <span className="font-display font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'fr' ? 'Filtres combinables' : 'Faceted Filters'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-[11px] text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{lang === 'fr' ? 'Réinitialiser' : 'Reset'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileFiltersOpen(false)}
                      className="lg:hidden p-1 text-slate-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'fr' ? 'Plateforme d’origine' : 'Source platform'}
                    </label>
                    <select
                      value={sourcePlatform}
                      onChange={(e) => setSourcePlatform(e.target.value as ExplorerPlatform | '')}
                      className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    >
                      <option value="">{lang === 'fr' ? 'Toutes (WhatsAds, GENIIS, SEO)' : 'All platforms'}</option>
                      {EXPLORER_PLATFORMS.map((p) => (
                        <option key={p} value={p}>
                          {p.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'fr' ? 'Type de ressource' : 'Resource type'}
                    </label>
                    <select
                      value={resourceType}
                      onChange={(e) => setResourceType(e.target.value as ExplorerResourceType | '')}
                      className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    >
                      <option value="">{lang === 'fr' ? 'Tous les types' : 'All types'}</option>
                      {EXPLORER_RESOURCE_TYPES.map((rt) => (
                        <option key={rt} value={rt}>
                          {TYPE_LABELS[rt][lang === 'fr' ? 'fr' : 'en']}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'fr' ? 'Catégorie' : 'Category'}
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    >
                      <option value="">{lang === 'fr' ? 'Toutes catégories' : 'All categories'}</option>
                      {EXPLORER_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? 'Pays' : 'Country'}
                      </label>
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-xs"
                      >
                        <option value="">{lang === 'fr' ? 'Tous' : 'All'}</option>
                        {Object.keys(COUNTRY_ADMIN_LABELS).map((cc) => (
                          <option key={cc} value={cc}>
                            {cc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? adminLabels.level2Fr : adminLabels.level2En}
                      </label>
                      <input
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Cotonou, Paris…"
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? adminLabels.level1Fr : adminLabels.level1En}
                      </label>
                      <input
                        value={adminLevel1}
                        onChange={(e) => setAdminLevel1(e.target.value)}
                        placeholder="Littoral, Île-de-France…"
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? adminLabels.localityFr : adminLabels.localityEn}
                      </label>
                      <input
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        placeholder="Haie Vive, Akpakpa…"
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? 'Prix min' : 'Min price'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={priceMin}
                        onChange={(e) => setPriceMin(e.target.value)}
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? 'Prix max' : 'Max price'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={priceMax}
                        onChange={(e) => setPriceMax(e.target.value)}
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? 'Disponibilité' : 'Availability'}
                      </label>
                      <select
                        value={availability}
                        onChange={(e) => setAvailability(e.target.value as ExplorerAvailability | '')}
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-xs"
                      >
                        <option value="">{lang === 'fr' ? 'Toutes' : 'Any'}</option>
                        {EXPLORER_AVAILABILITIES.map((av) => (
                          <option key={av} value={av}>
                            {AVAILABILITY_LABELS[av][lang === 'fr' ? 'fr' : 'en']}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? 'Note min' : 'Min rating'}
                      </label>
                      <select
                        value={minRating}
                        onChange={(e) => setMinRating(e.target.value)}
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-xs"
                      >
                        <option value="">{lang === 'fr' ? 'Toutes' : 'Any'}</option>
                        <option value="3">3.0+</option>
                        <option value="4">4.0+</option>
                        <option value="4.5">4.5+</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? 'Propriétaire' : 'Owner'}
                      </label>
                      <select
                        value={ownerType}
                        onChange={(e) =>
                          setOwnerType(e.target.value as 'business' | 'individual' | 'agency' | 'ai_org' | '')
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-xs"
                      >
                        <option value="">{lang === 'fr' ? 'Tous' : 'All'}</option>
                        <option value="business">{lang === 'fr' ? 'Entreprise' : 'Business'}</option>
                        <option value="agency">{lang === 'fr' ? 'Agence' : 'Agency'}</option>
                        <option value="individual">{lang === 'fr' ? 'Indépendant' : 'Individual'}</option>
                        <option value="ai_org">{lang === 'fr' ? 'Org IA GENIIS' : 'GENIIS AI'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'fr' ? 'Contact' : 'Contact'}
                      </label>
                      <select
                        value={contactMode}
                        onChange={(e) =>
                          setContactMode(e.target.value as 'whatsapp' | 'email' | 'phone' | 'website_form' | '')
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-xs"
                      >
                        <option value="">{lang === 'fr' ? 'Tous' : 'All'}</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="email">Email</option>
                        <option value="phone">{lang === 'fr' ? 'Téléphone' : 'Phone'}</option>
                        <option value="website_form">{lang === 'fr' ? 'Site web' : 'Website'}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'fr' ? 'Trier par' : 'Sort by'}
                    </label>
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as 'relevance' | 'distance' | 'rating' | 'price_asc' | 'price_desc' | 'newest')
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    >
                      <option value="relevance">{lang === 'fr' ? 'Pertinence Explorer (7 facteurs)' : 'Relevance'}</option>
                      <option value="rating">{lang === 'fr' ? 'Mieux notés' : 'Top rated'}</option>
                      <option value="newest">{lang === 'fr' ? 'Plus récents' : 'Most recent'}</option>
                      <option value="price_asc">{lang === 'fr' ? 'Prix croissant' : 'Price low to high'}</option>
                      <option value="price_desc">{lang === 'fr' ? 'Prix décroissant' : 'Price high to low'}</option>
                      <option value="distance">{lang === 'fr' ? 'Distance' : 'Distance'}</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={deliveryOnly}
                      onChange={(e) => setDeliveryOnly(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>{lang === 'fr' ? 'Livraison / intervention dans la zone' : 'Delivers / intervenes in area'}</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verifiedOnly}
                      onChange={(e) => setVerifiedOnly(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>{lang === 'fr' ? 'Fiches vérifiées uniquement' : 'Verified profiles only'}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileFiltersOpen(false);
                      void runSearch(1);
                    }}
                    className="w-full min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                  >
                    {lang === 'fr' ? 'Appliquer les filtres' : 'Apply filters'}
                  </button>
                </div>
              </div>
            </aside>
          )}

          {/* Main Workspace Area inside Modal */}
          <div className="flex-1 overflow-y-auto gseo-scroll p-4 sm:p-6 space-y-5">
            {actionFeedback && (
              <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/30 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200 flex items-center justify-between gap-2">
                <span>{actionFeedback}</span>
                <button type="button" onClick={() => setActionFeedback('')} className="text-teal-600">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {searchError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                {searchError}
              </div>
            )}

            {/* 1. Vue Fiche Universelle GUPE (§11-15, §27, §34) */}
            {profileLoading ? (
              <div className="py-16 text-center space-y-2">
                <RefreshCw className="w-6 h-6 text-teal-600 animate-spin mx-auto" />
                <p className="text-xs text-slate-500">{lang === 'fr' ? 'Chargement de la fiche universelle…' : 'Loading profile…'}</p>
              </div>
            ) : selectedProfile ? (
              (() => {
                const r = selectedProfile.resource;
                const isWatched = watchlist.some((w) => w.targetExplorerId === r.explorerId);
                const avail = AVAILABILITY_LABELS[r.availability] || AVAILABILITY_LABELS.available;
                const priceLabel = formatPrice(r.price, r.currency);
                const criteriaList = REVIEW_CRITERIA[r.resourceType] || REVIEW_CRITERIA.business;

                return (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedProfile(null)}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1320] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>{lang === 'fr' ? 'Retour aux résultats' : 'Back to results'}</span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleWatch(r, Boolean(r.price))}
                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                            isWatched
                              ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1320]'
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>
                            {isWatched
                              ? lang === 'fr'
                                ? 'Dans vos suivis'
                                : 'Saved'
                              : r.price
                                ? lang === 'fr'
                                  ? 'Suivre & Alerte prix'
                                  : 'Save & Price alert'
                                : lang === 'fr'
                                  ? 'Suivre la fiche'
                                  : 'Save profile'}
                          </span>
                        </button>

                        {!r.claimedByOwner && (
                          <button
                            type="button"
                            onClick={() => setClaimOpen((v) => !v)}
                            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1320] text-xs font-medium inline-flex items-center gap-1.5 hover:border-teal-500"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-teal-600" />
                            <span>{lang === 'fr' ? 'Revendiquer cette fiche' : 'Claim this profile'}</span>
                          </button>
                        )}

                        {onOpenWhatsAds && selectedProfile.canManage && !r.sponsoredCampaign?.active && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenWhatsAds({
                                sourceType: r.resourceType === 'product' ? 'woo_product' : 'site',
                                siteId: r.sourcePlatform === 'genius-seo' ? r.sourceId : undefined,
                                siteName: r.ownerName,
                                sourceUrl: r.canonicalUrl,
                                title: r.title,
                                excerpt: r.shortDescription,
                              });
                            }}
                            className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Megaphone className="w-3.5 h-3.5" />
                            <span>{lang === 'fr' ? 'Promouvoir sur WhatsAds' : 'Promote on WhatsAds'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Profile Hero */}
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-4">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono uppercase text-[11px]">{r.namespacedId}</span>
                            <span>·</span>
                            <span>{TYPE_LABELS[r.resourceType]?.[lang === 'fr' ? 'fr' : 'en']}</span>
                            <span>·</span>
                            <span className={`font-medium ${avail.tone}`}>{avail[lang === 'fr' ? 'fr' : 'en']}</span>
                            {r.verificationStatus === 'verified' && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-medium">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  {lang === 'fr' ? 'Identité vérifiée' : 'Verified'}
                                </span>
                              </>
                            )}
                          </div>

                          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                            {r.title}
                          </h2>
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {r.fullDescription || r.shortDescription}
                          </p>
                        </div>

                        <div className="shrink-0 text-left md:text-right space-y-1">
                          {priceLabel && (
                            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                              {priceLabel}
                            </p>
                          )}
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {lang === 'fr' ? 'Complétude' : 'Completeness'} :{' '}
                            <span className="font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                              {r.completenessScore}%
                            </span>
                          </p>
                          {r.reviewsCount > 0 && (
                            <p className="text-xs inline-flex items-center gap-1 tabular-nums">
                              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                              <strong>{r.ratingAvg.toFixed(1)}</strong>
                              <span className="text-slate-400">({r.reviewsCount} avis)</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Provenance transparente (§12) */}
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            {lang === 'fr' ? 'Propriétaire' : 'Owner'} :{' '}
                            <strong className="text-slate-700 dark:text-slate-200">{r.ownerName}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            {lang === 'fr' ? 'Provenance' : 'Provenance'} :{' '}
                            {Object.entries(r.fieldProvenance || {})
                              .slice(0, 3)
                              .map(([k, v]) => `${k} (${PROVENANCE_LABELS[v]?.[lang === 'fr' ? 'fr' : 'en'] || v})`)
                              .join(', ') || 'Source autorisée'}
                          </span>
                        </div>
                        {selectedProfile.confidentLinks.length > 0 && (
                          <span>
                            {lang === 'fr' ? 'Également présent sur' : 'Also linked on'} :{' '}
                            <strong className="uppercase">{selectedProfile.confidentLinks.map((l) => l.platform).join(', ')}</strong>
                          </span>
                        )}
                      </div>
                    </section>

                    {/* Claim Drawer (§15) */}
                    {claimOpen && (
                      <form
                        onSubmit={handleSubmitClaim}
                        className="rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-[#0D1320] p-4 space-y-3"
                      >
                        <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                          {lang === 'fr'
                            ? 'Procédure de revendication sécurisée'
                            : 'Verified Profile Claim'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {lang === 'fr'
                            ? 'Aucune fiche tiers ne peut être revendiquée arbitrairement. La propriété du domaine ou la clé de suivi doit être vérifiée.'
                            : 'Third-party assets cannot be arbitrarily claimed without verified domain ownership or tracking key verification.'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <label className="block font-medium mb-1">
                              {lang === 'fr' ? 'Méthode de vérification' : 'Verification method'}
                            </label>
                            <select
                              value={claimMethod}
                              onChange={(e) =>
                                setClaimMethod(
                                  e.target.value as 'domain_dns_meta' | 'tracking_key_verified' | 'business_email_otp' | 'admin_review'
                                )
                              }
                              className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                            >
                              <option value="domain_dns_meta">DNS / Meta domaine vérifié GENIUS SEO</option>
                              <option value="tracking_key_verified">Clé de suivi active GENIUS SEO</option>
                              <option value="business_email_otp">Email professionnel vérifié</option>
                              <option value="admin_review">Validation administrateur manuelle</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-medium mb-1">
                              {lang === 'fr' ? 'Justificatif / Référence' : 'Evidence note'}
                            </label>
                            <input
                              required
                              minLength={4}
                              value={claimEvidence}
                              onChange={(e) => setClaimEvidence(e.target.value)}
                              placeholder="Ex: Domaine vérifié dans mon espace agence"
                              className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setClaimOpen(false)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            {lang === 'fr' ? 'Annuler' : 'Cancel'}
                          </button>
                          <button
                            type="submit"
                            disabled={claimBusy}
                            className="min-h-[36px] px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60"
                          >
                            {claimBusy ? '…' : lang === 'fr' ? 'Soumettre la revendication' : 'Submit claim'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Location, Delivery Areas & Contact with Consent Guard (§18-20, §40) */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-3">
                        <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
                          <MapPin className="w-4 h-4 text-teal-600" />
                          <span>{lang === 'fr' ? 'Localisation & Zones couvertes' : 'Location & Service Areas'}</span>
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {r.publishableLocation?.displayLabel ||
                            (lang === 'fr'
                              ? 'Localisation précise masquée (ressource recherchable sans point GPS public).'
                              : 'Exact address protected (searchable without public GPS coordinates).')}
                        </p>
                        {r.address?.landmark && r.publishableLocation?.precision === 'exact' && (
                          <p className="text-xs text-slate-500">Repère : {r.address.landmark}</p>
                        )}
                        {r.deliveryZones.length > 0 ? (
                          <div className="space-y-1.5 pt-1">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {lang === 'fr' ? 'Zones de livraison / d’intervention déclarées :' : 'Declared delivery / service zones:'}
                            </p>
                            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                              {r.deliveryZones.map((dz, idx) => (
                                <div key={`${dz.city || dz.countryCode}-${idx}`} className="px-3 py-2 flex items-center justify-between text-xs">
                                  <span className="font-medium">
                                    {[dz.districts?.join(', '), dz.city, dz.countryCode].filter(Boolean).join(', ')}
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                                    {dz.estimatedDelay || dz.role}
                                    {dz.feeAmount !== null && dz.feeAmount !== undefined
                                      ? ` · ${dz.feeAmount} ${dz.currency || r.currency}`
                                      : ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400">
                            {lang === 'fr'
                              ? 'Aucune zone de livraison étendue déclarée (intervention sur place uniquement).'
                              : 'No extended delivery area declared.'}
                          </p>
                        )}
                      </section>

                      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-3">
                        <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
                          <Phone className="w-4 h-4 text-teal-600" />
                          <span>{lang === 'fr' ? 'Contacts publics & Liens externes' : 'Public Contacts & Links'}</span>
                        </h3>

                        {!contactConsentGranted ? (
                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 space-y-2">
                            <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                              <Lock className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                              <span>
                                {lang === 'fr'
                                  ? 'Aucune transmission cachée de coordonnées : cliquez ci-dessous pour afficher les liens autorisés et initier la mise en relation.'
                                  : 'No hidden data sharing: confirm to reveal authorized contact channels.'}
                              </span>
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setContactConsentGranted(true);
                                if (r.sponsoredCampaign) {
                                  void api
                                    .trackExplorerSponsoredEvent({
                                      eventId: `spc_${r.explorerId}_${Date.now()}`,
                                      campaignId: r.sponsoredCampaign.campaignId,
                                      explorerId: r.explorerId,
                                      namespacedId: r.namespacedId,
                                      eventType: 'contact_click',
                                      placement: r.sponsoredCampaign.placement,
                                    })
                                    .catch(() => {});
                                }
                              }}
                              className="min-h-[36px] px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                            >
                              {lang === 'fr' ? 'Afficher les contacts autorisés' : 'Show authorized contacts'}
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2 text-xs">
                            {r.canonicalUrl && (
                              <a
                                href={r.canonicalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-teal-500"
                              >
                                <span className="inline-flex items-center gap-2 font-medium truncate">
                                  <Globe className="w-4 h-4 text-teal-600 shrink-0" />
                                  <span className="truncate">{r.canonicalUrl}</span>
                                </span>
                                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                              </a>
                            )}
                            {r.publicWhatsapp && (
                              <p className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 font-mono">
                                WhatsApp : {r.publicWhatsapp}
                              </p>
                            )}
                            {r.publicContactPhone && (
                              <p className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 font-mono">
                                Tél : {r.publicContactPhone}
                              </p>
                            )}
                            {r.publicContactEmail && (
                              <p className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center gap-2">
                                <Mail className="w-3.5 h-3.5 text-slate-400" />
                                <span>{r.publicContactEmail}</span>
                              </p>
                            )}
                            {r.externalLinks.map((lnk, i) => (
                              <a
                                key={`${lnk.url}-${i}`}
                                href={lnk.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-teal-500"
                              >
                                <span>{lnk.label}</span>
                                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                              </a>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>

                    {/* Specific type attributes (Product / Agent / Website) */}
                    {(r.productDetails || r.agentDetails || r.websiteDetails?.services?.length) && (
                      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-2 text-xs">
                        <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                          {lang === 'fr' ? 'Détails structurés' : 'Structured details'}
                        </h3>
                        {r.productDetails && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                            <div>
                              <span className="text-slate-400">Marque</span>
                              <p className="font-medium">{r.productDetails.brand || '—'}</p>
                            </div>
                            <div>
                              <span className="text-slate-400">État</span>
                              <p className="font-medium">{r.productDetails.condition || 'new'}</p>
                            </div>
                            <div>
                              <span className="text-slate-400">Garantie</span>
                              <p className="font-medium">{r.productDetails.warranty || '—'}</p>
                            </div>
                            <div>
                              <span className="text-slate-400">Variantes</span>
                              <p className="font-medium">{r.productDetails.variants?.join(', ') || 'Standard'}</p>
                            </div>
                          </div>
                        )}
                        {r.agentDetails && (
                          <div className="space-y-1.5 pt-1">
                            <p>
                              <strong>{r.agentDetails.roleTitle}</strong> · {r.agentDetails.languages?.join(', ')} ·{' '}
                              {r.agentDetails.recruitmentMode || 'Sur demande'}
                            </p>
                            {r.agentDetails.skills?.length > 0 && (
                              <p className="text-slate-500">
                                Compétences : {r.agentDetails.skills.join(' · ')}
                              </p>
                            )}
                          </div>
                        )}
                        {r.websiteDetails?.services?.length ? (
                          <p className="text-slate-600 dark:text-slate-300 pt-1">
                            Services déclarés : {r.websiteDetails.services.join(' · ')}
                          </p>
                        ) : null}
                      </section>
                    )}

                    {/* GENIUS TRUST & REPUTATION : Avis multi-critères (§27) */}
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
                          <MessageSquare className="w-4 h-4 text-teal-600" />
                          <span>
                            {lang === 'fr'
                              ? `Avis & Réputation (${selectedProfile.reviews.length})`
                              : `Reviews & Reputation (${selectedProfile.reviews.length})`}
                          </span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => setReviewOpen((v) => !v)}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:border-teal-500"
                        >
                          {lang === 'fr' ? 'Laisser un avis' : 'Write a review'}
                        </button>
                      </div>

                      {reviewOpen && (
                        <form
                          onSubmit={handleSubmitReview}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-3 text-xs"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-medium mb-1">
                                {lang === 'fr' ? 'Note globale (1 à 5)' : 'Overall rating (1-5)'}
                              </label>
                              <select
                                value={reviewRating}
                                onChange={(e) => setReviewRating(Number(e.target.value))}
                                className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5"
                              >
                                <option value={5}>5 / 5 — Excellent</option>
                                <option value={4}>4 / 5 — Très bien</option>
                                <option value={3}>3 / 5 — Correct</option>
                                <option value={2}>2 / 5 — Insuffisant</option>
                                <option value={1}>1 / 5 — À éviter</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {criteriaList.map((crit) => (
                                <div key={crit.key}>
                                  <label className="block text-[11px] text-slate-500 mb-0.5">
                                    {lang === 'fr' ? crit.fr : crit.en}
                                  </label>
                                  <select
                                    value={reviewCriteria[crit.key] ?? 5}
                                    onChange={(e) =>
                                      setReviewCriteria((prev) => ({
                                        ...prev,
                                        [crit.key]: Number(e.target.value),
                                      }))
                                    }
                                    className="w-full min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px]"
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
                          </div>

                          <textarea
                            required
                            minLength={4}
                            rows={3}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder={
                              lang === 'fr'
                                ? 'Partagez un retour concret et vérifiable sur votre expérience…'
                                : 'Share specific, honest feedback about your experience…'
                            }
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setReviewOpen(false)}
                              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700"
                            >
                              {lang === 'fr' ? 'Annuler' : 'Cancel'}
                            </button>
                            <button
                              type="submit"
                              disabled={reviewBusy}
                              className="min-h-[36px] px-4 rounded-lg bg-teal-600 text-white font-semibold"
                            >
                              {reviewBusy ? '…' : lang === 'fr' ? 'Publier l’avis' : 'Publish review'}
                            </button>
                          </div>
                        </form>
                      )}

                      {selectedProfile.reviews.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          {lang === 'fr' ? 'Aucun avis publié pour le moment.' : 'No reviews yet.'}
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {selectedProfile.reviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <strong className="text-slate-800 dark:text-slate-200">{rev.authorDisplayName}</strong>
                                  <span className="text-slate-400">·</span>
                                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                    {rev.rating.toFixed(1)}
                                  </span>
                                  <span className="text-slate-400">·</span>
                                  <span className="text-[11px] text-slate-500">
                                    {rev.verificationTier === 'verified_experience'
                                      ? 'Expérience vérifiée'
                                      : rev.verificationTier === 'interaction'
                                        ? 'Interaction associée'
                                        : 'Avis classique'}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  {selectedProfile.canManage && !rev.ownerReply && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReplyTargetId(rev.id);
                                        setReplyText('');
                                      }}
                                      className="text-[11px] text-teal-700 dark:text-teal-400 hover:underline"
                                    >
                                      {lang === 'fr' ? 'Répondre' : 'Reply'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await api.reportExplorerReview(rev.id, 'Signalement d’abus depuis fiche Explorer');
                                        setActionFeedback(
                                          lang === 'fr'
                                            ? 'Avis signalé à la modération Explorer.'
                                            : 'Review reported to moderation.'
                                        );
                                      } catch {
                                        // ignore
                                      }
                                    }}
                                    className="text-[11px] text-slate-400 hover:text-rose-500 inline-flex items-center gap-1"
                                  >
                                    <Flag className="w-3 h-3" />
                                    <span>{lang === 'fr' ? 'Signaler' : 'Report'}</span>
                                  </button>
                                </div>
                              </div>

                              <p className="text-slate-600 dark:text-slate-300">{rev.comment}</p>

                              {rev.ownerReply && (
                                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                                  <strong className="text-slate-800 dark:text-slate-200">
                                    {lang === 'fr' ? 'Réponse du propriétaire :' : 'Owner reply:'}
                                  </strong>{' '}
                                  {rev.ownerReply.text}
                                </div>
                              )}

                              {replyTargetId === rev.id && (
                                <div className="flex gap-2 pt-1">
                                  <input
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    placeholder={lang === 'fr' ? 'Votre réponse publique…' : 'Public reply…'}
                                    className="flex-1 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (replyText.trim().length < 3) return;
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
                                    }}
                                    className="min-h-[34px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium"
                                  >
                                    {lang === 'fr' ? 'Envoyer' : 'Send'}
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
            ) : viewMode === 'watchlist' ? (
              /* 2. Vue Watchlist & Price Watch (§37-38) */
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                      {lang === 'fr' ? 'GENIUS WATCHLIST & Alertes Prix' : 'GENIUS WATCHLIST & Price Alerts'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'fr'
                        ? 'Suivez vos produits, entreprises, agents IA et comparables sans mélanger des variantes différentes.'
                        : 'Track resources and price alerts on comparable items.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadWatchlist()}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${watchlistLoading ? 'animate-spin' : ''}`} />
                    <span>{lang === 'fr' ? 'Actualiser' : 'Refresh'}</span>
                  </button>
                </div>

                {watchlist.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
                    {lang === 'fr'
                      ? 'Aucun élément suivi pour le moment. Cliquez sur « Suivre » depuis n’importe quel résultat.'
                      : 'Your watchlist is empty.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {watchlist.map((w) => (
                      <div
                        key={w.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-slate-900 dark:text-white truncate">{w.targetTitle}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {w.priceWatchEnabled && w.lastObservedPrice !== null && w.lastObservedPrice !== undefined
                              ? `Price Watch actif · ${new Intl.NumberFormat('fr-FR').format(w.lastObservedPrice)} ${w.currency || 'XOF'}`
                              : `Suivi (${w.kind})`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {w.targetExplorerId && (
                            <button
                              type="button"
                              onClick={() => void openProfile(w.targetExplorerId!)}
                              className="min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium"
                            >
                              {lang === 'fr' ? 'Ouvrir' : 'Open'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await api.removeExplorerWatchlist(w.id);
                              setWatchlist((prev) => prev.filter((x) => x.id !== w.id));
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500 hover:text-rose-500"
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
              /* 3. Vue Carte GENIUS MAP (§21) */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(MAP_PRESETS) as MapFocusPreset[]).map((presetKey) => (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => {
                          setMapPreset(presetKey);
                          setMapZoomMultiplier(1);
                        }}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border ${
                          mapPreset === presetKey
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {MAP_PRESETS[presetKey][lang === 'fr' ? 'labelFr' : 'labelEn']}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMapZoomMultiplier((z) => Math.max(0.7, Number((z / 1.35).toFixed(2))))}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                      aria-label="Zoom out"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapZoomMultiplier((z) => Math.min(4, Number((z * 1.35).toFixed(2))))}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                      aria-label="Zoom in"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] overflow-hidden relative">
                  <svg
                    viewBox={`0 0 ${mapProjectionData.width} ${mapProjectionData.height}`}
                    className="w-full h-[360px] sm:h-[440px] bg-slate-100 dark:bg-[#070B14] select-none"
                  >
                    <g>
                      {worldFeatures?.features.map((feat, idx) => (
                        <path
                          key={`c-${idx}`}
                          d={mapProjectionData.pathGen(feat) || ''}
                          className="fill-white dark:fill-slate-800/80 stroke-slate-300 dark:stroke-slate-700"
                          strokeWidth={0.7}
                        />
                      ))}
                    </g>

                    {/* Marqueurs & Zones desservies */}
                    {mapProjectionData.clusters.map((cluster) => {
                      const count = cluster.items.length;
                      const primary = cluster.items[0];
                      const isApprox = primary.resource.publishableLocation?.precision === 'neighborhood';
                      return (
                        <g
                          key={cluster.key}
                          transform={`translate(${cluster.x}, ${cluster.y})`}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredClusterKey(cluster.key)}
                          onMouseLeave={() => setHoveredClusterKey((prev) => (prev === cluster.key ? null : prev))}
                          onClick={() => {
                            if (count === 1) {
                              void openProfile(primary.resource.explorerId, primary);
                            } else {
                              setHoveredClusterKey(cluster.key);
                            }
                          }}
                        >
                          {(cluster.hasDelivery || isApprox) && (
                            <circle
                              r={isApprox ? 22 : 18}
                              className="fill-teal-500/15 stroke-teal-500/60"
                              strokeDasharray="3 2"
                              strokeWidth={1.2}
                            />
                          )}
                          <circle
                            r={count > 1 ? 13 : 9}
                            className="fill-teal-600 dark:fill-teal-500 stroke-white dark:stroke-[#090D16]"
                            strokeWidth={2}
                          />
                          {count > 1 && (
                            <text
                              textAnchor="middle"
                              dy="0.35em"
                              className="fill-white text-[10px] font-mono font-bold pointer-events-none"
                            >
                              {count}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>

                  {hoveredClusterKey && (() => {
                    const cluster = mapProjectionData.clusters.find((c) => c.key === hoveredClusterKey);
                    if (!cluster) return null;
                    return (
                      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <strong>
                            {cluster.items[0].resource.publishableLocation?.displayLabel ||
                              cluster.items[0].resource.title}
                          </strong>{' '}
                          <span className="text-slate-500">({cluster.items.length} ressource(s))</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {cluster.items.slice(0, 4).map((it) => (
                            <button
                              key={it.resource.explorerId}
                              type="button"
                              onClick={() => void openProfile(it.resource.explorerId, it)}
                              className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-medium"
                            >
                              {it.resource.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Ressources recherchables sans coordonnée GPS publique (§19 / §21) */}
                {mapProjectionData.unmappedResources.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 space-y-2.5">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-teal-600" />
                      <span>
                        {lang === 'fr'
                          ? `${mapProjectionData.unmappedResources.length} ressource(s) sans point GPS public (services en ligne, agents IA ou adresses personnelles protégées)`
                          : `${mapProjectionData.unmappedResources.length} resource(s) without public GPS pin`}
                      </span>
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {mapProjectionData.unmappedResources.map(renderResultCard)}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* 4. Vue Liste & Sponsorisé Contextuel & Demand Intelligence 0 résultat */
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="tabular-nums">
                    {loading
                      ? lang === 'fr'
                        ? 'Recherche en cours…'
                        : 'Searching…'
                      : lang === 'fr'
                        ? `${searchData?.totalCount ?? 0} résultat(s) en ${searchData?.queryTimeMs ?? 0} ms`
                        : `${searchData?.totalCount ?? 0} result(s) in ${searchData?.queryTimeMs ?? 0} ms`}
                  </span>
                  {searchData?.facets && (
                    <span className="hidden sm:inline">
                      {searchData.facets.platforms.map((f) => `${f.value} (${f.count})`).join(' · ')}
                    </span>
                  )}
                </div>

                {/* Emplacement Sponsorisé WhatsAds clairement séparé (§29-32) */}
                {searchData?.sponsoredResults && searchData.sponsoredResults.length > 0 && (
                  <section className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      {lang === 'fr' ? 'Emplacement Sponsorisé Contextuel WhatsAds' : 'WhatsAds Contextual Sponsored'}
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {searchData.sponsoredResults.map(renderResultCard)}
                    </div>
                  </section>
                )}

                {/* Résultats organiques ou état 0 résultat avec GENIUS DEMAND INTELLIGENCE (§22) */}
                {searchData && searchData.results.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-6 sm:p-8 text-center space-y-4">
                    <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 flex items-center justify-center mx-auto">
                      <Bell className="w-5 h-5" />
                    </div>
                    <div className="max-w-lg mx-auto space-y-1.5">
                      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                        {lang === 'fr'
                          ? 'Aucune ressource exacte trouvée — Demande enregistrée'
                          : 'No exact match yet — Demand recorded'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {lang === 'fr'
                          ? `GENIUS Demand Intelligence a analysé votre besoin sans divulguer vos données personnelles. ${
                              searchData.zeroResultDemandRecorded?.matchedProvidersCount
                                ? `${searchData.zeroResultDemandRecorded.matchedProvidersCount} fournisseur(s) répondant strictement à la catégorie et à la zone de livraison peuvent être notifiés.`
                                : 'Aucune entreprise ne couvre encore exactement cette zone et catégorie.'
                            }`
                          : 'GENIUS Demand Intelligence logged this unmet demand safely without exposing personal data.'}
                      </p>
                    </div>

                    {searchData.zeroResultDemandRecorded && (
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        {demandAlertDone[searchData.zeroResultDemandRecorded.demandId] ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {lang === 'fr'
                                ? 'Alerte de disponibilité activée'
                                : 'Availability alert active'}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const id = searchData.zeroResultDemandRecorded!.demandId;
                              await api.enableExplorerDemandAlert(id);
                              setDemandAlertDone((prev) => ({ ...prev, [id]: true }));
                            }}
                            className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-2"
                          >
                            <Bell className="w-4 h-4" />
                            <span>
                              {lang === 'fr'
                                ? 'M’alerter dès qu’une offre correspond'
                                : 'Alert me when a match appears'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        >
                          {lang === 'fr' ? 'Réinitialiser les filtres' : 'Reset filters'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {(searchData?.results || []).map(renderResultCard)}
                  </div>
                )}

                {/* Pagination stable */}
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
                      className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs disabled:opacity-40"
                    >
                      {lang === 'fr' ? 'Précédent' : 'Previous'}
                    </button>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      Page {page} / {Math.ceil(searchData.totalCount / searchData.pageSize)}
                    </span>
                    <button
                      type="button"
                      disabled={page >= Math.ceil(searchData.totalCount / searchData.pageSize) || loading}
                      onClick={() => {
                        const next = page + 1;
                        setPage(next);
                        void runSearch(next);
                      }}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs disabled:opacity-40"
                    >
                      {lang === 'fr' ? 'Suivant' : 'Next'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
